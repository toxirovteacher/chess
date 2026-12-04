import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../vendor/chessjs/chess.js";
import { DICT } from "../js/i18n.js";
import { load, save, defaults, KEY } from "../js/store.js";
import { ratingUpdate, classify, toWhiteCp, cpLossFor, pickPuzzle, lessonStars, dailyIndex } from "../js/logic.js";

const memStore = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
};

test("every text key exists in English and Uzbek", () => {
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.uz).sort());
  for (const [k, v] of Object.entries(DICT.uz)) assert.ok(v.length > 0, k);
});

test("store survives corrupt or old data", () => {
  assert.deepEqual(load(memStore({ [KEY]: "{not json" })), defaults());
  assert.deepEqual(load(memStore({ [KEY]: JSON.stringify({ v: 0, x: 1 }) })), defaults());
  const bad = load(memStore({ [KEY]: JSON.stringify({ v: 1, puzzle: { rating: "x" }, games: 5 }) }));
  assert.equal(bad.puzzle.rating, 1200);
  assert.deepEqual(bad.games, []);
});

test("store round-trips", () => {
  const st = memStore();
  const s = defaults(); s.lessons["l1-board"] = 3; s.lang = "uz";
  save(s, st);
  assert.deepEqual(load(st), s);
});

test("rating: equal win gains 16, equal loss drops 16", () => {
  assert.equal(ratingUpdate(1200, 1200, 1), 1216);
  assert.equal(ratingUpdate(1200, 1200, 0), 1184);
});

test("classify cut-offs", () => {
  assert.equal(classify(5), "best");
  assert.equal(classify(300, true), "best");
  assert.equal(classify(40), "good");
  assert.equal(classify(90), "inaccuracy");
  assert.equal(classify(200), "mistake");
  assert.equal(classify(400), "blunder");
});

test("engine scores convert to White's view and cap mate swings", () => {
  assert.equal(toWhiteCp({ cp: 50 }, false), -50);
  assert.ok(toWhiteCp({ mate: 2 }, true) > 9000);
  assert.ok(toWhiteCp({ mate: -1 }, true) < -9000);
  assert.equal(cpLossFor(true, 100, -9990), 1600);
  assert.equal(cpLossFor(false, 100, 300), 200);
});

test("puzzle picking respects theme and skips solved", () => {
  const P = [{ id: "a", rating: 1200, themes: ["fork"] }, { id: "b", rating: 1210, themes: ["mate"] }];
  assert.equal(pickPuzzle(P, 1200, ["a"], "all", () => 0.5).id, "b");
  assert.equal(pickPuzzle(P, 1200, [], "mate", () => 0.5).id, "b");
  assert.equal(pickPuzzle(P, 1200, [], "pin", () => 0.5), null);
});

test("stars and daily index", () => {
  assert.deepEqual([0, 1, 2, 3].map(lessonStars), [3, 2, 2, 1]);
  assert.equal(dailyIndex("2026-12-04", 1000), dailyIndex("2026-12-04", 1000));
});

const playUci = (g, uci) => g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

test("every lesson step is a legal position and its expected moves work", () => {
  const lessons = [1, 2].flatMap((n) => JSON.parse(readFileSync(new URL(`../data/lessons/level${n}.json`, import.meta.url))));
  assert.equal(lessons.length, 16);
  assert.equal(new Set(lessons.map((l) => l.id)).size, 16);
  for (const L of lessons) {
    assert.ok(L.title.en && L.title.uz, L.id);
    for (const s of L.steps) {
      const g = new Chess(s.fen);
      assert.ok(s.text.en && s.text.uz, `${L.id} text`);
      for (const u of s.expect ?? []) assert.ok(playUci(new Chess(s.fen), u), `${L.id} ${u}`);
      if (s.goal === "mate") assert.ok(g.moves({ verbose: true }).some((m) => { const h = new Chess(s.fen); h.move(m); return h.isCheckmate(); }), `${L.id} mate`);
      if (s.goal === "check") assert.ok(g.moves().some((m) => m.includes("+")), `${L.id} check`);
    }
  }
});

test("every puzzle's solution line is legal", () => {
  const P = JSON.parse(readFileSync(new URL("../data/puzzles.json", import.meta.url)));
  assert.ok(P.length >= 1000);
  for (const p of P) {
    const g = new Chess(p.fen);
    for (const u of p.moves) assert.ok(playUci(g, u), `${p.id} ${u}`);
  }
});

test("account progress merges with device progress, keeping the best", async () => {
  const { mergeProgress } = await import("../js/net.js");
  const local = defaults(); local.lessons = { a: 1 }; local.games = [{ date: 1 }]; local.rush.best = 5;
  const remote = defaults(); remote.lessons = { a: 3, b: 2 }; remote.games = [{ date: 1 }, { date: 2 }]; remote.puzzle.solved = ["x"]; remote.puzzle.rating = 1300;
  const m = mergeProgress(local, remote);
  assert.deepEqual(m.lessons, { a: 3, b: 2 });
  assert.equal(m.games.length, 2);
  assert.equal(m.puzzle.rating, 1300);
  assert.equal(m.rush.best, 5);
  assert.equal(mergeProgress(local, null), local);
});

test("mergeProgress keeps the newer week, streak and best mini-game stars", async () => {
  const { mergeProgress } = await import("../js/net.js");
  const { defaults } = await import("../js/store.js");
  const local = defaults();
  local.xp = 50; local.xpWeek = { week: "2026-W49", xp: 50 }; local.streak = { days: 2, last: "2026-12-03" }; local.mini = { hunt: 1 };
  const remote = { ...defaults(), xp: 80, xpWeek: { week: "2026-W49", xp: 80 }, streak: { days: 3, last: "2026-12-04" }, mini: { hunt: 3, stop: 2 } };
  const out = mergeProgress(local, remote);
  assert.equal(out.xp, 80); assert.deepEqual(out.xpWeek, { week: "2026-W49", xp: 80 });
  assert.deepEqual(out.streak, { days: 3, last: "2026-12-04" }); assert.deepEqual(out.mini, { hunt: 3, stop: 2 });
});

test("ranks follow rating, new players are unranked", async () => {
  const { rankOf } = await import("../js/logic.js");
  assert.equal(rankOf(1500, 2).key, "new");
  assert.equal(rankOf(950, 10).key, "pawn");
  assert.equal(rankOf(1200, 10).key, "bishop");
  assert.equal(rankOf(1399, 10).key, "bishop");
  assert.equal(rankOf(1850, 10).key, "king");
});
