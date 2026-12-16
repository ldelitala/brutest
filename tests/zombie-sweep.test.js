import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  TIERS,
  createGame,
  neighbors,
  count,
  open,
  toggleFlag,
  rumble,
  demoLose,
  infectionPct,
  remaining,
} from "../src/zombie-sweep.js";

// Builds a bare state for hand-placed scenarios (same shape as createGame).
function mk(w, h, opts = {}) {
  return {
    tier: "easy",
    w,
    h,
    z: opts.z ?? 2,
    rumbleEvery: opts.rumbleEvery ?? 2,
    cap: opts.cap ?? 60,
    zombies: new Set(opts.zombies ?? [0, w + 1]),
    opened: new Set(opts.opened ?? []),
    flags: new Set(opts.flags ?? []),
    fresh: new Set(),
    infections: opts.infections ?? [],
    movesLeft: opts.movesLeft ?? 2,
    moves: 0,
    status: "playing",
    hit: null,
  };
}

describe("zombie-sweep engine — tiers and setup", () => {
  it("createGame matches the tier table", () => {
    assert.deepEqual(TIERS.easy, { w: 9, h: 9, z: 10, rumbleEvery: 4, cap: 50 });
    assert.deepEqual(TIERS.medium, { w: 12, h: 12, z: 20, rumbleEvery: 3, cap: 60 });
    assert.deepEqual(TIERS.hard, { w: 16, h: 16, z: 35, rumbleEvery: 2, cap: 70 });
    for (const [tier, t] of Object.entries(TIERS)) {
      const g = createGame(tier);
      assert.equal(g.w, t.w);
      assert.equal(g.h, t.h);
      assert.equal(g.zombies.size, t.z);
      assert.equal(g.movesLeft, t.rumbleEvery);
      assert.equal(g.status, "playing");
      assert.equal(g.opened.size, 0);
      assert.equal(g.flags.size, 0);
    }
  });

  it("unknown tier throws; default is easy", () => {
    assert.throws(() => createGame("impossible"));
    assert.equal(createGame().tier, "easy");
  });

  it("neighbors covers interior, edge and corner cells", () => {
    const s = mk(3, 3, { zombies: [4] });
    assert.equal(neighbors(s, 4).length, 8); // interior
    assert.equal(neighbors(s, 0).length, 3); // corner
    assert.equal(neighbors(s, 1).length, 5); // edge
    assert.ok(!neighbors(s, 4).includes(4));
  });

  it("count is correct for interior, edge and corner cells", () => {
    const s = mk(3, 3, { zombies: [0, 8] });
    assert.equal(count(s, 4), 2); // centre touches both corners
    assert.equal(count(s, 1), 1); // edge touches corner 0 only
    assert.equal(count(s, 3), 1); // edge touches corner 0 only
    assert.equal(count(s, 7), 1); // edge touches corner 8 only
    assert.equal(count(s, 2), 0); // opposite corner touches neither
  });
});

describe("zombie-sweep engine — opening", () => {
  it("flood-fills a zero-count region and stops at numbered borders", () => {
    // 5x5, one zombie at (0,0)=0. Cell 24=(4,4) is a zero count; the whole
    // safe region floods open (numbered borders open once, then stop).
    const s = mk(5, 5, { zombies: [0] });
    open(s, 24);
    assert.equal(s.opened.size, 24); // every safe cell; the zombie stays shut
    assert.ok(!s.opened.has(0));
    assert.ok(s.opened.has(1)); // numbered borders are opened, not skipped
    assert.ok(s.opened.has(2));
    // A numbered cell opens alone: the flood stops there.
    const s2 = mk(5, 5, { zombies: [0] });
    open(s2, 1);
    assert.equal(s2.opened.size, 1);
  });

  it("open is a no-op on opened or flagged cells", () => {
    const s = mk(3, 3, { zombies: [0] });
    open(s, 4);
    const size = s.opened.size;
    const moves = s.moves;
    open(s, 4); // already opened
    assert.equal(s.opened.size, size);
    assert.equal(s.moves, moves); // a no-op spends no rumble step
    const s2 = mk(3, 3, { zombies: [0], flags: [4] });
    open(s2, 4);
    assert.equal(s2.opened.size, 0);
  });

  it("opening a zombie loses the run and records the hit", () => {
    const s = mk(3, 3, { zombies: [4] });
    open(s, 4);
    assert.equal(s.status, "lost");
    assert.equal(s.hit, 4);
    assert.ok(s.opened.has(4));
    open(s, 0); // moves after the loss are no-ops
    assert.equal(s.status, "lost");
  });

  it("toggleFlag no-ops on opened cells and quarantines hidden zombies", () => {
    const s = mk(3, 3, { zombies: [4] });
    open(s, 0);
    toggleFlag(s, 0);
    assert.ok(!s.flags.has(0)); // opened
    toggleFlag(s, 4);
    assert.ok(s.flags.has(4)); // a zombie hides under its building: flaggable
    open(s, 4); // quarantined, so opening is a no-op
    assert.equal(s.status, "playing");
    assert.ok(!s.opened.has(4));
    toggleFlag(s, 8);
    assert.ok(s.flags.has(8));
    toggleFlag(s, 8);
    assert.ok(!s.flags.has(8)); // toggles back off
  });
});

describe("zombie-sweep engine — rumble", () => {
  it("fires on the Nth opening move, infects one adjacent tile, resets", () => {
    const s = mk(5, 5, { zombies: [0], rumbleEvery: 2, cap: 90 });
    open(s, 1); // move 1 (a numbered cell, opens alone)
    assert.equal(s.moves, 1);
    assert.equal(s.movesLeft, 1);
    assert.equal(s.zombies.size, 1);
    open(s, 5); // move 2 -> rumble
    assert.equal(s.moves, 2);
    assert.equal(s.movesLeft, 2); // reset after firing
    assert.equal(s.zombies.size, 2); // exactly one fresh infection
    assert.equal(s.fresh.size, 1);
    const fresh = [...s.fresh][0];
    assert.ok(s.zombies.has(fresh));
    // The fresh tile is adjacent to a zombie and was not opened by the player.
    assert.ok(neighbors(s, fresh).some((n) => s.zombies.has(n) && n !== fresh));
    assert.ok(!s.opened.has(fresh));
  });

  it("never infects a flagged tile", () => {
    // 3x3, zombies at corners 0 and 8. Flag every other candidate
    // (neighbours of 0: 1,3,4; of 8: 4,5,7) except 4 -> only 4 can infect.
    const s = mk(3, 3, { zombies: [0, 8], rumbleEvery: 1, cap: 90 });
    for (const i of [1, 3, 5, 7]) toggleFlag(s, i);
    rumble(s, (c) => c[0]);
    assert.ok(s.zombies.has(4));
    for (const i of [1, 3, 5, 7]) assert.ok(!s.zombies.has(i));
  });

  it("never infects a tile proven safe by neighbour counts", () => {
    // 5x5, zombies at corners 0 and 24. Opened cell 1 is a satisfied number
    // (its one zombie, corner 0, is flagged), which proves cells 5 and 6 safe;
    // 18, 19, 23 are flagged. Every candidate is shielded -> the rumble defers.
    const s = mk(5, 5, { zombies: [0, 24], cap: 90 });
    for (const i of [0, 18, 19, 23]) s.flags.add(i);
    s.opened.add(1); // count(1)=1, flaggedAround(1)=1 (zombie 0) -> satisfied
    rumble(s, (c) => c[0]);
    assert.equal(s.zombies.size, 2); // nothing infects: all shielded or flagged
    // Control: un-flag corner 0 so number 1 goes unsatisfied; 5 becomes the
    // only candidate left (6 is unflagged too but comes later in scan order).
    s.flags.delete(0);
    rumble(s, (c) => c[0]);
    assert.equal(s.zombies.size, 3);
    assert.ok([5, 6].includes([...s.fresh][0]));
  });

  it("picks the exact target the hook returns (replay determinism)", () => {
    // 3x3, zombie at 0: candidates are its neighbours [1, 3, 4].
    const s = mk(3, 3, { zombies: [0], rumbleEvery: 1, cap: 90 });
    rumble(s, (c) => c[2]);
    assert.ok(s.zombies.has(4));
    assert.deepEqual([...s.infections], [4]);
    assert.deepEqual([...s.fresh], [4]);
  });

  it("open forwards the pick hook to the rumble", () => {
    const s = mk(3, 3, { zombies: [0], rumbleEvery: 1, cap: 90, movesLeft: 1 });
    open(s, 4, (c) => c[0]); // candidates after opening 4: [1, 3]
    assert.equal(s.moves, 1);
    assert.deepEqual([...s.infections], [1]);
    assert.ok(s.zombies.has(1));
  });

  it("a hook target outside the candidates falls back to a legal random pick", () => {
    const s = mk(3, 3, { zombies: [0], rumbleEvery: 1, cap: 90 });
    rumble(s, () => -1);
    assert.equal(s.zombies.size, 2);
    assert.equal(s.infections.length, 1);
    assert.ok([1, 3, 4].includes(s.infections[0]));
  });

  it("defers when no candidate qualifies and retries on the next move", () => {
    // 3x3, zombies at 0 and 8; every neighbour flagged -> nothing to infect.
    const s = mk(3, 3, { zombies: [0, 8], rumbleEvery: 1, cap: 90, movesLeft: 1 });
    for (const i of [1, 3, 5, 7]) s.flags.add(i);
    const zBefore = s.zombies.size;
    s.movesLeft = 1;
    open(s, 4); // centre opens alone (count 2), rumble defers
    assert.equal(s.status, "playing");
    assert.equal(s.zombies.size, zBefore);
    assert.equal(s.movesLeft, 0); // counter stays at 0 while deferred
    // Retry: unflag 1 and the rumble takes it.
    s.flags.delete(1);
    rumble(s, (c) => c[0]);
    assert.ok(s.zombies.has(1));
    assert.equal(s.zombies.size, zBefore + 1);
  });
});

describe("zombie-sweep engine — infection cap and win", () => {
  it("infectionPct tracks the horde share of the grid", () => {
    const s = mk(2, 2, { zombies: [0, 3] });
    assert.equal(infectionPct(s), 50);
    assert.equal(remaining(s), 2); // the two safe blocks of the grid
  });

  it("reaching the cap loses the city", () => {
    // 4x4 grid, cap 20% -> 4 zombies = 25% >= cap. One rumble crosses it.
    const s = mk(4, 4, { zombies: [0, 5, 10], cap: 20, rumbleEvery: 1 });
    rumble(s, (c) => c[0]);
    assert.equal(s.zombies.size, 4);
    assert.equal(infectionPct(s), 25);
    assert.equal(s.status, "lost");
  });

  it("win when every safe block is opened", () => {
    // 3x3, one zombie at 0: open all eight safe cells (rumble never fires).
    const s = mk(3, 3, { zombies: [0], rumbleEvery: 9, cap: 90 });
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) open(s, i);
    assert.equal(s.status, "won");
    assert.equal(remaining(s), 0);
  });

  it("demoLose swells the horde past the cap and loses the city", () => {
    // 4x4, cap 30%: from 2 zombies the demo must infect until >= 30% (5 cells).
    const s = mk(4, 4, { zombies: [0, 5], cap: 30 });
    demoLose(s, () => 0);
    assert.equal(s.status, "lost");
    assert.equal(s.hit, null); // the cap text path, not the zombie-click path
    assert.ok(infectionPct(s) >= s.cap);
    // No opened or flagged cell was ever converted.
    for (const i of s.opened) assert.ok(!s.zombies.has(i));
    for (const i of s.flags) assert.ok(!s.zombies.has(i));
  });

  it("demoLose is a no-op once the run is over", () => {
    const s = mk(3, 3, { zombies: [0], rumbleEvery: 9, cap: 90 });
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) open(s, i);
    const before = s.zombies.size;
    demoLose(s, () => 0);
    assert.equal(s.status, "won"); // untouched
    assert.equal(s.zombies.size, before);
  });
});