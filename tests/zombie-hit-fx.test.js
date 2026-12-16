// T-107 — "a little animation when I hit a zombie" in Zombie City Sweep.
// Behaviour: boot the real app on the dom-stub, tap a zombie, and the hit
// cell must surface with the hit skin AND the shared fx shake wiring. The
// lunge itself is CSS keyframes on the hit zombie, checked against the
// stylesheet and the reduced-motion kill switch.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

let bootSeq = 0;
// Boot the app at #zom with Math.random pinned to 0: placeZombies then adds
// cell 0 forever (one unique cell) and the fallback fills cells 0..9, so the
// first ten cells are known zombies and cell 10 is a safe numbered block.
async function bootZom() {
  const env = installGlobals({ html, hash: "#zom" });
  const realRandom = Math.random;
  Math.random = () => 0;
  try {
    const url = new URL("../src/app.js", import.meta.url);
    url.searchParams.set("boot", String(++bootSeq));
    await import(url.href);
  } finally {
    Math.random = realRandom;
  }
  return env;
}

describe("T-107: hitting a zombie animates the city", () => {
  it("the tapped zombie surfaces with the hit skin and shakes via the fx layer", async () => {
    const env = await bootZom();
    const board = env.document.getElementById("zom-board");
    assert.equal(board.children.length, 81, "the easy city has 81 cells");
    board.children[0].click(); // cell 0 hides a zombie
    const hit = board.children[0];
    assert.ok(hit.classList.contains("zom"), "the horde surfaces on the loss");
    assert.ok(hit.classList.contains("hit"), "the tapped zombie carries the hit skin");
    assert.ok(hit.classList.contains("fx-shake"), "the hit zombie shakes through the shared fx layer");
    assert.ok(
      env.document.getElementById("zom-banner").classList.contains("show"),
      "the loss banner rises",
    );
    // T-107 review pass: the banner rises late so the lunge is seen first.
    assert.ok(
      env.document.getElementById("zom-banner").classList.contains("late"),
      "a zombie hit holds the banner back for the lunge",
    );
  });

  it("a safe tap opens a number with no hit skin and no shake", async () => {
    const env = await bootZom();
    const board = env.document.getElementById("zom-board");
    board.children[10].click(); // safe: four zombie neighbours -> a plain number
    const cell = board.children[10];
    assert.ok(cell.classList.contains("open"), "the block opens");
    assert.ok(!cell.classList.contains("hit"), "no hit skin while the city stands");
    assert.ok(!cell.classList.contains("fx-shake"), "no shake on a safe sweep");
    assert.ok(
      !env.document.getElementById("zom-banner").classList.contains("late"),
      "a safe sweep never marks the banner late",
    );
    assert.ok(!env.document.getElementById("zom-banner").classList.contains("show"), "still playing");
  });
});

describe("T-107: the lunge is CSS and obeys reduced motion", () => {
  it("the hit zombie lunges via a dedicated keyframe animation", () => {
    const rule = css.slice(css.indexOf(".board-zom .cell.zom.hit svg"));
    assert.match(rule.slice(0, rule.indexOf("}")), /animation: zom-hit-lunge/, "the hit svg animates");
    // T-107 review pass: the single quick lunge was too fast — the zombie
    // lunges slowly and keeps lunging through the three-second hold.
    assert.match(rule.slice(0, rule.indexOf("}")), /1\.2s/, "the lunge runs slowly, not in a blink");
    assert.match(rule.slice(0, rule.indexOf("}")), /infinite/, "the lunge keeps going through the hold");
    assert.match(rule.slice(0, rule.indexOf("}")), /fill: var\(--blood\)/, "the hit fill stays blood");
    assert.ok(/@keyframes zom-hit-lunge \{/.test(css), "the lunge keyframes exist");
    const kf = css.slice(css.indexOf("@keyframes zom-hit-lunge"));
    assert.match(kf.slice(0, kf.indexOf("\n}")), /transform/, "the lunge moves the zombie");
  });

  it("the hit cell lets the lunge escape its block", () => {
    const rule = css.slice(css.indexOf(".board-zom .cell.zom.hit {")).slice(0, 400);
    assert.match(rule.slice(0, rule.indexOf("}")), /overflow: visible/, "the cell stops clipping");
    assert.match(rule.slice(0, rule.indexOf("}")), /z-index/, "the lunging zombie stacks above its neighbours");
  });

  it("the banner rises late after a zombie hit and obeys reduced motion", () => {
    const rule = css.slice(css.indexOf(".zom-banner.late.show {")).slice(0, 200);
    assert.match(rule.slice(0, rule.indexOf("}")), /animation: zom-banner-in/, "the banner fades in late");
    // T-107 review pass: the owner wanted to watch the lunge — three seconds
    // before the text rises (the first cut of five felt too long).
    assert.match(rule.slice(0, rule.indexOf("}")), /3s/, "the rise waits three seconds for the lunge");
    assert.ok(!/5s/.test(rule.slice(0, rule.indexOf("}"))), "the old five-second wait is gone");
    assert.match(rule.slice(0, rule.indexOf("}")), /backwards/, "the banner stays hidden during the delay");
    assert.ok(/@keyframes zom-banner-in \{/.test(css), "the banner rise keyframes exist");
    // Reduced motion kills every animation, so the banner returns to instant.
    assert.ok(
      css.indexOf("@media (prefers-reduced-motion: reduce)") > css.indexOf("zom-banner-in"),
      "the kill switch sits after the banner rise",
    );
  });

  it("the banner stacks above the lunging zombie box", () => {
    // The hit cell carries z-index 5 so the lunge escapes its block; the
    // banner must sit above it, or the zombie box covers "the city has
    // fallen" text.
    const rule = css.slice(css.indexOf(".zom-banner {")).slice(0, 400);
    assert.match(rule.slice(0, rule.indexOf("}")), /z-index: 10/, "the banner stacks above the hit cell");
  });

  it("the lunge dies under prefers-reduced-motion like every other zom motion", () => {
    const killIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
    assert.ok(killIdx > css.lastIndexOf("zom-hit-lunge"), "the kill switch sits after the lunge");
  });
});