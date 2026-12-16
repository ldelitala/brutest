// S-1 The Duel — chess half of the Scacchi vs Dama engine (src/svd.js).
// Pure Node tests, no DOM: initial layout, pseudo-legal chess moves,
// castling rights/path, auto-queen, no en passant, pseudo-legal (no check),
// and the asymmetric win "capture every Dama disc".
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSvdGame,
  legalMoves,
  applyMove,
  getStatus,
  other,
  isDark,
} from "../src/svd.js";

const idx = (r, c) => r * 8 + c;

// Hand-built fixture: bare board from scratch, chess to move unless stated.
function mkGame({ pieces = {}, turn = "chess", chain = null, castling = { K: true, Q: true } } = {}) {
  const board = Array(64).fill(null);
  for (const [key, piece] of Object.entries(pieces)) {
    const [rr, cc] = key.split(",");
    board[typeof key === "string" ? idx(+rr, +cc) : key] = piece;
  }
  return { kind: "svd", board, turn, moveNo: 1, castling, chain, flip: turn };
}

const chess = (type) => ({ side: "chess", type });
const dama = (type = "d") => ({ side: "dama", type });

// ---- Board layout ----------------------------------------------------

describe("Svd initial board", () => {
  it("places 16 chess pieces on rows 6-7 and 12 dama discs on dark squares rows 0-2", () => {
    const g = createSvdGame();
    const chessCells = g.board.filter((p) => p && p.side === "chess");
    const damaCells = g.board.filter((p) => p && p.side === "dama");
    assert.equal(chessCells.length, 16, "16 chess pieces");
    assert.equal(damaCells.length, 12, "12 dama discs");
    for (let i = 0; i < 64; i++) {
      const p = g.board[i];
      if (!p) continue;
      const r = Math.floor(i / 8);
      if (p.side === "chess") assert.ok(r >= 6, `chess piece at r${r} is on rows 6-7`);
      if (p.side === "dama") {
        assert.ok(r <= 2, `dama disc at r${r} is on rows 0-2`);
        assert.equal(isDark(i), true, `dama disc ${i} sits on a dark square`);
        assert.equal(p.type, "d", "dama discs start uncrowned");
      }
    }
    // Standard chess back rank: R N B Q K B N R on row 7, pawn wall on row 6.
    const back = "RNBQKBNR".split("").map((ty) => chess(ty));
    for (let c = 0; c < 8; c++) assert.deepEqual(g.board[idx(7, c)], back[c], `back rank c${c}`);
    for (let c = 0; c < 8; c++) assert.deepEqual(g.board[idx(6, c)], chess("P"), `pawn wall c${c}`);
  });

  it("standard parity: a1 (r7c0) is dark, dark cells are (r+c) odd", () => {
    assert.equal(isDark(idx(7, 0)), true, "a1 dark");
    assert.equal(isDark(idx(0, 1)), true, "b8 dark");
    assert.equal(isDark(idx(7, 1)), false, "b1 light");
    assert.equal(isDark(idx(0, 0)), false, "a8 light");
  });

  it("coin flip decides the opener: turn === flip, flip is a side", () => {
    for (let n = 0; n < 40; n++) {
      const g = createSvdGame();
      assert.ok(["chess", "dama"].includes(g.flip), "flip names a side");
      assert.equal(g.turn, g.flip, "the flipped side opens");
      assert.equal(g.kind, "svd", "game kind is svd");
    }
  });

  it("other() swaps the sides", () => {
    assert.equal(other("chess"), "dama");
    assert.equal(other("dama"), "chess");
  });
});

// ---- Chess movement (pseudo-legal) ------------------------------------

describe("Svd chess moves", () => {
  it("rook slides until blocked: range + occupancy", () => {
    const g = mkGame({ pieces: { "4,4": chess("R"), "4,6": chess("P"), "2,4": dama() } });
    const rook = legalMoves(g).filter((m) => m.from === idx(4, 4));
    const tos = rook.map((m) => m.to).sort((a, b) => a - b);
    // Up: 3,4 (blocked by the dama at 2,4), down: 5,4..7,4, left: 4,3..4,0,
    // right: 4,5 (4,6 occupied). The dama cell itself is a capture target.
    assert.deepEqual(tos, [idx(2, 4), idx(3, 4), idx(4, 0), idx(4, 1), idx(4, 2), idx(4, 3), idx(4, 5), idx(5, 4), idx(6, 4), idx(7, 4)]);
    // The dama cell is a capture.
    assert.deepEqual(rook.find((m) => m.to === idx(2, 4)).capture, idx(2, 4));
  });

  it("bishop and queen follow their ranges", () => {
    const g = mkGame({ pieces: { "4,4": chess("B"), "3,3": chess("P") } });
    const b = legalMoves(g).filter((m) => m.from === idx(4, 4)).map((m) => m.to).sort((a, b2) => a - b2);
    // Full diagonal range, up-left blocked by the pawn at (3,3).
    assert.deepEqual(b, [idx(1, 7), idx(2, 6), idx(3, 5), idx(5, 3), idx(5, 5), idx(6, 2), idx(6, 6), idx(7, 1), idx(7, 7)]);
    const q = mkGame({ pieces: { "4,4": chess("Q") } });
    assert.equal(legalMoves(q).filter((m) => m.from === idx(4, 4)).length, 27, "queen covers 27 on an empty board");
  });

  it("knight moves in L-cells only", () => {
    const g = mkGame({ pieces: { "4,4": chess("N") } });
    const tos = legalMoves(g).filter((m) => m.from === idx(4, 4)).map((m) => m.to).sort((a, b) => a - b);
    assert.deepEqual(tos, [idx(2, 3), idx(2, 5), idx(3, 2), idx(3, 6), idx(5, 2), idx(5, 6), idx(6, 3), idx(6, 5)]);
  });

  it("king steps one cell in every direction", () => {
    const g = mkGame({ pieces: { "4,4": chess("K") } });
    const tos = legalMoves(g).filter((m) => m.from === idx(4, 4)).map((m) => m.to).sort((a, b) => a - b);
    assert.equal(tos.length, 8);
    assert.ok(tos.includes(idx(3, 3)) && tos.includes(idx(5, 5)));
  });

  it("pawn: one step, double step on its first move, diagonal capture only", () => {
    const g = mkGame({ pieces: { "6,3": chess("P"), "5,2": dama() } });
    const pawn = legalMoves(g).filter((m) => m.from === idx(6, 3));
    assert.deepEqual(
      pawn.map((m) => m.to).sort((a, b) => a - b),
      [idx(5, 2), idx(5, 3), idx(4, 3)].sort((a, b) => a - b),
      "step, double step, and the diagonal capture",
    );
    assert.equal(pawn.find((m) => m.to === idx(5, 2)).capture, idx(5, 2), "the diagonal target captures");
    assert.equal(pawn.find((m) => m.to === idx(5, 3)).capture, null, "the straight step does not capture");
    assert.equal(pawn.find((m) => m.to === idx(4, 3)).capture, null, "the double step does not capture");
    // Forward onto an occupied cell is rejected.
    const blocked = mkGame({ pieces: { "6,3": chess("P"), "5,3": dama() } });
    assert.ok(!legalMoves(blocked).some((m) => m.from === idx(6, 3) && m.to === idx(5, 3)), "no push onto an occupied cell");
    assert.ok(!legalMoves(blocked).some((m) => m.from === idx(6, 3) && m.to === idx(4, 3)), "no double step over an occupied cell");
  });

  it("a fresh pawn on row 6 has the double step; a pawn elsewhere has none", () => {
    const home = legalMoves(mkGame({ pieces: { "6,0": chess("P") } })).filter((m) => m.from === idx(6, 0));
    assert.ok(home.some((m) => m.to === idx(4, 0)), "row-6 pawn doubles");
    const mid = mkGame({ pieces: { "4,3": chess("P") } });
    const midMoves = legalMoves(mid).filter((m) => m.from === idx(4, 3));
    assert.deepEqual(midMoves.map((m) => m.to), [idx(3, 3)], "single step only off row 6");
  });

  it("no en passant: a double step is never capturable en passant", () => {
    // Pawn doubles r6c3 -> r4c3 past an enemy-flanked ep square; the dama
    // side (D, moving both ways) may land anywhere but never captures the
    // skipped square.
    const g = mkGame({
      pieces: { "6,3": chess("P"), "4,2": dama("D"), "4,4": dama("D") },
    });
    applyMove(g, { from: idx(6, 3), to: idx(4, 3), capture: null });
    assert.equal(g.turn, "dama", "no chain: the turn flipped");
    const moves = legalMoves(g);
    const ep = moves.filter((m) => m.to === idx(5, 3) && m.capture === idx(4, 3));
    assert.deepEqual(ep, [], "nothing lands on the skipped square capturing the pawn");
    assert.ok(moves.every((m) => m.capture !== idx(4, 3)), "the pawn is not capturable en passant");
  });

  it("pseudo-legal: a move leaving the own King attacked is legal", () => {
    // The King at r7c4 starts "in check" (the disc at r6c5 attacks it) and
    // steps onto r6c4, attacked by the disc at r5c3: legal — no check logic.
    const g = mkGame({ pieces: { "7,4": chess("K"), "6,5": dama("D"), "5,3": dama("D") } });
    const into = legalMoves(g).find((m) => m.from === idx(7, 4) && m.to === idx(6, 4));
    assert.ok(into, "the king may step onto the attacked square");
    const res = applyMove(g, into);
    assert.equal(res.winner, null, "nothing detects the exposed king");
    assert.equal(g.board[idx(6, 4)].type, "K", "the exposed king move applies");
    // And capturing a checker onto a square the other one attacks is fine too.
    const g2 = mkGame({ pieces: { "7,4": chess("K"), "6,5": dama("D"), "5,6": dama("D") } });
    const cap = legalMoves(g2).find((m) => m.from === idx(7, 4) && m.to === idx(6, 5));
    assert.ok(cap, "the king may capture the checking disc");
    applyMove(g2, cap);
    assert.equal(g2.board[idx(6, 5)].type, "K", "the king stands under attack, and lives");
  });
});

// ---- Castling ----------------------------------------------------------

describe("Svd castling", () => {
  // Bare board: king r7c4, rooks r7c0/r7c7, all wings clear.
  function bareKing() {
    return mkGame({ pieces: { "7,4": chess("K"), "7,0": chess("R"), "7,7": chess("R") } });
  }

  it("both wings legal when the path is empty", () => {
    const g = bareKing();
    const king = legalMoves(g).filter((m) => m.from === idx(7, 4));
    assert.ok(king.some((m) => m.to === idx(7, 6) && m.castle === "K"), "K-side wing");
    assert.ok(king.some((m) => m.to === idx(7, 2) && m.castle === "Q"), "Q-side wing");
  });

  it("blocked by an occupied square on the path", () => {
    const g = bareKing();
    g.board[idx(7, 5)] = chess("P");
    const king = legalMoves(g).filter((m) => m.from === idx(7, 4));
    assert.ok(!king.some((m) => m.castle === "K"), "K wing blocked");
    assert.ok(king.some((m) => m.castle === "Q"), "Q wing still clear");
    const g2 = bareKing();
    g2.board[idx(7, 3)] = chess("P");
    assert.ok(!legalMoves(g2).some((m) => m.castle === "Q"), "Q wing blocked");
  });

  it("a missing rook kills that wing", () => {
    const g = bareKing();
    g.board[idx(7, 7)] = null;
    const king = legalMoves(g).filter((m) => m.from === idx(7, 4));
    assert.ok(!king.some((m) => m.castle === "K"), "no K wing without its rook");
    assert.ok(king.some((m) => m.castle === "Q"), "Q wing unaffected");
  });

  it("castling moves the rook too, and flips the turn", () => {
    const g = bareKing();
    const res = applyMove(g, { from: idx(7, 4), to: idx(7, 6), capture: null, castle: "K" });
    assert.equal(g.board[idx(7, 6)].type, "K");
    assert.equal(g.board[idx(7, 5)].type, "R", "rook hops inside");
    assert.equal(g.board[idx(7, 7)], null);
    assert.equal(res.captured.length, 0);
    assert.equal(g.turn, "dama", "turn flips after a non-chaining move");
  });

  it("rights clear on king move, rook move, or castling — and never return", () => {
    // King move kills both wings.
    let g = bareKing();
    applyMove(g, { from: idx(7, 4), to: idx(7, 3), capture: null });
    assert.deepEqual(g.castling, { K: false, Q: false });
    assert.ok(!legalMoves(g).some((m) => m.castle), "no wing returns after the king moved");

    // Rook move kills its own wing only.
    g = bareKing();
    applyMove(g, { from: idx(7, 7), to: idx(7, 5), capture: null });
    assert.equal(g.castling.K, false, "K wing rights gone");
    assert.equal(g.castling.Q, true, "Q wing keeps its rights");
    // Rook returns home: the wing does NOT come back.
    g.turn = "chess"; // the first move flipped the turn; keep chess to move
    applyMove(g, { from: idx(7, 5), to: idx(7, 7), capture: null });
    assert.equal(g.castling.K, false, "rights stay lost after the rook returns");
    g = bareKing();
    applyMove(g, { from: idx(7, 0), to: idx(7, 3), capture: null });
    assert.equal(g.castling.Q, false, "Q rook move kills the Q wing");

    // Castling clears the wing it used — and, the king having moved, the other too.
    g = bareKing();
    applyMove(g, { from: idx(7, 4), to: idx(7, 6), capture: null, castle: "K" });
    assert.equal(g.castling.K, false, "K rights cleared by castling");
    assert.equal(g.castling.Q, false, "the king moved: the Q wing dies with it");
  });

  it("pseudo-legal castling: through-check skipped (path empty + rights only)", () => {
    // An enemy disc covers the transit square r7c5 (r5c3 diagonal reaches
    // r7c5? r6c4, r7c5 — yes) — the castle still happens: only path-empty
    // + rights are tested, never check.
    const g = bareKing();
    g.board[idx(5, 3)] = { side: "dama", type: "D" };
    const castle = legalMoves(g).find((m) => m.castle === "K");
    assert.ok(castle, "castles through the imaginary check");
    const res = applyMove(g, castle);
    assert.equal(res.captured.length, 0, "nothing on the path to take");
  });
});

// ---- Promotion + win ----------------------------------------------------

describe("Svd promotion and the chess win", () => {
  it("a pawn reaching row 0 comes back as a Queen", () => {
    const g = mkGame({ pieces: { "1,3": chess("P") } });
    const res = applyMove(g, { from: idx(1, 3), to: idx(0, 3), capture: null });
    assert.equal(res.promoted, true, "promoted flag");
    assert.equal(g.board[idx(0, 3)].type, "Q", "auto-queen");
    assert.equal(g.board[idx(0, 3)].side, "chess");
  });

  it("capture the 12th disc and chess wins", () => {
    const g = mkGame({ pieces: { "6,0": chess("R"), "7,4": chess("K"), "0,1": dama() } });
    assert.deepEqual(getStatus(g).counts, { chess: 2, dama: 1 });
    // Rook r6c0 up the file to r0c0.
    applyMove(g, { from: idx(6, 0), to: idx(0, 0), capture: null });
    g.turn = "chess"; // keep the chess side moving for the kill shot
    const res2 = applyMove(g, { from: idx(0, 0), to: idx(0, 1), capture: idx(0, 1) });
    assert.deepEqual(res2.captured, [idx(0, 1)]);
    assert.equal(res2.winner, "chess", "the last disc down: chess wins");
    assert.equal(getStatus(g).winner, "chess");
  });

  it("getStatus: counts both sides while the game is open", () => {
    const g = createSvdGame();
    const status = getStatus(g);
    assert.equal(status.winner, null);
    assert.deepEqual(status.counts, { chess: 16, dama: 12 });
  });
});