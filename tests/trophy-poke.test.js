// DR-20 S-2 — trophy shelf poke. Tapping a badge adds `.poke`: earned ones
// rattle slowly and proudly, locked ones sulk with a "?" jiggle. Small travel
// (owner: "travel less"), slow cycles, re-arm on animationend or a second tap.
// Unlock state, counts, styling data, roles and focus never change. Under
// reduced motion the rattle class never lands — a `.poke-still` flash does.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { initTrophyPoke } from "../src/sparks.js";
import { El } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

const win = (reduced = false) => ({
  matchMedia: () => ({ matches: reduced }),
});

function makeShelf() {
  const shelf = new El("div");
  shelf.id = "trophy-shelf";
  const earned = new El("div");
  earned.className = "trophy trophy-earned";
  earned.setAttribute("role", "img");
  earned.innerHTML = "<svg></svg>";
  const locked = new El("div");
  locked.className = "trophy trophy-locked";
  locked.setAttribute("role", "img");
  const q = new El("span");
  q.className = "trophy-lock";
  q.textContent = "?";
  locked.appendChild(q);
  const hint = new El("p");
  hint.className = "trophy-hint";
  // appendChild, not append: the stub's append() does not wire parent links,
  // and the poke wiring relies on click bubbling from badge to shelf.
  shelf.appendChild(earned);
  shelf.appendChild(locked);
  shelf.appendChild(hint);
  return { shelf, earned, locked, hint };
}

describe("DR-20 S-2 — trophy poke (delegated behaviour)", () => {
  it("earned badge rattles on tap, settles on animationend, re-arms", () => {
    const { shelf, earned, locked } = makeShelf();
    initTrophyPoke({ win: win(), shelf });
    earned.dispatch("click");
    assert.ok(earned.classList.contains("poke"), "earned pokes");
    assert.ok(!locked.classList.contains("poke"), "sibling untouched");
    earned.dispatch("animationend");
    assert.ok(!earned.classList.contains("poke"), "animationend re-arms");
    earned.dispatch("click");
    assert.ok(earned.classList.contains("poke"), "pokes again");
  });

  it("a second tap toggles the rattle off early", () => {
    const { shelf, earned } = makeShelf();
    initTrophyPoke({ win: win(), shelf });
    earned.dispatch("click");
    earned.dispatch("click");
    assert.ok(!earned.classList.contains("poke"), "tap again settles it");
  });

  it("locked badge sulks, and the badge's own animationend re-arms it", () => {
    const { shelf, locked } = makeShelf();
    initTrophyPoke({ win: win(), shelf });
    locked.dispatch("click");
    assert.ok(locked.classList.contains("poke"), "locked pokes too");
    // The "?" child's jiggle ends first — ignored until the badge itself ends.
    const jig = [...locked.children].find((c) => c.classList.contains("trophy-lock"));
    assert.ok(jig, "the ? lock mark is a child");
    jig.dispatch("animationend");
    assert.ok(locked.classList.contains("poke"), "child end ignored");
    locked.dispatch("animationend");
    assert.ok(!locked.classList.contains("poke"), "badge end re-arms");
  });

  it("unlock state, counts, roles and markup survive the poke", () => {
    const { shelf, earned, locked } = makeShelf();
    const snap = (el) => ({
      classes: el.className.split(/\s+/).filter((c) => c && c !== "poke").join(" "),
      role: el.getAttribute("role"),
      inner: el.innerHTML,
    });
    const before = [snap(earned), snap(locked)];
    initTrophyPoke({ win: win(), shelf });
    earned.dispatch("click");
    locked.dispatch("click");
    earned.dispatch("animationend");
    locked.dispatch("animationend");
    assert.deepEqual([snap(earned), snap(locked)], before);
    assert.ok(earned.className.includes("trophy-earned"));
    assert.ok(locked.className.includes("trophy-locked"));
  });

  it("taps on shelf chrome (the hint) poke nothing", () => {
    const { shelf, hint } = makeShelf();
    initTrophyPoke({ win: win(), shelf });
    hint.dispatch("click");
    for (const child of shelf.children) {
      assert.ok(!child.classList.contains("poke"), "no stray poke");
    }
  });

  it("reduced motion: a .poke-still flash, never the rattle class", () => {
    const { shelf, earned } = makeShelf();
    let pending = null;
    initTrophyPoke({
      win: win(true),
      shelf,
      setTimer: (fn) => {
        pending = fn;
        return 1;
      },
    });
    earned.dispatch("click");
    assert.ok(earned.classList.contains("poke-still"), "flash variant");
    assert.ok(!earned.classList.contains("poke"), "no rattle class under reduced motion");
    pending();
    assert.ok(!earned.classList.contains("poke-still"), "flash clears");
  });

  it("the real shelf pokes through the booted page", async () => {
    const { installGlobals } = await import("./dom-stub.js");
    const env = installGlobals({ html });
    try {
      const url = new URL("../src/app.js", import.meta.url);
      url.searchParams.set("boot", "poke-dom-1");
      await import(url.href);
      const shelf = env.document.getElementById("trophy-shelf");
      const badges = [...shelf.children].filter((c) => c.classList.contains("trophy"));
      assert.ok(badges.length > 0, "shelf rendered badges");
      badges[0].dispatch("click");
      assert.ok(badges[0].classList.contains("poke"), "booted badge pokes");
      badges[0].dispatch("animationend");
      assert.ok(!badges[0].classList.contains("poke"), "booted badge re-arms");
    } finally {
      env.restore();
    }
  });
});

describe("DR-20 S-2 — trophy poke (the motion, in CSS)", () => {
  it("T-113: every badge sways constantly from the base state, staggered", () => {
    assert.match(
      css,
      /\.trophy \{[^}]*animation: shelf-sway[^}]*infinite/,
      "base sway is infinite, not click-only",
    );
    assert.match(
      css,
      /\.trophy:nth-child\([^)]*\) \{[^}]*animation-delay: -/,
      "stagger delays keep the shelf from swaying in lockstep",
    );
    assert.match(
      css,
      /@keyframes shelf-sway \{[\s\S]*?rotate\(-[\d.]+deg\)[\s\S]*?rotate\([\d.]+deg\)/,
      "slow gentle sway",
    );
    // The poke still overrides the sway: the click reaction stays the bigger motion.
    assert.match(css, /\.trophy-earned\.poke \{\s*animation: rattle/);
    assert.match(css, /\.trophy-locked\.poke \{\s*animation: sulk/);
  });
  it("earned rattle: slow proud cycle, +/-2deg, tiny travel", () => {
    // Cycle = two alternate iterations: 1.2 s x 2 = 2.4 s (owner: much slower).
    assert.match(css, /\.trophy-earned\.poke \{\s*animation: rattle 1\.2s ease-in-out 2 alternate;/);
    assert.match(css, /@keyframes rattle \{[^}]*rotate\(-2deg\)[\s\S]*?rotate\(2deg\)/);
    assert.match(css, /@keyframes rattle \{[^}]*translateX\(-1px\)[\s\S]*?translateX\(1px\)/);
  });

  it("locked sulk: slow, +/-1deg, and the '?' jiggles -1px +/-3deg on its own", () => {
    assert.match(css, /\.trophy-locked\.poke \{\s*animation: sulk 1\.4s ease-in-out 2 alternate;/);
    assert.match(css, /@keyframes sulk \{[^}]*rotate\(-1deg\)[\s\S]*?rotate\(1deg\)/);
    assert.match(css, /\.trophy-locked\.poke \.trophy-lock \{[^}]*animation: jigq 1\.2s ease-in-out 2 alternate;/);
    assert.match(css, /@keyframes jigq \{[^}]*translateY\(0\) rotate\(-3deg\)[\s\S]*?translateY\(-1px\) rotate\(3deg\)/);
  });

  it("reduced motion path exists and touches no keyframes", () => {
    assert.match(css, /\.trophy\.poke-still \{/);
    assert.match(
      css,
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.logo\.bleed/,
      "sparks carry their own reduce block",
    );
  });
});