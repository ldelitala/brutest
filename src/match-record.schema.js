// Contract: attributed match record (DR-9). Inert schema — types only, no runtime code.
// Extends the existing history record (src/history.js). Old records without
// players/winnerName must still render (back-compat).
// Shared by S-3 (writes names) and S-2 (reads outcome names for ranking).

/**
 * @typedef {Object} AttributedMatch
 * @property {string} id        - Unique id (Date.now().toString(36) + seq).
 * @property {string} timestamp - ISO timestamp.
 * @property {"tic-tac-toe"|"connect-four"|"othello"|"serp"|"zombie-sweep"} game
 * @property {"X"|"O"|"draw"} result
 * @property {number[]} moves   - Played moves in order (replay source of truth).
 *   Zombie-sweep only (DR-16 S-2, T-88): a quarantine toggle rides as a
 *   negative marker (~cell), so a replay rebuilds the flags too.
 * @property {number[]}? initialZombies - Zombie-sweep only (DR-16 S-2): the
 *   starting horde cells, so a replay rebuilds the same city.
 * @property {number[]}? infections - Zombie-sweep only (T-90): the rumble-
 *   infected cells in order, so a replay re-plays the same infections and
 *   lands on the same win/loss. Absent on legacy rows (random fallback).
 * @property {string} mode      - "Easy" | "Human vs Human".
 * @property {Array<{side:"X"|"O", name:string, avatar?:string}>} players
 * @property {string} winnerName - Identity name of the winner, or "Rival"; "draw" → "".
 */
