// src/sound.js
// Zombie sound engine: synthesized Web Audio for move|win|draw|menu, plus a
// persistent mute flag stored in localStorage (key "brutest-muted").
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
function tone(ctx, { type, startFreq, endFreq, dur, gain, delay = 0 }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, t0);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(ctx, { dur, gain, freq, delay = 0, type = "lowpass" }) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

// move: wet squelch — a loud damp noise blurt plus a low blip, so the move
// reads as a wet zombie squish you can actually hear.
function playMove(ctx) {
  noise(ctx, { dur: 0.2, gain: 0.55, freq: 700, type: "bandpass" });
  tone(ctx, { type: "sine", startFreq: 170, endFreq: 90, dur: 0.18, gain: 0.4 });
}

// win: spooky sting — detuned saws with a downward glissando plus a low
// zombie growl, loud enough to land as a victory.
function playWin(ctx) {
  const t0 = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.45, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
  g.connect(ctx.destination);
  for (const detune of [-8, 8]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(330, t0);
    osc.frequency.exponentialRampToValueAtTime(90, t0 + 0.7);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + 0.95);
  }
  tone(ctx, { type: "sine", startFreq: 110, endFreq: 45, dur: 0.7, gain: 0.5 });
}

// draw: flat buzz — a single low detuned saw, flat and unexciting.
function playDraw(ctx) {
  const t0 = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
  g.connect(ctx.destination);
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.detune.value = -12;
  osc.frequency.setValueAtTime(160, t0);
  osc.frequency.exponentialRampToValueAtTime(120, t0 + 0.4);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + 0.55);
}

// menu: creak/growl — a rising saw groan with a low pass filter sweep.
function playMenu(ctx) {
  const t0 = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
  g.connect(ctx.destination);
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(80, t0);
  osc.frequency.exponentialRampToValueAtTime(180, t0 + 0.3);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + 0.4);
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

// play(kind): kind ∈ move|win|draw|menu. Silently no-ops when muted or when no
// audio is available. Never throws.
export function play(kind) {
  if (!SOUND_KINDS.includes(kind)) return;
  if (isMuted()) return;
  const ctx = getContext();
  if (!ctx) return;
  try {
    PLAYERS[kind](ctx);
  } catch {
    // audio synthesis failed (e.g. context suspended): stay silent
  }
}
