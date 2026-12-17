// T-114 — the pass rule and the missing history row, proven through the code.
//
// Engine: resolveStuck passes the side to move when it has zero legal moves
// (a disc sealed against the edge behind enemy pieces), reports dead when
// BOTH sides are sealed, and leaves an unsealed or decided game untouched.
//
// UI (the real app booted on "#vsd" through the mini DOM):
// - a scripted sealing duel ends with the "sealed" status and play resumes;
// - a won duel lands on the history page as "Chess vs Draughts" (Pass & Play
//   win line, and a bot-mode flag fall too — every other game lands there);
// - clicking the svd history row replays it and steps the board.
//
// Lines: engine playouts (greedy captures/advancement, fixed seeds) verified
// to end in a real seal (seed 1884, chess opens) and a King capture (seed
// 8384). The coin stub keeps the opener chess for the whole suite.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { createSvdGame, legalMoves, resolveStuck, getStatus } from "../src/svd.js";
import { SVD_TIME_KEY } from "../src/svd-clock.js";
import { SVD_MODE_KEY } from "../src/svd-mode.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

// seed 1884 — chess opens; a disc ends sealed at (6,5) behind the King and
// Knight on row 7. Encoded plies: from * 64 + to, strictly in play order.
const SEAL_LINE = [3429, 1502, 2398, 1383, 3299, 1244, 2268, 919, 3735, 2542, 3566, 787, 1811, 668, 1477, 1114, 3779, 1697, 353, 1827, 199, 2284, 449, 2869, 72];
// seed 8384 — a short King capture: the last ply takes the King, dama wins.
const WIN_LINE = [3559, 1244, 3429, 1838, 3234, 2997, 3893, 1374, 2526, 1509, 4039, 1114, 453, 919, 323, 2414, 193, 3004];

// ---- Engine: resolveStuck ---------------------------------------------------

describe("resolveStuck — the pass rule", () => {
  const empty = () => ({ kind: "svd", board: Array(64).fill(null), turn: "dama", flip: "dama", moveNo: 5, castling: { K: false, Q: false }, chain: null });

  it("passes the sealed side to move", () => {
    const g = empty();
    // A disc sealed on the edge: steps blocked, jump landings off-board.
    g.board[6 * 8 + 5] = { side: "dama", type: "d" };
    g.board[7 * 8 + 4] = { side: "chess", type: "K" };
    g.board[7 * 8 + 6] = { side: "chess", type: "N" };
    assert.equal(legalMoves(g).length, 0, "the disc has zero legal moves");
    const r = resolveStuck(g);
    assert.deepEqual(r, { passed: "dama", dead: false });
    assert.equal(g.turn, "chess", "the turn flipped past the sealed side");
  });

  it("leaves an unsealed game untouched", () => {
    const g = createSvdGame(() => 0.2);
    assert.equal(resolveStuck(g), null);
    assert.equal(g.turn, "chess", "the opener keeps the turn");
  });

  it("reports dead when both sides are sealed", () => {
    // Fixture: the disc sealed on the very edge (row 7 — both diagonals off
    // the board) and a King boxed in on (0,0) by three own pawns that never
    // move again. Neither side can play: dead, no winner.
    const b = empty();
    b.board[7 * 8 + 0] = { side: "dama", type: "d" };
    b.board[0] = { side: "chess", type: "K" };
    b.board[1] = { side: "chess", type: "P" }; // row-0 pawn: nothing forward
    b.board[8] = { side: "chess", type: "P" };
    b.board[9] = { side: "chess", type: "P" };
    b.turn = "dama";
    assert.equal(legalMoves(b).length, 0, "the disc is sealed");
    const saved = b.turn;
    b.turn = "chess";
    assert.equal(legalMoves(b).length, 0, "the boxed-in King has no move either");
    b.turn = saved;
    const r = resolveStuck(b);
    assert.deepEqual(r, { passed: "dama", dead: true });
    assert.equal(b.turn, "chess");
    assert.equal(getStatus(b).winner, null, "a dead duel is not a win");
  });

  it("returns null on a decided board", () => {
    const g = empty();
    g.board[0] = { side: "chess", type: "K" }; // no discs: chess won, dama "sealed" by wipe-out
    g.turn = "dama";
    assert.equal(getStatus(g).winner, "chess");
    assert.equal(resolveStuck(g), null, "a won board is not a pass");
  });
});

// ---- UI boot ----------------------------------------------------------------

let bootSeq = 0;
async function boot({ flipValue = 0.2, time, mode = "pnp" } = {}) {
  const savedRandom = Math.random;
  Math.random = () => flipValue;
  const env = installGlobals({ html, hash: "#vsd" });
  env.restoreRandom = () => {
    Math.random = savedRandom;
  };
  if (time !== undefined) env.window.localStorage.setItem(SVD_TIME_KEY, time);
  env.window.localStorage.setItem(SVD_MODE_KEY, mode);
  const url = new URL("../src/app.js", import.meta.url);
  url.searchParams.set("boot", String(++bootSeq));
  await import(url.href);
  return env;
}

const cells = (doc) => [...doc.getElementById("svd-board").children].filter((c) => c.classList.contains("cell"));
const status = (doc) => doc.getElementById("svd-status").textContent;
const pieceCount = (doc) => cells(doc).filter((c) => c.children.length > 0).length;

async function waitFor(pred, msTimeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < msTimeout) {
    if (pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

async function playLine(doc, line) {
  for (const enc of line) {
    const from = Math.floor(enc / 64);
    const to = enc % 64;
    const board = cells(doc);
    board[from].click();
    board[to].click();
  }
}

const historyRows = (doc) => [...doc.getElementById("history-list").children];
// The stub's textContent is per-node: concatenate the row's whole tree.
const textOf = (el) => (el.textContent || "") + [...el.children].map(textOf).join(" ");

describe("the sealed turn passes and play resumes", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ mode: "pnp" });
    doc = env.document;
    await playLine(doc, SEAL_LINE);
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the sealed side hands the turn over with the 'sealed' status", () => {
    assert.match(status(doc), /Sealed/, `status reads sealed: ${status(doc)}`);
    assert.equal(doc.getElementById("svd-chip-turn").textContent, "Chess", "the turn passed to chess");
    assert.equal(doc.getElementById("svd-win-band").hidden, true, "the duel is not decided");
  });

  it("a chess move resumes the duel", () => {
    const board = cells(doc);
    // The Knight at (7,6) steps away: the disc at (6,5) unseals, and the
    // "sealed" note lifts with it.
    board[7 * 8 + 6].click();
    board[5 * 8 + 5].click();
    assert.match(status(doc), /to move/, `status back to a normal turn: ${status(doc)}`);
    assert.equal(doc.getElementById("svd-chip-turn").textContent, "Draughts");
  });
});

describe("a won duel lands on the history page", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ mode: "pnp" });
    doc = env.document;
    await playLine(doc, WIN_LINE);
    await waitFor(() => !doc.getElementById("svd-win-band").hidden, 3000);
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the King-capture win shows the band", () => {
    assert.equal(doc.getElementById("svd-band-text").textContent, "KING DOWN");
    assert.equal(doc.getElementById("svd-win-band").dataset.side, "dama");
  });

  it("the history page carries a Chess vs Draughts row", () => {
    doc.getElementById("history-btn").click();
    const rows = historyRows(doc);
    assert.equal(rows.length, 1);
    assert.match(textOf(rows[0]), /Chess vs Draughts/);
  });

  it("clicking the row replays it and steps the board", async () => {
    const rows = historyRows(doc);
    const heldCount = pieceCount(doc); // the live game's end-state board
    rows[0].click();
    assert.equal(doc.getElementById("history-page").hidden, true, "the replay opens the board view");
    const stepped = await waitFor(() => pieceCount(doc) !== heldCount, 3000);
    assert.ok(stepped, "the replay re-deals the board and steps it frame by frame");
    // Drain the replay to the end (the win line ends at moveNo 19) so the
    // interval clears while the DOM stub is still up.
    const done = await waitFor(() => doc.getElementById("svd-chip-move").textContent === "19");
    assert.ok(done, "the replay runs the whole line");
    await new Promise((r) => setTimeout(r, 400)); // the clearing tick + restore
  });
});

describe("a bot-mode flag fall also lands on history", () => {
  let env;
  let doc;
  before(async () => {
    env = await boot({ flipValue: 0.9, time: "0+0", mode: "bot" }); // dama flags at the first tick
    doc = env.document;
    await waitFor(() => !doc.getElementById("svd-win-band").hidden, 3000);
    doc.getElementById("history-btn").click();
  });
  after(() => { env.restore(); env.restoreRandom(); });

  it("the match is recorded with the game label", () => {
    const rows = historyRows(doc);
    assert.equal(rows.length, 1);
    assert.match(textOf(rows[0]), /Chess vs Draughts/);
  });
});