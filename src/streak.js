export function createStreak() {
  return { X: 0, O: 0 };
}

export function recordResult(streak, game) {
  if (game.winner === "X") {
    return { ...streak, X: streak.X + 1, O: 0 };
  }
  if (game.winner === "O") {
    return { ...streak, O: streak.O + 1, X: 0 };
  }
  if (game.draw) {
    return { X: 0, O: 0 };
  }
  return { ...streak };
}
