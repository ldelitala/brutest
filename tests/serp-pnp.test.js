import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getSerpMode, setSerpMode, viewIndex, screenOrder } from "../src/serp-pnp.js";


// In-memory localStorage stand-in so the pure module is testable in Node
// (same pattern as difficulty.test.js).
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => {
    store.set(key, value);
  },
  removeItem: (key) => {
    store.delete(key);
  },
};

describe("Serpents Pass & Play: mode store", () => {
  it("defaults to bot when nothing is stored", () => {
    store.clear();
    assert.equal(getSerpMode(), "bot");
  });

  it("persists the mode choice and reloads it", () => {
    store.clear();
    setSerpMode("pnp");
    assert.equal(getSerpMode(), "pnp");
    // fresh read simulates a reload
    assert.equal(getSerpMode(), "pnp");
    setSerpMode("bot");
    assert.equal(getSerpMode(), "bot");
  });

  it("ignores invalid modes on write", () => {
    store.clear();
    setSerpMode("pnp");
    setSerpMode("hard");
    assert.equal(getSerpMode(), "pnp");
    setSerpMode(undefined);
    assert.equal(getSerpMode(), "pnp");
  });

  it("ignores a corrupt stored value", () => {
    store.clear();
    store.set("brutest-mode-serp", "wizard");
    assert.equal(getSerpMode(), "bot");
  });
});

describe("Serpents Pass & Play: render rotation", () => {
  it("bone sees the board as stored (identity)", () => {
    for (let i = 0; i < 64; i++) assert.equal(viewIndex("bone", i), i);
    assert.deepEqual(screenOrder("bone"), Array.from({ length: 64 }, (_, i) => i));
  });

  it("blood sees a 180° rotation", () => {
    assert.equal(viewIndex("blood", 0), 63);
    assert.equal(viewIndex("blood", 63), 0);
    assert.equal(viewIndex("blood", 9), 54); // r1,c1 -> r6,c6
  });

  it("screenOrder is a permutation of the board", () => {
    const order = screenOrder("blood");
    assert.equal(order.length, 64);
    assert.equal(new Set(order).size, 64);
  });

  it("each perspective puts its own goal row on top", () => {
    // Bone's goal is r0: bone's first screen row maps to board r0 (indices 0-7).
    assert.deepEqual(screenOrder("bone").slice(0, 8), [0, 1, 2, 3, 4, 5, 6, 7]);
    // Blood's goal is r7: blood's first screen row maps to board r7 (56-63).
    assert.deepEqual(screenOrder("blood").slice(0, 8), [63, 62, 61, 60, 59, 58, 57, 56]);
    // Columns mirror too (180°, not a row flip only).
    assert.equal(viewIndex("blood", 7), 56); // r0,c7 -> r7,c0
  });
});