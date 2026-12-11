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

// LFO helper: a low-rate sine that wobbles a target (e.g. an oscillator
// frequency) so sustained voices get a creaky/groany zombie wobble. Stops
// itself when its voice ends so it never leaves an orphan oscillator running.
function lfo(ctx, { freq, depth, target, dur = 0, delay = 0 }) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = depth;
  osc.connect(g).connect(target);
  const t0 = ctx.currentTime + delay;
  osc.start(t0);
  if (dur > 0) osc.stop(t0 + dur);
}

// move: wet squelch — a loud damp noise blurt plus a low blip, so the move
// reads as a wet zombie squish you can actually hear.
function playMove(ctx) {
  noise(ctx, { dur: 0.2, gain: 0.55, freq: 700, type: "bandpass" });
  tone(ctx, { type: "sine", startFreq: 170, endFreq: 90, dur: 0.18, gain: 0.4 });
}

// win: long, low zombie groan — a slow descending saw with a vibrato wobble,
// reads as an undead "aaaaaah", loud and long. Not a thin spooky sting.
// Envelope HOLDS loud for most of the duration, then releases at the end, so
// it reads as a long groan instead of fading out in the first half-second.
function playWin(ctx) {
  const t0 = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(0.55, t0 + 0.03);
  master.gain.setValueAtTime(0.55, t0 + 1.4); // hold loud ~1.4s
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55); // release tail
  master.connect(ctx.destination);

  const groan = ctx.createOscillator();
  groan.type = "sawtooth";
  groan.frequency.setValueAtTime(190, t0);
  groan.frequency.exponentialRampToValueAtTime(48, t0 + 1.4);
  groan.connect(master);
  groan.start(t0);
  groan.stop(t0 + 1.55);

  // detuned second voice for a thick, undead chorus.
  const thick = ctx.createOscillator();
  thick.type = "sawtooth";
  thick.frequency.setValueAtTime(178, t0);
  thick.frequency.exponentialRampToValueAtTime(44, t0 + 1.4);
  thick.connect(master);
  thick.start(t0);
  thick.stop(t0 + 1.55);

  // vibrato LFO gives the groan its zombie "aaaah" waver.
  lfo(ctx, { freq: 6, depth: 5, target: groan.frequency, dur: 1.55 });

  // low sub rumble anchors the groan.
  tone(ctx, { type: "sine", startFreq: 40, endFreq: 28, dur: 1.3, gain: 0.35, delay: 0.05 });
}

// draw: flat buzz — a loud dull low square drone, the zombie "dead air".
function playDraw(ctx) {
  tone(ctx, { type: "square", startFreq: 130, endFreq: 95, dur: 0.55, gain: 0.42 });
  tone(ctx, { type: "sawtooth", startFreq: 65, endFreq: 50, dur: 0.55, gain: 0.28 });
}

// menu: really long, really evident low creak/growl — a slow descending saw
// sweep with a detuned creak voice and a growl wobble, plus a wet rumble.
// Envelope HOLDS loud for most of the duration, then releases at the end.
function playMenu(ctx) {
  const t0 = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(0.55, t0 + 0.03);
  master.gain.setValueAtTime(0.55, t0 + 1.5); // hold loud ~1.5s
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.65); // release tail
  master.connect(ctx.destination);

  const main = ctx.createOscillator();
  main.type = "sawtooth";
  main.frequency.setValueAtTime(110, t0);
  main.frequency.exponentialRampToValueAtTime(28, t0 + 1.5);
  main.connect(master);
  main.start(t0);
  main.stop(t0 + 1.65);

  // detuned creak voice: a second sweep just off the main, for the creak.
  const creak = ctx.createOscillator();
  creak.type = "sawtooth";
  creak.frequency.setValueAtTime(104, t0);
  creak.frequency.exponentialRampToValueAtTime(26, t0 + 1.5);
  creak.connect(master);
  creak.start(t0);
  creak.stop(t0 + 1.65);

  // growl wobble LFO modulates the main sweep.
  lfo(ctx, { freq: 7, depth: 6, target: main.frequency, dur: 1.65 });

  noise(ctx, { dur: 1.3, gain: 0.3, freq: 240, type: "lowpass", delay: 0.05 });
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
