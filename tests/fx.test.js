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