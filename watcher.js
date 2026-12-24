// watcher.js - Roblox Intel v5.0 (Node 20+, Zero Dependencies)
// Uses Discord Bot REST API (native buttons + select menu), falls back to webhook if no bot token.
"use strict";

const fs = require("node:fs");
const crypto = require("node:crypto");

const ARGS = new Set(process.argv.slice(2));
const DRY_RUN = ARGS.has("--dry-run") || process.env.DRY_RUN === "true";
const FORCE_FIRST_RUN = ARGS.has("--first-run") || process.env.FORCE_FIRST_RUN === "true";

// ============================================================
// ENV & ROUTING (Tanpa override username/avatar!)
// ============================================================
const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const GH_TOKEN = (process.env.GITHUB_TOKEN || "").trim();
const DEFAULT_CH = (process.env.DISCORD_CHANNEL_ID || "").trim();
const DEFAULT_WH = (process.env.DISCORD_WEBHOOK_URL || "").trim();

const CHANNELS = {
  default: DEFAULT_CH,
  katalog: (process.env.CHANNEL_KATALOG || "").trim(),
  developer: (process.env.CHANNEL_DEVELOPER || "").trim(),
  map: (process.env.CHANNEL_MAP || "").trim(),
  leak: (process.env.CHANNEL_LEAK || "").trim(),
  engine: (process.env.CHANNEL_ENGINE || "").trim(),
  news: (process.env.CHANNEL_NEWS || "").trim(),
};

const WEBHOOKS = {
  default: DEFAULT_WH,
  katalog: (process.env.WEBHOOK_KATALOG || process.env.WEBHOOK_MARKETPLACE || "").trim(),
  developer: (process.env.WEBHOOK_DEVELOPER || "").trim(),
  map: (process.env.WEBHOOK_MAP || "").trim(),
  leak: (process.env.WEBHOOK_LEAKS || "").trim(),
  engine: (process.env.WEBHOOK_ENGINE || process.env.WEBHOOK_TECH || "").trim(),
  news: (process.env.WEBHOOK_NEWS || "").trim(),
};

const USE_BOT = Boolean(BOT_TOKEN && DEFAULT_CH);
if (!DRY_RUN && !USE_BOT && !DEFAULT_WH) {
  console.error("ERROR: Isi DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID (atau DISCORD_WEBHOOK_URL).");
  process.exit(1);
}

// ============================================================
// CONFIG (100% ROBLOX)
// ============================================================
const CFG = {
  ver: "5.0",
  stateFile: "seen.json",
  feedFile: "feed.json",
  ua: "Mozilla/5.0 (compatible; RobloxIntel/5.0; +https://github.com/AkioHub/Roblox-Update)",
  timeout: 11000,
  enrichTimeout: 6500,
  cronMins: [17, 47],
  translate: { enabled: true, maxCalls: 26, delayMs: 120 },
  firstRun: { maxMsgs: 12, quota: { katalog: 3, developer: 2, map: 2, leak: 2, engine: 2, news: 1 } },
  normalRun: { maxMsgs: 15, simThreshold: 0.72, alertFails: 3 },
  limits: { items: 1000, posts: 2000, titles: 350, feed: 160, mpEnrich: 10, dfEnrich: 6, ogEnrich: 8 },
  colors: {
    base: 0x18181b, katalog: 0x22c55e, offSale: 0xef4444, priceDown: 0x10b981,
    priceUp: 0xf97316, developer: 0x3b82f6, map: 0x06b6d4, leak: 0xf59e0b,
    engine: 0x71717a, news: 0xe4e4e7, alert: 0xdc2626,
  },
  pings: { leak: "", onSale: "" },

  // Watchlist opsional (isi angka ID jika ingin pantau ketat)
  trackedAssetIds: [], // contoh: [1028606, 1365767]
  trackedPlaceIds: [], // contoh: [9872472334, 2753915549]
  onlyNotifyNewIfSpecial: false,
  mapSpikePct: 50,
  mapSpikeMin: 300,

  catalogFeeds: [
    ["cat-recent", "Catalog Terbaru", "https://catalog.roblox.com/v1/search/items/details?Category=1&SortType=3&Limit=30&IncludeNotForSale=true"],
    ["cat-limited", "Collectibles / Limited", "https://catalog.roblox.com/v1/search/items/details?Category=2&SortType=3&Limit=10&IncludeNotForSale=true"],
    ["cat-ugc", "Accessories / UGC", "https://catalog.roblox.com/v1/search/items/details?Category=11&SortType=3&Limit=15&IncludeNotForSale=true"],
    ["cat-free", "Item Gratis (0 R$)", "https://catalog.roblox.com/v1/search/items/details?Category=1&MaxPrice=0&SortType=3&Limit=10&IncludeNotForSale=false"],
    ["cat-official", "Official Roblox Drops", "https://catalog.roblox.com/v1/search/items/details?Category=1&CreatorName=Roblox&SortType=3&Limit=10&IncludeNotForSale=true"],
    ["cat-clothing", "Clothing Terbaru", "https://catalog.roblox.com/v1/search/items/details?Category=3&SortType=3&Limit=10&IncludeNotForSale=true"],
  ],
  devforumFeeds: [
    ["df-updates", "DevForum Updates", "https://devforum.roblox.com/c/updates/45.json", false],
    ["df-announce", "DevForum Announcements", "https://devforum.roblox.com/c/updates/announcements/36.json", false],
    ["df-release", "DevForum Release Notes", "https://devforum.roblox.com/c/updates/release-notes/62.json", false],
    ["df-latest", "DevForum Latest", "https://devforum.roblox.com/latest.json", true],
    ["df-top", "DevForum Top Daily", "https://devforum.roblox.com/top/daily.json", true],
  ],
  devKeywords: ["update","release","beta","announce","marketplace","ugc","avatar","limited","studio","engine","api","security","policy","price","robux","event","creator","luau","fflag"],
  githubRepos: [
    ["gh-tracker", "Roblox Client Tracker", "engine", "MaximumADHD/Roblox-Client-Tracker", "commits", 8],
    ["gh-docs", "Roblox Creator Docs", "developer", "Roblox/creator-docs", "commits", 6],
    ["gh-luau", "Luau Releases", "developer", "luau-lang/luau", "releases", 3],
    ["gh-rojo", "Rojo Releases", "developer", "rojo-rbx/rojo", "releases", 2],
  ],
  clientVersions: [
    ["cv-winplayer", "Roblox Player (Windows)", "https://clientsettingscdn.roblox.com/v2/client-version/WindowsPlayer"],
    ["cv-winstudio", "Roblox Studio (Windows)", "https://clientsettingscdn.roblox.com/v2/client-version/WindowsStudio64"],
  ],
  rssFeeds: [
    ["rss-blog", "Official Roblox Blog", "news", true, "https://blog.roblox.com/feed/"],
    ["bing-leak", "Bing • Roblox Leaks & UGC", "leak", true, "https://www.bing.com/news/search?q=Roblox+(leak+OR+upcoming+OR+limited+OR+UGC+OR+datamine)&format=rss"],
    ["bing-map", "Bing • Map Updates & Codes", "map", true, "https://www.bing.com/news/search?q=Roblox+(game+update+OR+patch+notes+OR+event+OR+codes)&format=rss"],
    ["bing-news", "Bing • Roblox News", "news", true, "https://www.bing.com/news/search?q=Roblox+(announcement+OR+release+OR+creator+OR+update)&format=rss"],
    ["gn-leak-en", "GNews • Roblox Leaks (EN)", "leak", true, "https://news.google.com/rss/search?q=roblox+(leak+OR+leaks+OR+upcoming+OR+limited+OR+%22free+ugc%22+OR+datamine)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-leak-id", "GNews • Bocoran Roblox (ID)", "leak", true, "https://news.google.com/rss/search?q=roblox+(bocoran+OR+leak+OR+gratis+OR+limited+OR+event)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-map-en", "GNews • Map & Codes (EN)", "map", true, "https://news.google.com/rss/search?q=roblox+(%22patch+notes%22+OR+%22new+update%22+OR+%22redeem+codes%22+OR+event)&hl=en-US&gl=US&ceid=US:en"],
    ["gn-map-id", "GNews • Update Map & Kode (ID)", "map", true, "https://news.google.com/rss/search?q=roblox+(kode+OR+redeem+OR+%22update+baru%22+OR+map+OR+server)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-news-id", "GNews • Berita Roblox (ID)", "news", true, "https://news.google.com/rss/search?q=roblox+(berita+OR+update+OR+robux+OR+fitur+OR+pemain)&hl=id&gl=ID&ceid=ID:id"],
    ["gn-dev-en", "GNews • Creator & Economy (EN)", "developer", true, "https://news.google.com/rss/search?q=roblox+(studio+OR+creator+OR+marketplace+OR+developer+OR+policy)&hl=en-US&gl=US&ceid=US:en"],
    // Slot custom (YouTube leaker RSS / Blog): ubah false -> true
    ["custom-1", "Custom Roblox Feed", "leak", false, "https://www.youtube.com/feeds/videos.xml?channel_id=UC_REPLACE_ME"],
  ],
};

const CAT = {
  katalog: { label: "Katalog", icon: "🛒", color: CFG.colors.katalog },
  developer: { label: "Developer", icon: "👨‍💻", color: CFG.colors.developer },
  map: { label: "Map", icon: "🗺️", color: CFG.colors.map },
  leak: { label: "Leak", icon: "🚨", color: CFG.colors.leak },
  engine: { label: "Engine", icon: "🧪", color: CFG.colors.engine },
  news: { label: "News", icon: "📰", color: CFG.colors.news },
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
// HELPERS
// ============================================================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s, n = 16) => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, n);
const cut = (s, n) => ((s = String(s ?? "").trim()).length <= n ? s : s.slice(0, Math.max(0, n - 1)).trimEnd() + "…");
const safeUrl = (u) => (/^https?:\/\/\S+$/i.test(String(u || "").trim()) ? String(u).trim() : undefined);
const fmtRobux = (v) => (v == null ? "—" : v === 0 ? "GRATIS (0 R$)" : `${Number(v).toLocaleString("en-US")} R$`);
const fmtBytes = (b) => (!b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
const validIso = (d) => { const x = new Date(d || Date.now()); return Number.isNaN(x.getTime()) ? new Date().toISOString() : x.toISOString(); };
const tsRel = (d) => { const x = new Date(d || Date.now()); return Number.isNaN(x.getTime()) ? "—" : `<t:${Math.floor(x.getTime() / 1000)}:R>`; };
const fav = (u) => { try { return `https://www.google.com/s2/favicons?sz=128&domain=${encodeURIComponent(new URL(u).hostname)}`; } catch { return undefined; } };

function decodeEnt(s) {
  const map = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" ", ndash:"–", mdash:"—", hellip:"…", lsquo:"‘", rsquo:"’", ldquo:"“", rdquo:"”" };
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, k) => map[k.toLowerCase()] ?? m);
}

const stripHtml = (s) => decodeEnt(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6])>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

function safeImg(raw, base) {
  let s = decodeEnt(raw).trim();
  if (!s || /^data:/i.test(s)) return undefined;
  if (s.startsWith("//")) s = "https:" + s;
  if (base && !/^https?:\/\//i.test(s)) { try { s = new URL(s, base).toString(); } catch { return undefined; } }
  if (!/^https?:\/\/\S+$/i.test(s) || /\.svg(\?|$)/i.test(s) || /\/(emoji|letter_avatar|transparent|spacer|pixel)\b/i.test(s)) return undefined;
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
  return Math.floor((cands.sort((a, b) => a - b)[0] || Date.now() + 1800000) / 1000);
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

const STOP = new Set(["the","and","for","with","that","from","this","your","new","how","are","will","have","dan","yang","ini","itu","untuk","dari","dengan","pada","bisa","akan","ada"]);
const tokenize = (t) => String(t || "").toLowerCase().replace(/\s+[-|–—]\s+[^-|–—]+$/, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w));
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
// TRANSLATION
// ============================================================
let trUsed = 0;
function isIndo(text) {
  const s = ` ${String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ")} `;
  const keys = [" yang "," dan "," ini "," untuk "," dari "," dengan "," pada "," bisa "," akan "," terbaru "," gratis "," kode "," pemain "," bocoran "," fitur "," harga "," baru "," tidak "," sudah "];
  let n = 0;
  for (const k of keys) if (s.includes(k)) n++;
  return n >= 2 || (s.trim().split(/\s+/).length <= 6 && n >= 1);
}

async function trId(text) {
  const q = String(text || "").replace(/\s+/g, " ").trim();
  if (!CFG.translate.enabled || q.length < 4 || isIndo(q) || trUsed >= CFG.translate.maxCalls) return "";
  trUsed++;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=id&dt=t&q=${encodeURIComponent(cut(q, 420))}`;
    const res = await fetch(url, { headers: { "User-Agent": CFG.ua }, signal: AbortSignal.timeout(5500) });
    if (!res.ok) return "";
    const json = await res.json();
    const out = Array.isArray(json?.[0]) ? json[0].map((c) => c?.[0] || "").join("").trim() : "";
    await sleep(CFG.translate.delayMs);
    return out && out.toLowerCase() !== cut(q, 420).toLowerCase() ? out : "";
  } catch { return ""; }
}

// ============================================================
// STATE & FEED ARCHIVE
// ============================================================
function loadState() {
  const base = { meta: { initialized: false, version: 5, runCount: 0, totalSent: 0, lastRunAt: null }, health: {}, items: {}, maps: {}, p2u: {}, cv: {}, posts: [], recentTitles: [] };
  try {
    if (!fs.existsSync(CFG.stateFile)) return base;
    const raw = JSON.parse(fs.readFileSync(CFG.stateFile, "utf8"));
    return {
      ...base, ...raw,
      meta: { ...base.meta, ...(raw.meta || {}), initialized: Boolean(raw.meta?.initialized ?? raw.initialized), version: 5 },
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
  const entries = Object.entries(state.items);
  if (entries.length > CFG.limits.items) {
    entries.sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    state.items = Object.fromEntries(entries.slice(-CFG.limits.items));
  }
  fs.writeFileSync(CFG.stateFile, JSON.stringify(state));
}

function saveFeed(newItems, report, state) {
  let prev = [];
  try { if (fs.existsSync(CFG.feedFile)) prev = JSON.parse(fs.readFileSync(CFG.feedFile, "utf8"))?.items || []; } catch {}
  const map = new Map();
  for (const x of [...prev, ...newItems]) if (x?.sid) map.set(x.sid, x);
  const items = [...map.values()].sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0)).slice(0, CFG.limits.feed);
  const byCat = { katalog: 0, developer: 0, map: 0, leak: 0, engine: 0, news: 0 };
  for (const it of items) if (byCat[it.cat] != null) byCat[it.cat]++;
  const payload = {
    ver: 5,
    updatedAt: new Date().toISOString(),
    nextRunUnix: nextCronUnix(),
    runCount: state.meta.runCount,
    stats: { total: items.length, ok: report.sources.filter((s) => s.ok).length, all: report.sources.length, byCat },
    sources: report.sources.map((s) => ({ k: s.key, l: s.label, c: s.cat, ok: s.ok, n: s.count, e: s.error || null })),
    items,
  };
  fs.writeFileSync(CFG.feedFile, JSON.stringify(payload));
}

function markHealth(state, report, key, label, cat, ok, count, err) {
  const prev = state.health[key] || { fails: 0 };
  const h = { ok, count, fails: ok ? 0 : prev.fails + 1, at: new Date().toISOString() };
  state.health[key] = h;
  report.sources.push({ key, label, cat, ok, count, error: err || null, health: h });
}

// ============================================================
// HTTP + DISCORD SENDER (BOT API + NATIVE COMPONENTS)
// ============================================================
async function http(url, opts = {}, retries = 2, ms = CFG.timeout) {
  const headers = { "User-Agent": CFG.ua, ...(opts.headers || {}) };
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { ...opts, headers, signal: AbortSignal.timeout(ms) });
      if ((r.status === 429 || r.status >= 500) && i < retries) {
        const ra = Number(r.headers.get("retry-after")) || 0;
        await sleep(ra > 0 ? Math.min(ra * 1000, 9000) : 1300 * (2 ** i));
        continue;
      }
      return r;
    } catch (e) { if (i >= retries) throw e; await sleep(1000 * (2 ** i)); }
  }
}

function buildComponents(sid, cat, url, lang = "id") {
  const row1 = [
    { type: 2, style: 1, label: lang === "id" ? "EN" : "ID", emoji: { name: lang === "id" ? "🇺🇸" : "🇮🇩" }, custom_id: `t:${lang === "id" ? "en" : "id"}:${sid}` },
    { type: 2, style: 2, emoji: { name: "◀" }, custom_id: `pg:${cat}:0:${lang}`, disabled: true },
    { type: 2, style: 2, emoji: { name: "▶" }, custom_id: `pg:${cat}:1:${lang}` },
    { type: 2, style: 2, label: "Sumber", emoji: { name: "📊" }, custom_id: "src" },
  ];
  if (safeUrl(url)) row1.push({ type: 2, style: 5, label: "Buka", emoji: { name: "↗" }, url: safeUrl(url) });

  const row2 = [{
    type: 3,
    custom_id: `flt:${lang}`,
    placeholder: "Filter update terbaru (Katalog, Dev, Map, Leak...)",
    options: [
      { label: "Semua Update Terbaru", value: "all", emoji: { name: "⚡" }, description: "Tampilkan gabungan semua sumber" },
      { label: "Katalog & Limited", value: "katalog", emoji: { name: "🛒" }, description: "Item baru, gratis, off/on sale" },
      { label: "Developer & Studio", value: "developer", emoji: { name: "👨‍💻" }, description: "DevForum, Creator Docs, Luau, Rojo" },
      { label: "Map, Event & Codes", value: "map", emoji: { name: "🗺️" }, description: "Update map, kode redeem, event" },
      { label: "Leak & Bocoran", value: "leak", emoji: { name: "🚨" }, description: "Rumor, datamine, upcoming UGC" },
      { label: "Engine & Client Version", value: "engine", emoji: { name: "🧪" }, description: "Client Tracker & build versi baru" },
      { label: "News & Blog Resmi", value: "news", emoji: { name: "📰" }, description: "Blog Roblox & berita pilihan" },
    ],
  }];
  return [{ type: 1, components: row1 }, { type: 1, components: row2 }];
}

function cleanEmbed(e) {
  const out = { ...e };
  if (out.title) out.title = cut(out.title, 245);
  if (out.description) out.description = cut(out.description, 1750); else delete out.description;
  const u = safeUrl(out.url); if (u) out.url = u; else delete out.url;
  const img = safeImg(out.image?.url); if (img) out.image = { url: img }; else delete out.image;
  const th = safeImg(out.thumbnail?.url); if (th && th !== img) out.thumbnail = { url: th }; else delete out.thumbnail;
  if (out.author?.name) {
    out.author = { name: cut(out.author.name, 200), ...(safeUrl(out.author.url) ? { url: safeUrl(out.author.url) } : {}), ...(safeImg(out.author.icon_url) ? { icon_url: safeImg(out.author.icon_url) } : {}) };
  } else delete out.author;
  if (Array.isArray(out.fields)) {
    out.fields = out.fields.filter((f) => f?.name && f.value != null && String(f.value).trim()).slice(0, 12).map((f) => ({ name: cut(f.name, 240), value: cut(String(f.value), 980), inline: Boolean(f.inline) }));
  }
  if (out.footer?.text) out.footer = { text: cut(out.footer.text, 480) };
  return out;
}

async function sendDiscord(cat, payload) {
  const body = { ...payload };
  delete body.username; delete body.avatar_url;
  if (DRY_RUN) { console.log(`[DRY] ${body.embeds?.[0]?.title} | img=${Boolean(body.embeds?.[0]?.image)}`); return; }

  const endpoint = USE_BOT
    ? `https://discord.com/api/v10/channels/${CHANNELS[cat] || CHANNELS.default}/messages`
    : (WEBHOOKS[cat] || WEBHOOKS.default);
  const headers = { "Content-Type": "application/json", ...(USE_BOT ? { Authorization: `Bot ${BOT_TOKEN}` } : {}) };
  if (!USE_BOT) delete body.components; // webhook biasa tidak mendukung komponen interaktif

  for (let i = 0; i < 3; i++) {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(CFG.timeout) });
    if (res.status === 429) {
      const d = await res.json().catch(() => ({}));
      await sleep(Math.ceil((d.retry_after || 2) * 1000) + 400);
      continue;
    }
    if (!res.ok) throw new Error(`Discord ${res.status}: ${cut(await res.text().catch(() => ""), 220)}`);
    const rem = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset-after") || "0");
    await sleep(rem === "0" && reset > 0 ? Math.min(reset * 1000 + 250, 8000) : 1050);
    return;
  }
}

// ============================================================
// XML / RSS / ATOM & CLASSIFIER
// ============================================================
const xmlTag = (b, t) => (b.match(new RegExp(`<${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}>`, "i"))?.[1] || "");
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
      summary: cut(stripHtml(sumRaw), 400),
      pubDate: validIso(stripHtml(xmlTag(b, "pubDate") || xmlTag(b, "published") || xmlTag(b, "updated"))),
      source: cut(src, 70),
      sourceUrl: safeUrl(xmlAttr(b, "source", "url")),
      image: safeImg(img, link),
    });
  }
  return out;
}

function classify(text, fallback = "news") {
  const s = String(text || "").toLowerCase();
  if (/\b(leak|leaks|leaked|bocoran|datamine|rumor|sneak peek|unreleased)\b/.test(s)) return { cat: "leak", tag: "LEAK", prio: 3 };
  if (/\b(limited|collectible|off[\s-]?sale|on[\s-]?sale|free ugc|ugc drop|catalog|price drop|marketplace)\b/.test(s)) return { cat: "katalog", tag: "KATALOG", prio: 3 };
  if (/\b(fflag|deploy|client tracker|bytecode|api dump)\b/.test(s)) return { cat: "engine", tag: "ENGINE", prio: 2.5 };
  if (/\b(studio|luau|creator hub|devforum|rojo|open cloud|developer)\b/.test(s)) return { cat: "developer", tag: "DEVELOPER", prio: 2 };
  if (/\b(patch notes|new update|game update|event|redeem code|codes|kode|map update|season|revamp)\b/.test(s)) return { cat: fallback === "developer" ? "developer" : "map", tag: fallback === "developer" ? "DEVELOPER" : "MAP / EVENT", prio: 2 };
  return { cat: fallback, tag: CAT[fallback].label.toUpperCase(), prio: 1 };
}

// ============================================================
// COLLECTORS
// ============================================================
async function collectCatalog(state, firstRun, report) {
  const map = new Map();
  for (const [key, label, url] of CFG.catalogFeeds) {
    try {
      const r = await http(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const list = (await r.json())?.data || [];
      for (const it of list) { const tp = it.itemType === "Bundle" ? "Bundle" : "Asset"; map.set(`${tp}:${it.id}`, { ...it, itemType: tp, _src: label }); }
      markHealth(state, report, key, label, "katalog", true, list.length);
    } catch (e) { markHealth(state, report, key, label, "katalog", false, 0, e.message); }
  }

  for (const id of CFG.trackedAssetIds) {
    try {
      const r = await http(`https://economy.roblox.com/v2/assets/${id}/details`);
      if (!r.ok) continue;
      const d = await r.json();
      map.set(`Asset:${d.AssetId}`, {
        id: d.AssetId, itemType: "Asset", name: d.Name, description: d.Description || "", assetType: d.AssetTypeId,
        price: d.IsForSale ? (d.PriceInRobux ?? 0) : null, priceStatus: d.IsForSale ? "For Sale" : "Off Sale",
        creatorName: d.Creator?.Name || "Unknown", creatorType: d.Creator?.CreatorType, creatorTargetId: d.Creator?.CreatorTargetId,
        creatorHasVerifiedBadge: Boolean(d.Creator?.HasVerifiedBadge),
        itemRestrictions: [...(d.IsLimited ? ["Limited"] : []), ...(d.IsLimitedUnique ? ["LimitedUnique"] : [])],
        unitsAvailableForConsumption: d.Remaining ?? null, _sales: d.Sales ?? null, _created: d.Created, _updated: d.Updated, _src: "Watchlist Asset",
      });
    } catch {}
    await sleep(160);
  }

  const events = [];
  const now = Date.now();
  for (const it of map.values()) {
    const key = `${it.itemType}:${it.id}`;
    const forSale = it.priceStatus !== "Off Sale" && it.price != null;
    const price = it.price ?? null;
    const status = forSale ? "On Sale" : "Off Sale";
    const restr = Array.isArray(it.itemRestrictions) ? it.itemRestrictions : [];
    const rem = typeof it.unitsAvailableForConsumption === "number" ? it.unitsAvailableForConsumption : null;
    const special = restr.some((r) => /Limited|Collectible/.test(r)) || (forSale && price === 0);
    const url = `https://www.roblox.com/${it.itemType === "Bundle" ? "bundles" : "catalog"}/${it.id}`;
    const prev = state.items[key];
    state.items[key] = { name: it.name, price, status, restr, rem, at: now };

    if (!prev) {
      if (!firstRun && CFG.onlyNotifyNewIfSpecial && !special) continue;
      events.push({
        sid: sha1(`kat:${key}:new`, 10), cat: "katalog", tag: special ? (price === 0 ? "FREE UGC" : "LIMITED") : "KATALOG",
        prio: special ? 3.2 : 2, itemKey: key, src: it._src, title: it.name,
        summary: it.description || `${status} • ${fmtRobux(price)} • ${it.creatorName || "Roblox"}`,
        url, ts: new Date().toISOString(), color: special ? CFG.colors.katalog : forSale ? CFG.colors.news : CFG.colors.offSale,
        _enrich: { type: "mp", item: it, prev: null, url },
      });
      continue;
    }

    const sCh = prev.status !== status, pCh = prev.price !== price, lCh = JSON.stringify(prev.restr || []) !== JSON.stringify(restr), stCh = rem != null && prev.rem != null && prev.rem !== rem;
    if (!sCh && !pCh && !lCh && !stCh) continue;
    const tag = sCh && status === "On Sale" ? "ON SALE" : sCh ? "OFF SALE" : pCh && prev.price != null && price != null ? (price < prev.price ? "HARGA TURUN" : "HARGA NAIK") : lCh ? "LIMITED UPDATE" : "STOK UPDATE";
    const color = tag === "ON SALE" || tag === "HARGA TURUN" ? CFG.colors.priceDown : tag === "OFF SALE" ? CFG.colors.offSale : tag === "HARGA NAIK" ? CFG.colors.priceUp : CFG.colors.leak;
    events.push({
      sid: sha1(`kat:${key}:${status}:${price}:${rem}`, 10), cat: "katalog", tag, prio: sCh || lCh ? 3.8 : 2.8,
      itemKey: key, src: it._src, title: `${tag}: ${it.name}`, ping: tag === "ON SALE" ? CFG.pings.onSale : "",
      summary: `${prev.status} → ${status} • ${fmtRobux(prev.price)} → ${fmtRobux(price)}`,
      url, ts: new Date().toISOString(), color,
      _enrich: { type: "mp", item: it, prev, url, sCh, pCh, lCh, stCh },
    });
  }
  return events.sort((a, b) => b.prio - a.prio);
}

async function collectMaps(state, firstRun, report) {
  if (!CFG.trackedPlaceIds.length) return [];
  const uIds = [];
  for (const pid of CFG.trackedPlaceIds) {
    if (state.p2u[pid]) { uIds.push(state.p2u[pid]); continue; }
    try {
      const r = await http(`https://apis.roblox.com/universes/v1/places/${pid}/universe`);
      const d = r.ok ? await r.json() : null;
      if (d?.universeId) { state.p2u[pid] = d.universeId; uIds.push(d.universeId); }
    } catch {}
  }
  if (!uIds.length) { markHealth(state, report, "tracked-maps", "Tracked Roblox Maps", "map", false, 0, "PlaceId gagal resolve"); return []; }
  try {
    const uniq = [...new Set(uIds)].slice(0, 40).join(",");
    const r = await http(`https://games.roblox.com/v1/games?universeIds=${uniq}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const games = (await r.json())?.data || [];
    markHealth(state, report, "tracked-maps", "Tracked Roblox Maps", "map", true, games.length);

    const th = new Map(), ic = new Map();
    await Promise.allSettled([
      http(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uniq}&size=768x432&format=Png&countPerUniverse=1`).then((x) => x.json()).then((j) => (j?.data || []).forEach((d) => d?.thumbnails?.[0]?.imageUrl && th.set(d.universeId, d.thumbnails[0].imageUrl))),
      http(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${uniq}&size=256x256&format=Png&isCircular=false`).then((x) => x.json()).then((j) => (j?.data || []).forEach((d) => d?.imageUrl && ic.set(d.targetId, d.imageUrl))),
    ]);

    const events = [];
    for (const g of games) {
      const prev = state.maps[g.id];
      const dHash = sha1(g.description || "", 10);
      const spike = prev && g.playing - prev.playing >= CFG.mapSpikeMin && prev.playing > 0 && ((g.playing - prev.playing) / prev.playing) * 100 >= CFG.mapSpikePct;
      const upd = prev && prev.updated !== g.updated, ren = prev && prev.name !== g.name;
      state.maps[g.id] = { name: g.name, updated: g.updated, dHash, playing: g.playing || 0 };
      if (prev && !upd && !ren && prev.dHash === dHash && !spike) continue;
      const tag = !prev || firstRun ? "MAP" : ren ? "RENAME MAP" : upd ? "MAP UPDATE" : spike ? "PLAYER SPIKE" : "DESC UPDATE";
      const url = `https://www.roblox.com/games/${g.rootPlaceId}`;
      events.push({
        sid: sha1(`map:${g.id}:${g.updated}:${g.name}:${dHash}`, 10), cat: "map", tag, prio: upd || ren ? 3.5 : 2.3,
        src: "Tracked Map", title: `${tag}: ${g.name}`, summary: cut(stripHtml(g.description || ""), 360),
        url, image: th.get(g.id) || ic.get(g.id), iconUrl: ic.get(g.id) || fav(url),
        ts: validIso(g.updated), color: CFG.colors.map,
        fields: [
          { name: "Aktif", value: `🟢 ${(g.playing || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Visits", value: `👁 ${(g.visits || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Favorit", value: `⭐ ${(g.favoritedCount || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Max Server", value: `${g.maxPlayers || "?"}`, inline: true },
          { name: "Diperbarui", value: tsRel(g.updated), inline: true },
        ],
      });
    }
    return events;
  } catch (e) { markHealth(state, report, "tracked-maps", "Tracked Roblox Maps", "map", false, 0, e.message); return []; }
}

async function collectDevForum(state, firstRun, report) {
  const seen = new Set(state.posts);
  const events = [];
  for (const [key, label, url, filter] of CFG.devforumFeeds) {
    try {
      const r = await http(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const topics = (await r.json())?.topic_list?.topics || [];
      markHealth(state, report, key, label, "developer", true, topics.length);
      for (const t of topics.slice(0, 14)) {
        const hash = `df:${t.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);
        const title = String(t.title || "").trim();
        if (!title || (filter && !CFG.devKeywords.some((k) => title.toLowerCase().includes(k)))) continue;
        if (!firstRun && isDupTitle(state, title)) continue;
        addTitle(state, title);
        const cls = classify(title, "developer");
        const link = `https://devforum.roblox.com/t/${t.slug}/${t.id}`;
        events.push({
          sid: sha1(hash, 10), cat: cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer",
          tag: cls.tag, prio: cls.prio, src: label, title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: `${t.views ?? 0} views • ${t.reply_count ?? 0} replies • ${t.like_count ?? 0} likes`,
          url: link, image: safeImg(t.image_url, "https://devforum.roblox.com"), iconUrl: fav(link),
          ts: validIso(t.created_at), color: CAT[cls.cat === "leak" || cls.cat === "katalog" ? cls.cat : "developer"].color,
          fields: [{ name: "Interaksi", value: `👁 ${t.views ?? 0} • 💬 ${t.reply_count ?? 0} • ❤️ ${t.like_count ?? 0}`, inline: true }, { name: "Terbit", value: tsRel(t.created_at), inline: true }],
          _enrich: { type: "df", id: t.id, label, url: link },
        });
      }
    } catch (e) { markHealth(state, report, key, label, "developer", false, 0, e.message); }
  }
  return events;
}

async function collectGitHubAndClient(state, firstRun, report) {
  const seen = new Set(state.posts);
  const events = [];
  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };

  for (const [key, label, cat, repo, kind, lim] of CFG.githubRepos) {
    try {
      const r = await http(`https://api.github.com/repos/${repo}/${kind}?per_page=${lim}`, { headers: ghHeaders });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const list = await r.json();
      if (!Array.isArray(list)) throw new Error("Format invalid");
      markHealth(state, report, key, label, cat, true, list.length);

      for (const x of list) {
        const hash = kind === "commits" ? `gh:${key}:${x.sha.slice(0, 12)}` : `gh:${key}:${x.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);

        if (kind === "commits") {
          const msg = String(x.commit?.message || "").split("\n")[0];
          events.push({
            sid: sha1(hash, 10), cat, tag: cat === "engine" ? "ENGINE" : "DOCS", prio: /version|api|fflag|flag/i.test(msg) ? 2.8 : 1.7,
            src: label, title: cut(msg, 180), summary: cut(x.commit?.message || "", 320),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/commit/${x.sha}`,
            iconUrl: x.author?.avatar_url || fav("https://github.com"), ts: validIso(x.commit?.author?.date), color: CAT[cat].color,
            fields: [{ name: "Commit", value: `[\`${x.sha.slice(0, 7)}\`](${x.html_url})`, inline: true }, { name: "Waktu", value: tsRel(x.commit?.author?.date), inline: true }],
            _enrich: { type: "gh", repo, sha: x.sha },
          });
        } else {
          const assets = (x.assets || []).slice(0, 3).map((a) => `• [${a.name}](${a.browser_download_url}) (${fmtBytes(a.size)})`).join("\n");
          events.push({
            sid: sha1(hash, 10), cat, tag: repo.includes("luau") ? "LUAU" : "ROJO", prio: 2.5,
            src: label, title: `${label}: ${x.name || x.tag_name}`, summary: cut(stripHtml(x.body || ""), 420),
            url: x.html_url, image: `https://opengraph.githubassets.com/1/${repo}/releases/tag/${encodeURIComponent(x.tag_name)}`,
            iconUrl: x.author?.avatar_url || fav("https://github.com"), ts: validIso(x.published_at), color: CAT[cat].color,
            fields: [
              { name: "Tag", value: `\`${x.tag_name}\``, inline: true },
              { name: "Tipe", value: x.prerelease ? "Pre-release" : "Stabil", inline: true },
              { name: "Rilis", value: tsRel(x.published_at), inline: true },
              ...(assets ? [{ name: "Assets", value: assets, inline: false }] : []),
            ],
          });
        }
      }
    } catch (e) { markHealth(state, report, key, label, cat, false, 0, e.message); }
  }

  // Roblox Client CDN Version Tracker
  for (const [key, label, url] of CFG.clientVersions) {
    try {
      const r = await http(url, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      markHealth(state, report, key, label, "engine", true, 1);
      if (!d?.clientVersionUpload) continue;
      const prev = state.cv[key];
      state.cv[key] = { ver: d.version, upload: d.clientVersionUpload, at: new Date().toISOString() };
      if (prev && prev.upload === d.clientVersionUpload) continue;
      events.push({
        sid: sha1(`${key}:${d.clientVersionUpload}`, 10), cat: "engine", tag: "CLIENT BUILD", prio: 3.3,
        src: "Roblox CDN", title: `${label} Build Baru: ${d.version}`,
        summary: `Upload ID: ${d.clientVersionUpload}${prev ? ` (sebelumnya ${prev.ver})` : ""}`,
        url: "https://devforum.roblox.com/c/updates/release-notes/62",
        iconUrl: fav("https://www.roblox.com"), ts: new Date().toISOString(), color: CFG.colors.engine,
        fields: [
          { name: "Versi Baru", value: `\`${d.version}\``, inline: true },
          ...(prev ? [{ name: "Sebelumnya", value: `\`${prev.ver}\``, inline: true }] : []),
          { name: "Client Upload", value: `\`${d.clientVersionUpload}\``, inline: false },
          { name: "Bootstrapper", value: `\`${d.bootstrapperVersion || "—"}\``, inline: true },
        ],
      });
    } catch (e) { markHealth(state, report, key, label, "engine", false, 0, e.message); }
  }
  return events;
}

async function collectRss(state, firstRun, report) {
  const seen = new Set(state.posts);
  const events = [];
  for (const [key, label, cat, enabled, url] of CFG.rssFeeds) {
    if (!enabled) continue;
    try {
      const r = await http(url, { headers: { Accept: "application/rss+xml,application/atom+xml,application/xml,text/xml" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const list = parseXml(await r.text());
      markHealth(state, report, key, label, cat, true, list.length);
      let n = 0;
      for (const e of list.slice(0, 12)) {
        const hash = `rss:${key}:${e.id}`;
        if (seen.has(hash)) continue;
        seen.add(hash); state.posts.push(hash);
        if (isDupTitle(state, e.title)) continue;
        addTitle(state, e.title);
        if (firstRun && n >= 2) continue;
        const cls = classify(`${e.title} ${e.summary}`, cat);
        events.push({
          sid: sha1(hash, 10), cat: cls.cat, tag: cls.tag, prio: cls.prio + (e.image ? 0.4 : 0),
          src: e.source || label, title: e.title, ping: cls.cat === "leak" ? CFG.pings.leak : "",
          summary: e.summary && e.summary.toLowerCase() !== e.title.toLowerCase() ? e.summary : "",
          url: e.link, image: e.image, iconUrl: fav(e.sourceUrl || e.link), ts: e.pubDate, color: CAT[cls.cat].color,
          fields: [
            { name: "Feed", value: label, inline: true },
            { name: "Terbit", value: tsRel(e.pubDate), inline: true },
            ...(e.source ? [{ name: "Sumber", value: e.sourceUrl ? `[${e.source}](${e.sourceUrl})` : e.source, inline: true }] : []),
          ],
          _enrich: { type: "rss", url: e.link },
        });
        n++;
      }
    } catch (e) { markHealth(state, report, key, label, cat, false, 0, e.message); }
  }
  return events;
}

// ============================================================
// ENRICHMENT + PRE-TRANSLATE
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
    for (const ev of mp.slice(0, CFG.limits.mpEnrich)) {
      const { item, prev, url, sCh, pCh } = ev._enrich;
      let d = null;
      if (item.itemType === "Asset" && !item._created) {
        try { const r = await http(`https://economy.roblox.com/v2/assets/${item.id}/details`, {}, 1, CFG.enrichTimeout); if (r.ok) d = await r.json(); } catch {}
        await sleep(140);
      }
      const desc = cut(stripHtml(d?.Description || item.description || ""), 340);
      if (desc) ev.summary = desc;
      const creator = d?.Creator?.Name || item.creatorName || "Roblox";
      const ver = Boolean(d?.Creator?.HasVerifiedBadge ?? item.creatorHasVerifiedBadge);
      const aType = item.itemType === "Bundle" ? "Bundle" : ASSET_TYPES[d?.AssetTypeId || item.assetType] || `Asset #${d?.AssetTypeId || item.assetType || "?"}`;
      const forSale = (d ? Boolean(d.IsForSale) : item.priceStatus !== "Off Sale") && (d ? d.PriceInRobux != null : item.price != null);
      const price = d ? (d.IsForSale ? (d.PriceInRobux ?? 0) : null) : (item.price ?? null);
      const status = forSale ? "On Sale" : "Off Sale";
      const restr = Array.isArray(item.itemRestrictions) ? item.itemRestrictions : [];
      const rem = d?.Remaining ?? (typeof item.unitsAvailableForConsumption === "number" ? item.unitsAvailableForConsumption : null);
      const resale = typeof item.lowestResalePrice === "number" && item.lowestResalePrice > 0 ? item.lowestResalePrice : null;
      ev.src = `${creator}${ver ? " ✓" : ""} • ${aType}`;
      ev.iconUrl = fav("https://www.roblox.com");
      ev.image = th.get(ev.itemKey);
      ev.meta = { status, price: fmtRobux(price), type: aType, creator: `${creator}${ver ? " ✓" : ""}` };
      ev.fields = [
        { name: "Status", value: prev && sCh ? `${prev.status} → **${status}**` : status, inline: true },
        { name: "Harga", value: prev && pCh ? `${fmtRobux(prev.price)} → **${fmtRobux(price)}**` : fmtRobux(price), inline: true },
        { name: "Tipe", value: restr.length ? `${aType} (${restr.join(", ")})` : aType, inline: true },
        ...(resale ? [{ name: "Lowest Resale", value: fmtRobux(resale), inline: true }] : []),
        ...(rem != null ? [{ name: "Stok Sisa", value: rem.toLocaleString("en-US"), inline: true }] : []),
        ...(d?.Sales != null ? [{ name: "Terjual", value: Number(d.Sales).toLocaleString("en-US"), inline: true }] : []),
        ...(typeof item.favoriteCount === "number" ? [{ name: "Favorit", value: `⭐ ${item.favoriteCount.toLocaleString("en-US")}`, inline: true }] : []),
        ...(d?.Updated || item._updated ? [{ name: "Update", value: tsRel(d?.Updated || item._updated), inline: true }] : []),
      ];
    }
  }

  for (const ev of events.filter((e) => e._enrich?.type === "df").slice(0, CFG.limits.dfEnrich)) {
    try {
      const r = await http(`https://devforum.roblox.com/t/${ev._enrich.id}.json`, {}, 1, CFG.enrichTimeout);
      if (!r.ok) continue;
      const d = await r.json();
      const post = d?.post_stream?.posts?.[0];
      if (!post) continue;
      const ex = cut(stripHtml(post.cooked || ""), 420);
      if (ex) ev.summary = ex;
      if (post.avatar_template) ev.iconUrl = safeImg(post.avatar_template.replace("{size}", "128"), "https://devforum.roblox.com");
      if (!ev.image) {
        for (const m of String(post.cooked || "").matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
          if (/class=["'][^"']*(emoji|avatar)/i.test(m[0])) continue;
          const img = safeImg(m[1], "https://devforum.roblox.com");
          if (img) { ev.image = img; break; }
        }
      }
      if (Array.isArray(d?.tags) && d.tags.length) ev.fields.push({ name: "Tags", value: d.tags.slice(0, 4).map((t) => `\`#${t}\``).join(" "), inline: false });
    } catch {}
  }

  const ghHeaders = { Accept: "application/vnd.github+json", ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) };
  for (const ev of events.filter((e) => e._enrich?.type === "gh").slice(0, 4)) {
    try {
      const r = await http(`https://api.github.com/repos/${ev._enrich.repo}/commits/${ev._enrich.sha}`, { headers: ghHeaders }, 1, CFG.enrichTimeout);
      if (!r.ok) continue;
      const d = await r.json();
      const files = d.files || [];
      if (d.stats) ev.fields.push({ name: "Diff", value: `📁 ${files.length} file • \`+${d.stats.additions}\` / \`-${d.stats.deletions}\``, inline: true });
      if (files.length) ev.fields.push({ name: "File Berubah", value: files.slice(0, 4).map((f) => `• \`${f.filename}\``).join("\n"), inline: false });
    } catch {}
  }

  let ogN = 0;
  for (const ev of events.filter((e) => e._enrich?.type === "rss")) {
    const u = ev._enrich.url;
    if (!u || (ev.image && ev.summary.length >= 65) || ogN >= CFG.limits.ogEnrich) continue;
    if (/news\.google\.com|roblox\.com|github\.com/i.test(u)) continue;
    ogN++;
    try {
      const r = await fetch(u, { redirect: "follow", headers: { "User-Agent": CFG.ua, Accept: "text/html" }, signal: AbortSignal.timeout(CFG.enrichTimeout) });
      if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) continue;
      const html = (await r.text()).slice(0, 65000);
      const getMeta = (k, a = "property") => decodeEnt(html.match(new RegExp(`<meta[^>]*${a}=["']${k}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] || html.match(new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*${a}=["']${k}["']`, "i"))?.[1] || "");
      if (!ev.image) ev.image = safeImg(getMeta("og:image") || getMeta("twitter:image", "name"), r.url || u);
      if (ev.summary.length < 65) { const d = cut(stripHtml(getMeta("og:description") || getMeta("description", "name")), 380); if (d) ev.summary = d; }
    } catch {}
  }

  for (const ev of events) {
    ev.titleId = (await trId(ev.title)) || ev.title;
    ev.summaryId = ev.summary.length >= 12 ? ((await trId(cut(ev.summary, 360))) || ev.summary) : ev.summary;
  }
}

function toEmbed(ev, lang = "id") {
  const meta = CAT[ev.cat] || CAT.news;
  const title = lang === "id" ? (ev.titleId || ev.title) : ev.title;
  const desc = lang === "id" ? (ev.summaryId || ev.summary) : ev.summary;
  return cleanEmbed({
    title: `${meta.icon} [${ev.tag}] ${title}`,
    url: ev.url,
    color: ev.color ?? meta.color,
    author: { name: ev.src || meta.label, url: ev.url, icon_url: ev.iconUrl },
    description: desc || undefined,
    image: ev.image ? { url: ev.image } : undefined,
    fields: ev.fields || [],
    footer: { text: `Roblox Intel v${CFG.ver} • ${meta.label} • ${lang === "id" ? "ID" : "EN"}` },
    timestamp: ev.ts,
  });
}

function pickEvents(all, firstRun) {
  if (!firstRun) return all.sort((a, b) => b.prio - a.prio).slice(0, CFG.normalRun.maxMsgs);
  const out = [];
  for (const [cat, q] of Object.entries(CFG.firstRun.quota)) {
    out.push(...all.filter((e) => e.cat === cat).sort((a, b) => b.prio - a.prio).slice(0, q));
  }
  return out.slice(0, CFG.firstRun.maxMsgs);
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
    collectCatalog(state, firstRun, report),
    collectMaps(state, firstRun, report),
    collectDevForum(state, firstRun, report),
    collectGitHubAndClient(state, firstRun, report),
    collectRss(state, firstRun, report),
  ]);
  const all = res.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const chosen = pickEvents(all, firstRun);
  if (chosen.length) await enrichEvents(chosen);

  // Arsipkan tambahan kategori lain ke feed.json supaya pagination & filter penuh
  const chosenIds = new Set(chosen.map((e) => e.sid));
  const extra = [];
  for (const cat of Object.keys(CAT)) {
    extra.push(...all.filter((e) => e.cat === cat && !chosenIds.has(e.sid)).slice(0, 10));
  }
  const archiveItems = [...chosen, ...extra].map((e) => ({
    sid: e.sid, cat: e.cat, tag: e.tag, title: e.title, titleId: e.titleId || e.title,
    summary: cut(e.summary || "", 380), summaryId: cut(e.summaryId || e.summary || "", 380),
    url: e.url || null, image: e.image || null, iconUrl: e.iconUrl || null,
    src: e.src || CAT[e.cat].label, ts: e.ts, color: e.color ?? CAT[e.cat].color,
    fields: (e.fields || []).slice(0, 8), meta: e.meta || null,
  }));

  state.meta.initialized = true;
  state.meta.lastRunAt = new Date().toISOString();
  state.meta.runCount = (state.meta.runCount || 0) + 1;

  if (!DRY_RUN) {
    saveState(state);
    saveFeed(archiveItems, report, state);
  }

  let sent = 0;
  if (firstRun) {
    const ok = report.sources.filter((s) => s.ok).length;
    const summaryEmbed = cleanEmbed({
      title: `🟢 Roblox Intel v${CFG.ver} — Online`,
      color: CFG.colors.base,
      description: `**${ok}/${report.sources.length}** sumber aktif • Mode: **${USE_BOT ? "Bot Interaktif" : "Webhook"}**.\nMenampilkan **${chosen.length}** update pilihan dari **${all.length}** data awal.`,
      fields: [
        { name: "Status", value: cut(report.sources.map((s) => `${s.ok ? "✅" : "❌"} ${s.label} (${s.count})`).join("\n"), 950), inline: false },
        { name: "Run Berikutnya", value: `<t:${nextCronUnix()}:R> (\`:17\` & \`:47\`)`, inline: true },
        { name: "Arsip Feed", value: `${archiveItems.length} item siap difilter`, inline: true },
      ],
      footer: { text: "Gunakan dropdown & tombol di bawah untuk filter atau Translate ID/EN." },
      timestamp: new Date().toISOString(),
    });
    const firstSid = chosen[0]?.sid || "none";
    await sendDiscord("default", { embeds: [summaryEmbed], ...(USE_BOT ? { components: buildComponents(firstSid, "all", null, "id") } : {}) }).catch((e) => console.error(e.message));
    sent++;
  }

  for (const ev of chosen) {
    try {
      await sendDiscord(ev.cat, {
        ...(ev.ping ? { content: ev.ping, allowed_mentions: { parse: ["roles"] } } : {}),
        embeds: [toEmbed(ev, "id")],
        ...(USE_BOT ? { components: buildComponents(ev.sid, ev.cat, ev.url, "id") } : {}),
      });
      sent++;
    } catch (e) { console.error(`Send fail [${ev.cat}]:`, e.message); }
  }

  const alerts = report.sources.filter((s) => !s.ok && s.health.fails === CFG.normalRun.alertFails);
  if (alerts.length && !firstRun) {
    await sendDiscord("default", {
      embeds: [cleanEmbed({
        title: "⚠️ Sumber Bermasalah",
        color: CFG.colors.alert,
        description: alerts.map((a) => `• **${a.label}** gagal ${a.health.fails}x: \`${cut(a.error, 70)}\``).join("\n"),
        timestamp: new Date().toISOString(),
      })],
    }).catch(() => {});
  }

  state.meta.totalSent = (state.meta.totalSent || 0) + sent;
  if (!DRY_RUN) saveState(state);
  console.log(`Done ${((Date.now() - t0) / 1000).toFixed(1)}s | src=${report.sources.length} | sent=${sent} | tr=${trUsed}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
