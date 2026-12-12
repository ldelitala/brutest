// Contract: saved-game snapshot (DR-11). Inert schema — types only, no runtime code.
// localStorage keys: "brutest-save-ttt" | "brutest-save-cf4" | "brutest-save-oth".
// Shared by S-1 (writes on move/nav-away) and S-2 (reads to restore).
// One slot per multi-move game; new round overwrites the slot.

/**
 * @typedef {Object} SaveSnapshot
 * @property {"tic-tac-toe"|"connect-four"|"othello"} game
 * @property {number[]} moves   - Moves in order; the game is replayed from these on resume.
 * @property {{X:number, O:number, draws:number}} scores - Scoreboard at save time.
 * @property {{X:number, O:number}} streaks - Streak counts at save time.
 * @property {boolean} botMode  - Bot toggle state.
 * @property {"X"|"O"} turn     - Whose turn it is.
 * @property {"X"|"O"} startingPlayer - Who started the round.
 */
// Slot clears on: round completion, Reset Scores, or Discard.
