import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createSnapshot,
  createSerpSnapshot,
  serializeSnapshot,
  parseSnapshot,
  readSlot,
  writeSlot,
  clearSlot,
  listSlots,
  replaySnapshot,
  SAVE_KEYS,
} from "../src/savegame.js";
import { createGame as createTttGame, playMove } from "../src/tic-tac-toe.js";
import { createGame as createCf4Game, dropDisc } from "../src/connect-four.js";
import { createGame as createOthGame, placeDisc } from "../src/othello.js";
import {
  createSerpentsGame,
  legalMoves as serpLegalMoves,
  applyMove as serpApplyMove,
  getStatus as serpGetStatus,
} from "../src/serpents.js";

// A minimal in-memory storage that mimics localStorage's get/set/remove API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// A storage whose get/set/remove all throw, like blocked browser storage.
function throwingStorage() {
  return {
    getItem: () => { throw new Error("storage blocked"); },
    setItem: () => { throw new Error("storage blocked"); },
    removeItem: () => { throw new Error("storage blocked"); },
  };
}

const tttSnapshot = {
  game: "tic-tac-toe",
  moves: [0, 3, 1],
  scores: { X: 2, O: 1, draws: 0 },
  streaks: { X: 1, O: 0 },
  botMode: true,
  turn: "O",
  startingPlayer: "X",
};

// The per-game replay API mirrors what app.js injects (move ids as stored).
const API = {
  "tic-tac-toe": { create: createTttGame, move: playMove },
  "connect-four": { create: createCf4Game, move: dropDisc },
  "othello": {
    create: createOthGame,
    move: (g, mv) => placeDisc(g, Math.floor(mv / 8), mv % 8),
  },
  "serpents": {
    create: (startingPlayer) => ({ ...createSerpentsGame(), turn: startingPlayer }),
    move: (g, mv) => {
      const legal = serpLegalMoves(g).find((m) => m.from === mv.from && m.to === mv.to);
      if (!legal) throw new Error("unreachable Serpents move");
      return serpApplyMove(g, legal);
    },
  },
};

// Script a mid-game Serpents round from the opening: Bone (6,0)->(5,0),
// Blood (1,1)->(2,1), Bone (5,0)->(4,0), Blood (2,1)->(3,1), then Bone
// captures (4,0)x(3,1). Blood is to move; Bone owns cell 25.
function scriptedSerpRound() {
  let g = { ...createSerpentsGame(), turn: "bone" };
  const steps = [[48, 40], [9, 17], [40, 32], [17, 25], [32, 25]];
  const moves = [];
  for (const [from, to] of steps) {
    const mv = serpLegalMoves(g).find((m) => m.from === from && m.to === to);
    g = serpApplyMove(g, mv);
    moves.push({ from: mv.from, to: mv.to });
  }
  return { game: g, moves };
}

const serpSnapshot = (over = {}) => createSerpSnapshot({
  moves: scriptedSerpRound().moves,
  streaks: { X: 2, O: 0 },
  tier: "hard",
  turn: "blood",
  startingPlayer: "bone",
  ...over,
});

describe("BRUTEST: saved-game snapshots (DR-11 S-1)", () => {
  it("createSnapshot copies arrays and objects so later edits cannot corrupt it", () => {
    const moves = [0, 3, 1];
    const scores = { X: 2, O: 1, draws: 0 };
    const streaks = { X: 1, O: 0 };
    const snap = createSnapshot({
      game: "tic-tac-toe",
      moves,
      scores,
      streaks,
      botMode: true,
      turn: "O",
      startingPlayer: "X",
    });
    moves.push(9);
    scores.X = 99;
    streaks.O = 99;
    assert.deepEqual(snap.moves, [0, 3, 1]);
    assert.deepEqual(snap.scores, { X: 2, O: 1, draws: 0 });
    assert.deepEqual(snap.streaks, { X: 1, O: 0 });
    assert.equal(snap.botMode, true);
    assert.equal(snap.turn, "O");
    assert.equal(snap.startingPlayer, "X");
  });

  it("serialize/parse round-trips a snapshot losslessly", () => {
    const snap = createSnapshot(tttSnapshot);
    assert.deepEqual(parseSnapshot(serializeSnapshot(snap)), snap);
  });

  it("parseSnapshot tolerates invalid JSON and returns null", () => {
    assert.equal(parseSnapshot("not json"), null);
    assert.equal(parseSnapshot("{"), null);
  });

  it("parseSnapshot rejects non-object or malformed shapes", () => {
    assert.equal(parseSnapshot("[]"), null);
    assert.equal(parseSnapshot("{}"), null);
    assert.equal(parseSnapshot('{"game":"tic-tac-toe"}'), null);
    assert.equal(parseSnapshot('{"game":"checkers","moves":[],"scores":{"X":0,"O":0,"draws":0},"streaks":{"X":0,"O":0},"botMode":false,"turn":"X","startingPlayer":"X"}'), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...tttSnapshot, turn: "Z" })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...tttSnapshot, scores: { X: -1, O: 0, draws: 0 } })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...tttSnapshot, moves: "x" })), null);
  });

  it("uses one namespaced storage key per game", () => {
    assert.equal(SAVE_KEYS["tic-tac-toe"], "brutest-save-ttt");
    assert.equal(SAVE_KEYS["connect-four"], "brutest-save-cf4");
    assert.equal(SAVE_KEYS["othello"], "brutest-save-oth");
    assert.equal(SAVE_KEYS["serpents"], "brutest-save-serp");
  });

  it("readSlot returns null when no slot is saved", () => {
    const storage = fakeStorage();
    assert.equal(readSlot("tic-tac-toe", storage), null);
  });

  it("writeSlot persists and readSlot restores the same snapshot", () => {
    const storage = fakeStorage();
    const snap = createSnapshot(tttSnapshot);
    writeSlot("tic-tac-toe", snap, storage);
    assert.equal(storage.getItem(SAVE_KEYS["tic-tac-toe"]), serializeSnapshot(snap));
    assert.deepEqual(readSlot("tic-tac-toe", storage), snap);
  });

  it("clearSlot removes the slot", () => {
    const storage = fakeStorage();
    writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), storage);
    clearSlot("tic-tac-toe", storage);
    assert.equal(storage.getItem(SAVE_KEYS["tic-tac-toe"]), null);
    assert.equal(readSlot("tic-tac-toe", storage), null);
  });

  it("keeps slots independent per game (one slot each)", () => {
    const storage = fakeStorage();
    writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), storage);
    writeSlot("connect-four", createSnapshot({
      game: "connect-four",
      moves: [0, 1],
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "X",
    }), storage);
    assert.deepEqual(readSlot("tic-tac-toe", storage).game, "tic-tac-toe");
    assert.deepEqual(readSlot("connect-four", storage).game, "connect-four");
    assert.equal(readSlot("othello", storage), null);
  });

  it("writeSlot overwrites the previous slot for the same game", () => {
    const storage = fakeStorage();
    writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), storage);
    const newer = createSnapshot({ ...tttSnapshot, moves: [0, 3, 1, 4] });
    writeSlot("tic-tac-toe", newer, storage);
    assert.deepEqual(readSlot("tic-tac-toe", storage), newer);
  });

  it("listSlots returns only the populated slots", () => {
    const storage = fakeStorage();
    writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), storage);
    writeSlot("othello", createSnapshot({
      game: "othello",
      moves: [27, 34],
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "X",
    }), storage);
    const slots = listSlots(storage);
    assert.deepEqual(slots.map((s) => s.game), ["tic-tac-toe", "othello"]);
  });

  it("storage guard no-ops without localStorage (never throws)", () => {
    assert.equal(readSlot("tic-tac-toe", null), null);
    assert.doesNotThrow(() => writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), null));
    assert.doesNotThrow(() => clearSlot("tic-tac-toe", null));
    assert.deepEqual(listSlots(null), []);
  });

  it("storage guard survives blocked storage (never throws)", () => {
    const storage = throwingStorage();
    assert.equal(readSlot("tic-tac-toe", storage), null);
    assert.doesNotThrow(() => writeSlot("tic-tac-toe", createSnapshot(tttSnapshot), storage));
    assert.doesNotThrow(() => clearSlot("tic-tac-toe", storage));
    assert.deepEqual(listSlots(storage), []);
  });
});

describe("BRUTEST: save/resume wiring", () => {
  it("Home carries one Continue + Discard row per multi-move game", () => {
    const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
    for (const id of ["saved-games", "saved-ttt", "saved-cf4", "saved-oth", "saved-serp"]) {
      assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
    }
    for (const id of ["continue-ttt", "continue-cf4", "continue-oth", "continue-serp"]) {
      assert.ok(html.includes(`id="${id}"`), `missing Continue id ${id}`);
    }
    for (const id of ["discard-ttt", "discard-cf4", "discard-oth", "discard-serp"]) {
      assert.ok(html.includes(`id="${id}"`), `missing Discard id ${id}`);
    }
  });

  it("app.js wires the savegame module and the Home Continue/Discard controls", () => {
    const appSource = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
    assert.match(appSource, /from "\.\/savegame\.js"/, "app should import savegame.js");
    for (const fn of ["writeSlot", "readSlot", "clearSlot", "replaySnapshot"]) {
      assert.match(appSource, new RegExp(`\\b${fn}\\b`), `app should use ${fn}`);
    }
    for (const id of ["continue-ttt", "continue-cf4", "continue-oth", "continue-serp"]) {
      assert.match(appSource, new RegExp(`getElementById\\(\"${id}\"\\)`), `app should wire ${id}`);
    }
    for (const id of ["discard-ttt", "discard-cf4", "discard-oth", "discard-serp"]) {
      assert.match(appSource, new RegExp(`getElementById\\(\"${id}\"\\)`), `app should wire ${id}`);
    }
  });

  it("app.js isolates a history replay from the live round so a nav-away save never clears a real slot", () => {
    const appSource = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
    assert.match(appSource, /(?:let|var) replayHold = null;/, "app should declare the replay hold");
    assert.match(appSource, /function restoreReplayHold\(\)/, "app should restore the real round after a replay preview");
    assert.match(appSource, /replayHold = isTtt/, "app should capture the live round before a replay");
    const showIdx = appSource.indexOf("function show(");
    const restoreIdx = appSource.indexOf("restoreReplayHold();");
    const saveIdx = appSource.indexOf('if (isActive(nav, "ttt")) saveTtt();');
    assert.ok(
      showIdx !== -1 && restoreIdx !== -1 && saveIdx !== -1 && restoreIdx > showIdx && restoreIdx < saveIdx,
      "show() should restore the real round before saving on nav-away",
    );
  });
});

describe("BRUTEST: resume replay (DR-11 S-2)", () => {
  it("replays tic-tac-toe moves to the exact saved state", () => {
    const snap = createSnapshot(tttSnapshot); // moves [0,3,1], turn O
    const g = replaySnapshot(snap, API);
    assert.ok(g, "replay should succeed");
    assert.equal(g.turn, "O");
    assert.equal(g.winner, null);
    assert.equal(g.draw, false);
    assert.deepEqual(g.board, ["X", "X", null, "O", null, null, null, null, null]);
  });

  it("replays connect-four moves and restores the saved turn", () => {
    const snap = createSnapshot({
      game: "connect-four",
      moves: [0, 1, 0],
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "X",
    });
    const g = replaySnapshot(snap, API);
    assert.ok(g);
    assert.equal(g.turn, "O");
    assert.equal(g.moves, 3);
    assert.equal(g.board[35], "X"); // column 0 bottom
    assert.equal(g.board[36], "O"); // column 1 bottom
  });

  it("replays othello from the stored starting player (not inferred)", () => {
    const snap = createSnapshot({
      game: "othello",
      moves: [19, 20], // O at (2,3), then X at (2,4)
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "O",
      startingPlayer: "O",
    });
    const g = replaySnapshot(snap, API);
    assert.ok(g);
    assert.equal(g.turn, "O");
    // Starting player O means the first recorded move belongs to O.
    assert.equal(g.board[19], "O");
    assert.equal(g.board[20], "X");
  });

  it("rejects a snapshot whose replay lands on a finished round", () => {
    const snap = createSnapshot({
      game: "tic-tac-toe",
      moves: [0, 3, 1, 4, 2], // X wins on move 5
      scores: { X: 0, O: 0, draws: 0 },
      streaks: { X: 0, O: 0 },
      botMode: false,
      turn: "X",
      startingPlayer: "X",
    });
    assert.equal(replaySnapshot(snap, API), null);
  });

  it("rejects a snapshot whose replay misses the saved turn (validation)", () => {
    const snap = createSnapshot({ ...tttSnapshot, turn: "X" }); // replay lands on O
    assert.equal(replaySnapshot(snap, API), null);
  });

  it("rejects invalid moves (replay throws) instead of crashing", () => {
    const snap = createSnapshot({ ...tttSnapshot, moves: [0, 99] });
    assert.equal(replaySnapshot(snap, API), null);
  });

  it("returns null when the game api is missing", () => {
    assert.equal(replaySnapshot(createSnapshot(tttSnapshot), {}), null);
    assert.equal(replaySnapshot(null, API), null);
  });
});

describe("BRUTEST: Serpents save slot (DR-18 S-3)", () => {
  it("createSerpSnapshot copies the move pairs so later edits cannot corrupt it", () => {
    const moves = [{ from: 48, to: 40 }];
    const snap = createSerpSnapshot({
      moves,
      streaks: { X: 1, O: 0 },
      tier: "medium",
      turn: "blood",
      startingPlayer: "bone",
    });
    moves.push({ from: 0, to: 8 });
    assert.equal(snap.game, "serpents");
    assert.deepEqual(snap.moves, [{ from: 48, to: 40 }]);
    assert.equal(snap.tier, "medium");
    assert.equal(snap.turn, "blood");
    assert.equal(snap.startingPlayer, "bone");
  });

  it("serialize/parse round-trips a serp snapshot losslessly", () => {
    const snap = serpSnapshot();
    assert.deepEqual(parseSnapshot(serializeSnapshot(snap)), snap);
  });

  it("parseSnapshot rejects malformed serp shapes", () => {
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), turn: "X" })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), startingPlayer: "Z" })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), tier: "nightmare" })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), moves: [0, 1] })), null, "plain ints are not serp moves");
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), moves: [{ from: -1, to: 40 }] })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), moves: [{ from: 48 }] })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), streaks: { X: -1, O: 0 } })), null);
    assert.equal(parseSnapshot(JSON.stringify({ ...serpSnapshot(), streaks: undefined })), null);
  });

  it("write/read round-trips through its own namespaced key", () => {
    const storage = fakeStorage();
    const snap = serpSnapshot();
    writeSlot("serpents", snap, storage);
    assert.equal(storage.getItem(SAVE_KEYS["serpents"]), serializeSnapshot(snap));
    assert.deepEqual(readSlot("serpents", storage), snap);
    assert.equal(readSlot("othello", storage), null, "the oth slot stays untouched");
  });

  it("listSlots includes a serp slot alongside the others", () => {
    const storage = fakeStorage();
    writeSlot("serpents", serpSnapshot(), storage);
    const slots = listSlots(storage);
    assert.deepEqual(slots.map((s) => s.game), ["serpents"]);
  });

  it("replays the snapshot to the exact saved board, turn and move count", () => {
    const snap = serpSnapshot();
    const g = replaySnapshot(snap, API);
    assert.ok(g, "replay should succeed");
    const scripted = scriptedSerpRound();
    assert.deepEqual(g, scripted.game, "exact same board, turn and moveNo");
    assert.equal(serpGetStatus(g).winner, null, "the saved round is still open");
    assert.equal(g.board[25], "bone", "the capturing bone piece sits on cell 25");
  });

  it("replays from the stored starting side, not an inferred one", () => {
    // Blood's move list, blood as the opener: the recorded moves belong to blood.
    let g = { ...createSerpentsGame(), turn: "blood" };
    const moves = [];
    for (const [from, to] of [[9, 17], [51, 43], [17, 25], [43, 35], [25, 33]]) {
      const mv = serpLegalMoves(g).find((m) => m.from === from && m.to === to);
      g = serpApplyMove(g, mv);
      moves.push({ from: mv.from, to: mv.to });
    }
    const snap = serpSnapshot({ moves, startingPlayer: "blood", turn: "bone" });
    const replayed = replaySnapshot(snap, API);
    assert.ok(replayed);
    assert.deepEqual(replayed, g);
    assert.equal(replayed.turn, "bone");
    assert.equal(replayed.board[33], "blood", "blood opened and owns cell 33");
  });

  it("rejects a snapshot whose replay misses the saved turn", () => {
    const snap = serpSnapshot({ turn: "bone" }); // the scripted round lands on blood
    assert.equal(replaySnapshot(snap, API), null);
  });

  it("rejects a snapshot with an unreachable move instead of crashing", () => {
    const snap = serpSnapshot({ moves: [{ from: 48, to: 40 }, { from: 3, to: 20 }] });
    assert.equal(replaySnapshot(snap, API), null);
  });
});
