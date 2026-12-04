// EduNest Chess server: Telegram sign-in, progress sync, live games, bot webhook.
import postgres from "npm:postgres@3.4.5";
import { Chess } from "npm:chess.js@1.4.0";
import {
  verifyWebApp, makeSession, readSession, webhookSecret,
  category, eloDelta, runClock, outcome, newCode, TIME_CONTROLS,
} from "./lib.js";

const TOKEN = Deno.env.get("TG_CHESS_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = "https://edunest-chess.vercel.app";
const BOT = "edunestchess_bot";
const ORIGINS = new Set([SITE, "http://localhost:8123"]);
const SETUP_VERSION = "v3";
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 4, idle_timeout: 20 });

class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.has(o) ? o : SITE,
    "Access-Control-Allow-Headers": "content-type, x-session",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

async function tg(method: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

async function broadcast(topic: string, event: string, payload: unknown) {
  await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ topic, event, payload, private: false }] }),
  }).catch(() => {});
}

// Configure the bot once per token: webhook, menu button, commands.
let botReady = false;
async function ensureBot() {
  if (botReady || !TOKEN) return;
  const tag = `${SETUP_VERSION}:${(await webhookSecret(TOKEN)).slice(0, 12)}`;
  const [row] = await sql`select value from chess.meta where key = 'bot_setup'`;
  if (row?.value === tag) { botReady = true; return; }
  const secret = await webhookSecret(TOKEN);
  const wh = await tg("setWebhook", { url: `${SUPABASE_URL}/functions/v1/chess`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: false });
  // A wrong or revoked token fails here; don't mark the bot ready, so the next visit tries again.
  if (!wh?.ok) throw new Error(`setWebhook failed: ${wh?.description ?? "no answer"}`);
  await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "♟ Chess", web_app: { url: SITE } } });
  await tg("setMyCommands", { commands: [
    { command: "start", description: "Open EduNest Chess" },
    { command: "play", description: "Play a game now" },
    { command: "stats", description: "My statistics" },
    { command: "top", description: "Top players" },
    { command: "contact", description: "Share your phone number with the teacher" },
    { command: "help", description: "How to use this bot" },
  ] });
  await tg("setMyCommands", { language_code: "uz", commands: [
    { command: "start", description: "EduNest Chess’ni ochish" },
    { command: "play", description: "Hozir o‘ynash" },
    { command: "stats", description: "Mening statistikam" },
    { command: "top", description: "Eng kuchli o‘quvchilar" },
    { command: "contact", description: "Telefon raqamni ustozga yuborish" },
    { command: "help", description: "Bot qanday ishlaydi" },
  ] });
  await tg("setMyDescription", { description: "EduNest Chess by Teacher A'zamjon Toxirov: lessons, puzzles, mini-games and live games. English and O‘zbekcha." });
  await tg("setMyDescription", { language_code: "uz", description: "Ustoz A'zamjon Toxirovning EduNest Chess platformasi: darslar, masalalar, mini o‘yinlar va jonli o‘yinlar." });
  await tg("setMyShortDescription", { short_description: "Learn and play chess with Teacher A'zamjon Toxirov ♟" });
  await sql`insert into chess.meta (key, value) values ('bot_setup', ${tag}) on conflict (key) do update set value = excluded.value`;
  botReady = true;
}

const isUz = (from: any) => !String(from?.language_code ?? "").startsWith("en");
const TXT = {
  welcome: ["Welcome to EduNest Chess! ♟\nLessons, puzzles, mini-games and live games with other students.\n\nTap the button to start:", "EduNest Chess’ga xush kelibsiz! ♟\nDarslar, masalalar, mini o‘yinlar va boshqa o‘quvchilar bilan jonli o‘yinlar.\n\nBoshlash uchun tugmani bosing:"],
  invite: ["You've been challenged to a game! ⚔️ Tap the button:", "Sizni shaxmat o‘yiniga chaqirishdi! ⚔️ Tugmani bosing:"],
  play: ["Ready? Tap the button and press “Play online”. ⚡", "Tayyormisiz? Tugmani bosing va “Onlayn o‘ynash”ni tanlang. ⚡"],
  ask: ["📱 Please share your phone number so the teacher can contact you about lessons. Tap the button below.", "📱 Ustoz siz bilan bog‘lanishi uchun telefon raqamingizni yuboring. Pastdagi tugmani bosing."],
  menuHint: ["Use the menu below 👇", "Pastdagi menyudan foydalaning 👇"],
  thanks: ["✅ Thank you! Your number is saved.", "✅ Rahmat! Raqamingiz saqlandi."],
  notyours: ["Please share your own number with the button below.", "Iltimos, pastdagi tugma orqali o‘z raqamingizni yuboring."],
  help: ["How it works:\n♟ “Play” — open the app\n📊 “My stats” — your ratings, wins and XP\n🏆 “Top players” — the best students\n📱 /contact — share your phone number\n\nYou can also open the app any time with the “♟ Chess” button next to the message box.", "Qanday ishlaydi:\n♟ “O‘ynash” — ilovani ochish\n📊 “Statistikam” — reyting, g‘alabalar va XP\n🏆 “Reyting” — eng kuchli o‘quvchilar\n📱 /contact — telefon raqamni yuborish\n\nIlovani istalgan vaqt xabar maydoni yonidagi “♟ Chess” tugmasi orqali ham ochishingiz mumkin."],
  open: ["♟ Open EduNest Chess", "♟ EduNest Chess’ni ochish"],
  openGame: ["♟ Open the game", "♟ O‘yinni ochish"],
  // Menu button labels (the bot recognises both languages).
  b_share: ["📱 Share my phone number", "📱 Raqamimni yuborish"],
  b_stats: ["📊 My stats", "📊 Statistikam"],
  b_top: ["🏆 Top players", "🏆 Reyting"],
  b_play: ["♟ Play", "♟ O‘ynash"],
  b_help: ["ℹ️ Help", "ℹ️ Yordam"],
  b_students: ["👥 Students", "👥 O‘quvchilar"],
};
const say = (key: keyof typeof TXT, uz: boolean) => TXT[key][uz ? 1 : 0];
const isBtn = (text: string, key: keyof typeof TXT) => TXT[key].includes(text);
const openButton = (uz: boolean, url = SITE, key: keyof typeof TXT = "open") =>
  ({ inline_keyboard: [[{ text: say(key, uz), web_app: { url } }]] });
const contactKeyboard = (uz: boolean) =>
  ({ keyboard: [[{ text: say("b_share", uz), request_contact: true }]], resize_keyboard: true, one_time_keyboard: true });
function menuKeyboard(uz: boolean, hasPhone: boolean, admin: boolean) {
  const rows: any[] = [];
  if (!hasPhone) rows.push([{ text: say("b_share", uz), request_contact: true }]);
  rows.push([{ text: say("b_stats", uz) }, { text: say("b_top", uz) }]);
  rows.push([{ text: say("b_play", uz) }, { text: say("b_help", uz) }]);
  if (admin) rows.push([{ text: say("b_students", uz) }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

// Dates as the students see them (Uzbekistan, UTC+5), matching the app's day and ISO-week keys.
const localNow = () => new Date(Date.now() + 5 * 3600_000);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);
function weekKey(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400_000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}
const RANKS = [["King", "Shoh", "♚", 1800], ["Queen", "Farzin", "♛", 1600], ["Rook", "Ruh", "♜", 1400], ["Bishop", "Fil", "♝", 1200], ["Knight", "Ot", "♞", 1000], ["Pawn", "Piyoda", "♟", 0]] as const;
function rankName(rating: number, games: number, uz: boolean) {
  if (games < 5) return uz ? "☆ Yangi (5 o‘yindan keyin daraja)" : "☆ New (rank after 5 games)";
  const r = RANKS.find((x) => rating >= x[3])!;
  return `${r[2]} ${uz ? r[1] : r[0]}`;
}
const weekXpOf = (data: any, wk: string) => (data?.xpWeek?.week === wk ? Number(data.xpWeek.xp) || 0 : 0);

async function statsText(uid: number, uz: boolean) {
  const [p] = await sql`select * from chess.players where id = ${uid}`;
  const [g] = await sql`select
      count(*) filter (where (white = ${uid} and result = '1-0') or (black = ${uid} and result = '0-1'))::int as wins,
      count(*) filter (where (white = ${uid} and result = '0-1') or (black = ${uid} and result = '1-0'))::int as losses,
      count(*) filter (where result = '1/2-1/2')::int as draws
    from chess.games where status = 'finished' and (white = ${uid} or black = ${uid})`;
  const [pr] = await sql`select data from chess.progress where player_id = ${uid}`;
  const d = pr?.data ?? {};
  const now = localNow(), wk = weekKey(now), today = dayKey(now), yesterday = dayKey(new Date(now.getTime() - 86400_000));
  const myXp = weekXpOf(d, wk);
  const [pos] = myXp ? await sql`select count(*)::int + 1 as n from chess.progress
      where data->'xpWeek'->>'week' = ${wk} and case when data->'xpWeek'->>'xp' ~ '^[0-9]{1,7}$' then (data->'xpWeek'->>'xp')::int else 0 end > ${myXp}` : [null];
  const streak = d.streak?.last === today || d.streak?.last === yesterday ? Number(d.streak.days) || 0 : 0;
  const lessons = Object.keys(d.lessons ?? {}).length;
  const r = p.ratings ?? {};
  const L = uz
    ? [`📊 ${nameOf(p)} — statistika`, "Daraja", "Reyting", "O‘yinlar", "Masala reytingi", "Bu hafta", "o‘rin", "Ketma-ket", "kun", "Darslar", "Jami XP"]
    : [`📊 ${nameOf(p)} — stats`, "Rank", "Ratings", "Games", "Puzzle rating", "This week", "place", "Streak", "days", "Lessons", "Total XP"];
  return [
    L[0], "",
    `${L[1]}: ${rankName(r.blitz ?? 1200, p.games_played, uz)}`,
    `${L[2]}: ⚡ ${r.bullet ?? 1200} · 🔥 ${r.blitz ?? 1200} · 🕰 ${r.rapid ?? 1200}`,
    `${L[3]}: ${p.games_played}  (✅ ${g.wins} · ❌ ${g.losses} · 🤝 ${g.draws})`,
    `🧩 ${L[4]}: ${d.puzzle?.rating ?? 1200}`,
    `📘 ${L[9]}: ${lessons}`,
    `⭐ ${L[5]}: ${myXp} XP${pos ? ` (${pos.n}-${L[6]})` : ""}`,
    `🏆 ${L[10]}: ${Number(d.xp) || 0}`,
    `🔥 ${L[7]}: ${streak} ${L[8]}`,
  ].join("\n");
}

async function topText(uz: boolean) {
  const wk = weekKey(localNow());
  const best = await sql`select * from chess.players where games_played > 0 order by (ratings->>'blitz')::int desc limit 10`;
  const week = await sql`select * from (
      select p.*, case when pr.data->'xpWeek'->>'xp' ~ '^[0-9]{1,7}$' then (pr.data->'xpWeek'->>'xp')::int else 0 end as week_xp
      from chess.progress pr join chess.players p on p.id = pr.player_id where pr.data->'xpWeek'->>'week' = ${wk}) t
    where week_xp > 0 order by week_xp desc limit 10`;
  const medal = (i: number) => ["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`;
  const none = uz ? "Hali hech kim yo‘q — birinchi bo‘ling!" : "Nobody yet — be the first!";
  return [
    uz ? "🏆 Eng kuchlilar (blits reytingi)" : "🏆 Strongest players (blitz rating)",
    ...(best.length ? best.map((p: any, i: number) => `${medal(i)} ${nameOf(p)} — ${p.ratings?.blitz ?? 1200}`) : [none]),
    "",
    uz ? "⭐ Haftalik liga (XP)" : "⭐ Weekly league (XP)",
    ...(week.length ? week.map((p: any, i: number) => `${medal(i)} ${nameOf(p)} — ${p.week_xp} XP`) : [none]),
  ].join("\n");
}

// Teacher-only: admin Telegram ids live in chess.meta ('admin_ids', comma-separated), not in code.
async function adminIds(): Promise<Set<number>> {
  const [row] = await sql`select value from chess.meta where key = 'admin_ids'`;
  return new Set(String(row?.value ?? "").split(",").map((x) => Number(x.trim())).filter(Boolean));
}
const nameOf = (p: any) => [p.first_name, p.last_name].filter(Boolean).join(" ") || "—";

async function studentsReport(chat: number) {
  const rows = await sql`select first_name, last_name, username, phone, games_played, ratings, created_at
    from chess.players order by created_at desc limit 500`;
  const withPhone = rows.filter((r: any) => r.phone).length;
  const lines = rows.map((r: any, i: number) =>
    `${i + 1}. ${nameOf(r)}${r.username ? ` @${r.username}` : ""}\n   📱 ${r.phone ? "+" + String(r.phone).replace(/^\+/, "") : "—"} · ♟ ${r.games_played} · ⚡ ${r.ratings?.blitz ?? 1200}`);
  const head = `👥 Students: ${rows.length}\n📱 With phone: ${withPhone}\n`;
  // Telegram messages are limited to 4096 characters, so send the list in parts.
  let part = head;
  for (const l of lines) {
    if ((part + "\n" + l).length > 3800) { await tg("sendMessage", { chat_id: chat, text: part }); part = ""; }
    part += "\n" + l;
  }
  await tg("sendMessage", { chat_id: chat, text: part || head });
}

async function onBotUpdate(update: any) {
  const msg = update?.message;
  if (!msg?.from || msg.chat?.type !== "private") return;
  const from = msg.from, chat = msg.chat.id, uz = isUz(from), uid = Number(from.id);
  const send = (text: string, reply_markup?: unknown) => tg("sendMessage", { chat_id: chat, text, reply_markup });
  await upsertPlayer(from).catch(() => {});
  const [p] = await sql`update chess.players set bot_started_at = coalesce(bot_started_at, now()) where id = ${uid} returning phone`;
  const admin = (await adminIds()).has(uid);
  const menu = (hasPhone = Boolean(p?.phone)) => menuKeyboard(uz, hasPhone, admin);

  if (msg.contact) {
    if (Number(msg.contact.user_id) !== uid) return send(say("notyours", uz), contactKeyboard(uz));
    const phone = String(msg.contact.phone_number ?? "").replace(/[^\d+]/g, "").slice(0, 20);
    await sql`update chess.players set phone = ${phone}, contact_at = now() where id = ${uid}`;
    for (const a of await adminIds()) {
      if (a !== uid) await tg("sendMessage", { chat_id: a, text: `🆕 ${nameOf(from)}${from.username ? ` @${from.username}` : ""}\n📱 +${phone.replace(/^\+/, "")}` }).catch(() => {});
    }
    await send(say("thanks", uz), menu(true));
    return send(say("play", uz), openButton(uz));
  }

  const text: string = String(msg.text ?? "").trim();
  const [cmd, param = ""] = text.split(/\s+/);
  const game = /^g_[a-z2-9]{8}$/.test(param) ? param.slice(2) : null;
  if (cmd === "/start" && game) return send(say("invite", uz), openButton(uz, `${SITE}/?game=${game}`, "openGame"));
  if (cmd === "/start") {
    await send(say("welcome", uz), openButton(uz));
    return send(p?.phone ? say("menuHint", uz) : say("ask", uz), menu());
  }
  if (cmd === "/play" || isBtn(text, "b_play")) return send(say("play", uz), openButton(uz));
  if (cmd === "/stats" || isBtn(text, "b_stats")) return send(await statsText(uid, uz), menu());
  if (cmd === "/top" || isBtn(text, "b_top")) return send(await topText(uz), menu());
  if (cmd === "/contact") return send(say("ask", uz), contactKeyboard(uz));
  if ((cmd === "/students" || isBtn(text, "b_students")) && admin) return studentsReport(chat);
  return send(say("help", uz), menu());
}

async function upsertPlayer(u: any) {
  const [p] = await sql`
    insert into chess.players (id, first_name, last_name, username, photo_url, lang)
    values (${u.id}, ${u.first_name ?? ""}, ${u.last_name ?? null}, ${u.username ?? null}, ${u.photo_url ?? null}, ${u.language_code ?? null})
    on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name,
      username = excluded.username, photo_url = coalesce(excluded.photo_url, chess.players.photo_url), last_seen = now()
    returning *`;
  return p;
}

const playerView = (p: any) => p && ({ id: Number(p.id), name: [p.first_name, p.last_name].filter(Boolean).join(" ") || p.username || "Player", username: p.username, photo: p.photo_url, ratings: p.ratings, games: p.games_played });

async function gameView(g: any) {
  const ids = [g.white, g.black, g.creator].filter(Boolean);
  const ps = ids.length ? await sql`select * from chess.players where id in ${sql(ids.map(Number))}` : [];
  const by = (id: any) => playerView(ps.find((p: any) => String(p.id) === String(id)));
  const clock = g.status === "active" ? runClock(g, Date.now()) : { white_ms: g.white_ms, black_ms: g.black_ms };
  return {
    id: g.id, code: g.code, white: by(g.white), black: by(g.black), creator: g.creator ? Number(g.creator) : null,
    base_ms: g.base_ms, white_ms: clock.white_ms, black_ms: clock.black_ms, moves: g.moves, fen: g.fen, ply: g.ply,
    status: g.status, result: g.result, reason: g.reason, rated: g.rated,
    white_rating: g.white_rating, black_rating: g.black_rating, white_delta: g.white_delta, black_delta: g.black_delta,
    server_now: Date.now(), clock_running: g.status === "active" && g.ply >= 2,
  };
}

// Finish a game inside a transaction `tx` and update ratings.
async function finish(tx: any, g: any, result: string, reason: string, clocks?: { white_ms: number; black_ms: number }) {
  let wd = null, bd = null;
  if (g.rated && g.ply >= 2 && g.white && g.black) {
    const cat = category(g.base_ms);
    const [w] = await tx`select ratings from chess.players where id = ${g.white} for update`;
    const [b] = await tx`select ratings from chess.players where id = ${g.black} for update`;
    const wr = w.ratings[cat] ?? 1200, br = b.ratings[cat] ?? 1200;
    const score = result === "1-0" ? 1 : result === "0-1" ? 0 : 0.5;
    wd = eloDelta(wr, br, score);
    bd = -wd;
    await tx`update chess.players set ratings = jsonb_set(ratings, array[${cat}]::text[], to_jsonb(${wr + wd}::int)), games_played = games_played + 1 where id = ${g.white}`;
    await tx`update chess.players set ratings = jsonb_set(ratings, array[${cat}]::text[], to_jsonb(${br + bd}::int)), games_played = games_played + 1 where id = ${g.black}`;
  }
  const status = reason === "abort" ? "aborted" : "finished";
  const [row] = await tx`
    update chess.games set status = ${status}, result = ${result}, reason = ${reason}, white_delta = ${wd}, black_delta = ${bd},
      white_ms = ${clocks?.white_ms ?? g.white_ms}, black_ms = ${clocks?.black_ms ?? g.black_ms}, updated_at = now()
    where id = ${g.id} returning *`;
  return row;
}

// Close games whose clock ran out or that never started; returns the possibly updated row.
async function settle(tx: any, g: any) {
  if (g.status !== "active") return g;
  const now = Date.now();
  if (g.ply < 2) {
    const since = new Date(g.last_move_at ?? g.updated_at).getTime();
    if (now - since > 60000) return finish(tx, g, g.ply === 0 ? "0-1" : "1-0", "abort");
    return g;
  }
  const c = runClock(g, now);
  if (c.flagged) return finish(tx, g, c.mover === "w" ? "0-1" : "1-0", "timeout", c);
  return g;
}

async function publish(g: any) {
  const view = await gameView(g);
  await broadcast(`game:${g.id}`, "state", view);
  return view;
}

const lockGame = (tx: any, id: string) => tx`select * from chess.games where id = ${id} for update`.then((r: any) => r[0]);

const actions: Record<string, (uid: number, b: any) => Promise<unknown>> = {
  async me(uid) {
    const [p] = await sql`update chess.players set last_seen = now() where id = ${uid} returning *`;
    if (!p) throw new HttpError(401, "unknown player");
    const [pr] = await sql`select data from chess.progress where player_id = ${uid}`;
    const [g] = await sql`select id from chess.games where status = 'active' and (white = ${uid} or black = ${uid}) order by created_at desc limit 1`;
    return { player: playerView(p), progress: pr?.data ?? null, active: g?.id ?? null };
  },

  async sync(uid, b) {
    const data = b.data;
    if (!data || typeof data !== "object" || JSON.stringify(data).length > 200_000) throw new HttpError(400, "bad data");
    await sql`insert into chess.progress (player_id, data) values (${uid}, ${sql.json(data)})
      on conflict (player_id) do update set data = excluded.data, updated_at = now()`;
    return { ok: true };
  },

  async queue(uid, b) {
    const base = Number(b.base_ms);
    if (!TIME_CONTROLS.includes(base)) throw new HttpError(400, "bad time control");
    return sql.begin(async (tx: any) => {
      await tx`select pg_advisory_xact_lock(${base})`;
      const [busy] = await tx`select * from chess.games where status = 'active' and (white = ${uid} or black = ${uid}) limit 1`;
      if (busy) {
        const g = await settle(tx, busy);
        if (g.status === "active") return { game: await gameView(g) };
      }
      await tx`delete from chess.queue where seen_at < now() - interval '30 seconds'`;
      const [me] = await tx`select ratings from chess.players where id = ${uid}`;
      const cat = category(base);
      const myR = me.ratings[cat] ?? 1200;
      // Same level first: allow ±150 rating, widening by 10 points per second either player has waited
      // (±450 after 30 s, anyone after about a minute), so nobody waits forever in a small class.
      const [mine] = await tx`select extract(epoch from now() - joined_at)::float8 as w from chess.queue where player_id = ${uid} and base_ms = ${base}`;
      const myWait = Math.max(0, Number(mine?.w ?? 0));
      const [opp] = await tx`select * from chess.queue where base_ms = ${base} and player_id <> ${uid}
        and abs(rating - ${myR}) <= 150 + 10 * greatest(extract(epoch from now() - joined_at)::float8, ${myWait}::float8)
        order by abs(rating - ${myR}), joined_at limit 1 for update`;
      if (!opp) {
        await tx`insert into chess.queue (player_id, base_ms, rating) values (${uid}, ${base}, ${myR})
          on conflict (player_id) do update set base_ms = excluded.base_ms, rating = excluded.rating, seen_at = now(),
            joined_at = case when chess.queue.base_ms = excluded.base_ms then chess.queue.joined_at else now() end`;
        return { waiting: true };
      }
      await tx`delete from chess.queue where player_id in (${uid}, ${opp.player_id})`;
      const [oppP] = await tx`select ratings from chess.players where id = ${opp.player_id}`;
      const meWhite = Math.random() < 0.5;
      const white = meWhite ? uid : Number(opp.player_id), black = meWhite ? Number(opp.player_id) : uid;
      const oppR = oppP.ratings[cat] ?? 1200;
      const [g] = await tx`insert into chess.games (white, black, base_ms, white_ms, black_ms, status, rated, white_rating, black_rating)
        values (${white}, ${black}, ${base}, ${base}, ${base}, 'active', true, ${meWhite ? myR : oppR}, ${meWhite ? oppR : myR}) returning *`;
      await broadcast(`user:${opp.player_id}`, "matched", { id: g.id });
      return { game: await gameView(g) };
    });
  },

  async unqueue(uid) {
    await sql`delete from chess.queue where player_id = ${uid}`;
    return { ok: true };
  },

  async challenge(uid, b) {
    const base = Number(b.base_ms);
    if (!TIME_CONTROLS.includes(base)) throw new HttpError(400, "bad time control");
    const code = newCode();
    const [g] = await sql`insert into chess.games (code, creator, base_ms, white_ms, black_ms, status, rated)
      values (${code}, ${uid}, ${base}, ${base}, ${base}, 'waiting', false) returning *`;
    return { game: await gameView(g), web: `${SITE}/?game=${code}`, tg: `https://t.me/${BOT}?start=g_${code}` };
  },

  async accept(uid, b) {
    return sql.begin(async (tx: any) => {
      const [g] = await tx`select * from chess.games where code = ${String(b.code ?? "")} for update`;
      if (!g) throw new HttpError(404, "no such game");
      if (g.status !== "waiting" || Number(g.creator) === uid) return { game: await gameView(g) };
      const creatorWhite = Math.random() < 0.5;
      const [row] = await tx`update chess.games set white = ${creatorWhite ? g.creator : uid}, black = ${creatorWhite ? uid : g.creator},
        status = 'active', updated_at = now() where id = ${g.id} returning *`;
      await broadcast(`user:${g.creator}`, "matched", { id: row.id });
      return { game: await publish(row) };
    });
  },

  async cancel(uid, b) {
    await sql`delete from chess.games where code = ${String(b.code ?? "")} and creator = ${uid} and status = 'waiting'`;
    return { ok: true };
  },

  async game(uid, b) {
    return sql.begin(async (tx: any) => {
      const [g0] = b.id ? await tx`select * from chess.games where id = ${b.id} for update` : await tx`select * from chess.games where code = ${String(b.code ?? "")} for update`;
      if (!g0) throw new HttpError(404, "no such game");
      const g = await settle(tx, g0);
      return { game: g !== g0 ? await publish(g) : await gameView(g) };
    });
  },

  async move(uid, b) {
    return sql.begin(async (tx: any) => {
      const g = await lockGame(tx, String(b.id));
      if (!g) throw new HttpError(404, "no such game");
      if (g.status !== "active") return { game: await gameView(g), error: "over" };
      const mover = g.ply % 2 === 0 ? "w" : "b";
      if (Number(mover === "w" ? g.white : g.black) !== uid) throw new HttpError(409, "not your turn");
      if (Number(b.ply) !== g.ply) return { game: await gameView(g), error: "stale" };
      const c = runClock(g, Date.now());
      if (c.flagged) return { game: await publish(await finish(tx, g, mover === "w" ? "0-1" : "1-0", "timeout", c)) };
      const chess = new Chess();
      for (const u of g.moves.split(" ").filter(Boolean)) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const uci = String(b.uci ?? "");
      try { chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); }
      catch { throw new HttpError(400, "illegal move"); }
      const moves = (g.moves ? `${g.moves} ` : "") + uci;
      let [row] = await tx`update chess.games set moves = ${moves}, fen = ${chess.fen()}, ply = ${g.ply + 1},
        white_ms = ${c.white_ms}, black_ms = ${c.black_ms}, last_move_at = now(), updated_at = now()
        where id = ${g.id} returning *`;
      const end = outcome(chess);
      if (end) row = await finish(tx, row, end.result, end.reason);
      return { game: await publish(row) };
    });
  },

  async flag(uid, b) {
    return sql.begin(async (tx: any) => {
      const g = await lockGame(tx, String(b.id));
      if (!g) throw new HttpError(404, "no such game");
      const s = await settle(tx, g);
      return { game: s !== g ? await publish(s) : await gameView(s) };
    });
  },

  async resign(uid, b) {
    return sql.begin(async (tx: any) => {
      const g = await lockGame(tx, String(b.id));
      if (!g || g.status !== "active") return { game: g ? await gameView(g) : null };
      const isWhite = Number(g.white) === uid;
      if (!isWhite && Number(g.black) !== uid) throw new HttpError(403, "not your game");
      const row = g.ply < 2 ? await finish(tx, g, isWhite ? "0-1" : "1-0", "abort") : await finish(tx, g, isWhite ? "0-1" : "1-0", "resign", runClock(g, Date.now()));
      return { game: await publish(row) };
    });
  },

  async leaders(_uid, b) {
    const cat = ["bullet", "blitz", "rapid"].includes(b.cat) ? b.cat : "blitz";
    const rows = await sql`select * from chess.players where games_played > 0 order by (ratings->>${cat})::int desc limit 20`;
    return { cat, players: rows.map(playerView) };
  },

  async league(uid, b) {
    const week = /^\d{4}-W\d{2}$/.test(String(b.week)) ? String(b.week) : "";
    const rows = await sql`select * from (
        select p.*, case when pr.data->'xpWeek'->>'xp' ~ '^[0-9]{1,7}$' then (pr.data->'xpWeek'->>'xp')::int else 0 end as week_xp
        from chess.progress pr join chess.players p on p.id = pr.player_id
        where pr.data->'xpWeek'->>'week' = ${week}) t
      where week_xp > 0 order by week_xp desc limit 30`;
    return { week, players: rows.map((r) => ({ ...playerView(r), xp: Number(r.week_xp), you: Number(r.id) === uid })) };
  },

  async history(uid) {
    const rows = await sql`select * from chess.games where status = 'finished' and (white = ${uid} or black = ${uid}) order by updated_at desc limit 20`;
    return { games: await Promise.all(rows.map(gameView)) };
  },

  async report(uid, b) {
    const [g] = await sql`select * from chess.games where id = ${String(b.id)}`;
    if (!g || (Number(g.white) !== uid && Number(g.black) !== uid)) throw new HttpError(403, "not your game");
    const other = Number(g.white) === uid ? g.black : g.white;
    await sql`insert into chess.reports (game_id, reporter, reported, reason) values (${g.id}, ${uid}, ${other}, ${String(b.reason ?? "").slice(0, 300)})`;
    return { ok: true };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (!TOKEN) return json(req, { error: "bot token not configured" }, 503);
  try {
    // Telegram webhook
    const hook = req.headers.get("x-telegram-bot-api-secret-token");
    if (hook !== null) {
      if (hook !== (await webhookSecret(TOKEN))) return new Response("forbidden", { status: 403 });
      // Always answer Telegram with 200, or it keeps re-sending the same message.
      await onBotUpdate(await req.json()).catch((e) => console.error("bot update", e));
      return new Response("ok");
    }
    await ensureBot().catch((e) => console.error("bot setup", e));
    if (req.method !== "POST") return json(req, { ok: true, name: "edunest-chess", bot: botReady });
    const body = await req.json().catch(() => ({}));
    if (body.action === "ping") return json(req, { ok: true, bot: botReady });

    if (body.action === "login_webapp") {
      const v = await verifyWebApp(body.initData, TOKEN);
      if (!v?.user) return json(req, { error: "sign-in check failed" }, 401);
      const p = await upsertPlayer(v.user);
      const [pr] = await sql`select data from chess.progress where player_id = ${p.id}`;
      return json(req, { session: await makeSession(Number(p.id), TOKEN), player: playerView(p), progress: pr?.data ?? null, startParam: v.startParam });
    }

    const uid = await readSession(req.headers.get("x-session") ?? "", TOKEN);
    if (!uid) return json(req, { error: "signed out" }, 401);
    const fn = actions[body.action];
    if (!fn) return json(req, { error: "unknown action" }, 400);
    return json(req, await fn(uid, body));
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
    console.error(e);
    return json(req, { error: "server error" }, 500);
  }
});
