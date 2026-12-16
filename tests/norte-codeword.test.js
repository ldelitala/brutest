// DR-20 S-2 — the `norte` codeword. Unit: the ring buffer (case-insensitive,
// caps at 5, one stray char breaks it). Booted DOM: guards (text field, game
// view), the .moonred + .bleed classes on match, removal after ~3 s (mock
// timers), and the immediate re-arm so a second `norte` replays.

import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { createCodeword } from "../src/sparks.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

function spell(cw, word) {
  for (const ch of word) cw.push(ch); // every() would short-circuit on the first non-match
}

describe("DR-20 S-2 — codeword ring buffer (src/sparks.js)", () => {
  it("n-o-r-t-e matches and fires onMatch", () => {
    let hits = 0;
    const cw = createCodeword({ onMatch: () => hits++ });
    for (const ch of "norte") assert.equal(cw.push(ch), ch === "e");
    assert.equal(hits, 1);
  });

  it("is case-insensitive", () => {
    let hits = 0;
    const cw = createCodeword({ onMatch: () => hits++ });
    spell(cw, "NOrTe");
    assert.equal(hits, 1);
  });

  it("one stray char breaks it", () => {
    let hits = 0;
    const cw = createCodeword({ onMatch: () => hits++ });
    spell(cw, "norxe"); // x stands in for t
    assert.equal(hits, 0);
    spell(cw, "rte"); // n-o-r-x-e-t... window never spells norte
    assert.equal(hits, 0, "stale prefix still blocked");
    cw.reset();
    spell(cw, "norte");
    assert.equal(hits, 1, "re-arms after reset");
  });

  it("buffers at most 5 chars and ignores non-letters", () => {
    const cw = createCodeword();
    for (const ch of "brutes") cw.push(ch);
    cw.push("!");
    cw.push(" ");
    assert.ok(cw.buffer.length <= 5, "capped at the word length");
    assert.equal(cw.buffer, "rutes", "only letters ever enter the buffer");
  });
});

describe("DR-20 S-2 — codeword on the booted shell", () => {
  async function boot() {
    const { installGlobals } = await import("./dom-stub.js");
    const env = installGlobals({ html });
    const url = new URL("../src/app.js", import.meta.url);
    url.searchParams.set("boot", "codeword-" + ++bootSeq);
    await import(url.href);
    return env;
  }
  let bootSeq = 0;

  it("typing n-o-r-t-e on Home raises the moon and the bleed, then settles at ~3 s", async (t) => {
    const env = await boot();
    const doc = env.document;
    const hero = doc.querySelector(".hero");
    const logo = doc.getElementById("logo");
    try {
      mock.timers.enable({ apis: ["setTimeout"] });
      const type = (word) => {
        for (const key of word) env.window._fire("keydown", { key });
      };
      type("norte");
      assert.ok(hero.classList.contains("moonred"), ".moonred on the hero");
      assert.ok(logo.classList.contains("bleed"), ".bleed on the logo");
      mock.timers.tick(2999);
      assert.ok(hero.classList.contains("moonred"), "still up just under 3 s");
      mock.timers.tick(1);
      assert.ok(!hero.classList.contains("moonred"), "settles after ~3 s");
      assert.ok(!logo.classList.contains("bleed"), "logo settles too");
      // Re-armed: a second word replays the delight.
      type("norte");
      assert.ok(hero.classList.contains("moonred"), "second match replays");
      mock.timers.tick(3000);
    } finally {
      mock.timers.reset();
      env.restore();
    }
  });

  it("ignores keys aimed at the profile-name text field", async () => {
    const env = await boot();
    const doc = env.document;
    const hero = doc.querySelector(".hero");
    const field = doc.getElementById("profile-name");
    assert.equal(field.tagName, "INPUT", "profile name is a text input");
    try {
      for (const key of "norte") env.window._fire("keydown", { key, target: field });
      assert.ok(!hero.classList.contains("moonred"), "typing inside the field is silent");
    } finally {
      env.restore();
    }
  });

  it("ignores the codeword while a game view is open", async () => {
    const env = await boot();
    const doc = env.document;
    const hero = doc.querySelector(".hero");
    const home = doc.getElementById("home-page");
    try {
      home.hidden = true; // a game page is up
      for (const key of "norte") env.window._fire("keydown", { key });
      assert.ok(!hero.classList.contains("moonred"), "no moon on a game page");
      home.hidden = false;
      for (const key of "norte") env.window._fire("keydown", { key });
      assert.ok(hero.classList.contains("moonred"), "back on Home it fires again");
    } finally {
      env.restore();
    }
  });
});