// Shared contract: per-game difficulty store (DR-6 S-1 owner; S-2, DR-7, DR-8 consumers).
// Inert declaration — JSDoc types only, no runtime code. Implemented in src/difficulty.js by S-1.
// Valid plain JS so the repo build stays green on the contracts/DR-6 branch.

/** @typedef {"easy"|"medium"|"hard"} BotTier */

// Required exports (implemented by S-1 in src/difficulty.js):
//   getDifficulty(gameKey: string): BotTier  — read remembered tier, default "easy".
//   setDifficulty(gameKey: string, tier: BotTier): void — persist tier.
// localStorage key: "brutest-diff-" + gameKey.
// Game keys shared across releases: "ttt", "cf4", "oth".
