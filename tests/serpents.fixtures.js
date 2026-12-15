// Contract fixtures (DR-18): a frozen game shape + expected legalMoves for one
// canonical position, so S-2 (Pass & Play) and S-3 (Save & Resume) never
// re-derive engine internals. Shared by engine, bot and app tests.
//
// Canonical position (index = r * 8 + c, r0 top = blood goal, r7 bottom = bone goal):
//   blood at 19 (r2c3), blood at 35 (r4c3), bone at 44 (r5c4); bone to move.
// Bone at 44 may: advance straight to 36 (r4c4, empty), or capture the blood
// piece at 35 diagonally forward. The diagonal to 37 (r4c5) is empty, and
// diagonals only capture — so no move there.
// Move order is deterministic: pieces by index ascending, then straight,
// diagonal-left, diagonal-right.

// Build the canonical board from sparse placements.
export function canonicalBoard() {
  const board = Array(64).fill(null);
  board[19] = "blood";
  board[35] = "blood";
  board[44] = "bone";
  return board;
}

export function canonicalGame() {
  return { kind: "serp", board: canonicalBoard(), turn: "bone", moveNo: 7 };
}

// Expected legalMoves for the canonical position, in engine order.
export const CANONICAL_MOVES = [
  { from: 44, to: 36, capture: null },
  { from: 44, to: 35, capture: 35 },
];