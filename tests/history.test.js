import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createHistory,
  recordMatch,
  clearHistory,
  limitHistory,
  serializeHistory,
  parseHistory,
} from "../src/history.js";

const sample = {
  id: "m1",
  timestamp: "2026-12-08T14:00:00.000Z",
  game: "tic-tac-toe",
  result: "X",
  moves: [0, 3, 1, 4, 2],
  mode: "Human vs Human",
};

describe("Mini Arcade: Match History", () => {
  it("starts with no matches", () => {
    assert.deepEqual(createHistory(), { matches: [] });
  });

  it("records a match by appending it to the list", () => {
    let history = createHistory();
    history = recordMatch(history, sample);
    assert.equal(history.matches.length, 1);
    assert.equal(history.matches[0], sample);
  });

  it("keeps earlier matches and appends later ones in order", () => {
    let history = createHistory();
    history = recordMatch(history, sample);
    history = recordMatch(history, { ...sample, id: "m2", game: "connect-four", result: "O" });
    assert.equal(history.matches.length, 2);
    assert.equal(history.matches[0].id, "m1");
    assert.equal(history.matches[1].id, "m2");
    assert.equal(history.matches[1].game, "connect-four");
    assert.equal(history.matches[1].result, "O");
  });

  it("does not mutate the original history object", () => {
    const history = createHistory();
    recordMatch(history, sample);
    assert.equal(history.matches.length, 0);
  });

  it("clearHistory returns an empty history", () => {
    let history = recordMatch(recordMatch(createHistory(), sample), sample);
    history = clearHistory();
    assert.deepEqual(history, { matches: [] });
  });

  it("limitHistory keeps all matches when under the cap", () => {
    let history = createHistory();
    history = recordMatch(history, sample);
    history = recordMatch(history, { ...sample, id: "m2" });
    assert.equal(limitHistory(history, 5).matches.length, 2);
  });

  it("limitHistory drops the oldest matches beyond the cap", () => {
    let history = createHistory();
    for (let i = 1; i <= 5; i++) {
      history = recordMatch(history, { ...sample, id: "m" + i });
    }
    const limited = limitHistory(history, 3);
    assert.equal(limited.matches.length, 3);
    assert.deepEqual(limited.matches.map((m) => m.id), ["m3", "m4", "m5"]);
  });

  it("limitHistory is a no-op when max is falsy or non-positive", () => {
    let history = createHistory();
    for (let i = 1; i <= 5; i++) {
      history = recordMatch(history, { ...sample, id: "m" + i });
    }
    assert.equal(limitHistory(history, 0).matches.length, 5);
    assert.equal(limitHistory(history, null).matches.length, 5);
  });

  it("serialize/parse round-trips matches losslessly", () => {
    let history = createHistory();
    history = recordMatch(history, sample);
    const parsed = parseHistory(serializeHistory(history));
    assert.deepEqual(parsed, history);
  });

  it("parseHistory tolerates invalid JSON and returns an empty history", () => {
    assert.deepEqual(parseHistory("not json"), { matches: [] });
    assert.deepEqual(parseHistory("{}"), { matches: [] });
  });
});
