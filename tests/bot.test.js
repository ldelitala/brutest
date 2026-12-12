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

// Build a TTT game by placing marks in order; X and O alternate like playMove.
function tttWith(moves) {
  let game = createTtt("X");
  for (const cell of moves) game = playMove(game, cell);
  return game;
}

function emptyCells(board) {
  const empties = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) empties.push(i);
  }
  return empties;
}

describe("Mini Arcade: Tic-Tac-Toe bot tiers", () => {
  it("easy returns a random legal empty cell", () => {
    const game = createTtt("X");
    const idx = botMove(game, "easy");
    assert.ok(idx >= 0 && idx <= 8);
    assert.equal(game.board[idx], null);
  });

  it("medium takes an immediate winning move", () => {
    // O has 0 and 2; turn O -> row 0 open at 1.
    const game = tttWith([3, 0, 4, 2, 6]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "medium"), 1);
  });

  it("medium blocks the opponent's immediate win", () => {
    // X has 0 and 1; turn O must block at 2 (O has no win of its own).
    const game = tttWith([0, 5, 1, 6, 3]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "medium"), 2);
  });

  it("medium prefers the center on an open board", () => {
    const game = createTtt("X");
    assert.equal(botMove(game, "medium"), 4);
  });

  it("medium prefers a corner over an edge when center is taken", () => {
    // X owns the center; O has no win/block, so O picks a corner (0,2,6,8).
    const game = tttWith([4]);
    assert.equal(game.turn, "O");
    const move = botMove(game, "medium");
    assert.ok([0, 2, 6, 8].includes(move), `expected a corner, got ${move}`);
  });

  it("hard takes an immediate win", () => {
    const game = tttWith([3, 0, 4, 2, 6]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "hard"), 1);
  });

  it("hard blocks an immediate loss", () => {
    // X has 0 and 1 (row 0 win at 2); O at 5,6 must block at 2.
    const game = tttWith([0, 5, 1, 6, 3]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "hard"), 2);
  });

  it("hard forces a win from a fork position (no immediate win yet)", () => {
    // X at 0,2,3; O at 1,6; turn O. Playing 4 forks (threats 7 and 8):
    // any X reply still lets O win.
    const game = tttWith([0, 1, 2, 3, 6]);
    assert.equal(game.turn, "O");
    const move = botMove(game, "hard");
    assert.equal(move, 4);

    // After the fork, every legal X reply still leaves O an immediate winning move.
    let after = playMove(game, move);
    for (const reply of emptyCells(after.board)) {
      let replied = playMove(after, reply);
      let hasWin = false;
      for (const cell of emptyCells(replied.board)) {
        const next = playMove(replied, cell);
        if (next.winner === "O") {
          hasWin = true;
          break;
        }
      }
      assert.equal(hasWin, true, `O should still win after X plays ${reply}`);
    }
  });

  it("hard never loses against random play over many games", () => {
    for (let round = 0; round < 30; round++) {
      let game = createTtt("X");
      while (!game.winner && !game.draw) {
        const cell = game.turn === "O"
          ? botMove(game, "hard")
          : emptyCells(game.board)[Math.floor(Math.random() * emptyCells(game.board).length)];
        assert.ok(cell !== null && cell >= 0 && cell <= 8, "hard move must be legal");
        assert.equal(game.board[cell], null, "hard must pick an empty cell");
        game = playMove(game, cell);
      }
      assert.notEqual(game.winner, "X", `Hard O must never lose a round`);
    }
  });
});
