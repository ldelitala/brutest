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
import { createSerpentsGame, legalMoves, applyMove } from "../src/serpents.js";
import { createSerpSnapshot } from "../src/savegame.js";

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

function boardCells(doc) {
  const board = doc.getElementById("serp-board");
  return board ? board.children.filter((c) => c.classList.contains("cell")) : [];
}

function cellPieces(cells) {
  // Piece classes per cell, as rendered ("bone"/"blood"/"").
  return cells.map((cell) => cell.children.map((p) => p.className).join(" "));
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

  it("Home keeps the row while the round runs, and Discard clears it", () => {
    doc.getElementById("serp-home-btn").click();
    assert.equal(doc.getElementById("saved-serp").hidden, false, "row visible while the round runs");
    doc.getElementById("discard-serp").click();
    assert.equal(doc.getElementById("saved-serp").hidden, true, "row cleared on Discard");
    assert.equal(
      env.window.localStorage.getItem("brutest-save-serp"), null,
      "the slot is gone from storage",
    );
  });
});