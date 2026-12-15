export const ROWS = 6;
export const COLS = 7;
export const WIN_LENGTH = 4;

function idx(row, col) {
  return row * COLS + col;
}

export function createGame(startingPlayer = "X") {
  if (startingPlayer !== "X" && startingPlayer !== "O") {
    throw new Error(`Invalid starting player: ${startingPlayer}`);
  }
  return {
    board: Array(ROWS * COLS).fill(null),
    turn: startingPlayer,
    winner: null,
    winningCells: [],
    draw: false,
    moves: 0,
  };
}

function lineWins(board, cells) {
  const [first] = cells;
  const mark = board[first];
  if (!mark) return false;
  return cells.every((c) => board[c] === mark);
}

export function getWinner(board) {
  const directions = [
    [0, 1], // horizontal
    [1, 0], // vertical
    [1, 1], // diagonal down-right
    [1, -1], // diagonal down-left
  ];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      for (const [dr, dc] of directions) {
        const cells = [];
        let r = row;
        let c = col;
        for (let k = 0; k < WIN_LENGTH; k++) {
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
          cells.push(idx(r, c));
          r += dr;
          c += dc;
        }
        if (cells.length === WIN_LENGTH && lineWins(board, cells)) {
          return { winner: board[idx(row, col)], cells };
        }
      }
    }
  }
  return null;
}

export function columnHeight(board, col) {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[idx(row, col)] === null) return row;
  }
  return ROWS; // column full
}

// Row of the topmost filled cell in a column — always the last disc that
// landed there, since discs stack bottom-up. -1 when the column is empty.
export function topmostFilledRow(board, col) {
  for (let row = 0; row < ROWS; row++) {
    if (board[idx(row, col)] !== null) return row;
  }
  return -1;
}

export function isDraw(board) {
  return board.every((cell) => cell !== null) && getWinner(board) === null;
}

export function dropDisc(game, col) {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) {
    throw new Error(`Invalid column: ${col}`);
  }
  if (game.winner || game.draw) {
    throw new Error("Round is already over");
  }
  const row = columnHeight(game.board, col);
  if (row >= ROWS) {
    throw new Error(`Column ${col} is full`);
  }

  const nextBoard = [...game.board];
  nextBoard[idx(row, col)] = game.turn;
  const win = getWinner(nextBoard);
  const draw = !win && isDraw(nextBoard);

  return {
    board: nextBoard,
    turn: win || draw ? game.turn : game.turn === "X" ? "O" : "X",
    winner: win ? win.winner : null,
    winningCells: win ? win.cells : [],
    draw,
    moves: game.moves + 1,
  };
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
