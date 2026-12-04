import { rankBadge } from "../rank.js";
import { addXP, markDaily } from "../xp.js";
import { t } from "../i18n.js";
import { esc } from "../data.js";
import { update } from "../store.js";
import { api, me, signedIn, onAuth } from "../net.js";
import { listen } from "../rt.js";
import { signInBlock } from "../signin.js";
import { createBoard, Chess } from "../board.js";
import { playMoveSound, sounds } from "../sound.js";

const isUuid = (s) => /^[0-9a-f-]{36}$/i.test(s || "");
const fmt = (ms) => {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  return ms < 10000 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${Math.floor((ms % 1000) / 100)}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export async function render(root, [key]) {
  const stops = [];
  let alive = true;
  const cleanup = () => { alive = false; stops.splice(0).forEach((f) => f()); };

  if (!signedIn()) {
    root.innerHTML = `<div id="signin"></div>`;
    signInBlock(root.querySelector("#signin"), () => { location.reload(); });
    const off = onAuth(() => location.reload());
    return () => { off(); cleanup(); };
  }

  // A friend's invite code: accept it (or wait for the friend if it's ours).
  if (!isUuid(key)) {
    try {
      const r = await api("accept", { code: key });
      if (r.game.status !== "waiting") { location.hash = `#/game/${r.game.id}`; return cleanup; }
      root.innerHTML = `<section class="panel center"><span class="spinner" aria-hidden="true"></span><h2>${esc(t("on_waiting_friend"))}</h2>
        <p class="muted">${esc(t("on_friend_text"))}</p><a class="btn" href="#/online">${esc(t("on_cancel"))}</a></section>`;
      stops.push(listen(`user:${me().id}`, (ev, d) => { if (ev === "matched") location.hash = `#/game/${d.id}`; }));
      const id = setInterval(async () => {
        const g = (await api("game", { code: key }).catch(() => ({}))).game;
        if (g?.status === "active") location.hash = `#/game/${g.id}`;
      }, 3000);
      stops.push(() => clearInterval(id));
    } catch {
      root.innerHTML = `<p class="feedback bad">${esc(t("g_not_found"))}</p>`;
    }
    return cleanup;
  }

  let state;
  try { state = (await api("game", { id: key })).game; } catch {
    root.innerHTML = `<p class="feedback bad">${esc(t("g_not_found"))}</p>`;
    return cleanup;
  }
  const my = me().id;
  const color = state.white?.id === my ? "w" : state.black?.id === my ? "b" : null;
  let received = Date.now(), lastMsg = Date.now(), pending = false, flagAsked = 0, saved = false;

  root.innerHTML = `
    <div class="split">
      <div class="game-col">
        <div class="pbar" id="top"></div>
        <div class="board-wrap"><div id="board" class="board"></div></div>
        <div class="pbar" id="bottom"></div>
      </div>
      <aside class="side">
        <div id="result" class="result" hidden></div>
        <p class="status" id="status" role="status" aria-live="polite"></p>
        <div class="row wrap"><button class="btn danger" id="resign"></button></div>
        <p class="kicker" id="kind"></p>
        <ol class="movelist strip" id="moves"></ol>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);

  const board = createBoard($("#board"), {
    fen: state.fen,
    orientation: color || "w",
    canMove: (g) => state.status === "active" && !!color && g.turn() === color && !pending,
    onMove: async (move, g) => {
      playMoveSound(move, g);
      pending = true;
      const uci = move.from + move.to + (move.promotion || "");
      try { apply((await api("move", { id: state.id, uci, ply: state.ply })).game); }
      catch { const s = (await api("game", { id: state.id }).catch(() => ({}))).game; if (s) apply(s, true); }
      pending = false;
      return true;
    },
  });

  function bar(side) {
    const p = side === "w" ? state.white : state.black;
    const r = side === "w" ? state.white_rating : state.black_rating;
    return `<span class="avatar small">${esc((p?.name || "?")[0])}</span><b>${esc(p?.name || "…")}</b>${r ? ` ${rankBadge(r, p?.games)} <span class="muted">${r}</span>` : ""}
      <span class="clock" data-side="${side}"></span>`;
  }

  function renderMoves() {
    const g = new Chess();
    const san = state.moves.split(" ").filter(Boolean).map((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    let html = "";
    for (let i = 0; i < san.length; i += 2) html += `<li><span>${san[i]}</span><span>${san[i + 1] || ""}</span></li>`;
    $("#moves").innerHTML = html;
    $("#moves").scrollTop = 1e6; $("#moves").scrollLeft = 1e6;
    return g;
  }

  async function apply(s, force = false) {
    if (!alive || !s) return;
    if (!force && s.ply < state.ply) return;
    const prevPly = state.ply;
    const ups = s.moves.split(" ").filter(Boolean);
    state = s; received = Date.now(); lastMsg = Date.now();
    if (board.game.fen() !== s.fen) {
      if (s.ply === prevPly + 1 && ups.length) {
        const m = await board.play(ups.at(-1)).catch(() => null);
        if (m) playMoveSound(m, board.game); else await board.set(s.fen);
      } else await board.set(s.fen, null, false);
    }
    draw();
  }

  function draw() {
    const top = color === "b" ? "w" : "b";
    $("#top").innerHTML = bar(top);
    $("#bottom").innerHTML = bar(top === "w" ? "b" : "w");
    $("#kind").textContent = `${t("on_min", { n: state.base_ms / 60000 })} · ${state.rated ? t("cat_" + (state.base_ms <= 60000 ? "bullet" : state.base_ms <= 300000 ? "blitz" : "rapid")) : t("g_unrated")}`;
    renderMoves();
    const active = state.status === "active";
    $("#resign").hidden = !active || !color;
    $("#resign").textContent = t(state.ply < 2 ? "g_abort" : "g_resign");
    if (active) {
      const turn = state.ply % 2 === 0 ? "w" : "b";
      $("#status").textContent = !color ? "" : turn === color ? t(state.ply === 0 ? "g_waiting_start" : "g_your_turn") : t("g_their_turn");
      if (color && turn !== color && state.ply === 0) $("#status").textContent = t("g_waiting_start");
    } else finished();
    tick();
  }

  function finished() {
    $("#status").textContent = "";
    const box = $("#result");
    if (!box.hidden) return;
    const win = state.result === (color === "w" ? "1-0" : "0-1");
    const key = state.reason === "abort" ? "why_abort" : state.result === "1/2-1/2" ? "res_draw" : !color ? "res_draw" : win ? "res_win" : "res_loss";
    const delta = color === "w" ? state.white_delta : state.black_delta;
    if (color && state.reason !== "abort") { addXP(win ? 30 : 15); markDaily("game"); }
    box.hidden = false;
    requestAnimationFrame(() => box.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    box.innerHTML = `<h2>${esc(t(key))}</h2><p class="muted">${esc(state.reason === "abort" ? "" : t("why_" + state.reason))}</p>
      ${delta != null ? `<p class="delta ${delta >= 0 ? "up" : "down"}">${esc(t("g_rating_change", { d: (delta >= 0 ? "+" : "") + delta }))}</p>` : ""}
      <div class="row wrap"><a class="btn primary" href="#/online">${esc(t("g_new"))}</a>
      ${state.ply > 1 ? `<a class="btn" href="#/review/last">${esc(t("g_review"))}</a>` : ""}</div>
      ${state.ply > 1 && color ? `<button class="linkish" id="report">${esc(t("g_report"))}</button>` : ""}`;
    box.querySelector("#report")?.addEventListener("click", async (e) => {
      await api("report", { id: state.id, reason: "suspected engine use" }).catch(() => {});
      e.target.replaceWith(Object.assign(document.createElement("p"), { className: "muted small", textContent: t("g_reported") }));
    });
    sounds.end();
    if (!saved && color && state.ply > 1) {
      saved = true;
      const g = renderMoves();
      g.setHeader("White", state.white?.name || "White");
      g.setHeader("Black", state.black?.name || "Black");
      g.setHeader("Result", state.result || "*");
      update((s) => { s.games.push({ pgn: g.pgn(), result: state.result, you: color, online: true, opp: (color === "w" ? state.black : state.white)?.name, date: Date.now() }); });
    }
  }

  function tick() {
    if (!alive) return;
    const turn = state.ply % 2 === 0 ? "w" : "b";
    for (const el of root.querySelectorAll(".clock")) {
      const side = el.dataset.side;
      let ms = side === "w" ? state.white_ms : state.black_ms;
      const running = state.status === "active" && state.clock_running && side === turn;
      if (running) ms -= Date.now() - received;
      el.textContent = fmt(ms);
      el.classList.toggle("running", running);
      el.classList.toggle("low", running && ms < 20000);
      if (running && ms <= 0 && Date.now() - flagAsked > 2000) {
        flagAsked = Date.now();
        api("flag", { id: state.id }).then((r) => apply(r.game)).catch(() => {});
      }
    }
  }

  $("#resign").onclick = async () => {
    if (state.ply >= 2 && !confirm(t("g_resign_confirm"))) return;
    apply((await api("resign", { id: state.id }).catch(() => ({}))).game);
  };

  stops.push(listen(`game:${state.id}`, (ev, s) => { if (ev === "state") apply(s); }));
  const clock = setInterval(tick, 100);
  const poll = setInterval(async () => {
    if (state.status !== "active" || Date.now() - lastMsg < 4500) return;
    const s = (await api("game", { id: state.id }).catch(() => ({}))).game;
    if (s) apply(s, s.ply !== state.ply);
  }, 3000);
  stops.push(() => { clearInterval(clock); clearInterval(poll); board.destroy(); });
  draw();
  return cleanup;
}
