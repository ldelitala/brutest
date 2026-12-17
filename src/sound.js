// src/sound.js
// BRUTEST zombie-arcade sound engine: synthesized Web Audio across 18 cues
// (move|card|win|draw|loss|menu|enter|nav|select|capture|flag|rumble|bite|
// coin|hop|zap|pass|fanfare), per-game voice characters, per-play variation,
// spatial panning, and persistent mute state stored in localStorage
// ("brutest-muted").
//
// Node-safe: play()/gamePlay()/playCue() no-op when there is no AudioContext,
// and all storage access is guarded so tests run without a browser.

import {
  NEUTRAL_SHAPE,
  getContext,
  ensureUnlocked,
  getNoiseBuffer,
  fadeGain,
  routeOut,
  noiseLayer,
  zombieVoice,
  toneLayer,
} from "./sound-synth.js";

export const MUTE_KEY = "brutest-muted";
export const SOUND_KINDS = [
  "move",
  "card",
  "win",
  "draw",
  "loss",
  "menu",
  "enter",
  "nav",
  "select",
  "capture",
  "flag",
  "rumble",
  "bite",
  "coin",
  "hop",
  "zap",
  "pass",
  "fanfare",
];

function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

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
  sessionMuted = value;
  if (!storage) return value;
  try {
    if (value) storage.setItem(MUTE_KEY, "1");
    else storage.removeItem(MUTE_KEY);
  } catch {
    // persist failed; the session override already keeps mute applied
  }
  return value;
}

// ---- Voice characters ----
// Per-game packs reshape pitch, formants, breathiness, jitter, and rasp.
const GAME_PACKS = {
  ttt: { pitch: 1.16, formants: 1.2, breath: 0.8, jitter: 0.06, rasp: 0 },
  cf4: { pitch: 0.84, formants: 0.85, breath: 1.1, jitter: 0.04, rasp: 0 },
  oth: { pitch: 1.0, formants: 1.05, breath: 1.2, jitter: 0.05, rasp: 0 },
  zom: { pitch: 0.92, formants: 1.0, breath: 1.3, jitter: 0.05, rasp: 0.18 },
  serp: { pitch: 1.06, formants: 1.5, breath: 1.0, jitter: 0.09, rasp: 0 },
};

function resolveShape(game) {
  return GAME_PACKS[game] ?? NEUTRAL_SHAPE;
}

// ---- Cue synthesis ----

// move: core squelch + throat grunt (stays <= 0.3s when called plain), plus
// optional game-specific physical foley driven by meta (drop bounce, Othello
// flip cascade, Zombie Sweep radar flood, TTT infection tension).
function playMove(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  const vol = meta?.quiet ? 0.6 : 1;
  const isO = meta?.side === "O" || meta?.side === "blood";

  noiseLayer(
    ctx,
    {
      dur: 0.23,
      gain: 0.34 * vol,
      freq: isO ? 1250 : 1520,
      endFreq: isO ? 280 : 340,
      q: 1.6,
      attack: 0.03,
      release: 0.18,
      rasp: s.rasp,
      pan,
    },
    s,
  );
  zombieVoice(
    ctx,
    {
      dur: 0.28,
      gain: 0.3 * vol,
      pitch: [
        [0, isO ? 132 : 146],
        [0.6, 92],
        [1, 72],
      ],
      formants: [480, 850, 2200],
      breath: 0.1,
      wobble: 5,
      attack: 0.03,
      release: 0.18,
      pan,
    },
    s,
  );

  if (!meta) return;

  // Connect Four: gravity drop whistle + delayed skull landing bounce clack.
  if (typeof meta.dropRow === "number" && meta.dropRow >= 0) {
    const fallDelay = Math.min(0.42, 0.2 + meta.dropRow * 0.038);
    toneLayer(
      ctx,
      {
        dur: 0.22,
        gain: 0.13 * vol,
        pitch: [
          [0, 520],
          [1, 230],
        ],
        type: "sine",
        filterType: "lowpass",
        filterFreq: 900,
        pan,
      },
      s,
    );
    toneLayer(
      ctx,
      {
        delay: fallDelay,
        dur: 0.22,
        gain: 0.32 * vol,
        pitch: [
          [0, 295],
          [0.4, 175],
          [1, 115],
        ],
        type: "triangle",
        filterType: "bandpass",
        filterFreq: 520,
        filterQ: 3.6,
        pan,
      },
      s,
    );
    toneLayer(
      ctx,
      {
        delay: fallDelay + 0.085,
        dur: 0.21,
        gain: 0.15 * vol,
        pitch: [
          [0, 235],
          [1, 145],
        ],
        type: "triangle",
        filterType: "bandpass",
        filterFreq: 480,
        filterQ: 3.0,
        pan,
      },
      s,
    );
  }

  // Othello: cascading blaze flip ripples proportional to discs flipped.
  if (typeof meta.flips === "number" && meta.flips > 1) {
    const steps = Math.min(meta.flips, 7);
    for (let i = 0; i < steps; i++) {
      const d = 0.055 + i * 0.042;
      noiseLayer(
        ctx,
        {
          delay: d,
          dur: 0.21,
          gain: 0.14 * vol,
          freq: 740 + i * 165,
          endFreq: 1420 + i * 180,
          q: 3.4,
          attack: 0.025,
          release: 0.18,
          pan: pan * 0.8 + ((i % 2 === 0 ? -1 : 1) * 0.14),
        },
        s,
      );
      toneLayer(
        ctx,
        {
          delay: d,
          dur: 0.21,
          gain: 0.12 * vol,
          pitch: [
            [0, 360 + i * 52],
            [1, 240 + i * 34],
          ],
          type: "triangle",
          filterType: "bandpass",
          filterFreq: 860 + i * 90,
          filterQ: 2.2,
          pan,
        },
        s,
      );
    }
  }

  // Zombie City Sweep: sweeping safe-block cascade on flood open + danger ping.
  if (typeof meta.revealed === "number" && meta.revealed > 1) {
    const chimes = Math.min(4, Math.ceil(meta.revealed / 3));
    for (let i = 0; i < chimes; i++) {
      toneLayer(
        ctx,
        {
          delay: 0.04 + i * 0.045,
          dur: 0.22,
          gain: 0.15 * vol,
          pitch: [
            [0, 420 + i * 115],
            [1, 520 + i * 125],
          ],
          type: "sine",
          filterType: "bandpass",
          filterFreq: 950 + i * 140,
          filterQ: 2.0,
          pan: Math.max(-0.6, Math.min(0.6, pan + (i - 1.5) * 0.12)),
        },
        s,
      );
    }
  }
  if (typeof meta.danger === "number" && meta.danger > 0) {
    toneLayer(
      ctx,
      {
        delay: 0.02,
        dur: 0.23,
        gain: (0.09 + Math.min(meta.danger, 6) * 0.014) * vol,
        pitch: [
          [0, 310 + meta.danger * 62],
          [1, 280 + meta.danger * 54],
        ],
        type: "triangle",
        filterType: "bandpass",
        filterFreq: 760 + meta.danger * 85,
        filterQ: 2.8,
        pan,
      },
      s,
    );
  }

  // Tic-Tac-Toe: subtle creepy undertone as board infection rises.
  if (typeof meta.tension === "number" && meta.tension > 0.35) {
    toneLayer(
      ctx,
      {
        dur: 0.26,
        gain: 0.11 * meta.tension * vol,
        pitch: [
          [0, 112],
          [1, 88],
        ],
        type: "sawtooth",
        filterType: "lowpass",
        filterFreq: 320,
        pan,
      },
      s,
    );
  }
}

// card: single card flicked across the felt — a short bandpass noise snap
// with a faint tonal pluck underneath. Used by Spider Solitaire for deal,
// stock deals and moves; stays crisp and brief (< ~0.25s).
function playCard(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  const vol = meta?.quiet ? 0.6 : 1;

  noiseLayer(
    ctx,
    {
      dur: 0.16,
      gain: 0.3 * vol,
      freq: 2600,
      endFreq: 950,
      q: 2.4,
      attack: 0.025,
      release: 0.14,
      rasp: s.rasp,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.14,
      gain: 0.15 * vol,
      pitch: [
        [0, 540],
        [1, 330],
      ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 900,
      filterQ: 2,
      attack: 0.025,
      release: 0.12,
      pan,
    },
    s,
  );
}

// win: triumphant horror-arcade roar layered with a dark brass triad & splatter burst.
function playWin(ctx, s = NEUTRAL_SHAPE) {
  zombieVoice(
    ctx,
    {
      dur: 1.45,
      gain: 0.44,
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
    },
    s,
  );

  const root = 146.8 * Math.pow(s.pitch, 0.35);
  const triad = [
    [0, 0.44, 0.21, root, 1400, 0.24],
    [0.13, 0.5, 0.23, root * 1.5, 1800, 0.28],
    [0.26, 0.88, 0.27, root * 2, 2200, 0.44],
  ];
  for (const [delay, dur, gain, hz, filterFreq, release] of triad) {
    toneLayer(
      ctx,
      {
        delay,
        dur,
        gain,
        pitch: [
          [0, hz * 0.99],
          [1, hz],
        ],
        type: "sawtooth",
        filterType: "lowpass",
        filterFreq,
        attack: 0.04,
        release,
      },
      s,
    );
  }

  noiseLayer(
    ctx,
    {
      delay: 0.12,
      dur: 0.55,
      gain: 0.2,
      freq: 2400,
      endFreq: 520,
      q: 1.2,
      attack: 0.04,
      release: 0.34,
    },
    s,
  );
}

// loss: deep descending zombie death wail + cathedral doom toll + power sag.
function playLoss(ctx, s = NEUTRAL_SHAPE) {
  zombieVoice(
    ctx,
    {
      dur: 1.25,
      gain: 0.48,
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
    },
    s,
  );
  noiseLayer(
    ctx,
    {
      delay: 0.15,
      dur: 1.05,
      gain: 0.18,
      freq: 220,
      endFreq: 90,
      q: 0.8,
      type: "lowpass",
      attack: 0.12,
      release: 0.5,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      delay: 0.05,
      dur: 0.52,
      gain: 0.2,
      pitch: [
        [0, 156],
        [1, 110],
      ],
      type: "sawtooth",
      filterType: "lowpass",
      filterFreq: 880,
      attack: 0.05,
      release: 0.3,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      delay: 0.46,
      dur: 0.72,
      gain: 0.18,
      pitch: [
        [0, 110],
        [1, 55],
      ],
      type: "sawtooth",
      filterType: "lowpass",
      filterFreq: 620,
      attack: 0.05,
      release: 0.44,
    },
    s,
  );
}

// draw: dying rattle — low groan under a gated bone-rattle and ambivalent drone.
function playDraw(ctx, s = NEUTRAL_SHAPE) {
  zombieVoice(
    ctx,
    {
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
    },
    s,
  );

  toneLayer(
    ctx,
    {
      dur: 0.65,
      gain: 0.16,
      pitch: [
        [0, 196],
        [1, 185],
      ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 520,
      filterQ: 3,
      attack: 0.05,
      release: 0.35,
    },
    s,
  );

  const steps = 8;
  const step = 0.072;
  const dur = steps * step;
  const t0 = ctx.currentTime;
  const { buffer, offset } = getNoiseBuffer(ctx, dur);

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
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  const rattleMaster = ctx.createGain();
  fadeGain(rattleMaster.gain, t0, dur, 0.45, {
    attack: 0.05,
    release: 0.22,
  });
  src.connect(filter).connect(g).connect(rattleMaster);
  routeOut(ctx, rattleMaster, 0);
  src.start(t0, offset);
  if (typeof src.stop === "function") src.stop(t0 + dur + 0.05);
}

// enter: opening a game chamber — layered creaking iron door, latch snap, CRT
// tube warm-up bloom, low dungeon air, and a distant moan.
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
    pan: -0.18,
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
    pan: 0.22,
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
    pan: -0.1,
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
  toneLayer(ctx, {
    delay: 0.15,
    dur: 1.8,
    gain: 0.11,
    pitch: [
      [0, 128],
      [0.5, 196],
      [1, 180],
    ],
    type: "triangle",
    filterType: "lowpass",
    filterFreq: 420,
    attack: 0.5,
    release: 0.9,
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

// menu: crisp tactile bone-clack & arcade cabinet microswitch (brief <= 0.6s,
// never fatiguing, inflected up/down for toggles and heavier for resets).
function playMenu(ctx, _s = NEUTRAL_SHAPE, meta = null) {
  const isToggle = meta?.variant === "toggle";
  const isReset = meta?.variant === "reset";
  const pitch = isToggle
    ? meta.on
      ? [
          [0, 190],
          [1, 290],
        ]
      : [
          [0, 260],
          [1, 165],
        ]
    : isReset
      ? [
          [0, 220],
          [1, 105],
        ]
      : [
          [0, 240],
          [1, 150],
        ];

  noiseLayer(ctx, {
    dur: 0.22,
    gain: 0.34,
    freq: isReset ? 640 : 1280,
    endFreq: isReset ? 210 : 480,
    q: 3.8,
    attack: 0.025,
    release: 0.18,
  });
  toneLayer(ctx, {
    dur: 0.22,
    gain: 0.24,
    pitch,
    type: "triangle",
    filterType: "bandpass",
    filterFreq: isReset ? 420 : 660,
    filterQ: 2.2,
    attack: 0.025,
    release: 0.18,
  });
}

// nav: quiet unvoiced air shift between pages (zero oscillators).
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
    pan: -0.15,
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
    pan: 0.15,
  });
}

// select: crisp bone piece pick-up / deselection click (Serpents).
function playSelect(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const down = Boolean(meta?.deselect);
  const pan = meta?.pan ?? 0;
  noiseLayer(
    ctx,
    {
      dur: 0.22,
      gain: 0.26,
      freq: down ? 1100 : 920,
      endFreq: down ? 420 : 1650,
      q: 4.5,
      attack: 0.025,
      release: 0.18,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.23,
      gain: 0.32,
      pitch: down
        ? [
            [0, 410],
            [1, 250],
          ]
        : [
            [0, 420],
            [1, 610],
          ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 920,
      filterQ: 2.5,
      attack: 0.025,
      release: 0.18,
      pan,
    },
    s,
  );
}

// capture: vicious fang snap & bone crunch when capturing an enemy piece.
function playCapture(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  const vol = meta?.quiet ? 0.65 : 1;
  noiseLayer(
    ctx,
    {
      dur: 0.28,
      gain: 0.44 * vol,
      freq: 2400,
      endFreq: 380,
      q: 2.1,
      attack: 0.025,
      release: 0.2,
      rasp: 0.22,
      raspRate: 18,
      pan,
    },
    s,
  );
  zombieVoice(
    ctx,
    {
      dur: 0.34,
      gain: 0.46 * vol,
      pitch: [
        [0, 210],
        [0.35, 130],
        [1, 64],
      ],
      formants: [620, 1280, 2600],
      formantsEnd: [380, 820, 1900],
      breath: 0.14,
      vibrato: 8.5,
      wobble: 6,
      attack: 0.025,
      release: 0.22,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.26,
      gain: 0.26 * vol,
      pitch: [
        [0, 135],
        [1, 48],
      ],
      type: "sine",
      filterType: "lowpass",
      filterFreq: 320,
      attack: 0.025,
      release: 0.19,
      pan,
    },
    s,
  );
}

// flag: quarantine pennant stake + radio beacon ping (or unlatch when released).
function playFlag(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const flagged = meta?.flagged !== false;
  const pan = meta?.pan ?? 0;
  const vol = meta?.quiet ? 0.65 : 1;
  noiseLayer(
    ctx,
    {
      dur: 0.23,
      gain: 0.28 * vol,
      freq: flagged ? 780 : 520,
      endFreq: 210,
      q: 2.4,
      attack: 0.025,
      release: 0.18,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.26,
      gain: 0.36 * vol,
      pitch: flagged
        ? [
            [0, 440],
            [0.45, 660],
            [1, 740],
          ]
        : [
            [0, 620],
            [0.5, 440],
            [1, 340],
          ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 860,
      filterQ: 2.0,
      attack: 0.025,
      release: 0.19,
      pan,
    },
    s,
  );
}

// rumble: Zombie City Sweep infection spread tremor + creeping rot hiss.
function playRumble(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  const crit = meta?.critical ? 1.15 : 1;
  const baseDelay = typeof meta?.delay === "number" ? meta.delay : 0;
  noiseLayer(
    ctx,
    {
      delay: baseDelay,
      dur: 0.72,
      gain: Math.min(0.55, 0.44 * crit),
      freq: 240,
      endFreq: 75,
      q: 1.4,
      type: "lowpass",
      attack: 0.06,
      release: 0.42,
      rasp: 0.38,
      raspRate: 13,
      pan,
    },
    s,
  );
  noiseLayer(
    ctx,
    {
      delay: baseDelay + 0.08,
      dur: 0.56,
      gain: 0.18,
      freq: 1400,
      endFreq: 2500,
      q: 3.5,
      type: "bandpass",
      attack: 0.1,
      release: 0.34,
      pan: -pan * 0.5,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      delay: baseDelay,
      dur: 0.68,
      gain: 0.32,
      pitch: [
        [0, 62],
        [0.5, 46],
        [1, 34],
      ],
      type: "sawtooth",
      filterType: "lowpass",
      filterFreq: 260,
      attack: 0.06,
      release: 0.38,
      pan,
    },
    s,
  );
}

// bite: sudden zombie ambush lunge & jaw snap when uncovering a zombie.
function playBite(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  noiseLayer(
    ctx,
    {
      dur: 0.32,
      gain: 0.46,
      freq: 2800,
      endFreq: 420,
      q: 1.8,
      attack: 0.025,
      release: 0.22,
      rasp: 0.3,
      raspRate: 22,
      pan,
    },
    s,
  );
  zombieVoice(
    ctx,
    {
      dur: 0.38,
      gain: 0.48,
      pitch: [
        [0, 105],
        [0.22, 235],
        [1, 72],
      ],
      formants: [540, 1180, 2450],
      formantsEnd: [360, 780, 1750],
      breath: 0.18,
      vibrato: 11,
      wobble: 9,
      attack: 0.025,
      release: 0.24,
      pan,
    },
    s,
  );
}

// coin: two-phase bone-brass coin flip (spin flutter toss + metallic chime land).
function playCoin(ctx, s = NEUTRAL_SHAPE, meta = null) {
  if (meta?.phase === "land") {
    const base = meta.winner === "O" ? 660 : 880;
    noiseLayer(
      ctx,
      {
        dur: 0.22,
        gain: 0.22,
        freq: 2100,
        endFreq: 720,
        q: 3,
        attack: 0.025,
        release: 0.18,
      },
      s,
    );
    toneLayer(
      ctx,
      {
        dur: 0.42,
        gain: 0.38,
        pitch: [
          [0, base],
          [1, base * 0.99],
        ],
        type: "triangle",
        filterType: "bandpass",
        filterFreq: 1250,
        filterQ: 2.2,
        attack: 0.025,
        release: 0.32,
        jitter: false,
      },
      s,
    );
    toneLayer(
      ctx,
      {
        dur: 0.36,
        gain: 0.18,
        pitch: [
          [0, base * 1.5],
          [1, base * 1.49],
        ],
        type: "sine",
        filterType: "lowpass",
        filterFreq: 2600,
        attack: 0.025,
        release: 0.28,
        jitter: false,
      },
      s,
    );
    return;
  }

  noiseLayer(
    ctx,
    {
      dur: 0.42,
      gain: 0.24,
      freq: 1800,
      endFreq: 900,
      q: 2.5,
      attack: 0.03,
      release: 0.25,
      rasp: 0.42,
      raspRate: 16,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.45,
      gain: 0.36,
      pitch: [
        [0, 620],
        [0.3, 980],
        [0.7, 780],
        [1, 1040],
      ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 1100,
      filterQ: 3.2,
      attack: 0.03,
      release: 0.28,
    },
    s,
  );
}

// hop: graveyard zombie startle hop — pitch scales inversely with zombie size
// and lands with a soft grave-dirt thud timed to the hop airtime.
function playHop(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const scale = typeof meta?.scale === "number" && meta.scale > 0 ? meta.scale : 1;
  const pan = meta?.pan ?? 0;
  const inv = 1 / scale;
  const landDelay =
    typeof meta?.airtime === "number" ? Math.min(0.55, (meta.airtime / 1000) * 0.72) : 0.32;

  zombieVoice(
    ctx,
    {
      dur: 0.28,
      gain: 0.36,
      pitch: [
        [0, 115 * inv],
        [0.35, 225 * inv],
        [1, 140 * inv],
      ],
      formants: [460 * inv, 980 * inv, 2200],
      breath: 0.12,
      vibrato: 7.5,
      wobble: 6,
      attack: 0.025,
      release: 0.19,
      pan,
    },
    s,
  );
  noiseLayer(
    ctx,
    {
      dur: 0.24,
      gain: 0.22,
      freq: 480 * inv,
      endFreq: 1350 * inv,
      q: 2.2,
      attack: 0.025,
      release: 0.18,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      delay: landDelay,
      dur: 0.22,
      gain: 0.22,
      pitch: [
        [0, 110 * Math.sqrt(scale)],
        [1, 48],
      ],
      type: "sine",
      filterType: "lowpass",
      filterFreq: 280,
      attack: 0.025,
      release: 0.18,
      pan,
    },
    s,
  );
}

// zap: BRUTEST hero logo CRT degauss & RGB-split glitch burst.
function playZap(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  noiseLayer(
    ctx,
    {
      dur: 0.3,
      gain: 0.38,
      freq: 3400,
      endFreq: 750,
      q: 3.2,
      attack: 0.025,
      release: 0.2,
      rasp: 0.45,
      raspRate: 28,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      dur: 0.28,
      gain: 0.3,
      pitch: [
        [0, 120],
        [0.25, 340],
        [0.5, 95],
        [0.75, 420],
        [1, 110],
      ],
      type: "sawtooth",
      filterType: "bandpass",
      filterFreq: 1450,
      filterEndFreq: 620,
      filterQ: 4.5,
      attack: 0.025,
      release: 0.19,
      pan: -pan * 0.5,
    },
    s,
  );
}

// pass: Othello forced turn skip — ghostly spectral sigh.
function playPass(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const pan = meta?.pan ?? 0;
  const baseDelay = typeof meta?.delay === "number" ? meta.delay : 0;
  noiseLayer(
    ctx,
    {
      delay: baseDelay,
      dur: 0.48,
      gain: 0.34,
      freq: 980,
      endFreq: 310,
      q: 2.8,
      attack: 0.05,
      release: 0.32,
      pan,
    },
    s,
  );
  toneLayer(
    ctx,
    {
      delay: baseDelay,
      dur: 0.48,
      gain: 0.28,
      pitch: [
        [0, 311],
        [0.6, 233],
        [1, 175],
      ],
      type: "triangle",
      filterType: "bandpass",
      filterFreq: 540,
      filterQ: 2.5,
      attack: 0.05,
      release: 0.34,
      pan,
    },
    s,
  );
}

// fanfare: horror-arcade reward arpeggio for high scores, badges, daily
// challenge completions, and saved profile/initials stamps.
const FANFARE_PATTERNS = {
  highscore: [293.7, 349.2, 440, 587.3],
  badge: [329.6, 440, 659.3],
  daily: [392.0, 493.9, 587.3],
  profile: [349.2, 523.3],
  save: [392.0, 587.3],
};

function playFanfare(ctx, s = NEUTRAL_SHAPE, meta = null) {
  const notes = FANFARE_PATTERNS[meta?.variant] ?? FANFARE_PATTERNS.highscore;
  const baseDelay = typeof meta?.delay === "number" ? meta.delay : 0;
  const step = 0.095;
  notes.forEach((hz, i) => {
    const isLast = i === notes.length - 1;
    toneLayer(
      ctx,
      {
        delay: baseDelay + i * step,
        dur: isLast ? 0.52 : 0.26,
        gain: isLast ? 0.42 : 0.3,
        pitch: [
          [0, hz * 0.99],
          [1, hz],
        ],
        type: "sawtooth",
        filterType: "lowpass",
        filterFreq: isLast ? 2400 : 1800,
        attack: 0.028,
        release: isLast ? 0.34 : 0.18,
        pan: (i - (notes.length - 1) / 2) * 0.14,
        jitter: false,
      },
      s,
    );
  });
  noiseLayer(
    ctx,
    {
      delay: baseDelay,
      dur: 0.32,
      gain: 0.16,
      freq: 2200,
      endFreq: 4200,
      q: 1.6,
      type: "highpass",
      attack: 0.04,
      release: 0.22,
    },
    s,
  );
}

const PLAYERS = {
  move: playMove,
  card: playCard,
  win: playWin,
  draw: playDraw,
  loss: playLoss,
  menu: playMenu,
  enter: playEnter,
  nav: playNav,
  select: playSelect,
  capture: playCapture,
  flag: playFlag,
  rumble: playRumble,
  bite: playBite,
  coin: playCoin,
  hop: playHop,
  zap: playZap,
  pass: playPass,
  fanfare: playFanfare,
};

// play(kind, ctx, storage, game, meta): synthesizes `kind` if valid, unmuted,
// and an AudioContext is available. Never throws.
export function play(kind, ctx = null, storage = defaultStorage(), game = null, meta = null) {
  if (!SOUND_KINDS.includes(kind)) return;
  if (isMuted(storage)) return;
  const ac = ctx || getContext();
  if (!ac) return;
  ensureUnlocked(ac);
  try {
    PLAYERS[kind](ac, resolveShape(game), meta);
  } catch {
    // audio synthesis failed (e.g. context suspended): stay silent
  }
}

// gamePlay(kind, game): primary call-site handle for game sounds.
export function gamePlay(kind, game, storage = defaultStorage(), ctx = null) {
  return play(kind, ctx, storage, game);
}

// playCue(kind, game, meta): extended handle carrying spatial pan, flip count,
// drop depth, zombie hop size, or fanfare variant without cluttering call sites.
export function playCue(kind, game = null, meta = null, storage = defaultStorage(), ctx = null) {
  return play(kind, ctx, storage, game, meta);
}
