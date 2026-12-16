export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createGame(startingPlayer = "X") {
  if (startingPlayer !== "X" && startingPlayer !== "O") {
    throw new Error(`Invalid starting player: ${startingPlayer}`);
  }
  return {
    board: Array(9).fill(null),
    turn: startingPlayer,
    winner: null,
    winningLine: null,
    draw: false,
    moves: 0,
  };
}

export function getWinner(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return { winner: mark, line };
    }
  }
  return null;
}

export function isDraw(board) {
  return board.every((cell) => cell !== null) && getWinner(board) === null;
}

// True when neither side can ever complete a line: every winning line already
// holds both marks, so no remaining empty cell can produce a tris. The round
// is a draw even though the board is not full (earliest at one empty cell).
export function isDeadlocked(board) {
  return WIN_LINES.every((line) => {
    const marks = line.map((i) => board[i]);
    return marks.includes("X") && marks.includes("O");
  });
}

export function playMove(game, index) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new Error(`Invalid board cell: ${index}`);
  }
  if (game.winner || game.draw) {
    throw new Error("Round is already over");
  }
  if (game.board[index] !== null) {
    throw new Error(`Cell ${index} is already occupied`);
  }

  const nextBoard = [...game.board];
  nextBoard[index] = game.turn;
  const win = getWinner(nextBoard);
  // Draw on a full board, or as soon as no line can still be completed.
  const draw = !win && (isDraw(nextBoard) || isDeadlocked(nextBoard));

  return {
    board: nextBoard,
    turn: win || draw ? game.turn : game.turn === "X" ? "O" : "X",
    winner: win ? win.winner : null,
    winningLine: win ? win.line : null,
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

export const DEFAULT_MUTED = false;

export function createSoundPrefs(muted = DEFAULT_MUTED) {
  return { muted: Boolean(muted) };
}

export function setMuted(prefs, muted) {
  return { ...prefs, muted: Boolean(muted) };
}
