// Contract: arcade high-score store (DR-14 S-1). Inert schema — types only,
// no runtime code. localStorage key: "brutest-highscores" (JSON-serialized).
// Independent of "brutest-leaderboard": season rollover never touches it (D-2).
// Written by S-1 (round-end moment), read/reset by S-2 (Scores page).

/**
 * @typedef {Object} HighScoreEntry
 * @property {number} score    - Round score: ttt/cf4 win 3 / draw 1; oth the
 *                               human's final disc count (0-64); zom a swept
 *                               city 1, a lost city 0 (DR-16 D5); svd a bot
 *                               match won by the human 1, anything else 0
 *                               (DR-21 / T-119, the zom win-count pattern).
 * @property {string} initials - 1-3 chars of A-Z/0-9, typed at round end (D-3).
 * @property {string} at       - ISO timestamp, informational only; "" acceptable.
 */

/**
 * @typedef {Object} HighScoresStore
 * @property {HighScoreEntry[]} ttt - Top-5 table for Tic-Tac-Toe, score desc.
 * @property {HighScoreEntry[]} cf4 - Top-5 table for Connect Four, score desc.
 * @property {HighScoreEntry[]} oth - Top-5 table for Othello, score desc.
 *   Equal scores keep the earlier entry first (stable insert, D-4).
 * @property {HighScoreEntry[]} zom - Top-5 table for Zombie City Sweep (DR-16),
 *   score desc.
 * @property {HighScoreEntry[]} svd - Top-5 table for Chess vs Draughts
 *   (DR-21 / T-119), score desc.
 */