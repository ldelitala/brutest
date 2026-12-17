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
  });

  it("owner-review removals: no test copy, no greeting, no tagline", () => {
    assert.ok(!html.includes("brutto test"), "leftover test tagline removed");
    assert.ok(!html.includes("the horde shambling in the dark"), "horde tagline removed");
    assert.ok(!html.includes("identity-greeting"), "welcome-back greeting removed");
    assert.ok(!appSource.includes("Welcome back"), "no welcome-back copy in js");
    // DR-20 S-1: the graveyard hands return — but only as the idle spell's
    // staggered `.hand.h1`..h7 pop crew, not always-on markup copy.
    assert.match(html, /class="hand h1"/, "hands ride the idle spell (S-1)");
    assert.equal((html.match(/class="hand h\d"/g) ?? []).length, 7, "exactly seven hands");
  });

  it("eyes that follow the finger have a container to live in", () => {
    assert.ok(html.includes('id="eyes"'), "eyes layer container exists");
    assert.match(appSource, /initShellFx/, "app initializes the shell fx (eyes follow pointer)");
  });

  it("sticky top bar sits above the ticker, which sits above the hero title", () => {
    assert.match(html, /class="top"/, "sticky top bar exists");
    const topAt = html.indexOf('class="top"');
    const tickerAt = html.indexOf('class="ticker"');
    const logoAt = html.indexOf('class="logo"');
    assert.ok(topAt >= 0 && tickerAt >= 0 && logoAt >= 0, "top bar, ticker and logo all present");
    assert.ok(topAt < tickerAt, "ticker comes after the top bar");
    assert.ok(tickerAt < logoAt, "ticker (text banner) sits ABOVE the hero title");
    assert.ok(css.includes(".ticker"), "ticker is styled");
  });

  it("hero title animates: two-line brutalist glitch logo with zap bursts", () => {
    assert.match(html, /class="glitch"/, "logo lines are glitch spans");
    assert.match(html, /data-t="BRU"/, "first line BRU is a glitch target");
    assert.match(html, /data-t="TEST"/, "second line TEST is a glitch target");
    assert.match(html, /class="l2/, "second logo line is styled as the red slab");
    assert.ok(css.includes(".logo.zap"), "zap state is styled");
    assert.ok(css.includes("@keyframes g1") && css.includes("@keyframes g2"), "rgb-split zap keyframes exist");
    assert.match(css + appSource, /zap/, "zap is referenced by the app");
  });

  it("layout is unboxed: the shell is not a bordered card", () => {
    const shellBlock = css.match(/\.shell\s*\{[^}]*\}/);
    assert.ok(shellBlock, ".shell block exists");
    assert.doesNotMatch(shellBlock[0], /border\s*:/, ".shell has no border frame");
    assert.doesNotMatch(shellBlock[0], /box-shadow/, ".shell has no card shadow");
  });

  it("the whole page carries light film grain + vignette accents", () => {
    assert.match(css, /body::before/, "page grain overlay exists");
    assert.match(css, /body::after/, "page vignette overlay exists");
  });

  it("bottom dock anchors the app chrome", () => {
    assert.match(html, /class="dock"/, "dock nav exists");
    assert.ok(css.includes(".dock"), "dock is styled");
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
        /\.(zed|clutch-zed|eye|horde|zombie|zom|board-zom|zhead|gravestone|stone|foot-line|spi-card|spi-stock|spi-fslot)/.test(block),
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

describe("DR-15 honest sound toggle", () => {
  it("the mute button icon carries waves and slash groups", () => {
    const btn = html.match(/<button id="mute-toggle"[\s\S]*?<\/button>/);
    assert.ok(btn, "#mute-toggle exists");
    assert.match(btn[0], /class="waves"/, "waves group exists");
    assert.match(btn[0], /class="slash"/, "slash group exists");
    assert.match(btn[0], /M17 8a5 5 0 0 1 0 8/, "speaker waves arc kept");
  });

  it("the label stays Sound in both states — no Muted swap", () => {
    assert.doesNotMatch(html, /mute-label/, "mute-label id dropped");
    assert.match(html, /<span data-i18n="dock.sound">Sound<\/span>/, "static Sound label (i18n key)");
    assert.ok(!html.includes("Muted"), "no Muted copy in markup");
    assert.doesNotMatch(appSource, /\bMuted\b/, "no standalone Muted text swap in app.js");
  });

  it("aria-label describes the pending action in both states", () => {
    // DR-17: the aria copy lives in the i18n dictionaries, keyed here.
    assert.match(appSource, /t\("dock\.sound\.aria"\)/, "mute action label set by js");
    assert.match(appSource, /t\("dock\.sound\.aria\.on"\)/, "un-mute action label set by js");
    assert.ok(
      html.includes('id="mute-toggle"') && html.includes("data-i18n-aria-label=\"dock.sound.aria\""),
      "mute button aria is keyed",
    );
    assert.match(appSource, /aria-label/, "js updates aria-label");
    assert.match(appSource, /setMuted/, "js still calls setMuted");
    assert.match(appSource, /isMuted/, "js still reads isMuted at init");
  });

  it("css swaps waves for the slash on the muted state", () => {
    assert.match(css, /\.sound-toggle \.slash\s*\{\s*display:\s*none/, "slash hidden by default");
    assert.match(css, /\.sound-toggle\[aria-pressed="true"\] \.slash\s*\{\s*display:\s*block/, "slash shown when muted");
    assert.match(css, /\.sound-toggle\[aria-pressed="true"\] \.waves\s*\{\s*display:\s*none/, "waves hidden when muted");
    assert.match(css, /\.sound-toggle\[aria-pressed="true"\]\s*\{\s*color:\s*var\(--blood\)/, "muted state is blood red");
  });
});
describe("BRUTEST dev server serves every asset", () => {
  it("serves src modules and styles, patching version placeholders", async () => {
    const { spawn } = await import("node:child_process");
    const port = 4311;
    const child = spawn(process.execPath, ["server.js"], {
      cwd: join(here, ".."),
      env: { ...process.env, PORT: String(port) },
      stdio: "ignore",
    });
    const base = `http://127.0.0.1:${port}`;
    try {
      let up = false;
      for (let i = 0; i < 40 && !up; i++) {
        await new Promise((r) => setTimeout(r, 100));
        try {
          up = (await fetch(base + "/")).status === 200;
        } catch {
          /* not up yet */
        }
      }
      assert.ok(up, "server came up");
      const app = await fetch(base + "/src/app.js");
      assert.equal(app.status, 200, "src/app.js served (not a swallowed ReferenceError 404)");
      assert.match(await app.text(), /import /, "app.js body intact");
      const cssRes = await fetch(base + "/styles.css");
      assert.equal(cssRes.status, 200, "styles.css served");
      const i18n = await fetch(base + "/src/i18n.js");
      const body = await i18n.text();
      assert.equal(i18n.status, 200, "src/i18n.js served");
      assert.ok(!body.includes("v@VERSION@"), "i18n.js version placeholders patched");
      assert.match(body, /v2\./, "i18n.js carries the patched version");
    } finally {
      child.kill();
    }
  });
});
