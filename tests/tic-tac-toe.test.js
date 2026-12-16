import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createScoreboard,
  getWinner,
  isDraw,
  playMove,
  recordOutcome,
  createSoundPrefs,
  setMuted,
} from "../src/tic-tac-toe.js";

describe("Mini Arcade: Tic-Tac-Toe", () => {
  it("starts with an empty 9-cell board and player X", () => {
    const game = createGame();
    assert.equal(game.board.length, 9);
    assert.ok(game.board.every((cell) => cell === null));
    assert.equal(game.turn, "X");
    assert.equal(game.winner, null);
    assert.equal(game.draw, false);
  });

  it("alternates X and O on valid moves", () => {
    let game = createGame("X");
    game = playMove(game, 0);
    assert.equal(game.board[0], "X");
    assert.equal(game.turn, "O");

    game = playMove(game, 4);
    assert.equal(game.board[4], "O");
    assert.equal(game.turn, "X");
  });

  it("rejects out-of-range and occupied cells", () => {
    const game = playMove(createGame("X"), 0);
    assert.throws(() => playMove(game, -1), /Invalid board cell/);
    assert.throws(() => playMove(game, 9), /Invalid board cell/);
    assert.throws(() => playMove(game, 0), /already occupied/);
  });

  it("detects row, column, and diagonal wins", () => {
    assert.deepEqual(getWinner(["X", "X", "X", null, "O", null, "O", null, null]), {
      winner: "X",
      line: [0, 1, 2],
    });
    assert.deepEqual(getWinner(["X", "O", null, "X", "O", null, null, "O", "X"]), {
      winner: "O",
      line: [1, 4, 7],
    });
    assert.deepEqual(getWinner(["X", "O", null, "O", "X", null, null, null, "X"]), {
      winner: "X",
      line: [0, 4, 8],
    });
  });

  it("refuses moves after a round is won", () => {
    let game = createGame("X");
    for (const cell of [0, 3, 1, 4, 2]) {
      game = playMove(game, cell);
    }
    assert.equal(game.winner, "X");
    assert.throws(() => playMove(game, 5), /already over/);
  });

  it("detects a draw on a full board without a winner", () => {
    const board = ["X", "O", "X", "X", "O", "O", "O", "X", "X"];
    assert.equal(getWinner(board), null);
    assert.equal(isDraw(board), true);
  });

  it("detects an early draw once no line can still be completed", () => {
    // X0 O1 X2 O3 X4 O6 X7 O8 -> board "XOXOX.OXO": every line holds both
    // marks, so neither side can ever complete a tris. The round must end
    // as a draw with cell 5 still empty (one move before the board fills).
    let game = createGame("X");
    for (const cell of [0, 1, 2, 3, 4, 6, 7, 8]) game = playMove(game, cell);
    assert.equal(game.winner, null);
    assert.equal(game.draw, true);
    assert.equal(game.board[5], null);
    assert.equal(game.moves, 8);
    assert.throws(() => playMove(game, 5), /already over/);

    const scores = recordOutcome(createScoreboard(), game);
    assert.deepEqual(scores, { X: 0, O: 0, draws: 1 });
  });

  it("keeps the round live while any line is still free of the opponent", () => {
    // Block the top row, but column 2-5-8 and the diagonals stay winnable.
    let game = createGame("X");
    for (const cell of [0, 1, 2, 4]) game = playMove(game, cell);
    assert.equal(game.draw, false);
    assert.equal(game.turn, "X");
  });

  it("tracks scoreboard totals across wins and draws", () => {
    let scores = createScoreboard();
    let winX = createGame("X");
    for (const cell of [0, 3, 1, 4, 2]) winX = playMove(winX, cell);
    scores = recordOutcome(scores, winX);
    assert.deepEqual(scores, { X: 1, O: 0, draws: 0 });

    let drawGame = createGame("X");
    for (const cell of [0, 1, 2, 3, 4, 6, 5, 8, 7]) drawGame = playMove(drawGame, cell);
    assert.equal(drawGame.draw, true);
    scores = recordOutcome(scores, drawGame);
    assert.deepEqual(scores, { X: 1, O: 0, draws: 1 });
  });

  it("rejects invalid starting player", () => {
    assert.throws(() => createGame("Z"), /Invalid starting player/);
  });

  it("sound prefs default to unmuted and toggle flips mute", () => {
    const prefs = createSoundPrefs();
    assert.equal(prefs.muted, false);
    assert.equal(setMuted(prefs, true).muted, true);
    assert.equal(setMuted(prefs, false).muted, false);
  });
});
