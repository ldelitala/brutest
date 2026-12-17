// Resume round-trip (DR-18 S-3): seed a mid-game Serpents slot, boot the app
// like a reload, and verify the Home Continue row and an exact restore —
// same board, same turn, same difficulty tier — plus the Discard clear.
// Mirrors the boot-smoke harness (real index.html through the mini DOM).

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { createSerpentsGame, legalMoves, applyMove, getStatus } from "../src/serpents.js";
import {
  createSerpSnapshot,
  SERP_SHOT_MOVES,
  parseSnapshot,
} from "../src/savegame.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

let bootSeq = 0;

// Script the canonical mid-game round: Bone (6,0)->(5,0), Blood (1,1)->(2,1),
// Bone (5,0)->(4,0), Blood (2,1)->(3,1), then Bone captures (4,0)x(3,1).
// Blood is to move; Bone owns cell 25 and blood is down to 15 pieces.
function midGameSave() {
  let g = { ...createSerpentsGame(), turn: "bone" };
  const moves = [];
  for (const [from, to] of [[48, 40], [9, 17], [40, 32], [17, 25], [32, 25]]) {
    const mv = legalMoves(g).find((m) => m.from === from && m.to === to);
    g = applyMove(g, mv);
    moves.push({ from: mv.from, to: mv.to });
  }
  return createSerpSnapshot({
    moves,
    streaks: { X: 2, O: 0 },
    tier: "hard",
    turn: g.turn, // "blood"
    startingPlayer: "bone",
  });
}

async function bootWithSave() {
  const env = installGlobals({ html, hash: "" });
  env.window.localStorage.setItem("brutest-save-serp", JSON.stringify(midGameSave()));
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

// Boot on a deep link with an optional pre-set slot ("#serp-save" shot path).
async function bootHashed({ hash = "", seed = undefined } = {}) {
  const env = installGlobals({ html, hash });
  // Queue rAF callbacks: the deep-link reveal waits for the first paint, and
  // the stub's default rAF schedules but never runs, so the test flushes.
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
  if (seed !== undefined) {
    env.window.localStorage.setItem("brutest-save-serp", seed);
  }
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

function boardCells(doc) {
  const board = doc.getElementById("serp-board");
  return board ? [...board.children].filter((c) => c.classList.contains("cell")) : [];
}

function cellPieces(cells) {
  // Piece classes per cell, as rendered ("bone"/"blood"/"").
  return cells.map((cell) => [...cell.children].map((p) => p.className).join(" "));
}

async function waitFor(pred, ms = 3500) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return pred();
}

describe("Serpents save & resume: the Continue row and an exact restore", () => {
  let env;
  let doc;
  before(async () => {
    env = await bootWithSave();
    doc = env.document;
  });
  after(async () => {
    // Let the bot reply scheduled by the last tap settle before the global
    // stubs go away (its timer would otherwise fire into a dead document).
    await waitFor(() => doc.getElementById("serp-chip-turn").textContent === "Bone");
    await new Promise((r) => setTimeout(r, 50));
    env.restore();
  });

  it("a seeded serp slot shows the Serpents row on Home (and only it)", () => {
    const games = doc.getElementById("saved-games");
    assert.equal(games.hidden, false, "the saved-games section is visible");
    assert.equal(doc.getElementById("saved-serp").hidden, false, "saved-serp row visible");
    assert.equal(doc.getElementById("saved-ttt").hidden, true, "no ttt row");
    assert.equal(doc.getElementById("saved-cf4").hidden, true, "no cf4 row");
    assert.equal(doc.getElementById("saved-oth").hidden, true, "no oth row");
  });

  it("Continue opens the game with the exact saved board and the bot to move", async () => {
    doc.getElementById("continue-serp").click();
    assert.equal(doc.getElementById("game-serp").hidden, false, "Serpents view showing");
    assert.equal(doc.getElementById("home-page").hidden, true, "home hidden");
    // Blood (the bot) owned the saved turn: its reply runs on its own.
    assert.equal(doc.getElementById("serp-chip-bone").textContent, "16", "bone pieces intact");
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "15", "the scripted capture survived");
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Blood", "saved turn was Blood");
    const replied = await waitFor(
      () => doc.getElementById("serp-chip-turn").textContent === "Bone",
    );
    assert.ok(replied, "the bot resumed its turn unaided");
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "15", "no phantom captures");
    // The captured cell stays empty and the capturing bone piece on cell 25.
    const cells = boardCells(doc);
    assert.match(cellPieces(cells)[25], /piece bone/, "bone piece sits on cell 25");
    assert.equal(cellPieces(cells)[33], "", "cell 33 (old blood spot) is empty");
  });

  it("the resumed round keeps its difficulty tier", () => {
    const btns = doc.querySelectorAll("#serp-difficulty .diff-btn");
    const hard = btns.find((b) => b.dataset && b.dataset.tier === "hard");
    const easy = btns.find((b) => b.dataset && b.dataset.tier === "easy");
    assert.equal(hard.getAttribute("aria-pressed"), "true", "hard tier restored");
    assert.equal(easy.getAttribute("aria-pressed"), "false", "easy not pressed");
    assert.equal(
      env.window.localStorage.getItem("brutest-diff-serp"), "hard",
      "the tier persisted for the next visit",
    );
  });

  it("the resumed streak shows on the HUD", () => {
    const chip = doc.getElementById("serp-chip-streak");
    assert.equal(chip.hidden, false, "streak chip visible at x2");
    assert.match(chip.textContent, /Streak ×2/);
  });

  it("a resumed round plays on: bone taps a legal move", async () => {
    boardCells(doc)[49].click(); // select (6,1) — (6,0) is empty: it advanced in the scripted round
    // Re-query after the selection re-render: only the fresh cells light up.
    const cells = boardCells(doc);
    assert.ok(cells[41].classList.contains("legal"), "destination highlighted");
    cells[41].click(); // move
    assert.equal(doc.getElementById("serp-chip-bone").textContent, "16", "no captures for bone yet");
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Blood", "turn flipped to Blood");
  });

  it("Home keeps the row while the round runs; Discard tugs under .clutch, clears without it", () => {
    doc.getElementById("serp-home-btn").click();
    assert.equal(doc.getElementById("saved-serp").hidden, false, "row visible while the round runs");
    // DR-20 S-4: under `.clutch` the guard tugs the row back and the round
    // stays; drop the class and Discard returns to plain behaviour.
    const row = doc.getElementById("saved-serp");
    doc.getElementById("discard-serp").click();
    assert.ok(row.classList.contains("tug"), "the guard tugs the row back");
    assert.equal(row.hidden, false, "the row persists under .clutch");
    assert.ok(
      env.window.localStorage.getItem("brutest-save-serp"),
      "the slot survives the tug",
    );
    doc.getElementById("saved-games").classList.remove("clutch");
    doc.getElementById("discard-serp").click();
    assert.equal(row.hidden, true, "row cleared on plain Discard");
    assert.equal(
      env.window.localStorage.getItem("brutest-save-serp"), null,
      "the slot is gone from storage",
    );
  });
});

// The "#serp-save" re-shoot path: booting on the deep link seeds the canned
// mid-game round when no slot exists, lands on Home, and the Continue row is
// on screen — the S-3 acceptance view without playing a round first.
describe("#serp-save deep link: the Continue row on screen straight away", () => {
  let env;
  let doc;
  before(async () => {
    env = await bootHashed({ hash: "#serp-save" });
    doc = env.document;
  });
  after(async () => {
    await waitFor(() => doc.getElementById("serp-chip-turn").textContent === "Bone");
    await new Promise((r) => setTimeout(r, 50));
    env.restore();
  });

  it("seeds the slot on an empty browser and shows the saved-serp row on Home", () => {
    assert.equal(doc.getElementById("home-page").hidden, false, "Home is the landing view");
    const games = doc.getElementById("saved-games");
    assert.equal(games.hidden, false, "the saved-games section is visible");
    assert.equal(doc.getElementById("saved-serp").hidden, false, "saved-serp row visible");
    assert.equal(doc.getElementById("saved-oth").hidden, true, "no other rows");
    const snap = parseSnapshot(env.window.localStorage.getItem("brutest-save-serp"));
    assert.ok(snap, "a valid serp snapshot was seeded");
    assert.equal(snap.tier, "hard");
    assert.deepEqual(snap.moves, SERP_SHOT_MOVES);
  });

  it("scrolls the hub to the saved-games section after the settle", async () => {
    const games = doc.getElementById("saved-games");
    assert.ok(!games._scrolledIntoView, "no scroll before the reveal settles (cold captures rendered black)");
    await new Promise((r) => setTimeout(r, 300)); // outlasts REVEAL_SETTLE_MS
    env.flushRaf(); // first frame
    env.flushRaf(); // reveal frame
    assert.ok(games._scrolledIntoView, "the section was scrolled into view after the settle");
    assert.equal(games._scrolledIntoView.block, "center", "centred, not flush to an edge");
  });

  it("the seeded round replays to an in-progress match on Blood's turn", () => {
    const snap = parseSnapshot(env.window.localStorage.getItem("brutest-save-serp"));
    let g = createSerpentsGame();
    for (const mv of snap.moves) {
      const legal = legalMoves(g).find((m) => m.from === mv.from && m.to === mv.to);
      assert.ok(legal, `move ${mv.from}->${mv.to} is legal`);
      g = applyMove(g, legal);
    }
    const status = getStatus(g);
    assert.equal(status.winner, null, "the round is still open");
    assert.equal(g.turn, snap.turn, "the replay lands on the stored turn");
    assert.deepEqual(status.counts, { bone: 16, blood: 15 }, "the scripted capture happened");
  });

  it("Continue on the seeded row resumes the exact match", async () => {
    doc.getElementById("continue-serp").click();
    assert.equal(doc.getElementById("game-serp").hidden, false, "Serpents view showing");
    assert.equal(doc.getElementById("serp-chip-bone").textContent, "16", "bone pieces intact");
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "15", "blood lost one piece");
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Blood", "saved turn was Blood");
    const replied = await waitFor(
      () => doc.getElementById("serp-chip-turn").textContent === "Bone",
    );
    assert.ok(replied, "the bot resumed its turn unaided");
  });
});

describe("the Continue-row scroll is scoped to the deep link", () => {
  it("a plain Home boot leaves the scroll alone", async () => {
    const env = await bootHashed({ hash: "" });
    const doc = env.document;
    try {
      assert.equal(doc.getElementById("home-page").hidden, false, "Home is the landing view");
      assert.equal(
        doc.getElementById("saved-games")._scrolledIntoView, undefined,
        "no reveal scroll without #serp-save",
      );
    } finally {
      env.restore();
    }
  });
});

describe("#serp-save never clobbers a real saved round", () => {
  it("an existing slot survives the seed", async () => {
    const own = createSerpSnapshot({
      moves: SERP_SHOT_MOVES,
      streaks: { X: 7, O: 7 },
      tier: "easy",
      turn: "blood",
      startingPlayer: "bone",
    });
    const seedJson = JSON.stringify(own);
    const env = await bootHashed({ hash: "#serp-save", seed: seedJson });
    const doc = env.document;
    try {
      assert.equal(
        env.window.localStorage.getItem("brutest-save-serp"), seedJson,
        "the real slot is untouched, not the shot seed",
      );
      assert.equal(doc.getElementById("saved-serp").hidden, false, "its row shows anyway");
    } finally {
      env.restore();
    }
  });
});