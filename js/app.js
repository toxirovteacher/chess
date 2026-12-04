import { gatePage, inTelegram } from "./signin.js";
// Router and shell. Each page is a module exporting render(root, params) -> optional cleanup().
import { t, setLang, getLang, onLang } from "./i18n.js";
import { load, update } from "./store.js";
import { setMuted } from "./sound.js";
import { loginWebApp, signedIn, refreshMe, wakeServer } from "./net.js";

const ROUTES = {
  home: () => import("./pages/home.js"),
  learn: () => import("./pages/learn.js"),
  lesson: () => import("./pages/lesson.js"),
  puzzles: () => import("./pages/puzzles.js"),
  rush: () => import("./pages/rush.js"),
  games: () => import("./pages/games.js"),
  online: () => import("./pages/online.js"),
  game: () => import("./pages/game.js"),
  play: () => import("./pages/play.js"),
  review: () => import("./pages/review.js"),
  profile: () => import("./pages/profile.js"),
};
const TABS = ["home", "online", "puzzles", "learn", "profile"];
const TAB_OF = { lesson: "learn", rush: "puzzles", games: "learn", game: "online", play: "online", review: "online" };
const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  learn: "M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-4a3 3 0 0 0-3 3",
  puzzles: "M9 3h6v3a2 2 0 1 0 4 0h2v6h-3a2 2 0 1 0 0 4h3v5H3V9h3a2 2 0 1 0 0-4H3V3z",
  play: "M8 5v14l11-7z",
  online: "M8 5v14l11-7z",
  review: "M4 19V9m6 10V5m6 14v-7m4 7H2",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0",
};

const $ = (s) => document.querySelector(s);
let cleanup = null;

function parse() {
  const [name, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  return { name: ROUTES[name] ? name : "home", params: rest.map(decodeURIComponent) };
}

function shell() {
  $("#lang").textContent = t("lang_switch");
  $("#footer").textContent = t("footer");
  $("#tabs").innerHTML = TABS.map((k) => `
    <a href="#/${k}" data-tab="${k}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg><span>${t(k === "online" ? "nav_play" : "nav_" + k)}</span>
    </a>`).join("");
  markTab();
}

function markTab() {
  const { name } = parse();
  const tab = TAB_OF[name] || name;
  const tg = globalThis.Telegram?.WebApp;
  if (tg?.BackButton) name === "home" ? tg.BackButton.hide() : tg.BackButton.show();
  document.querySelectorAll("#tabs a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === tab));
}

const loader = () => `<div class="loader" role="status"><span class="spin" aria-hidden="true"></span><span>${t("loading")}</span></div>`;

async function route() {
  const { name, params } = parse();
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  markTab();
  const root = $("#view");
  // Start each page at the top straight away, and only show the spinner if a page is genuinely slow,
  // so quick page changes don't flash.
  window.scrollTo(0, 0);
  root.className = `view view-${name}`;
  const slow = setTimeout(() => { root.innerHTML = loader(); }, 180);
  try {
    const mod = await ROUTES[name]();
    root.innerHTML = "";
    clearTimeout(slow);
    cleanup = await mod.render(root, params);
  } finally {
    clearTimeout(slow);
    document.getElementById("boot")?.remove();
  }
  root.focus({ preventScroll: true });
}

// Apply saved look and sound settings.
export function applySettings() {
  const st = load().settings;
  document.body.dataset.board = st.board;
  setMuted(!st.sound);
}

// Inside Telegram the site opens with #tgWebAppData=...; load Telegram's script before routing.
function loadTelegram() {
  if (!/tgWebApp/.test(location.hash + location.search)) return Promise.resolve();
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-web-app.js";
    s.onload = s.onerror = () => resolve();
    document.head.appendChild(s);
  }).then(() => {
    const tg = globalThis.Telegram?.WebApp;
    if (!tg) return;
    document.body.classList.add("in-telegram");
    tg.ready();
    tg.expand();
    // Dragging a piece downwards must not close the app.
    try { if (tg.isVersionAtLeast?.("7.7")) tg.disableVerticalSwipes(); } catch { /* older Telegram */ }
    try { tg.setHeaderColor("#0B1230"); tg.setBackgroundColor("#0B1230"); tg.setBottomBarColor?.("#0B1230"); } catch { /* older Telegram */ }
    tg.BackButton.onClick(() => { location.hash = "#/home"; });
  });
}

// Frosted glass is costly on weak phones; Telegram tags low-end Android devices with "LOW" in the user agent.
function pickPerformanceMode() {
  const n = navigator, ua = n.userAgent || "";
  const weak = /\bLOW\)?\s*$/.test(ua) || (n.deviceMemory && n.deviceMemory <= 2) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4);
  if (weak) document.body.classList.add("lite");
}

export async function start() {
  pickPerformanceMode();
  applySettings();
  wakeServer();
  // Never let a slow Telegram script keep students staring at a blank page.
  await Promise.race([loadTelegram(), new Promise((r) => setTimeout(r, 4000))]);
  // EduNest Chess lives inside Telegram only. In a normal browser, show one "Open in Telegram" page.
  // (localhost keeps the full app so it can be tested.)
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]gate\b/.test(location.search);
  if (!inTelegram() && !/tgWebApp/.test(location.hash + location.search) && !local) {
    const saved0 = load().lang;
    setLang(saved0 || (/^uz\b/i.test(navigator.language) || !/^en\b/i.test(navigator.language) ? "uz" : "en"));
    return gatePage();
  }
  // Signed-in automatically inside Telegram; on the web, refresh the saved account quietly.
  const initData = globalThis.Telegram?.WebApp?.initData;
  const auth = initData ? loginWebApp(initData).catch(() => null) : signedIn() ? refreshMe().catch(() => null) : null;
  const invite = new URLSearchParams(location.search).get("game");
  if (invite && /^[a-z2-9]{8}$/.test(invite)) {
    await auth;
    history.replaceState(null, "", location.pathname + `#/game/${invite}`);
  }
  const saved = load().lang;
  const tg = globalThis.Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
  const guess = saved || (tg === "uz" || /^uz\b/i.test(navigator.language) ? "uz" : "en");
  if (guess !== getLang()) setLang(guess);
  document.documentElement.lang = getLang();
  $("#lang").addEventListener("click", () => {
    const next = getLang() === "en" ? "uz" : "en";
    update((s) => { s.lang = next; });
    setLang(next);
  });
  onLang(() => { shell(); route(); });
  window.addEventListener("hashchange", route);
  shell();
  route();
}

start();
