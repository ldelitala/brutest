// src/sound.js
// Zombie sound engine: synthesized Web Audio for move|win|draw|menu, plus a
// persistent mute flag stored in localStorage (key "brutest-muted").
//
// Sounds are built from a formant-filtered voice: a sawtooth "glottal" buzz
// runs through three bandpass formants (the throat/mouth resonances that make
// a vowel read as a voice), with a slow wobble and a breath-noise layer. That
// gives a real groan/moan texture instead of a flat oscillator beep.
//
// Node-safe: play() no-ops when there is no AudioContext, and all storage
// access is guarded so the module runs in Node tests without a browser.

export const MUTE_KEY = "brutest-muted";
export const SOUND_KINDS = ["move", "win", "draw", "menu"];

// Resolve a storage that silently no-ops when localStorage is unavailable
// (Node/tests or blocked browser storage). Returns null when unusable.
function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

// Session-level mute override. setMuted() always records it so mute applies
// for the rest of the session even when persistence fails or storage is
// unavailable. null means "no session override yet" (trust stored value).
let sessionMuted = null;

// Test helper: drop any session override so fresh module state is read.
export function resetMutedSession() {
  sessionMuted = null;
}

export function readMuted(storage = defaultStorage()) {
  if (!storage) return false;
  try {
    return storage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isMuted(storage = defaultStorage()) {
  return sessionMuted ?? readMuted(storage);
}

export function setMuted(muted, storage = defaultStorage()) {
  const value = Boolean(muted);
  sessionMuted = value; // session override always applies, even if persist fails
  if (!storage) return value;
  try {
    if (value) storage.setItem(MUTE_KEY, "1");
    else storage.removeItem(MUTE_KEY);
  } catch {
    // persist failed; the session override already keeps mute applied
  }
  return value;
}

// ---- Web Audio synthesis helpers (browser only) ----

// A wet noise layer: filtered white noise that sweeps between two frequencies.
// Used for squelches, breath and creaks. Returns the voice end time.
function noiseLayer(
  ctx,
  {
    dur,
    gain,
    freq,
    endFreq = null,
    q = 1,
    type = "bandpass",
    delay = 0,
    attack = 0.005,
  },
) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;

  const g = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.setValueAtTime(gain, t0 + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  if (endFreq !== null) {
    filter.frequency.setValueAtTime(freq, t0);
    filter.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  }

  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
  if (typeof src.stop === "function") src.stop(t0 + dur + 0.05);
  return t0 + dur;
}

// The core zombie voice. A sawtooth glottal source feeds three bandpass
// formants; each formant gets its own weight. Pitch follows a contour so the
// voice can rise into a moan and fall away. A vibrato LFO plus breath noise
// keeps it human and unstable rather than a clean synth tone.
function zombieVoice(
  ctx,
  {
    delay = 0,
    dur,
    gain,
    pitch,
    formants,
    formantsEnd = null,
    breath = 0.05,
    vibrato = 5.4,
    wobble = 3,
    attack = 0.045,
    release = 0.24,
    echo = 0,
  },
) {
  const t0 = ctx.currentTime + delay;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  master.gain.setValueAtTime(gain, t0 + Math.max(attack, dur - release));
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  // Soften the top end so the saw's harmonics do not sound like a buzzer.
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 3000;
  soften.Q.value = 0.7;
  master.connect(soften).connect(ctx.destination);

  const glottal = ctx.createOscillator();
  glottal.type = "sawtooth";
  glottal.frequency.setValueAtTime(pitch[0][1], t0);
  for (let i = 1; i < pitch.length; i++) {
    glottal.frequency.exponentialRampToValueAtTime(
      pitch[i][1],
      t0 + pitch[i][0] * dur,
    );
  }

  const weights = [1.8, 1.1, 0.65];
  formants.forEach((freq, i) => {
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.value = freq;
    formant.Q.value = i === 0 ? 5.5 : 8;
    if (formantsEnd) {
      formant.frequency.setValueAtTime(freq, t0);
      formant.frequency.exponentialRampToValueAtTime(
        formantsEnd[i],
        t0 + dur * 0.9,
      );
    }
    const weight = ctx.createGain();
    weight.gain.value = weights[i] ?? 0.3;
    glottal.connect(formant).connect(weight).connect(master);
  });

  glottal.start(t0);
  glottal.stop(t0 + dur + 0.02);

  // Vibrato makes the pitch waver like a struggling throat.
  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = vibrato;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = wobble;
  lfo.connect(lfoDepth).connect(glottal.frequency);
  lfo.start(t0);
  lfo.stop(t0 + dur + 0.02);

  if (breath > 0) {
    noiseLayer(ctx, {
      dur: Math.min(dur, 0.55),
      gain: breath,
      freq: 900,
      type: "highpass",
      delay,
      attack: 0.08,
    });
  }

  // A quieter, shorter answer voice reads as a cavern echo, not a second zombie.
  if (echo > 0) {
    zombieVoice(ctx, {
      delay: delay + 0.17,
      dur: dur * 0.62,
      gain: echo,
      pitch: pitch.map(([at, hz]) => [at, hz * 0.94]),
      formants: formants.map((f) => f * 0.96),
      formantsEnd: formantsEnd ? formantsEnd.map((f) => f * 0.96) : null,
      breath: breath * 0.5,
      vibrato: vibrato * 1.1,
      wobble: wobble * 0.7,
      echo: 0,
    });
  }

  return t0 + dur;
}

// move: wet squelch — a short damp noise burst plus a clipped little grunt.
// Quick and quiet enough to fire on every move.
function playMove(ctx) {
  noiseLayer(ctx, {
    dur: 0.15,
    gain: 0.34,
    freq: 1500,
    endFreq: 320,
    q: 1.6,
    attack: 0.003,
  });
  zombieVoice(ctx, {
    dur: 0.17,
    gain: 0.3,
    pitch: [
      [0, 145],
      [0.6, 92],
      [1, 72],
    ],
    formants: [480, 850, 2200],
    breath: 0.1,
    wobble: 5,
    attack: 0.01,
    release: 0.08,
  });
}

// win: a long, rising-then-falling groan. The formants slide from an "oo" into
// an open "aah" and back, which is what makes it read as a voice, not a sting.
function playWin(ctx) {
  zombieVoice(ctx, {
    dur: 1.45,
    gain: 0.52,
    pitch: [
      [0, 68],
      [0.2, 112],
      [0.78, 86],
      [1, 52],
    ],
    formants: [320, 760, 2200],
    formantsEnd: [640, 1080, 2500],
    breath: 0.09,
    vibrato: 5.8,
    wobble: 4,
    echo: 0.14,
  });
}

// draw: a dying rattle — a low groan under a gated noise rattle that slows as
// the breath runs out.
function playDraw(ctx) {
  zombieVoice(ctx, {
    dur: 0.78,
    gain: 0.34,
    pitch: [
      [0, 82],
      [0.55, 64],
      [1, 42],
    ],
    formants: [400, 820, 2100],
    formantsEnd: [300, 650, 1800],
    breath: 0.12,
    vibrato: 6.6,
    wobble: 4,
    release: 0.3,
  });

  const steps = 8;
  const step = 0.072;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * steps * step));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 640;
  filter.Q.value = 3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  for (let i = 0; i < steps; i++) {
    g.gain.setValueAtTime(i % 2 === 0 ? 0.2 : 0.03, t0 + i * step);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + steps * step);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
  if (typeof src.stop === "function") src.stop(t0 + steps * step + 0.05);
}

// menu: a short low creak — a door hinge, not an announcement. Menu sounds
// fire on every tile/button, so this must be brief and never mask a game sound.
function playMenu(ctx) {
  noiseLayer(ctx, {
    dur: 0.38,
    gain: 0.26,
    freq: 880,
    endFreq: 260,
    q: 6,
    attack: 0.02,
  });
  zombieVoice(ctx, {
    dur: 0.4,
    gain: 0.3,
    pitch: [
      [0, 108],
      [0.7, 78],
      [1, 60],
    ],
    formants: [340, 760, 2150],
    formantsEnd: [280, 620, 1850],
    breath: 0.08,
    vibrato: 7.2,
    wobble: 3,
    attack: 0.02,
    release: 0.16,
  });
}

const PLAYERS = {
  move: playMove,
  win: playWin,
  draw: playDraw,
  menu: playMenu,
};

// Resolve a lazily-created AudioContext for the browser session.
let audioCtx = null;
function getContext() {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = audioCtx || new Ctx();
    return audioCtx;
  } catch {
    return null;
  }
}

// play(kind): kind ∈ move|win|draw|menu. Tests may pass an explicit fake
// AudioContext (ctx) and storage; otherwise a browser AudioContext is created
// lazily. Silently no-ops when muted or when no audio is available. Never throws.
export function play(kind, ctx = null, storage = defaultStorage()) {
  if (!SOUND_KINDS.includes(kind)) return;
  if (isMuted(storage)) return; // muted: no sound
  const ac = ctx || getContext();
  if (!ac) return; // no AudioContext (Node/tests): safe no-op
  try {
    PLAYERS[kind](ac);
  } catch {
    // audio synthesis failed (e.g. context suspended): stay silent
  }
}
