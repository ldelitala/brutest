import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, "..", "src");

const srcFiles = readdirSync(srcDir).filter((f) => f.endsWith(".js"));
const sources = Object.fromEntries(srcFiles.map((f) => [f, readFileSync(join(srcDir, f), "utf8")]));

// Collect exported names from one module source: `export function X`,
// `export const X`, `export class X`, `export { X }`, and re-export lists.
function exportedNames(source) {
  const names = new Set();
  const single = /\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g;
  for (const m of source.matchAll(single)) names.add(m[1]);
  const braces = /\bexport\s*\{([^}]*)\}/g;
  for (const m of source.matchAll(braces)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

describe("src modules — named imports resolve to real exports", () => {
  it("every `import { ... } from './mod.js'` name exists in the target module", () => {
    const importRe = /import\s*\{([^}]*)\}\s*from\s*"(\.\/[^"]+)"/g;
    let checked = 0;
    for (const [file, source] of Object.entries(sources)) {
      for (const m of source.matchAll(importRe)) {
        const target = m[2].replace(/^\.\//, "");
        if (!sources[target]) continue; // not a local src module
        const exports = exportedNames(sources[target]);
        for (const part of m[1].split(",")) {
          const name = part.trim().split(/\s+as\s+/)[0].trim();
          if (!name) continue;
          assert.ok(
            exports.has(name),
            `${file} imports { ${name} } from ${m[2]} but ${target} does not export it`
          );
          checked += 1;
        }
      }
    }
    assert.ok(checked > 10, `import cross-check actually ran (checked ${checked})`);
  });

  it("app.js imports viewFromHash so the hash deep-link (T-74) opens the game", () => {
    assert.match(
      sources["app.js"],
      /import\s*\{[^}]*\bviewFromHash\b[^}]*\}\s*from\s*"\.\/nav\.js"/,
      "app.js imports viewFromHash from nav.js"
    );
  });
});