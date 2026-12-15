// Boot smoke test: load the REAL public/index.html through the mini DOM and
// import the real src/app.js with a given location hash, the way a browser
// does on first paint. QA regression (T-82 bounce): the deep link #serp-pnp
// must land straight on the Pass & Play game — board, turn band, P&P mode —
// instead of leaving the home page up (which is what a boot-time throw or a
// routing gap produces).

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

// Import app.js once per environment: module-level state means one hash per
// process, so each suite boots through a cache-busted query string.
let bootSeq = 0;
async function boot(hash) {
  const env = installGlobals({ html, hash });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

function boardCells(doc) {
  const board = doc.getElementById("serp-board");
  return board ? board.children.filter((c) => c.classList.contains("cell")) : [];
}

describe("boot smoke: #serp-pnp deep link lands on the Pass & Play game", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp-pnp");
    doc = env.document;
  });
  after(() => env.restore());

  it("app.js boots on #serp-pnp without throwing", () => {
    assert.ok(doc, "boot completed (no exception during module evaluation)");
  });

  it("the Serpents game view is showing, not the home page", () => {
    const serp = doc.getElementById("game-serp");
    const home = doc.getElementById("home-page");
    assert.ok(serp, "#game-serp exists");
    assert.equal(serp.hidden, false, "Serpents view unhidden on boot");
    assert.equal(home.hidden, true, "home hidden on boot");
  });

  it("the board renders 8x8 cells", () => {
    assert.equal(boardCells(doc).length, 64, "64 cells rendered");
  });

  it("the Pass & Play turn band is visible with the opening side", () => {
    const band = doc.getElementById("serp-turn-band");
    assert.ok(band, "#serp-turn-band exists");
    assert.equal(band.hidden, false, "turn band visible in P&P");
    assert.equal(band.dataset.side, "bone", "Bone opens the round");
    assert.equal(doc.getElementById("serp-turn-side").textContent, "Bone");
  });

  it("the P&P mode button is pressed (two-human mode, no bot)", () => {
    const pnpBtn = doc.getElementById("serp-pnp-btn");
    assert.ok(pnpBtn, "#serp-pnp-btn exists");
    assert.equal(pnpBtn.getAttribute("aria-pressed"), "true", "P&P mode engaged");
  });
});

describe("boot smoke: #serp deep link lands on the game (bot mode default)", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("the Serpents view shows and home hides", () => {
    assert.equal(doc.getElementById("game-serp").hidden, false);
    assert.equal(doc.getElementById("home-page").hidden, true);
  });

  it("the board renders", () => {
    assert.equal(boardCells(doc).length, 64);
  });
});

describe("boot smoke: plain home boot still shows home", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("");
    doc = env.document;
  });
  after(() => env.restore());

  it("home shows, serp hidden, Serpents hub tile present", () => {
    assert.equal(doc.getElementById("home-page").hidden, false);
    assert.equal(doc.getElementById("game-serp").hidden, true);
    assert.ok(doc.getElementById("tile-serp"), "home hub carries the Serpents tile");
    assert.ok(doc.getElementById("serp-pnp-btn"), "Serpents card carries the Pass & Play button");
  });

  it("the hub Pass & Play control is a real link to the #serp-pnp deep link", () => {
    const pnpBtn = doc.getElementById("serp-pnp-btn");
    assert.equal(pnpBtn.tagName, "A", "Pass & Play is an anchor (followable link)");
    assert.equal(pnpBtn.getAttribute("href"), "#serp-pnp", "link targets the deep link");
  });

  it("clicking the hub Pass & Play link lands on the running game", () => {
    doc.getElementById("serp-pnp-btn").click();
    assert.equal(doc.getElementById("game-serp").hidden, false, "Serpents view showing");
    assert.equal(doc.getElementById("home-page").hidden, true, "home hidden");
    const band = doc.getElementById("serp-turn-band");
    assert.equal(band.hidden, false, "turn band visible");
    assert.equal(boardCells(doc).length, 64, "board rendered");
  });
});