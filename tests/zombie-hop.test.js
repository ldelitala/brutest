// DR-19 S-1 — zombie hop: hover/tap startle on the graveyard strip.
// CSS shape (--zs refactor, hop keyframes) + JS behavior (one hop per entry,
// re-arm, tap snap, reduced-motion gate) via the shared fx layer.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { initZombieHops, ZED_HOP_SLOP_PX, prefersReducedMotion } from "../src/fx.js";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const app = readFileSync(join(here, "..", "src", "app.js"), "utf8");

function blockOf(selector) {
  const idx = css.indexOf(selector);
  if (idx === -1) throw new Error(`selector not found: ${selector}`);
  const open = css.indexOf("{", idx);
  const close = css.indexOf("}", open);
  return css.slice(open, close + 1);
}

// --- test doubles -----------------------------------------------------------

function fakeZed(rect = { left: 0, top: 0, width: 54, height: 90 }) {
  const listeners = {};
  const classes = new Set();
  const hopsSeen = [];
  return {
    listeners,
    classes,
    hopsSeen,
    offsetWidth: 0,
    classList: {
      add: (c) => {
        classes.add(c);
        if (c === "hop") hopsSeen.push(Date.now());
      },
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    addEventListener: (type, fn) => {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    getBoundingClientRect: () => rect,
    fire(type, event = {}) {
      const fired = listeners[type] || [];
      for (const fn of fired) fn(event);
      // Observing whether a hop class landed counts a "hop" for assertions.
      return fired.length;
    },
    hopFired() {
      return classes.has("hop");
    },
  };
}

function fakeWindow({ zeds = [], reduced = false } = {}) {
  const graveyard = fakeZed({ left: -16, top: -18, width: 360, height: 130 });
  return {
    matchMedia: () => ({ matches: reduced }),
    document: {
      querySelector: (sel) => (sel === ".graveyard" ? graveyard : null),
      querySelectorAll: (sel) => (sel === ".zed" ? zeds : []),
      addEventListener: () => {},
    },
    addEventListener: () => {},
    _graveyard: graveyard,
  };
}

// --- CSS structure ----------------------------------------------------------

describe("DR-19 zombie hop (CSS, public/styles.css)", () => {
  it("composes the per-zombie scale via --zs instead of a raw transform", () => {
    const base = blockOf(".zed {");
    assert.match(base, /transform:\s*scale\(var\(--zs,\s*1\)\)/);
    const z2 = blockOf(".zed.z2 {");
    const z3 = blockOf(".zed.z3 {");
    const z4 = blockOf(".zed.z4 {");
    assert.match(z2, /--zs:\s*0\.8/);
    assert.match(z3, /--zs:\s*1\.15/);
    assert.match(z4, /--zs:\s*0\.65/);
    for (const [name, block] of [[".z2", z2], [".z3", z3], [".z4", z4]]) {
      assert.doesNotMatch(block, /transform:\s*scale/, `${name} keeps no raw scale`);
    }
    assert.match(z4, /opacity:\s*0\.7/, "z4 stays faint");
  });

  it("keeps the walk rhythm per zombie (same durations/delays, now via vars)", () => {
    const z2 = blockOf(".zed.z2 {");
    const z3 = blockOf(".zed.z3 {");
    const z4 = blockOf(".zed.z4 {");
    assert.match(z2, /--walk-delay:\s*-8s/) && assert.match(z2, /--walk-dur:\s*31s/);
    assert.match(z3, /--walk-delay:\s*-17s/) && assert.match(z3, /--walk-dur:\s*22s/);
    assert.match(z4, /--walk-delay:\s*-3s/) && assert.match(z4, /--walk-dur:\s*36s/);
    assert.match(css, /@keyframes walk\s*\{\s*to \{ left: calc\(100% \+ 70px\); \}\s*\}/);
    assert.ok(css.includes("@keyframes sway"), "sway keyframes untouched");
  });

  it("runs hop alongside walk on .zed.hop, composing the scale mid-hop", () => {
    const hopRule = blockOf(".zed.hop {");
    assert.match(hopRule, /walk\b/);
    assert.match(hopRule, /hop\b/);
    assert.match(hopRule, /var\(--walk-dur\)/);
    assert.match(hopRule, /var\(--hop-dur\)/);
    const frames = css.slice(css.indexOf("@keyframes hop"));
    const frame = frames.slice(0, frames.indexOf("\n}"));
    assert.match(frame, /scale\(var\(--zs, ?1\)\)/);
    assert.match(frame, /translateY\(var\(--hop-ry/, "hop rides translateY");
  });

  it("jumps much higher than the v2.4.0 hop, keeping per-zombie variety", () => {
    // T-100 review: "jump much higher still" — every zombie clears the first
    // review pass (base -30, z2 -26, z3 -32, z4 -20) by a wide margin.
    const heights = [".zed {", ".zed.z2 {", ".zed.z3 {", ".zed.z4 {"].map((sel) => {
      const m = blockOf(sel).match(/--hop-ry:\s*-(\d+)px/);
      return m ? Number(m[1]) : null;
    });
    for (const h of heights) {
      assert.ok(h !== null && h >= 38, `hop height ${h}px beats the first review pass (>=38)`);
    }
    assert.equal(heights[0], 54);
    assert.deepEqual(heights, [54, 46, 58, 38], "each zombie keeps a distinct height");
    // The graveyard strip gains headroom so taller hops do not clip heads.
    const gh = blockOf(".graveyard {").match(/height:\s*(\d+)px/);
    assert.ok(gh && Number(gh[1]) >= 185, `graveyard headroom ${gh && gh[1]}px clears the tall hops`);
  });

  it("airtime grows with jump height, staying varied per zombie", () => {
    // Realistic gravity: the airtime roughly tracks sqrt(height), so the
    // taller hops get longer durations (vs the old 350-450ms budget).
    const durations = [".zed {", ".zed.z2 {", ".zed.z3 {", ".zed.z4 {"].map((sel) => {
      const m = blockOf(sel).match(/--hop-dur:\s*(\d+)ms/);
      return m ? Number(m[1]) : null;
    });
    for (const d of durations) {
      assert.ok(d !== null && d >= 480 && d <= 660, `hop duration ${d}ms in the taller-airtime budget`);
    }
    assert.ok(new Set(durations).size >= 3, "hops feel slightly different per zombie");
    // Base (-54px) hops longer airtime than the small z4 (-38px).
    assert.ok(durations[0] > durations[3], "taller jump -> longer airtime");
  });

  it("shapes the hop like gravity: eased rise, accelerating fall, per segment", () => {
    // The whole-animation timing must be linear so each keyframe segment's
    // own animation-timing-function drives the arc.
    const hopRule = blockOf(".zed.hop {");
    assert.match(hopRule, /hop var\(--hop-dur\) linear/, "shorthand is linear; easing lives in keyframes");
    const frames = css.slice(css.indexOf("@keyframes hop"));
    const frame = frames.slice(0, frames.indexOf("\n}"));
    const segs = [...frame.matchAll(/animation-timing-function:\s*cubic-bezier\(([^)]+)\)/g)]
      .map((m) => m[1].split(",").map(Number));
    assert.ok(segs.length >= 2, "rise and fall segments carry their own easing");
    // Rise segment (toward the apex): control points ride high vs. x —
    // leaves fast, decelerates into the hang. Fall segment: y1 hugs zero,
    // gathering speed under gravity (near-symmetric airtime with the rise).
    const rise = segs[1];
    const fall = segs[2];
    assert.ok(rise[1] > rise[0] + 0.2, "rise easing decelerates toward the apex");
    assert.ok(fall[1] <= 0.15 && fall[0] > 0.4, "fall easing accelerates under gravity");
    // Squash on contact, settle back to rest.
    assert.match(frame, /scale\(calc\(var\(--zs.*?\* ?1\.0[5-9]/, "landing squash compresses x");
  });
});

// --- JS behavior ------------------------------------------------------------

describe("DR-19 zombie hop (JS, src/fx.js initZombieHops)", () => {
  it("is Node-safe and reduced-motion gated", () => {
    assert.doesNotThrow(() => initZombieHops(null));
    const calm = fakeWindow({ zeds: [fakeZed()], reduced: true });
    assert.equal(prefersReducedMotion(calm), true);
    assert.doesNotThrow(() => initZombieHops(calm));
    // No wiring under reduced motion: no listeners, no armed flag churn.
    const z = calm.document.querySelectorAll(".zed")[0];
    assert.deepEqual(Object.keys(z.listeners), []);
  });

  it("hops once per hover entry, then re-arms after the hop animation ends", () => {
    const z = fakeZed();
    const win = fakeWindow({ zeds: [z] });
    initZombieHops(win);

    z.fire("pointerenter", { pointerType: "mouse" });
    assert.ok(z.hopFired(), "pointerenter hops the zombie");
    assert.equal(z.hopsSeen.length, 1, "exactly one hop fired");
    // Lingering pointer: a second enter while the hop runs must not re-hop.
    z.fire("pointerenter", { pointerType: "mouse" });
    assert.equal(z.hopsSeen.length, 1, "one hop per entry: the linger does not re-hop");

    z.fire("animationend", { animationName: "sway" });
    assert.ok(z.hopFired(), "a non-hop animationend does not re-arm");
    z.fire("animationend", { animationName: "hop" });
    assert.ok(!z.hopFired(), "hop animationend drops the class");
    z.fire("pointerenter", { pointerType: "mouse" });
    assert.ok(z.hopFired(), "next entry hops again");
    assert.equal(z.hopsSeen.length, 2, "re-armed: second entry hops");
  });

  it("snaps taps on the graveyard to the nearest zombie within the slop radius", () => {
    const near = fakeZed({ left: 100, top: 40, width: 54, height: 90 }); // center (127, 85)
    const far = fakeZed({ left: 300, top: 40, width: 54, height: 90 }); // center (327, 85)
    const win = fakeWindow({ zeds: [near, far] });
    initZombieHops(win);
    const graveyard = win._graveyard;

    // Tap 30px off near's center -> near hops (40px slop).
    graveyard.fire("pointerdown", { clientX: 150, clientY: 85 });
    assert.ok(near.hopFired(), "tap near a zombie hops it");
    assert.ok(!far.hopFired(), "the distant zombie stays put");

    // Tap beyond slop from every zombie -> nothing hops.
    graveyard.fire("pointerdown", { clientX: 250, clientY: 300 });
    assert.ok(!far.hopFired(), "far tap hops nobody");
    assert.equal(ZED_HOP_SLOP_PX, 40);
  });

  it("does not double-fire when touch pointerenter follows the tap", () => {
    const z = fakeZed({ left: 100, top: 40, width: 54, height: 90 });
    const win = fakeWindow({ zeds: [z] });
    initZombieHops(win);
    win._graveyard.fire("pointerdown", { clientX: 127, clientY: 85 });
    assert.ok(z.hopFired(), "tap hops");
    // The browser also fires a touch pointerenter; it must not re-trigger.
    z.fire("pointerenter", { pointerType: "touch" });
    assert.ok(z.hopFired());
    // The tap consumed the armed flag; only a completed hop re-arms.
    z.fire("animationend", { animationName: "hop" });
    z.fire("pointerenter", { pointerType: "touch" });
    assert.ok(!z.hopFired(), "touch enters alone never hop without an armed state");
  });

  it("is wired at boot next to the ambient shell fx", () => {
    assert.match(app, /initZombieHops\(/);
    assert.match(app, /initZombieHops\(window\);/);
  });
});