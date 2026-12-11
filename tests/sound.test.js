import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  play,
  setMuted,
  isMuted,
  readMuted,
  MUTE_KEY,
  SOUND_KINDS,
  resetMutedSession,
} from "../src/sound.js";

// Minimal in-memory storage mimicking localStorage.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// Storage whose get/set/remove all throw (blocked browser storage).
function throwingStorage() {
  return {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
    removeItem: () => { throw new Error("blocked"); },
  };
}

function chainable() {
  return { connect: () => chainable() };
}

// Fake Web Audio context that records every node start and gain target.
function fakeAudioContext() {
  const started = [];
  const gains = [];
  return {
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    started,
    gains,
    createOscillator() {
      return {
        type: "sine",
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        detune: { value: 0 },
        connect: () => chainable(),
        start: (t) => { started.push("osc"); },
        stop: () => {},
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime: (v) => { gains.push(v); },
        },
        connect: () => chainable(),
      };
    },
    createBuffer(ch, len, rate) {
      return { getChannelData: () => new Float32Array(len) };
    },
    createBufferSource() {
      return {
        buffer: null,
        connect: () => chainable(),
        start: (t) => { started.push("src"); },
      };
    },
    createBiquadFilter() {
      return { type: "lowpass", frequency: { value: 0 }, connect: () => chainable() };
    },
  };
}

describe("BRUTEST zombie sound engine", () => {
  beforeEach(() => resetMutedSession());

  it("SOUND_KINDS lists move|win|draw|menu", () => {
    assert.deepEqual(SOUND_KINDS, ["move", "win", "draw", "menu"]);
  });

  it("mute toggle: setMuted(true) makes isMuted() true, setMuted(false) unmutes", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.equal(isMuted(storage), true);
    setMuted(false, storage);
    assert.equal(isMuted(storage), false);
  });

  it("mute persists to the brutest-muted key", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.equal(storage.getItem(MUTE_KEY), "1");
    setMuted(false, storage);
    assert.equal(storage.getItem(MUTE_KEY), null);
  });

  it("readMuted honors a stored value without a session override", () => {
    const storage = fakeStorage();
    storage.setItem(MUTE_KEY, "1");
    assert.equal(readMuted(storage), true);
  });

  it("session override wins even when storage is unavailable", () => {
    const storage = throwingStorage();
    setMuted(true, storage);
    assert.equal(isMuted(storage), true);
    setMuted(false, storage);
    assert.equal(isMuted(storage), false);
  });

  it("defaults to unmuted with empty storage", () => {
    assert.equal(isMuted(fakeStorage()), false);
  });

  it("play() maps every kind without throwing (no audio context => silent no-op)", () => {
    // No window.AudioContext in Node: play must no-op, never throw.
    for (const kind of SOUND_KINDS) {
      assert.doesNotThrow(() => play(kind));
    }
  });

  it("play() is silenced when muted, even with a real audio context", () => {
    const ctx = fakeAudioContext();
    globalThis.window = { AudioContext: function () { return ctx; } };
    try {
      setMuted(true, fakeStorage());
      play("move");
      // Muted: nothing should have been started on the context.
      assert.equal(ctx.started.length, 0);
    } finally {
      delete globalThis.window;
      resetMutedSession();
    }
  });

  it("play() starts synthesis for a kind when unmuted", () => {
    const ctx = fakeAudioContext();
    globalThis.window = { AudioContext: function () { return ctx; } };
    try {
      setMuted(false, fakeStorage());
      play("move");
      assert.ok(ctx.started.length > 0);
    } finally {
      delete globalThis.window;
      resetMutedSession();
    }
  });
});
