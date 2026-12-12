import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getDifficulty, setDifficulty } from "../src/difficulty.js";

// In-memory localStorage stand-in so the pure module is testable in Node.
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

describe("Mini Arcade: Difficulty store", () => {
  it("defaults to easy when nothing is stored", () => {
    store.clear();
    assert.equal(getDifficulty("ttt"), "easy");
  });

  it("persists a chosen tier and reloads it", () => {
    store.clear();
    setDifficulty("ttt", "hard");
    assert.equal(getDifficulty("ttt"), "hard");
    // fresh read simulates a reload
    assert.equal(getDifficulty("ttt"), "hard");
  });

  it("keys are independent per game", () => {
    store.clear();
    setDifficulty("ttt", "hard");
    setDifficulty("cf4", "medium");
    assert.equal(getDifficulty("ttt"), "hard");
    assert.equal(getDifficulty("cf4"), "medium");
    assert.equal(getDifficulty("oth"), "easy");
  });

  it("ignores invalid tiers on write", () => {
    store.clear();
    setDifficulty("ttt", "insane");
    assert.equal(getDifficulty("ttt"), "easy");
    assert.equal(store.has("brutest-diff-ttt"), false);
  });

  it("falls back to easy on a corrupted stored value", () => {
    store.clear();
    store.set("brutest-diff-ttt", "bogus");
    assert.equal(getDifficulty("ttt"), "easy");
  });

  it("uses the brutest-diff-<gameKey> storage key", () => {
    store.clear();
    setDifficulty("ttt", "medium");
    assert.equal(store.get("brutest-diff-ttt"), "medium");
  });

  it("cf4 key is independent of ttt and uses its own storage key", () => {
    store.clear();
    setDifficulty("ttt", "hard");
    setDifficulty("cf4", "medium");
    assert.equal(getDifficulty("cf4"), "medium");
    assert.equal(getDifficulty("ttt"), "hard");
    assert.equal(store.get("brutest-diff-cf4"), "medium");
    assert.equal(store.get("brutest-diff-ttt"), "hard");
  });
});
