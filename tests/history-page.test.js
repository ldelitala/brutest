import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

describe("Mini Arcade: history page placement", () => {
  it("renders the history panel inside the main column so the History button opens it in place", () => {
    const shellStart = html.indexOf('<main class="shell">');
    const shellEnd = html.indexOf("</main>");
    const panel = html.indexOf('id="history-page"');
    assert.ok(shellStart !== -1 && shellEnd !== -1, "main.shell container exists");
    assert.ok(panel > shellStart && panel < shellEnd, "history panel is inside main.shell");
  });
});
