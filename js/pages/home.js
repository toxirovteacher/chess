import { t, tr } from "../i18n.js";
import { load } from "../store.js";
import { lessons, nextLesson, puzzles, esc } from "../data.js";
import { hub } from "./games.js";
import { streakNow, dayKey, weekKey } from "../xp.js";
import { signedIn, league } from "../net.js";
import { dailyIndex } from "../logic.js";

export async function render(root) {
  const s = load();
  const [L, next, P] = await Promise.all([lessons(), nextLesson(s.lessons), puzzles()]);
  const done = L.filter((l) => s.lessons[l.id]).length;
  const daily = P[dailyIndex(new Date().toISOString().slice(0, 10), P.length)];
  const streak = streakNow();
  const weekXp = s.xpWeek.week === weekKey() ? s.xpWeek.xp : 0;
  const dd = s.daily.date === dayKey() ? s.daily : {};
  root.innerHTML = `
    <a class="play-hero" href="#/online">
      <span class="play-icon" aria-hidden="true">♞</span>
      <span><b>${esc(t("home_play_online"))}</b><small>${esc(t("home_play_online_sub"))}</small></span>
    </a>
    <section class="today">
      <div class="pulse"><span aria-hidden="true">🔥</span><b>${streak}</b><small>${esc(t("streak_days"))}</small></div>
      <div class="pulse"><span aria-hidden="true">⭐</span><b>${weekXp}</b><small>${esc(t("xp_week"))}</small></div>
      <div class="pulse"><span aria-hidden="true">🏆</span><b>${s.xp}</b><small>${esc(t("xp_total"))}</small></div>
    </section>
    <section class="panel daily">
      <h2>${esc(t("daily_title"))} <span class="pill">+30 XP</span></h2>
      <a class="task ${dd.puzzle ? "done" : ""}" href="#/puzzles/${daily.id}"><span class="tick" aria-hidden="true">${dd.puzzle ? "✓" : ""}</span>${esc(t("daily_puzzle"))}</a>
      <a class="task ${dd.game ? "done" : ""}" href="#/games"><span class="tick" aria-hidden="true">${dd.game ? "✓" : ""}</span>${esc(t("daily_game"))}</a>
      ${dd.rewarded ? `<p class="good">${esc(t("daily_all_done"))}</p>` : ""}
    </section>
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
    </section>
    <section class="panel">
      <h2>${esc(t("league_title"))}</h2>
      <p class="muted">${esc(t("league_sub"))}</p>
      <ol class="leaders" id="league">${signedIn() ? "" : `<li><a href="#/profile">${esc(t("league_signin"))}</a></li>`}</ol>
    </section>`;
  if (signedIn()) {
    league(weekKey()).then((r) => {
      const el = root.querySelector("#league");
      if (!el) return;
      el.innerHTML = r.players.length
        ? r.players.map((p) => `<li class="${p.you ? "me" : ""}"><span>${esc(p.name)}</span><b>${p.xp} XP</b></li>`).join("")
        : `<li class="muted">${esc(t("league_empty"))}</li>`;
    }).catch(() => {});
  }
}
