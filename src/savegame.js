// src/savegame.js
// BRUTEST saved-game snapshots (DR-11 S-1 + S-2, DR-18 S-3): one slot per
// multi-move game (ttt, cf4, oth, serp). A snapshot carries { game, moves,
// scores, streaks, botMode, turn, startingPlayer } and the round is replayed
// from `moves` on resume. The Serpents slot carries a distinct shape (bone/
// blood sides, {from,to} moves, bot tier, no botMode — Pass & Play rounds
// never save). Persists under guarded localStorage keys "brutest-save-ttt" /
// "brutest-save-cf4" / "brutest-save-oth" / "brutest-save-serp" — pure +
// Node-testable, mirrors
// sound.js / highscore.js storage guarding. Slots clear on round completion,
// Reset Scores, a fresh round (overwrite), or the Home Discard control.
//
// Invalidation policy: corrupt JSON, a malformed shape, a replay that lands on
// a finished round, or a replay that misses the stored turn all resolve to
// null/absent so a stale slot is never offered on Home (D-2 risk mitigation).

export const SAVE_KEYS = {
  "tic-tac-toe": "brutest-save-ttt",
  "connect-four": "brutest-save-cf4",
  "othello": "brutest-save-oth",
  "serpents": "brutest-save-serp",
};

export const GAMES = ["tic-tac-toe", "connect-four", "othello", "serpents"];

const SERP_SIDES = ["bone", "blood"];
const SERP_TIERS = ["easy", "medium", "hard"];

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

// Storage key for a game, or null for an unknown game (never throws).
export function keyFor(game) {
  return SAVE_KEYS[game] || null;
}

// Build a snapshot with defensive copies, so later mutation of the input
// arrays/objects cannot corrupt what gets persisted.
export function createSnapshot({ game, moves, scores, streaks, botMode, turn, startingPlayer }) {
  return {
    game,
    moves: [...moves],
    scores: { X: scores.X, O: scores.O, draws: scores.draws },
    streaks: { X: streaks.X, O: streaks.O },
    botMode: Boolean(botMode),
    turn,
    startingPlayer,
  };
}

// Serpents snapshot (DR-18 S-3): {from,to} move pairs (a destination alone is
// ambiguous when two pieces could capture onto the same cell), the streak
// counts, the bot tier the round runs at, and the sides. No scores and no
// botMode: Serpents saves are bot rematches only (P&P skips the save).
export function createSerpSnapshot({ moves, streaks, tier, turn, startingPlayer }) {
  return {
    game: "serpents",
    moves: moves.map((m) => ({ from: m.from, to: m.to })),
    streaks: { X: streaks.X, O: streaks.O },
    tier,
    turn,
    startingPlayer,
  };
}

// Canned mid-game position for the "#serp-save" deep link (QA/screenshot
// re-shoot path, same pattern as the "#serp-pnp" link): Bone (6,0)->(5,0),
// Blood (1,1)->(2,1), Bone (5,0)->(4,0), Blood (2,1)->(3,1), Bone captures
// (4,0)x(3,1). Five moves in, Blood to move, Bone owns cell 25, blood down to
// 15 — an in-progress round that survives replaySnapshot's checks.
export const SERP_SHOT_MOVES = [
  { from: 48, to: 40 },
  { from: 9, to: 17 },
  { from: 40, to: 32 },
  { from: 17, to: 25 },
  { from: 32, to: 25 },
];

// Snapshot for the shot seed: hard tier, a x2 streak, Blood (the bot) to move
// so Continue re-arms the bot turn like a real interrupted round.
export function createSerpShotSave() {
  return createSerpSnapshot({
    moves: SERP_SHOT_MOVES,
    streaks: { X: 2, O: 0 },
    tier: "hard",
    turn: "blood",
    startingPlayer: "bone",
  });
}

export function serializeSnapshot(snapshot) {
  return JSON.stringify(snapshot);
}

function isSide(value) {
  return value === "X" || value === "O";
}

function isFiniteNonNegative(value) {
  return Number.isFinite(value) && value >= 0;
}

function isMoveArray(value) {
  if (!Array.isArray(value)) return false;
  return value.every((mv) => Number.isInteger(mv) && mv >= 0);
}

function isSerpSide(value) {
  return SERP_SIDES.includes(value);
}

function isSerpMoveArray(value) {
  if (!Array.isArray(value)) return false;
  return value.every(
    (mv) =>
      mv && typeof mv === "object" &&
      Number.isInteger(mv.from) && mv.from >= 0 && mv.from < 64 &&
      Number.isInteger(mv.to) && mv.to >= 0 && mv.to < 64,
  );
}

// Coerce a parsed value into a valid snapshot, or null when the shape is
// corrupt (unknown game, bad sides, bad numbers, bad moves, non-boolean bot).
function sanitizeSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!GAMES.includes(value.game)) return null;
  if (value.game === "serpents") {
    if (!isSerpSide(value.turn) || !isSerpSide(value.startingPlayer)) return null;
    if (!isSerpMoveArray(value.moves)) return null;
    if (!SERP_TIERS.includes(value.tier)) return null;
    const streaks = value.streaks;
    if (
      !streaks || typeof streaks !== "object" ||
      !isFiniteNonNegative(streaks.X) || !isFiniteNonNegative(streaks.O)
    ) return null;
    return value;
  }
  if (!isSide(value.turn) || !isSide(value.startingPlayer)) return null;
  if (!isMoveArray(value.moves)) return null;
  const scores = value.scores;
  const streaks = value.streaks;
  if (
    !scores || typeof scores !== "object" ||
    !isFiniteNonNegative(scores.X) || !isFiniteNonNegative(scores.O) || !isFiniteNonNegative(scores.draws)
  ) return null;
  if (
    !streaks || typeof streaks !== "object" ||
    !isFiniteNonNegative(streaks.X) || !isFiniteNonNegative(streaks.O)
  ) return null;
  if (typeof value.botMode !== "boolean") return null;
  return value;
}

// Parse stored JSON into a snapshot. Invalid JSON or a malformed shape returns
// null (never throws); callers treat null as "no saved round".
export function parseSnapshot(json) {
  if (!json) return null;
  try {
    return sanitizeSnapshot(JSON.parse(json));
  } catch {
    return null;
  }
}

export function readSlot(game, storage = defaultStorage()) {
  if (!storage) return null;
  try {
    return parseSnapshot(storage.getItem(keyFor(game)));
  } catch {
    return null;
  }
}

// Persist a snapshot. Returns the snapshot; when storage is unavailable the
// write is a silent no-op (caller keeps the in-memory state for the session).
export function writeSlot(game, snapshot, storage = defaultStorage()) {
  if (!storage) return snapshot;
  try {
    storage.setItem(keyFor(game), serializeSnapshot(snapshot));
  } catch {
    // persist failed; the in-memory state still applies for the session
  }
  return snapshot;
}

export function clearSlot(game, storage = defaultStorage()) {
  if (!storage) return;
  try {
    storage.removeItem(keyFor(game));
  } catch {
    // storage blocked; nothing to clear, callers keep in-memory state
  }
}

// All currently saved rounds, in game order, for the Home Continue list.
export function listSlots(storage = defaultStorage()) {
  const slots = [];
  for (const game of GAMES) {
    const snap = readSlot(game, storage);
    if (snap) slots.push(snap);
  }
  return slots;
}

// Rebuild the game state from a snapshot by replaying `moves` through the
// game's create/move api ({ create(startingPlayer), move(game, move) }). The
// replay must land on the stored turn of an in-progress round; otherwise it
// returns null and the caller discards the stale slot (documented invalidation
// policy). Never throws.
export function replaySnapshot(snapshot, api) {
  if (!snapshot) return null;
  const { game, moves, startingPlayer, turn } = snapshot;
  const impl = api && api[game];
  if (!impl || typeof impl.create !== "function" || typeof impl.move !== "function") return null;
  let g;
  try {
    g = impl.create(startingPlayer);
    for (const mv of moves) g = impl.move(g, mv);
  } catch {
    return null;
  }
  if (g.winner || g.draw) return null; // a saved round is always in progress
  if (g.turn !== turn) return null; // replay must land on the saved turn
  return g;
}
