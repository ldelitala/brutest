// T-119: the svd card on the Scores page. The real app boots on "#vsd" in Bot
// mode; the bot's flag falls and the human (Chess) wins — the round-end score
// moment arms, Save initials the row, and the Scores page shows the win under
// "Chess vs Draughts". The per-game Reset clears only that table. Also a
// storage round-trip: a stored svd table survives read/write.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { SVD_TIME_KEY } from "../src/svd-clock.js";
import { HIGHSCORES_KEY, scoreFor } from "../src/highscores.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

let bootSeq = 0;
async function boot() {
  const savedRandom = Math.random;
  Math.random = () => 0.9; // the bot (Dama) opens
  const env = installGlobals({ html, hash: "#vsd" });
  env.restoreRandom = () => {
    Math.random = savedRandom;
  };
  env.window.localStorage.setItem(SVD_TIME_KEY, "0+0");
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

async function waitFor(pred, msTimeout = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < msTimeout) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

const btns = (el) => el.querySelectorAll("button");
const rowsHtml = (body) => [...body.children].map((tr) => tr.innerHTML);

describe("a finished bot win reaches the svd table on the Scores page", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot();
    doc = env.document;
    await waitFor(() => !doc.getElementById("svd-win-band").hidden);
  });
  after(() => {
    env.restore();
    env.restoreRandom();
  });

  it("the round end arms the score moment in the svd banner", () => {
    const status = doc.getElementById("svd-status");
    const save = btns(status).find((b) => b.classList.contains("score-save-btn"));
    const input = status.querySelectorAll("input").find((i) => i.classList.contains("score-initials-input"));
    assert.ok(save, "the Save button renders for a qualifying win");
    assert.ok(input, "the initials input renders");
    input.value = "ABC";
    save.click();
  });

  it("Save persists the win under the svd table", () => {
    const stored = JSON.parse(env.window.localStorage.getItem(HIGHSCORES_KEY));
    assert.ok(Array.isArray(stored.svd) && stored.svd.length === 1, "one svd entry stored");
    assert.equal(stored.svd[0].initials, "ABC");
    assert.equal(stored.svd[0].score, scoreFor("svd", "X", 0));
  });

  it("the Scores page lists the win, and its Reset clears only svd", () => {
    doc.getElementById("scores-btn").click(); // -> the Scores page renders
    const body = doc.getElementById("scores-body-svd");
    assert.ok(body, "the svd table body exists on the page");
    const rows = rowsHtml(body);
    assert.equal(rows.length, 1, "the win row renders");
    assert.match(rows[0], /ABC/);

    // A second game keeps its own (empty) table untouched by the reset.
    const tttRows = rowsHtml(doc.getElementById("scores-body-ttt"));
    assert.match(tttRows.join(""), /hs-empty/, "ttt starts empty");

    doc.getElementById("scores-reset-svd").click();
    assert.match(rowsHtml(body).join(""), /hs-empty/, "the svd table empties");
    assert.equal(JSON.parse(env.window.localStorage.getItem(HIGHSCORES_KEY)).svd.length, 0,
      "the reset persists");
  });
});

describe("the svd table survives a storage round-trip", () => {
  it("readHighScores keeps a stored svd entry", async () => {
    const { readHighScores, insertScore } = await import("../src/highscores.js");
    const storage = { getItem: () => JSON.stringify({ svd: insertScore([], scoreFor("svd", "X", 0), "AB1") }) };
    const board = readHighScores(storage);
    assert.equal(board.svd.length, 1);
    assert.equal(board.svd[0].initials, "AB1");
  });
});