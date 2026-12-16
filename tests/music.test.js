// T-115: generative zombie-metal soundtrack. Covers the score (doom vs
// thrash moods, power chords, drums, keys, loop), the distortion amp, the
// Web Audio player against a fake AudioContext (starts only when allowed,
// follows the view, fades out on mute/off/hidden tab), and the Music dock
// toggle in the real booted page.
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import {
  composeBar,
  createMusicPlayer,
  isMusicOn,
  setMusicOn,
  moodForView,
  midiToHz,
  MUSIC_KEY,
  BAR_COUNT,
  GAME_KEYS,
  POWER_CHORD,
  distortionCurve,
} from "../src/music.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

function fakeStorage(seed = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function param(initial = 0) {
  const p = {
    value: initial,
    events: [],
    setValueAtTime(v, t) { p.value = v; p.events.push(["set", v, t]); },
    exponentialRampToValueAtTime(v, t) { p.value = v; p.events.push(["exp", v, t]); },
    cancelScheduledValues(t) { p.events.push(["cancel", t]); },
  };
  return p;
}

function fakeCtx({ state = "running", shaper = false } = {}) {
  const node = (extra = {}) => {
    const n = { to: [], disconnect() { n.disconnected = true; }, ...extra };
    n.connect = (t) => { n.to.push(t); return t; };
    return n;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state,
    destination: node(),
    oscs: [],
    gains: [],
    sources: 0,
    resume() { ctx.state = "running"; return Promise.resolve(); },
    createOscillator() {
      const o = node({ type: "sine", frequency: param(440), detune: { value: 0 }, startAt: null });
      o.start = (t) => { o.startAt = t; };
      o.stop = () => {};
      ctx.oscs.push(o);
      return o;
    },
    createGain() {
      const g = node({ gain: param(1), disconnected: false });
      g.disconnect = () => { g.disconnected = true; };
      ctx.gains.push(g);
      return g;
    },
    createBiquadFilter: () => node({ type: "lowpass", frequency: param(1000), Q: param(1) }),
    createBuffer: (ch, len) => ({ length: len, getChannelData: () => new Float32Array(len) }),
    createBufferSource() {
      ctx.sources += 1;
      return node({ start() {}, stop() {} });
    },
  };
  if (shaper) {
    ctx.shapers = [];
    ctx.createWaveShaper = () => {
      const w = node({ kind: "shaper", curve: null, oversample: "none" });
      ctx.shapers.push(w);
      return w;
    };
  }
  return ctx;
}

function fakeWin() {
  const listeners = {};
  const docListeners = {};
  let timers = 0;
  const win = {
    intervals: new Map(),
    timeouts: [],
    listeners,
    setInterval(fn) { timers += 1; win.intervals.set(timers, fn); return timers; },
    clearInterval(id) { win.intervals.delete(id); },
    setTimeout(fn) { win.timeouts.push(fn); return 0; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    document: {
      hidden: false,
      addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
      fire(type) { for (const fn of docListeners[type] || []) fn(); },
    },
  };
  return win;
}

describe("music score", () => {
  const ALL = (mood) => Array.from({ length: BAR_COUNT }, (_, bar) => composeBar(mood, bar).events).flat();

  it("home pages get the slow doom theme; each game gets the thrash theme in its own key", () => {
    for (const view of ["home", "history", "scores"]) {
      assert.deepEqual(moodForView(view), { mood: "crypt", transpose: 0 });
    }
    const keys = new Set();
    for (const game of ["ttt", "cf4", "oth", "serp", "zom"]) {
      const m = moodForView(game);
      assert.equal(m.mood, "hunt");
      keys.add(m.transpose);
    }
    assert.equal(keys.size, 5, "five games, five different keys");
    assert.ok(composeBar("hunt", 0).bpm >= 140, "games play at thrash tempo");
    assert.ok(composeBar("crypt", 0).bpm < composeBar("hunt", 0).bpm, "home is the slower doom groove");
  });

  it("is built on distorted power chords and drums in both moods — no soft music box", () => {
    for (const mood of ["crypt", "hunt"]) {
      const evs = ALL(mood);
      const voices = new Set(evs.map((e) => e.voice));
      for (const v of ["gtr", "kick", "snare", "lead", "clang"]) assert.ok(voices.has(v), `${mood} has ${v}`);
      for (const soft of ["box", "pad", "bell"]) assert.ok(!voices.has(soft), `${mood} has no ${soft}`);
      for (const g of evs.filter((e) => e.voice === "gtr")) assert.deepEqual(g.chord, POWER_CHORD);
      assert.ok(evs.filter((e) => e.voice === "kick").length >= BAR_COUNT * 2, `${mood} kick drives every bar`);
      for (const l of evs.filter((e) => e.voice === "lead")) assert.ok(l.bend < 0, "the lead screams down a bend");
    }
    assert.deepEqual(POWER_CHORD, [0, 7, 12], "root, fifth, octave");
    assert.ok(ALL("crypt").some((e) => e.voice === "boom"), "doom theme drops a sub boom each loop");
  });

  it("the game riff chugs sixteenths on low D, with snare on 2 and 4 and double-kick fills", () => {
    const bar = composeBar("hunt", 0).events;
    assert.ok(bar.filter((e) => e.voice === "chug").length >= 10, "palm-muted chug riff");
    assert.ok(bar.filter((e) => e.voice === "chug").every((e) => e.midi === 38), "chugs on drop-D");
    assert.deepEqual(bar.filter((e) => e.voice === "snare").map((e) => e.at), [1, 3], "backbeat");
    assert.equal(bar.filter((e) => e.voice === "kick").length, 8, "kick on every eighth");
    assert.equal(composeBar("hunt", 3).events.filter((e) => e.voice === "kick").length, 16, "double-kick fill");
  });

  it("riffs stay in dark D Phrygian, leaning on the flat second and the tritone", () => {
    const allowed = new Set([0, 1, 3, 5, 6, 7, 10]);
    const pcs = new Set();
    for (const mood of ["crypt", "hunt"]) {
      for (const ev of ALL(mood)) {
        if (!["gtr", "chug", "lead"].includes(ev.voice)) continue;
        const pc = (((ev.midi - 38) % 12) + 12) % 12;
        assert.ok(allowed.has(pc), `${mood} ${ev.voice} midi ${ev.midi} is in key`);
        pcs.add(pc);
      }
    }
    assert.ok(pcs.has(1), "Eb (flat second) is played");
    assert.ok(pcs.has(6), "Ab (tritone) is played");
  });

  it("every note fits inside its bar and the riff loops every 8 bars", () => {
    for (const mood of ["crypt", "hunt"]) {
      for (let bar = 0; bar < BAR_COUNT; bar++) {
        const { events, beats } = composeBar(mood, bar);
        assert.ok(events.length > 0);
        for (const ev of events) {
          assert.ok(ev.at >= 0 && ev.at < beats, `${mood} bar ${bar} event starts inside the bar`);
          assert.ok(ev.gain > 0 && ev.gain <= 1, "per-voice level stays in range");
        }
      }
      assert.deepEqual(composeBar(mood, BAR_COUNT + 3), composeBar(mood, 3));
    }
  });

  it("transposing a game shifts the whole riff by its key", () => {
    const pitched = (evs) => evs.filter((e) => ["gtr", "chug", "lead"].includes(e.voice)).map((e) => e.midi);
    const base = pitched(composeBar("hunt", 2, 0).events);
    const oth = pitched(composeBar("hunt", 2, GAME_KEYS.oth).events);
    assert.deepEqual(oth, base.map((m) => m + GAME_KEYS.oth));
    assert.ok(Math.abs(midiToHz(69) - 440) < 1e-9);
  });
});

describe("music preference", () => {
  it("is on by default, and turning it off persists", () => {
    const s = fakeStorage();
    assert.equal(isMusicOn(s), true);
    setMusicOn(false, s);
    assert.equal(s.data[MUSIC_KEY], "1");
    assert.equal(isMusicOn(s), false);
    setMusicOn(true, s);
    assert.equal(isMusicOn(s), true);
    assert.equal(isMusicOn(null), true, "no storage: still on");
  });
});

describe("music player", () => {
  it("does nothing without Web Audio (Node / old browsers)", () => {
    const p = createMusicPlayer({ win: null, storage: fakeStorage(), getCtx: () => null });
    assert.equal(p.sync(), false);
    assert.equal(p.isPlaying(), false);
  });

  it("plays when music is on and sound is not muted, fading in on its own bus", () => {
    const ctx = fakeCtx();
    const win = fakeWin();
    const p = createMusicPlayer({ win, storage: fakeStorage(), getCtx: () => ctx });
    assert.equal(p.isPlaying(), false, "waits for a sync (first tap) before starting");
    assert.equal(p.sync(), true);
    assert.ok(ctx.oscs.length > 0, "notes scheduled");
    assert.ok(ctx.oscs.every((o) => o.startAt >= 0));
    const bus = ctx.gains[0];
    assert.deepEqual(bus.gain.events[0].slice(0, 2), ["set", 0.0001], "music bus starts silent");
    assert.equal(bus.gain.events[1][0], "exp", "then fades in");
    assert.equal(win.intervals.size, 1, "one scheduler loop");
  });

  it("keeps scheduling bars as the audio clock advances", () => {
    const ctx = fakeCtx();
    const win = fakeWin();
    const p = createMusicPlayer({ win, storage: fakeStorage(), getCtx: () => ctx });
    p.sync();
    const before = ctx.oscs.length;
    ctx.currentTime = 10;
    p.tick();
    assert.ok(ctx.oscs.length > before);
    assert.ok(ctx.oscs.slice(before).every((o) => o.startAt >= 10), "new notes land after now");
  });

  it("first tap on the page starts the music", () => {
    const ctx = fakeCtx();
    const win = fakeWin();
    const p = createMusicPlayer({ win, storage: fakeStorage(), getCtx: () => ctx });
    for (const fn of win.listeners.pointerdown) fn();
    assert.equal(p.isPlaying(), true);
  });

  it("stays silent when music is off or Sound is muted", () => {
    const ctx = fakeCtx();
    const off = createMusicPlayer({ win: fakeWin(), storage: fakeStorage({ [MUSIC_KEY]: "1" }), getCtx: () => ctx });
    assert.equal(off.sync(), false);
    const muted = createMusicPlayer({ win: fakeWin(), storage: fakeStorage(), getCtx: () => ctx, isSilenced: () => true });
    assert.equal(muted.sync(), false);
    assert.equal(ctx.oscs.length, 0);
  });

  it("fades out and stops scheduling when muted, and pauses while the tab is hidden", () => {
    const ctx = fakeCtx();
    const win = fakeWin();
    let silenced = false;
    const p = createMusicPlayer({ win, storage: fakeStorage(), getCtx: () => ctx, isSilenced: () => silenced });
    p.sync();
    const bus = ctx.gains[0];
    silenced = true;
    assert.equal(p.sync(), false);
    assert.deepEqual(bus.gain.events.at(-1).slice(0, 2), ["exp", 0.0001], "fade out");
    assert.equal(win.intervals.size, 0, "scheduler stopped");
    for (const fn of win.timeouts) fn();
    assert.equal(bus.disconnected, true, "old bus released after the fade");

    silenced = false;
    p.sync();
    assert.equal(p.isPlaying(), true);
    win.document.hidden = true;
    win.document.fire("visibilitychange");
    assert.equal(p.isPlaying(), false, "hidden tab: quiet");
    win.document.hidden = false;
    win.document.fire("visibilitychange");
    assert.equal(p.isPlaying(), true, "back on the tab: music resumes");
  });

  it("switches to the game's theme at the next bar", () => {
    const ctx = fakeCtx();
    const win = fakeWin();
    const p = createMusicPlayer({ win, storage: fakeStorage(), getCtx: () => ctx });
    p.sync();
    assert.equal(p.mood(), "crypt");
    p.setView("zom");
    assert.equal(p.mood(), "hunt");
    const before = ctx.oscs.length;
    ctx.currentTime = 30;
    p.tick();
    const fresh = ctx.oscs.slice(before);
    // Hunt bar 0 kicks on every eighth: sines sweeping down in pitch.
    const kicks = fresh.filter((o) => o.type === "sine" && o.frequency.events.some((e) => e[0] === "exp"));
    assert.ok(kicks.length >= 8, "thrash kick drum scheduled in the game theme");
  });

  it("plays every guitar through a hard-clipping distortion amp", () => {
    const curve = distortionCurve();
    const at = (x) => curve[Math.round(((x + 1) / 2) * (curve.length - 1))];
    assert.equal(at(0), 0, "silence stays silent");
    assert.ok(at(0.1) > 0.8, "a tenth of full scale is driven near the rails");
    assert.ok(Math.abs(at(-0.5) + at(0.5)) < 1e-6, "symmetric clipping");

    const ctx = fakeCtx({ shaper: true });
    const p = createMusicPlayer({ win: fakeWin(), storage: fakeStorage(), getCtx: () => ctx });
    p.sync();
    assert.equal(ctx.shapers.length, 1, "one amp per player");
    assert.equal(ctx.shapers[0].curve.length, curve.length);
    const reaches = (n, target, seen = new Set()) => {
      if (n === target) return true;
      if (seen.has(n)) return false;
      seen.add(n);
      return (n.to || []).some((m) => reaches(m, target, seen));
    };
    const saws = ctx.oscs.filter((o) => o.type === "sawtooth");
    assert.ok(saws.length > 0, "guitars scheduled");
    assert.ok(saws.every((o) => reaches(o, ctx.shapers[0])), "every guitar saw feeds the distortion");
    const kicks = ctx.oscs.filter((o) => o.type === "sine");
    assert.ok(kicks.length > 0 && kicks.every((o) => !reaches(o, ctx.shapers[0])), "drums stay clean and punchy");
    assert.ok(reaches(ctx.shapers[0], ctx.gains[0]), "the amp feeds the music bus");
  });

  it("does not pile notes while the browser keeps audio suspended", () => {
    const ctx = fakeCtx({ state: "suspended" });
    ctx.resume = () => Promise.resolve();
    const p = createMusicPlayer({ win: fakeWin(), storage: fakeStorage(), getCtx: () => ctx });
    p.sync();
    assert.equal(ctx.oscs.length, 0);
  });
});

describe("Music dock button (booted page)", () => {
  let env;
  after(() => env?.restore());

  it("shows a Music button that turns the music off and on, remembered locally", async () => {
    env = installGlobals({ html, hash: "" });
    const url = new URL("../src/app.js", import.meta.url);
    url.searchParams.set("boot", "music");
    await import(url.href);
    const doc = env.document;
    const btn = doc.getElementById("music-toggle");
    assert.ok(btn, "music toggle in the dock");
    assert.equal(btn.getAttribute("aria-pressed"), "true", "music on by default");
    assert.equal(btn.getAttribute("aria-label"), "Turn the music off");
    btn.click();
    assert.equal(btn.getAttribute("aria-pressed"), "false");
    assert.equal(btn.getAttribute("aria-label"), "Turn the music on");
    assert.equal(env.window.localStorage.getItem(MUSIC_KEY), "1");
    btn.click();
    assert.equal(btn.getAttribute("aria-pressed"), "true");
    assert.equal(env.window.localStorage.getItem(MUSIC_KEY), null);
  });
});
