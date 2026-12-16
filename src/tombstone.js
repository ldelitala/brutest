// src/tombstone.js
// DR-20 S-3 — champion tombstone: the Home page (between the leaderboard and
// the trophy shelf) carries a stone for the season champion. Crowned -> the
// champion's name and week; tap opens a hand-rolled epitaph dialog with the
// champion's local high-score stats and an epitaph picked in this browser
// (hash of champion + seasonId — stable for the week, different next week,
// zero backend, per DR-20 decisions). No champion -> a patch of empty soil
// with nothing to tap.
//
// The dialog is deliberately minimal (risks.md): focus moves in on open and
// back on close; Esc, the backdrop, and the close button all close it.
// Node-safe: window-injected like the other modules.

import { t } from "./i18n.js";
import { seasonIdFromDate } from "./season.js";
import { sanitizeInitials } from "./highscores.js";
import { RIVAL_NAME } from "./highscore.js";
import { DEFAULT_PLAYER_NAME } from "./identity.js";

// Epitaph pool size: the pool lives in i18n as epitaph.1 .. epitaph.10.
export const EPITAPH_COUNT = 10;
const GAMES = ["ttt", "cf4", "oth", "serp", "zom"];

// Deterministic string hash (djb2, unsigned). Same input -> same number.
export function epitaphHash(value) {
  let h = 5381;
  for (const ch of String(value)) h = ((h << 5) + h + ch.codePointAt(0)) >>> 0;
  return h;
}

// Epitaph index for a (champion, seasonId) pair: stable within the week,
// changes when either changes (ADR: local + deterministic, no backend).
export function epitaphIndex(champion, seasonId) {
  return epitaphHash(`${String(champion || "").trim()}|${seasonId}`) % EPITAPH_COUNT;
}

// The translated epitaph string for a (champion, seasonId) pair.
export function epitaphFor(champion, seasonId) {
  return t(`epitaph.${epitaphIndex(champion, seasonId) + 1}`);
}

// The week a champion reigned: the season's week minus one (the champion was
// crowned FROM the finished week's leaderboard at rollover). Year-boundary
// safe: "YYYY-W01" walks back into the previous year's last week.
export function prevSeasonId(seasonId) {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(String(seasonId || ""));
  if (!m) return String(seasonId || "");
  const year = Number(m[1]);
  const week = Number(m[2]);
  // Week 1's Thursday: Jan 1 (or the first Thursday when Jan 1 is Fri-Sun).
  const jan1 = new Date(year, 0, 1);
  const jan1Dow = (jan1.getDay() + 6) % 7; // Monday = 0
  const thursday1 = new Date(year, 0, 1 + ((3 - jan1Dow + 7) % 7));
  const prevThursday = new Date(thursday1.getTime() + (week - 2) * 7 * 86400000);
  return seasonIdFromDate(prevThursday);
}

// The champion's local stats: their best score per game on the persistent
// high-score boards ("brutest-highscores", never reset by season rollover),
// matched on the arcade initials of their name. Returns [{ game, score }].
export function championScores(highScores, champion) {
  const initials = sanitizeInitials(champion);
  if (!initials) return [];
  const out = [];
  for (const game of GAMES) {
    const rows = Array.isArray(highScores?.[game]) ? highScores[game] : [];
    const mine = rows.filter((e) => sanitizeInitials(e.initials) === initials);
    if (mine.length) out.push({ game, score: Math.max(...mine.map((e) => e.score)) });
  }
  return out;
}

// Display a stored champion name: canonical "Rival"/"Player" read translated,
// everything else is the user's own name (mirrors app.js displayPlayer).
export function displayChampion(name) {
  if (name === RIVAL_NAME) return t("lbl.rival");
  if (name === DEFAULT_PLAYER_NAME) return t("profile.default");
  return name;
}

// Close any open epitaph dialog (idempotent).
export function closeEpitaphPopup(win = typeof window !== "undefined" ? window : null) {
  if (!win?.document || typeof win.document.querySelector !== "function") return;
  const backdrop = win.document.querySelector(".tomb-backdrop");
  if (!backdrop) return;
  if (backdrop._onKey && typeof win.removeEventListener === "function") {
    win.removeEventListener("keydown", backdrop._onKey);
  }
  backdrop.remove();
}

// Open the epitaph dialog for a crowned champion. Focus moves to the close
// button; Esc, backdrop click, and the close button all close it and restore
// focus to `tomb` (the trigger). Returns the panel element.
export function openEpitaphPopup(win, { tomb, champion, season, highScores }) {
  closeEpitaphPopup(win);
  const doc = win.document;
  const backdrop = doc.createElement("div");
  backdrop.className = "tomb-backdrop";
  const pop = doc.createElement("div");
  pop.className = "tomb-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-modal", "true");
  pop.setAttribute("aria-labelledby", "tomb-pop-title");

  const head = doc.createElement("div");
  head.className = "tomb-pop-head";
  const title = doc.createElement("h3");
  title.id = "tomb-pop-title";
  title.textContent = t("tomb.epitaph.title");
  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "tomb-close";
  closeBtn.setAttribute("aria-label", t("tomb.close"));
  closeBtn.textContent = "\u2715"; // ✕
  head.append(title, closeBtn);

  const ep = doc.createElement("p");
  ep.className = "tomb-ep";
  ep.textContent = `\u201C${epitaphFor(champion, season?.seasonId)}\u201D`;

  const stats = doc.createElement("p");
  stats.className = "tomb-stats";
  const scores = championScores(highScores, champion);
  stats.textContent = scores.length
    ? scores.map((s) => `${t(`game.${s.game}`)} \u00B7 ${t("tomb.best")} ${s.score}`).join(" \u00B7 ")
    : t("tomb.nostats");

  pop.append(head, ep, stats);
  backdrop.appendChild(pop);
  doc.body.appendChild(backdrop);

  const close = () => {
    closeEpitaphPopup(win);
    if (tomb && typeof tomb.focus === "function") tomb.focus();
  };
  const onKey = (event) => {
    if (event && event.key === "Escape") close();
  };
  backdrop._onKey = onKey;
  if (typeof win.addEventListener === "function") win.addEventListener("keydown", onKey);
  backdrop.addEventListener("click", (event) => {
    if (event && event.target === backdrop) close();
  });
  closeBtn.addEventListener("click", close);
  if (typeof closeBtn.focus === "function") closeBtn.focus();
  return pop;
}

// Render the champion zone into `el` (the #champion-tomb container).
// Crowned: a tappable stone (name + week, dialog popup). No champion: an
// empty-soil variant with no listeners — nothing to tap.
export function renderChampionShrine(win, el, { season, highScores }) {
  if (!el || typeof el.innerHTML !== "string") return;
  el.innerHTML = "";
  const champion = String(season?.champion || "").trim();
  if (!champion) {
    const soil = win.document.createElement("div");
    soil.className = "tomb empty-soil";
    const line = win.document.createElement("span");
    line.className = "tomb-soil";
    line.textContent = t("tomb.soil");
    soil.appendChild(line);
    el.appendChild(soil);
    return;
  }
  const tomb = win.document.createElement("div");
  tomb.className = "tomb crowned";
  tomb.setAttribute("role", "button");
  tomb.setAttribute("tabindex", "0");
  tomb.setAttribute("aria-haspopup", "dialog");
  tomb.setAttribute("aria-label", t("tomb.tap", { name: displayChampion(champion) }));
  const who = win.document.createElement("span");
  who.className = "tomb-who";
  who.textContent = displayChampion(champion);
  const week = win.document.createElement("span");
  week.className = "tomb-week";
  week.textContent = t("tomb.week", { week: prevSeasonId(season?.seasonId) });
  tomb.append(who, week);
  el.appendChild(tomb);
  const open = () => openEpitaphPopup(win, { tomb, champion, season, highScores });
  tomb.addEventListener("click", open);
  tomb.addEventListener("keydown", (event) => {
    if (event && (event.key === "Enter" || event.key === " ")) open();
  });
}