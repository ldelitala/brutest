import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createHighScores,
  qualifies,
  insertScore,
  scoreFor,
  sanitizeInitials,
  sanitizeHighScores,
  parseHighScores,
  serializeHighScores,
  readHighScores,
  writeHighScores,
  resetTable,
  HIGHSCORES_KEY,
} from "../src/highscores.js";

// A minimal in-memory storage that mimics localStorage's get/set API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

// A storage whose get/set throw, like blocked browser storage.
function throwingStorage() {
  return {
    getItem: () => {
      throw new Error("storage blocked");
    },
    setItem: () => {
      throw new Error("storage blocked");
    },
    removeItem: () => {
      throw new Error("storage blocked");
    },
  };
}

const AT = "2026-12-15T08:00:00.000Z";

describe("BRUTEST arcade high scores (DR-14 S-1)", () => {
  it("starts with empty tables for every game", () => {
    assert.deepEqual(createHighScores(), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
  });

  describe("scoreFor", () => {
    it("scores ttt/cf4: human win 3, draw 1, loss 0", () => {
      assert.equal(scoreFor("ttt", "X", 0), 3);
      assert.equal(scoreFor("cf4", "X", 0), 3);
      assert.equal(scoreFor("ttt", "draw", 0), 1);
      assert.equal(scoreFor("cf4", "draw", 0), 1);
      assert.equal(scoreFor("ttt", "O", 0), 0);
      assert.equal(scoreFor("cf4", "O", 0), 0);
    });

    it("scores oth by the human's final disc count", () => {
      assert.equal(scoreFor("oth", "X", 37), 37);
      assert.equal(scoreFor("oth", "O", 12), 12);
      assert.equal(scoreFor("oth", "draw", 32), 32);
      assert.equal(scoreFor("oth", "X", 0), 0);
    });

    it("scores serp by the human's (bone) surviving piece count", () => {
      assert.equal(scoreFor("serp", "X", 9), 9);
      assert.equal(scoreFor("serp", "O", 4), 4);
      assert.equal(scoreFor("serp", "X", 0), 0);
    });

    it("throws on unknown game or result", () => {
      assert.throws(() => scoreFor("chess", "X", 0));
      assert.throws(() => scoreFor("ttt", "bogus", 0));
      assert.throws(() => scoreFor("oth", "X", "many"));
    });
  });

  describe("qualifies", () => {
    it("qualifies on an empty table when score > 0", () => {
      assert.equal(qualifies([], 1), true);
      assert.equal(qualifies([], 3), true);
    });

    it("never qualifies a score of 0, even on an empty table", () => {
      assert.equal(qualifies([], 0), false);
      assert.equal(qualifies([{ score: 5, initials: "A", at: "" }], 0), false);
    });

    it("qualifies when the table is full but the score beats the lowest", () => {
      const table = [
        { score: 9, initials: "A", at: "" },
        { score: 7, initials: "B", at: "" },
        { score: 5, initials: "C", at: "" },
        { score: 3, initials: "D", at: "" },
        { score: 1, initials: "E", at: "" },
      ];
      assert.equal(qualifies(table, 2), true);
    });

    it("does not qualify when the score only ties or falls below the lowest", () => {
      const table = [
        { score: 9, initials: "A", at: "" },
        { score: 7, initials: "B", at: "" },
        { score: 5, initials: "C", at: "" },
        { score: 3, initials: "D", at: "" },
        { score: 1, initials: "E", at: "" },
      ];
      assert.equal(qualifies(table, 1), false);
      assert.equal(qualifies(table, 0), false);
    });

    it("qualifies with fewer than 5 entries at any positive score", () => {
      const table = [{ score: 60, initials: "A", at: "" }];
      assert.equal(qualifies(table, 1), true);
    });
  });

  describe("insertScore", () => {
    it("inserts sorted by score descending", () => {
      const table = [
        { score: 5, initials: "A", at: "" },
        { score: 3, initials: "B", at: "" },
      ];
      const next = insertScore(table, 4, "C", AT);
      assert.deepEqual(
        next.map((e) => e.score),
        [5, 4, 3],
      );
    });

    it("keeps ties stable — the incumbent keeps the slot", () => {
      const table = [
        { score: 5, initials: "A", at: "" },
        { score: 3, initials: "B", at: "" },
      ];
      const next = insertScore(table, 3, "C", AT);
      assert.deepEqual(next.map((e) => e.initials), ["A", "B", "C"]);
    });

    it("caps the table at 5 entries", () => {
      const table = [
        { score: 9, initials: "A", at: "" },
        { score: 8, initials: "B", at: "" },
        { score: 7, initials: "C", at: "" },
        { score: 6, initials: "D", at: "" },
        { score: 5, initials: "E", at: "" },
      ];
      const next = insertScore(table, 10, "F", AT);
      assert.equal(next.length, 5);
      assert.deepEqual(next.map((e) => e.initials), ["F", "A", "B", "C", "D"]);
    });

    it("returns a new array — never mutates the input", () => {
      const table = [{ score: 5, initials: "A", at: "" }];
      const next = insertScore(table, 6, "B", AT);
      assert.notEqual(next, table);
      assert.equal(table.length, 1);
    });

    it("normalizes initials and stamps the entry shape", () => {
      const next = insertScore([], 3, " ab-c! ", AT);
      assert.deepEqual(next, [{ score: 3, initials: "ABC", at: AT }]);
    });
  });

  describe("sanitizeInitials", () => {
    it("uppercases and truncates to 3 characters", () => {
      assert.equal(sanitizeInitials("abc"), "ABC");
      assert.equal(sanitizeInitials("abcdef"), "ABC");
    });

    it("keeps A-Z and 0-9, strips everything else", () => {
      assert.equal(sanitizeInitials("a1 b-2.c"), "A1B");
      assert.equal(sanitizeInitials("Z9"), "Z9");
    });

    it("returns empty string for garbage, empty, or non-strings", () => {
      assert.equal(sanitizeInitials(""), "");
      assert.equal(sanitizeInitials("  !?  "), "");
      assert.equal(sanitizeInitials(null), "");
      assert.equal(sanitizeInitials(undefined), "");
      assert.equal(sanitizeInitials(42), "");
    });
  });

  describe("sanitizeHighScores / parseHighScores", () => {
    it("coerces invalid JSON and junk into empty tables, never throws", () => {
      assert.deepEqual(parseHighScores(null), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
      assert.deepEqual(parseHighScores("{not json"), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
      assert.deepEqual(parseHighScores('"a string"'), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
      assert.deepEqual(parseHighScores("42"), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
    });

    it("drops bad entries and keeps valid ones, zeroing scores", () => {
      const parsed = parseHighScores(
        JSON.stringify({
          ttt: [
            { score: 3, initials: "abc", at: AT },
            { score: "nope", initials: "X", at: "" },
            "junk",
          ],
          cf4: 42,
          oth: { nope: true },
          chess: [{ score: 1 }],
        }),
      );
      assert.deepEqual(parsed.ttt, [{ score: 3, initials: "ABC", at: AT }]);
      assert.deepEqual(parsed.cf4, []);
      assert.deepEqual(parsed.oth, []);
    });

    it("caps and sorts a sanitized table like insertScore would", () => {
      const parsed = sanitizeHighScores({
        ttt: [
          { score: 1, initials: "A", at: "" },
          { score: 5, initials: "B", at: "" },
          { score: 3, initials: "C", at: "" },
          { score: 4, initials: "D", at: "" },
          { score: 2, initials: "E", at: "" },
          { score: 9, initials: "F", at: "" },
        ],
      });
      assert.deepEqual(
        parsed.ttt.map((e) => e.score),
        [9, 5, 4, 3, 2],
      );
    });

    it("round-trips through serializeHighScores", () => {
      const board = createHighScores();
      const next = insertScore(board.ttt, 3, "ABC", AT);
      const written = serializeHighScores({ ...board, ttt: next });
      assert.deepEqual(parseHighScores(written), { ttt: next, cf4: [], oth: [], serp: [], zom: [], svd: [] });
    });
  });

  describe("readHighScores / writeHighScores (guarded)", () => {
    it("reads an empty board when storage is missing (Node)", () => {
      assert.deepEqual(readHighScores(null), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
    });

    it("read returns empty tables on corrupt stored data", () => {
      const storage = fakeStorage();
      storage.setItem(HIGHSCORES_KEY, "{{{");
      assert.deepEqual(readHighScores(storage), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
    });

    it("write is a silent no-op when storage is null or blocked", () => {
      const board = { ...createHighScores(), ttt: [{ score: 3, initials: "A", at: AT }] };
      assert.doesNotThrow(() => writeHighScores(board, null));
      assert.doesNotThrow(() => writeHighScores(board, throwingStorage()));
    });

    it("persists under brutest-highscores and survives a read-back", () => {
      const storage = fakeStorage();
      const board = { ...createHighScores(), oth: [{ score: 37, initials: "XYZ", at: AT }] };
      writeHighScores(board, storage);
      assert.deepEqual(readHighScores(storage), board);
    });
  });

  describe("resetTable", () => {
    it("clears only the named game's entries", () => {
      const board = {
        ttt: [{ score: 3, initials: "A", at: AT }],
        cf4: [{ score: 1, initials: "B", at: AT }],
        oth: [{ score: 37, initials: "C", at: AT }],
      };
      const next = resetTable(board, "cf4");
      assert.deepEqual(next.ttt, board.ttt);
      assert.deepEqual(next.cf4, []);
      assert.deepEqual(next.oth, board.oth);
    });

    it("throws on an unknown game", () => {
      assert.throws(() => resetTable(createHighScores(), "chess"));
    });
  });
});
describe("Zombie top-5 table (DR-16 S-2)", () => {
  it("creates an empty zom table alongside the other games", () => {
    assert.deepEqual(createHighScores(), { ttt: [], cf4: [], oth: [], serp: [], zom: [], svd: [] });
  });

  it("scores a zombie run as one win, zero otherwise", () => {
    assert.equal(scoreFor("zom", "X", 0), 1);
    assert.equal(scoreFor("zom", "O", 0), 0);
    assert.throws(() => scoreFor("zom", "nope", 0));
  });

  it("sanitizes a legacy board written before the zombie game", () => {
    const legacy = { ttt: [{ score: 3, initials: "DEL", at: "2026-12-01T00:00:00.000Z" }] };
    const board = sanitizeHighScores(legacy);
    assert.deepEqual(board.zom, []);
    assert.equal(board.ttt.length, 1);
  });

  it("resetTable clears only the zombie table", () => {
    let board = createHighScores();
    board = { ...board, ttt: insertScore(board.ttt, 3, "DEL", "2026-12-01T00:00:00.000Z"), zom: insertScore(board.zom, 1, "ZMB", "2026-12-02T00:00:00.000Z") };
    const next = resetTable(board, "zom");
    assert.deepEqual(next.zom, []);
    assert.equal(next.ttt.length, 1);
  });
});

describe("Chess vs Draughts top-5 table (DR-21 / T-119)", () => {
  it("scores a bot win as one, anything else zero", () => {
    assert.equal(scoreFor("svd", "X", 0), 1);
    assert.equal(scoreFor("svd", "O", 0), 0);
    assert.equal(scoreFor("svd", "draw", 0), 0);
  });

  it("sanitizes a legacy board written before the svd table", () => {
    const legacy = { ttt: [{ score: 3, initials: "DEL", at: "2026-12-01T00:00:00.000Z" }] };
    const board = sanitizeHighScores(legacy);
    assert.deepEqual(board.svd, []);
    assert.equal(board.ttt.length, 1);
  });

  it("resetTable clears only the svd table", () => {
    let board = createHighScores();
    board = { ...board, ttt: insertScore(board.ttt, 3, "DEL", "2026-12-01T00:00:00.000Z"), svd: insertScore(board.svd, 1, "SVD", "2026-12-02T00:00:00.000Z") };
    const next = resetTable(board, "svd");
    assert.deepEqual(next.svd, []);
    assert.equal(next.ttt.length, 1);
  });
});
