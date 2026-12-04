import { addXP, markDaily } from "../xp.js";
import { t } from "../i18n.js";
import { load, update } from "../store.js";
import { puzzles, esc } from "../data.js";
import { createBoard, Chess, ARROW_TYPE } from "../board.js";
import { sounds, playMoveSound } from "../sound.js";
import { pickPuzzle, ratingUpdate } from "../logic.js";

const THEMES = ["all", "mate", "fork", "pin", "sacrifice", "endgame"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function render(root, [startId]) {
  const P = await puzzles();
  let theme = "all", pz = null, ply = 1, failed = false, finished = false, alive = true;

  root.innerHTML = `
    <div class="split">
      <div class="board-wrap"><div id="board" class="board"></div></div>
      <aside class="side">
        <div class="title-row"><h1>${esc(t("pz_title"))}</h1><a class="btn small-btn" href="#/rush">⚡ ${esc(t("rush_title"))}</a></div>
        <div class="rating-box"><span>${esc(t("pz_your_rating"))}</span><b id="rating"></b><em id="delta"></em></div>
        <div class="chips" id="chips">${THEMES.map((k) => `<button class="chip" data-k="${k}">${esc(t("pz_theme_" + k))}</button>`).join("")}</div>
        <p class="lesson-text" id="task"></p>
        <p class="muted" id="prating"></p>
        <p class="feedback" id="fb" role="status" aria-live="polite"></p>
        <div class="row">
          <button class="btn" id="solution">${esc(t("pz_solution"))}</button>
          <button class="btn primary" id="next">${esc(t("pz_next"))}</button>
        </div>
        <p class="muted small">${esc(t("pz_source"))}</p>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);

  const board = createBoard($("#board"), {
    canMove: () => pz && !finished && ply % 2 === 1,
    onMove: async (move, game) => {
      const want = pz.moves[ply];
      const uci = move.from + move.to + (move.promotion || "");
      const last = ply === pz.moves.length - 1;
      if (uci !== want && !(last && game.isCheckmate())) {
        sounds.bad();
        fb("pz_wrong", "bad");
        if (!failed) { failed = true; score(0); }
        return false;
      }
      playMoveSound(move, game);
      ply++;
      if (ply >= pz.moves.length) return solvedNow(), true;
      fb("pz_correct", "good");
      setTimeout(async () => {
        if (!alive) return;
        await wait(250);
        const m = await board.play(pz.moves[ply]);
        playMoveSound(m, board.game);
        ply++;
      }, 0);
      return true;
    },
  });

  function fb(key, kind = "", vars) { const e = $("#fb"); e.textContent = key ? t(key, vars) : ""; e.className = `feedback ${kind}`; }
  function showRating(delta) {
    $("#rating").textContent = load().puzzle.rating;
    $("#delta").textContent = delta ? (delta > 0 ? `+${delta}` : `${delta}`) : "";
    $("#delta").className = delta > 0 ? "up" : delta < 0 ? "down" : "";
  }
  function score(result) {
    let delta = 0;
    update((s) => {
      const nr = ratingUpdate(s.puzzle.rating, pz.rating, result);
      delta = nr - s.puzzle.rating;
      s.puzzle.rating = nr;
      if (result) { s.puzzle.streak++; s.puzzle.best = Math.max(s.puzzle.best, s.puzzle.streak); s.puzzle.solved.push(pz.id); }
      else s.puzzle.streak = 0;
    });
    showRating(delta);
  }
  function solvedNow() {
    finished = true;
    sounds.good();
    fb("pz_solved", "good");
    if (!failed) { addXP(10); markDaily("puzzle"); }
    if (!failed) score(1);
    else update((s) => { s.puzzle.solved.push(pz.id); });
  }

  async function loadPuzzle(p) {
    pz = p; ply = 0; failed = false; finished = false;
    if (!pz) return;
    const solver = new Chess(pz.fen).turn() === "w" ? "b" : "w";
    board.clear();
    await board.orient(solver);
    await board.set(pz.fen, null, false);
    $("#task").textContent = t("pz_find", { side: t(solver === "w" ? "pz_white" : "pz_black") });
    $("#prating").textContent = t("pz_puzzle_rating", { r: pz.rating });
    fb("");
    showRating(0);
    await wait(500);
    if (!alive || pz !== p) return;
    const m = await board.play(pz.moves[0]);
    playMoveSound(m, board.game);
    ply = 1;
  }
  const next = () => loadPuzzle(pickPuzzle(P, load().puzzle.rating, load().puzzle.solved, theme));

  $("#chips").onclick = (e) => {
    const k = e.target.dataset?.k;
    if (!k) return;
    theme = k;
    root.querySelectorAll(".chip").forEach((c) => c.toggleAttribute("aria-pressed", c.dataset.k === k));
    next();
  };
  root.querySelector('.chip[data-k="all"]').setAttribute("aria-pressed", "");
  $("#next").onclick = next;
  $("#solution").onclick = async () => {
    if (!pz || finished) return;
    if (!failed) { failed = true; score(0); }
    finished = true;
    const p = pz;
    while (ply < p.moves.length && alive && pz === p) {
      const u = p.moves[ply];
      if (ply % 2 === 1) board.arrow(u.slice(0, 2), u.slice(2, 4), ARROW_TYPE.success);
      await wait(600);
      const m = await board.play(u);
      playMoveSound(m, board.game);
      board.clear();
      ply++;
    }
  };

  const first = startId && P.find((p) => p.id === startId);
  await (first ? loadPuzzle(first) : next());
  return () => { alive = false; board.destroy(); };
}
