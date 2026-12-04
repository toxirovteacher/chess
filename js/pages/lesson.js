import { addXP, markDaily } from "../xp.js";
import { t, tr } from "../i18n.js";
import { update } from "../store.js";
import { lessons, esc } from "../data.js";
import { createBoard, Chess } from "../board.js";
import { sounds, playMoveSound } from "../sound.js";
import { lessonStars } from "../logic.js";

export async function render(root, [id]) {
  const L = await lessons();
  const idx = Math.max(0, L.findIndex((l) => l.id === id));
  const lesson = L[idx];
  let step = 0, mistakes = 0, solved = false;

  root.innerHTML = `
    <div class="split">
      <div class="board-wrap"><div id="board" class="board"></div></div>
      <aside class="side">
        <p class="kicker"><a href="#/learn">${esc(t("level", { n: lesson.level }))} · ${esc(t("lv_" + lesson.level))}</a></p>
        <h1 id="ltitle"></h1>
        <p class="muted" id="lstep"></p>
        <div class="dots" id="dots"></div>
        <p class="lesson-text" id="ltext"></p>
        <p class="feedback" id="fb" role="status" aria-live="polite"></p>
        <div class="row">
          <button class="btn" id="back">${esc(t("back"))}</button>
          <button class="btn primary" id="next">${esc(t("next"))}</button>
        </div>
      </aside>
    </div>`;
  const $ = (s) => root.querySelector(s);

  const isMoveStep = (s) => s.expect || s.goal;
  const accepts = (s, move, game) => {
    if (s.expect) return s.expect.includes(move.from + move.to + (move.promotion || ""));
    if (s.goal === "mate") return game.isCheckmate();
    if (s.goal === "check") return game.inCheck();
    return true;
  };

  const board = createBoard($("#board"), {
    fen: lesson.steps[0].fen,
    orientation: new Chess(lesson.steps[0].fen).turn(),
    canMove: () => isMoveStep(lesson.steps[step]) && !solved,
    onMove: (move, game) => {
      const s = lesson.steps[step];
      if (accepts(s, move, game)) {
        playMoveSound(move, game);
        solved = true;
        feedback("lesson_correct", "good");
        sounds.good();
        refreshButtons();
        return true;
      }
      mistakes++;
      sounds.bad();
      feedback("lesson_wrong", "bad");
      return false;
    },
  });

  function feedback(key, kind) {
    const fb = $("#fb");
    fb.textContent = key ? t(key) : "";
    fb.className = `feedback ${kind || ""}`;
  }
  function refreshButtons() {
    const s = lesson.steps[step];
    $("#back").disabled = step === 0;
    $("#next").disabled = isMoveStep(s) && !solved;
    $("#next").textContent = t(step === lesson.steps.length - 1 ? "finish" : "next");
  }
  async function show(i) {
    step = i; solved = false;
    const s = lesson.steps[i];
    $("#ltitle").textContent = tr(lesson.title);
    $("#lstep").textContent = t("lesson_step", { n: i + 1, total: lesson.steps.length });
    $("#dots").innerHTML = lesson.steps.map((_, k) => `<i class="${k < i ? "done" : k === i ? "now" : ""}"></i>`).join("");
    $("#ltext").textContent = tr(s.text);
    feedback(isMoveStep(s) ? "lesson_your_move" : "", "");
    board.clear();
    await board.orient(new Chess(s.fen).turn());
    await board.set(s.fen, null, i > 0);
    (s.arrows || []).forEach(([a, b]) => board.arrow(a, b));
    board.highlight(s.highlight || []);
    refreshButtons();
  }

  $("#back").onclick = () => step > 0 && show(step - 1);
  $("#next").onclick = () => {
    if (step < lesson.steps.length - 1) return show(step + 1);
    const stars = lessonStars(mistakes);
    update((st) => { st.lessons[lesson.id] = Math.max(st.lessons[lesson.id] || 0, stars); });
    addXP(10 + stars * 5);
    sounds.end();
    const nextL = L[idx + 1];
    $(".side").innerHTML = `
      <h1>${esc(t("lesson_done_title"))}</h1>
      <p class="stars big">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</p>
      <p>${esc(t("lesson_done_stars", { n: stars }))}</p>
      <div class="row">
        ${nextL ? `<a class="btn primary" href="#/lesson/${nextL.id}">${esc(t("lesson_next"))}</a>` : ""}
        <a class="btn" href="#/learn">${esc(t("lesson_map"))}</a>
      </div>`;
  };

  await show(0);
  return () => board.destroy();
}
