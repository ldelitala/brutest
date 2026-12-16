import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  createSerpentsGame,
  legalMoves,
  applyMove,
  tapAction,
  replayStep,
  replayStart,
  seedMidPlayMoves,
} from "../src/serpents.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");
const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");

// Guards the Serpents cabinet end to end at the markup/wiring level: the home
// hub tile + difficulty row, the game page (HUD, board, win band), and the
// deep link that opens the board straight away ("#serp") so a review link or a
// screenshot lands on the game, not on the home intro.
describe("Serpents cabinet — hub, page and deep link", () => {
  it("home hub carries a Serpents tile with a difficulty row", () => {
    assert.match(html, /id="tile-serp"/, "hub tile exists");
    assert.match(html, /Serp<em>ents<\/em>/, "tile is titled Serpents");
    const diff = html.match(/<div id="serp-difficulty"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(diff, "hub difficulty row exists");
    for (const tier of ["easy", "medium", "hard"]) {
      assert.ok(diff[1].includes(`data-tier="${tier}"`), `hub offers the ${tier} tier`);
    }
  });

  it("the game page renders HUD chips, the board and a win band", () => {
    const page = html.match(/<section id="game-serp"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/);
    assert.ok(page, "Serpents game page exists");
    const body = page[0];
    for (const id of ["serp-chip-turn", "serp-chip-bone", "serp-chip-blood", "serp-chip-streak"]) {
      assert.ok(body.includes(`id="${id}"`), `${id} chip exists`);
    }
    assert.ok(body.includes('id="serp-board"'), "board container exists");
    assert.ok(body.includes('id="serp-win-band"'), "win band exists");
    assert.match(body, /id="serp-new-battle-btn"/, "rematch control exists");
  });

  it("the game page starts hidden, so Home is the first screen", () => {
    const page = html.match(/<section id="game-serp"[^>]*>/)[0];
    assert.match(page, /\bhidden\b/, "Serpents page is hidden until opened");
  });

  it("board pieces and goal bands are styled like the mockup", () => {
    assert.match(css, /\.piece\.bone/, "bone disc styled");
    assert.match(css, /\.piece\.blood/, "blood disc styled");
    assert.match(css, /\.cell-serp\.goal-blood/, "blood goal band styled");
    assert.match(css, /\.cell-serp\.goal-bone/, "bone goal band styled");
    assert.match(css, /\.cell-serp\.sel/, "selected cell styled");
    assert.match(css, /\.cell-serp\.cap/, "capture cell styled");
    assert.match(css, /\.serp-wrap \.win-band/, "win band styled");
  });

  it("the app registers the serp view, its tile and its deep-link aliases", () => {
    assert.match(appSource, /\{ id: "serp", type: "game" \}/, "serp view registered");
    assert.match(appSource, /serp: gameSerp/, "serp view maps to the game page");
    assert.match(appSource, /tileSerp\.addEventListener\("click"/, "tile opens the game");
    assert.match(appSource, /viewFromHash\(window\.location\.hash, navViews\)/, "boot hash deep-link applied");
    assert.match(appSource, /setDifficulty\("serp", tier\)/, "tier choice persists");
    assert.match(appSource, /getDifficulty\("serp"\)/, "booted tier is read back");
  });


  it("tiers + Pass & Play live on the hub card and repeat as an in-game mode row", () => {
    // Hub card: tiers + Pass & Play per the mockup (DR-18). The game page
    // repeats them as an in-game mode row (QA bounce, T-82) so the mode can
    // flip without returning Home.
    assert.match(html, /id="serp-hub-pnp"/, "hub card has a Pass & Play button");
    const page = html.match(/<section id="game-serp"[\s\S]*?<\/section>\s*\n\s*<!-- ===== History/)[0];
    assert.match(page, /serp-mode-row/, "in-game mode row exists");
    assert.match(page, /id="serp-pnp-btn-game"/, "in-game Pass & Play toggle");
    assert.match(page, /data-tier="easy"/, "in-game tier buttons");
    assert.ok(!page.includes('id="serp-difficulty"'), "the hub tier row keeps its own id");
  });
});

// Behavior tests for the tap flow (QA bounce T-81): the UI reducer the board
// click handler runs through, exercised head-less through the pure engine.
describe("Serpents UI taps — selection, captures and illegal taps", () => {
  // Hand-built position: bone at r6c0 (48) can capture blood at r5c1 (41).
  function captureSetup() {
    const board = Array(64).fill(null);
    board[48] = "bone";
    board[41] = "blood";
    return { kind: "serp", board, turn: "bone", moveNo: 10 };
  }

  it("tapping a piece selects it; tapping it again deselects", () => {
    const g = createSerpentsGame();
    assert.deepEqual(tapAction(g, null, 48, "bone"), { sel: 48 });
    assert.deepEqual(tapAction(g, 48, 48, "bone"), { sel: null });
    assert.deepEqual(tapAction(g, null, 47, "bone"), { sel: null }); // enemy tap: clear
  });

  it("tapping a highlighted empty cell applies the forward move", () => {
    const g = createSerpentsGame();
    const tap = tapAction(g, 48, 40, "bone");
    assert.equal(tap.sel, null);
    assert.deepEqual(tap.move, { from: 48, to: 40, capture: null });
    const next = applyMove(g, tap.move);
    assert.equal(next.board[40], "bone");
    assert.equal(next.board[48], null);
    assert.equal(g.board[48], "bone", "original game untouched (immutable)");
  });

  it("tapping a highlighted enemy cell captures it (QA bounce: capture clicks)", () => {
    const g = captureSetup();
    assert.ok(
      legalMoves(g).some((m) => m.from === 48 && m.to === 41 && m.capture === 41),
      "the diagonal target is a legal capture",
    );
    const tap = tapAction(g, 48, 41, "bone");
    assert.notEqual(tap.move, undefined, "the enemy cell tap yields the capture move");
    assert.deepEqual(tap.move, { from: 48, to: 41, capture: 41 });
    assert.equal(tap.sel, null);
    const next = applyMove(g, tap.move);
    assert.equal(next.board[41], "bone", "capturing piece lands on the target");
    assert.equal(next.board[48], null, "origin cleared");
    assert.equal(next.board.filter((c) => c === "blood").length, 0, "enemy piece removed");
    assert.equal(g.board[41], "blood", "original game untouched (immutable)");
  });

  it("an unreachable cell clears the selection without a move", () => {
    const g = captureSetup();
    // 32 (r4c0) is empty but two cells ahead of the bone piece at 48.
    assert.deepEqual(tapAction(g, 48, 32, "bone"), { sel: null });
  });

  it("taps are ignored while the bot moves and after the game ends", () => {
    const busy = captureSetup(); // bone-side tap while it is blood's turn
    busy.turn = "blood";
    assert.deepEqual(tapAction(busy, null, 48, "bone"), { sel: null }); // no select
    assert.deepEqual(tapAction(busy, null, 41, "bone"), { sel: null }); // no capture
    const done = captureSetup();
    done.board[0] = "bone"; // bone already on the goal row
    assert.deepEqual(tapAction(done, null, 48, "bone"), { sel: null }); // no select
    assert.deepEqual(tapAction(done, 48, 41, "bone"), { sel: 48 }); // no capture
  });
});

describe("Serpents history replay — fresh board and opening-side inference", () => {
  it("replayStart returns a fresh starting board, bone first by default", () => {
    const g = replayStart([]);
    assert.equal(g.kind, "serp");
    assert.equal(g.turn, "bone");
    assert.equal(g.moveNo, 1);
    assert.equal(g.board.filter((c) => c === "bone").length, 16);
    assert.equal(g.board.filter((c) => c === "blood").length, 16);
  });

  it("replayStart infers the opening side from the first recorded move", () => {
    // Bone's first destinations are row 5 (40..47); blood's are row 2 (16..23).
    assert.equal(replayStart([44]).turn, "bone", "a row-5 opening implies bone first");
    assert.equal(replayStart([20]).turn, "blood", "a row-2 opening implies blood first");
  });

  it("a full replay from replayStart ends in a live mid-round, not the end state", () => {
    let g = replayStart([]);
    for (let n = 0; n < 4; n++) {
      const first = legalMoves(g)[0];
      g = replayStep(g, first.to);
    }
    assert.equal(g.moveNo, 5, "four moves applied from the starting board");
    assert.equal(g.turn, "bone", "fourth move was blood's; bone to move again");
    assert.equal(g.board.filter((c) => c !== null).length, 32, "no captures yet, 32 pieces");
  });

  it("replayStep no-ops on an unreachable destination", () => {
    const g = createSerpentsGame();
    assert.equal(replayStep(g, 30), g, "same reference when nothing can reach the cell");
  });
});

describe("Serpents app wiring — tap reducer and replay seed (QA bounce)", () => {
  it("handleSerpClick routes through the engine tap reducer", () => {
    const fn = appSource.match(/function handleSerpClick[\s\S]*?\n}/)[0];
    assert.ok(fn, "handleSerpClick exists");
    assert.match(fn, /serpTapAction\(/, "the handler delegates to tapAction");
    assert.ok(
      !fn.includes("cell === null"),
      "the handler no longer requires an empty cell (captures were ignored)",
    );
  });

  it("history replay seeds a fresh board, not serpReplayGame(match.moves)", () => {
    assert.match(appSource, /g = serpReplayStart\(match\.moves\)/, "replay starts fresh");
    assert.ok(!/serpReplayGame\(/.test(appSource), "the end-state seed helper is gone");
  });
});

// QA reshoot bounce: the before/after shots were pixel-identical home-hub
// frames. "#serp?mid" must open the game seeded mid-play with a selected
// piece and a highlighted enemy, so the capture fix is visible at a glance.
describe("Serpents app wiring — mid-play shot seed (QA reshoot)", () => {
  it("applyHashDeepLink honours the ?mid suffix and seeds the shot board", () => {
    const fn = appSource.match(/function applyHashDeepLink[\s\S]*?\n}/)[0];
    assert.ok(fn, "applyHashDeepLink exists");
    assert.match(fn, /\[\?&\]mid/, "the mid flag is matched on the hash");
    assert.match(fn, /deepLinkView === "serp"/, "only the Serpents view seeds");
    assert.match(fn, /serpSeedMidShot\(\)/, "the mid-play shot seeds");
  });

  it("serpSeedMidShot selects the piece with a ready capture and renders", () => {
    const fn = appSource.match(/function serpSeedMidShot[\s\S]*?\n}/)[0];
    assert.ok(fn, "serpSeedMidShot exists");
    assert.match(fn, /serpSeedMidPlay\(/, "seeds the engine board");
    assert.match(fn, /m\.capture !== null/, "selects the capturer");
    assert.match(fn, /serpRender\(\)/, "renders the shot");
  });

  // T-96: the seed reset the board but kept the previous round's snap
  // history, so the next move saved stale pairs and resume replayed a wrong
  // (or discarded) slot. The snap history must be rebuilt from the seed's
  // own moves, and the starting side must match the seed's fresh-board replay.
  it("serpSeedMidShot rebuilds the snap history from the seed's own moves", () => {
    const fn = appSource.match(/function serpSeedMidShot[\s\S]*?\n}/)[0];
    assert.ok(fn, "serpSeedMidShot exists");
    assert.match(fn, /serpSnapMoves = serpSeedMidPlayMoves\(\);/, "snap history comes from the seed moves");
    assert.match(fn, /serpFirst = "bone"/, "starting side matches the seeded replay");
    assert.doesNotMatch(fn, /serpSnapMoves = \[\];/, "no empty-history leftover (a save must replay, not skip)");
  });

  it("the seed moves replay the seeded board from a fresh game", () => {
    const moves = seedMidPlayMoves();
    assert.ok(Array.isArray(moves) && moves.length > 0, "the seed exposes its move list");
    const start = replayStart(moves.map((m) => m.to));
    assert.equal(start.turn, "bone", "the seed replays from bone opening a fresh board");
    let g = start;
    for (const mv of moves) {
      const legal = legalMoves(g).find((m) => m.from === mv.from && m.to === mv.to);
      assert.ok(legal, "every seed move is legal in sequence");
      g = applyMove(g, legal);
    }
    const seeded = (() => {
      let s = createSerpentsGame();
      for (const mv of moves) s = applyMove(s, legalMoves(s).find((m) => m.from === mv.from && m.to === mv.to));
      return s;
    })();
    assert.deepEqual(g, seeded, "replaying the exposed moves rebuilds seedMidPlay()'s board");
    assert.equal(g.turn, "bone", "the seeded shot leaves bone to move");
  });
});