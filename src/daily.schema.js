// Contract: daily challenge state (DR-10). Inert schema — types only, no runtime code.
// localStorage key: "brutest-daily" (JSON-serialized).
// Shared by S-2 (writes) and S-3 (reads daily completion for achievements).

/**
 * @typedef {Object} DailyState
 * @property {string} date  - Local date key (YYYY-MM-DD) the challenge is for.
 * @property {"tic-tac-toe"|"connect-four"|"othello"} game - Picked game (date-seeded).
 * @property {"Easy"|"Human vs Human"} mode - Picked mode (date-seeded).
 * @property {boolean} done - True once a completed match for `game` lands on `date`.
 */
// Completion is idempotent: done stays true, reward (+1 leaderboard point) granted once.
