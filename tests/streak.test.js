import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createStreak, recordResult } from "../src/streak.js";

describe("Mini Arcade: streak helper", () => {
  it("starts with zero consecutive wins per player", () => {
    assert.deepEqual(createStreak(), { X: 0, O: 0 });
  });

  it("increments the winning player's streak and resets the other", () => {
    let streak = createStreak();
    streak = recordResult(streak, { winner: "X", draw: false });
    assert.deepEqual(streak, { X: 1, O: 0 });

    streak = recordResult(streak, { winner: "X", draw: false });
    assert.deepEqual(streak, { X: 2, O: 0 });

    streak = recordResult(streak, { winner: "O", draw: false });
    assert.deepEqual(streak, { X: 0, O: 1 });
  });

  it("resets both streaks to 0 on a draw", () => {
    let streak = recordResult(createStreak(), { winner: "X", draw: false });
    streak = recordResult(streak, { winner: "X", draw: false });
    assert.deepEqual(recordResult(streak, { winner: null, draw: true }), { X: 0, O: 0 });
  });

  it("resets the loser's streak to 0 after a win by the other player", () => {
    let streak = createStreak();
    streak = recordResult(streak, { winner: "O", draw: false });
    streak = recordResult(streak, { winner: "O", draw: false });
    streak = recordResult(streak, { winner: "X", draw: false });
    assert.deepEqual(streak, { X: 1, O: 0 });
  });

  it("leaves streaks unchanged when there is no winner and no draw", () => {
    const streak = recordResult(createStreak(), { winner: null, draw: false });
    assert.deepEqual(streak, { X: 0, O: 0 });
  });
});
