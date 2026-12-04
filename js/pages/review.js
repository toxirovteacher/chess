import { t } from "../i18n.js";
import { load } from "../store.js";
import { esc } from "../data.js";
import { createBoard, Chess, ARROW_TYPE } from "../board.js";
import { getEngine } from "../engine.js";
import { classify, toWhiteCp, cpLossFor } from "../logic.js";
import { playMoveSound } from "../sound.js";

const DEPTH = 10;

export async function render(root, [arg]) {
  let alive = true, view = null;
  root.innerHTML = `
    <div class="split">
      <div class="board-wrap">
        <div class="evalbar" aria-hidden="true"><i id="evalfill"></i></div>
        <div id="board" class="board"></div>
      </div>
      <aside class="side">
        <h1>${esc(t("rv_title"))}</h1>
        <div id="input">
          <p class="muted">${esc(t("rv_paste"))}</p>
          <textarea id="pgn" rows="6" spellcheck="false" placeholder="1. e4 e5 2. Nf3 ..."></textarea>
          <p class="feedback bad" id="err" role="alert"></p>
          <div class="row wrap">
            <button class="btn primary" id="go">${esc(t("rv_analyse"))}</button>
            <button class="btn" id="last">${esc(t("rv_last"))}</button>
          </div>
        </div>
        <p class="status" id="progress" role="status" aria-live="polite"></p>
        <div id="out" hidden>
          <p class="summary" id="sumw"></p><p class="summary" id="sumb"></p>
          <p class="feedback" id="note"></p>
          <div class="row nav">
            <button class="btn" data-go="start" aria-label="${esc(t("rv_start"))}">⏮</button>
            <button class="btn" data-go="prev" aria-label="${esc(t("rv_prev"))}">◀</button>
            <button class="btn" data-go="next" aria-label="${esc(t("rv_next"))}">▶</button>
            <button class="btn" data-go="end" aria-label="${esc(t("rv_end"))}">⏭</button>
          </div>
          <ol class="movelist review" id="moves"></ol>
        </div>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const board = createBoard($("#board"), { canMove: () => false });

  function parse(text) {
    const g = new Chess();
    try { g.loadPgn(text.trim()); } catch { return null; }
    return g.history().length ? g : null;
  }

  async function analyse(g) {
    $("#err").textContent = "";
    $("#input").hidden = true;
    const header = g.getHeaders?.() ?? g.header?.() ?? {};
    const start = header.FEN || new Chess().fen();
    const moves = g.history({ verbose: true });
    const fens = [start, ...moves.map((m) => m.after)];
    const engine = getEngine();
    await engine.ready;
    const evals = [];
    for (let i = 0; i < fens.length; i++) {
      if (!alive) return;
      $("#progress").textContent = t("rv_progress", { n: Math.min(i + 1, moves.length), total: moves.length });
      const pos = new Chess(fens[i]);
      if (pos.isGameOver()) {
        evals.push({ white: pos.isCheckmate() ? (pos.turn() === "w" ? -10000 : 10000) : 0, best: null });
        continue;
      }
      const r = await engine.evaluate(fens[i], DEPTH);
      evals.push({ white: toWhiteCp(r.score, pos.turn() === "w"), best: r.best });
    }
    $("#progress").textContent = "";
    const rows = moves.map((m, i) => {
      const white = m.color === "w";
      const isBest = evals[i].best === m.from + m.to + (m.promotion || "");
      const kind = classify(cpLossFor(white, evals[i].white, evals[i + 1].white), isBest);
      const b = evals[i].best && new Chess(fens[i]).move({ from: evals[i].best.slice(0, 2), to: evals[i].best.slice(2, 4), promotion: evals[i].best[4] });
      return { m, kind, bestSan: b?.san, bestUci: evals[i].best };
    });
    view = { fens, evals, rows, i: 0 };
    for (const side of ["w", "b"]) {
      const r = rows.filter((x) => x.m.color === side);
      $(side === "w" ? "#sumw" : "#sumb").textContent = t("rv_summary", {
        side: t(side === "w" ? "pz_white" : "pz_black"),
        b: r.filter((x) => x.kind === "best").length,
        m: r.filter((x) => x.kind === "mistake").length,
        x: r.filter((x) => x.kind === "blunder").length,
      });
    }
    $("#moves").innerHTML = rows.map((r, i) => `<li><button data-i="${i + 1}" class="mv ${r.kind}">${i % 2 ? "" : `${i / 2 + 1}. `}${esc(r.m.san)}<small>${esc(t("rv_" + r.kind))}</small></button></li>`).join("");
    $("#out").hidden = false;
    goto(rows.length);
  }

  async function goto(i) {
    if (!view) return;
    i = Math.max(0, Math.min(view.rows.length, i));
    view.i = i;
    const row = view.rows[i - 1];
    board.clear();
    await board.set(view.fens[i], row ? row.m : null, true);
    if (row) playMoveSound(row.m, board.game);
    const cp = view.evals[i].white;
    const pct = 50 + 50 * Math.tanh(cp / 600);
    $("#evalfill").style.height = `${pct}%`;
    root.querySelectorAll(".mv").forEach((b) => b.toggleAttribute("aria-current", +b.dataset.i === i));
    $("#note").textContent = "";
    $("#note").className = "feedback";
    if (row && row.kind !== "best" && row.bestSan) {
      board.arrow(row.bestUci.slice(0, 2), row.bestUci.slice(2, 4), ARROW_TYPE.success);
      $("#note").textContent = `${t("rv_" + row.kind)} · ${t("rv_engine_best", { move: row.bestSan })}`;
      $("#note").className = `feedback ${row.kind === "good" || row.kind === "inaccuracy" ? "" : "bad"}`;
    }
  }

  $("#go").onclick = () => {
    const g = parse($("#pgn").value);
    if (!g) return ($("#err").textContent = t("rv_bad_pgn"));
    analyse(g);
  };
  $("#last").onclick = () => {
    const last = load().games.at(-1);
    if (!last) return ($("#err").textContent = t("rv_no_games"));
    analyse(parse(last.pgn));
  };
  root.querySelector(".nav").onclick = (e) => {
    const go = e.target.closest("button")?.dataset.go;
    if (!go || !view) return;
    goto({ start: 0, prev: view.i - 1, next: view.i + 1, end: view.rows.length }[go]);
  };
  $("#moves").onclick = (e) => { const b = e.target.closest(".mv"); if (b) goto(+b.dataset.i); };
  const onKey = (e) => {
    if (!view || e.target.tagName === "TEXTAREA") return;
    if (e.key === "ArrowLeft") goto(view.i - 1);
    if (e.key === "ArrowRight") goto(view.i + 1);
  };
  document.addEventListener("keydown", onKey);

  if (arg === "last" && load().games.length) $("#last").click();
  return () => { alive = false; document.removeEventListener("keydown", onKey); board.destroy(); };
}
