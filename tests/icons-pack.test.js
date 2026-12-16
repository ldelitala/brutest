// DR-22 — the zombie pack manifest is the single source of truth: the grid,
// the count badge and identity acceptance all derive from it. Pins the shape,
// the ≥30 floor (a failed fetch drops slugs, never stalls), the asset files
// on disk, and the credit line.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ZOMBIE_PACK, PACK_IDS, PACK_PATH } from "../src/icons-pack.js";

const here = dirname(fileURLToPath(import.meta.url));
const ICON_DIR = join(here, "..", "public", "icons", "zombie");

describe("DR-22 zombie icon pack manifest", () => {
  it("holds at least 30 entries with unique ids and non-empty names", () => {
    assert.ok(ZOMBIE_PACK.length >= 30, `>=30 icons (got ${ZOMBIE_PACK.length})`);
    const ids = ZOMBIE_PACK.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length, "ids unique");
    assert.equal(PACK_IDS.size, ids.length, "PACK_IDS mirrors the manifest");
    for (const { id, name } of ZOMBIE_PACK) {
      assert.match(id, /^[a-z0-9-]+$/, `slug-shaped id: ${id}`);
      assert.ok(typeof name === "string" && name.trim().length > 0, `named: ${id}`);
    }
  });

  it("PACK_PATH points at icons/zombie/<id>.svg", () => {
    assert.equal(PACK_PATH("brain"), "icons/zombie/brain.svg");
  });

  it("every id has its single-path SVG on disk", () => {
    for (const { id } of ZOMBIE_PACK) {
      const file = join(ICON_DIR, `${id}.svg`);
      assert.ok(existsSync(file), `${id}.svg exists`);
      const svg = readFileSync(file, "utf8");
      assert.match(svg, /<svg/, `${id} is an svg`);
      assert.match(svg, / d="/, `${id} has a path`);
      assert.match(svg, /viewBox="0 0 512 512"/, `${id} uses the 512 viewBox`);
      assert.equal(
        (svg.match(/<path/g) ?? []).length,
        1,
        `${id} is single-path (masks recolor one silhouette)`,
      );
    }
  });

  it("the directory holds no orphan svgs beyond the manifest", () => {
    const files = readdirSync(ICON_DIR).filter((f) => f.endsWith(".svg"));
    assert.equal(files.length, ZOMBIE_PACK.length, "one file per manifest entry");
  });

  it("CREDITS.md credits game-icons.net (CC BY)", () => {
    const credits = readFileSync(join(ICON_DIR, "CREDITS.md"), "utf8");
    assert.match(credits, /game-icons\.net/);
    assert.match(credits, /CC BY/);
  });
});