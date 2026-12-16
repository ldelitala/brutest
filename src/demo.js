// Demo runner (DR-8): watches two tiered bots battle on a detached game.
// Pure, Node-testable, framework-free: no DOM, no localStorage, no recording.
//
// runDemo(gameKey, tierX, tierO, { onStep, delay, signal })
//   - Creates a fresh game for the key (ttt | cf4 | oth), X starts.
//   - Alternates botMove(game, tierX) for X and botMove(game, tierO) for O,
//     driven by the game's own turn (Othello passes are encoded in `turn`).
//   - Calls onStep(next, prev) after every applied move, then waits `delay` ms
//     (default 700) so the UI can pace the round.
//   - Stops on a winner, a draw, or when a side has no legal move (Othello
//     pass: a null move is never applied, so the runner never double-moves).
//   - Stops early when signal.aborted is set (the UI Stop button).
//   - Returns the final game state for assertions.
// Read-only by construction: it never calls recordOutcome/recordMatch/
// recordResult/recordHighScore and never touches the live stores.

import { createGame as createTtt, playMove } from "./tic-tac-toe.js";
import { createGame as createCf4, dropDisc } from "./connect-four.js";
import { createGame as createOth, placeDisc } from "./othello.js";
import { createSerpentsGame, applyMove as serpApplyMove, getStatus as serpStatus } from "./serpents.js";
import { botMove } from "./bot.js";

const GAME_KEYS = new Set(["ttt", "cf4", "oth", "serp"]);

function createGameFor(gameKey) {
  if (gameKey === "ttt") return createTtt("X");
  if (gameKey === "cf4") return createCf4("X");
  if (gameKey === "oth") return createOth("X");
  if (gameKey === "serp") return createSerpentsGame(); // X side = bone, starts
  throw new Error(`Unknown game key: ${gameKey}`);
}

function applyMove(gameKey, game, move) {
  if (gameKey === "ttt") return playMove(game, move);
  if (gameKey === "cf4") return dropDisc(game, move);
  if (gameKey === "serp") return serpApplyMove(game, move);
  // Othello moves are cell indices 0..63.
  return placeDisc(game, Math.floor(move / 8), move % 8);
}

// "Over" differs per family: winner/draw flags vs the Serpents status call.
function isOver(game) {
  if (game.kind === "serp") return serpStatus(game).winner !== null;
  return Boolean(game.winner || game.draw);
}

// Tier lookup: the X tier owns the first side — "X" for flags, "bone" for serp.
function tierFor(game, tierX, tierO) {
  return game.turn === "X" || game.turn === "bone" ? tierX : tierO;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runDemo(gameKey, tierX, tierO, { onStep, delay = 700, signal } = {}) {
  if (!GAME_KEYS.has(gameKey)) {
    throw new Error(`Unknown game key: ${gameKey}`);
  }
  let game = createGameFor(gameKey);
  while (!isOver(game)) {
    if (signal && signal.aborted) break;
    const tier = tierFor(game, tierX, tierO);
    const move = botMove(game, tier);
    if (move === null) {
      // No legal move for the side to play: Othello pass or a terminal state.
      // Skip the side (apply nothing) and stop — never double-move.
      break;
    }
    const prev = game;
    game = applyMove(gameKey, game, move);
    if (onStep) onStep(game, prev);
    if (delay > 0) {
      await sleep(delay);
      if (signal && signal.aborted) break;
    }
  }
  return game;
}
