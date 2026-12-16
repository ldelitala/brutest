// DR-20 S-4 — Zombie clutch. A little zombie guard holds each saved round:
// tap the guard and it hands the round over (the same Continue handler as the
// row button), or hit Discard and watch it tug the row back — head pinned in
// screen space while the body pendulums off the neck. Prototype-first: the
// whole delight is gated on `.clutch` on #saved-games; drop the class and
// Discard returns to plain behaviour.
//
// Behaviour through the real index.html booted via the mini DOM (mirrors the
// serp-save-resume harness), plus a unit pass on initClutch for the
// reduced-motion and drop paths.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals, makeDocument } from "./dom-stub.js";
import { initClutch } from "../src/clutch.js";
import { SAVE_KEYS, createSnapshot } from "../src/savegame.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

let bootSeq = 0;

// Valid mid-round saves, one per game (shapes mirror savegame.test.js).
const SAVES = {
  "tic-tac-toe": () =>
    createSnapshot({
      game: "tic-tac-toe",
      moves: [0, 3, 1],
      scores: { X: 2, O: 1, draws: 0 },
      streaks: { X: 1, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "X",
    }),
  "connect-four": () =>
    createSnapshot({
      game: "connect-four",
      moves: [0, 1, 0],
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "X",
    }),
  "othello": () =>
    createSnapshot({
      game: "othello",
      moves: [19, 20],
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "O",
    }),
};

function seedSlot(env, game) {
  env.window.localStorage.setItem(SAVE_KEYS[game], JSON.stringify(SAVES[game]()));
}

async function boot({ games = ["tic-tac-toe", "connect-four", "othello"] } = {}) {
  const env = installGlobals({ html, hash: "" });
  for (const game of games) seedSlot(env, game);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

function guards(doc) {
  return ["saved-ttt", "saved-cf4", "saved-oth"].map((id) =>
    doc.getElementById(id).querySelector(".clutch-zed"),
  );
}

describe("Zombie clutch on the saved rows", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot();
    doc = env.document;
  });
  after(() => env.restore());

  it("the section is class-gated and every visible row carries a guard", () => {
    const games = doc.getElementById("saved-games");
    assert.ok(games.classList.contains("clutch"), "#saved-games holds .clutch");
    for (const rowId of ["saved-ttt", "saved-cf4", "saved-oth"]) {
      const row = doc.getElementById(rowId);
      assert.equal(row.hidden, false, `${rowId} visible`);
      const guard = row.querySelector(".clutch-zed");
      assert.ok(guard, `${rowId} has a .clutch-zed guard`);
      assert.equal(guard.getAttribute("aria-hidden"), "true", "guard is decorative");
      assert.ok(guard.querySelector(".gb"), `${rowId} guard body (.gb)`);
      assert.ok(guard.querySelector(".ghead"), `${rowId} stacked head (.ghead)`);
    }
  });

  it("a guard tap runs the same Continue handler — Tic-Tac-Toe", () => {
    const guard = doc.getElementById("saved-ttt").querySelector(".clutch-zed");
    guard.click();
    assert.equal(doc.getElementById("game-ttt").hidden, false, "ttt view showing");
    assert.equal(doc.getElementById("home-page").hidden, true, "home hidden");
    doc.getElementById("dock-home").click();
    assert.equal(doc.getElementById("home-page").hidden, false, "back home");
  });

  it("a guard tap runs the same Continue handler — Connect Four", () => {
    const guard = doc.getElementById("saved-cf4").querySelector(".clutch-zed");
    guard.click();
    assert.equal(doc.getElementById("game-cf4").hidden, false, "cf4 view showing");
    doc.getElementById("dock-home").click();
    assert.equal(doc.getElementById("home-page").hidden, false, "back home");
  });

  it("a guard tap runs the same Continue handler — Othello", () => {
    const guard = doc.getElementById("saved-oth").querySelector(".clutch-zed");
    guard.click();
    assert.equal(doc.getElementById("game-oth").hidden, false, "oth view showing");
    doc.getElementById("dock-home").click();
    assert.equal(doc.getElementById("home-page").hidden, false, "back home");
  });

  it("Discard tugs the row and the round persists", () => {
    const row = doc.getElementById("saved-ttt");
    doc.getElementById("discard-ttt").click();
    assert.ok(row.classList.contains("tug"), "the row plays the tug");
    assert.equal(row.hidden, false, "the row persists");
    assert.ok(
      env.window.localStorage.getItem(SAVE_KEYS["tic-tac-toe"]),
      "the saved round survives the tug",
    );
  });

  it("the tug re-arms: animationend drops it, the next Discard plays it again", () => {
    const row = doc.getElementById("saved-ttt");
    row.dispatch("animationend");
    assert.ok(!row.classList.contains("tug"), ".tug dropped when the tug ends");
    doc.getElementById("discard-ttt").click();
    assert.ok(row.classList.contains("tug"), "re-armed on the next Discard");
    row.dispatch("animationend");
  });

  it("dropping .clutch restores plain Discard and hides the guards", () => {
    const games = doc.getElementById("saved-games");
    games.classList.remove("clutch");
    doc.getElementById("discard-ttt").click();
    assert.ok(!doc.getElementById("saved-ttt").classList.contains("tug"), "no tug");
    assert.equal(doc.getElementById("saved-ttt").hidden, true, "plain discard clears");
    assert.equal(
      env.window.localStorage.getItem(SAVE_KEYS["tic-tac-toe"]),
      null,
      "the slot is gone",
    );
    // The guard markup stays, but the class gate hides all of it.
    assert.match(css, /\.clutch-zed\s*{[^}]*display:\s*none/, "guards hidden by default");
    assert.match(
      css,
      /#saved-games\.clutch \.clutch-zed/,
      "guards shown only under .clutch",
    );
  });
});

describe("initClutch units: the tug gate and reduced motion", () => {
  function clutchDoc() {
    const doc = makeDocument(html);
    return { doc, games: doc.getElementById("saved-games") };
  }

  it("tugRow consumes the discard under .clutch (no clear) and plays .tug", () => {
    const { games } = clutchDoc();
    const { tugRow } = initClutch(games, { reducedMotion: () => false });
    const row = games.querySelector("#saved-ttt");
    assert.equal(tugRow(row), true, "clutch consumes the discard");
    assert.ok(row.classList.contains("tug"), "the tug plays");
  });

  it("tugRow defers to plain discard once .clutch is dropped", () => {
    const { games } = clutchDoc();
    games.classList.remove("clutch");
    const { tugRow } = initClutch(games, { reducedMotion: () => false });
    const row = games.querySelector("#saved-ttt");
    assert.equal(tugRow(row), false, "the discard falls through");
    assert.ok(!row.classList.contains("tug"), "no tug without the class");
  });

  it("reduced motion: the tug and the swing are skipped, the round stays", () => {
    const { games } = clutchDoc();
    const { tugRow } = initClutch(games, { reducedMotion: () => true });
    const row = games.querySelector("#saved-ttt");
    row.hidden = false; // a live slot, visible before the tug
    assert.equal(tugRow(row), true, "still consumes the discard");
    assert.ok(!row.classList.contains("tug"), "no tug animation");
    assert.equal(row.hidden, false, "the row persists, just still");
    // Explicit reduced path in the CSS, not only the global kill switch.
    const reduceBlock = css.slice(css.indexOf("@media (prefers-reduced-motion"));
    assert.match(
      reduceBlock,
      /\.clutch-zed \.gb[\s\S]{0,200}animation:\s*none|\.saved-row\.tug[\s\S]{0,200}animation:\s*none/,
      "the clutch has its own reduced-motion path",
    );
  });

  it("guard taps land on the row's own Continue button per row", () => {
    const { doc, games } = clutchDoc();
    initClutch(games, {});
    let fired = null;
    doc.getElementById("continue-cf4").addEventListener("click", () => {
      fired = "cf4";
    });
    const guard = doc.getElementById("saved-cf4").querySelector(".clutch-zed");
    guard.click();
    assert.equal(fired, "cf4", "the guard runs the sibling Continue handler");
  });
});

describe("Zombie clutch CSS mechanics (public/styles.css)", () => {
  it("tug, neck-axis body swing, and the pinned head share one 2.6s alternate cycle", () => {
    assert.match(css, /\.saved-row\.tug\s*{[^}]*animation:\s*tug 2\.6s[^}]*alternate/, "row tug");
    assert.match(css, /translateX\(-3px\)/, "±3px travel");
    assert.match(css, /translateX\(3px\)/);
    assert.match(css, /@keyframes tug\s*{[\s\S]*?}/);
    // Body: ±6deg around the neck pivot, base sway stopped during the tug.
    assert.match(css, /guard-wob[^}]*|@keyframes guard-wob\s*{\s*from\s*{\s*transform:\s*rotate\(-6deg\)/);
    assert.match(css, /transform-origin:\s*58% 24%/);
    // Head: counter-translate cancels the row nudge exactly, plus a small tilt.
    assert.match(
      css,
      /@keyframes head-pin\s*{\s*from\s*{\s*transform:\s*translateX\(3px\) rotate\(1\.5deg\);?\s*}\s*to\s*{\s*transform:\s*translateX\(-3px\) rotate\(-1\.5deg\)/,
      "head pinned: counter-translate + own-axis tilt",
    );
    // Rest: idle feet-pivot sway under a pinned head.
    assert.match(css, /transform-origin:\s*50% 100%/);
    // No raw transform on the clone wrapper: the size rides --zs.
    assert.match(css, /\.clutch-zed\s*{[^}]*--zs|width:\s*calc\(54px \* var\(--zs/, "--zs sizing");
  });
});