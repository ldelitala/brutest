// src/season.js
// Weekly season store (DR-10 S-1): one season per ISO week (Monday start), with
// a champion crowned from the finished week's leaderboard. Pure + Node-testable,
// mirrors identity.js/highscore.js: storage access is guarded so the module
// runs in Node tests and in blocked-storage browsers without crashing.
//
// Data contract (DR-10): { seasonId, champion, startedAt }, localStorage key
// "brutest-season". seasonId format "YYYY-Www" from the ISO week (Monday
// start). champion is the previous week's leaderboard winner ("" when none).
// The DR-9 leaderboard store ("brutest-leaderboard") carries an optional
// seasonId stamped on reset; old rows without it still parse.

import { resetLeaderboard, RIVAL_NAME } from "./highscore.js";
import { DEFAULT_PLAYER_NAME } from "./identity.js";
import { t } from "./i18n.js";

export const SEASON_KEY = "brutest-season";
const GAMES = ["ttt", "cf4", "oth", "serp", "zom"];

// Resolve a storage that silently no-ops when localStorage is unavailable
// (Node/tests or blocked browser storage). Returns null when unusable.
function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

// Season id from the ISO week of `date`: "YYYY-Www" (Monday start, week 1 is
// the week containing the first Thursday of the year). Dates in the same local
// week always map to one id, so the rollover boundary is Monday 00:00.
export function seasonIdFromDate(date) {
  const day = (date.getDay() + 6) % 7; // Monday = 0
  const thursday = new Date(date.getTime() + (3 - day) * 86400000);
  const year = thursday.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const week = Math.floor((thursday - jan1) / 86400000 / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

// A fresh season: no champion yet, no startedAt until the week begins.
export function createSeason(seasonId) {
  return { seasonId, champion: "", startedAt: "" };
}

// Human-facing season banner (DR-17 S-2): "Season 2026-W50 · Champion: Deli",
// or a keyed "no champion yet" line when none is crowned. The fixed canonical
// names "Rival" and "Player" (default) read translated for display; stored
// values stay canonical.
export function seasonLabel(season) {
  const stored = season?.champion?.trim() || "";
  const champion = stored
    ? stored === RIVAL_NAME
      ? t("lbl.rival")
      : stored === DEFAULT_PLAYER_NAME
        ? t("profile.default")
        : stored
    : t("season.none");
  return t("season.line", { id: season?.seasonId || "", champion });
}

// Coerce any parsed value into a valid season shape. Non-string fields fall
// back to empty so corrupt storage never crashes rendering.
export function sanitizeSeason(value) {
  if (!value || typeof value !== "object") return createSeason("");
  const seasonId = typeof value.seasonId === "string" ? value.seasonId : "";
  const champion = typeof value.champion === "string" ? value.champion : "";
  const startedAt = typeof value.startedAt === "string" ? value.startedAt : "";
  return { seasonId, champion, startedAt };
}

export function serializeSeason(season) {
  return JSON.stringify(season);
}

// Parse stored JSON into a season. Invalid JSON or a non-object falls back to
// a fresh empty season (never throws).
export function parseSeason(json) {
  if (!json) return createSeason("");
  try {
    return sanitizeSeason(JSON.parse(json));
  } catch {
    return createSeason("");
  }
}

export function readSeason(storage = defaultStorage()) {
  if (!storage) return createSeason("");
  try {
    return parseSeason(storage.getItem(SEASON_KEY));
  } catch {
    return createSeason("");
  }
}

// Persist a season. Returns the season; when storage is unavailable the write
// is a silent no-op (caller keeps the in-memory value for the session).
export function writeSeason(season, storage = defaultStorage()) {
  if (!storage) return season;
  try {
    storage.setItem(SEASON_KEY, serializeSeason(season));
  } catch {
    // persist failed; the in-memory season still applies for the session
  }
  return season;
}

// Crown the champion of a finished week's leaderboard: the player with the
// most total wins across all games. Ties break on total draws, then name, so
// the pick is deterministic. Returns "" when nobody has a win yet.
export function crownChampion(board) {
  let best = null;
  for (const [name, tally] of Object.entries(board?.players || {})) {
    let wins = 0;
    let draws = 0;
    for (const game of GAMES) {
      wins += tally?.[game]?.wins || 0;
      draws += tally?.[game]?.draws || 0;
    }
    if (wins === 0) continue;
    if (
      !best ||
      wins > best.wins ||
      (wins === best.wins && (draws > best.draws || (draws === best.draws && name.localeCompare(best.name) < 0)))
    ) {
      best = { name, wins, draws };
    }
  }
  return best ? best.name : "";
}

// Boot rollover check. When the stored season is not the current ISO week, the
// finished week's leaderboard champion is crowned and the leaderboard resets
// for the new season (stamped with the new seasonId). Same week → no reset.
// A first-run user (no stored season, empty leaderboard) enters a fresh season
// with no champion. Returns { season, leaderboard, rolledOver }.
export function applySeasonRollover(season, currentSeasonId, leaderboard, now = new Date()) {
  if (season.seasonId === currentSeasonId) {
    return { season, leaderboard, rolledOver: false };
  }
  const champion = crownChampion(leaderboard);
  const next = {
    seasonId: currentSeasonId,
    champion,
    startedAt: now.toISOString(),
  };
  return { season: next, leaderboard: resetLeaderboard(currentSeasonId), rolledOver: true };
}
