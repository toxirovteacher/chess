// "Sign in with Telegram" block. Inside Telegram sign-in is automatic; on the web we show Telegram's login button.
import { t } from "./i18n.js";
import { esc } from "./data.js";
import { loginWidget } from "./net.js";

const BOT = "edunestchess_bot";

export function signInBlock(el, onDone) {
  el.innerHTML = `
    <section class="panel signin">
      <h2>${esc(t("on_signin_title"))}</h2>
      <p class="muted">${esc(t("on_signin_text"))}</p>
      <a class="btn primary big" href="https://t.me/${BOT}">✈ ${esc(t("on_open_tg"))}</a>
      <p class="muted small">${esc(t("on_or_web"))}</p>
      <div class="tg-widget"></div>
      <p class="feedback bad" role="alert"></p>
    </section>`;
  globalThis.eduTgAuth = (user) =>
    loginWidget(user).then(onDone).catch(() => { el.querySelector(".feedback").textContent = t("sign_in_failed"); });
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://telegram.org/js/telegram-widget.js?22";
  s.dataset.telegramLogin = BOT;
  s.dataset.size = "large";
  s.dataset.radius = "12";
  s.dataset.onauth = "eduTgAuth(user)";
  s.dataset.requestAccess = "write";
  el.querySelector(".tg-widget").appendChild(s);
}
