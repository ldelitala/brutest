import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createScoreboard,
  discCount,
  gameOver,
  hasAnyMove,
  legalMoves,
  placeDisc,
  recordOutcome,
} from "../src/othello.js";

const at = (r, c) => r * 8 + c;

// Build a board from 8 row strings of 8 chars: X, O, or . (empty).
function boardFromRows(rows) {
  return rows.join("").split("").map((ch) => (ch === "." ? null : ch));
}

function gameFromRows(rows, turn = "X") {
  return { board: boardFromRows(rows), turn, winner: null, draw: false, moves: 0 };
}

const EMPTY_ROWS = Array(8).fill("........");

describe("Mini Arcade: Othello", () => {
  it("starts with an 8x8 board holding the four center discs", () => {
    const game = createGame();
    assert.equal(game.board.length, 64);
    assert.equal(game.board[at(3, 3)], "X");
    assert.equal(game.board[at(3, 4)], "O");
    assert.equal(game.board[at(4, 3)], "O");
    assert.equal(game.board[at(4, 4)], "X");
    assert.equal(game.board.filter((c) => c !== null).length, 4);
    assert.equal(game.turn, "X");
    assert.equal(game.winner, null);
    assert.equal(game.draw, false);
    assert.equal(game.moves, 0);
  });

  it("rejects an invalid starting player", () => {
    assert.throws(() => createGame("Z"), /Invalid starting player/);
  });

  it("finds the four standard opening moves for X", () => {
    const moves = legalMoves(createGame().board, "X")
      .map((m) => `${m.row},${m.col}`)
      .sort();
    assert.deepEqual(moves, ["2,4", "3,5", "4,2", "5,3"]);
  });

  it("detects a legal move in each of the 8 directions", () => {
    const dirs = [
      [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1],
    ];
    for (const [dr, dc] of dirs) {
      const board = Array(64).fill(null);
      // Target (3,3) is empty; O sits one step away; X anchors two steps away.
      board[at(3 + dr, 3 + dc)] = "O";
      board[at(3 + 2 * dr, 3 + 2 * dc)] = "X";
      const m = legalMoves(board, "X").find((mv) => mv.row === 3 && mv.col === 3);
      assert.ok(m, `direction ${dr},${dc} should make (3,3) legal`);
      assert.deepEqual(m.flips, [at(3 + dr, 3 + dc)]);
    }
  });

  it("does not treat a run of opponent discs without a friendly anchor as legal", () => {
    const game = gameFromRows([
      ".OO.....",
      ...EMPTY_ROWS.slice(1),
    ]);
    // (0,0) flanks O,O but nothing closes the run -> not legal for X.
    assert.equal(legalMoves(game.board, "X").some((m) => m.row === 0 && m.col === 0), false);
  });

  it("flips a horizontal capture", () => {
    const game = gameFromRows([
      ...EMPTY_ROWS.slice(0, 3),
      "...XOO..",
      "........",
      "........",
      "........",
      "........",
    ]);
    // X plays (3,6): flanks O(3,5), O(3,4) against X(3,3).
    const next = placeDisc(game, 3, 6);
    assert.equal(next.board[at(3, 3)], "X");
    assert.equal(next.board[at(3, 4)], "X");
    assert.equal(next.board[at(3, 5)], "X");
    assert.equal(next.board[at(3, 6)], "X");
  });

  it("flips a vertical capture", () => {
    const game = gameFromRows([
      "...X....",
      "...O....",
      "...O....",
      "........",
      "........",
      "........",
      "........",
      "........",
    ]);
    const next = placeDisc(game, 3, 3);
    assert.equal(next.board[at(1, 3)], "X");
    assert.equal(next.board[at(2, 3)], "X");
    assert.equal(next.board[at(0, 3)], "X");
  });

  it("flips captures along both diagonals", () => {
    // Main diagonal: X(0,0) O(1,1) . -> X plays (2,2)
    const diagA = placeDisc(
      gameFromRows(["X.......", ".O......", ...EMPTY_ROWS.slice(2)]),
      2,
      2,
    );
    assert.equal(diagA.board[at(1, 1)], "X");

    // Anti-diagonal: X(0,2) O(1,1) . -> X plays (2,0)
    const diagB = placeDisc(
      gameFromRows(["..X.....", ".O......", ...EMPTY_ROWS.slice(2)]),
      2,
      0,
    );
    assert.equal(diagB.board[at(1, 1)], "X");
  });

  it("flips captures in multiple directions from one move", () => {
    // X plays (2,2): left flanks O(2,1) with X(2,0); up flanks O(1,2) with X(0,2).
    const game = gameFromRows([
      "..X.....",
      "..O.....",
      "XO......",
      ...EMPTY_ROWS.slice(3),
    ]);
    const move = legalMoves(game.board, "X").find((m) => m.row === 2 && m.col === 2);
    assert.ok(move);
    assert.deepEqual([...move.flips].sort((a, b) => a - b), [at(1, 2), at(2, 1)].sort((a, b) => a - b));

    const next = placeDisc(game, 2, 2);
    assert.equal(next.board[at(1, 2)], "X");
    assert.equal(next.board[at(2, 1)], "X");
  });

  it("rejects a placement on an occupied cell", () => {
    assert.throws(() => placeDisc(createGame(), 3, 3), /already occupied/);
  });

  it("rejects out-of-range or non-integer placements", () => {
    const game = createGame();
    assert.throws(() => placeDisc(game, -1, 0), /Invalid board cell/);
    assert.throws(() => placeDisc(game, 0, 8), /Invalid board cell/);
    assert.throws(() => placeDisc(game, 1.5, 0), /Invalid board cell/);
  });

  it("rejects an empty cell that flanks nothing", () => {
    const game = createGame();
    assert.throws(() => placeDisc(game, 0, 0), /Illegal move/);
    assert.throws(() => placeDisc(game, 7, 7), /Illegal move/);
  });

  it("alternates turns and counts moves after a legal move", () => {
    // X plays (2,4): flanks O(3,4) against X(4,4).
    const next = placeDisc(createGame(), 2, 4);
    assert.equal(next.turn, "O");
    assert.equal(next.moves, 1);
    assert.equal(next.board[at(2, 4)], "X");
    assert.equal(next.board[at(3, 4)], "X");
  });

  it("auto-passes a player who has no legal move", () => {
    // After X plays (0,2), O has no legal move anywhere, but X still does (at (2,2)).
    const game = gameFromRows([
      "XO......",
      "........",
      "XO......",
      ...EMPTY_ROWS.slice(3),
    ]);
    assert.equal(hasAnyMove(game.board, "O"), false);
    const next = placeDisc(game, 0, 2);
    assert.equal(next.turn, "X", "O has no move, so X moves again");
    assert.equal(next.winner, null);
    assert.equal(next.draw, false);
    assert.equal(gameOver(next), false);
  });

  it("ends the round with the larger disc count as winner", () => {
    // 63 filled cells; X plays (7,7) flipping (7,6); board fills with X = 64.
    const game = gameFromRows([
      ...Array(7).fill("XXXXXXXX"),
      "XXXXXXO.",
    ]);
    const next = placeDisc(game, 7, 7);
    assert.equal(gameOver(next), true);
    assert.equal(next.winner, "X");
    assert.equal(next.draw, false);
    assert.equal(discCount(next.board, "X"), 64);
    assert.equal(discCount(next.board, "O"), 0);
  });

  it("refuses moves after the round is over", () => {
    const over = placeDisc(
      gameFromRows([...Array(7).fill("XXXXXXXX"), "XXXXXXO."]),
      7,
      7,
    );
    assert.throws(() => placeDisc(over, 0, 0), /already over/);
  });

  it("declares a draw when disc counts are equal at the end", () => {
    // Before the move: X=30, O=33, one empty cell. X plays (7,7) flipping one O -> 32 vs 32.
    const game = gameFromRows([
      ...Array(4).fill("OOOOOOOO"),
      ...Array(3).fill("XXXXXXXX"),
      "XXXXXXO.",
    ]);
    const next = placeDisc(game, 7, 7);
    assert.equal(gameOver(next), true);
    assert.equal(discCount(next.board, "X"), 32);
    assert.equal(discCount(next.board, "O"), 32);
    assert.equal(next.winner, null);
    assert.equal(next.draw, true);
  });

  it("counts discs per player", () => {
    const board = createGame().board;
    assert.equal(discCount(board, "X"), 2);
    assert.equal(discCount(board, "O"), 2);
  });

  it("tracks scoreboard totals across wins, losses, and draws", () => {
    let scores = createScoreboard();
    assert.deepEqual(scores, { X: 0, O: 0, draws: 0 });
    scores = recordOutcome(scores, { winner: "X", draw: false });
    scores = recordOutcome(scores, { winner: "O", draw: false });
    scores = recordOutcome(scores, { winner: null, draw: true });
    assert.deepEqual(scores, { X: 1, O: 1, draws: 1 });
  });

  it("leaves the scoreboard unchanged for an unfinished game", () => {
    assert.deepEqual(
      recordOutcome(createScoreboard(), createGame()),
      { X: 0, O: 0, draws: 0 },
    );
  });
});
