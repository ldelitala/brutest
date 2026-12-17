// T-117 — the svd clock must stay quiet during a history replay.
//
// The ticker only paused off-view, but an svd replay OPEN the svd view, so the
// real (held) match's clock kept burning while the replay stepped frames.
// A long replay flagged the real clock: the restored match lost on a flag
// that never happened. The replay is a preview — the clock pauses like away.
//
// Through the code (the real app booted on "#vsd" through the mini DOM):
// - after a full replay the real clocks sit within a second of where they
//   were (real time);
// - under an accelerated clock (fake Date.now), a live 1+0 match restored
//   from a replay is NOT flagged: the band stays hidden, the status reads
//   "to move", and the first tap plays;
// - a bot's pending hop survives the replay: it resumes after the restore
//   instead of mutating the replay frames.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { SVD_TIME_KEY } from "../src/svd-clock.js";
import { SVD_MODE_KEY } from "../src/svd-mode.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

// seed 8384 playout — a short King capture: the last ply takes the King,
// dama wins. Encoded plies: from * 64 + to, strictly in play order.
const WIN_LINE = [3559, 1244, 3429, 1838, 3234, 2997, 3893, 1374, 2526, 1509, 4039, 1114, 453, 919, 323, 2414, 193, 3004];

// Captured before any fake-time patch: waitFor must run on the real clock
// even while the app's ticker sees an accelerated Date.now.
const realDateNow = Date.now.bind(Date);

let bootSeq = 0;
async function boot({ flipValue = 0.2, time, mode = "pnp" } = {}) {
  const savedRandom = Math.random;
  Math.random = () => flipValue;
  const env = installGlobals({ html, hash: "#vsd" });
  env.restoreRandom = () => {
    Math.random = savedRandom;
  };
  if (time !== undefined) env.window.localStorage.setItem(SVD_TIME_KEY, time);
  env.window.localStorage.setItem(SVD_MODE_KEY, mode);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => [...doc.getElementById("svd-board").children].filter((c) => c.classList.contains("cell"));
const historyRows = (doc) => [...doc.getElementById("history-list").children];
const chipMove = (doc) => doc.getElementById("svd-chip-move").textContent;
const chipTurn = (doc) => doc.getElementById("svd-chip-turn").textContent;
const bandHidden = (doc) => doc.getElementById("svd-win-band").hidden;
const statusText = (doc) => doc.getElementById("svd-status").textContent;
const onSide = (doc) =>
  doc.getElementById("svd-clock-chess").classList.contains("on")
    ? "chess"
    : doc.getElementById("svd-clock-dama").classList.contains("on")
      ? "dama"
      : null;

// mm:ss -> seconds (the panels render mm:ss; ms precision is not shown).
const secs = (doc, side) => {
  const [m, s] = doc.getElementById(`svd-clock-${side}-ms`).textContent.split(":").map(Number);
  return m * 60 + s;
};

async function waitFor(pred, msTimeout = 15000) {
  const t0 = realDateNow();
  while (realDateNow() - t0 < msTimeout) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

async function playLine(doc, line) {
  for (const enc of line) {
    const board = cells(doc);
    board[Math.floor(enc / 64)].click();
    board[enc % 64].click();
  }
}

// The replay steps every frame at ~320ms: first frame leaves the held chip,
// the win line's last frame reads "19", and the clearing tick restores the
// held round (restoreChip). lastChip null = a frameless replay (a flag fall
// records no moves), which restores on its first tick. settleMs of grace lets
// the clearing tick land after the restore — under a fake clock later ticks
// burn the fake time, so settle only once the real clock is back.
async function drainReplay(doc, restoreChip, lastChip = "19", settleMs = 400) {
  const heldChip = chipMove(doc);
  if (lastChip !== null) {
    const first = await waitFor(() => chipMove(doc) !== heldChip || chipMove(doc) === "1", 15000);
    assert.ok(first, `the replay leaves the held frame (${heldChip})`);
    const last = await waitFor(() => chipMove(doc) === lastChip, 15000);
    assert.ok(last, `the replay steps to its last frame (${lastChip})`);
  }
  const done = await waitFor(() => chipMove(doc) === restoreChip, 3000);
  assert.ok(done, `the replay ends and the real round (${restoreChip}) is restored`);
  await new Promise((r) => setTimeout(r, settleMs)); // the clearing tick after the restore
}

// Record a win through a scripted line; leaves the history page open with
// the row ready (the caller starts the replay itself — opening the history
// page mid-replay restores that replay's stale hold over the live round).
async function recordWin(doc) {
  await playLine(doc, WIN_LINE);
  const won = await waitFor(() => !bandHidden(doc), 3000);
  assert.ok(won, "the win band shows");
  const endChip = chipMove(doc);
  doc.getElementById("history-btn").click();
  const rows = historyRows(doc);
  assert.equal(rows.length, 1, "one history row");
  return endChip;
}

// Start the replay from the open history page.
function replayRow(doc) {
  historyRows(doc)[0].click();
  assert.equal(doc.getElementById("history-page").hidden, true, "the replay opens the svd view");
}

describe("the real clock stays quiet during an svd replay", () => {
  let env;
  let doc;
  let endChip;
  before(async () => {
    env = await boot(); // pnp, default 5+0
    doc = env.document;
    endChip = await recordWin(doc);
    replayRow(doc);
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("neither clock burns while the replay steps frames", async () => {
    const chessBefore = secs(doc, "chess");
    const damaBefore = secs(doc, "dama");
    await drainReplay(doc, endChip);
    // One 250ms tick may straddle the nav clicks; anything beyond that is burn.
    assert.ok(chessBefore - secs(doc, "chess") <= 1, `chess clock held through the replay (was ${chessBefore}s)`);
    assert.ok(damaBefore - secs(doc, "dama") <= 1, `dama clock held through the replay (was ${damaBefore}s)`);
  });

  it("the restored round is the real one: the win band is back", () => {
    assert.ok(!bandHidden(doc), `the real (won) match renders again: ${statusText(doc)}`);
    assert.equal(chipMove(doc), endChip, "the real move counter, not the replay's");
  });
});

describe("a long replay never flags the live match", () => {
  let env;
  let doc;
  let realNow;
  let fakeNow;
  before(async () => {
    env = await boot({ time: "1+0" }); // 1+0 remembered from storage
    doc = env.document;
    await recordWin(doc); // the won match feeds the row; history stays open
    doc.getElementById("svd-new-btn").click(); // a live 1:00 match, chess to move
    assert.equal(secs(doc, "chess"), 60, "the fresh match carries its full minute");
    doc.getElementById("history-btn").click();
    replayRow(doc); // replay it while the live match holds
    // Accelerate the wall clock: every Date.now() jumps 20s, so an unpaused
    // ticker flags the 1-minute clock within the first seconds of the replay.
    realNow = Date.now;
    fakeNow = realNow.call(Date);
    Date.now = () => (fakeNow += 20000);
    await drainReplay(doc, "1", "19", 0); // settle only under the real clock below
    Date.now = realNow;
    await new Promise((r) => setTimeout(r, 500)); // a couple of real ticks on the live match
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the restored match is not flagged: band hidden, status live", () => {
    assert.ok(bandHidden(doc), `no flag band on the restored match: ${statusText(doc)}`);
    assert.match(statusText(doc), /to move/i, `the status reads a live turn: ${statusText(doc)}`);
    assert.equal(chipMove(doc), "1", "the fresh match sits at its opening move");
    assert.ok(secs(doc, "chess") >= 58, `chess kept its minute (${secs(doc, "chess")}s)`);
  });

  it("the first tap plays", () => {
    const board = cells(doc);
    board[48].click(); // chess pawn r6c0 selects
    board[40].click(); // steps to r5c0
    assert.equal(chipMove(doc), "2", "the move applied");
    assert.equal(chipTurn(doc), "Draughts", "the turn flipped to the waiting side");
    assert.equal(onSide(doc), "dama", "the waiting side now ticks");
  });
});

describe("a pending bot hop survives the replay", () => {
  let env;
  let doc;
  const timeBtn = (key) =>
    [...doc.querySelectorAll("#svd-time .time-btn")].find((b) => b.dataset.time === key);
  before(async () => {
    env = await boot({ flipValue: 0.9, time: "0+0", mode: "bot" }); // dama (the bot) opens and flags at once
    doc = env.document;
    const flagged = await waitFor(() => !bandHidden(doc), 3000);
    assert.ok(flagged, "the bot-mode flag fall ends the match");
    doc.getElementById("history-btn").click();
    assert.equal(historyRows(doc).length, 1, "the flag fall landed on history");
    // A fresh 5+0 match (picker click re-deals), the bot answers its opener,
    // then the human moves and jumps to the replay while the bot's ~500ms
    // hop is still pending.
    timeBtn("5+0").click();
    const opened = await waitFor(() => chipTurn(doc) === "Chess", 5000);
    assert.ok(opened, `the bot opened the fresh match: ${chipTurn(doc)}`);
    const board = cells(doc);
    board[48].click();
    board[40].click();
    const afterHuman = chipMove(doc);
    assert.notEqual(afterHuman, "1", "the human's move applied");
    doc.getElementById("history-btn").click();
    replayRow(doc);
    await drainReplay(doc, afterHuman, null); // the flag row carries no frames
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the bot answers after the restore and the turn returns", async () => {
    assert.equal(chipMove(doc), "3", "the real match sits after the human's move");
    const answered = await waitFor(() => chipTurn(doc) === "Chess", 5000);
    assert.ok(answered, `the bot completed its hop and the turn returned: ${chipTurn(doc)}`);
  });
});
