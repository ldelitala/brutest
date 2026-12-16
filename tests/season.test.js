import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSeason,
  sanitizeSeason,
  serializeSeason,
  parseSeason,
  readSeason,
  writeSeason,
  seasonIdFromDate,
  crownChampion,
  applySeasonRollover,
  seasonLabel,
  SEASON_KEY,
} from "../src/season.js";
import {
  createLeaderboard,
  recordOutcome,
  resolveSides,
  resetLeaderboard,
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

const sides = resolveSides(false, "Deli");

// Build a finished-week leaderboard with a clear champion (Deli: 3 wins).
function finishedBoard() {
  let board = createLeaderboard();
  board = recordOutcome(board, "ttt", "X", sides);
  board = recordOutcome(board, "ttt", "X", sides);
  board = recordOutcome(board, "cf4", "X", sides);
  return board;
}

describe("BRUTEST season loop (DR-10 S-1)", () => {
  it("derives a season id from the ISO week (Monday start)", () => {
    // 2026-12-07 is a Monday; the whole week Mon 7 – Sun 13 is W50.
    assert.equal(seasonIdFromDate(new Date("2026-12-07T12:00:00Z")), "2026-W50");
    assert.equal(seasonIdFromDate(new Date("2026-12-12T12:00:00Z")), "2026-W50");
    assert.equal(seasonIdFromDate(new Date("2026-12-13T12:00:00Z")), "2026-W50");
    // The next Monday starts a fresh season.
    assert.equal(seasonIdFromDate(new Date("2026-12-14T12:00:00Z")), "2026-W51");
    // ISO year boundary: the week starting Mon 2025-12-29 belongs to 2026-W01.
    assert.equal(seasonIdFromDate(new Date("2025-12-29T12:00:00Z")), "2026-W01");
    assert.equal(seasonIdFromDate(new Date("2025-12-28T12:00:00Z")), "2025-W52");
  });

  it("creates a fresh season with no champion yet", () => {
    assert.deepEqual(createSeason("2026-W50"), {
      seasonId: "2026-W50",
      champion: "",
      startedAt: "",
    });
  });

  it("seasonLabel renders the Season N · Champion banner for Home", () => {
    assert.equal(seasonLabel(createSeason("2026-W50")), "Season 2026-W50 · Champion: No champion yet");
    assert.equal(
      seasonLabel({ seasonId: "2026-W51", champion: "Deli", startedAt: "" }),
      "Season 2026-W51 · Champion: Deli",
    );
  });

  it("serialize/parse round-trips a crowned season", () => {
    const season = {
      seasonId: "2026-W50",
      champion: "Deli",
      startedAt: "2026-12-14T00:00:00.000Z",
    };
    assert.deepEqual(parseSeason(serializeSeason(season)), season);
  });

  it("parse of corrupt JSON falls back to a fresh empty season", () => {
    assert.deepEqual(parseSeason("not json"), createSeason(""));
    assert.deepEqual(parseSeason("{}"), createSeason(""));
    assert.deepEqual(parseSeason(null), createSeason(""));
  });

  it("sanitize coerces bad fields back to defaults", () => {
    const parsed = sanitizeSeason({ seasonId: 12, champion: 0, startedAt: 3 });
    assert.deepEqual(parsed, createSeason(""));
    assert.deepEqual(sanitizeSeason(null), createSeason(""));
  });

  it("readSeason no-ops to a fresh season without storage", () => {
    assert.deepEqual(readSeason(null), createSeason(""));
    assert.doesNotThrow(() => readSeason(null));
  });

  it("readSeason no-ops to a fresh season when storage reads fail", () => {
    assert.deepEqual(readSeason(throwingStorage()), createSeason(""));
    assert.doesNotThrow(() => readSeason(throwingStorage()));
  });

  it("writeSeason persists under the brutest-season key", () => {
    const storage = fakeStorage();
    const season = createSeason("2026-W50");
    writeSeason(season, storage);
    assert.equal(storage.getItem(SEASON_KEY), serializeSeason(season));
    assert.deepEqual(readSeason(storage), season);
    assert.equal(SEASON_KEY, "brutest-season");
  });

  it("writeSeason is a silent no-op without storage and still returns the season", () => {
    const season = createSeason("2026-W50");
    assert.deepEqual(writeSeason(season, null), season);
    assert.doesNotThrow(() => writeSeason(season, null));
  });

  it("writeSeason survives a throwing storage (session value still applies)", () => {
    const season = createSeason("2026-W50");
    assert.deepEqual(writeSeason(season, throwingStorage()), season);
    assert.doesNotThrow(() => writeSeason(season, throwingStorage()));
  });

  it("crownChampion picks the top player by total wins across games", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", sides); // Deli 1
    board = recordOutcome(board, "cf4", "O", sides); // Rival 1
    board = recordOutcome(board, "oth", "X", sides); // Deli 2
    assert.equal(crownChampion(board), "Deli");
  });

  it("crownChampion counts Zombie Sweep wins toward the champion", () => {
    let board = createLeaderboard();
    board = recordOutcome(board, "zom", "X", sides); // Deli sweeps a city
    assert.equal(crownChampion(board), "Deli");
    board = recordOutcome(board, "zom", "O", sides); // Rival loses → no win
    assert.equal(crownChampion(board), "Deli");
  });

  it("crownChampion breaks ties deterministically (wins, then draws, then name)", () => {
    // Equal total wins → more draws wins; equal draws → earlier name wins.
    let board = createLeaderboard();
    board = recordOutcome(board, "ttt", "draw", resolveSides(true, "Deli")); // Deli draw only
    board = recordOutcome(board, "oth", "X", resolveSides(true, "Deli")); // Deli: 1 win, 1 draw
    board = recordOutcome(board, "cf4", "O", resolveSides(false, "Deli")); // Rival: 1 win, 0 draws
    assert.equal(crownChampion(board), "Deli");

    board = createLeaderboard();
    board = recordOutcome(board, "ttt", "X", sides); // Deli 1
    board = recordOutcome(board, "cf4", "O", sides); // Rival 1
    board = recordOutcome(board, "ttt", "X", sides); // Deli 2
    board = recordOutcome(board, "oth", "O", sides); // Rival 2
    // Both at 2 wins / 0 draws → name decides: "Deli" < "Rival".
    assert.equal(crownChampion(board), "Deli");
  });

  it("crownChampion returns an empty name when nobody has wins", () => {
    assert.equal(crownChampion(createLeaderboard()), "");
    assert.equal(crownChampion({ players: { Deli: { ttt: { wins: 0, draws: 1 }, cf4: { wins: 0, draws: 0 }, oth: { wins: 0, draws: 0 } } } }), "");
  });

  it("resetLeaderboard clears players and stamps the season id", () => {
    assert.deepEqual(resetLeaderboard("2026-W51"), { players: {}, seasonId: "2026-W51" });
  });

  it("same week → no reset: season, leaderboard and rollover flag unchanged", () => {
    const season = { seasonId: "2026-W50", champion: "Deli", startedAt: "2026-12-07T00:00:00.000Z" };
    const board = finishedBoard();
    const out = applySeasonRollover(season, "2026-W50", board);
    assert.equal(out.rolledOver, false);
    assert.deepEqual(out.season, season);
    assert.deepEqual(out.leaderboard, board);
  });

  it("week rollover crowns the previous week's champion and resets the leaderboard", () => {
    const season = { seasonId: "2026-W50", champion: "", startedAt: "2026-12-07T00:00:00.000Z" };
    const board = finishedBoard();
    const now = new Date("2026-12-14T08:00:00.000Z");
    const out = applySeasonRollover(season, "2026-W51", board, now);
    assert.equal(out.rolledOver, true);
    assert.deepEqual(out.season, {
      seasonId: "2026-W51",
      champion: "Deli",
      startedAt: now.toISOString(),
    });
    assert.deepEqual(out.leaderboard, { players: {}, seasonId: "2026-W51" });
  });

  it("first run (no leaderboard) enters a fresh season with no champion", () => {
    const out = applySeasonRollover(createSeason(""), "2026-W50", createLeaderboard());
    assert.equal(out.rolledOver, true);
    assert.deepEqual(out.season, { seasonId: "2026-W50", champion: "", startedAt: out.season.startedAt });
    assert.deepEqual(out.leaderboard, { players: {}, seasonId: "2026-W50" });
  });
});
