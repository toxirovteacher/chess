// Router and shell. Each page is a module exporting render(root, params) -> optional cleanup().
import { t, setLang, getLang, onLang } from "./i18n.js";
import { load, update } from "./store.js";

const ROUTES = {
  home: () => import("./pages/home.js"),
  learn: () => import("./pages/learn.js"),
  lesson: () => import("./pages/lesson.js"),
  puzzles: () => import("./pages/puzzles.js"),
  play: () => import("./pages/play.js"),
  review: () => import("./pages/review.js"),
  profile: () => import("./pages/profile.js"),
};
const TABS = ["home", "learn", "puzzles", "play", "review", "profile"];
const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  learn: "M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-4a3 3 0 0 0-3 3",
  puzzles: "M9 3h6v3a2 2 0 1 0 4 0h2v6h-3a2 2 0 1 0 0 4h3v5H3V9h3a2 2 0 1 0 0-4H3V3z",
  play: "M8 5v14l11-7z",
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
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg><span>${t("nav_" + k)}</span>
    </a>`).join("");
  markTab();
}

function markTab() {
  const { name } = parse();
  const tab = name === "lesson" ? "learn" : name;
  document.querySelectorAll("#tabs a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === tab));
}

async function route() {
  const { name, params } = parse();
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  markTab();
  const root = $("#view");
  root.innerHTML = "";
  root.className = `view view-${name}`;
  const mod = await ROUTES[name]();
  cleanup = await mod.render(root, params);
  root.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

export function start() {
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
