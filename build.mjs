// Zero-dependency static build for Cloudflare Pages.
// Emits dist/ with the app at the document root: index.html, styles.css, src/.
import { readFile, copyFile, mkdir, readdir, writeFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const DIST = join(ROOT, "dist");
const PUBLIC = join(ROOT, "public");
const SRC = join(ROOT, "src");

const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
const VERSION = pkg.version;

await mkdir(join(DIST, "src"), { recursive: true });

// index.html with the version placeholder resolved (same as server.js).
let html = await readFile(join(PUBLIC, "index.html"), "utf8");
html = html.replace(/v@VERSION@/g, `v${VERSION}`);
await mkdir(DIST, { recursive: true });
await writeFile(join(DIST, "index.html"), html);
// styles.css is static; only the version placeholder lives in index.html.
await copyFile(join(PUBLIC, "styles.css"), join(DIST, "styles.css"));

// Copy the whole src/ tree (game logic + app entry) into dist/src/.
for (const name of await readdir(SRC)) {
  let body = await readFile(join(SRC, name), "utf8");
  // src/i18n.js carries v@VERSION@ inside its kicker dictionary keys.
  if (name === "i18n.js") body = body.replace(/v@VERSION@/g, `v${VERSION}`);
  await writeFile(join(DIST, "src", name), body);
}

// T-112 (DR-22): the zombie icon pack ships with the game — copy public/icons
// (recursive, whole tree) so dist/ runs offline with the pack included.
const PUB_ICONS = join(PUBLIC, "icons");
if (existsSync(PUB_ICONS)) {
  for (const sub of await readdir(PUB_ICONS)) {
    const from = join(PUB_ICONS, sub);
    if (!(await stat(from)).isDirectory()) continue;
    await mkdir(join(DIST, "icons", sub), { recursive: true });
    for (const file of await readdir(from)) {
      await copyFile(join(from, file), join(DIST, "icons", sub, file));
    }
  }
}

console.log(`built dist/ (v${VERSION})`);

// T-98: force revalidation on Cloudflare Pages. Without cache headers the
// browser/edge served stale i18n.js and app.js across releases (the v2.3.0
// hotfix: old version kicker, raw hub.tile.zom.title key, dead Zombie tile).
// Pages reads this file and applies the rule to every path.
await writeFile(join(DIST, "_headers"), "/*\n  Cache-Control: no-cache\n");
