import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createDaily,
  refreshDaily,
  sanitizeDaily,
  serializeDaily,
  parseDaily,
  readDaily,
  writeDaily,
  dateKey,
  matchDayKey,
  pickDaily,
  isDailyComplete,
  grantDailyReward,
  leaderboardKeyFor,
  gameLabel,
  DAILY_KEY,
} from "../src/daily.js";
import {
  createLeaderboard,
  rankedRows,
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

// Local-noon dates keep the calendar day stable in any timezone: dateKey reads
// local fields, and toISOString()/matchDayKey round-trip the same local noon.
const day = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);
const iso = (y, m, d) => day(y, m, d).toISOString();

describe("BRUTEST daily challenge (DR-10 S-2)", () => {
  it("derives a local YYYY-MM-DD date key", () => {
    assert.equal(dateKey(day(2026, 12, 12)), "2026-12-12");
    assert.equal(dateKey(day(2026, 1, 3)), "2026-01-03");
    assert.equal(matchDayKey(iso(2026, 12, 12)), "2026-12-12");
    assert.equal(matchDayKey(iso(2026, 1, 3)), "2026-01-03");
  });

  it("picks one of the three games deterministically per date", () => {
    const picks = new Set();
    // A whole week of dates must stay within the three-game pool and repeat
    // stably: same date → same pick.
    for (let d = 7; d <= 13; d++) {
      const date = day(2026, 12, d);
      const pick = pickDaily(date);
      assert.ok(["tic-tac-toe", "connect-four", "othello"].includes(pick.game));
      assert.ok(["Easy", "Human vs Human"].includes(pick.mode));
      assert.deepEqual(pickDaily(date), pickDaily(date));
      picks.add(pick.game);
    }
    assert.equal(picks.size, 3, "the three-game pool cycles across a week");
  });

  it("createDaily stores the day's pick and starts not done", () => {
    const date = day(2026, 12, 12);
    const daily = createDaily(date);
    assert.equal(daily.date, "2026-12-12");
    assert.deepEqual(daily.game, pickDaily(date).game);
    assert.deepEqual(daily.mode, pickDaily(date).mode);
    assert.equal(daily.done, false);
  });

  it("refreshDaily keeps the same-day state and resets a stale day", () => {
    const today = createDaily(day(2026, 12, 12));
    today.done = true;
    // Same day → unchanged (already-done stays done).
    assert.equal(refreshDaily(today, day(2026, 12, 12)), today);
    // Next day → a fresh state: done resets, pick may change.
    const next = refreshDaily(today, day(2026, 12, 13));
    assert.equal(next.date, "2026-12-13");
    assert.equal(next.done, false);
    assert.equal(isDailyComplete(next, { game: today.game, timestamp: iso(2026, 12, 13) }), false);
  });

  it("isDailyComplete detects a same-day match of the chosen game", () => {
    const daily = createDaily(day(2026, 12, 12));
    // Chosen game, same day → complete.
    assert.equal(isDailyComplete(daily, { game: daily.game, timestamp: iso(2026, 12, 12) }), true);
    // A different game that day → not complete.
    const other = daily.game === "tic-tac-toe" ? "connect-four" : "tic-tac-toe";
    assert.equal(isDailyComplete(daily, { game: other, timestamp: iso(2026, 12, 12) }), false);
    // Same game, different day → not complete.
    assert.equal(isDailyComplete(daily, { game: daily.game, timestamp: iso(2026, 12, 13) }), false);
    // Already done → stays done, never re-triggers (idempotent, D-2 risk note).
    assert.equal(isDailyComplete({ ...daily, done: true }, { game: daily.game, timestamp: iso(2026, 12, 12) }), false);
    // A draw match of the chosen game also completes the day (any recorded match).
    assert.equal(isDailyComplete(daily, { game: daily.game, timestamp: iso(2026, 12, 12) }), true);
  });

  it("grantDailyReward adds exactly one leaderboard win for the identity player", () => {
    const daily = createDaily(day(2026, 12, 12));
    let board = createLeaderboard();
    board = grantDailyReward(board, daily, "Deli");
    const key = leaderboardKeyFor(daily.game);
    const rows = rankedRows(board, key);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Deli");
    assert.equal(rows[0].wins, 1);
    // Reward lands in the chosen game's tally, not the others.
    const others = ["ttt", "cf4", "oth"].filter((g) => g !== key);
    for (const g of others) assert.equal(rankedRows(board, g).length, 0);
    // No identity → no row recorded.
    assert.deepEqual(grantDailyReward(board, daily, ""), board);
  });

  it("grantDailyReward keeps the season stamp on a reset board", () => {
    const daily = createDaily(day(2026, 12, 12));
    const board = grantDailyReward(resetLeaderboard("2026-W50"), daily, "Deli");
    assert.equal(board.seasonId, "2026-W50");
  });

  it("leaderboardKeyFor maps full game names to DR-9 keys", () => {
    assert.equal(leaderboardKeyFor("tic-tac-toe"), "ttt");
    assert.equal(leaderboardKeyFor("connect-four"), "cf4");
    assert.equal(leaderboardKeyFor("othello"), "oth");
    assert.equal(leaderboardKeyFor("unknown"), "");
  });

  it("gameLabel maps full game names to display labels", () => {
    assert.equal(gameLabel("tic-tac-toe"), "Tic-Tac-Toe");
    assert.equal(gameLabel("connect-four"), "Connect Four");
    assert.equal(gameLabel("othello"), "Othello");
    assert.equal(gameLabel("unknown"), "");
  });

  it("serialize/parse round-trips a completed daily state", () => {
    const daily = { date: "2026-12-12", game: "connect-four", mode: "Easy", done: true };
    assert.deepEqual(parseDaily(serializeDaily(daily)), daily);
    assert.equal(DAILY_KEY, "brutest-daily");
  });

  it("parse of corrupt JSON falls back to a fresh today state", () => {
    const fresh = parseDaily("not json");
    assert.equal(fresh.date, dateKey(new Date()));
    assert.equal(fresh.done, false);
    assert.deepEqual(parseDaily(null), parseDaily("null"));
    // A non-object also falls back to a fresh state.
    const parsed = parseDaily('"text"');
    assert.equal(parsed.date, dateKey(new Date()));
  });

  it("sanitize coerces bad fields back to the day's pick", () => {
    const date = day(2026, 12, 12);
    const pick = pickDaily(date);
    const parsed = sanitizeDaily({ date: "2026-12-12", game: "bogus", mode: 42, done: "yes" });
    assert.deepEqual(parsed, { date: "2026-12-12", game: pick.game, mode: pick.mode, done: false });
    assert.deepEqual(sanitizeDaily(null), createDaily(new Date()));
  });

  it("readDaily no-ops to a fresh today state without storage", () => {
    const fresh = readDaily(null);
    assert.equal(fresh.date, dateKey(new Date()));
    assert.doesNotThrow(() => readDaily(null));
  });

  it("readDaily no-ops to a fresh today state when storage reads fail", () => {
    const fresh = readDaily(throwingStorage());
    assert.equal(fresh.date, dateKey(new Date()));
    assert.doesNotThrow(() => readDaily(throwingStorage()));
  });

  it("writeDaily persists under the brutest-daily key", () => {
    const storage = fakeStorage();
    const daily = createDaily(day(2026, 12, 12));
    writeDaily(daily, storage);
    assert.equal(storage.getItem(DAILY_KEY), serializeDaily(daily));
    assert.deepEqual(readDaily(storage), daily);
  });

  it("writeDaily is a silent no-op without storage and still returns the state", () => {
    const daily = createDaily(day(2026, 12, 12));
    assert.deepEqual(writeDaily(daily, null), daily);
    assert.doesNotThrow(() => writeDaily(daily, null));
  });

  it("writeDaily survives a throwing storage (session value still applies)", () => {
    const daily = createDaily(day(2026, 12, 12));
    assert.deepEqual(writeDaily(daily, throwingStorage()), daily);
    assert.doesNotThrow(() => writeDaily(daily, throwingStorage()));
  });
});
