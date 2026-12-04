// Progress kept on this device under one localStorage key.
export const KEY = "edunest-chess-v1";
export const BOARDS = ["edunest", "green", "brown", "blue"];
export const PIECES = ["standard", "staunty"];

export function defaults() {
  return {
    v: 2,
    lang: null,
    puzzle: { rating: 1200, solved: [], streak: 0, best: 0 },
    lessons: {},
    games: [],
    settings: { board: "edunest", pieces: "standard", sound: true },
    rush: { best: 0 },
    xp: 0,
    xpWeek: { week: "", xp: 0 },
    streak: { days: 0, last: "" },
    daily: { date: "", puzzle: false, game: false, rewarded: false },
    mini: {},
  };
}

function merge(base, data) {
  if (!data || typeof data !== "object" || (data.v !== 1 && data.v !== 2)) return base;
  const p = data.puzzle && typeof data.puzzle === "object" ? data.puzzle : {};
  return {
    v: 2,
    lang: data.lang === "en" || data.lang === "uz" ? data.lang : null,
    puzzle: {
      rating: Number.isFinite(p.rating) ? p.rating : base.puzzle.rating,
      solved: Array.isArray(p.solved) ? p.solved.slice(-2000) : [],
      streak: Number.isFinite(p.streak) ? p.streak : 0,
      best: Number.isFinite(p.best) ? p.best : 0,
    },
    lessons: data.lessons && typeof data.lessons === "object" ? data.lessons : {},
    games: Array.isArray(data.games) ? data.games.slice(-50) : [],
    settings: {
      // v2 introduced the EduNest navy board; move everyone onto it once.
      board: (data.v ?? 1) < 2 ? "edunest" : BOARDS.includes(data.settings?.board) ? data.settings.board : base.settings.board,
      pieces: PIECES.includes(data.settings?.pieces) ? data.settings.pieces : base.settings.pieces,
      sound: data.settings?.sound !== false,
    },
    rush: { best: Number.isFinite(data.rush?.best) ? data.rush.best : 0 },
    xp: Number.isFinite(data.xp) ? data.xp : 0,
    xpWeek: typeof data.xpWeek?.week === "string" && Number.isFinite(data.xpWeek?.xp) ? data.xpWeek : { week: "", xp: 0 },
    streak: Number.isFinite(data.streak?.days) && typeof data.streak?.last === "string" ? data.streak : { days: 0, last: "" },
    daily: typeof data.daily?.date === "string" ? { date: data.daily.date, puzzle: !!data.daily.puzzle, game: !!data.daily.game, rewarded: !!data.daily.rewarded } : base.daily,
    mini: data.mini && typeof data.mini === "object" ? data.mini : {},
  };
}

export function load(storage = globalThis.localStorage) {
  try {
    return merge(defaults(), JSON.parse(storage?.getItem(KEY) ?? "null"));
  } catch {
    return defaults();
  }
}

let savedHook = null;
export const onSaved = (fn) => { savedHook = fn; };

export function save(state, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  if (storage === globalThis.localStorage) savedHook?.(state);
}

export function update(fn, storage = globalThis.localStorage) {
  const s = load(storage);
  fn(s);
  save(s, storage);
  return s;
}
