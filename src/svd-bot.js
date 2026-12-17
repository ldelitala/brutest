// src/svd-bot.js
// Scacchi vs Dama bot (DR-21 S-3, D6): one greedy tier, no search. Pure and
// Node-testable — the same contract as bot.js: it returns a move from
// legalMoves(game) for the side to move, or null when the game is decided.
// Dispatch keys off game.kind === "svd" (bot.js routes it here BEFORE the
// 64-cell length branch, where it would collide with Othello).
//
// Greedy score, highest tier first:
//   1. capturing the ENEMY KING (the game's win condition);
//   2. any other capture, richer victims scoring higher;
//   3. advancement — the chess side pushes toward row 0, the dama side
//      toward row 7 (a retreat scores below a neutral step);
//   4. seeded-random tie-break: equal-scoring moves are collected and one is
//      drawn from them through the injected rng (a fixed seed is deterministic).
//
// Chain jumps need no special case: mid-chain legalMoves only holds the
// chained piece's jumps, so the bot simply answers each link (the UI paces
// the links ~SVD_BOT_DELAY_MS apart).

import { legalMoves, getStatus, rowOf } from "./svd.js";

// The UI paces the bot's moves this far behind the human's (S-3).
export const SVD_BOT_DELAY_MS = 500;

// Victim values for the capture tier (asymmetric, rough): chess pieces weigh
// like their mobility, the discs like pawns, the crowned Dama like a minor.
const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 40, d: 1, D: 3 };
const KING_CAPTURE = 4000;
const CAPTURE = 1000;
const ADVANCE = 5; // per row advanced toward the side's far end

function moveScore(game, mv) {
  let score = 0;
  if (mv.capture !== null) {
    const victim = game.board[mv.capture];
    if (victim !== null && victim.side === "chess" && victim.type === "K") score += KING_CAPTURE;
    else score += CAPTURE + (victim ? (PIECE_VALUE[victim.type] ?? 1) * 10 : 0);
  }
  // Advancement: chess marches toward row 0, dama toward row 7.
  const delta = game.turn === "chess" ? rowOf(mv.from) - rowOf(mv.to) : rowOf(mv.to) - rowOf(mv.from);
  score += delta * ADVANCE;
  return score;
}

export function svdBotMove(game, rng = Math.random) {
  if (!game || getStatus(game).winner !== null) return null;
  const moves = legalMoves(game);
  if (moves.length === 0) return null;
  let best = [];
  let bestScore = -Infinity;
  for (const mv of moves) {
    const s = moveScore(game, mv);
    if (s > bestScore) {
      bestScore = s;
      best = [mv];
    } else if (s === bestScore) {
      best.push(mv);
    }
  }
  // Seeded tie-break: the same rng sequence always picks the same move.
  const pick = Math.min(best.length - 1, Math.floor(rng() * best.length));
  return best[pick];
}