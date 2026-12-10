// BRUTEST local-session high-score store.
// Pure + Node-testable: in-memory only, no localStorage — persistent identity
// is a later idea. Tracks best scores per game within the current session.

export function createHighScores() {
  return {
    ttt: { X: 0, O: 0, draws: 0 },
    cf4: { X: 0, O: 0, draws: 0 },
    oth: { X: 0, O: 0, draws: 0 },
  };
}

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
