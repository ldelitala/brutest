import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { play, setMuted, isMuted, readMuted, MUTE_KEY, SOUND_KINDS } from "../src/sound.js";

// A minimal in-memory storage that mimics localStorage's get/set/remove API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

describe("BRUTEST: zombie sound engine", () => {
  it("isMuted defaults to false when nothing is stored", () => {
    assert.equal(isMuted(fakeStorage()), false);
  });

  it("setMuted(true) persists under the brutest-muted key", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.equal(storage.getItem(MUTE_KEY), "1");
    assert.equal(isMuted(storage), true);
    assert.equal(MUTE_KEY, "brutest-muted");
  });

  it("setMuted(false) clears the persisted mute flag", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    setMuted(false, storage);
    assert.equal(storage.getItem(MUTE_KEY), null);
    assert.equal(isMuted(storage), false);
  });

  it("readMuted reflects the stored value", () => {
    const storage = fakeStorage();
    storage.setItem(MUTE_KEY, "1");
    assert.equal(readMuted(storage), true);
  });

  it("play maps every sound kind without throwing (Node has no AudioContext)", () => {
    for (const kind of SOUND_KINDS) {
      assert.doesNotThrow(() => play(kind));
    }
  });

  it("play rejects unknown kinds silently", () => {
    assert.doesNotThrow(() => play("boom"));
  });

  it("play is a silent no-op when muted", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.doesNotThrow(() => play("win", null, storage));
  });
});
