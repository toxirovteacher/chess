import { t, getLang, setLang } from "../i18n.js";
import { load, update, save, defaults } from "../store.js";
import { lessons, esc } from "../data.js";

export async function render(root) {
  const s = load();
  const L = await lessons();
  const done = L.filter((l) => s.lessons[l.id]).length;
  const games = s.games.slice().reverse();
  const resKey = (g) => (g.result === "1/2-1/2" ? "res_draw" : (g.result === "1-0") === (g.you === "w") ? "res_win" : "res_loss");
  root.innerHTML = `
    <h1>${esc(t("pr_title"))}</h1>
    <div class="stats panel">
      <div><b>${s.puzzle.rating}</b><span>${esc(t("stat_puzzle_rating"))}</span></div>
      <div><b>${done}/${L.length}</b><span>${esc(t("stat_lessons"))}</span></div>
      <div><b>${s.games.length}</b><span>${esc(t("stat_games"))}</span></div>
      <div><b>${s.puzzle.best}</b><span>${esc(t("stat_streak"))}</span></div>
    </div>
    <p class="muted">${esc(t("pr_saved_here"))}</p>
    <section class="panel">
      <h2>${esc(t("pr_language"))}</h2>
      <div class="chips">
        <button class="chip" data-l="en" ${getLang() === "en" ? "aria-pressed" : ""}>English</button>
        <button class="chip" data-l="uz" ${getLang() === "uz" ? "aria-pressed" : ""}>O‘zbekcha</button>
      </div>
    </section>
    <section class="panel">
      <h2>${esc(t("pr_history"))}</h2>
      ${games.length ? `<ul class="history">${games.map((g) => `
        <li><b class="${resKey(g)}">${esc(t(resKey(g)))}</b>
          <span class="muted">${esc(t("pr_vs", { n: g.level }))} · ${new Date(g.date).toLocaleDateString()}</span></li>`).join("")}</ul>`
        : `<p class="muted">${esc(t("pr_none"))}</p>`}
    </section>
    <section class="panel">
      <h2>${esc(t("credits_title"))}</h2>
      <p class="muted small">${esc(t("credits_text"))}</p>
    </section>
    <button class="btn danger" id="reset">${esc(t("pr_reset"))}</button>`;

  root.querySelector(".chips").onclick = (e) => {
    const l = e.target.dataset?.l;
    if (!l) return;
    update((st) => { st.lang = l; });
    setLang(l);
  };
  root.querySelector("#reset").onclick = () => {
    if (!confirm(t("pr_reset_confirm"))) return;
    const d = defaults(); d.lang = getLang(); save(d);
    location.hash = "#/home";
  };
}
