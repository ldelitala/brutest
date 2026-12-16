// src/highscores.js
// BRUTEST arcade high-score store (DR-14 S-1): per-game top-5 tables signed
// with three initials. Persists under localStorage key "brutest-highscores".
// Pure + Node-testable, mirrors highscore.js: storage access is guarded so the
// module runs in Node tests and in blocked-storage browsers without crashing.
//
// Data contract (DR-14): { ttt: Entry[], cf4: Entry[], oth: Entry[], serp: Entry[], zom: Entry[], svd: Entry[] }
// where Entry = { score, initials, at }. Each table holds at most 5 entries
// sorted by score descending; ties keep the earlier entry first (stable insert).
// Independent of "brutest-leaderboard": season rollover never touches it (D-2).
// DR-16 S-2 adds the "zom" table; boards stored before it still parse (the
// missing table sanitizes to empty). DR-21 adds the "svd" table the same way.

export const HIGHSCORES_KEY = "brutest-highscores";
const GAMES = ["ttt", "cf4", "oth", "serp", "zom", "svd"];
const MAX_ENTRIES = 5;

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

// A fresh board: no scores recorded yet for any game.
export function createHighScores() {
  return { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] };
}

// Score for a completed round with a human involved (DR-14 D-1):
// ttt/cf4 — human win 3, draw 1, loss 0; oth — the human's final disc count;
// oth — the human's final disc count;
// serp — the human's (bone) surviving piece count (DR-18);
// zom — win-count based (DR-16 D5): a swept city counts 1, a loss 0.
// svd — same win-count pattern (DR-21): a bot match won by the human counts 1,
// anything else 0 (a 0 never qualifies, so only wins rank).
// result ∈ "X" | "O" | "draw" (human is always X).
export function scoreFor(game, result, humanDiscs) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  if (!["X", "O", "draw"].includes(result)) throw new Error(`Unknown result: ${result}`);
  if (game === "zom" || game === "svd") return result === "X" ? 1 : 0;
  if (game === "oth" || game === "serp") {
    if (typeof humanDiscs !== "number" || !Number.isFinite(humanDiscs) || humanDiscs < 0) {
      throw new Error(`Invalid disc count: ${humanDiscs}`);
    }
    return humanDiscs;
  }
  if (result === "X") return 3;
  if (result === "draw") return 1;
  return 0;
}

// True when a score earns a spot on the table (DR-14 D-4): the table has
// fewer than 5 entries, or the score strictly beats the lowest entry. A score
// of 0 never qualifies.
export function qualifies(table, score) {
  if (!Number.isFinite(score) || score <= 0) return false;
  const entries = Array.isArray(table) ? table : [];
  if (entries.length < MAX_ENTRIES) return true;
  return score > Math.min(...entries.map((e) => e.score));
}

// Insert a score into a table: returns a NEW table sorted by score descending,
// capped at 5 entries. Insertion is stable — a tie lands after every entry
// with score >= the new score, so equal scores never displace the incumbent.
// Initials are normalized via sanitizeInitials.
export function insertScore(table, score, initials, at) {
  const entries = Array.isArray(table) ? [...table] : [];
  // Descending order: skip every leading entry with score >= the new score so
  // ties land after the incumbent. Then cap.
  let index = 0;
  while (index < entries.length && entries[index].score >= score) index += 1;
  entries.splice(index, 0, { score, initials: sanitizeInitials(initials), at: typeof at === "string" ? at : "" });
  return entries.slice(0, MAX_ENTRIES);
}

// Arcade initials: 1-3 chars of A-Z/0-9. Uppercases, strips everything else,
// truncates to 3, returns "" when nothing remains (D-3).
export function sanitizeInitials(value) {
  if (typeof value !== "string") return "";
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
}

function sanitizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (!Number.isFinite(entry.score) || entry.score < 0) return null;
  const initials = sanitizeInitials(entry.initials);
  if (!initials) return null;
  return { score: entry.score, initials, at: typeof entry.at === "string" ? entry.at : "" };
}

function sanitizeTable(table) {
  if (!Array.isArray(table)) return [];
  const entries = [];
  for (const raw of table) {
    const entry = sanitizeEntry(raw);
    if (entry) entries.push(entry);
  }
  // Sort descending, stable so equal scores keep their stored order.
  entries.sort((a, b) => b.score - a.score);
  return entries.slice(0, MAX_ENTRIES);
}

// Coerce any parsed value into a valid board shape. Unknown games and bad
// entries are dropped so corrupt storage never crashes (acceptance 8).
export function sanitizeHighScores(value) {
  const source = value && typeof value === "object" ? value : {};
  const board = createHighScores();
  for (const game of GAMES) {
    board[game] = sanitizeTable(source[game]);
  }
  return board;
}

export function serializeHighScores(board) {
  return JSON.stringify(board);
}

// Parse stored JSON into a board. Invalid JSON or a non-object falls back to
// an empty board (never throws).
export function parseHighScores(json) {
  if (!json) return createHighScores();
  try {
    return sanitizeHighScores(JSON.parse(json));
  } catch {
    return createHighScores();
  }
}

export function readHighScores(storage = defaultStorage()) {
  if (!storage) return createHighScores();
  try {
    return parseHighScores(storage.getItem(HIGHSCORES_KEY));
  } catch {
    return createHighScores();
  }
}

// Persist a board. Returns the board; when storage is unavailable the write is
// a silent no-op (caller keeps the in-memory board for the session).
export function writeHighScores(board, storage = defaultStorage()) {
  if (!storage) return board;
  try {
    storage.setItem(HIGHSCORES_KEY, serializeHighScores(board));
  } catch {
    // persist failed; the in-memory board still applies for the session
  }
  return board;
}

// Clear one game's entries, leaving the other tables untouched (used by S-2).
export function resetTable(board, game) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  return { ...board, [game]: [] };
}