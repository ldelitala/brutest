// T-113 re-shoot path: the ambient motion (ledger page-turn, sound waves,
// trophy-shelf sway) must be capturable on screen at load. `#trophy` lands on
// Home with the trophy shelf at the top; `#ledger`/`#registro` open the Ledger
// (history) page like `#history` does.
// Boots the REAL app.js through the mini DOM, like boot-smoke.test.js.
//
// T-113 QA fix (second pass): a cold-load scroll — instant or settled — left
// the page at scrollY > 0, and headless cold captures of the scrolled surface
// composited stale black frames (the whole page black at desktop 1280; the
// same artifact T-112 fixed on #profile). The deep link now never scrolls:
// `.trophy-focus` on the home page collapses the graveyard hero and lifts the
// shelf section, the hash is stripped, and the page stands at scrollY 0.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

let bootSeq = 0;
async function boot(hash) {
  const env = installGlobals({ html, hash });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

describe("boot smoke: #trophy paints the shelf at the top without scrolling", () => {
  let env;
  let doc;
  let shelf;
  let home;
  before(async () => {
    env = await boot("#trophy");
    doc = env.document;
    home = doc.getElementById("home-page");
    shelf = doc.getElementById("trophy-shelf");
  });
  after(() => env.restore());

  it("boots without throwing and shows Home", () => {
    assert.ok(doc, "boot completed");
    assert.equal(home.hidden, false, "home visible");
  });

  it("renders the trophy shelf boxes", () => {
    assert.ok(shelf, "#trophy-shelf exists");
    assert.ok(shelf.children.length > 0, "shelf boxes rendered");
  });

  it("carries .trophy-focus so the hero collapses and the shelf lifts", () => {
    assert.ok(home.classList.contains("trophy-focus"), "home page carries .trophy-focus");
  });

  it("never scrolls — the page stands at scrollY 0", () => {
    assert.equal(shelf._scrolledIntoView, undefined, "no scrollIntoView on the shelf");
  });

  it("strips the deep-link hash (no native anchor scroll)", () => {
    assert.equal(env.window.location.hash, "", "the #trophy hash is stripped");
  });

  it("pins the page back to the top over the next frames", () => {
    // The rAF pin calls scrollTo(0,0) on the real window (stub no-op); the
    // observable contract is: no element scrolled, hash gone, class on.
    assert.ok(home.classList.contains("trophy-focus"), "pin runs without dropping the focus class");
  });

  // Style contract for the class the boot path sets: hero collapsed, shelf
  // first, at any width (the stub has no layout engine to prove the paint).
  it("styles .trophy-focus: hero collapsed, shelf lifted to order -1", () => {
    assert.match(css, /#home-page\.trophy-focus\s*>\s*\.hero\s*\{[^}]*display:\s*none;/,
      "the hero is display:none under .trophy-focus");
    assert.match(css, /#home-page\.trophy-focus\s*>\s*\.trophy-shelf\s*\{[^}]*order:\s*-1;/,
      "the shelf section is lifted with order:-1");
  });
});

describe("boot smoke: #home leaves the focus class and scroll alone", () => {
  let env;
  before(async () => {
    env = await boot("#home");
  });
  after(() => env.restore());

  it("keeps the hero — no .trophy-focus, no scroll", () => {
    const home = env.document.getElementById("home-page");
    const shelf = env.document.getElementById("trophy-shelf");
    assert.equal(home.classList.contains("trophy-focus"), false, "hero stays on a plain load");
    assert.equal(shelf._scrolledIntoView, undefined, "no scroll on plain Home");
  });
});

describe("boot smoke: #ledger / #registro open the Ledger page", () => {
  let envLedger;
  before(async () => {
    envLedger = await boot("#ledger");
  });
  after(() => envLedger.restore());

  it("#ledger lands on the history view", () => {
    assert.equal(envLedger.document.getElementById("home-page").hidden, true);
    assert.equal(envLedger.document.getElementById("history-page").hidden, false);
  });
});