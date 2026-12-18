// src/spider.js
// Spider Solitaire engine (DR-23): pure + Node-testable, no DOM.
// Conventions mirror othello.js / serpents.js: plain objects, index math,
// exported selectors, immutable state copies.
//
// Rules (classic spider, DR-23 D1/D2/D4):
// - Always 104 cards. Tier = suit pool: 1 deck → spades only (8 sets),
//   2 decks → spades + hearts (4 sets each), 4 decks → all four suits (2
//   sets each). Suits are shuffled among the decks.
// - Deal: 10 columns, first 4 get 6 cards, the rest 5 (54 dealt, 50 stock).
//   Top card of each column face-up, the rest face-down.
// - A run is a descending, contiguous, same-suit, all face-up sequence; it
//   carries together, or splits: any lower part of it may move (T-124). A
//   drop lands on a column whose top card is exactly one
//   rank higher, or on an empty column (suit between group and target does
//   not matter — standard spider).
// - A full K→A same-suit run auto-clears into the foundations; 8 cleared
//   runs win. The stock deals one face-up card per column (empties allowed),
//   10 per press, 5 presses.

export const SUIT_KEYS = ["spades", "hearts", "clubs", "diamonds"];
export const SUIT_GLYPHS = { spades: "♠", hearts: "♥", clubs: "♣", diamonds: "♦" };
export const RANK_LABELS = { 1: "A", 11: "J", 12: "Q", 13: "K" };

export const TIERS = [1, 2, 4];
export const TOTAL_CARDS = 104;
export const COLUMN_COUNT = 10;
export const FOUNDATIONS_TO_WIN = 8;

// Suit pool for a tier: 1 → spades, 2 → spades+hearts, 4 → all four.
export function suitPool(tier) {
  const k = TIERS.includes(tier) ? tier : 1;
  return k === 1 ? ["spades"] : k === 2 ? ["spades", "hearts"] : [...SUIT_KEYS];
}

export function rankLabel(rank) {
  return RANK_LABELS[rank] ?? String(rank);
}

// The 104-card deck for a tier: each suit in the pool repeated
// 104 / (13 * poolSize) = 8 / poolSize times, cards { suit, rank, faceUp }.
export function buildDeck(tier) {
  const pool = suitPool(tier);
  const reps = TOTAL_CARDS / (13 * pool.length); // 8 | 4 | 2
  const deck = [];
  for (const suit of pool) {
    for (let set = 0; set < reps; set++) {
      for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank, faceUp: false });
    }
  }
  return deck;
}

// Fisher–Yates with the injected rng (default Math.random), shuffled in place.
export function shuffle(cards, rng = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// Fresh game: shuffle the tier deck, deal 6/6/6/6/5/5/5/5/5/5, stock holds
// the remaining 50. Deterministic when the same seeded rng is passed twice.
export function createGame(tier, rng = Math.random) {
  const deck = shuffle(buildDeck(tier), rng);
  const columns = [];
  let cursor = 0;
  for (let c = 0; c < COLUMN_COUNT; c++) {
    const count = c < 4 ? 6 : 5;
    const cards = deck.slice(cursor, cursor + count).map((card) => ({ ...card }));
    cursor += count;
    cards[cards.length - 1].faceUp = true;
    columns.push({ cards });
  }
  return {
    tier: TIERS.includes(tier) ? tier : 1,
    columns,
    stock: deck.slice(cursor).map((card) => ({ ...card })),
    foundations: 0,
    status: "dealt",
    moves: 0,
  };
}

// The topmost movable run of a column: longest suffix that is all face-up,
// same suit, descending and contiguous. → { from, run, base } or null (empty
// column, or a face-down top). `from` is the index of the run's base card.
export function pickRun(state, col) {
  const cards = state.columns[col]?.cards ?? [];
  if (cards.length === 0 || !cards[cards.length - 1].faceUp) return null;
  let from = cards.length - 1;
  while (
    from > 0 &&
    cards[from - 1].faceUp &&
    cards[from - 1].suit === cards[from].suit &&
    cards[from - 1].rank === cards[from].rank + 1
  ) {
    from -= 1;
  }
  return { from, run: cards.slice(from), base: cards[from] };
}

// True when a run with base rank `baseRank` may land on `col`: empty column
// or top card exactly one rank higher. Suit-agnostic (standard spider).
export function canDrop(state, col, baseRank) {
  const cards = state.columns[col]?.cards ?? [];
  if (cards.length === 0) return true;
  return cards[cards.length - 1].rank === baseRank + 1;
}

// If the top 13 of a column form K→A same suit, clear them: foundations++,
// flip the newly exposed card, and mark "won" at 8. Mutates `state` in place
// (callers pass their fresh copy). Returns the number of runs cleared.
export function collapseRun(state, col) {
  let cleared = 0;
  const cards = state.columns[col].cards;
  while (cards.length >= 13) {
    const top = cards.slice(-13);
    const suit = top[0].suit;
    const full =
      top.every((c, i) => c.faceUp && c.suit === suit && c.rank === 13 - i);
    if (!full) break;
    cards.length -= 13;
    state.foundations += 1;
    cleared += 1;
    const exposed = cards[cards.length - 1];
    if (exposed && !exposed.faceUp) cards[cards.length - 1] = { ...exposed, faceUp: true };
  }
  if (state.foundations >= FOUNDATIONS_TO_WIN) state.status = "won";
  return cleared;
}

// Immutable move: pick the run on `from`, then drop the longest part of it
// that fits `to` (T-124: runs split like classic spider). `startIndex`
// optionally narrows the carried part to the tapped card and below; it is
// clamped to the run. Onto an empty column the whole (narrowed) part moves;
// onto a card, the part starts at the card one rank lower than the target's
// top. Flips the revealed card (as a copy), then collapses.
// → new state, or null when illegal.
export function move(state, from, to, startIndex) {
  if (state.status === "won") return null;
  const pick = pickRun(state, from);
  if (!pick || from === to || !state.columns[to]) return null;
  const start = Number.isInteger(startIndex) ? Math.max(startIndex, pick.from) : pick.from;
  const source = state.columns[from].cards;
  if (start >= source.length) return null;
  const target = state.columns[to].cards;
  let cut = start;
  if (target.length > 0) {
    const need = target[target.length - 1].rank - 1;
    cut = source.findIndex((card, i) => i >= start && card.rank === need);
    if (cut < 0) return null;
  }
  const columns = state.columns.map((c) => ({ cards: [...c.cards] }));
  const run = columns[from].cards.splice(cut);
  columns[to].cards.push(...run);
  const left = columns[from].cards;
  const exposed = left[left.length - 1];
  if (exposed && !exposed.faceUp) left[left.length - 1] = { ...exposed, faceUp: true };
  const next = { ...state, columns, moves: state.moves + 1 };
  collapseRun(next, to);
  return next;
}

// Deals remaining in the stock (each press deals one card per column).
export function dealsLeft(state) {
  return Math.floor(state.stock.length / COLUMN_COUNT);
}

// Immutable stock deal: one face-up card per column (empty columns first, but
// every column gets one anyway). → new state, or null when the stock is dry.
export function dealStock(state) {
  if (state.status === "won" || state.stock.length < COLUMN_COUNT) return null;
  const columns = state.columns.map((c) => ({ cards: [...c.cards] }));
  // Empty columns take the front of the stock first (first-come), the rest
  // in column order.
  const order = [
    ...columns.map((c, i) => (c.cards.length === 0 ? i : -1)).filter((i) => i >= 0),
    ...columns.map((_, i) => i).filter((i) => columns[i].cards.length > 0),
  ];
  order.forEach((colIndex, cardIndex) => {
    columns[colIndex].cards.push({ ...state.stock[cardIndex], faceUp: true });
  });
  const stock = state.stock.slice(COLUMN_COUNT).map((card) => ({ ...card }));
  const next = { ...state, columns, stock, moves: state.moves + 1 };
  for (let c = 0; c < COLUMN_COUNT; c++) collapseRun(next, c);
  return next;
}