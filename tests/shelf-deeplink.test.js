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
// Outlasts the app's REVEAL_SETTLE_MS (220ms) so the settle timer has fired.
const REVEAL_SETTLE_TEST_MS = 300;

let bootSeq = 0;
async function boot(hash, opts = {}) {
  const env = installGlobals({ html, hash });
  if (opts.queuedRaf) {
    // Queue rAF callbacks instead of running them, so the test controls when
    // "after first paint" happens (the stub default schedules but never runs).
    env.window._rafQueue = [];
    env.window.requestAnimationFrame = (fn) => {
      env.window._rafQueue.push(fn);
      return env.window._rafQueue.length;
    };
    env.flushRaf = () => {
      const q = env.window._rafQueue;
      env.window._rafQueue = [];
      for (const fn of q) fn(16);
    };
  }
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

describe("boot smoke: #trophy scrolls the trophy shelf on screen", () => {
  let env;
  let doc;
  let shelf;
  before(async () => {
    env = await boot("#trophy", { queuedRaf: true });
    doc = env.document;
    shelf = doc.getElementById("trophy-shelf");
  });
  after(() => env.restore());

  it("boots without throwing and shows Home", () => {
    assert.ok(doc, "boot completed");
    assert.equal(doc.getElementById("home-page").hidden, false, "home visible");
  });

  it("renders the trophy shelf boxes", () => {
    assert.ok(shelf, "#trophy-shelf exists");
    assert.ok(shelf.children.length > 0, "shelf boxes rendered");
  });

  // A cold capture (headless screenshots, first frame after load) rendered the
  // whole page black when the boot-time scrollIntoView landed in the cold-load
  // frame. The reveal must therefore wait: nothing scrolls during module eval;
  // the shelf is centred once the settle timer and the rAF frames have fired.
  it("does not scroll during module eval (before the settle)", () => {
    assert.equal(shelf._scrolledIntoView, undefined, "no scroll before the reveal settles");
  });

  it("scrolls the trophy shelf into view after the settle", async () => {
    await new Promise((r) => setTimeout(r, REVEAL_SETTLE_TEST_MS));
    env.flushRaf(); // first frame
    env.flushRaf(); // reveal frame
    assert.ok(shelf._scrolledIntoView, "scrollIntoView was called on the shelf");
    assert.equal(shelf._scrolledIntoView.block, "center", "shelf centred in the viewport");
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