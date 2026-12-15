import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createNav, go, isActive } from "../src/nav.js";

const views = [
  { id: "home", type: "home" },
  { id: "ttt", type: "game" },
  { id: "cf4", type: "game" },
  { id: "oth", type: "game" },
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
