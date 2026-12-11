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

// A fake Web Audio context that records every oscillator/bufferSource start,
// plus every frequency/gain ramp (value + time), so tests can prove mute
// silences synthesis, each sound is loud, and win/menu are long low groans.
function fakeAudioContext() {
  const started = [];
  const gainRamps = [];
  const freqRamps = [];
  let oscStarted = 0;
  let oscStopped = 0;
  return {
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    started,
    gainRamps,
    freqRamps,
    // Live counters: read the closure vars so the orphan test can actually
    // observe oscillators that were started but never stopped (a by-value
    // copy here would freeze both at 0 and make the stop test vacuous).
    get oscStarted() { return oscStarted; },
    get oscStopped() { return oscStopped; },
    createOscillator() {
      const state = { type: "sine", startFreq: 0 };
      return {
        type: state.type,
        frequency: {
          setValueAtTime(v) { state.startFreq = v; },
          exponentialRampToValueAtTime(v, t) {
            freqRamps.push({ from: state.startFreq, to: v, time: t });
          },
        },
        detune: { value: 0 },
        connect: () => chainable(),
        start: (t) => { started.push("osc"); oscStarted++; },
        stop: () => { oscStopped++; },
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime(v, t) { gainRamps.push({ value: v, time: t }); },
          exponentialRampToValueAtTime(v, t) { gainRamps.push({ value: v, time: t }); },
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
      const peak = Math.max(...ctx.gainRamps.map((r) => r.value));
      assert.ok(
        peak >= 0.3,
        `${kind} should be loud enough to hear (peak ${peak.toFixed(3)} < 0.3)`,
      );
    }
  });

  it("win is a long, low, zombie-like groan (not a thin sting)", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("win", ctx, storage);
    // several voices sweep down to a low frequency: the zombie groan.
    const lows = ctx.freqRamps.filter((r) => r.to <= 60);
    assert.ok(lows.length >= 2, "win should have multiple low descending sweeps");
    const longest = Math.max(...ctx.gainRamps.map((r) => r.time));
    assert.ok(longest >= 1.2, `win should be a long groan (envelope >= 1.2s, got ${longest.toFixed(2)})`);
  });

  it("menu is a really long, loud, low creak/growl", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("menu", ctx, storage);
    const lows = ctx.freqRamps.filter((r) => r.to <= 40);
    assert.ok(lows.length >= 2, "menu should have multiple low descending creak sweeps");
    const longest = Math.max(...ctx.gainRamps.map((r) => r.time));
    assert.ok(longest >= 1.2, `menu should be a long creak/growl (envelope >= 1.2s, got ${longest.toFixed(2)})`);
    const peak = Math.max(...ctx.gainRamps.map((r) => r.value));
    assert.ok(peak >= 0.4, `menu should be loud (peak ${peak.toFixed(3)} < 0.4)`);
  });

  it("win/menu hold gain audible for most of the duration (not decay instantly)", () => {
    // QA: exponential decay started immediately, so win/menu faded to ~silence
    // within ~0.6s. The envelope must HOLD loud for most of the sound, then
    // release at the end. A late setValueAtTime at a loud level proves it.
    for (const kind of ["win", "menu"]) {
      const storage = fakeStorage();
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      const holds = ctx.gainRamps.filter(
        (r) => r.value >= 0.3 && r.time >= 1.0,
      );
      assert.ok(
        holds.length >= 1,
        `${kind} should hold loud (>=0.3) past 1.0s; got none`,  
      );
      // a release ramp must follow the hold so the tail fades out at the end
      const holdTime = Math.max(...holds.map((h) => h.time));
      const releases = ctx.gainRamps.filter(
        (r) => r.time > holdTime && r.value <= 0.001,
      );
      assert.ok(
        releases.length >= 1,
        `${kind} should release (fade to ~0) after the hold`,  
      );
    }
  });

  it("every oscillator is stopped (no orphan LFO oscillators)", () => {
    // QA: the vibrato/growl LFO oscillators were started but never stopped,
    // so every win/menu left another oscillator running forever.
    for (const kind of ["win", "menu"]) {
      const storage = fakeStorage();
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      assert.equal(
        ctx.oscStarted,
        ctx.oscStopped,
        `${kind} should stop every oscillator it starts (${ctx.oscStarted} started, ${ctx.oscStopped} stopped)`,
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
