// T-86 — score-moment initials draft survives a repaint (language switch).
// repaintAll() re-renders the round-end banner on a language change; the
// initials input must keep what the player already typed instead of being
// rebuilt from the stored identity. Dynamic test: the real renderScoreMoment
// body runs in a sandbox against fake DOM elements (repo convention, see
// lang-switch-regression.test.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { setLang, t } from "../src/i18n.js";
import { sanitizeInitials } from "../src/highscores.js";
import { initialsOf } from "../src/identity.js";

setLang("en");

const here = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const code = appSource.split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n");
const m = code.match(/function renderScoreMoment\([^)]*\)[\s\S]*?\n}/);
assert.ok(m, "renderScoreMoment exists in app.js");

const makeEl = () => {
  const listeners = {};
  return {
    value: "",
    textContent: "",
    className: "",
    type: "",
    maxLength: 0,
    attrs: {},
    dataset: {},
    children: [],
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    addEventListener(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    fire(type) {
      for (const fn of listeners[type] ?? []) fn();
    },
    append(...kids) {
      this.children.push(...kids);
    },
    byClass(name) {
      return this.children.find((c) => c.className === name) ?? null;
    },
  };
};

const fakeDocument = { createElement: () => makeEl() };
const IDENTITY = { name: "Grace Hopper", avatar: "initials" };

// Renders the moment into a fresh banner element; returns the banner.
const renderMoment = (scoreMoment, { insertSpy, writeSpy } = {}) => {
  const banner = makeEl();
  const factory = new Function(
    "document", "t", "sanitizeInitials", "initialsOf", "play",
    "insertScore", "writeHighScores", "scoreMoment", "highScores", "identity",
    `${m[0]}\nreturn (el, game, rerender) => renderScoreMoment(el, game, rerender);`,
  );
  const render = factory(
    fakeDocument, t, sanitizeInitials, initialsOf, () => {},
    insertSpy ?? (() => []), writeSpy ?? (() => {}),
    scoreMoment, { ttt: [] }, IDENTITY,
  );
  render(banner, "ttt", () => {});
  return banner;
};

const initialsInput = (banner) => banner.byClass("score-initials-input");

describe("T-86: the initials draft survives a repaint mid-entry", () => {
  it("keeps typed text across a re-render (language switch), not the identity prefill", () => {
    const moment = { game: "ttt", score: 120, typed: null };
    let banner = renderMoment(moment);
    const input = initialsInput(banner);
    assert.equal(input.value, "GH", "fresh moment prefills from the identity");

    // Player types, then the language switches and the banner repaints.
    input.value = "GR";
    input.fire("input");
    assert.equal(input.value, "GR", "sanitize keeps the typed pair");

    banner = renderMoment(moment); // same scoreMoment, as the app re-renders it
    assert.equal(initialsInput(banner).value, "GR", "typed draft survives the repaint");
    assert.notEqual(initialsInput(banner).value, "GH", "not rebuilt from the identity");

    // Typing continues on the new input and updates the shared draft.
    const input2 = initialsInput(banner);
    input2.value = "GRA";
    input2.fire("input");
    assert.equal(initialsInput(renderMoment(moment)).value, "GRA");
  });

  it("keeps a deliberately emptied draft empty across a repaint", () => {
    const moment = { game: "ttt", score: 90, typed: null };
    let banner = renderMoment(moment);
    const input = initialsInput(banner);
    input.value = "";
    input.fire("input");
    banner = renderMoment(moment);
    assert.equal(initialsInput(banner).value, "", "emptied field stays empty");
  });

  it("Save commits the typed draft, and a new moment starts from the identity again", () => {
    const moment = { game: "ttt", score: 120, typed: null };
    let banner = renderMoment(moment);
    const input = initialsInput(banner);
    input.value = "GR";
    input.fire("input");

    banner = renderMoment(moment); // repaint first: save must use the draft
    let inserted = null;
    let wrote = false;
    banner = renderMoment(moment, {
      insertSpy: (...args) => {
        inserted = args;
        return [{ initials: "GR" }];
      },
      writeSpy: () => {
        wrote = true;
      },
    });
    banner.byClass("score-save-btn").fire("click");
    assert.ok(inserted, "Save inserts a score");
    assert.equal(inserted[2], "GR", "inserted initials are the typed draft");
    assert.ok(wrote, "Save persists the board");

    // A fresh moment ignores the old draft.
    const fresh = { game: "ttt", score: 50, typed: null };
    assert.equal(initialsInput(renderMoment(fresh)).value, "GH");
  });
});