// src/greeting.js
// DR-20 S-3 — name-greeting theatre: a sign-holder zombie shuffles into the
// graveyard hero, holds "Welcome back, NAME" for ~10 s, then shuffles off.
// Decorative clone of the DR-16 `.zed` pattern: it sets `--zs` (never a raw
// transform on the clone), walks via the `left` keyframes, and stays
// aria-hidden. Once per session: the guard lives in sessionStorage so a reload
// in the same tab never re-greets. No name -> no greeting. Reduced motion:
// the sign appears statically for the hold, then lifts away.
//
// Node-safe: everything takes the window as a parameter, so unit tests can
// feed it the dom-stub doubles.

import { t } from "./i18n.js";
import { prefersReducedMotion } from "./fx.js";

// sessionStorage key: set the moment a greeter spawns, for the whole session.
export const GREETED_KEY = "brutest-greeted";
// The sign clamps the name like the profile field does (maxlength 24).
export const SIGN_NAME_MAX = 24;
// How long the greeter holds the sign (owner's call: ~10 s).
export const GREET_HOLD_MS = 10000;
// Matches the `.out` sign-out keyframes in styles.css (walk-off duration).
export const SIGN_OUT_MS = 4000;

// Trim + clamp the sign name (the profile field is capped at 24 too).
export function clampName(name) {
  return typeof name === "string" ? name.trim().slice(0, SIGN_NAME_MAX) : "";
}

// Session storage that silently no-ops when unavailable (Node tests, blocked
// storage), mirroring identity.js/season.js storage discipline.
function sessionOf(win) {
  if (!win) return null;
  try {
    return win.sessionStorage || null;
  } catch {
    return null;
  }
}

// Spawn the greeting (or return null when it does not fire). Fires when:
// a non-empty name exists, the graveyard hero is present, and this session
// has not greeted yet. Sets the session guard immediately so a second call
// (or reload) never stacks greeters. Returns the spawned element.
export function initGreeting(
  win = typeof window !== "undefined" ? window : null,
  { name, holdMs = GREET_HOLD_MS, outMs = SIGN_OUT_MS } = {},
) {
  if (!win || !win.document || typeof win.document.querySelector !== "function") return null;
  const graveyard = win.document.querySelector(".graveyard");
  if (!graveyard || typeof graveyard.appendChild !== "function") return null;
  const clamped = clampName(name);
  if (!clamped) return null;

  const session = sessionOf(win);
  if (session) {
    try {
      if (session.getItem(GREETED_KEY)) return null; // already greeted this session
    } catch {
      // unreadable session: fall through and greet anyway (best effort)
    }
    try {
      session.setItem(GREETED_KEY, "1");
    } catch {
      // unwritable session: guard degrades to once-per-boot
    }
  }

  const reduced = prefersReducedMotion(win);
  const zed = win.document.createElement("div");
  zed.className = reduced ? "zed sign-holder reduced" : "zed sign-holder";
  zed.setAttribute("aria-hidden", "true");
  // DR-16 transform discipline: size rides on --zs, never a raw transform.
  zed.style.setProperty("--zs", "1");
  // Procedural silhouette from the shared sprite (string markup keeps the
  // browser parser in charge; the sign children are appended below).
  zed.innerHTML = '<svg viewBox="0 0 60 100" aria-hidden="true"><use href="#zombie"/></svg>';
  const sign = win.document.createElement("div");
  sign.className = "sign";
  sign.textContent = t("greet.sign", { name: clamped });
  const stick = win.document.createElement("div");
  stick.className = "stick";
  zed.appendChild(sign);
  zed.appendChild(stick);
  graveyard.appendChild(zed);

  if (reduced) {
    // Static sign for the hold, then lift away (no walk keyframes).
    win.setTimeout(() => zed.remove(), holdMs);
    return zed;
  }

  // Walk in (CSS), hold, then add `.out` for the walk-off; the animationend
  // removes the node, with a timer backstop for missed animation events.
  win.setTimeout(() => {
    zed.classList.add("out");
  }, holdMs);
  zed.addEventListener("animationend", (event) => {
    if (event && event.animationName === "sign-out") zed.remove();
  });
  win.setTimeout(() => zed.remove(), holdMs + outMs + 400);
  return zed;
}