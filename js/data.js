// Loads and caches the site's JSON data.
const cache = {};
const get = (path) => (cache[path] ??= fetch(new URL(`../${path}`, import.meta.url)).then((r) => {
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}));

export const lessons = () => get("data/lessons/level1.json");
export const puzzles = () => get("data/puzzles.json");

export const LEVELS = [1, 2, 3, 4, 5, 6];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export async function nextLesson(done) {
  const L = await lessons();
  return L.find((l) => !done[l.id]) ?? null;
}
