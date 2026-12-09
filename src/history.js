// Pure, Node-testable Match History module.
// A match record carries: id, timestamp (ISO), game ("tic-tac-toe" | "connect-four"),
// result ("X" | "O" | "draw"), moves (array of played moves in order), mode ("Easy" | "Human vs Human").
export function createHistory() {
  return { matches: [] };
}

export function recordMatch(history, match) {
  return { matches: [...history.matches, match] };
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
