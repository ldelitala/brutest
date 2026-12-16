// DR-17 S-2 — full-coverage audit: every remaining user-facing surface
// (achievements, season, daily labels/modes, rival name, doc title) resolves
// through the dictionaries, and the swept modules carry keys, not English
// literals. Intentional exceptions: canonical stored values ("Rival", the
// tier/mode storage strings), brand names, and initials.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { STRINGS, LANG_KEY, setLang, t } from "../src/i18n.js";
import { BADGES } from "../src/achievements.js";
import { gameLabel, modeLabel, MODE_HVH, createDaily } from "../src/daily.js";
import { seasonLabel } from "../src/season.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
const achSource = readFileSync(join(here, "..", "src", "achievements.js"), "utf8");
const dailySource = readFileSync(join(here, "..", "src", "daily.js"), "utf8");
const seasonSource = readFileSync(join(here, "..", "src", "season.js"), "utf8");

// Code lines only (comments legitimately quote the old EN copy).
// Code lines only (comments legitimately quote the old EN copy).
const code = (src) => src.split("\n").filter((l) => !l.trimStart().startsWith("//")).join("\n");
// Fake browser environment: in-memory localStorage (mirrors i18n.test.js).
function withEnv() {
  const mem = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    },
  };
  return mem;
}

describe("DR-17 S-2 coverage — achievements", () => {
  it("badge labels and descs are dictionary keys, not raw literals", () => {
    for (const b of BADGES) {
      assert.ok(b.label in STRINGS.en, `EN has ${b.label}`);
      assert.ok(b.label in STRINGS.it, `IT has ${b.label}`);
      assert.ok(b.desc in STRINGS.en, `EN has ${b.desc}`);
      assert.ok(b.desc in STRINGS.it, `IT has ${b.desc}`);
      assert.match(b.label, /^ach\.[a-z0-9-]+\.name$/, "key convention ach.<slug>.name");
      assert.match(b.desc, /^ach\.[a-z0-9-]+\.desc$/, "key convention ach.<slug>.desc");
    }
  });

  it("the trophy shelf renders badge text and aria through t()", () => {
    assert.match(appSource, /t\(badge\.label\)/, "badge name via t()");
    assert.match(appSource, /t\(badge\.desc\)/, "badge desc via t()");
    assert.match(appSource, /t\("ach\.aria\.unlocked"/, "unlocked aria via key");
    assert.match(appSource, /t\("ach\.aria\.locked"/, "locked aria via key");
    assert.doesNotMatch(code(achSource), /label: "[^"]* [^"]*"/, "no raw EN badge labels");
    assert.doesNotMatch(code(achSource), /desc: "[^"]* [^"]*"/, "no raw EN badge descs");
  });
});

describe("DR-17 S-2 coverage — season", () => {
  it("seasonLabel carries no raw copy and resolves both languages", () => {
    assert.doesNotMatch(seasonSource, /"No champion yet"/, "no-champion copy is keyed");
    assert.match(seasonSource, /t\("season\.line"/, "banner via season.line");
    const mem = withEnv();
    setLang("en");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Deli", startedAt: "" }), "Season 2026-W51 · Champion: Deli");
    assert.equal(seasonLabel({ seasonId: "2026-W50", champion: "", startedAt: "" }), "Season 2026-W50 · Champion: No champion yet");
    setLang("it");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Deli", startedAt: "" }), "Stagione 2026-W51 · Campione: Deli");
    assert.match(seasonLabel({ seasonId: "2026-W50", champion: "", startedAt: "" }), /^Stagione 2026-W50 · Campione: /);
    setLang("en");
    assert.equal(mem.get(LANG_KEY), "en");
  });

  it("the fixed Rival champion reads translated for display", () => {
    const mem = withEnv();
    setLang("en");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Rival", startedAt: "" }), "Season 2026-W51 · Champion: Rival");
    setLang("it");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Rival", startedAt: "" }), "Stagione 2026-W51 · Campione: Rivale");
    setLang("en");
  });

  it("the default Player champion reads translated for display", () => {
    const mem = withEnv();
    setLang("en");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Player", startedAt: "" }), "Season 2026-W51 · Champion: Player");
    setLang("it");
    assert.equal(seasonLabel({ seasonId: "2026-W51", champion: "Player", startedAt: "" }), "Stagione 2026-W51 · Campione: Giocatore");
    setLang("en");
  });
});

describe("DR-17 S-2 coverage — daily labels and modes", () => {
  it("game labels are dictionary keys resolved at render time", () => {
    assert.doesNotMatch(dailySource, /"tic-tac-toe": "Tic-Tac-Toe"/, "no raw EN game labels");
    const mem = withEnv();
    setLang("en");
    assert.equal(gameLabel("tic-tac-toe"), "Tic-Tac-Toe");
    assert.equal(gameLabel("connect-four"), "Connect Four");
    setLang("it");
    assert.equal(gameLabel("tic-tac-toe"), "Tris");
    assert.equal(gameLabel("connect-four"), "Forza 4");
    setLang("en");
    assert.equal(mem.get(LANG_KEY), "en");
  });

  it("mode labels resolve through keys while stored values stay canonical", () => {
    assert.equal(MODE_HVH, "Human vs Human");
    const pick = createDaily(new Date());
    assert.ok([MODE_HVH, "Easy"].includes(pick.mode), "stored modes stay canonical");
    assert.equal(modeLabel(MODE_HVH), "Human vs Human");
    assert.equal(modeLabel("Easy"), "Easy");
    assert.equal(modeLabel("Hard"), "Hard");
    assert.equal(modeLabel(""), "");
    setLang("it");
    assert.equal(modeLabel(MODE_HVH), "Uomo contro Uomo");
    assert.equal(modeLabel("Easy"), "Facile");
    assert.equal(modeLabel("Hard"), "Difficile");
    setLang("en");
  });

  it("the home daily card and history rows paint mode labels, not raw values", () => {
    assert.match(appSource, /modeLabel\(daily\.mode\)/, "daily mode painted via modeLabel");
    assert.match(appSource, /modeLabel\(match\.mode\)/, "history mode painted via modeLabel");
  });
});

describe("DR-17 S-2 coverage — rival name and leaderboard", () => {
  it("the rival row and history winner translate the fixed name for display", () => {
    assert.match(appSource, /lbl\.rival/, "rival display key used");
    assert.equal(t("lbl.rival", undefined) === undefined, false, "lbl.rival exists");
    setLang("it");
    assert.equal(t("lbl.rival"), "Rivale");
    setLang("en");
    assert.equal(t("lbl.rival"), "Rival");
  });

  it("records translate the canonical default Player name for display", () => {
    assert.match(appSource, /DEFAULT_PLAYER_NAME/, "default-name constant used in app.js");
    assert.match(appSource, /name === DEFAULT_PLAYER_NAME\) return t\("profile\.default"\)/, "displayPlayer maps Player -> profile.default");
    setLang("it");
    assert.equal(t("profile.default"), "Giocatore");
    setLang("en");
    assert.equal(t("profile.default"), "Player");
  });

  it("the home board game columns render through game keys", () => {
    assert.doesNotMatch(appSource, /label: "Tic-Tac-Toe"/, "no raw game labels in HIGHSCORE_GAMES");
    assert.match(appSource, /t\(`game\.\$\{key\}`\)/, "board game names via game.<key>");
  });
});

describe("DR-17 S-2 coverage — doc title and stragglers", () => {
  it("every aria-label in index.html carries a data-i18n-aria-label key", () => {
    const tags = html.match(/<[^>]*\baria-label="[^"]*"[^>]*>/g) || [];
    assert.ok(tags.length > 20, "audit sees the page's aria-labels");
    for (const tag of tags) {
      const m = tag.match(/\baria-label="([^"]*)"/);
      const key = tag.match(/\bdata-i18n-aria-label="([^"]*)"/);
      assert.ok(key, `aria-label "${m[1]}" is keyed`);
      assert.ok(key[1] in STRINGS.en, `EN has aria key ${key[1]}`);
      assert.ok(key[1] in STRINGS.it, `IT has aria key ${key[1]}`);
    }
  });

  it("the Othello disc-count and logo aria-labels are keyed", () => {
    assert.match(html, /id="oth-disc-count"[^>]*data-i18n-aria-label="oth\.discs\.aria"/, "disc-count aria is keyed");
    assert.ok("oth.discs.aria" in STRINGS.it, "oth.discs.aria in IT dictionary");
    assert.match(html, /class="logo"[^>]*data-i18n-aria-label="brand\.aria"/, "logo aria is keyed");
  });

  it("the document title is keyed", () => {
    assert.match(html, /<title[^>]*data-i18n="doc\.title"/, "title carries data-i18n");
    assert.ok("doc.title" in STRINGS.en && "doc.title" in STRINGS.it, "doc.title in both dictionaries");
  });

  it("no un-keyed EN copy survives in the swept modules", () => {
    assert.doesNotMatch(code(seasonSource), /"Season /, "season banner copy is keyed");
    assert.doesNotMatch(code(appSource), /— unlocked`|— locked`/, "trophy aria is keyed");
    assert.match(appSource, /topNameEl\.textContent = humanName\(\)/, "header chip reads the keyed default");
    for (const key of ["ach.first-win.name", "ach.streak-x3.name", "ach.win-each-game.name", "ach.daily-complete.name", "ach.play-3-days.name"]) {
      assert.ok(STRINGS.en[key] !== key && STRINGS.it[key] !== key, `${key} resolves in both`);
    }
  });
});