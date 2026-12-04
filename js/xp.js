// Points (XP), daily streak, daily challenge and a small "+10" toast.
import { update, load } from "./store.js";
import { t } from "./i18n.js";

const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ISO week like "2026-W49" (leagues reset every Monday). */
export function weekKey(d = new Date()) {
  const t0 = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t0.getUTCDay() || 7;
  t0.setUTCDate(t0.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t0.getUTCFullYear(), 0, 1));
  return `${t0.getUTCFullYear()}-W${pad(Math.ceil(((t0 - y0) / 864e5 + 1) / 7))}`;
}

/** Update streak and weekly points in a state object (pure, for tests). */
export function applyXP(s, n, now = new Date()) {
  const today = dayKey(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  s.xp += n;
  const wk = weekKey(now);
  if (s.xpWeek.week !== wk) s.xpWeek = { week: wk, xp: 0 };
  s.xpWeek.xp += n;
  if (s.streak.last !== today) s.streak = { days: s.streak.last === dayKey(y) ? s.streak.days + 1 : 1, last: today };
  if (s.daily.date !== today) s.daily = { date: today, puzzle: false, game: false, rewarded: false };
  return s;
}

export function toast(text) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("go"), 1400);
  setTimeout(() => el.remove(), 1900);
}

export function addXP(n) {
  if (!n) return;
  update((s) => applyXP(s, n));
  toast(`+${n} XP`);
}

/** Mark part of today's challenge done ("puzzle" or "game"); both done = +30 XP once. */
export function markDaily(kind) {
  let bonus = false;
  update((s) => {
    applyXP(s, 0);
    s.daily[kind] = true;
    if (s.daily.puzzle && s.daily.game && !s.daily.rewarded) { s.daily.rewarded = true; bonus = true; }
  });
  if (bonus) setTimeout(() => { addXP(30); toast(t("daily_done")); }, 600);
}

export const streakNow = () => {
  const s = load();
  const y = new Date(); y.setDate(y.getDate() - 1);
  return s.streak.last === dayKey() || s.streak.last === dayKey(y) ? s.streak.days : 0;
};
