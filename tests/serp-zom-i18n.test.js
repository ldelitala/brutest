// T-99 QA bounce — Serpents & Zombie game screens must pass the IT/EN check:
//  1. Serpents markup (hub controls + #game-serp) carries data-i18n keys.
//  2. The dictionaries carry the Serpents game-page copy in BOTH languages.
//  3. serpRender resolves its status/side/streak copy through t() — a live
//     language switch translates the active board.
//  4. repaintAll wires serpRender() AND zomSetLang(getLang()), so an active
//     Serpents or Zombie board follows the toggle.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { STRINGS, setLang, t } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

// The #game-serp section (from its opening tag to the next page comment).
const serpSection = html.slice(
  html.indexOf('<section id="game-serp"'),
  html.indexOf("<!-- =====", html.indexOf('<section id="game-serp"')),
);
assert.ok(serpSection.length > 200, "the audit sees the Serpents section");

let bootSeq = 0;
async function boot(hash) {
  const env = installGlobals({ html, hash });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const SERP_KEYS = [
  "serp.side.bone", "serp.side.blood", "serp.chip.turn",
  "serp.now.moving", "serp.turn.tag",
  "serp.band.breakthrough", "serp.band.eliminated",
  "serp.status.win", "serp.status.turn", "serp.status.blood-thinking",
  "serp.note", "serp.new-battle", "serp.pnp", "serp.hub.note", "serp.hub.diff",
  "demo.pick.bone", "demo.pick.blood",
];

describe("T-99: Serpents copy lives in the dictionaries", () => {
  it("both languages carry every Serpents game-page key, resolved (not the key itself)", () => {
    for (const key of SERP_KEYS) {
      assert.ok(key in STRINGS.en, `EN has ${key}`);
      assert.ok(key in STRINGS.it, `IT has ${key}`);
      assert.notEqual(STRINGS.it[key], key, `IT translates ${key}`);
    }
  });
});

describe("T-99: the Serpents markup is keyed", () => {
  it("the hub controls carry data-i18n", () => {
    assert.match(html, /class="difficulty-label" data-i18n="serp\.hub\.diff"/, "hub difficulty label");
    assert.match(html, /id="serp-pnp-btn"[^>]*data-i18n="serp\.pnp"/, "hub Pass & Play button");
    assert.match(html, /class="serp-hub-note" data-i18n="serp\.hub\.note"/, "hub P&P note");
    const hubDiff = html.slice(html.indexOf('id="serp-difficulty"'), html.indexOf('id="serp-hub-pnp"'));
    for (const tier of ["easy", "medium", "hard"]) {
      assert.match(hubDiff, new RegExp(`data-tier="${tier}"[^>]*data-i18n="tier\\.${tier}"`), `hub ${tier} button`);
    }
  });

  it("the game page carries data-i18n on every static label", () => {
    const must = [
      [/class="page-kicker" data-i18n="page\.kicker"/, "kicker"],
      [/class="game-title" data-i18n="game\.serp"/, "title"],
      [/data-i18n="serp\.now\.moving"/, "turn band label"],
      [/data-i18n="serp\.turn\.tag"/, "turn band tag"],
      [/data-i18n="serp\.chip\.turn"/, "turn chip label"],
      [/data-i18n="serp\.side\.bone"/, "bone chip label"],
      [/data-i18n="serp\.side\.blood"/, "blood chip label"],
      [/data-i18n="serp\.pnp"/, "game Pass & Play button"],
      [/data-i18n="serp\.note"/, "how-to-play note"],
      [/id="serp-new-battle-btn"[^>]*data-i18n="serp\.new-battle"/, "New Battle"],
      [/id="serp-demo-btn"[^>]*data-i18n="demo\.duel"/, "Watch Bots Duel"],
      [/data-i18n="demo\.pick\.bone"/, "Bone tier label"],
      [/data-i18n="demo\.pick\.blood"/, "Blood tier label"],
      [/id="serp-demo-status"[^>]*data-i18n="demo\.status"/, "demo status"],
      [/id="serp-demo-stop"[^>]*data-i18n="demo\.stop"/, "demo stop"],
    ];
    for (const [re, what] of must) assert.match(serpSection, re, `${what} is keyed`);
    const tiers = serpSection.slice(serpSection.indexOf('class="serp-mode-row"'), serpSection.indexOf('class="serp-wrap"'));
    for (const tier of ["easy", "medium", "hard"]) {
      assert.match(tiers, new RegExp(`data-tier="${tier}"[^>]*data-i18n="tier\\.${tier}"`), `game ${tier} button`);
    }
    const options = serpSection.match(/<option value="(easy|medium|hard)"[^>]*>/g) || [];
    assert.ok(options.length >= 6, "the demo selects keep their options");
    for (const tag of options) assert.match(tag, /data-i18n="tier\.(easy|medium|hard)"/, "demo option is keyed");
  });
});

describe("T-99: repaintAll repaints the active Serpents and Zombie boards", () => {
  it("repaintAll calls serpRender() and zomSetLang(getLang())", () => {
    const body = appSource.slice(
      appSource.indexOf("function repaintAll"),
      appSource.indexOf("\n}", appSource.indexOf("function repaintAll")),
    );
    assert.match(body, /serpRender\(\)/, "the Serpents board re-renders");
    assert.match(body, /zomSetLang\(getLang\(\)\)/, "the Zombie labels follow the toggle");
  });
});

describe("T-99: the active Serpents screen follows the language toggle", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("boots in English (the stub browser default)", () => {
    assert.equal(doc.getElementById("serp-new-battle-btn").textContent, "New Battle");
    assert.match(doc.getElementById("serp-status").textContent, /Bone to move/);
  });

  it("switching to Italian translates the running board and controls", () => {
    setLang("it");
    assert.equal(doc.getElementById("serp-new-battle-btn").textContent, STRINGS.it["serp.new-battle"]);
    assert.equal(doc.getElementById("serp-chip-turn").textContent, STRINGS.it["serp.side.bone"]);
    assert.match(doc.getElementById("serp-status").textContent, new RegExp(STRINGS.it["serp.side.bone"]));
    assert.match(
      doc.getElementById("serp-pnp-btn").textContent,
      /Pass & Play/, "mode button survives",
    );
    setLang("en");
    assert.equal(doc.getElementById("serp-new-battle-btn").textContent, "New Battle");
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Bone");
  });

  it("the win status resolves through the dictionaries", () => {
    setLang("en");
    assert.equal(t("serp.status.win", { side: "Bone", reason: "breakthrough" }), "Bone wins — breakthrough!");
    setLang("it");
    assert.equal(t("serp.status.win", { side: "Ossa", reason: "breakthrough" }), "Ossa vince — breakthrough!");
    setLang("en");
  });
});

describe("T-99: Zombie City Sweep follows the language toggle", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#zom");
    doc = env.document;
  });
  after(() => env.restore());

  it("boots aligned to the global language", () => {
    assert.equal(doc.getElementById("zom-lbl-new").textContent, "New city");
  });

  it("switching to Italian relabels the city controls", () => {
    setLang("it");
    assert.equal(doc.getElementById("zom-lbl-new").textContent, "Nuova città");
    assert.equal(doc.getElementById("zom-lbl-flag").textContent, "Bandiera");
    setLang("en");
    assert.equal(doc.getElementById("zom-lbl-new").textContent, "New city");
  });
});