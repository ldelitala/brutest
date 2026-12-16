// src/svd.js
// Scacchi vs Dama engine (DR-21 S-1): one 8×8 board, two asymmetric sides,
// pure + Node-testable. Conventions mirror serpents.js: index math, exports,
// no DOM.
//
// Board: 64 cells, index = r * 8 + c. r0 = top = Dama home; r7 = bottom =
// chess home. Sides: "chess" | "dama". Dark cells (standard parity, a1 dark)
// are (r + c) odd; the 12 dama discs start on the dark squares of rows 0-2.
//
// Pieces: null or { side, type } — chess types "K"|"Q"|"R"|"B"|"N"|"P",
// dama types "d" (disc) | "D" (crowned Dama).
//
// Chess is PSEUDO-LEGAL (D2): geometry + occupancy only. No attack map, no
// pin/check, no checkmate; the King is won by physical capture. Castling =
// rights { K, Q } + path empty + rook home; pawn promotion is auto-queen;
// no en passant.
//
// Dama: an uncrowned disc steps forward (r+1) on both diagonals; the crowned
// Dama moves all four diagonal directions. Jumps = adjacent enemy + empty
// cell beyond (captures are OPTIONAL for both sides, D3). applyMove returns
// chainMore when the same piece can jump again — the UI locks selection to
// that piece (game.chain) until no jumps remain, then the turn flips.
//
// Win (asymmetric): the chess side wins by capturing EVERY dama disc; the
// dama side wins by capturing the King (classic checkmate never counts). The
// King-absence check fires first, so it beats any simultaneous disc count.
//
// Games carry kind: "svd" (same contract as "serp"): bot dispatch and any
// future save/resume key off it.

export const SIZE = 8;

export function other(side) {
  return side === "chess" ? "dama" : "chess";
}

export function rowOf(i) {
  return Math.floor(i / SIZE);
}

export function colOf(i) {
  return i % SIZE;
}

export function isDark(i) {
  return (rowOf(i) + colOf(i)) % 2 === 1;
}

const onBoard = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const at = (board, r, c) => (onBoard(r, c) ? board[r * SIZE + c] : undefined);

// The classic chess back rank, left to right (a-file first).
const BACK_RANK = ["R", "N", "B", "Q", "K", "B", "N", "R"];

export function createSvdGame(rng = Math.random) {
  const board = Array(SIZE * SIZE).fill(null);
  for (let c = 0; c < SIZE; c++) {
    board[6 * SIZE + c] = { side: "chess", type: "P" };
    board[7 * SIZE + c] = { side: "chess", type: BACK_RANK[c] };
    for (let r = 0; r <= 2; r++) {
      // Dark squares of rows 0-2, where (r+c) is odd.
      const parity = r % 2 === 0 ? 1 : 0;
      for (let cc = parity; cc < SIZE; cc += 2) {
        board[r * SIZE + cc] = { side: "dama", type: "d" };
      }
    }
  }
  const flip = rng() < 0.5 ? "chess" : "dama";
  return { kind: "svd", board, turn: flip, flip, moveNo: 1, castling: { K: true, Q: true }, chain: null };
}

// ---- Chess move generation (pseudo-legal) -------------------------------

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const QUEEN_DIRS = ROOK_DIRS.concat(BISHOP_DIRS);

function stepMoves(board, i, dirs) {
  const r0 = rowOf(i);
  const c0 = colOf(i);
  const moves = [];
  for (const [dr, dc] of dirs) {
    const r = r0 + dr;
    const c = c0 + dc;
    if (!onBoard(r, c)) continue;
    const j = r * SIZE + c;
    const target = board[j];
    if (target === null) moves.push({ from: i, to: j, capture: null });
    else if (target.side !== board[i].side) moves.push({ from: i, to: j, capture: j });
  }
  return moves;
}

function slideMoves(board, i, dirs) {
  const r0 = rowOf(i);
  const c0 = colOf(i);
  const moves = [];
  for (const [dr, dc] of dirs) {
    let r = r0 + dr;
    let c = c0 + dc;
    while (onBoard(r, c)) {
      const j = r * SIZE + c;
      const target = board[j];
      if (target === null) moves.push({ from: i, to: j, capture: null });
      else {
        if (target.side !== board[i].side) moves.push({ from: i, to: j, capture: j });
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return moves;
}

// Chess pawn on "P": forward is toward r0. One step, the fresh two-step from
// row 6, diagonal captures. No en passant (excluded by the Idea).
function chessPawnMoves(board, i) {
  const r0 = rowOf(i);
  const c0 = colOf(i);
  const moves = [];
  const fwd = r0 - 1;
  if (fwd >= 0 && board[fwd * SIZE + c0] === null) {
    moves.push({ from: i, to: fwd * SIZE + c0, capture: null });
    const dbl = r0 - 2;
    if (r0 === 6 && dbl >= 0 && board[dbl * SIZE + c0] === null) {
      moves.push({ from: i, to: dbl * SIZE + c0, capture: null });
    }
  }
  for (const dc of [-1, 1]) {
    const j = at(board, fwd, c0 + dc);
    if (j !== undefined && j !== null && j.side === "dama") moves.push({ from: i, to: fwd * SIZE + c0 + dc, capture: fwd * SIZE + c0 + dc });
  }
  return moves;
}

// Castling for the chess King on its home square: rights + rook home + empty
// path (no through-check test — D2). K wing: king c4->c6, rook c7->c5; Q wing:
// king c4->c2, rook c0->c3? no, rook c0->c3 is wrong: rook lands c3? No —
// standard: rook c0->d? KING-side g1, QUEEN-side c1. Q rook lands c3? no:
// after castling Q-side the rook sits on d1 (c3), king on c1 (c2).
function castleMoves(board, game) {
  const moves = [];
  if (game.turn !== "chess" || game.chain !== null) return moves;
  const i = 7 * SIZE + 4; // r7c4
  const king = board[i];
  if (!king || king.side !== "chess" || king.type !== "K") return moves;
  const rook = (j) => {
    const p = board[j];
    return p !== null && p !== undefined && p.side === "chess" && p.type === "R";
  };
  if (game.castling.K && rook(63) && board[61] === null && board[62] === null) {
    moves.push({ from: i, to: 62, capture: null, castle: "K" });
  }
  if (game.castling.Q && rook(56) && board[57] === null && board[58] === null && board[59] === null) {
    moves.push({ from: i, to: 58, capture: null, castle: "Q" });
  }
  return moves;
}

function chessMoves(board, game, i) {
  const type = board[i].type;
  if (type === "P") return chessPawnMoves(board, i);
  if (type === "N") return stepMoves(board, i, KNIGHT);
  if (type === "K") return stepMoves(board, i, KING_DIRS);
  if (type === "R") return slideMoves(board, i, ROOK_DIRS);
  if (type === "B") return slideMoves(board, i, BISHOP_DIRS);
  return slideMoves(board, i, QUEEN_DIRS); // "Q"
}

// ---- Dama move generation -------------------------------------------------

const DAMA_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const discDirs = (piece) => (piece.type === "D" ? DAMA_DIRS : [[1, -1], [1, 1]]);

function damaSteps(board, i, piece) {
  const moves = [];
  for (const [dr, dc] of discDirs(piece)) {
    const j = at(board, rowOf(i) + dr, colOf(i) + dc);
    if (j !== undefined && j === null) moves.push({ from: i, to: (rowOf(i) + dr) * SIZE + (colOf(i) + dc), capture: null });
  }
  return moves;
}

export function damaJumps(board, i, piece) {
  const moves = [];
  const r0 = rowOf(i);
  const c0 = colOf(i);
  for (const [dr, dc] of discDirs(piece)) {
    const mid = at(board, r0 + dr, c0 + dc);
    const land = at(board, r0 + 2 * dr, c0 + 2 * dc);
    if (
      mid !== undefined && mid !== null && mid.side !== piece.side &&
      land !== undefined && land === null
    ) {
      moves.push({ from: i, to: (r0 + 2 * dr) * SIZE + (c0 + 2 * dc), capture: (r0 + dr) * SIZE + (c0 + dc) });
    }
  }
  return moves;
}

// ---- Public move list -----------------------------------------------------

// Legal moves for game.turn, ordered deterministically: pieces by index
// ascending, then generation order. Mid-chain (game.chain set) the list is
// only the chained piece's jumps.
export function legalMoves(game) {
  const { board, turn } = game;
  if (game.chain !== null) {
    const piece = board[game.chain];
    return piece && piece.side === turn ? damaJumps(board, game.chain, piece) : [];
  }
  const moves = [];
  for (let i = 0; i < board.length; i++) {
    const piece = board[i];
    if (piece === null || piece.side !== turn) continue;
    if (turn === "chess") moves.push(...chessMoves(board, game, i));
    else moves.push(...damaSteps(board, i, piece), ...damaJumps(board, i, piece));
  }
  moves.push(...castleMoves(board, game));
  return moves;
}

// ---- Applying a move --------------------------------------------------------

function winnerFromBoard(board) {
  let king = false;
  let discs = 0;
  for (const p of board) {
    if (p === null) continue;
    if (p.side === "chess" && p.type === "K") king = true;
    if (p.side === "dama") discs += 1;
  }
  // The King rule fires first: it beats any simultaneous disc count.
  if (!king) return "dama";
  if (discs === 0) return "chess";
  return null;
}

export function getStatus(game) {
  const counts = { chess: 0, dama: 0 };
  for (const p of game.board) {
    if (p !== null) counts[p.side] += 1;
  }
  return { winner: winnerFromBoard(game.board), counts };
}

// Applies `move` (validated against legalMoves) by MUTATING game. Returns
// { captured: [indices], promoted, chainMore, winner }. chainMore is true
// while the same piece can jump again: game.chain locks that piece and the
// turn stays; once the chain ends the turn flips. Promotions are automatic
// (D4): a chess pawn reaching row 0 becomes "Q"; a disc reaching row 7
// becomes "D".
export function applyMove(game, move) {
  const legal = legalMoves(game).find(
    (m) => m.from === move.from && m.to === move.to && m.capture === (move.capture ?? null) &&
      (m.castle ?? null) === (move.castle ?? null),
  );
  if (!legal) {
    throw new Error(`Illegal Svd move: ${move.from} -> ${move.to}`);
  }
  const board = game.board;
  const piece = board[move.from];
  const captured = [];
  if (legal.capture !== null) {
    board[legal.capture] = null;
    captured.push(legal.capture);
  }
  board[move.from] = null;
  board[move.to] = piece;

  // Castling: hop the rook inside and burn the wing's rights.
  if (legal.castle === "K") {
    board[61] = board[63];
    board[63] = null;
    game.castling.K = false;
    game.castling.Q = false;
  } else if (legal.castle === "Q") {
    board[59] = board[56];
    board[56] = null;
    game.castling.Q = false;
    game.castling.K = false;
  }

  // Rights die on the king's move or on a home-rook's move (never return).
  if (piece.side === "chess") {
    if (piece.type === "K") {
      game.castling.K = false;
      game.castling.Q = false;
    } else if (piece.type === "R" && move.from === 56) game.castling.Q = false;
    else if (piece.type === "R" && move.from === 63) game.castling.K = false;
  }

  // Auto-promotion.
  const landed = rowOf(move.to);
  let promoted = false;
  if (piece.side === "chess" && piece.type === "P" && landed === 0) {
    piece.type = "Q";
    promoted = true;
  } else if (piece.side === "dama" && piece.type === "d" && landed === SIZE - 1) {
    piece.type = "D";
    promoted = true;
  }

  // Chain jumps: only a dama capture can chain, only while jumps remain and
  // the game is not decided.
  let chainMore = false;
  game.chain = null;
  if (piece.side === "dama" && legal.capture !== null) {
    const winner = winnerFromBoard(board);
    if (winner === null) {
      chainMore = damaJumps(board, move.to, piece).length > 0;
      game.chain = chainMore ? move.to : null;
    }
  }

  if (game.chain === null) game.turn = other(game.turn);
  game.moveNo += 1;

  return { captured, promoted, chainMore, winner: winnerFromBoard(board) };
}

// The pass rule (T-114): a sealed side — the side to move with zero legal
// moves (e.g. a disc pinned on the edge behind enemy pieces) — passes its
// turn instead of stalling the duel. Returns null when the side to move can
// play or the game is already decided; otherwise { passed, dead }: `passed`
// is the side that handed the turn over, `dead` is true when the OTHER side
// is sealed too (neither can move — the duel is stalled, no winner).
export function resolveStuck(game) {
  if (getStatus(game).winner !== null) return null;
  if (legalMoves(game).length > 0) return null;
  const passed = game.turn;
  game.turn = other(game.turn);
  return { passed, dead: legalMoves(game).length === 0 };
}

// UI tap reducer (pure, serp convention): a board tap for the side to move.
// Own piece -> select/deselect; a legal destination -> the move (capture or
// chain jump); any other tap clears the selection. No-op when the game is
// over. The chain lock lives in legalMoves: mid-chain only the chained
// piece's jumps are legal, so taps elsewhere simply clear the selection.
export function tapAction(game, sel, idx) {
  if (getStatus(game).winner !== null) return { sel };
  const piece = game.board[idx];
  if (piece !== null && piece.side === game.turn) {
    return { sel: sel === idx ? null : idx };
  }
  if (sel !== null) {
    const mv = legalMoves(game).find((m) => m.from === sel && m.to === idx);
    if (mv) return { sel: null, move: mv };
  }
  return { sel: null };
}