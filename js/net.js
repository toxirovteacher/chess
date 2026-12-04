// Talks to the EduNest Chess server: Telegram sign-in, progress sync and live games.
import { load, save, onSaved } from "./store.js";

export const FN_URL = "https://tuffyskazbkbezsghgtk.supabase.co/functions/v1/chess";
const SESSION_KEY = "edunest-chess-session";

let session = null;
try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { session = null; }
const listeners = new Set();
export const onAuth = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn(session?.player ?? null));

export const me = () => session?.player ?? null;
export const signedIn = () => !!session?.token;

function setSession(s) {
  session = s;
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch { /* blocked */ }
  emit();
}
export const signOut = () => setSession(null);

export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export async function api(action, body = {}) {
  let r;
  try {
    r = await fetch(FN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(session?.token ? { "x-session": session.token } : {}) },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new ApiError(0, "offline");
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && action !== "login_webapp" && action !== "login_widget") signOut();
  if (!r.ok) throw new ApiError(r.status, data.error || "error");
  return data;
}

// Combine progress from this device and from the account, keeping the best of both.
export function mergeProgress(local, remote) {
  if (!remote || remote.v !== 1) return local;
  const out = structuredClone(local);
  for (const [id, stars] of Object.entries(remote.lessons || {})) out.lessons[id] = Math.max(out.lessons[id] || 0, stars);
  const rp = remote.puzzle || {};
  if ((rp.solved?.length || 0) > (out.puzzle.solved?.length || 0)) out.puzzle = { ...out.puzzle, ...rp };
  out.puzzle.best = Math.max(out.puzzle.best || 0, rp.best || 0);
  const seen = new Set(out.games.map((g) => g.date));
  out.games = [...out.games, ...(remote.games || []).filter((g) => !seen.has(g.date))].sort((a, b) => a.date - b.date).slice(-50);
  out.rush = { best: Math.max(out.rush?.best || 0, remote.rush?.best || 0) };
  out.xp = Math.max(out.xp || 0, remote.xp || 0);
  const rw = remote.xpWeek;
  if (rw?.week && (rw.week > out.xpWeek.week || (rw.week === out.xpWeek.week && rw.xp > out.xpWeek.xp))) out.xpWeek = { week: rw.week, xp: rw.xp };
  const rs = remote.streak;
  if (rs?.last && (rs.last > out.streak.last || (rs.last === out.streak.last && rs.days > out.streak.days))) out.streak = { days: rs.days, last: rs.last };
  for (const [k, v] of Object.entries(remote.mini || {})) if (typeof v === "number") out.mini[k] = Math.max(out.mini[k] || 0, v);
  return out;
}

async function afterLogin(res) {
  setSession({ token: res.session, player: res.player });
  const merged = mergeProgress(load(), res.progress);
  save(merged);
  pushSoon(merged, 0);
  return res;
}

export const loginWebApp = (initData) => api("login_webapp", { initData }).then(afterLogin);
export const loginWidget = (data) => api("login_widget", { data }).then(afterLogin);

export async function refreshMe() {
  if (!signedIn()) return null;
  const r = await api("me");
  setSession({ ...session, player: r.player });
  return r;
}

// Send progress to the account a moment after it changes.
let timer = 0;
function pushSoon(state, delay = 2000) {
  if (!signedIn()) return;
  clearTimeout(timer);
  timer = setTimeout(() => api("sync", { data: state }).catch(() => {}), delay);
}
onSaved((state) => pushSoon(state));

/** This week's league table (top players by XP this week). */
export const league = (week) => api("league", { week });

/** Wake the server once per visit so the Telegram bot finishes its own setup. */
export function wakeServer() {
  try { if (sessionStorage.getItem("edunest-chess-woke")) return; sessionStorage.setItem("edunest-chess-woke", "1"); } catch {}
  fetch(FN_URL, { method: "POST", headers: { "content-type": "application/json" }, body: '{"action":"ping"}' }).catch(() => {});
}
