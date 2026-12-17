// DR-20 S-3 — champion tombstone: the Home page stone between the leaderboard
// and the trophy shelf. Unit: epitaph stability (hash of champion + seasonId,
// stable per week, different when either changes), week arithmetic, local
// champion stats. Boot: crowned name + week, tap opens the epitaph dialog
// (role=dialog, focus in, Esc/backdrop/button close, focus restored), and the
// empty-soil variant with nothing to tap.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { installGlobals } from "./dom-stub.js";
import {
  epitaphIndex,
  epitaphFor,
  championScores,
  prevSeasonId,
  EPITAPH_COUNT,
} from "../src/tombstone.js";
import { seasonIdFromDate } from "../src/season.js";
import { STRINGS } from "../src/i18n.js";

// --- unit: the epitaph is local and deterministic ----------------------------

describe("tombstone: epitaph stability", () => {
  it("index stays in the pool range", () => {
    for (const [name, week] of [["Deli", "2026-W50"], ["Rival", "2026-W01"], ["", "2026-W52"]]) {
      const idx = epitaphIndex(name, week);
      assert.ok(idx >= 0 && idx < EPITAPH_COUNT, `${name}@${week} in range`);
    }
  });

  it("same champion + seasonId -> same epitaph (stable per week)", () => {
    assert.equal(epitaphIndex("Deli", "2026-W50"), epitaphIndex("Deli", "2026-W50"));
    assert.equal(epitaphFor("Deli", "2026-W50"), epitaphFor("Deli", "2026-W50"));
  });

  it("changes when the champion or the week changes", () => {
    const base = epitaphIndex("Deli", "2026-W50");
    assert.notEqual(base, epitaphIndex("Deli", "2026-W51"), "next week differs");
    assert.notEqual(base, epitaphIndex("Rival", "2026-W50"), "new champion differs");
    assert.notEqual(epitaphFor("Deli", "2026-W50"), epitaphFor("Deli", "2026-W51"));
  });

  it("the epitaph string is a real dictionary line", () => {
    const text = epitaphFor("Deli", "2026-W50");
    assert.ok(Object.values(STRINGS.en).includes(text), "found in the EN pool");
  });
});

describe("tombstone: the week arithmetic", () => {
  it("the champion's week is the season week minus one", () => {
    assert.equal(prevSeasonId("2026-W51"), "2026-W50");
  });
  it("walks back across the year boundary", () => {
    assert.equal(prevSeasonId("2026-W01"), "2025-W52");
    assert.equal(prevSeasonId("2025-W01"), "2024-W52");
  });
});

describe("tombstone: local champion stats", () => {
  it("picks the champion's best score per game by initials", () => {
    const board = {
      ttt: [{ score: 3, initials: "DEL", at: "" }],
      cf4: [],
      oth: [
        { score: 24, initials: "DEL", at: "" },
        { score: 9, initials: "ZZZ", at: "" },
      ],
      serp: [],
      zom: [{ score: 1, initials: "del", at: "" }],
    };
    assert.deepEqual(championScores(board, "Deli"), [
      { game: "ttt", score: 3 },
      { game: "oth", score: 24 },
      { game: "zom", score: 1 },
    ]);
  });
  it("no scores -> empty list", () => {
    assert.deepEqual(championScores({ ttt: [], cf4: [], oth: [], serp: [], zom: [] }, "Deli"), []);
  });
});

// --- boot integration: the real app on the real index.html --------------------

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const WEEK = seasonIdFromDate(new Date());

let bootSeq = 0;
async function boot({ champion = "Deli" } = {}) {
  const env = installGlobals({
    html,
    seed: {
      "brutest-identity": JSON.stringify({ name: "Deli", avatar: "initials", createdAt: "2026-12-01T00:00:00.000Z" }),
      "brutest-season": JSON.stringify({ seasonId: WEEK, champion, startedAt: "2026-12-14T00:00:00.000Z" }),
      "brutest-highscores": JSON.stringify({
        ttt: [{ score: 3, initials: "DEL", at: "2026-12-10T10:00:00.000Z" }],
        cf4: [],
        oth: [{ score: 24, initials: "DEL", at: "2026-12-11T10:00:00.000Z" }],
        serp: [],
        zom: [],
      }),
    },
  });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

describe("tombstone: crowned champion", () => {
  let env;
  let doc;
  let win;

  it("renders the champion name and the week", async () => {
    env = await boot();
    doc = env.document;
    win = env.window;
    const tomb = doc.querySelector("#champion-tomb .tomb.crowned");
    assert.ok(tomb, "crowned stone present");
    assert.equal(doc.querySelector("#champion-tomb .tomb-who").textContent, "Deli");
    assert.match(doc.querySelector("#champion-tomb .tomb-week").textContent, /W\d{1,2}/, "week line");
  });

  it("the stone is between the leaderboard and the trophy shelf", () => {
    const home = doc.getElementById("home-page");
    const kids = [...home.children];
    const at = (sel) => kids.findIndex((k) => k.classList && k.classList.contains(sel));
    const shrineAt = kids.findIndex((k) => k.classList && k.classList.contains("champion-shrine"));
    const boardAt = kids.findIndex((k) => k.classList && k.classList.contains("highscore"));
    const trophyAt = kids.findIndex((k) => k.classList && k.classList.contains("trophy-shelf"));
    assert.ok(shrineAt > boardAt && shrineAt < trophyAt, `order board(${boardAt}) < tomb(${shrineAt}) < trophies(${trophyAt})`);
  });

  it("tap opens the epitaph dialog with local stats", () => {
    const tomb = doc.querySelector("#champion-tomb .tomb.crowned");
    tomb.click();
    const pop = doc.querySelector(".tomb-backdrop .tomb-pop");
    assert.ok(pop, "dialog opened");
    assert.equal(pop.getAttribute("role"), "dialog");
    assert.equal(pop.getAttribute("aria-modal"), "true");
    const ep = doc.querySelector(".tomb-ep").textContent;
    assert.equal(ep, `\u201C${epitaphFor("Deli", WEEK)}\u201D`, "the stable weekly epitaph");
    const stats = doc.querySelector(".tomb-stats").textContent;
    assert.match(stats, /Othello/, "game label listed");
    assert.match(stats, /24/, "champion's own best score listed");
  });

  it("focus moves into the dialog and Esc closes, restoring focus", () => {
    assert.equal(doc.activeElement, doc.querySelector(".tomb-close"), "focus in on open");
    win._fire("keydown", { key: "Escape" });
    assert.equal(doc.querySelector(".tomb-backdrop"), null, "Esc closed the dialog");
    assert.equal(doc.activeElement, doc.querySelector("#champion-tomb .tomb.crowned"), "focus restored");
  });

  it("the backdrop closes it", () => {
    doc.querySelector("#champion-tomb .tomb.crowned").click();
    const backdrop = doc.querySelector(".tomb-backdrop");
    assert.ok(backdrop);
    backdrop.dispatch("click", { target: backdrop });
    assert.equal(doc.querySelector(".tomb-backdrop"), null, "backdrop click closed");
    // a click inside the panel does not close
    doc.querySelector("#champion-tomb .tomb.crowned").click();
    doc.querySelector(".tomb-pop").dispatch("click", { target: doc.querySelector(".tomb-pop") });
    assert.ok(doc.querySelector(".tomb-backdrop"), "panel click keeps it open");
  });

  it("the close button closes it", () => {
    doc.querySelector(".tomb-close").click();
    assert.equal(doc.querySelector(".tomb-backdrop"), null, "button closed");
    env.restore();
  });
});

describe("tombstone: no champion", () => {
  let env;
  it("empty soil, no role, no popup on tap", async () => {
    env = await boot({ champion: "" });
    const doc = env.document;
    const soil = doc.querySelector("#champion-tomb .tomb.empty-soil");
    assert.ok(soil, "empty-soil variant present");
    assert.equal(doc.querySelector("#champion-tomb .tomb.crowned"), null);
    assert.equal(soil.getAttribute("role"), null, "nothing to tap: no button role");
    soil.click();
    assert.equal(doc.querySelector(".tomb-backdrop"), null, "dead tap: no popup");
    env.restore();
  });

  it("the language switch swaps its strings", async () => {
    const it = await boot({ champion: "" });
    const soil = it.document.querySelector("#champion-tomb .tomb-soil");
    assert.equal(soil.textContent, STRINGS.en["tomb.soil"], "booted in EN");
    // the app's repaintAll fires on language change; ride the real toggle.
    it.document.getElementById("lang-it").click();
    assert.equal(it.document.querySelector("#champion-tomb .tomb-soil").textContent, STRINGS.it["tomb.soil"]);
    it.restore();
  });
});