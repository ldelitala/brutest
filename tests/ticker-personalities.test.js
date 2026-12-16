// DR-20 S-2 — ticker personalities. The blood ticker slips flavour segments
// (rumours, moon phases, tiny haiku) between its base battle cries. Pure
// unit side with an injected rng; one boot-level DOM check that the real
// span text keeps the doubled repeat the marquee loops on.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { STRINGS } from "../src/i18n.js";
import {
  TICKER_SEP,
  FLAVOUR_KEYS,
  RUMOUR_COUNT,
  HAIKU_COUNT,
  MOON_COUNT,
  moonKey,
  moonPhaseIndex,
  mulberry32,
  dayRng,
  buildTickerSegments,
  buildTickerText,
} from "../src/sparks.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

const enT = (key) => STRINGS.en[key] ?? key;
const cryList = () => STRINGS.en["ticker.cries"].split(TICKER_SEP);
const flavourValues = () => new Set(FLAVOUR_KEYS.map((k) => STRINGS.en[k]));

describe("DR-20 S-2 — ticker personality (src/sparks.js)", () => {
  it("the flavour pool has at least 25 lines, all resolving in EN", () => {
    assert.ok(RUMOUR_COUNT + HAIKU_COUNT + MOON_COUNT >= 25, "pool >= 25 lines");
    assert.equal(FLAVOUR_KEYS.length, RUMOUR_COUNT + HAIKU_COUNT + MOON_COUNT);
    for (const key of FLAVOUR_KEYS) {
      assert.ok(typeof STRINGS.en[key] === "string" && STRINGS.en[key].length > 0, `EN has ${key}`);
      assert.ok(typeof STRINGS.it[key] === "string" && STRINGS.it[key].length > 0, `IT has ${key}`);
    }
  });

  it("every base cry is present, plus at least one flavour segment", () => {
    const segs = buildTickerSegments({ t: enT, rng: mulberry32(7) });
    for (const cry of cryList()) assert.ok(segs.includes(cry), `cry kept: ${cry}`);
    const flavours = segs.filter((s) => !cryList().includes(s));
    assert.ok(flavours.length >= 1, "at least one flavour segment per loop");
    const pool = flavourValues();
    for (const f of flavours) assert.ok(pool.has(f), "flavour comes from the pool");
  });

  it("flavours never repeat within one loop, one lands roughly every third cry", () => {
    const segs = buildTickerSegments({ t: enT, rng: mulberry32(3) });
    const flavours = segs.filter((s) => !cryList().includes(s));
    assert.equal(new Set(flavours).size, flavours.length, "no repeats in the loop");
    // First flavour slips in after the third base cry.
    const cries = cryList();
    assert.equal(segs[0], cries[0]);
    assert.equal(segs[1], cries[1]);
    assert.equal(segs[2], cries[2]);
    assert.ok(!cries.includes(segs[3]), "flavour after the third cry");
  });

  it("the moon phase segment matches the local date", () => {
    const date = new Date(2026, 11, 16, 12, 0, 0); // local noon, this week
    const idx = moonPhaseIndex(date);
    assert.ok(idx >= 0 && idx < MOON_COUNT);
    const segs = buildTickerSegments({ t: enT, date, rng: mulberry32(11) });
    assert.ok(
      segs.includes(STRINGS.en[moonKey(idx)]),
      `today's moon (${STRINGS.en[moonKey(idx)]}) is on the wire`,
    );
  });

  it("is deterministic for a fixed seed, day-stable otherwise", () => {
    const date = new Date(2026, 11, 16);
    const a = buildTickerText({ t: enT, date, rng: mulberry32(42) });
    const b = buildTickerText({ t: enT, date, rng: mulberry32(42) });
    assert.equal(a, b, "same seed -> same ticker");
    const d1 = dayRng(date);
    const d2 = dayRng(date);
    assert.equal(d1(), d2(), "same day -> same draw");
  });

  it("keeps the doubled repeat so the marquee seam loops seamlessly", () => {
    const text = buildTickerText({ t: enT, rng: mulberry32(5) });
    assert.equal(text.length % 2, 0, "even length: two identical halves");
    const half = text.slice(0, text.length / 2);
    assert.equal(half, text.slice(text.length / 2), "second half mirrors the first");
    assert.ok(half.endsWith(TICKER_SEP), "half ends on the &nbsp;///&nbsp; separator");
    assert.ok(text.includes(TICKER_SEP), "separator preserved");
  });

  it("swaps span content only: marquee CSS and aria-hidden stay put", () => {
    assert.match(css, /\.ticker span \{[^}]*animation: tick 42s linear infinite;/, "marquee animation untouched");
    assert.match(html, /class="ticker" aria-hidden="true"/, "ticker stays aria-hidden");
    assert.doesNotMatch(html, /class="ticker"[^>]*>\s*<span data-i18n=/, "span no longer painted by data-i18n");
  });
});

describe("DR-20 S-2 — ticker personality (booted DOM)", () => {
  it("the real .ticker span ends with the doubled repeat after boot", async () => {
    const { installGlobals } = await import("./dom-stub.js");
    const env = installGlobals({ html });
    try {
      const url = new URL("../src/app.js", import.meta.url);
      url.searchParams.set("boot", "ticker-dom-1");
      await import(url.href);
      const span = env.document.querySelector(".ticker span");
      assert.ok(span, "ticker span exists");
      const text = span.textContent;
      const half = text.slice(0, text.length / 2);
      assert.equal(text.length % 2, 0, "doubled repeat");
      assert.equal(half, text.slice(text.length / 2), "seamless marquee: halves identical");
      const cries = STRINGS.en["ticker.cries"].split(TICKER_SEP);
      for (const cry of cries) assert.ok(half.includes(cry), `booted line keeps "${cry}"`);
      const flavours = half.split(TICKER_SEP).filter((s) => s && !cryList().includes(s));
      assert.ok(flavours.length >= 1, "booted line carries flavour");
    } finally {
      env.restore();
    }
  });
});