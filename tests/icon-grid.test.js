// DR-22 — the zombie pack picker on the home page, booted through the real
// index.html + app.js under tests/dom-stub.js. Proves behaviour: the grid is
// manifest-driven, a click applies + persists instantly, the selected state
// survives a reload, unknown stored ids fall back to initials, and nothing
// is fetched at play time (every mask url is a local file).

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

let bootSeq = 0;
async function boot(seed, opts = {}) {
  const env = installGlobals({ html, seed, ...opts });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => doc.querySelectorAll(".icon-cell");

describe("DR-22 zombie pack picker (rendered home page)", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot();
    doc = env.document;
  });
  after(() => env.restore());

  it("builds one button per manifest entry, keyboard-reachable, labelled", () => {
    const grid = doc.getElementById("icon-grid");
    assert.ok(grid, "grid container exists");
    const btns = cells(doc);
    assert.equal(btns.length, ZOMBIE_PACK.length, "grid count = manifest");
    for (const [i, btn] of btns.entries()) {
      assert.equal(btn.tagName, "BUTTON", "native button (tab/enter path)");
      const { id, name } = ZOMBIE_PACK[i];
      assert.equal(btn.getAttribute("title"), name, `tooltip: ${id}`);
      assert.equal(btn.getAttribute("aria-label"), name);
      assert.equal(btn.getAttribute("aria-pressed"), "false", "nothing pre-selected");
      assert.equal(btn.dataset.avatar, id);
    }
  });

  it("every mask url is a local file under public/ — nothing fetched at play time", () => {
    for (const btn of cells(doc)) {
      const mask = btn.querySelector(".icon-mask");
      assert.ok(mask, "cell has a mask span");
      const url = mask.style.maskImage;
      assert.match(url, /^url\("icons\/zombie\/[a-z0-9-]+\.svg"\)$/, `local pack url: ${url}`);
      assert.ok(!/https?:/.test(url), "no http(s) in any cell style");
      assert.ok(existsSync(join(here, "..", "public", url.match(/"(.+)"/)[1])), "file exists");
    }
  });

  it("the count badge matches the manifest", () => {
    const badge = doc.getElementById("pack-count");
    assert.equal(badge.textContent, `${ZOMBIE_PACK.length} icons`);
  });

  it("click applies instantly: selected state moves, profile shows the icon", () => {
    const target = cells(doc).find((b) => b.dataset.avatar === "brain");
    target.click();
    assert.equal(target.getAttribute("aria-pressed"), "true");
    for (const other of cells(doc)) {
      if (other !== target) assert.equal(other.getAttribute("aria-pressed"), "false");
    }
    const baseInitials = doc.querySelector(".avatar-option[data-avatar='initials']");
    assert.equal(baseInitials.getAttribute("aria-pressed"), "false", "base mark un-selected");
    const avatar = doc.getElementById("profile-avatar");
    assert.match(avatar.innerHTML, /icons\/zombie\/brain\.svg/, "profile avatar shows the pack icon");
  });

  it("the click persisted the identity to storage", () => {
    const stored = JSON.parse(env.window.localStorage.getItem(IDENTITY_KEY));
    assert.equal(stored.avatar, "brain");
  });

  it("rebooting with the stored identity re-selects the icon", async () => {
    const stored = env.window.localStorage.getItem(IDENTITY_KEY);
    const reenv = await boot({ [IDENTITY_KEY]: stored });
    try {
      const sel = cells(reenv.document).find((b) => b.getAttribute("aria-pressed") === "true");
      assert.equal(sel?.dataset.avatar, "brain", "selection survives reload");
      assert.match(reenv.document.getElementById("profile-avatar").innerHTML, /icons\/zombie\/brain\.svg/);
    } finally {
      reenv.restore();
    }
  });

  it("an unknown stored avatar id renders initials, no crash, nothing pressed", async () => {
    const reenv = await boot({
      [IDENTITY_KEY]: JSON.stringify({ name: "Deli", avatar: "ghost-icon", createdAt: "" }),
    });
    try {
      const pressed = cells(reenv.document).filter((b) => b.getAttribute("aria-pressed") === "true");
      assert.equal(pressed.length, 0);
      assert.match(reenv.document.getElementById("profile-avatar").innerHTML, /avatar-initials/);
    } finally {
      reenv.restore();
    }
  });

  it("#profile deep-link collapses the hero so the profile paints at the top", async () => {
    const reenv = await boot(undefined, { hash: "#profile" });
    try {
      const home = reenv.document.getElementById("home-page");
      assert.ok(home.classList.contains("pack-focus"), "home page carries .pack-focus (hero collapsed)");
      assert.ok(reenv.document.getElementById("profile"), "profile card carries the deep-link id");
      assert.ok(!reenv.document.getElementById("profile")._scrolledIntoView, "no boot scroll — the page stays at top");
      assert.equal(reenv.window.location.hash, "", "the deep-link hash is stripped (no native anchor scroll)");
      assert.equal(cells(reenv.document).length, ZOMBIE_PACK.length, "grid built on the deep-linked page");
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

  it("plain cold load keeps the hero — no .pack-focus, no scroll", () => {
    assert.ok(!doc.getElementById("home-page").classList.contains("pack-focus"), "hero stays on a plain load");
    assert.ok(!doc.getElementById("profile")._scrolledIntoView, "no scroll without the hash");
  });
});