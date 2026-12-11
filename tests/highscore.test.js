import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createHighScores,
  recordOutcome,
  bestScore,
  leadingPlayer,
  hasPlayed,
} from "../src/highscore.js";

describe("BRUTEST local-session high scores", () => {
  it("starts with zero scores for every game", () => {
    assert.deepEqual(createHighScores(), {
      ttt: { X: 0, O: 0, draws: 0 },
      cf4: { X: 0, O: 0, draws: 0 },
      oth: { X: 0, O: 0, draws: 0 },
    });
  });

  it("records outcomes per game independently", () => {
    let high = createHighScores();
    high = recordOutcome(high, "ttt", "X");
    high = recordOutcome(high, "ttt", "draw");
    high = recordOutcome(high, "cf4", "O");
    assert.deepEqual(high.ttt, { X: 1, O: 0, draws: 1 });
    assert.deepEqual(high.cf4, { X: 0, O: 1, draws: 0 });
    assert.deepEqual(high.oth, { X: 0, O: 0, draws: 0 });
  });

  it("bestScore is the leading player's win count per game", () => {
    let high = createHighScores();
    high = recordOutcome(high, "ttt", "X");
    high = recordOutcome(high, "ttt", "X");
    high = recordOutcome(high, "ttt", "O");
    assert.equal(bestScore(high, "ttt"), 2);
    assert.equal(bestScore(high, "cf4"), 0);
  });

  it("leadingPlayer reports the leader or null on a tie", () => {
    let high = createHighScores();
    assert.equal(leadingPlayer(high, "ttt"), null);
    high = recordOutcome(high, "ttt", "X");
    high = recordOutcome(high, "ttt", "X");
    high = recordOutcome(high, "ttt", "O");
    assert.equal(leadingPlayer(high, "ttt"), "X");
    high = recordOutcome(high, "ttt", "O");
    assert.equal(leadingPlayer(high, "ttt"), null);
  });

  it("hasPlayed is false for an unplayed game", () => {
    assert.equal(hasPlayed(createHighScores(), "ttt"), false);
  });

  it("hasPlayed is true for a draw-only game (zero wins, but rounds were played)", () => {
    let high = createHighScores();
    high = recordOutcome(high, "ttt", "draw");
    high = recordOutcome(high, "ttt", "draw");
    assert.equal(hasPlayed(high, "ttt"), true);
  });

  it("hasPlayed is true after a win", () => {
    let high = createHighScores();
    high = recordOutcome(high, "cf4", "X");
    assert.equal(hasPlayed(high, "cf4"), true);
  });

  it("is local-session only: a fresh store starts at zero (no persistence)", () => {
    const first = createHighScores();
    const second = createHighScores();
    assert.deepEqual(second, first);
    assert.equal(second.ttt.X, 0);
  });

  it("throws on an unknown game key", () => {
    assert.throws(() => recordOutcome(createHighScores(), "nope", "X"), /Unknown game/);
  });
});
