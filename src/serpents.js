// src/serpents.js
// Serpents engine (DR-18 S-1): Breakthrough-style battle, pure + Node-testable.
// Conventions mirror othello.js: arrays, index math, exported helpers, no DOM.
//
// Board: 64 cells, index = r * 8 + c. r0 = top = BLOOD goal (bone advances
// toward r0); r7 = bottom = BONE goal (blood advances toward r7). Initial
// layout: full back two rows each side (16 pieces per side).
//
// Move rules:
// - Bone forward = r-1; Blood forward = r+1. Columns clamp (no wrap).
// - Advance: one cell straight into an empty cell.
// - Capture: one cell diagonal forward onto an enemy piece (no chains).
// - Game over: any piece on the opponent's goal row, an opponent count of 0,
//   or (documented tie-break) the side to move has no legal move -> loss.
//
// Games carry kind: "serp" — Serpents boards are length 64 like Othello, so
// bot dispatch and save/resume key off `kind`, never board length.

export const SIZE = 8;

export function other(side) {
  return side === "bone" ? "blood" : "bone";
}

function rowOf(idx) {
  return Math.floor(idx / SIZE);
}

function colOf(idx) {
  return idx % SIZE;
}

// The goal row for a side: bone climbs to r0, blood descends to r7.
function goalRowOf(side) {
  return side === "bone" ? 0 : SIZE - 1;
}

export function createSerpentsGame() {
  const board = Array(SIZE * SIZE).fill(null);
  for (let c = 0; c < SIZE; c++) {
    board[c] = "blood";
    board[SIZE + c] = "blood";
    board[6 * SIZE + c] = "bone";
    board[7 * SIZE + c] = "bone";
  }
  return { kind: "serp", board, turn: "bone", moveNo: 1 };
}

// Legal moves for game.turn, ordered deterministically: pieces by index
// ascending, then straight, diagonal-left, diagonal-right. `capture` is the
// captured enemy index (equal to `to` for a diagonal kill), else null.
export function legalMoves(game) {
  const { board, turn } = game;
  const foe = other(turn);
  const fwd = turn === "bone" ? -SIZE : SIZE;
  const moves = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== turn) continue;
    const col = colOf(i);
    const straight = i + fwd;
    if (straight >= 0 && straight < board.length && board[straight] === null) {
      moves.push({ from: i, to: straight, capture: null });
    }
    if (col > 0) {
      const diag = i + fwd - 1;
      if (diag >= 0 && diag < board.length && board[diag] === foe) {
        moves.push({ from: i, to: diag, capture: diag });
      }
    }
    if (col < SIZE - 1) {
      const diag = i + fwd + 1;
      if (diag >= 0 && diag < board.length && board[diag] === foe) {
        moves.push({ from: i, to: diag, capture: diag });
      }
    }
  }
  return moves;
}

// Immutable: returns a new game with the move applied; the original is
// untouched and the turn flips. Throws on an illegal move.
export function applyMove(game, move) {
  const legal = legalMoves(game).some(
    (m) => m.from === move.from && m.to === move.to && m.capture === move.capture,
  );
  if (!legal) {
    throw new Error(
      `Illegal Serpents move: ${move.from} -> ${move.to}${move.capture !== null ? ` (capture ${move.capture})` : ""}`,
    );
  }
  const board = [...game.board];
  const mover = game.board[move.from];
  if (move.capture !== null) board[move.capture] = null; // clear the kill first…
  board[move.from] = null;
  board[move.to] = mover;
  return { kind: "serp", board, turn: other(game.turn), moveNo: game.moveNo + 1 };
}

// Win: any piece on the opponent's goal row, an opponent count of 0, or (tie-
// break) the side to move has no legal move. Otherwise the game is "open".
export function getStatus(game) {
  const counts = { bone: 0, blood: 0 };
  let boneGoal = false;
  let bloodGoal = false;
  for (let i = 0; i < game.board.length; i++) {
    const cell = game.board[i];
    if (cell === "bone") {
      counts.bone += 1;
      if (rowOf(i) === goalRowOf("bone")) boneGoal = true;
    } else if (cell === "blood") {
      counts.blood += 1;
      if (rowOf(i) === goalRowOf("blood")) bloodGoal = true;
    }
  }
  if (boneGoal) return { winner: "bone", reason: "goal", counts };
  if (bloodGoal) return { winner: "blood", reason: "goal", counts };
  if (counts.blood === 0) return { winner: "bone", reason: "eliminated", counts };
  if (counts.bone === 0) return { winner: "blood", reason: "eliminated", counts };
  if (legalMoves(game).length === 0) {
    // Documented tie-break: a locked side loses.
    return { winner: other(game.turn), reason: "eliminated", counts };
  }
  return { winner: null, reason: "open", counts };
}

// UI tap reducer (pure): what a board tap does for `side`'s human player.
// Returns { sel, move? }: select/deselect a piece of the side, apply a legal
// move (advance OR diagonal-forward capture — the target cell need not be
// empty), or clear the selection on any other tap. No-op (selection kept)
// when the game is over or the other side is to move.
export function tapAction(game, sel, idx, side = "bone") {
  if (getStatus(game).winner) return { sel };
  if (game.turn !== side) return { sel };
  if (game.board[idx] === side) return { sel: sel === idx ? null : idx };
  if (sel !== null) {
    const mv = legalMoves(game).find((m) => m.from === sel && m.to === idx);
    if (mv) return { sel: null, move: mv };
  }
  return { sel: null };
}

// History replay helper: steps a game forward to the recorded destination
// cell (first legal match wins). No-op when the destination is unreachable,
// so a mismatched frame never throws mid-replay.
export function replayStep(game, to) {
  const mv = legalMoves(game).find((m) => m.to === to);
  return mv ? applyMove(game, mv) : game;
}

// Fresh starting board for a replay, with the opening side inferred from the
// first recorded destination (rematch flips the opener). Bone's first moves
// land on row 5 (40..47); blood's on row 2 (16..23) — disjoint, so the
// inference is unambiguous. Empty moves default to bone.
export function replayStart(moves) {
  const first = moves[0];
  if (first === undefined || first === null) return createSerpentsGame();
  const boneFirst = legalMoves(createSerpentsGame()).some((m) => m.to === first);
  return { ...createSerpentsGame(), turn: boneFirst ? "bone" : "blood" };
}

// Mid-play shot seed (QA reshoot): a deterministic, hand-picked opening that
// leaves bone to move with a diagonal-forward capture ready (bone at r4c3,
// blood diagonally forward at r3c4), so a screenshot of "#serp?mid" shows the
// selected piece and the highlighted enemy cell at a glance.
const MID_PLAY_SHOT_MOVES = [
  { from: 51, to: 43 }, // bone r6c3 -> r5c3
  { from: 12, to: 20 }, // blood r1c4 -> r2c4
  { from: 43, to: 35 }, // bone r5c3 -> r4c3
  { from: 20, to: 28 }, // blood r2c4 -> r3c4
];

export function seedMidPlay() {
  let game = createSerpentsGame();
  for (const mv of MID_PLAY_SHOT_MOVES) {
    const legal = legalMoves(game).find((m) => m.from === mv.from && m.to === mv.to);
    game = applyMove(game, legal);
  }
  return game;
}

// The seed's own move list as {from,to} pairs (fresh copies). The app seeds
// its save history (serpSnapMoves) from these after "#serp?mid", so a round
// continued from the shot saves replayable moves instead of the previous
// round's stale pairs (T-96).
export function seedMidPlayMoves() {
  return MID_PLAY_SHOT_MOVES.map((m) => ({ from: m.from, to: m.to }));
}