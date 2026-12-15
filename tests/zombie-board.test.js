// Board render checks for Zombie City Sweep (DR-16 S-1). Same source-based
// DOM approach as the other board/skin tests: the markup, styles and app
// wiring must all line up.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const navSource = readFileSync(join(here, "..", "src", "nav.js"), "utf8");

describe("zombie board — markup and city skin", () => {
  it("home has a Zombie tile and the section renders a board", () => {
    assert.ok(html.includes('id="tile-zom"'), "home tile exists");
    assert.ok(html.includes('id="game-zom"'), "game section exists");
    assert.ok(html.includes('id="zom-board"'), "board element exists");
    assert.ok(html.includes('class="board board-zom"'), "board uses the zom grid");
  });

  it("closed blocks show buildings (roof + window grid), no antennas or water towers", () => {
    assert.ok(css.includes(".board-zom .bldg"), "building layer is styled");
    assert.ok(css.includes(".board-zom .roof"), "plain roof line is styled");
    assert.ok(css.includes(".board-zom .wins"), "window grid is styled");
    assert.match(appSource, /class="bldg"/, "app builds the skin");
    assert.ok(!/antenna|water.?tower/i.test(css), "no antennas or water towers");
  });

  it("opened numbers use the mockup's n1..n8 colors", () => {
    for (let n = 1; n <= 8; n++) {
      assert.ok(css.includes(`.board-zom .n${n}`), `n${n} color exists`);
    }
    assert.match(appSource, /"n" \+ n/, "app assigns the number class");
  });

  it("zombie cells use the rot silhouette with a plain border (no red ring)", () => {
    assert.ok(css.includes(".board-zom .cell.zom"), "zombie cell is styled");
    assert.match(appSource, /href="#zombie"/, "cells reuse the shared zombie svg");
    const zomRule = css.slice(css.indexOf(".board-zom .cell.zom {"));
    assert.ok(!/border:\s*[^;]*var\(--blood\)/.test(zomRule), "no red border on zombie cells");
  });

  it("zombies hide under their buildings while playing and surface when the run is over", () => {
    assert.match(appSource, /revealZombies && s\.zombies\.has\(i\)/, "svg only once revealed");
    assert.match(appSource, /const revealZombies = s\.status !== "playing"/, "reveal rides the status");
  });

  it("the zom grid sets its own rows (no stretch from .board's 3x96px)", () => {
    const rule = css.slice(css.indexOf(".board-zom {"), css.indexOf(".board-zom .cell {"));
    assert.match(rule, /grid-template-rows:/, ".board-zom defines grid-template-rows");
  });

  it("the control hint renders from the T table", () => {
    assert.match(appSource, /zomHintEl\.textContent = t\.hint/, "hint line is assigned");
  });

  it("flagged blocks show the pennant", () => {
    assert.ok(css.includes(".board-zom .cell.flag::after"), "pennant rule exists");
    assert.ok(css.includes("clip-path: polygon"), "pennant shape exists");
  });

  it("the fresh infection flashes", () => {
    assert.ok(css.includes(".board-zom .cell.new"), "flash class is styled");
    assert.ok(/@keyframes zom-rot/.test(css), "flash keyframes exist");
    assert.match(appSource, /s\.fresh\.has\(i\)/, "app marks the fresh cell");
  });

  it("all zom motion dies under prefers-reduced-motion", () => {
    const killIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
    assert.ok(killIdx > css.lastIndexOf("zom-rot"), "kill switch sits after the zom skin");
  });
});

describe("zombie board — HUD, banners and controls", () => {
  it("HUD chips are plain numbers: infection %, rumble-in, moves, blocks left", () => {
    assert.ok(html.includes('id="zom-inf"'), "infection chip exists");
    assert.ok(html.includes('id="zom-rumble-in"'), "rumble-in chip exists");
    assert.ok(html.includes('id="zom-moves"'), "moves chip exists");
    assert.ok(html.includes('id="zom-left"'), "blocks-left chip exists");
    const zomSection = html.slice(html.indexOf('id="game-zom"'), html.indexOf('id="history-page"'));
    assert.ok(!/\b(bar|meter|fill)\b/i.test(zomSection), "no infection bar element in the zom section");
    assert.match(appSource, /zomInfEl\.textContent = `\$\{zomInfectionPct\(s\)\}%`/, "infection is a plain % number");
  });

  it("win and lose banners carry the agreed strings", () => {
    assert.match(appSource, /won: "Città pulita!"/, "IT win banner");
    assert.match(appSource, /lost: "La città è caduta"/, "IT lose banner");
    assert.match(appSource, /won: "City cleared!"/, "EN win banner");
    assert.match(appSource, /lost: "The city has fallen"/, "EN lose banner");
    assert.ok(html.includes('id="zom-banner"'), "banner element exists");
    assert.ok(css.includes(".zom-banner.win h2"), "win banner turns rot");
  });

  it("flag mode toggles a .btn.on and long-press flags on touch", () => {
    assert.ok(html.includes('id="zom-flag-btn"'), "flag-mode button exists");
    assert.match(appSource, /zomFlagBtn\.classList\.toggle\("on"/, "flag mode lights the button");
    assert.match(appSource, /setTimeout\([\s\S]*?\}, 450\)/, "long-press waits at least 450ms");
    assert.match(appSource, /touchstart/, "touchstart arms the flag");
    assert.match(appSource, /touchmove/, "movement cancels the long-press");
  });

  it("the demo button shows a losing run, per the mockup toolbar", () => {
    assert.ok(html.includes('id="zom-demo-btn"'), "demo button exists");
    assert.match(appSource, /demo: "Demo: partita persa"/, "IT demo label");
    assert.match(appSource, /demo: "Demo: lost run"/, "EN demo label");
    assert.match(appSource, /zomDemoBtn\.addEventListener\("click"/, "demo button is wired");
    assert.match(appSource, /zomDemoLose\(zomGame\)/, "demo triggers the engine loss");
  });

  it("difficulty reads and writes the shared store, defaulting to easy", () => {
    assert.match(appSource, /getDifficulty\("zombie-sweep"\)/, "tier reads the shared store");
    assert.match(appSource, /setDifficulty\("zombie-sweep", tier\)/, "tier writes the shared store");
    assert.match(appSource, /createZomGame\("easy"\)/, "zomGame defaults to easy");
    assert.ok(html.includes('id="zom-difficulty"'), "difficulty selector exists");
    assert.ok(navSource.includes("zombie-sweep"), "hash deep-links know the game");
  });

  it("strings default to Italian with EN ready in the same table", () => {
    assert.match(appSource, /const zomLang = "it"/, "language defaults to Italian");
    const table = appSource.slice(appSource.indexOf("const ZOM_T"), appSource.indexOf("const zomLang"));
    assert.match(table, /it: \{/, "IT strings exist");
    assert.match(table, /en: \{/, "EN strings exist");
  });
});