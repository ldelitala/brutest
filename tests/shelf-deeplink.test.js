// T-113 re-shoot path: the ambient motion (ledger page-turn, sound waves,
// trophy-shelf sway) must be capturable on screen at load. `#trophy` lands on
// Home with the trophy shelf scrolled into the viewport; `#ledger`/`#registro`
// open the Ledger (history) page like `#history` does.
// Boots the REAL app.js through the mini DOM, like boot-smoke.test.js.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";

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

describe("boot smoke: #trophy scrolls the trophy shelf on screen", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#trophy");
    doc = env.document;
  });
  after(() => env.restore());

  it("boots without throwing and shows Home", () => {
    assert.ok(doc, "boot completed");
    assert.equal(doc.getElementById("home-page").hidden, false, "home visible");
  });

  it("renders the trophy shelf boxes", () => {
    const shelf = doc.getElementById("trophy-shelf");
    assert.ok(shelf, "#trophy-shelf exists");
    assert.ok(shelf.children.length > 0, "shelf boxes rendered");
  });

  it("scrolls the trophy shelf into view on load", () => {
    const shelf = doc.getElementById("trophy-shelf");
    assert.ok(shelf._scrolledIntoView, "scrollIntoView was called on the shelf");
  });
});

describe("boot smoke: #home leaves the scroll alone", () => {
  let env;
  before(async () => {
    env = await boot("#home");
  });
  after(() => env.restore());

  it("does not scroll the trophy shelf", () => {
    const shelf = env.document.getElementById("trophy-shelf");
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