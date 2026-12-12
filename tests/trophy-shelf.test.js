import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

describe("Mini Arcade: trophy shelf placement", () => {
  it("renders the trophy shelf inside the Home view in the main column", () => {
    const shellStart = html.indexOf('<main class="shell">');
    const shellEnd = html.indexOf("</main>");
    const home = html.indexOf('id="home-page"');
    const shelf = html.indexOf('id="trophy-shelf"');
    assert.ok(shellStart !== -1 && shellEnd !== -1, "main.shell container exists");
    assert.ok(shelf > home && shelf < shellEnd, "trophy shelf is inside Home and main.shell");
  });

  it("styles earned and locked badges with palette classes", () => {
    assert.ok(css.includes(".trophy-shelf"));
    assert.ok(css.includes(".trophy-earned"));
    assert.ok(css.includes(".trophy-locked"));
  });
});
