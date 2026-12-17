// Boot smoke test: load the REAL public/index.html through the mini DOM and
// import the real src/app.js with a given location hash, the way a browser
// does on first paint. QA regression (T-82 bounce): the deep link #serp-pnp
// must land straight on the Pass & Play game — board, turn band, P&P mode —
// instead of leaving the home page up (which is what a boot-time throw or a
// routing gap produces).

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

// Import app.js once per environment: module-level state means one hash per
// process, so each suite boots through a cache-busted query string.
let bootSeq = 0;
async function boot(hash) {
  const env = installGlobals({ html, hash });
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

function boardCells(doc) {
  const board = doc.getElementById("serp-board");
  return board ? [...board.children].filter((c) => c.classList.contains("cell")) : [];
}

// Tap a BOARD index; P&P renders the side-to-move's view (180° for Blood),
// so the screen button differs from the board index while Blood is to move.
function tapBoardCell(doc, boardIdx) {
  const side = doc.getElementById("serp-chip-turn").textContent;
  const screen = side === "Blood" ? 63 - boardIdx : boardIdx;
  boardCells(doc)[screen].click();
}

async function waitFor(pred, ms = 3500) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return pred();
}

describe("boot smoke: #serp-pnp deep link lands on the Pass & Play game", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp-pnp");
    doc = env.document;
  });
  after(() => env.restore());

  it("app.js boots on #serp-pnp without throwing", () => {
    assert.ok(doc, "boot completed (no exception during module evaluation)");
  });

  it("the Serpents game view is showing, not the home page", () => {
    const serp = doc.getElementById("game-serp");
    const home = doc.getElementById("home-page");
    assert.ok(serp, "#game-serp exists");
    assert.equal(serp.hidden, false, "Serpents view unhidden on boot");
    assert.equal(home.hidden, true, "home hidden on boot");
  });

  it("the board renders 8x8 cells", () => {
    assert.equal(boardCells(doc).length, 64, "64 cells rendered");
  });

  it("the Pass & Play turn band is visible with the opening side", () => {
    const band = doc.getElementById("serp-turn-band");
    assert.ok(band, "#serp-turn-band exists");
    assert.equal(band.hidden, false, "turn band visible in P&P");
    assert.equal(band.dataset.side, "bone", "Bone opens the round");
    assert.equal(doc.getElementById("serp-turn-side").textContent, "Bone");
  });

  it("the P&P mode button is pressed (two-human mode, no bot)", () => {
    const pnpBtn = doc.getElementById("serp-pnp-btn");
    assert.ok(pnpBtn, "#serp-pnp-btn exists");
    assert.equal(pnpBtn.getAttribute("aria-pressed"), "true", "P&P mode engaged");
  });

  it("tapping a highlighted enemy capture target applies the capture", () => {
    // Scripted from the opening: Bone (6,0)->(5,0), Blood (1,1)->(2,1),
    // Bone (5,0)->(4,0), Blood (2,1)->(3,1), then Bone captures (4,0)x(3,1).
    // QA regression: the capture target holds an enemy piece — the tap must
    // move, not merely clear the selection.
    tapBoardCell(doc, 6 * 8 + 0); tapBoardCell(doc, 5 * 8 + 0); // bone
    tapBoardCell(doc, 1 * 8 + 1); tapBoardCell(doc, 2 * 8 + 1); // blood
    tapBoardCell(doc, 5 * 8 + 0); tapBoardCell(doc, 4 * 8 + 0); // bone
    tapBoardCell(doc, 2 * 8 + 1); tapBoardCell(doc, 3 * 8 + 1); // blood
    tapBoardCell(doc, 4 * 8 + 0); // select the capturing bone piece
    assert.equal(doc.getElementById("serp-chip-bone").textContent, "16", "counts before capture");
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "16", "no captures yet");
    const target = boardCells(doc)[3 * 8 + 1]; // Bone to move: identity view
    assert.ok(target.classList.contains("cap"), "enemy cell highlighted as capture target");
    target.click(); // tap the ENEMY piece to capture
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "15", "capture removed the blood piece");
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Blood", "turn flipped to Blood");
  });
});

describe("boot smoke: #serp deep link lands on the game (bot mode default)", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("the Serpents view shows and home hides", () => {
    assert.equal(doc.getElementById("game-serp").hidden, false);
    assert.equal(doc.getElementById("home-page").hidden, true);
  });

  it("the board renders", () => {
    assert.equal(boardCells(doc).length, 64);
  });

  it("stays in bot mode: turn band hidden, P&P not engaged", () => {
    // QA regression: the mode store returns "bot"/"pnp" strings — a truthy
    // "bot" must NOT run the game as Pass & Play.
    const band = doc.getElementById("serp-turn-band");
    assert.equal(band.hidden, true, "turn band hidden in bot mode");
    assert.equal(
      doc.getElementById("serp-pnp-btn").getAttribute("aria-pressed"),
      "false", "P&P mode not engaged",
    );
    assert.equal(doc.getElementById("serp-chip-turn").textContent, "Bone");
    assert.match(
      doc.getElementById("serp-status").textContent,
      /Bone to move — tap a piece/,
      "bot-mode status line (not the P&P banner text)",
    );
  });

  it("the human is bone and the bot answers a bone move on its own", async () => {
    // Bone taps (6,0)->(5,0); no bot move would ever come in a real P&P
    // round, so blood moving by itself proves bot mode engaged.
    tapBoardCell(doc, 6 * 8 + 0); // select
    assert.ok(boardCells(doc)[5 * 8 + 0].classList.contains("legal"), "destination highlighted");
    tapBoardCell(doc, 5 * 8 + 0); // move
    assert.equal(doc.getElementById("serp-chip-bone").textContent, "16", "bone untouched: no captures yet");
    const replied = await waitFor(
      () => doc.getElementById("serp-chip-turn").textContent === "Bone",
    );
    assert.ok(replied, "bot (Blood) completed its turn unaided");
    assert.equal(doc.getElementById("serp-chip-blood").textContent, "16", "blood still owns all pieces");
  });
});

describe("boot smoke: Serpents mode row sits above the board on the game page", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#serp");
    doc = env.document;
  });
  after(() => env.restore());

  it("#game-serp carries a mode row with tiers and a Pass & Play button", () => {
    const row = doc.querySelector("#game-serp .serp-mode-row");
    assert.ok(row, ".serp-mode-row exists inside #game-serp");
    const tiers = row.querySelectorAll(".diff-btn").map((b) => b.getAttribute("data-tier"));
    assert.deepEqual(tiers.sort(), ["easy", "hard", "medium"], "three tier buttons");
    assert.ok(doc.getElementById("serp-pnp-btn-game"), "game-page Pass & Play button exists");
  });

  it("the mode row is above the board (in the first viewport, not below the fold)", () => {
    const row = doc.querySelector("#game-serp .serp-mode-row");
    const wrap = doc.querySelector("#game-serp .serp-wrap");
    const sibs = [...row.parent.children];
    const rowAt = sibs.indexOf(row);
    const wrapAt = sibs.indexOf(wrap);
    const controlsAt = sibs.indexOf(doc.querySelector("#game-serp .controls"));
    assert.ok(rowAt >= 0 && wrapAt >= 0, "row and board share a parent (the arena)");
    // The row must come before the board — and far before New Battle.
    assert.ok(rowAt < wrapAt, `mode row (${rowAt}) sits above the board wrapper (${wrapAt})`);
    assert.ok(rowAt < controlsAt, "mode row sits above the New Battle controls");
    assert.ok(row.closest("#game-serp"), "row lives on the game page, not the hub");
  });

  it("clicking the game-page Pass & Play switches to a live two-human round", () => {
    doc.getElementById("serp-pnp-btn-game").click();
    const band = doc.getElementById("serp-turn-band");
    assert.equal(band.hidden, false, "turn band visible in P&P");
    assert.equal(boardCells(doc).length, 64, "board rendered fresh");
    assert.equal(
      doc.getElementById("serp-pnp-btn-game").getAttribute("aria-pressed"),
      "true", "game P&P button engaged",
    );
    assert.equal(
      doc.getElementById("serp-pnp-btn").getAttribute("aria-pressed"),
      "true", "hub P&P button mirrors the mode",
    );
    const tier = doc.querySelector("#game-serp .serp-mode-row .diff-btn[data-tier=\"easy\"]");
    assert.equal(tier.getAttribute("aria-pressed"), "false", "tier buttons unlit in P&P");
  });

  it("clicking a game-page tier returns to bot mode and syncs both rows", () => {
    doc.querySelector("#game-serp .serp-mode-row .diff-btn[data-tier=\"hard\"]").click();
    assert.equal(doc.getElementById("serp-turn-band").hidden, true, "turn band hidden in bot mode");
    assert.equal(
      doc.getElementById("serp-pnp-btn-game").getAttribute("aria-pressed"),
      "false", "game P&P unlit",
    );
    assert.equal(
      doc.getElementById("serp-pnp-btn").getAttribute("aria-pressed"),
      "false", "hub P&P unlit",
    );
    const gameHard = doc.querySelector("#game-serp .serp-mode-row .diff-btn[data-tier=\"hard\"]");
    const hubHard = doc.querySelector("#serp-difficulty .diff-btn[data-tier=\"hard\"]");
    assert.equal(gameHard.getAttribute("aria-pressed"), "true", "game Hard lit");
    assert.equal(hubHard.getAttribute("aria-pressed"), "true", "hub Hard mirrors the tier");
    assert.match(
      doc.getElementById("serp-status").textContent,
      /Bone to move/, "bot-mode status, fresh round",
    );
  });
});

describe("boot smoke: plain home boot still shows home", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("");
    doc = env.document;
  });
  after(() => env.restore());

  it("home shows, serp hidden, Serpents hub tile present", () => {
    assert.equal(doc.getElementById("home-page").hidden, false);
    assert.equal(doc.getElementById("game-serp").hidden, true);
    assert.ok(doc.getElementById("tile-serp"), "home hub carries the Serpents tile");
    assert.ok(doc.getElementById("serp-pnp-btn"), "Serpents card carries the Pass & Play button");
  });

  it("Pass & Play sits on its own row, not squeezed into the tier row", () => {
    // Owner bounce: the button was a 5th flex child of the no-wrap tier row
    // and overflowed off-screen (body overflow-x: hidden clipped it).
    const pnpBtn = doc.getElementById("serp-pnp-btn");
    assert.equal(pnpBtn.closest("#serp-difficulty"), null, "outside the bot tier row");
    const row = pnpBtn.parent;
    assert.ok(row && row.getAttribute("id") === "serp-hub-pnp", "wrapped in its own #serp-hub-pnp row");
  });

  it("the hub Pass & Play control is a real link to the #serp-pnp deep link", () => {
    const pnpBtn = doc.getElementById("serp-pnp-btn");
    assert.equal(pnpBtn.tagName, "A", "Pass & Play is an anchor (followable link)");
    assert.equal(pnpBtn.getAttribute("href"), "#serp-pnp", "link targets the deep link");
  });

  it("clicking the hub Pass & Play link lands on the running game", () => {
    doc.getElementById("serp-pnp-btn").click();
    assert.equal(doc.getElementById("game-serp").hidden, false, "Serpents view showing");
    assert.equal(doc.getElementById("home-page").hidden, true, "home hidden");
    const band = doc.getElementById("serp-turn-band");
    assert.equal(band.hidden, false, "turn band visible");
    assert.equal(boardCells(doc).length, 64, "board rendered");
  });
});
// T-122 QA regression: the #spi deep link must land on the Spider start
// screen. renderStart() once called children.find() — fine on the stub's
// plain array, a TypeError on the real DOM's HTMLCollection — which killed
// app.js module evaluation before applyHashDeepLink() ran, so every boot
// (deep link or not, spider or not) silently stayed on Home.
describe("boot smoke: #spi deep link lands on the Spider start screen", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot("#spi");
    doc = env.document;
  });
  after(() => env.restore());

  it("app.js boots on #spi without throwing", () => {
    assert.ok(doc, "boot completed (no exception during module evaluation)");
  });

  it("the Spider view is showing, not the home page", () => {
    assert.equal(doc.getElementById("game-spi").hidden, false, "Spider view unhidden on boot");
    assert.equal(doc.getElementById("home-page").hidden, true, "home hidden on boot");
  });

  it("the start screen offers 1/2/4 deck tiers and a DEAL button", () => {
    const start = doc.querySelector("#spi-start");
    assert.ok(start, "#spi-start exists");
    assert.equal(start.hidden, false, "start screen visible");
    const tiers = [...start.querySelectorAll(".spi-tier")];
    assert.deepEqual(tiers.map((b) => b.dataset.tier).sort(), ["1", "2", "4"], "three tier buttons");
    assert.ok(doc.querySelector("#spi-deal-btn"), "DEAL button exists");
    assert.equal(doc.querySelector("#spi-game").hidden, true, "board waits for DEAL");
  });

  it("DEAL renders the ten-column Spider board", () => {
    doc.querySelector("#spi-deal-btn").click();
    const cols = [...doc.querySelector("#spi-board").querySelectorAll(".spi-col")];
    assert.equal(cols.length, 10, "ten columns");
    const counts = cols.map((c) => [...c.children].filter((k) => k.classList.contains("spi-card")).length);
    assert.deepEqual(counts, [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], "classic 6/6/6/6/5/5/5/5/5/5 deal");
    assert.equal(doc.querySelector("#spi-game").hidden, false, "game area showing after DEAL");
  });
});
