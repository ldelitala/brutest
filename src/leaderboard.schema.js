// Contract: named leaderboard store (DR-9). Inert schema — types only, no runtime code.
// localStorage key: "brutest-leaderboard" (JSON-serialized).
// Shared by S-2 (writes), S-3 (reads outcome names), and DR-10 S-1 (season reset).
// DR-10 may add an optional "seasonId" field; old rows without it still parse.

/**
 * @typedef {Object} GameTally
 * @property {number} wins  - Completed wins for this player in this game.
 * @property {number} draws - Completed draws for this player in this game.
 */

/**
 * @typedef {Object} LeaderboardStore
 * @property {Object<string, {ttt: GameTally, cf4: GameTally, oth: GameTally, zom: GameTally}>} players
 *   - Keyed by player name. Human X = identity name; human O = "Rival" (fixed).
 *   - Bot-mode: only the human side is recorded; bots never rank.
 */
