// BRUTEST local-session high-score store.
// Pure + Node-testable: in-memory only, no localStorage — persistent identity
// is a later idea. Tracks best scores per game within the current browser
// session. Games: ttt | cf4 | oth.

const EMPTY_GAME = { X: 0, O: 0, draws: 0 };

export function createHighScores() {
  return { ttt: { ...EMPTY_GAME }, cf4: { ...EMPTY_GAME }, oth: { ...EMPTY_GAME } };
}

// Records a completed outcome for a game. result ∈ "X" | "O" | "draw".
export function recordOutcome(high, game, result) {
  const g = high[game];
  if (!g) throw new Error(`Unknown game: ${game}`);
  const next = { ...g };
  if (result === "X") next.X += 1;
  else if (result === "O") next.O += 1;
  else if (result === "draw") next.draws += 1;
  return { ...high, [game]: next };
}

// Best score for a game = the leading player's win count.
export function bestScore(high, game) {
  const g = high[game];
  return Math.max(g.X, g.O);
}

// Leading player ("X" | "O") or null when tied at the top.
export function leadingPlayer(high, game) {
  const g = high[game];
  if (g.X === g.O) return null;
  return g.X > g.O ? "X" : "O";
}

// True when a game has any recorded round (wins or draws) — a draw-only
// session still counts as played, so the table never reads "no scores yet".
export function hasPlayed(high, game) {
  const g = high[game];
  return g.X + g.O + g.draws > 0;
}
