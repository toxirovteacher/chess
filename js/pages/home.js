// Home: one big Play button, today's progress, and short ways to practise. Renders at once; data fills in after.
import { t, tr } from "../i18n.js";
import { load } from "../store.js";
import { nextLesson, puzzles, esc } from "../data.js";
import { hub } from "./games.js";
import { streakNow, dayKey, weekKey } from "../xp.js";
import { signedIn, league, me } from "../net.js";
import { dailyIndex } from "../logic.js";
import { rankBadge } from "../rank.js";

export async function render(root) {
  const s = load();
  const streak = streakNow();
  const weekXp = s.xpWeek.week === weekKey() ? s.xpWeek.xp : 0;
  const dd = s.daily.date === dayKey() ? s.daily : {};
  const p = signedIn() ? me() : null;
  root.innerHTML = `
    <a class="play-hero" href="#/online">
      <span class="play-icon" aria-hidden="true">♞</span>
      <span><b>${esc(t("home_play_online"))}</b><small>${esc(t("home_play_online_sub"))}</small></span>
    </a>
    <div class="quick">
      <a class="btn" href="#/play">🤖 ${esc(t("home_play"))}</a>
      <a class="btn" id="continue" href="#/learn">📘 ${esc(t("home_continue"))}</a>
    </div>
    <section class="today">
      <div class="pulse"><span aria-hidden="true">🔥</span><b>${streak}</b><small>${esc(t("streak_days"))}</small></div>
      <div class="pulse"><span aria-hidden="true">⭐</span><b>${weekXp}</b><small>${esc(t("xp_week"))}</small></div>
      <div class="pulse">${p ? rankBadge(p.ratings?.blitz, p.games) : `<span aria-hidden="true">♟</span>`}<small>${esc(t("rank_title"))}</small></div>
    </section>
    <section class="panel daily">
      <h2>${esc(t("daily_title"))} <span class="pill">+30 XP</span></h2>
      <a class="task ${dd.puzzle ? "done" : ""}" id="dailypz" href="#/puzzles"><span class="tick" aria-hidden="true">${dd.puzzle ? "✓" : ""}</span>${esc(t("daily_puzzle"))}</a>
      <a class="task ${dd.game ? "done" : ""}" href="#/games"><span class="tick" aria-hidden="true">${dd.game ? "✓" : ""}</span>${esc(t("daily_game"))}</a>
      ${dd.rewarded ? `<p class="good">${esc(t("daily_all_done"))}</p>` : ""}
    </section>
    <h2 class="sec">${esc(t("mg_title"))}</h2>
    ${hub()}
    <section class="panel">
      <h2>${esc(t("league_title"))}</h2>
      <p class="muted small">${esc(t("league_sub"))}</p>
      <ol class="leaders" id="league">${signedIn() ? `<li class="muted">${esc(t("loading"))}</li>` : `<li><a href="#/profile">${esc(t("league_signin"))}</a></li>`}</ol>
    </section>`;

  // Fill in the slower parts without holding up the page.
  puzzles().then((P) => {
    const a = root.querySelector("#dailypz");
    if (a) a.href = `#/puzzles/${P[dailyIndex(new Date().toISOString().slice(0, 10), P.length)].id}`;
  }).catch(() => {});
  nextLesson(s.lessons).then((next) => {
    const a = root.querySelector("#continue");
    if (a && next) { a.href = `#/lesson/${next.id}`; a.title = tr(next.title); }
  }).catch(() => {});
  if (signedIn()) {
    league(weekKey()).then((r) => {
      const el = root.querySelector("#league");
      if (!el) return;
      el.innerHTML = r.players.length
        ? r.players.map((x) => `<li class="${x.you ? "me" : ""}"><span>${esc(x.name)}</span><b>${x.xp} XP</b></li>`).join("")
        : `<li class="muted">${esc(t("league_empty"))}</li>`;
    }).catch(() => { const el = root.querySelector("#league"); if (el) el.innerHTML = ""; });
  }
}
