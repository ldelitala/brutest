import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createNav, go, isActive, isSerpPnpHash, isSerpSaveHash, viewFromHash, hashScrollTarget } from "../src/nav.js";

const views = [
  { id: "home", type: "home" },
  { id: "ttt", type: "game" },
  { id: "cf4", type: "game" },
  { id: "oth", type: "game" },
  { id: "serp", type: "game" },
  { id: "history", type: "history" },
  { id: "scores", type: "scores" },
];

describe("Mini Arcade: hub + pages navigation", () => {
  it("defaults the active view to the first home view", () => {
    const nav = createNav(views);
    assert.equal(nav.active, "home");
  });

  it("falls back to the first view when no home view exists", () => {
    const nav = createNav([{ id: "a", type: "game" }]);
    assert.equal(nav.active, "a");
  });

  it("go() switches to a registered view", () => {
    let nav = createNav(views);
    nav = go(nav, "cf4");
    assert.equal(nav.active, "cf4");
    assert.equal(isActive(nav, "cf4"), true);
    assert.equal(isActive(nav, "home"), false);
  });

  it("go() ignores an unregistered view id", () => {
    const nav = createNav(views);
    assert.equal(go(nav, "nope"), nav);
    assert.equal(nav.active, "home");
  });

  it("go() activates the scores view (DR-14 S-2)", () => {
    const nav = go(createNav(views), "scores");
    assert.equal(nav.active, "scores");
    assert.equal(isActive(nav, "scores"), true);
  });

  it("tracks active view as an immutable nav state", () => {
    const nav = createNav(views);
    const next = go(nav, "history");
    assert.equal(nav.active, "home"); // original unchanged
    assert.equal(next.active, "history");
    assert.equal(isActive(next, "history"), true);
  });
});

describe("Mini Arcade: hash deep-links", () => {
  it("maps #othello to the oth view", () => {
    assert.equal(viewFromHash("#othello", views), "oth");
  });

  it("maps short and long game hashes (case-insensitive)", () => {
    assert.equal(viewFromHash("#oth", views), "oth");
    assert.equal(viewFromHash("#Tic-Tac-Toe", views), "ttt");
    assert.equal(viewFromHash("#ttt", views), "ttt");
    assert.equal(viewFromHash("#connect-four", views), "cf4");
    assert.equal(viewFromHash("#cf4", views), "cf4");
    assert.equal(viewFromHash("#history", views), "history");
    assert.equal(viewFromHash("#serp", views), "serp");
    assert.equal(viewFromHash("#serpents", views), "serp");
    assert.equal(viewFromHash("#Serpents", views), "serp");
  });

  it("maps Pass & Play hashes to the serp view (DR-18 S-2)", () => {
    assert.equal(viewFromHash("#serp-pnp", views), "serp");
    assert.equal(viewFromHash("#pass-play", views), "serp");
    assert.equal(viewFromHash("#pnp", views), "serp");
    assert.equal(viewFromHash("#Pass-Play", views), "serp");
    assert.equal(isSerpPnpHash("#serp-pnp"), true);
    assert.equal(isSerpPnpHash("#pass-play"), true);
    assert.equal(isSerpPnpHash("#PnP"), true);
    assert.equal(isSerpPnpHash("#serp"), false);
    assert.equal(isSerpPnpHash("#oth"), false);
    assert.equal(isSerpPnpHash(undefined), false);
  });

  it("routes the seeded Continue-row deep links to home", () => {
    assert.equal(viewFromHash("#serp-save", views), "home");
    assert.equal(viewFromHash("#serp-continue", views), "home");
    assert.equal(viewFromHash("#Serp-Save", views), "home");
    assert.equal(isSerpSaveHash("#serp-save"), true);
    assert.equal(isSerpSaveHash("#serp-continue"), true);
    assert.equal(isSerpSaveHash("#serp"), false);
    assert.equal(isSerpSaveHash("#serp-pnp"), false);
    assert.equal(isSerpSaveHash(undefined), false);
  });

  it("ignores a ?query suffix after the alias", () => {
    assert.equal(viewFromHash("#serp?mid", views), "serp");
    assert.equal(viewFromHash("#oth?x=1", views), "oth");
    assert.equal(viewFromHash("#nope?mid", views), null);
  });

  it("maps Scores-page hashes (DR-16 S-2 verification deep-links)", () => {
    assert.equal(viewFromHash("#scores", views), "scores");
    assert.equal(viewFromHash("#high-scores", views), "scores");
    assert.equal(viewFromHash("#highscores", views), "scores");
  });

  it("returns null for empty or unknown hashes", () => {
    assert.equal(viewFromHash("", views), null);
    assert.equal(viewFromHash("#nope", views), null);
    assert.equal(viewFromHash(undefined, views), null);
  });

  it("ignores an alias whose view is not registered", () => {
    assert.equal(viewFromHash("#othello", [{ id: "home", type: "home" }]), null);
  });

  it("maps Ledger-page hashes to the history view (T-113 re-shoot)", () => {
    assert.equal(viewFromHash("#ledger", views), "history");
    assert.equal(viewFromHash("#registro", views), "history");
    assert.equal(viewFromHash("#LEDGER", views), "history");
  });

  it("maps scroll-target hashes for on-screen captures (T-113 re-shoot)", () => {
    assert.equal(hashScrollTarget("#trophy"), "trophy");
    assert.equal(hashScrollTarget("#shelf"), "trophy");
    assert.equal(hashScrollTarget("#trophy-shelf"), "trophy");
    assert.equal(hashScrollTarget("#badges"), "trophy");
    assert.equal(hashScrollTarget("#Trophy"), "trophy");
    assert.equal(hashScrollTarget("#trophy?x=1"), "trophy");
    assert.equal(hashScrollTarget(""), null);
    assert.equal(hashScrollTarget("#home"), null);
    assert.equal(hashScrollTarget("#nope"), null);
    assert.equal(hashScrollTarget(undefined), null);
  });
});
