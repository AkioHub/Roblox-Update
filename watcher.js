// watcher.js - Roblox Intel v8.0 (Node 20/22+, Zero Dependencies)
// Dedicated Evade deep tracker (Gamepasses, Event Badges, Sub-places, Store, Changelog Diff)
// + 49 Roblox sources, in-embed fake pill buttons & standby heartbeat.
"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const ARGS = new Set(process.argv.slice(2));
const DRY_RUN = ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN = ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// ENV & ROUTING (tanpa override username/avatar & tanpa components)
// ============================================================
const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const GH_TOKEN = (process.env.GITHUB_TOKEN || "").trim();
const DEFAULT_CH = (process.env.DISCORD_CHANNEL_ID || "").trim();
const DEFAULT_WH = (process.env.DISCORD_WEBHOOK_URL || "").trim();

const CHANNELS = {
  default: DEFAULT_CH,
  evade: (process.env.CHANNEL_EVADE || "").trim(),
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
  evade: (process.env.WEBHOOK_EVADE || "").trim(),
  katalog: (process.env.WEBHOOK_KATALOG || process.env.WEBHOOK_MARKETPLACE || "").trim(),
  developer: (process.env.WEBHOOK_DEVELOPER || "").trim(),
  map: (process.env.WEBHOOK_MAP || "").trim(),
  leak: (process.env.WEBHOOK_LEAKS || "").trim(),
  engine: (process.env.WEBHOOK_ENGINE || process.env.WEBHOOK_TECH || "").trim(),
  status: (process.env.WEBHOOK_STATUS || "").trim(),
  news: (process.env.WEBHOOK_NEWS || "").trim(),
};

const USE_BOT = Boolean(BOT_TOKEN && DEFAULT_CH);
if (!DRY_RUN && !USE_BOT && !DEFAULT_WH) {
  console.error("ERROR: Isi DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID (atau DISCORD_WEBHOOK_URL).");
  process.exit(1);
}

// ============================================================
// CONFIG (EVADE DEEP TRACKER + 49 SUMBER ROBLOX)
// ============================================================
const CFG = {
  ver: "8.0",
  stateFile: "seen.json",
  saveFeedFile: true,
  feedFile: "feed.json",
  ua: "Mozilla/5.0 (compatible; RobloxIntel/8.0; +https://github.com/AkioHub/Roblox-Update)",
  timeout: 8500,
  enrichTimeout: 4500,
  pool: { collectors: 6, enrich: 4, translate: 3 },
  cronMins: [3, 13, 23, 33, 43, 53],
  heartbeat: {
    enabled: true,
    cooldownMins: 0, // 0 = selalu kirim info standby saat tidak ada update baru
  },
  translate: { enabled: true, maxCalls: 28, delayMs: 75 },
  firstRun: {
    maxMsgs: 13,
    maxAgeHours: 72,
    quota: { evade: 4, status: 1, katalog: 2, developer: 2, map: 1, leak: 1, engine: 1, news: 1 },
  },
  normalRun: { maxMsgs: 14, maxAgeHours: 36, simThreshold: 0.68, alertFails: 4 },
  limits: { items: 1200, posts: 2600, titles: 450, feed: 140, mpEnrich: 10, dfEnrich: 6, ghEnrich: 4, ogEnrich: 8 },
  colors: {
    base: 0x18181b,
    heartbeat: 0x27272a,
    evade: 0x14b8a6,
    evadePass: 0x10b981,
    evadeBadge: 0xf59e0b,
    katalog: 0x22c55e,
    offSale: 0xef4444,
    priceDown: 0x10b981,
    priceUp: 0xf97316,
    developer: 0x3b82f6,
    map: 0x06b6d4,
    leak: 0xf59e0b,
    engine: 0x71717a,
    news: 0xd4d4d8,
    statusDown: 0xdc2626,
    statusWarn: 0xf59e0b,
    statusOk: 0x22c55e,
    alert: 0xdc2626,
  },
  pings: { evade: "", leak: "", onSale: "", outage: "" },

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

  // Watchlist map & item tambahan opsional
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

  // 23 RSS / Atom Feeds (termasuk 4 khusus Evade)
  rssFeeds: [
    ["evade-wiki", "Evade Wiki", "evade", true, "https://evade.fandom.com/wiki/Special:RecentChanges?feed=rss"],
    ["gn-evade-en", "GNews • Evade (EN)", "evade", true, "https://news.google.com/rss/search?q=%22Roblox+Evade%22+(update+OR+event+OR+codes+OR+gamepass+OR+nextbot)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-evade-id", "GNews • Evade (ID)", "evade", true, "https://news.google.com/rss/search?q=%22Evade%22+Roblox+(kode+OR+update+OR+event+OR+bocoran)&hl=id&gl=ID&ceid=ID:id"],
    ["bing-evade", "Bing • Evade Updates", "evade", true, "https://www.bing.com/news/search?q=Roblox+Evade+(update+OR+codes+OR+event+OR+gamepass)&format=rss"],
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
    ["custom-1", "Custom YouTube Feed", "evade", false, "https://www.youtube.com/feeds/videos.xml?channel_id=UC_REPLACE_ME"],
  ],
};

const CAT = {
  evade: { label: "Evade", icon: "🎯", color: CFG.colors.evade, url: CFG.evade.url, linkLabel: "Main Evade" },
  katalog: { label: "Katalog", icon: "🛒", color: CFG.colors.katalog, url: "https://www.roblox.com/catalog", linkLabel: "Semua Katalog" },
  developer: { label: "Dev", icon: "👨‍💻", color: CFG.colors.developer, url: "https://devforum.roblox.com/c/updates/45", linkLabel: "DevForum" },
  map: { label: "Map", icon: "🗺️", color: CFG.colors.map, url: "https://www.roblox.com/discover", linkLabel: "Discover Map" },
  leak: { label: "Leak", icon: "⚡", color: CFG.colors.leak, url: "https://www.roblox.com/catalog?SortType=3", linkLabel: "Item Terbaru" },
  engine: { label: "Engine", icon: "🧩", color: CFG.colors.engine, url: "https://devforum.roblox.com/c/updates/release-notes/62", linkLabel: "Release Notes" },
  status: { label: "Status", icon: "📡", color: CFG.colors.statusDown, url: "https://status.roblox.com/", linkLabel: "Status Roblox" },
  news: { label: "News", icon: "📰", color: CFG.colors.news, url: "https://about.roblox.com/newsroom", linkLabel: "Newsroom" },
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
// HELPERS & FAKE BUTTON PILLS
// ============================================================
const PAD = "\u00A0";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s, n = 14) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, n);
const cut = (s, n) => ((s = String(s ?? "").trim()).length <= n ? s : s.slice(0, Math.max(0, n - 1)).trimEnd() + "…");
const safeUrl = (u) => (/^https?:\/\/\S+$/i.test(String(u || "").trim()) ? String(u).trim() : undefined);
const mdUrl = (u) => { const s = safeUrl(u); return s ? s.replace(/\(/g, "%28").replace(/\)/g, "%29") : undefined; };
const fmtRobux = (v) => (v == null ? "—" : v === 0 ? "GRATIS" : `${Number(v).toLocaleString("en-US")} R$`);
const fmtBytes = (b) => (!b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const validIso = (d) => { const x = new Date(d || Date.now()); return Number.isNaN(x.getTime()) ? new Date().toISOString() : x.toISOString(); };
const ageHours = (iso) => Math.max(0, (Date.now() - new Date(iso || Date.now()).getTime()) / 36e5);
const fav = (u) => { try { return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(u).hostname)}`; } catch { return undefined; } };

function pill(text, maxLen = 34) {
  const clean = String(text ?? "").replace(/[`\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return clean ? `\`${PAD}${cut(clean, maxLen)}${PAD}\`` : "";
}

function linkPill(label, url, maxLen = 28) {
  const u = mdUrl(url);
  const clean = String(label ?? "").replace(/[`[\]()\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return u && clean ? `[\`${PAD}${cut(clean, maxLen)}${PAD}\`](${u})` : "";
}

const pillRow = (items, sep = " ") => items.filter(Boolean).join(sep);

function diffAddedLines(oldDesc, newDesc) {
  const prevSet = new Set(
    String(oldDesc || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  );
  return String(newDesc || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && !prevSet.has(l));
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
        try { out[idx] = await fn(list[idx], idx); }
        catch { out[idx] = undefined; }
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
// TRANSLATION (PARALEL & AUTO-SKIP BAHASA INDONESIA)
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
// STATE & ARCHIVE
// ============================================================
function loadState() {
  const base = {
    meta: { initialized: false, version: 8, runCount: 0, totalSent: 0, lastRunAt: null, lastHeartbeatAt: null },
    evade: { initialized: false, game: null, passes: {}, badges: {}, places: {}, products: {} },
    health: {}, etags: {}, status: null, items: {}, maps: {}, p2u: {}, cv: {}, posts: [], recentTitles: [],
  };
  try {
    if (!fs.existsSync(CFG.stateFile)) return base;
    const raw = JSON.parse(fs.readFileSync(CFG.stateFile, "utf8"));
    return {
      ...base, ...raw,
      meta: { ...base.meta, ...(raw.meta || {}), initialized: Boolean(raw.meta?.initialized ?? raw.initialized), version: 8 },
      evade: { ...base.evade, ...(raw.evade || {}) },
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
    ver: 8,
    updatedAt: new Date().toISOString(),
    nextRunUnix: nextCronUnix(),
    runCount: state.meta.runCount,
    stats: {
      total: items.length,
      ok: report.sources.filter((s) => s.ok).length,
      cached: report.sources.filter((s) => s.cached).length,
      all: report.sources.length,
    },
    items,
  }));
}

function markHealth(state, report, key, label, cat, ok, count, err = null, cached = false) {
  const prev = state.health[key] || { fails: 0 };
  const h = { ok, count, fails: ok ? 0 : prev.fails + 1, at: new Date().toISOString() };
  state.health[key] = h;
  report.sources.push({ key, label, cat, ok, count, cached, error: err || null, health: h });
}

// ============================================================
// HTTP + ETAG + DISCORD SENDER (ZERO COMPONENT BUTTONS)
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

function cleanEmbed(e) {
  const out = { ...e };
  if (out.title) out.title = cut(out.title, 240);
  if (out.description) out.description = cut(out.description, 1950); else delete out.description;
  const u = safeUrl(out.url); if (u) out.url = u; else delete out.url;
  const img = safeImg(out.image?.url); if (img) out.image = { url: img }; else delete out.image;
  const th = safeImg(out.thumbnail?.url); if (th && th !== img) out.thumbnail = { url: th }; else delete out.thumbnail;
  if (out.author?.name) {
    out.author = {
      name: cut(out.author.name, 120),
      ...(safeUrl(out.author.url) ? { url: safeUrl(out.author.url) } : {}),
      ...(safeImg(out.author.icon_url) ? { icon_url: safeImg(out.author.icon_url) } : {}),
    };
  } else delete out.author;
  if (Array.isArray(out.fields) && out.fields.length) {
    out.fields = out.fields
      .filter((f) => f?.name && f.value != null && String(f.value).trim())
      .slice(0, 6)
      .map((f) => ({ name: cut(f.name, 120), value: cut(String(f.value), 550), inline: Boolean(f.inline) }));
  } else delete out.fields;
  if (out.footer?.text) out.footer = { text: cut(out.footer.text, 200), ...(safeImg(out.footer.icon_url) ? { icon_url: safeImg(out.footer.icon_url) } : {}) };
  return out;
}

async function sendDiscord(cat, payload) {
  const body = { ...payload };
  delete body.components;
  delete body.username;
  delete body.avatar_url;

  if (DRY_RUN) {
    const em = body.embeds?.[0];
    console.log(`[DRY:${cat}] ${em?.author?.name || "-"} | ${em?.title}`);
    if (em?.description) console.log(em.description + "\n");
    return;
  }

  const endpoint = USE_BOT
    ? `https://discord.com/api/v10/channels/${CHANNELS[cat] || CHANNELS.default}/messages`
    : (WEBHOOKS[cat] || WEBHOOKS.default);
  const headers = { "Content-Type": "application/json", ...(USE_BOT ? { Authorization: `Bot ${BOT_TOKEN}` } : {}) };

  for (let i = 0; i < 3; i++) {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(CFG.timeout) });
    if (res.status === 429) {
      const d = await res.json().catch(() => ({}));
      const ra = Number(res.headers.get("retry-after")) || d.retry_after || 2;
      await sleep(Math.ceil(ra * 1000) + 300);
      continue;
    }
    if (!res.ok) {
      const txt = cut(await res.text().catch(() => ""), 220);
      if (res.status >= 400 && res.status < 500) throw new Error(`Discord ${res.status}: ${txt}`);
      if (i === 2) throw new Error(`Discord ${res.status}: ${txt}`);
      await sleep(1000);
      continue;
    }
    const rem = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    await sleep(rem === "0" && reset > 0 ? Math.min(reset * 1000 + 250, 8000) : 700);
    return;
  }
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
// DEDICATED EVADE DEEP COLLECTOR (GAMEPASS, BADGES/EVENT, MAP, SUB-PLACES, STORE)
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
    const j = await icRes.value.json().catch(() => null);
    gameIcon = j?.data?.[0]?.imageUrl || gameIcon;
  }
  if (thRes.status === "fulfilled" && thRes.value.ok) {
    const j = await thRes.value.json().catch(() => null);
    gameBanner = j?.data?.[0]?.thumbnails?.[0]?.imageUrl || null;
  }

  // 1. Evade Main Experience & Changelog Diff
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
      name: g.name,
      updated: g.updated,
      dHash,
      desc: cut(rawDesc, 3200),
      playing: g.playing || 0,
      visits: g.visits || 0,
      favs: g.favoritedCount || 0,
    };

    const bullets = rawDesc
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[•\-*❄️💫📜🍪💘🎃☀️🎄🎉🔥⚡]/.test(l))
      .slice(0, 7);

    if (evInit) {
      events.push({
        sid: sha1(`evade:init:${g.updated}:${dHash}`, 10),
        cat: "evade",
        tag: "MAP & EVENT",
        bigImg: true,
        prio: 5.5,
        src: "Evade  ·  Hexagon Dev",
        title: `${g.name} — Info Live & Event Aktif`,
        summary: bullets.length ? bullets.join("\n") : cut(stripHtml(rawDesc), 360),
        metaPill: `🟢 ${(g.playing || 0).toLocaleString("en-US")} aktif`,
        actionLabel: "Main Evade",
        extraLinks: [
          ["🎟️ Gamepass", `${CFG.evade.url}#!/store`],
          ["📖 Evade Wiki", CFG.evade.wikiUrl],
        ],
        url: CFG.evade.url,
        image: gameBanner || gameIcon,
        iconUrl: gameIcon,
        ts: validIso(g.updated),
        color: CFG.colors.evade,
        fields: [
          { name: "Pemain Aktif", value: `\`${(g.playing || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Total Visits", value: `\`${(g.visits || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Favorit", value: `\`${(g.favoritedCount || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Server Size", value: `\`${g.maxPlayers || 15} pemain\``, inline: true },
          { name: "Diperbarui", value: `<t:${Math.floor(new Date(g.updated).getTime() / 1000)}:R>`, inline: true },
        ],
      });
    } else if (upd || ren || prev.dHash !== dHash || spike) {
      const tag = ren ? "RENAME EVENT" : addedLines.length ? "CHANGELOG BARU" : upd ? "MAP UPDATE" : "PLAYER SPIKE";
      const changelogText = addedLines.length
        ? addedLines.slice(0, 8).map((l) => (l.startsWith("•") ? l : `• ${l}`)).join("\n")
        : (bullets.length ? bullets.slice(0, 5).join("\n") : cut(stripHtml(rawDesc), 340));

      events.push({
        sid: sha1(`evade:upd:${g.updated}:${g.name}:${dHash}`, 10),
        cat: "evade",
        tag,
        bigImg: true,
        prio: 5.4,
        ping: CFG.pings.evade,
        src: "Evade  ·  Hexagon Dev",
        title: ren ? `Evade Ganti Judul: ${g.name}` : addedLines.length ? `Update Changelog Evade (${addedLines.length} baris baru)` : `${g.name} Diperbarui`,
        summary: changelogText,
        metaPill: `🟢 ${(g.playing || 0).toLocaleString("en-US")} aktif`,
        actionLabel: "Main Evade",
        extraLinks: [
          ["🎟️ Gamepass", `${CFG.evade.url}#!/store`],
          ["📖 Evade Wiki", CFG.evade.wikiUrl],
        ],
        url: CFG.evade.url,
        image: gameBanner || gameIcon,
        iconUrl: gameIcon,
        ts: validIso(g.updated),
        color: CFG.colors.evade,
        fields: [
          { name: "Pemain Aktif", value: `\`${(g.playing || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Visits", value: `\`${(g.visits || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Favorit", value: `\`${(g.favoritedCount || 0).toLocaleString("en-US")}\``, inline: true },
        ],
      });
    }
  } else {
    markHealth(state, report, "evade-game", "Evade Experience", "evade", false, 0, "Gagal fetch games API");
  }

  // 2. Evade Gamepasses (Baru, On/Off Sale, Harga Berubah, Deskripsi Berubah)
  if (gpRes.status === "fulfilled" && gpRes.value.ok) {
    const gpJson = await gpRes.value.json().catch(() => ({}));
    const passes = Array.isArray(gpJson?.gamePasses) ? gpJson.gamePasses : (Array.isArray(gpJson?.data) ? gpJson.data : []);
    markHealth(state, report, "evade-passes", "Evade Gamepasses", "evade", true, passes.length);

    const passEvents = [];
    for (const p of passes) {
      const id = String(p.id);
      const name = String(p.displayName || p.name || `Gamepass #${id}`).trim();
      const desc = cut(stripHtml(p.displayDescription || p.description || ""), 320);
      const forSale = Boolean(p.isForSale);
      const price = forSale ? (p.price ?? 0) : null;
      const dHash = sha1(`${name}|${desc}`, 10);
      const prev = state.evade.passes[id];
      state.evade.passes[id] = { name, price, sale: forSale, dHash };

      const isLimited = /limited|jan\.|feb\.|mar\.|apr\.|may|jun\.|jul\.|aug\.|sep\.|oct\.|nov\.|dec\.|event|winter|halloween|summer/i.test(`${name} ${desc}`);
      const gpUrl = `https://www.roblox.com/game-pass/${id}`;

      if (!prev) {
        passEvents.push({
          isSample: evInit,
          passId: id,
          sid: sha1(`evade:gp:${id}:new`, 10),
          cat: "evade",
          tag: isLimited ? "LIMITED PASS" : "GAMEPASS BARU",
          bigImg: false,
          prio: evInit ? 4.9 : 5.3,
          src: "Evade  ·  Gamepass",
          title: name,
          summary: desc || (forSale ? `Gamepass baru tersedia seharga ${fmtRobux(price)}.` : "Gamepass baru terdeteksi (Off Sale)."),
          metaPill: forSale ? fmtRobux(price) : "Off Sale",
          actionLabel: "Beli Gamepass",
          extraLinks: [["🎯 Halaman Evade", CFG.evade.url]],
          url: gpUrl,
          iconUrl: gameIcon,
          ts: new Date().toISOString(),
          color: isLimited ? CFG.colors.leak : CFG.colors.evadePass,
          fields: [
            { name: "Status", value: `\`${forSale ? "On Sale" : "Off Sale"}\``, inline: true },
            { name: "Harga", value: `\`${fmtRobux(price)}\``, inline: true },
            { name: "Pass ID", value: `\`${id}\``, inline: true },
          ],
        });
        continue;
      }

      const sCh = prev.sale !== forSale;
      const pCh = prev.price !== price;
      const tCh = prev.dHash !== dHash;
      if (!sCh && !pCh && !tCh) continue;

      const tag = sCh && forSale ? "PASS ON SALE" : sCh ? "PASS OFF SALE" : pCh ? "HARGA PASS" : "PASS UPDATE";
      passEvents.push({
        isSample: false,
        passId: id,
        sid: sha1(`evade:gp:${id}:${forSale}:${price}:${dHash}`, 10),
        cat: "evade",
        tag,
        bigImg: false,
        prio: 5.2,
        src: "Evade  ·  Gamepass",
        title: `${tag}: ${name}`,
        summary: desc || `${prev.sale ? "On Sale" : "Off Sale"} → ${forSale ? "On Sale" : "Off Sale"}`,
        metaPill: forSale ? fmtRobux(price) : "Off Sale",
        actionLabel: "Buka Gamepass",
        extraLinks: [["🎯 Halaman Evade", CFG.evade.url]],
        url: gpUrl,
        iconUrl: gameIcon,
        ts: new Date().toISOString(),
        color: sCh && !forSale ? CFG.colors.offSale : CFG.colors.evadePass,
        fields: [
          { name: "Status", value: sCh ? `${prev.sale ? "On Sale" : "Off Sale"} → **${forSale ? "On Sale" : "Off Sale"}**` : `\`${forSale ? "On Sale" : "Off Sale"}\``, inline: true },
          { name: "Harga", value: pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : `\`${fmtRobux(price)}\``, inline: true },
          { name: "Pass ID", value: `\`${id}\``, inline: true },
        ],
      });
    }

    // Pada firstRun ambil 2 gamepass terbaru/limited saja biar tidak banjir
    const pickedPasses = evInit
      ? passEvents.sort((a, b) => (b.tag === "LIMITED PASS" ? 1 : 0) - (a.tag === "LIMITED PASS" ? 1 : 0) || Number(b.passId) - Number(a.passId)).slice(0, 2)
      : passEvents;

    if (pickedPasses.length) {
      const gpIds = pickedPasses.map((x) => x.passId).join(",");
      const gpTh = await http(`https://thumbnails.roblox.com/v1/game-passes?gamePassIds=${gpIds}&size=150x150&format=Png`, {}, 1, CFG.enrichTimeout)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const gpImgMap = new Map((gpTh?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
      for (const pe of pickedPasses) {
        pe.image = gpImgMap.get(pe.passId) || gameIcon;
        events.push(pe);
      }
    }
  } else {
    markHealth(state, report, "evade-passes", "Evade Gamepasses", "evade", false, 0, "Gagal fetch game-passes API");
  }

  // 3. Evade Badges / Event Quests
  if (bdRes.status === "fulfilled" && bdRes.value.ok) {
    const bdJson = await bdRes.value.json().catch(() => ({}));
    const badges = Array.isArray(bdJson?.data) ? bdJson.data : [];
    markHealth(state, report, "evade-badges", "Evade Badges & Event", "evade", true, badges.length);

    const badgeEvents = [];
    for (const b of badges) {
      const id = String(b.id);
      const name = String(b.displayName || b.name || `Badge #${id}`).trim();
      const desc = cut(stripHtml(b.displayDescription || b.description || ""), 300);
      const enabled = Boolean(b.enabled);
      const dHash = sha1(`${name}|${desc}`, 10);
      const prev = state.evade.badges[id];
      state.evade.badges[id] = { name, enabled, dHash };

      const st = b.statistics || {};
      const winPct = typeof st.winRatePercentage === "number" ? `${(st.winRatePercentage * 100).toFixed(1)}%` : "—";
      const bdUrl = `https://www.roblox.com/badges/${id}`;

      if (!prev) {
        badgeEvents.push({
          badgeId: id,
          sid: sha1(`evade:bd:${id}:new`, 10),
          cat: "evade",
          tag: "EVENT BADGE",
          bigImg: false,
          prio: evInit ? 4.8 : 5.3,
          src: "Evade  ·  Badge / Quest",
          title: name,
          summary: desc || "Badge / pencapaian event baru di Evade.",
          metaPill: enabled ? "Aktif" : "Tersembunyi",
          actionLabel: "Lihat Badge",
          extraLinks: [["🎯 Halaman Evade", CFG.evade.url]],
          url: bdUrl,
          iconUrl: gameIcon,
          ts: validIso(b.created || b.updated),
          color: CFG.colors.evadeBadge,
          fields: [
            { name: "Won Ever", value: `\`${Number(st.awardedCount || 0).toLocaleString("en-US")}\``, inline: true },
            { name: "Kemarin", value: `\`${Number(st.pastDayAwardedCount || 0).toLocaleString("en-US")}\``, inline: true },
            { name: "Win Rate", value: `\`${winPct}\``, inline: true },
          ],
        });
        continue;
      }

      const enCh = !prev.enabled && enabled;
      const tCh = prev.dHash !== dHash;
      if (!enCh && !tCh) continue;
      badgeEvents.push({
        badgeId: id,
        sid: sha1(`evade:bd:${id}:${enabled}:${dHash}`, 10),
        cat: "evade",
        tag: enCh ? "BADGE AKTIF" : "BADGE UPDATE",
        bigImg: false,
        prio: 5.1,
        src: "Evade  ·  Badge / Quest",
        title: enCh ? `Badge Event Aktif: ${name}` : `Badge Update: ${name}`,
        summary: desc || "Detail badge event Evade diperbarui.",
        metaPill: enabled ? "Aktif" : "Nonaktif",
        actionLabel: "Lihat Badge",
        extraLinks: [["🎯 Halaman Evade", CFG.evade.url]],
        url: bdUrl,
        iconUrl: gameIcon,
        ts: validIso(b.updated),
        color: CFG.colors.evadeBadge,
        fields: [
          { name: "Won Ever", value: `\`${Number(st.awardedCount || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Kemarin", value: `\`${Number(st.pastDayAwardedCount || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Win Rate", value: `\`${winPct}\``, inline: true },
        ],
      });
    }

    const pickedBadges = evInit ? badgeEvents.slice(0, 1) : badgeEvents.slice(0, 5);
    if (pickedBadges.length) {
      const bdIds = pickedBadges.map((x) => x.badgeId).join(",");
      const bdTh = await http(`https://thumbnails.roblox.com/v1/badges/icons?badgeIds=${bdIds}&size=150x150&format=Png`, {}, 1, CFG.enrichTimeout)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const bdImgMap = new Map((bdTh?.data || []).map((d) => [String(d.targetId), d.imageUrl]));
      for (const be of pickedBadges) {
        be.image = bdImgMap.get(be.badgeId) || gameIcon;
        events.push(be);
      }
    }
  } else {
    markHealth(state, report, "evade-badges", "Evade Badges & Event", "evade", false, 0, "Gagal fetch badges API");
  }

  // 4. Evade Sub-Places / Event Lobbies
  if (plRes.status === "fulfilled" && plRes.value.ok) {
    const plJson = await plRes.value.json().catch(() => ({}));
    const places = Array.isArray(plJson?.data) ? plJson.data : [];
    markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", true, places.length);

    for (const pl of places) {
      const id = String(pl.id);
      const name = String(pl.name || `Place #${id}`).trim();
      const prev = state.evade.places[id];
      state.evade.places[id] = { name };
      if (!prev && !evInit && Number(id) !== pid) {
        events.push({
          sid: sha1(`evade:pl:${id}`, 10),
          cat: "evade",
          tag: "SUB-PLACE BARU",
          bigImg: false,
          prio: 5.0,
          src: "Evade  ·  Universe Place",
          title: `Sub-Place Baru: ${name}`,
          summary: cut(stripHtml(pl.description || "Place / lobby baru ditambahkan ke universe Evade."), 260),
          metaPill: `Place ${id}`,
          actionLabel: "Buka Place",
          extraLinks: [["🎯 Evade Utama", CFG.evade.url]],
          url: `https://www.roblox.com/games/${id}`,
          image: gameIcon,
          iconUrl: gameIcon,
          ts: new Date().toISOString(),
          color: CFG.colors.evade,
        });
      }
    }
  } else {
    markHealth(state, report, "evade-places", "Evade Sub-Places", "evade", false, 0, "Gagal fetch universe places");
  }

  // 5. Evade Experience Store / Dev Products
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
          sid: sha1(`evade:pr:${id}:${price}`, 10),
          cat: "evade",
          tag: !prev ? "DEV PRODUCT" : "HARGA ITEM",
          bigImg: false,
          prio: 4.7,
          src: "Evade  ·  In-Game Store",
          title: !prev ? `Item Store Baru: ${name}` : `Perubahan Harga: ${name}`,
          summary: cut(stripHtml(pr.Description || pr.description || "Item toko dalam game Evade."), 260),
          metaPill: fmtRobux(price),
          actionLabel: "Main Evade",
          url: CFG.evade.url,
          image: gameIcon,
          iconUrl: gameIcon,
          ts: new Date().toISOString(),
          color: CFG.colors.evade,
          fields: [
            { name: "Harga", value: prev && prev.price !== price ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : `\`${fmtRobux(price)}\``, inline: true },
            { name: "Product ID", value: `\`${id}\``, inline: true },
          ],
        });
      }
    }
  }

  state.evade.initialized = true;
  return events;
}

// ============================================================
// OTHER COLLECTORS (PARALEL)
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
    } catch (e) {
      markHealth(state, report, key, label, "katalog", false, 0, e.message);
      return null;
    }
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
        sid: sha1(`kat:${key}:new`, 10), cat: "katalog", tag, bigImg: special || it._src === "Official Drops",
        prio: (isFree ? 3.8 : isLimited ? 3.5 : 2.1) + 1.0,
        itemKey: key, src: it._src, title: it.name, summary: it.description || "",
        metaPill: forSale ? fmtRobux(price) : "Off Sale",
        actionLabel: "Lihat di Katalog",
        url, ts: new Date().toISOString(),
        color: isFree || isLimited ? CFG.colors.katalog : forSale ? CFG.colors.news : CFG.colors.offSale,
        _enrich: { type: "mp", item: it, prev: null, url },
      });
      continue;
    }

    const sCh = prev.status !== status, pCh = prev.price !== price, lCh = JSON.stringify(prev.restr || []) !== JSON.stringify(restr), stCh = rem != null && prev.rem != null && prev.rem !== rem;
    if (!sCh && !pCh && !lCh && !stCh) continue;
    const tag = sCh && status === "On Sale" ? "ON SALE" : sCh ? "OFF SALE" : pCh && prev.price != null && price != null ? (price < prev.price ? "HARGA TURUN" : "HARGA NAIK") : lCh ? "LIMITED UPDATE" : "STOK";
    const color = tag === "ON SALE" || tag === "HARGA TURUN" ? CFG.colors.priceDown : tag === "OFF SALE" ? CFG.colors.offSale : tag === "HARGA NAIK" ? CFG.colors.priceUp : CFG.colors.leak;
    events.push({
      sid: sha1(`kat:${key}:${status}:${price}:${rem}`, 10), cat: "katalog", tag, bigImg: sCh || lCh || tag === "HARGA TURUN",
      prio: (sCh || lCh ? 4.2 : 3.2) + 1.2,
      itemKey: key, src: it._src, title: it.name, ping: tag === "ON SALE" ? CFG.pings.onSale : "",
      summary: "", metaPill: forSale ? fmtRobux(price) : "Off Sale",
      actionLabel: "Lihat di Katalog",
      url, ts: new Date().toISOString(), color,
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
    const components = (data?.result?.status || []).filter((c) => Number(c.status_code) !== 100).map((c) => `• **${c.name}** — ${c.status}`);
    markHealth(state, report, "rbx-status", "Roblox Status", "status", true, 1);

    const prev = state.status;
    state.status = { code, label, activeIds, at: new Date().toISOString() };
    const newInc = activeIds.filter((id) => !(prev?.activeIds || []).includes(id));

    if (!firstRun && prev && prev.code === code && !newInc.length) return [];
    if (firstRun && code === 100 && !incidents.length) return [];

    const isDown = code >= 300;
    const recovered = prev && prev.code >= 300 && code === 100;
    const latestInc = incidents[0];
    const detail = latestInc?.messages?.[0]?.details || "";
    return [{
      sid: sha1(`st:${code}:${activeIds.join(",")}:${Date.now()}`, 10),
      cat: "status",
      tag: recovered ? "PULIH" : isDown ? "GANGGUAN" : code === 200 ? "MAINTENANCE" : "NORMAL",
      metaPill: label,
      actionLabel: "Cek Status",
      prio: isDown ? 6.0 : recovered ? 5.0 : 2.0,
      ping: isDown ? CFG.pings.outage : "",
      src: "Roblox Status",
      title: recovered ? "Semua sistem Roblox kembali normal" : latestInc?.name || `Status Roblox: ${label}`,
      summary: cut(stripHtml(detail || (components.length ? components.join("\n") : `Status platform: ${label}`)), 380),
      url: "https://status.roblox.com/",
      iconUrl: fav("https://status.roblox.com"),
      ts: new Date().toISOString(),
      color: recovered || code === 100 ? CFG.colors.statusOk : code >= 400 ? CFG.colors.statusDown : CFG.colors.statusWarn,
      fields: components.length
        ? [{ name: "Layanan Terdampak", value: cut(components.join("\n"), 450), inline: false }]
        : [{ name: "Status", value: `\`${label}\``, inline: true }],
    }];
  } catch (e) {
    markHealth(state, report, "rbx-status", "Roblox Status", "status", false, 0, e.message);
    return [];
  }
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
  if (!uIds.length) { markHealth(state, report, "tracked-maps", "Tracked Maps", "map", false, 0, "PlaceId gagal resolve"); return []; }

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
        metaPill: `🟢 ${(g.playing || 0).toLocaleString("en-US")} aktif`,
        actionLabel: "Buka Map",
        prio: (upd || ren ? 4.0 : 2.6) + recencyBoost(g.updated),
        src: g.creator?.name || "Tracked Map", title: g.name, summary: cut(stripHtml(g.description || ""), 300),
        url, image: th.get(g.id) || ic.get(g.id), iconUrl: ic.get(g.id) || fav(url),
        ts: validIso(g.updated), color: CFG.colors.map,
        fields: [
          { name: "Aktif", value: `\`${(g.playing || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Visits", value: `\`${(g.visits || 0).toLocaleString("en-US")}\``, inline: true },
          { name: "Favorit", value: `\`${(g.favoritedCount || 0).toLocaleString("en-US")}\``, inline: true },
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
          src: label, title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: "", actionLabel: "Buka DevForum",
          url: link, image: safeImg(t.image_url, "https://devforum.roblox.com"), iconUrl: fav(link),
          ts: iso, color: CAT[cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer"].color,
          fields: [{ name: "Stats", value: `\`👁 ${t.views ?? 0}\`  \`💬 ${t.reply_count ?? 0}\`  \`❤️ ${t.like_count ?? 0}\``, inline: false }],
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
            metaPill: x.sha.slice(0, 7),
            actionLabel: "Lihat Commit",
            prio: (/version|api|fflag|flag|deploy/i.test(msg) ? 2.9 : 1.7) + recencyBoost(iso),
            src: label, title: cut(msg, 180), summary: cut(x.commit?.message || "", 260),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/commit/${x.sha}`,
            iconUrl: x.author?.avatar_url || fav("https://github.com"), ts: iso, color: CAT[cat].color,
            fields: [{ name: "Commit", value: `[\`${x.sha.slice(0, 7)}\`](${mdUrl(x.html_url)})`, inline: true }],
            _enrich: { type: "gh", repo, sha: x.sha },
          });
        } else {
          const iso = validIso(x.published_at);
          const assets = (x.assets || []).slice(0, 3).map((a) => `• [${a.name}](${mdUrl(a.browser_download_url)}) \`${fmtBytes(a.size)}\``).join("\n");
          evs.push({
            sid: sha1(hash, 10), cat, tag: "RELEASE", bigImg: true,
            metaPill: x.tag_name,
            actionLabel: "Buka Release",
            prio: 2.7 + recencyBoost(iso),
            src: label, title: `${label} ${x.name || x.tag_name}`, summary: cut(stripHtml(x.body || ""), 360),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/releases/tag/${encodeURIComponent(x.tag_name)}`,
            iconUrl: x.author?.avatar_url || fav("https://github.com"), ts: iso, color: CAT[cat].color,
            fields: [
              { name: "Versi", value: `\`${x.tag_name}\``, inline: true },
              { name: "Tipe", value: `\`${x.prerelease ? "Pre-release" : "Stabil"}\``, inline: true },
              ...(assets ? [{ name: "Download", value: assets, inline: false }] : []),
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
        sid: sha1(`${key}:${d.clientVersionUpload}`, 10), cat: "engine", tag: "CLIENT BUILD", bigImg: false,
        metaPill: d.version,
        actionLabel: "Release Notes",
        prio: 4.1, src: "Roblox CDN", title: `${label} — ${d.version}`,
        summary: prev ? `Diperbarui dari \`${prev.ver}\` ke \`${d.version}\`.` : `Build aktif saat ini: \`${d.version}\`.`,
        url: "https://devforum.roblox.com/c/updates/release-notes/62",
        iconUrl: fav("https://www.roblox.com"), ts: new Date().toISOString(), color: CFG.colors.engine,
        fields: [
          { name: "Upload GUID", value: `\`${d.clientVersionUpload}\``, inline: false },
          { name: "Bootstrapper", value: `\`${d.bootstrapperVersion || "—"}\``, inline: true },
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
        const isEvadeFeed = cat === "evade";
        const cls = isEvadeFeed
          ? { cat: "evade", tag: key === "evade-wiki" ? "WIKI" : "EVADE NEWS", prio: 3.4 }
          : classify(`${e.title} ${e.summary}`, cat);
        evs.push({
          sid: sha1(hash, 10), cat: cls.cat, tag: cls.tag, bigImg: true,
          actionLabel: isEvadeFeed ? "Baca Info Evade" : "Baca Sumber",
          prio: cls.prio + recencyBoost(e.pubDate) + (e.image ? 0.3 : 0) + (key === "gn-newsroom" || key === "rss-blog" ? 0.7 : 0),
          src: e.source || label, title: e.title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: e.summary && e.summary.toLowerCase() !== e.title.toLowerCase() ? e.summary : "",
          url: e.link, image: e.image, iconUrl: fav(e.sourceUrl || e.link), ts: e.pubDate, color: CAT[cls.cat].color,
          fields: [],
          _enrich: { type: "rss", url: e.link },
        });
        n++;
      }
      return evs;
    } catch (e) { markHealth(state, report, key, label, cat, false, 0, e.message); return []; }
  });
  return results.flat().filter(Boolean);
}

// ============================================================
// ENRICHMENT & TRANSLATION (PARALEL)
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
      const desc = cut(stripHtml(d?.Description || item.description || ""), 260);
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

      ev.src = `${creator}${ver ? " ✓" : ""} · ${aType}`;
      ev.itemTypeLabel = aType;
      ev.metaPill = forSale ? fmtRobux(price) : "Off Sale";
      ev.iconUrl = fav("https://www.roblox.com");
      ev.image = th.get(ev.itemKey);
      if (cId) ev.creatorUrl = cType === "Group" ? `https://www.roblox.com/groups/${cId}` : `https://www.roblox.com/users/${cId}/profile`;
      ev.creatorName = creator;
      ev.fields = [
        { name: "Status", value: prev && sCh ? `${prev.status} → **${status}**` : `\`${status}\``, inline: true },
        { name: "Harga", value: prev && pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : `\`${fmtRobux(price)}\``, inline: true },
        ...(rem != null ? [{ name: "Sisa Stok", value: `\`${rem.toLocaleString("en-US")}\``, inline: true }] : []),
        ...(resale ? [{ name: "Resale", value: `\`${fmtRobux(resale)}\``, inline: true }] : []),
        ...(d?.Sales != null ? [{ name: "Terjual", value: `\`${Number(d.Sales).toLocaleString("en-US")}\``, inline: true }] : []),
        ...(typeof item.favoriteCount === "number" ? [{ name: "Favorit", value: `\`${item.favoriteCount.toLocaleString("en-US")}\``, inline: true }] : []),
      ];
    });
  }

  await pMap(events.filter((e) => e._enrich?.type === "df").slice(0, CFG.limits.dfEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://devforum.roblox.com/t/${ev._enrich.id}.json`, {}, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const post = d?.post_stream?.posts?.[0];
    if (!post) return;
    const ex = cut(stripHtml(post.cooked || ""), 360);
    if (ex) ev.summary = ex;
    if (post.avatar_template) ev.iconUrl = safeImg(post.avatar_template.replace("{size}", "128"), "https://devforum.roblox.com");
    if (!ev.image) {
      for (const m of String(post.cooked || "").matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
        if (/class=["'][^"']*(emoji|avatar)/i.test(m[0])) continue;
        const img = safeImg(m[1], "https://devforum.roblox.com");
        if (img) { ev.image = img; break; }
      }
    }
    if (Array.isArray(d?.tags) && d.tags.length) ev.fields.push({ name: "Tags", value: d.tags.slice(0, 4).map((t) => pill(`#${t}`, 22)).join(" "), inline: false });
  });

  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };
  await pMap(events.filter((e) => e._enrich?.type === "gh").slice(0, CFG.limits.ghEnrich), CFG.pool.enrich, async (ev) => {
    const r = await http(`https://api.github.com/repos/${ev._enrich.repo}/commits/${ev._enrich.sha}`, { headers: ghHeaders }, 1, CFG.enrichTimeout);
    if (!r.ok) return;
    const d = await r.json();
    const files = d.files || [];
    if (d.stats) ev.fields.push({ name: "Perubahan", value: `\`${files.length} file\` · \`+${d.stats.additions}\` / \`-${d.stats.deletions}\``, inline: true });
    if (files.length) ev.fields.push({ name: "File", value: files.slice(0, 3).map((f) => `• \`${cut(f.filename, 50)}\``).join("\n"), inline: false });
  });

  const rssNeedsOg = events.filter((e) => e._enrich?.type === "rss" && e._enrich.url && (!e.image || e.summary.length < 60) && !/news\.google\.com|roblox\.com|github\.com/i.test(e._enrich.url)).slice(0, CFG.limits.ogEnrich);
  await pMap(rssNeedsOg, CFG.pool.enrich, async (ev) => {
    const r = await fetch(ev._enrich.url, { redirect: "follow", headers: { "User-Agent": CFG.ua, Accept: "text/html" }, signal: AbortSignal.timeout(CFG.enrichTimeout) });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) return;
    const html = (await r.text()).slice(0, 60000);
    const getMeta = (k, a = "property") => decodeEnt(html.match(new RegExp(`<meta[^>]*${a}=["']${k}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] || html.match(new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${a}=["']${k}["']`, "i"))?.[1] || "");
    if (!ev.image) ev.image = safeImg(getMeta("og:image") || getMeta("twitter:image", "name"), r.url || ev._enrich.url);
    if (ev.summary.length < 60) { const d = cut(stripHtml(getMeta("og:description") || getMeta("description", "name")), 320); if (d) ev.summary = d; }
  });

  await pMap(events, CFG.pool.translate, async (ev) => {
    const [tId, sId] = await Promise.all([
      trId(ev.title),
      ev.summary.length >= 12 ? trId(cut(ev.summary, 380)) : Promise.resolve(""),
    ]);
    ev.titleId = tId || ev.title;
    ev.summaryId = sId || ev.summary;
  });
}

// ============================================================
// EMBED BUILDERS (MINIMALIST DARK + IN-EMBED FAKE BUTTONS)
// ============================================================
function toEmbed(ev) {
  const meta = CAT[ev.cat] || CAT.news;
  const title = ev.titleId || ev.title;
  const rawSummary = ev.summaryId || ev.summary;
  const summary = rawSummary && rawSummary.toLowerCase() !== title.toLowerCase() ? rawSummary : "";
  const translated = ev.titleId && ev.titleId.toLowerCase() !== ev.title.toLowerCase();

  const tagDistinct = ev.tag && ev.tag.toLowerCase() !== meta.label.toLowerCase();
  const secondPill = tagDistinct
    ? ev.tag
    : (ev.itemTypeLabel || cut(String(ev.src || "").split("•")[0].trim(), 20));
  const thirdPill = ev.metaPill
    || (ageHours(ev.ts) <= 1 ? "Baru" : translated ? "EN→ID" : "");

  const topBar = pillRow([
    pill(`${meta.icon} ${meta.label}`, 20),
    secondPill && secondPill.toLowerCase() !== meta.label.toLowerCase() ? pill(secondPill, 22) : "",
    thirdPill && thirdPill.toLowerCase() !== secondPill.toLowerCase() ? pill(thirdPill, 22) : "",
  ]);

  const descParts = [topBar];
  if (summary) descParts.push(summary);
  if (translated) descParts.push(`-# EN: ${cut(ev.title, 180)}`);

  const actionPills = [];
  if (ev.url) actionPills.push(linkPill(`↗ ${ev.actionLabel || "Buka"}`, ev.url, 26));
  if (Array.isArray(ev.extraLinks)) {
    for (const [lbl, u] of ev.extraLinks.slice(0, 2)) actionPills.push(linkPill(lbl, u, 24));
  } else {
    if (ev.creatorUrl && ev.creatorName) actionPills.push(linkPill(`👤 ${ev.creatorName}`, ev.creatorUrl, 22));
    if (meta.url && normUrl(meta.url) !== normUrl(ev.url || "")) {
      actionPills.push(linkPill(`${meta.icon} ${meta.linkLabel}`, meta.url, 24));
    }
  }
  if (actionPills.length) descParts.push(pillRow(actionPills));

  const useThumb = ev.image && ((ev.cat === "katalog" && !ev.bigImg) || (ev.cat === "evade" && !ev.bigImg));
  const imgObj = ev.image ? (useThumb ? { thumbnail: { url: ev.image } } : { image: { url: ev.image } }) : {};

  return cleanEmbed({
    author: {
      name: ev.src || meta.label,
      url: ev.url,
      icon_url: ev.iconUrl,
    },
    title,
    url: ev.url,
    color: ev.color ?? meta.color,
    description: descParts.filter(Boolean).join("\n\n"),
    ...imgObj,
    fields: ev.fields || [],
    footer: { text: `Roblox Intel v${CFG.ver}  ·  ${meta.label}` },
    timestamp: ev.ts,
  });
}

function buildCategoryPills(report) {
  const pills = Object.entries(CAT).map(([k, v]) => {
    const list = report.sources.filter((s) => s.cat === k);
    if (!list.length) return "";
    return pill(`${v.icon} ${v.label} ${list.filter((s) => s.ok).length}/${list.length}`, 22);
  }).filter(Boolean);
  const rows = [];
  if (pills.length) rows.push(pills.slice(0, 4).join(" "));
  if (pills.length > 4) rows.push(pills.slice(4).join(" "));
  return rows.join("\n");
}

function buildHeartbeatEmbed(report, state) {
  const ok = report.sources.filter((s) => s.ok).length;
  const cached = report.sources.filter((s) => s.cached).length;
  const failed = report.sources.filter((s) => !s.ok);
  const evPlaying = state.evade?.game?.playing;

  const topBar = pillRow([
    pill("⚪ Standby", 18),
    pill(`📡 ${ok}/${report.sources.length} Online`, 22),
    evPlaying ? pill(`🎯 Evade ${Number(evPlaying).toLocaleString("en-US")}`, 22) : (cached > 0 ? pill(`⚡ ${cached} Cache`, 18) : pill(`🔁 #${state.meta.runCount}`, 14)),
  ]);

  const actionBar = pillRow([
    linkPill("🎯 Main Evade", CFG.evade.url),
    linkPill("↗ Status Roblox", "https://status.roblox.com/"),
    linkPill("🛒 Katalog", "https://www.roblox.com/catalog"),
  ]);

  const parts = [
    topBar,
    `Semua sumber **Evade** & **Roblox** sudah dicek pada run **#${state.meta.runCount}**, belum ada info update baru yang perlu dikirim.`,
    buildCategoryPills(report),
    `-# Cek berikutnya <t:${nextCronUnix()}:R>  ·  Otomatis tiap 10 menit${failed.length ? `\n-# ⚠️ ${failed.length} gagal sementara: ${cut(failed.map((f) => f.label).join(", "), 90)}` : ""}`,
    actionBar,
  ];

  return cleanEmbed({
    author: { name: "Roblox Intel  ·  Heartbeat", icon_url: fav("https://www.roblox.com") },
    title: "Tidak ada info update baru",
    color: failed.length >= 5 ? CFG.colors.statusWarn : CFG.colors.heartbeat,
    description: parts.filter(Boolean).join("\n\n"),
    footer: { text: `Roblox Intel v${CFG.ver}  ·  Standby` },
    timestamp: new Date().toISOString(),
  });
}

function pickEvents(all, firstRun) {
  if (!firstRun) return all.sort((a, b) => b.prio - a.prio).slice(0, CFG.normalRun.maxMsgs);
  const out = [];
  for (const [cat, q] of Object.entries(CFG.firstRun.quota)) {
    out.push(...all.filter((e) => e.cat === cat).sort((a, b) => b.prio - a.prio).slice(0, q));
  }
  return out.sort((a, b) => b.prio - a.prio).slice(0, CFG.firstRun.maxMsgs);
}

// ============================================================
// MAIN
// ============================================================
async function main() {
  const t0 = Date.now();
  const state = loadState();
  const firstRun = FORCE_FIRST_RUN || !state.meta.initialized;
  const report = { sources: [] };
  console.log(`=== Roblox Intel v${CFG.ver} | ${firstRun ? "FIRST_RUN" : "NORMAL"} | mode=${USE_BOT ? "BOT" : "WEBHOOK"} ===`);

  const res = await Promise.allSettled([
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
        sid: e.sid, cat: e.cat, tag: e.tag, title: e.title, titleId: e.titleId || e.title,
        url: e.url || null, src: e.src || CAT[e.cat].label, ts: e.ts,
      })),
      report,
      state
    );
  }

  let sent = 0;
  if (firstRun) {
    const ok = report.sources.filter((s) => s.ok).length;
    const fails = report.sources.filter((s) => !s.ok).map((s) => `• ${s.label} (\`${cut(s.error, 40)}\`)`).join("\n");
    const topBar = pillRow([
      pill("🟢 Online", 16),
      pill(`📡 ${ok}/${report.sources.length} Sumber`, 20),
      pill("🎯 Evade Active", 18),
    ]);
    const actionBar = pillRow([
      linkPill("🎯 Main Evade", CFG.evade.url),
      linkPill("↗ Status Roblox", "https://status.roblox.com/"),
      linkPill("🛒 Katalog", "https://www.roblox.com/catalog"),
    ]);

    await sendDiscord("default", {
      embeds: [cleanEmbed({
        author: { name: `Roblox Intel v${CFG.ver}  ·  Aktif`, icon_url: fav("https://www.roblox.com") },
        title: `${ok}/${report.sources.length} sumber online — Evade Deep Tracker aktif`,
        color: CFG.colors.base,
        description: [
          topBar,
          buildCategoryPills(report),
          `-# Cek otomatis tiap 10 menit · Run berikutnya <t:${nextCronUnix()}:R>${fails ? `\n\n**Gagal sementara:**\n${cut(fails, 500)}` : ""}`,
          actionBar,
        ].join("\n\n"),
        footer: { text: `${chosen.length} sampel dikirim dari ${all.length} temuan awal` },
        timestamp: new Date().toISOString(),
      })],
    }).catch((e) => console.error(e.message));
    sent++;
  }

  for (const ev of chosen) {
    try {
      await sendDiscord(ev.cat, {
        ...(ev.ping ? { content: ev.ping, allowed_mentions: { parse: ["roles"] } } : {}),
        embeds: [toEmbed(ev)],
      });
      sent++;
    } catch (e) { console.error(`Send fail [${ev.cat}]:`, e.message); }
  }

  if (!firstRun && chosen.length === 0 && CFG.heartbeat.enabled) {
    const lastHb = state.meta.lastHeartbeatAt ? new Date(state.meta.lastHeartbeatAt).getTime() : 0;
    const due = CFG.heartbeat.cooldownMins <= 0 || (Date.now() - lastHb) >= CFG.heartbeat.cooldownMins * 60000;
    if (due) {
      try {
        await sendDiscord("default", { embeds: [buildHeartbeatEmbed(report, state)] });
        state.meta.lastHeartbeatAt = new Date().toISOString();
        sent++;
      } catch (e) { console.error("Heartbeat send fail:", e.message); }
    }
  }

  const alerts = report.sources.filter((s) => !s.ok && s.health.fails === CFG.normalRun.alertFails);
  if (alerts.length && !firstRun) {
    await sendDiscord("default", {
      embeds: [cleanEmbed({
        author: { name: "Roblox Intel  ·  Monitoring" },
        title: `${alerts.length} sumber bermasalah`,
        color: CFG.colors.alert,
        description: [
          pillRow([pill("⚠️ Alert", 16), pill(`${alerts.length} Gagal`, 16)]),
          alerts.map((a) => `• **${a.label}** (${a.health.fails}x): \`${cut(a.error, 70)}\``).join("\n"),
        ].join("\n\n"),
        timestamp: new Date().toISOString(),
      })],
    }).catch(() => {});
  }

  state.meta.totalSent = (state.meta.totalSent || 0) + sent;
  if (!DRY_RUN) saveState(state);
  console.log(`Done ${((Date.now() - t0) / 1000).toFixed(1)}s | src=${report.sources.length} | ok=${report.sources.filter((s) => s.ok).length} | found=${all.length} | sent=${sent} | tr=${trUsed}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
