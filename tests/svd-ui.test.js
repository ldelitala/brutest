// S-1 The Duel — Scacchi vs Dama cabinet at the markup/wiring level: hub
// tile 06, the game page, deep-link aliases, dictionary coverage, and the
// mockup look in the stylesheet. Behaviour lives in tests/svd-duel.test.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { viewFromHash } from "../src/nav.js";
import { STRINGS } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

describe("Scacchi vs Dama cabinet — hub, page and deep links", () => {
  it("the home hub carries a 6th tile for the duel", () => {
    assert.match(html, /id="tile-svd"/, "hub tile exists");
    assert.match(html, /<span class="no" aria-hidden="true">06<\/span>/, "the tile is numbered 06");
    assert.match(html, /Scacchi <em>vs<\/em> Dama|Chess <em>vs<\/em> Draughts/, "titled for the duel");
    assert.match(html, /hub\.pick\.count">7 games</, "the hub counts every game");
  });

  it("the game page renders status, coin banner, board, win band and controls", () => {
    const page = html.match(/<section id="game-vsd"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/);
    assert.ok(page, "game page exists");
    const body = page[0];
    for (const id of [
      "svd-status",
      "svd-coin",
      "svd-board",
      "svd-win-band",
      "svd-chip-turn",
      "svd-chip-move",
      "svd-chip-chess",
      "svd-chip-dama",
      "svd-new-btn",
    ]) {
      assert.ok(body.includes(`id="${id}"`), `${id} exists`);
    }
    assert.match(body, /role="grid"/, "the board is a grid");
    assert.match(body, /svd-ranks/, "rank labels 8-1 frame the board");
    assert.match(body, /svd-files/, "file labels a-h frame the board");
    assert.match(body, /svd-cond-chess/, "the chess win condition strip renders");
    assert.match(body, /svd-cond-dama/, "the dama win condition strip renders");
  });

  it("the game page starts hidden, so Home is the first screen", () => {
    const tag = html.match(/<section id="game-vsd"[^>]*>/)[0];
    assert.match(tag, /\bhidden\b/, "hidden until opened");
  });

  it("the app registers the svd view, its tile and the deep-link aliases", () => {
    assert.match(appSource, /\{ id: "svd", type: "game" \}/, "svd view registered");
    assert.match(appSource, /svd: gameVsd/, "svd view maps to the game page");
    assert.match(appSource, /tileSvd\.addEventListener\("click"/, "tile opens the game");
    const views = [{ id: "home" }, { id: "svd" }];
    for (const hash of ["#vsd", "#svd", "#chess", "#dama", "#checkers", "#scacchi"]) {
      assert.equal(viewFromHash(hash, views), "svd", `${hash} resolves to the view`);
    }
  });

  it("every svd data-i18n key on the page exists in IT and EN", () => {
    const page = html.match(/<section id="game-vsd"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/)[0];
    const keys = new Set();
    for (const m of page.matchAll(/data-i18n(?:-html|-aria-label)?="([^"]+)"/g)) keys.add(m[1]);
    const tile = html.match(/<button id="tile-svd"[\s\S]*?<\/button>/)[0];
    for (const m of tile.matchAll(/data-i18n(?:-html|-aria-label)?="([^"]+)"/g)) keys.add(m[1]);
    assert.ok(keys.size >= 15, "the page is fully keyed");
    for (const key of keys) {
      assert.ok(key in STRINGS.en, `EN has ${key}`);
      assert.ok(key in STRINGS.it, `IT has ${key}`);
      assert.notEqual(STRINGS.en[key], key, `${key} resolves in EN`);
      assert.notEqual(STRINGS.it[key], key, `${key} resolves in IT`);
    }
  });

  it("the board look follows the mockup: parity, discs, glyphs, highlights", () => {
    assert.match(css, /\.board-svd \{/, "board block mirrors the shell board");
    assert.match(css, /\.cell-svd \{\n[^}]*#d8cdb2/, "light squares are aged bone");
    assert.match(css, /\.cell-svd\.dark \{\n[^}]*#3c4a2e/, "dark squares are swamp olive");
    assert.match(css, /\.svd-disc \{/, "zombie-green discs styled");
    assert.match(css, /\.svd-disc\.svd-disc-crown/, "crowned discs keep the bone rim");
    assert.match(css, /"Apple Symbols"/, "chess glyphs use the Apple Symbols set");
    assert.match(css, /\.cell-svd\.sel/, "selected cell styled");
    assert.match(css, /\.cell-svd\.cap/, "capture cells styled");
    assert.match(css, /\.cell-svd\.chain/, "the chain-locked cell is highlighted");
    assert.match(css, /\.svd-wrap \.win-band/, "the Serpents win band is reused");
    assert.match(css, /\.svd-ranks/, "rank column styled");
    assert.match(css, /\.svd-files/, "file row styled");
    assert.match(css, /#svd-status\[data-turn="dama"\]/, "the dama status accent is the disc green");
  });
});