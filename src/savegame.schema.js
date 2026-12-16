// Contract: saved-game snapshot (DR-11, extended DR-18 S-3). Inert schema —
// types only, no runtime code.
// localStorage keys: "brutest-save-ttt" | "brutest-save-cf4" | "brutest-save-oth"
//                  | "brutest-save-serp".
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

/**
 * @typedef {Object} SerpSnapshot
 * @property {"serpents"} game
 * @property {Array<{from:number, to:number}>} moves - Moved-piece and destination cells
 *   (index = r*8+c). Pair-shaped because a destination alone is ambiguous when
 *   two pieces could capture onto the same cell.
 * @property {{X:number, O:number}} streaks - Streak counts at save time (X = human/bone).
 * @property {"easy"|"medium"|"hard"} tier - Bot tier the round runs at; resume restores it.
 * @property {"bone"|"blood"} turn - Side to move.
 * @property {"bone"|"blood"} startingPlayer - Side that opened the round.
 * // No scores and no botMode: Serpents saves are bot rematches only —
 * // Pass & Play rounds skip the save (short two-human games, DR-18 decisions).
 */
// Slot clears on: a win, a fresh round, or Discard.
