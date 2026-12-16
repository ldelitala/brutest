// T-102: richer game audio — a dedicated defeat sound, per-game voice
// characters, and per-play variation so repeated sounds never fatigue.
// Proven against the real synthesis with the same fake-Web-Audio recorder
// style as sound.test.js, plus source-level checks for the app wiring.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { play, gamePlay, SOUND_KINDS } from "../src/sound.js";

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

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

function fakeAudioContext() {
  const gainRamps = [];
  const freqRamps = [];
  const filters = [];
  return {
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    gainRamps,
    freqRamps,
    filters,
    createOscillator() {
      return {
        type: "sine",
        frequency: param(freqRamps),
        detune: { value: 0 },
        connect: () => chainable(),
        start: () => {},
        stop: () => {},
      };
    },
    createGain() {
      return { gain: param(gainRamps, gainRamps.length), connect: () => chainable() };
    },
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    },
    createBufferSource() {
      return {
        buffer: null,
        connect: () => chainable(),
        start: () => {},
        stop: () => {},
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

// Formant bandpasses of a voice: the resonant bands, not the noise layers.
function formantFreqs(ctx) {
  return ctx.filters
    .filter((f) => f.type === "bandpass" && f.Q.value >= 5)
    .map((f) => f.frequency.value);
}

// Pitch-track values (Hz-level ramps, i.e. the voice contour, not vibrato).
function pitchValues(ctx) {
  return ctx.freqRamps.filter((r) => r.value > 25).map((r) => r.value);
}

const appSource = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");

describe("BRUTEST: richer game audio (T-102)", () => {
  it("includes a dedicated defeat sound", () => {
    assert.ok(SOUND_KINDS.includes("loss"), "expected a loss kind in the set");
  });

  it("loss is a deep, slow death wail", () => {
    const ctx = fakeAudioContext();
    play("loss", ctx, fakeStorage());
    const pitches = pitchValues(ctx);
    assert.ok(pitches.length > 1, "loss should have a pitched voice contour");
    assert.ok(
      Math.min(...pitches) < 40,
      `loss should sink into the low range (min ${Math.min(...pitches)} Hz)`,
    );
    const end = Math.max(...ctx.gainRamps.map((r) => r.time));
    assert.ok(end >= 0.9, `loss should linger (end ${end}s)`);
    const peak = Math.max(...ctx.gainRamps.map((r) => r.value));
    assert.ok(peak >= 0.28 && peak <= 0.7, `loss peak should stay audible (${peak})`);
  });

  it("repeated plays never repeat the exact pitch", () => {
    // Variation: each play jitters its pitch slightly, so a long session of
    // moves and wins never marches on one fixed note.
    const first = fakeAudioContext();
    play("move", first, fakeStorage());
    const second = fakeAudioContext();
    play("move", second, fakeStorage());
    const a = pitchValues(first);
    const b = pitchValues(second);
    assert.ok(a.length > 0 && b.length > 0, "move should pitch both plays");
    assert.notDeepEqual(a, b, "two moves should not share one exact pitch");
  });

  it("each game speaks with its own voice character", () => {
    const ttt = fakeAudioContext();
    play("move", ttt, fakeStorage(), "ttt");
    const cf4 = fakeAudioContext();
    play("move", cf4, fakeStorage(), "cf4");
    const serp = fakeAudioContext();
    play("move", serp, fakeStorage(), "serp");
    const tttF = formantFreqs(ttt);
    const cf4F = formantFreqs(cf4);
    const serpF = formantFreqs(serp);
    assert.ok(tttF.length >= 3 && cf4F.length >= 3 && serpF.length >= 3,
      "each game should build a full three-formant voice");
    const avg = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
    assert.ok(avg(tttF) > avg(cf4F) * 1.1,
      `ttt should read wiry and high vs heavy cf4 (${avg(tttF)} vs ${avg(cf4F)})`);
    assert.ok(avg(serpF) > avg(tttF) * 1.05,
      `serp should hiss higher than ttt is (${avg(serpF)} vs ${avg(tttF)})`);
  });

  it("an unknown game falls back to the shared voice", () => {
    const a = fakeAudioContext();
    play("move", a, fakeStorage(), "nope");
    const b = fakeAudioContext();
    play("move", b, fakeStorage());
    assert.equal(formantFreqs(a).length, formantFreqs(b).length);
  });

  it("game end sounds carry the game character into the app", () => {
    for (const game of ["ttt", "cf4", "oth", "serp", "zom"]) {
      assert.match(
        appSource,
        new RegExp(`gamePlay\\("[a-z]+", ?"${game}"\\)`),
        `${game} should play its game-played sounds`,
      );
    }
  });

  it("a human defeat plays the loss sound, not a win or draw", () => {
    const blocks = {
      "tic-tac-toe": appSource.match(/function settleTtt\([\s\S]*?\n\}/),
      "connect four": appSource.match(/function settleCf4\([\s\S]*?\n\}/),
      othello: appSource.match(/function othPlay\([\s\S]*?\n\}/),
      serpents: appSource.match(/function serpSettle\([\s\S]*?\n\}/),
      "zombie sweep": appSource.match(/function zomTap\([\s\S]*?\n\}/),
    };
    for (const [name, m] of Object.entries(blocks)) {
      assert.ok(m, `expected a ${name} settle block`);
      assert.match(
        m[0],
        /"loss"/,
        `${name} should play the defeat sound on a human loss`,
      );
    }
  });

  it("gamePlay fires through play with the game pack", () => {
    // gamePlay is the call sites' handle: kind + game, browser-safe like play.
    const storage = fakeStorage();
    assert.doesNotThrow(() => gamePlay("loss", "ttt", storage));
    const ctx = fakeAudioContext();
    gamePlay("win", "zom", storage, ctx);
    assert.ok(ctx.gainRamps.length > 0, "gamePlay should synthesize through play");
  });
});