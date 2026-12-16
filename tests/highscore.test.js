import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createLeaderboard,
  resolveSides,
  recordOutcome,
  rankedRows,
  bestScore,
  leadingPlayer,
  hasPlayed,
  sanitizeLeaderboard,
  serializeLeaderboard,
  parseLeaderboard,
  readLeaderboard,
  writeLeaderboard,
  LEADERBOARD_KEY,
  RIVAL_NAME,
} from "../src/highscore.js";

// A minimal in-memory storage that mimics localStorage's get/set API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// A storage whose get/set throw, like blocked browser storage.
function throwingStorage() {
  return {
    getItem: () => { throw new Error("storage blocked"); },
    setItem: () => { throw new Error("storage blocked"); },
    removeItem: () => { throw new Error("storage blocked"); },
  };
}

const humanSides = resolveSides(false, "Deli");
const botSides = resolveSides(true, "Deli");

describe("BRUTEST named leaderboard (DR-9 S-2)", () => {
  it("starts empty — no players ranked yet", () => {
    assert.deepEqual(createLeaderboard(), { players: {} });
  });

  it("resolves human-vs-human sides to identity name and the fixed Rival", () => {
    assert.deepEqual(resolveSides(false, "Deli"), { X: "Deli", O: RIVAL_NAME });
    assert.equal(RIVAL_NAME, "Rival");
  });

  it("resolves bot mode so only the human side ranks (O is null)", () => {
    assert.deepEqual(resolveSides(true, "Deli"), { X: "Deli", O: null });
  });

  it("records a human win under the owning side's name", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    assert.deepEqual(board.players.Deli, {
      ttt: { wins: 1, draws: 0 },
      cf4: { wins: 0, draws: 0 },
      oth: { wins: 0, draws: 0 },
      serp: { wins: 0, draws: 0 },
      zom: { wins: 0, draws: 0 },
      svd: { wins: 0, draws: 0 },
    });
    // the rival gets no row until they record a round
    assert.equal(board.players.Rival, undefined);
  });

  it("records a rival win under the Rival name in human mode", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "O", humanSides);
    assert.equal(board.players.Rival.ttt.wins, 1);
    assert.equal(board.players.Deli, undefined);
  });

  it("bot-mode O never ranks: a bot win adds no row", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "O", botSides);
    assert.deepEqual(board.players, {});
  });

  it("records a draw for both named sides in human mode", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "cf4", "draw", humanSides);
    assert.equal(board.players.Deli.cf4.draws, 1);
    assert.equal(board.players.Rival.cf4.draws, 1);
    assert.equal(board.players.Deli.cf4.wins, 0);
  });

  it("bot-mode draw records only the human side", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "cf4", "draw", botSides);
    assert.equal(board.players.Deli.cf4.draws, 1);
    assert.equal(board.players.Rival, undefined);
  });

  it("records outcomes per game independently", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "draw", humanSides);
    board = recordOutcome(board, "cf4", "O", humanSides);
    assert.deepEqual(board.players.Deli.ttt, { wins: 1, draws: 1 });
    assert.deepEqual(board.players.Rival.ttt, { wins: 0, draws: 1 });
    assert.deepEqual(board.players.Rival.cf4, { wins: 1, draws: 0 });
    assert.deepEqual(board.players.Deli.oth, { wins: 0, draws: 0 });
  });

  it("bestScore is the leading player's win count per game", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "O", humanSides);
    assert.equal(bestScore(board, "ttt"), 2);
    assert.equal(bestScore(board, "cf4"), 0);
  });

  it("leadingPlayer reports the winning name or null on a tie", () => {
    let board = createLeaderboard();
    assert.equal(leadingPlayer(board, "ttt"), null);
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "O", humanSides);
    assert.equal(leadingPlayer(board, "ttt"), "Deli");
    board = recordOutcome(board, "ttt", "O", humanSides);
    assert.equal(leadingPlayer(board, "ttt"), null);
  });

  it("rankedRows returns ranked rows (rank, name, wins, draws) sorted by wins", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "ttt", "O", humanSides);
    board = recordOutcome(board, "ttt", "draw", humanSides);
    assert.deepEqual(rankedRows(board, "ttt"), [
      { rank: 1, name: "Deli", wins: 2, draws: 1 },
      { rank: 2, name: "Rival", wins: 1, draws: 1 },
    ]);
    assert.deepEqual(rankedRows(board, "cf4"), []);
  });

  it("hasPlayed is false for an unplayed game", () => {
    assert.equal(hasPlayed(createLeaderboard(), "ttt"), false);
  });

  it("hasPlayed is true after a draw-only round", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "draw", humanSides);
    assert.equal(hasPlayed(board, "ttt"), true);
  });

  it("hasPlayed is true after a win", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "cf4", "X", humanSides);
    assert.equal(hasPlayed(board, "cf4"), true);
  });

  it("serialize/parse round-trips the board", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    board = recordOutcome(board, "oth", "draw", humanSides);
    assert.deepEqual(parseLeaderboard(serializeLeaderboard(board)), board);
  });

  it("parse of corrupt JSON falls back to an empty board", () => {
    assert.deepEqual(parseLeaderboard("not json"), createLeaderboard());
    assert.deepEqual(parseLeaderboard("{}"), createLeaderboard());
    assert.deepEqual(parseLeaderboard(null), createLeaderboard());
  });

  it("sanitize coerces bad player tallies back to zeros and keeps known games", () => {
    const parsed = sanitizeLeaderboard({
      players: {
        Deli: { ttt: { wins: -3, draws: "x" }, nope: { wins: 9, draws: 0 } },
        Rival: null,
      },
    });
    assert.deepEqual(parsed, {
      players: {
        Deli: {
          ttt: { wins: 0, draws: 0 },
          cf4: { wins: 0, draws: 0 },
          oth: { wins: 0, draws: 0 },
          serp: { wins: 0, draws: 0 },
          zom: { wins: 0, draws: 0 },
          svd: { wins: 0, draws: 0 },
        },
      },
    });
    assert.deepEqual(sanitizeLeaderboard(null), createLeaderboard());
  });

  it("readLeaderboard no-ops to an empty board without storage", () => {
    assert.deepEqual(readLeaderboard(null), createLeaderboard());
    assert.doesNotThrow(() => readLeaderboard(null));
  });

  it("readLeaderboard no-ops to an empty board when storage reads fail", () => {
    assert.deepEqual(readLeaderboard(throwingStorage()), createLeaderboard());
    assert.doesNotThrow(() => readLeaderboard(throwingStorage()));
  });

  it("writeLeaderboard persists under the brutest-leaderboard key", () => {
    const storage = fakeStorage();
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", humanSides);
    writeLeaderboard(board, storage);
    assert.equal(storage.getItem(LEADERBOARD_KEY), serializeLeaderboard(board));
    assert.deepEqual(readLeaderboard(storage), board);
    assert.equal(LEADERBOARD_KEY, "brutest-leaderboard");
  });

  it("writeLeaderboard is a silent no-op without storage and still returns the board", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "cf4", "O", humanSides);
    assert.deepEqual(writeLeaderboard(board, null), board);
    assert.doesNotThrow(() => writeLeaderboard(board, null));
  });

  it("writeLeaderboard survives a throwing storage (session board still applies)", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "oth", "X", humanSides);
    assert.deepEqual(writeLeaderboard(board, throwingStorage()), board);
    assert.doesNotThrow(() => writeLeaderboard(board, throwingStorage()));
  });

  it("throws on an unknown game key", () => {
    assert.throws(() => recordOutcome(createLeaderboard(), "nope", "X", humanSides), /Unknown game/);
    assert.throws(() => bestScore(createLeaderboard(), "nope"), /Unknown game/);
    assert.throws(() => rankedRows(createLeaderboard(), "nope"), /Unknown game/);
  });
});

describe("Zombie tally (DR-16 S-2)", () => {
  it("records a zombie win under the zom key", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "zom", "X", humanSides);
    board = recordOutcome(board, "zom", "X", humanSides);
    assert.equal(bestScore(board, "zom"), 2);
    const rows = rankedRows(board, "zom");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Deli");
    assert.equal(rows[0].wins, 2);
  });

  it("counts a zombie loss as played with no win (the Rival takes the O side)", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "zom", "O", humanSides);
    assert.equal(bestScore(board, "zom"), 1); // the Rival's win, not the player's
    assert.ok(hasPlayed(board, "zom"));
    const rival = board.players[RIVAL_NAME];
    assert.equal(rival.zom.wins, 1);
    assert.ok(!board.players.Deli); // the loser gets no row
  });

  it("parses legacy rows written before the zombie game (no zom key)", () => {
    const legacy = {
      players: { Deli: { ttt: { wins: 2, draws: 1 } } },
      seasonId: "2026-W50",
    };
    const board = sanitizeLeaderboard(legacy);
    assert.deepEqual(board.players.Deli.zom, { wins: 0, draws: 0 });
    assert.deepEqual(board.players.Deli.oth, { wins: 0, draws: 0 });
    assert.equal(board.seasonId, "2026-W50");
    assert.ok(!hasPlayed(board, "zom"));
  });

  it("parseLeaderboard round-trips zom through storage", () => {
    let board = recordOutcome(createLeaderboard(), "zom", "X", humanSides);
    const storage = fakeStorage();
    writeLeaderboard(board, storage);
    const read = readLeaderboard(storage);
    assert.equal(read.players.Deli.zom.wins, 1);
  });
});
