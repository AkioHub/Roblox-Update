// watcher.js - Roblox Intel v9.0 (Node 20/22/24+, Zero Dependencies)
// Discord Components V2 (Container + Separator + Grid Buttons + Thumbnail/Gallery)
// 3 Separated Routes: Roblox Updates | Evade Deep Tracker | Trending / Hype Games
"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const ARGS = new Set(process.argv.slice(2));
const DRY_RUN = ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN = ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// ENV & ROUTING (3 GRUP TERPISAH: ROBLOX | EVADE | TREND)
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
  // override per sub-kategori (opsional)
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
  console.error("ERROR: Isi DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID / CHANNEL_ROBLOX (atau DISCORD_WEBHOOK_URL).");
  process.exit(1);
}

// ============================================================
// CONFIG
// ============================================================
const IS_COMPONENTS_V2 = 32768; // 1 << 15
const BTN_STYLE = { PRIMARY: 1, SECONDARY: 2, SUCCESS: 3, DANGER: 4, LINK: 5 };

const CFG = {
  ver: "9.0",
  stateFile: "seen.json",
  saveFeedFile: true,
  feedFile: "feed.json",
  useV2: true,
  ua: "Mozilla/5.0 (compatible; RobloxIntel/9.0; +https://github.com/AkioHub/Roblox-Update)",
  timeout: 9000,
  enrichTimeout: 4500,
  pool: { collectors: 6, enrich: 4, translate: 3 },
  cronMins: [3, 13, 23, 33, 43, 53],
  heartbeat: {
    enabled: true,
    cooldownMins: 0, // 0 = selalu kirim info standby saat channel terkait tidak ada update baru
  },
  translate: { enabled: true, maxCalls: 28, delayMs: 75 },
  firstRun: {
    maxPerGroup: { roblox: 6, evade: 4, trending: 3 },
    maxAgeHours: 72,
    quota: { status: 1, katalog: 2, developer: 1, map: 0, leak: 1, engine: 1, news: 0, evade: 4, trending: 3 },
  },
  normalRun: {
    maxPerGroup: { roblox: 8, evade: 6, trending: 5 },
    maxAgeHours: 36,
    simThreshold: 0.68,
    alertFails: 4,
  },
  limits: { items: 1200, posts: 2600, titles: 450, feed: 160, mpEnrich: 10, dfEnrich: 6, ghEnrich: 4, ogEnrich: 8 },
  colors: {
    base: 0x5865f2,     // blurple accent bar
    heartbeat: 0x3f3f46,
    evade: 0x14b8a6,
    evadePass: 0x22c55e,
    evadeBadge: 0xf59e0b,
    trending: 0xf97316,
    katalog: 0x22c55e,
    offSale: 0xef4444,
    priceDown: 0x10b981,
    priceUp: 0xf97316,
    developer: 0x3b82f6,
    map: 0x06b6d4,
    leak: 0xf59e0b,
    engine: 0x71717a,
    news: 0xa1a1aa,
    statusDown: 0xdc2626,
    statusWarn: 0xf59e0b,
    statusOk: 0x22c55e,
    alert: 0xdc2626,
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
    spikePct: 35,
    spikeMin: 4000,
  },

  // Modul Game Trend / Hype
  trending: {
    enabled: true,
    topEnterRank: 15,     // notif jika game baru masuk top 15
    rankJumpMin: 5,       // notif jika naik >= 5 rank ke top 12
    rankJumpMaxRank: 12,
    minPlaying: 2500,     // minimal pemain aktif agar bukan game sepi
    spikePct: 35,         // lonjakan pemain aktif >= 35%
    spikeMin: 3000,       // minimal +3.000 CCU
    alertCooldownHours: 6,
    boardHours: 6,        // kirim papan Top 8 grid game hype setiap 6 jam
  },

  // Watchlist opsional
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

  // 25 RSS / Atom Feeds (Roblox, Evade, Game Trend)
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

// Emoji aman (single codepoint, bebas error Discord Invalid Emoji)
const CAT = {
  evade:     { group: "evade",    label: "Evade",   icon: "🎯", color: CFG.colors.evade,      url: CFG.evade.url, linkLabel: "Main Evade" },
  trending:  { group: "trending", label: "Trend",   icon: "🔥", color: CFG.colors.trending,   url: "https://www.roblox.com/charts", linkLabel: "Roblox Charts" },
  katalog:   { group: "roblox",   label: "Katalog", icon: "🛒", color: CFG.colors.katalog,    url: "https://www.roblox.com/catalog", linkLabel: "Semua Katalog" },
  developer: { group: "roblox",   label: "Dev",     icon: "💻", color: CFG.colors.developer,  url: "https://devforum.roblox.com/c/updates/45", linkLabel: "DevForum" },
  map:       { group: "roblox",   label: "Map",     icon: "📍", color: CFG.colors.map,        url: "https://www.roblox.com/discover", linkLabel: "Discover Map" },
  leak:      { group: "roblox",   label: "Leak",    icon: "⚡", color: CFG.colors.leak,       url: "https://www.roblox.com/catalog?SortType=3", linkLabel: "Item Terbaru" },
  engine:    { group: "roblox",   label: "Engine",  icon: "🧩", color: CFG.colors.engine,     url: "https://devforum.roblox.com/c/updates/release-notes/62", linkLabel: "Release Notes" },
  status:    { group: "roblox",   label: "Status",  icon: "📡", color: CFG.colors.statusDown, url: "https://status.roblox.com/", linkLabel: "Status Roblox" },
  news:      { group: "roblox",   label: "News",    icon: "📰", color: CFG.colors.news,       url: "https://about.roblox.com/newsroom", linkLabel: "Newsroom" },
};

const GROUPS = {
  roblox:   { label: "Update Roblox", icon: "🎮", color: CFG.colors.base,     cats: ["status", "katalog", "developer", "map", "leak", "engine", "news"] },
  evade:    { label: "Evade Intel",   icon: "🎯", color: CFG.colors.evade,    cats: ["evade"] },
  trending: { label: "Game Trend",    icon: "🔥", color: CFG.colors.trending, cats: ["trending"] },
};

const ASSET_TYPES = {
  2:"T-Shirt",8:"Hat",11:"Shirt",12:"Pants",17:"Head",18:"Face",19:"Gear",
  27:"Torso",41:"Hair",42:"Face Acc",43:"Neck Acc",44:"Shoulder Acc",
  45:"Front Acc",46:"Back Acc",47:"Waist Acc",61:"Emote",64:"T-Shirt Acc",
  65:"Shirt Acc",66:"Pants Acc",67:"Jacket",68:"Sweater",69:"Shorts",
  70:"Left Shoe",71:"Right Shoe",72:"Dress/Skirt",76:"Eyebrow",77:"Eyelash",
  78:"Mood",79:"Dynamic Head",
};

// ============================================================
// HELPERS & DISCORD COMPONENTS V2 BUILDERS
// ============================================================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s, n = 14) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, n);
const cut = (s, n) => ((s = String(s ?? "").trim()).length <= n ? s : s.slice(0, Math.max(0, n - 1)).trimEnd() + "…");
const safeUrl = (u) => {
  const s = String(u || "").trim();
  return /^https?:\/\/\S+$/i.test(s) && s.length <= 512 ? s : undefined;
};
const fmtNum = (v) => Number(v || 0).toLocaleString("en-US");
const fmtCompact = (v) => {
  const n = Number(v || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
};
const fmtRobux = (v) => (v == null ? "—" : v === 0 ? "GRATIS" : `${fmtNum(v)} R$`);
const fmtBytes = (b) => (!b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const validIso = (d) => { const x = new Date(d || Date.now()); return Number.isNaN(x.getTime()) ? new Date().toISOString() : x.toISOString(); };
const unixOf = (iso) => Math.floor(new Date(validIso(iso)).getTime() / 1000);
const ageHours = (iso) => Math.max(0, (Date.now() - new Date(iso || Date.now()).getTime()) / 36e5);
const fav = (u) => { try { return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(u).hostname)}`; } catch { return undefined; } };
const routeGroup = (catOrGroup) => (GROUPS[catOrGroup] ? catOrGroup : (CAT[catOrGroup]?.group || "roblox"));
const cleanLabel = (s, max = 30) => cut(String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim(), max) || "Info";

let _btnSeq = 0;
function badgeBtn(label, opts = {}) {
  _btnSeq = (_btnSeq + 1) % 99999;
  const b = {
    type: 2,
    style: opts.style || BTN_STYLE.SECONDARY,
    custom_id: `lbl_${opts.key || "x"}_${_btnSeq}`.slice(0, 95),
    label: cleanLabel(label, opts.max || 28),
    disabled: true,
  };
  if (opts.emoji) b.emoji = { name: opts.emoji };
  return b;
}

function linkBtn(label, url, emoji = "", max = 30) {
  const u = safeUrl(url);
  if (!u) return null;
  const b = { type: 2, style: BTN_STYLE.LINK, label: cleanLabel(label, max), url: u };
  if (emoji) b.emoji = { name: emoji };
  return b;
}

function actionRow(buttons) {
  const list = buttons.filter(Boolean).slice(0, 5);
  return list.length ? { type: 1, components: list } : null;
}

function btnGrid(buttons, perRow = 2, maxRows = 4) {
  const valid = buttons.filter(Boolean).slice(0, perRow * maxRows);
  const rows = [];
  for (let i = 0; i < valid.length; i += perRow) rows.push(actionRow(valid.slice(i, i + perRow)));
  return rows.filter(Boolean);
}

const textComp = (content) => {
  const c = String(content || "").trim();
  return c ? { type: 10, content: cut(c, 1900) } : null;
};

const sepComp = (spacing = 1) => ({ type: 14, divider: true, spacing });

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

function diffAddedLines(oldDesc, newDesc) {
  const prevSet = new Set(String(oldDesc || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  return String(newDesc || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 4 && !prevSet.has(l));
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
// STATE & ARCHIVE (MIGRASI AMAN DARI v8.0)
// ============================================================
function loadState() {
  const base = {
    meta: { initialized: false, version: 9, runCount: 0, totalSent: 0, lastRunAt: null, lastHb: {} },
    evade: { initialized: false, game: null, passes: {}, badges: {}, places: {}, products: {} },
    trending: { initialized: false, ranks: {}, alerted: {}, boardAt: null, snapshot: [] },
    health: {}, etags: {}, status: null, items: {}, maps: {}, p2u: {}, cv: {}, posts: [], recentTitles: [],
  };
  try {
    if (!fs.existsSync(CFG.stateFile)) return base;
    const raw = JSON.parse(fs.readFileSync(CFG.stateFile, "utf8"));
    return {
      ...base, ...raw,
      meta: { ...base.meta, ...(raw.meta || {}), lastHb: raw.meta?.lastHb || {}, initialized: Boolean(raw.meta?.initialized ?? raw.initialized), version: 9 },
      evade: { ...base.evade, ...(raw.evade || {}) },
      trending: { ...base.trending, ...(raw.trending || {}), ranks: raw.trending?.ranks || {}, alerted: raw.trending?.alerted || {}, snapshot: Array.isArray(raw.trending?.snapshot) ? raw.trending.snapshot : [] },
      etags: raw.etags || {},
      p2u: raw.p2u || raw.placeToUniverse || {},
      cv: raw.cv || {},
      posts: Array.isArray(raw.posts) ? raw.posts : [],
      recentTitles: Array.isArray(raw.recentTitles) ? raw.recentTitles.map((x) => ({ t: x.t || x.tokens || [] })) : [],
    };
  } catch { return base; }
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
    ver: 9,
    updatedAt: new Date().toISOString(),
    nextRunUnix: nextCronUnix(),
    runCount: state.meta.runCount,
    stats: {
      total: items.length,
      ok: report.sources.filter((s) => s.ok).length,
      all: report.sources.length,
    },
    items,
  }));
}

function markHealth(state, report, key, label, cat, ok, count, err = null, cached = false) {
  const prev = state.health[key] || { fails: 0 };
  const h = { ok, count, fails: ok ? 0 : prev.fails + 1, at: new Date().toISOString() };
  state.health[key] = h;
  report.sources.push({ key, label, cat, group: routeGroup(cat), ok, count, cached, error: err || null, health: h });
}

// ============================================================
// HTTP, ROUTING & DISCORD SENDER (COMPONENTS V2 + FALLBACK)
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
      const txt = cut(await res.text().catch(() => ""), 280);
      const err = new Error(`Discord ${res.status}: ${txt}`);
      err.status = res.status;
      if (res.status >= 400 && res.status < 500) throw err;
      if (i === 2) throw err;
      await sleep(1000);
      continue;
    }
    const rem = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    await sleep(rem === "0" && reset > 0 ? Math.min(reset * 1000 + 250, 8000) : 720);
    return;
  }
}

async function sendMessage(catOrGroup, built) {
  const tgt = resolveTarget(catOrGroup);
  if (DRY_RUN) {
    console.log(`[DRY -> ${tgt.group} (${tgt.targetKey})] nodes=${countV2Nodes(built.v2?.components)} | ${built.debugTitle}`);
    return tgt.targetKey;
  }
  if (CFG.useV2 && built.v2) {
    try {
      await postDiscordRaw(tgt.endpoint, tgt.isBot, built.v2);
      return tgt.targetKey;
    } catch (e) {
      console.warn(`V2 fallback [${tgt.group}]: ${e.message}`);
      if (!built.embed) throw e;
    }
  }
  await postDiscordRaw(tgt.isBot ? tgt.endpoint : (tgt.fallbackEndpoint || tgt.endpoint), tgt.isBot, built.embed);
  return tgt.targetKey;
}

// ============================================================
// XML / RSS / ATOM & CLASSIFIER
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
  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased)\b/.test(s)) {
    return { cat: "leak", tag: "LEAK", prio: 3.1 };
  }
  if (/\b(free ugc|ugc drop|limited|collectible|off[\s-]?sale|on[\s-]?sale|price drop|promo code|catalog)\b/.test(s)) {
    return { cat: "katalog", tag: "KATALOG", prio: 3.0 };
  }
  if (/\b(fflag|fastflag|client tracker|bytecode|api dump)\b/.test(s)) {
    return { cat: "engine", tag: "ENGINE", prio: 2.6 };
  }
  if (/\b(studio|luau|creator hub|devforum|rojo|open cloud|developer|plugin)\b/.test(s)) {
    return { cat: "developer", tag: "DEV", prio: 2.2 };
  }
  if (/\b(patch notes|new update|game update|redeem code|codes|kode|map update|season|event)\b/.test(s)) {
    return { cat: fallback === "developer" ? "developer" : "map", tag: fallback === "developer" ? "DEV" : "MAP / KODE", prio: 2.3 };
  }
  return { cat: fallback, tag: CAT[fallback]?.label.toUpperCase() || "NEWS", prio: 1.5 };
}

// ============================================================
// COLLECTOR 1: GAME TREND / HYPE (OFFICIAL ROBLOX EXPLORE API)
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
      { id: "top-trending", re: /top[-_\s]?trending|^trending/i, label: "Top Trending" },
      { id: "up-and-coming", re: /up[-_\s]?and[-_\s]?coming/i, label: "Up & Coming" },
    ];

    const pickedSorts = [];
    for (const w of want) {
      const found = rawSorts.find((s) => w.re.test(String(s.sortId || "")) || w.re.test(String(s.sortDisplayName || "")));
      if (found) pickedSorts.push({ sort: found, label: w.label, sortId: found.sortId });
    }
    if (!pickedSorts.length) {
      const fallback = rawSorts.find((s) => /playing|popular|featured/i.test(`${s.sortId} ${s.sortDisplayName}`));
      if (fallback) pickedSorts.push({ sort: fallback, label: fallback.sortDisplayName || "Popular Now", sortId: fallback.sortId });
    }

    const chartRows = [];
    const seenU = new Set();
    for (const entry of pickedSorts) {
      let games = Array.isArray(entry.sort?.games) ? entry.sort.games : [];
      if (!games.length && entry.sortId) {
        const cr = await http(`https://apis.roblox.com/explore-api/v1/get-sort-content?sessionId=${sessionId}&sortId=${encodeURIComponent(entry.sortId)}`, {
          headers: { Accept: "application/json" },
        }).catch(() => null);
        if (cr?.ok) {
          const cj = await cr.json().catch(() => null);
          games = Array.isArray(cj?.games) ? cj.games : [];
        }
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
          sortId: entry.sortId,
          rank,
          playerCount: Number(gm.playerCount || 0),
          upVotes: Number(gm.totalUpVotes || 0),
          downVotes: Number(gm.totalDownVotes || 0),
        });
      }
    }

    if (!chartRows.length) throw new Error("Chart kosong");

    const idsStr = chartRows.slice(0, 36).map((x) => x.uid).join(",");
    const [gRes, thRes, icRes] = await Promise.allSettled([
      http(`https://games.roblox.com/v1/games?universeIds=${idsStr}`).then((r) => (r.ok ? r.json() : null)),
      http(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${idsStr}&size=768x432&format=Png&countPerUniverse=1`).then((r) => (r.ok ? r.json() : null)),
      http(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${idsStr}&size=256x256&format=Png&isCircular=false`).then((r) => (r.ok ? r.json() : null)),
    ]);

    const detailMap = new Map(((gRes.status === "fulfilled" && gRes.value?.data) || []).map((d) => [String(d.id), d]));
    const bannerMap = new Map();
    if (thRes.status === "fulfilled") (thRes.value?.data || []).forEach((d) => d?.thumbnails?.[0]?.imageUrl && bannerMap.set(String(d.universeId), d.thumbnails[0].imageUrl));
    const iconMap = new Map();
    if (icRes.status === "fulfilled") (icRes.value?.data || []).forEach((d) => d?.imageUrl && iconMap.set(String(d.targetId), d.imageUrl));

    markHealth(state, report, "rbx-trending", "Roblox Charts (Hype)", "trending", true, chartRows.length);

    const enriched = chartRows.map((row) => {
      const d = detailMap.get(row.uid);
      const playing = Number(d?.playing ?? row.playerCount ?? 0);
      const totVotes = row.upVotes + row.downVotes;
      const likePct = totVotes > 0 ? Math.round((row.upVotes / totVotes) * 100) : null;
      const rootPid = d?.rootPlaceId || row.rootPlaceId;
      return {
        ...row,
        name: d?.name || row.name,
        creator: d?.creator?.name || "Roblox Creator",
        playing,
        visits: Number(d?.visits || 0),
        favs: Number(d?.favoritedCount || 0),
        genre: d?.genre_l1 || d?.genre || "",
        updated: d?.updated || new Date().toISOString(),
        desc: cut(stripHtml(d?.description || ""), 260),
        likePct,
        url: rootPid ? `https://www.roblox.com/games/${rootPid}` : "https://www.roblox.com/charts",
        banner: bannerMap.get(row.uid) || iconMap.get(row.uid),
        icon: iconMap.get(row.uid),
      };
    });

    const topBoard = enriched.slice(0, 8);
    state.trending.snapshot = topBoard.map((g) => ({
      uid: g.uid, name: g.name, rank: g.rank, sortLabel: g.sortLabel, playing: g.playing, url: g.url,
    }));

    const now = Date.now();
    const cooldownMs = CFG.trending.alertCooldownHours * 36e5;
    const prevRanks = state.trending.ranks || {};
    const newRanks = {};

    const spotlightCands = [];
    for (const g of enriched) {
      newRanks[g.uid] = { rank: g.rank, sort: g.sortLabel, playing: g.playing, name: g.name, at: now };
      if (trInit) continue;
      if (g.playing < CFG.trending.minPlaying) continue;
      const lastAlert = Number(state.trending.alerted[g.uid] || 0);
      if (now - lastAlert < cooldownMs) continue;

      const prev = prevRanks[g.uid];
      const enteredTop = !prev && g.rank <= CFG.trending.topEnterRank;
      const rankJump = prev && prev.sort === g.sortLabel && (prev.rank - g.rank >= CFG.trending.rankJumpMin) && g.rank <= CFG.trending.rankJumpMaxRank;
      const spike = prev && prev.playing > 0 && (g.playing - prev.playing >= CFG.trending.spikeMin) && (((g.playing - prev.playing) / prev.playing) * 100 >= CFG.trending.spikePct);

      if (enteredTop || rankJump || spike) {
        const tag = spike ? "PLAYER SPIKE" : enteredTop ? "MASUK TRENDING" : "NAIK RANK";
        const deltaRank = rankJump ? `${prev.rank} → #${g.rank}` : `#${g.rank}`;
        const pct = spike ? `+${Math.round(((g.playing - prev.playing) / prev.playing) * 100)}%` : "";
        state.trending.alerted[g.uid] = now;
        spotlightCands.push({
          sid: sha1(`tr:${g.uid}:${tag}:${g.rank}`, 10),
          cat: "trending",
          tag,
          bigImg: true,
          badgeStyle: spike ? BTN_STYLE.SUCCESS : BTN_STYLE.PRIMARY,
          prio: spike ? 5.2 : enteredTop ? 4.9 : 4.5,
          ping: CFG.pings.trending,
          src: `${g.sortLabel}  ·  ${g.creator}`,
          title: `${g.name} — ${tag === "PLAYER SPIKE" ? `Meledak ${pct}` : `Peringkat ${deltaRank}`}`,
          summary: g.desc || `Sedang ramai dimainkan di chart ${g.sortLabel} Roblox.`,
          metaPill: `${fmtCompact(g.playing)} aktif`,
          actionLabel: "Main Sekarang",
          extraLinks: [
            ["📈 Roblox Charts", "https://www.roblox.com/charts", ""],
          ],
          url: g.url,
          image: g.banner || g.icon,
          iconUrl: g.icon || fav(g.url),
          ts: validIso(g.updated),
          color: CFG.colors.trending,
          fields: [
            { name: "Rank", value: `${deltaRank} (${g.sortLabel})`, inline: true },
            { name: "Pemain Aktif", value: prev && spike ? `${fmtNum(prev.playing)} → **${fmtNum(g.playing)}**` : fmtNum(g.playing), inline: true },
            { name: "Visits", value: fmtCompact(g.visits), inline: true },
            ...(g.likePct != null ? [{ name: "Rating", value: `${g.likePct}% Suka`, inline: true }] : []),
            ...(g.genre ? [{ name: "Genre", value: g.genre, inline: true }] : []),
          ],
        });
      }
    }
    state.trending.ranks = newRanks;
    events.push(...spotlightCands.slice(0, 3));

    // Papan Grid Top 8 Game Hype (layout 2 kolom tombol mirip screenshot!)
    const lastBoard = state.trending.boardAt ? new Date(state.trending.boardAt).getTime() : 0;
    const boardDue = trInit || (now - lastBoard >= CFG.trending.boardHours * 36e5);
    if (boardDue && topBoard.length) {
      state.trending.boardAt = new Date().toISOString();
      const bulletList = topBoard.slice(0, 6).map((g, i) => `» **#${i + 1} ${cut(g.name, 30)}** — ${fmtCompact(g.playing)} aktif${g.likePct != null ? ` · ${g.likePct}%` : ""}`).join("\n");
      events.push({
        sid: sha1(`tr:board:${new Date().toISOString().slice(0, 13)}`, 10),
        cat: "trending",
        tag: "TOP HYPE",
        badgeStyle: BTN_STYLE.PRIMARY,
        bigImg: false,
        prio: 5.8,
        src: "Roblox Charts  ·  Live Hype Board",
        title: "GAME ROBLOX YANG LAGI HYPE",
        summary: "Klik tombol game di bawah untuk langsung masuk ke map yang lagi ramai dimainkan saat ini.",
        metaPill: `${topBoard.length} Game`,
        customGrid: topBoard.map((g) => linkBtn(cut(g.name, 22), g.url, "🎮", 24)),
        customBullets: bulletList,
        extraLinks: [["📈 Lihat Semua Charts", "https://www.roblox.com/charts", ""]],
        url: "https://www.roblox.com/charts",
        image: topBoard[0]?.icon,
        ts: new Date().toISOString(),
        color: CFG.colors.trending,
      });
    }

    if (trInit && enriched.length > 0 && !spotlightCands.length) {
      for (const g of enriched.slice(0, 2)) {
        events.push({
          sid: sha1(`tr:init:${g.uid}`, 10),
          cat: "trending",
          tag: g.sortLabel.toUpperCase(),
          badgeStyle: BTN_STYLE.SUCCESS,
          bigImg: true,
          prio: 5.0 - g.rank * 0.05,
          src: `${g.sortLabel}  ·  ${g.creator}`,
          title: `#${g.rank} ${g.name}`,
          summary: g.desc || `Game hype teratas di chart ${g.sortLabel}.`,
          metaPill: `${fmtCompact(g.playing)} aktif`,
          actionLabel: "Main Sekarang",
          url: g.url,
          image: g.banner || g.icon,
          iconUrl: g.icon || fav(g.url),
          ts: validIso(g.updated),
          color: CFG.colors.trending,
          fields: [
            { name: "Pemain Aktif", value: fmtNum(g.playing), inline: true },
            { name: "Visits", value: fmtCompact(g.visits), inline: true },
            ...(g.likePct != null ? [{ name: "Rating", value: `${g.likePct}% Suka`, inline: true }] : []),
          ],
        });
      }
    }

    state.trending.initialized = true;
    return events;
  } catch (e) {
    markHealth(state, report, "rbx-trending", "Roblox Charts (Hype)", "trending", false, 0, e.message);
    return [];
  }
}

// ============================================================
// COLLECTOR 2: EVADE DEEP TRACKER
// ============================================================
async function collectEvade(state, firstRun, report) {
  if (!CFG.evade.enabled) return [];
  const uid = CFG.evade.universeId;
  const pid = CFG.evade.placeId;
  const evInit = firstRun || !state.evade.initialized;
  const events = [];

  const [gameRes, thRes, icRes, gpRes, bdRes, plRes, stRes] = await Promise.allSettled([
    http(`https://games.roblox.com/v1/games?universeIds=${uid}`),
    http(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uid}&size=768x432&format=Png&countPerUniverse=1`),
    http(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${uid}&size=256x256&format=Png&isCircular=false`),
    http(`https://apis.roblox.com/game-passes/v1/universes/${uid}/game-passes?passView=Full&pageSize=100`),
    http(`https://badges.roblox.com/v1/universes/${uid}/badges?limit=50&sortOrder=Desc`),
    http(`https://develop.roblox.com/v1/universes/${uid}/places?sortOrder=Desc&limit=50`),
    http(`https://apis.roblox.com/experience-store/v1/universes/${uid}/store`),
  ]);

  let gameIcon = fav(CFG.evade.url);
  let gameBanner = null;
  if (icRes.status === "fulfilled" && icRes.value.ok) {
    gameIcon = (await icRes.value.json().catch(() => null))?.data?.[0]?.imageUrl || gameIcon;
  }
  if (thRes.status === "fulfilled" && thRes.value.ok) {
    gameBanner = (await thRes.value.json().catch(() => null))?.data?.[0]?.thumbnails?.[0]?.imageUrl || null;
  }

  let g = null;
  if (gameRes.status === "fulfilled" && gameRes.value.ok) {
    g = (await gameRes.value.json().catch(() => null))?.data?.[0] || null;
  }
  if (g) {
    markHealth(state, report, "evade-game", "Evade Experience", "evade", true, 1);
    const prev = state.evade.game;
    const rawDesc = String(g.description || "");
    const dHash = sha1(rawDesc, 12);
    const addedLines = prev ? diffAddedLines(prev.desc, rawDesc) : [];
    const upd = prev && prev.updated !== g.updated;
    const ren = prev && prev.name !== g.name;
    const spike = prev && g.playing - prev.playing >= CFG.evade.spikeMin && prev.playing > 0 && ((g.playing - prev.playing) / prev.playing) * 100 >= CFG.evade.spikePct;

    state.evade.game = {
      name: g.name, updated: g.updated, dHash, desc: cut(rawDesc, 3200),
      playing: g.playing || 0, visits: g.visits || 0, favs: g.favoritedCount || 0,
    };

    const bullets = rawDesc.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[•\-*❄️💫📜🍪💘🎃☀️🎄🎉🔥⚡]/.test(l)).slice(0, 6);

    if (evInit) {
      events.push({
        sid: sha1(`evade:init:${g.updated}:${dHash}`, 10),
        cat: "evade", tag: "LIVE INFO", badgeStyle: BTN_STYLE.PRIMARY, bigImg: true, prio: 5.8,
        src: "Evade  ·  Hexagon Dev",
        title: `${g.name} — Info Live & Event Aktif`,
        summary: bullets.length ? bullets.join("\n") : cut(stripHtml(rawDesc), 340),
        metaPill: `${fmtCompact(g.playing)} aktif`,
        actionLabel: "Main Evade",
        extraLinks: [
          ["Gamepass", `${CFG.evade.url}#!/store`, "🎫"],
          ["Evade Wiki", CFG.evade.wikiUrl, "📖"],
        ],
        url: CFG.evade.url, image: gameBanner || gameIcon, iconUrl: gameIcon,
        ts: validIso(g.updated), color: CFG.colors.evade,
        fields: [
          { name: "Pemain Aktif", value: fmtNum(g.playing), inline: true },
          { name: "Total Visits", value: fmtCompact(g.visits), inline: true },
          { name: "Favorit", value: fmtCompact(g.favoritedCount), inline: true },
          { name: "Server", value: `${g.maxPlayers || 15} pemain`, inline: true },
        ],
      });
    } else if (upd || ren || prev.dHash !== dHash || spike) {
      const tag = ren ? "RENAME EVENT" : addedLines.length ? "CHANGELOG BARU" : upd ? "MAP UPDATE" : "PLAYER SPIKE";
      const changelogText = addedLines.length
        ? addedLines.slice(0, 7).map((l) => l.replace(/^[•\-*]\s*/, "")).join("\n")
        : (bullets.length ? bullets.slice(0, 5).join("\n") : cut(stripHtml(rawDesc), 320));
      events.push({
        sid: sha1(`evade:upd:${g.updated}:${g.name}:${dHash}`, 10),
        cat: "evade", tag, badgeStyle: BTN_STYLE.SUCCESS, bigImg: true, prio: 5.6, ping: CFG.pings.evade,
        src: "Evade  ·  Hexagon Dev",
        title: ren ? `Evade Ganti Judul: ${g.name}` : addedLines.length ? `Update Changelog Evade (${addedLines.length} baris)` : `${g.name} Diperbarui`,
        summary: changelogText,
        metaPill: `${fmtCompact(g.playing)} aktif`,
        actionLabel: "Main Evade",
        extraLinks: [
          ["Gamepass", `${CFG.evade.url}#!/store`, "🎫"],
          ["Evade Wiki", CFG.evade.wikiUrl, "📖"],
        ],
        url: CFG.evade.url, image: gameBanner || gameIcon, iconUrl: gameIcon,
        ts: validIso(g.updated), color: CFG.colors.evade,
        fields: [
          { name: "Pemain Aktif", value: fmtNum(g.playing), inline: true },
          { name: "Visits", value: fmtCompact(g.visits), inline: true },
          { name: "Favorit", value: fmtCompact(g.favoritedCount), inline: true },
        ],
      });
    }
  } else {
    markHealth(state, report, "evade-game", "Evade Experience", "evade", false, 0, "Gagal fetch games API");
  }

  // Gamepasses
  if (gpRes.status === "fulfilled" && gpRes.value.ok) {
    const gpJson = await gpRes.value.json().catch(() => ({}));
    const passes = Array.isArray(gpJson?.gamePasses) ? gpJson.gamePasses : (Array.isArray(gpJson?.data) ? gpJson.data : []);
    markHealth(state, report, "evade-passes", "Evade Gamepasses", "evade", true, passes.length);

    const passEvents = [];
    for (const p of passes) {
      const id = String(p.id);
      const name = String(p.displayName || p.name || `Gamepass #${id}`).trim();
      const desc = cut(stripHtml(p.displayDescription || p.description || ""), 300);
      const forSale = Boolean(p.isForSale);
      const price = forSale ? (p.price ?? 0) : null;
      const dHash = sha1(`${name}|${desc}`, 10);
      const prev = state.evade.passes[id];
      state.evade.passes[id] = { name, price, sale: forSale, dHash };
      const isLimited = /limited|jan\.|feb\.|mar\.|apr\.|may|jun\.|jul\.|aug\.|sep\.|oct\.|nov\.|dec\.|event|winter|halloween|summer/i.test(`${name} ${desc}`);
      const gpUrl = `https://www.roblox.com/game-pass/${id}`;

      if (!prev) {
        passEvents.push({
          passId: id, sid: sha1(`evade:gp:${id}:new`, 10), cat: "evade",
          tag: isLimited ? "LIMITED PASS" : "GAMEPASS BARU",
          badgeStyle: isLimited ? BTN_STYLE.PRIMARY : BTN_STYLE.SUCCESS,
          bigImg: false, prio: evInit ? 5.1 : 5.4,
          src: "Evade  ·  Gamepass", title: name,
          summary: desc || (forSale ? `Gamepass tersedia seharga ${fmtRobux(price)}.` : "Gamepass terdeteksi (Off Sale)."),
          metaPill: forSale ? fmtRobux(price) : "Off Sale",
          actionLabel: "Beli Gamepass",
          extraLinks: [["Halaman Evade", CFG.evade.url, "🎯"]],
          url: gpUrl, iconUrl: gameIcon, ts: new Date().toISOString(),
          color: isLimited ? CFG.colors.leak : CFG.colors.evadePass,
          fields: [
            { name: "Status", value: forSale ? "On Sale" : "Off Sale", inline: true },
            { name: "Harga", value: fmtRobux(price), inline: true },
            { name: "Pass ID", value: id, inline: true },
          ],
        });
        continue;
      }

      const sCh = prev.sale !== forSale, pCh = prev.price !== price, tCh = prev.dHash !== dHash;
      if (!sCh && !pCh && !tCh) continue;
      const tag = sCh && forSale ? "PASS ON SALE" : sCh ? "PASS OFF SALE" : pCh ? "HARGA PASS" : "PASS UPDATE";
      passEvents.push({
        passId: id, sid: sha1(`evade:gp:${id}:${forSale}:${price}:${dHash}`, 10), cat: "evade", tag,
        badgeStyle: sCh && !forSale ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS,
        bigImg: false, prio: 5.3, src: "Evade  ·  Gamepass", title: `${tag}: ${name}`,
        summary: desc || `${prev.sale ? "On Sale" : "Off Sale"} → ${forSale ? "On Sale" : "Off Sale"}`,
        metaPill: forSale ? fmtRobux(price) : "Off Sale",
        actionLabel: "Buka Gamepass",
        extraLinks: [["Halaman Evade", CFG.evade.url, "🎯"]],
        url: gpUrl, iconUrl: gameIcon, ts: new Date().toISOString(),
        color: sCh && !forSale ? CFG.colors.offSale : CFG.colors.evadePass,
        fields: [
          { name: "Status", value: sCh ? `${prev.sale ? "On Sale" : "Off Sale"} → **${forSale ? "On Sale" : "Off Sale"}**` : (forSale ? "On Sale" : "Off Sale"), inline: true },
          { name: "Harga", value: pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : fmtRobux(price), inline: true },
          { name: "Pass ID", value: id, inline: true },
        ],
      });
    }

    const pickedPasses = evInit
      ? passEvents.sort((a, b) => (b.tag === "LIMITED PASS" ? 1 : 0) - (a.tag === "LIMITED PASS" ? 1 : 0) || Number(b.passId) - Number(a.passId)).slice(0, 2)
      : passEvents;
    if (pickedPasses.length) {
      const gpTh = await http(`https://thumbnails.roblox.com/v1/game-passes?gamePassIds=${pickedPasses.map((x) => x.passId).join(",")}&size=150x150&format=Png`, {}, 1, CFG.enrichTimeout)
        .then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const gpImgMap = new Map((gpTh?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
      for (const pe of pickedPasses) { pe.image = gpImgMap.get(pe.passId) || gameIcon; events.push(pe); }
    }
  } else {
    markHealth(state, report, "evade-passes", "Evade Gamepasses", "evade", false, 0, "Gagal fetch game-passes API");
  }

  // Badges / Event Quests
  if (bdRes.status === "fulfilled" && bdRes.value.ok) {
    const bdJson = await bdRes.value.json().catch(() => ({}));
    const badges = Array.isArray(bdJson?.data) ? bdJson.data : [];
    markHealth(state, report, "evade-badges", "Evade Badges & Event", "evade", true, badges.length);

    const badgeEvents = [];
    for (const b of badges) {
      const id = String(b.id);
      const name = String(b.displayName || b.name || `Badge #${id}`).trim();
      const desc = cut(stripHtml(b.displayDescription || b.description || ""), 280);
      const enabled = Boolean(b.enabled);
      const dHash = sha1(`${name}|${desc}`, 10);
      const prev = state.evade.badges[id];
      state.evade.badges[id] = { name, enabled, dHash };
      const st = b.statistics || {};
      const winPct = typeof st.winRatePercentage === "number" ? `${(st.winRatePercentage * 100).toFixed(1)}%` : "—";
      const bdUrl = `https://www.roblox.com/badges/${id}`;

      if (!prev) {
        badgeEvents.push({
          badgeId: id, sid: sha1(`evade:bd:${id}:new`, 10), cat: "evade", tag: "EVENT BADGE",
          badgeStyle: BTN_STYLE.PRIMARY, bigImg: false, prio: evInit ? 4.9 : 5.3,
          src: "Evade  ·  Badge / Quest", title: name,
          summary: desc || "Badge / quest event baru di Evade.",
          metaPill: enabled ? "Aktif" : "Hidden",
          actionLabel: "Lihat Badge", extraLinks: [["Halaman Evade", CFG.evade.url, "🎯"]],
          url: bdUrl, iconUrl: gameIcon, ts: validIso(b.created || b.updated), color: CFG.colors.evadeBadge,
          fields: [
            { name: "Won Ever", value: fmtNum(st.awardedCount || 0), inline: true },
            { name: "Kemarin", value: fmtNum(st.pastDayAwardedCount || 0), inline: true },
            { name: "Win Rate", value: winPct, inline: true },
          ],
        });
        continue;
      }

      const enCh = !prev.enabled && enabled, tCh = prev.dHash !== dHash;
      if (!enCh && !tCh) continue;
      badgeEvents.push({
        badgeId: id, sid: sha1(`evade:bd:${id}:${enabled}:${dHash}`, 10), cat: "evade",
        tag: enCh ? "BADGE AKTIF" : "BADGE UPDATE", badgeStyle: BTN_STYLE.SUCCESS,
        bigImg: false, prio: 5.1, src: "Evade  ·  Badge / Quest",
        title: enCh ? `Badge Event Aktif: ${name}` : `Badge Update: ${name}`,
        summary: desc || "Detail badge event Evade diperbarui.",
        metaPill: enabled ? "Aktif" : "Nonaktif",
        actionLabel: "Lihat Badge", extraLinks: [["Halaman Evade", CFG.evade.url, "🎯"]],
        url: bdUrl, iconUrl: gameIcon, ts: validIso(b.updated), color: CFG.colors.evadeBadge,
        fields: [
          { name: "Won Ever", value: fmtNum(st.awardedCount || 0), inline: true },
          { name: "Kemarin", value: fmtNum(st.pastDayAwardedCount || 0), inline: true },
          { name: "Win Rate", value: winPct, inline: true },
        ],
      });
    }

    const pickedBadges = evInit ? badgeEvents.slice(0, 1) : badgeEvents.slice(0, 5);
    if (pickedBadges.length) {
      const bdTh = await http(`https://thumbnails.roblox.com/v1/badges/icons?badgeIds=${pickedBadges.map((x) => x.badgeId).join(",")}&size=150x150&format=Png`, {}, 1, CFG.enrichTimeout)
        .then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const bdImgMap = new Map((bdTh?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
      for (const be of pickedBadges) { be.image = bdImgMap.get(be.badgeId) || gameIcon; events.push(be); }
    }
  } else {
    markHealth(state, report, "evade-badges", "Evade Badges & Event", "evade", false, 0, "Gagal fetch badges API");
  }

  // Sub-Places
  if (plRes.status === "fulfilled" && plRes.value.ok) {
    const places = (await plRes.value.json().catch(() => ({})))?.data || [];
    markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", true, places.length);
    for (const pl of places) {
      const id = String(pl.id), name = String(pl.name || `Place #${id}`).trim();
      const prev = state.evade.places[id];
      state.evade.places[id] = { name };
      if (!prev && !evInit && Number(id) !== pid) {
        events.push({
          sid: sha1(`evade:pl:${id}`, 10), cat: "evade", tag: "SUB-PLACE BARU", badgeStyle: BTN_STYLE.PRIMARY,
          bigImg: false, prio: 5.0, src: "Evade  ·  Universe Place",
          title: `Sub-Place Baru: ${name}`,
          summary: cut(stripHtml(pl.description || "Lobby / mode baru ditambahkan ke universe Evade."), 240),
          metaPill: `Place ${id}`, actionLabel: "Buka Place", extraLinks: [["Evade Utama", CFG.evade.url, "🎯"]],
          url: `https://www.roblox.com/games/${id}`, image: gameIcon, iconUrl: gameIcon,
          ts: new Date().toISOString(), color: CFG.colors.evade,
        });
      }
    }
  } else {
    markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", false, 0, "Gagal fetch universe places");
  }

  // Store / Dev Products
  if (stRes.status === "fulfilled" && stRes.value.ok) {
    const stJson = await stRes.value.json().catch(() => ({}));
    const products = Array.isArray(stJson) ? stJson : (Array.isArray(stJson?.products) ? stJson.products : (Array.isArray(stJson?.data) ? stJson.data : []));
    markHealth(state, report, "evade-store", "Evade Dev Products", "evade", true, products.length);
    for (const pr of products) {
      const id = String(pr.ProductId || pr.productId || pr.id || "");
      if (!id) continue;
      const name = String(pr.Name || pr.name || `Product #${id}`).trim();
      const price = pr.PriceInRobux ?? pr.price ?? null;
      const prev = state.evade.products[id];
      state.evade.products[id] = { name, price };
      if ((!prev && !evInit) || (prev && prev.price !== price)) {
        events.push({
          sid: sha1(`evade:pr:${id}:${price}`, 10), cat: "evade",
          tag: !prev ? "DEV PRODUCT" : "HARGA ITEM", badgeStyle: BTN_STYLE.SUCCESS,
          bigImg: false, prio: 4.7, src: "Evade  ·  In-Game Store",
          title: !prev ? `Item Store Baru: ${name}` : `Perubahan Harga: ${name}`,
          summary: cut(stripHtml(pr.Description || pr.description || "Item toko dalam game Evade."), 240),
          metaPill: fmtRobux(price), actionLabel: "Main Evade", url: CFG.evade.url,
          image: gameIcon, iconUrl: gameIcon, ts: new Date().toISOString(), color: CFG.colors.evade,
          fields: [
            { name: "Harga", value: prev && prev.price !== price ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : fmtRobux(price), inline: true },
            { name: "Product ID", value: id, inline: true },
          ],
        });
      }
    }
  }

  state.evade.initialized = true;
  return events;
}

// ============================================================
// COLLECTOR 3+: ROBLOX GLOBAL UPDATES
// ============================================================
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
        bigImg: false, prio: (isFree ? 3.8 : isLimited ? 3.5 : 2.1) + 1.0,
        itemKey: key, src: it._src, title: it.name, summary: it.description || "",
        metaPill: forSale ? fmtRobux(price) : "Off Sale", actionLabel: "Lihat Katalog",
        url, ts: new Date().toISOString(),
        color: isFree || isLimited ? CFG.colors.katalog : forSale ? CFG.colors.base : CFG.colors.offSale,
        _enrich: { type: "mp", item: it, prev: null, url },
      });
      continue;
    }

    const sCh = prev.status !== status, pCh = prev.price !== price, lCh = JSON.stringify(prev.restr || []) !== JSON.stringify(restr), stCh = rem != null && prev.rem != null && prev.rem !== rem;
    if (!sCh && !pCh && !lCh && !stCh) continue;
    const tag = sCh && status === "On Sale" ? "ON SALE" : sCh ? "OFF SALE" : pCh && prev.price != null && price != null ? (price < prev.price ? "HARGA TURUN" : "HARGA NAIK") : lCh ? "LIMITED UPDATE" : "STOK";
    events.push({
      sid: sha1(`kat:${key}:${status}:${price}:${rem}`, 10), cat: "katalog", tag,
      badgeStyle: tag === "OFF SALE" ? BTN_STYLE.DANGER : BTN_STYLE.SUCCESS,
      bigImg: false, prio: (sCh || lCh ? 4.2 : 3.2) + 1.2,
      itemKey: key, src: it._src, title: it.name, ping: tag === "ON SALE" ? CFG.pings.onSale : "",
      summary: "", metaPill: forSale ? fmtRobux(price) : "Off Sale", actionLabel: "Lihat Katalog",
      url, ts: new Date().toISOString(),
      color: tag === "ON SALE" || tag === "HARGA TURUN" ? CFG.colors.priceDown : tag === "OFF SALE" ? CFG.colors.offSale : CFG.colors.priceUp,
      _enrich: { type: "mp", item: it, prev, url, sCh, pCh, lCh, stCh },
    });
  }
  return events;
}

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
    const components = (data?.result?.status || []).filter((c) => Number(c.status_code) !== 100).map((c) => `${c.name} — ${c.status}`);
    markHealth(state, report, "rbx-status", "Roblox Status", "status", true, 1);

    const prev = state.status;
    state.status = { code, label, activeIds, at: new Date().toISOString() };
    const newInc = activeIds.filter((id) => !(prev?.activeIds || []).includes(id));

    if (!firstRun && prev && prev.code === code && !newInc.length) return [];
    if (firstRun && code === 100 && !incidents.length) return [];

    const isDown = code >= 300;
    const recovered = prev && prev.code >= 300 && code === 100;
    const latestInc = incidents[0];
    return [{
      sid: sha1(`st:${code}:${activeIds.join(",")}:${Date.now()}`, 10),
      cat: "status",
      tag: recovered ? "PULIH" : isDown ? "GANGGUAN" : code === 200 ? "MAINTENANCE" : "NORMAL",
      badgeStyle: isDown ? BTN_STYLE.DANGER : recovered || code === 100 ? BTN_STYLE.SUCCESS : BTN_STYLE.PRIMARY,
      metaPill: label, actionLabel: "Cek Status", prio: isDown ? 6.0 : recovered ? 5.0 : 2.0,
      ping: isDown ? CFG.pings.outage : "", src: "Roblox Status",
      title: recovered ? "Semua sistem Roblox kembali normal" : latestInc?.name || `Status Roblox: ${label}`,
      summary: cut(stripHtml(latestInc?.messages?.[0]?.details || (components.length ? components.join("\n") : `Status platform: ${label}`)), 360),
      url: "https://status.roblox.com/", ts: new Date().toISOString(),
      color: recovered || code === 100 ? CFG.colors.statusOk : code >= 400 ? CFG.colors.statusDown : CFG.colors.statusWarn,
      fields: components.length
        ? [{ name: "Terdampak", value: cut(components.join(", "), 240), inline: false }]
        : [{ name: "Status", value: label, inline: true }],
    }];
  } catch (e) { markHealth(state, report, "rbx-status", "Roblox Status", "status", false, 0, e.message); return []; }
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

  try {
    const uniq = [...new Set(uIds)].slice(0, 40).join(",");
    const [gRes, thRes, icRes] = await Promise.allSettled([
      http(`https://games.roblox.com/v1/games?universeIds=${uniq}`).then((r) => r.json()),
      http(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uniq}&size=768x432&format=Png&countPerUniverse=1`).then((r) => r.json()),
      http(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${uniq}&size=256x256&format=Png&isCircular=false`).then((r) => r.json()),
    ]);
    const games = gRes.status === "fulfilled" ? (gRes.value?.data || []) : [];
    const th = new Map(), ic = new Map();
    if (thRes.status === "fulfilled") (thRes.value?.data || []).forEach((d) => d?.thumbnails?.[0]?.imageUrl && th.set(d.universeId, d.thumbnails[0].imageUrl));
    if (icRes.status === "fulfilled") (icRes.value?.data || []).forEach((d) => d?.imageUrl && ic.set(d.targetId, d.imageUrl));
    markHealth(state, report, "tracked-maps", "Tracked Maps", "map", true, games.length);

    const events = [];
    for (const g of games) {
      const prev = state.maps[g.id];
      const dHash = sha1(g.description || "", 10);
      const spike = prev && g.playing - prev.playing >= CFG.mapSpikeMin && prev.playing > 0 && ((g.playing - prev.playing) / prev.playing) * 100 >= CFG.mapSpikePct;
      const upd = prev && prev.updated !== g.updated, ren = prev && prev.name !== g.name;
      state.maps[g.id] = { name: g.name, updated: g.updated, dHash, playing: g.playing || 0 };
      if (prev && !upd && !ren && prev.dHash === dHash && !spike) continue;
      const tag = !prev || firstRun ? "MAP" : ren ? "RENAME" : upd ? "MAP UPDATE" : spike ? "SPIKE" : "DESC UPDATE";
      const url = `https://www.roblox.com/games/${g.rootPlaceId}`;
      events.push({
        sid: sha1(`map:${g.id}:${g.updated}:${g.name}:${dHash}`, 10), cat: "map", tag, bigImg: true,
        metaPill: `${fmtCompact(g.playing)} aktif`, actionLabel: "Buka Map",
        prio: (upd || ren ? 4.0 : 2.6) + recencyBoost(g.updated),
        src: g.creator?.name || "Tracked Map", title: g.name, summary: cut(stripHtml(g.description || ""), 280),
        url, image: th.get(g.id) || ic.get(g.id), ts: validIso(g.updated), color: CFG.colors.map,
        fields: [
          { name: "Aktif", value: fmtNum(g.playing), inline: true },
          { name: "Visits", value: fmtCompact(g.visits), inline: true },
          { name: "Favorit", value: fmtCompact(g.favoritedCount), inline: true },
        ],
      });
    }
    return events;
  } catch (e) { markHealth(state, report, "tracked-maps", "Tracked Maps", "map", false, 0, e.message); return []; }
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
          tag: cls.tag, bigImg: true, prio: cls.prio + recencyBoost(iso) + (key === "df-announce" ? 0.8 : 0),
          src: label, title, ping: cls.cat === "leak" ? CFG.pings.leak : "", summary: "", actionLabel: "Buka DevForum",
          url: link, image: safeImg(t.image_url, "https://devforum.roblox.com"), ts: iso,
          color: CAT[cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer"].color,
          fields: [{ name: "Stats", value: `${t.views ?? 0} views · ${t.reply_count ?? 0} balasan · ${t.like_count ?? 0} suka`, inline: false }],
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
            sid: sha1(hash, 10), cat, tag: key === "gh-fflag" ? "FFLAG" : cat === "engine" ? "ENGINE" : "DOCS", bigImg: true,
            metaPill: x.sha.slice(0, 7), actionLabel: "Lihat Commit",
            prio: (/version|api|fflag|flag|deploy/i.test(msg) ? 2.9 : 1.7) + recencyBoost(iso),
            src: label, title: cut(msg, 180), summary: cut(x.commit?.message || "", 240),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/commit/${x.sha}`,
            ts: iso, color: CAT[cat].color, fields: [{ name: "Commit", value: `\`${x.sha.slice(0, 7)}\``, inline: true }],
            _enrich: { type: "gh", repo, sha: x.sha },
          });
        } else {
          const iso = validIso(x.published_at);
          evs.push({
            sid: sha1(hash, 10), cat, tag: "RELEASE", badgeStyle: BTN_STYLE.PRIMARY, bigImg: true,
            metaPill: x.tag_name, actionLabel: "Buka Release", prio: 2.7 + recencyBoost(iso),
            src: label, title: `${label} ${x.name || x.tag_name}`, summary: cut(stripHtml(x.body || ""), 320),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/releases/tag/${encodeURIComponent(x.tag_name)}`,
            ts: iso, color: CAT[cat].color,
            fields: [
              { name: "Versi", value: x.tag_name, inline: true },
              { name: "Tipe", value: x.prerelease ? "Pre-release" : "Stabil", inline: true },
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
        bigImg: false, metaPill: d.version, actionLabel: "Release Notes", prio: 4.1, src: "Roblox CDN",
        title: `${label} — ${d.version}`,
        summary: prev ? `Diperbarui dari ${prev.ver} ke ${d.version}.` : `Build aktif saat ini: ${d.version}.`,
        url: "https://devforum.roblox.com/c/updates/release-notes/62", ts: new Date().toISOString(), color: CFG.colors.engine,
        fields: [
          { name: "Upload GUID", value: `\`${d.clientVersionUpload}\``, inline: false },
          { name: "Bootstrapper", value: d.bootstrapperVersion || "—", inline: true },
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
          sid: sha1(hash, 10), cat: cls.cat, tag: cls.tag, bigImg: true,
          actionLabel: cat === "evade" ? "Info Evade" : "Baca Sumber",
          prio: cls.prio + recencyBoost(e.pubDate) + (e.image ? 0.3 : 0) + (key === "gn-newsroom" || key === "rss-blog" ? 0.7 : 0),
          src: e.source || label, title: e.title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: e.summary && e.summary.toLowerCase() !== e.title.toLowerCase() ? e.summary : "",
          url: e.link, image: e.image, ts: e.pubDate, color: CAT[cls.cat].color,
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
      const aType = item.itemType === "Bundle" ? "Bundle" : ASSET_TYPES[d?.AssetTypeId || item.assetType] || "Asset";
      const forSale = (d ? Boolean(d.IsForSale) : item.priceStatus !== "Off Sale") && (d ? d.PriceInRobux != null : item.price != null);
      const price = d ? (d.IsForSale ? (d.PriceInRobux ?? 0) : null) : (item.price ?? null);
      const status = forSale ? "On Sale" : "Off Sale";
      const rem = d?.Remaining ?? (typeof item.unitsAvailableForConsumption === "number" ? item.unitsAvailableForConsumption : null);

      ev.src = `${creator} · ${aType}`;
      ev.metaPill = forSale ? fmtRobux(price) : "Off Sale";
      ev.image = th.get(ev.itemKey);
      if (cId) ev.creatorUrl = cType === "Group" ? `https://www.roblox.com/groups/${cId}` : `https://www.roblox.com/users/${cId}/profile`;
      ev.creatorName = creator;
      ev.fields = [
        { name: "Status", value: prev && sCh ? `${prev.status} → **${status}**` : status, inline: true },
        { name: "Harga", value: prev && pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : fmtRobux(price), inline: true },
        ...(rem != null ? [{ name: "Sisa Stok", value: fmtNum(rem), inline: true }] : []),
        ...(d?.Sales != null ? [{ name: "Terjual", value: fmtNum(d.Sales), inline: true }] : []),
      ];
    });
  }

  await pMap(events.filter((e) => e._enrich?.type === "df").slice(0, CFG.limits.dfEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://devforum.roblox.com/t/${ev._enrich.id}.json`, {}, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const post = d?.post_stream?.posts?.[0];
    if (!post) return;
    const ex = cut(stripHtml(post.cooked || ""), 320);
    if (ex) ev.summary = ex;
    if (!ev.image) {
      for (const m of String(post.cooked || "").matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
        if (/class=["'][^"']*(emoji|avatar)/i.test(m[0])) continue;
        const img = safeImg(m[1], "https://devforum.roblox.com");
        if (img) { ev.image = img; break; }
      }
    }
  });

  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };
  await pMap(events.filter((e) => e._enrich?.type === "gh").slice(0, CFG.limits.ghEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://api.github.com/repos/${ev._enrich.repo}/commits/${ev._enrich.sha}`, { headers: ghHeaders }, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const files = d.files || [];
    if (d.stats) ev.fields.push({ name: "Diff", value: `${files.length} file (+${d.stats.additions} / -${d.stats.deletions})`, inline: true });
    if (files.length) ev.fields.push({ name: "File", value: files.slice(0, 3).map((f) => cut(f.filename, 42)).join(", "), inline: false });
  });

  const rssNeedsOg = events.filter((e) => e._enrich?.type === "rss" && e._enrich.url && (!e.image || e.summary.length < 60) && !/news\.google\.com|roblox\.com|github\.com/i.test(e._enrich.url)).slice(0, CFG.limits.ogEnrich);
  await pMap(rssNeedsOg, CFG.pool.enrich, async (ev) => {
    const r = await fetch(ev._enrich.url, { redirect: "follow", headers: { "User-Agent": CFG.ua, Accept: "text/html" }, signal: AbortSignal.timeout(CFG.enrichTimeout) });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) return;
    const html = (await r.text()).slice(0, 60000);
    const getMeta = (k, a = "property") => decodeEnt(html.match(new RegExp(`<meta[^>]*${a}=["']${k}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] || html.match(new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${a}=["']${k}["']`, "i"))?.[1] || "");
    if (!ev.image) ev.image = safeImg(getMeta("og:image") || getMeta("twitter:image", "name"), r.url || ev._enrich.url);
    if (ev.summary.length < 60) { const d = cut(stripHtml(getMeta("og:description") || getMeta("description", "name")), 280); if (d) ev.summary = d; }
  });

  await pMap(events, CFG.pool.translate, async (ev) => {
    if (ev.customGrid) { ev.titleId = ev.title; ev.summaryId = ev.summary; return; }
    const [tId, sId] = await Promise.all([
      trId(ev.title),
      ev.summary.length >= 12 ? trId(cut(ev.summary, 360)) : Promise.resolve(""),
    ]);
    ev.titleId = tId || ev.title;
    ev.summaryId = sId || ev.summary;
  });
}

// ============================================================
// CARD BUILDERS — DISCORD COMPONENTS V2 (MIRIP SCREENSHOT) + FALLBACK EMBED
// ============================================================
function buildV2Card({ color, headerBtns, title, subtitle, summary, imgUrl, bigImg, bullets, gridButtons, linkButtons, footer, ping }) {
  const children = [];

  if (headerBtns?.length) {
    const row = actionRow(headerBtns);
    if (row) children.push(row, sepComp(1));
  }

  const headLines = [];
  if (subtitle) headLines.push(`-# ${subtitle}`);
  if (title) headLines.push(`**${cut(title, 220)}**`);
  if (summary) headLines.push(cut(summary, 900));
  const headText = headLines.join("\n");
  const cleanImg = safeImg(imgUrl);

  if (cleanImg && !bigImg) {
    children.push({
      type: 9, // Section with Thumbnail accessory on right
      components: [textComp(headText || "**Update**")],
      accessory: { type: 11, media: { url: cleanImg } },
    });
  } else {
    if (headText) children.push(textComp(headText));
    if (cleanImg && bigImg) children.push({ type: 12, items: [{ media: { url: cleanImg } }] });
  }

  if (gridButtons?.length) {
    children.push(sepComp(1), ...btnGrid(gridButtons, 2, 4));
  }

  if (bullets?.length) {
    children.push(sepComp(1), textComp(cut(bullets, 950)));
  }

  if (linkButtons?.length) {
    const row = actionRow(linkButtons);
    if (row) children.push(sepComp(1), row);
  }

  if (footer) {
    children.push(textComp(`-# ${cut(footer, 220)}`));
  }

  const container = { type: 17, accent_color: color ?? CFG.colors.base, components: children.filter(Boolean) };
  const top = [];
  if (ping) top.push(textComp(ping));
  top.push(container);

  return {
    flags: IS_COMPONENTS_V2,
    components: top,
    allowed_mentions: ping ? { parse: ["roles"] } : { parse: [] },
  };
}

function buildEventMessage(ev) {
  const meta = CAT[ev.cat] || CAT.news;
  const grp = GROUPS[meta.group] || GROUPS.roblox;
  const title = ev.titleId || ev.title;
  const rawSummary = ev.summaryId || ev.summary;
  const summary = rawSummary && rawSummary.toLowerCase() !== title.toLowerCase() ? rawSummary : "";
  const translated = ev.titleId && ev.titleId.toLowerCase() !== ev.title.toLowerCase();

  // Top styled fake-action/badge buttons inside Container
  const tagText = ev.tag && ev.tag.toLowerCase() !== meta.label.toLowerCase() ? ev.tag : (ev.src || "").split("·")[0].trim();
  const headerBtns = [
    badgeBtn(meta.label, { style: BTN_STYLE.PRIMARY, emoji: meta.icon, key: "c", max: 20 }),
    tagText ? badgeBtn(tagText, { style: ev.badgeStyle || BTN_STYLE.SECONDARY, key: "t", max: 22 }) : null,
    ev.metaPill ? badgeBtn(ev.metaPill, { style: BTN_STYLE.SECONDARY, key: "m", max: 22 }) : null,
  ].filter(Boolean);

  // Bullets (» style seperti screenshot)
  const bulletLines = [];
  if (ev.customBullets) bulletLines.push(ev.customBullets);
  else if (Array.isArray(ev.fields) && ev.fields.length) {
    for (const f of ev.fields.slice(0, 5)) bulletLines.push(`» **${f.name}:** ${f.value}`);
  }
  if (translated) bulletLines.push(`» **EN:** ${cut(ev.title, 160)}`);

  // Bottom clickable Link Buttons (selalu terang 100%, zero pop-up/timeout)
  const linkBtns = [];
  if (!ev.customGrid && ev.url) linkBtns.push(linkBtn(ev.actionLabel || "Buka Sumber", ev.url, "🔗", 26));
  if (Array.isArray(ev.extraLinks)) {
    for (const [lbl, u, em] of ev.extraLinks.slice(0, 2)) linkBtns.push(linkBtn(lbl, u, em || "🔗", 24));
  } else if (ev.creatorUrl && ev.creatorName) {
    linkBtns.push(linkBtn(cut(ev.creatorName, 18), ev.creatorUrl, "👤", 22));
  } else if (!ev.customGrid && meta.url && normUrl(meta.url) !== normUrl(ev.url || "")) {
    linkBtns.push(linkBtn(meta.linkLabel, meta.url, meta.icon, 24));
  }

  const subtitle = `${ev.src || meta.label}`;
  const footer = `Roblox Intel v${CFG.ver} · ${grp.label} · <t:${unixOf(ev.ts)}:R>`;

  const v2 = buildV2Card({
    color: ev.color ?? meta.color,
    headerBtns,
    subtitle,
    title,
    summary,
    imgUrl: ev.image,
    bigImg: Boolean(ev.bigImg),
    bullets: bulletLines.join("\n"),
    gridButtons: ev.customGrid || null,
    linkButtons: linkBtns,
    footer,
    ping: ev.ping || "",
  });

  // Fallback Embed klasik jika webhook belum mendukung Components V2
  const embed = {
    ...(ev.ping ? { content: ev.ping, allowed_mentions: { parse: ["roles"] } } : {}),
    embeds: [{
      author: { name: subtitle },
      title: cut(title, 240),
      ...(safeUrl(ev.url) ? { url: safeUrl(ev.url) } : {}),
      color: ev.color ?? meta.color,
      description: cut([summary, bulletLines.join("\n")].filter(Boolean).join("\n\n"), 1800),
      ...(safeImg(ev.image) ? (ev.bigImg ? { image: { url: safeImg(ev.image) } } : { thumbnail: { url: safeImg(ev.image) } }) : {}),
      footer: { text: `Roblox Intel v${CFG.ver} · ${grp.label}` },
      timestamp: validIso(ev.ts),
    }],
  };

  return { v2, embed, debugTitle: `[${ev.cat}] ${cut(title, 55)}` };
}

function buildHeartbeatMessage(groupsForTarget, report, state) {
  const isSingle = groupsForTarget.length === 1;
  const gInfo = isSingle ? GROUPS[groupsForTarget[0]] : { label: "Roblox Intel", icon: "📡", color: CFG.colors.heartbeat };
  const relevant = report.sources.filter((s) => groupsForTarget.includes(s.group));
  const ok = relevant.filter((s) => s.ok).length;
  const failed = relevant.filter((s) => !s.ok);

  const headerBtns = [
    badgeBtn("Standby", { style: BTN_STYLE.SECONDARY, emoji: "⚪", key: "hb_s", max: 18 }),
    badgeBtn(`${ok}/${relevant.length} Online`, { style: BTN_STYLE.SUCCESS, emoji: "📡", key: "hb_o", max: 20 }),
    badgeBtn(`Run #${state.meta.runCount}`, { style: BTN_STYLE.PRIMARY, key: "hb_r", max: 16 }),
  ];

  // Grid tombol status tiap kategori (persis seperti grid game di screenshot)
  const catButtons = [];
  for (const grpKey of groupsForTarget) {
    for (const ck of GROUPS[grpKey].cats) {
      const list = report.sources.filter((s) => s.cat === ck);
      if (!list.length) continue;
      const meta = CAT[ck];
      catButtons.push(badgeBtn(`${meta.label} ${list.filter((x) => x.ok).length}/${list.length}`, {
        style: list.every((x) => x.ok) ? BTN_STYLE.SECONDARY : BTN_STYLE.DANGER,
        emoji: meta.icon,
        key: `cat_${ck}`,
        max: 24,
      }));
    }
  }

  // Untuk channel Trending yang lagi standby, tampilkan grid tombol top 4 game hype live
  let gridBtns = catButtons;
  let extraLines = [];
  if (isSingle && groupsForTarget[0] === "trending" && state.trending.snapshot?.length) {
    gridBtns = state.trending.snapshot.slice(0, 6).map((g) => linkBtn(cut(g.name, 22), g.url, "🎮", 24));
    extraLines.push(`» **Chart Live:** Belum ada lonjakan/game baru masuk Top 15.`);
  }
  if (isSingle && groupsForTarget[0] === "evade" && state.evade?.game?.playing) {
    extraLines.push(`» **Evade Live:** ${fmtNum(state.evade.game.playing)} pemain aktif · ${Object.keys(state.evade.passes || {}).length} gamepass dipantau.`);
  }
  extraLines.push(`» **Cek berikutnya:** <t:${nextCronUnix()}:R> (otomatis tiap 10 menit)`);
  if (failed.length) extraLines.push(`» **Gagal sementara:** ${cut(failed.map((f) => f.label).join(", "), 120)}`);

  const quickLinks = isSingle && groupsForTarget[0] === "evade"
    ? [linkBtn("Main Evade", CFG.evade.url, "🎯"), linkBtn("Gamepass", `${CFG.evade.url}#!/store`, "🎫"), linkBtn("Wiki", CFG.evade.wikiUrl, "📖")]
    : isSingle && groupsForTarget[0] === "trending"
      ? [linkBtn("Roblox Charts", "https://www.roblox.com/charts", "📈"), linkBtn("Discover", "https://www.roblox.com/discover", "🎮")]
      : [linkBtn("Status Roblox", "https://status.roblox.com/", "📡"), linkBtn("Katalog", "https://www.roblox.com/catalog", "🛒"), linkBtn("DevForum", "https://devforum.roblox.com/c/updates/45", "💻")];

  const title = isSingle ? `Tidak ada update baru — ${gInfo.label}` : "Tidak ada info update baru";
  const v2 = buildV2Card({
    color: failed.length >= 5 ? CFG.colors.statusWarn : CFG.colors.heartbeat,
    headerBtns,
    subtitle: `${gInfo.label}  ·  Heartbeat`,
    title,
    summary: `Semua sumber **${gInfo.label}** sudah dicek pada run **#${state.meta.runCount}**.`,
    gridButtons: gridBtns,
    bullets: extraLines.join("\n"),
    linkButtons: quickLinks,
    footer: `Roblox Intel v${CFG.ver} · Standby · <t:${Math.floor(Date.now() / 1000)}:R>`,
  });

  const embed = {
    embeds: [{
      title,
      color: CFG.colors.heartbeat,
      description: extraLines.join("\n"),
      footer: { text: `Roblox Intel v${CFG.ver} · Standby` },
      timestamp: new Date().toISOString(),
    }],
  };

  return { v2, embed, debugTitle: `[HEARTBEAT] ${gInfo.label}` };
}

function buildIntroMessage(groupsForTarget, report, allCount, sentCount) {
  const relevant = report.sources.filter((s) => groupsForTarget.includes(s.group));
  const ok = relevant.filter((s) => s.ok).length;
  const label = groupsForTarget.length === 1 ? GROUPS[groupsForTarget[0]].label : "Roblox Intel (Gabungan)";
  const v2 = buildV2Card({
    color: groupsForTarget.length === 1 ? GROUPS[groupsForTarget[0]].color : CFG.colors.base,
    headerBtns: [
      badgeBtn("Online", { style: BTN_STYLE.SUCCESS, emoji: "🟢", key: "in_on" }),
      badgeBtn(`${ok}/${relevant.length} Sumber`, { style: BTN_STYLE.PRIMARY, emoji: "📡", key: "in_s" }),
      badgeBtn("Components V2", { style: BTN_STYLE.SECONDARY, key: "in_v2" }),
    ],
    subtitle: `Roblox Intel v${CFG.ver}  ·  ${label}`,
    title: `${label} Aktif — Mode Grid Button`,
    summary: `Monitoring otomatis berjalan tiap 10 menit dengan pemisahan channel **Update Roblox**, **Evade**, dan **Game Trend**.`,
    gridButtons: [
      badgeBtn("Update Roblox", { style: BTN_STYLE.SECONDARY, emoji: "🎮", key: "g_rbx" }),
      badgeBtn("Evade Tracker", { style: BTN_STYLE.SECONDARY, emoji: "🎯", key: "g_ev" }),
      badgeBtn("Game Trend", { style: BTN_STYLE.SECONDARY, emoji: "🔥", key: "g_tr" }),
      badgeBtn("Heartbeat Standby", { style: BTN_STYLE.SECONDARY, emoji: "⚪", key: "g_hb" }),
    ],
    bullets: `» **Sampel awal:** ${sentCount} item dari ${allCount} temuan\n» **Run berikutnya:** <t:${nextCronUnix()}:R>`,
    linkButtons: [
      linkBtn("Main Evade", CFG.evade.url, "🎯"),
      linkBtn("Roblox Charts", "https://www.roblox.com/charts", "📈"),
      linkBtn("Status Roblox", "https://status.roblox.com/", "📡"),
    ],
    footer: `Roblox Intel v${CFG.ver} · Active`,
  });
  return {
    v2,
    embed: { embeds: [{ title: `${label} Aktif`, color: CFG.colors.base, description: `${ok}/${relevant.length} sumber online.` }] },
    debugTitle: `[INTRO] ${label}`,
  };
}

function pickEvents(all, firstRun) {
  const limits = firstRun ? CFG.firstRun.maxPerGroup : CFG.normalRun.maxPerGroup;
  const out = [];
  for (const grp of Object.keys(GROUPS)) {
    const grpItems = all.filter((e) => routeGroup(e.cat) === grp);
    if (firstRun) {
      const picked = [];
      for (const ck of GROUPS[grp].cats) {
        const q = CFG.firstRun.quota[ck] ?? 0;
        if (q > 0) picked.push(...grpItems.filter((e) => e.cat === ck).sort((a, b) => b.prio - a.prio).slice(0, q));
      }
      out.push(...picked.sort((a, b) => b.prio - a.prio).slice(0, limits[grp] || 4));
    } else {
      out.push(...grpItems.sort((a, b) => b.prio - a.prio).slice(0, limits[grp] || 5));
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
  console.log(`=== Roblox Intel v${CFG.ver} | ${firstRun ? "FIRST_RUN" : "NORMAL"} | mode=${USE_BOT ? "BOT" : "WEBHOOK"} | V2=${CFG.useV2} ===`);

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

  // Kelompokkan 3 grup berdasarkan destination channel/webhook (smart dedup jika belum dipisah)
  const targetGroups = new Map();
  for (const grp of ["roblox", "evade", "trending"]) {
    const tk = resolveTarget(grp).targetKey;
    if (!targetGroups.has(tk)) targetGroups.set(tk, []);
    targetGroups.get(tk).push(grp);
  }

  const sentByTarget = new Map();
  let sent = 0;

  if (firstRun) {
    for (const [, grpList] of targetGroups.entries()) {
      try {
        const tk = await sendMessage(grpList[0], buildIntroMessage(grpList, report, all.length, chosen.length));
        sentByTarget.set(tk, (sentByTarget.get(tk) || 0) + 1);
        sent++;
      } catch (e) { console.error("Intro fail:", e.message); }
    }
  }

  for (const ev of chosen) {
    try {
      const tk = await sendMessage(ev.cat, buildEventMessage(ev));
      sentByTarget.set(tk, (sentByTarget.get(tk) || 0) + 1);
      sent++;
    } catch (e) { console.error(`Send fail [${ev.cat}]:`, e.message); }
  }

  // Heartbeat per channel yang kosong pada run normal
  if (!firstRun && CFG.heartbeat.enabled) {
    for (const [tk, grpList] of targetGroups.entries()) {
      if ((sentByTarget.get(tk) || 0) > 0) continue;
      const hbKey = grpList.join("+");
      const lastHb = state.meta.lastHb?.[hbKey] ? new Date(state.meta.lastHb[hbKey]).getTime() : 0;
      const due = CFG.heartbeat.cooldownMins <= 0 || (Date.now() - lastHb) >= CFG.heartbeat.cooldownMins * 60000;
      if (!due) continue;
      try {
        await sendMessage(grpList[0], buildHeartbeatMessage(grpList, report, state));
        state.meta.lastHb[hbKey] = new Date().toISOString();
        sent++;
      } catch (e) { console.error(`Heartbeat fail [${hbKey}]:`, e.message); }
    }
  }

  const alerts = report.sources.filter((s) => !s.ok && s.health.fails === CFG.normalRun.alertFails);
  if (alerts.length && !firstRun) {
    const v2 = buildV2Card({
      color: CFG.colors.alert,
      headerBtns: [
        badgeBtn("Alert", { style: BTN_STYLE.DANGER, emoji: "🚨", key: "al_t" }),
        badgeBtn(`${alerts.length} Bermasalah`, { style: BTN_STYLE.SECONDARY, key: "al_c" }),
      ],
      subtitle: "Roblox Intel  ·  Monitoring",
      title: `${alerts.length} sumber gagal ${CFG.normalRun.alertFails}x berturut-turut`,
      bullets: alerts.map((a) => `» **${a.label}** — ${cut(a.error, 60)}`).join("\n"),
      footer: `Roblox Intel v${CFG.ver} · Monitoring`,
    });
    await sendMessage("roblox", {
      v2,
      embed: { embeds: [{ title: `${alerts.length} sumber bermasalah`, color: CFG.colors.alert, description: alerts.map((a) => a.label).join(", ") }] },
      debugTitle: `[ALERT] ${alerts.length}`,
    }).catch(() => {});
  }

  state.meta.totalSent = (state.meta.totalSent || 0) + sent;
  if (!DRY_RUN) saveState(state);
  console.log(`Done ${((Date.now() - t0) / 1000).toFixed(1)}s | src=${report.sources.length} | ok=${report.sources.filter((s) => s.ok).length} | found=${all.length} | sent=${sent} | routes=${targetGroups.size} | tr=${trUsed}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
