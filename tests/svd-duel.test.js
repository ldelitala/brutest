// S-1 The Duel — hot-seat duel behaviour: the real app booted on "#vsd"
// (board, parity, coin banner, tap-to-move, re-flip) plus scripted full-duel
// fixtures that reach BOTH win conditions through the same pure reducer the
// UI clicks run through.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { installGlobals } from "./dom-stub.js";
import { createSvdGame, legalMoves, applyMove, tapAction, getStatus } from "../src/svd.js";
import { SVD_MODE_KEY } from "../src/svd-mode.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");

const idx = (r, c) => r * 8 + c;
const chess = (type) => ({ side: "chess", type });
const dama = (type = "d") => ({ side: "dama", type });

function mkGame({ pieces = {}, turn = "chess" } = {}) {
  const board = Array(64).fill(null);
  for (const [key, piece] of Object.entries(pieces)) {
    const [rr, cc] = key.split(",");
    board[idx(+rr, +cc)] = piece;
  }
  return { kind: "svd", board, turn, moveNo: 1, castling: { K: true, Q: true }, chain: null, flip: turn };
}

// Boot the real app on #vsd with a fixed coin: rng < 0.5 opens with chess.
let env;
let doc;
let bootSeq = 0;
async function boot(hash, flipValue) {
  const savedRandom = Math.random;
  Math.random = () => flipValue;
  try {
    env = installGlobals({ html, hash });
    // Hot-seat fixtures: tap BOTH sides, so boot in Pass & Play (S-3 made
    // Bot the default mode, where the human owns chess only).
    env.window.localStorage.setItem(SVD_MODE_KEY, "pnp");
    doc = env.document;
    const url = new URL("../src/app.js", import.meta.url);
    url.searchParams.set("boot", String(++bootSeq));
    await import(url.href);
  } finally {
    Math.random = savedRandom;
  }
}

function cells() {
  return [...doc.getElementById("svd-board").children].filter((c) => c.classList.contains("cell"));
}

function pieceIn(cell) {
  return [...cell.children].find((ch) => ch.className.startsWith("svd-"));
}

function countPieces() {
  return cells().filter((c) => pieceIn(c)).length;
}

describe("boot smoke: #vsd opens the duel", () => {
  before(async () => {
    await boot("#vsd", 0.2); // coin lands on chess
  });
  after(() => env.restore());

  it("the game view is showing, not the home page", () => {
    const vsd = doc.getElementById("game-vsd");
    const home = doc.getElementById("home-page");
    assert.ok(vsd, "#game-vsd exists");
    assert.equal(vsd.hidden, false, "SVD view unhidden on boot");
    assert.equal(home.hidden, true, "home hidden on boot");
  });

  it("the board renders 64 cells with the standard parity (a1 dark)", () => {
    const all = cells();
    assert.equal(all.length, 64, "64 cells rendered");
    assert.equal(all[0].classList.contains("dark"), false, "a8 (r0c0) light");
    assert.equal(all[idx(0, 1)].classList.contains("dark"), true, "b8 dark");
    assert.equal(all[idx(7, 0)].classList.contains("dark"), true, "a1 dark");
    assert.equal(all[idx(7, 1)].classList.contains("dark"), false, "b1 light");
  });

  it("the armies sit on the board: 16 chess pieces, 12 discs", () => {
    assert.equal(countPieces(), 28, "28 pieces on the board");
    assert.equal(pieceIn(cells()[idx(6, 0)]).textContent, "♟", "a pawn glyph on the pawn wall");
    assert.equal(pieceIn(cells()[idx(7, 0)]).textContent, "♜", "a rook glyph on the back rank");
    assert.ok(pieceIn(cells()[idx(0, 1)]).classList.contains("svd-disc"), "a disc on row 0");
    assert.equal(pieceIn(cells()[idx(0, 0)]), undefined, "light squares start empty");
  });

  it("the coin-flip banner names the opener and the status matches", () => {
    assert.equal(doc.getElementById("svd-coin").textContent, "COIN FLIP: Chess opens", "banner names the opener");
    assert.match(doc.getElementById("svd-status").textContent, /^Chess to move/, "the opener moves");
    assert.equal(doc.getElementById("svd-chip-chess").textContent, "16");
    assert.equal(doc.getElementById("svd-chip-dama").textContent, "12");
    assert.equal(doc.getElementById("svd-chip-move").textContent, "1");
  });

  it("tap a piece: it highlights and its legal targets light up", () => {
    cells()[idx(6, 0)].click(); // pawn wall, a-file
    assert.ok(cells()[idx(6, 0)].classList.contains("sel"), "the piece is selected");
    assert.ok(cells()[idx(5, 0)].classList.contains("legal"), "one step lights up");
    assert.ok(cells()[idx(4, 0)].classList.contains("legal"), "the double step lights up");
    // An illegal tap clears the selection.
    cells()[idx(2, 2)].click();
    assert.ok(!cells()[idx(6, 0)].classList.contains("sel"), "the selection clears");
  });

  it("tap a target: the move applies and the turn alternates", () => {
    cells()[idx(6, 0)].click();
    cells()[idx(4, 0)].click(); // double step
    const after = cells();
    assert.ok(pieceIn(after[idx(4, 0)]), "the pawn landed");
    assert.equal(pieceIn(after[idx(6, 0)]), undefined, "the origin cleared");
    assert.equal(doc.getElementById("svd-status").textContent.split(" ")[0], "Draughts", "status alternates side names");
    assert.equal(doc.getElementById("svd-chip-turn").textContent, "Draughts");
    assert.equal(doc.getElementById("svd-chip-move").textContent, "2");
    assert.equal(countPieces(), 28, "nothing captured yet");
    // A dama disc answers: the b2 disc (row 1) is boxed in by row 2; the c3
    // disc (r2c2? dark squares of row 2 are odd files) — take r2c1 -> r3c0.
    cells()[idx(2, 1)].click();
    assert.ok(cells()[idx(2, 1)].classList.contains("sel"), "the disc selects");
    assert.ok(cells()[idx(3, 0)].classList.contains("legal"), "forward-left lights up");
    cells()[idx(3, 0)].click();
    assert.ok(pieceIn(cells()[idx(1, 0)]), "the disc moved");
    assert.equal(doc.getElementById("svd-chip-turn").textContent, "Chess", "back to chess");
  });

  it("New Match re-flips the coin and resets the board", () => {
    Math.random = () => 0.9; // this time the coin lands on dama
    try {
      doc.getElementById("svd-new-btn").click();
    } finally {
      Math.random = () => 0.2;
    }
    assert.equal(doc.getElementById("svd-coin").textContent, "COIN FLIP: Draughts opens", "the coin re-flipped");
    assert.match(doc.getElementById("svd-status").textContent, /^Draughts to move/, "the flipped side opens");
    assert.equal(countPieces(), 28, "the board is back to the start");
    assert.equal(doc.getElementById("svd-chip-move").textContent, "1");
    assert.equal(doc.getElementById("svd-win-band").hidden, true, "the win band is hidden");
  });
});

// ---- Scripted full duels through the same pure reducer the UI clicks ----

function tapStep(game, sel, from, to) {
  const pick = tapAction(game, sel, from);
  assert.equal(pick.sel, from, `tapping ${from} selects it`);
  const tap = tapAction(game, from, to);
  assert.notEqual(tap.move, undefined, `tapping ${to} yields a legal move`);
  return { game, res: applyMove(game, tap.move), sel: tap.sel };
}

describe("hot-seat duel fixtures — both win conditions", () => {
  it("chess wins by wiping out every disc", () => {
    // Three discs on the board; the rook sweeps them while the discs shuffle.
    let g = mkGame({
      turn: "chess",
      pieces: { "7,0": chess("K"), "3,0": chess("R"), "3,3": dama(), "5,7": dama(), "1,1": dama() },
    });
    assert.equal(getStatus(g).winner, null);
    ({ game: g } = tapStep(g, null, idx(3, 0), idx(3, 3))); // capture disc 1
    ({ game: g } = tapStep(g, null, idx(5, 7), idx(6, 6))); // disc shuffles down
    ({ game: g } = tapStep(g, null, idx(7, 0), idx(7, 1))); // king shuffles (chess's move)
    ({ game: g } = tapStep(g, null, idx(1, 1), idx(2, 2))); // disc shuffles
    ({ game: g } = tapStep(g, null, idx(3, 3), idx(6, 3))); // rook drops to rank 6
    ({ game: g } = tapStep(g, null, idx(2, 2), idx(3, 3))); // disc blocks the file
    ({ game: g } = tapStep(g, null, idx(6, 3), idx(3, 3))); // rook takes it up the file
    ({ game: g } = tapStep(g, null, idx(6, 6), idx(7, 7))); // disc crowns at the far end
    ({ game: g } = tapStep(g, null, idx(3, 3), idx(3, 7))); // rook swings to the h-file
    ({ game: g } = tapStep(g, null, idx(7, 7), idx(6, 6))); // the crowned Dama steps back
    ({ game: g } = tapStep(g, null, idx(3, 7), idx(6, 7))); // rook closes in on the file
    ({ game: g } = tapStep(g, null, idx(6, 6), idx(5, 7))); // the Dama sidles down the h-file
    ({ game: g } = tapStep(g, null, idx(6, 7), idx(5, 7))); // rook takes the last disc
    assert.equal(getStatus(g).winner, "chess", "the last disc down: chess wins");
  });

  it("dama wins by capturing the King", () => {
    // Disc r5c3 jumps the King at r6c4 into r7c5.
    const g = mkGame({ turn: "dama", pieces: { "5,3": dama(), "6,4": chess("K"), "0,0": chess("P") } });
    const { res } = tapStep(g, null, idx(5, 3), idx(7, 5));
    assert.deepEqual(res.captured, [idx(6, 4)]);
    assert.equal(res.winner, "dama", "the King down: dama wins");
    assert.equal(getStatus(g).winner, "dama");
  });

  it("the chain lock keeps the turn until the jumps run out", () => {
    // Disc r1c0: jump r2c1 -> r3c2, jump r4c3 -> r5c4, then the turn flips.
    const g = mkGame({ turn: "dama", pieces: { "1,0": dama(), "2,1": chess("P"), "4,3": chess("P"), "7,4": chess("K") } });
    const first = tapAction(g, null, idx(1, 0));
    assert.equal(first.sel, idx(1, 0));
    const tap1 = tapAction(g, idx(1, 0), idx(3, 2));
    assert.ok(tap1.move, "the first jump is offered");
    applyMove(g, tap1.move);
    assert.equal(g.chain, idx(3, 2), "the chain locks the piece");
    assert.equal(g.turn, "dama", "the turn holds mid-chain");
    // The chain banner state: only the chained piece's jump is legal.
    const moves = legalMoves(g);
    assert.ok(moves.length > 0 && moves.every((m) => m.from === idx(3, 2)));
    const tap2 = tapAction(g, idx(3, 2), idx(5, 4));
    applyMove(g, tap2.move);
    assert.equal(g.chain, null, "the chain released");
    assert.equal(g.turn, "chess", "the turn flips after the chain");
  });

  it("mid-chain, a tap on another own piece moves nothing", () => {
    const g = mkGame({ turn: "dama", pieces: { "1,0": dama(), "2,1": chess("P"), "4,3": chess("P"), "6,6": dama(), "7,4": chess("K") } });
    applyMove(g, { from: idx(1, 0), to: idx(3, 2), capture: idx(2, 1) });
    assert.equal(g.chain, idx(3, 2));
    const pick = tapAction(g, null, idx(6, 6)); // own disc, not the chained one
    assert.equal(pick.sel, idx(6, 6));
    const tap = tapAction(g, idx(6, 6), idx(5, 5)); // its "step" — illegal mid-chain
    assert.equal(tap.move, undefined, "no move escapes the chain");
    assert.equal(tap.sel, null);
    assert.equal(g.turn, "dama", "still the dama's turn");
  });
});