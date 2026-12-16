import { createGame, createScoreboard, playMove, recordOutcome } from "./tic-tac-toe.js";
import {
  createGame as createCf4Game,
  createScoreboard as createCf4Scoreboard,
  dropDisc,
  recordOutcome as recordCf4Outcome,
  ROWS as CF4_ROWS,
  COLS as CF4_COLS,
  topmostFilledRow,
} from "./connect-four.js";
import { createStreak, recordResult } from "./streak.js";
import { botMove } from "./bot.js";
import { runDemo } from "./demo.js";
import { getDifficulty, setDifficulty } from "./difficulty.js";
import { createHistory, recordMatch, clearHistory, serializeHistory, parseHistory, buildAttributedMatch } from "./history.js";
import { createNav, go, isActive, isSerpPnpHash, isSerpSaveHash, viewFromHash } from "./nav.js";
import { play, setMuted, isMuted } from "./sound.js";
import { recordOutcome as recordLeaderboardOutcome, resolveSides, rankedRows, readLeaderboard, writeLeaderboard } from "./highscore.js";
import { readHighScores, writeHighScores, scoreFor, qualifies, insertScore, sanitizeInitials, resetTable } from "./highscores.js";
import { readIdentity, writeIdentity, displayName, initialsOf, AVATARS } from "./identity.js";
import { readSeason, writeSeason, seasonIdFromDate, applySeasonRollover, seasonLabel } from "./season.js";
import { readDaily, writeDaily, refreshDaily, isDailyComplete, grantDailyReward, gameLabel } from "./daily.js";
import {
  readAchievements,
  writeAchievements,
  evaluateMatch,
  unlockDailyBadge,
  BADGES,
} from "./achievements.js";
import {
  createGame as createOthelloGame,
  createScoreboard as createOthelloScoreboard,
  discCount,
  legalMoves,
  placeDisc,
  recordOutcome as recordOthelloOutcome,
  flipsFor,
} from "./othello.js";
import {
  createSerpentsGame,
  legalMoves as serpLegalMoves,
  applyMove as serpApplyMove,
  getStatus as serpGetStatus,
  tapAction as serpTapAction,
  replayStep as serpReplayStep,
  replayStart as serpReplayStart,
  seedMidPlay as serpSeedMidPlay,
  seedMidPlayMoves as serpSeedMidPlayMoves,
} from "./serpents.js";
import { getSerpMode, setSerpMode, screenOrder } from "./serp-pnp.js";
import {
  createSnapshot,
  createSerpSnapshot,
  createSerpShotSave,
  readSlot,
  writeSlot,
  clearSlot,
  replaySnapshot,
} from "./savegame.js";
import { initShellFx, winMoment, fxEnabled } from "./fx.js";

// ---- Save & Resume replay api (DR-11 S-2, DR-18 S-3) ----
// Rebuilds a saved round from its move list. Move ids are stored the way each
// game records them: ttt cell index, cf4 column, oth row*8+col, serp a
// {from,to} pair (a destination alone is ambiguous when two pieces could
// capture onto the same cell).
const GAME_API = {
  "tic-tac-toe": { create: createGame, move: playMove },
  "connect-four": { create: createCf4Game, move: dropDisc },
  "othello": {
    create: createOthelloGame,
    move: (g, mv) => placeDisc(g, Math.floor(mv / 8), mv % 8),
  },
  "serpents": {
    create: (startingPlayer) => ({ ...createSerpentsGame(), turn: startingPlayer }),
    // Strict: a recorded move that no longer matches a legal move throws, so
    // replaySnapshot rejects the slot instead of replaying a wrong board.
    move: (g, mv) => {
      const legal = serpLegalMoves(g).find((m) => m.from === mv.from && m.to === mv.to);
      if (!legal) throw new Error("unreachable Serpents move");
      return serpApplyMove(g, legal);
    },
  },
};

// ---------- Tic-Tac-Toe ----------

const gameTtt = document.getElementById("game-ttt");
const gameCf4 = document.getElementById("game-cf4");
const gameOth = document.getElementById("game-oth");
const gameSerp = document.getElementById("game-serp");
const homePageEl = document.getElementById("home-page");
const tileTtt = document.getElementById("tile-ttt");
const tileCf4 = document.getElementById("tile-cf4");
const tileOth = document.getElementById("tile-oth");
const tileSerp = document.getElementById("tile-serp");
const tttHomeBtn = document.getElementById("ttt-home-btn");
const cf4HomeBtn = document.getElementById("cf4-home-btn");
const othHomeBtn = document.getElementById("oth-home-btn");
const serpHomeBtn = document.getElementById("serp-home-btn");
const historyPageEl = document.getElementById("history-page");
const scoresPageEl = document.getElementById("scores-page");

// ---- Hub + pages navigation ----
// Each view is one page: home, one page per game, history. Adding a future
// game = one nav entry + one page + one tile; no shell rework.
const navViews = [
  { id: "home", type: "home" },
  { id: "ttt", type: "game" },
  { id: "cf4", type: "game" },
  { id: "oth", type: "game" },
  { id: "serp", type: "game" },
  { id: "history", type: "history" },
  { id: "scores", type: "scores" },
];
let nav = createNav(navViews);

const viewEls = {
  home: homePageEl,
  ttt: gameTtt,
  cf4: gameCf4,
  oth: gameOth,
  serp: gameSerp,
  history: historyPageEl,
  scores: scoresPageEl,
};

function show(view) {
  // A history replay is a preview that swaps the live round frame-by-frame;
  // put the real round back before saving so a nav-away never persists replay
  // frames or clears a real saved slot (DR-11 "no lost progress").
  restoreReplayHold();
  // DR-11 S-1: save any in-progress multi-move round before leaving its page,
  // so navigating Home never loses progress.
  if (isActive(nav, "ttt")) saveTtt();
  if (isActive(nav, "cf4")) saveCf4();
  if (isActive(nav, "oth")) saveOth();
  if (isActive(nav, "serp")) saveSerp();
  nav = go(nav, view);
  for (const [id, el] of Object.entries(viewEls)) {
    el.hidden = !isActive(nav, id);
  }
  if (isActive(nav, "history")) renderHistory();
  if (isActive(nav, "scores")) renderScores();
  if (isActive(nav, "home")) {
    renderHighScores();
    renderSeason();
    renderDaily();
    renderAchievements();
    renderSaved();
  }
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
// ---- Leaderboard (named, persistent) ----
const highscoreBody = document.getElementById("highscore-body");
let leaderboard = readLeaderboard();
const HIGHSCORE_GAMES = [
  { key: "ttt", label: "Tic-Tac-Toe" },
  { key: "cf4", label: "Connect Four" },
  { key: "oth", label: "Othello" },
  { key: "serp", label: "Serpents" },
];

// ---- Arcade high-score moment (DR-14 S-1) ----
// Separate permanent store ("brutest-highscores"), independent of the season
// leaderboard (D-2). A completed round with a human involved checks the game's
// top-5 table; a qualifying score arms scoreMoment, which the round-end render
// turns into a "New high score!" banner with a 3-char initials entry. Save
// commits + persists; Cancel (or a new round) discards without writing.
let highScores = readHighScores();
let scoreMoment = null; // { game, score } | null

function maybeScoreMoment(game, result, humanDiscs) {
  const score = scoreFor(game, result, humanDiscs);
  if (!qualifies(highScores[game], score)) return;
  scoreMoment = { game, score };
}

// Build the celebration UI into a game's status banner: text, an auto-
// uppercased 3-char initials input prefilled from the identity, Save, Cancel.
function renderScoreMoment(el, game, rerender) {
  const { score } = scoreMoment;
  el.dataset.tone = "score";
  el.innerHTML = "";
  const text = document.createElement("span");
  text.className = "score-moment-text";
  text.textContent = `New high score! ${score} — type your initials:`;
  const input = document.createElement("input");
  input.className = "score-initials-input";
  input.type = "text";
  input.maxLength = 3;
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Your initials");
  input.value = sanitizeInitials(initialsOf(identity));
  input.addEventListener("input", () => {
    input.value = sanitizeInitials(input.value);
  });
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "score-save-btn";
  saveBtn.textContent = "Save";
  saveBtn.addEventListener("click", () => {
    play("menu");
    const initials = sanitizeInitials(input.value);
    const moment = scoreMoment;
    scoreMoment = null; // Save/Cancel only; an empty field skips the entry
    if (initials && moment) {
      highScores = {
        ...highScores,
        [game]: insertScore(highScores[game], moment.score, initials, new Date().toISOString()),
      };
      writeHighScores(highScores);
    }
    rerender();
  });
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "score-cancel-btn";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", () => {
    play("nav");
    scoreMoment = null; // cancel: nothing is written
    rerender();
  });
  el.append(text, input, saveBtn, cancelBtn);
}

// ---- Season loop (DR-10 S-1) ----
// On boot, if the ISO week rolled over, the finished week's leaderboard
// champion is crowned and the leaderboard resets for the new season. A
// first-run user enters a fresh season with no champion.
const seasonBannerEl = document.getElementById("season-banner");
let season = readSeason();
const bootRollover = applySeasonRollover(season, seasonIdFromDate(new Date()), leaderboard);
season = bootRollover.season;
leaderboard = bootRollover.leaderboard;
if (bootRollover.rolledOver) {
  writeSeason(season);
  writeLeaderboard(leaderboard);
}

function renderSeason() {
  if (!seasonBannerEl) return;
  seasonBannerEl.textContent = seasonLabel(season);
}

// ---- Daily challenge (DR-10 S-2) ----
// On boot, a stored daily for an older day is replaced with a fresh pick for
// today (done resets). The pick is deterministic per date, so reloads on the
// same day keep the same challenge. Completion is evaluated when a match is
// recorded (addMatch) and grants one +1 leaderboard point to the identity
// player; already-done stays done (one reward per day).
const dailyGameEl = document.getElementById("daily-game");
const dailyModeEl = document.getElementById("daily-mode");
const dailyStateEl = document.getElementById("daily-state");
let daily = readDaily();
const bootDaily = refreshDaily(daily, new Date());
if (bootDaily !== daily) {
  daily = bootDaily;
  writeDaily(daily);
}

function renderDaily() {
  if (!dailyGameEl) return;
  dailyGameEl.textContent = gameLabel(daily.game) || "—";
  if (dailyModeEl) dailyModeEl.textContent = daily.mode || "—";
  if (dailyStateEl) {
    dailyStateEl.textContent = daily.done
      ? "Done — +1 point banked"
      : "Open — finish today's game to bank +1 point";
    dailyStateEl.dataset.state = daily.done ? "done" : "open";
  }
}

function evaluateDaily(match) {
  if (daily.done || !match || !isDailyComplete(daily, match)) return;
  daily = { ...daily, done: true };
  leaderboard = grantDailyReward(leaderboard, daily, displayName(identity));
  writeDaily(daily);
  writeLeaderboard(leaderboard);
  achievements = unlockDailyBadge(achievements);
  renderDaily();
  renderHighScores();
  renderAchievements();
}

// ---- Achievements (DR-10 S-3) ----
// A decorative trophy shelf: badges unlock from a first win, a three-win
// streak, a win in each game, completing a daily challenge, and playing three
// days straight. Purely decorative — no badge ever gates a feature (D-5).
// Unlocked ids persist under "brutest-achievements"; evaluation state
// (streak, won games, play-day run) survives reloads inside the same store.
const trophyShelfEl = document.getElementById("trophy-shelf");
let achievements = readAchievements();

function renderAchievements() {
  if (!trophyShelfEl) return;
  trophyShelfEl.innerHTML = "";
  for (const badge of BADGES) {
    const earned = achievements.unlocked.includes(badge.id);
    const el = document.createElement("div");
    el.className = "trophy" + (earned ? " trophy-earned" : " trophy-locked");
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", earned ? `${badge.label} — unlocked` : `${badge.label} — locked`);
    if (earned) {
      // Inline SVG trophy mark (project rule: procedural marks only, no emoji).
      el.innerHTML = `<svg class="trophy-icon" viewBox="0 0 24 24" aria-hidden="true"><g style="stroke: var(--x)" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h12v6a6 6 0 0 1-12 0V6Z"/><path d="M6 6H4a2.5 2.5 0 0 0 0 5h2M18 6h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M12 15v4M9.5 19h5"/></g></svg>`;
    } else {
      el.innerHTML = `<span class="trophy-lock">?</span>`;
    }
    const name = document.createElement("span");
    name.className = "trophy-name";
    name.textContent = badge.label;
    const desc = document.createElement("span");
    desc.className = "trophy-desc";
    desc.textContent = badge.desc;
    el.append(name, desc);
    trophyShelfEl.appendChild(el);
  }
}

// Player names are user input, so escape them before injecting HTML.
function escHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderHighScores() {
  if (!highscoreBody) return;
  highscoreBody.innerHTML = "";
  let any = false;
  for (const { key, label } of HIGHSCORE_GAMES) {
    const rows = rankedRows(leaderboard, key);
    if (rows.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-empty" colspan="4">—</td>`;
      highscoreBody.appendChild(tr);
    } else {
      any = true;
      for (const row of rows) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-rank">${row.rank}</td><td class="hs-name">${escHtml(row.name)}</td><td class="hs-wins">${row.wins}</td><td class="hs-draws">${row.draws}</td>`;
        highscoreBody.appendChild(tr);
      }
    }
  }
  if (!any) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="hs-empty" colspan="5">No scores yet — finish a round to top the board.</td>`;
    highscoreBody.appendChild(tr);
  }
}

function recordHighScore(game, result, isBot) {
  const sides = resolveSides(isBot, displayName(identity));
  leaderboard = recordLeaderboardOutcome(leaderboard, game, result, sides);
  writeLeaderboard(leaderboard);
  renderHighScores();
}

tileTtt.addEventListener("click", () => { play("enter"); show("ttt"); });
tileCf4.addEventListener("click", () => { play("enter"); show("cf4"); });
tileOth.addEventListener("click", () => { play("enter"); show("oth"); });
tileSerp.addEventListener("click", () => {
  play("enter");
  // Opening the page after a mode change starts a fresh round in the new mode
  // (no first-side flip: that alternation belongs to rematches).
  if (serpRoundPnp !== serpPnp) serpStartRound({ flip: false });
  show("serp");
});
tttHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
cf4HomeBtn.addEventListener("click", () => { playNav(); show("home"); });
othHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
serpHomeBtn.addEventListener("click", () => { playNav(); show("home"); });

// ---- Player identity (name + avatar, persistent) ----
// One local identity lives in localStorage (key "brutest-identity"). Setup is
// optional and skippable: the prompt is a banner, never a gate, and an unset
// identity renders the default "Player" label everywhere.
const identityPromptEl = document.getElementById("identity-prompt");
const identitySkipBtn = document.getElementById("identity-skip-btn");
const profileAvatarEl = document.getElementById("profile-avatar");
const profileNameEl = document.getElementById("profile-name");
const identitySaveBtn = document.getElementById("identity-save-btn");
const avatarOptionEls = document.querySelectorAll(".avatar-option");
const topNameEl = document.getElementById("top-name");
const topAvatarEl = document.getElementById("top-avatar");

let identity = readIdentity();
let identityAvatar = AVATARS.includes(identity.avatar) ? identity.avatar : "initials";
let promptDismissed = false;

// Procedural avatar marks only — initials text or inline bone/blood SVG, no
// emoji or AI-generated imagery per project rules.
const AVATAR_MARKS = {
  initials: (initials) => `<span class="avatar-initials">${initials}</span>`,
  bone: `<svg class="avatar-svg" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><g style="stroke: var(--o)" fill="none" stroke-width="5" stroke-linecap="round"><rect x="12" y="19" width="24" height="10" rx="4"/><circle cx="12" cy="16" r="6"/><circle cx="36" cy="16" r="6"/><circle cx="12" cy="32" r="6"/><circle cx="36" cy="32" r="6"/></g></svg>`,
  blood: `<svg class="avatar-svg" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path style="fill: var(--o)" d="M24 6 C33 18 39 26 39 33 a15 15 0 0 1 -30 0 C9 26 15 18 24 6 Z"/></svg>`,
};

function renderAvatar() {
  if (!profileAvatarEl) return;
  if (identityAvatar === "initials") {
    const previewName = profileNameEl ? profileNameEl.value : identity.name;
    profileAvatarEl.innerHTML = AVATAR_MARKS.initials(initialsOf({ name: previewName }));
  } else {
    profileAvatarEl.innerHTML = AVATAR_MARKS[identityAvatar];
  }
}

function renderIdentity() {
  const name = displayName(identity);
  if (topNameEl) topNameEl.textContent = name;
  if (topAvatarEl) topAvatarEl.textContent = initialsOf({ name });
  const hasIdentity = identity.name.trim() !== "";
  if (identityPromptEl) identityPromptEl.hidden = hasIdentity || promptDismissed;
  if (profileNameEl) profileNameEl.value = identity.name;
  avatarOptionEls.forEach((btn) => {
    const active = btn.dataset.avatar === identityAvatar;
    btn.setAttribute("aria-pressed", String(active));
  });
  renderAvatar();
}

avatarOptionEls.forEach((btn) => {
  btn.addEventListener("click", () => {
    play("menu");
    identityAvatar = btn.dataset.avatar;
    renderIdentity();
  });
});

identitySaveBtn.addEventListener("click", () => {
  play("menu");
  const name = profileNameEl.value.trim();
  identity = writeIdentity({
    name,
    avatar: identityAvatar,
    createdAt: identity.createdAt || new Date().toISOString(),
  });
  renderIdentity();
  renderScoreLabels();
});

identitySkipBtn.addEventListener("click", () => {
  play("menu");
  promptDismissed = true;
  renderIdentity();
});

renderIdentity();
renderScoreLabels();

// ---- Name attribution (DR-9 S-3) ----
// Status banners and score-card labels name the human side (X) from the
// identity; the O side keeps its generic "Player O" label. History rows use
// the attributed winnerName instead ("<name> won" vs "Rival won").
function sideName(side) {
  return side === "X" ? displayName(identity) : "Player O";
}

function renderScoreLabels() {
  for (const root of [gameTtt, gameCf4, gameOth]) {
    if (!root) continue;
    const xScore = root.querySelector(".score-val.accent-x");
    if (xScore) {
      const label = xScore.closest(".score-card")?.querySelector(".score-label");
      if (label) label.textContent = displayName(identity);
    }
    const oScore = root.querySelector(".score-val.accent-o");
    if (oScore) {
      const label = oScore.closest(".score-card")?.querySelector(".score-label");
      if (label) label.textContent = "Player O";
    }
  }
}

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
// DR-12 S-2 zombie skin hooks (render-side only; no game rules touched).
const infectionFillEl = document.getElementById("zombie-infection-fill");
const tttBrainEl = document.getElementById("ttt-brain");
const tttInfectedEl = document.getElementById("ttt-infected");
const tttGrabEl = document.getElementById("ttt-grab");
const tttOLabelEl = document.getElementById("ttt-o-label");
const tttZombieAvatarEl = document.getElementById("ttt-zombie-avatar");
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
// DR-12: win/lose moment gate — fires the shared fx hook only on the
// transition into a finished round, never on every re-render.
let tttWasOver = false;

// DR-12 S-2: infection meter level — pure visual, derived from how much of
// the board the zombie (O) holds. Never feeds scoring or game state.
function infectionLevel(g) {
  if (g.winner === "O") return 100;
  const oCells = g.board.filter((cell) => cell === "O").length;
  const pacing = g.winner === null && !g.draw && g.turn === "O" ? 8 : 0;
  return Math.min(92, oCells * 22 + pacing);
}

function renderZombieSkin() {
  if (infectionFillEl) infectionFillEl.style.width = `${infectionLevel(game)}%`;
  const live = demoState === null;
  const won = game.winner === "X" && live;
  const infected = game.winner === "O" && live;
  if (tttBrainEl) tttBrainEl.hidden = !won;
  if (tttInfectedEl) tttInfectedEl.hidden = !infected;
  if (tttGrabEl) tttGrabEl.hidden = !infected;
  if (tttOLabelEl) tttOLabelEl.textContent = botMode ? "Zombie" : "Player O";
  if (tttZombieAvatarEl) tttZombieAvatarEl.hidden = !botMode;
}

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

  if (scoreMoment && scoreMoment.game === "ttt") {
    renderScoreMoment(statusEl, "ttt", render);
  } else if (game.winner) {
    statusEl.textContent = `${sideName(game.winner)} wins the round!`;
    statusEl.dataset.tone = "win";
  } else if (game.draw) {
    statusEl.textContent = "Draw round — evenly matched.";
    statusEl.dataset.tone = "draw";
  } else {
    statusEl.textContent = `${sideName(game.turn)}'s turn`;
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

  const tttOver = Boolean(game.winner);
  if (tttOver && !tttWasOver) winMoment(statusEl);
  tttWasOver = tttOver;

  renderZombieSkin();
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
    recordHighScore("ttt", moveGame.winner ?? "draw", botMode);
    maybeScoreMoment("ttt", moveGame.winner ?? "draw", 0);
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
      saveTtt();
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
  saveTtt();
  render();
}

function addMatch(match) {
  history = recordMatch(history, match);
  persistHistory();
  evaluateDaily(match);
  achievements = evaluateMatch(achievements, match);
  writeAchievements(achievements);
  renderAchievements();
  renderHistory();
}

function recordTttMatch() {
  const result = game.winner ?? (game.draw ? "draw" : null);
  if (!result) return;
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "tic-tac-toe",
    result,
    moves: [...tttMoves],
    mode: botMode ? TIER_LABEL[tttTier] : "Human vs Human",
    sides: resolveSides(botMode, displayName(identity)),
    avatar: identityAvatar,
  }));
}

function startTttRound() {
  play("menu");
  scoreMoment = null; // an unclaimed score moment never survives a new round
  flipCoin((winner) => {
    startingPlayer = winner;
    game = createGame(winner);
    tttMoves = [];
    clearSlot("tic-tac-toe"); // a fresh round overwrites the old saved slot (D-1)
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

function renderMute(muted) {
  muteToggleEl.setAttribute("aria-pressed", String(muted));
  muteToggleEl.setAttribute(
    "aria-label",
    muted ? "Unmute sound effects" : "Mute sound effects",
  );
}

muteToggleEl.addEventListener("click", () => {
  const muted = !isMuted();
  setMuted(muted);
  renderMute(muted);
  if (!muted) play("menu"); // confirmation blip when sound comes back on
});

// ---- Initial mute state from persisted storage ----
renderMute(isMuted());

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

// ---- Save & Resume: Tic-Tac-Toe (DR-11 S-1/S-2) ----
// Writes a snapshot after every move and on nav-away; a finished or fresh
// round never leaves a slot behind.
function saveTtt() {
  if (game.winner || game.draw) {
    clearSlot("tic-tac-toe");
    return;
  }
  if (tttMoves.length === 0) return; // a fresh round is not a saved game
  writeSlot("tic-tac-toe", createSnapshot({
    game: "tic-tac-toe",
    moves: tttMoves,
    scores,
    streaks,
    botMode,
    turn: game.turn,
    startingPlayer,
  }));
}

// Serpents replay helpers (serpReplayStep, serpReplayStart) live in the
// engine (src/serpents.js) so they are pure and Node-testable.

// Rebuilds the round from the snapshot; discards the slot on replay failure.
function restoreTtt(snapshot) {
  const g = replaySnapshot(snapshot, GAME_API);
  if (!g) {
    clearSlot("tic-tac-toe");
    return false;
  }
  game = g;
  tttMoves = [...snapshot.moves];
  scores = { X: snapshot.scores.X, O: snapshot.scores.O, draws: snapshot.scores.draws };
  streaks = { X: snapshot.streaks.X, O: snapshot.streaks.O };
  botMode = snapshot.botMode;
  startingPlayer = snapshot.startingPlayer;
  botThinking = false;
  botToggleEl.setAttribute("aria-pressed", String(botMode));
  botToggleEl.textContent = botMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (botMode && game.winner === null && !game.draw && game.turn === "O") {
    // Bot owns O: re-arm its turn exactly like a live round.
    tttBotTurn();
  }
  render();
  return true;
}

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
// DR-12: win/lose moment gate (see tttWasOver).
let othWasOver = false;
let othBotTimer = null;
let othMoves = [];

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

  if (scoreMoment && scoreMoment.game === "oth") {
    renderScoreMoment(othStatusEl, "oth", othRender);
  } else if (othGame.winner) {
    othStatusEl.textContent = `${sideName(othGame.winner)} wins ${Math.max(x, o)}–${Math.min(x, o)}!`;
    othStatusEl.dataset.tone = "win";
  } else if (othGame.draw) {
    othStatusEl.textContent = `Draw round — ${x} discs each.`;
    othStatusEl.dataset.tone = "draw";
  } else {
    othStatusEl.textContent = othNote || `${sideName(othGame.turn)}'s turn`;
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

  const othOver = othGame.winner !== null || othGame.draw;
  if (othOver && !othWasOver) winMoment(othStatusEl);
  othWasOver = othOver;

  // DR-12 S-2: the winning round flares dark over the whole board.
  othBoardEl.classList.toggle("oth-dark-flare", othGame.winner !== null);
}

// Apply a legal Othello move and run the shared bookkeeping (scores, streaks,
// high scores, sounds, pass note).
function othPlay(row, col) {
  const mover = othGame.turn;
  const next = placeDisc(othGame, row, col);
  othPrevBoard = othGame.board;
  othGame = next;
  othNote = "";
  othMoves.push(row * 8 + col);

  if (othGame.winner || othGame.draw) {
    othScores = recordOthelloOutcome(othScores, othGame);
    othStreaks = recordResult(othStreaks, othGame);
    recordHighScore("oth", othGame.winner ?? "draw", othBotMode);
    maybeScoreMoment("oth", othGame.winner ?? "draw", discCount(othGame.board, "X"));
    recordOthMatch();
    if (othGame.winner) play("win");
    else play("draw");
  } else {
    play("move");
  }
  if (!(othGame.winner || othGame.draw) && othGame.turn === mover) {
    const skipped = mover === "X" ? "O" : "X";
    othNote = `${sideName(skipped)} has no legal move — ${sideName(mover)} plays again.`;
  }
  saveOth();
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

function recordOthMatch() {
  const result = othGame.winner ?? (othGame.draw ? "draw" : null);
  if (!result) return;
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "othello",
    result,
    moves: [...othMoves],
    mode: othBotMode ? TIER_LABEL[othTier] : "Human vs Human",
    sides: resolveSides(othBotMode, displayName(identity)),
    avatar: identityAvatar,
  }));
}

othNewRoundBtn.addEventListener("click", () => {
  play("menu");
  scoreMoment = null; // an unclaimed score moment never survives a new round
  othStartingPlayer = othStartingPlayer === "X" ? "O" : "X";
  othGame = createOthelloGame(othStartingPlayer);
  othPrevBoard = null;
  othNote = "";
  othMoves = [];
  clearSlot("othello"); // a fresh round overwrites the old saved slot (D-1)
  othRender();
  othBotTurn();
  othRender();
});

othResetScoresBtn.addEventListener("click", () => {
  play("menu");
  scoreMoment = null;
  othScores = createOthelloScoreboard();
  othStreaks = createStreak();
  othStartingPlayer = "X";
  othGame = createOthelloGame("X");
  othPrevBoard = null;
  othNote = "";
  othMoves = [];
  clearSlot("othello"); // Reset Scores clears the slot (acceptance 3)
  othRender();
  othBotTurn();
  othRender();
});

// ---- Save & Resume: Othello (DR-11 S-1/S-2) ----
function saveOth() {
  if (othGame.winner || othGame.draw) {
    clearSlot("othello");
    return;
  }
  if (othMoves.length === 0) return; // a fresh round is not a saved game
  writeSlot("othello", createSnapshot({
    game: "othello",
    moves: othMoves,
    scores: othScores,
    streaks: othStreaks,
    botMode: othBotMode,
    turn: othGame.turn,
    startingPlayer: othStartingPlayer,
  }));
}

function restoreOth(snapshot) {
  const g = replaySnapshot(snapshot, GAME_API);
  if (!g) {
    clearSlot("othello");
    return false;
  }
  othGame = g;
  othMoves = [...snapshot.moves];
  othScores = { X: snapshot.scores.X, O: snapshot.scores.O, draws: snapshot.scores.draws };
  othStreaks = { X: snapshot.streaks.X, O: snapshot.streaks.O };
  othStartingPlayer = snapshot.startingPlayer;
  othPrevBoard = null;
  othNote = "";
  if (!(othGame.winner || othGame.draw)) {
    const mover = othGame.turn;
    const skipped = mover === "X" ? "O" : "X";
    if (legalMoves(othGame.board, skipped).length === 0) {
      othNote = `${sideName(skipped)} has no legal move — ${sideName(mover)} plays again.`;
    }
  }
  othBotMode = snapshot.botMode;
  othBotThinking = false;
  othBotToggleEl.setAttribute("aria-pressed", String(othBotMode));
  othBotToggleEl.textContent = othBotMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (othBotMode && othGame.winner === null && !othGame.draw && othGame.turn === "O") {
    // Bot owns O: re-arm its turn exactly like a live round.
    othBotTurn();
  }
  othRender();
  return true;
}

// ---- Save & Resume: Home Continue list (DR-11 S-2) ----
const savedGamesEl = document.getElementById("saved-games");
const savedTttEl = document.getElementById("saved-ttt");
const savedCf4El = document.getElementById("saved-cf4");
const savedOthEl = document.getElementById("saved-oth");
const savedSerpEl = document.getElementById("saved-serp");
const continueTttBtn = document.getElementById("continue-ttt");
const continueCf4Btn = document.getElementById("continue-cf4");
const continueOthBtn = document.getElementById("continue-oth");
const continueSerpBtn = document.getElementById("continue-serp");
const discardTttBtn = document.getElementById("discard-ttt");
const discardCf4Btn = document.getElementById("discard-cf4");
const discardOthBtn = document.getElementById("discard-oth");
const discardSerpBtn = document.getElementById("discard-serp");

function renderSaved() {
  const hasTtt = readSlot("tic-tac-toe");
  const hasCf4 = readSlot("connect-four");
  const hasOth = readSlot("othello");
  const hasSerp = readSlot("serpents");
  if (savedGamesEl) savedGamesEl.hidden = !(hasTtt || hasCf4 || hasOth || hasSerp);
  if (savedTttEl) savedTttEl.hidden = !hasTtt;
  if (savedCf4El) savedCf4El.hidden = !hasCf4;
  if (savedOthEl) savedOthEl.hidden = !hasOth;
  if (savedSerpEl) savedSerpEl.hidden = !hasSerp;
}

continueTttBtn.addEventListener("click", () => {
  const slot = readSlot("tic-tac-toe");
  if (!slot) return;
  play("enter");
  show("ttt");
  restoreTtt(slot);
});
continueCf4Btn.addEventListener("click", () => {
  const slot = readSlot("connect-four");
  if (!slot) return;
  play("enter");
  show("cf4");
  restoreCf4(slot);
});
continueOthBtn.addEventListener("click", () => {
  const slot = readSlot("othello");
  if (!slot) return;
  play("enter");
  show("oth");
  restoreOth(slot);
});
continueSerpBtn.addEventListener("click", () => {
  const slot = readSlot("serpents");
  if (!slot) return;
  play("enter");
  show("serp");
  restoreSerp(slot);
});

discardTttBtn.addEventListener("click", () => {
  play("menu");
  clearSlot("tic-tac-toe");
  renderSaved();
});
discardCf4Btn.addEventListener("click", () => {
  play("menu");
  clearSlot("connect-four");
  renderSaved();
});
discardOthBtn.addEventListener("click", () => {
  play("menu");
  clearSlot("othello");
  renderSaved();
});
discardSerpBtn.addEventListener("click", () => {
  play("menu");
  clearSlot("serpents");
  renderSaved();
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

// ---------- Serpents (DR-18 S-1) ----------
// Human always plays BONE (bottom, goal = the top rows); the bot owns BLOOD.
// Rematch flips the opening side (Othello convention). The bot tier is chosen
// on the home hub and persists through difficulty.js ("serp" key).

const serpBoardEl = document.getElementById("serp-board");
const serpStatusEl = document.getElementById("serp-status");
const serpChipTurnEl = document.getElementById("serp-chip-turn");
const serpChipBoneEl = document.getElementById("serp-chip-bone");
const serpChipBloodEl = document.getElementById("serp-chip-blood");
const serpChipStreakEl = document.getElementById("serp-chip-streak");
const serpWinBandEl = document.getElementById("serp-win-band");
const serpBandTextEl = document.getElementById("serp-band-text");
const serpNewBattleBtn = document.getElementById("serp-new-battle-btn");
// Mode controls live in two places that must stay in sync: the hub card
// (#serp-difficulty tiers + #serp-hub-pnp link) and the in-game mode row
// above the board (#game-serp .serp-mode-row), so the shot never lands
// below the fold (T-82 QA bounce).
const serpDiffBtns = document.querySelectorAll(
  "#serp-difficulty .diff-btn, #game-serp .serp-mode-row .diff-btn",
);
const serpPnpBtns = ["serp-pnp-btn", "serp-pnp-btn-game"].map((id) => document.getElementById(id));
const serpTurnBandEl = document.getElementById("serp-turn-band");
const serpTurnSideEl = document.getElementById("serp-turn-side");

function serpOther(side) {
  return side === "bone" ? "blood" : "bone";
}

let serpGame = createSerpentsGame();
let serpFirst = "bone"; // rematch alternates the opening side
let serpStreaks = createStreak();
let serpTier = getDifficulty("serp");
let serpSel = null; // selected piece index, or null
let serpMoves = []; // destination cells (match history shape)
let serpSnapMoves = []; // {from,to} pairs for the save/resume slot (DR-18 S-3)
let serpBotThinking = false;
let serpBotTimer = null;
// DR-18 S-2: Pass & Play. serpPnp is the persisted hub choice; serpRoundPnp
// is the mode the running round uses (a mode change restarts the round).
// Both are "bot" | "pnp" STRINGS: always compare with === "pnp", never test
// truthiness — "bot" is truthy too (QA bounce, T-82).
let serpPnp = getSerpMode();
let serpRoundPnp = serpPnp;
// DR-12: win/lose moment gate (see tttWasOver).
let serpWasOver = false;

function serpRender() {
  const status = serpGetStatus(serpGame);
  const over = status.winner !== null;
  const pnp = serpRoundPnp === "pnp";
  const humanTurn = !over && (pnp || serpGame.turn === "bone") && !serpBotThinking;
  // The side whose pieces the human taps: both sides in P&P, bone vs bot.
  const mySide = pnp ? serpGame.turn : "bone";
  // Selected piece -> its legal destinations; captures highlighted apart.
  const selMoves =
    humanTurn && serpSel !== null && serpGame.board[serpSel] === mySide
      ? serpLegalMoves(serpGame).filter((m) => m.from === serpSel)
      : [];
  const legalTo = new Map(selMoves.map((m) => [m.to, m]));
  // P&P render rotation: the board shows the side-to-move's goal row on top
  // (pure view mapping; goal stripes follow the BOARD row, so they rotate too).
  const order = pnp ? screenOrder(serpGame.turn) : null;

  serpBoardEl.innerHTML = "";
  for (let screen = 0; screen < 64; screen++) {
    const idx = order ? order[screen] : screen;
    const cell = serpGame.board[idx];
    const row = Math.floor(idx / 8);
    const col = idx % 8;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell cell-serp";
    button.setAttribute("role", "gridcell");
    button.setAttribute("aria-label", `Cell ${Math.floor(screen / 8)},${screen % 8}`);
    if (row <= 1) button.classList.add("goal-blood"); // blood goal band (mockup)
    if (row >= 6) button.classList.add("goal-bone"); // bone goal band
    if (serpSel === idx) button.classList.add("sel");
    const target = legalTo.get(idx);
    if (target) button.classList.add(target.capture !== null ? "cap" : "legal");
    if (cell !== null) {
      const piece = document.createElement("span");
      piece.className = `piece ${cell}`;
      button.appendChild(piece);
    }
    button.disabled = over || serpBotThinking;
    button.addEventListener("click", () => handleSerpClick(idx));
    serpBoardEl.appendChild(button);
  }

  const turnSide = over ? status.winner : serpGame.turn;
  serpChipTurnEl.textContent = turnSide === "bone" ? "Bone" : "Blood";
  serpChipTurnEl.dataset.side = turnSide;
  // P&P turn band (mockup-pass-play): "NOW MOVING <side>", colored per side,
  // visible while the two-human game runs and hidden on the win band.
  const bandOn = pnp && !over;
  serpTurnBandEl.hidden = !bandOn;
  if (bandOn) {
    serpTurnBandEl.dataset.side = turnSide;
    serpTurnSideEl.textContent = turnSide === "bone" ? "Bone" : "Blood";
  }
  serpChipBoneEl.textContent = String(status.counts.bone);
  serpChipBloodEl.textContent = String(status.counts.blood);
  serpChipStreakEl.hidden = pnp || serpStreaks.X < 2; // P&P never feeds streaks
  if (!pnp && serpStreaks.X >= 2) serpChipStreakEl.textContent = `Streak ×${serpStreaks.X}`;

  if (!pnp && scoreMoment && scoreMoment.game === "serp") {
    renderScoreMoment(serpStatusEl, "serp", serpRender);
  } else if (over) {
    const band = status.reason === "eliminated" ? "ELIMINATED" : "BREAKTHROUGH";
    const who = status.winner === "bone" ? "Bone" : "Blood";
    serpStatusEl.textContent = `${who} wins — ${band.toLowerCase()}!`;
    serpStatusEl.dataset.tone = status.winner === "bone" ? "win" : "draw";
    serpWinBandEl.hidden = false;
    serpWinBandEl.dataset.side = status.winner;
    serpBandTextEl.textContent = band;
  } else if (pnp) {
    serpStatusEl.textContent = `${turnSide === "bone" ? "Bone" : "Blood"} to move — tap a piece`;
    serpStatusEl.dataset.tone = "active";
    serpWinBandEl.hidden = true;
  } else {
    serpStatusEl.textContent = serpGame.turn === "bone" ? "Bone to move — tap a piece" : "Blood is moving…";
    serpStatusEl.dataset.tone = "active";
    serpWinBandEl.hidden = true;
  }

  if (over && !serpWasOver) winMoment(serpStatusEl);
  serpWasOver = over;
}

// Tap flow: the pure engine reducer (serpTapAction) decides — own piece ->
// select/deselect; any legal destination (advance OR diagonal-forward
// capture onto an enemy piece) -> move; other taps clear the selection.
// Bot mode: the human taps side "bone" (blood belongs to the bot). P&P: the
// side to move taps.
function handleSerpClick(idx) {
  if (demoState) return;
  const mySide = serpRoundPnp === "pnp" ? serpGame.turn : "bone";
  const tap = serpTapAction(serpGame, serpSel, idx, mySide);
  serpSel = tap.sel;
  if (tap.move) {
    serpPlay(tap.move);
    return;
  }
  serpRender();
}

// Apply a legal Serpents move and run the shared bookkeeping (streaks,
// high scores, score moment, sounds, match history).
function serpPlay(mv) {
  let next;
  try {
    next = serpApplyMove(serpGame, mv);
  } catch {
    return; // illegal move: ignore
  }
  serpGame = next;
  serpSel = null;
  serpMoves.push(mv.to);
  serpSnapMoves.push({ from: mv.from, to: mv.to });
  play("move");
  const status = serpGetStatus(serpGame);
  if (status.winner) {
    if (serpRoundPnp === "pnp") serpSettlePnp(status);
    else serpSettle(status);
  }
  // The bot's thinking render doubles as the move render: skip the second
  // serpRender() when serpBotTurn() already rebuilt the board (T-97).
  if (!serpBotTurn()) serpRender();
  saveSerp();
}

function serpSettle(status) {
  // Human is bone = the X side in every shared store (leaderboard, streaks,
  // high scores, history). No draws exist in Serpents.
  const result = status.winner === "bone" ? "X" : "O";
  serpStreaks = recordResult(serpStreaks, { winner: result, draw: false });
  recordHighScore("serp", result, true);
  maybeScoreMoment("serp", result, status.counts.bone);
  play("win");
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "serp",
    result,
    moves: [...serpMoves],
    mode: TIER_LABEL[serpTier],
    sides: resolveSides(true, displayName(identity)),
    avatar: identityAvatar,
  }));
}

function serpSettlePnp(status) {
  // P&P: both sides human. No streaks, no high scores, no score moment —
  // only the win cue and match history (mode "Pass & Play").
  const result = status.winner === "bone" ? "X" : "O";
  play("win");
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "serp",
    result,
    moves: [...serpMoves],
    mode: "Pass & Play",
    sides: resolveSides(false, displayName(identity)),
    avatar: identityAvatar,
  }));
}

// Schedule the bot's blood move. Returns true when it RENDERED (the thinking
// state went up), so callers can skip a redundant serpRender() (T-97).
function serpBotTurn() {
  if (serpRoundPnp === "pnp") return false; // Pass & Play: no bot moves
  const status = serpGetStatus(serpGame);
  if (status.winner || serpGame.turn !== "blood" || serpBotThinking) return false;
  serpBotThinking = true;
  serpRender();
  const tier = serpTier;
  // Same 800-1600ms think pace as the other bots' hard tier; softer tiers
  // keep the leisurely random pace.
  const delay =
    tier === "hard" ? 800 + Math.floor(Math.random() * 800) : 900 + Math.floor(Math.random() * 1600);
  serpBotTimer = setTimeout(() => {
    serpBotTimer = null;
    const mv = botMove(serpGame, tier);
    serpBotThinking = false;
    if (mv) {
      serpGame = serpApplyMove(serpGame, mv);
      serpMoves.push(mv.to);
      serpSnapMoves.push({ from: mv.from, to: mv.to });
      play("move");
      const next = serpGetStatus(serpGame);
      if (next.winner) serpSettle(next);
    }
    serpRender();
    saveSerp();
    if (serpGetStatus(serpGame).winner === null && serpGame.turn === "blood") {
      serpBotTurn(); // safety: never stuck mid-turn
    }
  }, delay);
  return true;
}

// (Re)start the running round in the current mode. `flip` alternates the
// opening side (rematch); the bot takes blood when the round is not P&P.
function serpStartRound({ flip }) {
  if (flip) serpFirst = serpOther(serpFirst);
  if (serpBotTimer) {
    clearTimeout(serpBotTimer);
    serpBotTimer = null;
  }
  scoreMoment = null; // an unclaimed score moment never survives a new round
  serpRoundPnp = serpPnp;
  serpGame = { ...createSerpentsGame(), turn: serpFirst };
  serpSel = null;
  serpMoves = [];
  serpSnapMoves = [];
  clearSlot("serpents"); // a fresh round overwrites the old saved slot (D-1)
  serpBotThinking = false;
  serpWasOver = false;
  if (!serpBotTurn()) serpRender(); // bot-owned opening renders its thinking state
}

serpNewBattleBtn.addEventListener("click", () => {
  play("menu");
  serpStartRound({ flip: true });
});

function selectSerpTier(tier) {
  serpTier = tier;
  setDifficulty("serp", tier);
  serpSetMode("bot"); // picking a tier leaves Pass & Play
}

// Mode toggle: "bot" (tier buttons lit) vs "pnp" (mode button lit). Mirrored
// across the hub card and the in-game mode row.
function serpSetMode(mode) {
  serpPnp = mode;
  setSerpMode(mode);
  for (const btn of serpPnpBtns) btn.setAttribute("aria-pressed", String(mode === "pnp"));
  for (const btn of serpDiffBtns) {
    if (btn.classList.contains("mode-btn")) continue;
    btn.setAttribute("aria-pressed", String(mode !== "pnp" && btn.dataset.tier === serpTier));
  }
}

// Enter a fresh two-human round and show it. Shared by the hub "Pass & Play"
// link (an <a href="#serp-pnp">, so the deep link is followable) and the hash
// deep-link boot path, keeping one entry point for the mode.
function serpEnterPnp() {
  serpSetMode("pnp");
  serpStartRound({ flip: false });
  show("serp");
}

for (const btn of serpPnpBtns) {
  btn.addEventListener("click", () => {
    play("menu");
    // The hub control is an anchor; it also moves the hash and a following
    // hashchange re-runs serpEnterPnp() idempotently (same mode, fresh round).
    serpEnterPnp();
  });
}

for (const btn of serpDiffBtns) {
  if (btn.classList.contains("mode-btn")) continue;
  const onGamePage = !!btn.closest(".serp-mode-row");
  btn.addEventListener("click", () => {
    play("menu");
    selectSerpTier(btn.dataset.tier);
    // In-game: the tier applies at once with a fresh round. On the hub the
    // next tile tap starts the round in the new mode (tileSerp handler).
    if (onGamePage) serpStartRound({ flip: false });
  });
}

serpSetMode(serpPnp);

// ---- Save & Resume: Serpents (DR-18 S-3) ----
// Bot-rematch rounds only: Pass & Play rows skip the save — two humans, one
// phone, short games, and the save schema is bot-rematch-shaped (documented
// in the DR-18 decisions). The slot snapshots on every move (human and bot),
// on nav-away, and when the tab hides or unloads; it clears on a win, a fresh
// round, or the Home Discard control. Serpents games carry no winner/draw
// flags, so "in progress" is getStatus(...).winner === null.
function saveSerp() {
  if (serpRoundPnp === "pnp") return;
  if (serpGetStatus(serpGame).winner !== null) {
    clearSlot("serpents");
    return;
  }
  if (serpSnapMoves.length === 0) return; // a fresh round is not a saved game
  writeSlot("serpents", createSerpSnapshot({
    moves: serpSnapMoves,
    streaks: serpStreaks,
    tier: serpTier,
    turn: serpGame.turn,
    startingPlayer: serpFirst,
  }));
}

function restoreSerp(snapshot) {
  const g = replaySnapshot(snapshot, GAME_API);
  if (!g || serpGetStatus(g).winner !== null) {
    clearSlot("serpents"); // corrupt, stale, or a replayed-finished round
    return false;
  }
  serpGame = g;
  serpSnapMoves = snapshot.moves.map((m) => ({ from: m.from, to: m.to }));
  serpMoves = serpSnapMoves.map((m) => m.to);
  serpStreaks = { X: snapshot.streaks.X, O: snapshot.streaks.O };
  serpFirst = snapshot.startingPlayer;
  selectSerpTier(snapshot.tier); // the resumed round keeps its difficulty tier
  serpRoundPnp = "bot"; // saved rounds are bot rematches (P&P never saves)
  serpSel = null;
  serpBotThinking = false;
  serpWasOver = false;
  // The bot owns blood: re-arm its turn like a live round; its render suffices.
  if (!serpBotTurn()) serpRender();
  return true;
}

// Tab-hide / unload safety net: snapshot whatever round is on screen, so a
// phone that swipes the tab away mid-match still leaves a Continue row. Each
// move already saves; this only covers the gap between two moves.
function saveActiveRound() {
  if (isActive(nav, "ttt")) saveTtt();
  if (isActive(nav, "cf4")) saveCf4();
  if (isActive(nav, "oth")) saveOth();
  if (isActive(nav, "serp")) saveSerp();
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") saveActiveRound();
});
window.addEventListener("beforeunload", saveActiveRound);

show("home");
render();
serpRender();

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
// DR-12: win/lose moment gate (see tttWasOver).
let cf4WasOver = false;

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

  if (scoreMoment && scoreMoment.game === "cf4") {
    renderScoreMoment(cf4StatusEl, "cf4", renderCf4);
  } else if (cf4Game.winner) {
    cf4StatusEl.textContent = `${sideName(cf4Game.winner)} connects four!`;
    cf4StatusEl.dataset.tone = "win";
  } else if (cf4Game.draw) {
    cf4StatusEl.textContent = "Draw — board full, no winner.";
    cf4StatusEl.dataset.tone = "draw";
  } else {
    cf4StatusEl.textContent = `${sideName(cf4Game.turn)}'s turn`;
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

  const cf4Over = Boolean(cf4Game.winner);
  if (cf4Over && !cf4WasOver) winMoment(cf4StatusEl);
  cf4WasOver = cf4Over;

  renderCf4SkullDrop();
}

// DR-12 S-2: the last dropped disc clots its column. A skull falls in from
// ABOVE the board (gravity + a tiny bounce), lands on the cell that just got
// filled, then leaves so the X or O shows. Render-side only; reduced-motion
// gated via fxEnabled (no drop animation, clot glow only).
// Fires once per move: cf4SkullShown counts moves already animated, so a
// re-render (bot thinking, toggles) never replays the drop.
let cf4SkullShown = 0;

function renderCf4SkullDrop() {
  if (cf4Moves.length <= cf4SkullShown) return;
  cf4SkullShown = cf4Moves.length;
  const col = cf4Moves[cf4Moves.length - 1];
  if (typeof col !== "number" || col < 0 || col >= CF4_COLS) return;
  // Drops stack bottom-up, so the last landed disc is the topmost filled cell
  // — the first free spot the skull stopped at, never blindly the bottom.
  const row = topmostFilledRow(cf4Game.board, col);
  if (row < 0) return;
  const cellEl = cf4BoardEl.children[cellIndex(row, col)];
  if (!cellEl || !cellEl.classList) return;
  cellEl.classList.add("cf4-drop");
  spawnCf4SkullDrop(cellEl, row);
}

function spawnCf4SkullDrop(cellEl, row) {
  const skull = document.createElement("div");
  skull.className = "cf4-skull-drop";
  skull.setAttribute("aria-hidden", "true");
  skull.style.width = `${cellEl.offsetWidth}px`;
  skull.style.height = `${cellEl.offsetHeight}px`;
  skull.style.left = `${cellEl.offsetLeft}px`;
  skull.style.top = `${cellEl.offsetTop}px`;
  // Start fully above the board (a little clearance on top) so the skull
  // reads as inserted into the board, like a real drop. Deeper rows fall
  // longer, so the fall takes longer too.
  skull.style.setProperty("--cf4-drop-from", `${-(cellEl.offsetTop + cellEl.offsetHeight + 18)}px`);
  skull.style.setProperty("--cf4-fall-ms", `${300 + row * 55}ms`);
  cf4BoardEl.appendChild(skull);
  if (!fxEnabled()) {
    skull.remove(); // reduced motion: clot glow only, no drop
    return;
  }
  skull.addEventListener("animationend", (event) => {
    if (event.animationName !== "cf4-skull-bounce") return; // wait until it rests
    skull.classList.add("cf4-skull-leave"); // leave so the X/O shows
    skull.addEventListener(
      "animationend",
      (exit) => {
        if (exit.animationName === "cf4-skull-leave") skull.remove();
      },
      { once: true },
    );
    // Safety net if the exit animation is killed (reduced-motion mid-round).
    setTimeout(() => skull.remove(), 600);
  });
}

function settleCf4(moveGame) {
  if (moveGame.winner) play("win");
  else if (moveGame.draw) play("draw");
  else play("move");
  if (moveGame.winner || moveGame.draw) {
    cf4Scores = recordCf4Outcome(cf4Scores, moveGame);
    cf4Streaks = recordResult(cf4Streaks, moveGame);
    recordHighScore("cf4", moveGame.winner ?? "draw", cf4BotMode);
    maybeScoreMoment("cf4", moveGame.winner ?? "draw", 0);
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
      saveCf4();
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
  saveCf4();
  renderCf4();
}

function recordCf4Match() {
  const result = cf4Game.winner ?? (cf4Game.draw ? "draw" : null);
  if (!result) return;
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "connect-four",
    result,
    moves: [...cf4Moves],
    mode: cf4BotMode ? TIER_LABEL[cf4Tier] : "Human vs Human",
    sides: resolveSides(cf4BotMode, displayName(identity)),
    avatar: identityAvatar,
  }));
}

function startCf4Round() {
  play("menu");
  scoreMoment = null; // an unclaimed score moment never survives a new round
  flipCoin((winner) => {
    cf4StartingPlayer = winner;
    cf4Game = createCf4Game(winner);
    cf4Moves = [];
    cf4SkullShown = 0;
    clearSlot("connect-four"); // a fresh round overwrites the old saved slot (D-1)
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

// ---- Save & Resume: Connect Four (DR-11 S-1/S-2) ----
function saveCf4() {
  if (cf4Game.winner || cf4Game.draw) {
    clearSlot("connect-four");
    return;
  }
  if (cf4Moves.length === 0) return; // a fresh round is not a saved game
  writeSlot("connect-four", createSnapshot({
    game: "connect-four",
    moves: cf4Moves,
    scores: cf4Scores,
    streaks: cf4Streaks,
    botMode: cf4BotMode,
    turn: cf4Game.turn,
    startingPlayer: cf4StartingPlayer,
  }));
}

function restoreCf4(snapshot) {
  const g = replaySnapshot(snapshot, GAME_API);
  if (!g) {
    clearSlot("connect-four");
    return false;
  }
  cf4Game = g;
  cf4Moves = [...snapshot.moves];
  cf4SkullShown = cf4Moves.length; // resumed moves never replay the skull drop
  cf4Scores = { X: snapshot.scores.X, O: snapshot.scores.O, draws: snapshot.scores.draws };
  cf4Streaks = { X: snapshot.streaks.X, O: snapshot.streaks.O };
  cf4BotMode = snapshot.botMode;
  cf4StartingPlayer = snapshot.startingPlayer;
  botThinking = false;
  cf4BotToggleEl.setAttribute("aria-pressed", String(cf4BotMode));
  cf4BotToggleEl.textContent = cf4BotMode ? "Play vs Bot: On" : "Play vs Bot: Off";
  if (cf4BotMode && cf4Game.winner === null && !cf4Game.draw && cf4Game.turn === "O") {
    // Bot owns O: re-arm its turn exactly like a live round.
    cf4BotTurn();
  }
  renderCf4();
  return true;
}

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
  serp: {
    snapshot: () => ({ game: serpGame }),
    step: (next) => {
      serpGame = next;
      demoSound(next);
      serpRender();
    },
    restore: (snap) => {
      serpGame = snap.game;
    },
    render: () => serpRender(),
    resumeBot: () => serpBotTurn(),
  },
};

// Move/win/draw feedback while a demo plays (read-only: no recording).
function demoSound(game) {
  // Serpents carries no winner/draw flags; the status call decides.
  if (game.kind === "serp") {
    play(serpGetStatus(game).winner ? "win" : "move");
  } else if (game.winner) play("win");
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
  if (key === "serp" && serpBotTimer) {
    clearTimeout(serpBotTimer);
    serpBotTimer = null;
    serpBotThinking = false;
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
const DEMO_KEYS = ["ttt", "cf4", "oth", "serp"];
function demoTier(key) {
  return key === "ttt" ? tttTier : key === "cf4" ? cf4Tier : key === "oth" ? othTier : serpTier;
}
for (const key of DEMO_KEYS) {
  const tier = demoTier(key);
  demoEls(key).xSel.value = tier;
  demoEls(key).oSel.value = tier;
}

for (const key of DEMO_KEYS) {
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
  restoreReplayHold();
  playNav();
  show("history");
}

function closeHistoryPage() {
  playNav();
  show("home");
}

// ---- Scores page navigation (DR-14 S-2) ----
const scoresBtn = document.getElementById("scores-btn");
const scoresBackBtn = document.getElementById("scores-back-btn");

function openScoresPage() {
  playNav();
  show("scores");
}

function closeScoresPage() {
  playNav();
  show("home");
}

// One top-5 table per game: rank, initials, score; an empty board shows the
// empty-state line. Initials go through escHtml (stored strings are unsanitized
// free text up to 3 chars, still escaped like the leaderboard names).
function renderScores() {
  for (const { key: game } of HIGHSCORE_GAMES) {
    const body = document.getElementById(`scores-body-${game}`);
    if (!body) continue;
    body.innerHTML = "";
    const table = highScores[game] ?? [];
    if (table.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = '<td class="hs-empty" colspan="3">No scores yet — play a round to start the board.</td>';
      body.appendChild(tr);
      continue;
    }
    table.forEach((entry, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="hs-rank">${i + 1}</td><td class="hs-name">${escHtml(entry.initials)}</td><td class="hs-wins">${entry.score}</td>`;
      body.appendChild(tr);
    });
  }
}

// Per-game Reset: clear only that game's entries, persist, re-render. No
// confirm dialog — same direct pattern as the in-game Reset Scores buttons.
for (const { key: game } of HIGHSCORE_GAMES) {
  const resetBtn = document.getElementById(`scores-reset-${game}`);
  if (!resetBtn) continue;
  resetBtn.addEventListener("click", () => {
    play("menu");
    highScores = resetTable(highScores, game);
    writeHighScores(highScores);
    renderScores();
  });
}


// A history replay is a preview: it swaps the live round state frame-by-frame,
// so a nav-away save could otherwise persist replay frames or clear a real
// saved slot. Hold the real round and restore it when the preview ends.
var replayHold = null; // var (not let): show("home") runs at boot before this line

function restoreReplayHold() {
  if (!replayHold) return;
  const hold = replayHold;
  replayHold = null;
  if (hold.kind === "ttt") {
    game = hold.state.game;
    tttMoves = hold.state.tttMoves;
    scores = hold.state.scores;
    streaks = hold.state.streaks;
    botMode = hold.state.botMode;
    startingPlayer = hold.state.startingPlayer;
    botThinking = hold.state.botThinking;
    render();
  } else if (hold.kind === "cf4") {
    cf4Game = hold.state.cf4Game;
    cf4Moves = hold.state.cf4Moves;
    cf4Scores = hold.state.cf4Scores;
    cf4Streaks = hold.state.cf4Streaks;
    cf4BotMode = hold.state.cf4BotMode;
    cf4StartingPlayer = hold.state.cf4StartingPlayer;
    botThinking = hold.state.botThinking;
    renderCf4();
  } else if (hold.kind === "serp") {
    serpGame = hold.state.serpGame;
    serpMoves = hold.state.serpMoves;
    serpSel = hold.state.serpSel;
    serpWasOver = hold.state.serpWasOver;
    serpBotThinking = hold.state.serpBotThinking;
    if (serpBotTimer) {
      clearTimeout(serpBotTimer);
      serpBotTimer = null;
    }
    serpRender();
    if (serpBotThinking) serpBotTurn(); // resume the interrupted blood move
  } else {
    othGame = hold.state.othGame;
    othMoves = hold.state.othMoves;
    othScores = hold.state.othScores;
    othStreaks = hold.state.othStreaks;
    othStartingPlayer = hold.state.othStartingPlayer;
    othPrevBoard = hold.state.othPrevBoard;
    othNote = hold.state.othNote;
    botThinking = hold.state.botThinking;
    othRender();
  }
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
    const gameLabel =
      match.game === "tic-tac-toe"
        ? "Tic-Tac-Toe"
        : match.game === "connect-four"
          ? "Connect Four"
          : match.game === "serp"
            ? "Serpents"
            : "Othello";
    // Attributed records show the winner's name ("Deli won"/"Rival won"); old
    // records without winnerName fall back to the bare "X win"/"O win".
    const resultLabel =
      match.result === "X"
        ? (match.winnerName ? `${match.winnerName} won` : "X win")
        : match.result === "O"
          ? (match.winnerName ? `${match.winnerName} won` : "O win")
          : "draw";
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
  const isCf4 = match.game === "connect-four";
  const isOth = match.game === "othello";
  const isSerp = match.game === "serp";
  show(isTtt ? "ttt" : isCf4 ? "cf4" : isSerp ? "serp" : "oth");
  // Hold the real round so the preview frames never corrupt it (DR-11).
  replayHold = isTtt
    ? { kind: "ttt", state: { game, tttMoves, scores, streaks, botMode, startingPlayer, botThinking } }
    : isSerp
      ? {
          kind: "serp",
          state: { serpGame, serpMoves, serpSel, serpWasOver, serpBotThinking },
        }
      : isCf4
      ? { kind: "cf4", state: { cf4Game, cf4Moves, cf4Scores, cf4Streaks, cf4BotMode, cf4StartingPlayer, botThinking } }
      : { kind: "oth", state: { othGame, othMoves, othScores, othStreaks, othStartingPlayer, othPrevBoard, othNote, botThinking } };
  let g;
  if (isSerp) {
    // Serpents history stores only destination cells and the opening side
    // alternates on rematch: start from a fresh board with the opening side
    // inferred from the first move, then step forward frame by frame.
    g = serpReplayStart(match.moves);
  } else if (isOth) {
    // Othello moves are only legal for the actual starting side, so infer the
    // coin-flip start from the first recorded move (moves-only replay).
    const first = match.moves[0];
    const start =
      flipsFor(createOthelloGame("X").board, Math.floor(first / 8), first % 8, "X").length > 0 ? "X" : "O";
    g = createOthelloGame(start);
  } else {
    g = isTtt ? createGame("X") : createCf4Game("X");
  }
  let i = 0;
  replayTimer = setInterval(() => {
    if (i >= match.moves.length) {
      clearInterval(replayTimer);
      replayTimer = null;
      restoreReplayHold();
      return;
    }
    const mv = match.moves[i];
    if (isOth) othPrevBoard = g.board;
    g = isTtt
      ? playMove(g, mv)
      : isCf4
        ? dropDisc(g, mv)
        : isSerp
          ? serpReplayStep(g, mv)
          : placeDisc(g, Math.floor(mv / 8), mv % 8);
    i++;
    if (isTtt) {
      game = g;
      render();
    } else if (isCf4) {
      cf4Game = g;
      renderCf4();
    } else if (isSerp) {
      serpGame = g;
      serpRender();
    } else {
      othGame = g;
      othRender();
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
scoresBtn.addEventListener("click", () => {
  playNav();
  show("scores");
});
scoresBackBtn.addEventListener("click", closeScoresPage);

// Dock: "Cabinet" returns to home from whatever page is open, else scrolls up.
const dockHomeBtn = document.getElementById("dock-home");
if (dockHomeBtn) {
  dockHomeBtn.addEventListener("click", () => {
    const backTargets = [
      ["history-page", "history-back-btn"],
      ["game-ttt", "ttt-home-btn"],
      ["game-cf4", "cf4-home-btn"],
      ["game-oth", "oth-home-btn"],
      ["game-serp", "serp-home-btn"],
    ];
    for (const [pageId, btnId] of backTargets) {
      const page = document.getElementById(pageId);
      if (page && !page.hidden) {
        document.getElementById(btnId)?.click();
        return;
      }
    }
    window.scrollTo({ top: 0 });
  });
}

loadHistory();
renderHistory();

othRender();

// Hash deep-link: opening the site on #othello (or #oth / #ttt / #tic-tac-toe
// / #cf4 / #connect-four / #history) lands straight on that page instead of
// the home intro, so a link (or a screenshot) can show a game board directly.
// #serp-save / #serp-continue seed a canned mid-game slot when none exists and
// land on Home, so the S-3 Continue row is on screen without playing a round.
function seedSerpShotSave() {
  if (readSlot("serpents")) return; // a real saved round always wins the seed
  writeSlot("serpents", createSerpShotSave());
}

// Scroll the saved-games section into the viewport. The row sits well below
// the hero + tiles on both widths, so without this a screenshot (or a first
// look) at the top of Home shows the hero and never the Continue row.
// Instant scroll on purpose: nothing animates, so a shot never catches half.
function revealSavedGames() {
  const el = savedGamesEl || document.getElementById("saved-games");
  if (!el || el.hidden) return;
  if (typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ block: "center" });
    return;
  }
  const box = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
  if (box) window.scrollTo({ top: Math.max(0, box.top + (window.scrollY || 0) - 80) });
}

// "#serp?mid" additionally seeds the board mid-play with a selected piece
// and a highlighted enemy, so the capture highlight is visible at a glance.
function serpSeedMidShot() {
  if (serpBotTimer) {
    clearTimeout(serpBotTimer);
    serpBotTimer = null;
  }
  serpGame = serpSeedMidPlay();
  const cap = serpLegalMoves(serpGame).find((m) => m.capture !== null);
  serpSel = cap ? cap.from : null;
  serpMoves = [];
  // Rebuild the save history from the seed's own moves (T-96): keeping the
  // previous round's pairs would make the next saveSerp() write stale moves
  // that replay to the wrong board. The seed replays from a fresh board with
  // bone opening, so pin the starting side to match.
  serpSnapMoves = serpSeedMidPlayMoves();
  serpFirst = "bone";
  serpBotThinking = false;
  serpWasOver = false;
  serpRender();
}

function applyHashDeepLink() {
  const deepLinkView = viewFromHash(window.location.hash, navViews);
  if (deepLinkView === "serp" && isSerpPnpHash(window.location.hash)) {
    // #serp-pnp / #pass-play: land straight on a fresh two-human round.
    serpEnterPnp();
  }
  const isShotSave = isSerpSaveHash(window.location.hash);
  if (isShotSave) {
    // #serp-save: seed the Continue-row shot, then Home (renderSaved shows it).
    seedSerpShotSave();
  }
  if (deepLinkView) show(deepLinkView);
  if (isShotSave && deepLinkView === "home") revealSavedGames();
  if (deepLinkView === "serp" && /[?&]mid\b/.test(window.location.hash)) {
    serpSeedMidShot();
  }
}
applyHashDeepLink();
// Same-page hash edits (no reload, e.g. the address bar changed in place)
// fire hashchange only — honour them too, not just the boot-time hash.
window.addEventListener("hashchange", applyHashDeepLink);

// DR-12: ambient shell fx — graveyard eyes follow the finger (reduced-motion gated).
initShellFx(window);
