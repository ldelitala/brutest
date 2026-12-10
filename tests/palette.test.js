import { describe, it } from "node:test";
import assert from "node:assert/strict";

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

const palette = {
  bg: "#07070d",
  surface: "#14101a",
  surface2: "#1c1520",
  text: "#f2eff6",
  muted: "#a99ab0",
  x: "#5dff6b",
  o: "#ff1f3d",
  win: "#ff3d5e",
};

describe("BRUTEST blood palette contrast", () => {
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
    console.log("btn-text/x", contrast("#0b1220", palette.x).toFixed(2));
  });
});
