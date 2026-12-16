import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createHistory,
  recordMatch,
  clearHistory,
  limitHistory,
  serializeHistory,
  parseHistory,
  buildAttributedMatch,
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

  it("buildAttributedMatch names the human X side and credits the X win", () => {
    const m = buildAttributedMatch({
      id: "m1",
      timestamp: "2026-12-08T14:00:00.000Z",
      game: "tic-tac-toe",
      result: "X",
      moves: [0, 3, 1, 4, 2],
      mode: "Human vs Human",
      sides: { X: "Deli", O: "Rival" },
      avatar: "bone",
    });
    assert.equal(m.winnerName, "Deli");
    assert.deepEqual(m.players, [
      { side: "X", name: "Deli", avatar: "bone" },
      { side: "O", name: "Rival" },
    ]);
  });

  it("buildAttributedMatch credits an O win to the Rival name in human mode", () => {
    const m = buildAttributedMatch({
      id: "m2",
      timestamp: "2026-12-08T14:01:00.000Z",
      game: "connect-four",
      result: "O",
      moves: [0, 1, 2],
      mode: "Human vs Human",
      sides: { X: "Deli", O: "Rival" },
      avatar: "initials",
    });
    assert.equal(m.winnerName, "Rival");
    assert.deepEqual(m.players, [
      { side: "X", name: "Deli", avatar: "initials" },
      { side: "O", name: "Rival" },
    ]);
  });

  it("buildAttributedMatch leaves winnerName empty on a draw", () => {
    const m = buildAttributedMatch({
      id: "m3",
      timestamp: "2026-12-08T14:02:00.000Z",
      game: "tic-tac-toe",
      result: "draw",
      moves: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      mode: "Human vs Human",
      sides: { X: "Deli", O: "Rival" },
      avatar: "blood",
    });
    assert.equal(m.winnerName, "");
    assert.equal(m.players.length, 2);
  });

  it("buildAttributedMatch in bot mode lists only the human and leaves a bot win unnamed", () => {
    const m = buildAttributedMatch({
      id: "m4",
      timestamp: "2026-12-08T14:03:00.000Z",
      game: "connect-four",
      result: "O",
      moves: [0, 1],
      mode: "Easy",
      sides: { X: "Deli", O: null },
      avatar: "initials",
    });
    assert.deepEqual(m.players, [{ side: "X", name: "Deli", avatar: "initials" }]);
    assert.equal(m.winnerName, "");
  });

  it("recordMatch keeps attributed fields and the moves replay source intact", () => {
    const m = buildAttributedMatch({
      id: "m5",
      timestamp: "2026-12-08T14:04:00.000Z",
      game: "othello",
      result: "X",
      moves: [27, 34, 19],
      mode: "Human vs Human",
      sides: { X: "Deli", O: "Rival" },
      avatar: "bone",
    });
    let history = recordMatch(createHistory(), m);
    const recorded = history.matches[0];
    assert.equal(recorded.game, "othello");
    assert.equal(recorded.moves.length, 3);
    assert.equal(recorded.winnerName, "Deli");
    assert.equal(recorded.players[1].name, "Rival");
  });

  it("serialize/parse round-trips attributed records losslessly", () => {
    const m = buildAttributedMatch({
      id: "m6",
      timestamp: "2026-12-08T14:05:00.000Z",
      game: "tic-tac-toe",
      result: "O",
      moves: [0, 2, 1, 4, 3, 6, 5, 8, 7],
      mode: "Human vs Human",
      sides: { X: "Deli", O: "Rival" },
      avatar: "blood",
    });
    const history = recordMatch(createHistory(), m);
    assert.deepEqual(parseHistory(serializeHistory(history)), history);
  });

  it("old records without names still parse and keep no winnerName (back-compat)", () => {
    const old = {
      id: "m-old",
      timestamp: "2026-12-01T10:00:00.000Z",
      game: "tic-tac-toe",
      result: "X",
      moves: [0, 3, 1, 4, 2],
      mode: "Human vs Human",
    };
    const history = recordMatch(createHistory(), old);
    const parsed = parseHistory(serializeHistory(history));
    assert.deepEqual(parsed, history);
    assert.equal(parsed.matches[0].winnerName, undefined);
    assert.equal(parsed.matches[0].players, undefined);
  });
});

describe("Zombie match record (DR-16 S-2)", () => {
  it("carries the starting zombie cells for a deterministic replay", () => {
    const m = buildAttributedMatch({
      id: "m9",
      timestamp: "2026-12-16T00:00:00.000Z",
      game: "zombie-sweep",
      result: "X",
      moves: [0, 1, 2],
      mode: "Easy",
      sides: { X: "Deli", O: "Rival" },
      avatar: "bone",
      initialZombies: [7, 22],
    });
    assert.deepEqual(m.initialZombies, [7, 22]);
    assert.equal(m.winnerName, "Deli");
  });

  it("carries the rumble infection log for zombie replays", () => {
    const m = buildAttributedMatch({
      id: "m11",
      timestamp: "2026-12-16T00:00:00.000Z",
      game: "zombie-sweep",
      result: "X",
      moves: [0, ~5, 1],
      mode: "Easy",
      sides: { X: "Deli", O: "Rival" },
      initialZombies: [7],
      infections: [12, 13],
    });
    assert.deepEqual(m.infections, [12, 13]);
  });

  it("omits initialZombies and infections when absent", () => {
    const m = buildAttributedMatch({
      id: "m10",
      timestamp: "2026-12-16T00:00:00.000Z",
      game: "othello",
      result: "draw",
      moves: [],
      mode: "Easy",
      sides: { X: "Deli", O: "Rival" },
    });
    assert.ok(!("initialZombies" in m));
    assert.ok(!("infections" in m));
  });
});
