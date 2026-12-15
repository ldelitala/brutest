import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

const FOOTER = '<footer class="site-footer">Made with Norte</footer>';

describe("footer credit (static check)", () => {
  it("contains a footer with the exact text 'Made with Norte'", () => {
    assert.ok(html.includes(FOOTER), `expected ${FOOTER} in public/index.html`);
  });

  it("places the footer after the closing </main>", () => {
    const mainEnd = html.indexOf("</main>");
    const footer = html.indexOf(FOOTER);
    assert.ok(mainEnd !== -1, "missing </main> in index.html");
    assert.ok(footer !== -1, "missing footer in index.html");
    assert.ok(footer > mainEnd, "footer must appear after </main>");
  });
});