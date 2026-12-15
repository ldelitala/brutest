import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

// Guards the Serpents cabinet end to end at the markup/wiring level: the home
// hub tile + difficulty row, the game page (HUD, board, win band), and the
// deep link that opens the board straight away ("#serp") so a review link or a
// screenshot lands on the game, not on the home intro.
describe("Serpents cabinet — hub, page and deep link", () => {
  it("home hub carries a Serpents tile with a difficulty row", () => {
    assert.match(html, /id="tile-serp"/, "hub tile exists");
    assert.match(html, /Serp<em>ents<\/em>/, "tile is titled Serpents");
    const diff = html.match(/<div id="serp-difficulty"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(diff, "hub difficulty row exists");
    for (const tier of ["easy", "medium", "hard"]) {
      assert.ok(diff[1].includes(`data-tier="${tier}"`), `hub offers the ${tier} tier`);
    }
  });

  it("the game page renders HUD chips, the board and a win band", () => {
    const page = html.match(/<section id="game-serp"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/);
    assert.ok(page, "Serpents game page exists");
    const body = page[0];
    for (const id of ["serp-chip-turn", "serp-chip-bone", "serp-chip-blood", "serp-chip-streak"]) {
      assert.ok(body.includes(`id="${id}"`), `${id} chip exists`);
    }
    assert.ok(body.includes('id="serp-board"'), "board container exists");
    assert.ok(body.includes('id="serp-win-band"'), "win band exists");
    assert.match(body, /id="serp-new-battle-btn"/, "rematch control exists");
  });

  it("the game page starts hidden, so Home is the first screen", () => {
    const page = html.match(/<section id="game-serp"[^>]*>/)[0];
    assert.match(page, /\bhidden\b/, "Serpents page is hidden until opened");
  });

  it("board pieces and goal bands are styled like the mockup", () => {
    assert.match(css, /\.piece\.bone/, "bone disc styled");
    assert.match(css, /\.piece\.blood/, "blood disc styled");
    assert.match(css, /\.cell-serp\.goal-blood/, "blood goal band styled");
    assert.match(css, /\.cell-serp\.goal-bone/, "bone goal band styled");
    assert.match(css, /\.cell-serp\.sel/, "selected cell styled");
    assert.match(css, /\.cell-serp\.cap/, "capture cell styled");
    assert.match(css, /\.serp-wrap \.win-band/, "win band styled");
  });

  it("the app registers the serp view, its tile and its deep-link aliases", () => {
    assert.match(appSource, /\{ id: "serp", type: "game" \}/, "serp view registered");
    assert.match(appSource, /serp: gameSerp/, "serp view maps to the game page");
    assert.match(appSource, /tileSerp\.addEventListener\("click"/, "tile opens the game");
    assert.match(appSource, /viewFromHash\(window\.location\.hash, navViews\)/, "boot hash deep-link applied");
    assert.match(appSource, /setDifficulty\("serp", tier\)/, "tier choice persists");
    assert.match(appSource, /getDifficulty\("serp"\)/, "booted tier is read back");
  });

  it("the bot tier row on the hub is the only tier picker for Serpents", () => {
    // The tier lives on Home per the mockup; the game page points at it.
    assert.match(html, /The bot tier lives on Home/, "game page says where the tier lives");
    const page = html.match(/<section id="game-serp"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/)[0];
    assert.ok(!page.includes('id="serp-difficulty"'), "no duplicate tier row on the game page");
  });
});