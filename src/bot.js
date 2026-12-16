import {
  ROWS as CF4_ROWS,
  COLS as CF4_COLS,
  columnHeight,
  getWinner as getCf4Winner,
  isDraw as isCf4Draw,
} from "./connect-four.js";
import { getWinner } from "./tic-tac-toe.js";
import { legalMoves as othLegalMoves, discCount as othDiscCount } from "./othello.js";
import {
  legalMoves as serpLegalMoves,
  applyMove as serpApplyMove,
  getStatus as serpStatus,
  other as serpOther,
} from "./serpents.js";
import { svdBotMove } from "./svd-bot.js";

// Pure, Node-testable bot with difficulty tiers (DR-6).
// Returns a legal move for the current turn player:
//   Tic-Tac-Toe -> a cell index (0..8) chosen by the tier
//   Connect Four -> a column (0..COLS-1) chosen by the tier
//   Othello -> a cell (0..63) chosen by the tier
//   Serpents (game.kind === "serp") -> a { from, to, capture } move
//   null when the game is over or no legal move exists (Othello pass).
// Tier: "easy" (default, random), "medium" (win/block/center), "hard"
//   (TTT perfect play; CF4/Othello/Serpents depth-limited search).
//
// Dispatch is by game.kind FIRST: Serpents boards are length 64 like Othello,
// so the length branch alone would collide silently (DR-18 contract); the
// Scacchi-vs-Dama board is length 64 too (DR-21), so "svd" keys off first.
export function botMove(game, tier = "easy") {
  if (!game) return null;
  if (game.kind === "serp") return serpBotMove(game, tier);
  if (game.kind === "svd") return svdBotMove(game); // single greedy tier (D6)
  if (game.winner || game.draw) return null;
  const { board } = game;

  if (board.length === 9) {
    return tttBotMove(board, game.turn, tier);
  }

  // Othello (8x8): easy random, medium greedy by flips + position, hard depth-limited search.
  if (board.length === 64) {
    return othBotMove(game, tier);
  }

  // Connect Four (S-2 tiering: easy random, medium greedy, hard depth-limited search).
  return cf4BotMove(game, tier);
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

// ---------- Connect Four tiers ----------

const CF4_CENTER = Math.floor(CF4_COLS / 2); // 3
// Center-first order for alpha-beta move ordering and deterministic tie-breaks.
const CF4_ORDER = [3, 2, 4, 1, 5, 0, 6];
const CF4_MAX_DEPTH = 6;
const CF4_TIME_CAP_MS = 1500;
let cf4Deadline = 0;

function cf4OpenCols(board) {
  const open = [];
  for (let col = 0; col < CF4_COLS; col++) {
    if (columnHeight(board, col) < CF4_ROWS) open.push(col);
  }
  return open;
}

function cf4BotMove(game, tier) {
  const { board, turn: mark } = game;
  const open = cf4OpenCols(board);
  if (open.length === 0) return null;

  if (tier === "medium") return cf4MediumMove(board, mark, open);
  if (tier === "hard") return cf4HardMove(board, mark);
  // "easy" and any unknown tier keep the current random behavior.
  return open[Math.floor(Math.random() * open.length)];
}

// Would dropping `mark` into `col` complete a 4-in-a-row?
function winsWithCf4(board, col, mark) {
  const row = columnHeight(board, col);
  if (row >= CF4_ROWS) return false;
  const next = [...board];
  next[row * CF4_COLS + col] = mark;
  return getCf4Winner(next)?.winner === mark;
}

function cf4MediumMove(board, mark, open) {
  // Win now.
  for (const col of open) {
    if (winsWithCf4(board, col, mark)) return col;
  }
  // Block the opponent's immediate win.
  const opp = opponent(mark);
  for (const col of open) {
    if (winsWithCf4(board, col, opp)) return col;
  }
  // Prefer the center column, then the open column nearest the center.
  let best = open[0];
  let bestDist = Math.abs(CF4_CENTER - best);
  for (const col of open) {
    const dist = Math.abs(CF4_CENTER - col);
    if (dist < bestDist || (dist === bestDist && col < best)) {
      best = col;
      bestDist = dist;
    }
  }
  return best;
}

// Heuristic: count 4-in-a-row windows. Runs of `mark` score up, runs of the
// opponent score down; 3-in-a-row is weighted far above 2-in-a-row.
function cf4ScoreBoard(board, mark) {
  const opp = opponent(mark);
  let score = 0;
  const directions = [
    [0, 1], // horizontal
    [1, 0], // vertical
    [1, 1], // diagonal down-right
    [1, -1], // diagonal down-left
  ];
  for (let row = 0; row < CF4_ROWS; row++) {
    for (let col = 0; col < CF4_COLS; col++) {
      for (const [dr, dc] of directions) {
        const cells = [];
        let r = row;
        let c = col;
        for (let k = 0; k < 4; k++) {
          if (r < 0 || r >= CF4_ROWS || c < 0 || c >= CF4_COLS) break;
          cells.push(r * CF4_COLS + c);
          r += dr;
          c += dc;
        }
        if (cells.length !== 4) continue;
        let mine = 0;
        let theirs = 0;
        for (const i of cells) {
          if (board[i] === mark) mine++;
          else if (board[i] === opp) theirs++;
        }
        if (theirs === 0 && mine > 0) {
          score += [1, 10, 100, 10000][mine - 1];
        } else if (mine === 0 && theirs > 0) {
          score -= [1, 10, 100, 10000][theirs - 1];
        }
      }
    }
  }
  return score;
}

// Negamax with alpha-beta over the column tree, depth-limited and time-capped.
function cf4Negamax(board, mark, depth, alpha, beta) {
  const win = getCf4Winner(board);
  if (win) return win.winner === mark ? 100000 : -100000;
  if (isCf4Draw(board)) return 0;
  if (depth === 0) return cf4ScoreBoard(board, mark);

  let best = -Infinity;
  for (const col of CF4_ORDER) {
    if (columnHeight(board, col) >= CF4_ROWS) continue;
    const row = columnHeight(board, col);
    const next = [...board];
    next[row * CF4_COLS + col] = mark;
    const score = -cf4Negamax(next, opponent(mark), depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
    if (Date.now() > cf4Deadline) return best;
  }
  return best;
}

function cf4HardMove(board, mark) {
  // Immediate win fast path.
  for (const col of CF4_ORDER) {
    if (columnHeight(board, col) >= CF4_ROWS) continue;
    if (winsWithCf4(board, col, mark)) return col;
  }

  cf4Deadline = Date.now() + CF4_TIME_CAP_MS;
  let bestCol = null;
  let bestScore = -Infinity;
  for (const col of CF4_ORDER) {
    if (columnHeight(board, col) >= CF4_ROWS) continue;
    const row = columnHeight(board, col);
    const next = [...board];
    next[row * CF4_COLS + col] = mark;
    const score = -cf4Negamax(next, opponent(mark), CF4_MAX_DEPTH - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestCol = col;
    }
  }
  // Time-cap fallback: never return an illegal column even on a timeout.
  if (bestCol === null) {
    for (const col of CF4_ORDER) {
      if (columnHeight(board, col) < CF4_ROWS) return col;
    }
  }
  return bestCol;
}

// ---------- Othello tiers (DR-7) ----------

// Classic 8x8 Othello positional weights: corners and edges are valuable,
// cells adjacent to corners are weak (easy to flip later).
const OTH_WEIGHT = [
  100, -20, 10, 5, 5, 10, -20, 100,
  -20, -40, -2, -2, -2, -2, -40, -20,
  10, -2, 2, 1, 1, 2, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 2, 1, 1, 2, -2, 10,
  -20, -40, -2, -2, -2, -2, -40, -20,
  100, -20, 10, 5, 5, 10, -20, 100,
];
const OTH_MAX_DEPTH = 4;
const OTH_TIME_CAP_MS = 1500;
const OTH_MATERIAL = 10; // per-disc weight in the terminal score
let othDeadline = 0;

function othBotMove(game, tier) {
  const moves = othLegalMoves(game.board, game.turn);
  if (moves.length === 0) return null; // Othello pass: no legal move.

  if (tier === "medium") return othMediumMove(moves);
  if (tier === "hard") return othHardMove(game, moves);
  // "easy" and any unknown tier: random legal move.
  const pick = moves[Math.floor(Math.random() * moves.length)];
  return pick.row * 8 + pick.col;
}

function othMediumMove(moves) {
  let best = moves[0];
  let bestFlips = best.flips.length;
  let bestWeight = OTH_WEIGHT[best.row * 8 + best.col];
  for (const mv of moves) {
    const flips = mv.flips.length;
    const weight = OTH_WEIGHT[mv.row * 8 + mv.col];
    const better =
      flips > bestFlips ||
      (flips === bestFlips && weight > bestWeight);
    if (better) {
      best = mv;
      bestFlips = flips;
      bestWeight = weight;
    }
  }
  return best.row * 8 + best.col;
}

// Static evaluation: positional weights plus a small material term.
function othScoreBoard(board, mark) {
  const opp = opponent(mark);
  let score = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === mark) score += OTH_WEIGHT[i];
    else if (board[i] === opp) score -= OTH_WEIGHT[i];
  }
  return score;
}

// Negamax with alpha-beta over the Othello move tree, depth-limited and
// time-capped. Handles the pass rule: no moves means the opponent plays on
// (or the round is over, scored by disc count + position).
function othNegamax(board, mark, depth, alpha, beta) {
  const moves = othLegalMoves(board, mark);
  if (moves.length === 0) {
    const opp = opponent(mark);
    if (othLegalMoves(board, opp).length === 0) {
      const x = othDiscCount(board, "X");
      const o = othDiscCount(board, "O");
      return (mark === "X" ? x - o : o - x) * OTH_MATERIAL + othScoreBoard(board, mark);
    }
    // Opponent passes; the mover keeps playing. Bound the pass ply too.
    if (depth <= 1) return othScoreBoard(board, mark);
    return -othNegamax(board, opp, depth - 1, -beta, -alpha);
  }
  if (depth <= 0) return othScoreBoard(board, mark);

  let best = -Infinity;
  // Move ordering: biggest flips first (cheap heuristic, helps alpha-beta).
  const ordered = [...moves].sort((a, b) => b.flips.length - a.flips.length);
  for (const mv of ordered) {
    if (Date.now() > othDeadline) return best;
    const next = [...board];
    next[mv.row * 8 + mv.col] = mark;
    for (const idx of mv.flips) next[idx] = mark;
    const score = -othNegamax(next, opponent(mark), depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function othHardMove(game, moves) {
  const mark = game.turn;
  othDeadline = Date.now() + OTH_TIME_CAP_MS;
  let best = null;
  let bestScore = -Infinity;
  const ordered = [...moves].sort((a, b) => b.flips.length - a.flips.length);
  for (const mv of ordered) {
    const next = [...game.board];
    next[mv.row * 8 + mv.col] = mark;
    for (const idx of mv.flips) next[idx] = mark;
    const score = -othNegamax(next, opponent(mark), OTH_MAX_DEPTH - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      best = mv;
    }
    if (Date.now() > othDeadline && best !== null) break;
  }
  // Time-cap fallback: never return an illegal cell even on a timeout.
  return best === null ? othMediumMove(moves) : best.row * 8 + best.col;
}

// ---------- Serpents tiers (DR-18 S-1) ----------
// Routed when game.kind === "serp" (never by board length: 64 collides with
// Othello). Moves are { from, to, capture } per the serpents.js contract.

const SERP_MAX_DEPTH = 3;
const SERP_TIME_CAP_MS = 1500;
const SERP_WIN = 100000;
const SERP_MATERIAL = 100;
let serpDeadline = 0;

// The goal row for a side: bone climbs to r0, blood descends to r7.
function serpGoalRow(side) {
  return side === "bone" ? 0 : 7;
}

// Center-first bias for medium's advance preference (deterministic).
function serpCenterBias(idx) {
  return -Math.abs((idx % 8) - 3.5);
}

export function serpBotMove(game, tier = "easy") {
  const status = serpStatus(game);
  if (status.winner) return null;
  const moves = serpLegalMoves(game);
  if (moves.length === 0) return null;

  if (tier === "medium") return serpMediumMove(game, moves);
  if (tier === "hard") return serpHardMove(game, moves);
  // "easy" and unknown tiers: random, with a slight capture preference so the
  // greedy flavor shows without becoming threatening.
  const caps = moves.filter((m) => m.capture !== null);
  if (caps.length > 0 && Math.random() < 0.5) {
    return caps[Math.floor(Math.random() * caps.length)];
  }
  return moves[Math.floor(Math.random() * moves.length)];
}

function serpMediumMove(game, moves) {
  const me = game.turn;
  // Take an available goal reach.
  const goal = serpGoalRow(me);
  const wins = moves.filter((m) => Math.floor(m.to / 8) === goal);
  if (wins.length > 0) return wins[0];

  // Block the opponent's immediate goal reach: occupy the threatened cell, or
  // capture the attacker before it strikes.
  const opp = serpOther(me);
  const oppGoal = serpGoalRow(opp);
  const threats = serpLegalMoves({ ...game, turn: opp }).filter(
    (m) => Math.floor(m.to / 8) === oppGoal,
  );
  if (threats.length > 0) {
    const cells = new Set();
    const attackers = new Set();
    for (const t of threats) {
      cells.add(t.to);
      attackers.add(t.from);
    }
    const block = moves.find((m) => cells.has(m.to) || attackers.has(m.to));
    if (block) return block;
  }

  // Else advance toward the center: best target column, deterministic.
  let best = moves[0];
  let bestBias = serpCenterBias(best.to);
  for (const m of moves) {
    const bias = serpCenterBias(m.to);
    if (bias > bestBias) {
      best = m;
      bestBias = bias;
    }
  }
  return best;
}

// Static evaluation from `me`'s view: material, advance, center columns, and
// a big bonus for a piece one step from the goal.
function serpScoreBoard(board, me) {
  const opp = serpOther(me);
  let score = 0;
  for (let i = 0; i < board.length; i++) {
    const cell = board[i];
    if (cell === null) continue;
    const r = i >> 3;
    const c = i & 7;
    const prog = cell === "bone" ? 7 - r : r; // rows advanced toward the goal
    let val = SERP_MATERIAL + prog * 6 - Math.abs(c - 3.5) * 2;
    if (prog === 6) val += 60; // one step from the goal scores big
    score += cell === me ? val : -val;
  }
  return score;
}

// Negamax with alpha-beta over the Serpents move tree. Status checks happen
// before the depth test, so a win at the horizon still reads as terminal.
// Standard negamax: every value is from the SIDES TO MOVE's view. getStatus
// guarantees the terminal winner is always the side that just moved, so a
// terminal node always reads as a loss for its side to move (+/- depth bonus
// keeps nearer wins preferred). The static board value flips sign cleanly
// between sides, so leaves evaluate game.turn directly.
function serpNegamax(game, depth, alpha, beta) {
  const status = serpStatus(game);
  if (status.winner) return -(SERP_WIN + depth * 1000);
  if (depth <= 0) return serpScoreBoard(game.board, game.turn);

  const moves = serpLegalMoves(game);
  moves.sort((a, b) => (b.capture !== null ? 1 : 0) - (a.capture !== null ? 1 : 0));
  let best = -Infinity;
  for (const mv of moves) {
    if (Date.now() > serpDeadline) break;
    const next = serpApplyMove(game, mv);
    const score = -serpNegamax(next, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  // Timeout before any leaf was reached: fall back to the static value.
  return best === -Infinity ? serpScoreBoard(game.board, game.turn) : best;
}

function serpHardMove(game, moves) {
  serpDeadline = Date.now() + SERP_TIME_CAP_MS;
  let best = null;
  let bestScore = -Infinity;
  const ordered = [...moves].sort((a, b) => (b.capture !== null ? 1 : 0) - (a.capture !== null ? 1 : 0));
  for (const mv of ordered) {
    const next = serpApplyMove(game, mv);
    const score = -serpNegamax(next, SERP_MAX_DEPTH - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      best = mv;
    }
    if (Date.now() > serpDeadline && best !== null) break;
  }
  // Time-cap fallback: never return an illegal move.
  return best === null ? serpMediumMove(game, moves) : best;
}
