// BRUTEST zombie sound engine.
// Web Audio synthesized sounds (no assets) + persistent mute in localStorage.
// Pure/Node-testable: play() no-ops without an AudioContext, and storage is
// injectable via setStore() so tests run headless.

export const MUTE_KEY = "brutest-muted";

let store = null; // localStorage-like store (null => no persistence)
let muted = false;
let ctx = null; // lazily created AudioContext

export function setStore(s) {
  store = s || null;
  muted = readMuted(store);
  return muted;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = Boolean(value);
  if (store) {
    try {
      store.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // storage unavailable; mute still applies in-memory
    }
  }
  return muted;
}

function readMuted(storeImpl) {
  if (!storeImpl) return false;
  try {
    const v = storeImpl.getItem(MUTE_KEY);
    return v === "1";
  } catch {
    return false;
  }
}

function getCtx() {
  if (ctx) return ctx;
  const AC =
    (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) ||
    (typeof AudioContext !== "undefined" ? AudioContext : null);
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

function tone(c, { type, freq, freqEnd, gain, when = 0, dur }) {
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(c, { when = 0, dur, gain, freq }) {
  const t0 = c.currentTime + when;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, len, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(c.destination);
  src.start(t0);
}

// kind ∈ move | win | draw | menu
export function play(kind) {
  if (muted) return;
  const c = getCtx();
  if (!c) return; // no Web Audio available (Node/headless tests)

  switch (kind) {
    case "move":
      // wet squelch: filtered noise + sagging low tone
      noiseBurst(c, { dur: 0.12, gain: 0.25, freq: 700 });
      tone(c, { type: "sawtooth", freq: 260, freqEnd: 120, gain: 0.12, dur: 0.14 });
      break;
    case "win":
      // spooky sting: detuned saws + downward gliss
      tone(c, { type: "sawtooth", freq: 880, freqEnd: 220, gain: 0.16, dur: 0.5 });
      tone(c, { type: "sawtooth", freq: 881, freqEnd: 221, gain: 0.1, dur: 0.5 });
      tone(c, { type: "sawtooth", freq: 660, freqEnd: 165, gain: 0.08, when: 0.05, dur: 0.5 });
      break;
    case "draw":
      // flat buzz: static detuned triangle + square
      tone(c, { type: "triangle", freq: 150, gain: 0.15, dur: 0.3 });
      tone(c, { type: "square", freq: 149, gain: 0.08, dur: 0.3 });
      break;
    case "menu":
      // creak/growl: sagging sub saws
      tone(c, { type: "sawtooth", freq: 90, freqEnd: 40, gain: 0.18, dur: 0.35 });
      tone(c, { type: "triangle", freq: 55, freqEnd: 30, gain: 0.14, when: 0.02, dur: 0.4 });
      break;
  }
}
