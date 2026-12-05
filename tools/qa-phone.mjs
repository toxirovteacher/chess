// Full-screen QA: every route at three phone widths, signed in with a simulated server.
// Run with a local server on :8123 (python3 -m http.server 8123) and Playwright installed: node tools/qa-phone.mjs
import { chromium } from "playwright";
import { Chess } from "../vendor/chessjs/chess.js";
const cg = new Chess();
const W = [360, 390, 412], H = 780;
const me = { id: 1, name: "A'zamjon Toxirov", ratings: { bullet: 1200, blitz: 1200, rapid: 1200 }, games: 0 };
const opp = { id: 2, name: "Azizbek Toxirov", ratings: { bullet: 1210, blitz: 1190, rapid: 1200 }, games: 3 };
const moves = "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 b1c3 f8c5 d2d3 d7d6 c1g5 h7h6 g5f6 d8f6 c3d5 f6d8 c2c3 a7a6 d1b3 e8g8 h2h3 c6a5";
for (const u of "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 b1c3 f8c5 d2d3 d7d6 c1g5 h7h6 g5f6 d8f6 c3d5 f6d8 c2c3 a7a6 d1b3 e8g8 h2h3 c6a5".split(" ")) cg.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
const FEN = cg.fen();
const game = (status = "active", extra = {}) => ({ id: "11111111-2222-3333-4444-555555555555", white: me, black: opp, creator: null, base_ms: 300000, white_ms: 241000, black_ms: 233000,
  moves, fen: FEN, ply: 22, status, result: status === "finished" ? "1-0" : null, reason: status === "finished" ? "resign" : null, rated: true,
  white_rating: 1200, black_rating: 1190, white_delta: status === "finished" ? 16 : null, black_delta: status === "finished" ? -16 : null,
  server_now: Date.now(), clock_running: status === "active", ...extra });
let finishedMode = false;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const problems = [];
for (const w of W) {
  const ctx = await b.newContext({ viewport: { width: w, height: H }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([m]) => { localStorage.setItem("edunest-chess-session", JSON.stringify({ token: "x.y", player: m })); }, [me]);
  await ctx.route("**/functions/v1/chess", async (route) => {
    let body = {}; try { body = JSON.parse(route.request().postData() || "{}"); } catch {}
    const a = body.action;
    const r = a === "me" ? { player: me, progress: null, active: null }
      : a === "game" ? { game: game(finishedMode ? "finished" : "active") }
      : a === "leaders" ? { cat: "blitz", players: [me, opp] }
      : a === "league" ? { week: body.week, players: [{ ...opp, xp: 120 }, { ...me, xp: 30, you: true }] }
      : a === "history" ? { games: [game("finished")] }
      : { ok: true };
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(r) });
  });
  await ctx.route("**/realtime/**", (r) => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const routes = ["home", "online", "play", "puzzles", "rush", "learn", "lesson/l1-board", "games", "games/hunt", "games/stop", "games/sprint", "games/safe", "profile", "game/11111111-2222-3333-4444-555555555555", "game/11111111-2222-3333-4444-555555555555#finished", "review/last"];
  for (const r of routes) {
    finishedMode = r.endsWith("#finished");
    await p.goto(`http://localhost:8123/#/${r.replace("#finished", "")}`);
    if (finishedMode) await p.reload();
    await p.waitForTimeout(1300);
    if (r === "play") { await p.tap("#startgame"); await p.waitForTimeout(1500); }
    const m = await p.evaluate(() => {
      const vw = innerWidth, out = [];
      for (const el of document.querySelectorAll("#view *")) {
        const rc = el.getBoundingClientRect();
        if (rc.width && (rc.right > vw + 1 || rc.left < -1) && !el.closest(".movelist.strip,.chips,.tabs,.games")) out.push(`${el.tagName}.${[...el.classList].join(".")} ${Math.round(rc.left)}-${Math.round(rc.right)}`);
      }
      for (const el of document.querySelectorAll(".split, .split > *, .game-col, .board-wrap, #board, .side, .panel")) {
        const rc = el.getBoundingClientRect();
        if (rc.width > vw + 1 || rc.right > vw + 1) out.push(`WIDE ${el.tagName}.${[...el.classList].join(".")} w${Math.round(rc.width)} r${Math.round(rc.right)}`);
      }
      const bd = document.querySelector("#board");
      if (bd && bd.offsetParent) { const r = bd.getBoundingClientRect(); if (r.width < vw * 0.6) out.push(`SMALL board w${Math.round(r.width)}`); }
      return { sw: document.documentElement.scrollWidth, vw, out: out.slice(0, 4) };
    });
    if (m.sw > m.vw + 1 || m.out.length) problems.push(`${w}px ${r}: page ${m.sw}/${m.vw} ${m.out.join(" | ")}`);
    if (w === 390) await p.screenshot({ path: `/tmp/qa-${r.replace(/[\/#]/g, "-")}.png` });
  }
  if (errs.length) problems.push(`${w}px errors: ${[...new Set(errs)].join(" | ")}`);
  await ctx.close();
}
console.log(problems.length ? problems.join("\n") : "no layout problems");
await b.close();
