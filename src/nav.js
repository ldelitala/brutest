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
// on a game: "#othello"/"#oth" -> oth, likewise ttt, cf4 and serp, plus history.
const HASH_ALIASES = {
  home: "home",
  ttt: "ttt",
  "tic-tac-toe": "ttt",
  cf4: "cf4",
  "connect-four": "cf4",
  oth: "oth",
  othello: "oth",
  serp: "serp",
  serpents: "serp",
  // Scacchi vs Dama (DR-21): deep links land straight on the duel.
  svd: "svd",
  vsd: "svd",
  chess: "svd",
  dama: "svd",
  checkers: "svd",
  scacchi: "svd",
  // Spider Solitaire (DR-23): the solitaire page opens straight on its start screen.
  spi: "spi",
  spider: "spi",
  sol: "spi",
  solitario: "spi",
  spid: "spi",
  // Pass & Play deep links (DR-18 S-2): land straight on the two-human game.
  "serp-pnp": "serp",
  "pass-play": "serp",
  pnp: "serp",
  // Save & Resume re-shoot path (DR-18 S-3): land on Home with a seeded
  // mid-game Continue row so the row is on screen without playing a round.
  "serp-save": "home",
  "serp-continue": "home",
  zom: "zom",
  zombie: "zom",
  "zombie-sweep": "zom",
  history: "history",
  // Ledger-page aliases (T-113 re-shoot): "Registro" opens the same page.
  ledger: "history",
  registro: "history",
  // Scores page (DR-16 S-2): the high-scores/leaderboard tables open directly,
  // so a link (or a screenshot) can show where a zombie win lands.
  scores: "scores",
  "high-scores": "scores",
  highscores: "scores",
};

// True when the hash names a Pass & Play Serpents deep link (#serp-pnp,
// #pass-play, #pnp). Pair with viewFromHash to also pick the P&P mode.
export function isSerpPnpHash(hash) {
  if (typeof hash !== "string") return false;
  const norm = "#" + hash.replace(/^#/, "").trim().toLowerCase();
  return norm === "#serp-pnp" || norm === "#pass-play" || norm === "#pnp";
}

// True when the hash names a seeded Continue-row deep link (#serp-save,
// #serp-continue). Pair with viewFromHash to land on Home.
export function isSerpSaveHash(hash) {
  if (typeof hash !== "string") return false;
  const norm = "#" + hash.replace(/^#/, "").trim().toLowerCase();
  return norm === "#serp-save" || norm === "#serp-continue";
}

// Returns the registered view id a location hash points at, or null when the
// hash is empty, unknown, or names a view that is not registered. A "?query"
// suffix (e.g. "#serp?mid") is ignored. Never throws.
export function viewFromHash(hash, views = []) {
  if (typeof hash !== "string") return null;
  const id = HASH_ALIASES[hash.replace(/^#/, "").split("?")[0].trim().toLowerCase()];
  if (!id) return null;
  return views.some((v) => v.id === id) ? id : null;
}

// Scroll-target hashes (T-113 re-shoot): names a block on Home that should be
// scrolled into the viewport at load, so on-screen captures show the animated
// elements (the trophy-shelf sway) instead of only the hero landing. Returns
// "trophy" for #trophy/#shelf/#trophy-shelf/#badges, else null. Never throws.
const SCROLL_ALIASES = {
  trophy: "trophy",
  shelf: "trophy",
  "trophy-shelf": "trophy",
  badges: "trophy",
};

export function hashScrollTarget(hash) {
  if (typeof hash !== "string") return null;
  return SCROLL_ALIASES[hash.replace(/^#/, "").split("?")[0].trim().toLowerCase()] ?? null;
}
