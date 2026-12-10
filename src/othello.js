export const SIZE = 8;

// The 8 compass directions as [rowDelta, colDelta].
export const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

function other(player) {
  return player === "X" ? "O" : "X";
}

function indexOf(row, col) {
  return row * SIZE + col;
}

function inBounds(row, col) {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

export function createGame(startingPlayer = "X") {
  if (startingPlayer !== "X" && startingPlayer !== "O") {
    throw new Error(`Invalid starting player: ${startingPlayer}`);
  }
  const board = Array(SIZE * SIZE).fill(null);
  board[indexOf(3, 3)] = "X";
  board[indexOf(3, 4)] = "O";
  board[indexOf(4, 3)] = "O";
  board[indexOf(4, 4)] = "X";
  return {
    board,
    turn: startingPlayer,
    winner: null,
    draw: false,
    moves: 0,
  };
}

// Returns the indices of discs that placing `player` at (row, col) would flip.
// Empty array means the placement is not legal (occupied, or flanks nothing).
export function flipsFor(board, row, col, player) {
  if (board[indexOf(row, col)] !== null) return [];
  const opponent = other(player);
  const flips = [];

  for (const [dr, dc] of DIRECTIONS) {
    const run = [];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c) && board[indexOf(r, c)] === opponent) {
      run.push(indexOf(r, c));
      r += dr;
      c += dc;
    }
    if (run.length > 0 && inBounds(r, c) && board[indexOf(r, c)] === player) {
      flips.push(...run);
    }
  }
  return flips;
}

export function legalMoves(board, player) {
  const moves = [];
  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      const flips = flipsFor(board, row, col, player);
      if (flips.length > 0) moves.push({ row, col, flips });
    }
  }
  return moves;
}

export function hasAnyMove(board, player) {
  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      if (flipsFor(board, row, col, player).length > 0) return true;
    }
  }
  return false;
}

export function gameOver(game) {
  return !hasAnyMove(game.board, "X") && !hasAnyMove(game.board, "O");
}

export function discCount(board, player) {
  return board.reduce((total, cell) => (cell === player ? total + 1 : total), 0);
}

export function placeDisc(game, row, col) {
  if (
    !Number.isInteger(row) || !Number.isInteger(col) ||
    !inBounds(row, col)
  ) {
    throw new Error(`Invalid board cell: ${row},${col}`);
  }
  if (game.winner || game.draw) {
    throw new Error("Round is already over");
  }
  if (game.board[indexOf(row, col)] !== null) {
    throw new Error(`Cell ${row},${col} is already occupied`);
  }

  const mover = game.turn;
  const flips = flipsFor(game.board, row, col, mover);
  if (flips.length === 0) {
    throw new Error(`Illegal move at ${row},${col}`);
  }

  const board = [...game.board];
  board[indexOf(row, col)] = mover;
  for (const idx of flips) board[idx] = mover;

  const next = {
    board,
    turn: other(mover),
    winner: null,
    draw: false,
    moves: game.moves + 1,
  };

  if (!hasAnyMove(board, next.turn)) {
    // Opponent must pass. If the mover still has a move, the mover goes again.
    next.turn = mover;
  }

  if (gameOver(next)) {
    const x = discCount(board, "X");
    const o = discCount(board, "O");
    if (x > o) next.winner = "X";
    else if (o > x) next.winner = "O";
    else next.draw = true;
  }

  return next;
}

export function createScoreboard() {
  return { X: 0, O: 0, draws: 0 };
}

export function recordOutcome(scoreboard, game) {
  if (game.winner === "X") return { ...scoreboard, X: scoreboard.X + 1 };
  if (game.winner === "O") return { ...scoreboard, O: scoreboard.O + 1 };
  if (game.draw) return { ...scoreboard, draws: scoreboard.draws + 1 };
  return { ...scoreboard };
}
