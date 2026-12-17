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
import { createNav, go, isActive, isSerpPnpHash, isSerpSaveHash, viewFromHash, hashScrollTarget } from "./nav.js";
import { play, gamePlay, playCue, setMuted, isMuted } from "./sound.js";
import { createMusicPlayer, isMusicOn, setMusicOn } from "./music.js";
import { recordOutcome as recordLeaderboardOutcome, resolveSides, rankedRows, readLeaderboard, writeLeaderboard, RIVAL_NAME } from "./highscore.js";
import { readHighScores, writeHighScores, scoreFor, qualifies, insertScore, sanitizeInitials, resetTable } from "./highscores.js";
import { readIdentity, writeIdentity, displayName, initialsOf, isAvatar, DEFAULT_PLAYER_NAME } from "./identity.js";
import { ZOMBIE_PACK, PACK_IDS, PACK_PATH } from "./icons-pack.js";
import { readSeason, writeSeason, seasonIdFromDate, applySeasonRollover, seasonLabel } from "./season.js";
import { initGreeting } from "./greeting.js";
import { renderChampionShrine } from "./tombstone.js";
import { readDaily, writeDaily, refreshDaily, isDailyComplete, grantDailyReward, gameLabel, modeLabel, MODE_HVH } from "./daily.js";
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
import {
  createSvdGame,
  legalMoves as svdLegalMoves,
  applyMove as svdApplyMove,
  getStatus as svdGetStatus,
  tapAction as svdTapAction,
  resolveStuck as svdResolveStuckGame,
  isDark as svdIsDark,
  other as svdOther,
} from "./svd.js";
import { svdBotMove, SVD_BOT_DELAY_MS } from "./svd-bot.js";
import { getSvdMode, setSvdMode } from "./svd-mode.js";
import { createSpiderUi } from "./spider-ui.js";
import {
  createClock,
  formatClockMs,
  loadTimeControl,
  saveTimeControl,
} from "./svd-clock.js";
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
import {
  createGame as createZomGame,
  count as zomCount,
  open as zomOpen,
  toggleFlag as zomToggleFlag,
  infectionPct as zomInfectionPct,
  remaining as zomRemaining,
  demoLose as zomDemoLose,
} from "./zombie-sweep.js";
import { initShellFx, initZombieHops, initIdleLife, winMoment, fxEnabled, prefersReducedMotion, shake, burstAtElement } from "./fx.js";
import { renderTicker, dayRng, initCodewordFx, initTrophyPoke } from "./sparks.js";
import { initClutch } from "./clutch.js";
import { t, getLang, setLang, onLangChange } from "./i18n.js";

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
const gameVsd = document.getElementById("game-vsd");
const gameZom = document.getElementById("game-zom");
const gameSpi = document.getElementById("game-spi");
const homePageEl = document.getElementById("home-page");
const tileTtt = document.getElementById("tile-ttt");
const tileCf4 = document.getElementById("tile-cf4");
const tileOth = document.getElementById("tile-oth");
const tileSerp = document.getElementById("tile-serp");
const tileZom = document.getElementById("tile-zom");
const tileSvd = document.getElementById("tile-svd");
const tileSpi = document.getElementById("tile-spi");
const tttHomeBtn = document.getElementById("ttt-home-btn");
const cf4HomeBtn = document.getElementById("cf4-home-btn");
const othHomeBtn = document.getElementById("oth-home-btn");
const serpHomeBtn = document.getElementById("serp-home-btn");
const zomHomeBtn = document.getElementById("zom-home-btn");
const svdHomeBtn = document.getElementById("svd-home-btn");
const spiHomeBtn = document.getElementById("spi-home-btn");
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
  { id: "svd", type: "game" },
  { id: "zom", type: "game" },
  { id: "spi", type: "game" },
  { id: "history", type: "history" },
  { id: "scores", type: "scores" },
];
let nav = createNav(navViews);
// T-115: generative soundtrack — calm "crypt" theme on Home/Ledger/Scores,
// faster "hunt" theme in each game (own key per game). Silenced by the master
// Sound mute and the dock Music toggle; starts on the first tap (autoplay).
const music = createMusicPlayer({ isSilenced: () => isMuted() });

const viewEls = {
  home: homePageEl,
  ttt: gameTtt,
  cf4: gameCf4,
  oth: gameOth,
  serp: gameSerp,
  svd: gameVsd,
  zom: gameZom,
  spi: gameSpi,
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
  music.setView(view);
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
function gridPan(col, cols) {
  if (cols <= 1) return 0;
  return ((col / (cols - 1)) - 0.5) * 1.1;
}
// ---- Leaderboard (named, persistent) ----
const highscoreBody = document.getElementById("highscore-body");
let leaderboard = readLeaderboard();
// Game key -> dictionary key (`game.<key>`): display labels resolve via t()
// at render time, so the home leaderboard switches language instantly.
const HIGHSCORE_GAMES = [
  { key: "ttt" },
  { key: "cf4" },
  { key: "oth" },
  { key: "serp" },
  { key: "zom" },
  { key: "svd" },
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
  scoreMoment = { game, score, typed: null }; // typed: live initials draft, survives repaints (T-86)
  playCue("fanfare", game, { variant: "highscore", delay: 0.42 });
}

// Build the celebration UI into a game's status banner: text, an auto-
// uppercased 3-char initials input prefilled from the identity, Save, Cancel.
function renderScoreMoment(el, game, rerender) {
  const { score } = scoreMoment;
  el.dataset.tone = "score";
  el.innerHTML = "";
  const text = document.createElement("span");
  text.className = "score-moment-text";
  text.textContent = t("score.moment", { n: score });
  const input = document.createElement("input");
  input.className = "score-initials-input";
  input.type = "text";
  input.maxLength = 3;
  input.autocomplete = "off";
  input.setAttribute("aria-label", t("score.initials"));
  // The draft lives on the moment, not the input: a repaint (e.g. a language
  // switch via repaintAll) rebuilds the banner and must not discard typing.
  input.value = scoreMoment.typed !== null ? scoreMoment.typed : sanitizeInitials(initialsOf(identity));
  input.addEventListener("input", () => {
    input.value = sanitizeInitials(input.value);
    if (scoreMoment) scoreMoment.typed = input.value;
  });
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "score-save-btn";
  saveBtn.textContent = t("btn.save");
  saveBtn.addEventListener("click", () => {
    play("fanfare", null, undefined, game, { variant: "save" });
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
  cancelBtn.textContent = t("btn.cancel");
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
  if (dailyModeEl) dailyModeEl.textContent = modeLabel(daily.mode) || "—";
  if (dailyStateEl) {
    dailyStateEl.textContent = daily.done ? t("daily.state.done") : t("daily.state.open");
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
  playCue("fanfare", daily.game, { variant: "daily", delay: 0.52 });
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

// ---- Champion tombstone (DR-20 S-3) ----
// The stone between the leaderboard and the trophy shelf: crowned -> name +
// week, tap opens the epitaph dialog; no champion -> empty soil. Rendered on
// every repaint so the language switch swaps its strings too.
const championTombEl = document.getElementById("champion-tomb");

function renderChampion() {
  if (!championTombEl) return;
  renderChampionShrine(window, championTombEl, { season, highScores });
}

function renderAchievements() {
  if (!trophyShelfEl) return;
  trophyShelfEl.innerHTML = "";
  for (const badge of BADGES) {
    const earned = achievements.unlocked.includes(badge.id);
    const el = document.createElement("div");
    el.className = "trophy" + (earned ? " trophy-earned" : " trophy-locked");
    el.setAttribute("role", "img");
    const badgeName = t(badge.label);
    el.setAttribute(
      "aria-label",
      earned ? t("ach.aria.unlocked", { name: badgeName }) : t("ach.aria.locked", { name: badgeName }),
    );
    if (earned) {
      // Inline SVG trophy mark (project rule: procedural marks only, no emoji).
      el.innerHTML = `<svg class="trophy-icon" viewBox="0 0 24 24" aria-hidden="true"><g style="stroke: var(--x)" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h12v6a6 6 0 0 1-12 0V6Z"/><path d="M6 6H4a2.5 2.5 0 0 0 0 5h2M18 6h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M12 15v4M9.5 19h5"/></g></svg>`;
    } else {
      el.innerHTML = `<span class="trophy-lock">?</span>`;
    }
    const name = document.createElement("span");
    name.className = "trophy-name";
    name.textContent = badgeName;
    const desc = document.createElement("span");
    desc.className = "trophy-desc";
    desc.textContent = t(badge.desc);
    el.append(name, desc);
    trophyShelfEl.appendChild(el);
  }
}

// Player names are user input, so escape them before injecting HTML.
// The fixed canonical values "Rival" and "Player" (the default name) are
// stored as-is and read translated at display time while records keep the
// canonical name (DR-17 S-2).
function displayPlayer(name) {
  if (name === RIVAL_NAME) return t("lbl.rival");
  if (name === DEFAULT_PLAYER_NAME) return t("profile.default");
  return name;
}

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
  for (const { key } of HIGHSCORE_GAMES) {
    const label = t(`game.${key}`);
    const rows = rankedRows(leaderboard, key);
    if (rows.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-empty" colspan="4">—</td>`;
      highscoreBody.appendChild(tr);
    } else {
      any = true;
      for (const row of rows) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td class="hs-game">${label}</td><td class="hs-rank">${row.rank}</td><td class="hs-name">${escHtml(displayPlayer(row.name))}</td><td class="hs-wins">${row.wins}</td><td class="hs-draws">${row.draws}</td>`;
        highscoreBody.appendChild(tr);
      }
    }
  }
  if (!any) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="hs-empty" colspan="5">${t("board.empty")}</td>`;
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
tileZom.addEventListener("click", () => { play("enter"); show("zom"); });
tileSvd.addEventListener("click", () => { play("enter"); show("svd"); });
tileSpi.addEventListener("click", () => { play("enter"); show("spi"); });
tttHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
cf4HomeBtn.addEventListener("click", () => { playNav(); show("home"); });
othHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
serpHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
zomHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
svdHomeBtn.addEventListener("click", () => { playNav(); show("home"); });
spiHomeBtn.addEventListener("click", () => { playNav(); show("home"); });

// ---- Spider Solitaire (DR-23) ----
// Registration only: the whole game lives in src/spider-ui.js (D6). The UI
// mounts its start screen / board into #game-spi and re-paints on language
// change; app.js owns the view, the tile and the deep links.
const spiderUi = createSpiderUi({
  root: gameSpi,
  i18n: { t, onLangChange },
  play,
  onWin: () => {},
});
spiderUi.mount();

// ---- Player identity (name + avatar, persistent) ----
// One local identity lives in localStorage (key "brutest-identity"). Setup is
// optional and skippable: the prompt is a banner, never a gate, and an unset
// identity renders the default "Player" label everywhere.
const identityPromptEl = document.getElementById("identity-prompt");
const identitySkipBtn = document.getElementById("identity-skip-btn");
const profileAvatarEl = document.getElementById("profile-avatar");
const profileNameEl = document.getElementById("profile-name");
const identitySaveBtn = document.getElementById("identity-save-btn");
const profileCardEl = document.getElementById("profile");
const profileFieldsEl = document.querySelector(".profile-fields");
const topNameEl = document.getElementById("top-name");
const topAvatarEl = document.getElementById("top-avatar");
const whoChipEl = document.getElementById("who-chip");

let identity = readIdentity();
let identityAvatar = isAvatar(identity.avatar) ? identity.avatar : "initials";
let promptDismissed = false;

// Procedural avatar marks only — initials text or inline bone/blood SVG, no
// emoji or AI-generated imagery per project rules.
const AVATAR_MARKS = {
  initials: (initials) => `<span class="avatar-initials">${initials}</span>`,
  bone: `<svg class="avatar-svg" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><g style="stroke: var(--o)" fill="none" stroke-width="5" stroke-linecap="round"><rect x="12" y="19" width="24" height="10" rx="4"/><circle cx="12" cy="16" r="6"/><circle cx="36" cy="16" r="6"/><circle cx="12" cy="32" r="6"/><circle cx="36" cy="32" r="6"/></g></svg>`,
  blood: `<svg class="avatar-svg" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path style="fill: var(--o)" d="M24 6 C33 18 39 26 39 33 a15 15 0 0 1 -30 0 C9 26 15 18 24 6 Z"/></svg>`,
};

function avatarMarkup(avatar, opts = {}) {
  if (PACK_IDS.has(avatar)) {
    // Zombie-pack mark (DR-22): CSS-masked SVG, recolored with the palette
    // like the Othello tokens. Path is root-relative — ships in dist/ too.
    const path = PACK_PATH(avatar);
    const cls = opts.small ? "avatar-mark top-avatar-mark" : "avatar-mark";
    return `<span class="${cls}" style="mask-image:url(${path});-webkit-mask-image:url(${path})"></span>`;
  }
  if (avatar === "initials") {
    return AVATAR_MARKS.initials(initialsOf({ name: opts.name }));
  }
  return AVATAR_MARKS[avatar]; // legacy bone/blood stored identities
}

function renderAvatar() {
  if (!profileAvatarEl) return;
  const previewName = profileNameEl ? profileNameEl.value : identity.name;
  profileAvatarEl.innerHTML = avatarMarkup(identityAvatar, { name: previewName });
}

function renderIdentity() {
  if (topNameEl) topNameEl.textContent = humanName();
  // T-116: the top-right user icon carries the picked avatar — the pack mark
  // (or initials), not the initials-only chip of the old top bar.
  if (topAvatarEl) topAvatarEl.innerHTML = avatarMarkup(identityAvatar, { name: identity.name, small: true });
  const hasIdentity = identity.name.trim() !== "";
  if (identityPromptEl) identityPromptEl.hidden = hasIdentity || promptDismissed;
  if (profileNameEl) profileNameEl.value = identity.name;
  for (const btn of avatarCellEls) {
    btn.setAttribute("aria-pressed", String(btn.dataset.avatar === identityAvatar));
  }
  renderAvatar();
}

// ---- Zombie icon pack picker (DR-22, reworked in T-116) ----
// The grid lives in the pack menu overlay (opened by the Zombie-pack button)
// instead of an inline scrolling row. Manifest-driven: one button per
// ZOMBIE_PACK entry, built at boot, with an "Initials" cell first so the
// default mark stays reachable. A click applies instantly AND persists (the
// menu closes on pick); unknown stored ids fall back to initials, so no cell
// can be pre-pressed.
const iconGridEl = document.getElementById("icon-grid");
const packCountEl = document.getElementById("pack-count");
const packMenuEl = document.getElementById("pack-menu");
const packOpenBtn = document.getElementById("pack-open-btn");
const packCloseBtn = document.getElementById("pack-menu-close");
const packBackdropEl = document.querySelector(".pack-menu-backdrop");
const avatarCellEls = [];
let initialsCellLabelEl = null;
let packMenuOpen = false;

function persistIdentity() {
  const name = profileNameEl ? profileNameEl.value.trim() : identity.name;
  identity = writeIdentity({
    name,
    avatar: identityAvatar,
    createdAt: identity.createdAt || new Date().toISOString(),
  });
}

function setPackMenu(open) {
  packMenuOpen = open;
  packMenuEl.hidden = !open;
  // Focus contract: entering the dialog lands on Close (first stop), leaving
  // returns to the button that opened it.
  if (open) packCloseBtn.focus();
  else packOpenBtn.focus();
}

function applyAvatar(id) {
  identityAvatar = id;
  persistIdentity();
  renderIdentity();
  renderScoreLabels();
  if (packMenuOpen) setPackMenu(false);
}

if (iconGridEl) {
  // Initials first: the default mark stays one click away without the old
  // Initials/Bone/Blood label buttons (T-116).
  const ini = document.createElement("button");
  ini.type = "button";
  ini.className = "icon-cell icon-cell-initials";
  ini.dataset.avatar = "initials";
  const iniLabel = t("hub.profile.avatar.initials");
  ini.setAttribute("title", iniLabel);
  ini.setAttribute("aria-label", iniLabel);
  ini.setAttribute("aria-pressed", "false");
  initialsCellLabelEl = document.createElement("span");
  initialsCellLabelEl.className = "icon-cell-initials-label";
  initialsCellLabelEl.textContent = iniLabel;
  ini.appendChild(initialsCellLabelEl);
  ini.addEventListener("click", () => {
    // T-115 sound overhaul: the toggle blip (on-state) carries the pick.
    playCue("menu", null, { variant: "toggle", on: true });
    applyAvatar("initials");
  });
  iconGridEl.appendChild(ini);
  avatarCellEls.push(ini);

  for (const { id, name } of ZOMBIE_PACK) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon-cell";
    btn.dataset.avatar = id;
    btn.setAttribute("title", name);
    btn.setAttribute("aria-label", name);
    btn.setAttribute("aria-pressed", "false");
    const mask = document.createElement("span");
    mask.className = "icon-mask";
    mask.style.maskImage = `url("${PACK_PATH(id)}")`;
    mask.style.webkitMaskImage = `url("${PACK_PATH(id)}")`;
    btn.appendChild(mask);
    btn.addEventListener("click", () => {
      playCue("menu", null, { variant: "toggle", on: true });
      applyAvatar(id);
    });
    iconGridEl.appendChild(btn);
    avatarCellEls.push(btn);
  }
}

packOpenBtn.addEventListener("click", () => {
  play("menu");
  setPackMenu(true);
});
packCloseBtn.addEventListener("click", () => {
  play("menu");
  setPackMenu(false);
});
packBackdropEl.addEventListener("click", () => setPackMenu(false));
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && packMenuOpen) setPackMenu(false);
});

// The count badge carries the live manifest length ({count} interpolation),
// so it cannot drift from the grid. Repainted on language change.
function paintPackCount() {
  if (packCountEl) packCountEl.textContent = t("hub.profile.pack.count", { count: ZOMBIE_PACK.length });
  if (initialsCellLabelEl) {
    const label = t("hub.profile.avatar.initials");
    initialsCellLabelEl.textContent = label;
    const cell = initialsCellLabelEl.parentElement;
    if (cell) {
      cell.setAttribute("title", label);
      cell.setAttribute("aria-label", label);
    }
  }
}
paintPackCount();

// ---- Collapsible profile card (T-116) ----
// Once saved, the card folds down to its head so it never crowds the hub; the
// top-right name/icon chip toggles it back open (from any view).
function setProfileCollapsed(collapsed) {
  profileCardEl.classList.toggle("collapsed", collapsed);
  if (profileFieldsEl) profileFieldsEl.hidden = collapsed;
}
const profileSaved = () => identity.name.trim() !== "";
setProfileCollapsed(profileSaved());

whoChipEl.addEventListener("click", () => {
  play("menu");
  show("home");
  const collapsed = profileCardEl.classList.contains("collapsed");
  setProfileCollapsed(!collapsed);
  if (!profileCardEl.classList.contains("collapsed")) profileCardEl.scrollIntoView({ block: "start" });
});

identitySaveBtn.addEventListener("click", () => {
  // T-115 sound overhaul: the save fanfare, profile variant (develop side of
  // the T-118 merge), with T-116's fold-away behaviour.
  playCue("fanfare", null, { variant: "profile" });
  persistIdentity();
  renderIdentity();
  renderScoreLabels();
  // T-116: saving folds the card away; the top-right chip brings it back.
  setProfileCollapsed(true);
});

identitySkipBtn.addEventListener("click", () => {
  play("menu");
  promptDismissed = true;
  renderIdentity();
});

// ---- Name attribution (DR-9 S-3) ----
// Status banners and score-card labels name the human side (X) from the
// identity; the O side keeps its generic "Player O" label. History rows use
// the attributed winnerName instead ("<name> won" vs "Rival won").
// Status banners and score-card labels name the human side (X) from the
// identity; the O side keeps its generic "Player O" label. History rows use
// the attributed winnerName instead ("<name> won" vs "Rival won").
function humanName() {
  const name = identity.name.trim();
  return name || t("profile.default");
}

function sideName(side) {
  return side === "X" ? humanName() : t("score.player-o");
}

function renderScoreLabels() {
  for (const root of [gameTtt, gameCf4, gameOth]) {
    if (!root) continue;
    const xScore = root.querySelector(".score-val.accent-x");
    if (xScore) {
      const label = xScore.closest(".score-card")?.querySelector(".score-label");
      if (label) (label.firstElementChild ?? label).textContent = humanName();
    }
    const oScore = root.querySelector(".score-val.accent-o");
    if (oScore) {
      const label = oScore.closest(".score-card")?.querySelector(".score-label");
      // TTT's O label wraps #ttt-o-label + the zombie avatar svg: write into
      // the inner element so this never detaches the skin elements (DR-17 QA).
      // #ttt-o-label itself is owned by renderZombieSkin (Zombie vs Player O
      // by bot mode), so repaint order can never clobber it (DR-17 QA r2).
      const target = label ? (label.firstElementChild ?? label) : null;
      if (target && target !== tttOLabelEl) target.textContent = t("score.player-o");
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
const musicToggleEl = document.getElementById("music-toggle");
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

// Boot paint — after the zombie-skin elements exist, because
// renderScoreLabels defers the TTT O label to renderZombieSkin.
renderIdentity();
renderScoreLabels();
// Canonical stored mode values (match records/daily), never displayed raw:
// modeLabel() maps them to t() keys at render time (DR-17 S-2).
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
  if (tttOLabelEl) tttOLabelEl.textContent = botMode ? t("score.zombie") : t("score.player-o");
  if (tttZombieAvatarEl) tttZombieAvatarEl.hidden = !botMode;
}

function render() {
  boardEl.innerHTML = "";
  game.board.forEach((cell, idx) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell";
    button.setAttribute("aria-label", t("cell.aria", { n: idx + 1 }));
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
    statusEl.textContent = t("status.win", { side: sideName(game.winner) });
    statusEl.dataset.tone = "win";
  } else if (game.draw) {
    statusEl.textContent = t("status.draw");
    statusEl.dataset.tone = "draw";
  } else {
    statusEl.textContent = t("status.turn", { side: sideName(game.turn) });
    statusEl.dataset.tone = "active";
  }

  scoreXEl.textContent = String(scores.X);
  scoreOEl.textContent = String(scores.O);
  scoreDrawsEl.textContent = String(scores.draws);

  streakXEl.hidden = streaks.X < 2;
  streakOEl.hidden = streaks.O < 2;
  if (streaks.X >= 2) streakXEl.textContent = t("streak.x", { n: streaks.X });
  if (streaks.O >= 2) streakOEl.textContent = t("streak.x", { n: streaks.O });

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
  label.textContent = t("coin.pick");
  overlay.hidden = false;
  coin.style.animation = "none";
  void coin.offsetWidth; // restart the tumble
  coin.style.animation = `coin-tumble ${duration}ms linear`;
  playCue("coin", null, { phase: "toss" });

  coinTimer = setTimeout(() => {
    coinTimer = null;
    coin.style.animation = "";
    face.textContent = winner;
    label.textContent = t("coin.start", { p: winner });
    coin.classList.add("coin-land");
    coin.classList.add(winner === "X" ? "land-x" : "land-o");
    playCue("coin", null, { phase: "land", winner });
    setTimeout(() => {
      overlay.hidden = true;
      onResult(winner);
    }, 420);
  }, duration);
}

function settleTtt(moveGame, moveIdx = null) {
  // In bot mode the human is X: a bot win is a defeat, not a celebration.
  if (moveGame.winner) gamePlay(botMode && moveGame.winner === "O" ? "loss" : "win", "ttt");
  else if (moveGame.draw) gamePlay("draw", "ttt");
  else {
    const pan = typeof moveIdx === "number" ? gridPan(moveIdx % 3, 3) : 0;
    const side = moveGame.turn === "X" ? "O" : "X";
    playCue("move", "ttt", { pan, side, tension: infectionLevel(moveGame) / 100 });
  }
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
      settleTtt(game, botIdx);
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
  settleTtt(game, index);
  tttBotTurn();
  saveTtt();
  render();
}

function addMatch(match) {
  history = recordMatch(history, match);
  persistHistory();
  evaluateDaily(match);
  const prevUnlocked = achievements.unlocked.length;
  achievements = evaluateMatch(achievements, match);
  if (achievements.unlocked.length > prevUnlocked) {
    playCue("fanfare", null, { variant: "badge", delay: 0.68 });
  }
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
    mode: botMode ? TIER_LABEL[tttTier] : MODE_HVH,
    sides: resolveSides(botMode, displayName(identity)),
    avatar: identityAvatar,
  }));
}

function startTttRound({ skipMenu = false } = {}) {
  if (!skipMenu) play("menu");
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

newRoundBtn.addEventListener("click", () => startTttRound());

resetScoresBtn.addEventListener("click", () => {
  playCue("menu", null, { variant: "reset" });
  scores = createScoreboard();
  streaks = createStreak();
  startTttRound({ skipMenu: true });
});

function renderMute(muted) {
  muteToggleEl.setAttribute("aria-pressed", String(muted));
  muteToggleEl.setAttribute(
    "aria-label",
    muted ? t("dock.sound.aria.on") : t("dock.sound.aria"),
  );
}

muteToggleEl.addEventListener("click", () => {
  const muted = !isMuted();
  setMuted(muted);
  renderMute(muted);
  music.sync();
  if (!muted) playCue("menu", null, { variant: "toggle", on: true }); // confirmation blip when sound comes back on
});

// ---- Initial mute state from persisted storage ----
renderMute(isMuted());

// ---- Music toggle (T-115) ----
function renderMusic(on) {
  musicToggleEl.setAttribute("aria-pressed", String(on));
  musicToggleEl.setAttribute("aria-label", on ? t("dock.music.aria") : t("dock.music.aria.on"));
}

musicToggleEl.addEventListener("click", () => {
  const on = setMusicOn(!isMusicOn());
  renderMusic(on);
  music.sync();
  if (on) playCue("menu", null, { variant: "toggle", on: true });
});

renderMusic(isMusicOn());

botToggleEl.addEventListener("click", () => {
  botMode = !botMode;
  playCue("menu", null, { variant: "toggle", on: botMode });
  botToggleEl.setAttribute("aria-pressed", String(botMode));
  botToggleEl.textContent = botMode ? t("bot.on") : t("bot.off");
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
  botToggleEl.textContent = botMode ? t("bot.on") : t("bot.off");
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
// Pass note stores side codes as { a: skipped, b: mover }; names resolve at
// paint time (othPassText) so a language switch re-translates a live
// mid-game note instead of freezing stale strings (DR-17 QA r2).
let othNote = null;
let othTier = getDifficulty("oth");
let othBotMode = false;
let othBotThinking = false;
// DR-12: win/lose moment gate (see tttWasOver).
let othWasOver = false;
let othBotTimer = null;
let othMoves = [];

// Paint the pass banner from the stored side codes, resolving names through
// sideName at render time (DR-17 QA r2). Caller guards on othNote.
function othPassText() {
  return t("oth.pass", { a: sideName(othNote.a), b: sideName(othNote.b) });
}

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
    button.setAttribute("aria-label", t("cell.aria.rc", { r: row + 1, c: col + 1 }));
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
    othStatusEl.textContent = t("oth.status.win", {
      side: sideName(othGame.winner),
      hi: Math.max(x, o),
      lo: Math.min(x, o),
    });
    othStatusEl.dataset.tone = "win";
  } else if (othGame.draw) {
    othStatusEl.textContent = t("oth.status.draw", { n: x });
    othStatusEl.dataset.tone = "draw";
  } else {
    othStatusEl.textContent = othNote
      ? othPassText()
      : t("status.turn", { side: sideName(othGame.turn) });
    othStatusEl.dataset.tone = "active";
  }

  othScoreXEl.textContent = String(othScores.X);
  othScoreOEl.textContent = String(othScores.O);
  othScoreDrawsEl.textContent = String(othScores.draws);

  othStreakXEl.hidden = othStreaks.X < 2;
  othStreakOEl.hidden = othStreaks.O < 2;
  if (othStreaks.X >= 2) othStreakXEl.textContent = t("streak.x", { n: othStreaks.X });
  if (othStreaks.O >= 2) othStreakOEl.textContent = t("streak.x", { n: othStreaks.O });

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
  const flips = flipsFor(othGame.board, row, col, mover).length;
  const pan = gridPan(col, 8);
  const next = placeDisc(othGame, row, col);
  othPrevBoard = othGame.board;
  othGame = next;
  othNote = null;
  othMoves.push(row * 8 + col);

  if (othGame.winner || othGame.draw) {
    othScores = recordOthelloOutcome(othScores, othGame);
    othStreaks = recordResult(othStreaks, othGame);
    recordHighScore("oth", othGame.winner ?? "draw", othBotMode);
    maybeScoreMoment("oth", othGame.winner ?? "draw", discCount(othGame.board, "X"));
    recordOthMatch();
    if (othGame.winner) gamePlay(othBotMode && othGame.winner === "O" ? "loss" : "win", "oth");
    else gamePlay("draw", "oth");
  } else {
    playCue("move", "oth", { flips, pan, side: mover });
  }
  if (!(othGame.winner || othGame.draw) && othGame.turn === mover) {
    const skipped = mover === "X" ? "O" : "X";
    othNote = { a: skipped, b: mover };
    playCue("pass", "oth", { pan, delay: 0.24 });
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
    mode: othBotMode ? TIER_LABEL[othTier] : MODE_HVH,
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
  othNote = null;
  othMoves = [];
  clearSlot("othello"); // a fresh round overwrites the old saved slot (D-1)
  othRender();
  othBotTurn();
  othRender();
});

othResetScoresBtn.addEventListener("click", () => {
  playCue("menu", null, { variant: "reset" });
  scoreMoment = null;
  othScores = createOthelloScoreboard();
  othStreaks = createStreak();
  othStartingPlayer = "X";
  othGame = createOthelloGame("X");
  othPrevBoard = null;
  othNote = null;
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
  othNote = null;
  if (!(othGame.winner || othGame.draw)) {
    const mover = othGame.turn;
    const skipped = mover === "X" ? "O" : "X";
    if (legalMoves(othGame.board, skipped).length === 0) {
      othNote = { a: skipped, b: mover };
    }
  }
  othBotMode = snapshot.botMode;
  othBotThinking = false;
  othBotToggleEl.setAttribute("aria-pressed", String(othBotMode));
  othBotToggleEl.textContent = othBotMode ? t("bot.on") : t("bot.off");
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

// DR-20 S-4: the zombie clutch. Under `.clutch` each guard holds its saved
// row: guard tap = the row's Continue, Discard = a tug (round persists).
// Drop `.clutch` on #saved-games and tugRow defers to plain discard.
const clutch = initClutch(savedGamesEl, {
  reducedMotion: () => prefersReducedMotion(),
});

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
  if (clutch.tugRow(savedTttEl)) return;
  playCue("menu", null, { variant: "reset" });
  clearSlot("tic-tac-toe");
  renderSaved();
});
discardCf4Btn.addEventListener("click", () => {
  if (clutch.tugRow(savedCf4El)) return;
  playCue("menu", null, { variant: "reset" });
  clearSlot("connect-four");
  renderSaved();
});
discardOthBtn.addEventListener("click", () => {
  if (clutch.tugRow(savedOthEl)) return;
  playCue("menu", null, { variant: "reset" });
  clearSlot("othello");
  renderSaved();
});
discardSerpBtn.addEventListener("click", () => {
  if (clutch.tugRow(savedSerpEl)) return;
  playCue("menu", null, { variant: "reset" });
  clearSlot("serpents");
  renderSaved();
});

othBotToggleEl.addEventListener("click", () => {
  othBotMode = !othBotMode;
  playCue("menu", null, { variant: "toggle", on: othBotMode });
  othBotToggleEl.setAttribute("aria-pressed", String(othBotMode));
  othBotToggleEl.textContent = othBotMode ? t("bot.on") : t("bot.off");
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

// Side names resolve through the dictionaries (T-99): "Bone"/"Ossa",
// "Blood"/"Sangue" follow the live language.
function serpSideName(side) {
  return t(side === "bone" ? "serp.side.bone" : "serp.side.blood");
}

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
    button.setAttribute("aria-label", t("cell.aria.rc", { r: Math.floor(screen / 8), c: screen % 8 }));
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
  serpChipTurnEl.textContent = serpSideName(turnSide);
  serpChipTurnEl.dataset.side = turnSide;
  // P&P turn band (mockup-pass-play): "NOW MOVING <side>", colored per side,
  // visible while the two-human game runs and hidden on the win band.
  const bandOn = pnp && !over;
  serpTurnBandEl.hidden = !bandOn;
  if (bandOn) {
    serpTurnBandEl.dataset.side = turnSide;
    serpTurnSideEl.textContent = serpSideName(turnSide);
  }
  serpChipBoneEl.textContent = String(status.counts.bone);
  serpChipBloodEl.textContent = String(status.counts.blood);
  serpChipStreakEl.hidden = pnp || serpStreaks.X < 2; // P&P never feeds streaks
  if (!pnp && serpStreaks.X >= 2) serpChipStreakEl.textContent = t("streak.x", { n: serpStreaks.X });

  if (!pnp && scoreMoment && scoreMoment.game === "serp") {
    renderScoreMoment(serpStatusEl, "serp", serpRender);
  } else if (over) {
    const band = t(status.reason === "eliminated" ? "serp.band.eliminated" : "serp.band.breakthrough");
    const who = serpSideName(status.winner);
    serpStatusEl.textContent = t("serp.status.win", { side: who, reason: band.toLowerCase() });
    serpStatusEl.dataset.tone = status.winner === "bone" ? "win" : "draw";
    serpWinBandEl.hidden = false;
    serpWinBandEl.dataset.side = status.winner;
    serpBandTextEl.textContent = band;
  } else if (pnp) {
    serpStatusEl.textContent = t("serp.status.turn", { side: serpSideName(turnSide) });
    serpStatusEl.dataset.tone = "active";
    serpWinBandEl.hidden = true;
  } else {
    serpStatusEl.textContent =
      serpGame.turn === "bone"
        ? t("serp.status.turn", { side: serpSideName("bone") })
        : t("serp.status.blood-thinking");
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
  const prevSel = serpSel;
  const tap = serpTapAction(serpGame, serpSel, idx, mySide);
  serpSel = tap.sel;
  if (tap.move) {
    serpPlay(tap.move);
    return;
  }
  if (tap.sel !== prevSel) {
    playCue("select", "serp", {
      deselect: tap.sel === null,
      pan: gridPan(idx % 8, 8),
    });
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
  const mover = serpGame.turn;
  serpGame = next;
  serpSel = null;
  serpMoves.push(mv.to);
  serpSnapMoves.push({ from: mv.from, to: mv.to });
  const pan = gridPan(mv.to % 8, 8);
  if (mv.capture !== null) playCue("capture", "serp", { pan, side: mover });
  else playCue("move", "serp", { pan, side: mover });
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
  // Human is the bone side: a bot win is a defeat, not a celebration.
  gamePlay(status.winner === "bone" ? "win" : "loss", "serp");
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
  gamePlay("win", "serp");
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
      const pan = gridPan(mv.to % 8, 8);
      if (mv.capture !== null) playCue("capture", "serp", { pan, side: "blood" });
      else playCue("move", "serp", { pan, side: "blood" });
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

// ---- Scacchi vs Dama (DR-21 S-1 duel, S-2 clock) ----
// Hot-seat duel on one board: chess army vs checkers discs, coin-flip opener,
// asymmetric wins (chess: wipe every disc; dama: capture the King). The S-2
// chess clock (src/svd-clock.js) runs both panels, flag fall = loss; the time
// control is picked pre-match and remembered. S-3: the greedy bot owns the
// Draughts side behind a Bot/Pass & Play toggle, and bot wins land on the
// high-score board; no save slot
// (D7 defers save & resume).
const svdBoardEl = document.getElementById("svd-board");
const svdStatusEl = document.getElementById("svd-status");
const svdCoinEl = document.getElementById("svd-coin");
const svdChipTurnEl = document.getElementById("svd-chip-turn");
const svdChipMoveEl = document.getElementById("svd-chip-move");
const svdChipChessEl = document.getElementById("svd-chip-chess");
const svdChipDamaEl = document.getElementById("svd-chip-dama");
const svdWinBandEl = document.getElementById("svd-win-band");
const svdBandTextEl = document.getElementById("svd-band-text");
const svdNewBtn = document.getElementById("svd-new-btn");
const svdClockChessEl = document.getElementById("svd-clock-chess");
const svdClockDamaEl = document.getElementById("svd-clock-dama");
const svdClockChessMsEl = document.getElementById("svd-clock-chess-ms");
const svdClockDamaMsEl = document.getElementById("svd-clock-dama-ms");
const svdTimeBtns = [...document.querySelectorAll("#svd-time .time-btn")];
const svdModeBtns = [...document.querySelectorAll("#svd-mode .mode-btn")];

// Chess glyph set (Apple Symbols): the pieces are bone figures on the board.
const SVD_GLYPHS = { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♘", P: "♟" };

let svdGame = createSvdGame();
let svdSel = null; // selected piece index, or null
let svdMoves = []; // encoded plies (from * 64 + to) for the history row (T-114)
let svdPassNote = null; // side that sealed & passed, or "stalled" when both are (T-114)
let svdWasOver = false; // win/lose moment gate (DR-12)

// S-2 The Clock: the remembered time control (default 5+0), the live clock,
// and the last tick stamp. One interval (below) drives both panels.
let svdClockTc = loadTimeControl(localStorage);
let svdClock = createClock(svdClockTc);
let svdClockLast = null;

// S-3 The Bot: human always plays CHESS (bottom); the bot owns DAMA. The mode
// ("bot" | "pnp") persists under its own storage key and a mode change
// re-deals the match. svdBotTimer paces the bot ~SVD_BOT_DELAY_MS behind the
// human; chain links re-arm through the same timer.
let svdMode = getSvdMode();
let svdBotTimer = null;
// T-117: the bot never hops during a replay — the frames are a preview, and
// a stray svdPlay would mutate them (and touch the real clock's increment).
// The hop simply resumes after the restore (restoreReplayHold -> svdMaybeBot).
const svdBotTurnNow = () =>
  svdMode === "bot" &&
  replayTimer === null &&
  svdGetStatus(svdGame).winner === null &&
  svdClock.flagFallen() === null &&
  svdGame.turn === "dama";

function svdSyncTimePicker() {
  for (const btn of svdTimeBtns) {
    btn.setAttribute("aria-pressed", String(btn.dataset.time === svdClockTc.key));
  }
}

function svdRenderClocks() {
  const over = svdGetStatus(svdGame).winner !== null || svdClock.flagFallen() !== null;
  svdClockChessMsEl.textContent = formatClockMs(svdClock.chessMs);
  svdClockDamaMsEl.textContent = formatClockMs(svdClock.damaMs);
  svdClockChessEl.classList.toggle("on", !over && svdGame.turn === "chess");
  svdClockDamaEl.classList.toggle("on", !over && svdGame.turn === "dama");
}

function svdSideName(side) {
  return t(side === "chess" ? "svd.side.chess" : "svd.side.dama");
}

// The pass rule (T-114): a sealed side — the side to move with zero legal
// moves (a disc pinned on the edge behind enemy pieces) — hands the turn
// over instead of stalling the duel. The status names the sealed side until
// the next move resolves it again; "stalled" means BOTH sides are sealed.
function svdResolveStuck() {
  const r = svdResolveStuckGame(svdGame);
  svdPassNote = r === null ? null : r.dead ? "stalled" : r.passed;
}

function svdStartRound() {
  svdGame = createSvdGame(); // a fresh coin flip decides the opener
  svdClock = createClock(svdClockTc); // New Match resets both clocks (S-2)
  svdClockLast = null;
  svdSel = null;
  svdMoves = [];
  svdPassNote = null;
  svdWasOver = false;
  if (svdBotTimer) {
    clearTimeout(svdBotTimer);
    svdBotTimer = null;
  }
  svdSyncTimePicker();
  svdResolveStuck(); // a sealed opener (never in practice, but cheap)
  svdRender();
  svdMaybeBot(); // a bot-owned coin flip answers itself
}

function svdRender() {
  const status = svdGetStatus(svdGame);
  // S-2: a flag fall ends the match too — the flopped side loses, so the
  // winner is the other side. Board wins keep their own bands (D2/D3 rules).
  const flagSide = svdClock.flagFallen();
  const winner = status.winner !== null ? status.winner : flagSide !== null ? svdOther(flagSide) : null;
  const over = winner !== null;
  // Selected piece -> legal destinations; captures highlighted apart.
  const selMoves =
    !over && svdSel !== null && svdGame.board[svdSel] && svdGame.board[svdSel].side === svdGame.turn
      ? svdLegalMoves(svdGame).filter((m) => m.from === svdSel)
      : [];
  const legalTo = new Map(selMoves.map((m) => [m.to, m]));
  const botUp = svdBotTurnNow(); // bot mode, draughts to move: the human waits

  svdBoardEl.innerHTML = "";
  for (let i = 0; i < 64; i++) {
    const cell = svdGame.board[i];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell cell-svd";
    if (svdIsDark(i)) button.classList.add("dark"); // standard parity: a1 dark
    button.setAttribute("role", "gridcell");
    button.setAttribute("aria-label", t("cell.aria.rc", { r: Math.floor(i / 8), c: i % 8 }));
    if (svdSel === i) button.classList.add("sel");
    if (svdGame.chain === i) button.classList.add("chain"); // chain-locked piece
    const target = legalTo.get(i);
    if (target) button.classList.add(target.capture !== null ? "cap" : "legal");
    if (cell !== null) {
      const piece = document.createElement("span");
      if (cell.side === "chess") {
        piece.className = "svd-piece";
        piece.textContent = SVD_GLYPHS[cell.type];
        piece.setAttribute("data-g", SVD_GLYPHS[cell.type]); // inner-shadow gradient
      } else {
        piece.className = cell.type === "D" ? "svd-disc svd-disc-crown" : "svd-disc";
      }
      button.appendChild(piece);
    }
    button.disabled = over || botUp;
    button.addEventListener("click", () => handleSvdClick(i));
    svdBoardEl.appendChild(button);
  }

  const turnSide = over ? winner : svdGame.turn;
  svdChipTurnEl.textContent = svdSideName(turnSide);
  svdChipMoveEl.textContent = String(svdGame.moveNo);
  svdChipChessEl.textContent = String(status.counts.chess);
  svdChipDamaEl.textContent = String(status.counts.dama);
  svdCoinEl.textContent = t("svd.coin", { side: svdSideName(svdGame.flip) });
  svdStatusEl.dataset.turn = turnSide;

  if (over) {
    const band =
      status.winner !== null
        ? t(status.winner === "dama" ? "svd.band.king" : "svd.band.wipe")
        : t("svd.band.flag");
    svdStatusEl.textContent =
      status.winner !== null
        ? t("svd.status.win", { side: svdSideName(status.winner), reason: band.toLowerCase() })
        : t("svd.status.flag", { side: svdSideName(winner), loser: svdSideName(flagSide) });
    svdStatusEl.dataset.tone = "win";
    svdWinBandEl.hidden = false;
    svdWinBandEl.dataset.side = winner;
    svdBandTextEl.textContent = band;
    if (!svdWasOver) {
      winMoment(svdStatusEl);
      // T-114: every finished svd match lands on the history page (both
      // modes) — a replayed row must not re-record. S-3: a finished BOT match
      // lands on the high-score board too, Serpents pattern — human = Chess =
      // the X side; the bot never ranks.
      if (replayTimer === null) {
        if (svdMode === "bot") {
          recordHighScore("svd", winner === "chess" ? "X" : "O", true);
          // T-119: a bot win also arms the round-end score moment (the zom
          // pattern) so it reaches the per-game table on the Scores page.
          maybeScoreMoment("svd", winner === "chess" ? "X" : "O", 0);
        }
        recordSvdMatch(winner);
      }
    }
    // T-119: arm the moment above, then swap the win text for the initials
    // entry in the same frame — the Save/Cancel callbacks re-render this
    // branch and fall back to the plain win text once the moment is gone.
    if (scoreMoment && scoreMoment.game === "svd") renderScoreMoment(svdStatusEl, "svd", svdRender);
  } else {
    svdStatusEl.textContent =
      svdGame.chain !== null
        ? t("svd.status.chain")
        : svdPassNote === "stalled"
          ? t("svd.status.stalled")
          : svdPassNote !== null
            ? t("svd.status.sealed", { side: svdSideName(svdPassNote) })
            : botUp
              ? t("svd.status.bot", { side: svdSideName("dama") })
              : t("svd.status.turn", { side: svdSideName(svdGame.turn) });
    svdStatusEl.dataset.tone = "active";
    svdWinBandEl.hidden = true;
  }
  svdWasOver = over;
  svdRenderClocks();
}

// Tap flow through the pure engine reducer: own piece -> select/deselect;
// legal destination -> move; other taps clear. Chain: only the chained
// piece's jumps are legal (engine), so the selection stays locked to it.
function handleSvdClick(i) {
  if (svdBotTurnNow()) return; // the bot owns the board while it thinks
  const tap = svdTapAction(svdGame, svdSel, i);
  svdSel = tap.sel;
  if (tap.move) {
    svdPlay(tap.move);
    return;
  }
  svdRender();
}

function svdPlay(mv) {
  const sideMoved = svdGame.turn;
  let res;
  try {
    res = svdApplyMove(svdGame, mv);
  } catch {
    return; // illegal move: ignore
  }
  svdMoves.push(mv.from * 64 + mv.to); // the history row replays these plies
  gamePlay("move", "svd");
  // Fischer: the bonus lands when the mover's move completes (a chain is one
  // move — the clock only sees its end), never after the flag or a win.
  if (!res.chainMore && !res.winner && svdClock.flagFallen() === null) svdClock.addIncrement(sideMoved);
  svdSel = res.chainMore ? mv.to : null; // the chain locks the piece
  if (!res.winner) svdResolveStuck(); // a sealed side passes its turn (T-114)
  if (res.winner) gamePlay(res.winner === "chess" || svdMode === "pnp" ? "win" : "loss", "svd");
  svdRender();
  svdMaybeBot(); // the human's move hands the turn to the bot (or the chain continues)
}

// T-114: the svd match history row. X = the chess side (the human in Bot
// mode), O = the draughts side; a flag fall records its winner like any
// board win. P&P and Bot both land on the page — every other game does.
function recordSvdMatch(winnerSide) {
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "svd",
    result: winnerSide === "chess" ? "X" : "O",
    moves: [...svdMoves],
    mode: svdMode === "bot" ? "Bot" : MODE_HVH,
    sides: resolveSides(svdMode === "bot", displayName(identity)),
    avatar: identityAvatar,
  }));
}

svdNewBtn.addEventListener("click", () => { play("menu"); svdStartRound(); });

// S-3 The Bot: schedule the bot's next hop ~500ms behind. Chain links re-arm
// through the same timer (after a bot move the turn is still "dama" while
// the chain runs). Guards: Pass & Play, an over/flagged match, wrong turn.
function svdMaybeBot() {
  if (svdBotTimer !== null || !svdBotTurnNow()) return;
  const timer = setTimeout(() => {
    svdBotTimer = null;
    if (typeof document === "undefined") return; // stub env torn down (node --test)
    const mv = svdBotTurnNow() ? svdBotMove(svdGame) : null;
    if (mv) svdPlay(mv); // repaint, sound, clock, chain re-arm
  }, SVD_BOT_DELAY_MS);
  timer.unref?.(); // no-op in browsers; lets `node --test` exit
  svdBotTimer = timer;
}

// Mode toggle: Bot (human Chess vs the bot's Draughts) vs Pass & Play.
// The choice persists under its own key; switching re-deals the match.
function svdSetMode(mode) {
  svdMode = mode;
  setSvdMode(mode);
  for (const btn of svdModeBtns) btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
}
for (const btn of svdModeBtns) {
  btn.addEventListener("click", () => {
    if (btn.dataset.mode === svdMode) return;
    play("menu");
    svdSetMode(btn.dataset.mode);
    svdStartRound();
  });
}
svdSetMode(svdMode); // light the remembered mode at boot

// Time-control picker (3+2 / 5+0 / 10+0): chosen pre-match, remembered in
// storage, and starting a fresh match at the new pace.
for (const btn of svdTimeBtns) {
  btn.addEventListener("click", () => {
    const tc = saveTimeControl(localStorage, btn.dataset.time);
    if (!tc) return;
    svdClockTc = tc;
    play("menu");
    svdStartRound();
  });
}
svdSyncTimePicker();

// One ticker (~250ms) drives both clocks while the duel view is up: burn the
// to-move side's elapsed time; a flag fall ends the match (flag = loss). Away
// from #vsd, mid history replay (T-117 — the replay OPEN the svd view, but
// its frames are a preview and the held round's clock must not burn, or a
// long replay flags the real match), or over, the clock pauses — elapsed time
// never counts. unref(): a no-op in browsers, so `node --test` can exit
// (browser returns a number).
const svdTicker = setInterval(() => {
  if (!isActive(nav, "svd") || replayTimer !== null || replayHold?.kind === "svd") {
    svdClockLast = null;
    return;
  }
  if (svdGetStatus(svdGame).winner !== null || svdClock.flagFallen() !== null) {
    svdClockLast = null;
    return;
  }
  const now = Date.now();
  if (svdClockLast === null) {
    svdClockLast = now;
    return;
  }
  const dt = now - svdClockLast;
  svdClockLast = now;
  svdClock.tickOn(svdGame.turn, dt);
  if (svdClock.flagFallen() !== null) svdRender(); // flag: full repaint, band
  else svdRenderClocks();
}, 250);
svdTicker.unref?.();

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
      button.setAttribute("aria-label", t("cf4.cell.aria", { c: col + 1, r: row + 1 }));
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
    cf4StatusEl.textContent = t("cf4.status.win", { side: sideName(cf4Game.winner) });
    cf4StatusEl.dataset.tone = "win";
  } else if (cf4Game.draw) {
    cf4StatusEl.textContent = t("cf4.status.draw");
    cf4StatusEl.dataset.tone = "draw";
  } else {
    cf4StatusEl.textContent = t("status.turn", { side: sideName(cf4Game.turn) });
    cf4StatusEl.dataset.tone = "active";
  }

  cf4ScoreXEl.textContent = String(cf4Scores.X);
  cf4ScoreOEl.textContent = String(cf4Scores.O);
  cf4ScoreDrawsEl.textContent = String(cf4Scores.draws);

  cf4StreakXEl.hidden = cf4Streaks.X < 2;
  cf4StreakOEl.hidden = cf4Streaks.O < 2;
  if (cf4Streaks.X >= 2) cf4StreakXEl.textContent = t("streak.x", { n: cf4Streaks.X });
  if (cf4Streaks.O >= 2) cf4StreakOEl.textContent = t("streak.x", { n: cf4Streaks.O });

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

function settleCf4(moveGame, col = null, row = -1) {
  if (moveGame.winner) gamePlay(cf4BotMode && moveGame.winner === "O" ? "loss" : "win", "cf4");
  else if (moveGame.draw) gamePlay("draw", "cf4");
  else {
    const pan = typeof col === "number" ? gridPan(col, CF4_COLS) : 0;
    const side = moveGame.turn === "X" ? "O" : "X";
    playCue("move", "cf4", { pan, dropRow: row, side });
  }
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
      settleCf4(cf4Game, botCol, topmostFilledRow(cf4Game.board, botCol));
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
  settleCf4(cf4Game, col, topmostFilledRow(cf4Game.board, col));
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
    mode: cf4BotMode ? TIER_LABEL[cf4Tier] : MODE_HVH,
    sides: resolveSides(cf4BotMode, displayName(identity)),
    avatar: identityAvatar,
  }));
}

function startCf4Round({ skipMenu = false } = {}) {
  if (!skipMenu) play("menu");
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

cf4NewRoundBtn.addEventListener("click", () => startCf4Round());

cf4ResetScoresBtn.addEventListener("click", () => {
  playCue("menu", null, { variant: "reset" });
  cf4Scores = createCf4Scoreboard();
  cf4Streaks = createStreak();
  startCf4Round({ skipMenu: true });
});

cf4BotToggleEl.addEventListener("click", () => {
  cf4BotMode = !cf4BotMode;
  playCue("menu", null, { variant: "toggle", on: cf4BotMode });
  cf4BotToggleEl.setAttribute("aria-pressed", String(cf4BotMode));
  cf4BotToggleEl.textContent = cf4BotMode ? t("bot.on") : t("bot.off");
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
  cf4BotToggleEl.textContent = cf4BotMode ? t("bot.on") : t("bot.off");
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
      demoSound(next, prev);
      if (!(next.winner || next.draw) && next.turn === prev.turn) {
        const mover = next.turn;
        const skipped = mover === "X" ? "O" : "X";
        othNote = { a: skipped, b: mover };
        playCue("pass", "oth", { delay: 0.24 });
      } else {
        othNote = null;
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

function countBoardFlips(prevBoard, nextBoard) {
  if (!prevBoard || !nextBoard) return 0;
  let flips = 0;
  for (let i = 0; i < nextBoard.length; i++) {
    if (prevBoard[i] !== null && prevBoard[i] !== nextBoard[i]) flips += 1;
  }
  return flips;
}

// Move/win/draw feedback while a demo plays (read-only: no recording).
function demoSound(game, prev = null) {
  // Serpents carries no winner/draw flags; the status call decides.
  if (game.kind === "serp") {
    gamePlay(serpGetStatus(game).winner ? "win" : "move", "serp");
  } else if (game.winner) gamePlay("win", game.kind);
  else if (game.draw) gamePlay("draw", game.kind);
  else if (game.kind === "oth" && prev?.board) {
    playCue("move", "oth", { flips: countBoardFlips(prev.board, game.board) });
  } else gamePlay("move", game.kind);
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
      tr.innerHTML = `<td class="hs-empty" colspan="3">${t("scores.empty")}</td>`;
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
    playCue("menu", null, { variant: "reset" });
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
  } else if (hold.kind === "zom") {
    zomGame = hold.state.zomGame;
    zomTier = hold.state.zomTier;
    zomRender();
  } else if (hold.kind === "svd") {
    svdGame = hold.state.svdGame;
    svdMoves = hold.state.svdMoves;
    svdSel = hold.state.svdSel;
    svdWasOver = hold.state.svdWasOver;
    svdPassNote = hold.state.svdPassNote;
    svdRender();
    if (svdBotTurnNow()) svdMaybeBot(); // resume the interrupted bot move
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

// History game labels, one table (T-114): add a game here, not another arm
// of a ternary chain. Unknown legacy labels fall through to Othello.
const HISTORY_GAME_LABEL_KEYS = {
  "tic-tac-toe": "game.ttt",
  "connect-four": "game.cf4",
  serp: "game.serp",
  "zombie-sweep": "game.zom",
  svd: "game.svd",
};

function renderHistory() {
  historyListEl.innerHTML = "";
  if (history.matches.length === 0) {
    historyEmptyEl.hidden = false;
    return;
  }
  historyEmptyEl.hidden = true;
  for (const match of [...history.matches].reverse()) {
    // Game label by table; unknown legacy labels fall through to Othello.
    const gameLabel =
      HISTORY_GAME_LABEL_KEYS[match.game]
        ? t(HISTORY_GAME_LABEL_KEYS[match.game])
        : t("game.oth");
    // Attributed records show the winner's name ("Deli won"/"Rival won"); old
    // records without winnerName fall back to the bare "X win"/"O win".
    const winnerLabel = match.winnerName ? displayPlayer(match.winnerName) : "";
    const resultLabel =
      match.result === "X"
        ? (winnerLabel ? t("hist.won", { name: winnerLabel }) : t("hist.xwin"))
        : match.result === "O"
          ? (winnerLabel ? t("hist.won", { name: winnerLabel }) : t("hist.owin"))
          : t("hist.draw");
    const time = new Date(match.timestamp).toLocaleString();
    const row = document.createElement("button");
    row.type = "button";
    row.className = "history-row";
    row.setAttribute("aria-label", t("hist.row.aria", { game: gameLabel, time }));

    const result = document.createElement("span");
    result.className = "history-result " + (match.result === "X" ? "x-win" : match.result === "O" ? "o-win" : "draw");
    result.textContent = resultLabel;

    const main = document.createElement("div");
    main.className = "history-main";
    const left = document.createElement("span");
    left.textContent = `${gameLabel} · ${t("hist.moves", { n: match.moves.length })} · ${modeLabel(match.mode)}`;
    const timeEl = document.createElement("span");
    timeEl.className = "history-time";
    timeEl.textContent = time;
    main.append(left, timeEl);

    row.append(result, main);
    row.addEventListener("click", () => replayMatch(match.id));
    historyListEl.appendChild(row);
  }
}

function replayStepSound(kind, mv, prev, next) {
  if (kind === "zom") {
    const idx = mv < 0 ? ~mv : mv;
    const pan = gridPan(idx % next.w, next.w);
    if (mv < 0) playCue("flag", "zom", { flagged: next.flags.has(~mv), pan, quiet: true });
    else if (next.status === "won") gamePlay("win", "zom");
    else if (next.status === "lost") {
      if (next.hit !== null) playCue("bite", "zom", { pan });
      gamePlay("loss", "zom");
    } else {
      playCue("move", "zom", {
        pan,
        revealed: next.opened.size - prev.opened,
        danger: zomCount(next, mv),
        quiet: true,
      });
      if (next.infections.length > prev.infects) playCue("rumble", "zom", { pan, delay: 0.12 });
    }
    return;
  }
  if (kind === "ttt") {
    const pan = gridPan(mv % 3, 3);
    if (next.winner) gamePlay("win", "ttt");
    else if (next.draw) gamePlay("draw", "ttt");
    else playCue("move", "ttt", { pan, quiet: true });
    return;
  }
  if (kind === "cf4") {
    const pan = gridPan(mv, CF4_COLS);
    if (next.winner) gamePlay("win", "cf4");
    else if (next.draw) gamePlay("draw", "cf4");
    else playCue("move", "cf4", { pan, dropRow: topmostFilledRow(next.board, mv), quiet: true });
    return;
  }
  if (kind === "serp") {
    const pan = gridPan(mv % 8, 8);
    const captured = next.board.filter(Boolean).length < prev.count;
    if (serpGetStatus(next).winner) gamePlay("win", "serp");
    else playCue(captured ? "capture" : "move", "serp", { pan, quiet: true });
    return;
  }
  if (kind === "svd") {
    const pan = gridPan(mv % 8, 8);
    if (svdGetStatus(next).winner !== null) gamePlay("win", "svd");
    else playCue("move", "svd", { pan, quiet: true });
    return;
  }
  const pan = gridPan(mv % 8, 8);
  if (next.winner) gamePlay("win", "oth");
  else if (next.draw) gamePlay("draw", "oth");
  else {
    playCue("move", "oth", { flips: countBoardFlips(prev.board, next.board), pan, quiet: true });
    if (next.turn === prev.turn) playCue("pass", "oth", { pan, delay: 0.24 });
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
  const isZom = match.game === "zombie-sweep";
  const isSvd = match.game === "svd";
  show(isTtt ? "ttt" : isCf4 ? "cf4" : isSerp ? "serp" : isZom ? "zom" : isSvd ? "svd" : "oth");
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
      : isZom
        ? { kind: "zom", state: { zomGame: cloneZom(zomGame), zomTier } }
        : isSvd
          ? {
              kind: "svd",
              state: { svdGame, svdMoves, svdSel, svdWasOver, svdPassNote },
            }
          : { kind: "oth", state: { othGame, othMoves, othScores, othStreaks, othStartingPlayer, othPrevBoard, othNote, botThinking } };
  let g;
  // Zombie replay re-plays the recorded rumble infections in order, so the
  // replayed city lands on the same win/loss as the recorded run (T-90).
  // Legacy rows without the log fall back to random picks, as before.
  const zomReplayQ = isZom && Array.isArray(match.infections) ? [...match.infections] : [];
  const zomReplayPick = (cands) => {
    const t = zomReplayQ[0];
    return t !== undefined && cands.includes(t)
      ? t
      : cands[Math.floor(Math.random() * cands.length) % cands.length];
  };
  if (isSerp) {
    // Serpents history stores only destination cells and the opening side
    // alternates on rematch: start from a fresh board with the opening side
    // inferred from the first move, then step forward frame by frame.
    g = serpReplayStart(match.moves);
  } else if (isZom) {
    // Zombie replay rebuilds the same city from the recorded starting horde;
    // the rumbles re-play the recorded infections, so the city matches the
    // recorded run exactly.
    g = createZomGame(tierFromZomMode(match.mode));
    if (Array.isArray(match.initialZombies)) g.zombies = new Set(match.initialZombies);
  } else if (isSvd) {
    // Svd replay steps the recorded plies (from * 64 + to). The coin flip is
    // inferred from the first move's origin: discs start on rows 0-2, chess
    // on rows 6-7.
    const first = match.moves[0] ?? 0;
    const opener = Math.floor(Math.floor(first / 64) / 8) <= 2 ? "dama" : "chess";
    g = createSvdGame(() => (opener === "chess" ? 0.25 : 0.75));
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
    if (isZom) {
      const zomPrev = { opened: g.opened.size, infects: g.infections.length };
      g = mv < 0 ? zomToggleFlag(g, ~mv) : zomOpen(g, mv, zomReplayPick);
      if (g.infections.length > zomPrev.infects) zomReplayQ.shift();
      replayStepSound("zom", mv, zomPrev, g);
    } else {
      const prev = {
        board: g.board,
        turn: g.turn,
        count: isSerp ? g.board.filter(Boolean).length : 0,
      };
      g = isTtt
        ? playMove(g, mv)
        : isCf4
          ? dropDisc(g, mv)
          : isSerp
            ? serpReplayStep(g, mv)
            : isSvd
              ? svdReplayStep(g, mv)
              : placeDisc(g, Math.floor(mv / 8), mv % 8);
      replayStepSound(isTtt ? "ttt" : isCf4 ? "cf4" : isSerp ? "serp" : isSvd ? "svd" : "oth", mv, prev, g);
    }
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
    } else if (isSvd) {
      svdGame = g;
      svdRender();
    } else if (isZom) {
      zomGame = g;
      zomRender();
    } else {
      othGame = g;
      othRender();
    }
  }, 320);
}

// Svd replay step helper (T-114): decode an encoded ply and apply it against
// the live legal moves; an unplayable legacy row simply holds the board.
function svdReplayStep(game, enc) {
  const from = Math.floor(enc / 64);
  const to = enc % 64;
  const legal = svdLegalMoves(game).find((m) => m.from === from && m.to === to);
  if (legal) svdApplyMove(game, legal);
  return game;
}

clearHistoryBtn.addEventListener("click", () => {
  playCue("menu", null, { variant: "reset" });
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
      ["game-zom", "zom-home-btn"],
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

// ---------- Zombie City Sweep (DR-16 S-1) ----------
// Strings live in a bilingual table, default Italian (D6): the language is a
// store-backed lookup, not a frozen constant, so a future toggle only has to
// call zomSetLang. The mockup is the visual source of truth (D7).
const ZOM_T = {
  it: {
    sub: "Sgonella i blocchi sicuri prima che l'infezione prenda la città.",
    inf: "Infezione",
    rumble: "Ruggine tra",
    moves: "Mosse",
    left: "Blocchi",
    flag: "Bandiera",
    flagOn: "Bandiera attiva",
    newCity: "Nuova città",
    demo: "Demo: partita persa",
    difficulty: "Difficoltà",
    easy: "Facile",
    medium: "Medio",
    hard: "Difficile",
    hint: "Tocca per sgonellare · tieni premuto per la bandiera · i numeri = zombie vicini",
    won: "Città pulita!",
    wonT: "Hai sgomberato tutti i blocchi sicuri.",
    lost: "La città è caduta",
    lostT: (cap) => `L'infezione ha superato il ${cap}%. Riprova — vai più veloce.`,
    lostZom: "Hai aperto uno zombie. La città è caduta.",
    cellZom: "Zombie",
    cellQuar: "Quarantinato",
    cellBlock: "Blocco",
  },
  en: {
    sub: "Clear every safe block before the infection takes the city.",
    inf: "Infection",
    rumble: "Rumble in",
    moves: "Moves",
    left: "Blocks",
    flag: "Flag",
    flagOn: "Flag mode on",
    newCity: "New city",
    demo: "Demo: lost run",
    difficulty: "Difficulty",
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    hint: "Tap to sweep · hold to flag · numbers = zombies nearby",
    won: "City cleared!",
    wonT: "You swept every safe block.",
    lost: "The city has fallen",
    lostT: (cap) => `Infection passed ${cap}%. Try again — move faster.`,
    lostZom: "You opened a zombie. The city has fallen.",
    cellZom: "Zombie",
    cellQuar: "Quarantined",
    cellBlock: "Block",
  },
};
// The site language lives in one guarded storage slot ("brutest-lang",
// default IT — D6). Labels, difficulty buttons and the banner all resolve
// through this live value; an unknown or missing stored value falls back to
// Italian, and a broken storage no-ops like every other store here.
const ZOM_LANG_KEY = "brutest-lang";
function zomReadLang() {
  try {
    return localStorage.getItem(ZOM_LANG_KEY) === "en" ? "en" : "it";
  } catch {
    return "it";
  }
}
let zomLang = zomReadLang();

// The single entry point a language toggle wires to: persist the choice, then
// relabel the static chrome and re-render so banner strings follow too.
function zomSetLang(lang) {
  zomLang = lang === "en" ? "en" : "it";
  try {
    localStorage.setItem(ZOM_LANG_KEY, zomLang);
  } catch {}
  zomLabels();
  zomRender();
}

const zomBoardEl = document.getElementById("zom-board");
const zomSubEl = document.getElementById("zom-sub");
const zomBannerEl = document.getElementById("zom-banner");
let zomBannerTitleEl = document.getElementById("zom-banner-title");
let zomBannerTextEl = document.getElementById("zom-banner-text");
const zomFlagBtn = document.getElementById("zom-flag-btn");
const zomNewBtn = document.getElementById("zom-new-btn");
const zomDemoBtn = document.getElementById("zom-demo-btn");
const zomInfEl = document.getElementById("zom-inf");
const zomRumbleInEl = document.getElementById("zom-rumble-in");
const zomMovesEl = document.getElementById("zom-moves");
const zomLeftEl = document.getElementById("zom-left");
const zomHintEl = document.getElementById("zom-hint");
const zomBoardWrapEl = document.querySelector(".zom-board-wrap");
const zomFlagBadgeEl = document.getElementById("zom-flag-badge");
const zomDiffBtns = document.querySelectorAll("#zom-difficulty .diff-btn");

let zomGame = createZomGame("easy");
let zomTier = getDifficulty("zombie-sweep");
let zomFlagMode = false;
// The run's tapped cells, replay source for history (DR-16 S-2). Quarantine
// toggles ride along as negative markers (~cell) so a replay never opens a
// cell the player had flagged.
let zomMoves = [];
// The starting horde, snapshotted when the city is built. rumbles mutate
// zomGame.zombies during the run, so the history record must ride along with
// this snapshot, not the run-end set — otherwise the replay rebuilds the wrong
// city with the infections baked in.
let zomInitialZombies = [];
const ZOM_BUILDINGS = [[2, 3], [2, 2], [3, 2], [1, 4]];

// Defensive copy of a zombie state (the Sets mutate during a replay).
function cloneZom(s) {
  return {
    ...s,
    zombies: new Set(s.zombies),
    opened: new Set(s.opened),
    flags: new Set(s.flags),
    fresh: new Set(s.fresh),
    infections: [...(s.infections ?? [])],
  };
}

// Reverse TIER_LABEL for the replay's mode string; unknown falls back to easy.
function tierFromZomMode(mode) {
  for (const tier of Object.keys(TIER_LABEL)) {
    if (TIER_LABEL[tier] === mode) return tier;
  }
  return "easy";
}

function zomLabels() {
  const t = ZOM_T[zomLang];
  zomSubEl.textContent = t.sub;
  document.getElementById("zom-lbl-inf").textContent = t.inf;
  document.getElementById("zom-lbl-rumble").textContent = t.rumble;
  document.getElementById("zom-lbl-moves").textContent = t.moves;
  document.getElementById("zom-lbl-left").textContent = t.left;
  document.getElementById("zom-lbl-flag").textContent = t.flag;
  document.getElementById("zom-lbl-flag-on").textContent = t.flagOn;
  document.getElementById("zom-lbl-new").textContent = t.newCity;
  document.getElementById("zom-lbl-demo").textContent = t.demo;
  document.getElementById("zom-lbl-difficulty").textContent = t.difficulty;
  zomHintEl.textContent = t.hint;
  for (const btn of zomDiffBtns) btn.textContent = t[btn.dataset.tier];
}

// The score moment wipes the banner's innerHTML (renderScoreMoment), which
// detaches the title, text and retry button. Rebuild the static children
// when the title is no longer connected; retry stays wired through the
// delegated listener on the banner, so the rebuilt button just works.
function zomBannerRebuild() {
  zomBannerEl.innerHTML =
    '<h2 id="zom-banner-title"></h2><p id="zom-banner-text"></p>' +
    '<button id="zom-retry" type="button" class="btn" aria-label="' + ZOM_T[zomLang].newCity + '">↻</button>';
  zomBannerTitleEl = document.getElementById("zom-banner-title");
  zomBannerTextEl = document.getElementById("zom-banner-text");
}

function zomRender() {
  const t = ZOM_T[zomLang];
  const s = zomGame;
  const over = s.status !== "playing";
  // Zombies hide under their buildings while the city stands; the run ending
  // (win or loss) surfaces the whole horde, the clicked one turning blood.
  const revealZombies = s.status !== "playing";
  zomBoardEl.style.setProperty("--zom-w", String(s.w));
  zomBoardEl.style.setProperty("--zom-h", String(s.h));
  zomBoardEl.innerHTML = "";
  const hot = zomInfectionPct(s) >= s.cap * 0.7;
  for (let i = 0; i < s.w * s.h; i++) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";
    cell.setAttribute("role", "gridcell");
    if (revealZombies && s.zombies.has(i)) {
      cell.classList.add("zom");
      if (s.hit === i) cell.classList.add("hit");
      cell.innerHTML = '<svg viewBox="0 0 60 100" aria-hidden="true"><use href="#zombie"/></svg>';
      cell.setAttribute("aria-label", t.cellZom);
    } else if (s.opened.has(i)) {
      cell.classList.add("open");
      const n = zomCount(s, i);
      if (n) {
        cell.textContent = String(n);
        cell.classList.add("n" + n);
      }
      cell.setAttribute("aria-label", n ? String(n) : "—");
    } else {
      // Closed block = a city building (mockup skin: plain roofs, window grids).
      const v = i % 4;
      const [cols] = ZOM_BUILDINGS[v];
      cell.classList.add("v" + v);
      if (s.flags.has(i)) cell.classList.add("flag");
      const lit = (i * 11) % 4 === 0;
      const nw = cols * ZOM_BUILDINGS[v][1];
      let wins = "";
      for (let wI = 0; wI < nw; wI++) {
        const on = lit && wI === (i * 7) % nw;
        wins += `<span class="w${on ? " lit" + (hot && i % 8 === 0 ? " red" : "") : ""}"></span>`;
      }
      cell.innerHTML = `<span class="bldg"><span class="roof"></span><span class="wins" style="--cols:${cols}">${wins}</span></span>`;
      cell.setAttribute("aria-label", s.flags.has(i) ? t.cellQuar : t.cellBlock);
    }
    if (s.fresh.has(i)) cell.classList.add("new");
    cell.disabled = over;
    // Tap/click sweeps (or quarantines in flag mode); long-press ≥450 ms flags.
    let lp = null;
    cell.addEventListener("click", () => {
      if (lp === "f") {
        lp = null; // the long-press already flagged this cell
        return;
      }
      if (zomFlagMode) zomFlag(i);
      else zomTap(i);
    });
    cell.addEventListener("touchstart", () => {
      lp = setTimeout(() => {
        zomFlag(i);
        lp = "f";
      }, 450);
    }, { passive: true });
    cell.addEventListener("touchend", () => {
      if (lp !== "f") clearTimeout(lp);
    });
    cell.addEventListener("touchmove", () => {
      clearTimeout(lp);
      lp = null; // also kill the "fired" guard: a jitter after the flag fired
      // would otherwise leave lp="f" here and swallow the cell's next tap.
    });
    zomBoardEl.appendChild(cell);
  }

  // HUD chips: plain numbers, no infection bar (D7).
  zomInfEl.textContent = `${zomInfectionPct(s)}%`;
  zomRumbleInEl.textContent = String(Math.max(s.movesLeft, 0));
  zomMovesEl.textContent = String(s.moves);
  zomLeftEl.textContent = String(zomRemaining(s));

  zomBannerEl.classList.toggle("show", over);
  zomBannerEl.classList.toggle("win", s.status === "won");
  // T-107: a loss by zombie holds the banner back so the hit lunge is seen
  // first (the delayed rise rides the .late skin in the stylesheet).
  zomBannerEl.classList.toggle("late", over && s.hit !== null);
  if (!zomBannerTitleEl.isConnected) zomBannerRebuild();
  if (scoreMoment && scoreMoment.game === "zom") {
    renderScoreMoment(zomBannerEl, "zom", zomRender);
  } else {
    delete zomBannerEl.dataset.tone; // drop the gold tone once the moment is gone
    if (s.status === "won") {
      zomBannerTitleEl.textContent = t.won;
      zomBannerTextEl.textContent = t.wonT;
    } else if (s.status === "lost") {
      zomBannerTitleEl.textContent = t.lost;
      zomBannerTextEl.textContent = s.hit !== null ? t.lostZom : t.lostT(s.cap);
    }
  }
}

function zomTap(i) {
  if (zomGame.status !== "playing") return;
  const openedBefore = zomGame.opened.size;
  const infectsBefore = zomGame.infections.length;
  zomMoves.push(i);
  zomOpen(zomGame, i);
  const s = zomGame;
  const pan = gridPan(i % s.w, s.w);
  const openedDelta = s.opened.size - openedBefore;
  const rumbled = s.infections.length > infectsBefore;
  if (s.status === "won") gamePlay("win", "zom");
  else if (s.status === "lost") {
    if (s.hit !== null) playCue("bite", "zom", { pan });
    else playCue("rumble", "zom", { pan, critical: true });
    gamePlay("loss", "zom");
  } else {
    playCue("move", "zom", {
      pan,
      revealed: openedDelta,
      danger: zomCount(s, i),
    });
    if (rumbled) {
      playCue("rumble", "zom", { pan, delay: 0.12 });
    }
  }
  if (s.status === "won" || s.status === "lost") {
    // DR-16 S-2: a win ranks the human; a loss counts the city as played with
    // no win (the Rival takes the O side). The demo loss never gets here.
    recordHighScore("zom", s.status === "won" ? "X" : "O", false);
    maybeScoreMoment("zom", s.status === "won" ? "X" : "O", 0);
    recordZomMatch();
  }
  zomRender();
  // T-107: the zombie the player opened springs out of its block (the CSS
  // lunge rides the .hit skin) and shakes with a small blood burst — the
  // shared fx layer owns the particle budget and the reduced-motion gate.
  if (s.hit !== null) {
    const hitCell = zomBoardEl.querySelector(".cell.zom.hit");
    shake(hitCell);
    burstAtElement(window, hitCell);
  }
}

// History record for a finished run (DR-16 S-2). The starting horde rides
// along so the replay rebuilds the same city.
function recordZomMatch() {
  matchSeq += 1;
  addMatch(buildAttributedMatch({
    id: Date.now().toString(36) + "-" + matchSeq,
    timestamp: new Date().toISOString(),
    game: "zombie-sweep",
    result: zomGame.status === "won" ? "X" : "O",
    moves: [...zomMoves],
    mode: TIER_LABEL[zomTier],
    sides: resolveSides(false, displayName(identity)),
    avatar: identityAvatar,
    initialZombies: [...zomInitialZombies],
    infections: [...zomGame.infections],
  }));
}

function zomFlag(i) {
  if (zomGame.status !== "playing") return;
  zomToggleFlag(zomGame, i);
  zomMoves.push(~i); // negative marker: replay quarantines the cell, not opens it
  playCue("flag", "zom", {
    flagged: zomGame.flags.has(i),
    pan: gridPan(i % zomGame.w, zomGame.w),
  });
  zomRender();
}

function zomNew() {
  scoreMoment = null; // an unclaimed score moment never survives a new city
  zomMoves = [];
  zomGame = createZomGame(zomTier);
  zomInitialZombies = [...zomGame.zombies];
  zomRender();
}

zomNewBtn.addEventListener("click", () => {
  play("menu");
  zomNew();
});
zomBannerEl.addEventListener("click", (e) => {
  // Delegated: the banner rebuilds its children after a score moment, and the
  // rebuilt retry button must stay wired without re-binding listeners.
  if (e.target.closest("#zom-retry")) {
    play("menu");
    zomNew();
  }
});
// Demo the loss (mockup's "Demo: partita persa"): the horde swells past the
// cap and the city falls, so the lose banner is one tap away.
zomDemoBtn.addEventListener("click", () => {
  if (zomGame.status !== "playing") return;
  zomDemoLose(zomGame);
  playCue("rumble", "zom", { critical: true });
  gamePlay("loss", "zom");
  zomRender();
});
// Flag mode state lives in one place: the lit button (.btn.on), the badge
// over the board and the blood ring on the board — never one cue alone.
function zomSetFlagMode(on) {
  zomFlagMode = on;
  zomFlagBtn.classList.toggle("on", on);
  zomFlagBtn.setAttribute("aria-pressed", String(on));
  zomBoardWrapEl.classList.toggle("flagmode", on);
  zomFlagBadgeEl.hidden = !on;
}
zomFlagBtn.addEventListener("click", () => {
  zomSetFlagMode(!zomFlagMode);
  playCue("menu", null, { variant: "toggle", on: zomFlagMode });
});

function selectZomTier(tier) {
  zomTier = tier;
  setDifficulty("zombie-sweep", tier);
  for (const btn of zomDiffBtns) {
    btn.setAttribute("aria-pressed", String(btn.dataset.tier === tier));
  }
}

for (const btn of zomDiffBtns) {
  btn.addEventListener("click", () => {
    play("menu");
    selectZomTier(btn.dataset.tier);
    zomNew(); // a new difficulty means a new city
  });
}

selectZomTier(zomTier);
zomLabels();
zomNew();

// Hash deep-link: opening the site on #othello (or #oth / #ttt / #tic-tac-toe
// / #cf4 / #connect-four / #history / #scores) lands straight on that page instead of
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

// Section deep-link: "#profile" (alias "#pack") is not a nav view — it lands
// the home-page profile card (with the Zombie pack row) at the top. Instead of
// scrolling past the graveyard hero at boot — which raced frame production and
// left headless captures compositing stale black/offset surfaces — the hero
// collapses (`.pack-focus` on the home page), so the profile paints first with
// the page still at scrollY 0. No scroll, no artifact, any capture path.
function hashSectionTarget() {
  const slug = window.location.hash.replace(/^#/, "").split("?")[0].trim().toLowerCase();
  if (slug !== "profile" && slug !== "pack") return null;
  return document.getElementById("profile");
}

// Reveal a deep-link block after the page has loaded, painted and settled.
// Used by the #serp-save shot seed: the boot-time scrollIntoView used to land
// in the cold-load frame, and cold captures of the scrolled document (headless
// screenshot pipelines that grab the frame right after load) rendered the whole
// page black. (#trophy no longer scrolls at all — it collapses the hero and
// lifts the shelf, see .trophy-focus.) Waiting for load + a short settle + one
// fresh frame means the cold frame paints the top of the page and the scroll
// lands after it, settled.
const REVEAL_SETTLE_MS = 220;

function revealAfterSettle(win, doc, fn) {
  const frame = (next) => {
    if (win && typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(next);
    else setTimeout(next, 0);
  };
  const settle = () => frame(() => frame(fn));
  const loading = doc && doc.readyState && doc.readyState !== "complete";
  if (loading && win && typeof win.addEventListener === "function") {
    win.addEventListener("load", () => setTimeout(settle, REVEAL_SETTLE_MS));
    return;
  }
  setTimeout(settle, REVEAL_SETTLE_MS);
}

function pinTopOverFrames(win, frames = 2) {
  // T-113 QA: keep the page at scrollY 0 across the next frames, in case the
  // browser's native anchor scroll (:target) runs after this handler.
  const pin = (n) => {
    win.scrollTo(0, 0);
    if (n > 0 && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => pin(n - 1));
    }
  };
  pin(frames);
}

function applyHashDeepLink() {
  const deepLinkView = viewFromHash(window.location.hash, navViews);
  const scrollTarget = hashScrollTarget(window.location.hash);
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
  if (isShotSave && deepLinkView === "home") revealAfterSettle(window, document, () => revealSavedGames());
  homePageEl.classList.toggle("trophy-focus", scrollTarget === "trophy");
  if (scrollTarget === "trophy") {
    // #trophy/#shelf: Home, shelf at the top (T-113 re-shoot). Never scroll:
    // an instant OR settled boot-time scrollIntoView left the page at
    // scrollY > 0, and headless cold captures of the scrolled surface
    // composited stale black frames (the whole page black at desktop 1280 —
    // the same artifact T-112 fixed on #profile). Instead .trophy-focus
    // collapses the graveyard hero and lifts the shelf section, so the shelf
    // paints at the top with the page at scrollY 0, at any width. The hash is
    // stripped so the native anchor scroll never runs either.
    show("home");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    pinTopOverFrames(window);
  }
  if (deepLinkView === "serp" && /[?&]mid\b/.test(window.location.hash)) {
    serpSeedMidShot();
  }
  const section = hashSectionTarget();
  homePageEl.classList.toggle("pack-focus", Boolean(section));
  if (section) {
    // T-116: a deep link means the owner wants the card — unfold it even when
    // a saved identity boots collapsed.
    setProfileCollapsed(false);
    // Drop the hash so the browser's native :target anchor scroll never runs:
    // a boot-time scroll offset makes some headless captures composite a
    // stale, shifted/black surface. The collapsed hero already paints the
    // profile card at the top with the page at scrollY 0.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    // A same-page hash change may run its native anchor scroll after this
    // handler; pin back to the top on the next tick so the collapsed layout
    // stands at scrollY 0.
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      window.requestAnimationFrame(() => window.scrollTo(0, 0));
    });
  }
}
applyHashDeepLink();
// Same-page hash edits (no reload, e.g. the address bar changed in place)
// fire hashchange only — honour them too, not just the boot-time hash.
window.addEventListener("hashchange", applyHashDeepLink);

// DR-12: ambient shell fx — graveyard eyes follow the finger (reduced-motion gated).
initShellFx(window);
// DR-19: the graveyard zombies startle-hop on hover (or tap) once, then walk on.
initZombieHops(window);
// DR-20 S-1: idle life — >10s quiet on Home wakes the graveyard (fog, hands,
// darting eyes) and the dock micro-loops; any activity settles it. Holds on a
// dock icon fire a one-shot bigger reaction.
initIdleLife(window);
// DR-20 S-3: the sign-holder greets a returning player by name — once per
// session, only when a name is set. Wired after the hops so the clone never
// joins the hop traffic.
initGreeting(window, { name: identity.name });
// DR-20 S-2: the `norte` codeword (cratered red moon + blood shadow) and the
// trophy-shelf poke. Decorative; nothing gated, reduced-motion aware.
initCodewordFx({ win: window, doc: document });
initTrophyPoke({ win: window, shelf: trophyShelfEl });

// ---- Language toggle (DR-17 S-1) ----
// paintStatic fills every data-i18n target from the dictionary; the header
// pill reflects the active language. setLang persists + notifies, and the
// listener repaints static text and every screen — no reload.
const langBtns = [
  ["it", document.getElementById("lang-it")],
  ["en", document.getElementById("lang-en")],
].filter(([, btn]) => btn);

function paintStatic() {
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }
  for (const el of document.querySelectorAll("[data-i18n-aria-label]")) {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel));
  }
}

function renderLangToggle() {
  const lang = getLang();
  for (const [l, btn] of langBtns) {
    btn.setAttribute("aria-pressed", String(lang === l));
    btn.classList.toggle("lang-on", lang === l);
  }
}

// paintStatic paints every [data-i18n] target its default text — including
// the bot toggles, whose static key is bot.off. Restore each label (and
// aria-pressed) from the live mode so a lit toggle survives the repaint.
function paintBotToggles() {
  for (const [el, on] of [
    [botToggleEl, botMode],
    [othBotToggleEl, othBotMode],
    [cf4BotToggleEl, cf4BotMode],
  ]) {
    if (!el) continue;
    el.textContent = on ? t("bot.on") : t("bot.off");
    el.setAttribute("aria-pressed", String(Boolean(on)));
  }
}

function repaintAll() {
  paintStatic();
  // DR-20 S-2: the ticker span is content-swapped (base cries + flavour
  // segments), not left to paintStatic — same marquee, new personality.
  const tickerNow = new Date();
  renderTicker({ doc: document, t, date: tickerNow, rng: dayRng(tickerNow) });
  paintBotToggles();
  renderLangToggle();
  render();
  renderCf4();
  othRender();
  serpRender();
  svdRender();
  svdMaybeBot(); // a bot-owned opening flip (boot or language switch) answers itself
  zomSetLang(getLang());
  paintPackCount();
  renderIdentity();
  renderScoreLabels();
  renderSaved();
  renderHighScores();
  renderChampion();
  renderSeason();
  renderDaily();
  renderAchievements();
  renderHistory();
  renderScores();
  renderMute(isMuted());
  renderMusic(isMusicOn());
}

for (const [l, btn] of langBtns) {
  btn.addEventListener("click", () => {
    if (getLang() === l) return; // already active: no repaint churn
    play("menu");
    setLang(l);
  });
}

onLangChange(() => repaintAll());

// Boot: apply the detected/persisted language to <html> and paint everything.
document.documentElement.lang = getLang();
repaintAll();
