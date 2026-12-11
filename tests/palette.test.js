import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Load the real stylesheet so palette changes in CSS can fail the test.
const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");

// Extract a --var value from the :root block of styles.css.
function token(name) {
  const m = css.match(new RegExp(`--${name}\\s*:\\s*([^;]+)`));
  if (!m) throw new Error(`missing CSS token --${name}`);
  return m[1].trim();
}

const palette = {
  bg: token("bg"),
  surface: token("surface"),
  surface2: token("surface-2"),
  text: token("text"),
  muted: token("muted"),
  x: token("x"),
  o: token("o"),
  win: token("win"),
};

// Hex -> linear RGB luminance, WCAG relative luminance
function channel(hex, i) {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("BRUTEST blood-heavy palette (read from styles.css)", () => {
  it("reads palette tokens from the stylesheet, not hardcoded", () => {
    assert.ok(css.includes("--bg"));
    assert.ok(css.includes("--win"));
    assert.ok(css.includes("--o"));
    assert.ok(css.includes("--x"));
  });

  it("background is near-black, not green", () => {
    assert.equal(palette.bg, "#07070d");
  });

  it("win state is bright blood red, not emerald green", () => {
    assert.equal(palette.win, "#ff3d5e");
  });

  it("O marker is blood red", () => {
    assert.equal(palette.o, "#ff1f3d");
  });

  it("X marker is toxic green", () => {
    assert.equal(palette.x, "#5dff6b");
  });

  it("body text vs background >= 7:1 (AAA)", () => {
    assert.ok(contrast(palette.text, palette.bg) >= 7);
  });

  it("muted text vs surface >= 4.5:1 (AA normal text)", () => {
    assert.ok(contrast(palette.muted, palette.surface) >= 4.5);
  });

  it("X toxic green vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.x, palette.surface2) >= 4.5);
  });

  it("O blood red vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.o, palette.surface2) >= 4.5);
  });

  it("win bright blood vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.win, palette.surface2) >= 4.5);
  });

  it("primary button dark text vs win bg >= 4.5:1", () => {
    assert.ok(contrast("#16060a", palette.win) >= 4.5);
  });

  it("reports computed ratios", () => {
    // eslint-disable-next-line no-console
    console.log("text/bg", contrast(palette.text, palette.bg).toFixed(2));
    console.log("muted/surface", contrast(palette.muted, palette.surface).toFixed(2));
    console.log("x/surface2", contrast(palette.x, palette.surface2).toFixed(2));
    console.log("o/surface2", contrast(palette.o, palette.surface2).toFixed(2));
    console.log("win/surface2", contrast(palette.win, palette.surface2).toFixed(2));
    console.log("btn-text/win", contrast("#16060a", palette.win).toFixed(2));
  });
});
