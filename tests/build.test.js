// T-98 hotfix regression: the Cloudflare Pages build must also force
// revalidation, otherwise the edge/browser cache can serve stale i18n.js and
// app.js across releases (the shipped v2.3.0 bug: old version kicker, raw
// "hub.tile.zom.title" key, dead Zombie tile). Pages reads dist/_headers.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..");
const DIST = join(ROOT, "dist");

describe("static build ships cache-busting headers (T-98)", () => {
  it("build.mjs writes dist/_headers forcing revalidation for every path", () => {
    rmSync(DIST, { recursive: true, force: true });
    const run = spawnSync(process.execPath, [join(ROOT, "build.mjs")], { encoding: "utf8" });
    assert.equal(run.status, 0, `build ran: ${run.stderr || run.stdout}`);
    const headers = readFileSync(join(DIST, "_headers"), "utf8");
    assert.match(headers, /\/\*/, "headers apply to all paths");
    assert.match(headers, /Cache-Control:\s*no-cache/i, "assets revalidate on every visit");
    const html = readFileSync(join(DIST, "index.html"), "utf8");
    assert.match(html, /v\d+\.\d+\.\d+/, "version still substituted in dist");
    rmSync(DIST, { recursive: true, force: true });
  });
});