import { t, getLang, setLang } from "../i18n.js";
import { load, update, save, defaults, BOARDS, PIECES } from "../store.js";
import { applySettings } from "../app.js";
import { me, signedIn, signOut } from "../net.js";
import { signInBlock } from "../signin.js";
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
    <section class="panel" id="account">
      <h2>${esc(t("pr_account"))}</h2>
      ${signedIn() ? `<p>${esc(t("pr_signed_as", { name: me().name }))}</p><p class="muted">${esc(t("pr_synced"))}</p>
        <button class="btn" id="signout">${esc(t("pr_signout"))}</button>` : `<div id="signin"></div>`}
    </section>
    <section class="panel">
      <h2>${esc(t("pr_language"))}</h2>
      <div class="chips">
        <button class="chip" data-l="en" ${getLang() === "en" ? "aria-pressed" : ""}>English</button>
        <button class="chip" data-l="uz" ${getLang() === "uz" ? "aria-pressed" : ""}>O‘zbekcha</button>
      </div>
    </section>
    <section class="panel" id="look">
      <h2>${esc(t("pr_board"))}</h2>
      <div class="chips">${BOARDS.map((b) => `<button class="chip swatch sw-${b}" data-set="board" data-v="${b}" ${s.settings.board === b ? "aria-pressed" : ""}>${esc(t("board_" + b))}</button>`).join("")}</div>
      <h2>${esc(t("pr_pieces"))}</h2>
      <div class="chips">${PIECES.map((p) => `<button class="chip" data-set="pieces" data-v="${p}" ${s.settings.pieces === p ? "aria-pressed" : ""}>${esc(t("pieces_" + p))}</button>`).join("")}</div>
      <h2>${esc(t("pr_sound"))}</h2>
      <div class="chips">${["on", "off"].map((v) => `<button class="chip" data-set="sound" data-v="${v}" ${(s.settings.sound ? "on" : "off") === v ? "aria-pressed" : ""}>${esc(t(v))}</button>`).join("")}</div>
    </section>
    <section class="panel">
      <h2>${esc(t("pr_history"))}</h2>
      ${games.length ? `<ul class="history">${games.map((g) => `
        <li><b class="${resKey(g)}">${esc(t(resKey(g)))}</b>
          <span class="muted">${esc(g.online ? `${t("g_vs")} ${g.opp || "?"}` : t("pr_vs", { n: g.level }))} · ${new Date(g.date).toLocaleDateString()}</span></li>`).join("")}</ul>`
        : `<p class="muted">${esc(t("pr_none"))}</p>`}
    </section>
    <section class="panel">
      <h2>${esc(t("credits_title"))}</h2>
      <p class="muted small">${esc(t("credits_text"))}</p>
    </section>
    <button class="btn danger" id="reset">${esc(t("pr_reset"))}</button>`;

  const si = root.querySelector("#signin");
  if (si) signInBlock(si, () => render(root));
  root.querySelector("#signout")?.addEventListener("click", () => { signOut(); render(root); });
  root.querySelector("#look").onclick = (e) => {
    const b = e.target.closest("[data-set]");
    if (!b) return;
    update((st) => { st.settings[b.dataset.set] = b.dataset.set === "sound" ? b.dataset.v === "on" : b.dataset.v; });
    applySettings();
    b.parentElement.querySelectorAll("[data-set]").forEach((x) => x.toggleAttribute("aria-pressed", x === b));
  };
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
