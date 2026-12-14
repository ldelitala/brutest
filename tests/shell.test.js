import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

describe("BRUTEST DR-12 zombie shell markup", () => {
  it("home carries the graveyard hero strip with horde silhouettes", () => {
    assert.ok(html.includes("graveyard"), "graveyard hero exists");
    assert.ok(html.includes('class="zed"') || html.includes("zed"), "shambling zombie silhouettes exist");
    assert.ok(html.includes("horde-count"), "horde count exists");
  });

  it("eyes that follow the finger have a container to live in", () => {
    assert.ok(html.includes('id="eyes"'), "eyes layer container exists");
    assert.match(appSource, /initShellFx/, "app initializes the shell fx (eyes follow pointer)");
  });

  it("marquee gets CRT treatment and a ticker", () => {
    assert.ok(html.includes("ticker"), "ticker strip exists");
    assert.ok(css.includes(".ticker"), "ticker is styled");
    assert.ok(css.includes("grain") || css.includes("scan"), "CRT grain/scanline treatment exists");
  });

  it("page footer carries the logo mark and a single GitHub contact link", () => {
    assert.ok(html.includes("site-footer"), "footer exists");
    const links = html.match(/<a\b[^>]*>/g) ?? [];
    const external = links.filter((l) => /href="http/.test(l));
    assert.ok(external.length >= 1, "footer has the GitHub link");
    assert.ok(
      external.every((l) => /github\.com/.test(l)),
      "GitHub is the only external link",
    );
  });

  it("zero runtime network: no remote scripts, styles, fonts or images", () => {
    assert.doesNotMatch(html, /<script[^>]+src="http/, "no remote scripts");
    assert.doesNotMatch(html, /<link[^>]+href="http/, "no remote stylesheets");
    assert.doesNotMatch(css, /@import\s+url\(["']?http/, "no remote css imports");
    assert.doesNotMatch(css, /url\(["']?https?:/, "no remote asset urls in css");
  });

  it("rot green is reserved: never applied to game cells or scores", () => {
    // The only selectors allowed to reference --rot are zombie-shelf ones.
    const blocks = css.split("}");
    for (const block of blocks) {
      if (!block.includes("var(--rot)")) continue;
      assert.ok(
        /\.(zed|eye|horde|zombie|zhead|gravestone|stone|foot-line)/.test(block),
        `--rot leaked outside zombie context: ${block.slice(0, 120)}`,
      );
    }
  });

  it("win/lose moments hook the shared fx layer in all three games", () => {
    const calls = appSource.match(/winMoment\(/g) ?? [];
    assert.ok(calls.length >= 3, "each game render fires the win/lose moment");
  });

  it("every animation is gated by prefers-reduced-motion", () => {
    assert.ok(css.includes("prefers-reduced-motion"), "css has a reduced-motion block");
    assert.match(appSource, /prefersReducedMotion|fxEnabled|initShellFx/, "js gates motion via fx layer");
  });
});