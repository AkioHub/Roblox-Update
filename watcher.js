// watcher.js - Akio Multi-Feed Watcher v3.0 (Node.js 20+, Zero Dependencies)
// Features: Big Preview Images (Roblox 420x420, DevForum Post Img, GitHub OG, Article og:image),
//           Deep Enrichment (Economy Details, Topic Excerpts, Commit Diff Stats, Release Assets),
//           Anti-Duplicate Jaccard Filter, Multi-Webhook Routing, Rate-Limit Bucket Aware.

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
// KONFIGURASI UTAMA (v3.0)
// ============================================================
const CONFIG = {
  version: "3.0",
  stateFile: "seen.json",
  userAgent:
    "Mozilla/5.0 (compatible; AkioMultiFeedWatcher/3.0; +https://github.com/AkioHub/Roblox-Update)",
  botName: "Akio Intel",
  timeoutMs: 12000,
  enrichTimeoutMs: 7000,
  // Cron menit yang sama dengan .github/workflows/watch.yml (buat hitung countdown)
  cronMinutes: [17, 47],

  firstRun: {
    sendSnapshotEmbed: true,
    maxTotalMessages: 12,
    quotaPerGroup: {
      marketplace: 3,
      devforum: 2,
      clientTracker: 1,
      luau: 1,
      rss: 5,
    },
  },

  normalRun: {
    maxTotalMessages: 16,
    similarityThreshold: 0.72,
    alertAfterConsecutiveFailures: 3,
  },

  limits: {
    maxItems: 900,
    maxPosts: 1600,
    maxRecentTitles: 320,
    maxMarketplaceEnrich: 10,
    maxDevForumEnrich: 6,
    maxArticleOgEnrich: 8,
  },

  // Minimalist monochrome dark + aksen fungsional
  colors: {
    dark: 0x18181b,
    white: 0xf4f4f5,
    onSale: 0x22c55e,
    offSale: 0xef4444,
    priceDrop: 0x10b981,
    priceUp: 0xf97316,
    leak: 0xf59e0b,
    update: 0x3b82f6,
    tech: 0x71717a,
    news: 0xe4e4e7,
    alert: 0xdc2626,
  },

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
        url: "https://catalog.roblox.com/v1/search/items/details?Category=1&SortType=3&Limit=30&IncludeNotForSale=true",
      },
      {
        key: "catalog-collectibles",
        label: "Collectibles / Limited",
        url: "https://catalog.roblox.com/v1/search/items/details?Category=2&SortType=3&Limit=10&IncludeNotForSale=true",
      },
    ],
    // Masukkan Asset ID spesifik yang ingin dipantau ketat (contoh: [1028606, 1365767])
    trackedAssetIds: [],
    onlyNotifyNewIfSpecial: false,
  },

  // 2. ROBLOX DEVFORUM
  devforum: {
    enabled: true,
    feeds: [
      {
        key: "devforum-updates",
        label: "DevForum Updates",
        url: "https://devforum.roblox.com/c/updates/45.json",
        filterKeywords: false,
      },
      {
        key: "devforum-latest",
        label: "DevForum Latest",
        url: "https://devforum.roblox.com/latest.json",
        filterKeywords: true,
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

  // 3. GITHUB ENGINE & LUAU TRACKER
  github: {
    clientTracker: {
      enabled: true,
      repo: "MaximumADHD/Roblox-Client-Tracker",
      label: "Roblox Client Tracker",
      url: "https://api.github.com/repos/MaximumADHD/Roblox-Client-Tracker/commits?per_page=8",
    },
    luauReleases: {
      enabled: true,
      repo: "luau-lang/luau",
      label: "Luau Releases",
      url: "https://api.github.com/repos/luau-lang/luau/releases?per_page=3",
    },
  },

  // 4. RSS / ATOM FEEDS (Google News + Bing News buat thumbnail & direct link + Custom)
  rssFeeds: [
    {
      key: "bing-roblox-leak",
      label: "Roblox Leaks & Updates (Img)",
      category: "leaks",
      enabled: true,
      url: "https://www.bing.com/news/search?q=Roblox+update+OR+leak+OR+limited+OR+event&format=rss",
    },
    {
      key: "bing-mlbb-update",
      label: "Mobile Legends Update & Leaks (Img)",
      category: "leaks",
      enabled: true,
      url: "https://www.bing.com/news/search?q=%22Mobile+Legends%22+patch+OR+update+OR+leak+OR+skin&format=rss",
    },
    {
      key: "gnews-roblox-leak",
      label: "Roblox Leaks & Rumors (EN)",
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
      label: "Mobile Legends Bocoran & Patch (ID)",
      category: "leaks",
      enabled: true,
      url: "https://news.google.com/rss/search?q=(%22Mobile+Legends%22+OR+MLBB)+(patch+OR+update+OR+bocoran+OR+leak+OR+event+OR+skin)&hl=id&gl=ID&ceid=ID:id",
    },
    // Slot custom (YouTube Channel RSS / Blog / Portal berita): ubah enabled: true
    {
      key: "custom-feed-1",
      label: "Custom Feed",
      category: "news",
      enabled: false,
      url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC_REPLACE_ME",
    },
  ],
};

// Mapping ID Tipe Aset Roblox agar info di Discord jelas
const ASSET_TYPE_MAP = {
  2: "T-Shirt",
  8: "Hat",
  11: "Shirt",
  12: "Pants",
  17: "Head",
  18: "Face",
  19: "Gear",
  27: "Torso",
  28: "Right Arm",
  29: "Left Arm",
  30: "Left Leg",
  31: "Right Leg",
  41: "Hair Accessory",
  42: "Face Accessory",
  43: "Neck Accessory",
  44: "Shoulder Accessory",
  45: "Front Accessory",
  46: "Back Accessory",
  47: "Waist Accessory",
  61: "Emote Animation",
  64: "T-Shirt Accessory",
  65: "Shirt Accessory",
  66: "Pants Accessory",
  67: "Jacket Accessory",
  68: "Sweater Accessory",
  69: "Shorts Accessory",
  70: "Left Shoe",
  71: "Right Shoe",
  72: "Dress/Skirt",
  76: "Eyebrow",
  77: "Eyelash",
  78: "Mood Animation",
  79: "Dynamic Head",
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

function safeImageUrl(raw, baseUrl) {
  let s = decodeEntities(String(raw || "")).trim();
  if (!s || /^data:/i.test(s)) return undefined;
  if (s.startsWith("//")) s = "https:" + s;
  if (baseUrl && !/^https?:\/\//i.test(s)) {
    try {
      s = new URL(s, baseUrl).toString();
    } catch {
      return undefined;
    }
  }
  if (!/^https?:\/\/\S+$/i.test(s)) return undefined;
  // Discord embed tidak me-render SVG dan skip piksel pelacak / emoji kecil
  if (/\.svg(\?|$)/i.test(s)) return undefined;
  if (/\/(emoji|letter_avatar|transparent|spacer|pixel)\b/i.test(s)) return undefined;
  return s;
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
    lsquo: "‘",
    rsquo: "’",
    ldquo: "“",
    rdquo: "”",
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
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function unwrapRedirectUrl(rawUrl) {
  const s = decodeEntities(String(rawUrl || "")).trim();
  try {
    const u = new URL(s);
    // Bing News RSS redirect wrapper -> ambil URL asli artikelnya
    if (u.hostname.endsWith("bing.com") && u.pathname.includes("apiclick")) {
      const target = u.searchParams.get("url");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    // ignore
  }
  return s;
}

function normalizeUrlForHash(raw) {
  try {
    const u = new URL(raw);
    for (const p of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "oc",
      "ref",
    ]) {
      u.searchParams.delete(p);
    }
    u.hash = "";
    return u.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return String(raw || "").trim().toLowerCase();
  }
}

function faviconForUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (!u.hostname) return undefined;
    return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(u.hostname)}`;
  } catch {
    return undefined;
  }
}

function toDiscordTimestamp(rawDate, style = "R") {
  const d = rawDate ? new Date(rawDate) : new Date();
  if (Number.isNaN(d.getTime())) return "—";
  return `<t:${Math.floor(d.getTime() / 1000)}:${style}>`;
}

function nextCronUnix() {
  const now = new Date();
  const candidates = [];
  for (const offsetHr of [0, 1]) {
    for (const min of CONFIG.cronMinutes) {
      const d = new Date(now);
      d.setUTCMinutes(min, 0, 0);
      d.setUTCHours(now.getUTCHours() + offsetHr);
      if (d.getTime() > now.getTime() + 15000) candidates.push(d.getTime());
    }
  }
  candidates.sort((a, b) => a - b);
  return Math.floor((candidates[0] || now.getTime() + 1800000) / 1000);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function tokenizeTitle(title) {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/\s+[-|–—]\s+[^-|–—]+$/, "")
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
  return cleaned.split(" ").filter((t) => t.length >= 3 && !stop.has(t));
}

function jaccardSimilarity(a, b) {
  if (a.length < 3 || b.length < 3) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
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
  state.recentTitles.push({ tokens: tokens.slice(0, 20), t: Date.now() });
}

function formatRobux(val) {
  if (val === null || val === undefined) return "—";
  if (val === 0) return "GRATIS (0 R$)";
  return `${Number(val).toLocaleString("en-US")} R$`;
}

function formatDelta(oldVal, newVal) {
  if (typeof oldVal !== "number" || typeof newVal !== "number" || oldVal === 0) return "";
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
// STATE MANAGEMENT (seen.json - backwards compatible v1/v2/v3)
// ============================================================
function defaultState() {
  return {
    meta: {
      initialized: false,
      version: 3,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
      runCount: 0,
      totalSent: 0,
    },
    health: {},
    items: {},
    posts: [],
    recentTitles: [],
  };
}

function loadState() {
  try {
    if (!fs.existsSync(CONFIG.stateFile)) return defaultState();
    const raw = JSON.parse(fs.readFileSync(CONFIG.stateFile, "utf8"));
    return {
      ...defaultState(),
      ...raw,
      meta: {
        ...defaultState().meta,
        ...(raw.meta || {}),
        initialized: Boolean(raw.meta?.initialized ?? raw.initialized),
        version: 3,
      },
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
  if (state.posts.length > CONFIG.limits.maxPosts) {
    state.posts = state.posts.slice(-CONFIG.limits.maxPosts);
  }
  if (state.recentTitles.length > CONFIG.limits.maxRecentTitles) {
    state.recentTitles = state.recentTitles.slice(-CONFIG.limits.maxRecentTitles);
  }
  const entries = Object.entries(state.items);
  if (entries.length > CONFIG.limits.maxItems) {
    entries.sort((a, b) => (a[1].lastSeenAt || 0) - (b[1].lastSeenAt || 0));
    state.items = Object.fromEntries(entries.slice(-CONFIG.limits.maxItems));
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
// HTTP ENGINE
// ============================================================
async function fetchWithRetry(url, options = {}, retries = 2, timeoutMs = CONFIG.timeoutMs) {
  const headers = {
    "User-Agent": CONFIG.userAgent,
    ...(options.headers || {}),
  };

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const waitMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 10000)
            : 1400 * Math.pow(2, attempt);
        await sleep(waitMs);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(1100 * Math.pow(2, attempt));
    }
  }
}

async function fetchHtmlHeadSnippet(url, maxBytes = 65536) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: {
      "User-Agent": CONFIG.userAgent,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    },
    signal: AbortSignal.timeout(CONFIG.enrichTimeoutMs),
  });
  if (!res.ok) return { finalUrl: url, html: "" };
  const ctype = (res.headers.get("content-type") || "").toLowerCase();
  if (!ctype.includes("text/html") && !ctype.includes("application/xhtml")) {
    return { finalUrl: res.url || url, html: "" };
  }

  let html = "";
  const reader = res.body?.getReader?.();
  if (!reader) {
    html = (await res.text()).slice(0, maxBytes);
    return { finalUrl: res.url || url, html };
  }

  const decoder = new TextDecoder("utf-8");
  let readBytes = 0;
  try {
    while (readBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      readBytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return { finalUrl: res.url || url, html };
}

function extractMetaContent(html, key, attr = "property") {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re1 = new RegExp(
    `<meta[^>]*\\s${attr}\\s*=\\s*["']${escaped}["'][^>]*\\scontent\\s*=\\s*["']([^"']+)["'][^>]*>`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]*\\scontent\\s*=\\s*["']([^"']+)["'][^>]*\\s${attr}\\s*=\\s*["']${escaped}["'][^>]*>`,
    "i"
  );
  const m = html.match(re1) || html.match(re2);
  return m ? decodeEntities(m[1]).trim() : "";
}

async function fetchArticleOgMetadata(articleUrl) {
  try {
    const u = new URL(articleUrl);
    if (
      u.hostname.includes("news.google.com") ||
      u.hostname.includes("roblox.com") ||
      u.hostname.includes("github.com")
    ) {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const { finalUrl, html } = await fetchHtmlHeadSnippet(articleUrl);
    if (!html) return null;
    const rawImage =
      extractMetaContent(html, "og:image", "property") ||
      extractMetaContent(html, "og:image:secure_url", "property") ||
      extractMetaContent(html, "twitter:image", "name") ||
      extractMetaContent(html, "twitter:image:src", "name");

    const description =
      extractMetaContent(html, "og:description", "property") ||
      extractMetaContent(html, "description", "name") ||
      extractMetaContent(html, "twitter:description", "name");

    const siteName = extractMetaContent(html, "og:site_name", "property");

    return {
      finalUrl,
      image: safeImageUrl(rawImage, finalUrl),
      description: truncate(stripHtml(description), 420),
      siteName: truncate(stripHtml(siteName), 60),
    };
  } catch {
    return null;
  }
}

// ============================================================
// DISCORD QUEUE & SANITIZER
// ============================================================
function resolveWebhook(route) {
  return WEBHOOKS[route] || WEBHOOKS.default;
}

function sanitizeEmbed(embed) {
  const out = { ...embed };
  if (out.title) out.title = truncate(out.title, 250);
  if (out.description) out.description = truncate(out.description, 1600);
  else delete out.description;

  const validUrl = safeUrl(out.url);
  if (validUrl) out.url = validUrl;
  else delete out.url;

  if (out.author?.name) {
    const author = { name: truncate(out.author.name, 200) };
    const aUrl = safeUrl(out.author.url);
    const aIcon = safeImageUrl(out.author.icon_url);
    if (aUrl) author.url = aUrl;
    if (aIcon) author.icon_url = aIcon;
    out.author = author;
  } else {
    delete out.author;
  }

  if (out.image?.url) {
    const img = safeImageUrl(out.image.url);
    if (img) out.image = { url: img };
    else delete out.image;
  } else {
    delete out.image;
  }

  if (out.thumbnail?.url) {
    const thumb = safeImageUrl(out.thumbnail.url);
    if (thumb && thumb !== out.image?.url) out.thumbnail = { url: thumb };
    else delete out.thumbnail;
  } else {
    delete out.thumbnail;
  }

  if (Array.isArray(out.fields)) {
    out.fields = out.fields
      .filter((f) => f && f.name && f.value !== undefined && f.value !== null && String(f.value).trim() !== "")
      .slice(0, 12)
      .map((f) => ({
        name: truncate(f.name, 250),
        value: truncate(String(f.value), 1000),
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
    const e = payload.embeds?.[0];
    console.log(
      `[DRY-RUN] ${e?.title || payload.content} | img=${Boolean(e?.image?.url)} | fields=${e?.fields?.length || 0}`
    );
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
      const waitMs = Math.ceil((data.retry_after || 2) * 1000) + 450;
      console.warn(`Discord 429 rate-limit, jeda ${waitMs}ms...`);
      await sleep(waitMs);
      continue;
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Discord HTTP ${res.status}: ${truncate(errBody, 250)}`);
    }

    const remaining = res.headers.get("x-ratelimit-remaining");
    const resetAfter = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    if (remaining === "0" && resetAfter > 0) {
      await sleep(Math.min(resetAfter * 1000 + 250, 8000));
    } else {
      await sleep(1100);
    }
    return true;
  }
  return false;
}

// ============================================================
// XML / RSS / ATOM PARSER (Google News, Bing News, YouTube, Blogs)
// ============================================================
function extractTag(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function extractAttr(block, tagName, attrName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<${escaped}\\b[^>]*\\b${attrName}\\s*=\\s*["']([^"']+)["'][^>]*>`, "i");
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : "";
}

function extractAtomLink(block) {
  const matches = block.match(/<link\b[^>]*>/gi) || [];
  let fallback = "";
  for (const tag of matches) {
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const href = decodeEntities(hrefMatch[1]);
    if (/\brel\s*=\s*["']alternate["']/i.test(tag) || !/\brel=/i.test(tag)) {
      return href;
    }
    if (!fallback) fallback = href;
  }
  return fallback || stripHtml(extractTag(block, "link"));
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

    let link = isAtom ? extractAtomLink(block) : stripHtml(extractTag(block, "link"));
    if (!link) {
      const guid = stripHtml(extractTag(block, "guid"));
      if (/^https?:\/\//i.test(guid)) link = guid;
    }
    link = unwrapRedirectUrl(link);

    const rawId =
      stripHtml(extractTag(block, "guid")) ||
      stripHtml(extractTag(block, "id")) ||
      link ||
      title;

    const rawSummary = isAtom
      ? extractTag(block, "summary") ||
        extractTag(block, "content") ||
        extractTag(block, "media:description")
      : extractTag(block, "description") || extractTag(block, "content:encoded");

    const summary = stripHtml(rawSummary);
    const pubDate =
      stripHtml(extractTag(block, "pubDate")) ||
      stripHtml(extractTag(block, "published")) ||
      stripHtml(extractTag(block, "updated")) ||
      "";

    const sourceName =
      stripHtml(extractTag(block, "source")) ||
      stripHtml(extractTag(block, "News:Source")) ||
      stripHtml(extractTag(block, "dc:creator")) ||
      stripHtml(extractTag(block, "author")) ||
      "";
    const sourceUrl = safeUrl(extractAttr(block, "source", "url"));

    // Ambil gambar dari RSS / Bing News:Image / YouTube media:thumbnail / <img> tag
    let rawImage =
      stripHtml(extractTag(block, "News:Image")) ||
      extractAttr(block, "media:thumbnail", "url") ||
      extractAttr(block, "media:content", "url") ||
      extractAttr(block, "enclosure", "url") ||
      "";
    if (!rawImage && rawSummary) {
      const imgMatch = decodeEntities(rawSummary).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
      if (imgMatch) rawImage = imgMatch[1];
    }

    if (title) {
      // Buang suffix " - Nama Media" ganda di Google News jika sama dengan sourceName
      let cleanTitle = title;
      if (sourceName && cleanTitle.endsWith(` - ${sourceName}`)) {
        cleanTitle = cleanTitle.slice(0, -(` - ${sourceName}`).length).trim();
      }

      entries.push({
        id: sha1(normalizeUrlForHash(rawId)),
        title: truncate(cleanTitle, 220),
        link: safeUrl(link),
        summary: truncate(summary, 420),
        pubDate: validIsoDate(pubDate),
        sourceName: truncate(sourceName, 80),
        sourceUrl,
        image: safeImageUrl(rawImage, link),
      });
    }
  }
  return entries;
}

// ============================================================
// CLASSIFIER
// ============================================================
function classifyText(text, fallbackCategory = "news") {
  const s = String(text || "").toLowerCase();
  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased|api dump)\b/.test(s)) {
    return {
      tag: "LEAK / BOCORAN",
      icon: "🚨",
      route: "leaks",
      color: CONFIG.colors.leak,
      priority: 3,
      ping: CONFIG.pings.leak,
    };
  }
  if (/\b(limited|collectible|off[\s-]?sale|on[\s-]?sale|free ugc|ugc drop|catalog|price drop)\b/.test(s)) {
    return {
      tag: "MARKETPLACE",
      icon: "🛒",
      route: "marketplace",
      color: CONFIG.colors.onSale,
      priority: 3,
      ping: "",
    };
  }
  if (/\b(patch notes|patch|update|release|revamp|changelog|beta|hotfix|buff|nerf|new hero)\b/.test(s)) {
    return {
      tag: "UPDATE / PATCH",
      icon: "🔄",
      route: "news",
      color: CONFIG.colors.update,
      priority: 2,
      ping: "",
    };
  }
  const map = {
    leaks: { tag: "INTEL / LEAK", icon: "🕵️", route: "leaks", color: CONFIG.colors.leak, priority: 2 },
    marketplace: { tag: "MARKETPLACE", icon: "🛒", route: "marketplace", color: CONFIG.colors.white, priority: 2 },
    tech: { tag: "ENGINE / TECH", icon: "🧪", route: "tech", color: CONFIG.colors.tech, priority: 1 },
    news: { tag: "NEWS", icon: "📡", route: "news", color: CONFIG.colors.news, priority: 1 },
  };
  return { ...(map[fallbackCategory] || map.news), ping: "" };
}

// ============================================================
// MODUL 1: ROBLOX MARKETPLACE & WATCHLIST
// ============================================================
function creatorProfileUrl(item) {
  if (!item.creatorTargetId) return undefined;
  if (item.creatorType === "Group") {
    return `https://www.roblox.com/groups/${item.creatorTargetId}`;
  }
  return `https://www.roblox.com/users/${item.creatorTargetId}/profile`;
}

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
          description: d.Description || "",
          assetType: d.AssetTypeId,
          price: d.IsForSale ? (d.PriceInRobux ?? 0) : null,
          priceStatus: d.IsForSale ? "For Sale" : "Off Sale",
          creatorName: d.Creator?.Name || "Unknown",
          creatorType: d.Creator?.CreatorType || "User",
          creatorTargetId: d.Creator?.CreatorTargetId || null,
          creatorHasVerifiedBadge: Boolean(d.Creator?.HasVerifiedBadge),
          itemRestrictions: [
            ...(d.IsLimited ? ["Limited"] : []),
            ...(d.IsLimitedUnique ? ["LimitedUnique"] : []),
          ],
          unitsAvailableForConsumption: d.Remaining ?? null,
          _sales: d.Sales ?? null,
          _created: d.Created || null,
          _updated: d.Updated || null,
          _sourceLabel: "Watchlist Asset",
        });
      } catch {
        // skip
      }
      await sleep(250);
    }
    const h = recordHealth(state, "tracked-assets", okCount > 0, okCount, okCount > 0 ? "OK" : "No response");
    report.sources.push({ key: "tracked-assets", label: "Watchlist Assets", ok: okCount > 0, count: okCount, health: h });
  }

  const allItems = [...rawItems.values()];
  if (allItems.length === 0) return [];

  const events = [];
  const now = Date.now();

  for (const item of allItems) {
    const key = `${item.itemType}:${item.id}`;
    const isForSale =
      item.priceStatus !== "Off Sale" && item.price !== null && item.price !== undefined;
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
      if (!isFirstRun && CONFIG.roblox.onlyNotifyNewIfSpecial && !isSpecial) continue;

      events.push({
        group: "marketplace",
        route: "marketplace",
        priority: isSpecial ? 3 : 2,
        itemKey: key,
        ping: "",
        _enrich: { type: "marketplace", item, prev: null, isFirstRun, isUpdate: false, url },
        embed: {
          title: `${isSpecial ? "✨" : "🛒"} ${isFirstRun ? "[Snapshot]" : "Item Baru:"} ${item.name}`,
          url,
          color: isSpecial ? CONFIG.colors.onSale : isForSale ? CONFIG.colors.white : CONFIG.colors.offSale,
          footer: { text: `Akio Intel v${CONFIG.version} • ${item._sourceLabel} • ID ${item.id}` },
          timestamp: new Date().toISOString(),
        },
      });
      continue;
    }

    const statusChanged = prev.status !== status;
    const priceChanged = prev.price !== price;
    const limitedChanged = JSON.stringify(prev.restrictions || []) !== JSON.stringify(restrictions);
    const stockChanged = remaining !== null && prev.remaining !== null && prev.remaining !== remaining;

    state.items[key] = snapshot;
    report.stateChanged = true;

    if (!statusChanged && !priceChanged && !limitedChanged && !stockChanged) continue;

    let headline = "UPDATE ITEM";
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

    events.push({
      group: "marketplace",
      route: "marketplace",
      priority: statusChanged || limitedChanged ? 3 : 2,
      itemKey: key,
      ping,
      _enrich: {
        type: "marketplace",
        item,
        prev,
        isFirstRun: false,
        isUpdate: true,
        statusChanged,
        priceChanged,
        limitedChanged,
        stockChanged,
        url,
      },
      embed: {
        title: `🔔 ${headline}: ${item.name}`,
        url,
        color,
        footer: { text: `Akio Intel v${CONFIG.version} • Status Tracker • ID ${item.id}` },
        timestamp: new Date().toISOString(),
      },
    });
  }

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

      for (const t of topics.slice(0, 15)) {
        const postHash = `df:${t.id}`;
        if (seenSet.has(postHash)) continue;
        seenSet.add(postHash);
        state.posts.push(postHash);
        report.stateChanged = true;

        const title = String(t.title || "").trim();
        if (!title) continue;

        if (feed.filterKeywords) {
          const lower = title.toLowerCase();
          if (!CONFIG.devforum.keywords.some((kw) => lower.includes(kw))) continue;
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
          _enrich: { type: "devforum", topic: t, feedLabel: feed.label, url },
          embed: {
            title: `${cls.icon} ${cls.tag}: ${title}`,
            url,
            color: cls.color,
            author: {
              name: feed.label,
              url: "https://devforum.roblox.com",
              icon_url: faviconForUrl("https://devforum.roblox.com"),
            },
            image: safeImageUrl(t.image_url, "https://devforum.roblox.com")
              ? { url: safeImageUrl(t.image_url, "https://devforum.roblox.com") }
              : undefined,
            fields: [
              {
                name: "Engagement",
                value: `👁 ${t.views ?? 0} • 💬 ${t.reply_count ?? 0} • ❤️ ${t.like_count ?? 0}`,
                inline: true,
              },
              {
                name: "Waktu Posting",
                value: toDiscordTimestamp(t.created_at, "R"),
                inline: true,
              },
            ],
            footer: { text: `Akio Intel v${CONFIG.version} • Roblox DevForum • ID ${t.id}` },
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

  if (CONFIG.github.clientTracker.enabled) {
    const cfg = CONFIG.github.clientTracker;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const commits = await res.json();
      if (!Array.isArray(commits)) throw new Error("Format respons tidak valid");
      const h = recordHealth(state, "client-tracker", true, commits.length, "OK");
      report.sources.push({ key: "client-tracker", label: cfg.label, ok: true, count: commits.length, health: h });

      for (const c of commits.slice(0, 6)) {
        const hash = `ghct:${c.sha.slice(0, 12)}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        const firstLine = String(c.commit?.message || "").split("\n")[0];
        const ogImage = `https://opengraph.githubassets.com/1/${cfg.repo}/commit/${c.sha}`;

        events.push({
          group: "clientTracker",
          route: "tech",
          priority: /version|api|flag|fflag/i.test(firstLine) ? 2 : 1,
          ping: "",
          _enrich: { type: "gh-commit", repo: cfg.repo, sha: c.sha, commit: c },
          embed: {
            title: `🧪 Engine / Deploy: ${truncate(firstLine, 180)}`,
            url: c.html_url,
            color: CONFIG.colors.tech,
            author: {
              name: `${c.commit?.author?.name || "Tracker"} • ${cfg.repo}`,
              url: `https://github.com/${cfg.repo}`,
              icon_url: c.author?.avatar_url || faviconForUrl("https://github.com"),
            },
            description: truncate(c.commit?.message || "", 360),
            image: { url: ogImage },
            fields: [
              { name: "Commit", value: `[\`${c.sha.slice(0, 7)}\`](${c.html_url})`, inline: true },
              { name: "Waktu", value: toDiscordTimestamp(c.commit?.author?.date, "R"), inline: true },
            ],
            footer: { text: `Akio Intel v${CONFIG.version} • GitHub Client Tracker` },
            timestamp: validIsoDate(c.commit?.author?.date),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, "client-tracker", false, 0, err.message);
      report.sources.push({ key: "client-tracker", label: cfg.label, ok: false, count: 0, error: err.message, health: h });
    }
  }

  if (CONFIG.github.luauReleases.enabled) {
    const cfg = CONFIG.github.luauReleases;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      if (!Array.isArray(releases)) throw new Error("Format respons tidak valid");
      const h = recordHealth(state, "luau-releases", true, releases.length, "OK");
      report.sources.push({ key: "luau-releases", label: cfg.label, ok: true, count: releases.length, health: h });

      for (const rel of releases.slice(0, 3)) {
        const hash = `ghluau:${rel.id}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        const ogImage = `https://opengraph.githubassets.com/1/${cfg.repo}/releases/tag/${encodeURIComponent(rel.tag_name)}`;
        const cleanBody = String(rel.body || "Rilis terbaru bahasa scripting Luau.")
          .replace(/\r/g, "")
          .replace(/^#+\s*/gm, "**")
          .replace(/\*\*(.+)$/gm, "**$1**")
          .trim();

        const assetsList = (rel.assets || [])
          .slice(0, 4)
          .map((a) => `• [${a.name}](${a.browser_download_url}) (${formatBytes(a.size)})`)
          .join("\n");

        events.push({
          group: "luau",
          route: "tech",
          priority: 2,
          ping: "",
          embed: {
            title: `⚡ Luau Release: ${rel.name || rel.tag_name}`,
            url: rel.html_url,
            color: CONFIG.colors.update,
            author: {
              name: `${rel.author?.login || "luau-lang"} • ${cfg.repo}`,
              url: `https://github.com/${cfg.repo}/releases`,
              icon_url: rel.author?.avatar_url || faviconForUrl("https://github.com"),
            },
            description: truncate(cleanBody, 750),
            image: { url: ogImage },
            fields: [
              { name: "Versi / Tag", value: `\`${rel.tag_name}\``, inline: true },
              { name: "Tipe", value: rel.prerelease ? "Pre-release" : "Stabil", inline: true },
              { name: "Dirilis", value: toDiscordTimestamp(rel.published_at, "R"), inline: true },
              ...(assetsList ? [{ name: "Download Assets", value: assetsList, inline: false }] : []),
            ],
            footer: { text: `Akio Intel v${CONFIG.version} • GitHub Releases` },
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
// MODUL 4: UNIVERSAL RSS / ATOM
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

      let perFeedCandidates = 0;
      for (const entry of entries.slice(0, 12)) {
        const hash = `rss:${feed.key}:${entry.id}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        if (isDuplicateTitle(state, entry.title)) continue;
        rememberTitle(state, entry.title);

        if (isFirstRun && perFeedCandidates >= 2) continue;

        const cls = classifyText(`${entry.title} ${entry.summary}`, feed.category);
        const iconUrl = faviconForUrl(entry.sourceUrl || entry.link);
        const desc =
          entry.summary && entry.summary.toLowerCase() !== entry.title.toLowerCase()
            ? entry.summary
            : "";

        events.push({
          group: "rss",
          feedKey: feed.key,
          route: cls.route,
          priority: cls.priority + (entry.image ? 0.5 : 0),
          ping: cls.ping,
          _enrich: { type: "rss", entry, feed },
          embed: {
            title: `${cls.icon} [${cls.tag}] ${entry.title}`,
            url: entry.link,
            color: cls.color,
            author: {
              name: entry.sourceName || feed.label,
              url: entry.sourceUrl || entry.link,
              icon_url: iconUrl,
            },
            description: desc ? `${desc}\n\n[🔗 Baca Selengkapnya](${entry.link || ""})` : undefined,
            image: entry.image ? { url: entry.image } : undefined,
            fields: [
              { name: "Kategori / Feed", value: feed.label, inline: true },
              { name: "Terbit", value: toDiscordTimestamp(entry.pubDate, "R"), inline: true },
              ...(entry.sourceName
                ? [
                    {
                      name: "Penerbit",
                      value: entry.sourceUrl
                        ? `[${entry.sourceName}](${entry.sourceUrl})`
                        : entry.sourceName,
                      inline: true,
                    },
                  ]
                : []),
            ],
            footer: { text: `Akio Intel v${CONFIG.version} • ${cls.tag}` },
            timestamp: entry.pubDate,
          },
        });
        perFeedCandidates++;
      }
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, ok: false, count: 0, error: err.message, health: h });
    }
  }
  return events;
}

// ============================================================
// ENRICHMENT ENGINE (Hanya dijalankan untuk pesan yang TERPILIH!)
// ============================================================
async function fetchRobloxThumbnails(items) {
  const assetIds = [];
  const bundleIds = [];
  for (const it of items) {
    if (it.itemType === "Bundle") bundleIds.push(it.id);
    else assetIds.push(it.id);
  }
  const map = new Map();
  const tasks = [];

  if (assetIds.length > 0) {
    const url = `https://thumbnails.roblox.com/v1/assets?assetIds=${[...new Set(assetIds)].slice(0, 50).join(",")}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`;
    tasks.push(
      fetchWithRetry(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          for (const d of j?.data || []) {
            if (d.targetId && d.imageUrl) map.set(`Asset:${d.targetId}`, d.imageUrl);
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
        .then((j) => {
          for (const d of j?.data || []) {
            if (d.targetId && d.imageUrl) map.set(`Bundle:${d.targetId}`, d.imageUrl);
          }
        })
        .catch(() => {})
    );
  }
  await Promise.all(tasks);
  return map;
}

async function enrichMarketplaceEvents(events) {
  const mpEvents = events.filter((e) => e._enrich?.type === "marketplace");
  if (mpEvents.length === 0) return;

  const items = mpEvents.map((e) => e._enrich.item);
  const thumbMap = await fetchRobloxThumbnails(items);

  for (const ev of mpEvents.slice(0, CONFIG.limits.maxMarketplaceEnrich)) {
    const ctx = ev._enrich;
    const item = ctx.item;
    let detail = null;

    // Tarik detail Economy API untuk Asset agar dapat deskripsi lengkap, sales, tanggal rilis & update
    if (item.itemType === "Asset" && !item._created) {
      try {
        const res = await fetchWithRetry(
          `https://economy.roblox.com/v2/assets/${item.id}/details`,
          { headers: { Accept: "application/json" } },
          1,
          CONFIG.enrichTimeoutMs
        );
        if (res.ok) detail = await res.json();
      } catch {
        // fallback ke data catalog
      }
      await sleep(180);
    }

    const description = truncate(
      stripHtml(detail?.Description || item.description || ""),
      380
    );
    const creatorName = detail?.Creator?.Name || item.creatorName || "Roblox";
    const verified = Boolean(detail?.Creator?.HasVerifiedBadge ?? item.creatorHasVerifiedBadge);
    const creatorType = detail?.Creator?.CreatorType || item.creatorType || "User";
    const creatorTargetId = detail?.Creator?.CreatorTargetId || item.creatorTargetId;
    const cUrl = creatorProfileUrl({ creatorType, creatorTargetId });
    const assetTypeLabel =
      item.itemType === "Bundle"
        ? "Bundle"
        : ASSET_TYPE_MAP[detail?.AssetTypeId || item.assetType] || `Asset #${detail?.AssetTypeId || item.assetType || "?"}`;

    const isForSale =
      (detail ? Boolean(detail.IsForSale) : item.priceStatus !== "Off Sale") &&
      (detail ? detail.PriceInRobux !== null && detail.PriceInRobux !== undefined : item.price !== null && item.price !== undefined);
    const price = detail ? (detail.IsForSale ? (detail.PriceInRobux ?? 0) : null) : (item.price ?? null);
    const status = isForSale ? "On Sale" : "Off Sale";
    const restrictions = Array.isArray(item.itemRestrictions) ? item.itemRestrictions : [];
    const remaining =
      detail?.Remaining ??
      (typeof item.unitsAvailableForConsumption === "number" ? item.unitsAvailableForConsumption : null);
    const totalQty = typeof item.totalQuantity === "number" ? item.totalQuantity : null;
    const resale =
      typeof item.lowestResalePrice === "number" && item.lowestResalePrice > 0
        ? item.lowestResalePrice
        : null;
    const sales = detail?.Sales ?? item._sales ?? null;
    const favorites = typeof item.favoriteCount === "number" ? item.favoriteCount : null;
    const createdAt = detail?.Created || item._created;
    const updatedAt = detail?.Updated || item._updated;

    const linksLine = [
      `[🛒 Halaman Item](${ctx.url})`,
      cUrl ? `[👤 Creator](${cUrl})` : null,
    ]
      .filter(Boolean)
      .join("  •  ");

    ev.embed.author = {
      name: `${creatorName}${verified ? " ✓" : ""} • ${assetTypeLabel}`,
      url: cUrl || ctx.url,
      icon_url: faviconForUrl("https://www.roblox.com"),
    };

    ev.embed.description = description
      ? `${description}\n\n${linksLine}`
      : linksLine;

    const fields = [];
    if (ctx.isUpdate && ctx.prev) {
      fields.push({
        name: "Status",
        value: ctx.statusChanged ? `${ctx.prev.status} → **${status}**` : status,
        inline: true,
      });
      fields.push({
        name: "Harga",
        value: ctx.priceChanged
          ? `${formatRobux(ctx.prev.price)} → **${formatRobux(price)}**${formatDelta(ctx.prev.price, price)}`
          : formatRobux(price),
        inline: true,
      });
    } else {
      fields.push({ name: "Status", value: status, inline: true });
      fields.push({ name: "Harga", value: formatRobux(price), inline: true });
    }

    fields.push({ name: "Tipe", value: restrictions.length ? `${assetTypeLabel} (${restrictions.join(", ")})` : assetTypeLabel, inline: true });

    if (resale !== null) {
      fields.push({ name: "Lowest Resale", value: formatRobux(resale), inline: true });
    }
    if (remaining !== null) {
      fields.push({
        name: "Sisa Stok",
        value: totalQty ? `${remaining.toLocaleString("en-US")} / ${totalQty.toLocaleString("en-US")}` : remaining.toLocaleString("en-US"),
        inline: true,
      });
    }
    if (sales !== null) {
      fields.push({ name: "Total Terjual", value: Number(sales).toLocaleString("en-US"), inline: true });
    }
    if (favorites !== null) {
      fields.push({ name: "Favorit", value: `⭐ ${favorites.toLocaleString("en-US")}`, inline: true });
    }
    if (createdAt) {
      fields.push({ name: "Dibuat", value: toDiscordTimestamp(createdAt, "R"), inline: true });
    }
    if (updatedAt) {
      fields.push({ name: "Update Terakhir", value: toDiscordTimestamp(updatedAt, "R"), inline: true });
    }

    ev.embed.fields = fields;

    const imgUrl = thumbMap.get(ev.itemKey);
    if (imgUrl) {
      // Gunakan embed.image agar preview item tampil BESAR di Discord
      ev.embed.image = { url: imgUrl };
    }
  }
}

async function enrichDevForumEvents(events) {
  const dfEvents = events.filter((e) => e._enrich?.type === "devforum");
  for (const ev of dfEvents.slice(0, CONFIG.limits.maxDevForumEnrich)) {
    const t = ev._enrich.topic;
    try {
      const res = await fetchWithRetry(
        `https://devforum.roblox.com/t/${t.id}.json`,
        { headers: { Accept: "application/json" } },
        1,
        CONFIG.enrichTimeoutMs
      );
      if (!res.ok) continue;
      const data = await res.json();
      const firstPost = data?.post_stream?.posts?.[0];
      if (!firstPost) continue;

      const cooked = String(firstPost.cooked || "");
      const excerpt = truncate(stripHtml(cooked), 580);
      if (excerpt) {
        ev.embed.description = `${excerpt}\n\n[📖 Baca Thread Lengkap](${ev._enrich.url})`;
      }

      // Ambil avatar author asli
      if (firstPost.avatar_template) {
        const avatar = safeImageUrl(
          firstPost.avatar_template.replace("{size}", "128"),
          "https://devforum.roblox.com"
        );
        if (avatar) {
          ev.embed.author = {
            name: `${firstPost.display_username || firstPost.username} • ${ev._enrich.feedLabel}`,
            url: `https://devforum.roblox.com/u/${firstPost.username}`,
            icon_url: avatar,
          };
        }
      }

      // Cari gambar utama dari post jika belum ada image_url
      if (!ev.embed.image?.url) {
        let img = safeImageUrl(data?.image_url, "https://devforum.roblox.com");
        if (!img) {
          const imgMatches = cooked.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi);
          for (const m of imgMatches) {
            const fullTag = m[0];
            if (/class=["'][^"']*(emoji|avatar)/i.test(fullTag)) continue;
            const candidate = safeImageUrl(m[1], "https://devforum.roblox.com");
            if (candidate) {
              img = candidate;
              break;
            }
          }
        }
        if (img) ev.embed.image = { url: img };
      }

      // Tambahkan tags & detail reply
      const tags = Array.isArray(data?.tags) ? data.tags.slice(0, 5) : [];
      if (tags.length > 0) {
        ev.embed.fields.push({
          name: "Tags",
          value: tags.map((tag) => `\`#${tag}\``).join(" "),
          inline: false,
        });
      }
    } catch {
      // skip gracefully
    }
    await sleep(180);
  }
}

async function enrichGitHubCommits(events) {
  const ghEvents = events.filter((e) => e._enrich?.type === "gh-commit");
  for (const ev of ghEvents.slice(0, 3)) {
    const { repo, sha } = ev._enrich;
    try {
      const res = await fetchWithRetry(
        `https://api.github.com/repos/${repo}/commits/${sha}`,
        { headers: githubHeaders() },
        1,
        CONFIG.enrichTimeoutMs
      );
      if (!res.ok) continue;
      const d = await res.json();
      const files = Array.isArray(d.files) ? d.files : [];
      if (d.stats) {
        ev.embed.fields.push({
          name: "Diff Stats",
          value: `📁 ${files.length} file • \`+${d.stats.additions ?? 0}\` / \`-${d.stats.deletions ?? 0}\``,
          inline: true,
        });
      }
      if (files.length > 0) {
        const preview = files
          .slice(0, 5)
          .map((f) => `• \`${f.filename}\` (+${f.additions}/-${f.deletions})`)
          .join("\n");
        const more = files.length > 5 ? `\n*...dan ${files.length - 5} file lainnya*` : "";
        ev.embed.fields.push({
          name: "File Berubah",
          value: preview + more,
          inline: false,
        });
      }
    } catch {
      // ignore
    }
  }
}

async function enrichRssArticles(events) {
  const rssEvents = events.filter((e) => e._enrich?.type === "rss");
  let ogFetched = 0;

  for (const ev of rssEvents) {
    const { entry } = ev._enrich;
    if (!entry.link) continue;

    // Jika sudah ada image + summary memadai, tidak perlu scrape artikel
    const needsImage = !ev.embed.image?.url;
    const needsSummary = !entry.summary || entry.summary.length < 70;
    if (!needsImage && !needsSummary) continue;
    if (ogFetched >= CONFIG.limits.maxArticleOgEnrich) break;

    ogFetched++;
    const og = await fetchArticleOgMetadata(entry.link);
    if (!og) continue;

    if (needsImage && og.image) {
      ev.embed.image = { url: og.image };
    }
    if (needsSummary && og.description) {
      ev.embed.description = `${og.description}\n\n[🔗 Baca Selengkapnya](${og.finalUrl || entry.link})`;
    }
    if (og.siteName && (!entry.sourceName || entry.sourceName === ev._enrich.feed.label)) {
      ev.embed.author.name = og.siteName;
    }
  }
}

async function enrichSelectedEvents(events) {
  await Promise.allSettled([
    enrichMarketplaceEvents(events),
    enrichDevForumEvents(events),
    enrichGitHubCommits(events),
    enrichRssArticles(events),
  ]);
}

// ============================================================
// SELEKTOR BALANCED
// ============================================================
function selectEventsForDispatch(allEvents, isFirstRun) {
  if (!isFirstRun) {
    return allEvents
      .sort((a, b) => b.priority - a.priority)
      .slice(0, CONFIG.normalRun.maxTotalMessages);
  }

  const selected = [];
  const quotas = CONFIG.firstRun.quotaPerGroup;
  const byGroup = new Map();
  for (const ev of allEvents) {
    if (!byGroup.has(ev.group)) byGroup.set(ev.group, []);
    byGroup.get(ev.group).push(ev);
  }

  for (const [group, quota] of Object.entries(quotas)) {
    const pool = (byGroup.get(group) || []).sort((a, b) => b.priority - a.priority);
    if (group === "rss") {
      const byFeed = new Map();
      for (const item of pool) {
        if (!byFeed.has(item.feedKey)) byFeed.set(item.feedKey, []);
        byFeed.get(item.feedKey).push(item);
      }
      const feedKeys = [...byFeed.keys()];
      let round = 0;
      let added = 0;
      while (added < quota && feedKeys.length > 0) {
        let pushed = false;
        for (const fk of feedKeys) {
          if (added >= quota) break;
          const bucket = byFeed.get(fk);
          if (bucket && bucket[round]) {
            selected.push(bucket[round]);
            added++;
            pushed = true;
          }
        }
        if (!pushed) break;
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
function buildFirstRunSnapshotEmbed(report, toSend, totalDetected) {
  const okCount = report.sources.filter((s) => s.ok).length;
  const imgCount = toSend.filter((e) => Boolean(e.embed?.image?.url)).length;
  const lines = report.sources.map((s) =>
    s.ok
      ? `✅ **${s.label}** — ${s.count} data`
      : `❌ **${s.label}** — ${truncate(s.error || "Error", 42)}`
  );

  return {
    title: `🟢 Akio Multi-Feed Watcher v${CONFIG.version} — Active`,
    color: CONFIG.colors.dark,
    description:
      `Webhook aktif dengan enrichment detail & **preview gambar besar**.\n` +
      `Mengirim **${toSend.length}** sampel live (**${imgCount}** dilengkapi gambar) dari **${totalDetected}** entri awal.`,
    fields: [
      {
        name: `Status Sumber (${okCount}/${report.sources.length} Online)`,
        value: lines.length ? lines.join("\n") : "Tidak ada sumber aktif.",
        inline: false,
      },
      {
        name: "Jadwal Otomatis Berikutnya",
        value: `<t:${nextCronUnix()}:R> (rutin menit \`:17\` & \`:47\`)`,
        inline: true,
      },
      {
        name: "Total Run / Terkirim",
        value: `Run #${(report.runCount || 0) + 1}`,
        inline: true,
      },
      {
        name: "Routing Channel",
        value: [
          `Default: ✅`,
          `Marketplace: ${WEBHOOKS.marketplace ? "Dedicated" : "→ Default"}`,
          `Leaks: ${WEBHOOKS.leaks ? "Dedicated" : "→ Default"}`,
          `News: ${WEBHOOKS.news ? "Dedicated" : "→ Default"}`,
          `Tech: ${WEBHOOKS.tech ? "Dedicated" : "→ Default"}`,
        ].join(" • "),
        inline: false,
      },
    ],
    footer: { text: `Akio Intel v${CONFIG.version} • Run berikutnya otomatis hanya mengirim update baru.` },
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
    footer: { text: `Akio Intel v${CONFIG.version} • Health Monitor` },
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
    `=== Akio Multi-Feed Watcher v${CONFIG.version} | mode=${isFirstRun ? "FIRST_RUN" : "NORMAL"} | dryRun=${DRY_RUN} ===`
  );

  const report = {
    sources: [],
    stateChanged: false,
    runCount: state.meta.runCount || 0,
  };

  const results = await Promise.allSettled([
    collectMarketplace(state, isFirstRun, report),
    collectDevForum(state, isFirstRun, report),
    collectGitHub(state, isFirstRun, report),
    collectRssFeeds(state, isFirstRun, report),
  ]);

  const allEvents = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) allEvents.push(...r.value);
    else if (r.status === "rejected") console.error("Module error:", r.reason);
  }

  const toSend = selectEventsForDispatch(allEvents, isFirstRun);

  // Enrichment gambar besar + metadata mendalam khusus untuk event terpilih
  if (toSend.length > 0) {
    console.log(`Enriching ${toSend.length} event terpilih (detail + gambar)...`);
    await enrichSelectedEvents(toSend);
  }

  let sentCount = 0;

  if (isFirstRun && CONFIG.firstRun.sendSnapshotEmbed) {
    try {
      const snap = sanitizeEmbed(buildFirstRunSnapshotEmbed(report, toSend, allEvents.length));
      await sendDiscordWebhook(resolveWebhook("default"), {
        username: CONFIG.botName,
        embeds: [snap],
      });
      sentCount++;
    } catch (err) {
      console.error("Gagal kirim snapshot first-run:", err.message);
    }
  }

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

  const newlyAlerted = report.sources.filter(
    (s) => !s.ok && s.health.consecutiveFailures === CONFIG.normalRun.alertAfterConsecutiveFailures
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

  state.meta.initialized = true;
  state.meta.lastRunAt = new Date().toISOString();
  state.meta.runCount = (state.meta.runCount || 0) + 1;
  state.meta.totalSent = (state.meta.totalSent || 0) + sentCount;

  if (!DRY_RUN) saveState(state);

  const imgTotal = toSend.filter((e) => Boolean(e.embed?.image?.url)).length;
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `Selesai dalam ${elapsed}s | sumber=${report.sources.length} | kandidat=${allEvents.length} | terkirim=${sentCount} | ber-gambar=${imgTotal}`
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
