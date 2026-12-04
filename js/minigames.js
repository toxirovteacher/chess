// Mini-game rules, generators and solvers. Pure logic: no DOM, so it can be tested in Node.
// Squares are 0..63: index = file + 8 * rank (a1 = 0, h8 = 63).

export const sqName = (i) => "abcdefgh"[i % 8] + (Math.floor(i / 8) + 1);
export const sqIndex = (s) => "abcdefgh".indexOf(s[0]) + 8 * (Number(s[1]) - 1);
const F = (i) => i % 8, R = (i) => Math.floor(i / 8);
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

const DIRS = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
};
DIRS.q = [...DIRS.r, ...DIRS.b];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

/** Squares a white piece ("n","b","r","q") on `from` can reach; `blockers` is a Set of occupied squares it may capture but not pass. */
export function reach(piece, from, blockers) {
  const out = [];
  const f0 = F(from), r0 = R(from);
  if (piece === "n") {
    for (const [df, dr] of KNIGHT) if (onBoard(f0 + df, r0 + dr)) out.push(f0 + df + 8 * (r0 + dr));
    return out;
  }
  for (const [df, dr] of DIRS[piece]) {
    let f = f0 + df, r = r0 + dr;
    while (onBoard(f, r)) {
      const s = f + 8 * r;
      out.push(s);
      if (blockers.has(s)) break;
      f += df; r += dr;
    }
  }
  return out;
}

// ---------- Star Hunt: capture every target pawn in as few moves as possible ----------

/** Fewest moves to capture all targets (exact breadth-first search over position + remaining targets). */
export function huntPar(piece, start, targets) {
  const idx = new Map(targets.map((t, i) => [t, i]));
  const full = (1 << targets.length) - 1;
  const key = (pos, mask) => pos * 64 + mask;
  const seen = new Set([key(start, full)]);
  let frontier = [[start, full]], depth = 0;
  while (frontier.length && depth < 40) {
    depth++;
    const next = [];
    for (const [pos, mask] of frontier) {
      const blockers = new Set(targets.filter((_, i) => mask & (1 << i)));
      for (const s of reach(piece, pos, blockers)) {
        const m = idx.has(s) && mask & (1 << idx.get(s)) ? mask & ~(1 << idx.get(s)) : mask;
        if (m === 0) return depth;
        const k = key(s, m);
        if (!seen.has(k)) { seen.add(k); next.push([s, m]); }
      }
    }
    frontier = next;
  }
  return Infinity;
}

export function makeHunt(piece, count, rand = Math.random) {
  for (;;) {
    const start = Math.floor(rand() * 64);
    const color = (F(start) + R(start)) % 2;
    const pool = [...Array(64).keys()].filter((s) => s !== start && (piece !== "b" || (F(s) + R(s)) % 2 === color));
    const targets = [];
    while (targets.length < count) {
      const s = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      targets.push(s);
    }
    const par = huntPar(piece, start, targets);
    if (par !== Infinity && par >= count) return { piece, start, targets, par };
  }
}

export const huntStars = (moves, par) => (moves <= par ? 3 : moves <= par + 2 ? 2 : 1);

// ---------- Pawn Stopper: catch the pawns before they reach the first rank ----------

/** Pawns' reply after the white piece moved to `piece`: each pawn captures the piece if it can, else steps down. */
export function pawnsReply(piece, pawns) {
  for (const p of pawns) {
    const f = F(p), r = R(p);
    if (r - 1 >= 0 && [f - 1, f + 1].some((ff) => ff >= 0 && ff < 8 && ff + 8 * (r - 1) === piece)) return { lost: "captured", pawns };
  }
  const occupied = new Set([piece, ...pawns]);
  const moved = pawns.map((p) => (occupied.has(p - 8) ? p : p - 8));
  if (moved.some((p) => R(p) === 0)) return { lost: "promoted", pawns: moved };
  return { lost: null, pawns: moved };
}

/** Apply a white move; returns the new state and whether it won or lost. */
export function stopperMove(state, to) {
  const pawns = state.pawns.filter((p) => p !== to);
  if (!pawns.length) return { ...state, piece: to, pawns, won: true };
  const r = pawnsReply(to, pawns);
  return { ...state, piece: to, pawns: r.pawns, lost: r.lost };
}

/** Can White still win from here within `depth` moves? */
export function stopperWinnable(state, depth) {
  if (depth <= 0) return false;
  for (const to of reach(state.kind, state.piece, new Set(state.pawns))) {
    const s = stopperMove(state, to);
    if (s.won) return true;
    if (!s.lost && stopperWinnable(s, depth - 1)) return true;
  }
  return false;
}

export function makeStopper(kind, count, rand = Math.random) {
  for (let tries = 0; tries < 500; tries++) {
    const files = [...Array(8).keys()].sort(() => rand() - 0.5).slice(0, count);
    const pawns = files.map((f) => f + 8 * (5 + Math.floor(rand() * 2)));
    const piece = Math.floor(rand() * 8) + 8 * Math.floor(rand() * 2);
    const state = { kind, piece, pawns };
    if (pawns.includes(piece)) continue;
    if (stopperWinnable(state, count + 3)) return state;
  }
  return { kind, piece: 0, pawns: [8 * 6 + 7] };
}

// ---------- Safe Square: move the attacked piece to a square no enemy attacks ----------

/** Build a position for chess.js: a white piece attacked by black pieces, with at least one safe escape. */
export function makeSafe(Chess, rand = Math.random) {
  const kinds = ["n", "b", "r", "q"];
  const attackers = ["n", "b", "r", "p"];
  for (let tries = 0; tries < 2000; tries++) {
    const g = new Chess();
    g.clear();
    const free = [...Array(64).keys()];
    const take = () => sqName(free.splice(Math.floor(rand() * free.length), 1)[0]);
    g.put({ type: "k", color: "w" }, take());
    g.put({ type: "k", color: "b" }, take());
    const piece = kinds[Math.floor(rand() * kinds.length)];
    const sq = take();
    g.put({ type: piece, color: "w" }, sq);
    const n = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const a = attackers[Math.floor(rand() * attackers.length)];
      const s = take();
      if (a === "p" && (s[1] === "1" || s[1] === "8")) continue;
      g.put({ type: a, color: "b" }, s);
    }
    let fen = g.fen();
    try { g.load(fen); } catch { continue; }
    if (g.inCheck() || !g.isAttacked(sq, "b")) continue;
    const g2 = new Chess(fen.replace(" w ", " b "));
    if (g2.inCheck()) continue;
    const safe = g.moves({ square: sq, verbose: true }).filter((m) => {
      const h = new Chess(fen);
      h.move(m);
      return !h.isAttacked(m.to, "b") && !m.captured;
    });
    if (safe.length >= 1 && safe.length <= 6) return { fen, square: sq };
  }
  return null;
}

/** Was the move a correct escape? (the piece moved and its new square is not attacked) */
export function isSafeEscape(Chess, fen, square, move) {
  if (move.from !== square) return false;
  const h = new Chess(fen);
  try { h.move({ from: move.from, to: move.to, promotion: move.promotion }); } catch { return false; }
  return !h.isAttacked(move.to, "b");
}

export const scoreStars = (score) => (score >= 8 ? 3 : score >= 5 ? 2 : score >= 2 ? 1 : 0);
