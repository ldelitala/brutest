import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  dropDisc,
  getWinner,
  isDraw,
  createScoreboard,
  recordOutcome,
  topmostFilledRow,
  ROWS,
  COLS,
} from "../src/connect-four.js";

describe("Mini Arcade: Connect Four", () => {
  it("starts with an empty 7x6 board and player X", () => {
    const game = createGame();
    assert.equal(game.board.length, ROWS * COLS);
    assert.equal(ROWS, 6);
    assert.equal(COLS, 7);
    assert.ok(game.board.every((cell) => cell === null));
    assert.equal(game.turn, "X");
    assert.equal(game.winner, null);
    assert.equal(game.draw, false);
    assert.equal(game.moves, 0);
  });

  it("drops a disc to the lowest empty row of the column", () => {
    let game = createGame("X");
    game = dropDisc(game, 0);
    assert.equal(game.board[5 * COLS + 0], "X"); // bottom row, col 0
    assert.equal(game.turn, "O");

    game = dropDisc(game, 0);
    assert.equal(game.board[4 * COLS + 0], "O"); // stacked above
    assert.equal(game.turn, "X");
  });

  it("topmostFilledRow finds the row of the last disc in a column", () => {
    const board = Array(ROWS * COLS).fill(null);
    assert.equal(topmostFilledRow(board, 2), -1); // empty column

    board[5 * COLS + 2] = "X"; // one disc on the bottom
    assert.equal(topmostFilledRow(board, 2), 5);

    board[4 * COLS + 2] = "O"; // second disc stacked above (later drop)
    assert.equal(topmostFilledRow(board, 2), 4);

    board[0 * COLS + 2] = "X"; // column full
    assert.equal(topmostFilledRow(board, 2), 0);
  });

  it("rejects out-of-range columns and full columns", () => {
    assert.throws(() => dropDisc(createGame(), -1), /Invalid column/);
    assert.throws(() => dropDisc(createGame(), COLS), /Invalid column/);

    let game = createGame("X");
    for (let i = 0; i < ROWS; i++) game = dropDisc(game, 3); // fills col 3
    assert.throws(() => dropDisc(game, 3), /Column 3 is full/);
  });

  it("detects a horizontal 4-in-a-row win", () => {
    let game = createGame("X");
    for (const col of [0, 0, 1, 1, 2, 2, 3]) game = dropDisc(game, col);
    assert.equal(game.winner, "X");
    assert.equal(game.winningCells.length, 4);
  });

  it("detects a vertical 4-in-a-row win", () => {
    let game = createGame("X");
    for (const col of [1, 0, 1, 0, 1, 0, 1]) game = dropDisc(game, col);
    assert.equal(game.winner, "X");
    assert.equal(game.winningCells.length, 4);
  });

  it("detects a diagonal 4-in-a-row win", () => {
    // Builds an X diagonal at (2,3),(3,2),(4,1),(5,0).
    let game = createGame("X");
    const moves = [0, 0, 0, 0, 1, 2, 1, 2, 2, 3, 3, 3, 3];
    for (const col of moves) game = dropDisc(game, col);
    assert.equal(game.winner, "X");
    assert.equal(game.winningCells.length, 4);
    assert.deepEqual(
      game.winningCells.map((i) => [Math.floor(i / COLS), i % COLS]),
      [[2, 3], [3, 2], [4, 1], [5, 0]],
    );
  });

  it("refuses moves after a round is won", () => {
    let game = createGame("X");
    for (const col of [0, 0, 1, 1, 2, 2, 3]) game = dropDisc(game, col);
    assert.equal(game.winner, "X");
    assert.throws(() => dropDisc(game, 4), /already over/);
  });

  it("detects a draw on a full board without a winner", () => {
    // Full 42-move sequence with no 4-in-a-row.
    const game = createGame("X");
    const cols = [0,0,0,0,0,0,1,1,1,1,1,1,2,2,2,2,2,2,4,3,3,3,3,3,3,4,4,4,4,4,5,5,5,5,5,5,6,6,6,6,6,6];
    let g = game;
    for (const col of cols) g = dropDisc(g, col);
    assert.equal(g.draw, true);
    assert.equal(g.winner, null);
    assert.equal(g.moves, ROWS * COLS);
  });

  it("tracks scoreboard totals across wins and draws", () => {
    let scores = createScoreboard();
    let winX = createGame("X");
    for (const col of [0, 0, 1, 1, 2, 2, 3]) winX = dropDisc(winX, col);
    scores = recordOutcome(scores, winX);
    assert.deepEqual(scores, { X: 1, O: 0, draws: 0 });

    let winO = createGame("O");
    for (const col of [0, 1, 0, 1, 0, 1, 0]) winO = dropDisc(winO, col);
    scores = recordOutcome(scores, winO);
    assert.deepEqual(scores, { X: 1, O: 1, draws: 0 });
  });

  it("rejects invalid starting player", () => {
    assert.throws(() => createGame("Z"), /Invalid starting player/);
  });
});
