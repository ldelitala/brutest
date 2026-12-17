// S-3 The Bot — UI half (DR-21): the real app booted on "#vsd" through the
// mini DOM. The Bot/Pass & Play toggle persists under its own storage key;
// in Bot mode (human = Chess, bot = Draughts) the bot never moves on the
// human's turn and returns the turn after its ~500ms move; a finished bot
// match writes a high-score row carrying the game name, a finished Pass &
// Play match writes none.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { SVD_MODE_KEY } from "../src/svd-mode.js";
import { SVD_TIME_KEY } from "../src/svd-clock.js";
import { t } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

let bootSeq = 0;
async function boot({ flipValue = 0.2, time, mode } = {}) {
  const savedRandom = Math.random;
  Math.random = () => flipValue;
  const env = installGlobals({ html, hash: "#vsd" });
  env.restoreRandom = () => {
    Math.random = savedRandom;
  };
  if (time !== undefined) env.window.localStorage.setItem(SVD_TIME_KEY, time);
  if (mode !== undefined) env.window.localStorage.setItem(SVD_MODE_KEY, mode);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => [...doc.getElementById("svd-board").children].filter((c) => c.classList.contains("cell"));
const turnChip = (doc) => doc.getElementById("svd-chip-turn").textContent;
const moveChip = (doc) => doc.getElementById("svd-chip-move").textContent;
const modeBtn = (doc, m) =>
  doc.querySelectorAll("#svd-mode .mode-btn").find((b) => b.dataset.mode === m);
const label = () => t("game.svd");
// The stub keeps tr.innerHTML as a string (no child elements), so the row is
// located by its markup: the game-name cell plus the win/empty cells.
const rowHtml = (doc) =>
  [...doc.querySelectorAll("#highscore-body tr")]
    .map((tr) => tr.innerHTML)
    .find((h) => h.includes(`<td class="hs-game">${label()}</td>`));

async function waitFor(pred, msTimeout = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < msTimeout) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

describe("the mode toggle switches Bot / Pass & Play and persists", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot();
    doc = env.document;
  });
  after(() => {
    env.restore();
    env.restoreRandom();
  });

  it("Bot is the default mode", () => {
    assert.equal(modeBtn(doc, "bot").getAttribute("aria-pressed"), "true");
    assert.equal(modeBtn(doc, "pnp").getAttribute("aria-pressed"), "false");
  });

  it("tapping Pass & Play stores the choice and lights its button", () => {
    modeBtn(doc, "pnp").click();
    assert.equal(env.window.localStorage.getItem(SVD_MODE_KEY), "pnp", "persisted for the next visit");
    assert.equal(modeBtn(doc, "pnp").getAttribute("aria-pressed"), "true");
    assert.equal(modeBtn(doc, "bot").getAttribute("aria-pressed"), "false");
  });

  it("a remembered Pass & Play survives the next visit", async () => {
    const env2 = await boot({ mode: "pnp" });
    assert.equal(modeBtn(env2.document, "pnp").getAttribute("aria-pressed"), "true");
    env2.restore();
    env2.restoreRandom();
  });
});

describe("the bot moves after the human, never on the human's turn", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.2 }); // chess (the human) opens
    doc = env.document;
  });
  after(() => {
    env.restore();
    env.restoreRandom();
  });

  it("the human's tap applies at once; the bot has not moved yet", () => {
    const board = cells(doc);
    board[idx(6, 0)].click(); // chess pawn r6c0 selects
    board[idx(5, 0)].click(); // steps to r5c0
    assert.equal(moveChip(doc), "2", "only the human move landed so far");
    assert.equal(turnChip(doc), "Draughts", "the bot's turn is up");
    assert.match(doc.getElementById("svd-status").textContent, /thinks|moving/i, "the bot status shows");
  });

  it("a human tap during the bot turn changes nothing", async () => {
    const board = cells(doc);
    board[idx(5, 0)].click(); // tap while the bot owns the turn
    assert.equal(moveChip(doc), "2", "the tap was ignored");
    await waitFor(() => turnChip(doc) === "Chess");
    assert.equal(moveChip(doc), "3", "the bot completed exactly one move");
    assert.equal(turnChip(doc), "Chess", "the turn returned to the human");
  });

  it("a bot-owned coin flip is answered by the bot", async () => {
    const env2 = await boot({ flipValue: 0.9 }); // dama (the bot) opens
    const doc2 = env2.document;
    const moved = await waitFor(() => turnChip(doc2) === "Chess");
    assert.ok(moved, "the bot opens and hands the turn back");
    assert.equal(moveChip(doc2), "2");
    env2.restore();
    env2.restoreRandom();
  });
});

describe("a finished bot match lands on the high-score board", () => {
  let env;
  let doc;
  before(async () => {
    // Bot opens (dama) at 0+0: her flag falls first tick — the human (Chess) wins.
    env = await boot({ flipValue: 0.9, time: "0+0" });
    doc = env.document;
    await waitFor(() => !doc.getElementById("svd-win-band").hidden);
  });
  after(() => {
    env.restore();
    env.restoreRandom();
  });

  it("the game ends and a row carries the game name and the win", () => {
    assert.equal(doc.getElementById("svd-win-band").dataset.side, "chess");
    const row = rowHtml(doc);
    assert.ok(row, `the "${label()}" row exists on the board`);
    assert.match(row, /hs-wins">1</, "the human's win is banked");
  });
});

describe("a finished Pass & Play match records nothing", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.9, time: "0+0", mode: "pnp" });
    doc = env.document;
    await waitFor(() => !doc.getElementById("svd-win-band").hidden);
  });
  after(() => {
    env.restore();
    env.restoreRandom();
  });

  it("the game ends with no win on the board", () => {
    assert.equal(doc.getElementById("svd-win-band").dataset.side, "chess");
    const row = rowHtml(doc);
    assert.ok(row, "the row is still listed");
    assert.match(row, /hs-empty/, "and stays empty");
    const body = doc.getElementById("highscore-body");
    assert.ok(
      [...body.children].every((tr) => !tr.innerHTML.includes("hs-wins")),
      "no win anywhere on the board",
    );
  });
});

function idx(r, c) {
  return r * 8 + c;
}