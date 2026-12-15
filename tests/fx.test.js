import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  FX_MAX_PARTICLES,
  prefersReducedMotion,
  fxEnabled,
  burstAt,
  shake,
  winMoment,
  initShellFx,
  zapLogo,
} from "../src/fx.js";

describe("BRUTEST DR-12 shared fx layer (src/fx.js)", () => {
  it("caps the particle budget for weak hardware", () => {
    assert.ok(FX_MAX_PARTICLES >= 10 && FX_MAX_PARTICLES <= 80);
  });

  it("Node-safe: no window means every entry point is a silent no-op", () => {
    assert.equal(prefersReducedMotion(null), false);
    assert.equal(fxEnabled(null), true); // enabled, but nothing to animate
    assert.doesNotThrow(() => burstAt(null, 10, 10));
    assert.doesNotThrow(() => shake(null));
    assert.doesNotThrow(() => winMoment(null));
    assert.doesNotThrow(() => initShellFx(null));
    assert.doesNotThrow(() => zapLogo(null));
  });

  it("zapLogo toggles the zap class on the hero logo and is motion-gated", () => {
    // Reduced motion: initShellFx must not wire zaps at all (no logo lookup).
    const calmWin = { matchMedia: () => ({ matches: true }), document: { getElementById: () => { throw new Error("touched DOM under reduced motion"); } } };
    assert.doesNotThrow(() => initShellFx(calmWin));
    // Motion on: the zap class is re-triggered on the logo element.
    const classes = new Set();
    const logo = {
      classList: {
        remove: (c) => classes.delete(c),
        add: (c) => classes.add(c),
      },
      offsetWidth: 0,
      addEventListener: () => {},
    };
    const win = {
      matchMedia: () => ({ matches: false }),
      document: { getElementById: (id) => (id === "logo" ? logo : null) },
    };
    zapLogo(win);
    assert.ok(classes.has("zap"), "zap class applied to logo");
  });

  it("zap fires on hover (pointerenter), not on a random timer", () => {
    const listeners = {};
    const classes = new Set();
    const logo = {
      classList: {
        remove: (c) => classes.delete(c),
        add: (c) => classes.add(c),
      },
      offsetWidth: 0,
      addEventListener: (type, fn) => {
        listeners[type] = fn;
      },
    };
    let intervals = 0;
    const win = {
      matchMedia: () => ({ matches: false }),
      setInterval: () => {
        intervals += 1;
        return 1;
      },
      document: {
        getElementById: (id) => (id === "logo" ? logo : null),
        querySelectorAll: () => [],
        addEventListener: () => {},
      },
      addEventListener: () => {},
    };
    initShellFx(win);
    assert.equal(typeof listeners.pointerenter, "function", "logo zaps on pointerenter (hover)");
    listeners.pointerenter({});
    assert.ok(classes.has("zap"), "hover triggers a zap burst");
    // Touch/tap still works: click remains wired too.
    assert.equal(typeof listeners.click, "function", "click stays wired for touch");
    assert.equal(intervals, 0, "no random zap timer remains");
  });

  it("detects prefers-reduced-motion from the window matchMedia", () => {
    const win = { matchMedia: () => ({ matches: true }) };
    assert.equal(prefersReducedMotion(win), true);
    assert.equal(fxEnabled(win), false);
    const win2 = { matchMedia: () => ({ matches: false }) };
    assert.equal(prefersReducedMotion(win2), false);
  });

  it("an old window without matchMedia counts as motion-safe", () => {
    const win = {};
    assert.equal(prefersReducedMotion(win), false);
  });

  it("reduced motion disables burst and shake effects", () => {
    const win = { matchMedia: () => ({ matches: true }) };
    // A fake element that throws if anything touches it.
    const poison = () => {
      throw new Error("fx must not touch the DOM under reduced motion");
    };
    win.document = {
      getElementById: poison,
      querySelectorAll: poison,
      createElement: poison,
      addEventListener: poison,
      body: { classList: { add: poison, remove: poison } },
    };
    const el = { classList: { add: poison, remove: poison }, offsetWidth: 0 };
    assert.doesNotThrow(() => burstAt(win, 5, 5));
    assert.doesNotThrow(() => shake(el, win));
    assert.doesNotThrow(() => winMoment(el, win));
    assert.doesNotThrow(() => initShellFx(win));
  });

  it("exports are all functions (stable api for later slices)", () => {
    for (const fn of [prefersReducedMotion, fxEnabled, burstAt, shake, winMoment, initShellFx]) {
      assert.equal(typeof fn, "function");
    }
  });
});