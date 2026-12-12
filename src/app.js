import { createGame, createScoreboard, playMove, recordOutcome } from "./tic-tac-toe.js";
import {
  createGame as createCf4Game,
  createScoreboard as createCf4Scoreboard,
  dropDisc,
  recordOutcome as recordCf4Outcome,
  ROWS as CF4_ROWS,
  COLS as CF4_COLS,
} from "./connect-four.js";
import { createStreak, recordResult } from "./streak.js";
import { botMove } from "./bot.js";
import { runDemo } from "./demo.js";
import { getDifficulty, setDifficulty } from "./difficulty.js";
import { createHistory, recordMatch, clearHistory, serializeHistory, parseHistory } from "./history.js";
import { createNav, go, isActive } from "./nav.js";
import { play, setMuted, isMuted } from "./sound.js";
import { createHighScores, recordOutcome as recordHighOutcome, bestScore, leadingPlayer, hasPlayed } from "./highscore.js";
import {
  createGame as createOthelloGame,
  createScoreboard as createOthelloScoreboard,
  discCount,
  legalMoves,
  placeDisc,
  recordOutcome as recordOthelloOutcome,
} from "./othello.js";

// ---------- Tic-Tac-Toe ----------

const gameTtt = document.getElementById("game-ttt");
const gameCf4 = document.getElementById("game-cf4");
const gameOth = document.getElementById("game-oth");
const homePageEl = document.getElementById("home-page");
const tileTtt = document.getElementById("tile-ttt");
const tileCf4 = document.getElementById("tile-cf4");
const tileOth = document.getElementById("tile-oth");
const tttHomeBtn = document.getElementById("ttt-home-btn");
const cf4HomeBtn = document.getElementById("cf4-home-btn");
const othHomeBtn = document.getElementById("oth-home-btn");
const historyPageEl = document.getElementById("history-page");

// ---- Hub + pages navigation ----
// Each view is one page: home, one page per game, history. Adding a future
// game = one nav entry + one page + one tile; no shell rework.
const navViews = [
  { id: "home", type: "home" },
  { id: "ttt", type: "game" },
  { id: "cf4", type: "game" },
  { id: "oth", type: "game" },
  { id: "history", type: "history" },
];
let nav = createNav(navViews);

const viewEls = {
  home: homePageEl,
  ttt: gameTtt,
  cf4: gameCf4,
  oth: gameOth,
  history: historyPageEl,
};

function show(view) {
  nav = go(nav, view);
  for (const [id, el] of Object.entries(viewEls)) {
    el.hidden = !isActive(nav, id);
  }
  if (isActive(nav, "history")) renderHistory();
  if (isActive(nav, "home")) renderHighScores();
}

// ---- Menu sounds on navigation ----
// Controls play the short menu creak. Opening a game uses the much longer
// "enter" creak so stepping into a game feels like entering a place. Page
// transitions (Home, History) use the soft "nav" air shift instead, so moving
// between pages never sounds like a button press.
function playMenu() {
  play("menu");
}
function playNav() {
  play("nav");
}
// ---- High-score table (local session) ----
const highscoreBody = document.getElementById("highscore-body");
let highScores = createHighScores();
const HIGHSCORE_GAMES = [
  { key: "ttt", label: "Tic-Tac-Toe" },
  { key: "cf4", label: "Connect Four" },
  { key: "oth", label: "Othello" },
];

function renderHighScores() {
  if (!highscoreBody) return;
  highscoreBody.innerHTML = "";
  let any = false;
  for (const { key, label } of HIGHSCORE_GAMES) {
    const best = bestScore(highScores, key);
    const leader = leadingPlayer(highScores, key);
    const tr = document.createElement("tr");
    if (!hasPlayed(highScores, key)) {
      tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-empty" colspan="2">—</td>`;
    } else {
      any = true;
      if (best > 0) {
        tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-best">${best}</td><td class="hs-leader">${leader ? `Player ${leader}` : "tied"}</td>`;
      } else {
        // Draw-only session: no winner to crown, but rounds were recorded.
        const draws = highScores[key].draws;
        tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-best">${draws} draw${draws === 1 ? "" : "s"}</td><td class="hs-leader">drawn</td>`;
      }
    }
    highscoreBody.appendChild(tr);
  }
  if (!any) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="hs-empty" colspan="3">No scores yet — finish a round to top the board.</td>`;
    highscoreBody.appendChild(tr);
  }
}

function recordHighScore(game, result) {
  highScores = recordHighOutcome(highScores, game, result);
  renderHighScores();
}

tileTtt.addEventListener("click", () => { play("enter"); show("ttt"); });
tileCf4.addEventListener("click", () => { play("enter"); show("cf4"); });
tileOth.addEventListener("click", () => { play("enter"); show("oth"); });
tttHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
cf4HomeBtn.addEventListener("click", () => { playNav(); show("home"); });
othHomeBtn.addEventListener("click", () => { playNav(); show("home"); });

// ---- Tic-Tac-Toe ----
const boardEl = document.getElementById("ttt-board");
const statusEl = document.getElementById("status-banner");
const scoreXEl = document.getElementById("score-x");
const scoreOEl = document.getElementById("score-o");
const scoreDrawsEl = document.getElementById("score-draws");
const newRoundBtn = document.getElementById("new-round-btn");
const resetScoresBtn = document.getElementById("reset-scores-btn");
const muteToggleEl = document.getElementById("mute-toggle");
const streakXEl = document.getElementById("streak-x");
const streakOEl = document.getElementById("streak-o");
const botToggleEl = document.getElementById("bot-toggle");
const tttDifficultyEl = document.getElementById("ttt-difficulty");
const tttDiffBtns = document.querySelectorAll("#ttt-difficulty .diff-btn");
const TIER_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" };
let tttTier = getDifficulty("ttt");

let game = createGame("X");
let scores = createScoreboard();
let streaks = createStreak();
let startingPlayer = "X";
let botMode = false;
let botThinking = false;
let tttBotTimer = null;
let tttMoves = [];
let history = createHistory();
let matchSeq = 0;
let replayTimer = null;
// Non-null while a bot-vs-bot demo runs: board and controls are disabled.
let demoState = null; // { key, snapshot, signal }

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
    button.disabled = cell !== null || game.winner !== null || game.draw || botThinking || demoState !== null;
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

  streakXEl.hidden = streaks.X < 2;
  streakOEl.hidden = streaks.O < 2;
  if (streaks.X >= 2) streakXEl.textContent = `Streak x${streaks.X}`;
  if (streaks.O >= 2) streakOEl.textContent = `Streak x${streaks.O}`;

  document.querySelectorAll(".score-card.winner").forEach((card) => card.classList.remove("winner"));
  const winnerCard =
    game.winner === "X" ? scoreXEl : game.winner === "O" ? scoreOEl : game.draw ? scoreDrawsEl : null;
  if (winnerCard) winnerCard.closest(".score-card").classList.add("winner");

  tttDifficultyEl.hidden = !botMode;
}

let coinTimer = null;

// Flips a coin to pick which player starts the round, then calls onResult(winner).
function flipCoin(onResult) {
  const overlay = document.getElementById("coin-overlay");
  const coin = document.getElementById("coin");
  const face = document.getElementById("coin-face");
  const label = document.getElementById("coin-label");
  const winner = Math.random() < 0.5 ? "X" : "O";
  const duration = 1100 + Math.floor(Math.random() * 500);

  if (coinTimer) {
    clearTimeout(coinTimer);
    coinTimer = null;
  }
  face.classList.remove("face-x", "face-o");
  coin.classList.remove("land-x", "land-o", "coin-land");
  face.textContent = "?";
  label.textContent = "Picking who starts…";
  overlay.hidden = false;
  coin.style.animation = "none";
  void coin.offsetWidth; // restart the tumble
  coin.style.animation = `coin-tumble ${duration}ms linear`;

  coinTimer = setTimeout(() => {
    coinTimer = null;
    coin.style.animation = "";
    face.textContent = winner;
    label.textContent = `Player ${winner} starts!`;
    coin.classList.add("coin-land");
    coin.classList.add(winner === "X" ? "land-x" : "land-o");
    setTimeout(() => {
      overlay.hidden = true;
      onResult(winner);
    }, 420);
  }, duration);
}

function settleTtt(moveGame) {
  if (moveGame.winner) play("win");
  else if (moveGame.draw) play("draw");
  else play("move");
  if (moveGame.winner || moveGame.draw) {
    scores = recordOutcome(scores, moveGame);
    streaks = recordResult(streaks, moveGame);
    recordHighScore("ttt", moveGame.winner ?? "draw");
    recordTttMatch();
  }
}

function tttBotTurn() {
  if (!botMode || game.winner || game.draw || game.turn !== "O" || botThinking) return;
  botThinking = true;
  render();
  const tier = tttTier;
  // Hard thinks ~800-1600ms; Easy/Medium keep the existing random 900-2500ms pace.
  const delay =
    tier === "hard" ? 800 + Math.floor(Math.random() * 800) : 900 + Math.floor(Math.random() * 1600);
  tttBotTimer = setTimeout(() => {
    tttBotTimer = null;
    const botIdx = botMove(game, tier);
    botThinking = false;
    if (botIdx !== null) {
      game = playMove(game, botIdx);
      tttMoves.push(botIdx);
      settleTtt(game);
    }
    render();
  }, delay);
}

function handleCellClick(index) {
  if (demoState) return; // board is disabled while a demo runs
  if (game.board[index] !== null || game.winner || game.draw) return;
  if (botMode && game.turn !== "X") return; // human is X; bot owns O
  game = playMove(game, index);
  tttMoves.push(index);
  settleTtt(game);
  tttBotTurn();
  render();
}

function addMatch(match) {
  history = recordMatch(history, match);
  persistHistory();
  renderHistory();
}

function recordTttMatch() {
  const result = game.winner ?? (game.draw ? "draw" : null);
  if (!result) return;
  matchSeq += 1;
  addMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "tic-tac-toe",
    result,
    moves: [...tttMoves],
    mode: botMode ? TIER_LABEL[tttTier] : "Human vs Human",
  });
}

function startTttRound() {
  play("menu");
  flipCoin((winner) => {
    startingPlayer = winner;
    game = createGame(winner);
    tttMoves = [];
    render();
    tttBotTurn();
    render();
  });
}

newRoundBtn.addEventListener("click", startTttRound);

resetScoresBtn.addEventListener("click", () => {
  scores = createScoreboard();
  streaks = createStreak();
  startTttRound();
});

muteToggleEl.addEventListener("click", () => {
  const muted = !isMuted();
  setMuted(muted);
  muteToggleEl.setAttribute("aria-pressed", String(muted));
  muteToggleEl.textContent = muted ? "Sound: Off" : "Sound: On";
  if (!muted) play("menu"); // confirmation blip when sound comes back on
});

// ---- Initial mute state from persisted storage ----
const initiallyMuted = isMuted();
muteToggleEl.setAttribute("aria-pressed", String(initiallyMuted));
muteToggleEl.textContent = initiallyMuted ? "Sound: Off" : "Sound: On";

botToggleEl.addEventListener("click", () => {
  play("menu");
  botMode = !botMode;
  botToggleEl.setAttribute("aria-pressed", String(botMode));
  botToggleEl.textContent = botMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (botMode && game.winner === null && !game.draw && game.turn === "O") {
    // Bot opens the round as O.
    tttBotTurn();
  }
  render();
});

function selectTttTier(tier) {
  tttTier = tier;
  setDifficulty("ttt", tier);
  for (const btn of tttDiffBtns) {
    btn.setAttribute("aria-pressed", String(btn.dataset.tier === tier));
  }
}

for (const btn of tttDiffBtns) {
  btn.addEventListener("click", () => {
    play("menu");
    selectTttTier(btn.dataset.tier);
  });
}

selectTttTier(tttTier);

// ---------- Othello ----------

const othBoardEl = document.getElementById("oth-board");
const othStatusEl = document.getElementById("oth-status-banner");
const othCountEl = document.getElementById("oth-disc-count");
const othScoreXEl = document.getElementById("oth-score-x");
const othScoreOEl = document.getElementById("oth-score-o");
const othScoreDrawsEl = document.getElementById("oth-score-draws");
const othStreakXEl = document.getElementById("oth-streak-x");
const othStreakOEl = document.getElementById("oth-streak-o");
const othNewRoundBtn = document.getElementById("oth-new-round-btn");
const othResetScoresBtn = document.getElementById("oth-reset-scores-btn");
const othBotToggleEl = document.getElementById("oth-bot-toggle");
const othDifficultyEl = document.getElementById("oth-difficulty");
const othDiffBtns = document.querySelectorAll("#oth-difficulty .diff-btn");

let othGame = createOthelloGame("X");
let othScores = createOthelloScoreboard();
let othStreaks = createStreak();
let othStartingPlayer = "X";
let othPrevBoard = null; // board before the last move, used to animate flips
let othNote = ""; // e.g. "O has no legal move — X plays again."
let othTier = getDifficulty("oth");
let othBotMode = false;
let othBotThinking = false;
let othBotTimer = null;

function othRender() {
  const over = othGame.winner !== null || othGame.draw;
  const hints = new Set(
    over ? [] : legalMoves(othGame.board, othGame.turn).map((m) => m.row * 8 + m.col),
  );

  othBoardEl.innerHTML = "";
  othGame.board.forEach((cell, idx) => {
    const row = Math.floor(idx / 8);
    const col = idx % 8;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell cell-oth";
    button.setAttribute("role", "gridcell");
    button.setAttribute("aria-label", `Cell ${row},${col}`);
    if (cell === "X") button.classList.add("cell-x");
    if (cell === "O") button.classList.add("cell-o");
    if (cell !== null && othPrevBoard && othPrevBoard[idx] !== null && othPrevBoard[idx] !== cell) {
      button.classList.add("cell-flipped");
    }
    if (cell === null && hints.has(idx)) button.classList.add("cell-hint");
    button.disabled = cell !== null || over || othBotThinking || demoState !== null;
    button.addEventListener("click", () => handleOthClick(row, col));
    othBoardEl.appendChild(button);
  });

  const x = discCount(othGame.board, "X");
  const o = discCount(othGame.board, "O");
  othCountEl.textContent = `X ${x} · O ${o}`;

  if (othGame.winner) {
    othStatusEl.textContent = `Player ${othGame.winner} wins ${Math.max(x, o)}–${Math.min(x, o)}!`;
    othStatusEl.dataset.tone = "win";
  } else if (othGame.draw) {
    othStatusEl.textContent = `Draw round — ${x} discs each.`;
    othStatusEl.dataset.tone = "draw";
  } else {
    othStatusEl.textContent = othNote || `Player ${othGame.turn}'s turn`;
    othStatusEl.dataset.tone = "active";
  }

  othScoreXEl.textContent = String(othScores.X);
  othScoreOEl.textContent = String(othScores.O);
  othScoreDrawsEl.textContent = String(othScores.draws);

  othStreakXEl.hidden = othStreaks.X < 2;
  othStreakOEl.hidden = othStreaks.O < 2;
  if (othStreaks.X >= 2) othStreakXEl.textContent = `Streak x${othStreaks.X}`;
  if (othStreaks.O >= 2) othStreakOEl.textContent = `Streak x${othStreaks.O}`;

  document.querySelectorAll("#game-oth .score-card.winner").forEach((card) => card.classList.remove("winner"));
  const winnerCard =
    othGame.winner === "X"
      ? othScoreXEl
      : othGame.winner === "O"
        ? othScoreOEl
        : othGame.draw
          ? othScoreDrawsEl
          : null;
  if (winnerCard) winnerCard.closest(".score-card").classList.add("winner");

  othDifficultyEl.hidden = !othBotMode;
}

// Apply a legal Othello move and run the shared bookkeeping (scores, streaks,
// high scores, sounds, pass note).
function othPlay(row, col) {
  const mover = othGame.turn;
  const next = placeDisc(othGame, row, col);
  othPrevBoard = othGame.board;
  othGame = next;
  othNote = "";

  if (othGame.winner || othGame.draw) {
    othScores = recordOthelloOutcome(othScores, othGame);
    othStreaks = recordResult(othStreaks, othGame);
    recordHighScore("oth", othGame.winner ?? "draw");
    if (othGame.winner) play("win");
    else play("draw");
  } else {
    play("move");
  }
  if (!(othGame.winner || othGame.draw) && othGame.turn === mover) {
    const skipped = mover === "X" ? "O" : "X";
    othNote = `Player ${skipped} has no legal move — Player ${mover} plays again.`;
  }
}

function handleOthClick(row, col) {
  if (demoState) return; // board is disabled while a demo runs
  if (othBotMode && othGame.turn !== "X") return; // human is X; bot owns O
  try {
    othPlay(row, col);
  } catch {
    return; // illegal placement: ignore the click
  }
  othBotTurn();
  othRender();
}

function othBotTurn() {
  if (!othBotMode || othGame.winner || othGame.draw || othGame.turn !== "O" || othBotThinking) return;
  othBotThinking = true;
  othRender();
  const tier = othTier;
  // Hard thinks ~800-1600ms; Easy/Medium keep the existing random 900-2500ms pace.
  const delay =
    tier === "hard" ? 800 + Math.floor(Math.random() * 800) : 900 + Math.floor(Math.random() * 1600);
  othBotTimer = setTimeout(() => {
    othBotTimer = null;
    const botIdx = botMove(othGame, tier);
    othBotThinking = false;
    if (botIdx !== null) {
      othPlay(Math.floor(botIdx / 8), botIdx % 8);
    }
    othRender();
    // Human (X) passed: turn stays O, so the bot must keep playing.
    if (!(othGame.winner || othGame.draw) && othGame.turn === "O") {
      othBotTurn();
    }
  }, delay);
}

othNewRoundBtn.addEventListener("click", () => {
  play("menu");
  othStartingPlayer = othStartingPlayer === "X" ? "O" : "X";
  othGame = createOthelloGame(othStartingPlayer);
  othPrevBoard = null;
  othNote = "";
  othRender();
  othBotTurn();
  othRender();
});

othResetScoresBtn.addEventListener("click", () => {
  play("menu");
  othScores = createOthelloScoreboard();
  othStreaks = createStreak();
  othStartingPlayer = "X";
  othGame = createOthelloGame("X");
  othPrevBoard = null;
  othNote = "";
  othRender();
  othBotTurn();
  othRender();
});

othBotToggleEl.addEventListener("click", () => {
  play("menu");
  othBotMode = !othBotMode;
  othBotToggleEl.setAttribute("aria-pressed", String(othBotMode));
  othBotToggleEl.textContent = othBotMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (othBotMode && othGame.winner === null && !othGame.draw && othGame.turn === "O") {
    // Bot opens the round as O.
    othBotTurn();
  }
  othRender();
});

function selectOthTier(tier) {
  othTier = tier;
  setDifficulty("oth", tier);
  for (const btn of othDiffBtns) {
    btn.setAttribute("aria-pressed", String(btn.dataset.tier === tier));
  }
}

for (const btn of othDiffBtns) {
  btn.addEventListener("click", () => {
    play("menu");
    selectOthTier(btn.dataset.tier);
  });
}

selectOthTier(othTier);

show("home");
render();

// ---- Connect Four ----
const cf4BoardEl = document.getElementById("cf4-board");
const cf4StatusEl = document.getElementById("cf4-status");
const cf4ScoreXEl = document.getElementById("cf4-score-x");
const cf4ScoreOEl = document.getElementById("cf4-score-o");
const cf4ScoreDrawsEl = document.getElementById("cf4-score-draws");
const cf4NewRoundBtn = document.getElementById("cf4-new-round-btn");
const cf4ResetScoresBtn = document.getElementById("cf4-reset-scores-btn");
const cf4StreakXEl = document.getElementById("cf4-streak-x");
const cf4StreakOEl = document.getElementById("cf4-streak-o");
const cf4BotToggleEl = document.getElementById("cf4-bot-toggle");
const cf4DifficultyEl = document.getElementById("cf4-difficulty");
const cf4DiffBtns = document.querySelectorAll("#cf4-difficulty .diff-btn");
let cf4Tier = getDifficulty("cf4");

let cf4Game = createCf4Game("X");
let cf4Scores = createCf4Scoreboard();
let cf4Streaks = createStreak();
let cf4StartingPlayer = "X";
let cf4BotMode = false;
let cf4BotTimer = null;
let cf4Moves = [];

function cellIndex(row, col) {
  return row * CF4_COLS + col;
}

function renderCf4() {
  cf4BoardEl.innerHTML = "";
  for (let row = 0; row < CF4_ROWS; row++) {
    for (let col = 0; col < CF4_COLS; col++) {
      const i = cellIndex(row, col);
      const cell = cf4Game.board[i];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cell";
      button.setAttribute("data-col", String(col));
      button.setAttribute("aria-label", `Column ${col + 1}, Row ${row + 1}`);
      if (cell === "X") button.classList.add("cell-x");
      if (cell === "O") button.classList.add("cell-o");
      if (cf4Game.winningCells.includes(i)) button.classList.add("cell-win");
      button.disabled = cf4Game.winner !== null || cf4Game.draw || botThinking || demoState !== null;
      button.textContent = cell ?? "";
      button.addEventListener("click", () => handleCf4Drop(col));
      cf4BoardEl.appendChild(button);
    }
  }

  if (cf4Game.winner) {
    cf4StatusEl.textContent = `Player ${cf4Game.winner} connects four!`;
    cf4StatusEl.dataset.tone = "win";
  } else if (cf4Game.draw) {
    cf4StatusEl.textContent = "Draw — board full, no winner.";
    cf4StatusEl.dataset.tone = "draw";
  } else {
    cf4StatusEl.textContent = `Player ${cf4Game.turn}'s turn`;
    cf4StatusEl.dataset.tone = "active";
  }

  cf4ScoreXEl.textContent = String(cf4Scores.X);
  cf4ScoreOEl.textContent = String(cf4Scores.O);
  cf4ScoreDrawsEl.textContent = String(cf4Scores.draws);

  cf4StreakXEl.hidden = cf4Streaks.X < 2;
  cf4StreakOEl.hidden = cf4Streaks.O < 2;
  if (cf4Streaks.X >= 2) cf4StreakXEl.textContent = `Streak x${cf4Streaks.X}`;
  if (cf4Streaks.O >= 2) cf4StreakOEl.textContent = `Streak x${cf4Streaks.O}`;

  document.querySelectorAll("#game-cf4 .score-card.winner").forEach((card) => card.classList.remove("winner"));
  const winnerCard =
    cf4Game.winner === "X"
      ? cf4ScoreXEl
      : cf4Game.winner === "O"
        ? cf4ScoreOEl
        : cf4Game.draw
          ? cf4ScoreDrawsEl
          : null;
  if (winnerCard) winnerCard.closest(".score-card").classList.add("winner");

  cf4DifficultyEl.hidden = !cf4BotMode;
}

function settleCf4(moveGame) {
  if (moveGame.winner) play("win");
  else if (moveGame.draw) play("draw");
  else play("move");
  if (moveGame.winner || moveGame.draw) {
    cf4Scores = recordCf4Outcome(cf4Scores, moveGame);
    cf4Streaks = recordResult(cf4Streaks, moveGame);
    recordHighScore("cf4", moveGame.winner ?? "draw");
    recordCf4Match();
  }
}

function cf4BotTurn() {
  if (!cf4BotMode || cf4Game.winner || cf4Game.draw || cf4Game.turn !== "O" || botThinking) return;
  botThinking = true;
  renderCf4();
  const tier = cf4Tier;
  // Hard thinks ~800-1600ms; Easy/Medium keep the existing random 900-2500ms pace.
  const delay =
    tier === "hard" ? 800 + Math.floor(Math.random() * 800) : 900 + Math.floor(Math.random() * 1600);
  cf4BotTimer = setTimeout(() => {
    cf4BotTimer = null;
    const botCol = botMove(cf4Game, tier);
    botThinking = false;
    if (botCol !== null) {
      cf4Game = dropDisc(cf4Game, botCol);
      cf4Moves.push(botCol);
      settleCf4(cf4Game);
    }
    renderCf4();
  }, delay);
}

function handleCf4Drop(col) {
  if (demoState) return; // board is disabled while a demo runs
  if (cf4Game.winner || cf4Game.draw) return;
  if (cf4BotMode && cf4Game.turn !== "X") return; // human is X; bot owns O
  cf4Game = dropDisc(cf4Game, col);
  cf4Moves.push(col);
  settleCf4(cf4Game);
  cf4BotTurn();
  renderCf4();
}

function recordCf4Match() {
  const result = cf4Game.winner ?? (cf4Game.draw ? "draw" : null);
  if (!result) return;
  matchSeq += 1;
  addMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "connect-four",
    result,
    moves: [...cf4Moves],
    mode: cf4BotMode ? TIER_LABEL[cf4Tier] : "Human vs Human",
  });
}

function startCf4Round() {
  play("menu");
  flipCoin((winner) => {
    cf4StartingPlayer = winner;
    cf4Game = createCf4Game(winner);
    cf4Moves = [];
    renderCf4();
    cf4BotTurn();
    renderCf4();
  });
}

cf4NewRoundBtn.addEventListener("click", startCf4Round);

cf4ResetScoresBtn.addEventListener("click", () => {
  cf4Scores = createCf4Scoreboard();
  cf4Streaks = createStreak();
  startCf4Round();
});

cf4BotToggleEl.addEventListener("click", () => {
  play("menu");
  cf4BotMode = !cf4BotMode;
  cf4BotToggleEl.setAttribute("aria-pressed", String(cf4BotMode));
  cf4BotToggleEl.textContent = cf4BotMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (cf4BotMode && cf4Game.winner === null && !cf4Game.draw && cf4Game.turn === "O") {
    // Bot opens the round as O.
    cf4BotTurn();
  }
  renderCf4();
});

function selectCf4Tier(tier) {
  cf4Tier = tier;
  setDifficulty("cf4", tier);
  for (const btn of cf4DiffBtns) {
    btn.setAttribute("aria-pressed", String(btn.dataset.tier === tier));
  }
}

for (const btn of cf4DiffBtns) {
  btn.addEventListener("click", () => {
    play("menu");
    selectCf4Tier(btn.dataset.tier);
  });
}

selectCf4Tier(cf4Tier);

renderCf4();

// ---- Demo mode (DR-8): watch two bots battle ----
// Runs the shared runner on a detached instance, renders each step onto the
// live board, then restores the player's snapshot. Read-only: never records.

const DEMO_GAMES = {
  ttt: {
    snapshot: () => ({ game }),
    step: (next) => {
      game = next;
      demoSound(next);
      render();
    },
    restore: (snap) => {
      game = snap.game;
    },
    render: () => render(),
    resumeBot: () => tttBotTurn(),
  },
  cf4: {
    snapshot: () => ({ game: cf4Game }),
    step: (next) => {
      cf4Game = next;
      demoSound(next);
      renderCf4();
    },
    restore: (snap) => {
      cf4Game = snap.game;
    },
    render: () => renderCf4(),
    resumeBot: () => cf4BotTurn(),
  },
  oth: {
    snapshot: () => ({ game: othGame, prevBoard: othPrevBoard, note: othNote }),
    step: (next, prev) => {
      othPrevBoard = prev.board;
      othGame = next;
      demoSound(next);
      if (!(next.winner || next.draw) && next.turn === prev.turn) {
        const mover = next.turn;
        const skipped = mover === "X" ? "O" : "X";
        othNote = `Player ${skipped} has no legal move — Player ${mover} plays again.`;
      } else {
        othNote = "";
      }
      othRender();
    },
    restore: (snap) => {
      othGame = snap.game;
      othPrevBoard = snap.prevBoard;
      othNote = snap.note;
    },
    render: () => othRender(),
    resumeBot: () => othBotTurn(),
  },
};

// Move/win/draw feedback while a demo plays (read-only: no recording).
function demoSound(game) {
  if (game.winner) play("win");
  else if (game.draw) play("draw");
  else play("move");
}

function demoEls(key) {
  return {
    btn: document.getElementById(`${key}-demo-btn`),
    xSel: document.getElementById(`${key}-demo-x`),
    oSel: document.getElementById(`${key}-demo-o`),
    status: document.getElementById(`${key}-demo-status`),
    stop: document.getElementById(`${key}-demo-stop`),
    section: document.getElementById(`game-${key}`),
  };
}

function setDemoUi(key, running) {
  const els = demoEls(key);
  els.status.hidden = !running;
  els.stop.hidden = !running;
  els.btn.disabled = running;
  els.xSel.disabled = running;
  els.oSel.disabled = running;
  for (const btn of els.section.querySelectorAll("button")) {
    if (btn === els.stop || btn === els.btn) continue;
    btn.disabled = running;
  }
  if (running) play("menu");
}

// Cancels a pending bot move for the demoed game so it cannot mutate the live
// round mid-demo; the round resumes with a fresh bot turn after the demo.
function clearPendingBotMove(key) {
  if (key === "ttt" && tttBotTimer) {
    clearTimeout(tttBotTimer);
    tttBotTimer = null;
    botThinking = false;
  }
  if (key === "cf4" && cf4BotTimer) {
    clearTimeout(cf4BotTimer);
    cf4BotTimer = null;
    botThinking = false;
  }
  if (key === "oth" && othBotTimer) {
    clearTimeout(othBotTimer);
    othBotTimer = null;
    othBotThinking = false;
  }
}

async function startDemo(key) {
  if (demoState) return; // one demo at a time
  // A history replay mutates the live game var; cancel it so it cannot
  // corrupt the demo's board.
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  const els = demoEls(key);
  const tierX = els.xSel.value;
  const tierO = els.oSel.value;
  clearPendingBotMove(key);
  const snapshot = DEMO_GAMES[key].snapshot();
  const signal = { aborted: false };
  demoState = { key, snapshot, signal };
  setDemoUi(key, true);
  await runDemo(key, tierX, tierO, {
    delay: 700,
    signal,
    onStep: (next, prev) => DEMO_GAMES[key].step(next, prev),
  });
  // Restore only if this is still the active demo (Stop or completion).
  if (demoState && demoState.key === key && demoState.signal === signal) {
    endDemo(key);
  }
}

function stopDemo(key) {
  if (demoState && demoState.key === key) {
    demoState.signal.aborted = true;
  }
}

function endDemo(key) {
  if (!demoState || demoState.key !== key) return;
  const { snapshot } = demoState;
  demoState = null;
  DEMO_GAMES[key].restore(snapshot);
  setDemoUi(key, false);
  DEMO_GAMES[key].render();
  DEMO_GAMES[key].resumeBot();
}

// Seed each demo's tier pickers from the game's remembered difficulty.
for (const key of ["ttt", "cf4", "oth"]) {
  const tier = key === "ttt" ? tttTier : key === "cf4" ? cf4Tier : othTier;
  demoEls(key).xSel.value = tier;
  demoEls(key).oSel.value = tier;
}

for (const key of ["ttt", "cf4", "oth"]) {
  demoEls(key).btn.addEventListener("click", () => {
    play("menu");
    startDemo(key);
  });
  demoEls(key).stop.addEventListener("click", () => {
    play("menu");
    stopDemo(key);
  });
}

// ---- Match History page navigation ----
const historyBtn = document.getElementById("history-btn");
const historyBackBtn = document.getElementById("history-back-btn");

function openHistoryPage() {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  playNav();
  show("history");
}

function closeHistoryPage() {
  playNav();
  show("home");
}

// ---- Match History ----
const historyListEl = document.getElementById("history-list");
const historyEmptyEl = document.getElementById("history-empty");
const clearHistoryBtn = document.getElementById("clear-history-btn");
const HISTORY_KEY = "mini-arcade-history";

function persistHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, serializeHistory(history));
  } catch {
    // storage unavailable; history still works in-memory
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    history = raw ? parseHistory(raw) : createHistory();
  } catch {
    history = createHistory();
  }
}

function renderHistory() {
  historyListEl.innerHTML = "";
  if (history.matches.length === 0) {
    historyEmptyEl.hidden = false;
    return;
  }
  historyEmptyEl.hidden = true;
  for (const match of [...history.matches].reverse()) {
    const gameLabel = match.game === "tic-tac-toe" ? "Tic-Tac-Toe" : "Connect Four";
    const resultLabel = match.result === "X" ? "X win" : match.result === "O" ? "O win" : "draw";
    const time = new Date(match.timestamp).toLocaleString();
    const row = document.createElement("button");
    row.type = "button";
    row.className = "history-row";
    row.setAttribute("aria-label", `Replay ${gameLabel} match from ${time}`);

    const result = document.createElement("span");
    result.className = "history-result " + (match.result === "X" ? "x-win" : match.result === "O" ? "o-win" : "draw");
    result.textContent = resultLabel;

    const main = document.createElement("div");
    main.className = "history-main";
    const left = document.createElement("span");
    left.textContent = `${gameLabel} · ${match.moves.length} moves · ${match.mode}`;
    const t = document.createElement("span");
    t.className = "history-time";
    t.textContent = time;
    main.append(left, t);

    row.append(result, main);
    row.addEventListener("click", () => replayMatch(match.id));
    historyListEl.appendChild(row);
  }
}

function replayMatch(id) {
  const match = history.matches.find((m) => m.id === id);
  if (!match) return;
  closeHistoryPage();
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  const isTtt = match.game === "tic-tac-toe";
  show(isTtt ? "ttt" : "cf4");
  let g = isTtt ? createGame("X") : createCf4Game("X");
  let i = 0;
  replayTimer = setInterval(() => {
    if (i >= match.moves.length) {
      clearInterval(replayTimer);
      replayTimer = null;
      return;
    }
    const mv = match.moves[i];
    g = isTtt ? playMove(g, mv) : dropDisc(g, mv);
    i++;
    if (isTtt) {
      game = g;
      render();
    } else {
      cf4Game = g;
      renderCf4();
    }
  }, 320);
}

clearHistoryBtn.addEventListener("click", () => {
  play("menu");
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
  }
  history = clearHistory();
  persistHistory();
  renderHistory();
});

historyBtn.addEventListener("click", openHistoryPage);
historyBackBtn.addEventListener("click", closeHistoryPage);

loadHistory();
renderHistory();

othRender();
