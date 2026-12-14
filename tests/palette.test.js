import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Load the real stylesheet so palette changes in CSS can fail the test.
const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");

// Extract a --var value from the stylesheet.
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
  bone: token("bone"),
  blood: token("blood"),
  rot: token("rot"),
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

describe("BRUTEST DR-12 neo-brutal zombie palette (read from styles.css)", () => {
  it("reads palette tokens from the stylesheet, not hardcoded", () => {
    assert.ok(css.includes("--bg"));
    assert.ok(css.includes("--blood"));
    assert.ok(css.includes("--bone"));
    assert.ok(css.includes("--rot"));
    assert.ok(css.includes("--win"));
  });

  it("background is near-black, not green", () => {
    assert.equal(palette.bg, "#0b0908");
  });

  it("blood red is the hero accent", () => {
    assert.equal(palette.blood, "#e3120b");
  });

  it("bone/ivory is the display text color", () => {
    assert.equal(palette.bone, "#efe6d6");
    assert.equal(palette.text, palette.bone);
  });

  it("rot green exists with the exact zombie skin value", () => {
    assert.equal(palette.rot, "#a3c43a");
  });

  it("X marker is blood red and O marker is bone (mockup: blood vs bone)", () => {
    assert.equal(palette.x, "#ff4032");
    assert.equal(palette.o, "#efe6d6");
  });

  it("body text vs background >= 7:1 (AAA)", () => {
    assert.ok(contrast(palette.text, palette.bg) >= 7);
  });

  it("muted text vs surface >= 4.5:1 (AA normal text)", () => {
    assert.ok(contrast(palette.muted, palette.surface) >= 4.5);
  });

  it("X blood vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.x, palette.surface2) >= 4.5);
  });

  it("O bone vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.o, palette.surface2) >= 4.5);
  });

  it("win bright blood vs board surface-2 >= 4.5:1", () => {
    assert.ok(contrast(palette.win, palette.surface2) >= 4.5);
  });

  it("ink text on blood fills (buttons, ticker) >= 4.5:1", () => {
    assert.ok(contrast(palette.bg, palette.win) >= 4.5);
  });

  it("bone text on deep blood >= 4.5:1", () => {
    const clot = token("clot");
    assert.ok(contrast(palette.bone, clot) >= 4.5);
  });

  it("reports computed ratios", () => {
    // eslint-disable-next-line no-console
    console.log("text/bg", contrast(palette.text, palette.bg).toFixed(2));
    console.log("muted/surface", contrast(palette.muted, palette.surface).toFixed(2));
    console.log("x/surface2", contrast(palette.x, palette.surface2).toFixed(2));
    console.log("o/surface2", contrast(palette.o, palette.surface2).toFixed(2));
    console.log("win/surface2", contrast(palette.win, palette.surface2).toFixed(2));
    console.log("ink/win", contrast(palette.bg, palette.win).toFixed(2));
  });
});