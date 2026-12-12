// Shared contract: per-game difficulty store (DR-6 S-1 owner; S-2, DR-7, DR-8 consumers).
// Pure, Node-testable module. Persists in localStorage under "brutest-diff-<gameKey>".

/** @typedef {"easy"|"medium"|"hard"} BotTier */

const KEY_PREFIX = "brutest-diff-";
const TIERS = new Set(["easy", "medium", "hard"]);

/** Read the remembered tier for a game, defaulting to "easy". */
export function getDifficulty(gameKey) {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + gameKey);
    if (raw !== null && TIERS.has(raw)) return raw;
  } catch {
    // storage unavailable: fall back to the default
  }
  return "easy";
}

/** Persist a tier for a game. Invalid tiers are ignored. */
export function setDifficulty(gameKey, tier) {
  if (!TIERS.has(tier)) return;
  try {
    localStorage.setItem(KEY_PREFIX + gameKey, tier);
  } catch {
    // storage unavailable: the chosen tier still applies for the session
  }
}
