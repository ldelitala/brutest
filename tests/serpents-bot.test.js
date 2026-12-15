import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { botMove } from "../src/bot.js";
import {
  createGame as createOth,
  legalMoves as othLegalMoves,
} from "../src/othello.js";
import {
  createSerpentsGame,
  legalMoves as serpLegalMoves,
  applyMove as serpApplyMove,
  getStatus as serpStatus,
} from "../src/serpents.js";

function boardOf(placements) {
  const board = Array(64).fill(null);
  for (const [idx, side] of placements) board[idx] = side;
  return board;
}

describe("Serpents bot: dispatch by kind (length-64 collision guard)", () => {
  it("an Othello game still gets Othello moves", () => {
    const game = createOth("X");
    const moves = othLegalMoves(game.board, "X");
    const idx = botMove(game, "hard");
    assert.ok(moves.some((m) => m.row * 8 + m.col === idx), "Othello hard returns a legal Othello cell");
  });

  it("a Serpents game routes to Serpents: a { from, to, capture } move, never a bare index", () => {
    const game = createSerpentsGame();
    const mv = botMove(game, "easy");
    assert.equal(typeof mv, "object");
    assert.ok("from" in mv && "to" in mv && "capture" in mv);
    const legal = serpLegalMoves(game).some((m) => m.from === mv.from && m.to === mv.to);
    assert.ok(legal, "routed move is a legal Serpents move");
  });
});

describe("Serpents bot: tiers", () => {
  it("easy returns a legal move and prefers captures at least sometimes", () => {
    const game = {
      kind: "serp",
      board: boardOf([[44, "bone"], [35, "blood"], [19, "blood"], [8, "bone"]]),
      turn: "bone",
      moveNo: 5,
    };
    // Capture available (44 -> 35). Over many picks, some must capture.
    let captured = 0;
    for (let i = 0; i < 40; i++) {
      const mv = botMove(game, "easy");
      assert.ok(serpLegalMoves(game).some((m) => m.from === mv.from && m.to === mv.to));
      if (mv.capture !== null) captured += 1;
    }
    assert.ok(captured > 0, "easy shows its greedy capture flavor");
  });

  it("medium takes an available goal reach", () => {
    // Bone to move; bone at 11 (r1c3) can reach the blood goal row (r0) straight.
    const game = {
      kind: "serp",
      board: boardOf([[11, "bone"], [51, "blood"]]),
      turn: "bone",
      moveNo: 9,
    };
    const mv = botMove(game, "medium");
    assert.equal(mv.to, 3, "medium takes the goal reach");
  });

  it("medium blocks an opponent immediate reach by capturing the attacker", () => {
    // Blood at 51 (r6c3) threatens r7 straight (59, empty) or diag captures on
    // the wall. Bone at 58 (r7c2) can capture the attacker at 51 diagonally,
    // killing the immediate reach.
    const game = {
      kind: "serp",
      board: boardOf([[51, "blood"], [58, "bone"]]),
      turn: "bone",
      moveNo: 9,
    };
    const mv = botMove(game, "medium");
    assert.equal(mv.from, 58);
    assert.equal(mv.capture, 51, "medium captures the attacker before the reach lands");
  });

  it("hard takes an immediate goal win", () => {
    const game = {
      kind: "serp",
      board: boardOf([[12, "bone"], [51, "blood"]]),
      turn: "bone",
      moveNo: 9,
    };
    const mv = botMove(game, "hard");
    assert.equal(mv.to, 4, "hard plays the winning step onto the goal row");
    assert.equal(serpStatus(serpApplyMove(game, mv)).winner, "bone");
  });

  it("hard picks the winning move over decoy advances (sign guard)", () => {
    // The single-move version above cannot catch a sign flip; add decoys:
    // bone at 12 (r1c4) can win via 4, while bone at 45 (r5c5) also has a
    // quiet advance to 37. Only the goal step may win.
    const game = {
      kind: "serp",
      board: boardOf([[12, "bone"], [45, "bone"], [51, "blood"], [42, "blood"]]),
      turn: "bone",
      moveNo: 9,
    };
    const mv = botMove(game, "hard");
    assert.equal(mv.from, 12, "hard prefers the winning step, not a decoy");
    assert.equal(mv.to, 4, "the goal step lands on the goal row");
    assert.equal(serpStatus(serpApplyMove(game, mv)).winner, "bone");
  });

  it("hard finds a forced goal within depth 3", () => {
    // Bone at 19 (r2c3), clear corridor to r0: win in 2 bone moves (depth 3).
    // The blood pieces stay high (r3/r5) so neither can race to r7 first.
    const game = {
      kind: "serp",
      board: boardOf([[19, "bone"], [27, "blood"], [45, "blood"]]),
      turn: "bone",
      moveNo: 9,
    };
    let g = game;
    let won = false;
    for (let ply = 0; ply < 3 && !won; ply++) {
      const mv = botMove(g, "hard");
      assert.ok(mv, "hard never returns null while the game is open");
      g = serpApplyMove(g, mv);
      won = serpStatus(g).winner === "bone";
    }
    assert.ok(won, "hard converts the forced goal within depth 3");
  });

  it("hard takes the blood-side goal win too (perspective symmetry)", () => {
    // Mirrored sign check: blood at 50 (r6c2) wins via 58 (r7c2); bone at 33
    // and blood at 41 offer quiet decoy advances. Hard must still take 58.
    const game = {
      kind: "serp",
      board: boardOf([[50, "blood"], [33, "bone"], [41, "blood"]]),
      turn: "blood",
      moveNo: 9,
    };
    const mv = botMove(game, "hard");
    assert.equal(mv.from, 50, "hard (blood) prefers the winning step");
    assert.equal(mv.to, 58, "the blood goal step lands on r7");
    assert.equal(serpStatus(serpApplyMove(game, mv)).winner, "blood");
  });

  it("returns null when the game is over or blocked", () => {
    const over = { kind: "serp", board: boardOf([[3, "bone"], [44, "bone"]]), turn: "blood", moveNo: 9 };
    assert.equal(botMove(over, "hard"), null);
    const blocked = { kind: "serp", board: boardOf([[43, "bone"], [35, "blood"]]), turn: "bone", moveNo: 9 };
    assert.equal(botMove(blocked, "medium"), null);
  });
});

describe("Serpents bot: fuzz — every tier plays legal games", () => {
  for (const tier of ["easy", "medium", "hard"]) {
    it(`${tier}: 200 full games, never null while open, always legal`, () => {
      for (let n = 0; n < 200; n++) {
        let game = createSerpentsGame();
        for (let ply = 0; ply < 120; ply++) {
          const status = serpStatus(game);
          if (status.winner) break;
          const mv = botMove(game, tier);
          assert.ok(mv, `${tier}: non-null while open (game ${n})`);
          const legal = serpLegalMoves(game).some((m) => m.from === mv.from && m.to === mv.to);
          assert.ok(legal, `${tier}: legal move (game ${n}, ply ${ply})`);
          game = serpApplyMove(game, mv);
        }
      }
    });
  }
});