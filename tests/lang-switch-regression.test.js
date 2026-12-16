// DR-17 QA bounce (round 2) — two mid-game language-switch regressions:
//  1. repaintAll painted score labels AFTER the TTT render, so a language
//     switch clobbered the Zombie O label with "Player O".
//  2. othNote cached translated side names, freezing the Othello pass
//     banner after a mid-game language switch.
// Dynamic regression tests: the real app.js function bodies run in a
// sandbox (no DOM harness dependency) against fake elements, with the real
// i18n module — reproducing the repaint order and the switch itself.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { STRINGS, setLang, t } from "../src/i18n.js";

const mem = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  },
};
setLang("en");

const here = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const code = appSource.split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n");
const fnBody = (name) => {
  const m = code.match(new RegExp(`function ${name}\\([^)]*\\)[\\s\\S]*?\\n}`));
  assert.ok(m, `${name} exists in app.js`);
  return m[0];
};

const el = () => ({ textContent: "", hidden: false, style: {} });

// Fake game root: two score cards, each .score-val.accent-{x,o} closest() a
// .score-card whose .score-label holds the label element (oLabel optionally
// wrapping an inner element, like TTT's #ttt-o-label + zombie svg).
function gameRoot(oLabelEl) {
  const xLabel = el();
  const oLabel = { textContent: "", firstElementChild: oLabelEl ?? null };
  const card = (label) => ({ querySelector: () => label });
  return {
    xLabel,
    oLabel,
    querySelector(sel) {
      if (sel === ".score-val.accent-x") return { closest: () => card(xLabel) };
      if (sel === ".score-val.accent-o") return { closest: () => card(oLabel) };
      return null;
    },
  };
}

// Sandbox running the real renderZombieSkin + renderScoreLabels bodies with
// the free variables injected as parameters.
function zombieSandbox({ game, botMode, tttRoot, cf4Root }) {
  const els = {
    tttOLabelEl: el(),
    tttZombieAvatarEl: el(),
    infectionFillEl: el(),
    tttBrainEl: el(),
    tttInfectedEl: el(),
    tttGrabEl: el(),
  };
  els.tttOLabelEl.id = "ttt-o-label";
  const src = [fnBody("infectionLevel"), fnBody("renderZombieSkin"), fnBody("renderScoreLabels")].join("\n");
  const factory = new Function(
    "gameTtt", "gameCf4", "gameOth", "tttOLabelEl", "tttZombieAvatarEl",
    "infectionFillEl", "tttBrainEl", "tttInfectedEl", "tttGrabEl",
    "game", "botMode", "demoState", "humanName", "t",
    `${src}\nreturn { renderZombieSkin, renderScoreLabels };`,
  );
  return {
    ...factory(
      tttRoot, cf4Root ?? null, null,
      els.tttOLabelEl, els.tttZombieAvatarEl, els.infectionFillEl,
      els.tttBrainEl, els.tttInfectedEl, els.tttGrabEl,
      game, botMode, null, () => "Ada", t,
    ),
    els,
  };
}

const LIVE_GAME = { board: ["O", null, null, null, null, null, null, null, null], winner: null, draw: false, turn: "O" };

describe("QA round 2: the Zombie label survives the full repaint in both languages", () => {
  it("label paint after the game render (repaintAll order) never clobbers Zombie", () => {
    const tttRoot = gameRoot(el());
    const box = zombieSandbox({ game: LIVE_GAME, botMode: true, tttRoot });
    // repaintAll order: the game render paints the skin, labels come last.
    box.renderZombieSkin();
    box.renderScoreLabels();
    assert.equal(box.els.tttOLabelEl.textContent, STRINGS.en["score.zombie"]);

    // Language switch mid-bot-match: full repaint, still Zombie.
    setLang("it");
    box.renderZombieSkin();
    box.renderScoreLabels();
    assert.equal(box.els.tttOLabelEl.textContent, STRINGS.it["score.zombie"]);
    assert.notEqual(box.els.tttOLabelEl.textContent, STRINGS.it["score.player-o"], "not clobbered to Player O");

    // Human mode still paints the translated Player O label.
    setLang("en");
    const human = zombieSandbox({ game: LIVE_GAME, botMode: false, tttRoot: gameRoot(el()) });
    human.renderZombieSkin();
    human.renderScoreLabels();
    assert.equal(human.els.tttOLabelEl.textContent, STRINGS.en["score.player-o"]);
    setLang("it");
    human.renderZombieSkin();
    human.renderScoreLabels();
    assert.equal(human.els.tttOLabelEl.textContent, STRINGS.it["score.player-o"]);
    setLang("en");
  });

  it("CF4/Othello plain labels still paint the human name and Player O", () => {
    const tttRoot = gameRoot(el());
    const cf4Root = gameRoot(null); // plain .score-label, no inner element
    const box = zombieSandbox({ game: LIVE_GAME, botMode: true, tttRoot, cf4Root });
    box.renderScoreLabels();
    assert.equal(cf4Root.xLabel.textContent, "Ada", "X label takes the identity name");
    assert.equal(cf4Root.oLabel.textContent, STRINGS.en["score.player-o"]);
  });
});

describe("QA round 2: the Othello pass banner follows the language", () => {
  // Runs the real humanName + sideName + othPassText bodies with the pass
  // note (stored side codes) and the identity injected.
  const othPassTextRun = (othNote, identity) => {
    const src = [fnBody("humanName"), fnBody("sideName"), fnBody("othPassText")].join("\n");
    return new Function("othNote", "identity", "t", `${src}\nreturn othPassText();`)(othNote, identity, t);
  };

  it("paint resolves side codes at paint time, re-translating on switch", () => {
    const note = { a: "O", b: "X" }; // side codes, never strings
    setLang("en");
    const en = othPassTextRun(note, { name: "Ada" });
    assert.equal(en, t("oth.pass", { a: "Player O", b: "Ada" }));

    setLang("it");
    const it = othPassTextRun(note, { name: "Ada" });
    assert.equal(it, t("oth.pass", { a: "Giocatore O", b: "Ada" }));
    assert.notEqual(it, en, "same stored note repaints translated");

    // Default identity name translates too (no custom name).
    setLang("en");
    assert.equal(othPassTextRun(note, { name: "" }), t("oth.pass", { a: "Player O", b: "Player" }));
    setLang("it");
    assert.equal(othPassTextRun(note, { name: "" }), t("oth.pass", { a: "Giocatore O", b: "Giocatore" }));
    setLang("en");
  });

  it("every othNote assignment stores bare side codes, never translated text", () => {
    const writes = [...code.matchAll(/othNote = \{ a: ([^,]+), b: ([^}]+) \}/g)];
    assert.ok(writes.length >= 3, `all pass-note store sites covered (found ${writes.length})`);
    for (const [, a, b] of writes) {
      assert.equal(a.trim(), "skipped", "a stores the skipped side code");
      assert.equal(b.trim(), "mover", "b stores the mover side code");
    }
    assert.doesNotMatch(code, /othNote = \{ a: sideName/, "no store site caches a sideName");
  });
});