// BRUTEST — DR-20 S-2 "Home Sparks": the ticker's personalities (rumours,
// moon phases, tiny haiku slipping between the battle cries), the `norte`
// codeword (cratered red moon + blood shadow under the logo), and the
// trophy-shelf poke (slow proud rattle / slow sulk). Zero deps. The pure
// helpers take injected rng / timers so the tests stay deterministic; the
// wiring functions at the bottom are the only thing app.js touches. All
// motion lives in CSS and obeys prefers-reduced-motion.

import { prefersReducedMotion } from "./fx.js";

// ---- ticker: segment building (pure) ----

// The marquee separator, matching the DR-12 static line: &nbsp;///&nbsp;.
export const TICKER_SEP = "\u00a0///\u00a0";
// One flavour segment slips in after roughly every third base cry.
export const FLAVOUR_EVERY = 3;

// Flavour pool keys (i18n dictionary): 12 rumours + 8 tiny haiku + 8 moon
// phases = 28 lines (>= 25). Moon phases use their own key family so the
// test plan can address them by index.
export const RUMOUR_COUNT = 12;
export const HAIKU_COUNT = 8;
export const MOON_COUNT = 8;
export const rumourKey = (i) => `ticker.flav.r${i + 1}`;
export const haikuKey = (i) => `ticker.flav.h${i + 1}`;
export const moonKey = (i) => `ticker.moon.${i}`;
export const FLAVOUR_KEYS = [
  ...Array.from({ length: RUMOUR_COUNT }, (_, i) => rumourKey(i)),
  ...Array.from({ length: HAIKU_COUNT }, (_, i) => haikuKey(i)),
  ...Array.from({ length: MOON_COUNT }, (_, i) => moonKey(i)),
];

// Deterministic PRNG (mulberry32): the ticker composition is stable for a
// fixed seed, so tests can pin it and the boot can seed by calendar day.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// One stable draw per calendar day: the cabinet rolls the same rumours all
// day and mints fresh ones tomorrow.
export function dayRng(date = new Date()) {
  const seed =
    date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  return mulberry32(seed);
}

// Lunar phase octant (0 = new, 4 = full) from the local date. Reference:
// the new moon of 2000-01-06 18:14 UTC; synodic month 29.530588853 days.
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14);
export function moonPhaseIndex(date) {
  const days = (date.getTime() - NEW_MOON_REF) / 86400000;
  const phase = ((days / SYNODIC_DAYS) % 1 + 1) % 1;
  return Math.floor(phase * MOON_COUNT) % MOON_COUNT;
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Build one loop's segments: every base cry (from the dictionary, so the
 * language toggle is honoured) with a flavour segment slipping in after
 * roughly every third cry. The first flavour slot is today's moon phase;
 * the rest are a shuffled, non-repeating draw from the pool.
 */
export function buildTickerSegments({ t, date = new Date(), rng = Math.random }) {
  const cries = String(t("ticker.cries") ?? "")
    .split(TICKER_SEP)
    .filter(Boolean);
  const todayMoon = moonKey(moonPhaseIndex(date));
  const rest = FLAVOUR_KEYS.filter((k) => k !== todayMoon).map((k) => t(k));
  const seq = [t(todayMoon), ...shuffled(rest, rng)].filter(Boolean);
  const segs = [];
  for (const cry of cries) {
    segs.push(cry);
    if (segs.length % FLAVOUR_EVERY === 0 && seq.length) segs.push(seq.shift());
  }
  // Guarantee at least one flavour segment even for very short cry lists.
  if (!segs.some((s) => !cries.includes(s)) && seq.length) segs.push(seq.shift());
  return segs;
}

/**
 * The full marquee text: every segment joined by &nbsp;///&nbsp;, then the
 * same half doubled — the seam the translateX(-50%) marquee loops on. The
 * marquee CSS itself is untouched; only the span's text changes.
 */
export function buildTickerText({ t, date = new Date(), rng = Math.random }) {
  const half = buildTickerSegments({ t, date, rng }).join(TICKER_SEP) + TICKER_SEP;
  return half + half;
}

/** Paint the ticker span's text (content swap only). Returns the text. */
export function renderTicker({ doc, t, date = new Date(), rng = Math.random }) {
  const span = doc && doc.querySelector ? doc.querySelector(".ticker span") : null;
  if (!span) return "";
  const text = buildTickerText({ t, date, rng });
  span.textContent = text;
  return text;
}

// ---- codeword: the `norte` ring buffer (pure) ----

/**
 * Ring buffer of the last `size` letters (case-insensitive; non-letters are
 * ignored). Fires onMatch the moment the window spells `word`, then resets
 * so the codeword re-arms immediately.
 */
export function createCodeword({ word = "norte", onMatch } = {}) {
  const size = word.length;
  let buf = "";
  return {
    get buffer() {
      return buf;
    },
    push(ch) {
      if (typeof ch !== "string" || ch.length !== 1 || !/[a-z]/i.test(ch)) return false;
      buf = (buf + ch.toLowerCase()).slice(-size);
      if (buf === word) {
        buf = "";
        if (onMatch) onMatch();
        return true;
      }
      return false;
    },
    reset() {
      buf = "";
    },
  };
}

/**
 * Wire the codeword to window keydown. Guards: the key target must not be a
 * text field (INPUT/TEXTAREA/contenteditable) and Home must be the visible
 * view (#home-page not hidden). A match drops `.moonred` on .hero (the
 * cratered red moon) and `.bleed` on the logo (the blood shadow) for ~3 s;
 * the buffer resets on the match, so it re-arms at once.
 */
export function initCodewordFx({ win, doc, setTimer, clearTimer, holdMs = 3000 }) {
  const hero = doc && doc.querySelector ? doc.querySelector(".hero") : null;
  const logo = doc && doc.getElementById ? doc.getElementById("logo") : null;
  if (!win || !hero || !logo) return null;
  const set = setTimer || ((fn, ms) => setTimeout(fn, ms));
  const clr = clearTimer || ((id) => clearTimeout(id));
  let timer = null;
  const codeword = createCodeword({
    onMatch() {
      if (timer !== null) clr(timer);
      hero.classList.add("moonred");
      logo.classList.add("bleed");
      timer = set(() => {
        hero.classList.remove("moonred");
        logo.classList.remove("bleed");
        timer = null;
      }, holdMs);
    },
  });
  win.addEventListener("keydown", (e) => {
    const target = e.target || {};
    if (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable === true
    ) {
      return;
    }
    const home = doc.getElementById("home-page");
    if (home && home.hidden) return;
    codeword.push(e.key ?? "");
  });
  return codeword;
}

// ---- trophy poke: slow rattle (earned) / slow sulk (locked) ----

/**
 * Decorative tap reaction for the trophy shelf, via event delegation on the
 * shelf. An earned badge gets `.poke` (slow proud rattle, ~2.4 s cycle); a
 * locked one `.poke` too (slow sulk ~2.8 s + the "?" jiggle ~2.4 s, both CSS
 * variants of `.trophy-locked.poke`). `.poke` comes off on the badge's own
 * animationend, and a second tap toggles it off early — either way it
 * re-arms. Under reduced motion the rattle class never lands: a `.poke-still`
 * flash stands in and clears on a short timer. Unlock state, counts, styling
 * data, roles and focus are untouched — the shelf only gains/removes classes.
 */
export function initTrophyPoke({ win, shelf, setTimer, stillMs = 600 }) {
  if (!shelf || typeof shelf.addEventListener !== "function") return null;
  const reduced = prefersReducedMotion(win);
  const set = setTimer || ((fn, ms) => setTimeout(fn, ms));
  shelf.addEventListener("click", (e) => {
    const target = e.target;
    const el = target && typeof target.closest === "function" ? target.closest(".trophy") : null;
    if (!el || typeof el.classList?.contains !== "function") return;
    if (el.classList.contains("poke") || el.classList.contains("poke-still")) {
      el.classList.remove("poke", "poke-still"); // tap again: settle early (re-arm)
      return;
    }
    el.classList.remove("poke", "poke-still");
    if (reduced) {
      el.classList.add("poke-still");
      set(() => el.classList.remove("poke-still"), stillMs);
    } else {
      el.classList.add("poke");
    }
  });
  // The badge's own animation ending re-arms it. Child animations (the "?"
  // jiggle) bubble first and are ignored until the badge itself settles.
  shelf.addEventListener("animationend", (e) => {
    const el = e.target;
    if (
      el &&
      el.classList &&
      el.classList.contains("trophy") &&
      el.classList.contains("poke")
    ) {
      el.classList.remove("poke");
    }
  });
  return shelf;
}