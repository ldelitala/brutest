// Source-contract checks for the DR-14 S-1 high-score moment (repo convention:
// static file assertions like demo-ui.test.js — app.js is a browser module).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

describe("DR-14 S-1 score moment wiring (source contract)", () => {
  it("imports the highscores store into app.js", () => {
    assert.ok(app.includes('from "./highscores.js"'), "app.js imports ./highscores.js");
    for (const fn of ["readHighScores", "writeHighScores", "scoreFor", "qualifies", "insertScore", "sanitizeInitials"]) {
      assert.ok(app.includes(fn), `app.js references ${fn}`);
    }
  });

  it("loads the store at boot and keeps a round-end score moment state", () => {
    assert.ok(app.includes("let highScores = readHighScores();"), "module-level highScores loaded at boot");
    assert.ok(app.includes("let scoreMoment = null;"), "scoreMoment state exists");
  });

  it("calls maybeScoreMoment from all three round-end paths", () => {
    assert.match(app, /recordHighScore\("ttt"[\s\S]{0,120}maybeScoreMoment\("ttt"/);
    assert.match(app, /recordHighScore\("cf4"[\s\S]{0,120}maybeScoreMoment\("cf4"/);
    assert.match(app, /recordHighScore\("oth"[\s\S]{0,120}maybeScoreMoment\("oth"/);
  });

  it("scores Othello rounds by the human's final disc count", () => {
    assert.ok(app.includes('maybeScoreMoment("oth", othGame.winner ?? "draw", discCount(othGame.board, "X"))'));
  });

  it("shows the banner only for the matching game via data-tone=score", () => {
    for (const game of ["ttt", "cf4", "oth"]) {
      assert.ok(app.includes(`scoreMoment.game === "${game}"`), `render checks scoreMoment for ${game}`);
    }
    assert.ok(app.includes('renderScoreMoment'), "a shared renderScoreMoment helper builds the UI");
  });

  it("builds a maxlength-3 auto-uppercase initials input with Save and Cancel", () => {
    assert.ok(app.includes("input.maxLength = 3"), "initials input is capped at 3 characters");
    assert.ok(app.includes("sanitizeInitials(input.value)"), "input is sanitized/uppercased");
    assert.ok(app.includes("sanitizeInitials(initialsOf(identity))"), "input prefills from the identity");
    assert.ok(app.includes('"score-save-btn"'), "Save button exists");
    assert.ok(app.includes('"score-cancel-btn"'), "Cancel button exists");
  });

  it("commits and persists only on Save with non-empty initials", () => {
    assert.ok(app.includes("insertScore(highScores[game]"), "Save inserts into the game's table");
    assert.ok(app.includes("writeHighScores(highScores)"), "Save persists the board");
    assert.match(app, /if \(initials && moment\)/, "empty initials write nothing");
  });

  it("clears the moment on new rounds so it never persists into the next game", () => {
    const clears = app.split("scoreMoment = null;").length - 1;
    assert.ok(clears >= 5, `scoreMoment cleared in start/new/reset handlers (found ${clears})`);
  });

  it("styles the score tone and the initials entry", () => {
    assert.ok(css.includes('.status-banner[data-tone="score"]'), "score tone styled");
    assert.ok(css.includes(".score-initials-input"), "initials input styled");
    assert.ok(css.includes(".score-save-btn"), "Save button styled");
  });

  it("styles the score moment inside the zombie banner too", () => {
    assert.ok(css.includes('.zom-banner[data-tone="score"]'), "zom banner carries the gold score tone");
    assert.match(css, /\n\.score-initials-input \{/, "initials input rule stands alone (not .status-banner only)");
    assert.match(css, /\n\.score-save-btn,/, "Save/Cancel rule stands alone (not .status-banner only)");
  });
});