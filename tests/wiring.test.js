// tests/wiring.test.js
// Browser-style wiring tests for the BRUTEST shell: they load the real
// src/app.js under a stubbed DOM + Web Audio, then drive the actual click
// handlers to prove every action wires a sound through the shared engine
// and that mute persists. Pure Node (node:test), zero runtime deps.
import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { resetMutedSession } from "../src/sound.js";

const IDS = [
  "tab-ttt", "tab-cf4", "tab-oth",
  "game-ttt", "game-cf4", "game-oth",
  "ttt-board", "status-banner", "score-x", "score-o", "score-draws",
  "new-round-btn", "reset-scores-btn", "mute-toggle",
  "streak-x", "streak-o", "bot-toggle",
  "oth-board", "oth-status-banner", "oth-disc-count",
  "oth-score-x", "oth-score-o", "oth-score-draws",
  "oth-streak-x", "oth-streak-o", "oth-new-round-btn", "oth-reset-scores-btn",
  "cf4-board", "cf4-status", "cf4-score-x", "cf4-score-o", "cf4-score-draws",
  "cf4-new-round-btn", "cf4-reset-scores-btn",
  "cf4-streak-x", "cf4-streak-o", "cf4-bot-toggle",
  "coin-overlay", "coin", "coin-face", "coin-label",
  "history-page", "history-btn", "history-back-btn",
  "history-list", "history-empty", "clear-history-btn",
];

function makeEl(id) {
  const listeners = {};
  const el = {
    id,
    hidden: false,
    textContent: "",
    className: "",
    type: "button",
    innerHTML: "",
    dataset: {},
    disabled: false,
    style: {},
    offsetWidth: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { el[k] = v; },
    getAttribute: (k) => el[k] ?? null,
    addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
    dispatch(evt) { (listeners[evt] || []).slice().forEach((fn) => fn()); },
    appendChild() {},
    append() {},
  };
  return el;
}

const created = [];
const elements = {};
for (const id of IDS) elements[id] = makeEl(id);

const fakeDocument = {
  getElementById: (id) => elements[id],
  createElement(tag) {
    const el = makeEl(tag);
    created.push(el);
    return el;
  },
  querySelectorAll: () => [],
};

const storageData = {};
const fakeStorage = {
  getItem: (k) => (k in storageData ? storageData[k] : null),
  setItem: (k, v) => { storageData[k] = String(v); },
  removeItem: (k) => { delete storageData[k]; },
};

// Shared fake Web Audio context that records every oscillator/bufferSource start.
const started = [];
function chainable() {
  return { connect: () => chainable() };
}
const fakeCtx = {
  currentTime: 0,
  sampleRate: 44100,
  destination: {},
  started,
  createOscillator() {
    return {
      type: "sine",
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      detune: { value: 0 },
      connect: () => chainable(),
      start: () => started.push("osc"),
      stop: () => {},
    };
  },
  createGain() {
    return {
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: () => chainable(),
    };
  },
  createBuffer(ch, len) {
    return { getChannelData: () => new Float32Array(len) };
  },
  createBufferSource() {
    return {
      buffer: null,
      connect: () => chainable(),
      start: () => started.push("src"),
    };
  },
  createBiquadFilter() {
    return { type: "lowpass", frequency: { value: 0 }, connect: () => chainable() };
  },
};

// Seed a match so the History page has a replayable row.
storageData["mini-arcade-history"] = JSON.stringify({
  matches: [{
    id: "m1",
    timestamp: "2026-12-08T14:00:00.000Z",
    game: "tic-tac-toe",
    result: "X",
    moves: [0, 3, 1, 4, 2],
    mode: "Human vs Human",
  }],
});

globalThis.window = {
  AudioContext: function () { return fakeCtx; },
  localStorage: fakeStorage,
  document: fakeDocument,
};
globalThis.document = fakeDocument;
globalThis.localStorage = fakeStorage;

// Capture timers instead of running them so coin flips / replays never fire
// asynchronously after a test ends (and never touch a torn-down DOM).
const timerCbs = new Map();
let timerSeq = 0;
globalThis.setTimeout = (fn) => { const id = ++timerSeq; timerCbs.set(id, fn); return id; };
globalThis.clearTimeout = (id) => timerCbs.delete(id);
globalThis.setInterval = (fn) => { const id = ++timerSeq; timerCbs.set(id, fn); return id; };
globalThis.clearInterval = (id) => timerCbs.delete(id);

// Load the real shell wiring once (all handlers attach at import time).
await import("../src/app.js");

// A menu sound is 3 oscillators (main sweep + creak voice + growl LFO) plus
// 1 noise source => 4 synthesized starts.
const MENU_START_COUNT = 4;

beforeEach(() => {
  resetMutedSession();
  delete storageData["brutest-muted"];
  started.length = 0;
});

after(() => {
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.localStorage;
});

describe("BRUTEST: app.js sound wiring (stubbed DOM + Web Audio)", () => {
  it("Connect Four New Round plays a menu sound", () => {
    elements["cf4-new-round-btn"].dispatch("click");
    assert.equal(started.length, MENU_START_COUNT, "cf4 New Round should synthesize a menu sound");
  });

  it("muting a click stays silent and persists the mute flag", () => {
    elements["mute-toggle"].dispatch("click"); // mute
    assert.equal(started.length, 0, "muting click must make no sound");
    assert.equal(fakeStorage.getItem("brutest-muted"), "1", "mute persists to storage");
    assert.equal(elements["mute-toggle"].textContent, "Sound: Off");
  });

  it("unmuting plays a sound after the mute flag flips", () => {
    elements["mute-toggle"].dispatch("click"); // mute (silent)
    started.length = 0;
    elements["mute-toggle"].dispatch("click"); // unmute
    assert.equal(started.length, MENU_START_COUNT, "unmute must synthesize a menu sound");
    assert.equal(fakeStorage.getItem("brutest-muted"), null, "unmute clears persisted mute");
    assert.equal(elements["mute-toggle"].textContent, "Sound: On");
  });

  it("history replay plays the menu sound exactly once", () => {
    const replayRow = created.find((el) => (el["aria-label"] || "").startsWith("Replay"));
    assert.ok(replayRow, "history page should render a replayable row");
    replayRow.dispatch("click");
    // replayMatch no longer double-plays: closeHistoryPage() is the single source.
    assert.equal(started.length, MENU_START_COUNT, "replay should synthesize one menu sound");
  });

  it("history back plays one menu sound, not two", () => {
    started.length = 0;
    elements["history-btn"].dispatch("click"); // open (plays menu)
    elements["history-back-btn"].dispatch("click"); // close (plays menu)
    assert.equal(started.length, MENU_START_COUNT * 2, "open+close should each play one menu sound");
  });
});
