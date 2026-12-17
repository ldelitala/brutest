// Render-count guard (T-97): a bot-mode move tap must rebuild the Serpents
// board EXACTLY once. serpPlay used to call serpBotTurn() (which renders the
// thinking state) and then serpRender() again — two full 64-cell rebuilds per
// move. The fix: serpBotTurn() reports whether it rendered, and the callers
// skip the trailing serpRender() when it did.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { createSerpentsGame, legalMoves } from "../src/serpents.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

let bootSeq = 0;

async function boot(hash) {
  const env = installGlobals({ html, hash });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

// Count board rebuilds: serpRender() clears the board with innerHTML = "".
function countResets(el) {
  let n = 0;
  const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "innerHTML");
  Object.defineProperty(el, "innerHTML", {
    configurable: true,
    get: desc.get,
    set(v) {
      if (v === "") n++;
      desc.set.call(el, v);
    },
  });
  return () => n;
}

function boardCells(doc) {
  const board = doc.getElementById("serp-board");
  return [...board.children].filter((c) => c.classList.contains("cell"));
}

// Let a scheduled bot move fire before the globals are restored, or the
// deferred serpRender() runs against a torn-down DOM.
async function settleBotTurn(doc) {
  const t0 = Date.now();
  while (doc.getElementById("serp-chip-turn").textContent !== "Bone" && Date.now() - t0 < 3500) {
    await new Promise((r) => setTimeout(r, 100));
  }
}

// Opening Bone move: first legal advance from the bottom rows.
function openingBoneMove() {
  const g = { ...createSerpentsGame(), turn: "bone" };
  const mv = legalMoves(g)[0];
  assert.ok(mv, "opening Bone move exists");
  return mv;
}

describe("Serpents render count — one board rebuild per move tap", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("bot mode: the move tap rebuilds the board exactly once", async () => {
    const mv = openingBoneMove();
    const getRenders = countResets(doc.getElementById("serp-board"));
    boardCells(doc)[mv.from].click(); // select (render, not counted)
    const before = getRenders();
    boardCells(doc)[mv.to].click(); // move: serpPlay -> serpBotTurn (renders)
    assert.equal(getRenders() - before, 1, "one rebuild: the bot's thinking render");
    await settleBotTurn(doc);
  });
});

describe("Serpents render count — Pass & Play still renders once", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp-pnp");
    doc = env.document;
  });
  after(() => env.restore());

  it("P&P: the move tap rebuilds the board exactly once (no bot)", () => {
    const mv = openingBoneMove(); // P&P opens with Bone: identity view
    const getRenders = countResets(doc.getElementById("serp-board"));
    boardCells(doc)[mv.from].click(); // select
    const before = getRenders();
    boardCells(doc)[mv.to].click(); // move: no bot scheduled
    assert.equal(getRenders() - before, 1, "one rebuild for the human move");
  });
});

describe("Serpents render count — rematch round with Blood opening", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("flip round (Blood first): the round start rebuilds the board once", async () => {
    // The running round opened with Bone; Rematch flips, so Blood opens and
    // serpBotTurn renders the thinking state — the start must not render again.
    const getRenders = countResets(doc.getElementById("serp-board"));
    doc.getElementById("serp-new-battle-btn").click();
    assert.equal(getRenders(), 1, "one rebuild for the flipped round start");
    await settleBotTurn(doc);
  });
});