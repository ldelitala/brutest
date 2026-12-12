// Pure, Node-testable Match History module.
// A match record carries: id, timestamp (ISO), game ("tic-tac-toe" | "connect-four"),
// result ("X" | "O" | "draw"), moves (array of played moves in order), mode ("Easy" | "Human vs Human").
export function createHistory() {
  return { matches: [] };
}

export function recordMatch(history, match) {
  return { matches: [...history.matches, match] };
}

// DR-9 S-3: build an attributed match record that names the sides and credits
// the winner, so history rows can render "<name> won" instead of a bare X/O.
// `sides` comes from resolveSides(isBot, identityName): X is the human name, O
// is the fixed "Rival" in human mode or null in bot mode (a bot never ranks,
// per D-4, so it never gets a name). Replay still uses only `moves` + `game`.
export function buildAttributedMatch({ id, timestamp, game, result, moves, mode, sides, avatar }) {
  const players = [];
  if (sides && sides.X) players.push({ side: "X", name: sides.X, avatar });
  if (sides && sides.O) players.push({ side: "O", name: sides.O });
  const winnerName =
    result === "draw"
      ? ""
      : result === "X"
        ? (sides && sides.X) || ""
        : (sides && sides.O) || "";
  return { id, timestamp, game, result, moves, mode, players, winnerName };
}

export function clearHistory() {
  return createHistory();
}

// Keeps only the latest `max` matches (drops the oldest beyond the cap).
// A falsy or non-positive max leaves the history unlimited.
export function limitHistory(history, max) {
  if (!max || max <= 0) return history;
  if (history.matches.length <= max) return history;
  return { matches: history.matches.slice(-max) };
}

export function serializeHistory(history) {
  return JSON.stringify(history);
}

export function parseHistory(json) {
  try {
    const parsed = JSON.parse(json);
    if (parsed && Array.isArray(parsed.matches)) {
      return { matches: parsed.matches };
    }
  } catch {
    // fall through to a fresh history
  }
  return createHistory();
}
