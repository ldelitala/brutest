// S-3 The Bot — engine half (DR-21): src/svd-bot.js greedy single tier (D6).
// Score order: capture the KING > any other capture > advancement (dama
// forward, chess toward row 0) > seeded-random tie-break. Every fixture is a
// hand-built board: the bot must return a move from legalMoves for the side
// to move, mid-chain and mid-castling-rights included.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { svdBotMove } from "../src/svd-bot.js";
import { botMove } from "../src/bot.js";
import { legalMoves, getStatus } from "../src/svd.js";

const idx = (r, c) => r * 8 + c;
const piece = (side, type) => ({ side, type });

function game(board, turn, extra = {}) {
  return { kind: "svd", board, turn, moveNo: 1, castling: { K: true, Q: true }, chain: null, ...extra };
}

function find(moves, mv) {
  return moves.some(
    (m) => m.from === mv.from && m.to === mv.to && (m.castle ?? null) === (mv.castle ?? null),
  );
}

describe("king capture beats any other capture", () => {
  it("the dama bot takes the King over a plain disc capture", () => {
    const board = Array(64).fill(null);
    board[idx(2, 3)] = piece("dama", "d"); // jumps the King: (3,4) -> (4,5)
    board[idx(4, 7)] = piece("dama", "d"); // jumps a pawn: (5,6) -> (6,5)
    board[idx(3, 4)] = piece("chess", "K");
    board[idx(5, 6)] = piece("chess", "P");
    const mv = svdBotMove(game(board, "dama"));
    assert.ok(mv, "a move comes back");
    assert.equal(mv.from, idx(2, 3));
    assert.equal(mv.to, idx(4, 5), "the King capture wins the tier");
    assert.equal(mv.capture, idx(3, 4));
  });
});

describe("a capture beats a quiet move", () => {
  it("the chess pawn steps onto the disc instead of pushing", () => {
    const board = Array(64).fill(null);
    board[idx(5, 2)] = piece("chess", "P");
    board[idx(4, 3)] = piece("dama", "d");
    board[idx(7, 0)] = piece("chess", "K"); // keeps the board undecided
    const mv = svdBotMove(game(board, "chess"));
    assert.equal(mv.from, idx(5, 2));
    assert.equal(mv.to, idx(4, 3), "the diagonal capture is taken");
    assert.equal(mv.capture, idx(4, 3));
  });
});

describe("advancement beats retreat", () => {
  it("the chess knight pushes toward row 0, never back", () => {
    const board = Array(64).fill(null);
    board[idx(4, 3)] = piece("chess", "N");
    board[idx(7, 0)] = piece("chess", "K"); // keeps the board undecided
    board[idx(0, 7)] = piece("dama", "d");
    const mv = svdBotMove(game(board, "chess"));
    assert.equal(mv.from, idx(4, 3));
    assert.ok(
      [idx(2, 2), idx(2, 4)].includes(mv.to),
      `forward knight cells only, got ${mv.to}`,
    );
  });

  it("the dama disc steps forward, toward row 7", () => {
    const board = Array(64).fill(null);
    board[idx(4, 3)] = piece("dama", "d");
    board[idx(7, 4)] = piece("chess", "K"); // keeps the board undecided
    const mv = svdBotMove(game(board, "dama"));
    assert.ok([idx(5, 2), idx(5, 4)].includes(mv.to), "a forward diagonal step");
  });
});

describe("seeded ties are deterministic", () => {
  it("equal-scored knight moves pick by the seeded rng", () => {
    const board = Array(64).fill(null);
    board[idx(4, 3)] = piece("chess", "N"); // forward: (2,2), (2,4)
    board[idx(4, 4)] = piece("chess", "N"); // forward: (2,3), (2,5)
    board[idx(7, 0)] = piece("chess", "K"); // keeps the board undecided
    board[idx(0, 7)] = piece("dama", "d");
    const g = game(board, "chess");
    const first = svdBotMove(g, () => 0);
    const again = svdBotMove(game(board, "chess"), () => 0);
    assert.equal(first.to, again.to, "the same seed picks the same move");
    assert.equal(first.to, idx(2, 2), "rng 0 lands on the first tied move");
    const last = svdBotMove(game(board, "chess"), () => 0.999999);
    assert.equal(last.to, idx(2, 5), "rng near 1 lands on the last tied move");
  });
});

describe("mid-chain and mid-castling boards", () => {
  it("mid-chain the bot only takes jumps — both chains are legal", () => {
    const board = Array(64).fill(null);
    board[idx(2, 3)] = piece("dama", "d"); // chained: jumps (3,2)->(4,1) and (3,4)->(4,5)
    board[idx(3, 2)] = piece("chess", "P");
    board[idx(3, 4)] = piece("chess", "P");
    board[idx(7, 0)] = piece("chess", "K"); // keeps the board undecided
    const g = game(board, "dama", { chain: idx(2, 3) });
    const legal = legalMoves(g);
    assert.equal(legal.length, 2, "the chain offers exactly the two jumps");
    const mv = svdBotMove(g);
    assert.ok(mv, "a move comes back");
    assert.ok(find(legal, mv), "the bot move is one of the chained jumps");
    assert.notEqual(mv.capture, null, "a chain move is a capture");
  });

  it("mid-castling-rights the bot returns a legal move", () => {
    const board = Array(64).fill(null);
    board[idx(7, 4)] = piece("chess", "K");
    board[idx(7, 7)] = piece("chess", "R");
    board[idx(7, 0)] = piece("chess", "R");
    board[idx(1, 1)] = piece("dama", "d");
    const g = game(board, "chess");
    const legal = legalMoves(g);
    assert.ok(
      legal.some((m) => m.castle === "K" || m.castle === "Q"),
      "the wings are castlable on this fixture",
    );
    const mv = svdBotMove(g);
    assert.ok(mv, "a move comes back");
    assert.ok(find(legal, mv), "the bot move is legal");
  });

  it("a decided board yields null", () => {
    const board = Array(64).fill(null);
    board[idx(3, 3)] = piece("dama", "d"); // no King left: dama won already
    const g = game(board, "chess");
    assert.equal(getStatus(g).winner, "dama", "fixture sanity: the board is decided");
    assert.equal(svdBotMove(g), null);
  });
});

describe("bot dispatch keys off kind:'svd'", () => {
  it("botMove routes svd boards away from the othello branch", () => {
    const board = Array(64).fill(null);
    board[idx(5, 2)] = piece("chess", "P");
    board[idx(4, 3)] = piece("dama", "d");
    board[idx(7, 0)] = piece("chess", "K"); // keeps the board undecided
    const g = game(board, "chess");
    const mv = botMove(g, "easy");
    assert.ok(mv, "a move comes back");
    assert.ok(find(legalMoves(g), mv), "the dispatched move is a legal svd move");
    assert.equal(mv.to, idx(4, 3), "the same greedy pick as svdBotMove");
  });
});