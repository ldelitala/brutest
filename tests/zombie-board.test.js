// Board render checks for Zombie City Sweep (DR-16 S-1). Same source-based
// DOM approach as the other board/skin tests: the markup, styles and app
// wiring must all line up.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, open, toggleFlag } from "../src/zombie-sweep.js";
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
    assert.match(rule, /repeat\(\s*var\(--zom-h/, "rows follow the tier's height");
  });

  it("the control hint renders from the T table", () => {
    assert.match(appSource, /zomHintEl\.textContent = t\.hint/, "hint line is assigned");
  });

  it("the title matches the mockup: green 'Sweep' plus a subtitle", () => {
    assert.match(html, /<h2 class="game-title zom-title">Zombie City <em>Sweep<\/em><\/h2>/, "title ends with an em");
    assert.match(css, /\.zom-title em/, "em is styled");
    const emRule = css.slice(css.indexOf(".zom-title em"));
    assert.match(emRule.slice(0, emRule.indexOf("}")), /color: var\(--rot\)/, "em is rot green");
    assert.ok(html.includes('id="zom-sub"'), "subtitle element exists");
    assert.match(appSource, /sub: "Sgonella i blocchi sicuri prima che l'infezione prenda la città."/, "IT subtitle string");
    assert.match(appSource, /sub: "Clear every safe block before the infection takes the city."/, "EN subtitle string");
    assert.match(appSource, /zomSubEl\.textContent = t\.sub/, "subtitle renders from the T table");
  });

  it("the control hint sits above the board, visible without scrolling past it", () => {
    const zomSection = html.slice(html.indexOf('id="game-zom"'), html.indexOf('id="history-page"'));
    const hintAt = zomSection.indexOf('id="zom-hint"');
    const wrapAt = zomSection.indexOf('class="zom-board-wrap"');
    assert.ok(hintAt > -1 && wrapAt > -1, "hint and board wrap exist");
    assert.ok(hintAt < wrapAt, "hint line precedes the board");
    assert.match(css, /\.board-zom \{[\s\S]*?--zom-cell: min\(\s*52px,/, "cell size caps at 52px (owner: board was too small)");
    assert.match(css, /100dvh - 380px/, "height tax stays light so the board keeps size");
    assert.match(css, /max\(30px,/, "cells keep a 30px floor on short viewports");
    assert.match(appSource, /--zom-h"/, "render sets the row count for the height fit");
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

  it("the banner rebuilds its children after the score moment wipes them", () => {
    assert.match(appSource, /zomBannerTitleEl\.isConnected/, "render detects detached banner children");
    assert.match(appSource, /zomBannerEl\.innerHTML =[\s\S]{0,8}['"]<h2[\s\S]*?zom-banner-title/, "detached children are rebuilt");
    assert.match(appSource, /closest\("#zom-retry"\)/, "retry click is delegated so rebuilds stay wired");
  });

  it("flag mode toggles a .btn.on and long-press flags on touch", () => {
    assert.ok(html.includes('id="zom-flag-btn"'), "flag-mode button exists");
    assert.match(appSource, /zomSetFlagMode/, "flag mode toggles through one helper");
    assert.match(appSource, /setTimeout\([\s\S]*?\}, 450\)/, "long-press waits at least 450ms");
    assert.match(appSource, /touchstart/, "touchstart arms the flag");
    assert.match(appSource, /touchmove/, "movement cancels the long-press");
  });

  it("a touchmove after a fired long-press clears the guard, so the next tap is not swallowed", () => {
    // The "f" guard must die on movement, not just clearTimeout a string: a
    // jitter after the flag fired would otherwise leave lp="f" on the cell.
    assert.match(
      appSource,
      /touchmove", \(\) => \{\s*clearTimeout\(lp\);\s*lp = null;/,
      "touchmove cancels the arm AND the fired-flag guard"
    );
  });

  it("flag mode is unmistakable: lit button, on-board badge, ring on the board", () => {
    assert.match(css, /\.btn\.on \{[\s\S]*?background: var\(--blood\)/, ".btn.on lights blood-red per the mockup");
    assert.ok(html.includes('id="zom-flag-badge"'), "on-board badge element exists");
    assert.ok(css.includes(".zom-flagbadge"), "badge chip is styled");
    assert.match(css, /\.flagmode \.board-zom/, "the board ring shows flag mode");
    assert.match(appSource, /flagOn: "Bandiera attiva"/, "IT badge string");
    assert.match(appSource, /flagOn: "Flag mode on"/, "EN badge string");
    assert.match(appSource, /zomBoardWrapEl\.classList\.toggle\("flagmode"/, "wrap carries the flagmode ring state");
    const zomSection = html.slice(html.indexOf('id="game-zom"'), html.indexOf('id="history-page"'));
    const wrapAt = zomSection.indexOf('class="zom-board-wrap"');
    const badgeAt = zomSection.indexOf('id="zom-flag-badge"');
    assert.ok(wrapAt > -1 && badgeAt > wrapAt, "badge lives inside the board wrap");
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

  it("the replay keeps quarantined flags: toggles ride the moves as negative markers", () => {
    assert.match(appSource, /zomMoves\.push\(~i\)/, "zomFlag records the toggle as ~i");
    assert.match(appSource, /mv < 0 \? zomToggleFlag\(g, ~mv\) : zomOpen\(g, mv, zomReplayPick\)/, "replay quarantines on negative markers");
  });

  it("the replay re-plays the recorded rumble infections, not fresh randomness", () => {
    assert.match(appSource, /infections: \[\.\.\.zomGame\.infections\]/, "the record carries the infection log");
    assert.match(appSource, /zomReplayQ = isZom && Array\.isArray\(match\.infections\) \? \[\.\.\.match\.infections\] : \[\]/, "replay queues the recorded infections");
    assert.match(appSource, /cands\.includes\(t\)/, "the pick hook replays the recorded target when it qualifies");
  });

  it("replaying flag+tap keeps the quarantine; tapping blind opens the zombie", () => {
    // Same encoding the app uses: zomFlag pushes ~i, zomTap pushes i.
    const s = createGame("easy", () => 0.5); // one zombie repeated until placed
    const z = [...s.zombies][0];
    // Faithful replay: zomFlag pushes ~z, replay decodes ~mv before toggling.
    const marker = ~z;
    toggleFlag(s, ~marker);
    open(s, z); // tap while flagged is a no-op
    assert.equal(s.status, "playing", "flag+tap replay never hits the zombie");
    // Blind replay (old moves-only record): the tap opens the zombie.
    const blind = createGame("easy", () => 0.5);
    open(blind, [...blind.zombies][0]);
    assert.equal(blind.status, "lost", "a tap without the flag hits the zombie");
  });

  it("the history record snapshots the starting horde, not the run-end city", () => {
    assert.match(appSource, /initialZombies: \[\.\.\.zomInitialZombies\]/, "record uses the start-of-run snapshot");
    assert.ok(!/initialZombies: \[\.\.\.zomGame\.zombies\]/.test(appSource), "no run-end snapshot");
    const zomNew = appSource.slice(appSource.indexOf("function zomNew()"), appSource.indexOf("zomNewBtn.addEventListener"));
    assert.match(zomNew, /zomInitialZombies = \[\.\.\.zomGame\.zombies\]/, "zomNew snapshots the fresh horde");
  });

  it("cell aria-labels localize through the T table, like the chips", () => {
    const table = appSource.slice(appSource.indexOf("const ZOM_T"), appSource.indexOf("const zomLang"));
    assert.match(table, /cellZom: "Zombie"/, "IT zombie label");
    assert.match(table, /cellQuar: "Quarantinato"/, "IT quarantined label");
    assert.match(table, /cellBlock: "Blocco"/, "IT block label");
    assert.match(table, /cellZom: "Zombie",[\s\S]*cellQuar: "Quarantined"[\s\S]*cellBlock: "Block"/,
      "EN labels ready in the same table");
    assert.match(appSource, /aria-label", t\.cellZom/, "revealed zombie label reads the table");
    assert.match(appSource, /aria-label", s\.flags\.has\(i\) \? t\.cellQuar : t\.cellBlock/,
      "closed/flagged labels read the table");
    assert.ok(!/aria-label", "(Zombie|Quarantined|Block)"/.test(appSource), "no hardcoded EN labels");
    assert.match(appSource, /aria-label="' \+ ZOM_T\[zomLang\]\.newCity \+ '"/, "retry label reads the table");
    assert.ok(!/aria-label="New city"/.test(appSource), "retry label not hardcoded");
  });

  it("strings default to Italian with EN ready in the same table", () => {
    assert.match(appSource, /let zomLang = zomReadLang\(\)/, "lang is mutable, resolved from the store");
    assert.match(appSource, /ZOM_LANG_KEY = "brutest-lang"/, "the site language storage key");
    const read = appSource.slice(
      appSource.indexOf("function zomReadLang"),
      appSource.indexOf("let zomLang")
    );
    assert.match(read, /=== "en" \? "en" : "it"/, "store resolves en, anything else falls back to it");
    const table = appSource.slice(appSource.indexOf("const ZOM_T"), appSource.indexOf("const ZOM_LANG_KEY"));
    assert.match(table, /it: \{/, "IT strings exist");
    assert.match(table, /en: \{/, "EN strings exist");
  });

  it("zomLang is not pinned: every lookup reads the live language", () => {
    assert.ok(!/const zomLang = "it"/.test(appSource), "no frozen language constant");
    const lookups = appSource.match(/ZOM_T\[zomLang\]/g) || [];
    assert.ok(lookups.length >= 2, "labels and render both resolve through the live lang");
    for (const fn of ["zomLabels", "zomRender"]) {
      const body = appSource.slice(
        appSource.indexOf(`function ${fn}(`),
        appSource.indexOf("function ", appSource.indexOf(`function ${fn}(`) + 1)
      );
      assert.ok(body.includes("ZOM_T[zomLang]"), `${fn} reads the live lang`);
    }
  });

  it("zomSetLang persists, relabels and rerenders — the toggle is wired", () => {
    const set = appSource.slice(
      appSource.indexOf("function zomSetLang"),
      appSource.indexOf("function ", appSource.indexOf("function zomSetLang") + 1)
    );
    assert.match(set, /zomLang = lang === "en" \? "en" : "it"/, "unknown langs fall back to Italian");
    assert.match(set, /setItem\(ZOM_LANG_KEY, zomLang\)/, "the choice persists");
    assert.match(set, /zomLabels\(\)/, "static labels refresh");
    assert.match(set, /zomRender\(\)/, "board and banner refresh");
  });
});