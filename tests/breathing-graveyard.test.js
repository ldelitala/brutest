// DR-20 S-1 — breathing graveyard: the idle signal wakes the Home strip.
// Unit: the onIdle helper (fake clock, fire-once-per-spell, re-arm, visibility
// gate). DOM: initIdleLife toggles .hero.awake + dock .idling on idle and
// settles them on the first activity, reduced-motion included. Markup/CSS:
// seven staggered hands, fog layer, eye-dart — all behind `.hero.awake`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { onIdle, initIdleLife, IDLE_GRAVEYARD_MS } from "../src/fx.js";
import { makeDocument } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

// --- test doubles -----------------------------------------------------------

function fakeClock() {
  const timers = new Map();
  let seq = 1;
  let now = 0;
  return {
    setTimeout(fn, ms) {
      const id = seq++;
      timers.set(id, { fn, at: now + (ms || 0) });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
    },
    size() {
      return timers.size;
    },
  };
}

function fakeDoc({ reduced = false } = {}) {
  const document = makeDocument(html);
  const listeners = new Map();
  document.addEventListener = (type, fn) => {
    (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn);
  };
  document._fire = (type, event = {}) => {
    for (const fn of listeners.get(type) ?? []) fn(event);
  };
  document._reduced = reduced;
  return document;
}

function fakeWin(document, { reduced = false } = {}) {
  const clock = fakeClock();
  const listeners = new Map();
  return {
    document,
    clock,
    matchMedia: (q) => ({ matches: reduced && q.includes("reduce"), media: q }),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    addEventListener(type, fn) {
      (listeners.get(type) ?? listeners.set(type, []).get(type)).push(fn);
    },
    _fire(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
  };
}

function bareWin({ reduced = false } = {}) {
  // Minimal win for the helper unit (no document needed for timing logic).
  const clock = fakeClock();
  return {
    clock,
    matchMedia: (q) => ({ matches: reduced, media: q }),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    addEventListener() {},
  };
}

// --- unit: the idle helper --------------------------------------------------

describe("onIdle helper (unit)", () => {
  it("fires onIdle once per idle spell after afterMs", () => {
    const win = bareWin();
    let fired = 0;
    onIdle({ afterMs: 10000, win, onIdle: () => (fired += 1) });
    win.clock.advance(9999);
    assert.equal(fired, 0, "not yet at the threshold");
    win.clock.advance(1);
    assert.equal(fired, 1, "fires once at the threshold");
    win.clock.advance(60000);
    assert.equal(fired, 1, "no re-fire within the same spell");
  });

  it("poke() re-arms and onWake fires on the next activity, once", () => {
    const win = bareWin();
    let fired = 0;
    let woke = 0;
    const inst = onIdle({
      afterMs: 10000,
      win,
      onIdle: () => (fired += 1),
      onWake: () => (woke += 1),
    });
    win.clock.advance(10000);
    assert.equal(fired, 1);
    assert.equal(woke, 0, "no wake while still idle");
    inst.poke();
    assert.equal(woke, 1, "wake fires on the first poke after idle");
    inst.poke();
    assert.equal(woke, 1, "wake fires only once per spell");
    win.clock.advance(10000);
    assert.equal(fired, 2, "the spell re-arms and fires again");
  });

  it("poke() before any idle only re-arms (no spurious wake)", () => {
    const win = bareWin();
    let woke = 0;
    const inst = onIdle({ afterMs: 10000, win, onWake: () => (woke += 1) });
    inst.poke();
    assert.equal(woke, 0);
    win.clock.advance(10000);
    assert.equal(win.clock.size(), 0, "timer is single, not stacked");
  });

  it("stays quiet while hidden, then fires once visible", () => {
    const win = bareWin();
    let visible = false;
    let fired = 0;
    onIdle({ afterMs: 10000, win, isVisible: () => visible, onIdle: () => (fired += 1) });
    win.clock.advance(30000);
    assert.equal(fired, 0, "hidden: no fire, the spell keeps waiting");
    visible = true;
    win.clock.advance(10000);
    assert.equal(fired, 1, "visible again: fires on the next quiet beat");
  });

  it("IDLE_GRAVEYARD_MS is the 10s spell length", () => {
    assert.equal(IDLE_GRAVEYARD_MS, 10000);
  });
});

// --- DOM: idle life wiring ---------------------------------------------------

describe("initIdleLife (DOM)", () => {
  function setup(opts = {}) {
    const document = fakeDoc();
    const win = fakeWin(document, opts);
    initIdleLife(win);
    return { document, win };
  }

  it("idle >10s wakes the graveyard and the dock while Home is visible", () => {
    const { document, win } = setup();
    const hero = document.querySelector(".hero");
    const dock = ["dock-home", "history-btn", "mute-toggle"].map((id) =>
      document.getElementById(id),
    );
    win.clock.advance(IDLE_GRAVEYARD_MS);
    assert.ok(hero.classList.contains("awake"), "hero gains .awake");
    for (const btn of dock) assert.ok(btn.classList.contains("idling"), "dock goes .idling");
    assert.equal(win.clock.size(), 0, "single timer, no stacking");
  });

  it("the first activity settles everything (any of the four signals)", () => {
    for (const signal of ["pointermove", "pointerdown", "keydown", "touchstart"]) {
      const { document, win } = setup();
      const hero = document.querySelector(".hero");
      win.clock.advance(IDLE_GRAVEYARD_MS);
      assert.ok(hero.classList.contains("awake"), `${signal}: awake first`);
      if (signal === "pointermove" || signal === "pointerdown") document._fire(signal);
      else win._fire(signal);
      assert.ok(!hero.classList.contains("awake"), "settled on wake");
      for (const id of ["dock-home", "history-btn", "mute-toggle"]) {
        assert.ok(!document.getElementById(id).classList.contains("idling"));
      }
    }
  });

  it("no wake while a game page is open (Home hidden)", () => {
    const { document, win } = setup();
    document.getElementById("home-page").hidden = true;
    const hero = document.querySelector(".hero");
    win.clock.advance(IDLE_GRAVEYARD_MS * 3);
    assert.ok(!hero.classList.contains("awake"), "hidden Home stays asleep");
    document.getElementById("home-page").hidden = false;
    win.clock.advance(IDLE_GRAVEYARD_MS);
    assert.ok(hero.classList.contains("awake"), "back on Home, the spell lands");
  });

  it("reduced motion: the helper ticks but no visual class runs", () => {
    const { document, win } = setup({ reduced: true });
    win.clock.advance(IDLE_GRAVEYARD_MS);
    assert.ok(!document.querySelector(".hero").classList.contains("awake"), "no .awake");
    assert.ok(!document.getElementById("dock-home").classList.contains("idling"), "no .idling");
  });
});

// --- markup + CSS: the visuals behind .awake ---------------------------------

describe("graveyard visuals (markup + CSS)", () => {
  it("seven bony hands ride the shared #hand def, staggered", () => {
    const hands = html.match(/class="hand h\d"/g) ?? [];
    assert.equal(hands.length, 7, "seven hands between the stones");
    assert.equal((html.match(/<use href="#hand"\/>/g) ?? []).length >= 7, true);
    const delays = [...css.matchAll(/\.hero\.awake \.hand\.h\d \{[^}]*animation-delay: ([\d.]+)s/g)]
      .map((m) => parseFloat(m[1]));
    assert.ok(delays.length >= 6, "per-hand stagger delays declared");
    for (const d of delays) assert.ok(d <= 0.36, `stagger ${d}s stays within 360ms`);
  });

  // T-103 QA regression: with left/width only under `.hero.awake`, the resting
  // hand had no width — the svg fell back to the replaced-element default size
  // and its clipped wrist showed as a giant cream slab over the graveyard. The
  // geometry below is computed from the CSS values, not matched as text, so the
  // hiding math is proven rather than described.
  describe("hand geometry (computed from CSS values)", () => {
    const ruleBody = (selector) => {
      const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const m = css.match(new RegExp(`${esc}\\s*\\{([^}]*)\\}`));
      assert.ok(m, `rule ${selector} exists`);
      return m[1];
    };
    const px = (body, prop) => {
      const m = body.match(new RegExp(`${prop}:\\s*(-?[\\d.]+)px`));
      return m ? parseFloat(m[1]) : null;
    };

    const base = ruleBody(".hand");
    const ground = px(ruleBody(".graveyard::after"), "height");
    const restY = (() => {
      const m = base.match(/transform:\s*translateY\((-?[\d.]+)px\)/);
      return m ? parseFloat(m[1]) : null;
    })();
    const bottom = px(base, "bottom");
    // svg viewBox 0 0 50 95 -> rendered height = width * 95/50.
    const RATIO = 95 / 50;

    it("every hand has a base left/width (no dependence on .awake)", () => {
      for (let n = 1; n <= 7; n += 1) {
        const body = ruleBody(`.hand.h${n}`);
        assert.match(body, /left:\s*[\d.]+%/, `h${n} base left`);
        assert.ok(px(body, "width") > 0, `h${n} base width`);
      }
    });

    it("resting hands sit entirely under the ground strip", () => {
      assert.ok(restY != null && restY > 0 && bottom != null && ground != null);
      for (let n = 1; n <= 7; n += 1) {
        const w = px(ruleBody(`.hand.h${n}`), "width");
        const top = bottom - restY + w * RATIO; // box top above the strip bottom
        assert.ok(
          top <= ground,
          `h${n} resting top ${top}px must stay under the ${ground}px ground strip`,
        );
      }
    });

    it("the pop phase lifts fingered knuckles above the strip", () => {
      const pop = css.match(/@keyframes hand-pop \{([\s\S]*?)\n\}/)[1];
      const m = pop.match(/20%,\s*60% \{[^}]*translateY\((-?[\d.]+)px\)/);
      assert.ok(m, "pop hold phase exists");
      const holdY = parseFloat(m[1]);
      const widths = [1, 2, 3, 4, 5, 6, 7].map((n) => px(ruleBody(`.hand.h${n}`), "width"));
      // Box top above the ground strip during the held (settled) phase.
      const tops = widths.map((w) => bottom - holdY + w * RATIO);
      assert.ok(tops.every((t) => t > ground), "held hands rise above the soil line");
      // Fingers occupy viewBox y≈12..55; for the widest hand the finger zone
      // (svg top down to y55) must start above the strip, so fingers show.
      const widest = Math.max(...widths);
      const scale = (widest * RATIO) / 95; // px per viewBox unit
      const fingerZoneTop = Math.max(...tops); // topmost box
      const fingerBottom = fingerZoneTop - 55 * scale; // bottom of fingers above strip line
      assert.ok(fingerBottom < fingerZoneTop && fingerBottom > ground,
        "finger band sits above the ground strip during the pop");
    });

    it(".awake adds only stagger delays, no sizing", () => {
      for (let n = 1; n <= 7; n += 1) {
        const body = ruleBody(`.hero.awake .hand.h${n}`);
        assert.match(body, /animation-delay/, `h${n} delays under .awake`);
        assert.doesNotMatch(body, /width|left/, `h${n} sizes live on the base rule`);
      }
    });
  });

  it("fog is a pseudo-layer on .graveyard, drifting only while awake", () => {
    assert.match(css, /\.hero\.awake \.graveyard::before/, "fog layer keyed to .awake");
    assert.match(css, /@keyframes fog-drift/, "fog drifts");
    assert.match(css, /translateX/, "drift is a translateX loop");
  });

  it("hands pop fast with an angry settle, from below the strip edge", () => {
    assert.match(css, /\.hero\.awake \.hand \{[^}]*animation: hand-pop/, "pop keyed to .awake");
    assert.match(css, /@keyframes hand-pop/, "hand-pop keyframes exist");
    // Burst timing: rise inside the first ~12% of a 2.8s loop (~0.3s).
    assert.match(css, /@keyframes hand-pop \{[\s\S]*?11% \{[^}]*translateY/, "fast rise");
  });

  it("eyes dart under .awake, overriding the finger-follow pupil", () => {
    assert.match(css, /\.hero\.awake \.eye i::after \{[^}]*animation: eye-dart/, "dart override");
    assert.match(css, /@keyframes eye-dart/, "eye-dart keyframes exist");
  });

  it("reduced-motion backstop still kills the whole strip", () => {
    assert.match(css, /prefers-reduced-motion: reduce/, "reduce block present");
  });
});