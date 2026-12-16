// src/music.js
// BRUTEST soundtrack: a small generative horror-arcade score synthesized live
// with Web Audio (no audio files). An 8-bar D-minor theme — music-box lullaby
// over a cold drone and a sub bass, with a cracked bell tolling each loop —
// plays in two moods:
//   crypt: home, ledger and scores. Slow (76 BPM), sparse, eerie.
//   hunt:  inside a game. Faster (108 BPM), pulsing bass, heartbeat kick and
//          ticking hats. Every game plays the theme in its own key.
// The composer (composeBar) is pure data so it can be tested in Node; the
// player schedules one bar at a time on its own quiet music bus, which feeds
// the shared master compressor in sound-synth.js.
//
// Preference: music is on by default; turning it off persists in localStorage
// under "brutest-music-off". The master Sound mute silences music too.
// Browsers only start audio after the first tap/key, so music starts then.

import { getContext, ensureUnlocked, getBus, getNoiseBuffer } from "./sound-synth.js";

export const MUSIC_KEY = "brutest-music-off";
export const BAR_COUNT = 8;
export const BEATS_PER_BAR = 4;
export const MUSIC_LEVEL = 0.2;
const ROOT_MIDI = 50; // D3
const FADE_IN = 1.6;
const FADE_OUT = 0.7;
const LOOKAHEAD = 0.35; // seconds of audio scheduled ahead of the clock
const TICK_MS = 100;

export const MOODS = Object.freeze({
  crypt: Object.freeze({ bpm: 76 }),
  hunt: Object.freeze({ bpm: 108 }),
});

// Each game plays the hunt theme in its own key (semitones from D).
export const GAME_KEYS = Object.freeze({ ttt: 0, cf4: -2, oth: 3, serp: 5, zom: -3 });

// view id -> { mood, transpose }
export function moodForView(view) {
  if (Object.prototype.hasOwnProperty.call(GAME_KEYS, view)) {
    return { mood: "hunt", transpose: GAME_KEYS[view] };
  }
  return { mood: "crypt", transpose: 0 };
}

// ---- The score ----
// Chords: Dm | Bb | Gm | A | Dm | Bb | Gm | A — the A major (harmonic-minor V)
// keeps pulling back to Dm, so the loop never settles.
const CHORDS = [
  [0, 3, 7],
  [-4, 0, 3],
  [-7, -4, 0],
  [-5, -1, 2],
  [0, 3, 7],
  [-4, 0, 3],
  [-7, -4, 0],
  [-5, -1, 2],
];
const BASS = [0, -4, -7, -5, 0, -4, -7, -5];

// Music-box melody in eighth notes, semitones above D (null = rest). The b9
// (Bb over A) in bars 4 and 8 is the "something is wrong" note.
const MELODY = [
  [12, null, 15, 14, 12, null, 7, null],
  [8, null, 12, 10, 8, null, 3, null],
  [7, null, 10, 8, 7, 5, 3, null],
  [14, null, 11, null, 8, 7, null, null],
  [12, 15, 19, null, 17, 15, 14, null],
  [15, 12, 8, null, 10, 12, 15, null],
  [17, null, 15, 14, 15, null, 10, null],
  [11, null, 7, null, 8, null, 7, null],
];

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// composeBar(mood, bar, transpose) -> { bpm, beats, events[] }. Each event is
// { at, dur } in beats from the bar start, plus { voice, midi, gain }.
// Voices: box (music box), pad (drone chord), bass, bell, beat (heartbeat), tick.
export function composeBar(mood = "crypt", bar = 0, transpose = 0) {
  const m = MOODS[mood] ? mood : "crypt";
  const i = ((bar % BAR_COUNT) + BAR_COUNT) % BAR_COUNT;
  const root = ROOT_MIDI + transpose;
  const events = [];
  const hunt = m === "hunt";

  for (const n of CHORDS[i]) {
    events.push({ voice: "pad", at: 0, dur: BEATS_PER_BAR, midi: root + 12 + n, gain: hunt ? 0.05 : 0.07 });
  }

  const bassMidi = root - 12 + BASS[i];
  if (hunt) {
    // Pulsing eighth-note bass, jumping the octave on the offbeat.
    for (let k = 0; k < 8; k++) {
      events.push({ voice: "bass", at: k / 2, dur: 0.42, midi: bassMidi + (k % 2 ? 12 : 0), gain: k % 2 ? 0.1 : 0.16 });
    }
    // Heartbeat: lub-dub on beats 1 and 3.
    for (const beat of [0, 2]) {
      events.push({ voice: "beat", at: beat, dur: 0.3, midi: 31, gain: 0.5 });
      events.push({ voice: "beat", at: beat + 0.28, dur: 0.25, midi: 29, gain: 0.32 });
    }
    // Ticking hats on the offbeats.
    for (let k = 0; k < 4; k++) {
      events.push({ voice: "tick", at: k + 0.5, dur: 0.06, midi: 0, gain: 0.05 });
    }
  } else {
    events.push({ voice: "bass", at: 0, dur: 2, midi: bassMidi, gain: 0.18 });
    events.push({ voice: "bass", at: 2, dur: 2, midi: bassMidi, gain: 0.13 });
    if (i === 0) events.push({ voice: "bell", at: 0, dur: 4, midi: root + 12, gain: 0.12 });
  }

  // Crypt lets the music box breathe: only every other note on odd bars.
  MELODY[i].forEach((step, k) => {
    if (step === null) return;
    if (!hunt && i % 2 === 1 && k % 2 === 1) return;
    events.push({
      voice: "box",
      at: k / 2,
      dur: hunt ? 0.9 : 1.6,
      midi: root + 12 + step,
      gain: hunt ? 0.11 : 0.14,
    });
  });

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

// ---- Voices ----

function envelope(param, t, peak, attack, dur) {
  param.setValueAtTime(0.0001, t);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
}

function osc(ctx, out, { type, hz, t, dur, peak, attack, filter = null, endHz = null, detune = 0 }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (endHz) o.frequency.exponentialRampToValueAtTime(endHz, t + dur * 0.6);
  if (detune && o.detune) o.detune.value = detune;
  const g = ctx.createGain();
  envelope(g.gain, t, peak, attack, dur);
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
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

function voice(ctx, out, ev, t, beatSec) {
  const hz = midiToHz(ev.midi);
  const dur = ev.dur * beatSec;
  switch (ev.voice) {
    case "box":
      osc(ctx, out, { type: "sine", hz, t, dur, peak: ev.gain, attack: 0.006 });
      osc(ctx, out, { type: "sine", hz: hz * 2.003, t, dur: dur * 0.5, peak: ev.gain * 0.35, attack: 0.004 });
      osc(ctx, out, { type: "triangle", hz: hz * 4.01, t, dur: dur * 0.2, peak: ev.gain * 0.12, attack: 0.003 });
      return;
    case "pad":
      for (const cents of [-8, 8]) {
        osc(ctx, out, { type: "sawtooth", hz, t, dur: dur + 0.4, peak: ev.gain, attack: Math.min(0.9, dur * 0.4), filter: 640, detune: cents });
      }
      return;
    case "bass":
      osc(ctx, out, { type: "triangle", hz, t, dur, peak: ev.gain, attack: 0.02, filter: 420 });
      return;
    case "bell":
      osc(ctx, out, { type: "sine", hz, t, dur, peak: ev.gain, attack: 0.005 });
      osc(ctx, out, { type: "sine", hz: hz * 2.76, t, dur: dur * 0.6, peak: ev.gain * 0.45, attack: 0.004 });
      osc(ctx, out, { type: "sine", hz: hz * 5.4, t, dur: dur * 0.3, peak: ev.gain * 0.2, attack: 0.003 });
      return;
    case "beat":
      osc(ctx, out, { type: "sine", hz: hz * 2, endHz: hz, t, dur, peak: ev.gain, attack: 0.005 });
      return;
    case "tick": {
      if (typeof ctx.createBufferSource !== "function") return;
      const { buffer, offset } = getNoiseBuffer(ctx, 0.1);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 7000;
      const g = ctx.createGain();
      envelope(g.gain, t, ev.gain, 0.002, Math.max(dur, 0.04));
      src.connect(f).connect(g).connect(out);
      src.start(t, offset, 0.1);
      src.stop(t + 0.1);
      return;
    }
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
    for (const ev of score.events) voice(ctx, out, ev, at + ev.at * beatSec, beatSec);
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
    } catch {
      out = null;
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
