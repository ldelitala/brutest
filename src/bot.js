import { ROWS as CF4_ROWS, COLS as CF4_COLS, columnHeight } from "./connect-four.js";

// Pure, Node-testable Easy-tier bot.
// Returns a legal move for the current turn player:
//   Tic-Tac-Toe -> a random empty cell index (0..8)
//   Connect Four -> a random column (0..COLS-1) with room
//   null when the game is over or no legal move exists.
export function botMove(game) {
  if (!game || game.winner || game.draw) return null;
  const { board } = game;

  if (board.length === 9) {
    const empties = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === null) empties.push(i);
    }
    if (empties.length === 0) return null;
    return empties[Math.floor(Math.random() * empties.length)];
  }

  // Connect Four: random available column.
  const open = [];
  for (let col = 0; col < CF4_COLS; col++) {
    if (columnHeight(board, col) < CF4_ROWS) open.push(col);
  }
  if (open.length === 0) return null;
  return open[Math.floor(Math.random() * open.length)];
}
