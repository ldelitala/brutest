// T-115: generative soundtrack. Covers the score (moods, keys, loop), the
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

function fakeCtx({ state = "running" } = {}) {
  const node = (extra = {}) => ({ connect: (t) => t, disconnect() { node.disconnected = true; }, ...extra });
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

function pitchesInBar(events, voice) {
  return events.filter((e) => e.voice === voice).map((e) => e.midi);
}

describe("music score", () => {
  it("home pages get the slow crypt theme; each game gets the hunt theme in its own key", () => {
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
    assert.ok(composeBar("crypt", 0).bpm < composeBar("hunt", 0).bpm, "hunt is faster than crypt");
  });

  it("stays in D minor at home, with the C# leading tone only over the A chord", () => {
    const scale = new Set([0, 2, 3, 5, 7, 8, 10, 11]);
    for (let bar = 0; bar < BAR_COUNT; bar++) {
      for (const ev of composeBar("crypt", bar).events) {
        if (ev.voice === "tick" || ev.voice === "beat") continue;
        const pc = (((ev.midi - 50) % 12) + 12) % 12;
        assert.ok(scale.has(pc), `bar ${bar} ${ev.voice} midi ${ev.midi} is in key`);
        if (pc === 11) assert.equal(bar % 4, 3, "C# only in the A-chord bars");
      }
    }
  });

  it("every note fits inside its bar and the theme loops every 8 bars", () => {
    for (const mood of ["crypt", "hunt"]) {
      for (let bar = 0; bar < BAR_COUNT; bar++) {
        const { events, beats } = composeBar(mood, bar);
        assert.ok(events.length > 0);
        for (const ev of events) {
          assert.ok(ev.at >= 0 && ev.at < beats, `${mood} bar ${bar} event starts inside the bar`);
          assert.ok(ev.gain > 0 && ev.gain <= 0.5, "gentle per-voice level");
        }
      }
      assert.deepEqual(composeBar(mood, BAR_COUNT + 3), composeBar(mood, 3));
    }
  });

  it("hunt adds a heartbeat, pulsing bass and hats that the crypt theme leaves out", () => {
    const crypt = composeBar("crypt", 1).events;
    const hunt = composeBar("hunt", 1).events;
    assert.equal(crypt.filter((e) => e.voice === "beat").length, 0);
    assert.equal(hunt.filter((e) => e.voice === "beat").length, 4, "lub-dub twice per bar");
    assert.equal(hunt.filter((e) => e.voice === "bass").length, 8, "eighth-note bass");
    assert.ok(hunt.some((e) => e.voice === "tick"));
    assert.ok(composeBar("crypt", 0).events.some((e) => e.voice === "bell"), "crypt tolls a bell each loop");
  });

  it("transposing a game shifts the whole melody by its key", () => {
    const base = pitchesInBar(composeBar("hunt", 2, 0).events, "box");
    const oth = pitchesInBar(composeBar("hunt", 2, GAME_KEYS.oth).events, "box");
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
    // Hunt bar 0 starts with the heartbeat: a sine sweeping down from 2x.
    const beats = fresh.filter((o) => o.frequency.events.some((e) => e[0] === "exp"));
    assert.ok(beats.length >= 4, "heartbeat thumps scheduled in the game theme");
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
