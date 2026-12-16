// src/daily.js
// Daily challenge store (DR-10 S-2): one deterministic pick per local day — a
// game (tic-tac-toe / connect-four / othello) and a mode (Easy vs Human vs
// Human) seeded from the date, so the challenge is stable across reloads and
// testable in Node. Completion: a recorded match for the chosen game whose
// timestamp falls on the same day marks it done and grants +1 leaderboard
// point (one extra win for the identity player on the DR-9 board). Pure +
// guarded storage, mirrors season.js/highscore.js.
//
// Data contract (DR-10): { date, game, mode, done }, localStorage key
// "brutest-daily". date is the local "YYYY-MM-DD" key the challenge is for;
// game is the full game name (history-style); mode is "Easy" or "Human vs
// Human". done is idempotent: already-done stays done, one reward per day.

import { recordOutcome } from "./highscore.js";
import { t } from "./i18n.js";

export const DAILY_KEY = "brutest-daily";
const GAMES = ["tic-tac-toe", "connect-four", "othello"];
// The human-vs-human mode's canonical stored value (also persisted in daily
// states and match records); displayed via modeLabel -> t("mode.hvh").
export const MODE_HVH = "Human vs Human";
const MODES = ["Easy", MODE_HVH];
// Game -> i18n key (DR-17 S-2): labels resolve via t() at render time.
const GAME_LABELS = {
  "tic-tac-toe": "game.ttt",
  "connect-four": "game.cf4",
  "othello": "game.oth",
};
const LEADERBOARD_KEYS = {
  "tic-tac-toe": "ttt",
  "connect-four": "cf4",
  "othello": "oth",
};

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

// Local calendar-day key for a Date: "YYYY-MM-DD" in the player's local time,
// matching the contract's Local date key. The day rolls over at local midnight.
export function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Local calendar-day key for an ISO timestamp (match records store ISO).
export function matchDayKey(isoTimestamp) {
  return dateKey(new Date(isoTimestamp));
}

// Deterministic seed from a date key: a stable 32-bit integer hash, so the
// pick never depends on stored RNG state (D-3) and is stable across reloads.
function hashDate(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  return h;
}

// The day's pick: game = games[seed % 3], mode = modes[seed % 2].
export function pickDaily(date) {
  const seed = hashDate(dateKey(date));
  return { game: GAMES[seed % GAMES.length], mode: MODES[seed % MODES.length] };
}

// A fresh daily state for `date`: the day's pick, not done yet.
export function createDaily(date) {
  const pick = pickDaily(date);
  return { date: dateKey(date), game: pick.game, mode: pick.mode, done: false };
}

// Boot/refresh: same day keeps the stored state (already-done stays done);
// any other date (or a corrupt empty state) returns a fresh state for `date`
// with done reset and the new day's pick.
export function refreshDaily(daily, date) {
  if (daily && daily.date === dateKey(date)) return daily;
  return createDaily(date);
}

// Leaderboard key (ttt/cf4/oth) for the daily game, used by the reward.
export function leaderboardKeyFor(game) {
  return LEADERBOARD_KEYS[game] || "";
}

// Display label for a game, translated at render time; empty for unknown games.
export function gameLabel(game) {
  return GAME_LABELS[game] ? t(GAME_LABELS[game]) : "";
}

// Display label for a stored mode value ("Easy"/"Medium"/"Hard" tiers or the
// human-vs-human constant), translated at render time. Unknown values pass
// through unchanged so legacy records never render blank.
export function modeLabel(mode) {
  if (!mode) return "";
  if (mode === MODE_HVH) return t("mode.hvh");
  const tier = mode.toLowerCase();
  if (tier === "easy" || tier === "medium" || tier === "hard") return t("tier." + tier);
  return mode;
}

// Completion check: true when a recorded match is for the chosen game and its
// timestamp falls on the same local day as the challenge. The mode is a
// suggestion, not part of the completion key (completion is keyed by date +
// game, per the DR-10 risk note). An already-done day never re-triggers.
export function isDailyComplete(daily, match) {
  if (!daily || daily.done) return false;
  if (!match || !match.game || !match.timestamp) return false;
  return match.game === daily.game && matchDayKey(match.timestamp) === daily.date;
}

// Reward: +1 leaderboard point for the identity player in the daily game,
// expressed as one extra win in that game's DR-9 tally (D-4: no second points
// economy). A null/empty player name records nothing. Unknown daily game →
// no-op.
export function grantDailyReward(board, daily, identityName) {
  if (!daily || !identityName) return board;
  const key = leaderboardKeyFor(daily.game);
  if (!key) return board;
  return recordOutcome(board, key, "X", { X: identityName, O: null });
}

// Coerce any parsed value into a valid daily shape. Missing or invalid
// game/mode fall back to the date-seeded pick; done is boolean-coerced so
// corrupt storage never crashes rendering.
export function sanitizeDaily(value) {
  if (!value || typeof value !== "object") return createDaily(new Date());
  const date = typeof value.date === "string" ? value.date : "";
  const done = value.done === true;
  if (!date) return createDaily(new Date());
  const pick = pickDaily(new Date(`${date}T12:00:00`));
  const game = GAMES.includes(value.game) ? value.game : pick.game;
  const mode = MODES.includes(value.mode) ? value.mode : pick.mode;
  return { date, game, mode, done };
}

export function serializeDaily(daily) {
  return JSON.stringify(daily);
}

// Parse stored JSON into a daily state. Invalid JSON or a non-object falls
// back to a fresh today state (never throws).
export function parseDaily(json) {
  if (!json) return createDaily(new Date());
  try {
    return sanitizeDaily(JSON.parse(json));
  } catch {
    return createDaily(new Date());
  }
}

export function readDaily(storage = defaultStorage()) {
  if (!storage) return createDaily(new Date());
  try {
    return parseDaily(storage.getItem(DAILY_KEY));
  } catch {
    return createDaily(new Date());
  }
}

// Persist a daily state. Returns the state; when storage is unavailable the
// write is a silent no-op (caller keeps the in-memory value for the session).
export function writeDaily(daily, storage = defaultStorage()) {
  if (!storage) return daily;
  try {
    storage.setItem(DAILY_KEY, serializeDaily(daily));
  } catch {
    // persist failed; the in-memory daily still applies for the session
  }
  return daily;
}
