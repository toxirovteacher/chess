// Small rank badge: "♝ Bishop" (or "☆ New" for the first five games).
import { t } from "./i18n.js";
import { rankOf } from "./logic.js";

export function rankBadge(rating, games) {
  const r = rankOf(rating ?? 1200, games ?? 0);
  return `<span class="rank rank-${r.key}" title="${t("rank_" + r.key)}"><span aria-hidden="true">${r.icon}</span> ${t("rank_" + r.key)}</span>`;
}
