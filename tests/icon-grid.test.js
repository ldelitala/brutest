// DR-22 / T-116 — the zombie pack picker, reworked from an inline scrolling
// grid into a menu opened by a button. Proves behaviour through the real
// index.html + app.js under tests/dom-stub.js: the menu opens/closes (button,
// close button, backdrop, Esc), cells apply + persist instantly, the top-right
// user icon carries the picked pack mark, saving collapses the profile card,
// and clicking the top-right chip (name + icon) reopens it for editing.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { ZOMBIE_PACK } from "../src/icons-pack.js";
import { IDENTITY_KEY } from "../src/identity.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

let bootSeq = 0;
async function boot(seed, opts = {}) {
  const env = installGlobals({ html, seed, ...opts });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => doc.querySelectorAll(".icon-cell");
const packCells = (doc) => cells(doc).filter((b) => b.dataset.avatar !== "initials");
const savedIdentity = (name = "Deli") =>
  JSON.stringify({ name, avatar: "initials", createdAt: "2026-12-16T00:00:00.000Z" });

describe("T-116 pack menu + collapsible profile (rendered home page)", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot();
    doc = env.document;
  });
  after(() => env.restore());

  it("the menu starts closed and the open button opens it", () => {
    const menu = doc.getElementById("pack-menu");
    const open = doc.getElementById("pack-open-btn");
    assert.ok(menu, "menu overlay exists");
    assert.ok(open && open.tagName === "BUTTON", "pack opens from a real button");
    assert.equal(menu.hidden, true, "menu closed at boot");
    open.click();
    assert.equal(menu.hidden, false, "open button reveals the menu");
    doc.getElementById("pack-menu-close").click();
    assert.equal(menu.hidden, true, "close button hides it again");
  });

  it("Esc closes the menu; a backdrop click closes it", async () => {
    const reenv = await boot();
    const { document: d, window: win } = reenv;
    const menu = d.getElementById("pack-menu");
    d.getElementById("pack-open-btn").click();
    assert.equal(menu.hidden, false);
    win._fire("keydown", { key: "Escape" });
    assert.equal(menu.hidden, true, "Esc closes");
    d.getElementById("pack-open-btn").click();
    d.querySelector(".pack-menu-backdrop").click();
    assert.equal(menu.hidden, true, "backdrop click closes");
    reenv.restore();
  });

  it("the grid holds one initials cell plus one button per manifest entry", () => {
    const all = cells(doc);
    assert.equal(all.length, ZOMBIE_PACK.length + 1, "initials + pack cells");
    assert.equal(all[0].dataset.avatar, "initials", "initials is the first option");
    for (const [i, btn] of packCells(doc).entries()) {
      assert.equal(btn.tagName, "BUTTON", "native button (tab/enter path)");
      const { id, name } = ZOMBIE_PACK[i];
      assert.equal(btn.getAttribute("title"), name, `tooltip: ${id}`);
      assert.equal(btn.getAttribute("aria-label"), name);
      assert.equal(btn.getAttribute("aria-pressed"), "false", "nothing pre-selected");
      assert.equal(btn.dataset.avatar, id);
    }
  });

  it("the base three label buttons are gone", () => {
    assert.equal(doc.querySelector(".avatar-option"), null, "Initials/Bone/Blood buttons removed");
    assert.ok(!/class="profile-avatars"/.test(html), "no base-avatar group in the HTML");
  });

  it("every pack mask url is a local file under public/ — nothing fetched at play time", () => {
    for (const btn of packCells(doc)) {
      const mask = btn.querySelector(".icon-mask");
      assert.ok(mask, "cell has a mask span");
      const url = mask.style.maskImage;
      assert.match(url, /^url\("icons\/zombie\/[a-z0-9-]+\.svg"\)$/, `local pack url: ${url}`);
      assert.ok(!/https?:/.test(url), "no http(s) in any cell style");
      assert.ok(existsSync(join(here, "..", "public", url.match(/"(.+)"/)[1])), "file exists");
    }
  });

  it("the count badge matches the manifest", () => {
    assert.equal(doc.getElementById("pack-count").textContent, `${ZOMBIE_PACK.length} icons`);
  });

  it("the menu grid does not scroll inside the card — no max-height clip", () => {
    assert.match(css, /\.pack-menu-panel/, "menu panel styled");
    const gridRule = css.match(/\.icon-grid\s*\{[^}]*\}/)[0];
    assert.ok(!/max-height/.test(gridRule), "no inner scroll limit on the grid");
  });

  it("click applies instantly: selected state moves, profile + top icon show the mark", () => {
    const target = packCells(doc).find((b) => b.dataset.avatar === "brain");
    target.click();
    assert.equal(target.getAttribute("aria-pressed"), "true");
    for (const other of packCells(doc)) {
      if (other !== target) assert.equal(other.getAttribute("aria-pressed"), "false");
    }
    assert.match(
      doc.getElementById("profile-avatar").innerHTML,
      /icons\/zombie\/brain\.svg/,
      "profile avatar shows the pack icon",
    );
    assert.match(
      doc.getElementById("top-avatar").innerHTML,
      /icons\/zombie\/brain\.svg/,
      "top-right user icon shows the pack icon",
    );
    assert.equal(doc.getElementById("pack-menu").hidden, true, "picking closes the menu");
  });

  it("the click persisted the identity to storage", () => {
    const stored = JSON.parse(env.window.localStorage.getItem(IDENTITY_KEY));
    assert.equal(stored.avatar, "brain");
  });

  it("rebooting with the stored identity re-selects the icon everywhere", async () => {
    const stored = env.window.localStorage.getItem(IDENTITY_KEY);
    const reenv = await boot({ [IDENTITY_KEY]: stored });
    try {
      const sel = packCells(reenv.document).find((b) => b.getAttribute("aria-pressed") === "true");
      assert.equal(sel?.dataset.avatar, "brain", "selection survives reload");
      assert.match(reenv.document.getElementById("profile-avatar").innerHTML, /icons\/zombie\/brain\.svg/);
      assert.match(reenv.document.getElementById("top-avatar").innerHTML, /icons\/zombie\/brain\.svg/);
    } finally {
      reenv.restore();
    }
  });

  it("the initials cell restores the initials mark", () => {
    const ini = cells(doc).find((b) => b.dataset.avatar === "initials");
    ini.click();
    assert.equal(ini.getAttribute("aria-pressed"), "true");
    assert.match(doc.getElementById("profile-avatar").innerHTML, /avatar-initials/);
    assert.match(doc.getElementById("top-avatar").innerHTML, /avatar-initials/);
    assert.equal(JSON.parse(env.window.localStorage.getItem(IDENTITY_KEY)).avatar, "initials");
  });

  it("an unknown stored avatar id renders initials, no crash, nothing pressed", async () => {
    const reenv = await boot({
      [IDENTITY_KEY]: JSON.stringify({ name: "Deli", avatar: "ghost-icon", createdAt: "" }),
    });
    try {
      const pressed = cells(reenv.document).filter((b) => b.getAttribute("aria-pressed") === "true");
      assert.equal(pressed.length, 1, "only the fallback cell is pressed");
      assert.equal(pressed[0].dataset.avatar, "initials", "fallback = initials");
      assert.match(reenv.document.getElementById("profile-avatar").innerHTML, /avatar-initials/);
    } finally {
      reenv.restore();
    }
  });

  it("saving collapses the profile section", () => {
    const profile = doc.getElementById("profile");
    doc.getElementById("profile-name").value = "Deli";
    doc.getElementById("identity-save-btn").click();
    assert.ok(profile.classList.contains("collapsed"), "profile card collapses after Save");
    assert.equal(doc.querySelector(".profile-fields").hidden, true, "fields hidden");
  });

  it("a saved identity boots collapsed; the top-right chip reopens it", async () => {
    const reenv = await boot({ [IDENTITY_KEY]: savedIdentity() });
    try {
      const profile = reenv.document.getElementById("profile");
      assert.ok(profile.classList.contains("collapsed"), "saved profile starts collapsed");
      const chip = reenv.document.getElementById("who-chip");
      assert.ok(chip && chip.tagName === "BUTTON", "the name/icon chip is a button");
      chip.click();
      assert.ok(!profile.classList.contains("collapsed"), "chip click expands the profile");
      assert.equal(reenv.document.querySelector(".profile-fields").hidden, false);
      assert.ok(reenv.document.getElementById("home-page").hidden === false, "lands on home");
      assert.ok(profile._scrolledIntoView, "profile revealed");
    } finally {
      reenv.restore();
    }
  });

  it("the chip toggles back down on a second click", async () => {
    const reenv = await boot({ [IDENTITY_KEY]: savedIdentity() });
    try {
      const chip = reenv.document.getElementById("who-chip");
      const profile = reenv.document.getElementById("profile");
      chip.click(); // expand
      chip.click(); // toggle down
      assert.ok(profile.classList.contains("collapsed"), "second click collapses again");
    } finally {
      reenv.restore();
    }
  });

  it("#profile deep-link collapses the hero AND expands the card", async () => {
    const reenv = await boot({ [IDENTITY_KEY]: savedIdentity() }, { hash: "#profile" });
    try {
      const home = reenv.document.getElementById("home-page");
      assert.ok(home.classList.contains("pack-focus"), "home page carries .pack-focus (hero collapsed)");
      const profile = reenv.document.getElementById("profile");
      assert.ok(!profile.classList.contains("collapsed"), "deep link expands the card");
      assert.ok(!profile._scrolledIntoView, "no boot scroll — the page stays at top");
      assert.equal(reenv.window.location.hash, "", "the deep-link hash is stripped (no native anchor scroll)");
    } finally {
      reenv.restore();
    }
  });

  it("#pack alias deep-links to the same profile section", async () => {
    const reenv = await boot(undefined, { hash: "#pack" });
    try {
      assert.ok(reenv.document.getElementById("home-page").classList.contains("pack-focus"), "#pack collapses the hero");
    } finally {
      reenv.restore();
    }
  });

  it("a fresh (unsaved) visitor sees the profile expanded", async () => {
    const reenv = await boot();
    try {
      assert.ok(!reenv.document.getElementById("profile").classList.contains("collapsed"), "no identity -> open card");
      assert.ok(!reenv.document.getElementById("home-page").classList.contains("pack-focus"), "hero stays on a plain load");
    } finally {
      reenv.restore();
    }
  });
});