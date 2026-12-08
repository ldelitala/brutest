import { createGame, createScoreboard, playMove, recordOutcome } from "./tic-tac-toe.js";

const boardEl = document.getElementById("ttt-board");
const statusEl = document.getElementById("status-banner");
const scoreXEl = document.getElementById("score-x");
const scoreOEl = document.getElementById("score-o");
const scoreDrawsEl = document.getElementById("score-draws");
const newRoundBtn = document.getElementById("new-round-btn");
const resetScoresBtn = document.getElementById("reset-scores-btn");

let game = createGame("X");
let scores = createScoreboard();
let startingPlayer = "X";

function render() {
  boardEl.innerHTML = "";
  game.board.forEach((cell, idx) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell";
    button.setAttribute("aria-label", `Cell ${idx + 1}`);
    if (cell === "X") button.classList.add("cell-x");
    if (cell === "O") button.classList.add("cell-o");
    if (game.winningLine && game.winningLine.includes(idx)) button.classList.add("cell-win");
    button.disabled = cell !== null || game.winner !== null || game.draw;
    button.textContent = cell ?? "";
    button.addEventListener("click", () => handleCellClick(idx));
    boardEl.appendChild(button);
  });

  if (game.winner) {
    statusEl.textContent = `Player ${game.winner} wins the round!`;
    statusEl.dataset.tone = "win";
  } else if (game.draw) {
    statusEl.textContent = "Draw round — evenly matched.";
    statusEl.dataset.tone = "draw";
  } else {
    statusEl.textContent = `Player ${game.turn}'s turn`;
    statusEl.dataset.tone = "active";
  }

  scoreXEl.textContent = String(scores.X);
  scoreOEl.textContent = String(scores.O);
  scoreDrawsEl.textContent = String(scores.draws);
}

function handleCellClick(index) {
  if (game.board[index] !== null || game.winner || game.draw) return;
  game = playMove(game, index);
  if (game.winner || game.draw) {
    scores = recordOutcome(scores, game);
  }
  render();
}

newRoundBtn.addEventListener("click", () => {
  startingPlayer = startingPlayer === "X" ? "O" : "X";
  game = createGame(startingPlayer);
  render();
});

resetScoresBtn.addEventListener("click", () => {
  scores = createScoreboard();
  startingPlayer = "X";
  game = createGame("X");
  render();
});

render();
