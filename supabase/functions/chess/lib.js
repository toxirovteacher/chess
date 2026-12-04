// Pure helpers for the chess function. Plain JS so both Deno (server) and Node (tests) can run them.
const enc = new TextEncoder();

const b64u = (buf) => {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytes = (x) => (typeof x === "string" ? enc.encode(x) : new Uint8Array(x));

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, bytes(msg));
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const checkString = (entries) => entries.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("\n");

/** Telegram Mini App launch data. Returns {user, startParam} or null. */
export async function verifyWebApp(initData, botToken, now = Date.now(), maxAgeS = 86400) {
  if (typeof initData !== "string" || !initData) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const secret = await hmac("WebAppData", botToken);
  const calc = hex(await hmac(secret, checkString([...p.entries()])));
  if (!safeEqual(calc, hash)) return null;
  const authDate = Number(p.get("auth_date"));
  if (!authDate || now / 1000 - authDate > maxAgeS) return null;
  try {
    const user = JSON.parse(p.get("user") || "null");
    return user?.id ? { user, startParam: p.get("start_param") || null } : null;
  } catch {
    return null;
  }
}

/** Telegram Login Widget data (website). Returns the user or null. */
export async function verifyWidget(data, botToken, now = Date.now(), maxAgeS = 86400) {
  if (!data || typeof data !== "object" || !data.hash || !data.id) return null;
  const entries = Object.entries(data).filter(([k, v]) => k !== "hash" && v !== undefined && v !== null).map(([k, v]) => [k, String(v)]);
  const secret = await crypto.subtle.digest("SHA-256", bytes(botToken));
  const calc = hex(await hmac(secret, checkString(entries)));
  if (!safeEqual(calc, String(data.hash))) return null;
  if (!Number(data.auth_date) || now / 1000 - Number(data.auth_date) > maxAgeS) return null;
  return { id: Number(data.id), first_name: data.first_name || "", last_name: data.last_name, username: data.username, photo_url: data.photo_url };
}

/** Signed session token: payload.signature, key derived from the bot token. */
export async function makeSession(uid, botToken, days = 30, now = Date.now()) {
  const key = await hmac("edunest-chess-session", botToken);
  const payload = b64u(enc.encode(JSON.stringify({ uid, exp: Math.floor(now / 1000) + days * 86400 })));
  return `${payload}.${b64u(await hmac(key, payload))}`;
}

export async function readSession(token, botToken, now = Date.now()) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const key = await hmac("edunest-chess-session", botToken);
  if (!safeEqual(b64u(await hmac(key, payload)), sig)) return null;
  try {
    const s = payload.replace(/-/g, "+").replace(/_/g, "/");
    const data = JSON.parse(atob(s + "=".repeat((4 - (s.length % 4)) % 4)));
    return data.exp > now / 1000 ? Number(data.uid) : null;
  } catch {
    return null;
  }
}

export const webhookSecret = async (botToken) => hex(await hmac("edunest-chess-webhook", botToken)).slice(0, 48);

export const category = (baseMs) => (baseMs <= 60000 ? "bullet" : baseMs <= 300000 ? "blitz" : "rapid");
export const TIME_CONTROLS = [60000, 180000, 300000, 600000];

/** Elo change for player A (score 1/0.5/0); B gets the opposite. */
export function eloDelta(ra, rb, score, k = 32) {
  const ea = 1 / (1 + 10 ** ((rb - ra) / 400));
  return Math.round(k * (score - ea));
}

/** Clocks at time `now`. Clocks start once both sides have made a move. */
export function runClock(g, now) {
  const mover = g.ply % 2 === 0 ? "w" : "b";
  let w = g.white_ms, b = g.black_ms;
  if (g.ply >= 2 && g.last_move_at) {
    const el = now - new Date(g.last_move_at).getTime();
    if (mover === "w") w -= el; else b -= el;
  }
  return { white_ms: Math.max(0, Math.round(w)), black_ms: Math.max(0, Math.round(b)), mover, flagged: (mover === "w" ? w : b) <= 0 };
}

/** Result of a finished chess.js game, or null if it goes on. */
export function outcome(game) {
  if (game.isCheckmate()) return { result: game.turn() === "w" ? "0-1" : "1-0", reason: "checkmate" };
  if (game.isStalemate()) return { result: "1/2-1/2", reason: "stalemate" };
  if (game.isInsufficientMaterial()) return { result: "1/2-1/2", reason: "material" };
  if (game.isThreefoldRepetition()) return { result: "1/2-1/2", reason: "repetition" };
  if (game.isDraw()) return { result: "1/2-1/2", reason: "fifty" };
  return null;
}

/** Short friend-challenge code without look-alike characters. */
export function newCode(rand = Math.random) {
  const A = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += A[Math.floor(rand() * A.length)];
  return s;
}
