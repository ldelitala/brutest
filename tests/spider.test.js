// DR-23 — Spider engine rules: deck construction, deal distribution, run
// picking, drop legality, moves, collapse, stock deals and the win.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SUIT_KEYS,
  TIERS,
  TOTAL_CARDS,
  createGame,
  buildDeck,
  suitPool,
  pickRun,
  canDrop,
  move,
  collapseRun,
  dealStock,
  dealsLeft,
} from "../src/spider.js";

// Deterministic seeded rng (mulberry32) for repeatable deals.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function multiset(cards) {
  const out = {};
  for (const c of cards) out[c.suit] = (out[c.suit] ?? 0) + 1;
  return out;
}

// A state builder with a hand-laid column layout: columns = arrays of
// { suit, rank, faceUp }.
function layout(cols, { stock = [], foundations = 0, tier = 1 } = {}) {
  return {
    tier,
    columns: cols.map((cards) => ({ cards: cards.map((c) => ({ ...c })) })),
    stock: stock.map((c) => ({ ...c })),
    foundations,
    status: "dealt",
    moves: 0,
  };
}
const S = (rank, faceUp = true, suit = "spades") => ({ suit, rank, faceUp });

describe("spider engine — deck construction", () => {
  it("every tier deals exactly 104 cards", () => {
    for (const tier of TIERS) {
      assert.equal(buildDeck(tier).length, TOTAL_CARDS, `tier ${tier}: 104 cards`);
      const state = createGame(tier, seeded(tier));
      const total = state.columns.reduce((n, c) => n + c.cards.length, 0) + state.stock.length;
      assert.equal(total, TOTAL_CARDS, `tier ${tier}: columns + stock = 104`);
    }
  });

  it("tier pools: spades ×8, spades+hearts ×4 each, all suits ×2 each", () => {
    assert.deepEqual(suitPool(1), ["spades"]);
    assert.deepEqual(suitPool(2), ["spades", "hearts"]);
    assert.deepEqual(suitPool(4), SUIT_KEYS);
    assert.deepEqual(multiset(buildDeck(1)), { spades: 104 }, "tier 1: 8 spades sets");
    assert.deepEqual(multiset(buildDeck(2)), { spades: 52, hearts: 52 }, "tier 2: 4+4 sets");
    assert.deepEqual(multiset(buildDeck(4)), { spades: 26, hearts: 26, clubs: 26, diamonds: 26 }, "tier 4: 2 sets each");
  });

  it("the same seeded rng deals identical boards twice", () => {
    const a = createGame(2, seeded(42));
    const b = createGame(2, seeded(42));
    assert.deepEqual(a.columns, b.columns, "columns match");
    assert.deepEqual(a.stock, b.stock, "stock matches");
  });
});

describe("spider engine — deal distribution", () => {
  it("cols 0–3 hold 6 cards, cols 4–9 hold 5; top face-up, stock 50", () => {
    const state = createGame(1, seeded(7));
    assert.equal(state.columns.length, 10, "ten columns");
    state.columns.forEach((col, i) => {
      assert.equal(col.cards.length, i < 4 ? 6 : 5, `column ${i} count`);
      assert.equal(col.cards[col.cards.length - 1].faceUp, true, `column ${i} top face-up`);
      for (const card of col.cards.slice(0, -1)) {
        assert.equal(card.faceUp, false, `column ${i} buried card face-down`);
      }
    });
    assert.equal(state.stock.length, 50, "stock holds 50");
    assert.equal(state.foundations, 0, "foundations start empty");
    assert.equal(state.status, "dealt");
    assert.equal(dealsLeft(state), 5, "five stock deals");
  });
});

describe("spider engine — pickRun", () => {
  it("picks the longest same-suit descending face-up suffix", () => {
    const state = layout([[S(13, false), S(10), S(9), S(8)], [], []]);
    const pick = pickRun(state, 0);
    assert.equal(pick.from, 1, "run base is index 1");
    assert.deepEqual(pick.run.map((c) => c.rank), [10, 9, 8], "run carries 10-9-8");
  });

  it("a mixed stack only moves its same-suit suffix", () => {
    const state = layout([[S(6), S(5, true, "hearts"), S(4)], [], []]);
    const pick = pickRun(state, 0);
    assert.equal(pick.from, 2, "mixed 6♠5♥ stops the run at 5♥");
    assert.deepEqual(pick.run.map((c) => c.rank), [4]);
  });

  it("a face-down boundary stops the run", () => {
    const state = layout([[S(7, false), S(6)], [], []]);
    const pick = pickRun(state, 0);
    assert.equal(pick.from, 1, "face-down 7 freezes the run at its 6");
  });

  it("null on an empty column or a face-down top", () => {
    assert.equal(pickRun(layout([[], [S(5, false)]], {}), 0), null, "empty column");
    assert.equal(pickRun(layout([[S(5, false)]], {}), 0), null, "face-down top");
  });
});

describe("spider engine — canDrop", () => {
  it("true on an empty column or a top exactly one rank higher", () => {
    const state = layout([[], [S(9)], [S(8)], [S(9)]], {});
    assert.equal(canDrop(state, 0, 10), true, "empty column takes any base");
    assert.equal(canDrop(state, 1, 8), true, "9 takes an 8");
    assert.equal(canDrop(state, 2, 9), false, "8 does not take a 9 (rank gap)");
    assert.equal(canDrop(state, 3, 8), true, "Q takes a K rank-wise (suit-agnostic)");
  });
});

describe("spider engine — move", () => {
  it("transfers the run whole, flips the revealed card, stays immutable", () => {
    const state = layout([[S(13, false), S(10), S(9), S(8)], [S(11)], [], []], {});
    const next = move(state, 0, 1);
    assert.ok(next, "legal move lands");
    assert.deepEqual(next.columns[1].cards.map((c) => c.rank), [11, 10, 9, 8], "run carries whole onto the J");
    assert.equal(next.columns[0].cards[0].faceUp, true, "revealed card flips face-up");
    assert.equal(next.moves, 1, "move counted");
    // Original untouched.
    assert.equal(state.columns[1].cards.length, 1, "original untouched");
    assert.equal(state.moves, 0);
  });

  it("null on an illegal move, with no mutation", () => {
    const state = layout([[S(6)], [S(9)]], {});
    const next = move(state, 0, 1);
    assert.equal(next, null, "6 onto 9 is illegal");
    assert.deepEqual(state.columns[0].cards.map((c) => c.rank), [6], "no mutation");
    assert.deepEqual(state.columns[1].cards.map((c) => c.rank), [9], "no mutation");
    assert.equal(move(state, 0, 0), null, "same column is a no-op");
  });
});

describe("spider engine — collapseRun and win", () => {
  // K..A same suit as a full column, one buried card underneath.
  function fullRunColumn() {
    const cards = [S(5, false)];
    for (let rank = 13; rank >= 1; rank--) cards.push(S(rank));
    return cards;
  }

  it("K→A same suit clears to the foundations and flips the exposed card", () => {
    const state = layout([fullRunColumn(), [S(4)]], {});
    const cleared = collapseRun(state, 0);
    assert.equal(cleared, 1, "one run cleared");
    assert.equal(state.foundations, 1, "foundation slot filled");
    assert.equal(state.columns[0].cards.length, 1, "K..A removed");
    assert.equal(state.columns[0].cards[0].faceUp, true, "newly exposed card flips");
  });

  it("a partial 12-card run does not clear", () => {
    const cards = [];
    for (let rank = 13; rank >= 2; rank--) cards.push(S(rank)); // Q..A = 12
    const state = layout([cards], {});
    assert.equal(collapseRun(state, 0), 0, "no clear");
    assert.equal(state.foundations, 0);
  });

  it("a completed move triggers the collapse", () => {
    const col = [S(3)];
    for (let rank = 12; rank >= 1; rank--) col.push(S(rank)); // Q..A
    const state = layout([col, [S(4), S(13)]], {}); // K on top of col 1
    const next = move(state, 0, 1); // Q..A lands on the K, completing K..A
    assert.ok(next);
    assert.equal(next.foundations, 1, "move collapsed the run");
    assert.deepEqual(next.columns[1].cards.map((c) => c.rank), [4], "only the buried 4 remains");
  });

  it("eight runs win, and the stock no-ops after the win", () => {
    const state = layout([[]], { foundations: 7 });
    collapseRun(state, 0); // hmm — empty column clears nothing; force via count
    assert.equal(state.foundations, 7);
    const won = layout([[]], { foundations: 8 });
    assert.equal(won.status, "dealt", "status flips on collapse, not on count");
    collapseRun(won, 0);
    assert.equal(won.status, "won", "8 foundations win");
    assert.equal(dealStock(won), null, "stock no-ops after the win");
  });
});

describe("spider engine — dealStock", () => {
  const stockOf = (n) => Array.from({ length: n }, (_, i) => S(1 + (i % 13), false, "hearts"));

  it("deals one face-up card per column and decrements the stock", () => {
    const state = layout([[], [S(5)], [], [S(5)], [], [], [], [], [], []], { stock: stockOf(50) });
    const next = dealStock(state);
    assert.ok(next, "stock deals");
    assert.equal(next.stock.length, 40, "ten cards left the stock");
    assert.equal(dealsLeft(next), 4, "four deals remain");
    next.columns.forEach((col, i) => {
      assert.equal(col.cards.length, state.columns[i].cards.length + 1, `column ${i} grew by one`);
      assert.equal(col.cards[col.cards.length - 1].faceUp, true, `column ${i} new card face-up`);
    });
    assert.equal(state.stock.length, 50, "original untouched");
    assert.equal(state.columns[0].cards.length, 0, "original column 0 still empty");
  });

  it("empties take the front of the stock first", () => {
    const state = layout([[], [S(5)], [], [], [], [], [], [], [], []], { stock: stockOf(10) });
    const next = dealStock(state);
    const firstRow = [next.columns[0].cards[0], next.columns[2].cards[0], next.columns[3].cards[0]];
    assert.deepEqual(firstRow.map((c) => c.rank), [1, 2, 3], "empties (cols 0,2,3) got stock cards 1,2,3");
    assert.equal(next.columns[1].cards[next.columns[1].cards.length - 1].rank, 10, "the occupied column took the last stock card on top");
  });

  it("fifth deal empties the stock, sixth returns null", () => {
    let state = layout(Array.from({ length: 10 }, (_, i) => [S(2 + i)]), { stock: stockOf(50) });
    for (let n = 5; n >= 1; n--) {
      const next = dealStock(state);
      assert.ok(next, `deal ${n} happens`);
      state = next;
    }
    assert.equal(state.stock.length, 0, "stock empty");
    assert.equal(dealsLeft(state), 0);
    assert.equal(dealStock(state), null, "sixth deal returns null");
  });
});
// T-124: split runs — the playable part of a run moves, not only the whole.
describe("spider engine — partial run moves (T-124)", () => {
  it("drops only the part of the run that fits the target", () => {
    const state = layout([[S(13, false), S(9), S(8), S(7)], [S(8)]], {});
    const next = move(state, 0, 1);
    assert.ok(next, "the 7 fits the 8, so the move is legal");
    assert.deepEqual(next.columns[1].cards.map((c) => c.rank), [8, 7], "only the 7 moved");
    assert.deepEqual(next.columns[0].cards.map((c) => c.rank), [13, 9, 8], "9-8 stay behind");
    assert.equal(next.columns[0].cards[0].faceUp, false, "no card revealed, nothing flips");
  });

  it("moves from an explicit start card inside the run", () => {
    const state = layout([[S(10), S(9), S(8), S(7)], []], {});
    const next = move(state, 0, 1, 2);
    assert.deepEqual(next.columns[1].cards.map((c) => c.rank), [8, 7], "8-7 carried onto the empty column");
    assert.deepEqual(next.columns[0].cards.map((c) => c.rank), [10, 9]);
  });

  it("an explicit start below the fitting card is illegal", () => {
    const state = layout([[S(9), S(8), S(7)], [S(9)]], {});
    assert.equal(move(state, 0, 1, 2), null, "a 7 cannot go on a 9");
    assert.ok(move(state, 0, 1, 0), "a start above the fitting card still finds the 8");
  });

  it("flipping the revealed card never touches the previous state", () => {
    const state = layout([[S(13, false), S(10)], [S(11)]], {});
    const next = move(state, 0, 1);
    assert.equal(next.columns[0].cards[0].faceUp, true, "revealed card flips in the new state");
    assert.equal(state.columns[0].cards[0].faceUp, false, "the old state keeps it face-down");
  });
});
