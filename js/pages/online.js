import { rankBadge } from "../rank.js";
const catOf = (m) => (m <= 1 ? "bullet" : m <= 5 ? "blitz" : "rapid");
import { t } from "../i18n.js";
import { esc } from "../data.js";
import { api, me, signedIn, onAuth } from "../net.js";
import { listen } from "../rt.js";
import { signInBlock } from "../signin.js";

const TCS = [1, 3, 5, 10];
const TC_KEY = "edunest-chess-tc";
const CATS = ["bullet", "blitz", "rapid"];

export async function render(root) {
  const stops = [];
  let searching = false, poll = 0, mins = +(localStorage.getItem(TC_KEY) || 5);
  const go = (id) => { location.hash = `#/game/${id}`; };

  function draw() {
    stops.splice(0).forEach((f) => f());
    if (!signedIn()) {
      root.innerHTML = `<h1>${esc(t("on_title"))}</h1><div id="signin"></div>${otherWays()}`;
      signInBlock(root.querySelector("#signin"), draw);
      return;
    }
    const p = me();
    root.innerHTML = `
      <section class="panel play-card">
        <div class="who">
          <span class="avatar">${esc((p.name || "?")[0])}</span>
          <div><b>${esc(p.name)}</b> ${rankBadge(p.ratings?.[catOf(mins)], p.games)}<div class="ratings">${CATS.map((c) => `<span>${esc(t("cat_" + c))} <b>${p.ratings?.[c] ?? 1200}</b></span>`).join("")}</div></div>
        </div>
        <p class="muted small">${esc(t("rank_how"))}</p>
        <p class="field">${esc(t("on_time"))}</p>
        <div class="tc" id="tc">${TCS.map((m) => `<button class="chip big-chip" data-m="${m}" ${m === mins ? "aria-pressed" : ""}>${esc(t("on_min", { n: m }))}</button>`).join("")}</div>
        <button class="btn primary huge" id="play">${esc(t("on_play"))}</button>
        <div id="search" class="search" hidden><span class="spinner" aria-hidden="true"></span><span>${esc(t("on_searching"))}<br><small class="muted">${esc(t("on_search_level"))}</small></span>
          <button class="btn" id="cancel">${esc(t("on_cancel"))}</button></div>
        <button class="btn wide" id="friend">👥 ${esc(t("on_friend"))}</button>
        <div id="invite" class="invite" hidden></div>
        <p class="feedback bad" id="err" role="alert"></p>
      </section>
      ${otherWays()}
      <section class="panel"><h2>${esc(t("on_leaders"))}</h2>
        <div class="chips" id="lcats">${CATS.map((c) => `<button class="chip" data-c="${c}" ${c === "blitz" ? "aria-pressed" : ""}>${esc(t("cat_" + c))}</button>`).join("")}</div>
        <ol class="leaders" id="leaders"></ol></section>
      <section class="panel"><h2>${esc(t("on_history"))}</h2><ul class="history" id="hist"></ul></section>`;
    const $ = (s) => root.querySelector(s);

    $("#tc").onclick = (e) => {
      const m = +e.target.dataset?.m;
      if (!m) return;
      mins = m; localStorage.setItem(TC_KEY, m);
      root.querySelectorAll("#tc .chip").forEach((b) => b.toggleAttribute("aria-pressed", +b.dataset.m === m));
    };
    $("#play").onclick = startSearch;
    $("#cancel").onclick = stopSearch;
    $("#friend").onclick = makeInvite;
    $("#lcats").onclick = (e) => { const c = e.target.dataset?.c; if (c) { root.querySelectorAll("#lcats .chip").forEach((b) => b.toggleAttribute("aria-pressed", b.dataset.c === c)); leaders(c); } };
    stops.push(listen(`user:${p.id}`, (ev, data) => { if (ev === "matched" && data?.id) go(data.id); }));
    leaders("blitz");
    history();
    api("me").then((r) => { if (r.active) go(r.active); }).catch(() => {});
  }

  const otherWays = () => `
    <div class="ways">
      <a class="way" href="#/play"><b>🤖 ${esc(t("play_vs_computer"))}</b><span class="muted">${esc(t("play_level"))} 1–10</span></a>
      <a class="way" href="#/play"><b>📱 ${esc(t("play_vs_friend"))}</b><span class="muted">2 ♟</span></a>
      <a class="way" href="#/review"><b>📈 ${esc(t("nav_review"))}</b><span class="muted">${esc(t("rv_title"))}</span></a>
    </div>`;

  const err = (e) => { const el = root.querySelector("#err"); if (el) el.textContent = e?.status === 0 ? t("on_offline") : String(e?.message || ""); };

  async function startSearch() {
    if (searching) return;
    searching = true;
    root.querySelector("#play").hidden = true;
    root.querySelector("#search").hidden = false;
    const tick = async () => {
      if (!searching) return;
      try {
        const r = await api("queue", { base_ms: mins * 60000 });
        if (r.game) return go(r.game.id);
      } catch (e) { err(e); }
    };
    await tick();
    poll = setInterval(tick, 4000);
  }
  function stopSearch() {
    searching = false;
    clearInterval(poll);
    api("unqueue").catch(() => {});
    const p = root.querySelector("#play"); if (p) p.hidden = false;
    const s = root.querySelector("#search"); if (s) s.hidden = true;
  }

  async function makeInvite() {
    const box = root.querySelector("#invite");
    try {
      const r = await api("challenge", { base_ms: mins * 60000 });
      const share = `https://t.me/share/url?url=${encodeURIComponent(r.tg)}&text=${encodeURIComponent("♟ EduNest Chess")}`;
      box.hidden = false;
      box.innerHTML = `<p>${esc(t("on_friend_text"))}</p>
        <input class="link" readonly value="${esc(r.tg)}" aria-label="link">
        <div class="row wrap"><a class="btn primary" id="share" href="${esc(share)}" target="_blank" rel="noopener">✈ ${esc(t("on_share"))}</a>
        <button class="btn" id="copy">${esc(t("on_copy"))}</button></div>
        <p class="status"><span class="spinner" aria-hidden="true"></span> ${esc(t("on_waiting_friend"))}</p>`;
      const tgApp = globalThis.Telegram?.WebApp;
      if (tgApp?.openTelegramLink) box.querySelector("#share").onclick = (e) => { e.preventDefault(); tgApp.openTelegramLink(share); };
      box.querySelector("#copy").onclick = async () => {
        try { await navigator.clipboard.writeText(r.tg); } catch { box.querySelector(".link").select(); }
        box.querySelector("#copy").textContent = t("on_copied");
      };
      const id = setInterval(async () => {
        try { const g = (await api("game", { code: r.game.code })).game; if (g.status === "active") go(g.id); } catch { /* keep waiting */ }
      }, 4000);
      stops.push(() => clearInterval(id));
    } catch (e) { err(e); }
  }

  async function leaders(cat) {
    const el = root.querySelector("#leaders");
    try {
      const r = await api("leaders", { cat });
      el.innerHTML = r.players.length ? r.players.map((p) => `<li><span>${esc(p.name)}${p.username ? ` <small class="muted">@${esc(p.username)}</small>` : ""}</span><span>${rankBadge(p.ratings?.[cat], p.games)} <b>${p.ratings?.[cat] ?? 1200}</b></span></li>`).join("")
        : `<li class="muted">${esc(t("on_no_leaders"))}</li>`;
    } catch { el.innerHTML = ""; }
  }

  async function history() {
    const el = root.querySelector("#hist");
    try {
      const r = await api("history");
      const my = me().id;
      el.innerHTML = r.games.length ? r.games.map((g) => {
        const white = g.white?.id === my, opp = white ? g.black : g.white;
        const res = g.result === "1/2-1/2" ? "res_draw" : (g.result === "1-0") === white ? "res_win" : "res_loss";
        const d = white ? g.white_delta : g.black_delta;
        return `<li><a href="#/game/${g.id}"><b class="${res}">${esc(t(res))}</b> <span class="muted">${esc(t("g_vs"))} ${esc(opp?.name || "?")} · ${esc(t("on_min", { n: g.base_ms / 60000 }))}${d ? ` · ${d > 0 ? "+" : ""}${d}` : ""}</span></a></li>`;
      }).join("") : `<li class="muted">${esc(t("on_no_history"))}</li>`;
    } catch { el.innerHTML = ""; }
  }

  draw();
  const offAuth = onAuth(() => draw());
  return () => { if (searching) stopSearch(); stops.forEach((f) => f()); offAuth(); };
}
