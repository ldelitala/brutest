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
