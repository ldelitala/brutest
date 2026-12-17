// T-108: Web sound design & audio engineering overhaul.
// Covers the expanded sound vocabulary (select, capture, flag, rumble, bite,
// coin, hop, zap, pass, fanfare), Web Audio engineering (master bus compressor,
// stereo panning, autoplay resume, cached noise buffer, click-free rasp), and
// live interaction wiring in fx.js and app.js.
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import {
  play,
  gamePlay,
  playCue,
  SOUND_KINDS,
  resetMutedSession,
} from "../src/sound.js";
import { initShellFx, initZombieHops, zapLogo } from "../src/fx.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function chainable(recorder, kind) {
  return {
    connect(target) {
      if (recorder) recorder.push({ from: kind, to: target });
      return target && typeof target.connect === "function" ? target : chainable(recorder, "chain");
    },
  };
}

function param(record, node = null, initial = 0, kind = "param") {
  const p = {
    _kind: kind,
    _owner: node,
    value: initial,
    setValueAtTime(v, t) {
      p.value = v;
      if (record) record.push({ value: v, time: t, node });
    },
    exponentialRampToValueAtTime(v, t) {
      p.value = v;
      if (record) record.push({ value: v, time: t, node });
    },
    linearRampToValueAtTime(v, t) {
      p.value = v;
      if (record) record.push({ value: v, time: t, node });
    },
  };
  return p;
}

// Rich fake AudioContext supporting master compressor, wave shaper, stereo
// panner, state/resume, and buffer/oscillator/filter tracking.
function richFakeAudioContext({ state = "running", withBusNodes = true } = {}) {
  const started = [];
  const gainRamps = [];
  const freqRamps = [];
  const oscFreqRamps = [];
  const filters = [];
  const gainNodes = [];
  const panners = [];
  const compressors = [];
  const shapers = [];
  const connections = [];
  let oscStarted = 0;
  let oscStopped = 0;
  let srcStarted = 0;
  let srcStopped = 0;
  let buffersCreated = 0;
  let resumed = 0;

  const makeNode = (kind, extra = {}) => ({
    _kind: kind,
    ...extra,
    connect(target) {
      connections.push({ from: kind, to: target?._kind ?? "dest", target });
      return target ?? chainable();
    },
  });

  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    state,
    destination: { _kind: "destination" },
    started,
    gainRamps,
    freqRamps,
    oscFreqRamps,
    filters,
    gainNodes,
    panners,
    compressors,
    shapers,
    connections,
    get oscStarted() { return oscStarted; },
    get oscStopped() { return oscStopped; },
    get srcStarted() { return srcStarted; },
    get srcStopped() { return srcStopped; },
    get buffersCreated() { return buffersCreated; },
    get resumed() { return resumed; },
    async resume() {
      resumed += 1;
      ctx.state = "running";
    },
    createOscillator() {
      return makeNode("osc", {
        type: "sine",
        frequency: param(oscFreqRamps),
        detune: { value: 0 },
        start: () => { started.push("osc"); oscStarted += 1; },
        stop: () => { oscStopped += 1; },
      });
    },
    createGain() {
      const id = gainNodes.length + 1;
      const g = makeNode("gain", {
        id,
        gain: param(gainRamps, id, 1, "gainParam"),
      });
      gainNodes.push(g);
      return g;
    },
    createBuffer(ch, len) {
      buffersCreated += 1;
      return {
        duration: len / 44100,
        length: len,
        getChannelData: () => new Float32Array(len),
      };
    },
    createBufferSource() {
      return makeNode("src", {
        buffer: null,
        start: () => { started.push("src"); srcStarted += 1; },
        stop: () => { srcStopped += 1; },
      });
    },
    createBiquadFilter() {
      const filter = makeNode("filter", {
        type: "lowpass",
        frequency: param(freqRamps),
        Q: { value: 0 },
      });
      filters.push(filter);
      return filter;
    },
  };

  if (withBusNodes) {
    ctx.createDynamicsCompressor = () => {
      const c = makeNode("compressor", {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 0 },
        attack: { value: 0 },
        release: { value: 0 },
      });
      compressors.push(c);
      return c;
    };
    ctx.createWaveShaper = () => {
      const s = makeNode("shaper", { curve: null, oversample: "none" });
      shapers.push(s);
      return s;
    };
    ctx.createStereoPanner = () => {
      const p = makeNode("panner", { pan: param(null, null, 0) });
      panners.push(p);
      return p;
    };
  }

  return ctx;
}

function pitchValues(ctx) {
  return ctx.oscFreqRamps.filter((r) => r.value > 25).map((r) => r.value);
}

describe("T-108: audio engineering foundations", () => {
  beforeEach(() => {
    resetMutedSession();
  });

  it("exposes all expected new sound kinds in SOUND_KINDS", () => {
    for (const kind of [
      "move", "win", "draw", "loss", "menu", "enter", "nav",
      "select", "capture", "flag", "rumble", "bite", "coin", "hop", "zap", "pass", "fanfare",
    ]) {
      assert.ok(SOUND_KINDS.includes(kind), `SOUND_KINDS should include "${kind}"`);
    }
  });

  it("resumes suspended or interrupted AudioContexts automatically on play", () => {
    const suspended = richFakeAudioContext({ state: "suspended" });
    play("menu", suspended, fakeStorage());
    assert.equal(suspended.resumed, 1, "suspended context gets resumed");

    const interrupted = richFakeAudioContext({ state: "interrupted" });
    play("move", interrupted, fakeStorage());
    assert.equal(interrupted.resumed, 1, "interrupted iOS context gets resumed");
  });

  it("routes browser playback through one shared master compressor bus and clamps stereo pan", () => {
    const ctx = richFakeAudioContext({ withBusNodes: true });
    playCue("move", "cf4", { pan: -0.5 }, fakeStorage(), ctx);
    playCue("move", "cf4", { pan: 2.4 }, fakeStorage(), ctx);

    assert.equal(ctx.compressors.length, 1, "one shared master compressor per AudioContext");
    assert.ok(ctx.panners.length >= 2, "stereo panning creates panner nodes when pan != 0");
    assert.equal(ctx.panners[0].pan.value, -0.5, "in-range pan applied verbatim");
    assert.ok(ctx.panners[ctx.panners.length - 1].pan.value <= 0.75, "extreme pan clamped safely");
  });

  it("caches a shared noise buffer per AudioContext across repeated plays", () => {
    const ctx = richFakeAudioContext({ withBusNodes: true });
    play("enter", ctx, fakeStorage());
    const afterFirst = ctx.buffersCreated;
    play("enter", ctx, fakeStorage());
    play("nav", ctx, fakeStorage());
    assert.equal(afterFirst, 1, "enter uses one shared noise buffer instead of allocating per layer");
    assert.equal(ctx.buffersCreated, 1, "subsequent plays reuse the cached buffer");
  });

  it("modulates rasp through a separate positive-biased tremolo gain instead of the fadeGain envelope", () => {
    const ctx = richFakeAudioContext({ withBusNodes: false });
    play("enter", ctx, fakeStorage());
    const envelopeGainIds = new Set(ctx.gainRamps.map((r) => r.node));
    const lfoModTargets = ctx.connections
      .filter((c) => c.from === "gain" && c.to === "gainParam")
      .map((c) => c.target._owner);
    assert.ok(lfoModTargets.length >= 2, "enter connects LFO modulation gains to tremolo stages");
    assert.ok(
      lfoModTargets.every((id) => !envelopeGainIds.has(id)),
      "envelope gains stay isolated from LFO gain summation",
    );
    const tremoloNodes = ctx.gainNodes.filter((g) => lfoModTargets.includes(g.id));
    assert.ok(
      tremoloNodes.every((g) => g.gain.value >= 0.5 && g.gain.value < 1),
      "tremolo carrier gain is positively biased so modulation never goes negative",
    );
  });
});

describe("T-108: creative cues and game-specific physical foley", () => {
  beforeEach(() => {
    resetMutedSession();
  });

  it("Connect Four dropRow schedules a delayed skull landing clack while default move stays <= 0.3s", () => {
    const plain = richFakeAudioContext({ withBusNodes: false });
    play("move", plain, fakeStorage(), "cf4");
    const plainEnd = Math.max(...plain.gainRamps.map((r) => r.time));
    assert.ok(plainEnd <= 0.3, `plain move ends promptly (${plainEnd})`);

    const deepDrop = richFakeAudioContext({ withBusNodes: false });
    playCue("move", "cf4", { dropRow: 5, pan: 0.45 }, fakeStorage(), deepDrop);
    const dropEnd = Math.max(...deepDrop.gainRamps.map((r) => r.time));
    assert.ok(dropEnd > 0.35, `deep skull drop schedules delayed bounce clack (end ${dropEnd})`);
  });

  it("Othello multi-disc flips add cascading blaze ripples proportional to flip count", () => {
    const oneFlip = richFakeAudioContext({ withBusNodes: false });
    playCue("move", "oth", { flips: 1 }, fakeStorage(), oneFlip);

    const sixFlips = richFakeAudioContext({ withBusNodes: false });
    playCue("move", "oth", { flips: 6 }, fakeStorage(), sixFlips);

    assert.ok(
      sixFlips.srcStarted > oneFlip.srcStarted + 2,
      `6 flips should produce more ripple bursts than 1 flip (${sixFlips.srcStarted} vs ${oneFlip.srcStarted})`,
    );
  });

  it("Zombie Sweep flood-open adds sweeping radar chimes vs single-tile reveal", () => {
    const single = richFakeAudioContext({ withBusNodes: false });
    playCue("move", "zom", { revealed: 1, danger: 2 }, fakeStorage(), single);

    const flood = richFakeAudioContext({ withBusNodes: false });
    playCue("move", "zom", { revealed: 14, danger: 0 }, fakeStorage(), flood);

    assert.ok(
      flood.oscStarted > single.oscStarted,
      `flood open should add cascading sonar chimes (${flood.oscStarted} vs ${single.oscStarted})`,
    );
  });

  it("coin toss and coin land have distinct X vs O landing rings", () => {
    const toss = richFakeAudioContext({ withBusNodes: false });
    playCue("coin", null, { phase: "toss" }, fakeStorage(), toss);
    const landX = richFakeAudioContext({ withBusNodes: false });
    playCue("coin", null, { phase: "land", winner: "X" }, fakeStorage(), landX);
    const landO = richFakeAudioContext({ withBusNodes: false });
    playCue("coin", null, { phase: "land", winner: "O" }, fakeStorage(), landO);

    const xPitches = pitchValues(landX);
    const oPitches = pitchValues(landO);
    assert.ok(xPitches.length > 0 && oPitches.length > 0);
    assert.ok(Math.max(...xPitches) > Math.max(...oPitches), "X bone coin rings brighter than O blood coin");
    assert.ok(toss.srcStarted > 0, "coin toss includes spinning flutter noise");
  });

  it("hop scales pitch inversely with zombie size (small zombies squeak higher)", () => {
    const tiny = richFakeAudioContext({ withBusNodes: false });
    playCue("hop", null, { scale: 0.65, airtime: 490 }, fakeStorage(), tiny);

    const giant = richFakeAudioContext({ withBusNodes: false });
    playCue("hop", null, { scale: 1.15, airtime: 610 }, fakeStorage(), giant);

    const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    assert.ok(avg(pitchValues(tiny)) > avg(pitchValues(giant)) * 1.3, "tiny z4 squeaks noticeably higher than giant z3");
  });

  it("flag, select, and menu toggle cues inflect direction upward vs downward by state", () => {
    const riseAndFall = (kind, game, upMeta, downMeta) => {
      const upCtx = richFakeAudioContext({ withBusNodes: false });
      playCue(kind, game, upMeta, fakeStorage(), upCtx);
      const downCtx = richFakeAudioContext({ withBusNodes: false });
      playCue(kind, game, downMeta, fakeStorage(), downCtx);
      const up = pitchValues(upCtx);
      const down = pitchValues(downCtx);
      assert.ok(up.at(-1) > up[0], `${kind} active/select should sweep upward (${up})`);
      assert.ok(down.at(-1) < down[0], `${kind} off/deselect should sweep downward (${down})`);
    };
    riseAndFall("flag", "zom", { flagged: true }, { flagged: false });
    riseAndFall("select", "serp", { deselect: false }, { deselect: true });
    riseAndFall("menu", null, { variant: "toggle", on: true }, { variant: "toggle", on: false });
  });

  it("fanfare plays a multi-note ascending arcade motif", () => {
    const ctx = richFakeAudioContext({ withBusNodes: false });
    playCue("fanfare", "ttt", { variant: "highscore" }, fakeStorage(), ctx);
    assert.ok(ctx.oscStarted >= 3, `highscore fanfare plays >= 3 notes (got ${ctx.oscStarted})`);
  });
});

describe("T-108: live DOM and game interaction audio wiring", () => {
  it("graveyard zombie hops and hero logo zaps play audio when enabled, and stay silent under reduced motion", () => {
    const contexts = [];
    const env = installGlobals({ html, hash: "" });
    try {
      env.window.AudioContext = function FakeCtx() {
        const c = richFakeAudioContext({ withBusNodes: true });
        contexts.push(c);
        return c;
      };
      initShellFx(env.window);
      initZombieHops(env.window);

      const logo = env.document.getElementById("logo");
      logo.dispatch("click");
      const z1 = env.document.querySelector(".zed");
      z1.dispatch("pointerenter", { pointerType: "mouse" });

      assert.ok(contexts.length >= 1, "created AudioContext on interaction");
      const totalOsc = contexts.reduce((n, c) => n + c.oscStarted, 0);
      const totalSrc = contexts.reduce((n, c) => n + c.srcStarted, 0);
      assert.ok(totalOsc > 0 && totalSrc > 0, "logo zap and zombie hop both synthesize Web Audio");
    } finally {
      env.restore();
    }

    // Reduced-motion mode must stay quiet for decorative hover/tap effects.
    const calmContexts = [];
    const calm = installGlobals({ html, hash: "" });
    try {
      calm.window.matchMedia = (q) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} });
      calm.window.AudioContext = function FakeCtx() {
        const c = richFakeAudioContext({ withBusNodes: true });
        calmContexts.push(c);
        return c;
      };
      initShellFx(calm.window);
      initZombieHops(calm.window);
      calm.document.getElementById("logo").dispatch("click");
      calm.document.querySelector(".zed").dispatch("pointerenter", { pointerType: "mouse" });
      assert.equal(calmContexts.length, 0, "no AudioContext triggered by shell FX under reduced motion");
    } finally {
      calm.restore();
    }
  });

  it("app.js wires Serpents select/capture/bot-pack, Othello pass, Zombie flag/rumble/bite, profile fanfare, and coin flips live", async () => {
    const contexts = [];
    const env = installGlobals({ html, hash: "#serp-pnp" });
    let bootSeq = 0;
    try {
      env.window.AudioContext = function FakeCtx() {
        const c = richFakeAudioContext({ withBusNodes: true });
        contexts.push(c);
        return c;
      };
      const url = new URL("../src/app.js", import.meta.url);
      url.searchParams.set("sound_t108", String(++bootSeq));
      await import(url.href);
      const doc = env.document;

      const boardCells = () =>
        [...doc.getElementById("serp-board").children].filter((c) => c.classList.contains("cell"));
      const tapSerp = (boardIdx) => {
        const side = doc.getElementById("serp-chip-turn").textContent;
        const screen = side === "Blood" ? 63 - boardIdx : boardIdx;
        boardCells()[screen].click();
      };

      // 1. Selecting & deselecting a Serpents piece plays select sound!
      const beforeSelect = contexts.reduce((n, c) => n + c.oscStarted + c.srcStarted, 0);
      tapSerp(6 * 8 + 0); // select Bone piece at (6, 0)
      const afterSelect = contexts.reduce((n, c) => n + c.oscStarted + c.srcStarted, 0);
      assert.ok(afterSelect > beforeSelect, "selecting a Serpents piece synthesizes select audio");

      tapSerp(6 * 8 + 0); // deselect
      const afterDeselect = contexts.reduce((n, c) => n + c.oscStarted + c.srcStarted, 0);
      assert.ok(afterDeselect > afterSelect, "deselecting a Serpents piece synthesizes audio");

      // 2. Capturing an enemy piece in Serpents triggers the capture crunch (with serp formants)!
      tapSerp(6 * 8 + 0); tapSerp(5 * 8 + 0);
      tapSerp(1 * 8 + 1); tapSerp(2 * 8 + 1);
      tapSerp(5 * 8 + 0); tapSerp(4 * 8 + 0);
      tapSerp(2 * 8 + 1); tapSerp(3 * 8 + 1);
      tapSerp(4 * 8 + 0); // select attacker
      const beforeCapFreqs = contexts.reduce((n, c) => n + c.freqRamps.length, 0);
      const beforeCapFilters = contexts.reduce((n, c) => n + c.filters.length, 0);
      tapSerp(3 * 8 + 1); // diagonal capture onto Blood
      const capFilters = contexts.flatMap((c) => c.filters).slice(beforeCapFilters);
      const capFreqs = contexts.flatMap((c) => c.freqRamps).slice(beforeCapFreqs);
      assert.ok(
        capFilters.some((f) => f.type === "bandpass" && f.Q.value >= 5) &&
          capFreqs.some((r) => r.value > 3200),
        "Serpents capture uses high serp formants + fang-snap crunch",
      );

      // 3. Zombie flag mode, flag action, and demo rumble synthesize dedicated cues!
      doc.getElementById("tile-zom").click();
      doc.getElementById("zom-flag-btn").click();
      const zomCells = doc.getElementById("zom-board").children;
      const beforeFlag = contexts.reduce((n, c) => n + c.oscFreqRamps.length, 0);
      zomCells[0].click();
      const flagFreqs = contexts.flatMap((c) => c.oscFreqRamps).slice(beforeFlag);
      assert.ok(flagFreqs.some((r) => r.value >= 600), "flagging a block synthesizes the flag beacon ping");

      const beforeDemo = contexts.reduce((n, c) => n + c.oscFreqRamps.length, 0);
      doc.getElementById("zom-demo-btn").click();
      const demoFreqs = contexts.flatMap((c) => c.oscFreqRamps).slice(beforeDemo);
      assert.ok(demoFreqs.some((r) => r.value <= 65 && r.value >= 30), "Zombie demo triggers sub-bass rumble + loss");

      // 4. Saving profile identity plays a 2-note cabinet stamp fanfare!
      doc.getElementById("zom-home-btn").click();
      const beforeSave = contexts.reduce((n, c) => n + c.oscStarted, 0);
      doc.getElementById("identity-save-btn").click();
      const afterSave = contexts.reduce((n, c) => n + c.oscStarted, 0);
      assert.ok(afterSave - beforeSave >= 2, "profile Save plays multi-note cabinet stamp fanfare");

      // 5. Starting a Tic-Tac-Toe round triggers both coin toss and landing ring!
      doc.getElementById("tile-ttt").click();
      const beforeFlip = contexts.reduce((n, c) => n + c.srcStarted, 0);
      doc.getElementById("new-round-btn").click();
      const afterFlip = contexts.reduce((n, c) => n + c.srcStarted, 0);
      assert.ok(afterFlip > beforeFlip, "New Round triggers coin flip toss sound");
      const overlay = doc.getElementById("coin-overlay");
      const t0 = Date.now();
      while (!overlay.hidden && Date.now() - t0 < 3000) {
        await new Promise((r) => setTimeout(r, 80));
      }
      assert.equal(overlay.hidden, true, "coin flip completes cleanly before teardown");
      const afterLand = contexts.reduce((n, c) => n + c.srcStarted, 0);
      assert.ok(afterLand > afterFlip, "coin landing triggers metallic land chime");
    } finally {
      env.restore();
    }
  });

  it("Serpents bot moves now speak with the serp voice pack instead of neutral voice", async () => {
    const contexts = [];
    const env = installGlobals({ html, hash: "#serp" });
    try {
      env.window.AudioContext = function FakeCtx() {
        const c = richFakeAudioContext({ withBusNodes: true });
        contexts.push(c);
        return c;
      };
      const url = new URL("../src/app.js", import.meta.url);
      url.searchParams.set("sound_t108_bot", "1");
      await import(url.href);
      const doc = env.document;
      const cells = [...doc.getElementById("serp-board").children].filter((c) => c.classList.contains("cell"));
      cells[6 * 8 + 0].click();
      cells[5 * 8 + 0].click(); // human move -> schedules bot move

      const beforeBotFilters = contexts.reduce((n, c) => n + c.filters.length, 0);
      const t0 = Date.now();
      while (doc.getElementById("serp-chip-turn").textContent !== "Bone" && Date.now() - t0 < 3500) {
        await new Promise((r) => setTimeout(r, 80));
      }
      assert.equal(doc.getElementById("serp-chip-turn").textContent, "Bone", "bot finished its turn");
      const botFilters = contexts.flatMap((c) => c.filters).slice(beforeBotFilters);
      const formants = botFilters.filter((f) => f.type === "bandpass" && f.Q.value >= 5).map((f) => f.frequency.value);
      assert.ok(formants.some((hz) => hz > 2800), `Serpents bot uses high serp formants (got ${formants})`);
    } finally {
      env.restore();
    }
  });
});
