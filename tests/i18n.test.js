// DR-17 S-1 — i18n core, language pill, static-text keys.
// Unit tests mirror tests/i18n.test.js in the spec: detection matrix,
// persistence, t() fallbacks/interpolation, key parity, chrome wiring.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { STRINGS, LANG_KEY, detectLang, getLang, setLang, t, onLangChange } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const contract = readFileSync(join(here, "..", "src", "i18n.d.ts"), "utf8");

// Contract fixtures (src/i18n.d.ts) — the shared expectations for both slices.
function contractArray(name) {
  const m = contract.match(new RegExp(name + "[^=]*=\\s*(\\[[\\s\\S]*?\\n\\]);"));
  assert.ok(m, `${name} found in contract`);
  return new Function("return " + m[1])();
}
const DETECTION_CASES = contractArray("DETECTION_CASES");
const FIXTURE_KEYS = contractArray("FIXTURE_KEYS");

// Fake browser environment: in-memory localStorage + a navigator.language.
function withEnv({ nav, stored } = {}) {
  const mem = new Map(stored ? [[LANG_KEY, stored]] : []);
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
  };
  Object.defineProperty(globalThis, "navigator", {
    value: { language: nav },
    configurable: true,
    writable: true,
  });
  return mem;
}

describe("DR-17 language detection", () => {
  it("it.* browsers default to Italian, everything else to English", () => {
    for (const { nav, expected } of DETECTION_CASES) {
      assert.equal(detectLang(nav), expected, `detectLang(${JSON.stringify(nav)})`);
      const mem = withEnv({ nav });
      assert.equal(getLang(), expected, `getLang with navigator ${JSON.stringify(nav)}`);
      assert.equal(mem.size, 0, "first visit does not persist — the choice is not explicit yet");
    }
  });
});

describe("DR-17 language persistence", () => {
  it("setLang writes brutest-lang and getLang reads it back", () => {
    const mem = withEnv({ nav: "en" });
    setLang("it");
    assert.equal(mem.get(LANG_KEY), "it");
    assert.equal(getLang(), "it");
  });

  it("a stored choice beats the browser language", () => {
    withEnv({ nav: "it-IT", stored: "en" });
    assert.equal(getLang(), "en");
  });

  it("a corrupt stored value falls back to the browser default", () => {
    withEnv({ nav: "it-CH", stored: "de" });
    assert.equal(getLang(), "it");
    withEnv({ nav: "en-US", stored: "it" });
    assert.equal(getLang(), "it");
  });

  it("setLang ignores unknown values (coerces to en)", () => {
    withEnv({ nav: "it" });
    assert.equal(setLang("de"), "en");
    assert.equal(getLang(), "en");
  });
});

describe("DR-17 t() lookup, fallback and interpolation", () => {
  it("resolves per active language", () => {
    withEnv({ nav: "en" });
    setLang("en");
    assert.equal(t("status.turn", { side: "X" }), "X's turn");
    setLang("it");
    assert.equal(t("status.turn", { side: "X" }), "Tocca a X");
    setLang("en");
  });

  it("a key missing in IT falls back to EN", () => {
    withEnv({ nav: "en" });
    setLang("it");
    const saved = STRINGS.it["status.turn"];
    delete STRINGS.it["status.turn"];
    assert.equal(t("status.turn", { side: "X" }), "X's turn");
    STRINGS.it["status.turn"] = saved;
    setLang("en");
  });

  it("a key missing in both dictionaries returns the key itself", () => {
    withEnv({ nav: "en" });
    assert.equal(t("nope.missing.key"), "nope.missing.key");
  });

  it("interpolates vars, including numeric ones", () => {
    withEnv({ nav: "en" });
    setLang("en");
    assert.equal(t("hs.msg", { n: 3 }), "3 skulli collected");
    setLang("it");
    assert.equal(t("hs.msg", { n: 3 }), "3 cranî raccolti");
    assert.equal(t("status.win", { side: "Deli" }), "Deli vince il round!");
    setLang("en");
  });
});

describe("DR-17 dictionary parity (contract)", () => {
  it("EN and IT dictionaries share the identical key set", () => {
    const en = Object.keys(STRINGS.en).sort();
    const it = Object.keys(STRINGS.it).sort();
    assert.deepEqual(it, en);
  });

  it("the contract fixture keys exist in both dictionaries with fixture values", () => {
    for (const { key, en, it } of FIXTURE_KEYS) {
      assert.equal(STRINGS.en[key], en, `EN value for ${key}`);
      assert.equal(STRINGS.it[key], it, `IT value for ${key}`);
    }
  });
});

describe("DR-17 language change notifications", () => {
  it("onLangChange fires on switch and stops after unsubscribe", () => {
    withEnv({ nav: "en" });
    const seen = [];
    const off = onLangChange((lang) => seen.push(lang));
    setLang("it");
    setLang("it"); // no change: no second notification
    assert.deepEqual(seen, ["it"]);
    off();
    setLang("en");
    assert.deepEqual(seen, ["it"]);
  });
});

describe("DR-17 header pill and static text wiring", () => {
  it("the header carries the segmented IT | EN pill right of the player chip", () => {
    assert.match(html, /<div class="top-right">/, "header groups chip + pill");
    const pill = html.match(/<div class="lang-toggle"[\s\S]*?<\/div>/);
    assert.ok(pill, "lang-toggle group exists");
    assert.match(pill[0], /role="group"/, "pill is an accessible group");
    assert.match(pill[0], /id="lang-it"[^>]*>IT</, "IT side button");
    assert.match(pill[0], /id="lang-en"[^>]*>EN</, "EN side button");
    assert.match(pill[0], /aria-pressed/, "each side carries aria-pressed");
    const whoAt = html.indexOf('class="who"');
    const pillAt = html.indexOf('class="lang-toggle"');
    assert.ok(whoAt > 0 && pillAt > whoAt, "pill sits right of the player chip");
  });

  it("the pill is styled with the blood-red active side", () => {
    assert.match(css, /\.lang-toggle\s*\{/, "pill container styled");
    assert.match(css, /\.lang-toggle button\.lang-on\s*\{\s*background: var\(--blood\)/, "active side is blood red");
  });

  it("every data-i18n key in index.html exists in both dictionaries", () => {
    const keys = new Set();
    for (const m of html.matchAll(/data-i18n(?:-html|-placeholder|-aria-label)?="([^"]+)"/g)) {
      keys.add(m[1]);
    }
    assert.ok(keys.size > 100, "the static sweep covers the main chrome (got " + keys.size + ")");
    for (const key of keys) {
      assert.ok(key in STRINGS.en, `EN has ${key}`);
      assert.ok(key in STRINGS.it, `IT has ${key}`);
    }
  });

  it("the app paints static text, wires the pill, and switches without reload", () => {
    assert.match(appSource, /function paintStatic\(\)/, "paintStatic exists");
    assert.match(appSource, /\[data-i18n\]/, "static text is painted from data-i18n keys");
    assert.match(appSource, /onLangChange\(\(\) => repaintAll\(\)\)/, "language change repaints all");
    assert.match(appSource, /setLang\(l\)/, "pill taps call setLang");
    assert.match(appSource, /renderLangToggle/, "pill state (aria-pressed + lang-on) is rendered");
    assert.doesNotMatch(appSource, /location\.reload/, "no reload on switch");
  });

  it("main-screen strings render through t() — no raw literals left", () => {
    for (const key of ["status.turn", "status.win", "status.draw", "coin.pick", "bot.on", "bot.off", "streak.x", "score.moment"]) {
      assert.match(appSource, new RegExp(`t\\("${key.replace(".", "\.")}"`), `app uses t("${key}")`);
    }
    assert.doesNotMatch(appSource, /"Play vs Bot: (On|Off)"/, "bot toggle label is keyed");
    assert.doesNotMatch(appSource, /`Streak x/, "streak label is keyed");
    assert.doesNotMatch(appSource, /'s turn`/, "turn label is keyed");
  });
});
describe("DR-17 QA regression — toggle keeps active state and localizes names", () => {
  it("repaintAll restores bot-toggle labels from the live bot mode", () => {
    // paintStatic paints every [data-i18n] target bot.off; a repaint that
    // ignores the live mode would reset a lit bot toggle on language switch.
    assert.match(appSource, /function paintBotToggles\(\)/, "paintBotToggles exists");
    const repaint = appSource.match(/function repaintAll\(\) \{[\s\S]*?\n\}/);
    assert.ok(repaint, "repaintAll exists");
    assert.match(repaint[0], /paintBotToggles\(\)/, "repaintAll repaints bot toggles");
    const paints = appSource.match(/function paintBotToggles\(\) \{[\s\S]*?\n\}/);
    assert.match(paints[0], /t\("bot\.on"\)/, "label from bot.on when on");
    assert.match(paints[0], /t\("bot\.off"\)/, "label from bot.off when off");
    for (const mode of ["botMode", "othBotMode", "cf4BotMode"]) {
      assert.match(paints[0], new RegExp(mode), `covers ${mode}`);
    }
  });

  it("unset player renders through humanName(), not the EN-only displayName()", () => {
    const renderIdentity = appSource.match(/function renderIdentity\(\) \{[\s\S]*?\n\}/);
    assert.ok(renderIdentity, "renderIdentity exists");
    assert.match(renderIdentity[0], /humanName\(\)/, "header name goes through humanName()");
    assert.doesNotMatch(renderIdentity[0], /displayName\(/, "header drops displayName()");
    const renderScoreLabels = appSource.match(/function renderScoreLabels\(\) \{[\s\S]*?\n\}/);
    assert.ok(renderScoreLabels, "renderScoreLabels exists");
    assert.match(renderScoreLabels[0], /humanName\(\)/, "score labels go through humanName()");
    assert.doesNotMatch(renderScoreLabels[0], /displayName\(/, "score labels drop displayName()");
  });

  it("home leaderboard game names come from t(), not hardcoded labels", () => {
    const renderHighScores = appSource.match(/function renderHighScores\(\) \{[\s\S]*?\n\n(?=function|\/\/)/);
    assert.ok(renderHighScores, "renderHighScores exists");
    assert.match(renderHighScores[0], /t\(`game\.\$\{key\}`\)/, "labels resolved via t(`game.${key}`)");
    assert.doesNotMatch(renderHighScores[0], /\{ key, label \}/, "no destructured hardcoded label");
  });
});

describe("DR-17 blocked-storage fallback (T-85)", () => {
  // A browser with blocked storage: getItem answers, setItem throws.
  function withBlockedStorage({ nav, stored = null } = {}) {
    Object.defineProperty(globalThis, "navigator", {
      value: { language: nav },
      configurable: true,
      writable: true,
    });
    globalThis.window = {
      localStorage: {
        getItem: (k) => (k === LANG_KEY ? stored : null),
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    };
  }

  it("the choice survives a failed persist — the pill does not snap back", () => {
    withBlockedStorage({ nav: "en" });
    setLang("it");
    assert.equal(getLang(), "it", "in-memory fallback applies after the failed write");
    assert.equal(t("status.turn", { side: "X" }), "Tocca a X", "t() follows the fallback");
    setLang("en");
    assert.equal(getLang(), "en", "switching back holds too");
    assert.equal(t("status.turn", { side: "X" }), "X's turn");
  });

  it("the failed persist beats a stale stored value", () => {
    withBlockedStorage({ nav: "en", stored: "en" });
    setLang("it");
    assert.equal(getLang(), "it", "the session choice wins over the old stored value");
  });

  it("a later successful persist clears the in-memory fallback", () => {
    withBlockedStorage({ nav: "en" });
    setLang("it");
    assert.equal(getLang(), "it");
    const mem = new Map();
    globalThis.window.localStorage = {
      getItem: (k) => (k === LANG_KEY ? "en" : null),
      setItem: (k, v) => mem.set(k, v),
    };
    setLang("en");
    assert.equal(mem.get(LANG_KEY), "en", "working storage is written again");
    assert.equal(getLang(), "en", "storage is the source of truth after the write");
  });
});
