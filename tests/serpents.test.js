import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSerpentsGame,
  legalMoves,
  applyMove,
  getStatus,
  other,
  seedMidPlay,
} from "../src/serpents.js";
import { canonicalBoard, canonicalGame, CANONICAL_MOVES } from "./serpents.fixtures.js";

function boardOf(placements) {
  const board = Array(64).fill(null);
  for (const [idx, side] of placements) board[idx] = side;
  return board;
}

describe("Serpents engine: initial layout", () => {
  it("carries the kind discriminator and 1-based move number", () => {
    const game = createSerpentsGame();
    assert.equal(game.kind, "serp");
    assert.equal(game.board.length, 64);
    assert.equal(game.moveNo, 1);
    assert.equal(game.turn, "bone");
  });

  it("fills the back two rows per side: 16 pieces each, blood top (r0-r1), bone bottom (r6-r7)", () => {
    const { board } = createSerpentsGame();
    for (let r = 0; r <= 1; r++) {
      for (let c = 0; c < 8; c++) assert.equal(board[r * 8 + c], "blood", `r${r}c${c}`);
    }
    for (let r = 6; r <= 7; r++) {
      for (let c = 0; c < 8; c++) assert.equal(board[r * 8 + c], "bone", `r${r}c${c}`);
    }
    const status = getStatus(createSerpentsGame());
    assert.deepEqual(status.counts, { bone: 16, blood: 16 });
    assert.equal(status.winner, null);
    assert.equal(status.reason, "open");
  });
});

describe("Serpents engine: legalMoves", () => {
  it("matches the frozen contract fixture for the canonical position", () => {
    assert.deepEqual(legalMoves(canonicalGame()), CANONICAL_MOVES);
  });

  it("bone opens with 8 straight advances: r6 steps free, r7 wall blocked", () => {
    const moves = legalMoves(createSerpentsGame());
    assert.equal(moves.length, 8);
    // r6 pieces advance straight to the empty r5; r7 pieces are blocked by
    // the wall and no diagonal has an enemy to capture.
    for (const mv of moves) {
      assert.ok(mv.from >= 48 && mv.from <= 55, `from r6 only: ${mv.from}`);
      assert.ok(mv.to >= 40 && mv.to <= 47);
      assert.equal(mv.capture, null, "no enemy diagonals at the start");
    }
  });

  it("forward advance needs an empty straight target (occupied rejects)", () => {
    // Bone wall at c4: only r5c4 can advance straight; r6c4/r7c4 straights are
    // blocked and no diagonal holds an enemy.
    const game = { ...canonicalGame(), board: boardOf([[44, "bone"], [52, "bone"], [60, "bone"]]) };
    assert.deepEqual(legalMoves(game), [
      { from: 44, to: 36, capture: null },
    ]);
  });

  it("diagonal-forward captures an enemy; straight targets never capture", () => {
    // Blood at 35 blocks nothing for bone: 44 captures it diagonally.
    // Blood at 36 (straight ahead) is NOT capturable by the straight move.
    const game = { ...canonicalGame(), board: boardOf([[44, "bone"], [36, "blood"], [35, "blood"]]) };
    const moves = legalMoves(game);
    const straight = moves.find((m) => m.to === 36);
    assert.deepEqual(straight, undefined, "occupied straight target rejected");
    assert.deepEqual(moves.find((m) => m.to === 35), { from: 44, to: 35, capture: 35 });
  });

  it("no sideways, backward, or wrap moves; columns clamp at the edges", () => {
    // Bone at 56 (r7c0) and 63 (r7c7): only straight advances (diagonals need
    // an enemy); the outward diagonals (r6c-1, r6c8) must not wrap around.
    const game = { ...canonicalGame(), board: boardOf([[56, "bone"], [63, "bone"]]) };
    assert.deepEqual(legalMoves(game), [
      { from: 56, to: 48, capture: null }, // r7c0 straight
      { from: 63, to: 55, capture: null }, // r7c7 straight
    ]);
    // r7c0 with a blood at r6c1: the inward diagonal captures; the outward
    // one (r6c-1) would be index 57 via wrap — never offered.
    const edge = { ...canonicalGame(), board: boardOf([[56, "bone"], [49, "blood"]]) };
    assert.deepEqual(legalMoves(edge), [
      { from: 56, to: 48, capture: null },
      { from: 56, to: 49, capture: 49 },
    ]);
  });

  it("blood advances downward (r+1) and captures downward diagonals", () => {
    // Blood at 11 (r1c3): straight 19 empty; diag-left 18 empty (no enemy,
    // diagonals only capture); diag-right 20 holds a bone -> capture.
    const game = { ...canonicalGame(), board: boardOf([[11, "blood"], [20, "bone"]]), turn: "blood" };
    assert.deepEqual(legalMoves(game), [
      { from: 11, to: 19, capture: null },
      { from: 11, to: 20, capture: 20 },
    ]);
  });
});

describe("Serpents engine: applyMove", () => {
  it("is immutable: the original game is untouched, turn flips, moveNo advances", () => {
    const game = canonicalGame();
    const snapshot = JSON.parse(JSON.stringify(game));
    const next = applyMove(game, { from: 44, to: 36, capture: null });
    assert.deepEqual(game, snapshot, "original untouched");
    assert.equal(next.turn, "blood");
    assert.equal(next.moveNo, game.moveNo + 1);
    assert.equal(next.kind, "serp");
    assert.equal(next.board[36], "bone");
    assert.equal(next.board[44], null);
  });

  it("a capture removes the enemy piece at the target", () => {
    const game = canonicalGame();
    const next = applyMove(game, CANONICAL_MOVES[1]);
    // The capture target IS the destination cell: the mover lands there and
    // the enemy piece is gone.
    assert.equal(next.board[35], "bone");
    assert.equal(next.board[44], null);
    assert.equal(next.board[19], "blood");
    assert.deepEqual(getStatus(next).counts, { bone: 1, blood: 1 });
  });

  it("throws on an illegal move", () => {
    const game = canonicalGame();
    assert.throws(() => applyMove(game, { from: 44, to: 52, capture: null }), /Illegal/);
    assert.throws(() => applyMove(game, { from: 19, to: 27, capture: null }), /Illegal/); // not bone's turn
  });
});

describe("Serpents engine: getStatus", () => {
  it("a bone piece on the blood goal row (r0) wins with reason goal", () => {
    const game = { ...canonicalGame(), board: boardOf([[3, "bone"], [44, "bone"]]) };
    const status = getStatus(game);
    assert.equal(status.winner, "bone");
    assert.equal(status.reason, "goal");
    assert.deepEqual(status.counts, { bone: 2, blood: 0 });
  });

  it("a blood piece on the bone goal row (r7) wins with reason goal", () => {
    const game = { ...canonicalGame(), board: boardOf([[59, "blood"], [44, "bone"]]), turn: "blood" };
    const status = getStatus(game);
    assert.equal(status.winner, "blood");
    assert.equal(status.reason, "goal");
  });

  it("elimination: an enemy count of zero wins with reason eliminated", () => {
    // Bone to move; blood's only piece gets captured.
    const game = { ...canonicalGame(), board: boardOf([[44, "bone"], [35, "blood"]]) };
    const next = applyMove(game, { from: 44, to: 35, capture: 35 });
    const status = getStatus(next);
    assert.equal(status.winner, "bone");
    assert.equal(status.reason, "eliminated");
    assert.deepEqual(status.counts, { bone: 1, blood: 0 });
  });

  it("a side with no legal moves loses (documented tie-break: loss for the side to move)", () => {
    // Bone at 43 (r5c3); blood at 35 (r4c3) blocks the straight; diagonals
    // (34, 36) are empty with no enemies to capture. Bone is locked.
    const game = { ...canonicalGame(), board: boardOf([[43, "bone"], [35, "blood"]]) };
    assert.deepEqual(legalMoves(game), []);
    const status = getStatus(game);
    assert.equal(status.winner, "blood");
    assert.equal(status.reason, "eliminated");
  });

  it("mid-game position is open with correct counts", () => {
    const status = getStatus(canonicalGame());
    assert.equal(status.winner, null);
    assert.equal(status.reason, "open");
    assert.deepEqual(status.counts, { bone: 1, blood: 2 });
  });
});

describe("Serpents engine: seedMidPlay() (mid-play shot seed)", () => {
  it("is a mid-play position on bone's turn with a capture ready", () => {
    const game = seedMidPlay();
    assert.equal(game.turn, "bone");
    const status = getStatus(game);
    assert.equal(status.winner, null);
    assert.deepEqual(status.counts, { bone: 16, blood: 16 });
    const caps = legalMoves(game).filter((m) => m.capture !== null);
    assert.ok(caps.length >= 1, "at least one enemy piece can be captured");
    for (const cap of caps) {
      assert.equal(game.board[cap.from], "bone");
      assert.equal(game.board[cap.to], "blood");
    }
  });

  it("is deterministic: the same board on every call", () => {
    assert.deepEqual(seedMidPlay().board, seedMidPlay().board);
  });
});

describe("Serpents engine: other()", () => {
  it("flips the side", () => {
    assert.equal(other("bone"), "blood");
    assert.equal(other("blood"), "bone");
  });
});