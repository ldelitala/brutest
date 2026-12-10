// src/sound.js
// Zombie sound engine: synthesized Web Audio for move/win/draw/menu, plus a
// persistent mute flag stored in localStorage (key "brutest-muted").
// Pure and Node-safe: play() is a no-op when there is no AudioContext, and all
// storage access is guarded so the module runs in Node tests without a browser.

export const MUTE_KEY = "brutest-muted";
export const SOUND_KINDS = ["move", "win", "draw", "menu"];

// Resolve a storage that silently no-ops when localStorage is unavailable
// (Node/tests or blocked browser storage). Returns null when there is no
// usable storage. The window.localStorage getter itself can throw when the
// browser blocks storage, so it is guarded here too.
function defaultStorage() {
  // Only touch localStorage in a browser; Node/tests pass their own storage.
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    // blocked/disabled storage: fall back to session-only mute
    return null;
  }
}

// Session-level mute override. setMuted() always records it so mute applies
// for the rest of the session even when persistence fails or storage is
// unavailable. null means "no session override yet" (trust stored value).
let sessionMuted = null;

// Test helper: drop any session override so a fresh module state is read.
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
  // A session override (set this visit) wins over the stored value so mute
  // still applies when storage is missing or a write failed.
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

// move: wet squelch — a short damp noise blurt plus a low blip.
function playMove(ctx) {
  noise(ctx, { dur: 0.18, gain: 0.22, freq: 700, type: "bandpass" });
  tone(ctx, { type: "sine", startFreq: 160, endFreq: 90, dur: 0.16, gain: 0.16 });
}

// win: spooky sting — detuned saws with a downward glissando.
function playWin(ctx) {
  const t0 = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
  g.connect(ctx.destination);
  for (const detune of [-8, 8]) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(130, t0 + 0.85);
    osc.detune.value = detune;
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + 0.95);
  }
}

// draw: flat buzz — a dull low square drone.
function playDraw(ctx) {
  tone(ctx, { type: "square", startFreq: 120, endFreq: 95, dur: 0.5, gain: 0.1 });
  tone(ctx, { type: "sawtooth", startFreq: 60, endFreq: 50, dur: 0.5, gain: 0.05 });
}

// menu: creak/growl — a slow low-frequency sweep.
function playMenu(ctx) {
  tone(ctx, { type: "sawtooth", startFreq: 70, endFreq: 35, dur: 0.35, gain: 0.12 });
  noise(ctx, { dur: 0.3, gain: 0.08, freq: 300, type: "lowpass" });
}

export function play(kind, ctx = null, storage = defaultStorage()) {
  if (!SOUND_KINDS.includes(kind)) return;
  if (isMuted(storage)) return; // muted: no sound
  if (!ctx) return; // no AudioContext (Node/tests): safe no-op
  switch (kind) {
    case "move":
      playMove(ctx);
      break;
    case "win":
      playWin(ctx);
      break;
    case "draw":
      playDraw(ctx);
      break;
    case "menu":
      playMenu(ctx);
      break;
  }
}
