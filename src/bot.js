import { ROWS as CF4_ROWS, COLS as CF4_COLS, columnHeight } from "./connect-four.js";
import { getWinner } from "./tic-tac-toe.js";

// Pure, Node-testable bot with difficulty tiers (DR-6).
// Returns a legal move for the current turn player:
//   Tic-Tac-Toe -> a cell index (0..8) chosen by the tier
//   Connect Four -> a random column (0..COLS-1) with room
//   null when the game is over or no legal move exists.
// Tier: "easy" (default, random), "medium" (sensible), "hard" (perfect TTT).
export function botMove(game, tier = "easy") {
  if (!game || game.winner || game.draw) return null;
  const { board } = game;

  if (board.length === 9) {
    return tttBotMove(board, game.turn, tier);
  }

  // Connect Four: random available column (S-2 owns tiering).
  const open = [];
  for (let col = 0; col < CF4_COLS; col++) {
    if (columnHeight(board, col) < CF4_ROWS) open.push(col);
  }
  if (open.length === 0) return null;
  return open[Math.floor(Math.random() * open.length)];
}

const TTT_CENTER = 4;
const TTT_CORNERS = [0, 2, 6, 8];
const TTT_EDGES = [1, 3, 5, 7];

function emptyCells(board) {
  const empties = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empties.push(i);
  }
  return empties;
}

function opponent(mark) {
  return mark === "X" ? "O" : "X";
}

function tttBotMove(board, mark, tier) {
  const empties = emptyCells(board);
  if (empties.length === 0) return null;

  if (tier === "medium") return mediumMove(board, mark, empties);
  if (tier === "hard") return hardMove(board, mark);
  // "easy" and any unknown tier keep the current random behavior.
  return empties[Math.floor(Math.random() * empties.length)];
}

function winsWith(board, index, mark) {
  const next = [...board];
  next[index] = mark;
  return getWinner(next)?.winner === mark;
}

function mediumMove(board, mark, empties) {
  // Win now.
  for (const i of empties) {
    if (winsWith(board, i, mark)) return i;
  }
  // Block the opponent's immediate win.
  const opp = opponent(mark);
  for (const i of empties) {
    if (winsWith(board, i, opp)) return i;
  }
  // Prefer center, then corners, then any remaining cell.
  if (board[TTT_CENTER] === null) return TTT_CENTER;
  for (const i of TTT_CORNERS) {
    if (board[i] === null) return i;
  }
  return empties[0];
}

// Negamax over the 3x3 board (small — full search is trivial).
function negamax(board, mark) {
  const winner = getWinner(board);
  if (winner) return winner.winner === mark ? 1 : -1;
  if (board.every((cell) => cell !== null)) return 0;

  const opp = opponent(mark);
  let best = -Infinity;
  for (const i of emptyCells(board)) {
    const next = [...board];
    next[i] = mark;
    const score = -negamax(next, opp);
    if (score > best) best = score;
  }
  return best;
}

// Deterministic tie-break: prefer center, then corners, then lower index.
function moveRank(index) {
  if (index === TTT_CENTER) return 0;
  if (TTT_CORNERS.includes(index)) return 1;
  if (TTT_EDGES.includes(index)) return 2;
  return 3;
}

function hardMove(board, mark) {
  const opp = opponent(mark);
  let bestScore = -Infinity;
  let bestMove = null;
  for (const i of emptyCells(board)) {
    const next = [...board];
    next[i] = mark;
    const score = -negamax(next, opp);
    const better =
      score > bestScore ||
      (score === bestScore &&
        bestMove !== null &&
        (moveRank(i) < moveRank(bestMove) ||
          (moveRank(i) === moveRank(bestMove) && i < bestMove)));
    if (better || bestMove === null) {
      bestScore = score;
      bestMove = i;
    }
  }
  return bestMove;
}
