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
