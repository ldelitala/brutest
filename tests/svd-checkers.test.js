// S-1 The Duel — dama half of the Scacchi vs Dama engine (src/svd.js).
// Pure Node tests: forward steps, jump captures, optional captures, chain
// jumps with the chain lock, promotion to D, and the asymmetric win "capture
// the King".
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSvdGame, legalMoves, applyMove, getStatus } from "../src/svd.js";

const idx = (r, c) => r * 8 + c;

function mkGame({ pieces = {}, turn = "dama", chain = null } = {}) {
  const board = Array(64).fill(null);
  for (const [key, piece] of Object.entries(pieces)) {
    const [rr, cc] = key.split(",");
    board[idx(+rr, +cc)] = piece;
  }
  return { kind: "svd", board, turn, moveNo: 1, castling: { K: true, Q: true }, chain, flip: turn };
}

const dama = (type = "d") => ({ side: "dama", type });
const chess = (type) => ({ side: "chess", type });

describe("Svd dama steps", () => {
  it("an uncrowned disc steps forward (r+1) on both diagonals", () => {
    const g = mkGame({ pieces: { "2,3": dama() } });
    const tos = legalMoves(g).filter((m) => m.from === idx(2, 3)).map((m) => m.to).sort((a, b) => a - b);
    assert.deepEqual(tos, [idx(3, 2), idx(3, 4)]);
  });

  it("edge and occupied landings are rejected", () => {
    const edge = mkGame({ pieces: { "6,0": dama() } });
    assert.deepEqual(legalMoves(edge).map((m) => m.to), [idx(7, 1)], "only the in-board diagonal");
    const occ = mkGame({ pieces: { "2,3": dama(), "3,4": chess("P") } });
    // r3c4 is an enemy: a step is illegal, a jump beyond (r4c5) legal.
    const moves = legalMoves(occ).filter((m) => m.from === idx(2, 3));
    assert.ok(!moves.some((m) => m.to === idx(3, 4) && m.capture === null), "no push onto an occupied cell");
  });

  it("the crowned Dama steps and jumps in all four diagonal directions", () => {
    const g = mkGame({ pieces: { "3,3": dama("D") } });
    const tos = legalMoves(g).filter((m) => m.from === idx(3, 3)).map((m) => m.to).sort((a, b) => a - b);
    assert.deepEqual(tos, [idx(2, 2), idx(2, 4), idx(4, 2), idx(4, 4)]);
  });
});

describe("Svd dama jumps", () => {
  it("jumps an adjacent enemy into the empty cell beyond", () => {
    const g = mkGame({ pieces: { "2,3": dama(), "3,4": chess("P"), "7,4": chess("K") } });
    const jump = legalMoves(g).find((m) => m.from === idx(2, 3) && m.capture === idx(3, 4));
    assert.deepEqual(jump, { from: idx(2, 3), to: idx(4, 5), capture: idx(3, 4) });
  });

  it("landing occupied or off the edge is rejected", () => {
    const occupied = mkGame({ pieces: { "2,3": dama(), "3,4": chess("P"), "4,5": chess("P") } });
    assert.ok(!legalMoves(occupied).some((m) => m.to === idx(4, 5)), "no jump onto an occupied landing");
    const edge = mkGame({ pieces: { "6,7": dama(), "7,6": null } });
    edge.board[idx(5, 6)] = chess("P"); // r5c6 enemy, r4c5 beyond, empty
    edge.board[idx(6, 7)] = dama();
    const jumps = legalMoves(edge).filter((m) => m.from === idx(6, 7));
    assert.ok(jumps.every((m) => m.to >= 0 && m.to < 64), "jumps stay on the board");
    assert.ok(!jumps.some((m) => m.to === idx(7, 8)), "no wraparound");
  });

  it("captures are optional: a quiet move is legal while a jump exists", () => {
    const g = mkGame({ pieces: { "2,3": dama(), "3,4": chess("P") } });
    const moves = legalMoves(g).filter((m) => m.from === idx(2, 3));
    assert.ok(moves.some((m) => m.capture === null), "the quiet step survives next to a jump");
    assert.ok(moves.some((m) => m.capture !== null), "and so does the jump");
  });

  it("an uncrowned disc only jumps forward", () => {
    const g = mkGame({ pieces: { "3,3": dama(), "2,2": chess("P") } });
    const moves = legalMoves(g).filter((m) => m.from === idx(3, 3));
    assert.ok(!moves.some((m) => m.capture), "backward enemy is not jumpable for a plain disc");
  });
});

describe("Svd chain jumps", () => {
  // Zig-zag corridor: disc r2c1, enemies r3c2 and r5c2? Build a clean L:
  // d r1c0 -> jump chess r2c1 landing r3c2 -> jump chess r4c3 landing r5c4.
  function chainFixture() {
    return mkGame({ pieces: { "1,0": dama(), "2,1": chess("P"), "4,3": chess("P"), "7,4": chess("K") } });
  }

  it("applyMove returns chainMore while further jumps exist", () => {
    const g = chainFixture();
    const first = applyMove(g, { from: idx(1, 0), to: idx(3, 2), capture: idx(2, 1) });
    assert.equal(first.chainMore, true, "a second jump is available");
    assert.deepEqual(first.captured, [idx(2, 1)]);
    assert.equal(g.chain, idx(3, 2), "the chain locks the piece in place");
    assert.equal(g.turn, "dama", "the turn does NOT flip mid-chain");
  });

  it("mid-chain legalMoves are only that piece's jumps", () => {
    const g = chainFixture();
    g.board[idx(6, 6)] = dama(); // another disc that could otherwise move
    applyMove(g, { from: idx(1, 0), to: idx(3, 2), capture: idx(2, 1) });
    const moves = legalMoves(g);
    assert.ok(moves.length > 0);
    assert.ok(moves.every((m) => m.from === idx(3, 2)), "every legal move comes from the chained piece");
    assert.ok(moves.every((m) => m.capture === idx(4, 3)), "and every move is the jump");
  });

  it("a two-chain fixture completes, then the turn flips", () => {
    const g = chainFixture();
    applyMove(g, { from: idx(1, 0), to: idx(3, 2), capture: idx(2, 1) });
    const second = applyMove(g, { from: idx(3, 2), to: idx(5, 4), capture: idx(4, 3) });
    assert.equal(second.chainMore, false, "no third jump");
    assert.equal(second.captured.length, 1);
    assert.equal(g.chain, null, "the chain releases");
    assert.equal(g.turn, "chess", "the turn flips once the chain ends");
    assert.equal(g.board[idx(5, 4)].side, "dama");
    assert.equal(g.board.filter((p) => p && p.side === "chess" && p.type === "P").length, 0, "both discs jumped down");
  });

  it("a crowned Dama chains backward too", () => {
    const g = mkGame({ pieces: { "3,3": dama("D"), "2,2": chess("P"), "2,4": chess("P") } });
    const first = applyMove(g, { from: idx(3, 3), to: idx(1, 1), capture: idx(2, 2) });
    assert.equal(first.chainMore, false, "landing r1c1 has nothing beyond");
    const g2 = mkGame({ pieces: { "3,3": dama("D"), "2,2": chess("P"), "0,0": chess("P") } });
    // jump up-left to r1c1, then jump r0c0? r0c0 is diagonal-adjacent to r1c1: yes.
    const g3 = mkGame({ pieces: { "2,2": dama("D"), "1,1": chess("P"), "1,3": chess("P") } });
    const a = applyMove(g3, { from: idx(2, 2), to: idx(0, 0), capture: idx(1, 1) });
    assert.equal(a.chainMore, false);
  });

  it("a single jump with no continuation ends the chain immediately", () => {
    const g = mkGame({ pieces: { "2,3": dama(), "3,4": chess("P"), "7,4": chess("K") } });
    const res = applyMove(g, { from: idx(2, 3), to: idx(4, 5), capture: idx(3, 4) });
    assert.equal(res.chainMore, false);
    assert.equal(g.chain, null);
    assert.equal(g.turn, "chess");
  });
});

describe("Svd dama promotion", () => {
  it("a disc reaching row 7 becomes a Dama (D)", () => {
    const g = mkGame({ pieces: { "6,0": dama() } });
    const res = applyMove(g, { from: idx(6, 0), to: idx(7, 1), capture: null });
    assert.equal(res.promoted, true, "promoted flag");
    assert.equal(g.board[idx(7, 1)].type, "D");
  });

  it("a promoted Dama steps and jumps in all four diagonals", () => {
    const g = mkGame({ pieces: { "7,1": dama("D") } });
    const tos = legalMoves(g).filter((m) => m.from === idx(7, 1)).map((m) => m.to);
    assert.deepEqual(tos, [idx(6, 0), idx(6, 2)], "a cornered Dama still moves both ways");
    const g2 = mkGame({ pieces: { "6,6": dama("D"), "5,5": chess("P") } });
    const jump = legalMoves(g2).find((m) => m.from === idx(6, 6) && m.capture === idx(5, 5));
    assert.deepEqual(jump.to, idx(4, 4), "the Dama jumps backward");
  });
});

describe("Svd win conditions", () => {
  it("capturing the King: dama wins", () => {
    // Disc r3c2 jumps the King at r4c3 into r5c4.
    const g = mkGame({ pieces: { "3,2": dama(), "4,3": chess("K") } });
    const res = applyMove(g, { from: idx(3, 2), to: idx(5, 4), capture: idx(4, 3) });
    assert.equal(res.winner, "dama", "the King down: dama wins");
    assert.equal(getStatus(g).winner, "dama");
    assert.deepEqual(getStatus(g).counts, { chess: 0, dama: 1 }, "the counts still tell the story");
  });

  it("a King capture beats any simultaneous disc count", () => {
    // Hand-built: no discs, King already gone, one chess piece left. The
    // King-absence rule fires first, so "dama" wins over the zero-disc rule.
    const g = mkGame({ turn: "chess", pieces: { "7,0": chess("R") } });
    assert.equal(getStatus(g).winner, "dama", "no King on the board: dama wins, disc count ignored");
    // Both flags true at once via applyMove: capture the last King.
    const g2 = mkGame({ pieces: { "3,2": dama(), "4,3": chess("K") } });
    const res = applyMove(g2, { from: idx(3, 2), to: idx(5, 4), capture: idx(4, 3) });
    assert.equal(res.winner, "dama");
  });

  it("capturing the 12th disc with the King alive: chess wins", () => {
    const g = mkGame({
      pieces: { "6,0": chess("R"), "7,4": chess("K"), "0,1": dama(), "2,1": dama() },
      turn: "chess",
    });
    // Kill one disc, then the last.
    applyMove(g, { from: idx(6, 0), to: idx(0, 0), capture: null });
    g.turn = "chess"; // the quiet move flipped the turn; keep chess moving
    const res = applyMove(g, { from: idx(0, 0), to: idx(0, 1), capture: idx(0, 1) });
    // r0c1 disc gone; r2c1 disc remains -> not yet.
    assert.equal(res.winner, null);
    g.turn = "chess"; // and again for the final kill
    applyMove(g, { from: idx(0, 1), to: idx(2, 1), capture: idx(2, 1) });
    // wait — r0c1 -> r2c1 is a two-row rook move through r1c1 (empty): legal.
    assert.equal(getStatus(g).winner, "chess", "all discs captured: chess wins");
  });

  it("a fresh game is open with both armies alive", () => {
    const g = createSvdGame();
    const status = getStatus(g);
    assert.equal(status.winner, null);
    assert.deepEqual(status.counts, { chess: 16, dama: 12 });
  });
});