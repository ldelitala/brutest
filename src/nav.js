// Pure, Node-testable hub + pages navigation registry.
// Each view is { id, type } where type ∈ "home" | "game" | "history" | "scores".
// createNav() registers the views and defaults the active view to the first
// home view (falling back to the first registered view). Adding a new game
// later = one extra view entry + one page + one tile; no shell rework.

export function createNav(views = []) {
  const ids = views.map((v) => v.id);
  const defaultId = views.find((v) => v.type === "home")?.id ?? views[0]?.id ?? null;
  return { views: ids, active: defaultId };
}

// Returns a new nav with the given view active, or the unchanged nav when the
// id is not registered (never throws, never creates an invalid state).
export function go(nav, id) {
  if (!nav.views.includes(id)) return nav;
  return { ...nav, active: id };
}

export function isActive(nav, id) {
  return nav.active === id;
}

// Hash deep-link aliases so a page (e.g. the Othello board) can open straight
// on a game: "#othello"/"#oth" -> oth, likewise ttt and cf4, plus history.
const HASH_ALIASES = {
  home: "home",
  ttt: "ttt",
  "tic-tac-toe": "ttt",
  cf4: "cf4",
  "connect-four": "cf4",
  oth: "oth",
  othello: "oth",
  zom: "zom",
  zombie: "zom",
  "zombie-sweep": "zom",
  history: "history",
  // Scores page (DR-16 S-2): the high-scores/leaderboard tables open directly,
  // so a link (or a screenshot) can show where a zombie win lands.
  scores: "scores",
  "high-scores": "scores",
  highscores: "scores",
};

// Returns the registered view id a location hash points at, or null when the
// hash is empty, unknown, or names a view that is not registered. Never throws.
export function viewFromHash(hash, views = []) {
  if (typeof hash !== "string") return null;
  const id = HASH_ALIASES[hash.replace(/^#/, "").trim().toLowerCase()];
  if (!id) return null;
  return views.some((v) => v.id === id) ? id : null;
}
