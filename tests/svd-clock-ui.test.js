// S-2 The Clock — UI half: the real app booted on "#vsd" through the mini
// DOM. The two panels render mm:ss and the to-move side carries .on (it
// flips per turn); the time control persists across visits and the picker
// reflects it; a scripted flag fall (0+0 storage, dama to move) ends the
// match with the flag band; New Match resets the clocks.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { SVD_TIME_KEY } from "../src/svd-clock.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

let bootSeq = 0;
// The coin stub stays up for the whole suite: svdStartRound (picker click,
// New Match) re-flips through the same fixed rng, keeping the opener known.
async function boot({ flipValue, time } = {}) {
  const savedRandom = Math.random;
  Math.random = () => flipValue;
  const env = installGlobals({ html, hash: "#vsd" });
  env.restoreRandom = () => {
    Math.random = savedRandom;
  };
  if (time !== undefined) env.window.localStorage.setItem(SVD_TIME_KEY, time);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => [...doc.getElementById("svd-board").children].filter((c) => c.classList.contains("cell"));
const onSide = (doc) =>
  doc.getElementById("svd-clock-chess").classList.contains("on")
    ? "chess"
    : doc.getElementById("svd-clock-dama").classList.contains("on")
      ? "dama"
      : null;
const timeBtn = (doc, key) =>
  doc.querySelectorAll("#svd-time .time-btn").find((b) => b.dataset.time === key);
const ms = (doc, side) => doc.getElementById(`svd-clock-${side}-ms`).textContent;

async function waitFor(pred, msTimeout = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < msTimeout) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

describe("the clocks boot with the remembered control", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.2 }); // coin lands on chess
    doc = env.document;
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("both panels render mm:ss and the coin-flip opener ticks", () => {
    assert.match(ms(doc, "chess"), /^0[45]:[0-5]\d$/, "chess clock is mm:ss near 05:00 (5+0 default)");
    assert.match(ms(doc, "dama"), /^0[45]:[0-5]\d$/, "dama clock is mm:ss near 05:00");
    assert.equal(onSide(doc), "chess", "the side to move carries .on");
    assert.notEqual(onSide(doc), "dama");
  });

  it("the picker marks the stored default as pressed", () => {
    assert.equal(timeBtn(doc, "5+0").getAttribute("aria-pressed"), "true");
    assert.equal(timeBtn(doc, "3+2").getAttribute("aria-pressed"), "false");
    assert.equal(timeBtn(doc, "10+0").getAttribute("aria-pressed"), "false");
  });

  it("picking 3+2 persists it and re-clocks the panels at 3 minutes", async () => {
    timeBtn(doc, "3+2").click();
    assert.equal(env.window.localStorage.getItem(SVD_TIME_KEY), "3+2", "stored for the next visit");
    assert.equal(timeBtn(doc, "3+2").getAttribute("aria-pressed"), "true");
    assert.equal(timeBtn(doc, "5+0").getAttribute("aria-pressed"), "false");
    assert.match(ms(doc, "chess"), /^0[23]:[0-5]\d$/, "the clock restarts at the new control");
  });

  it(".on flips to the other side when the turn flips", () => {
    const board = cells(doc);
    assert.equal(board.length, 64);
    board[48].click(); // chess pawn r6c0 selects
    board[40].click(); // steps to r5c0
    assert.equal(onSide(doc), "dama", "the waiting side now ticks");
    assert.equal(doc.getElementById("svd-chip-turn").textContent, "Draughts");
  });
});

describe("a remembered control survives the next visit", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.2, time: "10+0" });
    doc = env.document;
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("boots at 10 minutes with 10+0 pressed", () => {
    assert.match(ms(doc, "chess"), /^(10:00|09:5\d)$/, "the stored control wins over the default");
    assert.match(ms(doc, "dama"), /^(10:00|09:5\d)$/);
    assert.equal(timeBtn(doc, "10+0").getAttribute("aria-pressed"), "true");
    assert.equal(timeBtn(doc, "5+0").getAttribute("aria-pressed"), "false");
  });
});

describe("flag fall ends the match", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.9, time: "0+0" }); // coin lands on dama; 0+0 flags her first tick
    doc = env.document;
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the flopped side loses at once: flag band, winner, status", async () => {
    const fallen = await waitFor(() => !doc.getElementById("svd-win-band").hidden);
    assert.ok(fallen, "the flag band shows without any further taps");
    assert.equal(doc.getElementById("svd-band-text").textContent, "FLAG FALL");
    assert.equal(doc.getElementById("svd-win-band").dataset.side, "chess", "the side that did not flag wins");
    // T-119: the human's win arms the score moment, so the status banner
    // carries the initials entry instead of the plain win text.
    assert.equal(doc.getElementById("svd-status").dataset.tone, "score");
    const status = doc.getElementById("svd-status");
    assert.ok([...status.querySelectorAll("button")].some((b) => b.classList.contains("score-save-btn")),
      "the score-moment banner offers the initials entry");
    assert.equal(onSide(doc), null, "no side ticks once the flag fell");
    assert.equal(ms(doc, "dama"), "00:00");
  });

  it("New Match resets both clocks and clears the band", () => {
    doc.getElementById("svd-new-btn").click();
    assert.equal(doc.getElementById("svd-win-band").hidden, true, "band cleared");
    assert.equal(doc.getElementById("svd-status").dataset.tone, "active");
    assert.equal(ms(doc, "chess"), "00:00", "chess clock reset");
    assert.equal(ms(doc, "dama"), "00:00", "dama clock reset");
    assert.equal(onSide(doc), "dama", "the fresh coin flip ticks again (same fixed rng)");
  });
});