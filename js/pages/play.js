import { addXP, markDaily } from "../xp.js";
import { t } from "../i18n.js";
import { update } from "../store.js";
import { esc } from "../data.js";
import { createBoard, ARROW_TYPE } from "../board.js";
import { playMoveSound, sounds } from "../sound.js";
import { getEngine } from "../engine.js";

const LEVEL_KEY = "edunest-chess-level";
const COACH_KEY = "edunest-chess-coach";
const COACH_DEPTH = 8;
const BLUNDER = 200;

/** Engine score (side to move) -> centipawns, clamped so mates compare sensibly. */
export function cpOf(score) {
  if (score.mate != null) return score.mate > 0 ? 1500 : -1500;
  return Math.max(-1500, Math.min(1500, score.cp));
}

export function gameOverReason(game) {
  if (game.isCheckmate()) return "why_checkmate";
  if (game.isStalemate()) return "why_stalemate";
  if (game.isThreefoldRepetition()) return "why_repetition";
  if (game.isInsufficientMaterial()) return "why_material";
  if (game.isDraw()) return "why_fifty";
  return null;
}

export async function render(root) {
  let level = +(localStorage.getItem(LEVEL_KEY) || 3);
  let you = "w", playing = false, thinking = false, alive = true, ended = false;

  root.classList.add("setup");
  root.innerHTML = `
    <div class="split">
      <div class="board-wrap"><div id="board" class="board"></div></div>
      <aside class="side">
        <div id="setup">
          <h1>${esc(t("play_title"))}</h1>
          <button class="btn primary huge wide" id="startgame">▶ ${esc(t("play_start"))}</button>
          <p class="field">${esc(t("play_mode"))}</p>
          <div class="chips" id="modes">
            <button class="chip" data-m="cpu">${esc(t("play_vs_computer"))}</button>
            <button class="chip" data-m="friend">${esc(t("play_vs_friend"))}</button>
          </div>
          <div id="cpuopts">
          <label class="field">${esc(t("play_level"))}: <b id="lv"></b>
            <input type="range" id="level" min="1" max="10" step="1"></label>
          <p class="field">${esc(t("play_color"))}</p>
          <div class="chips" id="colors">
            <button class="chip" data-c="w">${esc(t("play_white"))}</button>
            <button class="chip" data-c="b">${esc(t("play_black"))}</button>
            <button class="chip" data-c="r">${esc(t("play_random"))}</button>
          </div>
          <p class="field">${esc(t("coach"))}</p>
          <div class="chips" id="coachopt">
            <button class="chip" data-k="1">${esc(t("on"))}</button>
            <button class="chip" data-k="0">${esc(t("off"))}</button>
          </div>
          <p class="muted small">${esc(t("coach_sub"))}</p>
          </div>
        </div>
        <div id="ingame" hidden>
          <p class="status" id="status" role="status" aria-live="polite"></p>
          <div class="coach" id="coach" hidden role="status" aria-live="polite"><span class="coach-face" aria-hidden="true">🦉</span><div><p id="coachtext"></p><div class="row" id="coachbtns"></div></div></div>
          <ol class="movelist" id="moves"></ol>
          <div class="row wrap">
            <button class="btn" id="undo">${esc(t("play_undo"))}</button>
            <button class="btn" id="hint">${esc(t("play_hint"))}</button>
            <button class="btn" id="flip">${esc(t("play_flip"))}</button>
            <button class="btn danger" id="resign">${esc(t("play_resign"))}</button>
          </div>
          <div id="result" class="result" hidden></div>
        </div>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);
  let colorPick = "w", mode = "cpu";
  const pickMode = (m) => { mode = m; $("#cpuopts").hidden = m !== "cpu"; root.querySelectorAll("#modes .chip").forEach((b) => b.toggleAttribute("aria-pressed", b.dataset.m === m)); };
  $("#modes").onclick = (e) => e.target.dataset?.m && pickMode(e.target.dataset.m);
  $("#level").value = level; $("#lv").textContent = level;
  $("#level").oninput = (e) => { level = +e.target.value; $("#lv").textContent = level; localStorage.setItem(LEVEL_KEY, level); };
  const pickColor = (c) => { colorPick = c; root.querySelectorAll("#colors .chip").forEach((b) => b.toggleAttribute("aria-pressed", b.dataset.c === c)); };
  $("#colors").onclick = (e) => e.target.dataset?.c && pickColor(e.target.dataset.c);
  const coachSaved = localStorage.getItem(COACH_KEY);
  let coach = coachSaved == null ? level <= 5 : coachSaved === "1";
  const pickCoach = (on) => { coach = on; root.querySelectorAll("#coachopt .chip").forEach((b) => b.toggleAttribute("aria-pressed", (b.dataset.k === "1") === on)); };
  $("#coachopt").onclick = (e) => { if (e.target.dataset?.k) { pickCoach(e.target.dataset.k === "1"); localStorage.setItem(COACH_KEY, e.target.dataset.k); } };
  pickCoach(coach);
  pickColor("w"); pickMode("cpu");
  let evalYou = null; // your evaluation (cp) in the position where it is your turn

  function say(key, vars, buttons = []) {
    $("#coach").hidden = false;
    $("#coachtext").textContent = t(key, vars);
    $("#coachbtns").innerHTML = buttons.map((b, i) => `<button class="btn ${i ? "" : "primary"}" data-i="${i}">${esc(t(b.key))}</button>`).join("");
    $("#coachbtns").onclick = (e) => { const b = buttons[+e.target.dataset?.i]; if (b) b.run(); };
  }
  const hush = () => { $("#coach").hidden = true; };
  const coachOn = () => mode === "cpu" && coach;
  async function evalForYou() {
    const r = await engine.evaluate(board.game.fen(), COACH_DEPTH);
    const cp = cpOf(r.score);
    return { cp: board.game.turn() === you ? cp : -cp, best: r.best };
  }

  const engine = getEngine();
  const board = createBoard($("#board"), {
    canMove: (g) => playing && !thinking && (mode === "friend" || g.turn() === you),
    onMove: (move, game) => { playMoveSound(move, game); afterMove(); return true; },
  });

  function renderMoves() {
    const h = board.game.history();
    let html = "";
    for (let i = 0; i < h.length; i += 2) html += `<li><span>${h[i]}</span><span>${h[i + 1] || ""}</span></li>`;
    $("#moves").innerHTML = html;
    $("#moves").scrollTop = 1e6;
  }
  function setStatus(key) { $("#status").textContent = key ? t(key) : ""; }
  function sideStatus() { $("#status").textContent = t("play_side_to_move", { side: t(board.game.turn() === "w" ? "pz_white" : "pz_black") }); }

  function finish(resultKey, reasonKey) {
    playing = false; ended = true;
    addXP(resultKey === "res_win" ? 25 : 10); markDaily("game");
    sounds.end();
    setStatus("");
    const g = board.game;
    const result = resultKey === "res_win" ? (you === "w" ? "1-0" : "0-1") : resultKey === "res_loss" ? (you === "w" ? "0-1" : "1-0") : "1/2-1/2";
    g.setHeader("White", you === "w" ? "You" : `EduNest computer (level ${level})`);
    g.setHeader("Black", you === "b" ? "You" : `EduNest computer (level ${level})`);
    g.setHeader("Result", result);
    g.setHeader("Date", new Date().toISOString().slice(0, 10).replace(/-/g, "."));
    update((s) => { s.games.push({ pgn: g.pgn(), result, you, level, date: Date.now() }); });
    $("#result").hidden = false; requestAnimationFrame(() => $("#result").scrollIntoView({ behavior: "smooth", block: "nearest" }));
    $("#result").innerHTML = `<h2>${esc(t(resultKey))}</h2><p class="muted">${esc(t(reasonKey))}</p>
      <div class="row"><a class="btn primary" href="#/review/last">${esc(t("play_review"))}</a>
      <button class="btn" id="again">${esc(t("play_new"))}</button></div>`;
    $("#again").onclick = showSetup;
  }

  function checkEnd() {
    const g = board.game;
    const why = gameOverReason(g);
    if (!why) return false;
    if (mode === "friend") {
      const winner = g.turn() === "w" ? "pz_black" : "pz_white";
      playing = false; ended = true; sounds.end(); setStatus("");
      $("#result").hidden = false; requestAnimationFrame(() => $("#result").scrollIntoView({ behavior: "smooth", block: "nearest" }));
      $("#result").innerHTML = `<h2>${esc(why === "why_checkmate" ? `${t(winner)} ✓` : t("res_draw"))}</h2><p class="muted">${esc(t(why))}</p>
        <div class="row"><button class="btn primary" id="again">${esc(t("play_new"))}</button></div>`;
      $("#again").onclick = showSetup;
      return true;
    }
    const key = why === "why_checkmate" ? (g.turn() === you ? "res_loss" : "res_win") : "res_draw";
    finish(key, why);
    return true;
  }

  async function afterMove() {
    board.clear();
    renderMoves();
    if (checkEnd()) return;
    if (mode === "friend") { sideStatus(); if (globalThis.matchMedia?.("(max-width: 899px)").matches) await board.orient(board.game.turn()); return; }
    hush();
    if (board.game.turn() !== you) {
      if (coachOn() && evalYou != null) {
        thinking = true;
        setStatus("coach_looking");
        const fen = board.game.fen();
        const after = await evalForYou();
        if (!alive || !playing || board.game.fen() !== fen) { thinking = false; return; }
        const loss = evalYou - after.cp;
        if (loss >= BLUNDER && after.cp < 300) {
          setStatus("");
          sounds.bad();
          return say(after.cp <= -1400 ? "coach_mate_threat" : "coach_blunder", { n: Math.round(loss / 100) }, [
            { key: "coach_takeback", run: async () => { hush(); board.game.undo(); await board.sync(); renderMoves(); thinking = false; setStatus("coach_try_again"); } },
            { key: "coach_continue", run: async () => { hush(); evalYou = after.cp; await computerMove(); } },
          ]);
        }
        evalYou = after.cp;
      }
      await computerMove();
    } else setStatus("play_your_turn");
  }

  async function computerMove() {
    thinking = true;
    setStatus("play_thinking");
    const fen = board.game.fen();
    const best = await engine.bestMove(fen, level);
    if (!alive || !playing || board.game.fen() !== fen || !best) { thinking = false; return; }
    const m = await board.play(best);
    playMoveSound(m, board.game);
    renderMoves();
    if (checkEnd()) { thinking = false; return; }
    if (coachOn()) {
      const before = evalYou;
      const now = await evalForYou();
      if (!alive || !playing) { thinking = false; return; }
      evalYou = now.cp;
      if (before != null && now.cp - before >= BLUNDER && now.cp > 150) {
        say("coach_punish", {}, [{ key: "play_hint", run: () => { hush(); if (now.best) board.arrow(now.best.slice(0, 2), now.best.slice(2, 4)); } }]);
      }
    }
    thinking = false;
    setStatus("play_your_turn");
  }

  async function newGame() {
    you = mode === "friend" ? "w" : colorPick === "r" ? (Math.random() < 0.5 ? "w" : "b") : colorPick;
    playing = true; ended = false; evalYou = null; hush();
    $("#setup").hidden = true; $("#ingame").hidden = false; $("#result").hidden = true;
    root.classList.remove("setup"); root.classList.add("playing");
    window.scrollTo(0, 0);
    await board.orient(you);
    await board.set("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", null, false);
    board.game.reset();
    renderMoves();
    $("#hint").hidden = mode === "friend";
    if (mode === "friend") return sideStatus();
    setStatus("play_loading");
    await engine.ready;
    if (coachOn()) evalYou = 0;
    if (you === "b") await computerMove(); else setStatus("play_your_turn");
  }
  function showSetup() {
    playing = false; $("#setup").hidden = false; $("#ingame").hidden = true;
    root.classList.add("setup"); root.classList.remove("playing");
    window.scrollTo(0, 0);
  }

  $("#startgame").onclick = newGame;
  $("#flip").onclick = () => board.flip();
  $("#resign").onclick = () => {
    if (!playing) return;
    if (mode === "friend") { playing = false; setStatus(""); showSetup(); return; }
    finish("res_loss", "why_resign");
  };
  $("#undo").onclick = async () => {
    if (!playing || thinking) return;
    const g = board.game;
    g.undo();
    if (mode === "cpu" && g.turn() !== you) g.undo();
    await board.sync();
    renderMoves();
    hush();
    if (coachOn()) { thinking = true; evalYou = (await evalForYou()).cp; thinking = false; }
    mode === "friend" ? sideStatus() : setStatus("play_your_turn");
  };
  $("#hint").onclick = async () => {
    if (!playing || thinking || board.game.turn() !== you) return;
    const { best } = await engine.evaluate(board.game.fen(), 10);
    if (best && alive) board.arrow(best.slice(0, 2), best.slice(2, 4), ARROW_TYPE.info);
  };

  return () => { alive = false; playing = false; board.destroy(); };
}
