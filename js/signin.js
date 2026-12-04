// The app lives only inside Telegram, where the student's account is known without any login step.
// If the automatic sign-in hasn't finished (slow network), show progress and a retry button.
import { t } from "./i18n.js";
import { esc } from "./data.js";
import { loginWebApp, signedIn } from "./net.js";

export const BOT = "edunestchess_bot";
export const BOT_LINK = `https://t.me/${BOT}`;
export const inTelegram = () => Boolean(globalThis.Telegram?.WebApp?.initData);

export function signInBlock(el, onDone) {
  const tryNow = async () => {
    el.innerHTML = `<section class="panel signin"><div class="loader small" role="status"><span class="spin" aria-hidden="true"></span><span>${esc(t("tg_connecting"))}</span></div></section>`;
    try {
      if (!inTelegram()) throw new Error("outside Telegram");
      await loginWebApp(globalThis.Telegram.WebApp.initData);
      if (signedIn()) return onDone();
      throw new Error("no session");
    } catch {
      el.innerHTML = `<section class="panel signin">
        <h2>${esc(t("tg_failed_title"))}</h2>
        <p class="muted">${esc(t("tg_failed_text"))}</p>
        <button class="btn primary big" id="retry">${esc(t("pz_retry"))}</button></section>`;
      el.querySelector("#retry").onclick = tryNow;
    }
  };
  tryNow();
}

/** Full-screen page shown when the link is opened in an ordinary browser. */
export function gatePage() {
  document.body.classList.add("gate-mode");
  document.body.innerHTML = `
    <main class="gate">
      <div class="gate-card glass">
        <img src="assets/logo.svg" alt="" width="88" height="88">
        <h1><b>EduNest</b> Chess</h1>
        <p>${esc(t("gate_text"))}</p>
        <a class="btn primary huge" href="${BOT_LINK}?start=web">✈ ${esc(t("on_open_tg"))}</a>
        <p class="muted small">@${BOT}</p>
      </div>
    </main>`;
}
