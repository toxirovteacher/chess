import { t, tr } from "../i18n.js";
import { load } from "../store.js";
import { lessons, nextLesson, puzzles, esc } from "../data.js";
import { hub } from "./games.js";
import { dailyIndex } from "../logic.js";

export async function render(root) {
  const s = load();
  const [L, next, P] = await Promise.all([lessons(), nextLesson(s.lessons), puzzles()]);
  const done = L.filter((l) => s.lessons[l.id]).length;
  const daily = P[dailyIndex(new Date().toISOString().slice(0, 10), P.length)];
  root.innerHTML = `
    <a class="play-hero" href="#/online">
      <span class="play-icon" aria-hidden="true">♞</span>
      <span><b>${esc(t("home_play_online"))}</b><small>${esc(t("home_play_online_sub"))}</small></span>
    </a>
    <h2 class="sec">${esc(t("mg_title"))}</h2>
    ${hub()}
    <section class="hero">
      <p class="kicker">${esc(t("teacher"))}</p>
      <h1>${esc(t("home_hello"))}</h1>
      <p class="lead">${esc(t("tagline"))}</p>
      <a class="btn primary big" href="#/${next ? "lesson/" + next.id : "learn"}">${esc(t(done ? "home_continue" : "home_start"))}</a>
      <p class="muted">${next ? esc(t("home_next_lesson", { title: tr(next.title) })) : esc(t("home_all_done"))}</p>
    </section>
    <section class="cards">
      <a class="card tint-teal" href="#/puzzles/${daily.id}">
        <h2>${esc(t("home_daily"))}</h2>
        <p class="muted">${esc(t("pz_puzzle_rating", { r: daily.rating }))}</p>
        <span class="btn">${esc(t("home_daily_go"))}</span>
      </a>
      <a class="card tint-green" href="#/play">
        <h2>${esc(t("home_play"))}</h2>
        <p class="muted">${esc(t("play_level"))}: 1–10</p>
        <span class="btn">${esc(t("home_play_go"))}</span>
      </a>
    </section>
    <section class="panel">
      <h2>${esc(t("home_stats"))}</h2>
      <div class="stats">
        <div><b>${s.puzzle.rating}</b><span>${esc(t("stat_puzzle_rating"))}</span></div>
        <div><b>${done}/${L.length}</b><span>${esc(t("stat_lessons"))}</span></div>
        <div><b>${s.games.length}</b><span>${esc(t("stat_games"))}</span></div>
        <div><b>${s.puzzle.streak}</b><span>${esc(t("stat_streak"))}</span></div>
      </div>
    </section>`;
}
