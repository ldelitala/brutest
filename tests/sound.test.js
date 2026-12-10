import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MUTE_KEY, setStore, setMuted, isMuted, play } from "../src/sound.js";

function fakeStore() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

describe("BRUTEST: zombie sound engine", () => {
  it("toggles muted state via setMuted/isMuted", () => {
    setStore(null);
    assert.equal(isMuted(), false);
    setMuted(true);
    assert.equal(isMuted(), true);
    setMuted(false);
    assert.equal(isMuted(), false);
  });

  it("persists mute under the brutest-muted key", () => {
    const store = fakeStore();
    setStore(store);
    setMuted(true);
    assert.equal(store.getItem(MUTE_KEY), "1");
    // a fresh engine reading the same store restores muted=true
    setStore(store);
    assert.equal(isMuted(), true);
    setMuted(false);
    assert.equal(store.getItem(MUTE_KEY), "0");
  });

  it("play maps every kind without throwing (Node has no AudioContext)", () => {
    for (const kind of ["move", "win", "draw", "menu"]) {
      assert.doesNotThrow(() => play(kind));
    }
  });

  it("play is silent while muted", () => {
    setStore(null);
    setMuted(true);
    assert.doesNotThrow(() => play("win"));
  });
});
