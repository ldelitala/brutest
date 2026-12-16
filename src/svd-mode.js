// src/svd-mode.js
// Scacchi vs Dama mode persistence (DR-21 S-3). Same shape as serp-pnp.js:
// localStorage under a "brutest-" key, default "bot", invalid writes ignored.
// "bot" — human (Chess) vs the greedy bot (Draughts); "pnp" — Pass & Play.

const KEY = "brutest-mode-svd";
const MODES = new Set(["bot", "pnp"]);

export const SVD_MODE_KEY = KEY;

/** Read the remembered Svd mode, defaulting to "bot". */
export function getSvdMode() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null && MODES.has(raw)) return raw;
  } catch {
    // storage unavailable: fall back to the default
  }
  return "bot";
}

/** Persist a mode ("bot" | "pnp"). Invalid modes are ignored. */
export function setSvdMode(mode) {
  if (!MODES.has(mode)) return;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // storage unavailable: the choice still applies for the session
  }
}