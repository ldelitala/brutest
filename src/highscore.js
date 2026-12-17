// src/highscore.js
// BRUTEST named leaderboard store (DR-9 S-2): players keyed by name, per-game
// wins/draws. Persists under localStorage key "brutest-leaderboard". Pure +
// Node-testable, mirrors identity.js: storage access is guarded so the module
// runs in Node tests and in blocked-storage browsers without crashing.
//
// Data contract (DR-9): { players: { name: { ttt: {wins,draws}, cf4, oth, serp, zom } } }.
// Human X = identity name; human O = the fixed local "Rival"; bot mode ranks
// only the human (the bot never gets a row).
// DR-10 S-1 adds an optional "seasonId" field stamped on a season reset; old
// rows without it still parse. DR-16 S-2 adds the "zom" game (Zombie City
// Sweep): old rows without it parse with the default {wins:0,draws:0} tally
// (same optional-field pattern as seasonId). Zombie runs are win/loss only —
// a win records "X", a loss records "O" (played, no win); draws stay unused.

export const LEADERBOARD_KEY = "brutest-leaderboard";
export const RIVAL_NAME = "Rival";
const GAMES = ["ttt", "cf4", "oth", "serp", "zom", "svd"];
const EMPTY_TALLY = { wins: 0, draws: 0 };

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

// A fresh leaderboard: no players ranked yet.
export function createLeaderboard() {
  return { players: {} };
}

// A fresh leaderboard for a new season (DR-10 S-1): no players ranked yet,
// stamped with the season id. Old boards without a seasonId still parse.
export function resetLeaderboard(seasonId) {
  return { players: {}, seasonId };
}

// Resolve the owning sides that rank for a round.
// isBot: true when the O side is a bot. Human-vs-human: X = identityName,
// O = the fixed local "Rival". Bot mode: only X (the human) ranks — O is null
// and never gets a row.
export function resolveSides(isBot, identityName) {
  return { X: identityName, O: isBot ? null : RIVAL_NAME };
}

// Records a completed outcome for a game against the owning sides' names.
// result ∈ "X" | "O" | "draw". names = { X, O } from resolveSides; a null
// side never ranks. A draw records draws for every named side (bot O skipped).
export function recordOutcome(board, game, result, names) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  const players = { ...board.players };

  function bump(name, field) {
    if (!name) return;
    const existing = players[name];
    const entry = existing
      ? { ...existing }
      : { ttt: { ...EMPTY_TALLY }, cf4: { ...EMPTY_TALLY }, oth: { ...EMPTY_TALLY }, serp: { ...EMPTY_TALLY }, zom: { ...EMPTY_TALLY }, svd: { ...EMPTY_TALLY } };
    const tally = { wins: 0, draws: 0, ...(entry[game] || {}) };
    tally[field] += 1;
    entry[game] = tally;
    players[name] = entry;
  }

  if (result === "X" || result === "O") {
    bump(result === "X" ? names?.X : names?.O, "wins");
  } else if (result === "draw") {
    bump(names?.X, "draws");
    bump(names?.O, "draws");
  } else {
    throw new Error(`Unknown result: ${result}`);
  }
  return { ...board, players };
}

// Ranked rows for a game: { rank, name, wins, draws }, best wins first.
// Ties break on draws, then name, so ranking is deterministic.
export function rankedRows(board, game) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  const rows = [];
  for (const [name, tally] of Object.entries(board.players)) {
    const g = tally[game];
    if (!g) continue;
    const wins = g.wins || 0;
    const draws = g.draws || 0;
    if (wins + draws > 0) rows.push({ name, wins, draws });
  }
  rows.sort((a, b) => b.wins - a.wins || b.draws - a.draws || a.name.localeCompare(b.name));
  return rows.map((row, i) => ({ rank: i + 1, ...row }));
}

// Best score for a game = the leading player's win count (0 when unplayed).
export function bestScore(board, game) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  let best = 0;
  for (const tally of Object.values(board.players)) {
    const wins = tally[game]?.wins || 0;
    if (wins > best) best = wins;
  }
  return best;
}

// Leading player's name for a game, or null when tied at the top (or no wins).
export function leadingPlayer(board, game) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  let best = 0;
  let leader = null;
  for (const [name, tally] of Object.entries(board.players)) {
    const wins = tally[game]?.wins || 0;
    if (wins > best) {
      best = wins;
      leader = name;
    } else if (wins === best && wins > 0) {
      leader = null; // tied at the top
    }
  }
  return leader;
}

// True when a game has any recorded round (wins or draws) — a draw-only board
// still counts as played, so the table never reads "no scores yet".
export function hasPlayed(board, game) {
  if (!GAMES.includes(game)) throw new Error(`Unknown game: ${game}`);
  for (const tally of Object.values(board.players)) {
    const g = tally[game];
    if (g && (g.wins || g.draws)) return true;
  }
  return false;
}

// Coerce any parsed value into a valid leaderboard shape. Unknown games and
// non-numeric tallies fall back to zero so corrupt storage never crashes.
export function sanitizeLeaderboard(value) {
  const players = {};
  if (value && typeof value === "object" && value.players && typeof value.players === "object") {
    for (const [name, tally] of Object.entries(value.players)) {
      if (!tally || typeof tally !== "object") continue;
      const per = {};
      for (const game of GAMES) {
        const g = tally[game] || {};
        const wins = Number.isFinite(g.wins) && g.wins >= 0 ? g.wins : 0;
        const draws = Number.isFinite(g.draws) && g.draws >= 0 ? g.draws : 0;
        per[game] = { wins, draws };
      }
      players[name] = per;
    }
  }
  const seasonId =
    value && typeof value === "object" && typeof value.seasonId === "string" ? value.seasonId : "";
  return seasonId ? { players, seasonId } : { players };
}

export function serializeLeaderboard(board) {
  return JSON.stringify(board);
}

// Parse stored JSON into a leaderboard. Invalid JSON or a non-object falls
// back to an empty board (never throws).
export function parseLeaderboard(json) {
  if (!json) return createLeaderboard();
  try {
    return sanitizeLeaderboard(JSON.parse(json));
  } catch {
    return createLeaderboard();
  }
}

export function readLeaderboard(storage = defaultStorage()) {
  if (!storage) return createLeaderboard();
  try {
    return parseLeaderboard(storage.getItem(LEADERBOARD_KEY));
  } catch {
    return createLeaderboard();
  }
}

// Persist a leaderboard. Returns the board; when storage is unavailable the
// write is a silent no-op (caller keeps the in-memory board for the session).
export function writeLeaderboard(board, storage = defaultStorage()) {
  if (!storage) return board;
  try {
    storage.setItem(LEADERBOARD_KEY, serializeLeaderboard(board));
  } catch {
    // persist failed; the in-memory board still applies for the session
  }
  return board;
}
