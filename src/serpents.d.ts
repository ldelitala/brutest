// Contract: Serpents engine surface shared by S-1 (implementation),
// S-2 (Pass & Play) and S-3 (Save & Resume), plus test fixtures.
// Inert types + declarations only — no runtime code.

export type SerpSide = "bone" | "blood";
export type SerpCell = SerpSide | null;

// 8x8 board, index = r * 8 + c.
// r0 = top rows = BLOOD goal (bone advances toward r0).
// r7 = bottom rows = BONE goal (blood advances toward r7).
// Initial: r0-r1 blood, r6-r7 bone, rest null.
export type SerpBoard = SerpCell[]; // length 64

export type SerpMove = {
  from: number; // index
  to: number; // index
  capture: number | null; // captured enemy index, or null for a plain advance
};

export type SerpGame = {
  // Discriminator. REQUIRED: Serpents boards are length 64 like Othello;
  // bot dispatch and save/resume key off `kind`, never board length.
  kind: "serp";
  board: SerpBoard;
  turn: SerpSide;
  moveNo: number; // 1-based; parity alternates first move on rematch
};

export type SerpStatus = {
  winner: SerpSide | null;
  reason: "goal" | "eliminated" | "open" | null;
  counts: { bone: number; blood: number };
};

export function createSerpentsGame(): SerpGame;

// Legal moves for game.turn. Forward = toward the opponent's goal row.
// Straight target must be empty; diagonal-forward target must be enemy.
// No wrap, no sideways, no backward, no chains.
export function legalMoves(game: SerpGame): SerpMove[];

// Immutable: returns a new game; original untouched. Turn flips.
export function applyMove(game: SerpGame, move: SerpMove): SerpGame;

// Win: any piece on the opponent's goal row, or opponent count 0.
// Also reports "open" while playable, and no-legal-moves as a loss for the side to move.
export function getStatus(game: SerpGame): SerpStatus;

// UI tap reducer (pure): what a board tap does for `side`'s human player.
// { sel, move? } — select/deselect, apply a legal move (advance or capture;
// the target cell may hold an enemy), or clear. No-op when over or off-turn.
export function tapAction(game: SerpGame, sel: number | null, idx: number, side?: SerpSide): { sel: number | null; move?: SerpMove };

// History replay: step a game to a recorded destination (no-op if unreachable),
// and the fresh starting board for a replay with the opening side inferred
// from the first recorded move (rematch flips the opener).
export function replayStep(game: SerpGame, to: number): SerpGame;
export function replayStart(moves: number[]): SerpGame;

// Mid-play shot seed (QA reshoot): deterministic opening, bone to move, with
// a diagonal-forward capture ready. Used by the "#serp?mid" deep link.
export function seedMidPlay(): SerpGame;

// Bot tiers (src/bot.js). Routed when game.kind === "serp".
export type SerpTier = "easy" | "medium" | "hard";
export function serpBotMove(game: SerpGame, tier?: SerpTier): SerpMove | null;