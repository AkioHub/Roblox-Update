// watcher.js - Akio Roblox Intel Watcher v4.0 (Node.js 20+, Zero Dependencies)
// 100% Roblox-Only: Katalog, Developer, Map/Experiences, Leak, Engine, News
// Uses Discord webhook's own name/avatar (no username/avatar_url override)
// Generates feed.json for GitHub Pages interactive filter dashboard + EN/ID toggle

"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const CLI_ARGS = new Set(process.argv.slice(2));
const DRY_RUN = CLI_ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN =
  CLI_ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// WEBHOOK & ENVIRONMENT (Nama & Avatar ikut settingan Discord!)
// ============================================================
const WEBHOOKS = {
  default: (process.env.DISCORD_WEBHOOK_URL || "").trim(),
  katalog: (process.env.WEBHOOK_KATALOG || process.env.WEBHOOK_MARKETPLACE || "").trim(),
  developer: (process.env.WEBHOOK_DEVELOPER || "").trim(),
  map: (process.env.WEBHOOK_MAP || "").trim(),
  leak: (process.env.WEBHOOK_LEAKS || "").trim(),
  engine: (process.env.WEBHOOK_ENGINE || process.env.WEBHOOK_TECH || "").trim(),
  news: (process.env.WEBHOOK_NEWS || "").trim(),
};

if (!DRY_RUN && !WEBHOOKS.default) {
  console.error("ERROR: DISCORD_WEBHOOK_URL belum diset di GitHub Secrets / env.");
  process.exit(1);
}

const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || "").trim();

function detectDashboardUrl() {
  if (process.env.DASHBOARD_URL) {
    return process.env.DASHBOARD_URL.trim().replace(/\/+$/, "") + "/";
  }
  const repo = (process.env.GITHUB_REPOSITORY || "AkioHub/Roblox-Update").trim();
  const [owner, name] = repo.split("/");
  if (owner && name) {
    return `https://${owner.toLowerCase()}.github.io/${name}/`;
  }
  return "https://akiohub.github.io/Roblox-Update/";
}

// ============================================================
// KONFIGURASI UTAMA (v4.0 - Khusus Roblox)
// ============================================================
const CONFIG = {
  version: "4.0",
  stateFile: "seen.json",
  feedFile: "feed.json",
  dashboardUrl: detectDashboardUrl(),
  userAgent:
    "Mozilla/5.0 (compatible; RobloxIntelWatcher/4.0; +https://github.com/AkioHub/Roblox-Update)",
  timeoutMs: 12000,
  enrichTimeoutMs: 7000,
  cronMinutes: [17, 47],

  // Aktifkan terjemahan otomatis ke Bahasa Indonesia (Google Translate public endpoint)
  translate: {
    enabled: true,
    targetLang: "id",
    maxCallsPerRun: 28,
    delayMs: 140,
  },

  // Pengaturan Run Pertama (langsung tampil seimbang semua kategori di DC)
  firstRun: {
    sendSnapshotEmbed: true,
    maxTotalMessages: 14,
    quotaPerCategory: {
      katalog: 3,
      developer: 3,
      map: 3,
      leak: 2,
      engine: 1,
      news: 2,
    },
  },

  normalRun: {
    maxTotalMessages: 16,
    similarityThreshold: 0.72,
    alertAfterConsecutiveFailures: 3,
  },

  limits: {
    maxItems: 1000,
    maxPosts: 1800,
    maxRecentTitles: 350,
    maxFeedArchive: 150,
    maxMarketplaceEnrich: 10,
    maxDevForumEnrich: 6,
    maxArticleOgEnrich: 8,
  },

  // Monochrome dark + aksen fungsional
  colors: {
    dark: 0x18181b,
    white: 0xf4f4f5,
    onSale: 0x22c55e,
    offSale: 0xef4444,
    priceDrop: 0x10b981,
    priceUp: 0xf97316,
    leak: 0xf59e0b,
    developer: 0x3b82f6,
    map: 0x06b6d4,
    engine: 0x71717a,
    news: 0xe4e4e7,
    alert: 0xdc2626,
  },

  // Role ping opsional (kosongkan jika tidak mau ping)
  pings: {
    leak: "",
    onSaleTransition: "",
  },

  // 1. KATALOG / MARKETPLACE & WATCHLIST ASSET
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
      {
        key: "catalog-accessories",
        label: "Accessories / UGC Terbaru",
        url: "https://catalog.roblox.com/v1/search/items/details?Category=11&SortType=3&Limit=15&IncludeNotForSale=true",
      },
      {
        key: "catalog-free",
        label: "Item Gratis (0 Robux)",
        url: "https://catalog.roblox.com/v1/search/items/details?Category=1&MaxPrice=0&SortType=3&Limit=10&IncludeNotForSale=false",
      },
    ],
    // Asset ID spesifik untuk diawasi ketat off-sale <-> on-sale / stok (contoh: [1028606, 1365767])
    trackedAssetIds: [],
    onlyNotifyNewIfSpecial: false,

    // Place ID Map / Experience Roblox untuk dipantau update & statistiknya
    // Contoh: [9872472334, 2753915549]
    trackedPlaceIds: [],
    mapPlayerSpikePercent: 50,
    mapPlayerSpikeMinAbs: 300,
  },

  // 2. DEVELOPER (DevForum Resmi)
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
        key: "devforum-announcements",
        label: "DevForum Announcements",
        url: "https://devforum.roblox.com/c/updates/announcements/36.json",
        filterKeywords: false,
      },
      {
        key: "devforum-release-notes",
        label: "DevForum Release Notes",
        url: "https://devforum.roblox.com/c/updates/release-notes/62.json",
        filterKeywords: false,
      },
      {
        key: "devforum-latest",
        label: "DevForum Latest (Filtered)",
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
      "luau",
    ],
  },

  // 3. GITHUB (Engine Tracker, Creator Docs, Luau)
  github: {
    clientTracker: {
      enabled: true,
      category: "engine",
      repo: "MaximumADHD/Roblox-Client-Tracker",
      label: "Roblox Client Tracker",
      url: "https://api.github.com/repos/MaximumADHD/Roblox-Client-Tracker/commits?per_page=8",
    },
    creatorDocs: {
      enabled: true,
      category: "developer",
      repo: "Roblox/creator-docs",
      label: "Roblox Creator Docs",
      url: "https://api.github.com/repos/Roblox/creator-docs/commits?per_page=6",
    },
    luauReleases: {
      enabled: true,
      category: "developer",
      repo: "luau-lang/luau",
      label: "Luau Releases",
      url: "https://api.github.com/repos/luau-lang/luau/releases?per_page=3",
    },
  },

  // 4. RSS / ATOM FEEDS (100% KHUSUS ROBLOX)
  rssFeeds: [
    {
      key: "roblox-blog",
      label: "Official Roblox Blog",
      category: "news",
      enabled: true,
      url: "https://blog.roblox.com/feed/",
    },
    {
      key: "bing-roblox-leak",
      label: "Roblox Leaks & Limited (Img)",
      category: "leak",
      enabled: true,
      url: "https://www.bing.com/news/search?q=Roblox+(leak+OR+upcoming+OR+limited+OR+UGC+OR+datamine)&format=rss",
    },
    {
      key: "bing-roblox-map",
      label: "Roblox Map & Game Updates (Img)",
      category: "map",
      enabled: true,
      url: "https://www.bing.com/news/search?q=Roblox+(game+update+OR+patch+notes+OR+new+update+OR+event+OR+codes)&format=rss",
    },
    {
      key: "gnews-roblox-leak",
      label: "Roblox Leaks & Rumors (EN)",
      category: "leak",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(leak+OR+leaks+OR+upcoming+OR+limited+OR+%22free+ugc%22+OR+datamine)&hl=en-US&gl=US&ceid=US:en",
    },
    {
      key: "gnews-roblox-map",
      label: "Roblox Map Updates & Codes (EN)",
      category: "map",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(%22patch+notes%22+OR+%22new+update%22+OR+event+OR+%22redeem+codes%22+OR+update)&hl=en-US&gl=US&ceid=US:en",
    },
    {
      key: "gnews-roblox-id",
      label: "Berita & Update Roblox (ID)",
      category: "news",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(update+OR+event+OR+kode+OR+redeem+OR+item+OR+limited+OR+map)&hl=id&gl=ID&ceid=ID:id",
    },
    {
      key: "gnews-roblox-dev",
      label: "Roblox Studio, Creator & Marketplace",
      category: "developer",
      enabled: true,
      url: "https://news.google.com/rss/search?q=roblox+(studio+OR+creator+OR+marketplace+OR+robux+OR+developer)&hl=en-US&gl=US&ceid=US:en",
    },
    // Slot custom (YouTube leaker/dev channel RSS atau blog Roblox favorit)
    {
      key: "custom-roblox-feed",
      label: "Custom Roblox Feed",
      category: "leak",
      enabled: false,
      url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC_REPLACE_ME",
    },
  ],
};

const CATEGORY_META = {
  katalog: { label: "Katalog", icon: "🛒", color: CONFIG.colors.onSale },
  developer: { label: "Developer", icon: "👨‍💻", color: CONFIG.colors.developer },
  map: { label: "Map", icon: "🗺️", color: CONFIG.colors.map },
  leak: { label: "Leak", icon: "🚨", color: CONFIG.colors.leak },
  engine: { label: "Engine", icon: "🧪", color: CONFIG.colors.engine },
  news: { label: "News", icon: "📰", color: CONFIG.colors.news },
};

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

function tokenizeTitle(title) {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/\s+[-|–—]\s+[^-|–—]+$/, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const stop = new Set([
    "the", "and", "for", "with", "that", "from", "this", "your", "new", "how",
    "are", "will", "have", "dan", "yang", "ini", "itu", "untuk", "dari", "dengan",
    "pada", "bisa", "akan", "ada", "di", "ke",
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

// ============================================================
// TRANSLATION ENGINE (Auto-translate EN -> ID + 1-Tap Link)
// ============================================================
let translateCallsUsed = 0;

function isLikelyIndonesian(text) {
  const s = ` ${String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ")} `;
  const markers = [
    " yang ", " dan ", " ini ", " itu ", " untuk ", " dari ", " dengan ",
    " pada ", " bisa ", " akan ", " ada ", " terbaru ", " cara ", " gratis ",
    " kode ", " pemain ", " bocoran ", " fitur ", " harga ", " baru ", " simak ",
    " daftar ", " rilis ", " tidak ", " sudah ", " karena ", " dalam ",
  ];
  let hits = 0;
  for (const m of markers) if (s.includes(m)) hits++;
  const words = s.trim().split(/\s+/).length;
  return hits >= 2 || (words <= 6 && hits >= 1);
}

async function translateToId(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text || text.length < 4) return text;
  if (!CONFIG.translate.enabled) return text;
  if (isLikelyIndonesian(text)) return text;
  if (translateCallsUsed >= CONFIG.translate.maxCallsPerRun) return "";

  translateCallsUsed++;
  try {
    const query = truncate(text, 420);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${CONFIG.translate.targetLang}&dt=t&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": CONFIG.userAgent },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return "";
    const json = await res.json();
    if (!Array.isArray(json?.[0])) return "";
    const translated = json[0].map((chunk) => (Array.isArray(chunk) ? chunk[0] || "" : "")).join("").trim();
    await sleep(CONFIG.translate.delayMs);
    if (!translated || translated.toLowerCase() === query.toLowerCase()) return "";
    return translated;
  } catch {
    return "";
  }
}

function buildTranslateLink(articleUrl, fallbackText) {
  try {
    if (articleUrl) {
      const u = new URL(articleUrl);
      // Untuk halaman langsung (bukan wrapper redirect Google News), translate seluruh halaman
      if (
        !u.hostname.includes("news.google.com") &&
        !u.hostname.includes("roblox.com") &&
        !u.hostname.includes("github.com")
      ) {
        return `https://translate.google.com/translate?sl=auto&tl=id&u=${encodeURIComponent(articleUrl)}`;
      }
    }
  } catch {
    // fallback ke translate teks
  }
  const q = truncate(String(fallbackText || "").replace(/\s+/g, " ").trim(), 120);
  return `https://translate.google.com/?sl=auto&tl=id&text=${encodeURIComponent(q)}`;
}

function buildFilterActionBar(translateUrl) {
  const base = CONFIG.dashboardUrl;
  return [
    `[🌐 Translate ID](${translateUrl})`,
    `[⚡ Terbaru](${base})`,
    `[🛒 Katalog](${base}?cat=katalog)`,
    `[👨‍💻 Dev](${base}?cat=developer)`,
    `[🗺️ Map](${base}?cat=map)`,
    `[🚨 Leak](${base}?cat=leak)`,
    `[🧪 Engine](${base}?cat=engine)`,
  ].join(" • ");
}

// ============================================================
// STATE & FEED ARCHIVE (seen.json + feed.json)
// ============================================================
function defaultState() {
  return {
    meta: {
      initialized: false,
      version: 4,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
      runCount: 0,
      totalSent: 0,
    },
    health: {},
    items: {},
    maps: {},
    placeToUniverse: {},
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
        version: 4,
      },
      health: raw.health || {},
      items: raw.items || {},
      maps: raw.maps || {},
      placeToUniverse: raw.placeToUniverse || {},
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

function loadExistingFeed() {
  try {
    if (!fs.existsSync(CONFIG.feedFile)) return { items: [] };
    const raw = JSON.parse(fs.readFileSync(CONFIG.feedFile, "utf8"));
    return { items: Array.isArray(raw?.items) ? raw.items : [] };
  } catch {
    return { items: [] };
  }
}

function saveFeedArchive(newFeedItems, report, state) {
  const existing = loadExistingFeed();
  const byId = new Map();

  for (const item of existing.items) {
    if (item && item.id) byId.set(item.id, item);
  }
  for (const item of newFeedItems) {
    if (item && item.id) byId.set(item.id, item);
  }

  const merged = [...byId.values()]
    .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
    .slice(0, CONFIG.limits.maxFeedArchive);

  const byCategory = { katalog: 0, developer: 0, map: 0, leak: 0, engine: 0, news: 0 };
  for (const it of merged) {
    if (byCategory[it.category] !== undefined) byCategory[it.category]++;
  }

  const out = {
    version: 4,
    updatedAt: new Date().toISOString(),
    nextRunUnix: nextCronUnix(),
    dashboardUrl: CONFIG.dashboardUrl,
    runCount: state.meta.runCount,
    stats: {
      totalItems: merged.length,
      sourcesOk: report.sources.filter((s) => s.ok).length,
      sourcesTotal: report.sources.length,
      byCategory,
    },
    sources: report.sources.map((s) => ({
      key: s.key,
      label: s.label,
      category: s.category,
      ok: s.ok,
      count: s.count,
      error: s.error || null,
    })),
    items: merged,
  };

  fs.writeFileSync(CONFIG.feedFile, JSON.stringify(out, null, 2));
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
  const headers = { "User-Agent": CONFIG.userAgent, ...(options.headers || {}) };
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
  const reader = res.body?.getReader?.();
  if (!reader) return { finalUrl: res.url || url, html: (await res.text()).slice(0, maxBytes) };

  const decoder = new TextDecoder("utf-8");
  let html = "";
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
      description: truncate(stripHtml(description), 400),
      siteName: truncate(stripHtml(siteName), 60),
    };
  } catch {
    return null;
  }
}

// ============================================================
// DISCORD WEBHOOK SENDER (TANPA override username / avatar_url!)
// ============================================================
function resolveWebhook(category) {
  return WEBHOOKS[category] || WEBHOOKS.default;
}

function sanitizeEmbed(embed) {
  const out = { ...embed };
  if (out.title) out.title = truncate(out.title, 245);
  if (out.description) out.description = truncate(out.description, 1750);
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
        name: truncate(f.name, 245),
        value: truncate(String(f.value), 980),
        inline: Boolean(f.inline),
      }));
  }

  if (out.footer?.text) out.footer = { text: truncate(out.footer.text, 480) };
  return out;
}

async function sendDiscordWebhook(webhookUrl, payload) {
  // Pastikan nama & avatar webhook selalu bawaan Discord
  const cleanPayload = { ...payload };
  delete cleanPayload.username;
  delete cleanPayload.avatar_url;

  if (DRY_RUN) {
    const e = cleanPayload.embeds?.[0];
    console.log(
      `[DRY-RUN] ${e?.title || cleanPayload.content} | img=${Boolean(e?.image?.url)} | fields=${e?.fields?.length || 0}`
    );
    return true;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cleanPayload),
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
// XML / RSS / ATOM PARSER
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
    if (/\brel\s*=\s*["']alternate["']/i.test(tag) || !/\brel=/i.test(tag)) return href;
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
      ? extractTag(block, "summary") || extractTag(block, "content") || extractTag(block, "media:description")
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

    let rawImage =
      stripHtml(extractTag(block, "News:Image")) ||
      extractAttr(block, "media:thumbnail", "url") ||
      extractAttr(block, "media:content", "url") ||
      "";

    if (!rawImage) {
      const encUrl = extractAttr(block, "enclosure", "url");
      const encType = extractAttr(block, "enclosure", "type");
      if (encUrl && (/^image\//i.test(encType) || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(encUrl))) {
        rawImage = encUrl;
      }
    }
    if (!rawImage && rawSummary) {
      const imgMatch = decodeEntities(rawSummary).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
      if (imgMatch) rawImage = imgMatch[1];
    }

    if (title) {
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
// KLASIFIKASI ROBLOX
// ============================================================
function classifyRobloxText(text, fallbackCategory = "news") {
  const s = String(text || "").toLowerCase();
  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased|api dump)\b/.test(s)) {
    return {
      category: "leak",
      tag: "LEAK / BOCORAN",
      icon: "🚨",
      color: CONFIG.colors.leak,
      priority: 3,
      ping: CONFIG.pings.leak,
    };
  }
  if (/\b(limited|collectible|off[\s-]?sale|on[\s-]?sale|free ugc|ugc drop|catalog|price drop|marketplace)\b/.test(s)) {
    return {
      category: "katalog",
      tag: "KATALOG",
      icon: "🛒",
      color: CONFIG.colors.onSale,
      priority: 3,
      ping: "",
    };
  }
  if (/\b(fflag|deploy|client tracker|bytecode|engine dump)\b/.test(s)) {
    return {
      category: "engine",
      tag: "ENGINE",
      icon: "🧪",
      color: CONFIG.colors.engine,
      priority: 2,
      ping: "",
    };
  }
  if (/\b(studio|luau|creator hub|developer|devforum|api|plugin|open cloud)\b/.test(s)) {
    return {
      category: "developer",
      tag: "DEVELOPER",
      icon: "👨‍💻",
      color: CONFIG.colors.developer,
      priority: 2,
      ping: "",
    };
  }
  if (/\b(patch notes|new update|game update|event|redeem code|codes|kode|map update|season|boss|revamp)\b/.test(s)) {
    return {
      category: fallbackCategory === "developer" ? "developer" : "map",
      tag: fallbackCategory === "developer" ? "DEVELOPER" : "MAP / EVENT",
      icon: fallbackCategory === "developer" ? "👨‍💻" : "🗺️",
      color: fallbackCategory === "developer" ? CONFIG.colors.developer : CONFIG.colors.map,
      priority: 2,
      ping: "",
    };
  }

  const meta = CATEGORY_META[fallbackCategory] || CATEGORY_META.news;
  return {
    category: fallbackCategory,
    tag: meta.label.toUpperCase(),
    icon: meta.icon,
    color: meta.color,
    priority: 1,
    ping: "",
  };
}

// ============================================================
// MODUL 1: KATALOG & WATCHLIST ASSET
// ============================================================
function creatorProfileUrl(item) {
  if (!item.creatorTargetId) return undefined;
  return item.creatorType === "Group"
    ? `https://www.roblox.com/groups/${item.creatorTargetId}`
    : `https://www.roblox.com/users/${item.creatorTargetId}/profile`;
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
      report.sources.push({ key: feed.key, label: feed.label, category: "katalog", ok: true, count: data.length, health: h });
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, category: "katalog", ok: false, count: 0, error: err.message, health: h });
    }
  }

  if (CONFIG.roblox.trackedAssetIds.length > 0) {
    let okCount = 0;
    for (const id of CONFIG.roblox.trackedAssetIds) {
      try {
        const res = await fetchWithRetry(`https://economy.roblox.com/v2/assets/${id}/details`, {
          headers: { Accept: "application/json" },
        });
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
      await sleep(220);
    }
    const h = recordHealth(state, "tracked-assets", okCount > 0, okCount, okCount > 0 ? "OK" : "No response");
    report.sources.push({ key: "tracked-assets", label: "Watchlist Assets", category: "katalog", ok: okCount > 0, count: okCount, health: h });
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
        id: `kat:${key}:new:${isFirstRun ? "init" : sha1(now)}`,
        category: "katalog",
        tag: isSpecial ? (price === 0 ? "FREE / UGC" : "LIMITED") : "KATALOG",
        icon: isSpecial ? "✨" : "🛒",
        priority: isSpecial ? 3 : 2,
        itemKey: key,
        sourceLabel: item._sourceLabel,
        titleRaw: item.name,
        summaryRaw: item.description || `${status} • ${formatRobux(price)} • Creator: ${snapshot.creator}`,
        url,
        timestamp: new Date().toISOString(),
        ping: "",
        _enrich: { type: "marketplace", item, prev: null, isFirstRun, isUpdate: false, url },
        embed: {
          title: `${isSpecial ? "✨" : "🛒"} ${isFirstRun ? "[Katalog]" : "Item Baru:"} ${item.name}`,
          url,
          color: isSpecial ? CONFIG.colors.onSale : isForSale ? CONFIG.colors.white : CONFIG.colors.offSale,
          footer: { text: `Roblox Katalog • ${item._sourceLabel} • ID ${item.id}` },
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
    let color = CONFIG.colors.developer;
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
      id: `kat:${key}:upd:${sha1(`${status}|${price}|${remaining}`)}`,
      category: "katalog",
      tag: headline,
      icon: "🔔",
      priority: statusChanged || limitedChanged ? 3.5 : 2.5,
      itemKey: key,
      sourceLabel: item._sourceLabel,
      titleRaw: `${headline}: ${item.name}`,
      summaryRaw: `${prev.status} → ${status} • ${formatRobux(prev.price)} → ${formatRobux(price)}`,
      url,
      timestamp: new Date().toISOString(),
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
        footer: { text: `Roblox Katalog Tracker • ID ${item.id}` },
        timestamp: new Date().toISOString(),
      },
    });
  }

  events.sort((a, b) => b.priority - a.priority);
  return events;
}

// ============================================================
// MODUL 2: TRACKED ROBLOX MAPS / EXPERIENCES
// ============================================================
async function collectTrackedMaps(state, isFirstRun, report) {
  const placeIds = CONFIG.roblox.trackedPlaceIds || [];
  if (placeIds.length === 0) return [];

  const universeIds = [];
  for (const pid of placeIds) {
    const key = String(pid);
    if (state.placeToUniverse[key]) {
      universeIds.push(state.placeToUniverse[key]);
      continue;
    }
    try {
      const res = await fetchWithRetry(`https://apis.roblox.com/universes/v1/places/${pid}/universe`);
      if (!res.ok) continue;
      const d = await res.json();
      if (d?.universeId) {
        state.placeToUniverse[key] = d.universeId;
        universeIds.push(d.universeId);
        report.stateChanged = true;
      }
    } catch {
      // skip
    }
  }

  if (universeIds.length === 0) {
    const h = recordHealth(state, "tracked-maps", false, 0, "Universe ID tidak ketemu");
    report.sources.push({ key: "tracked-maps", label: "Tracked Roblox Maps", category: "map", ok: false, count: 0, error: "Gagal resolve PlaceId", health: h });
    return [];
  }

  try {
    const res = await fetchWithRetry(
      `https://games.roblox.com/v1/games?universeIds=${[...new Set(universeIds)].slice(0, 50).join(",")}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const games = json?.data || [];

    const h = recordHealth(state, "tracked-maps", true, games.length, "OK");
    report.sources.push({ key: "tracked-maps", label: "Tracked Roblox Maps", category: "map", ok: true, count: games.length, health: h });

    // Ambil icon & banner 768x432
    const uIds = games.map((g) => g.id).join(",");
    const thumbMap = new Map();
    const iconMap = new Map();
    await Promise.allSettled([
      fetchWithRetry(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uIds}&size=768x432&format=Png&countPerUniverse=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          for (const d of j?.data || []) {
            const img = d?.thumbnails?.[0]?.imageUrl;
            if (d.universeId && img) thumbMap.set(d.universeId, img);
          }
        }),
      fetchWithRetry(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${uIds}&size=256x256&format=Png&isCircular=false`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          for (const d of j?.data || []) {
            if (d.targetId && d.imageUrl) iconMap.set(d.targetId, d.imageUrl);
          }
        }),
    ]);

    const events = [];
    for (const g of games) {
      const gKey = String(g.id);
      const url = `https://www.roblox.com/games/${g.rootPlaceId}`;
      const prev = state.maps[gKey];
      const descHash = sha1(g.description || "");
      const snapshot = {
        name: g.name,
        updated: g.updated,
        descHash,
        playing: g.playing || 0,
        maxPlayers: g.maxPlayers || 0,
        visits: g.visits || 0,
        favoritedCount: g.favoritedCount || 0,
      };

      const isSpike =
        prev &&
        snapshot.playing - prev.playing >= CONFIG.roblox.mapPlayerSpikeMinAbs &&
        prev.playing > 0 &&
        ((snapshot.playing - prev.playing) / prev.playing) * 100 >= CONFIG.roblox.mapPlayerSpikePercent;

      const updatedChanged = prev && prev.updated !== g.updated;
      const nameChanged = prev && prev.name !== g.name;
      const descChanged = prev && prev.descHash !== descHash;

      state.maps[gKey] = snapshot;
      report.stateChanged = true;

      if (prev && !updatedChanged && !nameChanged && !descChanged && !isSpike) continue;

      let headline = isFirstRun || !prev ? "TRACKING MAP" : "UPDATE MAP";
      if (nameChanged) headline = "JUDUL MAP BERUBAH";
      else if (updatedChanged) headline = "MAP BARU SAJA DI-UPDATE";
      else if (isSpike) headline = "PEMAIN NAIK DRASTIS";
      else if (descChanged) headline = "DESKRIPSI MAP BERUBAH";

      const image = thumbMap.get(g.id) || iconMap.get(g.id);
      const authorIcon = iconMap.get(g.id) || faviconForUrl("https://www.roblox.com");
      const desc = truncate(stripHtml(g.description || ""), 360);

      events.push({
        id: `map:${g.id}:${sha1(`${g.updated}|${g.name}|${descHash}|${isSpike}`)}`,
        category: "map",
        tag: headline,
        icon: "🗺️",
        priority: updatedChanged || nameChanged ? 3.5 : 2,
        sourceLabel: "Tracked Roblox Map",
        titleRaw: `${headline}: ${g.name}`,
        summaryRaw: desc || `Aktif: ${(g.playing || 0).toLocaleString("en-US")} pemain • Kunjungan: ${(g.visits || 0).toLocaleString("en-US")}`,
        url,
        image,
        timestamp: validIsoDate(g.updated),
        ping: "",
        embed: {
          title: `🗺️ ${headline}: ${g.name}`,
          url,
          color: CONFIG.colors.map,
          author: {
            name: `${g.creator?.name || "Creator"}${g.creator?.hasVerifiedBadge ? " ✓" : ""} • ${g.genre || "Roblox Map"}`,
            url,
            icon_url: authorIcon,
          },
          description: desc || undefined,
          image: image ? { url: image } : undefined,
          fields: [
            { name: "Pemain Aktif", value: `🟢 ${(g.playing || 0).toLocaleString("en-US")}`, inline: true },
            { name: "Total Visits", value: `👁 ${(g.visits || 0).toLocaleString("en-US")}`, inline: true },
            { name: "Favorit", value: `⭐ ${(g.favoritedCount || 0).toLocaleString("en-US")}`, inline: true },
            { name: "Max Server", value: `${g.maxPlayers || "?"} pemain`, inline: true },
            { name: "Update Map", value: toDiscordTimestamp(g.updated, "R"), inline: true },
          ],
          footer: { text: `Roblox Map Tracker • Place ID ${g.rootPlaceId}` },
          timestamp: validIsoDate(g.updated),
        },
      });
    }
    return events;
  } catch (err) {
    const h = recordHealth(state, "tracked-maps", false, 0, err.message);
    report.sources.push({ key: "tracked-maps", label: "Tracked Roblox Maps", category: "map", ok: false, count: 0, error: err.message, health: h });
    return [];
  }
}

// ============================================================
// MODUL 3: DEVELOPER (DEVFORUM)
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
      report.sources.push({ key: feed.key, label: feed.label, category: "developer", ok: true, count: topics.length, health: h });

      for (const t of topics.slice(0, 14)) {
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

        const cls = classifyRobloxText(title, "developer");
        const url = `https://devforum.roblox.com/t/${t.slug}/${t.id}`;
        const img = safeImageUrl(t.image_url, "https://devforum.roblox.com");

        events.push({
          id: postHash,
          category: cls.category === "leak" ? "leak" : cls.category === "katalog" ? "katalog" : "developer",
          tag: cls.tag,
          icon: cls.icon,
          priority: cls.priority,
          sourceLabel: feed.label,
          titleRaw: title,
          summaryRaw: `${t.views ?? 0} views • ${t.reply_count ?? 0} replies • ${t.like_count ?? 0} likes`,
          url,
          image: img,
          timestamp: validIsoDate(t.created_at),
          ping: cls.ping,
          _enrich: { type: "devforum", topic: t, feedLabel: feed.label, url },
          embed: {
            title: `${cls.icon} [${cls.tag}] ${title}`,
            url,
            color: cls.color,
            author: {
              name: feed.label,
              url: "https://devforum.roblox.com",
              icon_url: faviconForUrl("https://devforum.roblox.com"),
            },
            image: img ? { url: img } : undefined,
            fields: [
              { name: "Engagement", value: `👁 ${t.views ?? 0} • 💬 ${t.reply_count ?? 0} • ❤️ ${t.like_count ?? 0}`, inline: true },
              { name: "Posting", value: toDiscordTimestamp(t.created_at, "R"), inline: true },
            ],
            footer: { text: `Roblox DevForum • ID ${t.id}` },
            timestamp: validIsoDate(t.created_at),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, category: "developer", ok: false, count: 0, error: err.message, health: h });
    }
  }
  return events;
}

// ============================================================
// MODUL 4: GITHUB (CLIENT TRACKER, CREATOR DOCS, LUAU)
// ============================================================
function githubHeaders() {
  const h = { Accept: "application/vnd.github+json" };
  if (GITHUB_TOKEN) h.Authorization = `Bearer ${GITHUB_TOKEN}`;
  return h;
}

async function collectGitHub(state, isFirstRun, report) {
  const seenSet = new Set(state.posts);
  const events = [];

  for (const [key, cfg] of [
    ["client-tracker", CONFIG.github.clientTracker],
    ["creator-docs", CONFIG.github.creatorDocs],
  ]) {
    if (!cfg.enabled) continue;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const commits = await res.json();
      if (!Array.isArray(commits)) throw new Error("Respons tidak valid");

      const h = recordHealth(state, key, true, commits.length, "OK");
      report.sources.push({ key, label: cfg.label, category: cfg.category, ok: true, count: commits.length, health: h });

      for (const c of commits.slice(0, 6)) {
        const hash = `gh:${key}:${c.sha.slice(0, 12)}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        const firstLine = String(c.commit?.message || "").split("\n")[0];
        const ogImage = `https://opengraph.githubassets.com/1/${cfg.repo}/commit/${c.sha}`;
        const catMeta = CATEGORY_META[cfg.category];

        events.push({
          id: hash,
          category: cfg.category,
          tag: cfg.category === "engine" ? "ENGINE" : "CREATOR DOCS",
          icon: catMeta.icon,
          priority: /version|api|flag|fflag|roblox|release/i.test(firstLine) ? 2.5 : 1.5,
          sourceLabel: cfg.label,
          titleRaw: firstLine,
          summaryRaw: truncate(c.commit?.message || "", 320),
          url: c.html_url,
          image: ogImage,
          timestamp: validIsoDate(c.commit?.author?.date),
          ping: "",
          _enrich: { type: "gh-commit", repo: cfg.repo, sha: c.sha },
          embed: {
            title: `${catMeta.icon} [${cfg.label}] ${truncate(firstLine, 175)}`,
            url: c.html_url,
            color: catMeta.color,
            author: {
              name: `${c.commit?.author?.name || "GitHub"} • ${cfg.repo}`,
              url: `https://github.com/${cfg.repo}`,
              icon_url: c.author?.avatar_url || faviconForUrl("https://github.com"),
            },
            image: { url: ogImage },
            fields: [
              { name: "Commit", value: `[\`${c.sha.slice(0, 7)}\`](${c.html_url})`, inline: true },
              { name: "Waktu", value: toDiscordTimestamp(c.commit?.author?.date, "R"), inline: true },
            ],
            footer: { text: `${cfg.repo} • GitHub Commits` },
            timestamp: validIsoDate(c.commit?.author?.date),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, key, false, 0, err.message);
      report.sources.push({ key, label: cfg.label, category: cfg.category, ok: false, count: 0, error: err.message, health: h });
    }
  }

  if (CONFIG.github.luauReleases.enabled) {
    const cfg = CONFIG.github.luauReleases;
    try {
      const res = await fetchWithRetry(cfg.url, { headers: githubHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      if (!Array.isArray(releases)) throw new Error("Respons tidak valid");

      const h = recordHealth(state, "luau-releases", true, releases.length, "OK");
      report.sources.push({ key: "luau-releases", label: cfg.label, category: "developer", ok: true, count: releases.length, health: h });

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
          id: hash,
          category: "developer",
          tag: "LUAU",
          icon: "⚡",
          priority: 2.2,
          sourceLabel: cfg.label,
          titleRaw: `Luau Release ${rel.name || rel.tag_name}`,
          summaryRaw: truncate(stripHtml(cleanBody), 450),
          url: rel.html_url,
          image: ogImage,
          timestamp: validIsoDate(rel.published_at),
          ping: "",
          embed: {
            title: `⚡ [LUAU] Release ${rel.name || rel.tag_name}`,
            url: rel.html_url,
            color: CONFIG.colors.developer,
            author: {
              name: `${rel.author?.login || "luau-lang"} • ${cfg.repo}`,
              url: `https://github.com/${cfg.repo}/releases`,
              icon_url: rel.author?.avatar_url || faviconForUrl("https://github.com"),
            },
            image: { url: ogImage },
            fields: [
              { name: "Versi", value: `\`${rel.tag_name}\``, inline: true },
              { name: "Tipe", value: rel.prerelease ? "Pre-release" : "Stabil", inline: true },
              { name: "Rilis", value: toDiscordTimestamp(rel.published_at, "R"), inline: true },
              ...(assetsList ? [{ name: "Download Assets", value: assetsList, inline: false }] : []),
            ],
            footer: { text: `luau-lang/luau • GitHub Releases` },
            timestamp: validIsoDate(rel.published_at),
          },
        });
      }
    } catch (err) {
      const h = recordHealth(state, "luau-releases", false, 0, err.message);
      report.sources.push({ key: "luau-releases", label: cfg.label, category: "developer", ok: false, count: 0, error: err.message, health: h });
    }
  }
  return events;
}

// ============================================================
// MODUL 5: RSS / ATOM (100% ROBLOX)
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
      report.sources.push({ key: feed.key, label: feed.label, category: feed.category, ok: true, count: entries.length, health: h });

      let perFeed = 0;
      for (const entry of entries.slice(0, 12)) {
        const hash = `rss:${feed.key}:${entry.id}`;
        if (seenSet.has(hash)) continue;
        seenSet.add(hash);
        state.posts.push(hash);
        report.stateChanged = true;

        if (isDuplicateTitle(state, entry.title)) continue;
        rememberTitle(state, entry.title);

        if (isFirstRun && perFeed >= 3) continue;

        const cls = classifyRobloxText(`${entry.title} ${entry.summary}`, feed.category);
        const desc =
          entry.summary && entry.summary.toLowerCase() !== entry.title.toLowerCase()
            ? entry.summary
            : "";

        events.push({
          id: hash,
          category: cls.category,
          feedKey: feed.key,
          tag: cls.tag,
          icon: cls.icon,
          priority: cls.priority + (entry.image ? 0.5 : 0),
          sourceLabel: entry.sourceName || feed.label,
          titleRaw: entry.title,
          summaryRaw: desc,
          url: entry.link,
          image: entry.image,
          timestamp: entry.pubDate,
          ping: cls.ping,
          _enrich: { type: "rss", entry, feed },
          embed: {
            title: `${cls.icon} [${cls.tag}] ${entry.title}`,
            url: entry.link,
            color: cls.color,
            author: {
              name: entry.sourceName || feed.label,
              url: entry.sourceUrl || entry.link,
              icon_url: faviconForUrl(entry.sourceUrl || entry.link),
            },
            image: entry.image ? { url: entry.image } : undefined,
            fields: [
              { name: "Feed", value: feed.label, inline: true },
              { name: "Terbit", value: toDiscordTimestamp(entry.pubDate, "R"), inline: true },
              ...(entry.sourceName
                ? [
                    {
                      name: "Penerbit",
                      value: entry.sourceUrl ? `[${entry.sourceName}](${entry.sourceUrl})` : entry.sourceName,
                      inline: true,
                    },
                  ]
                : []),
            ],
            footer: { text: `Roblox Intel • ${cls.tag}` },
            timestamp: entry.pubDate,
          },
        });
        perFeed++;
      }
    } catch (err) {
      const h = recordHealth(state, feed.key, false, 0, err.message);
      report.sources.push({ key: feed.key, label: feed.label, category: feed.category, ok: false, count: 0, error: err.message, health: h });
    }
  }
  return events;
}

// ============================================================
// ENRICHMENT + AUTO-TRANSLATE + ACTION BAR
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
    tasks.push(
      fetchWithRetry(
        `https://thumbnails.roblox.com/v1/assets?assetIds=${[...new Set(assetIds)].slice(0, 50).join(",")}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`
      )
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
    tasks.push(
      fetchWithRetry(
        `https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${[...new Set(bundleIds)].slice(0, 50).join(",")}&size=420x420&format=Png&isCircular=false`
      )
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

  const thumbMap = await fetchRobloxThumbnails(mpEvents.map((e) => e._enrich.item));
  for (const ev of mpEvents.slice(0, CONFIG.limits.maxMarketplaceEnrich)) {
    const ctx = ev._enrich;
    const item = ctx.item;
    let detail = null;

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
      await sleep(160);
    }

    const description = truncate(stripHtml(detail?.Description || item.description || ""), 360);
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
      detail?.Remaining ?? (typeof item.unitsAvailableForConsumption === "number" ? item.unitsAvailableForConsumption : null);
    const totalQty = typeof item.totalQuantity === "number" ? item.totalQuantity : null;
    const resale =
      typeof item.lowestResalePrice === "number" && item.lowestResalePrice > 0 ? item.lowestResalePrice : null;
    const sales = detail?.Sales ?? item._sales ?? null;
    const favorites = typeof item.favoriteCount === "number" ? item.favoriteCount : null;
    const createdAt = detail?.Created || item._created;
    const updatedAt = detail?.Updated || item._updated;

    if (description) ev.summaryRaw = description;
    ev.meta = {
      status,
      price: formatRobux(price),
      creator: `${creatorName}${verified ? " ✓" : ""}`,
      assetType: assetTypeLabel,
      restrictions,
      resale: resale !== null ? formatRobux(resale) : null,
      remaining,
      sales,
      favorites,
    };

    ev.embed.author = {
      name: `${creatorName}${verified ? " ✓" : ""} • ${assetTypeLabel}`,
      url: cUrl || ctx.url,
      icon_url: faviconForUrl("https://www.roblox.com"),
    };

    const fields = [];
    if (ctx.isUpdate && ctx.prev) {
      fields.push({ name: "Status", value: ctx.statusChanged ? `${ctx.prev.status} → **${status}**` : status, inline: true });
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
    fields.push({
      name: "Tipe",
      value: restrictions.length ? `${assetTypeLabel} (${restrictions.join(", ")})` : assetTypeLabel,
      inline: true,
    });
    if (resale !== null) fields.push({ name: "Lowest Resale", value: formatRobux(resale), inline: true });
    if (remaining !== null) {
      fields.push({
        name: "Sisa Stok",
        value: totalQty ? `${remaining.toLocaleString("en-US")} / ${totalQty.toLocaleString("en-US")}` : remaining.toLocaleString("en-US"),
        inline: true,
      });
    }
    if (sales !== null) fields.push({ name: "Total Terjual", value: Number(sales).toLocaleString("en-US"), inline: true });
    if (favorites !== null) fields.push({ name: "Favorit", value: `⭐ ${favorites.toLocaleString("en-US")}`, inline: true });
    if (createdAt) fields.push({ name: "Dibuat", value: toDiscordTimestamp(createdAt, "R"), inline: true });
    if (updatedAt) fields.push({ name: "Update", value: toDiscordTimestamp(updatedAt, "R"), inline: true });

    ev.embed.fields = fields;
    const imgUrl = thumbMap.get(ev.itemKey);
    if (imgUrl) {
      ev.image = imgUrl;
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
      const excerpt = truncate(stripHtml(cooked), 500);
      if (excerpt) ev.summaryRaw = excerpt;

      if (firstPost.avatar_template) {
        const avatar = safeImageUrl(firstPost.avatar_template.replace("{size}", "128"), "https://devforum.roblox.com");
        if (avatar) {
          ev.embed.author = {
            name: `${firstPost.display_username || firstPost.username} • ${ev._enrich.feedLabel}`,
            url: `https://devforum.roblox.com/u/${firstPost.username}`,
            icon_url: avatar,
          };
        }
      }

      if (!ev.embed.image?.url) {
        let img = safeImageUrl(data?.image_url, "https://devforum.roblox.com");
        if (!img) {
          for (const m of cooked.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
            if (/class=["'][^"']*(emoji|avatar)/i.test(m[0])) continue;
            const candidate = safeImageUrl(m[1], "https://devforum.roblox.com");
            if (candidate) {
              img = candidate;
              break;
            }
          }
        }
        if (img) {
          ev.image = img;
          ev.embed.image = { url: img };
        }
      }

      const tags = Array.isArray(data?.tags) ? data.tags.slice(0, 5) : [];
      if (tags.length > 0) {
        ev.embed.fields.push({ name: "Tags", value: tags.map((tag) => `\`#${tag}\``).join(" "), inline: false });
      }
    } catch {
      // skip
    }
    await sleep(160);
  }
}

async function enrichGitHubCommits(events) {
  const ghEvents = events.filter((e) => e._enrich?.type === "gh-commit");
  for (const ev of ghEvents.slice(0, 4)) {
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
        ev.embed.fields.push({ name: "File Berubah", value: preview + more, inline: false });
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
    const { entry, feed } = ev._enrich;
    if (!entry.link) continue;
    const needsImage = !ev.embed.image?.url;
    const needsSummary = !ev.summaryRaw || ev.summaryRaw.length < 70;
    if (!needsImage && !needsSummary) continue;
    if (ogFetched >= CONFIG.limits.maxArticleOgEnrich) break;

    ogFetched++;
    const og = await fetchArticleOgMetadata(entry.link);
    if (!og) continue;
    if (needsImage && og.image) {
      ev.image = og.image;
      ev.embed.image = { url: og.image };
    }
    if (needsSummary && og.description) ev.summaryRaw = og.description;
    if (og.siteName && (!entry.sourceName || entry.sourceName === feed.label)) {
      ev.embed.author.name = og.siteName;
      ev.sourceLabel = og.siteName;
    }
  }
}

async function attachTranslationAndActionBar(events) {
  for (const ev of events) {
    const titleId = await translateToId(ev.titleRaw);
    const summaryId =
      ev.summaryRaw && ev.summaryRaw.length >= 12 ? await translateToId(truncate(ev.summaryRaw, 380)) : "";

    ev.titleId = titleId || ev.titleRaw;
    ev.summaryId = summaryId || ev.summaryRaw;

    const hasNewTitleId = titleId && titleId.toLowerCase() !== String(ev.titleRaw || "").toLowerCase();
    const hasNewSummaryId =
      summaryId &&
      ev.summaryRaw &&
      summaryId.toLowerCase() !== String(ev.summaryRaw || "").toLowerCase();

    const descLines = [];
    if (hasNewTitleId) {
      descLines.push(`🇮🇩 **Judul:** ${truncate(titleId, 200)}`);
    }
    if (ev.summaryRaw) {
      descLines.push(truncate(ev.summaryRaw, 420));
    }
    if (hasNewSummaryId) {
      descLines.push(`\n🇮🇩 ${truncate(summaryId, 420)}`);
    }
    ev.embed.description = descLines.join("\n").trim() || undefined;

    const translateUrl = buildTranslateLink(ev.url, `${ev.titleRaw || ""}. ${ev.summaryRaw || ""}`);
    ev.translateUrl = translateUrl;

    if (!Array.isArray(ev.embed.fields)) ev.embed.fields = [];
    ev.embed.fields.push({
      name: "Aksi & Filter Terbaru",
      value: buildFilterActionBar(translateUrl),
      inline: false,
    });
  }
}

async function enrichSelectedEvents(events) {
  await Promise.allSettled([
    enrichMarketplaceEvents(events),
    enrichDevForumEvents(events),
    enrichGitHubCommits(events),
    enrichRssArticles(events),
  ]);
  await attachTranslationAndActionBar(events);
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
  const quotas = CONFIG.firstRun.quotaPerCategory;
  const byCat = new Map();
  for (const ev of allEvents) {
    if (!byCat.has(ev.category)) byCat.set(ev.category, []);
    byCat.get(ev.category).push(ev);
  }
  for (const [cat, quota] of Object.entries(quotas)) {
    const pool = (byCat.get(cat) || []).sort((a, b) => b.priority - a.priority);
    selected.push(...pool.slice(0, quota));
  }
  return selected.slice(0, CONFIG.firstRun.maxTotalMessages);
}

function buildFeedItems(events) {
  return events.map((ev) => ({
    id: ev.id,
    category: ev.category,
    tag: ev.tag,
    icon: ev.icon,
    title: ev.titleRaw,
    titleId: ev.titleId || ev.titleRaw,
    summary: truncate(ev.summaryRaw || "", 360),
    summaryId: truncate(ev.summaryId || ev.summaryRaw || "", 360),
    url: ev.url || null,
    image: ev.image || ev.embed?.image?.url || null,
    source: ev.sourceLabel || ev.embed?.author?.name || "Roblox",
    translateUrl: ev.translateUrl || buildTranslateLink(ev.url, ev.titleRaw),
    priority: Number((ev.priority || 1).toFixed(2)),
    timestamp: ev.timestamp || new Date().toISOString(),
    meta: ev.meta || null,
  }));
}

// ============================================================
// SNAPSHOT & HEALTH ALERT EMBEDS
// ============================================================
function buildFirstRunSnapshotEmbed(report, toSend, totalDetected) {
  const okCount = report.sources.filter((s) => s.ok).length;
  const imgCount = toSend.filter((e) => Boolean(e.embed?.image?.url)).length;
  const lines = report.sources.map((s) =>
    s.ok
      ? `✅ **${s.label}** (\`${s.category}\`) — ${s.count}`
      : `❌ **${s.label}** — ${truncate(s.error || "Error", 36)}`
  );

  return {
    title: `🟢 Roblox Intel Watcher v${CONFIG.version} — Online`,
    color: CONFIG.colors.dark,
    description:
      `Khusus **Roblox** • **${okCount}/${report.sources.length}** sumber aktif • Nama webhook bawaan Discord.\n` +
      `Mengirim **${toSend.length}** sampel live (**${imgCount}** ber-gambar) dari **${totalDetected}** entri awal.`,
    fields: [
      {
        name: "Status Sumber",
        value: lines.length ? truncate(lines.join("\n"), 960) : "Tidak ada sumber aktif.",
        inline: false,
      },
      {
        name: "Jadwal Otomatis Berikutnya",
        value: `<t:${nextCronUnix()}:R> (menit \`:17\` & \`:47\`)`,
        inline: true,
      },
      {
        name: "Run ke-",
        value: `#${(report.runCount || 0) + 1}`,
        inline: true,
      },
      {
        name: "Filter Terbaru & Dashboard",
        value: buildFilterActionBar(CONFIG.dashboardUrl),
        inline: false,
      },
    ],
    footer: { text: `Roblox Intel v${CONFIG.version} • Translate ID & filter dashboard aktif.` },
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
    footer: { text: `Roblox Intel v${CONFIG.version} • Health Monitor` },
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
    `=== Roblox Intel Watcher v${CONFIG.version} | mode=${isFirstRun ? "FIRST_RUN" : "NORMAL"} | dryRun=${DRY_RUN} ===`
  );

  const report = {
    sources: [],
    stateChanged: false,
    runCount: state.meta.runCount || 0,
  };

  const results = await Promise.allSettled([
    collectMarketplace(state, isFirstRun, report),
    collectTrackedMaps(state, isFirstRun, report),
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

  if (toSend.length > 0) {
    console.log(`Enriching + translating ${toSend.length} event terpilih...`);
    await enrichSelectedEvents(toSend);
  }

  // Simpan juga sebagian sampel kategori lain ke feed.json supaya dashboard langsung penuh
  const selectedIds = new Set(toSend.map((e) => e.id));
  const extraArchivePool = [];
  const catBuckets = new Map();
  for (const ev of allEvents) {
    if (selectedIds.has(ev.id)) continue;
    const arr = catBuckets.get(ev.category) || [];
    if (arr.length < 8) {
      arr.push(ev);
      catBuckets.set(ev.category, arr);
    }
  }
  for (const arr of catBuckets.values()) extraArchivePool.push(...arr);

  let sentCount = 0;

  if (isFirstRun && CONFIG.firstRun.sendSnapshotEmbed) {
    try {
      const snap = sanitizeEmbed(buildFirstRunSnapshotEmbed(report, toSend, allEvents.length));
      await sendDiscordWebhook(resolveWebhook("default"), { embeds: [snap] });
      sentCount++;
    } catch (err) {
      console.error("Gagal kirim snapshot:", err.message);
    }
  }

  for (const ev of toSend) {
    const webhookUrl = resolveWebhook(ev.category);
    const payload = { embeds: [sanitizeEmbed(ev.embed)] };
    if (ev.ping) {
      payload.content = ev.ping;
      payload.allowed_mentions = { parse: ["roles"] };
    }
    try {
      await sendDiscordWebhook(webhookUrl, payload);
      sentCount++;
    } catch (err) {
      console.error(`Gagal kirim [${ev.category}]:`, err.message);
    }
  }

  const newlyAlerted = report.sources.filter(
    (s) => !s.ok && s.health.consecutiveFailures === CONFIG.normalRun.alertAfterConsecutiveFailures
  );
  if (newlyAlerted.length > 0 && !isFirstRun) {
    try {
      await sendDiscordWebhook(resolveWebhook("default"), {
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

  if (!DRY_RUN) {
    saveState(state);
    saveFeedArchive(buildFeedItems([...toSend, ...extraArchivePool]), report, state);
  }

  const imgTotal = toSend.filter((e) => Boolean(e.embed?.image?.url)).length;
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `Selesai dalam ${elapsed}s | sumber=${report.sources.length} | kandidat=${allEvents.length} | terkirim=${sentCount} | ber-gambar=${imgTotal} | translateCalls=${translateCallsUsed}`
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
