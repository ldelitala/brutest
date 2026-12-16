import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { botMove } from "../src/bot.js";
import { createGame as createTtt, playMove } from "../src/tic-tac-toe.js";
import { createGame as createCf4, dropDisc, columnHeight } from "../src/connect-four.js";
import {
  createGame as createOth,
  legalMoves as othLegalMoves,
  placeDisc as placeOth,
} from "../src/othello.js";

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
    const moves = [0, 1, 2, 3, 4, 6, 5, 8, 7];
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

// Build a CF4 game by dropping discs in order; X starts and players alternate.
function cf4With(cols) {
  let game = createCf4("X");
  for (const col of cols) game = dropDisc(game, col);
  return game;
}

function openCf4Cols(board) {
  const open = [];
  for (let col = 0; col < 7; col++) {
    if (columnHeight(board, col) < 6) open.push(col);
  }
  return open;
}

describe("Mini Arcade: Connect Four bot tiers", () => {
  it("easy returns a random legal open column", () => {
    const game = createCf4("X");
    const col = botMove(game, "easy");
    assert.ok(col >= 0 && col <= 6, "column in range");
    assert.ok(columnHeight(game.board, col) < 6, "column must be open");
  });

  it("medium takes an immediate winning column", () => {
    // O has 3 stacked in column 0; turn O -> dropping 0 wins vertically.
    const game = cf4With([1, 0, 2, 0, 1, 0, 2]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "medium"), 0);
  });

  it("medium blocks the opponent's immediate winning column", () => {
    // X has 3 stacked in column 2; turn O must drop 2 to block X's vertical win.
    const game = cf4With([2, 0, 2, 1, 2]);
    assert.equal(game.turn, "O");
    assert.equal(botMove(game, "medium"), 2);
  });

  it("medium prefers the center column on an open board", () => {
    const game = createCf4("X");
    assert.equal(botMove(game, "medium"), 3);
  });

  it("hard always returns a legal open column from random positions", () => {
    for (let round = 0; round < 12; round++) {
      let game = createCf4("X");
      const drops = Math.floor(Math.random() * 18) + 2;
      for (let i = 0; i < drops; i++) {
        if (game.winner || game.draw) break;
        const open = openCf4Cols(game.board);
        if (open.length === 0) break;
        game = dropDisc(game, open[Math.floor(Math.random() * open.length)]);
      }
      if (game.winner || game.draw) continue;
      const col = botMove(game, "hard");
      assert.ok(col !== null && col >= 0 && col <= 6, `hard move must be legal, got ${col}`);
      assert.ok(columnHeight(game.board, col) < 6, "hard must pick an open column");
    }
  });

  it("hard never makes an illegal drop and beats easy in a smoke run", () => {
    let hardWins = 0;
    let easyWins = 0;
    let draws = 0;
    const games = 6;
    for (let round = 0; round < games; round++) {
      const hardStarts = round % 2 === 0;
      let game = createCf4(hardStarts ? "X" : "O");
      while (!game.winner && !game.draw) {
        const isHardTurn = game.turn === (hardStarts ? "X" : "O");
        const col = isHardTurn ? botMove(game, "hard") : botMove(game, "easy");
        assert.ok(col !== null && col >= 0 && col <= 6, "smoke move must be legal");
        assert.ok(columnHeight(game.board, col) < 6, "smoke move must be an open column");
        game = dropDisc(game, col);
      }
      const hardMark = hardStarts ? "X" : "O";
      if (game.winner === hardMark) hardWins += 1;
      else if (game.winner) easyWins += 1;
      else draws += 1;
    }
    assert.ok(hardWins > easyWins, `Hard should beat Easy (${hardWins}W ${easyWins}L ${draws}D)`);
  });
});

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

// ---------- Othello (DR-7) ----------

function othBoardFromRows(rows) {
  return rows.join("").split("").map((ch) => (ch === "." ? null : ch));
}

function othGameFromRows(rows, turn = "X") {
  return { board: othBoardFromRows(rows), turn, winner: null, draw: false, moves: 0 };
}

const OTH_EMPTY_ROWS = Array(8).fill("........");

function isOthLegal(game, idx) {
  return othLegalMoves(game.board, game.turn).some(
    (mv) => mv.row * 8 + mv.col === idx,
  );
}

describe("Mini Arcade: Othello bot tiers", () => {
  it("easy returns a random legal move on a fresh board", () => {
    const game = createOth("X");
    const idx = botMove(game, "easy");
    assert.ok(idx >= 0 && idx < 64, "index in range");
    assert.ok(isOthLegal(game, idx), `easy move must be legal, got ${idx}`);
  });

  it("easy returns a legal move on random mid-game boards", () => {
    for (let round = 0; round < 5; round++) {
      let game = createOth("X");
      const steps = 2 + Math.floor(Math.random() * 10);
      for (let i = 0; i < steps; i++) {
        if (game.winner || game.draw) break;
        const moves = othLegalMoves(game.board, game.turn);
        if (moves.length === 0) break;
        const mv = moves[Math.floor(Math.random() * moves.length)];
        game = placeOth(game, mv.row, mv.col);
      }
      if (game.winner || game.draw) continue;
      const idx = botMove(game, "easy");
      assert.ok(idx >= 0 && idx < 64, "mid-game index in range");
      assert.ok(isOthLegal(game, idx), `easy mid-game move must be legal, got ${idx}`);
    }
  });

  it("returns null when the round is over", () => {
    const over = placeOth(
      othGameFromRows([...Array(4).fill("OOOOOOOO"), ...Array(3).fill("XXXXXXXX"), "XXXXXXO."]),
      7,
      7,
    );
    assert.equal(over.draw, true);
    assert.equal(botMove(over, "easy"), null);
    assert.equal(botMove(over, "medium"), null);
    assert.equal(botMove(over, "hard"), null);
  });

  it("medium prefers the move that flips the most discs", () => {
    // O has two legal moves: (2,5) flips two discs, (5,7) flips one.
    const game = othGameFromRows([
      "........",
      "........",
      "..OXX...",
      "........",
      "........",
      ".....OX.",
      "........",
      "........",
    ], "O");
    assert.equal(botMove(game, "medium"), 2 * 8 + 5);
  });

  it("medium breaks flips-count ties by positional weight", () => {
    // Both (5,7) and (7,7) flip exactly one disc; the corner (7,7) wins.
    const game = othGameFromRows([
      ...OTH_EMPTY_ROWS.slice(0, 5),
      ".....OX.",
      "........",
      ".....OX.",
    ], "O");
    assert.equal(botMove(game, "medium"), 7 * 8 + 7);
  });

  it("hard always returns a legal move and beats easy in a smoke run", () => {
    let hardWins = 0;
    let easyWins = 0;
    let draws = 0;
    const games = 6;
    for (let round = 0; round < games; round++) {
      const hardStarts = round % 2 === 0;
      let game = createOth(hardStarts ? "O" : "X");
      while (!game.winner && !game.draw) {
        const isHardTurn = game.turn === (hardStarts ? "O" : "X");
        const idx = isHardTurn ? botMove(game, "hard") : botMove(game, "easy");
        assert.ok(idx !== null && idx >= 0 && idx < 64, "smoke move must be legal");
        assert.ok(isOthLegal(game, idx), `smoke move must be legal, got ${idx}`);
        const mv = othLegalMoves(game.board, game.turn).find((m) => m.row * 8 + m.col === idx);
        game = placeOth(game, mv.row, mv.col);
      }
      const hardMark = hardStarts ? "O" : "X";
      if (game.winner === hardMark) hardWins += 1;
      else if (game.winner) easyWins += 1;
      else draws += 1;
    }
    assert.ok(hardWins > easyWins, `Hard should beat Easy (${hardWins}W ${easyWins}L ${draws}D)`);
  });

  it("respects the pass rule: returns null when the bot side has no move", () => {
    // O has no legal move anywhere, but X still does (at (0,2)).
    const game = othGameFromRows([
      "XO......",
      "........",
      "XO......",
      ...OTH_EMPTY_ROWS.slice(3),
    ], "O");
    assert.equal(othLegalMoves(game.board, "O").length, 0);
    assert.equal(botMove(game, "easy"), null);
    assert.equal(botMove(game, "medium"), null);
    assert.equal(botMove(game, "hard"), null);
  });
});
