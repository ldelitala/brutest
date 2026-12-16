// src/sound.js
// Zombie sound engine: synthesized Web Audio for move|win|draw|loss|menu|
// enter|nav, per-game voice characters, per-play pitch jitter, and a
// persistent mute flag stored in localStorage (key "brutest-muted").
//
// Sounds are built from a formant-filtered voice: a sawtooth "glottal" buzz
// runs through three bandpass formants (the throat/mouth resonances that make
// a vowel read as a voice), with a slow wobble and a breath-noise layer. That
// gives a real groan/moan texture instead of a flat oscillator beep.
//
// Every layer swells in and fades out through a shared envelope helper: short
// fades make sounds feel slammed on; long fades make them breathe and die away.
// "enter" is the slow, layered creak of opening a door into the arcade, and
// "nav" is the soft, unvoiced air shift used when moving between pages.
//
// Node-safe: play() no-ops when there is no AudioContext, and all storage
// access is guarded so the module runs in Node tests without a browser.

export const MUTE_KEY = "brutest-muted";
export const SOUND_KINDS = ["move", "win", "draw", "loss", "menu", "enter", "nav"];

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

// ---- Voice characters (T-102) ----
// Every sound jitters its pitch/formants slightly per play, so a long session
// never marches on one fixed note. In-game sounds (move|win|draw|loss) also
// take a per-game "pack" that reshapes the voice: ttt sounds wiry and high,
// cf4 heavy and low, oth smooth and dark, zom carries a grave rasp, serp
// slithers with a wider wobble. UI sounds (menu|enter|nav) stay neutral.
const NEUTRAL = Object.freeze({ pitch: 1, formants: 1, breath: 1, jitter: 0.05, rasp: 0 });

const GAME_PACKS = {
  ttt: { pitch: 1.16, formants: 1.2, breath: 0.8, jitter: 0.06, rasp: 0 },
  cf4: { pitch: 0.84, formants: 0.85, breath: 1.1, jitter: 0.04, rasp: 0 },
  oth: { pitch: 1.0, formants: 1.05, breath: 1.2, jitter: 0.05, rasp: 0 },
  zom: { pitch: 0.92, formants: 1.0, breath: 1.3, jitter: 0.05, rasp: 0.18 },
  serp: { pitch: 1.06, formants: 1.5, breath: 1.0, jitter: 0.09, rasp: 0 },
};

function resolveShape(game) {
  return GAME_PACKS[game] ?? NEUTRAL;
}

// ---- Web Audio synthesis helpers (browser only) ----

// Minimum fades every voice/layer gets. An instant start reads as a click, and
// a hard stop reads as a cut; even the shortest arcade blip should breathe.
const MIN_ATTACK = 0.025;
const MIN_RELEASE = 0.18;

// Shape one gain node: near-silent -> swell to peak -> hold -> long fade to
// near-silent. Exponential ramps sound natural for decay, but cannot touch 0,
// so the floor is 0.0001. For very short sounds the hold collapses and the
// fade takes whatever time remains after the attack.
function fadeGain(param, t0, dur, peak, { attack = 0.04, release = 0.2 } = {}) {
  const a = Math.min(Math.max(attack, MIN_ATTACK), dur * 0.5);
  const r = Math.min(Math.max(release, MIN_RELEASE), dur - a);
  param.setValueAtTime(0.0001, t0);
  param.exponentialRampToValueAtTime(peak, t0 + a);
  param.setValueAtTime(peak, t0 + Math.max(a, dur - r));
  param.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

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
    attack = 0.04,
    release = 0.2,
    rasp = 0,
    raspRate = 7,
  },
  s = NEUTRAL,
) {
  // Noise sweeps follow the pack's register, with the per-play jitter.
  const pf = s.pitch * (1 + (Math.random() * 2 - 1) * s.jitter);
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
  filter.frequency.value = freq * pf;
  filter.Q.value = q;

  const g = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  fadeGain(g.gain, t0, dur, gain, { attack, release });

  if (endFreq !== null) {
    filter.frequency.setValueAtTime(freq * pf, t0);
    filter.frequency.exponentialRampToValueAtTime(endFreq * pf, t0 + dur);
  }

  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
  if (typeof src.stop === "function") src.stop(t0 + dur + 0.05);

  // Optional amplitude rasp: a low-rate triangle LFO wobbles the noise layer's
  // gain, turning a smooth wind sweep into a stick-slip door creak.
  if (rasp > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = "triangle";
    lfo.frequency.value = raspRate;
    const depth = ctx.createGain();
    depth.gain.value = gain * rasp;
    lfo.connect(depth).connect(g.gain);
    lfo.start(t0);
    if (typeof lfo.stop === "function") lfo.stop(t0 + dur + 0.05);
  }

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
  s = NEUTRAL,
) {
  const t0 = ctx.currentTime + delay;
  // The pack sets the register; jitter gives every play its own slight detune.
  const jit = () => 1 + (Math.random() * 2 - 1) * s.jitter;

  const master = ctx.createGain();
  fadeGain(master.gain, t0, dur, gain, { attack, release });

  // Soften the top end so the saw's harmonics do not sound like a buzzer.
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 3000;
  soften.Q.value = 0.7;
  master.connect(soften).connect(ctx.destination);

  const glottal = ctx.createOscillator();
  glottal.type = "sawtooth";
  glottal.frequency.setValueAtTime(pitch[0][1] * s.pitch * jit(), t0);
  for (let i = 1; i < pitch.length; i++) {
    glottal.frequency.exponentialRampToValueAtTime(
      pitch[i][1] * s.pitch * jit(),
      t0 + pitch[i][0] * dur,
    );
  }

  const weights = [1.8, 1.1, 0.65];
  formants.forEach((freq, i) => {
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    const f = freq * s.formants * jit();
    formant.frequency.value = f;
    formant.Q.value = i === 0 ? 5.5 : 8;
    if (formantsEnd) {
      formant.frequency.setValueAtTime(f, t0);
      formant.frequency.exponentialRampToValueAtTime(
        formantsEnd[i] * s.formants * jit(),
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
      gain: breath * s.breath,
      freq: 900,
      type: "highpass",
      delay,
      attack: 0.08,
    }, s);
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
    }, s);
  }

  return t0 + dur;
}

// move: wet squelch — a short damp noise burst plus a clipped little grunt.
// Quick and quiet enough to fire on every move, but still swells in and tails
// off instead of clicking on and off.
function playMove(ctx, s = NEUTRAL) {
  noiseLayer(ctx, {
    dur: 0.24,
    gain: 0.34,
    freq: 1500,
    endFreq: 320,
    q: 1.6,
    attack: 0.03,
    release: 0.18,
    rasp: s.rasp,
  }, s);
  zombieVoice(ctx, {
    dur: 0.28,
    gain: 0.3,
    pitch: [
      [0, 145],
      [0.6, 92],
      [1, 72],
    ],
    formants: [480, 850, 2200],
    breath: 0.1,
    wobble: 5,
    attack: 0.03,
    release: 0.18,
  }, s);
}

// win: a long, rising-then-falling groan. The formants slide from an "oo" into
// an open "aah" and back, which is what makes it read as a voice, not a sting.
function playWin(ctx, s = NEUTRAL) {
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
    attack: 0.06,
    release: 0.4,
    echo: 0.14,
  }, s);
}

// loss: the counterparty's win lands on the human — a deep death wail. The
// voice starts mid-throat and slides down past the bottom into a slow, breathy
// collapse, over a low settling rumble. Bigger and lower than the draw rattle,
// and clearly a fall, not a rattle.
function playLoss(ctx, s = NEUTRAL) {
  zombieVoice(ctx, {
    dur: 1.25,
    gain: 0.5,
    pitch: [
      [0, 78],
      [0.4, 52],
      [1, 30],
    ],
    formants: [300, 700, 1900],
    formantsEnd: [240, 560, 1500],
    breath: 0.14,
    vibrato: 4.4,
    wobble: 4.5,
    attack: 0.07,
    release: 0.5,
    echo: 0.12,
  }, s);
  noiseLayer(ctx, {
    delay: 0.15,
    dur: 1.05,
    gain: 0.16,
    freq: 220,
    endFreq: 90,
    q: 0.8,
    type: "lowpass",
    attack: 0.12,
    release: 0.5,
  }, s);
}

// draw: a dying rattle — a low groan under a gated noise rattle that slows as
// the breath runs out.
function playDraw(ctx, s = NEUTRAL) {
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
    attack: 0.05,
    release: 0.32,
  }, s);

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
  filter.frequency.value = 640 * s.pitch;
  filter.Q.value = 3;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  for (let i = 0; i < steps; i++) {
    g.gain.setValueAtTime(i % 2 === 0 ? 0.2 : 0.03, t0 + i * step);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + steps * step);
  // Wrap the rattle in a swell/fade so even the gated pulses start and stop
  // gently instead of snapping in with the first gate.
  const rattleMaster = ctx.createGain();
  fadeGain(rattleMaster.gain, t0, steps * step, 0.45, {
    attack: 0.05,
    release: 0.22,
  });
  src.connect(filter).connect(g).connect(rattleMaster).connect(ctx.destination);
  src.start(t0);
  if (typeof src.stop === "function") src.stop(t0 + steps * step + 0.05);
}

// enter: opening a game is entering a place. A slow, swollen door creak made
// from three long bandpassed noise sweeps, a low room rumble and a distant
// moan underneath. Much longer and softer than the control-click menu blip.
function playEnter(ctx) {
  noiseLayer(ctx, {
    dur: 3.4,
    gain: 0.34,
    freq: 160,
    endFreq: 420,
    q: 8,
    attack: 0.65,
    release: 1.1,
    rasp: 0.3,
    raspRate: 6.4,
  });
  noiseLayer(ctx, {
    delay: 0.7,
    dur: 2.4,
    gain: 0.18,
    freq: 520,
    endFreq: 210,
    q: 11,
    attack: 0.45,
    release: 0.9,
    rasp: 0.35,
    raspRate: 8.1,
  });
  noiseLayer(ctx, {
    delay: 1.6,
    dur: 1.6,
    gain: 0.13,
    freq: 240,
    endFreq: 560,
    q: 9,
    attack: 0.35,
    release: 0.7,
    rasp: 0.3,
    raspRate: 5.3,
  });
  noiseLayer(ctx, {
    delay: 0.05,
    dur: 3.5,
    gain: 0.16,
    freq: 110,
    q: 0.7,
    type: "lowpass",
    attack: 0.8,
    release: 1.2,
  });
  zombieVoice(ctx, {
    delay: 1.0,
    dur: 2.2,
    gain: 0.14,
    pitch: [
      [0, 54],
      [0.65, 44],
      [1, 36],
    ],
    formants: [300, 680, 1950],
    formantsEnd: [360, 740, 2050],
    breath: 0.05,
    vibrato: 4.1,
    wobble: 2.2,
    attack: 0.8,
    release: 1,
    echo: 0.06,
  });
}

// menu: a short low creak — a door hinge, not an announcement. Menu sounds
// fire on every button, so this must be brief and never mask a game sound, yet
// it still swells in and tails off rather than clicking.
function playMenu(ctx) {
  noiseLayer(ctx, {
    dur: 0.42,
    gain: 0.26,
    freq: 880,
    endFreq: 260,
    q: 6,
    attack: 0.04,
    release: 0.2,
  });
  zombieVoice(ctx, {
    dur: 0.5,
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
    attack: 0.04,
    release: 0.24,
  });
}

// nav: the sound of moving between pages, not pressing a control. Two soft
// low-passed air layers swell and sink, with no voice, vibrato or rasp, so Home
// and History transitions read as a quiet room shift instead of a creak.
function playNav(ctx) {
  noiseLayer(ctx, {
    dur: 1.0,
    gain: 0.3,
    freq: 320,
    endFreq: 120,
    q: 0.8,
    type: "lowpass",
    attack: 0.3,
    release: 0.55,
  });
  noiseLayer(ctx, {
    delay: 0.12,
    dur: 0.7,
    gain: 0.12,
    freq: 900,
    endFreq: 380,
    q: 1.4,
    attack: 0.22,
    release: 0.4,
  });
}

const PLAYERS = {
  move: playMove,
  win: playWin,
  draw: playDraw,
  loss: playLoss,
  menu: playMenu,
  enter: playEnter,
  nav: playNav,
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

// play(kind): kind ∈ move|win|draw|loss|menu|enter|nav. game (optional) picks
// a per-game voice character (ttt|cf4|oth|zom|serp). Tests may pass an explicit
// fake AudioContext (ctx) and storage; otherwise a browser AudioContext is
// created lazily. Silently no-ops when muted or when no audio is available.
// Never throws.
export function play(kind, ctx = null, storage = defaultStorage(), game = null) {
  if (!SOUND_KINDS.includes(kind)) return;
  if (isMuted(storage)) return; // muted: no sound
  const ac = ctx || getContext();
  if (!ac) return; // no AudioContext (Node/tests): safe no-op
  try {
    PLAYERS[kind](ac, resolveShape(game));
  } catch {
    // audio synthesis failed (e.g. context suspended): stay silent
  }
}

// gamePlay(kind, game): call-site handle for in-game sounds — same safety as
// play(), with the storage/ctx plumbing hidden. Unknown kinds/games no-op or
// fall back to the shared voice.
export function gamePlay(kind, game, storage = defaultStorage(), ctx = null) {
  return play(kind, ctx, storage, game);
}
