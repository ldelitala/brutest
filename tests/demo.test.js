import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runDemo } from "../src/demo.js";
import { createGame as createTtt, createScoreboard as createTttScoreboard, playMove } from "../src/tic-tac-toe.js";
import {
  createGame as createCf4,
  createScoreboard as createCf4Scoreboard,
  dropDisc,
  columnHeight,
} from "../src/connect-four.js";
import {
  createGame as createOth,
  createScoreboard as createOthScoreboard,
  legalMoves as othLegalMoves,
  placeDisc as placeOth,
} from "../src/othello.js";
import { getStatus as serpStatus } from "../src/serpents.js";
import { createStreak } from "../src/streak.js";
import { createLeaderboard } from "../src/highscore.js";
import { createHistory } from "../src/history.js";

const TIER_COMBOS = [
  ["easy", "easy"],
  ["easy", "medium"],
  ["easy", "hard"],
  ["medium", "easy"],
  ["medium", "hard"],
  ["hard", "hard"],
];

describe("Mini Arcade: Demo runner (DR-8)", () => {
  it("terminates for Tic-Tac-Toe across tier combos, ending in a winner or draw", async () => {
    for (const [tx, to] of TIER_COMBOS) {
      const game = await runDemo("ttt", tx, to, { delay: 0 });
      assert.ok(game.winner || game.draw, `ttt ${tx} vs ${to} must end`);
      assert.equal(game.moves, game.board.filter((c) => c !== null).length);
    }
  });

  it("terminates for Connect Four across tier combos, ending in a winner or draw", async () => {
    for (const [tx, to] of TIER_COMBOS) {
      const game = await runDemo("cf4", tx, to, { delay: 0 });
      assert.ok(game.winner || game.draw, `cf4 ${tx} vs ${to} must end`);
      assert.equal(game.moves, game.board.filter((c) => c !== null).length);
    }
  });

  it("terminates for Othello across tier combos, ending in a winner or draw", async () => {
    for (const [tx, to] of TIER_COMBOS) {
      const game = await runDemo("oth", tx, to, { delay: 0 });
      assert.ok(game.winner || game.draw, `oth ${tx} vs ${to} must end`);
      // Othello starts with 4 discs already on the board; each move adds one.
      assert.equal(game.moves + 4, game.board.filter((c) => c !== null).length);
    }
  });

  it("applies exactly one legal move per step for TTT and CF4", async () => {
    const tttSteps = [];
    await runDemo("ttt", "medium", "easy", {
      delay: 0,
      onStep: (next, prev) => {
        tttSteps.push({ next, prev });
      },
    });
    assert.ok(tttSteps.length > 0, "demo must make at least one move");
    for (const { next, prev } of tttSteps) {
      assert.equal(next.moves, prev.moves + 1, "exactly one TTT move per step");
      assert.equal(
        next.board.filter((c) => c !== null).length,
        prev.board.filter((c) => c !== null).length + 1,
        "TTT step must fill exactly one cell",
      );
    }

    const cf4Steps = [];
    await runDemo("cf4", "medium", "easy", {
      delay: 0,
      onStep: (next, prev) => {
        cf4Steps.push({ next, prev });
      },
    });
    assert.ok(cf4Steps.length > 0, "demo must make at least one move");
    for (const { next, prev } of cf4Steps) {
      assert.equal(next.moves, prev.moves + 1, "exactly one CF4 move per step");
      assert.equal(
        next.board.filter((c) => c !== null).length,
        prev.board.filter((c) => c !== null).length + 1,
        "CF4 step must add exactly one disc",
      );
    }
  });

  it("respects the Othello pass rule and never double-moves", async () => {
    let prev = null;
    let passed = 0;
    await runDemo("oth", "medium", "medium", {
      delay: 0,
      onStep: (next, before) => {
        if (prev) {
          assert.equal(next.moves, prev.moves + 1, "exactly one Othello move per step");
          // The mover always had a legal move (no double-move on a passing side).
          if (!(prev.winner || prev.draw)) {
            assert.ok(
              othLegalMoves(prev.board, prev.turn).length > 0,
              `turn ${prev.turn} must have a legal move before its move`,
            );
          }
        }
        // A pass keeps the turn with the same player: the runner plays that side again.
        if (before && !(next.winner || next.draw) && next.turn === before.turn) {
          passed += 1;
        }
        prev = next;
      },
    });
    // Passes are rare but the rule must not stall the demo; it must still end.
    assert.ok(prev.winner || prev.draw, "Othello demo must end");
  });

  it("writes no history, scoreboards, streaks, or high scores", async () => {
    const history = createHistory();
    const streaks = createStreak();
    const high = createLeaderboard();
    const tttScores = createTttScoreboard();
    const cf4Scores = createCf4Scoreboard();
    const othScores = createOthScoreboard();
    const snapshot = {
      history: JSON.stringify(history),
      streaks: JSON.stringify(streaks),
      high: JSON.stringify(high),
      tttScores: JSON.stringify(tttScores),
      cf4Scores: JSON.stringify(cf4Scores),
      othScores: JSON.stringify(othScores),
    };

    for (const key of ["ttt", "cf4", "oth", "serp"]) {
      await runDemo(key, "hard", "medium", { delay: 0 });
    }

    assert.equal(JSON.stringify(history), snapshot.history, "history must be unchanged");
    assert.equal(JSON.stringify(streaks), snapshot.streaks, "streaks must be unchanged");
    assert.equal(JSON.stringify(high), snapshot.high, "high scores must be unchanged");
    assert.equal(JSON.stringify(tttScores), snapshot.tttScores, "TTT scoreboard unchanged");
    assert.equal(JSON.stringify(cf4Scores), snapshot.cf4Scores, "CF4 scoreboard unchanged");
    assert.equal(JSON.stringify(othScores), snapshot.othScores, "Othello scoreboard unchanged");
  });

  it("Hard beats Easy in a TTT and CF4 smoke batch", async () => {
    for (const key of ["ttt", "cf4"]) {
      let hardWins = 0;
      let easyWins = 0;
      let draws = 0;
      for (let round = 0; round < 8; round++) {
        const game = await runDemo(key, "hard", "easy", { delay: 0 });
        if (game.winner === "X") hardWins += 1;
        else if (game.winner === "O") easyWins += 1;
        else draws += 1;
      }
      assert.ok(hardWins > easyWins, `${key}: Hard should beat Easy (${hardWins}W ${easyWins}L ${draws}D)`);
    }
  });

  it("terminates for Serpents across tier combos, ending in a winner", async () => {
    for (const [tx, to] of TIER_COMBOS) {
      const game = await runDemo("serp", tx, to, { delay: 0 });
      const status = serpStatus(game);
      assert.ok(status.winner, `serp ${tx} vs ${to} must end with a winner`);
      assert.ok(["goal", "eliminated"].includes(status.reason), `serp ${tx} vs ${to} ends by ${status.reason}`);
    }
  });

  it("Hard beats Easy in Serpents", async () => {
    let hardWins = 0;
    for (let round = 0; round < 6; round += 1) {
      const game = await runDemo("serp", "hard", "easy", { delay: 0 });
      if (serpStatus(game).winner === "bone") hardWins += 1;
    }
    assert.ok(hardWins >= 5, `Serpents Hard (bone) should dominate Easy (${hardWins}/6 wins)`);
  });

  it("stops early when the signal is aborted", async () => {
    const signal = { aborted: false };
    let steps = 0;
    const game = await runDemo("ttt", "medium", "medium", {
      delay: 0,
      signal,
      onStep: () => {
        steps += 1;
        if (steps === 3) signal.aborted = true;
      },
    });
    assert.ok(steps <= 4, `abort must stop the run early (${steps} steps)`);
    assert.ok(game.moves < 9, "aborted demo must not run to completion");
  });
});
