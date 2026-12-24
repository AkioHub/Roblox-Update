// watcher.js - Akio Multi-Feed Watcher (Node.js 20+, Zero Dependencies)
// Supports: Roblox Marketplace (+Thumbnails & Diff), DevForum, Client Tracker,
//           Luau Releases, Universal RSS/Atom (Google News, Leaks, Blogs, YT)

"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const CLI_ARGS = new Set(process.argv.slice(2));
const DRY_RUN = CLI_ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN =
  CLI_ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// WEBHOOK & ENVIRONMENT
// ============================================================
const WEBHOOKS = {
  default: (process.env.DISCORD_WEBHOOK_URL || "").trim(),
  marketplace: (process.env.WEBHOOK_MARKETPLACE || "").trim(),
  news: (process.env.WEBHOOK_NEWS || "").trim(),
  leaks: (process.env.WEBHOOK_LEAKS || "").trim(),
  tech: (process.env.WEBHOOK_TECH || "").trim(),
};

if (!DRY_RUN && !WEBHOOKS.default) {
  console.error("ERROR: DISCORD_WEBHOOK_URL belum diset di GitHub Secrets / env.");
  process.exit(1);
}

const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || "").trim();

// ============================================================
// KONFIGURASI UTAMA (Bebas diubah dari browser HP)
// ============================================================
const CONFIG = {
  stateFile: "seen.json",
  userAgent: "AkioMultiFeedWatcher/2.0 (+https://github.com)",
  botName: "Akio Intel",
  timeoutMs: 12000,

  // Behavior run pertama: langsung nongol di Discord secara proporsional
  firstRun: {
    sendSnapshotEmbed: true,
    maxTotalMessages: 12, // batas total card live pada run pertama
    quotaPerGroup: {
      marketplace: 3,
      devforum: 2,
      clientTracker: 1,
      luau: 1,
      rss: 5, // dibagi rata ke feed RSS yang aktif
    },
  },

  // Batas pesan pada run normal (anti-ban / anti-banjir)
  normalRun: {
    maxTotalMessages: 18,
    similarityThreshold: 0.72, // 0..1 Jaccard token similarity buat anti-repost
    alertAfterConsecutiveFailures: 3,
  },

  // Retensi cache seen.json supaya ukuran file Git tetap ringan
  limits: {
    maxItems: 800,
    maxPosts: 1500,
    maxRecentTitles: 300,
    maxRunsHistory: 5,
  },

  // Warna embed (monochrome iOS dark style + aksen fungsional halus)
  colors: {
    dark: 0x18181b,
    white: 0xf4f4f5,
    onSale: 0x22c55e,
    offSale: 0xef4444,
    priceDrop: 0x10b981,
    priceUp: 0xf97316,
    leak: 0xf59e0b,
    update: 0x3b82f6,
    tech: 0xa1a1aa,
    news: 0xe4e4e7,
    alert: 0xdc2626,
  },

  // Optional Role Ping (contoh: "<@&123456789012345678>"), kosongkan kalau nggak mau ping
  pings: {
    leak: "",
    onSaleTransition: "",
    critical: "",
  },

  // 1. ROBLOX MARKETPLACE
  roblox: {
    enabled: true,
    catalogFeeds: [
      {
        key: "catalog-recent",
        label: "Catalog Terbaru & Update",
        // IncludeNotForSale=true biar item Off-Sale juga ikut kerekam & bisa deteksi -> On Sale
        url: "https://catalog.roblox.com/v1/search/items/details?Category=1&SortType=3&Limit=30&IncludeNotForSale=true",
      },
      {
        key: "catalog-collectibles",
        label: "Collectibles / Limited",
        url: "https://catalog.roblox.com/v1/search/items/details?Category=2&SortType=3&Limit=10&IncludeNotForSale=true",
      },
    ],
    // Masukkan Asset ID spesifik yang pengen lu awasi ketat (off-sale -> on-sale / sisa stok)
    // Contoh: [1028606, 1365767]
    trackedAssetIds: [],
    // Hanya notif item baru yang statusnya On Sale atau Limited? (false = semua item baru masuk)
    onlyNotifyNewIfSpecial: false,
  },

  // 2. ROBLOX DEVFORUM (Discourse JSON)
  devforum: {
    enabled: true,
    feeds: [
      {
        key: "devforum-updates",
        label: "DevForum Updates",
        url: "https://devforum.roblox.com/c/updates/45.json",
        filterKeywords: false, // semua di kategori Updates relevan
      },
      {
        key: "devforum-latest",
        label: "DevForum Latest (Filtered)",
        url: "https://devforum.roblox.com/latest.json",
        filterKeywords: true, // cuma ambil yang cocok keyword penting
      },
    ],
    keywords: [
      "update",
      "release",
      "beta",
      "announcement",
      "marketplace",
      "ugc",
      "avatar",
      "limited",
      "studio",
      "engine",
      "api",
      "security",
      "policy",
      "price",
      "robux",
      "event",
      "creator",
    ],
  },

  // 3. GITHUB TECH / ENGINE TRACKER (Potensi leak API & update scripting)
  github: {
    clientTracker: {
      enabled: true,
      label: "Roblox Client Tracker",
      url: "https://api.github.com/repos/MaximumADHD/Roblox-Client-Tracker/commits?per_page=8",
    },
    luauReleases: {
      enabled: true,
      label: "Luau Releases",
      url: "https://api.github.com/repos/luau-lang/luau/releases?per_page=3",
    },
  },

  // 4. RSS / ATOM FEEDS (Google News, Leaks, Multi-Game, YouTube Channel RSS)
  // Tips YouTube: https://www.youtube.com/feeds/videos.xml?channel_id=CHANNEL_ID
  rssFeeds: [
    {
      key: "gnews-roblox-leak",
      label: "Roblox Leaks & Rumors",
      category: "leaks",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(leak+OR+leaks+OR+upcoming+OR+event+OR+limited+OR+bocoran)&hl=en-US&gl=US&ceid=US:en",
    },
    {
      key: "gnews-roblox-id",
      label: "Berita & Update Roblox (ID)",
      category: "news",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(update+OR+event+OR+kode+OR+redeem+OR+item+OR+limited)&hl=id&gl=ID&ceid=ID:id",
    },
    {
      key: "gnews-mlbb-id",
      label: "Mobile Legends Update & Bocoran (ID)",
      category: "leaks",
      enabled: true,
      url: "https://news.google.com/rss/search?q=(%22Mobile+Legends%22+OR+MLBB)+(patch+OR+update+OR+bocoran+OR+leak+OR+event+OR+skin)&hl=id&gl=ID&ceid=ID:id",
    },
    {
      key: "gnews-mlbb-en",
      label: "MLBB Patch & Leaks (EN)",
      category: "news",
      enabled: true,
      url: "https://news.google.com/rss/search?q=(%22Mobile+Legends%22+OR+MLBB)+(patch+notes+OR+leak+OR+new+hero+OR+revamp)&hl=en-US&gl=US&ceid=US:en",
    },
    // Contoh feed custom tambahan (ubah enabled: true + ganti URL)
    {
      key: "custom-feed-1",
      label: "Custom Feed",
      category: "news",
      enabled: false,
      url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC_REPLACE_ME",
    },
  ],
};

// ============================================================
// UTILITAS UMUM
// ============================================================
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sha1(input) {
  return crypto.createHash("sha1").update(String(input)).digest("hex").slice(0, 16);
}

function truncate(str, max) {
  const s = String(str ?? "").trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + "…";
}

function safeUrl(raw) {
  const s = String(raw || "").trim();
  if (/^https?:\/\/\S+$/i.test(s)) return s;
  return undefined;
}

function decodeEntities(str) {
  if (!str) return "";
  const named = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    ndash: "–",
    mdash: "—",
    hellip: "…",
  };
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-zA-Z]+);/g, (m, name) => named[name.toLowerCase()] ?? m);
}

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrlForHash(raw) {
  try {
    const u = new URL(raw);
    const dropParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "oc",
      "ref",
    ];
    for (const p of dropParams) u.searchParams.delete(p);
    u.hash = "";
    return u.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return String(raw || "").trim().toLowerCase();
  }
}

function tokenizeTitle(title) {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/\s+[-|–—]\s+[^-|–—]+$/, "") // buang suffix " - Nama Media"
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const stop = new Set([
    "the",
    "and",
    "for",
    "with",
    "that",
    "from",
    "this",
    "your",
    "new",
    "how",
    "are",
    "will",
    "have",
    "dan",
    "yang",
    "ini",
    "itu",
    "untuk",
    "dari",
    "dengan",
    "pada",
    "bisa",
    "akan",
    "ada",
    "di",
    "ke",
  ]);
  return cleaned
    .split(" ")
    .filter((t) => t.length >= 3 && !stop.has(t));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (tokensA.length < 3 || tokensB.length < 3) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

function isDuplicateTitle(state, title) {
  const tokens = tokenizeTitle(title);
  if (tokens.length < 3) return false;
  for (const prev of state.recentTitles) {
    if (jaccardSimilarity(tokens, prev.tokens) >= CONFIG.normalRun.similarityThreshold) {
      return true;
    }
  }
  return false;
}

function rememberTitle(state, title) {
  const tokens = tokenizeTitle(title);
  if (tokens.length < 3) return;
  state.recentTitles.push({
    tokens: tokens.slice(0, 20),
    t: Date.now(),
  });
}

function formatRobux(val) {
  if (val === null || val === undefined) return "—";
  if (val === 0) return "GRATIS (0 R$)";
  return `${Number(val).toLocaleString("en-US")} R$`;
}

function formatDelta(oldVal, newVal) {
  if (typeof oldVal !== "number" || typeof newVal !== "number" || oldVal === 0) {
    return "";
  }
  const diff = newVal - oldVal;
  const pct = ((diff / oldVal) * 100).toFixed(1);
  return diff > 0 ? ` (+${diff} / +${pct}%)` : ` (${diff} / ${pct}%)`;
}

function validIsoDate(raw) {
  if (!raw) return new Date().toISOString();
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

// ============================================================
// STATE MANAGEMENT (seen.json)
// ============================================================
function defaultState() {
  return {
    meta: {
      initialized: false,
      version: 2,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
      runCount: 0,
      totalSent: 0,
    },
    health: {},
    items: {}, // Roblox catalog & tracked assets
    posts: [], // Hash list (DevForum, GitHub, RSS)
    recentTitles: [], // Deduplikasi lintas situs
  };
}

function loadState() {
  try {
    if (!fs.existsSync(CONFIG.stateFile)) return defaultState();
    const raw = JSON.parse(fs.readFileSync(CONFIG.stateFile, "utf8"));
    // Migrasi mulus dari seen.json versi 1 (kalau ada)
    if (!raw.meta) {
      return {
        ...defaultState(),
        meta: {
          ...defaultState().meta,
          initialized: Boolean(raw.initialized),
        },
        items: raw.items || {},
        posts: Array.isArray(raw.posts) ? raw.posts : [],
      };
    }
    return {
      ...defaultState(),
      ...raw,
      meta: { ...defaultState().meta, ...(raw.meta || {}) },
      health: raw.health || {},
      items: raw.items || {},
      posts: Array.isArray(raw.posts) ? raw.posts : [],
      recentTitles: Array.isArray(raw.recentTitles) ? raw.recentTitles : [],
    };
  } catch (err) {
    console.warn("Gagal membaca seen.json, buat ulang state:", err.message);
    return defaultState();
  }
}

function saveState(state) {
  // Prune posts
  if (state.posts.length > CONFIG.limits.maxPosts) {
    state.posts = state.posts.slice(-CONFIG.limits.maxPosts);
  }
  // Prune recentTitles
  if (state.recentTitles.length > CONFIG.limits.maxRecentTitles) {
    state.recentTitles = state.recentTitles.slice(-CONFIG.limits.maxRecentTitles);
  }
  // Prune items berdasarkan lastSeenAt terbaru
  const entries = Object.entries(state.items);
  if (entries.length > CONFIG.limits.maxItems) {
    entries.sort((a, b) => (a[1].lastSeenAt || 0) - (b[1].lastSeenAt || 0));
    const trimmed = entries.slice(-CONFIG.limits.maxItems);
    state.items = Object.fromEntries(trimmed);
  }

  fs.writeFileSync(CONFIG.stateFile, JSON.stringify(state, null, 2));
}

function recordHealth(state, sourceKey, ok, count, detail) {
  const prev = state.health[sourceKey] || { consecutiveFailures: 0, lastOkAt: null };
  state.health[sourceKey] = {
    ok,
    count: count ?? 0,
    detail: detail || (ok ? "OK" : "Error"),
    lastCheckedAt: new Date().toISOString(),
    lastOkAt: ok ? new Date().toISOString() : prev.lastOkAt,
    consecutiveFailures: ok ? 0 : prev.consecutiveFailures + 1,
  };
  return state.health[sourceKey];
}

// ============================================================
// HTTP ENGINE (Timeout + Backoff Retry)
// ============================================================
async function fetchWithRetry(url, options = {}, retries = 2) {
  const headers = {
    "User-Agent": CONFIG.userAgent,
    ...(options.headers || {}),
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        headers,
        signal: AbortSignal.timeout(CONFIG.timeoutMs),
      });

      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 10000)
          : 1500 * Math.pow(2, attempt);
        await sleep(waitMs);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(1200 * Math.pow(2, attempt));
    }
  }
}

// ============================================================
// DISCORD QUEUE & SENDER (Rate-limit bucket aware)
// ============================================================
function resolveWebhook(route) {
  return WEBHOOKS[route] || WEBHOOKS.default;
}

function sanitizeEmbed(embed) {
  const out = { ...embed };
  if (out.title) out.title = truncate(out.title, 250);
  if (out.description) out.description = truncate(out.description, 1500);
  const validUrl = safeUrl(out.url);
  if (validUrl) out.url = validUrl;
  else delete out.url;

  if (out.thumbnail?.url) {
    const thumb = safeUrl(out.thumbnail.url);
    if (thumb) out.thumbnail = { url: thumb };
    else delete out.thumbnail;
  }
  if (out.image?.url) {
    const img = safeUrl(out.image.url);
    if (img) out.image = { url: img };
    else delete out.image;
  }
  if (Array.isArray(out.fields)) {
    out.fields = out.fields
      .filter((f) => f && f.name && f.value !== undefined && f.value !== null)
      .slice(0, 10)
      .map((f) => ({
        name: truncate(f.name, 250),
        value: truncate(String(f.value || "—"), 1000),
        inline: Boolean(f.inline),
      }));
  }
  if (out.footer?.text) {
    out.footer = { text: truncate(out.footer.text, 500) };
  }
  return out;
}

async function sendDiscordWebhook(webhookUrl, payload) {
  if (DRY_RUN) {
    console.log("[DRY-RUN DISCORD]", JSON.stringify(payload.embeds?.[0]?.title || payload.content));
    return true;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(CONFIG.timeoutMs),
    });

    if (res.status === 429) {
      const data = await res.json().catch(() => ({}));
      const waitMs = Math.ceil((data.retry_after || 2) * 1000) + 400;
      console.warn(`Discord 429 rate-limit, jeda ${waitMs}ms...`);
      await sleep(waitMs);
      continue;
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Discord HTTP ${res.status}: ${truncate(errBody, 250)}`);
    }

    // Ikuti header remaining agar mulus
    const remaining = res.headers.get("x-ratelimit-remaining");
    const resetAfter = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    if (remaining === "0" && resetAfter > 0) {
      await sleep(Math.min(resetAfter * 1000 + 250, 8000));
    } else {
      await sleep(1050);
    }
    return true;
  }
  return false;
}

// ============================================================
// XML / RSS / ATOM PARSER (Zero dependency)
// ============================================================
function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function extractAttr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}[^>]*\\s${attrName}\\s*=\\s*["']([^"']+)["'][^>]*\\/?>`, "i");
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : "";
}

function parseFeedXml(xml) {
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const blockRe = isAtom
    ? /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi
    : /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;

  const entries = [];
  let match;
  while ((match = blockRe.exec(xml)) !== null) {
    const block = match[1];
    const title = stripHtml(extractTag(block, "title"));

    let link = "";
    if (isAtom) {
      link =
        extractAttr(block, 'link[^>]*rel=["\']alternate["\']', "href") ||
        extractAttr(block, "link", "href") ||
        stripHtml(extractTag(block, "link"));
    } else {
      link = stripHtml(extractTag(block, "link"));
    }
    if (!link) {
      const guid = stripHtml(extractTag(block, "guid"));
      if (/^https?:\/\//i.test(guid)) link = guid;
    }

    const rawId =
      stripHtml(extractTag(block, "guid")) ||
      stripHtml(extractTag(block, "id")) ||
      link ||
      title;

    const rawSummary = isAtom
      ? extractTag(block, "summary") || extractTag(block, "content") || extractTag(block, "media:description")
      : extractTag(block, "description") || extractTag(block, "content:encoded");

    const summary = stripHtml(rawSummary);
    const pubDate =
      stripHtml(extractTag(block, "pubDate")) ||
      stripHtml(extractTag(block, "published")) ||
      stripHtml(extractTag(block, "updated")) ||
      "";

    const author =
      stripHtml(extractTag(block, "author")) ||
      stripHtml(extractTag(block, "dc:creator")) ||
      stripHtml(extractTag(block, "source")) ||
      "";

    // Cari gambar thumbnail kalau tersedia
    let image =
      extractAttr(block, "media:thumbnail", "url") ||
      extractAttr(block, "media:content", "url") ||
      extractAttr(block, 'enclosure[^>]*type=["\']image', "url") ||
      "";
    if (!image && rawSummary) {
      const imgMatch = decodeEntities(rawSummary).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
      if (imgMatch) image = imgMatch[1];
    }

    if (title) {
      entries.push({
        id: sha1(normalizeUrlForHash(rawId)),
        title: truncate(title, 220),
        link: safeUrl(link),
        summary: truncate(summary, 280),
        pubDate: validIsoDate(pubDate),
        author: truncate(author, 80),
        image: safeUrl(image),
      });
    }
  }
  return entries;
}

// ============================================================
// CLASSIFIER & SCORING
// ============================================================
function classifyText(text, fallbackCategory = "news") {
  const s = String(text || "").toLowerCase();

  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased|api dump)\b/.test(s)) {
    return {
      tag: "LEAK / BOCORAN",
      route: "leaks",
      color: CONFIG.colors.leak,
      priority: 3,
      ping: CONFIG.pings.leak,
    };
  }
  if (/\b(limited|collectible|off[\s-]?sale|on[\s-]?sale|free ugc|ugc drop|catalog|price drop)\b/.test(s)) {
    return {
      tag: "MARKETPLACE",
      route: "marketplace",
      color: CONFIG.colors.onSale,
      priority: 3,
      ping: "",
    };
  }
  if (/\b(patch notes|patch|update|release|revamp|changelog|beta|hotfix|buff|nerf|new hero)\b/.test(s)) {
    return {
      tag: "UPDATE / PATCH",
      route: "news",
      color: CONFIG.colors.update,
      priority: 2,
      ping: "",
    };
  }

  const routeMap = {
    leaks: { tag: "INTEL / LEAK", route: "leaks", color: CONFIG.colors.leak, priority: 2 },
    marketplace: { tag: "MARKETPLACE", route: "marketplace", color: CONFIG.colors.white, priority: 2 },
    tech: { tag: "ENGINE / TECH", route: "tech", color: CONFIG.colors.tech, priority: 1 },
    news: { tag: "NEWS", route: "news", color: CONFIG.colors.news, priority: 1 },
  };
  return { ...(routeMap[fallbackCategory] || routeMap.news), ping: "" };
}

// ============================================================
// THUMBNAIL BATCH RESOLVER (ROBLOX)
// ============================================================
async function fetchRobloxThumbnails(items) {
  const assetIds = [];
  const bundleIds = [];

  for (const it of items) {
    if (it.itemType === "Bundle") bundleIds.push(it.id);
    else assetIds.push(it.id);
  }

  const thumbMap = new Map();
  const tasks = [];

  if (assetIds.length > 0) {
    const url = `https://thumbnails.roblox.com/v1/assets?assetIds=${[...new Set(assetIds)].slice(0, 50).join(",")}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`;
    tasks.push(
      fetchWithRetry(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          for (const d of json?.data || []) {
            if (d.targetId && d.imageUrl) thumbMap.set(`Asset:${d.targetId}`, d.imageUrl);
          }
        })
        .catch(() => {})
    );
  }

  if (bundleIds.length > 0) {
    const url = `https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${[...new Set(bundleIds)].slice(0, 50).join(",")}&size=420x420&format=Png&isCircular=false`;
    tasks.push(
      fetchWithRetry(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          for (const d of json?.data || []) {
            if (d.targetId && d.imageUrl) thumbMap.set(`Bundle:${d.targetId}`, d.imageUrl);
          }
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);
  return thumbMap;
}

// ============================================================
// MODUL 1: ROBLOX MARKETPLACE & TRACKED ASSETS
// ============================================================
async function collectMarketplace(state, isFirstRun, report) {
  if (!CONFIG.roblox.enabled) return [];
  const rawItems = new Map();

  for (const feed of CONFIG.roblox.catalogFeeds) {
    try {
      const res = await fetchWithRetry(feed.url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const data = json?.data || [];
      for (const item of data) {
        const type = item.itemType === "Bundle" ? "Bundle" : "Asset";
        rawItems.set(`${type}:${item.id}`, { ...item, itemType: type, _sourceLabel: feed.label });
      }
      const h = recordHealth(state, feed.key, true, data.length, "OK");
      report.sources.push({ key: feed.key, label: feed.label, ok: true, count: data.length, health: h });
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  // Watchlist Asset ID spesifik via Economy API
  if (CONFIG.roblox.trackedAssetIds.length > 0) {
    let okCount = 0;
    for (const id of CONFIG.roblox.trackedAssetIds) {
      try {
        const url = `https://economy.roblox.com/v2/assets/${id}/details`;
        const res = await fetchWithRetry(url, { headers: { Accept: "application/json" } });
        if (!res.ok) continue;
        const d = await res.json();
        okCount++;
        rawItems.set(`Asset:${d.AssetId}`, {
          id: d.AssetId,
          itemType: "Asset",
          name: d.Name,
          price: d.IsForSale ? (d.PriceInRobux ?? 0) : null,
          priceStatus: d.IsForSale ? "For Sale" : "Off Sale",
          creatorName: d.Creator?.Name || "Unknown",
          itemRestrictions: [
            ...(d.IsLimited ? ["Limited"] : []),
            ...(d.IsLimitedUnique ? ["LimitedUnique"] : []),
          ],
          unitsAvailableForConsumption: d.Remaining ?? null,
          _sourceLabel: "Watchlist Asset",
        });
      } catch {
        // skip single failed tracked ID
      }
      await sleep(300);
    }
    const h = recordHealth(state, "tracked-assets", okCount > 0, okCount, okCount > 0 ? "OK" : "No response");
    report.sources.push({ key: "tracked-assets", label: "Watchlist Assets", ok: okCount > 0, count: okCount, health: h });
  }

  const allItems = [...rawItems.values()];
  if (allItems.length === 0) return [];

  const events = [];
  const pendingThumbItems = [];
  const now = Date.now();

  for (const item of allItems) {
    const key = `${item.itemType}:${item.id}`;
    const isForSale =
      item.priceStatus !== "Off Sale" &&
      item.price !== null &&
      item.price !== undefined;
    const price = item.price ?? null;
    const status = isForSale ? "On Sale" : "Off Sale";
    const restrictions = Array.isArray(item.itemRestrictions) ? item.itemRestrictions : [];
    const remaining =
      typeof item.unitsAvailableForConsumption === "number"
        ? item.unitsAvailableForConsumption
        : null;
    const isSpecial =
      restrictions.includes("Limited") ||
      restrictions.includes("LimitedUnique") ||
      restrictions.includes("Collectible") ||
      (isForSale && price === 0);

    const url =
      item.itemType === "Bundle"
        ? `https://www.roblox.com/bundles/${item.id}`
        : `https://www.roblox.com/catalog/${item.id}`;

    const prev = state.items[key];
    const snapshot = {
      name: item.name,
      price,
      status,
      restrictions,
      remaining,
      itemType: item.itemType,
      creator: item.creatorName || "Roblox",
      lastSeenAt: now,
    };

    if (!prev) {
      state.items[key] = snapshot;
      report.stateChanged = true;

      if (!isFirstRun && CONFIG.roblox.onlyNotifyNewIfSpecial && !isSpecial) {
        continue;
      }

      pendingThumbItems.push(item);
      events.push({
        group: "marketplace",
        route: "marketplace",
        priority: isSpecial ? 3 : 2,
        isFirstRunSample: isFirstRun,
        itemKey: key,
        ping: "",
        embed: {
          title: `${isSpecial ? "✨" : "🛒"} ${isFirstRun ? "[Snapshot]" : "Item Baru"} ${item.name}`,
          url,
          color: isSpecial ? CONFIG.colors.onSale : isForSale ? CONFIG.colors.white : CONFIG.colors.offSale,
          fields: [
            { name: "Status", value: status, inline: true },
            { name: "Harga", value: formatRobux(price), inline: true },
            { name: "Creator", value: snapshot.creator, inline: true },
            ...(restrictions.length
              ? [{ name: "Tipe", value: restrictions.join(", "), inline: true }]
              : []),
            ...(remaining !== null
              ? [{ name: "Sisa Stok", value: String(remaining), inline: true }]
              : []),
          ],
          footer: { text: `Roblox • ${item._sourceLabel} • ID ${item.id}` },
          timestamp: new Date().toISOString(),
        },
      });
      continue;
    }

    // Update lastSeenAt selalu, tapi hanya kirim notif kalau ada perubahan signifikan
    const statusChanged = prev.status !== status;
    const priceChanged = prev.price !== price;
    const limitedChanged =
      JSON.stringify(prev.restrictions || []) !== JSON.stringify(restrictions);
    const stockChanged =
      remaining !== null && prev.remaining !== null && prev.remaining !== remaining;

    state.items[key] = snapshot;
    report.stateChanged = true;

    if (!statusChanged && !priceChanged && !limitedChanged && !stockChanged) continue;

    // Pilih judul & warna sesuai jenis perubahan
    let headline = "Update Item";
    let color = CONFIG.colors.update;
    let ping = "";

    if (statusChanged && status === "On Sale") {
      headline = "ON SALE SEKARANG";
      color = CONFIG.colors.onSale;
      ping = CONFIG.pings.onSaleTransition;
    } else if (statusChanged && status === "Off Sale") {
      headline = "OFF SALE";
      color = CONFIG.colors.offSale;
    } else if (priceChanged && prev.price !== null && price !== null && price < prev.price) {
      headline = "HARGA TURUN";
      color = CONFIG.colors.priceDrop;
    } else if (priceChanged && prev.price !== null && price !== null && price > prev.price) {
      headline = "HARGA NAIK";
      color = CONFIG.colors.priceUp;
    } else if (limitedChanged) {
      headline = "STATUS LIMITED BERUBAH";
      color = CONFIG.colors.leak;
    }

    pendingThumbItems.push(item);
    events.push({
      group: "marketplace",
      route: "marketplace",
      priority: statusChanged || limitedChanged ? 3 : 2,
      itemKey: key,
      ping,
      embed: {
        title: `🔔 ${headline}: ${item.name}`,
        url,
        color,
        fields: [
          {
            name: "Status",
            value: statusChanged ? `${prev.status} → **${status}**` : status,
            inline: true,
          },
          {
            name: "Harga",
            value: priceChanged
              ? `${formatRobux(prev.price)} → **${formatRobux(price)}**${formatDelta(prev.price, price)}`
              : formatRobux(price),
            inline: true,
          },
          ...(stockChanged
            ? [{ name: "Sisa Stok", value: `${prev.remaining} → **${remaining}**`, inline: true }]
            : []),
          ...(limitedChanged
            ? [
                {
                  name: "Label",
                  value: `${(prev.restrictions || []).join(", ") || "Regular"} → **${restrictions.join(", ") || "Regular"}**`,
                  inline: true,
                },
              ]
            : []),
          { name: "Creator", value: snapshot.creator, inline: true },
        ],
        footer: { text: `Roblox Marketplace Tracker • ID ${item.id}` },
        timestamp: new Date().toISOString(),
      },
    });
  }

  // Ambil thumbnail hanya untuk item yang bakal dikirim (hemat request!)
  if (pendingThumbItems.length > 0) {
    const thumbMap = await fetchRobloxThumbnails(pendingThumbItems.slice(0, 25));
    for (const ev of events) {
      const img = thumbMap.get(ev.itemKey);
      if (img) ev.embed.thumbnail = { url: img };
    }
  }

  // Sort prioritas tertinggi duluan (On-Sale / Limited dulu)
  events.sort((a, b) => b.priority - a.priority);
  return events;
}

// ============================================================
// MODUL 2: ROBLOX DEVFORUM
// ============================================================
async function collectDevForum(state, isFirstRun, report) {
  if (!CONFIG.devforum.enabled) return [];
  const seenSet = new Set(state.posts);
  const events = [];

  for (const feed of CONFIG.devforum.feeds) {
    try {
      const res = await fetchWithRetry(feed.url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const topics = json?.topic_list?.topics || [];

      const h = recordHealth(state, feed.key, true, topics.length, "OK");
      report.sources.push({ key: feed.key, label: feed.label, ok: true, count: topics.length, health: h });

      // Cek 15 topik terbaru
      for (const t of topics.slice(0, 15)) {
        const postHash = `df:${t.id}`;
        if (seenSet.has(postHash)) continue;

        // Catat semua topik supaya tidak diproses ulang run berikutnya
        seenSet.add(postHash);
        state.posts.push(postHash);
        report.stateChanged = true;

        const title = String(t.title || "").trim();
        if (!title) continue;

        if (feed.filterKeywords) {
          const lower = title.toLowerCase();
          const hit = CONFIG.devforum.keywords.some((kw) => lower.includes(kw));
          if (!hit) continue;
        }

        if (!isFirstRun && isDuplicateTitle(state, title)) continue;
        rememberTitle(state, title);

        const cls = classifyText(title, "news");
        const url = `https://devforum.roblox.com/t/${t.slug}/${t.id}`;

        events.push({
          group: "devforum",
          route: cls.route,
          priority: cls.priority,
          ping: cls.ping,
          embed: {
            title: `📰 ${cls.tag}: ${title}`,
            url,
            color: cls.color,
            fields: [
              { name: "Engagement", value: `${t.views ?? 0} views • ${t.reply_count ?? 0} replies • ${t.like_count ?? 0} likes`, inline: true },
              { name: "Sumber", value: feed.label, inline: true },
            ],
            footer: { text: "Roblox DevForum" },
            timestamp: validIsoDate(t.created_at),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  return events;
}

// ============================================================
// MODUL 3: GITHUB ENGINE & LUAU TRACKER
// ============================================================
function githubHeaders() {
  const h = { Accept: "application/vnd.github+json" };
  if (GITHUB_TOKEN) h.Authorization = `Bearer ${GITHUB_TOKEN}`;
  return h;
}

async function collectGitHub(state, isFirstRun, report) {
  const seenSet = new Set(state.posts);
  const events = [];

  // A. Roblox Client Tracker (API Dump / Deploy / Engine changes)
  if (CONFIG.github.clientTracker.enabled) {
    const cfg = CONFIG.github.clientTracker;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const commits = await res.json();
      const h = recordHealth(state, "client-tracker", true, commits.length, "OK");
      report.sources.push({ key: "client-tracker", label: cfg.label, ok: true, count: commits.length, health: h });

      for (const c of commits.slice(0, 6)) {
        const hash = `ghct:${c.sha.slice(0, 12)}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        const msg = String(c.commit?.message || "").split("\n")[0];
        events.push({
          group: "clientTracker",
          route: "tech",
          priority: /version|api|flag|fflag/i.test(msg) ? 2 : 1,
          ping: "",
          embed: {
            title: `🧪 Engine / Deploy Tracker: ${truncate(msg, 180)}`,
            url: c.html_url,
            color: CONFIG.colors.tech,
            description: truncate(c.commit?.message || "", 260),
            fields: [
              { name: "Commit", value: `\`${c.sha.slice(0, 7)}\``, inline: true },
              { name: "Author", value: c.commit?.author?.name || "Tracker", inline: true },
            ],
            footer: { text: "MaximumADHD/Roblox-Client-Tracker" },
            timestamp: validIsoDate(c.commit?.author?.date),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, "client-tracker", false, 0, err.message);
      report.sources.push({ key: "client-tracker", label: cfg.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  // B. Luau Releases
  if (CONFIG.github.luauReleases.enabled) {
    const cfg = CONFIG.github.luauReleases;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      const h = recordHealth(state, "luau-releases", true, releases.length, "OK");
      report.sources.push({ key: "luau-releases", label: cfg.label, ok: true, count: releases.length, health: h });

      for (const rel of releases.slice(0, 3)) {
        const hash = `ghluau:${rel.id}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        events.push({
          group: "luau",
          route: "tech",
          priority: 2,
          ping: "",
          embed: {
            title: `⚡ Luau Release: ${rel.name || rel.tag_name}`,
            url: rel.html_url,
            color: CONFIG.colors.update,
            description: truncate(stripHtml(rel.body || "Rilis terbaru bahasa scripting Luau."), 320),
            fields: [
              { name: "Tag", value: `\`${rel.tag_name}\``, inline: true },
              { name: "Pre-release", value: rel.prerelease ? "Ya" : "Stabil", inline: true },
            ],
            footer: { text: "luau-lang/luau • GitHub Releases" },
            timestamp: validIsoDate(rel.published_at),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, "luau-releases", false, 0, err.message);
      report.sources.push({ key: "luau-releases", label: cfg.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  return events;
}

// ============================================================
// MODUL 4: UNIVERSAL RSS / ATOM (News, Leaks, Multi-Game, YT)
// ============================================================
async function collectRssFeeds(state, isFirstRun, report) {
  const seenSet = new Set(state.posts);
  const events = [];

  for (const feed of CONFIG.rssFeeds) {
    if (!feed.enabled) continue;
    try {
      const res = await fetchWithRetry(feed.url, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      const entries = parseFeedXml(xml);

      const h = recordHealth(state, feed.key, true, entries.length, "OK");
      report.sources.push({ key: feed.key, label: feed.label, ok: true, count: entries.length, health: h });

      // Ambil max 10 terbaru per feed
      let perFeedEvents = 0;
      for (const entry of entries.slice(0, 10)) {
        const hash = `rss:${feed.key}:${entry.id}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        // Cegah duplikasi lintas media dengan Jaccard title similarity
        if (isDuplicateTitle(state, entry.title)) continue;
        rememberTitle(state, entry.title);

        const cls = classifyText(`${entry.title} ${entry.summary}`, feed.category);
        const embed = {
          title: `${cls.tag === "LEAK / BOCORAN" ? "🚨" : "📡"} [${cls.tag}] ${entry.title}`,
          url: entry.link,
          color: cls.color,
          description: entry.summary && entry.summary !== entry.title ? entry.summary : undefined,
          fields: [
            { name: "Feed", value: feed.label, inline: true },
            ...(entry.author ? [{ name: "Sumber", value: entry.author, inline: true }] : []),
          ],
          footer: { text: `Akio Intel • ${cls.tag}` },
          timestamp: entry.pubDate,
        };
        if (entry.image) embed.thumbnail = { url: entry.image };

        events.push({
          group: "rss",
          feedKey: feed.key,
          route: cls.route,
          priority: cls.priority,
          ping: cls.ping,
          embed,
        });
        perFeedEvents++;
        if (isFirstRun && perFeedEvents >= 2) {
          // tetap lanjutkan loop supaya hash sisa item masuk seen.json!
          // jadi tidak perlu push embed lagi setelah 2 kandidat per feed pada run pertama
          continue;
        }
      }
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  return events;
}

// ============================================================
// SELEKTOR BALANCED (Khusus Run Pertama biar gak monoton!)
// ============================================================
function selectEventsForDispatch(allEvents, isFirstRun) {
  if (!isFirstRun) {
    return allEvents
      .sort((a, b) => b.priority - a.priority)
      .slice(0, CONFIG.normalRun.maxTotalMessages);
  }

  // First run: ambil quota seimbang dari tiap grup sumber
  const selected = [];
  const quotas = CONFIG.firstRun.quotaPerGroup;

  const byGroup = new Map();
  for (const ev of allEvents) {
    if (!byGroup.has(ev.group)) byGroup.set(ev.group, []);
    byGroup.get(ev.group).push(ev);
  }

  for (const [group, quota] of Object.entries(quotas)) {
    const pool = byGroup.get(group) || [];
    if (group === "rss") {
      // Round-robin antar RSS feed biar Roblox + MLBB kebagian semua
      const byFeed = new Map();
      for (const item of pool) {
        if (!byFeed.has(item.feedKey)) byFeed.set(item.feedKey, []);
        byFeed.get(item.feedKey).push(item);
      }
      const feedKeys = [...byFeed.keys()];
      let round = 0;
      let added = 0;
      while (added < quota && feedKeys.length > 0) {
        let pushedThisRound = false;
        for (const fk of feedKeys) {
          if (added >= quota) break;
          const bucket = byFeed.get(fk);
          if (bucket && bucket[round]) {
            selected.push(bucket[round]);
            added++;
            pushedThisRound = true;
          }
        }
        if (!pushedThisRound) break;
        round++;
      }
    } else {
      selected.push(...pool.slice(0, quota));
    }
  }

  return selected.slice(0, CONFIG.firstRun.maxTotalMessages);
}

// ============================================================
// SNAPSHOT & HEALTH ALERT EMBEDS
// ============================================================
function buildFirstRunSnapshotEmbed(report, plannedCount, totalDetected) {
  const okCount = report.sources.filter((s) => s.ok).length;
  const lines = report.sources.map((s) =>
    s.ok
      ? `✅ **${s.label}** — ${s.count} data`
      : `❌ **${s.label}** — ${truncate(s.error || "Error", 40)}`
  );

  return {
    title: "🟢 Akio Multi-Feed Watcher — Online (First Run)",
    color: CONFIG.colors.dark,
    description:
      "Webhook berhasil terhubung dan cache awal sedang disinkronkan.\n" +
      `Menampilkan **${plannedCount}** sampel live dari **${totalDetected}** entri awal agar langsung terlihat tanpa spam.`,
    fields: [
      {
        name: `Status Sumber (${okCount}/${report.sources.length} Aktif)`,
        value: lines.length ? lines.join("\n") : "Tidak ada sumber aktif.",
        inline: false,
      },
      {
        name: "Routing Webhook",
        value: [
          `Default: ${WEBHOOKS.default ? "Aktif" : "—"}`,
          `Marketplace: ${WEBHOOKS.marketplace ? "Dedicated" : "→ Default"}`,
          `Leaks: ${WEBHOOKS.leaks ? "Dedicated" : "→ Default"}`,
          `News: ${WEBHOOKS.news ? "Dedicated" : "→ Default"}`,
          `Tech: ${WEBHOOKS.tech ? "Dedicated" : "→ Default"}`,
        ].join(" • "),
        inline: false,
      },
    ],
    footer: { text: "Run berikutnya otomatis hanya mengirim update, leak, atau perubahan harga baru." },
    timestamp: new Date().toISOString(),
  };
}

function buildHealthAlertEmbed(failingSources) {
  return {
    title: "⚠️ Monitor Alert: Sumber Bermasalah",
    color: CONFIG.colors.alert,
    description: failingSources
      .map(
        (s) =>
          `• **${s.label}** gagal ${s.health.consecutiveFailures}x berturut-turut: \`${truncate(s.error, 80)}\``
      )
      .join("\n"),
    footer: { text: "Akio Intel • Health Monitor" },
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// MAIN EXECUTION
// ============================================================
async function main() {
  const startedAt = Date.now();
  const state = loadState();
  const isFirstRun = FORCE_FIRST_RUN || !state.meta.initialized;

  console.log(
    `=== Akio Multi-Feed Watcher | mode=${isFirstRun ? "FIRST_RUN" : "NORMAL"} | dryRun=${DRY_RUN} ===`
  );

  const report = {
    sources: [],
    stateChanged: false,
  };

  // Jalankan semua kolektor secara paralel (Promise.allSettled biar satu gagal gak matiin lainnya)
  const results = await Promise.allSettled([
    collectMarketplace(state, isFirstRun, report),
    collectDevForum(state, isFirstRun, report),
    collectGitHub(state, isFirstRun, report),
    collectRssFeeds(state, isFirstRun, report),
  ]);

  const allEvents = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      allEvents.push(...r.value);
    } else if (r.status === "rejected") {
      console.error("Module error:", r.reason);
    }
  }

  const toSend = selectEventsForDispatch(allEvents, isFirstRun);
  let sentCount = 0;

  // 1. Pada FIRST RUN, kirim embed Status/Snapshot paling awal supaya langsung nongol di DC
  if (isFirstRun && CONFIG.firstRun.sendSnapshotEmbed) {
    try {
      const snap = sanitizeEmbed(buildFirstRunSnapshotEmbed(report, toSend.length, allEvents.length));
      await sendDiscordWebhook(resolveWebhook("default"), {
        username: CONFIG.botName,
        embeds: [snap],
      });
      sentCount++;
    } catch (err) {
      console.error("Gagal kirim snapshot first-run:", err.message);
    }
  }

  // 2. Kirim semua event terpilih ke channel/webhook masing-masing
  for (const ev of toSend) {
    const webhookUrl = resolveWebhook(ev.route);
    const payload = {
      username: CONFIG.botName,
      embeds: [sanitizeEmbed(ev.embed)],
    };
    if (ev.ping) {
      payload.content = ev.ping;
      payload.allowed_mentions = { parse: ["roles"] };
    }
    try {
      await sendDiscordWebhook(webhookUrl, payload);
      sentCount++;
    } catch (err) {
      console.error(`Gagal kirim [${ev.route}]:`, err.message);
    }
  }

  // 3. Alert hanya saat tepat mencapai ambang failure (biar gak spam tiap 30 menit)
  const newlyAlerted = report.sources.filter(
    (s) =>
      !s.ok &&
      s.health.consecutiveFailures === CONFIG.normalRun.alertAfterConsecutiveFailures
  );
  if (newlyAlerted.length > 0 && !isFirstRun) {
    try {
      await sendDiscordWebhook(resolveWebhook("default"), {
        username: CONFIG.botName,
        embeds: [sanitizeEmbed(buildHealthAlertEmbed(newlyAlerted))],
      });
    } catch (err) {
      console.error("Gagal kirim health alert:", err.message);
    }
  }

  // 4. Simpan state
  state.meta.initialized = true;
  state.meta.lastRunAt = new Date().toISOString();
  state.meta.runCount = (state.meta.runCount || 0) + 1;
  state.meta.totalSent = (state.meta.totalSent || 0) + sentCount;

  if (!DRY_RUN) {
    saveState(state);
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `Selesai dalam ${elapsed}s | sumber=${report.sources.length} | kandidat=${allEvents.length} | terkirim=${sentCount}`
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
