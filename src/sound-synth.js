// src/sound-synth.js
// Low-level Web Audio synthesis, bus compression/soft-clipping, stereo panning,
// shared noise buffer caching, and autoplay unlock. Kept separate from the
// cue catalog in src/sound.js so synthesis stays modular and Node-safe.

export const NEUTRAL_SHAPE = Object.freeze({
  pitch: 1,
  formants: 1,
  breath: 1,
  jitter: 0.05,
  rasp: 0,
});

// Minimum fades every voice/layer gets. An instant start reads as a click, and
// a hard stop reads as a cut; even the shortest arcade blip should breathe.
const MIN_ATTACK = 0.025;
const MIN_RELEASE = 0.18;
const NOISE_CACHE_SECS = 4.5;

const ctxByWin = new WeakMap();
const unlockedWins = new WeakSet();
const busByCtx = new WeakMap();
const noiseByCtx = new WeakMap();

export function ensureUnlocked(ctx) {
  if (!ctx) return;
  try {
    if (
      (ctx.state === "suspended" || ctx.state === "interrupted") &&
      typeof ctx.resume === "function"
    ) {
      const p = ctx.resume();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  } catch {
    // ignore resume failures in restricted environments
  }
}

function installUnlock(win) {
  if (!win || unlockedWins.has(win) || typeof win.addEventListener !== "function") return;
  unlockedWins.add(win);
  const unlock = () => {
    const ctx = getContext(win);
    if (ctx) ensureUnlocked(ctx);
  };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) {
    try {
      win.addEventListener(ev, unlock, { once: true, capture: true, passive: true });
    } catch {
      // minimal test doubles may reject options objects
    }
  }
}

export function getContext(win = typeof window !== "undefined" ? window : null) {
  if (!win) return null;
  try {
    const Ctx = win.AudioContext || win.webkitAudioContext;
    if (!Ctx) return null;
    installUnlock(win);
    let ctx = ctxByWin.get(win);
    if (!ctx) {
      ctx = new Ctx();
      ctxByWin.set(win, ctx);
    }
    ensureUnlocked(ctx);
    return ctx;
  } catch {
    return null;
  }
}

function makeSoftClipCurve() {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * 1.15);
  }
  return curve;
}

// Per-AudioContext master bus: routes overlapping browser voices through soft
// saturation and a dynamics limiter so polyphonic triggers never digitally clip.
// Minimal test doubles without createDynamicsCompressor bypass straight to
// ctx.destination so envelope tests inspect exact node values.
export function getBus(ctx) {
  if (busByCtx.has(ctx)) return busByCtx.get(ctx);
  if (typeof ctx.createDynamicsCompressor !== "function") {
    busByCtx.set(ctx, ctx.destination);
    return ctx.destination;
  }
  const master = ctx.createGain();
  master.gain.value = 0.88;
  const comp = ctx.createDynamicsCompressor();
  if (comp.threshold) comp.threshold.value = -14;
  if (comp.knee) comp.knee.value = 16;
  if (comp.ratio) comp.ratio.value = 5;
  if (comp.attack) comp.attack.value = 0.004;
  if (comp.release) comp.release.value = 0.16;

  if (typeof ctx.createWaveShaper === "function") {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve();
    shaper.oversample = "2x";
    master.connect(shaper).connect(comp).connect(ctx.destination);
  } else {
    master.connect(comp).connect(ctx.destination);
  }
  busByCtx.set(ctx, master);
  return master;
}

export function routeOut(ctx, node, pan = 0) {
  const bus = getBus(ctx);
  if (
    typeof pan === "number" &&
    Math.abs(pan) > 0.01 &&
    typeof ctx.createStereoPanner === "function"
  ) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.75, Math.min(0.75, pan));
    node.connect(panner).connect(bus);
    return;
  }
  node.connect(bus);
}

// Shared per-context noise buffer avoids allocating hundreds of thousands of
// random samples on repeated clicks/hovers while keeping every burst varied.
export function getNoiseBuffer(ctx, dur) {
  const sr = ctx.sampleRate || 44100;
  if (dur > NOISE_CACHE_SECS - 0.1) {
    const len = Math.max(1, Math.floor(sr * dur));
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return { buffer, offset: 0 };
  }
  let buffer = noiseByCtx.get(ctx);
  if (!buffer) {
    const len = Math.max(1, Math.floor(sr * NOISE_CACHE_SECS));
    buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseByCtx.set(ctx, buffer);
  }
  const maxOffset = Math.max(0, NOISE_CACHE_SECS - dur - 0.05);
  const offset = Math.random() * maxOffset;
  return { buffer, offset };
}

// Shape one gain node: near-silent -> swell to peak -> hold -> long fade to
// near-silent. Exponential ramps sound natural for decay, but cannot touch 0,
// so the floor is 0.0001.
export function fadeGain(param, t0, dur, peak, { attack = 0.04, release = 0.2 } = {}) {
  const safeDur = Math.max(dur, MIN_ATTACK + MIN_RELEASE + 0.005);
  const a = Math.min(Math.max(attack, MIN_ATTACK), safeDur * 0.48);
  const r = Math.min(Math.max(release, MIN_RELEASE), safeDur - a);
  const safePeak = Math.max(0.0002, peak);
  param.setValueAtTime(0.0001, t0);
  param.exponentialRampToValueAtTime(safePeak, t0 + a);
  param.setValueAtTime(safePeak, t0 + Math.max(a, safeDur - r));
  param.exponentialRampToValueAtTime(0.0001, t0 + safeDur);
}

// Filtered white noise layer with optional sweep and click-free amplitude rasp.
export function noiseLayer(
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
    pan = 0,
  },
  s = NEUTRAL_SHAPE,
) {
  const pf = s.pitch * (1 + (Math.random() * 2 - 1) * s.jitter);
  const { buffer, offset } = getNoiseBuffer(ctx, dur);

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  const startHz = Math.max(25, freq * pf);
  filter.frequency.value = startHz;
  filter.Q.value = q;

  const g = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  fadeGain(g.gain, t0, dur, gain, { attack, release });

  if (endFreq !== null) {
    filter.frequency.setValueAtTime(startHz, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq * pf), t0 + dur);
  }

  // Positive-biased tremolo gain keeps the fadeGain envelope strictly positive
  // so low-rate door creaks never dip below zero and click during fades.
  if (rasp > 0) {
    const tremolo = ctx.createGain();
    const depthAmt = Math.min(0.45, rasp * 0.5);
    tremolo.gain.value = 1 - depthAmt;

    const lfo = ctx.createOscillator();
    lfo.type = "triangle";
    lfo.frequency.value = raspRate;
    const depth = ctx.createGain();
    depth.gain.value = depthAmt;
    lfo.connect(depth).connect(tremolo.gain);

    src.connect(filter).connect(g).connect(tremolo);
    routeOut(ctx, tremolo, pan);

    lfo.start(t0);
    if (typeof lfo.stop === "function") lfo.stop(t0 + dur + 0.05);
  } else {
    src.connect(filter).connect(g);
    routeOut(ctx, g, pan);
  }

  src.start(t0, offset);
  if (typeof src.stop === "function") src.stop(t0 + dur + 0.05);
  return t0 + dur;
}

// Formant-filtered zombie voice: sawtooth glottal source -> three parallel
// bandpass formants -> vibrato LFO -> highpass breath layer -> optional echo.
export function zombieVoice(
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
    pan = 0,
  },
  s = NEUTRAL_SHAPE,
) {
  const t0 = ctx.currentTime + delay;
  const jit = () => 1 + (Math.random() * 2 - 1) * s.jitter;

  const master = ctx.createGain();
  fadeGain(master.gain, t0, dur, gain, { attack, release });

  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 3000;
  soften.Q.value = 0.7;
  master.connect(soften);
  routeOut(ctx, soften, pan);

  const glottal = ctx.createOscillator();
  glottal.type = "sawtooth";
  glottal.frequency.setValueAtTime(pitch[0][1] * s.pitch * jit(), t0);
  for (let i = 1; i < pitch.length; i++) {
    glottal.frequency.exponentialRampToValueAtTime(
      Math.max(20, pitch[i][1] * s.pitch * jit()),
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
        Math.max(40, formantsEnd[i] * s.formants * jit()),
        t0 + dur * 0.9,
      );
    }
    const weight = ctx.createGain();
    weight.gain.value = weights[i] ?? 0.3;
    glottal.connect(formant).connect(weight).connect(master);
  });

  glottal.start(t0);
  glottal.stop(t0 + dur + 0.02);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = vibrato;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = wobble;
  lfo.connect(lfoDepth).connect(glottal.frequency);
  lfo.start(t0);
  lfo.stop(t0 + dur + 0.02);

  if (breath > 0) {
    noiseLayer(
      ctx,
      {
        dur: Math.min(dur, 0.55),
        gain: breath * s.breath,
        freq: 900,
        type: "highpass",
        delay,
        attack: 0.08,
        pan,
      },
      s,
    );
  }

  if (echo > 0) {
    zombieVoice(
      ctx,
      {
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
        pan: -pan * 0.5,
      },
      s,
    );
  }

  return t0 + dur;
}

// Filtered pitched tone/synth voice for arcade stings, coins, bounces, & clicks.
export function toneLayer(
  ctx,
  {
    delay = 0,
    dur,
    gain,
    pitch,
    type = "triangle",
    filterType = "lowpass",
    filterFreq = 1600,
    filterEndFreq = null,
    filterQ = 1.2,
    attack = 0.025,
    release = 0.18,
    pan = 0,
    jitter = true,
  },
  s = NEUTRAL_SHAPE,
) {
  const t0 = ctx.currentTime + delay;
  const jit = jitter ? 1 + (Math.random() * 2 - 1) * (s.jitter * 0.6) : 1;
  const points = Array.isArray(pitch) ? pitch : [[0, pitch]];

  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, points[0][1] * jit), t0);
  for (let i = 1; i < points.length; i++) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, points[i][1] * jit),
      t0 + points[i][0] * dur,
    );
  }

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = Math.max(30, filterFreq);
  filter.Q.value = filterQ;
  if (filterEndFreq !== null) {
    filter.frequency.setValueAtTime(Math.max(30, filterFreq), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, filterEndFreq), t0 + dur);
  }

  const g = ctx.createGain();
  fadeGain(g.gain, t0, dur, gain, { attack, release });

  osc.connect(filter).connect(g);
  routeOut(ctx, g, pan);

  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  return t0 + dur;
}
