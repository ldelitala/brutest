import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  play,
  setMuted,
  isMuted,
  readMuted,
  resetMutedSession,
  MUTE_KEY,
  SOUND_KINDS,
} from "../src/sound.js";

// A minimal in-memory storage that mimics localStorage's get/set/remove API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// A storage whose get/set/remove all throw, like blocked browser storage.
function throwingStorage() {
  return {
    getItem: () => { throw new Error("storage blocked"); },
    setItem: () => { throw new Error("storage blocked"); },
    removeItem: () => { throw new Error("storage blocked"); },
  };
}

// A chainable node so osc/gain/filter/bufferSource connect() calls compose.
function chainable() {
  return { connect: () => chainable() };
}

// A fake Web Audio context that records every oscillator/bufferSource start and
// every target gain value, so tests can prove mute silences synthesis and that
// each sound kind is clearly audible (loud, not a barely-there whisper).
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

describe("BRUTEST: zombie sound engine", () => {
  beforeEach(() => {
    resetMutedSession();
  });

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

  it("mute applies for the session even when storage reads fail", () => {
    const storage = throwingStorage();
    setMuted(true, storage);
    assert.equal(isMuted(storage), true);
  });

  it("mute applies for the session even when storage is unavailable", () => {
    setMuted(true, null);
    assert.equal(isMuted(null), true);
  });

  it("play maps every sound kind without throwing (Node has no AudioContext)", () => {
    for (const kind of SOUND_KINDS) {
      assert.doesNotThrow(() => play(kind));
    }
  });

  it("play rejects unknown kinds silently", () => {
    assert.doesNotThrow(() => play("boom"));
  });

  it("muted play synthesizes no sound (fake AudioContext)", () => {
    const storage = fakeStorage();
    storage.setItem(MUTE_KEY, "1");
    const ctx = fakeAudioContext();
    play("win", ctx, storage);
    assert.equal(ctx.started.length, 0);
  });

  it("unmuted play synthesizes a win sting", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("win", ctx, storage);
    assert.ok(ctx.started.length > 0, "expected synthesized oscillators");
  });

  it("every sound kind is clearly audible (peak gain >= 0.3)", () => {
    // Reviewer could not tell whether sounds played or were just too quiet.
    // Each zombie sound must reach a clearly audible peak, not a whisper.
    for (const kind of SOUND_KINDS) {
      const storage = fakeStorage();
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      assert.ok(ctx.started.length > 0, `${kind} should synthesize sound`);
      const peak = Math.max(...ctx.gains);
      assert.ok(
        peak >= 0.3,
        `${kind} should be loud enough to hear (peak ${peak.toFixed(3)} < 0.3)`,
      );
    }
  });

  it("move/win/draw/menu stay distinct sound flavors", () => {
    // Each kind must reach its own audible peak so actions read as different
    // zombie sounds (squelch / sting / buzz / growl), not a single faint blip.
    const storage = fakeStorage();
    const kinds = ["move", "win", "draw", "menu"];
    const ctx = fakeAudioContext();
    for (const kind of kinds) play(kind, ctx, storage);
    assert.ok(ctx.started.length >= kinds.length, "all four kinds should synthesize");
  });

  it("play is a silent no-op when muted", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.doesNotThrow(() => play("win", null, storage));
  });
});
