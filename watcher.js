// watcher.js - Roblox Intel v10.0 (Node 20/22/24+, Zero Dependencies)
// Full-Color Discord Components V2 (NO grey SECONDARY buttons!)
// 1-by-1 Top Trending Game Cards (Gamepasses, Prices, Virtual Events, Badges, Votes)
// Deep Evade Tracker + Full Roblox Updates + Bulletproof Per-Channel Heartbeat
"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const ARGS = new Set(process.argv.slice(2));
const DRY_RUN = ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN = ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// ENV & 3-CHANNEL ROUTING (ROBLOX | EVADE | TRENDING)
// ============================================================
const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const GH_TOKEN = (process.env.GITHUB_TOKEN || "").trim();
const DEFAULT_CH = (process.env.DISCORD_CHANNEL_ID || "").trim();
const DEFAULT_WH = (process.env.DISCORD_WEBHOOK_URL || "").trim();

const CHANNELS = {
  default: DEFAULT_CH,
  roblox: (process.env.CHANNEL_ROBLOX || DEFAULT_CH).trim(),
  evade: (process.env.CHANNEL_EVADE || "").trim(),
  trending: (process.env.CHANNEL_TREND || process.env.CHANNEL_TRENDING || "").trim(),
  katalog: (process.env.CHANNEL_KATALOG || "").trim(),
  developer: (process.env.CHANNEL_DEVELOPER || "").trim(),
  map: (process.env.CHANNEL_MAP || "").trim(),
  leak: (process.env.CHANNEL_LEAK || "").trim(),
  engine: (process.env.CHANNEL_ENGINE || "").trim(),
  status: (process.env.CHANNEL_STATUS || "").trim(),
  news: (process.env.CHANNEL_NEWS || "").trim(),
};

const WEBHOOKS = {
  default: DEFAULT_WH,
  roblox: (process.env.WEBHOOK_ROBLOX || DEFAULT_WH).trim(),
  evade: (process.env.WEBHOOK_EVADE || "").trim(),
  trending: (process.env.WEBHOOK_TREND || process.env.WEBHOOK_TRENDING || "").trim(),
  katalog: (process.env.WEBHOOK_KATALOG || process.env.WEBHOOK_MARKETPLACE || "").trim(),
  developer: (process.env.WEBHOOK_DEVELOPER || "").trim(),
  map: (process.env.WEBHOOK_MAP || "").trim(),
  leak: (process.env.WEBHOOK_LEAKS || "").trim(),
  engine: (process.env.WEBHOOK_ENGINE || process.env.WEBHOOK_TECH || "").trim(),
  status: (process.env.WEBHOOK_STATUS || "").trim(),
  news: (process.env.WEBHOOK_NEWS || "").trim(),
};

const USE_BOT = Boolean(BOT_TOKEN && (DEFAULT_CH || CHANNELS.roblox || CHANNELS.evade || CHANNELS.trending));
if (!DRY_RUN && !USE_BOT && !(DEFAULT_WH || WEBHOOKS.roblox || WEBHOOKS.evade || WEBHOOKS.trending)) {
  console.error("ERROR: Isi DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID/CHANNEL_ROBLOX (atau DISCORD_WEBHOOK_URL).");
  process.exit(1);
}

// ============================================================
// CONFIG (NO GREY SECONDARY BUTTONS!)
// ============================================================
const IS_COMPONENTS_V2 = 32768; // 1 << 15
// Hanya pakai PRIMARY (biru), SUCCESS (hijau), DANGER (merah) — SECONDARY (abu-abu) dihapus total!
const BTN_STYLE = { PRIMARY: 1, SUCCESS: 3, DANGER: 4, LINK: 5 };

const CFG = {
  ver: "10.0",
  stateFile: "seen.json",
  saveFeedFile: true,
  feedFile: "feed.json",
  useV2: true,
  ui: {
    brightButtons: true,       // true = tombol full-color 100% terang (disabled: false)
    useGreyLinkButtons: false, // false = link pakai markdown biru terang (nol tombol abu-abu); true = tombol LINK Discord (selalu abu-abu)
    showSourceFooter: true,
  },
  ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) RobloxIntel/10.0",
  timeout: 9500,
  enrichTimeout: 5500,
  pool: { collectors: 6, enrich: 4, translate: 3 },
  cronMins: [3, 13, 23, 33, 43, 53],
  heartbeat: {
    enabled: true,
    cooldownMins: 0,           // 0 = selalu kirim setiap channel yang 0 update baru
    includeFirstRunEmpty: true,
  },
  translate: { enabled: true, maxCalls: 36, delayMs: 65 },
  firstRun: {
    maxPerGroup: { roblox: 8, evade: 7, trending: 7 },
    maxAgeHours: 72,
    quota: { status: 1, katalog: 2, developer: 2, map: 0, leak: 1, engine: 1, news: 1, evade: 7, trending: 7 },
  },
  normalRun: {
    maxPerGroup: { roblox: 8, evade: 7, trending: 8 },
    maxAgeHours: 36,
    simThreshold: 0.68,
    alertFails: 4,
  },
  limits: { items: 1400, posts: 2800, titles: 500, feed: 180, mpEnrich: 10, dfEnrich: 6, ghEnrich: 4, ogEnrich: 8 },
  colors: {
    base: 0x5865f2,
    heartbeat: 0x3b82f6,
    evade: 0x0ea5e9,
    evadePass: 0x22c55e,
    evadeBadge: 0xf59e0b,
    evadeEvent: 0x8b5cf6,
    trending: 0xf97316,
    rank1: 0xf59e0b,
    rank2: 0x3b82f6,
    rank3: 0xf97316,
    rank4: 0x10b981,
    rank5: 0x8b5cf6,
    katalog: 0x22c55e,
    offSale: 0xef4444,
    priceDown: 0x10b981,
    priceUp: 0xf97316,
    developer: 0x3b82f6,
    map: 0x06b6d4,
    leak: 0xf59e0b,
    engine: 0x6366f1,
    news: 0x38bdf8,
    statusDown: 0xef4444,
    statusWarn: 0xf59e0b,
    statusOk: 0x22c55e,
    alert: 0xef4444,
  },
  pings: { evade: "", trending: "", leak: "", onSale: "", outage: "" },

  // Target Utama: EVADE (Hexagon Development Community)
  evade: {
    enabled: true,
    placeId: 9872472334,
    universeId: 3647333358,
    url: "https://www.roblox.com/games/9872472334/Evade",
    groupUrl: "https://www.roblox.com/groups/6220194/Hexagon-Development-Community",
    wikiUrl: "https://evade.fandom.com/wiki/Evade_Wiki",
    boardHours: 6,  // kirim ulang ringkasan lengkap gamepass + badge + event Evade tiap 6 jam
    spikePct: 30,
    spikeMin: 3500,
  },

  // Modul Game Trend / Hype — KIRIM 1-PER-1 DETAIL (#1 s/d #5)
  trending: {
    enabled: true,
    detailCount: 5,       // jumlah top game yang dikirim 1 kartu penuh per game (#1..#5)
    boardHours: 6,        // kirim papan 1-per-1 ulang setiap 6 jam (dan selalu saat firstRun)
    topEnterRank: 15,     // alert real-time jika game baru masuk Top 15
    rankJumpMin: 4,       // alert jika naik >= 4 peringkat ke Top 12
    rankJumpMaxRank: 12,
    minPlaying: 2500,
    spikePct: 30,
    spikeMin: 3000,
    alertCooldownHours: 6,
    maxPassesShown: 5,
    maxBadgesShown: 3,
  },

  // Watchlist opsional tambahan
  trackedAssetIds: [],
  trackedPlaceIds: [],
  onlyNotifyNewIfSpecial: false,
  mapSpikePct: 50,
  mapSpikeMin: 300,

  // 8 Katalog Feeds
  catalogFeeds: [
    ["cat-official", "Official Drops", "https://catalog.roblox.com/v1/search/items/details?Category=1&CreatorTargetId=1&CreatorType=User&SortType=3&Limit=10&IncludeNotForSale=true", 3],
    ["cat-free-ugc", "Free UGC", "https://catalog.roblox.com/v1/search/items/details?Category=11&MaxPrice=0&SortType=3&Limit=10&IncludeNotForSale=false", 3],
    ["cat-limited", "Limited / Collectibles", "https://catalog.roblox.com/v1/search/items/details?Category=2&SortType=3&Limit=10&IncludeNotForSale=true", 3],
    ["cat-free", "Item Gratis", "https://catalog.roblox.com/v1/search/items/details?Category=1&MaxPrice=0&SortType=3&Limit=10&IncludeNotForSale=false", 2],
    ["cat-dynhead", "Dynamic Heads", "https://catalog.roblox.com/v1/search/items/details?Category=11&Subcategory=66&SortType=3&Limit=10&IncludeNotForSale=true", 2],
    ["cat-ugc", "Accessories / UGC", "https://catalog.roblox.com/v1/search/items/details?Category=11&SortType=3&Limit=30&IncludeNotForSale=true", 1],
    ["cat-clothing", "Clothing Terbaru", "https://catalog.roblox.com/v1/search/items/details?Category=3&SortType=3&Limit=10&IncludeNotForSale=true", 1],
    ["cat-recent", "Catalog Terbaru", "https://catalog.roblox.com/v1/search/items/details?Category=1&SortType=3&Limit=30&IncludeNotForSale=true", 0],
  ],

  // 5 DevForum Feeds
  devforumFeeds: [
    ["df-announce", "DevForum Announcements", "https://devforum.roblox.com/c/updates/announcements/36.json", false],
    ["df-release", "DevForum Release Notes", "https://devforum.roblox.com/c/updates/release-notes/62.json", false],
    ["df-updates", "DevForum Updates", "https://devforum.roblox.com/c/updates/45.json", false],
    ["df-latest", "DevForum Latest", "https://devforum.roblox.com/latest.json", true],
    ["df-top", "DevForum Top Daily", "https://devforum.roblox.com/top/daily.json", true],
  ],
  devKeywords: ["update","release","beta","announce","early access","marketplace","ugc","avatar","limited","studio","engine","api","security","policy","price","robux","event","creator","luau","fflag","cloud play","open cloud"],

  // 9 GitHub Repos
  githubRepos: [
    ["gh-tracker", "Roblox Client Tracker", "engine", "MaximumADHD/Roblox-Client-Tracker", "commits", 6],
    ["gh-fflag", "Roblox FFlag Tracker", "engine", "MaximumADHD/Roblox-FFlag-Tracker", "commits", 6],
    ["gh-docs", "Roblox Creator Docs", "developer", "Roblox/creator-docs", "commits", 6],
    ["gh-luau", "Luau", "developer", "luau-lang/luau", "releases", 2],
    ["gh-rojo", "Rojo", "developer", "rojo-rbx/rojo", "releases", 2],
    ["gh-luaulsp", "Luau LSP", "developer", "JohnnyMorganz/luau-lsp", "releases", 2],
    ["gh-stylua", "StyLua", "developer", "JohnnyMorganz/StyLua", "releases", 2],
    ["gh-selene", "Selene Linter", "developer", "Kampfkarren/selene", "releases", 2],
    ["gh-wally", "Wally", "developer", "UpliftGames/wally", "releases", 2],
  ],

  // 4 Client CDN Platforms
  clientVersions: [
    ["cv-winplayer", "Roblox Player (Win)", "https://clientsettingscdn.roblox.com/v2/client-version/WindowsPlayer"],
    ["cv-winstudio", "Roblox Studio (Win)", "https://clientsettingscdn.roblox.com/v2/client-version/WindowsStudio64"],
    ["cv-macplayer", "Roblox Player (Mac)", "https://clientsettingscdn.roblox.com/v2/client-version/MacPlayer"],
    ["cv-macstudio", "Roblox Studio (Mac)", "https://clientsettingscdn.roblox.com/v2/client-version/MacStudio"],
  ],

  // 1 Official Status Monitor
  statusApi: "https://4277980205320394.hostedstatus.com/1.0/status/59db90dbcdeb2f04dadcf16d",

  // 25 RSS / Atom Feeds
  rssFeeds: [
    ["evade-wiki", "Evade Wiki", "evade", true, "https://evade.fandom.com/wiki/Special:RecentChanges?feed=rss"],
    ["gn-evade-en", "GNews • Evade (EN)", "evade", true, "https://news.google.com/rss/search?q=%22Roblox+Evade%22+(update+OR+event+OR+codes+OR+gamepass+OR+nextbot)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-evade-id", "GNews • Evade (ID)", "evade", true, "https://news.google.com/rss/search?q=%22Evade%22+Roblox+(kode+OR+update+OR+event+OR+bocoran)&hl=id&gl=ID&ceid=ID:id"],
    ["bing-evade", "Bing • Evade Updates", "evade", true, "https://www.bing.com/news/search?q=Roblox+Evade+(update+OR+codes+OR+event+OR+gamepass)&format=rss"],
    ["gn-trend-en", "GNews • Viral Roblox (EN)", "trending", true, "https://news.google.com/rss/search?q=roblox+(%22trending%22+OR+%22blowing+up%22+OR+%22viral+game%22+OR+%22new+popular+game%22+OR+%22concurrent+players%22)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-trend-id", "GNews • Game Viral (ID)", "trending", true, "https://news.google.com/rss/search?q=roblox+(viral+OR+ramai+OR+trending+OR+populer+OR+hype)+game&hl=id&gl=ID&ceid=ID:id"],
    ["rss-blog", "Official Roblox Blog", "news", true, "https://blog.roblox.com/feed/"],
    ["rss-gamerj", "GamerJournalist Roblox", "news", true, "https://gamerjournalist.com/roblox/feed/"],
    ["rss-eurogamer", "Eurogamer", "news", true, "https://www.eurogamer.net/feed", /\broblox\b/i],
    ["rss-pcgamesn", "PCGamesN", "news", true, "https://www.pcgamesn.com/mainrss.xml", /\broblox\b/i],
    ["bing-leak", "Bing • Leaks & UGC", "leak", true, "https://www.bing.com/news/search?q=Roblox+(leak+OR+upcoming+OR+limited+OR+UGC+OR+datamine)&format=rss"],
    ["bing-map", "Bing • Map & Codes", "map", true, "https://www.bing.com/news/search?q=Roblox+(game+update+OR+patch+notes+OR+event+OR+codes)&format=rss"],
    ["bing-news", "Bing • Roblox News", "news", true, "https://www.bing.com/news/search?q=Roblox+(announcement+OR+release+OR+creator+OR+update)&format=rss"],
    ["bing-status", "Bing • Outage & Policy", "news", true, "https://www.bing.com/news/search?q=Roblox+(down+OR+outage+OR+maintenance+OR+security+OR+policy)&format=rss"],
    ["gn-newsroom", "Roblox Newsroom", "news", true, "https://news.google.com/rss/search?q=site:about.roblox.com&hl=en-US&gl=US&ceid=US:en"],
    ["gn-pgg", "Pro Game Guides", "map", true, "https://news.google.com/rss/search?q=site:progameguides.com+roblox&hl=en-US&gl=US&ceid=US:en"],
    ["gn-pt", "Pocket Tactics", "map", true, "https://news.google.com/rss/search?q=site:pockettactics.com+roblox&hl=en-US&gl=US&ceid=US:en"],
    ["gn-pushsq", "Push Square", "news", true, "https://news.google.com/rss/search?q=site:pushsquare.com+roblox&hl=en-US&gl=US&ceid=US:en"],
    ["gn-leak-en", "GNews • Leaks (EN)", "leak", true, "https://news.google.com/rss/search?q=roblox+(leak+OR+leaks+OR+upcoming+OR+limited+OR+%22free+ugc%22+OR+datamine)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-leak-id", "GNews • Bocoran (ID)", "leak", true, "https://news.google.com/rss/search?q=roblox+(bocoran+OR+leak+OR+gratis+OR+limited+OR+event)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-map-en", "GNews • Map & Codes (EN)", "map", true, "https://news.google.com/rss/search?q=roblox+(%22patch+notes%22+OR+%22new+update%22+OR+%22redeem+codes%22+OR+event)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-map-id", "GNews • Map & Kode (ID)", "map", true, "https://news.google.com/rss/search?q=roblox+(kode+OR+redeem+OR+%22update+baru%22+OR+map+OR+server)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-news-en", "GNews • News (EN)", "news", true, "https://news.google.com/rss/search?q=roblox+(update+OR+announcement+OR+release+OR+feature+OR+down)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-news-id", "GNews • Berita (ID)", "news", true, "https://news.google.com/rss/search?q=roblox+(berita+OR+update+OR+robux+OR+fitur+OR+down)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-dev-en", "GNews • Creator (EN)", "developer", true, "https://news.google.com/rss/search?q=roblox+(studio+OR+creator+OR+marketplace+OR+developer+OR+%22open+cloud%22)&hl=en-US&gl=US&ceid=US:en"],
  ],
};

// Semua kategori punya warna tombol kontras (PRIMARY / SUCCESS / DANGER)
const CAT = {
  evade:     { group: "evade",    label: "Evade",   icon: "🎯", btnStyle: BTN_STYLE.PRIMARY, color: CFG.colors.evade,      url: CFG.evade.url, linkLabel: "Main Evade" },
  trending:  { group: "trending", label: "Trend",   icon: "🔥", btnStyle: BTN_STYLE.DANGER,  color: CFG.colors.trending,   url: "https://www.roblox.com/charts", linkLabel: "Roblox Charts" },
  katalog:   { group: "roblox",   label: "Katalog", icon: "🛒", btnStyle: BTN_STYLE.SUCCESS, color: CFG.colors.katalog,    url: "https://www.roblox.com/catalog", linkLabel: "Semua Katalog" },
  developer: { group: "roblox",   label: "Dev",     icon: "💻", btnStyle: BTN_STYLE.PRIMARY, color: CFG.colors.developer,  url: "https://devforum.roblox.com/c/updates/45", linkLabel: "DevForum" },
  map:       { group: "roblox",   label: "Map",     icon: "📍", btnStyle: BTN_STYLE.PRIMARY, color: CFG.colors.map,        url: "https://www.roblox.com/discover", linkLabel: "Discover Map" },
  leak:      { group: "roblox",   label: "Leak",    icon: "⚡", btnStyle: BTN_STYLE.DANGER,  color: CFG.colors.leak,       url: "https://www.roblox.com/catalog?SortType=3", linkLabel: "Item Terbaru" },
  engine:    { group: "roblox",   label: "Engine",  icon: "🧩", btnStyle: BTN_STYLE.PRIMARY, color: CFG.colors.engine,     url: "https://devforum.roblox.com/c/updates/release-notes/62", linkLabel: "Release Notes" },
  status:    { group: "roblox",   label: "Status",  icon: "📡", btnStyle: BTN_STYLE.SUCCESS, color: CFG.colors.statusOk,   url: "https://status.roblox.com/", linkLabel: "Status Roblox" },
  news:      { group: "roblox",   label: "News",    icon: "📰", btnStyle: BTN_STYLE.PRIMARY, color: CFG.colors.news,       url: "https://about.roblox.com/newsroom", linkLabel: "Newsroom" },
};

const GROUPS = {
  roblox:   { label: "Update Roblox", icon: "🎮", color: CFG.colors.base,     cats: ["status", "katalog", "developer", "map", "leak", "engine", "news"] },
  evade:    { label: "Evade Intel",   icon: "🎯", color: CFG.colors.evade,    cats: ["evade"] },
  trending: { label: "Game Trend",    icon: "🔥", color: CFG.colors.trending, cats: ["trending"] },
};

const RANK_COLORS = [CFG.colors.rank1, CFG.colors.rank2, CFG.colors.rank3, CFG.colors.rank4, CFG.colors.rank5];

const ASSET_TYPES = {
  2:"T-Shirt",8:"Hat",11:"Shirt",12:"Pants",17:"Head",18:"Face",19:"Gear",
  27:"Torso",41:"Hair",42:"Face Acc",43:"Neck Acc",44:"Shoulder Acc",
  45:"Front Acc",46:"Back Acc",47:"Waist Acc",61:"Emote",64:"T-Shirt Acc",
  65:"Shirt Acc",66:"Pants Acc",67:"Jacket",68:"Sweater",69:"Shorts",
  70:"Left Shoe",71:"Right Shoe",72:"Dress/Skirt",76:"Eyebrow",77:"Eyelash",
  78:"Mood",79:"Dynamic Head",
};

// ============================================================
// CORE HELPERS
// ============================================================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s, n = 14) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, n);
const cut = (s, n) => ((s = String(s ?? "").trim()).length <= n ? s : s.slice(0, Math.max(0, n - 1)).trimEnd() + "…");
const safeUrl = (u) => {
  const s = String(u || "").trim();
  return /^https?:\/\/\S+$/i.test(s) && s.length <= 512 ? s : undefined;
};
const mdUrl = (u) => {
  const s = safeUrl(u);
  return s ? s.replace(/\(/g, "%28").replace(/\)/g, "%29") : undefined;
};
const fmtNum = (v) => Number(v || 0).toLocaleString("en-US");
const fmtCompact = (v) => {
  const n = Number(v || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
};
const fmtRobux = (v) => (v == null ? "Off Sale" : v === 0 ? "GRATIS" : `${fmtNum(v)} R$`);
const fmtBytes = (b) => (!b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const validIso = (d) => { const x = new Date(d || Date.now()); return Number.isNaN(x.getTime()) ? new Date().toISOString() : x.toISOString(); };
const unixOf = (iso) => Math.floor(new Date(validIso(iso)).getTime() / 1000);
const ageHours = (iso) => Math.max(0, (Date.now() - new Date(iso || Date.now()).getTime()) / 36e5);
const fav = (u) => { try { return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(u).hostname)}`; } catch { return undefined; } };
const routeGroup = (catOrGroup) => (GROUPS[catOrGroup] ? catOrGroup : (CAT[catOrGroup]?.group || "roblox"));
const cleanLabel = (s, max = 26) => cut(String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim(), max) || "Info";

function mdLink(label, url, emoji = "") {
  const u = mdUrl(url);
  if (!u) return "";
  const txt = String(label || "Buka").replace(/[[\]()]/g, "").trim();
  return `${emoji ? `${emoji} ` : ""}**[${txt}](${u})**`;
}

function diffLines(oldText, newText) {
  const oldArr = String(oldText || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4);
  const newArr = String(newText || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4);
  const oldSet = new Set(oldArr);
  const newSet = new Set(newArr);
  return {
    added: newArr.filter((l) => !oldSet.has(l)),
    removed: oldArr.filter((l) => !newSet.has(l)),
  };
}

function extractEventHints(title, desc) {
  const text = `${title || ""}\n${desc || ""}`;
  const hints = [];
  const tags = [...String(title || "").matchAll(/\[([^\]]{2,24})\]/g)].map((m) => m[1].trim());
  const eventTags = tags.filter((t) => /event|upd|update|winter|xmas|christmas|halloween|summer|spring|easter|valentine|anniversary|new|code|season|part|limited|2x|3x|beta|release/i.test(t));
  if (eventTags.length) hints.push(`Tag Judul: ${eventTags.slice(0, 4).map((t) => `\`[${t}]\``).join(" ")}`);
  const dateLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 6 && l.length <= 140 && /(until|ends?|starts?|release|update every|every (mon|tue|wed|thu|fri|sat|sun)|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|202\d|event|patch|redeem|code)/i.test(l))
    .slice(0, 3);
  for (const dl of dateLines) hints.push(cut(dl.replace(/^[•\-*\s]+/, ""), 120));
  return hints;
}

function recencyBoost(iso) {
  const h = ageHours(iso);
  if (h <= 0.5) return 1.6;
  if (h <= 2) return 1.0;
  if (h <= 6) return 0.5;
  if (h <= 18) return 0.1;
  return -0.6;
}

async function pMap(list, limit, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length || 1) }, async () => {
      while (i < list.length) {
        const idx = i++;
        try { out[idx] = await fn(list[idx], idx); } catch { out[idx] = undefined; }
      }
    })
  );
  return out;
}

function decodeEnt(s) {
  const map = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" ", ndash:"–", mdash:"—", hellip:"…", lsquo:"‘", rsquo:"’", ldquo:"“", rdquo:"”" };
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => { const c = parseInt(h, 16); return c >= 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m; })
    .replace(/&#(\d+);/g, (m, d) => { const c = parseInt(d, 10); return c >= 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m; })
    .replace(/&([a-z]+);/gi, (m, k) => map[k.toLowerCase()] ?? m);
}

const stripHtml = (s) => decodeEnt(s)
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
  .replace(/<br\s*\/?>/gi, "\n")
  .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/[ \t]+/g, " ")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

function safeImg(raw, base) {
  let s = decodeEnt(raw).trim();
  if (!s || /^data:/i.test(s)) return undefined;
  if (s.startsWith("//")) s = "https:" + s;
  if (base && !/^https?:\/\//i.test(s)) { try { s = new URL(s, base).toString(); } catch { return undefined; } }
  if (!/^https?:\/\/\S+$/i.test(s) || /\.svg(\?|$)/i.test(s) || /\/(emoji|letter_avatar|transparent|spacer|pixel|tracking)\b/i.test(s)) return undefined;
  return s;
}

function nextCronUnix() {
  const now = new Date();
  const cands = [];
  for (const h of [0, 1]) for (const m of CFG.cronMins) {
    const d = new Date(now);
    d.setUTCHours(now.getUTCHours() + h, m, 0, 0);
    if (d.getTime() > now.getTime() + 15000) cands.push(d.getTime());
  }
  return Math.floor((cands.sort((a, b) => a - b)[0] || Date.now() + 600000) / 1000);
}

function normUrl(u) {
  try {
    const x = new URL(u);
    ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","oc","ref"].forEach((p) => x.searchParams.delete(p));
    x.hash = "";
    return x.toString().replace(/\/+$/, "").toLowerCase();
  } catch { return String(u || "").trim().toLowerCase(); }
}

function unwrapBing(u) {
  try {
    const x = new URL(decodeEnt(u).trim());
    if (x.hostname.endsWith("bing.com") && x.pathname.includes("apiclick")) return x.searchParams.get("url") || u;
  } catch {}
  return decodeEnt(u).trim();
}

const STOP = new Set(["the","and","for","with","that","from","this","your","new","how","are","will","have","what","into","more","all","dan","yang","ini","itu","untuk","dari","dengan","pada","bisa","akan","ada","jadi"]);
const cleanTitle = (t) => String(t || "").replace(/\s+(?:[-|–—]|on)\s+[^-|–—]{2,36}$/i, "").trim();
const tokenize = (t) => cleanTitle(t).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
function isDupTitle(state, title) {
  const tok = tokenize(title);
  if (tok.length < 3) return false;
  const sA = new Set(tok);
  return state.recentTitles.some((p) => {
    const sB = new Set(p.t);
    let inter = 0;
    for (const w of sA) if (sB.has(w)) inter++;
    return inter / (sA.size + sB.size - inter || 1) >= CFG.normalRun.simThreshold;
  });
}
const addTitle = (state, title) => { const tok = tokenize(title); if (tok.length >= 3) state.recentTitles.push({ t: tok.slice(0, 18) }); };

// ============================================================
// TRANSLATION (AUTO-SKIP BAHASA INDONESIA)
// ============================================================
let trUsed = 0;
function isIndo(text) {
  const s = ` ${String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ")} `;
  const keys = [" yang "," dan "," ini "," untuk "," dari "," dengan "," pada "," bisa "," akan "," terbaru "," gratis "," kode "," pemain "," bocoran "," fitur "," harga "," baru "," tidak "," sudah "," cara "," daftar "," hadiah "];
  let n = 0;
  for (const k of keys) if (s.includes(k)) n++;
  return n >= 2 || (s.trim().split(/\s+/).length <= 6 && n >= 1);
}

async function trId(text) {
  const q = String(text || "").replace(/\s+/g, " ").trim();
  if (!CFG.translate.enabled || q.length < 5 || isIndo(q) || trUsed >= CFG.translate.maxCalls) return "";
  trUsed++;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t&q=${encodeURIComponent(cut(q, 420))}`;
    const res = await fetch(url, { headers: { "User-Agent": CFG.ua }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return "";
    const json = await res.json();
    const out = Array.isArray(json?.[0]) ? json[0].map((c) => c?.[0] || "").join("").trim() : "";
    await sleep(CFG.translate.delayMs);
    return out && out.toLowerCase() !== cut(q, 420).toLowerCase() ? out : "";
  } catch { return ""; }
}

// ============================================================
// FULL-COLOR DISCORD COMPONENTS V2 BUILDERS + VALIDATOR
// ============================================================
let _btnSeq = 0;
const makeBtnId = (prefix = "c") => {
  _btnSeq = (_btnSeq + 1) % 999999;
  return `ri_${String(prefix).replace(/[^a-z0-9_]/gi, "").slice(0, 12)}_${_btnSeq}`;
};

// Kontras tinggi: tidak pernah mengeluarkan BTN_STYLE.SECONDARY (abu-abu)!
function colorBtn(label, style = BTN_STYLE.PRIMARY, emoji = "", key = "b", max = 22) {
  const safeStyle = (style === BTN_STYLE.SUCCESS || style === BTN_STYLE.DANGER) ? style : BTN_STYLE.PRIMARY;
  const b = {
    type: 2,
    style: safeStyle,
    custom_id: makeBtnId(key),
    label: cleanLabel(label, max),
    disabled: !CFG.ui.brightButtons, // true = redup, false = 100% full color terang
  };
  if (emoji) b.emoji = { name: emoji };
  return b;
}

function linkBtn(label, url, emoji = "", max = 24) {
  const u = safeUrl(url);
  if (!u) return null;
  const b = { type: 2, style: BTN_STYLE.LINK, label: cleanLabel(label, max), url: u };
  if (emoji) b.emoji = { name: emoji };
  return b;
}

function actionRow(buttons) {
  const list = (buttons || []).filter(Boolean).slice(0, 5);
  return list.length ? { type: 1, components: list } : null;
}

function btnGrid(buttons, perRow = 2, maxRows = 4) {
  const valid = (buttons || []).filter(Boolean).slice(0, perRow * maxRows);
  const rows = [];
  for (let i = 0; i < valid.length; i += perRow) rows.push(actionRow(valid.slice(i, i + perRow)));
  return rows.filter(Boolean);
}

const textComp = (content) => {
  const c = String(content || "").trim();
  return c ? { type: 10, content: cut(c, 1600) } : null;
};

const sepComp = (spacing = 1) => ({ type: 14, divider: true, spacing });

function buildLinkStrip(links) {
  const valid = (links || []).filter((x) => x && safeUrl(x[1])).slice(0, 5);
  if (!valid.length) return { row: null, md: "" };
  if (CFG.ui.useGreyLinkButtons) {
    return { row: actionRow(valid.map(([lbl, u, em]) => linkBtn(lbl, u, em || "🔗", 24))), md: "" };
  }
  const md = valid.map(([lbl, u, em]) => mdLink(lbl, u, em || "🔗")).filter(Boolean).join("  •  ");
  return { row: null, md };
}

function countV2Nodes(list) {
  let n = 0;
  for (const c of list || []) {
    if (!c) continue;
    n++;
    if (Array.isArray(c.components)) n += countV2Nodes(c.components);
    if (c.accessory) n++;
    if (Array.isArray(c.items)) n += c.items.length;
  }
  return n;
}

function sumV2Chars(list) {
  let n = 0;
  for (const c of list || []) {
    if (!c) continue;
    if (c.type === 10 && typeof c.content === "string") n += c.content.length;
    if (Array.isArray(c.components)) n += sumV2Chars(c.components);
  }
  return n;
}

function sanitizeV2(payload) {
  const seenIds = new Set();
  const cleanNode = (node) => {
    if (!node || typeof node !== "object") return null;
    if (node.type === 10) {
      const txt = String(node.content || "").trim();
      return txt ? { type: 10, content: cut(txt, 1600) } : null;
    }
    if (node.type === 14) return { type: 14, divider: true, spacing: node.spacing === 2 ? 2 : 1 };
    if (node.type === 11) {
      const u = safeImg(node.media?.url);
      return u ? { type: 11, media: { url: u } } : null;
    }
    if (node.type === 12) {
      const items = (node.items || []).map((it) => safeImg(it?.media?.url)).filter(Boolean).slice(0, 4).map((url) => ({ media: { url } }));
      return items.length ? { type: 12, items } : null;
    }
    if (node.type === 2) {
      if (node.style === BTN_STYLE.LINK) {
        const u = safeUrl(node.url);
        if (!u) return null;
        return {
          type: 2,
          style: BTN_STYLE.LINK,
          label: cleanLabel(node.label, 80),
          url: u,
          ...(node.emoji?.name ? { emoji: { name: node.emoji.name } } : {}),
        };
      }
      // Paksa non-grey!
      const st = (node.style === BTN_STYLE.SUCCESS || node.style === BTN_STYLE.DANGER) ? node.style : BTN_STYLE.PRIMARY;
      let cid = String(node.custom_id || makeBtnId("u")).slice(0, 95);
      while (seenIds.has(cid)) cid = `${cid.slice(0, 88)}_${Math.floor(Math.random() * 9999)}`;
      seenIds.add(cid);
      return {
        type: 2,
        style: st,
        custom_id: cid,
        label: cleanLabel(node.label, 80),
        disabled: Boolean(node.disabled),
        ...(node.emoji?.name ? { emoji: { name: node.emoji.name } } : {}),
      };
    }
    if (node.type === 1) {
      const btns = (node.components || []).map(cleanNode).filter(Boolean).slice(0, 5);
      return btns.length ? { type: 1, components: btns } : null;
    }
    if (node.type === 9) {
      const t = (node.components || []).map(cleanNode).filter((x) => x && x.type === 10).slice(0, 3);
      const acc = cleanNode(node.accessory);
      if (!t.length) return null;
      return acc ? { type: 9, components: t, accessory: acc } : t[0];
    }
    if (node.type === 17) {
      const ch = (node.components || []).map(cleanNode).filter(Boolean);
      return ch.length ? { type: 17, accent_color: Number(node.accent_color || CFG.colors.base), components: ch } : null;
    }
    return null;
  };

  let comps = (payload.components || []).map(cleanNode).filter(Boolean);
  const cont = comps.find((c) => c.type === 17);
  // Pastikan total komponen <= 39 (batas keras Discord V2 = 40)
  while (cont && countV2Nodes(comps) > 39 && cont.components.length > 2) {
    cont.components.splice(cont.components.length - 2, 1);
  }
  // Pastikan total teks <= 3600 karakter (batas keras Discord V2 = 4000)
  while (cont && sumV2Chars(comps) > 3600) {
    const longest = cont.components.filter((x) => x.type === 10).sort((a, b) => b.content.length - a.content.length)[0];
    if (!longest || longest.content.length < 120) break;
    longest.content = cut(longest.content, Math.floor(longest.content.length * 0.72));
  }
  return { ...payload, flags: IS_COMPONENTS_V2, components: comps };
}

function buildV2Card({ color, headerBtns, subtitle, title, summary, iconUrl, bannerUrl, bullets, sections, gridButtons, links, footer, ping }) {
  const children = [];

  if (headerBtns?.length) {
    const r = actionRow(headerBtns);
    if (r) children.push(r, sepComp(1));
  }

  const headLines = [];
  if (subtitle) headLines.push(`-# ${subtitle}`);
  if (title) headLines.push(`### ${cut(title, 200)}`);
  if (summary) headLines.push(cut(summary, 700));
  const headText = headLines.join("\n");

  const cIcon = safeImg(iconUrl);
  const cBanner = safeImg(bannerUrl);

  if (cIcon) {
    children.push({
      type: 9,
      components: [textComp(headText || "### Update")],
      accessory: { type: 11, media: { url: cIcon } },
    });
  } else if (headText) {
    children.push(textComp(headText));
  }

  if (cBanner && cBanner !== cIcon) {
    children.push({ type: 12, items: [{ media: { url: cBanner } }] });
  }

  if (gridButtons?.length) {
    children.push(sepComp(1), ...btnGrid(gridButtons, 2, 3));
  }

  if (bullets && String(bullets).trim()) {
    children.push(sepComp(1), textComp(cut(bullets, 900)));
  }

  if (Array.isArray(sections) && sections.length) {
    for (const sec of sections.slice(0, 3)) {
      if (!sec || (!sec.body && !sec.header && !sec.buttons?.length)) continue;
      children.push(sepComp(1));
      if (sec.buttons?.length) {
        const sr = actionRow(sec.buttons.slice(0, 3));
        if (sr) children.push(sr);
      }
      const txt = [sec.header ? `**${sec.header}**` : "", sec.body || ""].filter(Boolean).join("\n");
      if (txt) children.push(textComp(cut(txt, 850)));
    }
  }

  const strip = buildLinkStrip(links);
  if (strip.row) children.push(sepComp(1), strip.row);
  else if (strip.md) children.push(sepComp(1), textComp(strip.md));

  if (footer && CFG.ui.showSourceFooter) {
    children.push(textComp(`-# ${cut(footer, 200)}`));
  }

  const top = [];
  if (ping) top.push(textComp(ping));
  top.push({ type: 17, accent_color: color ?? CFG.colors.base, components: children.filter(Boolean) });

  return sanitizeV2({
    flags: IS_COMPONENTS_V2,
    components: top,
    allowed_mentions: ping ? { parse: ["roles"] } : { parse: [] },
  });
}

// ============================================================
// STATE & ARCHIVE (MIGRASI AMAN DARI v8/v9)
// ============================================================
function loadState() {
  const base = {
    meta: { initialized: false, version: 10, runCount: 0, totalSent: 0, lastRunAt: null, lastHb: {} },
    evade: { initialized: false, game: null, passes: {}, badges: {}, places: {}, products: {}, events: {}, boardAt: null },
    trending: { initialized: false, ranks: {}, details: {}, alerted: {}, boardAt: null, snapshot: [] },
    health: {}, etags: {}, status: null, items: {}, maps: {}, p2u: {}, cv: {}, posts: [], recentTitles: [],
  };
  try {
    if (!fs.existsSync(CFG.stateFile)) return base;
    const raw = JSON.parse(fs.readFileSync(CFG.stateFile, "utf8"));
    return {
      ...base, ...raw,
      meta: { ...base.meta, ...(raw.meta || {}), lastHb: raw.meta?.lastHb || {}, initialized: Boolean(raw.meta?.initialized ?? raw.initialized), version: 10 },
      evade: { ...base.evade, ...(raw.evade || {}), passes: raw.evade?.passes || {}, badges: raw.evade?.badges || {}, places: raw.evade?.places || {}, products: raw.evade?.products || {}, events: raw.evade?.events || {} },
      trending: { ...base.trending, ...(raw.trending || {}), ranks: raw.trending?.ranks || {}, details: raw.trending?.details || {}, alerted: raw.trending?.alerted || {}, snapshot: Array.isArray(raw.trending?.snapshot) ? raw.trending.snapshot : [] },
      etags: raw.etags || {},
      p2u: raw.p2u || raw.placeToUniverse || {},
      cv: raw.cv || {},
      posts: Array.isArray(raw.posts) ? raw.posts : [],
      recentTitles: Array.isArray(raw.recentTitles) ? raw.recentTitles.map((x) => ({ t: x.t || x.tokens || [] })) : [],
    };
  } catch (e) {
    console.warn("State parse warning, starting fresh:", e.message);
    return base;
  }
}

function saveState(state) {
  state.posts = state.posts.slice(-CFG.limits.posts);
  state.recentTitles = state.recentTitles.slice(-CFG.limits.titles);
  const items = Object.entries(state.items);
  if (items.length > CFG.limits.items) {
    items.sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    state.items = Object.fromEntries(items.slice(-CFG.limits.items));
  }
  const etagCut = Date.now() - 7 * 864e5;
  state.etags = Object.fromEntries(Object.entries(state.etags || {}).filter(([, v]) => (v?.at || 0) > etagCut));
  fs.writeFileSync(CFG.stateFile, JSON.stringify(state));
}

function saveFeed(newItems, report, state) {
  if (!CFG.saveFeedFile) return;
  let prev = [];
  try { if (fs.existsSync(CFG.feedFile)) prev = JSON.parse(fs.readFileSync(CFG.feedFile, "utf8"))?.items || []; } catch {}
  const map = new Map();
  for (const x of [...prev, ...newItems]) if (x?.sid) map.set(x.sid, x);
  const items = [...map.values()].sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0)).slice(0, CFG.limits.feed);
  fs.writeFileSync(CFG.feedFile, JSON.stringify({
    ver: 10,
    updatedAt: new Date().toISOString(),
    nextRunUnix: nextCronUnix(),
    runCount: state.meta.runCount,
    stats: { total: items.length, ok: report.sources.filter((s) => s.ok).length, all: report.sources.length },
    items,
  }));
}

function markHealth(state, report, key, label, cat, ok, count, err = null, cached = false, optional = false) {
  const prev = state.health[key] || { fails: 0 };
  const h = { ok, count, fails: ok ? 0 : prev.fails + 1, at: new Date().toISOString() };
  state.health[key] = h;
  report.sources.push({ key, label, cat, group: routeGroup(cat), ok, count, cached, optional, error: err || null, health: h });
  if (!ok) console.warn(`[HEALTH] FAIL ${key} (${label}): ${err}`);
}

// ============================================================
// HTTP, ETAG & DISCORD SENDER (WITH DETAILED LOGGING & FALLBACK)
// ============================================================
async function http(url, opts = {}, retries = 1, ms = CFG.timeout) {
  const headers = { "User-Agent": CFG.ua, ...(opts.headers || {}) };
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { ...opts, headers, signal: AbortSignal.timeout(ms) });
      if ((r.status === 429 || r.status >= 500) && i < retries) {
        const ra = Number(r.headers.get("retry-after")) || 0;
        await sleep(ra > 0 ? Math.min(ra * 1000, 6000) : 850 * (2 ** i));
        continue;
      }
      return r;
    } catch (e) {
      if (i >= retries) throw e;
      await sleep(650 * (2 ** i));
    }
  }
}

async function fetchCached(state, key, url, headers = {}, bypass = false) {
  const etag = bypass ? "" : state.etags[key]?.e;
  const res = await http(url, { headers: { ...headers, ...(etag ? { "If-None-Match": etag } : {}) } }, 1);
  if (res.status === 304) return { notModified: true, res };
  if (res.ok) {
    const newEtag = res.headers.get("etag");
    if (newEtag) state.etags[key] = { e: newEtag, at: Date.now() };
  }
  return { notModified: false, res };
}

function resolveTarget(catOrGroup) {
  const grp = routeGroup(catOrGroup);
  const ch = CHANNELS[catOrGroup] || CHANNELS[grp] || CHANNELS.roblox || CHANNELS.default;
  if (BOT_TOKEN && ch) {
    return { targetKey: `bot:${ch}`, endpoint: `https://discord.com/api/v10/channels/${ch}/messages`, isBot: true, group: grp };
  }
  const wh = WEBHOOKS[catOrGroup] || WEBHOOKS[grp] || WEBHOOKS.roblox || WEBHOOKS.default;
  const v2Wh = wh ? (wh.includes("?") ? `${wh}&with_components=true` : `${wh}?with_components=true`) : "";
  return { targetKey: `wh:${sha1(wh || "none", 8)}`, endpoint: v2Wh, fallbackEndpoint: wh, isBot: false, group: grp };
}

async function postDiscordRaw(endpoint, isBot, payload) {
  const headers = { "Content-Type": "application/json", ...(isBot ? { Authorization: `Bot ${BOT_TOKEN}` } : {}) };
  for (let i = 0; i < 3; i++) {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(CFG.timeout) });
    if (res.status === 429) {
      const d = await res.json().catch(() => ({}));
      const ra = Number(res.headers.get("retry-after")) || d.retry_after || 2;
      await sleep(Math.ceil(ra * 1000) + 300);
      continue;
    }
    if (!res.ok) {
      const txt = cut(await res.text().catch(() => ""), 400);
      const err = new Error(`Discord ${res.status}: ${txt}`);
      err.status = res.status;
      if (res.status >= 400 && res.status < 500) throw err;
      if (i === 2) throw err;
      await sleep(1000);
      continue;
    }
    const rem = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    await sleep(rem === "0" && reset > 0 ? Math.min(reset * 1000 + 250, 8000) : 760);
    return;
  }
}

async function sendMessage(catOrGroup, built) {
  const tgt = resolveTarget(catOrGroup);
  if (DRY_RUN) {
    console.log(`[DRY -> ${tgt.group} (${tgt.targetKey})] nodes=${countV2Nodes(built.v2?.components)} chars=${sumV2Chars(built.v2?.components)} | ${built.debugTitle}`);
    return tgt.targetKey;
  }
  if (CFG.useV2 && built.v2) {
    try {
      await postDiscordRaw(tgt.endpoint, tgt.isBot, built.v2);
      return tgt.targetKey;
    } catch (e) {
      console.error(`[V2 ERROR -> ${tgt.group}] ${e.message}`);
      if (!built.embed) throw e;
      console.warn(`[FALLBACK EMBED -> ${tgt.group}] sending classic embed...`);
    }
  }
  await postDiscordRaw(tgt.isBot ? tgt.endpoint : (tgt.fallbackEndpoint || tgt.endpoint), tgt.isBot, built.embed);
  return tgt.targetKey;
}

// ============================================================
// SHARED ROBLOX DEEP DATA FETCHERS (GAME, VOTES, GAMEPASS, BADGE, VIRTUAL EVENTS)
// ============================================================
async function fetchUniverseMeta(universeIds) {
  const uniq = [...new Set(universeIds.map(String).filter(Boolean))].slice(0, 40);
  if (!uniq.length) return { games: new Map(), votes: new Map(), banners: new Map(), icons: new Map() };
  const qs = uniq.join(",");
  const [gRes, vRes, thRes, icRes] = await Promise.allSettled([
    http(`https://games.roblox.com/v1/games?universeIds=${qs}`).then((r) => (r.ok ? r.json() : null)),
    http(`https://games.roblox.com/v1/games/votes?universeIds=${qs}`).then((r) => (r.ok ? r.json() : null)),
    http(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${qs}&size=768x432&format=Png&countPerUniverse=1`).then((r) => (r.ok ? r.json() : null)),
    http(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${qs}&size=256x256&format=Png&isCircular=false`).then((r) => (r.ok ? r.json() : null)),
  ]);

  const games = new Map(((gRes.status === "fulfilled" && gRes.value?.data) || []).map((d) => [String(d.id), d]));
  const votes = new Map(((vRes.status === "fulfilled" && vRes.value?.data) || []).map((d) => [String(d.id), d]));
  const banners = new Map();
  if (thRes.status === "fulfilled") (thRes.value?.data || []).forEach((d) => d?.thumbnails?.[0]?.imageUrl && banners.set(String(d.universeId), d.thumbnails[0].imageUrl));
  const icons = new Map();
  if (icRes.status === "fulfilled") (icRes.value?.data || []).forEach((d) => d?.imageUrl && icons.set(String(d.targetId), d.imageUrl));
  return { games, votes, banners, icons };
}

async function fetchUniverseGamepasses(universeId) {
  let raw = [];
  let status = 0;
  try {
    const r = await http(`https://apis.roblox.com/game-passes/v1/universes/${universeId}/game-passes?passView=Full&pageSize=100`, {}, 1, CFG.enrichTimeout);
    status = r.status;
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      raw = Array.isArray(j?.gamePasses) ? j.gamePasses : (Array.isArray(j?.data) ? j.data : []);
    } else {
      const fb = await http(`https://games.roblox.com/v1/games/${universeId}/game-passes?limit=100&sortOrder=Asc`, {}, 1, CFG.enrichTimeout);
      status = fb.status;
      if (fb.ok) {
        const fj = await fb.json().catch(() => ({}));
        raw = Array.isArray(fj?.data) ? fj.data : [];
      }
    }
  } catch (e) {
    return { ok: false, error: e.message, passes: [] };
  }

  if (!raw.length && status >= 400) return { ok: false, error: `HTTP ${status}`, passes: [] };

  const passes = raw.map((p) => {
    const id = String(p.id);
    const name = String(p.displayName || p.name || `Gamepass #${id}`).trim();
    const desc = cut(stripHtml(p.displayDescription || p.description || ""), 280);
    const priceRaw = p.price;
    const forSale = typeof p.isForSale === "boolean" ? p.isForSale : (priceRaw != null);
    const price = forSale && priceRaw != null ? Number(priceRaw) : null;
    const isLimited = /limited|event|winter|xmas|christmas|halloween|summer|easter|season|jan\.|feb\.|mar\.|apr\.|may|jun\.|jul\.|aug\.|sep\.|oct\.|nov\.|dec\./i.test(`${name} ${desc}`);
    return { id, name, desc, forSale, price, isLimited, url: `https://www.roblox.com/game-pass/${id}`, icon: null };
  });

  if (passes.length) {
    const thRes = await http(`https://thumbnails.roblox.com/v1/game-passes?gamePassIds=${passes.slice(0, 30).map((x) => x.id).join(",")}&size=150x150&format=Png`, {}, 0, 4000)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const imgMap = new Map((thRes?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
    for (const p of passes) p.icon = imgMap.get(p.id) || null;
  }
  return { ok: true, error: null, passes };
}

async function fetchUniverseBadges(universeId, limit = 50) {
  try {
    const r = await http(`https://badges.roblox.com/v1/universes/${universeId}/badges?limit=${limit}&sortOrder=Desc`, {}, 1, CFG.enrichTimeout);
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}`, badges: [] };
    const j = await r.json().catch(() => ({}));
    const raw = Array.isArray(j?.data) ? j.data : [];
    const badges = raw.map((b) => {
      const st = b.statistics || {};
      return {
        id: String(b.id),
        name: String(b.displayName || b.name || `Badge #${b.id}`).trim(),
        desc: cut(stripHtml(b.displayDescription || b.description || ""), 260),
        enabled: Boolean(b.enabled),
        awardedCount: Number(st.awardedCount || 0),
        pastDayAwardedCount: Number(st.pastDayAwardedCount || 0),
        winRate: typeof st.winRatePercentage === "number" ? Number((st.winRatePercentage * 100).toFixed(1)) : null,
        created: validIso(b.created || b.updated),
        updated: validIso(b.updated || b.created),
        url: `https://www.roblox.com/badges/${b.id}`,
        icon: null,
      };
    });
    if (badges.length) {
      const bdTh = await http(`https://thumbnails.roblox.com/v1/badges/icons?badgeIds=${badges.slice(0, 15).map((x) => x.id).join(",")}&size=150x150&format=Png`, {}, 0, 4000)
        .then((res) => (res.ok ? res.json() : null)).catch(() => null);
      const map = new Map((bdTh?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
      for (const b of badges) b.icon = map.get(b.id) || null;
    }
    return { ok: true, error: null, badges };
  } catch (e) {
    return { ok: false, error: e.message, badges: [] };
  }
}

async function fetchUniverseEvents(universeId) {
  try {
    const r = await http(`https://apis.roblox.com/virtual-events/v1/universes/${universeId}/virtual-events`, {}, 0, 4500);
    if (!r.ok) return { ok: false, status: r.status, events: [] };
    const j = await r.json().catch(() => ({}));
    const raw = Array.isArray(j?.data) ? j.data : (Array.isArray(j) ? j : []);
    const events = raw.map((ev) => ({
      id: String(ev.id || ev.title || ""),
      title: String(ev.displayTitle || ev.title || "Event Game").trim(),
      subtitle: String(ev.displaySubtitle || ev.subtitle || "").trim(),
      desc: cut(stripHtml(ev.displayDescription || ev.description || ""), 220),
      startUtc: ev.eventTime?.startUtc || null,
      endUtc: ev.eventTime?.endUtc || null,
      status: String(ev.eventStatus || "unknown"),
      rsvp: Number(ev.rsvpCounters?.going || ev.goingCount || 0),
    })).filter((e) => e.id);
    return { ok: true, status: r.status, events };
  } catch {
    return { ok: false, status: 0, events: [] };
  }
}

function formatEventSection(vEvents, title, desc) {
  const active = (vEvents || []).filter((e) => {
    const end = e.endUtc ? new Date(e.endUtc).getTime() : 0;
    return !end || end > Date.now() - 3600e3;
  });
  if (active.length) {
    const lines = active.slice(0, 3).map((e) => {
      const startTs = e.startUtc ? unixOf(e.startUtc) : null;
      const endTs = e.endUtc ? unixOf(e.endUtc) : null;
      const started = startTs && startTs * 1000 <= Date.now();
      const timeStr = startTs && endTs
        ? `${started ? "Aktif sejak" : "Mulai"} <t:${startTs}:d> (<t:${startTs}:R>) → Selesai <t:${endTs}:d>`
        : startTs ? `Jadwal: <t:${startTs}:F> (<t:${startTs}:R>)` : "Jadwal belum diumumkan";
      const rsvpStr = e.rsvp > 0 ? ` · ${fmtCompact(e.rsvp)} RSVP` : "";
      return `» **${e.title}**\n　${timeStr}${rsvpStr}`;
    });
    return { hasOfficial: true, body: lines.join("\n"), count: active.length };
  }
  const hints = extractEventHints(title, desc);
  if (hints.length) {
    return { hasOfficial: false, body: hints.map((h) => `» ${h}`).join("\n"), count: 0 };
  }
  return { hasOfficial: false, body: "» Belum ada Virtual Event resmi terjadwal saat ini.", count: 0 };
}

function formatGamepassSection(passes, maxShow = 5) {
  if (!passes || !passes.length) return { body: "» Belum ada gamepass publik yang terdeteksi.", onSaleCount: 0, rangeText: "—" };
  const onSale = passes.filter((p) => p.forSale && p.price != null);
  const priced = onSale.map((p) => p.price).sort((a, b) => a - b);
  const rangeText = priced.length
    ? (priced[0] === priced[priced.length - 1] ? fmtRobux(priced[0]) : `${fmtRobux(priced[0])} – ${fmtRobux(priced[priced.length - 1])}`)
    : "Off Sale";

  const sorted = [...passes].sort((a, b) =>
    (b.forSale ? 1 : 0) - (a.forSale ? 1 : 0) ||
    (b.isLimited ? 1 : 0) - (a.isLimited ? 1 : 0) ||
    (a.price ?? 999999) - (b.price ?? 999999)
  );
  const lines = sorted.slice(0, maxShow).map((p) => {
    const tag = p.isLimited ? " ✦" : "";
    const priceStr = p.forSale ? `**${fmtRobux(p.price)}**` : "Off Sale";
    const link = `[${cut(p.name, 26)}](${mdUrl(p.url)})`;
    return `» ${link}${tag} — ${priceStr}`;
  });
  if (passes.length > maxShow) lines.push(`» _+ ${passes.length - maxShow} gamepass lainnya tersedia di halaman Store._`);
  return { body: lines.join("\n"), onSaleCount: onSale.length, rangeText };
}

// ============================================================
// XML / RSS / ATOM & SMART CLASSIFIER
// ============================================================
const xmlTag = (b, t) => {
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return b.match(new RegExp(`<${esc}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${esc}>`, "i"))?.[1] || "";
};
const xmlAttr = (b, t, a) => decodeEnt(b.match(new RegExp(`<${t}\\b[^>]*\\b${a}\\s*=\\s*["']([^"']+)["'][^>]*>`, "i"))?.[1] || "");

function parseXml(xml) {
  const atom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const re = atom ? /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi : /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  const out = [];
  let m;
  while ((m = re.exec(xml))) {
    const b = m[1];
    const titleRaw = stripHtml(xmlTag(b, "title"));
    if (!titleRaw) continue;
    let link = atom
      ? (xmlAttr(b, 'link[^>]*rel=["\']alternate["\']', "href") || xmlAttr(b, "link", "href") || stripHtml(xmlTag(b, "link")))
      : stripHtml(xmlTag(b, "link"));
    if (!link) { const g = stripHtml(xmlTag(b, "guid")); if (/^https?:\/\//i.test(g)) link = g; }
    link = unwrapBing(link);
    const sumRaw = atom ? (xmlTag(b, "summary") || xmlTag(b, "content") || xmlTag(b, "media:description")) : (xmlTag(b, "description") || xmlTag(b, "content:encoded"));
    const src = stripHtml(xmlTag(b, "source") || xmlTag(b, "News:Source") || xmlTag(b, "dc:creator") || xmlTag(b, "author"));
    let img = stripHtml(xmlTag(b, "News:Image")) || xmlAttr(b, "media:thumbnail", "url") || xmlAttr(b, "media:content", "url");
    if (!img) { const eu = xmlAttr(b, "enclosure", "url"); if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(eu) || /^image\//i.test(xmlAttr(b, "enclosure", "type"))) img = eu; }
    if (!img && sumRaw) img = decodeEnt(sumRaw).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)?.[1] || "";
    const title = src && titleRaw.endsWith(` - ${src}`) ? titleRaw.slice(0, -(` - ${src}`).length).trim() : titleRaw;
    out.push({
      id: sha1(normUrl(stripHtml(xmlTag(b, "guid") || xmlTag(b, "id")) || link || title)),
      title: cut(title, 220),
      link: safeUrl(link),
      summary: cut(stripHtml(sumRaw), 360),
      pubDate: validIso(stripHtml(xmlTag(b, "pubDate") || xmlTag(b, "published") || xmlTag(b, "updated"))),
      source: cut(src, 60),
      sourceUrl: safeUrl(xmlAttr(b, "source", "url")),
      image: safeImg(img, link),
    });
  }
  return out;
}

function classify(text, fallback = "news") {
  const s = String(text || "").toLowerCase();
  if (/\b(lawsuit|settlement|fine[sd]?|court|sued|attorney|child safety|stock|earnings|revenue|quarter|acquisition|acquires|ceo|outage|down right now)\b/.test(s)) {
    return { cat: "news", tag: /\b(outage|down right now)\b/.test(s) ? "OUTAGE" : "NEWS", prio: /\b(outage|down right now)\b/.test(s) ? 3.5 : 2.3 };
  }
  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased)\b/.test(s)) return { cat: "leak", tag: "LEAK", prio: 3.1 };
  if (/\b(free ugc|ugc drop|limited|collectible|off[\s-]?sale|on[\s-]?sale|price drop|promo code|catalog)\b/.test(s)) return { cat: "katalog", tag: "KATALOG", prio: 3.0 };
  if (/\b(fflag|fastflag|client tracker|bytecode|api dump)\b/.test(s)) return { cat: "engine", tag: "ENGINE", prio: 2.6 };
  if (/\b(studio|luau|creator hub|devforum|rojo|open cloud|developer|plugin)\b/.test(s)) return { cat: "developer", tag: "DEV", prio: 2.2 };
  if (/\b(patch notes|new update|game update|redeem code|codes|kode|map update|season|event)\b/.test(s)) return { cat: fallback === "developer" ? "developer" : "map", tag: fallback === "developer" ? "DEV" : "MAP/KODE", prio: 2.3 };
  return { cat: fallback, tag: CAT[fallback]?.label.toUpperCase() || "NEWS", prio: 1.5 };
}

// ============================================================
// COLLECTOR 1: TRENDING / HYPE — 1-PER-1 DETAIL CARDS (#1..#5)
// ============================================================
async function collectTrending(state, firstRun, report) {
  if (!CFG.trending.enabled) return [];
  const trInit = firstRun || !state.trending.initialized;
  const sessionId = crypto.randomUUID();
  const events = [];

  try {
    const sortsRes = await http(`https://apis.roblox.com/explore-api/v1/get-sorts?sessionId=${sessionId}&device=computer&country=all`, {
      headers: { Accept: "application/json" },
    });
    if (!sortsRes.ok) throw new Error(`Explore HTTP ${sortsRes.status}`);
    const sortsData = await sortsRes.json();
    const rawSorts = Array.isArray(sortsData?.sorts) ? sortsData.sorts : [];

    const want = [
      { re: /top[-_\s]?trending|^trending/i, label: "Top Trending" },
      { re: /up[-_\s]?and[-_\s]?coming/i, label: "Up & Coming" },
    ];
    const pickedSorts = [];
    for (const w of want) {
      const f = rawSorts.find((s) => w.re.test(String(s.sortId || "")) || w.re.test(String(s.sortDisplayName || "")));
      if (f) pickedSorts.push({ sort: f, label: w.label, sortId: f.sortId });
    }
    if (!pickedSorts.length) {
      const fb = rawSorts.find((s) => /playing|popular|featured/i.test(`${s.sortId} ${s.sortDisplayName}`));
      if (fb) pickedSorts.push({ sort: fb, label: fb.sortDisplayName || "Popular Now", sortId: fb.sortId });
    }

    const chartRows = [];
    const seenU = new Set();
    for (const entry of pickedSorts) {
      let games = Array.isArray(entry.sort?.games) ? entry.sort.games : [];
      if (!games.length && entry.sortId) {
        const cr = await http(`https://apis.roblox.com/explore-api/v1/get-sort-content?sessionId=${sessionId}&sortId=${encodeURIComponent(entry.sortId)}`, {
          headers: { Accept: "application/json" },
        }).catch(() => null);
        if (cr?.ok) games = (await cr.json().catch(() => null))?.games || [];
      }
      let rank = 0;
      for (const gm of games) {
        if (gm?.isSponsored) continue;
        const uid = String(gm.universeId || "");
        if (!uid) continue;
        rank++;
        if (rank > 18 || seenU.has(uid)) continue;
        seenU.add(uid);
        chartRows.push({
          uid,
          rootPlaceId: gm.rootPlaceId,
          name: gm.name || "Unknown",
          sortLabel: entry.label,
          rank,
          playerCount: Number(gm.playerCount || 0),
          upVotes: Number(gm.totalUpVotes || 0),
          downVotes: Number(gm.totalDownVotes || 0),
        });
      }
    }

    if (!chartRows.length) throw new Error("Chart kosong");

    const meta = await fetchUniverseMeta(chartRows.map((r) => r.uid));
    markHealth(state, report, "rbx-trending", "Roblox Charts (Hype)", "trending", true, chartRows.length);

    const enriched = chartRows.map((row) => {
      const d = meta.games.get(row.uid);
      const v = meta.votes.get(row.uid);
      const up = Number(v?.upVotes ?? row.upVotes ?? 0);
      const down = Number(v?.downVotes ?? row.downVotes ?? 0);
      const totalVotes = up + down;
      const likePct = totalVotes > 0 ? Math.round((up / totalVotes) * 100) : null;
      const rootPid = d?.rootPlaceId || row.rootPlaceId;
      return {
        ...row,
        name: d?.name || row.name,
        creator: d?.creator?.name || "Roblox Creator",
        verified: Boolean(d?.creator?.hasVerifiedBadge),
        playing: Number(d?.playing ?? row.playerCount ?? 0),
        visits: Number(d?.visits || 0),
        favs: Number(d?.favoritedCount || 0),
        maxPlayers: Number(d?.maxPlayers || 0),
        genre: d?.genre_l1 || d?.genre || "Roblox Experience",
        created: d?.created || null,
        updated: d?.updated || new Date().toISOString(),
        descRaw: String(d?.description || ""),
        desc: cut(stripHtml(d?.description || ""), 260),
        upVotes: up,
        totalVotes,
        likePct,
        url: rootPid ? `https://www.roblox.com/games/${rootPid}` : "https://www.roblox.com/charts",
        banner: meta.banners.get(row.uid) || null,
        icon: meta.icons.get(row.uid) || null,
      };
    });

    state.trending.snapshot = enriched.slice(0, 8).map((g) => ({
      uid: g.uid, name: g.name, rank: g.rank, sortLabel: g.sortLabel, playing: g.playing, likePct: g.likePct, url: g.url,
    }));

    const now = Date.now();
    const prevRanks = state.trending.ranks || {};
    const newRanks = {};
    const cooldownMs = CFG.trending.alertCooldownHours * 36e5;
    const lastBoard = state.trending.boardAt ? new Date(state.trending.boardAt).getTime() : 0;
    const boardDue = trInit || (now - lastBoard >= CFG.trending.boardHours * 36e5);

    // Helper: buat 1 kartu super detail untuk sebuah game trending
    const buildGameCard = async (g, badgeTag, badgeStyle, sortOrderPrio, extraHeader = "") => {
      const [gpRes, bdRes, evRes] = await Promise.all([
        fetchUniverseGamepasses(g.uid),
        fetchUniverseBadges(g.uid, 12),
        fetchUniverseEvents(g.uid),
      ]);
      const gpSec = formatGamepassSection(gpRes.passes, CFG.trending.maxPassesShown);
      const evSec = formatEventSection(evRes.events, g.name, g.descRaw);
      const topBadges = (bdRes.badges || []).slice(0, CFG.trending.maxBadgesShown);
      const prev = prevRanks[g.uid];
      const deltaStr = prev && prev.playing > 0
        ? (() => {
            const diff = g.playing - prev.playing;
            const pct = Math.round((diff / prev.playing) * 100);
            return diff === 0 ? "Stabil" : `${diff > 0 ? "+" : ""}${fmtCompact(diff)} (${pct > 0 ? "+" : ""}${pct}%)`;
          })()
        : "Baru dipantau";

      const prevRankStr = prev && prev.sort === g.sortLabel && prev.rank !== g.rank
        ? `#${prev.rank} → #${g.rank}`
        : `#${g.rank}`;

      // Simpan snapshot detail gamepass/event untuk deteksi perubahan di run berikutnya
      state.trending.details[g.uid] = {
        passCount: gpRes.passes.length,
        eventCount: evSec.count,
        updated: g.updated,
        at: now,
      };

      const sections = [
        {
          buttons: [
            colorBtn(`🎫 ${gpRes.passes.length} Gamepass`, BTN_STYLE.SUCCESS, "", `gp_${g.uid}`),
            colorBtn(`💰 ${gpSec.rangeText}`, BTN_STYLE.PRIMARY, "", `pr_${g.uid}`),
          ],
          header: `Gamepass & Harga (${gpSec.onSaleCount} On Sale)`,
          body: gpSec.body,
        },
        {
          buttons: [
            colorBtn(evSec.hasOfficial ? "📅 Event Resmi" : "📅 Info Event", evSec.hasOfficial ? BTN_STYLE.SUCCESS : BTN_STYLE.PRIMARY, "", `ev_${g.uid}`),
          ],
          header: "Event & Jadwal Update",
          body: evSec.body,
        },
      ];

      if (topBadges.length) {
        sections.push({
          header: `Badge Terbaru (${bdRes.badges.length} terdeteksi)`,
          body: topBadges.map((b) => `» **[${cut(b.name, 26)}](${mdUrl(b.url)})** — ${fmtCompact(b.awardedCount)} diraih${b.winRate != null ? ` (${b.winRate}%)` : ""}`).join("\n"),
        });
      }

      const rankColor = g.rank <= 5 ? RANK_COLORS[g.rank - 1] : CFG.colors.trending;
      const statsBullets = [
        `» **Rank:** ${prevRankStr} (${g.sortLabel}) · **Tren:** ${deltaStr}`,
        `» **Pemain Aktif:** ${fmtNum(g.playing)} · **Rating:** ${g.likePct != null ? `${g.likePct}% (${fmtCompact(g.totalVotes)} vote)` : "—"}`,
        `» **Visits / Favorit:** ${fmtCompact(g.visits)} visits · ${fmtCompact(g.favs)} favorit`,
        `» **Server / Update:** Maks ${g.maxPlayers || "—"} pemain · Update <t:${unixOf(g.updated)}:R>${g.created ? ` · Rilis <t:${unixOf(g.created)}:d>` : ""}`,
      ].join("\n");

      return {
        sid: sha1(`tr1:${g.uid}:${badgeTag}:${new Date().toISOString().slice(0, 13)}`, 10),
        cat: "trending",
        tag: badgeTag,
        headerBtns: [
          colorBtn(`#${g.rank} ${badgeTag}`, badgeStyle, g.rank <= 3 ? "🔥" : "📈", `rk_${g.uid}`),
          colorBtn(`${fmtCompact(g.playing)} Aktif`, BTN_STYLE.SUCCESS, "👥", `pl_${g.uid}`),
          g.likePct != null ? colorBtn(`${g.likePct}% Suka`, g.likePct >= 80 ? BTN_STYLE.PRIMARY : BTN_STYLE.DANGER, "⭐", `rt_${g.uid}`) : null,
        ].filter(Boolean),
        prio: sortOrderPrio,
        skipTranslate: false,
        src: `${g.creator}${g.verified ? " ✓" : ""}  ·  ${g.genre}${extraHeader}`,
        title: `#${g.rank}  ${g.name}`,
        summary: g.desc || `Game hype peringkat #${g.rank} di chart ${g.sortLabel} Roblox.`,
        url: g.url,
        iconUrl: g.icon || fav(g.url),
        bannerUrl: g.banner || null,
        ts: validIso(g.updated),
        color: rankColor,
        customBullets: statsBullets,
        customSections: sections,
        customLinks: [
          ["Main Sekarang", g.url, "🎮"],
          ["Store / Gamepass", `${g.url}#!/store`, "🎫"],
          ["Roblox Charts", "https://www.roblox.com/charts", "📈"],
        ],
      };
    };

    // Jika jadwal board tiba (tiap 6 jam atau firstRun): kirim header ringkas + #1..#5 SATU PER SATU!
    const boardIds = new Set();
    if (boardDue) {
      state.trending.boardAt = new Date().toISOString();
      const topList = enriched.slice(0, CFG.trending.detailCount);
      events.push({
        sid: sha1(`tr:hdr:${new Date().toISOString().slice(0, 13)}`, 10),
        cat: "trending",
        tag: "TOP 5 LIVE",
        headerBtns: [
          colorBtn(`Top ${topList.length} Detail`, BTN_STYLE.DANGER, "🔥", "th_top"),
          colorBtn("Full Info", BTN_STYLE.PRIMARY, "📊", "th_fi"),
          colorBtn("Tiap 6 Jam", BTN_STYLE.SUCCESS, "⏱️", "th_tm"),
        ],
        prio: 9.9,
        skipTranslate: true,
        src: "Roblox Charts  ·  Laporan Top Game",
        title: `TOP ${topList.length} GAME ROBLOX HYPE — DETAIL 1-PER-1`,
        summary: "Setiap game dikirim dalam kartu terpisah lengkap dengan daftar Gamepass, harga Robux, jadwal Event resmi, dan statistik pemain live.",
        url: "https://www.roblox.com/charts",
        iconUrl: topList[0]?.icon || fav("https://www.roblox.com"),
        ts: new Date().toISOString(),
        color: CFG.colors.rank1,
        customBullets: topList.map((g) => `» **#${g.rank}** [${cut(g.name, 28)}](${mdUrl(g.url)}) — ${fmtCompact(g.playing)} aktif${g.likePct != null ? ` · ${g.likePct}%` : ""}`).join("\n"),
        customLinks: [["Roblox Charts", "https://www.roblox.com/charts", "📈"], ["Discover Game", "https://www.roblox.com/discover", "🎮"]],
      });

      const cards = await pMap(topList, 3, (g, idx) => {
        boardIds.add(g.uid);
        const tag = g.rank === 1 ? "TOP HYPE" : g.sortLabel.includes("Coming") ? "NAIK DAUN" : "TRENDING";
        const style = g.rank <= 3 ? BTN_STYLE.DANGER : BTN_STYLE.PRIMARY;
        return buildGameCard(g, tag, style, 9.5 - idx * 0.1);
      });
      events.push(...cards.filter(Boolean));
    }

    // Deteksi real-time game meledak / baru masuk Top 15 / naik peringkat tajam di luar board
    const spotCands = [];
    for (const g of enriched) {
      newRanks[g.uid] = { rank: g.rank, sort: g.sortLabel, playing: g.playing, name: g.name, at: now };
      if (trInit || boardIds.has(g.uid)) continue;
      if (g.playing < CFG.trending.minPlaying) continue;
      if (now - Number(state.trending.alerted[g.uid] || 0) < cooldownMs) continue;

      const prev = prevRanks[g.uid];
      const entered = !prev && g.rank <= CFG.trending.topEnterRank;
      const jumped = prev && prev.sort === g.sortLabel && (prev.rank - g.rank >= CFG.trending.rankJumpMin) && g.rank <= CFG.trending.rankJumpMaxRank;
      const spiked = prev && prev.playing > 0 && (g.playing - prev.playing >= CFG.trending.spikeMin) && (((g.playing - prev.playing) / prev.playing) * 100 >= CFG.trending.spikePct);

      if (entered || jumped || spiked) {
        state.trending.alerted[g.uid] = now;
        spotCands.push({ g, tag: spiked ? "SPIKE" : entered ? "BARU TREND" : "NAIK RANK", style: spiked ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS });
      }
    }
    state.trending.ranks = newRanks;

    if (spotCands.length) {
      const spotCards = await pMap(spotCands.slice(0, 3), 2, (c, idx) => buildGameCard(c.g, c.tag, c.style, 8.0 - idx * 0.1, "  ·  Alert Real-Time"));
      events.push(...spotCards.filter(Boolean));
    }

    state.trending.initialized = true;
    return events;
  } catch (e) {
    markHealth(state, report, "rbx-trending", "Roblox Charts (Hype)", "trending", false, 0, e.message);
    return [];
  }
}

// ============================================================
// COLLECTOR 2: EVADE DEEP TRACKER (LIVE, GAMEPASS FULL, BADGES, EVENTS, DIFF)
// ============================================================
async function collectEvade(state, firstRun, report) {
  if (!CFG.evade.enabled) return [];
  const uid = CFG.evade.universeId;
  const pid = CFG.evade.placeId;
  const evInit = firstRun || !state.evade.initialized;
  const now = Date.now();
  const boardDue = evInit || (now - (state.evade.boardAt ? new Date(state.evade.boardAt).getTime() : 0) >= CFG.evade.boardHours * 36e5);
  const events = [];

  const [meta, gpRes, bdRes, evRes, plRes, stRes] = await Promise.all([
    fetchUniverseMeta([uid]),
    fetchUniverseGamepasses(uid),
    fetchUniverseBadges(uid, 50),
    fetchUniverseEvents(uid),
    http(`https://develop.roblox.com/v1/universes/${uid}/places?sortOrder=Desc&limit=50`, {}, 0, 4500).then(async (r) => ({ ok: r.ok, status: r.status, data: r.ok ? await r.json().catch(() => ({})) : null })).catch((e) => ({ ok: false, status: 0, error: e.message })),
    http(`https://apis.roblox.com/experience-store/v1/universes/${uid}/store`, {}, 0, 4500).then(async (r) => ({ ok: r.ok, status: r.status, data: r.ok ? await r.json().catch(() => ({})) : null })).catch((e) => ({ ok: false, status: 0, error: e.message })),
  ]);

  const g = meta.games.get(String(uid)) || null;
  const v = meta.votes.get(String(uid)) || null;
  const gameIcon = meta.icons.get(String(uid)) || fav(CFG.evade.url);
  const gameBanner = meta.banners.get(String(uid)) || null;

  const up = Number(v?.upVotes || 0), down = Number(v?.downVotes || 0);
  const likePct = up + down > 0 ? Math.round((up / (up + down)) * 100) : null;

  // Health marks yang jujur & akurat (tidak lagi diam saat gagal!)
  markHealth(state, report, "evade-game", "Evade Experience", "evade", Boolean(g), g ? 1 : 0, g ? null : "Gagal fetch games API");
  markHealth(state, report, "evade-passes", "Evade Gamepasses", "evade", gpRes.ok, gpRes.passes.length, gpRes.error);
  markHealth(state, report, "evade-badges", "Evade Badges & Event", "evade", bdRes.ok, bdRes.badges.length, bdRes.error);
  if (evRes.ok) markHealth(state, report, "evade-events", "Evade Virtual Events", "evade", true, evRes.events.length);
  else if (evRes.status === 401 || evRes.status === 403 || evRes.status === 404) {
    console.log(`[OPTIONAL] evade-events HTTP ${evRes.status} (tidak ada event resmi publik / auth)`);
  } else markHealth(state, report, "evade-events", "Evade Virtual Events", "evade", false, 0, `HTTP ${evRes.status}`, false, true);

  if (plRes.ok) markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", true, (plRes.data?.data || []).length);
  else if (plRes.status === 401 || plRes.status === 403) {
    console.log(`[OPTIONAL] evade-places HTTP ${plRes.status} (memerlukan cookie auth Roblox)`);
  } else markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", false, 0, plRes.error || `HTTP ${plRes.status}`, false, true);

  if (stRes.ok) {
    const prods = Array.isArray(stRes.data) ? stRes.data : (stRes.data?.products || stRes.data?.data || []);
    markHealth(state, report, "evade-store", "Evade Dev Products", "evade", true, prods.length);
  } else if (stRes.status !== 401 && stRes.status !== 403 && stRes.status !== 404) {
    markHealth(state, report, "evade-store", "Evade Dev Products", "evade", false, 0, stRes.error || `HTTP ${stRes.status}`, false, true);
  }

  // 1. Main Evade Live Overview / Changelog Diff
  if (g) {
    const prev = state.evade.game;
    const rawDesc = String(g.description || "");
    const dHash = sha1(rawDesc, 12);
    const diff = prev ? diffLines(prev.desc, rawDesc) : { added: [], removed: [] };
    const upd = prev && prev.updated !== g.updated;
    const ren = prev && prev.name !== g.name;
    const spike = prev && g.playing - prev.playing >= CFG.evade.spikeMin && prev.playing > 0 && ((g.playing - prev.playing) / prev.playing) * 100 >= CFG.evade.spikePct;

    state.evade.game = { name: g.name, updated: g.updated, dHash, desc: cut(rawDesc, 3200), playing: g.playing || 0, visits: g.visits || 0, favs: g.favoritedCount || 0 };

    const evSec = formatEventSection(evRes.events, g.name, rawDesc);
    const gpSec = formatGamepassSection(gpRes.passes, 6);

    if (boardDue) {
      state.evade.boardAt = new Date().toISOString();
      const topBullets = rawDesc.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[•\-*❄️💫📜🍪💘🎃☀️🎄🎉🔥⚡]/.test(l)).slice(0, 6);
      events.push({
        sid: sha1(`evade:live:${g.updated}:${new Date().toISOString().slice(0, 13)}`, 10),
        cat: "evade",
        tag: "LIVE INTEL",
        headerBtns: [
          colorBtn("Evade Live", BTN_STYLE.PRIMARY, "🎯", "ev_lv"),
          colorBtn(`${fmtCompact(g.playing)} Aktif`, BTN_STYLE.SUCCESS, "👥", "ev_pl"),
          likePct != null ? colorBtn(`${likePct}% Suka`, BTN_STYLE.PRIMARY, "⭐", "ev_rt") : null,
        ].filter(Boolean),
        prio: 9.8,
        skipTranslate: false,
        src: "Evade  ·  Hexagon Development Community",
        title: `${g.name} — Ringkasan Detail & Event`,
        summary: topBullets.length ? topBullets.join("\n") : cut(stripHtml(rawDesc), 320),
        url: CFG.evade.url,
        iconUrl: gameIcon,
        bannerUrl: gameBanner,
        ts: validIso(g.updated),
        color: CFG.colors.evade,
        customBullets: [
          `» **Pemain Aktif:** ${fmtNum(g.playing)} · **Server Size:** ${g.maxPlayers || 15} pemain`,
          `» **Visits / Favorit:** ${fmtCompact(g.visits)} visits · ${fmtCompact(g.favoritedCount)} favorit${likePct != null ? ` · ${likePct}% (${fmtCompact(up + down)} vote)` : ""}`,
          `» **Update Terakhir:** <t:${unixOf(g.updated)}:f> (<t:${unixOf(g.updated)}:R>)`,
        ].join("\n"),
        customSections: [
          {
            buttons: [colorBtn(evSec.hasOfficial ? "📅 Event Aktif" : "📅 Info Event", evSec.hasOfficial ? BTN_STYLE.SUCCESS : BTN_STYLE.PRIMARY, "", "ev_es")],
            header: "Jadwal Event & Update Evade",
            body: evSec.body,
          },
          {
            buttons: [colorBtn(`🎫 ${gpRes.passes.length} Gamepass`, BTN_STYLE.SUCCESS, "", "ev_gp"), colorBtn(`💰 ${gpSec.rangeText}`, BTN_STYLE.PRIMARY, "", "ev_gr")],
            header: `Daftar Gamepass Utama (${gpSec.onSaleCount} On Sale)`,
            body: gpSec.body,
          },
        ],
        customLinks: [
          ["Main Evade", CFG.evade.url, "🎯"],
          ["Store / Gamepass", `${CFG.evade.url}#!/store`, "🎫"],
          ["Evade Wiki", CFG.evade.wikiUrl, "📖"],
        ],
      });
    } else if (upd || ren || prev.dHash !== dHash || spike) {
      const tag = ren ? "RENAME EVENT" : diff.added.length ? "CHANGELOG BARU" : upd ? "MAP UPDATE" : "PLAYER SPIKE";
      const diffText = [
        ...diff.added.slice(0, 6).map((l) => `» ➕ ${cut(l.replace(/^[•\-*]\s*/, ""), 140)}`),
        ...diff.removed.slice(0, 3).map((l) => `» ➖ ~~${cut(l.replace(/^[•\-*]\s*/, ""), 110)}~~`),
      ].join("\n");
      events.push({
        sid: sha1(`evade:upd:${g.updated}:${g.name}:${dHash}`, 10),
        cat: "evade",
        tag,
        headerBtns: [
          colorBtn("Evade Update", BTN_STYLE.DANGER, "🚨", "eu_t"),
          colorBtn(tag, BTN_STYLE.SUCCESS, "⚡", "eu_s"),
          colorBtn(`${fmtCompact(g.playing)} Aktif`, BTN_STYLE.PRIMARY, "👥", "eu_p"),
        ],
        prio: 9.6,
        ping: CFG.pings.evade,
        src: "Evade  ·  Hexagon Dev",
        title: ren ? `Evade Ganti Judul: ${g.name}` : diff.added.length ? `Update Changelog Evade (+${diff.added.length} baris)` : `${g.name} Diperbarui`,
        summary: diffText || cut(stripHtml(rawDesc), 320),
        url: CFG.evade.url,
        iconUrl: gameIcon,
        bannerUrl: gameBanner,
        ts: validIso(g.updated),
        color: CFG.colors.evade,
        customBullets: `» **Pemain Aktif:** ${fmtNum(g.playing)} · **Visits:** ${fmtCompact(g.visits)} · **Favorit:** ${fmtCompact(g.favoritedCount)}`,
        customLinks: [["Main Evade", CFG.evade.url, "🎯"], ["Gamepass", `${CFG.evade.url}#!/store`, "🎫"]],
      });
    }
  }

  // 2. Evade Gamepasses (perubahan real-time + sampel terbaru/limited)
  const passAlerts = [];
  for (const p of gpRes.passes) {
    const dHash = sha1(`${p.name}|${p.desc}`, 10);
    const prev = state.evade.passes[p.id];
    state.evade.passes[p.id] = { name: p.name, price: p.price, sale: p.forSale, dHash };

    if (!prev) {
      passAlerts.push({ p, tag: p.isLimited ? "LIMITED PASS" : "GAMEPASS BARU", style: p.isLimited ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS, sCh: false, pCh: false, prev: null });
      continue;
    }
    const sCh = prev.sale !== p.forSale, pCh = prev.price !== p.price, tCh = prev.dHash !== dHash;
    if (!sCh && !pCh && !tCh) continue;
    const tag = sCh && p.forSale ? "PASS ON SALE" : sCh ? "PASS OFF SALE" : pCh ? "HARGA PASS" : "PASS UPDATE";
    passAlerts.push({ p, tag, style: sCh && !p.forSale ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS, sCh, pCh, prev });
  }

  const pickedPasses = evInit
    ? passAlerts.sort((a, b) => (b.p.isLimited ? 1 : 0) - (a.p.isLimited ? 1 : 0) || Number(b.p.id) - Number(a.p.id)).slice(0, 2)
    : passAlerts.slice(0, 4);

  for (const x of pickedPasses) {
    const { p, tag, style, sCh, pCh, prev } = x;
    events.push({
      sid: sha1(`evade:gp:${p.id}:${p.forSale}:${p.price}:${tag}`, 10),
      cat: "evade",
      tag,
      headerBtns: [
        colorBtn("Gamepass", BTN_STYLE.PRIMARY, "🎫", `gp_c_${p.id}`),
        colorBtn(tag, style, p.isLimited ? "✦" : "⚡", `gp_t_${p.id}`),
        colorBtn(fmtRobux(p.price), p.forSale ? BTN_STYLE.SUCCESS : BTN_STYLE.DANGER, "💰", `gp_p_${p.id}`),
      ],
      prio: evInit ? 9.1 : 9.5,
      src: "Evade  ·  Gamepass Store",
      title: p.name,
      summary: p.desc || (p.forSale ? `Tersedia di store Evade seharga ${fmtRobux(p.price)}.` : "Gamepass ini saat ini Off Sale."),
      url: p.url,
      iconUrl: p.icon || gameIcon,
      ts: new Date().toISOString(),
      color: p.forSale ? CFG.colors.evadePass : CFG.colors.offSale,
      customBullets: [
        `» **Status:** ${prev && sCh ? `${prev.sale ? "On Sale" : "Off Sale"} → **${p.forSale ? "On Sale" : "Off Sale"}**` : (p.forSale ? "On Sale" : "Off Sale")}`,
        `» **Harga:** ${prev && pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(p.price)}**` : fmtRobux(p.price)}`,
        `» **Pass ID:** \`${p.id}\`${p.isLimited ? " · **Tipe:** Limited / Event" : ""}`,
      ].join("\n"),
      customLinks: [["Beli Gamepass", p.url, "🎫"], ["Halaman Evade", CFG.evade.url, "🎯"]],
    });
  }

  // 3. Evade Event Badges / Quests
  const badgeAlerts = [];
  for (const b of bdRes.badges) {
    const dHash = sha1(`${b.name}|${b.desc}`, 10);
    const prev = state.evade.badges[b.id];
    state.evade.badges[b.id] = { name: b.name, enabled: b.enabled, dHash };
    if (!prev) {
      badgeAlerts.push({ b, tag: "EVENT BADGE", style: BTN_STYLE.PRIMARY });
      continue;
    }
    const enCh = !prev.enabled && b.enabled, tCh = prev.dHash !== dHash;
    if (enCh || tCh) badgeAlerts.push({ b, tag: enCh ? "BADGE AKTIF" : "BADGE UPDATE", style: BTN_STYLE.SUCCESS });
  }
  const pickedBadges = evInit ? badgeAlerts.slice(0, 1) : badgeAlerts.slice(0, 3);
  for (const { b, tag, style } of pickedBadges) {
    events.push({
      sid: sha1(`evade:bd:${b.id}:${b.enabled}:${tag}`, 10),
      cat: "evade",
      tag,
      headerBtns: [
        colorBtn("Badge Event", BTN_STYLE.PRIMARY, "🏆", `bd_c_${b.id}`),
        colorBtn(b.enabled ? "Aktif" : "Hidden", b.enabled ? BTN_STYLE.SUCCESS : BTN_STYLE.DANGER, b.enabled ? "✅" : "⚠️", `bd_s_${b.id}`),
      ],
      prio: evInit ? 8.8 : 9.4,
      src: "Evade  ·  Badge & Quest",
      title: b.name,
      summary: b.desc || "Pencapaian / quest event di Evade.",
      url: b.url,
      iconUrl: b.icon || gameIcon,
      ts: b.updated,
      color: CFG.colors.evadeBadge,
      customBullets: [
        `» **Won Ever:** ${fmtNum(b.awardedCount)} pemain · **Kemarin:** ${fmtNum(b.pastDayAwardedCount)}`,
        `» **Win Rate:** ${b.winRate != null ? `${b.winRate}%` : "—"} · **Badge ID:** \`${b.id}\``,
      ].join("\n"),
      customLinks: [["Lihat Badge", b.url, "🏆"], ["Halaman Evade", CFG.evade.url, "🎯"]],
    });
  }

  // 4. Evade Official Virtual Events baru
  for (const ev of evRes.events) {
    const sig = sha1(`${ev.title}|${ev.startUtc}|${ev.endUtc}|${ev.status}`, 10);
    const prev = state.evade.events[ev.id];
    state.evade.events[ev.id] = { sig, title: ev.title };
    if ((!prev && !evInit) || (prev && prev.sig !== sig)) {
      const startTs = ev.startUtc ? unixOf(ev.startUtc) : null;
      const endTs = ev.endUtc ? unixOf(ev.endUtc) : null;
      events.push({
        sid: sha1(`evade:vev:${ev.id}:${sig}`, 10),
        cat: "evade",
        tag: !prev ? "EVENT BARU" : "EVENT UPDATE",
        headerBtns: [
          colorBtn("Evade Event", BTN_STYLE.DANGER, "📅", `evv_c_${ev.id}`),
          colorBtn(!prev ? "Baru" : "Update", BTN_STYLE.SUCCESS, "✨", `evv_s_${ev.id}`),
        ],
        prio: 9.7,
        src: "Evade  ·  Roblox Virtual Event",
        title: ev.title,
        summary: ev.desc || ev.subtitle || "Event resmi di Evade.",
        url: CFG.evade.url,
        iconUrl: gameIcon,
        bannerUrl: gameBanner,
        ts: ev.startUtc || new Date().toISOString(),
        color: CFG.colors.evadeEvent,
        customBullets: [
          startTs ? `» **Mulai:** <t:${startTs}:F> (<t:${startTs}:R>)` : "",
          endTs ? `» **Selesai:** <t:${endTs}:F> (<t:${endTs}:R>)` : "",
          ev.rsvp > 0 ? `» **Minat (RSVP):** ${fmtNum(ev.rsvp)} pemain` : "",
        ].filter(Boolean).join("\n"),
        customLinks: [["Main Evade", CFG.evade.url, "🎯"], ["Evade Wiki", CFG.evade.wikiUrl, "📖"]],
      });
    }
  }

  // 5. Sub-Places & Store Products (bila tersedia)
  if (plRes.ok) {
    for (const pl of (plRes.data?.data || [])) {
      const id = String(pl.id), name = String(pl.name || `Place #${id}`).trim();
      const prev = state.evade.places[id];
      state.evade.places[id] = { name };
      if (!prev && !evInit && Number(id) !== pid) {
        events.push({
          sid: sha1(`evade:pl:${id}`, 10), cat: "evade", tag: "SUB-PLACE",
          headerBtns: [colorBtn("Evade Place", BTN_STYLE.PRIMARY, "📍", `pl_c_${id}`), colorBtn("Baru", BTN_STYLE.SUCCESS, "✨", `pl_n_${id}`)],
          prio: 9.0, src: "Evade  ·  Sub-Place", title: `Sub-Place Baru: ${name}`,
          summary: cut(stripHtml(pl.description || "Lobby / mode baru ditambahkan ke universe Evade."), 240),
          url: `https://www.roblox.com/games/${id}`, iconUrl: gameIcon, ts: new Date().toISOString(), color: CFG.colors.evade,
          customLinks: [["Buka Place", `https://www.roblox.com/games/${id}`, "📍"], ["Evade Utama", CFG.evade.url, "🎯"]],
        });
      }
    }
  }

  if (stRes.ok) {
    const prods = Array.isArray(stRes.data) ? stRes.data : (stRes.data?.products || stRes.data?.data || []);
    for (const pr of prods) {
      const id = String(pr.ProductId || pr.productId || pr.id || "");
      if (!id) continue;
      const name = String(pr.Name || pr.name || `Product #${id}`).trim();
      const price = pr.PriceInRobux ?? pr.price ?? null;
      const prev = state.evade.products[id];
      state.evade.products[id] = { name, price };
      if ((!prev && !evInit) || (prev && prev.price !== price)) {
        events.push({
          sid: sha1(`evade:pr:${id}:${price}`, 10), cat: "evade", tag: !prev ? "DEV PRODUCT" : "HARGA ITEM",
          headerBtns: [colorBtn("Store Evade", BTN_STYLE.PRIMARY, "🛒", `pr_c_${id}`), colorBtn(fmtRobux(price), BTN_STYLE.SUCCESS, "💰", `pr_p_${id}`)],
          prio: 8.9, src: "Evade  ·  In-Game Store", title: !prev ? `Item Store Baru: ${name}` : `Perubahan Harga: ${name}`,
          summary: cut(stripHtml(pr.Description || pr.description || "Item toko dalam game Evade."), 240),
          url: CFG.evade.url, iconUrl: gameIcon, ts: new Date().toISOString(), color: CFG.colors.evadePass,
          customBullets: `» **Harga:** ${prev && prev.price !== price ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : fmtRobux(price)} · **ID:** \`${id}\``,
          customLinks: [["Main Evade", CFG.evade.url, "🎯"]],
        });
      }
    }
  }

  state.evade.initialized = true;
  return events;
}

// ============================================================
// COLLECTORS 3+: ROBLOX GLOBAL UPDATES
// ============================================================
async function collectStatus(state, firstRun, report) {
  try {
    const r = await http(CFG.statusApi, { headers: { Accept: "application/json" } }, 1);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const overall = data?.result?.status_overall;
    if (!overall) throw new Error("Format invalid");
    const code = Number(overall.status_code || 100);
    const label = overall.status || "Operational";
    const incidents = Array.isArray(data?.result?.incidents) ? data.result.incidents : [];
    const activeIds = incidents.map((i) => i._id || i.name).filter(Boolean);
    const allComps = Array.isArray(data?.result?.status) ? data.result.status : [];
    const impacted = allComps.filter((c) => Number(c.status_code) !== 100);
    markHealth(state, report, "rbx-status", "Roblox Status", "status", true, 1);

    const prev = state.status;
    state.status = { code, label, activeIds, at: new Date().toISOString() };
    const newInc = activeIds.filter((id) => !(prev?.activeIds || []).includes(id));

    if (!firstRun && prev && prev.code === code && !newInc.length) return [];
    const isDown = code >= 300;
    const recovered = prev && prev.code >= 300 && code === 100;
    const latestInc = incidents[0];
    const compLines = allComps.slice(0, 8).map((c) => `» **${c.name}** — ${Number(c.status_code) === 100 ? "✅ Normal" : `⚠️ ${c.status}`}`);

    return [{
      sid: sha1(`st:${code}:${activeIds.join(",")}:${new Date().toISOString().slice(0, 13)}`, 10),
      cat: "status",
      tag: recovered ? "PULIH" : isDown ? "GANGGUAN" : code === 200 ? "MAINTENANCE" : "NORMAL",
      headerBtns: [
        colorBtn("Status", BTN_STYLE.PRIMARY, "📡", "st_c"),
        colorBtn(recovered ? "Pulih" : isDown ? "Gangguan" : label, isDown ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS, isDown ? "🚨" : "✅", "st_l"),
        colorBtn(`${allComps.length - impacted.length}/${allComps.length} OK`, impacted.length ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS, "⚡", "st_n"),
      ],
      prio: isDown ? 9.9 : recovered ? 9.2 : 6.0,
      ping: isDown ? CFG.pings.outage : "",
      src: "Roblox Official Status",
      title: recovered ? "Semua Sistem Roblox Kembali Normal" : latestInc?.name || `Status Roblox: ${label}`,
      summary: cut(stripHtml(latestInc?.messages?.[0]?.details || `Monitoring resmi layanan Roblox saat ini berstatus **${label}**.`), 320),
      url: "https://status.roblox.com/",
      iconUrl: fav("https://status.roblox.com"),
      ts: new Date().toISOString(),
      color: isDown ? CFG.colors.statusDown : code === 200 ? CFG.colors.statusWarn : CFG.colors.statusOk,
      customSections: compLines.length ? [{ header: "Status Per Layanan", body: compLines.join("\n") }] : [],
      customLinks: [["Status Resmi", "https://status.roblox.com/", "📡"]],
    }];
  } catch (e) { markHealth(state, report, "rbx-status", "Roblox Status", "status", false, 0, e.message); return []; }
}

async function collectCatalog(state, firstRun, report) {
  const map = new Map();
  const feedResults = await pMap(CFG.catalogFeeds, 4, async ([key, label, url, feedPrio]) => {
    try {
      const r = await http(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const list = (await r.json())?.data || [];
      markHealth(state, report, key, label, "katalog", true, list.length);
      return { label, feedPrio, list };
    } catch (e) { markHealth(state, report, key, label, "katalog", false, 0, e.message); return null; }
  });

  for (const res of feedResults.filter(Boolean).sort((a, b) => a.feedPrio - b.feedPrio)) {
    for (const it of res.list) {
      const tp = it.itemType === "Bundle" ? "Bundle" : "Asset";
      map.set(`${tp}:${it.id}`, { ...it, itemType: tp, _src: res.label });
    }
  }

  await pMap(CFG.trackedAssetIds, 3, async (id) => {
    const r = await http(`https://economy.roblox.com/v2/assets/${id}/details`);
    if (!r.ok) return;
    const d = await r.json();
    map.set(`Asset:${d.AssetId}`, {
      id: d.AssetId, itemType: "Asset", name: d.Name, description: d.Description || "", assetType: d.AssetTypeId,
      price: d.IsForSale ? (d.PriceInRobux ?? 0) : null, priceStatus: d.IsForSale ? "For Sale" : "Off Sale",
      creatorName: d.Creator?.Name || "Unknown", creatorType: d.Creator?.CreatorType, creatorTargetId: d.Creator?.CreatorTargetId,
      creatorHasVerifiedBadge: Boolean(d.Creator?.HasVerifiedBadge),
      itemRestrictions: [...(d.IsLimited ? ["Limited"] : []), ...(d.IsLimitedUnique ? ["LimitedUnique"] : [])],
      unitsAvailableForConsumption: d.Remaining ?? null, _sales: d.Sales ?? null, _updated: d.Updated, _src: "Watchlist",
    });
  });

  const events = [];
  const now = Date.now();
  for (const it of map.values()) {
    const key = `${it.itemType}:${it.id}`;
    const forSale = it.priceStatus !== "Off Sale" && it.price != null;
    const price = it.price ?? null;
    const status = forSale ? "On Sale" : "Off Sale";
    const restr = Array.isArray(it.itemRestrictions) ? it.itemRestrictions : [];
    const rem = typeof it.unitsAvailableForConsumption === "number" ? it.unitsAvailableForConsumption : null;
    const isLimited = restr.some((r) => /Limited|Collectible/.test(r));
    const isFree = forSale && price === 0;
    const special = isLimited || isFree;
    const url = `https://www.roblox.com/${it.itemType === "Bundle" ? "bundles" : "catalog"}/${it.id}`;
    const prev = state.items[key];
    state.items[key] = { name: it.name, price, status, restr, rem, at: now };

    if (!prev) {
      if (!firstRun && CFG.onlyNotifyNewIfSpecial && !special) continue;
      const tag = isFree ? "FREE UGC" : isLimited ? "LIMITED" : it._src === "Official Drops" ? "OFFICIAL" : "KATALOG";
      events.push({
        sid: sha1(`kat:${key}:new`, 10), cat: "katalog", tag,
        badgeStyle: isFree || isLimited ? BTN_STYLE.SUCCESS : BTN_STYLE.PRIMARY,
        prio: (isFree ? 3.8 : isLimited ? 3.5 : 2.1) + 1.0,
        itemKey: key, src: it._src, title: it.name, summary: it.description || "",
        metaPill: fmtRobux(price), actionLabel: "Lihat Katalog",
        url, ts: new Date().toISOString(),
        color: isFree || isLimited ? CFG.colors.katalog : forSale ? CFG.colors.base : CFG.colors.offSale,
        _enrich: { type: "mp", item: it, prev: null, url },
      });
      continue;
    }

    const sCh = prev.status !== status, pCh = prev.price !== price, lCh = JSON.stringify(prev.restr || []) !== JSON.stringify(restr), stCh = rem != null && prev.rem != null && prev.rem !== rem;
    if (!sCh && !pCh && !lCh && !stCh) continue;
    const tag = sCh && status === "On Sale" ? "ON SALE" : sCh ? "OFF SALE" : pCh && prev.price != null && price != null ? (price < prev.price ? "HARGA TURUN" : "HARGA NAIK") : lCh ? "LIMITED UPD" : "STOK";
    events.push({
      sid: sha1(`kat:${key}:${status}:${price}:${rem}`, 10), cat: "katalog", tag,
      badgeStyle: tag === "OFF SALE" || tag === "HARGA NAIK" ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS,
      prio: (sCh || lCh ? 4.2 : 3.2) + 1.2,
      itemKey: key, src: it._src, title: it.name, ping: tag === "ON SALE" ? CFG.pings.onSale : "",
      summary: "", metaPill: fmtRobux(price), actionLabel: "Lihat Katalog",
      url, ts: new Date().toISOString(),
      color: tag === "ON SALE" || tag === "HARGA TURUN" ? CFG.colors.priceDown : tag === "OFF SALE" ? CFG.colors.offSale : CFG.colors.priceUp,
      _enrich: { type: "mp", item: it, prev, url, sCh, pCh, lCh, stCh },
    });
  }
  return events;
}

async function collectMaps(state, firstRun, report) {
  const extraIds = CFG.trackedPlaceIds.filter((id) => Number(id) !== CFG.evade.placeId);
  if (!extraIds.length) return [];
  const uIds = [];
  await pMap(extraIds, 4, async (pid) => {
    if (state.p2u[pid]) { uIds.push(state.p2u[pid]); return; }
    const r = await http(`https://apis.roblox.com/universes/v1/places/${pid}/universe`);
    const d = r.ok ? await r.json() : null;
    if (d?.universeId) { state.p2u[pid] = d.universeId; uIds.push(d.universeId); }
  });
  if (!uIds.length) return [];
  const meta = await fetchUniverseMeta(uIds);
  markHealth(state, report, "tracked-maps", "Tracked Maps", "map", true, meta.games.size);
  const events = [];
  for (const g of meta.games.values()) {
    const prev = state.maps[g.id];
    const dHash = sha1(g.description || "", 10);
    const spike = prev && g.playing - prev.playing >= CFG.mapSpikeMin && prev.playing > 0 && ((g.playing - prev.playing) / prev.playing) * 100 >= CFG.mapSpikePct;
    const upd = prev && prev.updated !== g.updated, ren = prev && prev.name !== g.name;
    state.maps[g.id] = { name: g.name, updated: g.updated, dHash, playing: g.playing || 0 };
    if (prev && !upd && !ren && prev.dHash === dHash && !spike) continue;
    const tag = !prev || firstRun ? "MAP" : ren ? "RENAME" : upd ? "MAP UPDATE" : spike ? "SPIKE" : "DESC UPDATE";
    const url = `https://www.roblox.com/games/${g.rootPlaceId}`;
    events.push({
      sid: sha1(`map:${g.id}:${g.updated}:${g.name}:${dHash}`, 10), cat: "map", tag,
      metaPill: `${fmtCompact(g.playing)} Aktif`, actionLabel: "Buka Map",
      prio: (upd || ren ? 4.0 : 2.6) + recencyBoost(g.updated),
      src: g.creator?.name || "Tracked Map", title: g.name, summary: cut(stripHtml(g.description || ""), 280),
      url, iconUrl: meta.icons.get(String(g.id)) || fav(url), bannerUrl: meta.banners.get(String(g.id)) || null,
      ts: validIso(g.updated), color: CFG.colors.map,
      fields: [
        { name: "Aktif", value: fmtNum(g.playing) },
        { name: "Visits", value: fmtCompact(g.visits) },
        { name: "Favorit", value: fmtCompact(g.favoritedCount) },
      ],
    });
  }
  return events;
}

async function collectDevForum(state, firstRun, report) {
  const seen = new Set(state.posts);
  const maxAge = firstRun ? CFG.firstRun.maxAgeHours : CFG.normalRun.maxAgeHours;
  const results = await pMap(CFG.devforumFeeds, 4, async ([key, label, url, filter]) => {
    try {
      const { notModified, res } = await fetchCached(state, key, url, { Accept: "application/json" }, firstRun);
      if (notModified) { markHealth(state, report, key, label, "developer", true, 0, null, true); return []; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const topics = (await res.json())?.topic_list?.topics || [];
      markHealth(state, report, key, label, "developer", true, topics.length);
      const evs = [];
      for (const t of topics.slice(0, 14)) {
        const hash = `df:${t.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);
        const title = String(t.title || "").trim();
        if (!title || (filter && !CFG.devKeywords.some((k) => title.toLowerCase().includes(k)))) continue;
        const iso = validIso(t.created_at);
        if (!firstRun && ageHours(iso) > maxAge) continue;
        if (!firstRun && isDupTitle(state, title)) continue;
        addTitle(state, title);
        const cls = classify(title, "developer");
        const link = `https://devforum.roblox.com/t/${t.slug}/${t.id}`;
        evs.push({
          sid: sha1(hash, 10), cat: cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer",
          tag: cls.tag, prio: cls.prio + recencyBoost(iso) + (key === "df-announce" ? 0.9 : 0),
          src: label, title, ping: cls.cat === "leak" ? CFG.pings.leak : "", summary: "", actionLabel: "Buka DevForum",
          url: link, bannerUrl: safeImg(t.image_url, "https://devforum.roblox.com"), iconUrl: fav(link), ts: iso,
          color: CAT[cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer"].color,
          fields: [{ name: "Statistik", value: `${fmtNum(t.views)} views · ${fmtNum(t.reply_count)} balasan · ${fmtNum(t.like_count)} suka` }],
          _enrich: { type: "df", id: t.id },
        });
      }
      return evs;
    } catch (e) { markHealth(state, report, key, label, "developer", false, 0, e.message); return []; }
  });
  return results.flat().filter(Boolean);
}

async function collectGitHubAndClient(state, firstRun, report) {
  const seen = new Set(state.posts);
  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };

  const ghResults = await pMap(CFG.githubRepos, 5, async ([key, label, cat, repo, kind, lim]) => {
    try {
      const { notModified, res } = await fetchCached(state, key, `https://api.github.com/repos/${repo}/${kind}?per_page=${lim}`, ghHeaders, firstRun);
      if (notModified) { markHealth(state, report, key, label, cat, true, 0, null, true); return []; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = await res.json();
      if (!Array.isArray(list)) throw new Error("Format invalid");
      markHealth(state, report, key, label, cat, true, list.length);
      const evs = [];
      for (const x of list) {
        const hash = kind === "commits" ? `gh:${key}:${x.sha.slice(0, 12)}` : `gh:${key}:${x.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);
        if (kind === "commits") {
          const msg = String(x.commit?.message || "").split("\n")[0];
          const iso = validIso(x.commit?.author?.date);
          evs.push({
            sid: sha1(hash, 10), cat, tag: key === "gh-fflag" ? "FFLAG" : cat === "engine" ? "ENGINE" : "DOCS",
            metaPill: x.sha.slice(0, 7), actionLabel: "Lihat Commit",
            prio: (/version|api|fflag|flag|deploy/i.test(msg) ? 2.9 : 1.7) + recencyBoost(iso),
            src: label, title: cut(msg, 180), summary: cut(x.commit?.message || "", 240),
            url: x.html_url, bannerUrl: `https://opengraph.githubassets.com/1/${repo}/commit/${x.sha}`, iconUrl: fav("https://github.com"),
            ts: iso, color: CAT[cat].color, fields: [{ name: "Commit", value: `\`${x.sha.slice(0, 7)}\`` }],
            _enrich: { type: "gh", repo, sha: x.sha },
          });
        } else {
          const iso = validIso(x.published_at);
          const dl = (x.assets || []).slice(0, 3).map((a) => `[${a.name}](${mdUrl(a.browser_download_url)}) (${fmtBytes(a.size)})`).join(" · ");
          evs.push({
            sid: sha1(hash, 10), cat, tag: "RELEASE", badgeStyle: BTN_STYLE.SUCCESS,
            metaPill: x.tag_name, actionLabel: "Buka Release", prio: 2.9 + recencyBoost(iso),
            src: label, title: `${label} ${x.name || x.tag_name}`, summary: cut(stripHtml(x.body || ""), 320),
            url: x.html_url, bannerUrl: `https://opengraph.githubassets.com/1/${repo}/releases/tag/${encodeURIComponent(x.tag_name)}`, iconUrl: fav("https://github.com"),
            ts: iso, color: CAT[cat].color,
            fields: [
              { name: "Versi", value: `${x.tag_name} (${x.prerelease ? "Pre-release" : "Stabil"})` },
              ...(dl ? [{ name: "Download", value: dl }] : []),
            ],
          });
        }
      }
      return evs;
    } catch (e) { markHealth(state, report, key, label, cat, false, 0, e.message); return []; }
  });

  const cvResults = await pMap(CFG.clientVersions, 4, async ([key, label, url]) => {
    try {
      const r = await http(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      markHealth(state, report, key, label, "engine", true, 1);
      if (!d?.clientVersionUpload) return [];
      const prev = state.cv[key];
      state.cv[key] = { ver: d.version, upload: d.clientVersionUpload, at: new Date().toISOString() };
      if (prev && prev.upload === d.clientVersionUpload) return [];
      return [{
        sid: sha1(`${key}:${d.clientVersionUpload}`, 10), cat: "engine", tag: "CLIENT BUILD", badgeStyle: BTN_STYLE.PRIMARY,
        metaPill: d.version, actionLabel: "Release Notes", prio: 4.5, src: "Roblox CDN",
        title: `${label} — ${d.version}`,
        summary: prev ? `Diperbarui dari \`${prev.ver}\` ke **\`${d.version}\`**.` : `Build aktif saat ini: **\`${d.version}\`**.`,
        url: "https://devforum.roblox.com/c/updates/release-notes/62", iconUrl: fav("https://www.roblox.com"),
        ts: new Date().toISOString(), color: CFG.colors.engine,
        fields: [
          { name: "Upload GUID", value: `\`${d.clientVersionUpload}\`` },
          { name: "Bootstrapper", value: d.bootstrapperVersion || "—" },
        ],
      }];
    } catch (e) { markHealth(state, report, key, label, "engine", false, 0, e.message); return []; }
  });

  return [...ghResults.flat(), ...cvResults.flat()].filter(Boolean);
}

async function collectRss(state, firstRun, report) {
  const seen = new Set(state.posts);
  const maxAge = firstRun ? CFG.firstRun.maxAgeHours : CFG.normalRun.maxAgeHours;
  const active = CFG.rssFeeds.filter((f) => f[3]);

  const results = await pMap(active, CFG.pool.collectors, async ([key, label, cat, , url, matchRe]) => {
    try {
      const { notModified, res } = await fetchCached(state, key, url, { Accept: "application/rss+xml,application/atom+xml,application/xml,text/xml" }, firstRun);
      if (notModified) { markHealth(state, report, key, label, cat, true, 0, null, true); return []; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const list = parseXml(await res.text());
      markHealth(state, report, key, label, cat, true, list.length);
      const evs = [];
      let n = 0;
      for (const e of list.slice(0, 14)) {
        if (matchRe && !matchRe.test(`${e.title} ${e.summary}`)) continue;
        const hash = `rss:${key}:${e.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);
        if (ageHours(e.pubDate) > maxAge) continue;
        if (isDupTitle(state, e.title)) continue;
        addTitle(state, e.title);
        if (firstRun && n >= 2) continue;

        const cls = cat === "evade"
          ? { cat: "evade", tag: key === "evade-wiki" ? "WIKI" : "EVADE NEWS", prio: 3.4 }
          : cat === "trending"
            ? { cat: "trending", tag: "VIRAL NEWS", prio: 3.2 }
            : classify(`${e.title} ${e.summary}`, cat);

        evs.push({
          sid: sha1(hash, 10), cat: cls.cat, tag: cls.tag,
          actionLabel: cat === "evade" ? "Info Evade" : "Baca Sumber",
          prio: cls.prio + recencyBoost(e.pubDate) + (e.image ? 0.3 : 0) + (key === "gn-newsroom" || key === "rss-blog" ? 0.7 : 0),
          src: e.source || label, title: e.title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: e.summary && e.summary.toLowerCase() !== e.title.toLowerCase() ? e.summary : "",
          url: e.link, bannerUrl: e.image, iconUrl: fav(e.sourceUrl || e.link), ts: e.pubDate, color: CAT[cls.cat].color,
          fields: [], _enrich: { type: "rss", url: e.link },
        });
        n++;
      }
      return evs;
    } catch (e) { markHealth(state, report, key, label, cat, false, 0, e.message); return []; }
  });
  return results.flat().filter(Boolean);
}

// ============================================================
// ENRICHMENT & TRANSLATION
// ============================================================
async function enrichEvents(events) {
  const mp = events.filter((e) => e._enrich?.type === "mp");
  if (mp.length) {
    const aIds = [...new Set(mp.filter((e) => e._enrich.item.itemType !== "Bundle").map((e) => e._enrich.item.id))];
    const bIds = [...new Set(mp.filter((e) => e._enrich.item.itemType === "Bundle").map((e) => e._enrich.item.id))];
    const th = new Map();
    await Promise.allSettled([
      aIds.length ? http(`https://thumbnails.roblox.com/v1/assets?assetIds=${aIds.slice(0, 50).join(",")}&returnPolicy=PlaceHolder&size=420x420&format=Png&isCircular=false`).then((r) => r.json()).then((j) => (j?.data || []).forEach((d) => d?.imageUrl && th.set(`Asset:${d.targetId}`, d.imageUrl))) : null,
      bIds.length ? http(`https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${bIds.slice(0, 50).join(",")}&size=420x420&format=Png&isCircular=false`).then((r) => r.json()).then((j) => (j?.data || []).forEach((d) => d?.imageUrl && th.set(`Bundle:${d.targetId}`, d.imageUrl))) : null,
    ]);

    await pMap(mp.slice(0, CFG.limits.mpEnrich), CFG.pool.enrich, async (ev) => {
      const { item, prev, sCh, pCh } = ev._enrich;
      let d = null;
      if (item.itemType === "Asset" && !item._updated) {
        const r = await http(`https://economy.roblox.com/v2/assets/${item.id}/details`, {}, 1, CFG.enrichTimeout);
        if (r.ok) d = await r.json();
      }
      const desc = cut(stripHtml(d?.Description || item.description || ""), 240);
      if (desc && desc !== "-") ev.summary = desc;
      const creator = d?.Creator?.Name || item.creatorName || "Roblox";
      const cType = d?.Creator?.CreatorType || item.creatorType;
      const cId = d?.Creator?.CreatorTargetId || item.creatorTargetId;
      const ver = Boolean(d?.Creator?.HasVerifiedBadge ?? item.creatorHasVerifiedBadge);
      const aType = item.itemType === "Bundle" ? "Bundle" : ASSET_TYPES[d?.AssetTypeId || item.assetType] || "Asset";
      const forSale = (d ? Boolean(d.IsForSale) : item.priceStatus !== "Off Sale") && (d ? d.PriceInRobux != null : item.price != null);
      const price = d ? (d.IsForSale ? (d.PriceInRobux ?? 0) : null) : (item.price ?? null);
      const status = forSale ? "On Sale" : "Off Sale";
      const rem = d?.Remaining ?? (typeof item.unitsAvailableForConsumption === "number" ? item.unitsAvailableForConsumption : null);
      const resale = typeof item.lowestResalePrice === "number" && item.lowestResalePrice > 0 ? item.lowestResalePrice : null;

      ev.src = `${creator}${ver ? " ✓" : ""}  ·  ${aType}`;
      ev.metaPill = fmtRobux(price);
      ev.iconUrl = th.get(ev.itemKey) || fav("https://www.roblox.com");
      if (cId) ev.creatorUrl = cType === "Group" ? `https://www.roblox.com/groups/${cId}` : `https://www.roblox.com/users/${cId}/profile`;
      ev.creatorName = creator;
      ev.fields = [
        { name: "Status & Harga", value: `${prev && sCh ? `${prev.status} → **${status}**` : status} · ${prev && pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : `**${fmtRobux(price)}**`}` },
        ...(rem != null || resale ? [{ name: "Stok / Resale", value: `${rem != null ? `Sisa ${fmtNum(rem)}` : ""}${rem != null && resale ? " · " : ""}${resale ? `Resale ${fmtRobux(resale)}` : ""}` }] : []),
        ...(d?.Sales != null || typeof item.favoriteCount === "number" ? [{ name: "Statistik", value: `${d?.Sales != null ? `${fmtNum(d.Sales)} terjual` : ""}${d?.Sales != null && typeof item.favoriteCount === "number" ? " · " : ""}${typeof item.favoriteCount === "number" ? `${fmtNum(item.favoriteCount)} favorit` : ""}` }] : []),
      ];
    });
  }

  await pMap(events.filter((e) => e._enrich?.type === "df").slice(0, CFG.limits.dfEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://devforum.roblox.com/t/${ev._enrich.id}.json`, {}, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const post = d?.post_stream?.posts?.[0];
    if (!post) return;
    const ex = cut(stripHtml(post.cooked || ""), 340);
    if (ex) ev.summary = ex;
    if (post.avatar_template) ev.iconUrl = safeImg(post.avatar_template.replace("{size}", "128"), "https://devforum.roblox.com");
    if (!ev.bannerUrl) {
      for (const m of String(post.cooked || "").matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
        if (/class=["'][^"']*(emoji|avatar)/i.test(m[0])) continue;
        const img = safeImg(m[1], "https://devforum.roblox.com");
        if (img) { ev.bannerUrl = img; break; }
      }
    }
    if (Array.isArray(d?.tags) && d.tags.length) ev.fields.push({ name: "Tags", value: d.tags.slice(0, 4).map((t) => `#${t}`).join(" · ") });
  });

  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };
  await pMap(events.filter((e) => e._enrich?.type === "gh").slice(0, CFG.limits.ghEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://api.github.com/repos/${ev._enrich.repo}/commits/${ev._enrich.sha}`, { headers: ghHeaders }, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const files = d.files || [];
    if (d.stats) ev.fields.push({ name: "Diff", value: `${files.length} file (+${d.stats.additions} / -${d.stats.deletions})` });
    if (files.length) ev.fields.push({ name: "File", value: files.slice(0, 3).map((f) => `\`${cut(f.filename, 38)}\``).join(", ") });
  });

  const rssNeedsOg = events.filter((e) => e._enrich?.type === "rss" && e._enrich.url && (!e.bannerUrl || e.summary.length < 60) && !/news\.google\.com|roblox\.com|github\.com/i.test(e._enrich.url)).slice(0, CFG.limits.ogEnrich);
  await pMap(rssNeedsOg, CFG.pool.enrich, async (ev) => {
    const r = await fetch(ev._enrich.url, { redirect: "follow", headers: { "User-Agent": CFG.ua, Accept: "text/html" }, signal: AbortSignal.timeout(CFG.enrichTimeout) });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) return;
    const html = (await r.text()).slice(0, 60000);
    const getMeta = (k, a = "property") => decodeEnt(html.match(new RegExp(`<meta[^>]*${a}=["']${k}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] || html.match(new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${a}=["']${k}["']`, "i"))?.[1] || "");
    if (!ev.bannerUrl) ev.bannerUrl = safeImg(getMeta("og:image") || getMeta("twitter:image", "name"), r.url || ev._enrich.url);
    if (ev.summary.length < 60) { const d = cut(stripHtml(getMeta("og:description") || getMeta("description", "name")), 280); if (d) ev.summary = d; }
  });

  await pMap(events, CFG.pool.translate, async (ev) => {
    if (ev.skipTranslate) { ev.titleId = ev.title; ev.summaryId = ev.summary; return; }
    const [tId, sId] = await Promise.all([
      ev.cat === "trending" && ev.title.startsWith("#") ? Promise.resolve(ev.title) : trId(ev.title),
      ev.summary && ev.summary.length >= 12 ? trId(cut(ev.summary, 360)) : Promise.resolve(""),
    ]);
    ev.titleId = tId || ev.title;
    ev.summaryId = sId || ev.summary;
  });
}

// ============================================================
// MESSAGE BUILDERS (FULL-COLOR V2 + CLASSIC EMBED FALLBACK)
// ============================================================
function buildEventMessage(ev) {
  const meta = CAT[ev.cat] || CAT.news;
  const grp = GROUPS[meta.group] || GROUPS.roblox;
  const title = ev.titleId || ev.title;
  const rawSummary = ev.summaryId || ev.summary;
  const summary = rawSummary && rawSummary.toLowerCase() !== title.toLowerCase() ? rawSummary : "";
  const translated = ev.titleId && ev.titleId.toLowerCase() !== ev.title.toLowerCase();

  const headerBtns = ev.headerBtns?.length
    ? ev.headerBtns
    : [
        colorBtn(meta.label, meta.btnStyle, meta.icon, `c_${ev.sid}`),
        ev.tag && ev.tag.toLowerCase() !== meta.label.toLowerCase()
          ? colorBtn(ev.tag, ev.badgeStyle || BTN_STYLE.PRIMARY, "", `t_${ev.sid}`)
          : null,
        ev.metaPill ? colorBtn(ev.metaPill, BTN_STYLE.SUCCESS, "", `m_${ev.sid}`) : null,
      ].filter(Boolean);

  const bulletLines = [];
  if (ev.customBullets) bulletLines.push(ev.customBullets);
  else if (Array.isArray(ev.fields) && ev.fields.length) {
    for (const f of ev.fields.slice(0, 5)) bulletLines.push(`» **${f.name}:** ${f.value}`);
  }
  if (translated) bulletLines.push(`» **EN:** ${cut(ev.title, 150)}`);

  const links = ev.customLinks?.length
    ? ev.customLinks
    : [
        ev.url ? [ev.actionLabel || "Buka Sumber", ev.url, "🔗"] : null,
        ev.creatorUrl && ev.creatorName ? [cut(ev.creatorName, 18), ev.creatorUrl, "👤"] : null,
        meta.url && normUrl(meta.url) !== normUrl(ev.url || "") ? [meta.linkLabel, meta.url, meta.icon] : null,
      ].filter(Boolean);

  const footer = `Roblox Intel v${CFG.ver} · ${grp.label} · <t:${unixOf(ev.ts)}:R>`;
  const v2 = buildV2Card({
    color: ev.color ?? meta.color,
    headerBtns,
    subtitle: ev.src || meta.label,
    title,
    summary,
    iconUrl: ev.iconUrl,
    bannerUrl: ev.bannerUrl,
    bullets: bulletLines.join("\n"),
    sections: ev.customSections || [],
    links,
    footer,
    ping: ev.ping || "",
  });

  const embedSections = (ev.customSections || []).map((s) => `**${s.header}**\n${s.body}`).join("\n\n");
  const embed = {
    ...(ev.ping ? { content: ev.ping, allowed_mentions: { parse: ["roles"] } } : {}),
    embeds: [{
      author: { name: ev.src || meta.label },
      title: cut(title, 240),
      ...(safeUrl(ev.url) ? { url: safeUrl(ev.url) } : {}),
      color: ev.color ?? meta.color,
      description: cut([summary, bulletLines.join("\n"), embedSections].filter(Boolean).join("\n\n"), 2000),
      ...(safeImg(ev.bannerUrl || ev.iconUrl) ? { image: { url: safeImg(ev.bannerUrl || ev.iconUrl) } } : {}),
      footer: { text: `Roblox Intel v${CFG.ver} · ${grp.label}` },
      timestamp: validIso(ev.ts),
    }],
  };

  return { v2, embed, debugTitle: `[${ev.cat}] ${cut(title, 55)}` };
}

function buildHeartbeatMessage(groupsForTarget, report, state) {
  const isSingle = groupsForTarget.length === 1;
  const gInfo = isSingle ? GROUPS[groupsForTarget[0]] : { label: "Roblox Intel", icon: "📡", color: CFG.colors.heartbeat };
  const relevant = report.sources.filter((s) => groupsForTarget.includes(s.group) && !s.optional);
  const ok = relevant.filter((s) => s.ok).length;
  const failed = relevant.filter((s) => !s.ok);

  const headerBtns = [
    colorBtn("Standby", BTN_STYLE.PRIMARY, "📡", "hb_st"),
    colorBtn(`${ok}/${relevant.length} Online`, failed.length ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS, failed.length ? "⚠️" : "✅", "hb_ok"),
    colorBtn(`Run #${state.meta.runCount}`, BTN_STYLE.PRIMARY, "🔁", "hb_rn"),
  ];

  // Grid full-color status tiap kategori (biru/hijau/merah, nol abu-abu!)
  const catButtons = [];
  for (const grpKey of groupsForTarget) {
    for (const ck of GROUPS[grpKey].cats) {
      const list = report.sources.filter((s) => s.cat === ck && !s.optional);
      if (!list.length) continue;
      const meta = CAT[ck];
      const allOk = list.every((x) => x.ok);
      catButtons.push(colorBtn(`${meta.label} ${list.filter((x) => x.ok).length}/${list.length}`, allOk ? BTN_STYLE.SUCCESS : BTN_STYLE.DANGER, meta.icon, `hbc_${ck}`));
    }
  }

  const lines = [`» **Status:** Belum ada info update baru pada run **#${state.meta.runCount}**.`];
  if (isSingle && groupsForTarget[0] === "evade" && state.evade?.game?.playing) {
    lines.push(`» **Evade Live:** ${fmtNum(state.evade.game.playing)} pemain · ${Object.keys(state.evade.passes || {}).length} gamepass · ${Object.keys(state.evade.badges || {}).length} badge dipantau.`);
  }
  if (isSingle && groupsForTarget[0] === "trending" && state.trending.snapshot?.length) {
    const top3 = state.trending.snapshot.slice(0, 3).map((g) => `#${g.rank} ${cut(g.name, 18)} (${fmtCompact(g.playing)})`).join(" · ");
    lines.push(`» **Top 3 Live:** ${top3}`);
  }
  lines.push(`» **Cek berikutnya:** <t:${nextCronUnix()}:R> (otomatis tiap 10 menit)`);
  if (failed.length) lines.push(`» **Gangguan sementara:** ${cut(failed.map((f) => f.label).join(", "), 120)}`);

  const links = isSingle && groupsForTarget[0] === "evade"
    ? [["Main Evade", CFG.evade.url, "🎯"], ["Gamepass", `${CFG.evade.url}#!/store`, "🎫"], ["Wiki", CFG.evade.wikiUrl, "📖"]]
    : isSingle && groupsForTarget[0] === "trending"
      ? [["Roblox Charts", "https://www.roblox.com/charts", "📈"], ["Discover", "https://www.roblox.com/discover", "🎮"]]
      : [["Status Roblox", "https://status.roblox.com/", "📡"], ["Katalog", "https://www.roblox.com/catalog", "🛒"], ["DevForum", "https://devforum.roblox.com/c/updates/45", "💻"]];

  const title = isSingle ? `Tidak Ada Update Baru — ${gInfo.label}` : "Tidak Ada Info Update Baru";
  const v2 = buildV2Card({
    color: failed.length >= 4 ? CFG.colors.statusWarn : gInfo.color,
    headerBtns,
    subtitle: `${gInfo.label}  ·  Heartbeat Monitoring`,
    title,
    summary: `Seluruh sumber **${gInfo.label}** sudah dipindai dan aktif normal.`,
    gridButtons: catButtons.slice(0, 6),
    bullets: lines.join("\n"),
    links,
    footer: `Roblox Intel v${CFG.ver} · Heartbeat · <t:${Math.floor(Date.now() / 1000)}:R>`,
  });

  const embed = {
    embeds: [{
      title,
      color: failed.length >= 4 ? CFG.colors.statusWarn : gInfo.color,
      description: lines.join("\n"),
      footer: { text: `Roblox Intel v${CFG.ver} · Heartbeat (${ok}/${relevant.length} Online)` },
      timestamp: new Date().toISOString(),
    }],
  };

  return { v2, embed, debugTitle: `[HEARTBEAT] ${gInfo.label}` };
}

function buildIntroMessage(groupsForTarget, report, allCount, sentCount) {
  const relevant = report.sources.filter((s) => groupsForTarget.includes(s.group) && !s.optional);
  const ok = relevant.filter((s) => s.ok).length;
  const grpKey = groupsForTarget.length === 1 ? groupsForTarget[0] : "roblox";
  const label = groupsForTarget.length === 1 ? GROUPS[grpKey].label : "Roblox Intel (Gabungan)";
  const accent = groupsForTarget.length === 1 ? GROUPS[grpKey].color : CFG.colors.base;

  const v2 = buildV2Card({
    color: accent,
    headerBtns: [
      colorBtn("Online", BTN_STYLE.SUCCESS, "✅", "in_on"),
      colorBtn(`${ok}/${relevant.length} Sumber`, BTN_STYLE.PRIMARY, "📡", "in_sr"),
      colorBtn("Full Color", BTN_STYLE.DANGER, "🔥", "in_fc"),
    ],
    subtitle: `Roblox Intel v${CFG.ver}  ·  ${label}`,
    title: `${label} Siap & Aktif`,
    summary: `Monitoring otomatis tiap 10 menit — tampilan full-color tanpa tombol abu-abu, Top Game **1-per-1 detail**, dan heartbeat aktif.`,
    gridButtons: [
      colorBtn("Update Roblox", BTN_STYLE.PRIMARY, "🎮", "in_rbx"),
      colorBtn("Evade Deep", BTN_STYLE.SUCCESS, "🎯", "in_ev"),
      colorBtn("Top Game 1-1", BTN_STYLE.DANGER, "🔥", "in_tr"),
      colorBtn("Heartbeat ON", BTN_STYLE.PRIMARY, "📡", "in_hb"),
    ],
    bullets: `» **Sampel awal:** ${sentCount} kartu dari ${allCount} temuan\n» **Run berikutnya:** <t:${nextCronUnix()}:R>`,
    links: [["Main Evade", CFG.evade.url, "🎯"], ["Roblox Charts", "https://www.roblox.com/charts", "📈"], ["Status Roblox", "https://status.roblox.com/", "📡"]],
    footer: `Roblox Intel v${CFG.ver} · Active`,
  });
  return {
    v2,
    embed: { embeds: [{ title: `${label} Aktif`, color: accent, description: `${ok}/${relevant.length} sumber online.` }] },
    debugTitle: `[INTRO] ${label}`,
  };
}

function pickEvents(all, firstRun) {
  const limits = firstRun ? CFG.firstRun.maxPerGroup : CFG.normalRun.maxPerGroup;
  const out = [];
  for (const grp of Object.keys(GROUPS)) {
    const grpItems = all.filter((e) => routeGroup(e.cat) === grp);
    if (firstRun && grp === "roblox") {
      const picked = [];
      for (const ck of GROUPS[grp].cats) {
        const q = CFG.firstRun.quota[ck] ?? 0;
        if (q > 0) picked.push(...grpItems.filter((e) => e.cat === ck).sort((a, b) => b.prio - a.prio).slice(0, q));
      }
      out.push(...picked.sort((a, b) => b.prio - a.prio).slice(0, limits[grp] || 8));
    } else {
      out.push(...grpItems.sort((a, b) => b.prio - a.prio).slice(0, limits[grp] || 7));
    }
  }
  return out;
}

// ============================================================
// MAIN
// ============================================================
async function main() {
  const t0 = Date.now();
  const state = loadState();
  const firstRun = FORCE_FIRST_RUN || !state.meta.initialized;
  const report = { sources: [] };
  console.log(`=== Roblox Intel v${CFG.ver} | ${firstRun ? "FIRST_RUN" : "NORMAL"} | mode=${USE_BOT ? "BOT" : "WEBHOOK"} | brightButtons=${CFG.ui.brightButtons} ===`);

  const res = await Promise.allSettled([
    collectTrending(state, firstRun, report),
    collectEvade(state, firstRun, report),
    collectStatus(state, firstRun, report),
    collectCatalog(state, firstRun, report),
    collectMaps(state, firstRun, report),
    collectDevForum(state, firstRun, report),
    collectGitHubAndClient(state, firstRun, report),
    collectRss(state, firstRun, report),
  ]);
  const all = res.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const chosen = pickEvents(all, firstRun);
  if (chosen.length) await enrichEvents(chosen);

  state.meta.initialized = true;
  state.meta.lastRunAt = new Date().toISOString();
  state.meta.runCount = (state.meta.runCount || 0) + 1;

  if (!DRY_RUN) {
    saveState(state);
    saveFeed(
      chosen.map((e) => ({
        sid: e.sid, group: routeGroup(e.cat), cat: e.cat, tag: e.tag,
        title: e.title, titleId: e.titleId || e.title, url: e.url || null, src: e.src || CAT[e.cat].label, ts: e.ts,
      })),
      report,
      state
    );
  }

  // Grouping 3 channel (roblox, evade, trending)
  const targetGroups = new Map();
  for (const grp of ["roblox", "evade", "trending"]) {
    const tk = resolveTarget(grp).targetKey;
    if (!targetGroups.has(tk)) targetGroups.set(tk, []);
    targetGroups.get(tk).push(grp);
  }

  const updatesByTarget = new Map();
  let updateSent = 0;
  let hbSent = 0;

  if (firstRun) {
    for (const [tk, grpList] of targetGroups.entries()) {
      const grpCount = chosen.filter((e) => grpList.includes(routeGroup(e.cat))).length;
      try {
        await sendMessage(grpList[0], buildIntroMessage(grpList, report, all.length, grpCount));
        console.log(`[ROUTE] intro -> ${grpList.join("+")} (${tk}) SENT`);
      } catch (e) { console.error(`[INTRO FAIL] ${grpList.join("+")}:`, e.message); }
    }
  }

  for (const ev of chosen) {
    try {
      const tk = await sendMessage(ev.cat, buildEventMessage(ev));
      updatesByTarget.set(tk, (updatesByTarget.get(tk) || 0) + 1);
      updateSent++;
    } catch (e) { console.error(`[SEND FAIL] [${ev.cat}]:`, e.message); }
  }

  // HEARTBEAT FIX: evaluasi tiap target independen (termasuk jika 0 update saat firstRun!)
  if (CFG.heartbeat.enabled) {
    for (const [tk, grpList] of targetGroups.entries()) {
      const sentCount = updatesByTarget.get(tk) || 0;
      if (sentCount > 0) {
        console.log(`[ROUTE] ${grpList.join("+")} (${tk}) updates=${sentCount} -> skip heartbeat`);
        continue;
      }
      if (firstRun && !CFG.heartbeat.includeFirstRunEmpty) {
        console.log(`[ROUTE] ${grpList.join("+")} (${tk}) firstRun -> skip heartbeat`);
        continue;
      }
      const hbKey = grpList.join("+");
      const lastHb = state.meta.lastHb?.[hbKey] ? new Date(state.meta.lastHb[hbKey]).getTime() : 0;
      const due = CFG.heartbeat.cooldownMins <= 0 || (Date.now() - lastHb) >= CFG.heartbeat.cooldownMins * 60000;
      if (!due) {
        console.log(`[ROUTE] ${hbKey} (${tk}) cooldown active -> skip heartbeat`);
        continue;
      }
      try {
        await sendMessage(grpList[0], buildHeartbeatMessage(grpList, report, state));
        state.meta.lastHb[hbKey] = new Date().toISOString();
        hbSent++;
        console.log(`[ROUTE] ${hbKey} (${tk}) updates=0 -> HEARTBEAT SENT`);
      } catch (e) {
        console.error(`[HEARTBEAT FAIL] ${hbKey} (${tk}):`, e.message);
      }
    }
  }

  const alerts = report.sources.filter((s) => !s.optional && !s.ok && s.health.fails === CFG.normalRun.alertFails);
  if (alerts.length && !firstRun) {
    const v2 = buildV2Card({
      color: CFG.colors.alert,
      headerBtns: [colorBtn("Alert", BTN_STYLE.DANGER, "🚨", "al_t"), colorBtn(`${alerts.length} Gagal`, BTN_STYLE.PRIMARY, "⚠️", "al_c")],
      subtitle: "Roblox Intel  ·  Monitoring",
      title: `${alerts.length} Sumber Gagal ${CFG.normalRun.alertFails}x Berturut-turut`,
      bullets: alerts.map((a) => `» **${a.label}** — ${cut(a.error, 70)}`).join("\n"),
      footer: `Roblox Intel v${CFG.ver} · Monitoring`,
    });
    await sendMessage("roblox", {
      v2,
      embed: { embeds: [{ title: `${alerts.length} sumber bermasalah`, color: CFG.colors.alert, description: alerts.map((a) => a.label).join(", ") }] },
      debugTitle: `[ALERT] ${alerts.length}`,
    }).catch((e) => console.error("[ALERT FAIL]:", e.message));
  }

  state.meta.totalSent = (state.meta.totalSent || 0) + updateSent + hbSent;
  if (!DRY_RUN) saveState(state);
  const reqSrc = report.sources.filter((s) => !s.optional);
  console.log(`Done ${((Date.now() - t0) / 1000).toFixed(1)}s | src=${reqSrc.length} | ok=${reqSrc.filter((s) => s.ok).length} | found=${all.length} | updates=${updateSent} | hb=${hbSent} | routes=${targetGroups.size} | tr=${trUsed}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
