// src/music.js
// BRUTEST soundtrack: generative zombie-metal synthesized live with Web Audio
// (no audio files). An 8-bar riff in drop-D Phrygian — distorted power chords
// and palm-muted chugs leaning on the flat second (Eb) and the tritone (Ab),
// pounding drums, an anvil clang and a screaming bent lead — plays in two moods:
//   crypt: home, ledger and scores. Doom/sludge at 72 BPM: huge ringing chords,
//          half-time drums, a sub drop each loop. Slow, heavy, menacing.
//   hunt:  inside a game. Thrash at 152 BPM: sixteenth-note chugs and stabs,
//          kick on every eighth (double-kick fills), backbeat snare, hats.
//          Every game plays the riff in its own key.
// The composer (composeBar) is pure data so it can be tested in Node; the
// player schedules one bar at a time on its own music bus — guitars through a
// hard-clipping amp — which feeds the shared master compressor in sound-synth.js.
//
// Preference: music is on by default; turning it off persists in localStorage
// under "brutest-music-off". The master Sound mute silences music too.
// Browsers only start audio after the first tap/key, so music starts then.

import { getContext, ensureUnlocked, getBus, getNoiseBuffer } from "./sound-synth.js";

export const MUSIC_KEY = "brutest-music-off";
export const BAR_COUNT = 8;
export const BEATS_PER_BAR = 4;
export const MUSIC_LEVEL = 0.32;
const ROOT_MIDI = 38; // D2 — drop-D low string
const FADE_IN = 1.2;
const FADE_OUT = 0.7;
const LOOKAHEAD = 0.35; // seconds of audio scheduled ahead of the clock
const TICK_MS = 100;

export const MOODS = Object.freeze({
  crypt: Object.freeze({ bpm: 72 }),
  hunt: Object.freeze({ bpm: 152 }),
});

// Each game plays the hunt riff in its own key (semitones from D).
export const GAME_KEYS = Object.freeze({ ttt: 0, cf4: -2, oth: 3, serp: 5, zom: -3 });

// Power chord: root, fifth, octave.
export const POWER_CHORD = Object.freeze([0, 7, 12]);

// view id -> { mood, transpose }
export function moodForView(view) {
  if (Object.prototype.hasOwnProperty.call(GAME_KEYS, view)) {
    return { mood: "hunt", transpose: GAME_KEYS[view] };
  }
  return { mood: "crypt", transpose: 0 };
}

// ---- The score ----
// Chord roots are semitones above low D: 1 = Eb (Phrygian b2), 6 = Ab (the
// tritone), 3 = F, 5 = G, 7 = A, 10 = C.

// Hunt riff in sixteenth steps: X = palm-muted chug on low D, a number = power
// chord stab on that root (rings until the next hit), _ = let it ring / rest.
const X = "x";
const _ = null;
const HUNT_RIFF = [
  [0, _, X, X, X, X, X, X, 1, _, X, X, X, X, X, X],
  [0, _, X, X, X, X, 3, _, X, X, 1, _, X, X, X, X],
  [0, _, X, X, X, X, X, X, 6, _, X, X, 5, _, X, X],
  [3, _, _, _, 1, _, _, _, 0, _, X, X, 10, _, 1, _],
  [0, _, X, X, X, X, X, X, 1, _, X, X, X, X, X, X],
  [0, _, X, X, 6, _, X, X, 0, _, X, X, 7, _, 6, _],
  [0, _, X, X, X, X, X, X, 6, _, X, X, 5, _, X, X],
  [1, _, _, _, _, _, _, _, 6, _, _, _, 5, _, 1, _],
];

// Crypt (doom) chords per bar: [atBeat, beats, root].
const CRYPT_RIFF = [
  [[0, 3, 0], [3, 1, 1]],
  [[0, 2, 0], [2, 2, 6]],
  [[0, 3, 3], [3, 1, 1]],
  [[0, 4, 1]],
  [[0, 3, 0], [3, 1, 1]],
  [[0, 2, 0], [2, 2, 6]],
  [[0, 2, 5], [2, 1, 6], [3, 1, 7]],
  [[0, 4, 6]],
];

// Screaming lead: [bar, atBeat, beats, semitones above D5, bend in semitones].
const HUNT_LEAD = [
  [3, 0, 2, 6, -1],
  [7, 0, 2, 1, -1],
  [7, 2, 2, 6, -2],
];
const CRYPT_LEAD = [
  [3, 0, 4, 6, -1],
  [7, 0, 4, 1, -1],
];

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// composeBar(mood, bar, transpose) -> { bpm, beats, events[] }. Each event is
// { at, dur } in beats from the bar start, plus { voice, midi, gain } and,
// for guitars, the chord intervals and for the lead the bend.
// Voices: gtr (distorted power chord), chug (palm mute), lead (screaming bend),
// kick, snare, tick (hat), clang (anvil), boom (sub drop).
export function composeBar(mood = "crypt", bar = 0, transpose = 0) {
  const m = MOODS[mood] ? mood : "crypt";
  const i = ((bar % BAR_COUNT) + BAR_COUNT) % BAR_COUNT;
  const root = ROOT_MIDI + transpose;
  const events = [];
  const hunt = m === "hunt";
  const gtr = (at, dur, n, gain) => events.push({ voice: "gtr", at, dur, midi: root + n, chord: [...POWER_CHORD], gain });

  if (hunt) {
    const steps = HUNT_RIFF[i];
    steps.forEach((step, k) => {
      if (step === null) return;
      const at = k / 4;
      if (step === X) {
        events.push({ voice: "chug", at, dur: 0.2, midi: root, gain: k % 2 ? 0.34 : 0.42 });
        return;
      }
      let len = 1;
      while (k + len < steps.length && steps[k + len] === null) len++;
      gtr(at, len / 4 + 0.05, step, 0.3);
    });
    // Kick on every eighth; double-kick sixteenths through the fill bars.
    const kicks = i % 4 === 3 ? 16 : 8;
    for (let k = 0; k < kicks; k++) {
      events.push({ voice: "kick", at: (k * 4) / kicks, dur: 0.3, midi: 28, gain: k % 2 ? 0.62 : 0.8 });
    }
    // Snare cracks the backbeat: beats 2 and 4.
    for (const at of [1, 3]) events.push({ voice: "snare", at, dur: 0.4, midi: 54, gain: 0.55 });
    for (let k = 0; k < 8; k++) events.push({ voice: "tick", at: k / 2, dur: 0.06, midi: 0, gain: k % 2 ? 0.08 : 0.05 });
    if (i % 4 === 0) events.push({ voice: "clang", at: 0, dur: 2, midi: root + 36, gain: 0.16 });
    for (const [b, at, dur, n, bend] of HUNT_LEAD) {
      if (b === i) events.push({ voice: "lead", at, dur, midi: root + 36 + n, bend, gain: 0.12 });
    }
  } else {
    for (const [at, dur, n] of CRYPT_RIFF[i]) gtr(at, dur, n, 0.34);
    // Half-time doom: kick on 1 and the and-of-2, snare slams beat 3.
    events.push({ voice: "kick", at: 0, dur: 0.5, midi: 28, gain: 0.85 });
    events.push({ voice: "kick", at: 1.5, dur: 0.5, midi: 28, gain: 0.7 });
    if (i % 2 === 1) events.push({ voice: "kick", at: 2.5, dur: 0.5, midi: 28, gain: 0.6 });
    events.push({ voice: "snare", at: 2, dur: 0.8, midi: 54, gain: 0.6 });
    for (let k = 0; k < 4; k++) events.push({ voice: "tick", at: k + 0.5, dur: 0.08, midi: 0, gain: 0.06 });
    if (i % 4 === 0) events.push({ voice: "clang", at: 0, dur: 4, midi: root + 36, gain: 0.2 });
    if (i === 0) events.push({ voice: "boom", at: 0, dur: 3, midi: root, gain: 0.5 });
    for (const [b, at, dur, n, bend] of CRYPT_LEAD) {
      if (b === i) events.push({ voice: "lead", at, dur, midi: root + 36 + n, bend, gain: 0.13 });
    }
  }

  return { bpm: MOODS[m].bpm, beats: BEATS_PER_BAR, events };
}

// ---- Preference ----

function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

export function isMusicOn(storage = defaultStorage()) {
  if (!storage) return true;
  try {
    return storage.getItem(MUSIC_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setMusicOn(on, storage = defaultStorage()) {
  const value = Boolean(on);
  if (!storage) return value;
  try {
    if (value) storage.removeItem(MUSIC_KEY);
    else storage.setItem(MUSIC_KEY, "1");
  } catch {
    // persist failed: the player still follows the value it is given
  }
  return value;
}

// ---- Amp ----
// Hard-clipping distortion curve: odd-symmetric, and a tenth of full scale
// already comes out near the rails — the guitar's wall of fuzz.
export function distortionCurve(amount = 60, n = 1025) {
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
  }
  return curve;
}

// drive -> waveshaper -> cabinet lowpass -> level -> out. Returns the input
// node guitars play into (or `out` itself when Web Audio has no waveshaper).
function createAmp(ctx, out) {
  if (typeof ctx.createWaveShaper !== "function") return out;
  const drive = ctx.createGain();
  drive.gain.value = 6;
  const shaper = ctx.createWaveShaper();
  shaper.curve = distortionCurve();
  shaper.oversample = "4x";
  const cab = ctx.createBiquadFilter();
  cab.type = "lowpass";
  cab.frequency.value = 3400;
  cab.Q.value = 0.9;
  const level = ctx.createGain();
  level.gain.value = 0.2;
  drive.connect(shaper).connect(cab).connect(level).connect(out);
  return drive;
}

// ---- Voices ----

function envelope(param, t, peak, attack, dur) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
}

function osc(ctx, out, { type, hz, t, dur, peak, attack, filter = null, filterType = "lowpass", endHz = null, sweep = 0.6, detune = 0 }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (endHz) o.frequency.exponentialRampToValueAtTime(endHz, t + dur * sweep);
  if (detune && o.detune) o.detune.value = detune;
  const g = ctx.createGain();
  envelope(g.gain, t, peak, attack, dur);
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = filter;
    f.Q.value = 0.7;
    o.connect(f).connect(g);
  } else {
    o.connect(g);
  }
  g.connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(ctx, out, { t, dur, peak, type, hz, q = 0.8 }) {
  if (typeof ctx.createBufferSource !== "function") return;
  const { buffer, offset } = getNoiseBuffer(ctx, dur + 0.05);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  const g = ctx.createGain();
  envelope(g.gain, t, peak, 0.002, dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, offset, dur + 0.05);
  src.stop(t + dur + 0.05);
}

function voice(ctx, out, amp, ev, t, beatSec) {
  const hz = midiToHz(ev.midi);
  const dur = ev.dur * beatSec;
  switch (ev.voice) {
    case "gtr":
      // Two detuned saws per string, into the amp: a wide, fuzzed power chord.
      for (const n of ev.chord || POWER_CHORD) {
        for (const cents of [-9, 9]) {
          osc(ctx, amp, { type: "sawtooth", hz: hz * Math.pow(2, n / 12), t, dur, peak: ev.gain, attack: 0.004, detune: cents });
        }
      }
      return;
    case "chug":
      // Palm mute: low string, dark and short, still through the amp.
      osc(ctx, amp, { type: "sawtooth", hz, t, dur, peak: ev.gain, attack: 0.003, filter: 900 });
      osc(ctx, amp, { type: "square", hz: hz * 1.4983, t, dur, peak: ev.gain * 0.5, attack: 0.003, filter: 900 });
      return;
    case "lead":
      // Screaming bend: distorted saw that sags down by `bend` semitones.
      for (const cents of [-12, 12]) {
        osc(ctx, amp, {
          type: "sawtooth", hz, t, dur, peak: ev.gain, attack: 0.03, detune: cents,
          endHz: hz * Math.pow(2, (ev.bend || -1) / 12), sweep: 0.8,
        });
      }
      return;
    case "kick":
      osc(ctx, out, { type: "sine", hz: hz * 4, endHz: hz, sweep: 0.25, t, dur: Math.min(dur, 0.32), peak: ev.gain, attack: 0.002 });
      osc(ctx, out, { type: "triangle", hz: 1400, t, dur: 0.02, peak: ev.gain * 0.3, attack: 0.001 });
      return;
    case "snare":
      noise(ctx, out, { t, dur: Math.min(dur, 0.22), peak: ev.gain, type: "bandpass", hz: 1900 });
      osc(ctx, out, { type: "triangle", hz: hz * 2.5, endHz: hz * 2, t, dur: 0.09, peak: ev.gain * 0.6, attack: 0.001 });
      return;
    case "tick":
      noise(ctx, out, { t, dur: Math.max(ev.dur * beatSec, 0.04), peak: ev.gain, type: "highpass", hz: 7000 });
      return;
    case "clang":
      // Anvil / rusted gate: inharmonic square partials ringing out.
      [1, 2.76, 5.4, 8.93].forEach((ratio, k) => {
        osc(ctx, out, { type: "square", hz: hz * ratio, t, dur: dur / (k + 1), peak: ev.gain / (k + 1.5), attack: 0.002, filter: 2400, filterType: "highpass" });
      });
      return;
    case "boom":
      osc(ctx, out, { type: "sine", hz: hz * 2, endHz: hz / 2, sweep: 0.9, t, dur, peak: ev.gain, attack: 0.01 });
      return;
    default:
  }
}

// ---- Player ----
// createMusicPlayer(): one per page. sync() starts or fades out the score to
// match the music preference, the master mute (isSilenced) and tab visibility.
// setView(view) switches mood/key at the next bar. Never throws.
export function createMusicPlayer({
  win = typeof window !== "undefined" ? window : null,
  storage = defaultStorage(),
  getCtx = () => getContext(win),
  isSilenced = () => false,
} = {}) {
  let ctx = null;
  let out = null;
  let amp = null;
  let timer = null;
  let bar = 0;
  let nextBarTime = 0;
  let current = moodForView("home");
  let pending = null;

  const hidden = () => Boolean(win && win.document && win.document.hidden);

  function scheduleBar(at) {
    if (pending) {
      current = pending;
      pending = null;
      bar = 0;
    }
    const score = composeBar(current.mood, bar, current.transpose);
    const beatSec = 60 / score.bpm;
    for (const ev of score.events) voice(ctx, out, amp, ev, at + ev.at * beatSec, beatSec);
    bar = (bar + 1) % BAR_COUNT;
    return at + score.beats * beatSec;
  }

  function tick() {
    if (!ctx || !out) return;
    // A suspended clock does not advance: wait instead of piling notes at t=0.
    if (ctx.state === "suspended" || ctx.state === "interrupted") return;
    try {
      const now = ctx.currentTime;
      if (nextBarTime < now) nextBarTime = now + 0.05;
      while (nextBarTime < now + LOOKAHEAD) nextBarTime = scheduleBar(nextBarTime);
    } catch {
      // synthesis failed: stay quiet rather than break the page
    }
  }

  function start() {
    const ac = getCtx();
    if (!ac) return false;
    ctx = ac;
    ensureUnlocked(ctx);
    try {
      out = ctx.createGain();
      const t = ctx.currentTime;
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(MUSIC_LEVEL, t + FADE_IN);
      out.connect(getBus(ctx));
      amp = createAmp(ctx, out);
    } catch {
      out = null;
      amp = null;
      return false;
    }
    bar = 0;
    nextBarTime = ctx.currentTime + 0.05;
    tick();
    if (win && typeof win.setInterval === "function") timer = win.setInterval(tick, TICK_MS);
    return true;
  }

  function stop() {
    if (timer !== null && win && typeof win.clearInterval === "function") win.clearInterval(timer);
    timer = null;
    if (ctx && out) {
      const g = out;
      try {
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues?.(t);
        g.gain.setValueAtTime(Math.max(0.0002, g.gain.value || MUSIC_LEVEL), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + FADE_OUT);
        if (win && typeof win.setTimeout === "function") {
          win.setTimeout(() => {
            try {
              g.disconnect?.();
            } catch {
              // already gone
            }
          }, (FADE_OUT + 0.3) * 1000);
        }
      } catch {
        // ignore fade failures
      }
    }
    out = null;
    amp = null;
  }

  const player = {
    isPlaying: () => out !== null,
    mood: () => (pending ?? current).mood,
    sync() {
      const want = isMusicOn(storage) && !isSilenced() && !hidden();
      if (want && !out) start();
      else if (!want && out) stop();
      return out !== null;
    },
    setView(view) {
      const next = moodForView(view);
      const now = pending ?? current;
      if (next.mood !== now.mood || next.transpose !== now.transpose) pending = next;
    },
    stop,
    tick,
  };

  if (win && typeof win.addEventListener === "function") {
    // Autoplay rules: the first tap/key is the earliest moment music may start.
    for (const ev of ["pointerdown", "keydown", "touchstart"]) {
      try {
        win.addEventListener(ev, () => player.sync(), { once: true, capture: true, passive: true });
      } catch {
        // minimal test doubles may reject options objects
      }
    }
  }
  const doc = win && win.document;
  if (doc && typeof doc.addEventListener === "function") {
    try {
      doc.addEventListener("visibilitychange", () => player.sync());
    } catch {
      // ignore
    }
  }
  return player;
}
