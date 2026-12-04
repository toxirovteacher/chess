import { addXP, markDaily } from "../xp.js";
import { t } from "../i18n.js";
import { load, update } from "../store.js";
import { puzzles, esc } from "../data.js";
import { createBoard, Chess } from "../board.js";
import { sounds, playMoveSound } from "../sound.js";

const SECONDS = 180, LIVES = 3;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function render(root) {
  const P = (await puzzles()).slice().sort((a, b) => a.rating - b.rating);
  let pz = null, ply = 1, score = 0, lives = LIVES, deadline = 0, running = false, alive = true, timer = 0, order = [];

  root.innerHTML = `
    <div class="split">
      <div class="board-wrap"><div id="board" class="board"></div></div>
      <aside class="side">
        <h1>${esc(t("rush_title"))}</h1>
        <div class="rush-bar">
          <div><span>${esc(t("rush_score"))}</span><b id="score">0</b></div>
          <div><span>${esc(t("rush_lives"))}</span><b id="lives" class="lives"></b></div>
          <div><span>${esc(t("rush_time"))}</span><b id="clock">3:00</b></div>
        </div>
        <p class="lesson-text" id="task">${esc(t("rush_intro"))}</p>
        <p class="feedback" id="fb" role="status" aria-live="polite"></p>
        <p class="muted">${esc(t("rush_best"))}: <b id="best">${load().rush.best}</b></p>
        <div class="row"><button class="btn primary big" id="go">${esc(t("rush_start"))}</button>
          <a class="btn" href="#/puzzles">${esc(t("pz_title"))}</a></div>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const fb = (key, kind = "") => { $("#fb").textContent = key ? t(key) : ""; $("#fb").className = `feedback ${kind}`; };
  const showLives = () => { $("#lives").textContent = "♥".repeat(lives) + "♡".repeat(LIVES - lives); };
  showLives();

  const board = createBoard($("#board"), {
    canMove: () => running && pz && ply % 2 === 1,
    onMove: (move, game) => {
      const uci = move.from + move.to + (move.promotion || "");
      const last = ply === pz.moves.length - 1;
      if (uci !== pz.moves[ply] && !(last && game.isCheckmate())) {
        sounds.bad();
        lives--; showLives();
        fb("pz_wrong", "bad");
        if (lives <= 0) end("rush_no_lives"); else setTimeout(nextPuzzle, 400);
        return true;
      }
      playMoveSound(move, game);
      ply++;
      if (ply >= pz.moves.length) {
        score++; $("#score").textContent = score;
        sounds.good(); fb("pz_solved", "good");
        setTimeout(nextPuzzle, 350);
        return true;
      }
      setTimeout(async () => {
        await wait(200);
        if (!running || !alive) return;
        const m = await board.play(pz.moves[ply]);
        playMoveSound(m, board.game);
        ply++;
      }, 0);
      return true;
    },
  });

  // Puzzles get harder as the score climbs: start easy, move through the list.
  function pick() {
    const want = Math.min(order.length - 1, Math.floor(score * 1.6) + Math.floor(Math.random() * 4));
    return order.splice(Math.max(0, want), 1)[0];
  }
  async function nextPuzzle() {
    if (!running || !alive) return;
    pz = pick(); ply = 0;
    if (!pz) return end("rush_time_up");
    const solver = new Chess(pz.fen).turn() === "w" ? "b" : "w";
    board.clear();
    await board.orient(solver);
    await board.set(pz.fen, null, false);
    $("#task").textContent = t("pz_find", { side: t(solver === "w" ? "pz_white" : "pz_black") });
    await wait(300);
    if (!running || !alive) return;
    const m = await board.play(pz.moves[0]);
    playMoveSound(m, board.game);
    ply = 1;
  }
  function tick() {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    $("#clock").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (left <= 0) end("rush_time_up");
  }
  function end(key) {
    if (!running) return;
    running = false;
    clearInterval(timer);
    sounds.end();
    let best = false;
    update((s) => { if (score > s.rush.best) { s.rush.best = score; best = true; } });
    addXP(score * 3);
    $("#best").textContent = load().rush.best;
    $("#task").textContent = `${t(key)} ${t("rush_score")}: ${score}`;
    fb(best ? "rush_new_best" : "", "good");
    $("#go").textContent = t("rush_again");
    $("#go").hidden = false;
  }
  $("#go").onclick = () => {
    order = P.slice(); score = 0; lives = LIVES; running = true;
    $("#score").textContent = "0"; showLives(); fb("");
    $("#go").hidden = true;
    deadline = Date.now() + SECONDS * 1000;
    clearInterval(timer); timer = setInterval(tick, 250);
    nextPuzzle();
  };

  return () => { alive = false; running = false; clearInterval(timer); board.destroy(); };
}
