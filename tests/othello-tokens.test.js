import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

describe("T-74 othello tokens — skulls and bats, not flat discs", () => {
  it("X discs render as a blood-red skull via an SVG mask", () => {
    const block = css.slice(css.indexOf(".cell-oth.cell-x::after {"));
    const rule = block.slice(0, block.indexOf("}"));
    assert.ok(rule.includes("background: var(--x)"), "X keeps the blood token");
    assert.ok(rule.includes("mask-image:"), "X token is masked, not a plain circle");
    assert.ok(/viewBox='0 0 24 24'/.test(rule) && /d='M12 2a9 9/.test(rule), "skull silhouette path");
  });

  it("O discs render as a bone-white bat via an SVG mask", () => {
    const block = css.slice(css.indexOf(".cell-oth.cell-o::after {\n  background"));
    const rule = block.slice(0, block.indexOf("}"));
    assert.ok(rule.includes("background: var(--o)"), "O keeps the bone token");
    assert.ok(rule.includes("mask-image:"), "O token is masked, not a plain circle");
    assert.ok(/viewBox='0 0 512 512'/.test(rule) && /d='M362.005 149.115/.test(rule), "bat silhouette path");
  });

  it("masked tokens drop the round-disc radius and keep the flip animation", () => {
    const shared = css.slice(css.indexOf(".cell-oth.cell-x::after,"), css.indexOf(".cell-oth.cell-x::after {"));
    assert.ok(shared.includes("border-radius: 0"), "no circular disc shape under the mask");
    assert.ok(shared.includes("mask-size: contain"), "silhouettes scale to the cell");
    assert.match(css, /\.cell-oth\.cell-flipped::after \{[^}]*animation: disc-flip/);
  });

  it("legal-move hint dots are untouched by the token masks", () => {
    // Hints land on empty cells (no cell-x/cell-o class), so they must not
    // pick up a mask image.
    const block = css.slice(css.indexOf(".cell-oth.cell-hint::after {"));
    const rule = block.slice(0, block.indexOf("}"));
    assert.ok(!rule.includes("mask-image"), "hint dot stays a plain dot");
  });
});