import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { botMove } from "../src/bot.js";
import { createGame as createTtt, playMove } from "../src/tic-tac-toe.js";
import { createGame as createCf4, dropDisc } from "../src/connect-four.js";

describe("Mini Arcade: Easy-tier bot", () => {
  it("returns a random legal empty cell for Tic-Tac-Toe", () => {
    const game = createTtt("X");
    const idx = botMove(game);
    assert.ok(idx >= 0 && idx <= 8);
    assert.equal(game.board[idx], null);
  });

  it("only picks unoccupied TTT cells", () => {
    let game = createTtt("X");
    for (const cell of [0, 1, 2]) game = playMove(game, cell); // occupies 0,1,2
    const idx = botMove(game);
    assert.ok(idx >= 3, "must avoid occupied cells 0,1,2");
    assert.equal(game.board[idx], null);
  });

  it("returns null when the TTT board is full (no legal move)", () => {
    let game = createTtt("X");
    const moves = [0, 1, 2, 4, 3, 5, 7, 6, 8];
    for (const cell of moves) game = playMove(game, cell);
    assert.equal(game.draw, true);
    assert.equal(botMove(game), null);
  });

  it("returns null after a TTT round is won", () => {
    let game = createTtt("X");
    for (const cell of [0, 3, 1, 4, 2]) game = playMove(game, cell);
    assert.equal(game.winner, "X");
    assert.equal(botMove(game), null);
  });

  it("returns a random available column for Connect Four", () => {
    let game = createCf4("X");
    for (let i = 0; i < 6; i++) game = dropDisc(game, 0); // fills column 0
    const col = botMove(game);
    assert.ok(col >= 1 && col <= 6, `must avoid full column 0, got ${col}`);
  });

  it("skips a full CF4 column and picks a random free one", () => {
    let game = createCf4("X");
    for (let i = 0; i < 6; i++) game = dropDisc(game, 2); // fills column 2
    const col = botMove(game);
    assert.ok(col !== 2, `must avoid full column 2, got ${col}`);
    assert.ok(col >= 0 && col <= 6, "returned column is in range");
  });

  it("returns null when the CF4 board is full", () => {
    let game = createCf4("X");
    const cols = [0,0,0,0,0,0,1,1,1,1,1,1,2,2,2,2,2,2,4,3,3,3,3,3,3,4,4,4,4,4,5,5,5,5,5,5,6,6,6,6,6,6];
    for (const col of cols) game = dropDisc(game, col);
    assert.equal(game.draw, true);
    assert.equal(botMove(game), null);
  });
});
