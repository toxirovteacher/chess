import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash } from "node:crypto";
import { Chess } from "../vendor/chessjs/chess.js";
import { verifyWebApp, verifyWidget, makeSession, readSession, eloDelta, category, runClock, outcome, newCode } from "../supabase/functions/chess/lib.js";

const TOKEN = "123456:TEST-token";
const now = 1_800_000_000_000;

function signedInitData(fields) {
  const dcs = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  const hash = createHmac("sha256", secret).update(dcs).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

test("Mini App data: valid signature accepted, tampering and old data rejected", async () => {
  const fields = { auth_date: String(now / 1000 - 60), query_id: "q1", user: JSON.stringify({ id: 42, first_name: "Ali" }), start_param: "g_abc" };
  const good = signedInitData(fields);
  const r = await verifyWebApp(good, TOKEN, now);
  assert.equal(r.user.id, 42);
  assert.equal(r.startParam, "g_abc");
  assert.equal(await verifyWebApp(good.replace("Ali", "Bob"), TOKEN, now), null);
  assert.equal(await verifyWebApp(good, "other:token", now), null);
  assert.equal(await verifyWebApp(signedInitData({ ...fields, auth_date: String(now / 1000 - 200000) }), TOKEN, now), null);
  assert.equal(await verifyWebApp("", TOKEN, now), null);
});

test("Login Widget data is checked the same way", async () => {
  const d = { id: 7, first_name: "Vali", username: "vali", auth_date: now / 1000 - 10 };
  const dcs = Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const hash = createHmac("sha256", createHash("sha256").update(TOKEN).digest()).update(dcs).digest("hex");
  assert.equal((await verifyWidget({ ...d, hash }, TOKEN, now)).id, 7);
  assert.equal(await verifyWidget({ ...d, id: 8, hash }, TOKEN, now), null);
});

test("session tokens round-trip, expire, and resist forgery", async () => {
  const s = await makeSession(42, TOKEN, 30, now);
  assert.equal(await readSession(s, TOKEN, now), 42);
  assert.equal(await readSession(s, TOKEN, now + 31 * 86400e3), null);
  assert.equal(await readSession(s, "other:token", now), null);
  const [p, sig] = s.split(".");
  assert.equal(await readSession(`${p}x.${sig}`, TOKEN, now), null);
  assert.equal(await readSession("garbage", TOKEN, now), null);
});

test("ratings and categories", () => {
  assert.equal(eloDelta(1200, 1200, 1), 16);
  assert.equal(eloDelta(1200, 1200, 0.5), 0);
  assert.equal(category(60000), "bullet");
  assert.equal(category(300000), "blitz");
  assert.equal(category(600000), "rapid");
});

test("clocks start after both first moves and flag at zero", () => {
  const g = { ply: 1, white_ms: 60000, black_ms: 60000, last_move_at: new Date(now - 30000).toISOString() };
  assert.equal(runClock(g, now).black_ms, 60000);
  const g2 = { ...g, ply: 2 };
  assert.equal(runClock(g2, now).white_ms, 30000);
  assert.equal(runClock({ ...g2, white_ms: 20000 }, now).flagged, true);
});

test("outcomes and codes", () => {
  const g = new Chess();
  for (const m of ["f3", "e5", "g4", "Qh4"]) g.move(m);
  assert.deepEqual(outcome(g), { result: "0-1", reason: "checkmate" });
  assert.equal(outcome(new Chess()), null);
  assert.match(newCode(), /^[a-z2-9]{8}$/);
});
