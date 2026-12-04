// Pure helpers shared by pages and tests.

// Elo update: score 1 = win/solved, 0 = loss/failed.
export function ratingUpdate(r, oppR, score, k = 32) {
  const expected = 1 / (1 + 10 ** ((oppR - r) / 400));
  return Math.round(r + k * (score - expected));
}

// Classify a move by how many centipawns the mover lost compared with the engine's best.
export function classify(cpLoss, isBest = false) {
  if (isBest || cpLoss <= 10) return "best";
  if (cpLoss <= 50) return "good";
  if (cpLoss <= 100) return "inaccuracy";
  if (cpLoss <= 250) return "mistake";
  return "blunder";
}

// Engine score to centipawns from White's view. score = {cp} or {mate}, from side to move.
export function toWhiteCp(score, whiteToMove) {
  let cp = score.mate != null ? Math.sign(score.mate || -1) * (10000 - Math.abs(score.mate) * 10) : score.cp;
  return whiteToMove ? cp : -cp;
}

// Centipawns lost by the side that moved, capped so one mate swing doesn't dominate.
export function cpLossFor(moverIsWhite, beforeWhiteCp, afterWhiteCp) {
  const cap = (x) => Math.max(-1500, Math.min(1500, x));
  const before = cap(beforeWhiteCp), after = cap(afterWhiteCp);
  return Math.max(0, moverIsWhite ? before - after : after - before);
}

// Pick the next puzzle: unsolved, matching the theme, rating closest to the player's.
export function pickPuzzle(puzzles, rating, solved, theme = "all", rand = Math.random) {
  const done = new Set(solved);
  let pool = puzzles.filter((p) => !done.has(p.id) && (theme === "all" || p.themes.includes(theme)));
  if (!pool.length) pool = puzzles.filter((p) => theme === "all" || p.themes.includes(theme));
  if (!pool.length) return null;
  const target = rating + (rand() * 200 - 100);
  pool.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
  return pool[Math.floor(rand() * Math.min(5, pool.length))];
}

// Stars for a finished lesson from the number of wrong tries.
export const lessonStars = (mistakes) => (mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);

// Same puzzle for everyone on a given day.
export function dailyIndex(dateStr, n) {
  let h = 0;
  for (const c of dateStr) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % n;
}

/** Rank by rating. Players stay "new" until they have played 5 rated games. */
export const RANKS = [
  { key: "pawn", icon: "♟", min: 0 },
  { key: "knight", icon: "♞", min: 1000 },
  { key: "bishop", icon: "♝", min: 1200 },
  { key: "rook", icon: "♜", min: 1400 },
  { key: "queen", icon: "♛", min: 1600 },
  { key: "king", icon: "♚", min: 1800 },
];
export function rankOf(rating, games = 99) {
  if (games < 5) return { key: "new", icon: "☆", min: null };
  return [...RANKS].reverse().find((r) => rating >= r.min);
}
