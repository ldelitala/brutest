// src/serp-pnp.js
// Serpents Pass & Play helpers (DR-18 S-2). Pure, Node-testable, no DOM.
//
// Two pieces:
// 1. Mode persistence — same shape as difficulty.js: localStorage under a
//    "brutest-" key, default "bot", invalid writes ignored. Key: the mode
//    choice persists across visits like the bot tier does.
// 2. Render rotation — P&P shows the board from the side-to-move's
//    perspective: their goal row on top. Pure view mapping (board index ->
//    screen index), never a state mirror: the engine keeps one source of
//    truth and only the render flips (180° for Blood, identity for Bone).

const KEY = "brutest-mode-serp";
const MODES = new Set(["bot", "pnp"]);
const CELLS = 64;

/** Read the remembered Serpents mode, defaulting to "bot". */
export function getSerpMode() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null && MODES.has(raw)) return raw;
  } catch {
    // storage unavailable: fall back to the default
  }
  return "bot";
}

/** Persist a mode ("bot" | "pnp"). Invalid modes are ignored. */
export function setSerpMode(mode) {
  if (!MODES.has(mode)) return;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // storage unavailable: the choice still applies for the session
  }
}

// Board index -> screen index for the given perspective. Blood sees a 180°
// rotation (r' = 7-r, c' = 7-c => idx' = 63 - idx); Bone sees the stored
// board as-is.
export function viewIndex(side, idx) {
  return side === "blood" ? CELLS - 1 - idx : idx;
}

// Screen positions in order -> board indices. order[screen] = boardIdx, so a
// render loop over `screen` reads serpGame.board[order[screen]].
export function screenOrder(side) {
  const order = new Array(CELLS);
  for (let s = 0; s < CELLS; s++) order[s] = viewIndex(side, s);
  return order;
}