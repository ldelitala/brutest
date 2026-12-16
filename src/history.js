// Pure, Node-testable Match History module.
// A match record carries: id, timestamp (ISO), game ("tic-tac-toe" | "connect-four" | "othello" |
// "zombie-sweep"), result ("X" | "O" | "draw"), moves (array of played moves in order),
// mode ("Easy" | "Human vs Human"). Zombie runs add "initialZombies" — the starting
// horde cells, so a replay can rebuild the same city (DR-16 S-2).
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
// per D-4, so it never gets a name). Replay still uses only `moves` + `game`
// (+ `initialZombies` for zombie-sweep, when present; zombie-sweep moves carry
// negative quarantine markers, ~cell, so a replay rebuilds the flags too).
export function buildAttributedMatch({ id, timestamp, game, result, moves, mode, sides, avatar, initialZombies, infections }) {
  const players = [];
  if (sides && sides.X) players.push({ side: "X", name: sides.X, avatar });
  if (sides && sides.O) players.push({ side: "O", name: sides.O });
  const winnerName =
    result === "draw"
      ? ""
      : result === "X"
        ? (sides && sides.X) || ""
        : (sides && sides.O) || "";
  return {
    id,
    timestamp,
    game,
    result,
    moves,
    mode,
    players,
    winnerName,
    ...(Array.isArray(initialZombies) ? { initialZombies: [...initialZombies] } : {}),
    ...(Array.isArray(infections) ? { infections: [...infections] } : {}),
  };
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
