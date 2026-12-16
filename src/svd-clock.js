// src/svd-clock.js
// Chess clock for Scacchi vs Dama (DR-21 S-2): pure, DOM-free, Node-testable.
//
// Time controls: 3+2 / 5+0 / 10+0 (minutes + Fischer increment in seconds),
// picked pre-match and remembered in storage (default 5+0). The clock object
// carries both sides' remaining ms; tickOn(side, ms) burns only the ticking
// side's time, addIncrement(side) adds the Fischer bonus on a completed move,
// and flagFallen() reports the side whose clock hit 0 — and only that side:
// the fall is sticky, the frozen side never ticks again.
//
// formatClockMs renders the mm:ss the two .clock panels show.

export const SVD_TIME_CONTROLS = [
  { key: "3+2", minutes: 3, increment: 2 },
  { key: "5+0", minutes: 5, increment: 0 },
  { key: "10+0", minutes: 10, increment: 0 },
];

export const SVD_TIME_DEFAULT = "5+0";
export const SVD_TIME_KEY = "brutest-svd-time";

// "m+s" -> { key, minutes, increment }; anything else (incl. junk in storage)
// -> null. Non-negative integers only; the key is canonicalised ("03+2" -> "3+2").
export function parseTimeControl(key) {
  const m = /^(\d+)\+(\d+)$/.exec(String(key ?? "").trim());
  if (!m) return null;
  return { key: `${Number(m[1])}+${Number(m[2])}`, minutes: Number(m[1]), increment: Number(m[2]) };
}

// Storage round-trip: the remembered control survives a visit; a missing or
// corrupt value falls back to the default (5+0). `store` is any { getItem,
// setItem } (the browser passes localStorage; tests pass a Map shim).
export function loadTimeControl(store) {
  try {
    return parseTimeControl(store?.getItem(SVD_TIME_KEY)) ?? parseTimeControl(SVD_TIME_DEFAULT);
  } catch {
    return parseTimeControl(SVD_TIME_DEFAULT);
  }
}

export function saveTimeControl(store, key) {
  const tc = parseTimeControl(key);
  if (!tc) return null;
  try {
    store?.setItem(SVD_TIME_KEY, tc.key);
  } catch {
    // Blocked storage: the choice still applies for the session.
  }
  return tc;
}

export function createClock({ minutes, increment }) {
  const ms = Math.max(0, Number(minutes) || 0) * 60_000;
  return {
    minutes,
    increment,
    chessMs: ms,
    damaMs: ms,
    fallen: null,
    // Burn ms off the side to move. The first fall is the flag: sticky, and
    // the other side freezes (a "0+0" boot flags exactly the side that ticks).
    tickOn(side, ms) {
      if (this.fallen !== null) return;
      const k = side === "chess" ? "chessMs" : "damaMs";
      this[k] = Math.max(0, this[k] - Math.max(0, ms));
      if (this[k] === 0) this.fallen = side;
    },
    // Fischer bonus on the mover's completed move.
    addIncrement(side) {
      if (this.fallen !== null) return;
      this[side === "chess" ? "chessMs" : "damaMs"] += Math.max(0, Number(this.increment) || 0) * 1000;
    },
    flagFallen() {
      return this.fallen;
    },
  };
}

// mm:ss for the clock panels: floor to the second (179_900 -> "02:59"),
// minutes past 99 render as-is ("100:05").
export function formatClockMs(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}