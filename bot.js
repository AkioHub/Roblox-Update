// bot.js - Discord Interactions Server (Node 20+, Zero Dependencies)
// Run: node bot.js --register   (daftarkan slash commands sekali)
// Run: node bot.js              (jalankan server interaksi)
"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");

const PORT = Number(process.env.PORT || 3000);
const APP_ID = (process.env.DISCORD_APP_ID || "").trim();
const BOT_TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
const PUBLIC_KEY = (process.env.DISCORD_PUBLIC_KEY || "").trim();
const GUILD_ID = (process.env.DISCORD_GUILD_ID || "").trim();
const FEED_URL = (process.env.FEED_URL || "https://raw.githubusercontent.com/AkioHub/Roblox-Update/main/feed.json").trim();

const CAT = {
  all: { label: "Semua", icon: "⚡", color: 0x18181b },
  katalog: { label: "Katalog", icon: "🛒", color: 0x22c55e },
  developer: { label: "Developer", icon: "👨‍💻", color: 0x3b82f6 },
  map: { label: "Map", icon: "🗺️", color: 0x06b6d4 },
  leak: { label: "Leak", icon: "🚨", color: 0xf59e0b },
  engine: { label: "Engine", icon: "🧪", color: 0x71717a },
  news: { label: "News", icon: "📰", color: 0xe4e4e7 },
};

const COMMANDS = [
  {
    name: "terbaru",
    description: "Lihat update Roblox terbaru dengan filter kategori & tombol Translate",
    options: [{
      name: "kategori",
      description: "Pilih kategori update",
      type: 3,
      required: false,
      choices: Object.entries(CAT).map(([value, m]) => ({ name: `${m.icon} ${m.label}`, value })),
    }],
  },
  {
    name: "cari",
    description: "Cari update, item, map, atau leak di arsip Roblox Intel",
    options: [{ name: "kata", description: "Kata kunci pencarian", type: 3, required: true }],
  },
  {
    name: "asset",
    description: "Cek detail live item Katalog / Limited Roblox (harga, stok, status)",
    options: [{ name: "id", description: "Asset ID item Roblox", type: 3, required: true }],
  },
  {
    name: "map",
    description: "Cek detail live map / experience Roblox (pemain aktif, visits, update)",
    options: [{ name: "place_id", description: "Place ID map Roblox", type: 3, required: true }],
  },
  { name: "sumber", description: "Lihat status online/error seluruh sumber Roblox Intel" },
];

// Register slash commands via CLI
async function registerCommands() {
  if (!APP_ID || !BOT_TOKEN) { console.error("Isi DISCORD_APP_ID dan DISCORD_BOT_TOKEN dulu."); process.exit(1); }
  const url = GUILD_ID
    ? `https://discord.com/api/v10/applications/${APP_ID}/guilds/${GUILD_ID}/commands`
    : `https://discord.com/api/v10/applications/${APP_ID}/commands`;
  const r = await fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bot ${BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(COMMANDS),
  });
  console.log(r.ok ? `OK: ${COMMANDS.length} slash commands terdaftar (${GUILD_ID ? "Guild" : "Global"}).` : `FAIL ${r.status}: ${await r.text()}`);
}

if (process.argv.includes("--register")) { registerCommands(); return; }

// Ed25519 signature verify (RFC 8410 DER SPKI prefix)
const ED25519_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const pubKeyObj = /^[0-9a-f]{64}$/i.test(PUBLIC_KEY)
  ? crypto.createPublicKey({ key: Buffer.concat([ED25519_PREFIX, Buffer.from(PUBLIC_KEY, "hex")]), format: "der", type: "spki" })
  : null;

function verifySig(sigHex, ts, rawBody) {
  if (!pubKeyObj || !/^[0-9a-f]{128}$/i.test(sigHex || "") || !ts) return false;
  try { return crypto.verify(null, Buffer.concat([Buffer.from(ts), rawBody]), pubKeyObj, Buffer.from(sigHex, "hex")); }
  catch { return false; }
}

// Feed cache (RAM hemat, refresh tiap 4 menit)
let feedCache = { data: null, at: 0 };
async function getFeed(force = false) {
  if (!force && feedCache.data && Date.now() - feedCache.at < 240000) return feedCache.data;
  try {
    const r = await fetch(`${FEED_URL}?t=${Date.now()}`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) { feedCache = { data: await r.json(), at: Date.now() }; return feedCache.data; }
  } catch {}
  if (feedCache.data) return feedCache.data;
  try { return (feedCache.data = JSON.parse(fs.readFileSync("feed.json", "utf8"))); }
  catch { return { items: [], sources: [], stats: { ok: 0, all: 0, byCat: {} } }; }
}

const cut = (s, n) => ((s = String(s ?? "").trim()).length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const safeUrl = (u) => (/^https?:\/\/\S+$/i.test(String(u || "")) ? String(u) : undefined);

function renderCard(item, cat, idx, total, lang = "id") {
  const m = CAT[item.cat] || CAT.news;
  const title = lang === "id" ? (item.titleId || item.title) : item.title;
  const desc = lang === "id" ? (item.summaryId || item.summary) : item.summary;
  const embed = {
    title: `${m.icon} [${item.tag || m.label}] ${cut(title, 220)}`,
    color: item.color ?? m.color,
    ...(safeUrl(item.url) ? { url: safeUrl(item.url) } : {}),
    author: { name: item.src || m.label, ...(safeUrl(item.iconUrl) ? { icon_url: item.iconUrl } : {}) },
    ...(desc ? { description: cut(desc, 1200) } : {}),
    ...(safeUrl(item.image) ? { image: { url: item.image } } : {}),
    fields: Array.isArray(item.fields) ? item.fields.slice(0, 8) : [],
    footer: { text: `Roblox Intel • ${CAT[cat]?.label || "Semua"} • ${idx + 1}/${total} • ${lang.toUpperCase()}` },
    timestamp: item.ts || new Date().toISOString(),
  };

  const row1 = [
    { type: 2, style: 1, label: lang === "id" ? "EN" : "ID", emoji: { name: lang === "id" ? "🇺🇸" : "🇮🇩" }, custom_id: `t:${lang === "id" ? "en" : "id"}:${item.sid}` },
    { type: 2, style: 2, emoji: { name: "◀" }, custom_id: `pg:${cat}:${Math.max(0, idx - 1)}:${lang}`, disabled: idx <= 0 },
    { type: 2, style: 2, emoji: { name: "▶" }, custom_id: `pg:${cat}:${Math.min(total - 1, idx + 1)}:${lang}`, disabled: idx >= total - 1 },
    { type: 2, style: 2, label: "Sumber", emoji: { name: "📊" }, custom_id: "src" },
  ];
  if (safeUrl(item.url)) row1.push({ type: 2, style: 5, label: "Buka", emoji: { name: "↗" }, url: safeUrl(item.url) });

  const row2 = [{
    type: 3, custom_id: `flt:${lang}`, placeholder: "Filter update terbaru...",
    options: Object.entries(CAT).map(([value, info]) => ({ label: info.label, value, emoji: { name: info.icon }, default: value === cat })),
  }];
  return { embeds: [embed], components: [{ type: 1, components: row1 }, { type: 1, components: row2 }] };
}

function renderSourcesEmbed(feed) {
  const s = feed.sources || [];
  const lines = s.map((x) => `${x.ok ? "✅" : "❌"} **${x.l}** \`${x.c}\` (${x.n})`).join("\n");
  return {
    embeds: [{
      title: `📊 Status Sumber (${feed.stats?.ok ?? 0}/${feed.stats?.all ?? s.length} Online)`,
      color: 0x18181b,
      description: cut(lines || "Belum ada data feed.json.", 1800),
      fields: [
        { name: "Arsip Feed", value: `${feed.items?.length || 0} item`, inline: true },
        ...(feed.nextRunUnix ? [{ name: "Run Berikutnya", value: `<t:${feed.nextRunUnix}:R>`, inline: true }] : []),
      ],
      timestamp: feed.updatedAt || new Date().toISOString(),
    }],
    flags: 64,
  };
}

async function editOriginal(token, payload) {
  await fetch(`https://discord.com/api/v10/webhooks/${APP_ID}/${token}/messages/@original`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

async function handleLiveAsset(token, rawId) {
  const id = String(rawId || "").replace(/\D/g, "");
  if (!id) return editOriginal(token, { content: "Asset ID tidak valid." });
  try {
    const [dRes, tRes] = await Promise.all([
      fetch(`https://economy.roblox.com/v2/assets/${id}/details`, { signal: AbortSignal.timeout(7000) }),
      fetch(`https://thumbnails.roblox.com/v1/assets?assetIds=${id}&size=420x420&format=Png&isCircular=false`, { signal: AbortSignal.timeout(7000) }),
    ]);
    if (!dRes.ok) return editOriginal(token, { content: `Asset \`${id}\` tidak ditemukan (HTTP ${dRes.status}).` });
    const d = await dRes.json();
    const img = (await tRes.json().catch(() => ({})))?.data?.[0]?.imageUrl;
    const status = d.IsForSale ? "On Sale" : "Off Sale";
    const price = d.IsForSale ? (d.PriceInRobux === 0 ? "GRATIS (0 R$)" : `${(d.PriceInRobux ?? 0).toLocaleString("en-US")} R$`) : "—";
    await editOriginal(token, {
      embeds: [{
        title: `🛒 ${d.Name}`,
        url: `https://www.roblox.com/catalog/${id}`,
        color: d.IsForSale ? 0x22c55e : 0xef4444,
        description: cut(d.Description || "", 400) || undefined,
        ...(img ? { image: { url: img } } : {}),
        fields: [
          { name: "Status", value: status, inline: true },
          { name: "Harga", value: price, inline: true },
          { name: "Creator", value: `${d.Creator?.Name || "?"}${d.Creator?.HasVerifiedBadge ? " ✓" : ""}`, inline: true },
          { name: "Sales", value: Number(d.Sales || 0).toLocaleString("en-US"), inline: true },
          ...(d.Remaining != null ? [{ name: "Sisa Stok", value: String(d.Remaining), inline: true }] : []),
          ...(d.Updated ? [{ name: "Update", value: `<t:${Math.floor(new Date(d.Updated).getTime() / 1000)}:R>`, inline: true }] : []),
        ],
        footer: { text: `Live Economy Check • ID ${id}` },
      }],
    });
  } catch (e) { await editOriginal(token, { content: `Gagal cek asset: ${e.message}` }); }
}

async function handleLiveMap(token, rawPlaceId) {
  const pid = String(rawPlaceId || "").replace(/\D/g, "");
  if (!pid) return editOriginal(token, { content: "Place ID tidak valid." });
  try {
    const uRes = await fetch(`https://apis.roblox.com/universes/v1/places/${pid}/universe`, { signal: AbortSignal.timeout(7000) });
    const uid = (await uRes.json().catch(() => ({})))?.universeId;
    if (!uid) return editOriginal(token, { content: `Place ID \`${pid}\` tidak ditemukan.` });
    const [gRes, thRes] = await Promise.all([
      fetch(`https://games.roblox.com/v1/games?universeIds=${uid}`, { signal: AbortSignal.timeout(7000) }),
      fetch(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${uid}&size=768x432&format=Png&countPerUniverse=1`, { signal: AbortSignal.timeout(7000) }),
    ]);
    const g = (await gRes.json())?.data?.[0];
    if (!g) return editOriginal(token, { content: "Data game tidak tersedia." });
    const img = (await thRes.json().catch(() => ({})))?.data?.[0]?.thumbnails?.[0]?.imageUrl;
    await editOriginal(token, {
      embeds: [{
        title: `🗺️ ${g.name}`,
        url: `https://www.roblox.com/games/${pid}`,
        color: 0x06b6d4,
        description: cut(g.description || "", 400) || undefined,
        ...(img ? { image: { url: img } } : {}),
        fields: [
          { name: "Pemain Aktif", value: `🟢 ${(g.playing || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Total Visits", value: `👁 ${(g.visits || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Favorit", value: `⭐ ${(g.favoritedCount || 0).toLocaleString("en-US")}`, inline: true },
          { name: "Creator", value: `${g.creator?.name || "?"}${g.creator?.hasVerifiedBadge ? " ✓" : ""}`, inline: true },
          { name: "Max Server", value: String(g.maxPlayers || "?"), inline: true },
          { name: "Update", value: `<t:${Math.floor(new Date(g.updated).getTime() / 1000)}:R>`, inline: true },
        ],
        footer: { text: `Live Map Check • Place ${pid}` },
      }],
    });
  } catch (e) { await editOriginal(token, { content: `Gagal cek map: ${e.message}` }); }
}

const jsonRes = (res, code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
const filterItems = (feed, cat) => (feed.items || []).filter((it) => cat === "all" || it.cat === cat);

const server = http.createServer(async (req, res) => {
  if (req.method === "GET") return jsonRes(res, 200, { ok: true, service: "roblox-intel-bot" });
  if (req.method !== "POST") return jsonRes(res, 405, { error: "Method not allowed" });

  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1048576) return jsonRes(res, 413, { error: "Too large" }); chunks.push(c); }
  const raw = Buffer.concat(chunks);
  if (!verifySig(req.headers["x-signature-ed25519"], req.headers["x-signature-timestamp"], raw)) {
    return jsonRes(res, 401, { error: "Invalid signature" });
  }

  let body;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return jsonRes(res, 400, { error: "Bad JSON" }); }

  // Type 1: PING
  if (body.type === 1) return jsonRes(res, 200, { type: 1 });

  const feed = await getFeed();

  // Type 2: Slash Command
  if (body.type === 2) {
    const cmd = body.data?.name;
    const opt = Object.fromEntries((body.data?.options || []).map((o) => [o.name, o.value]));

    if (cmd === "sumber") return jsonRes(res, 200, { type: 4, data: renderSourcesEmbed(feed) });

    if (cmd === "terbaru") {
      const cat = opt.kategori || "all";
      const list = filterItems(feed, cat);
      if (!list.length) return jsonRes(res, 200, { type: 4, data: { content: `Belum ada item di kategori **${cat}**.`, flags: 64 } });
      return jsonRes(res, 200, { type: 4, data: renderCard(list[0], cat, 0, list.length, "id") });
    }

    if (cmd === "cari") {
      const q = String(opt.kata || "").toLowerCase();
      const hits = (feed.items || []).filter((i) => `${i.title} ${i.titleId} ${i.summary} ${i.summaryId} ${i.src}`.toLowerCase().includes(q)).slice(0, 6);
      if (!hits.length) return jsonRes(res, 200, { type: 4, data: { content: `Tidak ada hasil untuk \`${q}\`.`, flags: 64 } });
      return jsonRes(res, 200, {
        type: 4,
        data: {
          embeds: [{
            title: `🔎 Hasil: "${cut(q, 50)}" (${hits.length})`,
            color: 0x18181b,
            description: hits.map((h) => `${CAT[h.cat]?.icon || "•"} **[${cut(h.titleId || h.title, 70)}](${h.url || "https://roblox.com"})** — \`${h.tag}\``).join("\n"),
          }],
        },
      });
    }

    if (cmd === "asset" || cmd === "map") {
      // Type 5 deferred biar aman dari batas timeout 3 detik Discord
      jsonRes(res, 200, { type: 5 });
      if (cmd === "asset") handleLiveAsset(body.token, opt.id);
      else handleLiveMap(body.token, opt.place_id);
      return;
    }
  }

  // Type 3: Buttons & Select Menu
  if (body.type === 3) {
    const cid = String(body.data?.custom_id || "");

    if (cid === "src") return jsonRes(res, 200, { type: 4, data: renderSourcesEmbed(feed) });

    if (cid.startsWith("flt:")) {
      const lang = cid.split(":")[1] === "en" ? "en" : "id";
      const cat = body.data?.values?.[0] || "all";
      const list = filterItems(feed, cat);
      if (!list.length) return jsonRes(res, 200, { type: 4, data: { content: `Belum ada item di **${CAT[cat]?.label || cat}**.`, flags: 64 } });
      return jsonRes(res, 200, { type: 7, data: renderCard(list[0], cat, 0, list.length, lang) });
    }

    if (cid.startsWith("pg:")) {
      const [, cat = "all", rawIdx = "0", lang = "id"] = cid.split(":");
      const list = filterItems(feed, cat);
      if (!list.length) return jsonRes(res, 200, { type: 4, data: { content: "Data kosong.", flags: 64 } });
      const idx = Math.max(0, Math.min(list.length - 1, Number(rawIdx) || 0));
      return jsonRes(res, 200, { type: 7, data: renderCard(list[idx], cat, idx, list.length, lang === "en" ? "en" : "id") });
    }

    if (cid.startsWith("t:")) {
      const [, lang = "id", sid = ""] = cid.split(":");
      const items = feed.items || [];
      const idx = items.findIndex((x) => x.sid === sid);
      if (idx < 0) return jsonRes(res, 200, { type: 4, data: { content: "Item lama sudah keluar dari arsip feed.json. Klik dropdown **Filter** buat lihat terbaru.", flags: 64 } });
      return jsonRes(res, 200, { type: 7, data: renderCard(items[idx], "all", idx, items.length, lang === "en" ? "en" : "id") });
    }
  }

  return jsonRes(res, 200, { type: 4, data: { content: "Aksi tidak dikenali.", flags: 64 } });
});

server.listen(PORT, () => console.log(`Roblox Intel bot listening on :${PORT}`));
