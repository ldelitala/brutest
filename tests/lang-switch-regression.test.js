// DR-17 QA bounce — two mid-game translation regressions in app.js:
//  1. renderScoreLabels set .score-label textContent, detaching TTT's
//     #ttt-o-label span and #ttt-zombie-avatar svg and erasing the Zombie
//     label on language switch.
//  2. othNote cached a pre-translated string, so an Othello pass banner
//     went stale after switching language mid-game.
// Source-pattern audit (repo style: no DOM harness), one per regression.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { STRINGS, setLang, t } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const code = appSource.split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n");
const fnBody = (name) => {
  const m = code.match(new RegExp(`function ${name}\\(\\)[\\s\\S]*?\\n}`));
  assert.ok(m, `${name} exists in app.js`);
  return m[0];
};

describe("QA: language switch keeps the TTT O-label and zombie avatar", () => {
  it("renderScoreLabels writes the inner element, never detaches the skin children", () => {
    const body = fnBody("renderScoreLabels");
    // Both label writes go through the firstElementChild fallback so the TTT
    // O label's nested #ttt-o-label span (and its sibling zombie svg) survive.
    assert.match(body, /label\.firstElementChild \?\? label/, "writes into inner element");
    assert.doesNotMatch(body, /label\.textContent =/, "no direct container textContent write");
    // The elements must still be findable by id after the label paint.
    assert.match(code, /getElementById\("ttt-o-label"\)/, "zombie label looked up by id");
    assert.match(code, /getElementById\("ttt-zombie-avatar"\)/, "zombie avatar looked up by id");
  });

  it("the zombie label re-resolves through t() on every render", () => {
    const body = fnBody("renderZombieSkin");
    assert.match(body, /tttOLabelEl\.textContent = botMode \? t\("score\.zombie"\) : t\("score\.player-o"\)/,
      "Zombie/Player O picked at render time");
    assert.ok("score.zombie" in STRINGS.en && "score.zombie" in STRINGS.it, "zombie label keyed both ways");
  });
});

describe("QA: Othello pass banner follows the language", () => {
  it("othRender resolves the pass key at paint time from stored vars", () => {
    assert.match(code, /t\("oth\.pass", othNote\)/, "key resolved inside render");
    assert.doesNotMatch(code, /othNote = t\(/, "no pre-translated string cached in othNote");
    assert.match(code, /othNote = \{ a: sideName\(skipped\), b: sideName\(mover\) \}/, "vars stored, not text");
    assert.match(code, /let othNote = null;/, "no note starts empty-string default");
  });

  it("oth.pass interpolates in both languages", () => {
    const mem = new Map();
    globalThis.window = {
      localStorage: {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
      },
    };
    setLang("en");
    const en = t("oth.pass", { a: "Player O", b: "Player X" });
    setLang("it");
    const it = t("oth.pass", { a: "Player O", b: "Player X" });
    assert.match(en, /Player O/);
    assert.match(it, /Player O/);
    assert.notEqual(en, it, "pass banner is really translated");
    setLang("en");
  });
});