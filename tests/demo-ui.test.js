import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

const GAME_KEYS = ["ttt", "cf4", "oth", "serp"];

describe("Mini Arcade: demo controls placement", () => {
  it("renders a Demo button, X/O tier pickers, status, and Stop on every game page", () => {
    for (const key of GAME_KEYS) {
      const section = `id="game-${key}"`;
      const btn = `id="${key}-demo-btn"`;
      const xSel = `id="${key}-demo-x"`;
      const oSel = `id="${key}-demo-o"`;
      const status = `id="${key}-demo-status"`;
      const stop = `id="${key}-demo-stop"`;
      assert.ok(html.includes(section), `${key} game page exists`);
      assert.ok(html.includes(btn), `${key} Demo button exists`);
      assert.ok(html.includes(xSel), `${key} X tier picker exists`);
      assert.ok(html.includes(oSel), `${key} O tier picker exists`);
      assert.ok(html.includes(status), `${key} demo status exists`);
      assert.ok(html.includes(stop), `${key} demo Stop button exists`);
      const sectionStart = html.indexOf(section);
      const nextGame = GAME_KEYS[(GAME_KEYS.indexOf(key) + 1) % GAME_KEYS.length];
      const nextSection = html.indexOf(`id="game-${nextGame}"`, sectionStart + section.length);
      const sectionEnd = nextSection === -1 ? html.length : nextSection;
      assert.ok(html.indexOf(btn) > sectionStart && html.indexOf(btn) < sectionEnd, `${key} Demo button is inside the game page`);
      assert.ok(html.indexOf(xSel) > sectionStart && html.indexOf(xSel) < sectionEnd, `${key} X tier picker is inside the game page`);
      assert.ok(html.indexOf(oSel) > sectionStart && html.indexOf(oSel) < sectionEnd, `${key} O tier picker is inside the game page`);
      assert.ok(html.indexOf(status) > sectionStart && html.indexOf(status) < sectionEnd, `${key} demo status is inside the game page`);
      assert.ok(html.indexOf(stop) > sectionStart && html.indexOf(stop) < sectionEnd, `${key} demo Stop button is inside the game page`);
    }
  });

  it("labels the demo button so its purpose is self-evident (owner review)", () => {
    for (const key of GAME_KEYS) {
      const btnHtml = html.match(new RegExp(`<button id="${key}-demo-btn"[^>]*>([^<]*)</button>`));
      assert.ok(btnHtml, `${key} demo button found`);
      assert.ok(!/^Demo\s*$/.test(btnHtml[1].trim()), `${key} demo button is not a bare 'Demo' label`);
      assert.match(btnHtml[1], /bots/i, `${key} demo button says what it shows`);
      const statusHtml = html.match(new RegExp(`<span id="${key}-demo-status"[^>]*>([^<]*)</span>`));
      assert.ok(statusHtml, `${key} demo status found`);
      assert.ok(!/demo/i.test(statusHtml[1]), `${key} demo status avoids jargon 'demo'`);
    }
  });

  it("styles the demo controls and running status", () => {
    assert.ok(css.includes(".demo-controls"));
    assert.ok(css.includes(".demo-pick"));
    assert.ok(css.includes(".demo-status"));
  });
});
