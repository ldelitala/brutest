import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

describe("DR-12 game skins — tic-tac-toe zombie pass", () => {
  it("has an infection meter with a fill to drive", () => {
    assert.ok(html.includes("zombie-meter"), "infection meter markup exists");
    assert.ok(html.includes('id="zombie-infection-fill"'), "infection fill element exists");
    assert.ok(css.includes(".zombie-meter-fill"), "infection meter is styled");
    assert.match(appSource, /zombie-infection-fill|infectionFill/, "app drives the infection fill");
  });

  it("the bot is labelled Zombie with a head avatar", () => {
    assert.ok(html.includes("zombie-avatar"), "zombie head avatar exists");
    assert.match(appSource, /t\("score\.zombie"\)/, "bot label becomes Zombie (i18n key)");
  });

  it("loss shows the INFECTED band and a zombie hand grab", () => {
    assert.ok(html.includes("zombie-infected"), "infected band markup exists");
    assert.ok(html.includes("zombie-grab"), "hand grab layer exists");
    assert.ok(css.includes("zombie-infected"), "infected band is styled");
    assert.match(appSource, /zombie-infected|InfectedEl/, "app reveals the infected band");
  });

  it("win shows the brain trophy", () => {
    assert.ok(html.includes("zombie-brain"), "brain trophy markup exists");
    assert.ok(css.includes("zombie-brain"), "brain trophy is styled");
    assert.match(appSource, /zombie-brain|BrainEl/, "app reveals the brain trophy");
  });
});

describe("DR-12 game skins — connect four clotting skulls", () => {
  it("the last dropped disc clots its column with a skull", () => {
    assert.ok(css.includes("cf4-drop"), "clot drop animation exists");
    assert.ok(css.includes("cf4-skull"), "skull treatment exists");
    assert.ok(/@keyframes cf4-clot/.test(css), "clot keyframes exist");
    assert.match(appSource, /cf4-drop/, "app marks the dropped cell");
  });

  it("the skull starts above the board and falls with acceleration", () => {
    assert.ok(css.includes(".cf4-skull-drop"), "skull drop overlay exists");
    assert.ok(/@keyframes cf4-skull-fall/.test(css), "skull fall keyframes exist");
    // gravity: an ease-in style acceleration curve drives the fall
    assert.match(css, /cf4-skull-fall[^;]*cubic-bezier/, "fall uses an accelerating curve");
    assert.match(appSource, /--cf4-drop-from/, "app positions the skull start above the board");
  });

  it("the skull bounces just a tiny bit on landing", () => {
    assert.ok(/@keyframes cf4-skull-bounce/.test(css), "bounce keyframes exist");
    const bounce = css.slice(css.indexOf("@keyframes cf4-skull-bounce"));
    const offsets = [...bounce.matchAll(/translateY\((-?\d+(?:\.\d+)?)px\)/g)].map((m) => Math.abs(Number(m[1])));
    assert.ok(offsets.length > 0, "bounce moves the skull");
    assert.ok(Math.max(...offsets) <= 12, "bounce stays tiny");
  });

  it("the skull leaves after landing so the X or O shows", () => {
    assert.ok(/@keyframes cf4-skull-leave/.test(css), "skull leave keyframes exist");
    assert.match(appSource, /cf4-skull-leave/, "app sends the skull away");
    assert.match(appSource, /\.remove\(\)/, "the skull overlay is removed from the board");
  });

  it("the skull stops at the first free spot, not always the bottom", () => {
    assert.match(appSource, /topmostFilledRow/, "app targets the topmost filled cell (last drop)");
    const cf4Source = readFileSync(join(here, "..", "src", "connect-four.js"), "utf8");
    assert.match(cf4Source, /export function topmostFilledRow/, "connect-four exposes topmostFilledRow");
  });

  it("the skull drop respects prefers-reduced-motion", () => {
    assert.match(appSource, /fxEnabled/, "skull drop is gated by the fx switch");
  });
});

describe("DR-12 game skins — othello flip blaze", () => {
  it("discs blaze as they flip", () => {
    assert.ok(/@keyframes disc-blaze/.test(css), "blaze keyframes exist");
    assert.ok(css.includes("cell-flipped"), "flip class stays wired");
  });

  it("win flares the dark", () => {
    assert.ok(css.includes("oth-dark-flare"), "dark flare treatment exists");
    assert.match(appSource, /oth-dark-flare/, "app toggles the dark flare");
  });
});

describe("DR-12 game skins — shared constraints", () => {
  it("rot green stays inside zombie contexts", () => {
    for (const block of css.split("}")) {
      if (!block.includes("var(--rot)")) continue;
      assert.ok(
        /\.(zed|clutch-zed|eye|horde|zombie|zom|board-zom|zhead|gravestone|stone|foot-line|infection|meter|spi-card|spi-stock|spi-fslot)/.test(block),
        `--rot leaked outside zombie context: ${block.slice(0, 120)}`,
      );
    }
  });

  it("wins reuse the shared fx moment (burst + shake) in every game", () => {
    const calls = appSource.match(/winMoment\(/g) ?? [];
    assert.ok(calls.length >= 3, "all three games fire the win moment");
  });

  it("no game rules, scoring or history files were touched by the skins", () => {
    // The skins live in app render hooks, styles and markup only.
    for (const f of ["tic-tac-toe.js", "connect-four.js", "othello.js", "streak.js"]) {
      const src = readFileSync(join(here, "..", "src", f), "utf8");
      assert.ok(!/zombie|infection|clot|blaze/.test(src), `${f} has no skin code`);
    }
    // history.js gained zombie-sweep replay support in DR-16 S-2 (and the
    // infection replay log in T-90), but no skin code: "infections" there is
    // a game term, so the skin check looks for the skin tokens only.
    const history = readFileSync(join(here, "..", "src", "history.js"), "utf8");
    assert.ok(!/clot|blaze|zombie-meter/.test(history), "history.js has no skin code");
  });

  it("all skin motion dies under prefers-reduced-motion", () => {
    // The global kill switch must sit after every skin block.
    const killIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
    const lastSkin = Math.max(
      css.lastIndexOf("cf4-clot"),
      css.lastIndexOf("disc-blaze"),
      css.lastIndexOf("zombie-brain"),
      css.lastIndexOf("zombie-grab"),
      css.lastIndexOf("oth-dark-flare"),
    );
    assert.ok(killIdx > 0 && lastSkin < killIdx, "reduced-motion block covers every skin effect");
  });
});