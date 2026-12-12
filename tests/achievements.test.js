import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createAchievements,
  sanitizeAchievements,
  serializeAchievements,
  parseAchievements,
  readAchievements,
  writeAchievements,
  evaluateMatch,
  unlockDailyBadge,
  BADGES,
  ACHIEVEMENTS_KEY,
} from "../src/achievements.js";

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

// Local-noon dates keep the calendar day stable in any timezone: matchDayKey
// reads local fields, and toISOString() round-trips the same local noon.
const day = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);
const iso = (y, m, d) => day(y, m, d).toISOString();
const match = (game, result, ts) => ({ game, result, timestamp: ts });

describe("BRUTEST achievements (DR-10 S-3)", () => {
  it("defines the five decorative badges with stable ids", () => {
    const ids = BADGES.map((b) => b.id);
    assert.deepEqual(ids, ["first-win", "streak-x3", "win-each-game", "daily-complete", "play-3-days"]);
    for (const b of BADGES) {
      assert.ok(b.label && b.desc);
    }
  });

  it("createAchievements starts with nothing unlocked", () => {
    assert.deepEqual(createAchievements(), {
      unlocked: [],
      streak: 0,
      wonGames: [],
      playDays: [],
    });
  });

  it("first win unlocks on a human (X) win, never on a draw or loss", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "draw", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("tic-tac-toe", "O", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("first-win"));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    assert.ok(a.unlocked.includes("first-win"));
    assert.ok(!a.unlocked.includes("streak-x3"));
  });

  it("streak x3 unlocks after three consecutive wins and resets on a loss/draw", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("streak-x3"));
    a = evaluateMatch(a, match("othello", "X", iso(2026, 12, 10)));
    assert.ok(a.unlocked.includes("streak-x3"));

    // A loss resets the run: two wins then a loss never reaches three.
    a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("othello", "O", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("streak-x3"));

    // A draw also resets the run.
    a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "draw", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("othello", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("streak-x3"));
  });

  it("win each game unlocks after a win in all three games", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("win-each-game"));
    a = evaluateMatch(a, match("othello", "X", iso(2026, 12, 10)));
    assert.ok(a.unlocked.includes("win-each-game"));
  });

  it("daily completion unlocks only via the daily-completion event, never a plain match", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    assert.ok(!a.unlocked.includes("daily-complete"));
    a = unlockDailyBadge(a);
    assert.ok(a.unlocked.includes("daily-complete"));
    a = unlockDailyBadge(a);
    assert.equal(a.unlocked.filter((id) => id === "daily-complete").length, 1, "no duplicate unlocks");
  });

  it("play 3 days straight unlocks after three consecutive play days", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "O", iso(2026, 12, 11)));
    a = evaluateMatch(a, match("othello", "draw", iso(2026, 12, 12)));
    assert.ok(a.unlocked.includes("play-3-days"));
  });

  it("play 3 days straight requires consecutive days — a gap resets the run", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 11)));
    // Skipped day 12: the run resets to day 13.
    a = evaluateMatch(a, match("othello", "X", iso(2026, 12, 13)));
    assert.ok(!a.unlocked.includes("play-3-days"));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 14)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 15)));
    assert.ok(a.unlocked.includes("play-3-days"));
  });

  it("playing again on the same day does not extend the play-day run", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    assert.equal(a.playDays.length, 1);
    assert.ok(!a.unlocked.includes("play-3-days"));
  });

  it("unlocks are idempotent — a repeat condition never duplicates an id", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    assert.equal(a.unlocked.filter((id) => id === "first-win").length, 1);
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("othello", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    assert.equal(a.unlocked.filter((id) => id === "streak-x3").length, 1);
    assert.equal(a.unlocked.filter((id) => id === "win-each-game").length, 1);
  });

  it("serialize/parse round-trips an unlocked state", () => {
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    a = evaluateMatch(a, match("connect-four", "X", iso(2026, 12, 11)));
    a = unlockDailyBadge(a);
    assert.deepEqual(parseAchievements(serializeAchievements(a)), a);
    assert.equal(ACHIEVEMENTS_KEY, "brutest-achievements");
  });

  it("parse of corrupt JSON falls back to a fresh state", () => {
    assert.deepEqual(parseAchievements("not json"), createAchievements());
    assert.deepEqual(parseAchievements(null), createAchievements());
    assert.deepEqual(parseAchievements("{}"), createAchievements());
  });

  it("sanitize coerces bad fields back to defaults", () => {
    const parsed = sanitizeAchievements({
      unlocked: ["first-win", "bogus", "first-win"],
      streak: 7,
      wonGames: ["tic-tac-toe", "bad", "tic-tac-toe"],
      playDays: ["2026-12-10", "nope"],
    });
    assert.deepEqual(parsed, {
      unlocked: ["first-win"],
      streak: 7,
      wonGames: ["tic-tac-toe"],
      playDays: ["2026-12-10"],
    });
    assert.deepEqual(sanitizeAchievements(null), createAchievements());
    // Negative streak coerces to 0.
    assert.equal(sanitizeAchievements({ streak: -3 }).streak, 0);
  });

  it("readAchievements no-ops to a fresh state without storage", () => {
    assert.deepEqual(readAchievements(null), createAchievements());
    assert.doesNotThrow(() => readAchievements(null));
  });

  it("readAchievements no-ops to a fresh state when storage reads fail", () => {
    assert.deepEqual(readAchievements(throwingStorage()), createAchievements());
    assert.doesNotThrow(() => readAchievements(throwingStorage()));
  });

  it("writeAchievements persists under the brutest-achievements key", () => {
    const storage = fakeStorage();
    let a = createAchievements();
    a = evaluateMatch(a, match("tic-tac-toe", "X", iso(2026, 12, 10)));
    writeAchievements(a, storage);
    assert.equal(storage.getItem(ACHIEVEMENTS_KEY), serializeAchievements(a));
    assert.deepEqual(readAchievements(storage), a);
  });

  it("writeAchievements is a silent no-op without storage and still returns the state", () => {
    const a = createAchievements();
    assert.deepEqual(writeAchievements(a, null), a);
    assert.doesNotThrow(() => writeAchievements(a, null));
  });

  it("writeAchievements survives a throwing storage (session value still applies)", () => {
    const a = createAchievements();
    assert.deepEqual(writeAchievements(a, throwingStorage()), a);
    assert.doesNotThrow(() => writeAchievements(a, throwingStorage()));
  });
});
