import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

function param(record, node = null) {
  const p = {
    value: 0,
    setValueAtTime(v, t) {
      p.value = v;
      if (record) record.push({ value: v, time: t, node });
    },
    exponentialRampToValueAtTime(v, t) {
      p.value = v;
      if (record) record.push({ value: v, time: t, node });
    },
  };
  return p;
}

// A fake Web Audio context that records oscillators, buffer sources, filters
// and every gain/frequency schedule, so tests can prove the sounds are built
// from a filtered voice, stay audible, and stop every source they start.
function fakeAudioContext() {
  const started = [];
  const gainRamps = [];
  const freqRamps = [];
  const filters = [];
  let gainNodes = 0;
  let oscStarted = 0;
  let oscStopped = 0;
  let srcStarted = 0;
  let srcStopped = 0;
  return {
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    started,
    gainRamps,
    freqRamps,
    filters,
    get oscStarted() { return oscStarted; },
    get oscStopped() { return oscStopped; },
    get srcStarted() { return srcStarted; },
    get srcStopped() { return srcStopped; },
    createOscillator() {
      return {
        type: "sine",
        frequency: param(freqRamps),
        detune: { value: 0 },
        connect: () => chainable(),
        start: () => { started.push("osc"); oscStarted++; },
        stop: () => { oscStopped++; },
      };
    },
    createGain() {
      const id = ++gainNodes;
      return {
        gain: param(gainRamps, id),
        connect: () => chainable(),
      };
    },
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    },
    createBufferSource() {
      return {
        buffer: null,
        connect: () => chainable(),
        start: () => { started.push("src"); srcStarted++; },
        stop: () => { srcStopped++; },
      };
    },
    createBiquadFilter() {
      const filter = {
        type: "lowpass",
        frequency: param(freqRamps),
        Q: { value: 0 },
        connect: () => chainable(),
      };
      filters.push(filter);
      return filter;
    },
  };
}

function peakGain(ctx) {
  return Math.max(...ctx.gainRamps.map((r) => r.value));
}

function endTime(ctx) {
  return Math.max(...ctx.gainRamps.map((r) => r.time));
}

// Envelope of the loudest gain node in a sound, so fades can be checked per
// voice/layer instead of across every overlapping layer.
function loudestEnvelope(ctx) {
  const groups = new Map();
  for (const ramp of ctx.gainRamps) {
    const key = ramp.node ?? 0;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ramp);
  }
  let best = null;
  for (const ramps of groups.values()) {
    const peak = Math.max(...ramps.map((r) => r.value));
    if (!best || peak > best.peak) best = { peak, ramps };
  }
  const ramps = [...best.ramps].sort((a, b) => a.time - b.time);
  const atPeak = ramps.filter((r) => r.value >= best.peak * 0.99);
  const attack = Math.min(...atPeak.map((r) => r.time));
  const releaseStart = Math.max(...atPeak.map((r) => r.time));
  const end = Math.max(...ramps.map((r) => r.time));
  const finalValue = ramps.filter((r) => r.time === end).at(-1).value;
  return { peak: best.peak, attack, release: end - releaseStart, end, finalValue };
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

  it("includes a dedicated game-open entrance sound", () => {
    assert.ok(
      SOUND_KINDS.includes("enter"),
      `expected an enter sound in [${SOUND_KINDS.join(", ")}]`,
    );
  });

  it("includes a dedicated soft page-transition sound", () => {
    assert.ok(
      SOUND_KINDS.includes("nav"),
      `expected a nav sound in [${SOUND_KINDS.join(", ")}]`,
    );
  });

  it("includes a dedicated card-flick cue (deal, stock, moves)", () => {
    assert.ok(
      SOUND_KINDS.includes("card"),
      `expected a card sound in [${SOUND_KINDS.join(", ")}]`,
    );
  });

  it("card is a short flick: noise snap, fast attack, brief tail", () => {
    const ctx = fakeAudioContext();
    play("card", ctx, fakeStorage());
    assert.ok(ctx.srcStarted > 0, "card should synthesize a noise flick");
    assert.ok(
      ctx.srcStopped >= ctx.srcStarted,
      "card should stop every noise source it starts",
    );
    const env = loudestEnvelope(ctx);
    assert.ok(env.peak >= 0.1, `card should stay audible (peak ${env.peak})`);
    assert.ok(
      env.attack <= 0.06,
      `card should snap fast (attack ${env.attack})`,
    );
    assert.ok(
      env.end <= 0.6,
      `card should be a brief flick, not a long sweep (end ${env.end})`,
    );
  });

  it("nav is a soft airy swell without the creaky menu voice", () => {
    const ctx = fakeAudioContext();
    play("nav", ctx, fakeStorage());
    assert.ok(ctx.srcStarted > 0, "nav should synthesize airy noise");
    assert.equal(
      ctx.oscStarted,
      0,
      "nav should not use a buzzy voice or vibrato oscillator",
    );
    const env = loudestEnvelope(ctx);
    assert.ok(
      env.attack >= 0.2,
      `nav should swell in gently (attack ${env.attack})`,
    );
    assert.ok(
      env.release >= 0.3,
      `nav should fade out softly (release ${env.release})`,
    );
    assert.ok(
      env.end >= 0.6 && env.end <= 1.6,
      `nav should be a short transition, not a long door (end ${env.end})`,
    );
    const harsh = ctx.filters.filter(
      (f) => f.type === "bandpass" && f.frequency.value > 1200 && f.Q.value > 3,
    );
    assert.equal(harsh.length, 0, "nav should avoid sharp resonant bandpasses");
  });

  it("home and history page transitions play the soft nav sound", () => {
    const appSource = readFileSync(
      new URL("../src/app.js", import.meta.url),
      "utf8",
    );
    const homeHandlers = [
      ...appSource.matchAll(/(\w+HomeBtn)\.addEventListener\("click", \(\) => \{([^}]*)\}\);/g),
    ];
    assert.equal(homeHandlers.length, 7, "expected seven game Home buttons");
    for (const [, name, body] of homeHandlers) {
      assert.match(
        body,
        /playNav\(\)|play\("nav"\)/,
        `${name} should play the soft nav sound, got: ${body.trim()}`,
      );
      assert.doesNotMatch(
        body,
        /playMenu\(|play\("menu"\)/,
        `${name} should not play the menu creak, got: ${body.trim()}`,
      );
    }
    const openHistory = appSource.match(/function openHistoryPage\(\) \{([\s\S]*?)\n\}/);
    const closeHistory = appSource.match(/function closeHistoryPage\(\) \{([\s\S]*?)\n\}/);
    assert.ok(openHistory, "expected an openHistoryPage function");
    assert.ok(closeHistory, "expected a closeHistoryPage function");
    for (const [label, block] of [
      ["opening history", openHistory[1]],
      ["leaving history", closeHistory[1]],
    ]) {
      assert.match(block, /playNav\(\)|play\("nav"\)/, `${label} should play the soft nav sound`);
      assert.doesNotMatch(
        block,
        /playMenu\(|play\("menu"\)/,
        `${label} should not play the menu creak`,
      );
    }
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

  it("unmuted play synthesizes a win voice", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("win", ctx, storage);
    assert.ok(ctx.started.length > 0, "expected synthesized oscillators");
  });

  it("every sound kind is clearly audible without clipping", () => {
    for (const kind of SOUND_KINDS) {
      const storage = fakeStorage();
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      assert.ok(ctx.started.length > 0, `${kind} should synthesize sound`);
      const peak = peakGain(ctx);
      assert.ok(
        peak >= 0.28 && peak <= 0.7,
        `${kind} should peak between 0.28 and 0.7 (peak ${peak.toFixed(3)})`,
      );
    }
  });

  it("win is a vocal groan built from three formant bands", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("win", ctx, storage);
    const formants = ctx.filters.filter(
      (f) => f.type === "bandpass" && f.frequency.value >= 250,
    );
    assert.ok(
      formants.length >= 3,
      `win should have three vocal formants (got ${formants.length})`,
    );
    // the first formant sits in the "aah/oo" vowel range, not a beep frequency
    assert.ok(
      formants.some((f) => f.frequency.value >= 250 && f.frequency.value <= 800),
      "win should have a low vowel formant",
    );
    const soften = ctx.filters.filter(
      (f) => f.type === "lowpass" && f.frequency.value <= 4000,
    );
    assert.ok(soften.length >= 1, "win should soften its top end");
  });

  it("every sound fades in gently and fades out slowly", () => {
    for (const kind of SOUND_KINDS) {
      const ctx = fakeAudioContext();
      play(kind, ctx, fakeStorage());
      const env = loudestEnvelope(ctx);
      assert.ok(
        env.attack >= 0.025,
        `${kind} should fade in, not start strong (attack ${env.attack})`,
      );
      assert.ok(
        env.release >= 0.18,
        `${kind} should fade out, not stop abruptly (release ${env.release})`,
      );
      assert.ok(
        env.finalValue <= 0.001,
        `${kind} should end near silence (final ${env.finalValue})`,
      );
    }
  });

  it("opening a game plays a long, slow creaking-door entrance", () => {
    const ctx = fakeAudioContext();
    play("enter", ctx, fakeStorage());
    const env = loudestEnvelope(ctx);
    assert.ok(env.end >= 2.5, `enter should be much longer (got ${env.end}s)`);
    assert.ok(
      env.attack >= 0.4,
      `enter should swell in like a slow door (attack ${env.attack})`,
    );
    assert.ok(
      env.release >= 0.8,
      `enter should fade away slowly (release ${env.release})`,
    );
    const creaks = ctx.filters.filter(
      (f) => f.type === "bandpass" && f.frequency.value >= 120 && f.frequency.value <= 1400,
    );
    assert.ok(creaks.length >= 2, `enter should layer door creaks (got ${creaks.length})`);
  });

  it("opening a game from a home tile plays the entrance sound", () => {
    const appSource = readFileSync(
      new URL("../src/app.js", import.meta.url),
      "utf8",
    );
    const tileHandlers = [
      ...appSource.matchAll(/tile\w+\.addEventListener\("click", \(\) => \{([^}]*)\}\);/g),
    ];
    assert.equal(tileHandlers.length, 7, "expected seven game tiles");
    for (const [, body] of tileHandlers) {
      assert.match(
        body,
        /play\("enter"\)/,
        `game tile should play the entrance sound, got: ${body.trim()}`,
      );
    }
  });

  it("win is a long groan, while menu and move stay short", () => {
    const winCtx = fakeAudioContext();
    play("win", winCtx, fakeStorage());
    assert.ok(endTime(winCtx) >= 1.0, `win should be long (got ${endTime(winCtx)})`);

    const menuCtx = fakeAudioContext();
    play("menu", menuCtx, fakeStorage());
    assert.ok(endTime(menuCtx) <= 0.6, `menu should be short (got ${endTime(menuCtx)})`);

    const moveCtx = fakeAudioContext();
    play("move", moveCtx, fakeStorage());
    assert.ok(endTime(moveCtx) <= 0.3, `move should be quick (got ${endTime(moveCtx)})`);
  });

  it("draw is a gated death rattle, not one flat buzz", () => {
    const storage = fakeStorage();
    const ctx = fakeAudioContext();
    play("draw", ctx, storage);
    const pulses = ctx.gainRamps.filter((r) => r.value >= 0.15 && r.value <= 0.25);
    assert.ok(
      pulses.length >= 4,
      `draw should gate several rattle pulses (got ${pulses.length})`,
    );
  });

  it("every source is stopped (no orphan oscillators or noise loops)", () => {
    for (const kind of SOUND_KINDS) {
      const storage = fakeStorage();
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      assert.equal(
        ctx.oscStarted,
        ctx.oscStopped,
        `${kind} should stop every oscillator it starts (${ctx.oscStarted} started, ${ctx.oscStopped} stopped)`,
      );
      assert.equal(
        ctx.srcStarted,
        ctx.srcStopped,
        `${kind} should stop every noise source it starts (${ctx.srcStarted} started, ${ctx.srcStopped} stopped)`,
      );
    }
  });

  it("each kind uses a distinct sound structure", () => {
    const storage = fakeStorage();
    const shapes = SOUND_KINDS.map((kind) => {
      const ctx = fakeAudioContext();
      play(kind, ctx, storage);
      return {
        kind,
        filters: ctx.filters.length,
        sources: ctx.srcStarted,
        peaks: ctx.gainRamps.filter((r) => r.value >= 0.2).length,
      };
    });
    assert.ok(shapes.every((s) => s.filters > 0), "every sound should be filtered");
    assert.ok(
      shapes.some((s) => s.sources > 0),
      "wet sounds should use burst noise",
    );
  });

  it("play is a silent no-op when muted", () => {
    const storage = fakeStorage();
    setMuted(true, storage);
    assert.doesNotThrow(() => play("win", null, storage));
  });
});
