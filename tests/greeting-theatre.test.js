// DR-20 S-3 — greeting theatre: a returning player (saved name, no first-run
// prompt) is greeted by a sign-holder zombie. Unit-level spawns through the
// dom-stub doubles, then the real app booted on the real index.html proves
// the wiring: fires with a name, once per session (sessionStorage guard),
// clamped sign, walk-out cleanup, and the reduced-motion static path.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { installGlobals, makeDocument, makeWindow } from "./dom-stub.js";
import { initGreeting, clampName, GREETED_KEY, SIGN_NAME_MAX } from "../src/greeting.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MINI = '<section id="home-page"><section class="hero"><div class="graveyard"></div></section></section>';

function fakeWin({ reduceMotion = false, session = {} } = {}) {
  const document = makeDocument(MINI);
  const win = makeWindow({ document, reduceMotion });
  for (const [k, v] of Object.entries(session)) win.sessionStorage.setItem(k, v);
  return win;
}

// --- unit: clamp + guards ----------------------------------------------------

describe("greeting: sign name clamping", () => {
  it("trims and clamps to 24 chars", () => {
    assert.equal(clampName(" Deli "), "Deli");
    assert.equal(clampName("x".repeat(40)), "x".repeat(SIGN_NAME_MAX));
    assert.equal(clampName("D".repeat(24)).length, SIGN_NAME_MAX);
  });
  it("non-strings clamp to empty", () => {
    assert.equal(clampName(null), "");
    assert.equal(clampName("   "), "");
  });
});

describe("greeting: fire guards", () => {
  it("no name -> no greeting", () => {
    const win = fakeWin();
    assert.equal(initGreeting(win, { name: "" }), null);
    assert.equal(win.document.querySelector(".sign-holder"), null);
    assert.equal(win.sessionStorage.getItem(GREETED_KEY), null, "guard untouched");
  });

  it("already greeted this session -> no second greeting", () => {
    const win = fakeWin({ session: { [GREETED_KEY]: "1" } });
    assert.equal(initGreeting(win, { name: "Deli" }), null);
    assert.equal(win.document.querySelector(".sign-holder"), null);
  });

  it("spawn sets the session guard so the tab never re-greets", () => {
    const win = fakeWin();
    assert.ok(initGreeting(win, { name: "Deli" }));
    assert.equal(win.sessionStorage.getItem(GREETED_KEY), "1");
    assert.equal(initGreeting(win, { name: "Deli" }), null, "second call suppressed");
  });
});

describe("greeting: the spawn itself", () => {
  it("clone rides --zs (never a raw transform), stays aria-hidden", () => {
    const win = fakeWin();
    const zed = initGreeting(win, { name: "Deli" });
    assert.ok(zed.classList.contains("zed"), "reuses the .zed pattern");
    assert.ok(zed.classList.contains("sign-holder"));
    assert.equal(zed.getAttribute("aria-hidden"), "true");
    assert.equal(zed.style._vars["--zs"], "1", "size via --zs custom property");
    assert.equal(zed.style.transform, undefined, "no raw transform on the clone");
  });

  it("the sign shows the welcome line with the clamped name", () => {
    const win = fakeWin();
    const zed = initGreeting(win, { name: `  ${"D".repeat(30)}  ` });
    const sign = zed.querySelector(".sign");
    assert.ok(sign, "sign plank present");
    assert.equal(sign.textContent, `Welcome back, ${"D".repeat(SIGN_NAME_MAX)}`);
    assert.ok(zed.querySelector(".stick"), "sign stick present");
  });

  it("walks in, holds, walks out, and the node leaves on animationend", async () => {
    const win = fakeWin();
    const zed = initGreeting(win, { name: "Deli", holdMs: 30, outMs: 30 });
    const graveyard = win.document.querySelector(".graveyard");
    await sleep(50); // past the hold
    assert.ok(zed.classList.contains("out"), "walk-out class applied after the hold");
    zed.dispatch("animationend", { animationName: "sign-in" });
    assert.ok(graveyard.querySelector(".sign-holder"), "unrelated animation does not remove");
    zed.dispatch("animationend", { animationName: "sign-out" });
    assert.equal(graveyard.querySelector(".sign-holder"), null, "removed on sign-out end");
  });

  it("a missed animationend still cleans up (timer backstop)", async () => {
    const win = fakeWin();
    initGreeting(win, { name: "Deli", holdMs: 10, outMs: 10 });
    const graveyard = win.document.querySelector(".graveyard");
    assert.ok(graveyard.querySelector(".sign-holder"));
    await sleep(600); // holdMs + outMs + backstop slack
    assert.equal(graveyard.querySelector(".sign-holder"), null, "backstop removed the node");
  });

  it("reduced motion: static sign, no walk classes, same cleanup", async () => {
    const win = fakeWin({ reduceMotion: true });
    const zed = initGreeting(win, { name: "Deli", holdMs: 20 });
    assert.ok(zed.classList.contains("reduced"), "static variant");
    assert.ok(!zed.classList.contains("out"), "never walks out via keyframes");
    await sleep(50);
    assert.equal(win.document.querySelector(".sign-holder"), null, "lifts away after the hold");
  });
});

// --- boot integration: the real app on the real index.html --------------------

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const IDENTITY = { name: "Deli", avatar: "initials", createdAt: "2026-12-01T00:00:00.000Z" };

let bootSeq = 0;
async function boot({ seed = {}, session = {}, reduceMotion = false } = {}) {
  const env = installGlobals({
    html,
    seed: { "brutest-identity": JSON.stringify(IDENTITY), ...seed },
    reduceMotion,
  });
  for (const [k, v] of Object.entries(session)) env.window.sessionStorage.setItem(k, v);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

describe("greeting: app boot on Home", () => {
  let env;
  it("a saved name greets at boot and marks the session", async () => {
    env = await boot();
    const zed = env.document.querySelector(".graveyard .zed.sign-holder");
    assert.ok(zed, "sign-holder spawned in the graveyard");
    const sign = zed.querySelector(".sign");
    assert.equal(sign.textContent, "Welcome back, Deli");
    assert.equal(env.window.sessionStorage.getItem(GREETED_KEY), "1", "session marked");
    env.restore();
  });

  it("a reload in the same session (guard set) does not greet twice", async () => {
    const second = await boot({ session: { [GREETED_KEY]: "1" } });
    assert.equal(second.document.querySelector(".graveyard .zed.sign-holder"), null);
    second.restore();
  });
});