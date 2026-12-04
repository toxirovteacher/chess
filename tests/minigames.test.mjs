import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../vendor/chessjs/chess.js";
import { reach, sqIndex, sqName, huntPar, makeHunt, huntStars, pawnsReply, stopperMove, stopperWinnable, makeStopper, makeSafe, isSafeEscape, scoreStars } from "../js/minigames.js";

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test("piece movement on an empty board", () => {
  assert.equal(reach("n", sqIndex("a1"), new Set()).length, 2);
  assert.equal(reach("r", sqIndex("a1"), new Set()).length, 14);
  assert.equal(reach("b", sqIndex("d4"), new Set()).length, 13);
  assert.equal(reach("q", sqIndex("d4"), new Set()).length, 27);
  assert.deepEqual(reach("r", sqIndex("a1"), new Set([sqIndex("a3"), sqIndex("c1")])).map(sqName).sort(), ["a2", "a3", "b1", "c1"]);
});

test("Star Hunt par is exact", () => {
  assert.equal(huntPar("r", sqIndex("a1"), [sqIndex("a8")]), 1);
  assert.equal(huntPar("n", sqIndex("a1"), [sqIndex("b3"), sqIndex("c5")]), 2);
  assert.equal(huntPar("r", sqIndex("a1"), [sqIndex("a4"), sqIndex("a8")]), 2);
  const h = makeHunt("b", 4, seeded(7));
  assert.ok(h.par >= 4 && h.par < 20);
  assert.deepEqual([3, 2, 2, 1].map((m, i) => huntStars(h.par + [0, 1, 2, 3][i], h.par)), [3, 2, 2, 1]);
});

test("Pawn Stopper: pawns capture, step and promote", () => {
  assert.equal(pawnsReply(sqIndex("c5"), [sqIndex("d6")]).lost, "captured");
  assert.deepEqual(pawnsReply(sqIndex("a1"), [sqIndex("h7")]).pawns.map(sqName), ["h6"]);
  assert.equal(pawnsReply(sqIndex("a8"), [sqIndex("h2")]).lost, "promoted");
  const s = stopperMove({ kind: "r", piece: sqIndex("a1"), pawns: [sqIndex("a7")] }, sqIndex("a7"));
  assert.equal(s.won, true);
  const g = makeStopper("r", 3, seeded(11));
  assert.ok(stopperWinnable(g, 6));
});

test("Safe Square positions are legal and solvable", () => {
  const rand = seeded(3);
  for (let i = 0; i < 20; i++) {
    const p = makeSafe(Chess, rand);
    assert.ok(p, "generated");
    const g = new Chess(p.fen);
    assert.ok(g.isAttacked(p.square, "b"));
    assert.ok(g.moves({ square: p.square, verbose: true }).some((m) => isSafeEscape(Chess, p.fen, p.square, m)));
  }
});

test("mate-in-one set and score stars", () => {
  const M = JSON.parse(readFileSync(new URL("../data/mate1.json", import.meta.url)));
  assert.ok(M.length > 200);
  for (const m of M.slice(0, 50)) {
    const g = new Chess(m.fen);
    g.move({ from: m.m.slice(0, 2), to: m.m.slice(2, 4), promotion: m.m[4] });
    assert.ok(g.isCheckmate());
  }
  assert.deepEqual([0, 2, 5, 9].map(scoreStars), [0, 1, 2, 3]);
});
