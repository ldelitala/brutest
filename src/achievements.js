// src/achievements.js
// Decorative trophy shelf store (DR-10 S-3): fixed badge definitions — first
// win, streak x3, win each game, complete a daily challenge, play 3 days
// straight. Evaluated from outcome events (a recorded match) and the
// daily-completion event; unlocked ids persist under localStorage key
// "brutest-achievements". Purely decorative: nothing is gated or unlocked by
// a badge (D-5). Pure + guarded storage, mirrors daily.js/season.js.
//
// Data contract (DR-10): { unlocked: [ids], streak, wonGames, playDays }.
// unlocked holds each earned badge id exactly once (unlocks are idempotent);
// streak/wonGames/playDays are evaluation state kept so repeat unlocks never
// re-fire and the play-day run survives reloads. Human wins are always the X
// side (identity), so a match result "X" is a player win; "O"/"draw" reset
// the win streak and never unlock a win badge.

import { matchDayKey } from "./daily.js";

export const ACHIEVEMENTS_KEY = "brutest-achievements";
const GAME_IDS = ["tic-tac-toe", "connect-four", "othello"];
const BADGE_IDS = ["first-win", "streak-x3", "win-each-game", "daily-complete", "play-3-days"];

// Fixed decorative definitions, rendered as the trophy shelf on Home.
// label/desc hold i18n dictionary keys (DR-17 S-2), resolved via t() at
// render time so a language switch repaints without touching module state.
export const BADGES = [
  { id: "first-win", label: "ach.first-win.name", desc: "ach.first-win.desc" },
  { id: "streak-x3", label: "ach.streak-x3.name", desc: "ach.streak-x3.desc" },
  { id: "win-each-game", label: "ach.win-each-game.name", desc: "ach.win-each-game.desc" },
  { id: "daily-complete", label: "ach.daily-complete.name", desc: "ach.daily-complete.desc" },
  { id: "play-3-days", label: "ach.play-3-days.name", desc: "ach.play-3-days.desc" },
];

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

// A fresh achievements state: no badges earned yet.
export function createAchievements() {
  return { unlocked: [], streak: 0, wonGames: [], playDays: [] };
}

// Push an id onto a list only when it is not already present (idempotent).
function addId(list, id) {
  return list.includes(id) ? list : [...list, id];
}

// Local-noon day difference between two "YYYY-MM-DD" keys (exact multiples of
// one day; both are rendered as local noon so DST never skews the count).
function dayDiff(a, b) {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  return Math.round((new Date(pa[0], pa[1] - 1, pa[2], 12) - new Date(pb[0], pb[1] - 1, pb[2], 12)) / 86400000);
}

// Extend the trailing run of consecutive play days with `day`. A same-day play
// keeps the run; the next calendar day extends it; any gap resets to just
// `day`. Returns the new run (length 3 = badge earned).
function trackPlayDays(days, day) {
  if (days.length === 0) return [day];
  const last = days[days.length - 1];
  const diff = dayDiff(day, last);
  if (diff === 0) return days;
  if (diff === 1) return [...days, day];
  return [day];
}

// Evaluate a recorded outcome event (round end) against the achievements.
// Human wins (result "X") feed first-win, streak x3, and win each game; every
// recorded match feeds the play-3-days run. Returns a new state; unlocked ids
// are never duplicated. The daily-complete badge comes only from the separate
// daily-completion event (unlockDailyBadge), never from a plain match.
export function evaluateMatch(achievements, match) {
  if (!achievements || !match || !match.result || !match.timestamp) return achievements || createAchievements();
  const state = {
    unlocked: [...(achievements.unlocked || [])],
    streak: achievements.streak || 0,
    wonGames: [...(achievements.wonGames || [])],
    playDays: [...(achievements.playDays || [])],
  };

  const win = match.result === "X";

  if (win) {
    state.streak += 1;
    state.unlocked = addId(state.unlocked, "first-win");
    if (match.game && !state.wonGames.includes(match.game)) {
      state.wonGames = [...state.wonGames, match.game];
    }
    if (GAME_IDS.every((g) => state.wonGames.includes(g))) {
      state.unlocked = addId(state.unlocked, "win-each-game");
    }
    if (state.streak >= 3) {
      state.unlocked = addId(state.unlocked, "streak-x3");
    }
  } else {
    state.streak = 0;
  }

  const day = matchDayKey(match.timestamp);
  if (typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    state.playDays = trackPlayDays(state.playDays, day);
    if (state.playDays.length >= 3) {
      state.unlocked = addId(state.unlocked, "play-3-days");
    }
  }

  return state;
}

// Daily-completion event: a completed daily challenge earns the daily badge.
// Idempotent — an already-earned badge stays listed once.
export function unlockDailyBadge(achievements) {
  const state = achievements || createAchievements();
  return { ...state, unlocked: addId(state.unlocked || [], "daily-complete") };
}

// Coerce any parsed value into a valid achievements shape. Unknown badge ids,
// unknown games, malformed day keys, and non-numeric streaks fall back to
// defaults so corrupt storage never crashes rendering.
export function sanitizeAchievements(value) {
  const unlocked = [];
  if (value && Array.isArray(value.unlocked)) {
    for (const id of value.unlocked) {
      if (BADGE_IDS.includes(id) && !unlocked.includes(id)) unlocked.push(id);
    }
  }
  const streak = Number.isFinite(value?.streak) && value.streak >= 0 ? value.streak : 0;
  const wonGames = [];
  if (Array.isArray(value?.wonGames)) {
    for (const g of value.wonGames) {
      if (GAME_IDS.includes(g) && !wonGames.includes(g)) wonGames.push(g);
    }
  }
  const playDays = [];
  if (Array.isArray(value?.playDays)) {
    for (const d of value.playDays) {
      if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !playDays.includes(d)) playDays.push(d);
    }
  }
  return { unlocked, streak, wonGames, playDays };
}

export function serializeAchievements(achievements) {
  return JSON.stringify(achievements);
}

// Parse stored JSON into an achievements state. Invalid JSON or a non-object
// falls back to a fresh state (never throws).
export function parseAchievements(json) {
  if (!json) return createAchievements();
  try {
    return sanitizeAchievements(JSON.parse(json));
  } catch {
    return createAchievements();
  }
}

export function readAchievements(storage = defaultStorage()) {
  if (!storage) return createAchievements();
  try {
    return parseAchievements(storage.getItem(ACHIEVEMENTS_KEY));
  } catch {
    return createAchievements();
  }
}

// Persist an achievements state. Returns the state; when storage is
// unavailable the write is a silent no-op (caller keeps the in-memory value).
export function writeAchievements(achievements, storage = defaultStorage()) {
  if (!storage) return achievements;
  try {
    storage.setItem(ACHIEVEMENTS_KEY, serializeAchievements(achievements));
  } catch {
    // persist failed; the in-memory achievements still apply for the session
  }
  return achievements;
}
