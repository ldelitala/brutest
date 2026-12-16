// Zombie City Sweep — pure, Node-testable engine (DR-16 S-1).
// Minesweeper deduction loop with a spread twist: every N player moves a
// "rumble" infects one adjacent block that is unopened, unflagged and not
// proven safe by neighbour counts. Flagged tiles never infect. Win = every
// safe block opened; lose = you open a zombie or infection reaches the cap.
//
// State is mutated in place (Othello style); the UI calls a transition and
// re-renders. Indices are row-major: i = y * w + x.

export const TIERS = {
  easy: { w: 9, h: 9, z: 10, rumbleEvery: 4, cap: 50 },
  medium: { w: 12, h: 12, z: 20, rumbleEvery: 3, cap: 60 },
  hard: { w: 16, h: 16, z: 35, rumbleEvery: 2, cap: 70 },
};

export const TIERS_ORDER = ["easy", "medium", "hard"];

/** Create a fresh game for a tier ("easy" | "medium" | "hard"). */
export function createGame(tier = "easy", rand = Math.random) {
  const t = TIERS[tier];
  if (!t) throw new Error(`Unknown tier: ${tier}`);
  const state = {
    tier,
    w: t.w,
    h: t.h,
    z: t.z,
    rumbleEvery: t.rumbleEvery,
    cap: t.cap,
    zombies: new Set(),
    opened: new Set(),
    flags: new Set(),
    fresh: new Set(), // tiles infected by the last rumble (UI flash)
    infections: [], // every rumble-infected cell, in order (replay log)
    movesLeft: t.rumbleEvery,
    moves: 0,
    status: "playing", // "playing" | "won" | "lost"
    hit: null, // the zombie cell the player clicked (loss by zombie)
  };
  placeZombies(state, rand);
  return state;
}

function placeZombies(state, rand) {
  const total = state.w * state.h;
  let guard = 0;
  while (state.zombies.size < state.z && guard++ < state.z * 50) {
    state.zombies.add(Math.floor(rand() * total) % total);
  }
  // Deterministic fallback for crowded boards: fill the first free cells.
  for (let i = 0; state.zombies.size < state.z && i < total; i++) {
    state.zombies.add(i);
  }
}

/** The 8 compass neighbours of a cell. */
export function neighbors(state, i) {
  const x = i % state.w;
  const y = Math.floor(i / state.w);
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < state.w && ny >= 0 && ny < state.h) {
        out.push(ny * state.w + nx);
      }
    }
  }
  return out;
}

/** Number of zombie blocks touching cell i. */
export function count(state, i) {
  return neighbors(state, i).filter((n) => state.zombies.has(n)).length;
}

function flaggedAround(state, j) {
  return neighbors(state, j).filter((n) => state.flags.has(n)).length;
}

// A cell is "proven safe" when some opened neighbour's number is satisfied:
// its zombie count equals its flagged-neighbour count, so every unflagged
// neighbour of that number is safe by deduction.
function provenSafe(state, i) {
  return neighbors(state, i).some(
    (j) => state.opened.has(j) && count(state, j) === flaggedAround(state, j),
  );
}

/** Infection percentage of the grid (rounded, plain number for the HUD). */
export function infectionPct(state) {
  return Math.round((100 * state.zombies.size) / (state.w * state.h));
}

/** Safe blocks left to open. */
export function remaining(state) {
  return state.w * state.h - state.opened.size - state.zombies.size;
}

/**
 * Open a block. No-op on opened/flagged cells; a zombie means the run is lost
 * (the clicked cell becomes `state.hit`). Zero-count areas flood-open. Every
 * move that opens something spends one rumble step; at zero the rumble fires.
 */
export function open(state, i, pick) {
  if (state.status !== "playing") return state;
  if (i < 0 || i >= state.w * state.h) throw new Error(`Invalid cell: ${i}`);
  if (state.opened.has(i) || state.flags.has(i)) return state;

  if (state.zombies.has(i)) {
    state.opened.add(i);
    state.hit = i;
    state.status = "lost";
    return state;
  }

  state.fresh.clear();
  const before = state.opened.size;
  floodOpen(state, i);
  if (state.opened.size === before) return state;

  state.moves += 1;
  state.movesLeft -= 1;
  if (state.movesLeft <= 0) rumble(state, pick);
  if (state.status === "playing" && state.opened.size + state.zombies.size === state.w * state.h) {
    state.status = "won";
  }
  return state;
}

function floodOpen(state, i) {
  if (state.opened.has(i) || state.flags.has(i) || state.zombies.has(i)) return;
  state.opened.add(i);
  if (count(state, i) === 0) {
    for (const n of neighbors(state, i)) floodOpen(state, n);
  }
}

/** Quarantine/release a block. No-op on opened cells; a zombie hides under its
 *  building, so it can be quarantined like any other block. */
export function toggleFlag(state, i) {
  if (state.status !== "playing") return state;
  if (state.opened.has(i)) return state;
  if (state.flags.has(i)) state.flags.delete(i);
  else state.flags.add(i);
  return state;
}

/**
 * Demo the loss (mockup's "Demo: partita persa" button): infect random safe
 * blocks — unopened, unflagged, zombie-free — until the infection reaches the
 * cap (or nothing is left to infect), then lose the city. The `hit` stays
 * null so the banner shows the cap text. No-op once the run is over.
 */
export function demoLose(state, rand = Math.random) {
  if (state.status !== "playing") return state;
  const total = state.w * state.h;
  let guard = 0;
  while (infectionPct(state) < state.cap && guard++ < total * total) {
    const free = [];
    for (let i = 0; i < total; i++) {
      if (!state.zombies.has(i) && !state.opened.has(i) && !state.flags.has(i)) free.push(i);
    }
    if (free.length === 0) break;
    state.zombies.add(free[Math.floor(rand() * free.length) % free.length]);
  }
  state.status = "lost";
  return state;
}

/**
 * The rumble: infect one random candidate adjacent to the horde. A candidate
 * is unopened, unflagged, not already a zombie, and not proven safe. `pick`
 * (cands) => target chooses the infection (default: uniform random), so a
 * replay can re-play the recorded infection and land on the same win/loss.
 * When nothing qualifies the rumble defers (the counter stays at 0 and
 * retries on the next move). Infection reaching the cap loses the city.
 */
const defaultPick = (cands) => cands[Math.floor(Math.random() * cands.length) % cands.length];

export function rumble(state, pick = defaultPick) {
  if (state.status !== "playing") return state;
  const seen = new Set();
  const cands = [];
  for (const z of state.zombies) {
    for (const n of neighbors(state, z)) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (state.zombies.has(n) || state.flags.has(n) || state.opened.has(n)) continue;
      if (provenSafe(state, n)) continue;
      cands.push(n);
    }
  }
  if (cands.length === 0) return state; // defer: movesLeft stays at 0
  let target = pick(cands);
  if (!cands.includes(target)) target = defaultPick(cands); // stale hook target
  state.zombies.add(target);
  state.fresh = new Set([target]);
  if (!state.infections) state.infections = [];
  state.infections.push(target);
  state.movesLeft = state.rumbleEvery;
  if (infectionPct(state) >= state.cap) state.status = "lost";
  return state;
}