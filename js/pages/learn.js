import { t, tr } from "../i18n.js";
import { load } from "../store.js";
import { hub } from "./games.js";
import { lessons, LEVELS, OPEN_LEVELS, esc } from "../data.js";

const PIECE = { 1: "♟", 2: "♞", 3: "♝", 4: "♜", 5: "♛", 6: "♚" };

export async function render(root) {
  const s = load();
  const L = await lessons();
  const firstOpen = L.find((l) => !s.lessons[l.id])?.id;
  root.innerHTML = `
    <h1>${esc(t("learn_title"))}</h1>
    <p class="lead">${esc(t("learn_sub"))}</p>
    <h2>${esc(t("mg_title"))}</h2>
    ${hub()}
    <ol class="levels">
      ${LEVELS.map((n) => `
        <li class="level ${OPEN_LEVELS.includes(n) ? "open" : "locked"}">
          <div class="level-head">
            <span class="piece" aria-hidden="true">${PIECE[n]}</span>
            <div><h2>${esc(t("level", { n }))} · ${esc(t("lv_" + n))}</h2><p class="muted">${esc(t("lv_" + n + "_goal"))}</p></div>
            ${OPEN_LEVELS.includes(n) ? "" : `<span class="pill">${esc(t("coming_soon"))}</span>`}
          </div>
          ${OPEN_LEVELS.includes(n) ? `<ol class="lessons">${L.filter((l) => l.level === n).map((l, i) => {
            const stars = s.lessons[l.id] || 0;
            return `<li><a href="#/lesson/${l.id}" class="${l.id === firstOpen ? "current" : ""}">
              <span class="num">${i + 1}</span><span class="name">${esc(tr(l.title))}</span>
              <span class="stars" aria-label="${stars}/3">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</span></a></li>`;
          }).join("")}</ol>` : ""}
        </li>`).join("")}
    </ol>`;
}
