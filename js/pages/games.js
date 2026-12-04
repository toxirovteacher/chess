import { t } from "../i18n.js";
import { load, update } from "../store.js";
import { esc } from "../data.js";
import { rawBoard, createBoard, Chess, INPUT_EVENT_TYPE } from "../board.js";
import { sounds, playMoveSound } from "../sound.js";
import { addXP, markDaily } from "../xp.js";
import {
  reach, sqIndex, sqName, makeHunt, huntStars, makeStopper, stopperMove, makeSafe, isSafeEscape, scoreStars,
} from "../minigames.js";

export const GAMES = [
  { id: "hunt", icon: "⭐", color: "amber" },
  { id: "stop", icon: "🛡", color: "teal" },
  { id: "sprint", icon: "⚡", color: "pink" },
  { id: "safe", icon: "🏃", color: "green" },
];
const HUNT = [["n", 3], ["r", 4], ["b", 4], ["n", 4], ["q", 5]];
const STOP = [["r", 2], ["b", 2], ["n", 2], ["q", 3], ["r", 3]];
const SECONDS = 60;
const PIECE_CHAR = { n: "N", b: "B", r: "R", q: "Q" };

const starsHtml = (n, max = 3) => `<span class="stars" aria-label="${n}/${max}">${"★".repeat(n)}${"☆".repeat(Math.max(0, max - n))}</span>`;

function positionOf(piece, pieceSq, pawns) {
  const rows = Array.from({ length: 8 }, () => Array(8).fill(""));
  const put = (sq, c) => { rows[7 - Math.floor(sq / 8)][sq % 8] = c; };
  pawns.forEach((p) => put(p, "p"));
  put(pieceSq, PIECE_CHAR[piece]);
  return rows.map((r) => {
    let out = "", gap = 0;
    for (const c of r) { if (!c) gap++; else { out += (gap || "") + c; gap = 0; } }
    return out + (gap || "");
  }).join("/");
}

function finishGame(id, stars) {
  update((s) => { s.mini[id] = Math.max(s.mini[id] || 0, stars); });
  markDaily("game");
  addXP(5 + stars * 5);
}

export function hub(root) {
  const best = load().mini;
  return `
    <section class="games">
      ${GAMES.map((g) => `<a class="game-card c-${g.color}" href="#/games/${g.id}">
        <span class="gicon" aria-hidden="true">${g.icon}</span>
        <b>${esc(t("mg_" + g.id))}</b><small>${esc(t("mg_" + g.id + "_sub"))}</small>
        ${starsHtml(best[g.id] || 0)}</a>`).join("")}
    </section>`;
}

export async function render(root, [id]) {
  if (!GAMES.some((g) => g.id === id)) {
    root.innerHTML = `<h1>${esc(t("mg_title"))}</h1><p class="lead">${esc(t("mg_lead"))}</p>${hub(root)}`;
    return;
  }
  root.innerHTML = `
    <div class="split">
      <div class="board-wrap"><div id="board" class="board"></div></div>
      <aside class="side">
        <p class="kicker"><a href="#/games">${esc(t("mg_title"))}</a></p>
        <h1>${esc(t("mg_" + id))}</h1>
        <div class="rush-bar" id="bar"></div>
        <p class="lesson-text" id="task"></p>
        <p class="feedback" id="fb" role="status" aria-live="polite"></p>
        <div class="row wrap" id="actions"></div>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const fb = (key, kind = "", vars) => { $("#fb").textContent = key ? t(key, vars) : ""; $("#fb").className = `feedback ${kind}`; };
  const actions = (html) => { $("#actions").innerHTML = html; };
  return (id === "hunt" || id === "stop" ? roundGame : timedGame)(root, id, $, fb, actions);
}

// Star Hunt and Pawn Stopper: five rounds on a board with no kings.
function roundGame(root, id, $, fb, actions) {
  const rounds = id === "hunt" ? HUNT : STOP;
  let round = 0, total = 0, st = null, moves = 0, tries = 0, busy = false, alive = true;
  const cb = rawBoard($("#board"), "8/8/8/8/8/8/8/8");

  const pawnsNow = () => (id === "hunt" ? st.targets : st.pawns);
  const pieceNow = () => (id === "hunt" ? st.pos : st.piece);
  const kind = () => (id === "hunt" ? st.piece : st.kind);
  const draw = (animated = true) => cb.setPosition(positionOf(kind(), pieceNow(), pawnsNow()), animated);

  function bar() {
    $("#bar").innerHTML = `<div><span>${esc(t("mg_round"))}</span><b>${round + 1}/${rounds.length}</b></div>
      <div><span>${esc(t("mg_moves"))}</span><b>${moves}</b></div>
      <div><span>${esc(id === "hunt" ? t("mg_par") : t("mg_pawns"))}</span><b>${id === "hunt" ? st.par : pawnsNow().length}</b></div>`;
  }

  function newRound(retry = false) {
    const [p, n] = rounds[round];
    if (!retry) {
      st = id === "hunt" ? (() => { const h = makeHunt(p, n); return { ...h, pos: h.start, targets: h.targets.slice() }; })() : makeStopper(p, n);
      st.initial = structuredClone(st);
      tries = 0;
    } else st = structuredClone(st.initial);
    moves = 0; busy = false;
    draw(false); bar(); fb("");
    $("#task").textContent = t(id === "hunt" ? "mg_hunt_task" : "mg_stop_task", { piece: t("piece_" + kind()) });
    actions(`<button class="btn" id="restart">${esc(t("mg_restart"))}</button>`);
    $("#restart").onclick = () => { tries++; newRound(true); };
  }

  function roundWon() {
    const stars = id === "hunt" ? huntStars(moves, st.par) : tries === 0 ? 3 : tries === 1 ? 2 : 1;
    total += stars;
    sounds.good();
    fb("mg_round_done", "good", { stars: "★".repeat(stars) });
    busy = true;
    const last = round === rounds.length - 1;
    actions(`<button class="btn primary" id="next">${esc(t(last ? "mg_finish" : "mg_next_round"))}</button>`);
    $("#next").onclick = () => (last ? end() : (round++, newRound()));
  }

  function end() {
    const stars = Math.max(1, Math.round(total / rounds.length));
    finishGame(id, stars);
    sounds.end();
    $("#task").innerHTML = `${esc(t("mg_game_done"))} ${starsHtml(stars)}`;
    fb("");
    actions(`<button class="btn primary" id="again">${esc(t("rush_again"))}</button><a class="btn" href="#/games">${esc(t("mg_more"))}</a>`);
    $("#again").onclick = () => { round = 0; total = 0; newRound(); };
  }

  cb.enableMoveInput((e) => {
    if (busy || !alive) return false;
    const from = e.squareFrom ? sqIndex(e.squareFrom) : -1;
    const blockers = new Set(pawnsNow());
    if (e.type === INPUT_EVENT_TYPE.moveInputStarted) {
      if (from !== pieceNow()) return false;
      cb.addLegalMovesMarkers?.(reach(kind(), from, blockers).map((s) => ({ to: sqName(s) })));
      return true;
    }
    if (e.type === INPUT_EVENT_TYPE.validateMoveInput) {
      const to = sqIndex(e.squareTo);
      if (!reach(kind(), from, blockers).includes(to)) return false;
      moves++;
      const captured = blockers.has(to);
      captured ? sounds.capture() : sounds.move();
      if (id === "hunt") {
        st.pos = to;
        st.targets = st.targets.filter((x) => x !== to);
        bar();
        if (!st.targets.length) setTimeout(roundWon, 200);
        return true;
      }
      const next = stopperMove(st, to);
      st = { ...next, initial: st.initial };
      bar();
      if (next.won) { setTimeout(roundWon, 200); return true; }
      busy = true;
      setTimeout(() => {
        if (!alive) return;
        draw(true);
        busy = false;
        if (next.lost) {
          sounds.bad();
          busy = true;
          fb(next.lost === "captured" ? "mg_stop_captured" : "mg_stop_promoted", "bad");
          actions(`<button class="btn primary" id="retry">${esc(t("pz_retry"))}</button>`);
          $("#retry").onclick = () => { tries++; newRound(true); };
        }
      }, 320);
      return true;
    }
    if (e.type === INPUT_EVENT_TYPE.moveInputFinished || e.type === INPUT_EVENT_TYPE.moveInputCanceled) cb.removeLegalMovesMarkers?.();
    return true;
  });

  newRound();
  return () => { alive = false; cb.destroy(); };
}

// Mate Sprint and Safe Square: 60 seconds, as many as you can.
async function timedGame(root, id, $, fb, actions) {
  let score = 0, deadline = 0, running = false, alive = true, timer = 0, cur = null, mates = null;
  if (id === "sprint") mates = await fetch(new URL("../../data/mate1.json", import.meta.url)).then((r) => r.json());
  const board = createBoard($("#board"), {
    canMove: () => running,
    onMove: (move, game) => {
      const ok = id === "sprint" ? game.isCheckmate() : isSafeEscape(Chess, cur.fen, cur.square, move);
      if (ok) { score++; playMoveSound(move, game); sounds.good(); fb("lesson_correct", "good"); }
      else { sounds.bad(); fb("pz_wrong", "bad"); }
      bar();
      setTimeout(next, ok ? 350 : 600);
      return true;
    },
  });

  function bar() {
    const left = running ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : SECONDS;
    $("#bar").innerHTML = `<div><span>${esc(t("rush_score"))}</span><b>${score}</b></div>
      <div><span>${esc(t("rush_time"))}</span><b>${left}s</b></div>
      <div><span>${esc(t("rush_best"))}</span><b>${load().mini[id + "_best"] || 0}</b></div>`;
  }

  async function next() {
    if (!running || !alive) return;
    if (id === "sprint") {
      const pool = mates.slice(0, Math.min(mates.length, 40 + score * 25));
      cur = pool[Math.floor(Math.random() * pool.length)];
      await board.orient(new Chess(cur.fen).turn());
      await board.set(cur.fen, null, false);
      $("#task").textContent = t("mg_sprint_task");
    } else {
      cur = makeSafe(Chess);
      await board.orient("w");
      await board.set(cur.fen, null, false);
      board.clear();
      board.highlight([cur.square]);
      $("#task").textContent = t("mg_safe_task");
    }
  }

  function stop() {
    running = false;
    clearInterval(timer);
    const stars = scoreStars(score);
    update((s) => { s.mini[id + "_best"] = Math.max(s.mini[id + "_best"] || 0, score); });
    if (stars) finishGame(id, stars); else markDaily("game");
    sounds.end();
    board.clear();
    $("#task").innerHTML = `${esc(t("rush_time_up"))} ${esc(t("rush_score"))}: ${score} ${starsHtml(stars)}`;
    fb("");
    actions(`<button class="btn primary" id="go">${esc(t("rush_again"))}</button><a class="btn" href="#/games">${esc(t("mg_more"))}</a>`);
    $("#go").onclick = start;
    bar();
  }

  function start() {
    score = 0; running = true; deadline = Date.now() + SECONDS * 1000;
    actions("");
    fb("");
    clearInterval(timer);
    timer = setInterval(() => { bar(); if (Date.now() >= deadline) stop(); }, 250);
    bar();
    next();
  }

  bar();
  $("#task").textContent = t(id === "sprint" ? "mg_sprint_intro" : "mg_safe_intro");
  actions(`<button class="btn primary big" id="go">${esc(t("rush_start"))}</button>`);
  $("#go").onclick = start;
  return () => { alive = false; running = false; clearInterval(timer); board.destroy(); };
}
