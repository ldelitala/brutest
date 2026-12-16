// src/fx.js
// DR-12 shared effect layer: one home for the zombie-horror motion budget.
// Every later slice (game skins) inherits these helpers instead of rolling
// its own particles/shake, so the weak-hardware cost stays capped in one file.
//
// Budget (locked):
//   - a single full-screen canvas, reused for every burst
//   - at most FX_MAX_PARTICLES per burst, at most 2 live bursts at once
//   - shake is a short CSS class, never a transform loop in JS
//   - eyes-follow-pointer writes one CSS custom property per eye, passive
//
// Accessibility: everything is gated by prefers-reduced-motion. When the user
// asks for less motion, prefersReducedMotion() is true and every entry point
// below becomes a silent no-op (the app stays fully playable, just still).
//
// Node-safe: no window means no-ops, so unit tests can import this module.

import { playCue } from "./sound.js";
import { getContext } from "./sound-synth.js";

// Weak-hardware particle budget: small bursts, hard cap.
export const FX_MAX_PARTICLES = 56;
// Never run more than this many simultaneous bursts.
const FX_MAX_BURSTS = 2;

// True when the user asked the OS to reduce motion. Missing matchMedia (old
// browsers, Node, test doubles) counts as motion-safe.
export function prefersReducedMotion(win = typeof window !== "undefined" ? window : null) {
  if (!win || typeof win.matchMedia !== "function") return false;
  try {
    return win.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}

// The single global switch: true when effects may actually animate.
export function fxEnabled(win = typeof window !== "undefined" ? window : null) {
  return !prefersReducedMotion(win);
}

// ---- particle bursts (canvas, budgeted) ----

let burstCanvas = null;
let liveBursts = 0;

function getCanvas(win) {
  if (!win || !win.document) return null;
  if (burstCanvas && burstCanvas.ownerDocument === win.document) return burstCanvas;
  let cv = win.document.getElementById("fx-burst");
  if (!cv) {
    cv = win.document.createElement("canvas");
    cv.id = "fx-burst";
    cv.setAttribute("aria-hidden", "true");
    win.document.body.appendChild(cv);
  }
  burstCanvas = cv;
  return cv;
}

// A small blood-spatter burst at viewport coords (x, y). No-ops under
// reduced motion, without a window, or when the burst budget is exhausted.
export function burstAt(win = typeof window !== "undefined" ? window : null, x = 0, y = 0) {
  if (!fxEnabled(win)) return;
  if (!win || liveBursts >= FX_MAX_BURSTS) return;
  const cv = getCanvas(win);
  const ctx = cv && typeof cv.getContext === "function" ? cv.getContext("2d") : null;
  if (!ctx) return;

  const dpr = Math.min(win.devicePixelRatio || 1, 2);
  const w = win.innerWidth || 320;
  const h = win.innerHeight || 480;
  cv.width = Math.floor(w * dpr);
  cv.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const particles = [];
  for (let i = 0; i < FX_MAX_PARTICLES; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 9;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 3,
      r: 2 + Math.random() * 4,
      life: 1,
    });
  }

  liveBursts += 1;
  let frames = 0;
  const step = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.vy += 0.45;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.97;
      p.life -= 0.02;
      if (p.life <= 0) continue;
      ctx.globalAlpha = Math.max(p.life, 0);
      ctx.fillStyle = p.r > 4 ? "#7a0703" : "#e3120b";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * (1 + Math.abs(p.vy) * 0.08), Math.atan2(p.vy, p.vx), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    frames += 1;
    if (frames < 60 && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(step);
    } else {
      ctx.clearRect(0, 0, w, h);
      liveBursts -= 1;
    }
  };
  if (typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(step);
  else {
    ctx.clearRect(0, 0, w, h);
    liveBursts -= 1;
  }
}

// Burst centered on an element's viewport box (no-op without geometry).
export function burstAtElement(win = typeof window !== "undefined" ? window : null, el = null) {
  if (!el || typeof el.getBoundingClientRect !== "function") return;
  const r = el.getBoundingClientRect();
  burstAt(win, r.left + r.width / 2, r.top + r.height / 2);
}

// ---- screen shake ----

// Short shake on an element via a CSS class; CSS owns the keyframes so the
// reduced-motion media query can kill it in one place. Skipped entirely when
// fx is disabled, so no DOM is touched under reduced motion.
export function shake(el = null, win = typeof window !== "undefined" ? window : null) {
  if (!el || !el.classList || !fxEnabled(win)) return;
  el.classList.remove("fx-shake");
  void el.offsetWidth; // restart the animation if it is already running
  el.classList.add("fx-shake");
}

// ---- win/lose moment ----

// The shared "moment" hook for every game: a brief CRT grain flash on the
// element plus a shake and a small blood burst. One call per finished round.
export function winMoment(el = null, win = typeof window !== "undefined" ? window : null) {
  if (!el || !fxEnabled(win)) return;
  if (el.classList) {
    el.classList.remove("fx-moment");
    void el.offsetWidth;
    el.classList.add("fx-moment");
  }
  shake(el);
  burstAtElement(win, el);
}

// ---- DR-20 S-1: the idle signal ----
// One shared spell timer. Any activity (pointermove/pointerdown/keydown/
// touchstart, capture + passive) resets it; a quiet spell of `afterMs` fires
// `onIdle` once, and the next activity wakes (`onWake`) and re-arms. Timers
// ride the injected window so tests can drive a fake clock. Consumers check
// visibility themselves; reduced motion stays a consumer-side gate (the
// helper keeps ticking either way).
export function onIdle({ afterMs = 10000, isVisible = null, onIdle, onWake, win } = {}) {
  const w = win || (typeof window !== "undefined" ? window : null);
  const setT =
    w && typeof w.setTimeout === "function" ? w.setTimeout.bind(w) : (fn, ms) => setTimeout(fn, ms);
  const clearT =
    w && typeof w.clearTimeout === "function"
      ? w.clearTimeout.bind(w)
      : (id) => clearTimeout(id);
  let timer = null;
  let sleeping = false;
  const fire = () => {
    timer = null;
    if (typeof isVisible === "function" && !isVisible()) {
      arm(); // hidden: the spell waits for a visible beat, still one fire
      return;
    }
    if (!sleeping) {
      sleeping = true;
      if (typeof onIdle === "function") onIdle();
    }
  };
  const arm = () => {
    clear();
    timer = setT(fire, afterMs);
  };
  const clear = () => {
    if (timer != null) {
      clearT(timer);
      timer = null;
    }
  };
  const poke = () => {
    if (sleeping) {
      sleeping = false;
      if (typeof onWake === "function") onWake();
    }
    arm();
  };
  const CAP = { capture: true, passive: true };
  const target = (w && w.document) || (typeof document !== "undefined" ? document : null);
  if (target && typeof target.addEventListener === "function") {
    target.addEventListener("pointermove", poke, CAP);
    target.addEventListener("pointerdown", poke, CAP);
  }
  if (w && typeof w.addEventListener === "function") {
    w.addEventListener("keydown", poke, CAP);
    w.addEventListener("touchstart", poke, CAP);
  }
  arm();
  return { poke };
}

// The S-1 spell length: Home goes to sleep after ten quiet seconds.
export const IDLE_GRAVEYARD_MS = 10000;
// Press-and-hold contract for the dock: hold this long, and a drag beyond
// this many pixels cancels the hold.
export const DOCK_HOLD_MS = 500;
export const DOCK_HOLD_SLOP_PX = 8;

// Press-and-hold on a dock button: a quiet 500ms press raises `.riled` (a
// one-shot bigger reaction; CSS owns the animation). Any earlier pointerup,
// a drag past the slop, or a pointercancel cancels it; quick taps never touch
// the class, so clicks keep their normal behaviour. `animationend` re-arms.
export function wireDockHold(btn, win) {
  if (!btn || typeof btn.addEventListener !== "function") return;
  const w = win || (typeof window !== "undefined" ? window : null);
  const setT =
    w && typeof w.setTimeout === "function"
      ? w.setTimeout.bind(w)
      : (fn, ms) => setTimeout(fn, ms);
  const clearT =
    w && typeof w.clearTimeout === "function"
      ? w.clearTimeout.bind(w)
      : (id) => clearTimeout(id);
  let timer = null;
  let sx = 0;
  let sy = 0;
  const cancel = () => {
    if (timer != null) {
      clearT(timer);
      timer = null;
    }
  };
  btn.addEventListener("pointerdown", (event) => {
    cancel();
    sx = (event && event.clientX) || 0;
    sy = (event && event.clientY) || 0;
    timer = setT(() => {
      timer = null;
      if (!btn.classList) return;
      btn.classList.remove("riled");
      void btn.offsetWidth; // restart in case a previous shot lingered
      btn.classList.add("riled");
    }, DOCK_HOLD_MS);
  });
  btn.addEventListener("pointermove", (event) => {
    if (timer == null) return;
    const dx = Math.abs(((event && event.clientX) || 0) - sx);
    const dy = Math.abs(((event && event.clientY) || 0) - sy);
    if (dx > DOCK_HOLD_SLOP_PX || dy > DOCK_HOLD_SLOP_PX) cancel();
  });
  btn.addEventListener("pointerup", cancel);
  btn.addEventListener("pointercancel", cancel);
  btn.addEventListener("animationend", (event) => {
    const name = (event && event.animationName) || "";
    if (name.indexOf("riled") === 0 && btn.classList) btn.classList.remove("riled");
  });
}

// Wires the whole S-1 idle life once: `.hero.awake` (fog, hands, darting
// eyes) plus `.idling` micro-loops on the three dock buttons, all settled by
// the first activity. Single helper instance — no consumer rolls its own
// timer. Reduced motion: the spell still ticks, but no visual class runs.
export function initIdleLife(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document || typeof win.document.querySelector !== "function") return;
  const hero = win.document.querySelector(".hero");
  const dockBtns = ["dock-home", "history-btn", "mute-toggle"]
    .map((id) => win.document.getElementById(id))
    .filter(Boolean);
  if (!hero && dockBtns.length === 0) return;
  const homeVisible = () => {
    const home = win.document.getElementById("home-page");
    return !home || home.hidden === false;
  };
  onIdle({
    afterMs: IDLE_GRAVEYARD_MS,
    win,
    isVisible: homeVisible,
    onIdle: () => {
      if (!fxEnabled(win)) return;
      if (hero) hero.classList.add("awake");
      for (const btn of dockBtns) btn.classList.add("idling");
    },
    onWake: () => {
      if (hero) hero.classList.remove("awake");
      for (const btn of dockBtns) btn.classList.remove("idling");
    },
  });
  if (!fxEnabled(win)) return; // reduced motion: no hold visuals either
  for (const btn of dockBtns) wireDockHold(btn, win);
}

// ---- ambient shell fx: eyes in the dark follow the finger ----

const EYE_SPOTS = [
  [8, 14],
  [78, 8],
  [88, 46],
  [4, 58],
  [62, 62],
  [40, 34, "red"],
  [92, 26],
];

function buildEyes(win) {
  const layer = win.document.getElementById("eyes");
  if (!layer) return;
  layer.innerHTML = "";
  for (const [x, y, tone] of EYE_SPOTS) {
    const eye = win.document.createElement("div");
    eye.className = tone ? `eye eye-${tone}` : "eye";
    eye.style.left = `${x}%`;
    eye.style.top = `${y}%`;
    eye.style.animationDelay = `${-Math.random() * 5}s`;
    eye.style.opacity = String(0.35 + Math.random() * 0.5);
    eye.innerHTML = "<i></i><i></i>";
    layer.appendChild(eye);
  }
}

function look(win, px, py) {
  const layer = win.document.getElementById("eyes");
  if (!layer) return;
  for (const eye of layer.querySelectorAll(".eye")) {
    const r = typeof eye.getBoundingClientRect === "function" ? eye.getBoundingClientRect() : null;
    if (!r) continue;
    const dx = Math.max(-3, Math.min(3, (px - r.left) / 40));
    for (const pupil of eye.querySelectorAll("i")) {
      pupil.style.setProperty("--px", `${dx}px`);
    }
  }
}

const lastZapByWin = new WeakMap();
const ZAP_COOLDOWN_MS = 180;

function elementPan(el, win) {
  if (!el || typeof el.getBoundingClientRect !== "function") return 0;
  const w = win && win.innerWidth ? win.innerWidth : 0;
  if (!w) return 0;
  const r = el.getBoundingClientRect();
  return Math.max(-0.75, Math.min(0.75, ((r.left + r.width / 2) / w - 0.5) * 1.4));
}

// One RGB-split glitch burst on the brutalist hero logo; CSS owns the
// keyframes, JS only re-triggers the class.
export function zapLogo(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document) return;
  const logo = win.document.getElementById("logo");
  if (!logo || !logo.classList) return;
  logo.classList.remove("zap");
  void logo.offsetWidth; // restart the animation if it is already running
  logo.classList.add("zap");
  if (fxEnabled(win)) {
    const now = Date.now();
    const last = lastZapByWin.get(win) ?? 0;
    if (now - last >= ZAP_COOLDOWN_MS) {
      lastZapByWin.set(win, now);
      playCue("zap", null, { pan: elementPan(logo, win) }, undefined, getContext(win));
    }
  }
}

function wireLogoZaps(win) {
  const logo = win.document.getElementById("logo");
  if (!logo || typeof logo.addEventListener !== "function") return;
  // Zap on hover (pointerenter) so it happens when the player reaches for the
  // title; click stays wired so touch devices still get a burst on tap.
  logo.addEventListener("pointerenter", () => zapLogo(win));
  logo.addEventListener("click", () => zapLogo(win));
}

// ---- DR-19: zombie startle hop ----

// Tap slop: a pointerdown anywhere within this many px of a zombie's center
// counts as "tapped the zombie" (they are moving targets; snap kindly).
export const ZED_HOP_SLOP_PX = 40;

// Per-zombie physical attributes matching public/styles.css (--zs, --hop-dur).
function zedProfile(zed) {
  const cl = zed && zed.classList;
  if (cl && typeof cl.contains === "function") {
    if (cl.contains("z4")) return { scale: 0.65, airtime: 490 };
    if (cl.contains("z2")) return { scale: 0.8, airtime: 530 };
    if (cl.contains("z3")) return { scale: 1.15, airtime: 610 };
  }
  return { scale: 1.0, airtime: 580 };
}

// One hop: gate on the armed flag (one hop per entry/tap), re-trigger the
// class, and hand re-arming to the animationend listener below.
function hopNow(zed, win = null) {
  if (!zed || !zed.classList || zed._hopArmed === false) return false;
  zed._hopArmed = false;
  zed.classList.remove("hop");
  void zed.offsetWidth; // restart the animation if it is somehow re-run
  zed.classList.add("hop");
  const { scale, airtime } = zedProfile(zed);
  const pan = elementPan(zed, win);
  playCue("hop", null, { scale, airtime, pan }, undefined, win ? getContext(win) : null);
  return true;
}

function rearmHop(zed) {
  if (!zed || !zed.classList) return;
  zed.classList.remove("hop");
  zed._hopArmed = true;
}

// Wires the graveyard zombies: hover a `.zed` (or tap it / within the slop
// radius on touch) and it hops once, then keeps walking. Reduced-motion users
// get no wiring at all (the global CSS kill switch stays as backup).
export function initZombieHops(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document) return;
  if (typeof win.document.querySelector !== "function") return;
  if (!fxEnabled(win)) return;
  const graveyard = win.document.querySelector(".graveyard");
  if (!graveyard || typeof win.document.querySelectorAll !== "function") return;
  const zeds = Array.prototype.slice.call(win.document.querySelectorAll(".zed"));
  if (zeds.length === 0) return;
  for (const zed of zeds) {
    zed._hopArmed = true;
    if (typeof zed.addEventListener !== "function") continue;
    // The hop animation ends -> drop the class and re-arm for next entry.
    zed.addEventListener("animationend", (event) => {
      if (event && event.animationName === "hop") rearmHop(zed);
    });
    // Hover hops; touch pointerenter is ignored so a tap fires via the
    // graveyard snap path below exactly once.
    zed.addEventListener("pointerenter", (event) => {
      if (event && event.pointerType === "touch") return;
      hopNow(zed, win);
    });
  }
  if (typeof graveyard.addEventListener === "function") {
    graveyard.addEventListener(
      "pointerdown",
      (event) => {
        let best = null;
        let bestDist = Infinity;
        for (const zed of zeds) {
          const r = typeof zed.getBoundingClientRect === "function" ? zed.getBoundingClientRect() : null;
          if (!r) continue;
          const dx = (event.clientX || 0) - (r.left + r.width / 2);
          const dy = (event.clientY || 0) - (r.top + r.height / 2);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < bestDist) {
            bestDist = d;
            best = zed;
          }
        }
        if (best && bestDist <= ZED_HOP_SLOP_PX) hopNow(best, win);
      },
      { passive: true },
    );
  }
}

// Wires the ambient shell effects once at boot: eyes in the graveyard hero
// that track the pointer/finger, plus the logo glitch zaps (hover + tap).
// No-op under reduced motion or without DOM.
export function initShellFx(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document || typeof win.document.addEventListener !== "function") return;
  if (!fxEnabled(win)) return; // reduced motion: no ambient eyes, no tracking, no zaps
  buildEyes(win);
  wireLogoZaps(win);
  if (!fxEnabled(win)) return;
  const onMove = (event) => look(win, event.clientX, event.clientY);
  win.document.addEventListener("pointermove", onMove, { passive: true });
  if (typeof win.addEventListener === "function") {
    win.addEventListener(
      "touchstart",
      (event) => {
        const t = event.touches && event.touches[0];
        if (t) look(win, t.clientX, t.clientY);
      },
      { passive: true },
    );
  }
}