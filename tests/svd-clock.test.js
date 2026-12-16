// S-2 The Clock — unit half: the pure clock module. tickOn burns only the
// ticking side; the increment lands on the mover's completed move; the flag
// is the side at 0 and only that side (sticky, the other side freezes); the
// time control round-trips through storage with the 5+0 default.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createClock,
  formatClockMs,
  parseTimeControl,
  loadTimeControl,
  saveTimeControl,
  SVD_TIME_CONTROLS,
  SVD_TIME_DEFAULT,
  SVD_TIME_KEY,
} from "../src/svd-clock.js";

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), map };
}

describe("createClock", () => {
  it("starts both sides at minutes*60s", () => {
    const c = createClock({ minutes: 3, increment: 2 });
    assert.equal(c.chessMs, 180_000);
    assert.equal(c.damaMs, 180_000);
    assert.equal(c.flagFallen(), null);
  });

  it("tickOn decrements only the side to move", () => {
    const c = createClock({ minutes: 5, increment: 0 });
    c.tickOn("chess", 250);
    assert.equal(c.chessMs, 299_750);
    assert.equal(c.damaMs, 300_000, "the waiting side is untouched");
    c.tickOn("dama", 500);
    assert.equal(c.damaMs, 299_500);
    assert.equal(c.chessMs, 299_750);
  });

  it("addIncrement adds the Fischer bonus in seconds", () => {
    const c = createClock({ minutes: 3, increment: 2 });
    c.tickOn("chess", 60_000);
    c.addIncrement("chess");
    assert.equal(c.chessMs, 122_000, "180s - 60s + 2s");
    assert.equal(c.damaMs, 180_000, "the bonus never leaks to the other side");
    const zero = createClock({ minutes: 5, increment: 0 });
    zero.addIncrement("dama");
    assert.equal(zero.damaMs, 300_000, "0s increments are a no-op");
  });
});

describe("flag fall", () => {
  it("flagFallen() returns the side at 0 and only that side", () => {
    const c = createClock({ minutes: 3, increment: 2 });
    c.tickOn("chess", 179_999);
    assert.equal(c.flagFallen(), null, "one ms short is alive");
    c.tickOn("chess", 1);
    assert.equal(c.flagFallen(), "chess");
    assert.equal(c.chessMs, 0);
    assert.equal(c.damaMs, 180_000, "the waiter never hits 0");
  });

  it("the fall is sticky: after it the frozen side never ticks", () => {
    const c = createClock({ minutes: 3, increment: 2 });
    c.tickOn("dama", 180_000);
    assert.equal(c.flagFallen(), "dama");
    c.tickOn("chess", 10_000); // the game is over; nothing burns
    assert.equal(c.chessMs, 180_000);
    assert.equal(c.flagFallen(), "dama", "still the flopped side");
  });

  it("a 0-minute control flags exactly the side that first ticks", () => {
    const c = createClock({ minutes: 0, increment: 2 });
    c.tickOn("dama", 250);
    assert.equal(c.flagFallen(), "dama", "not the other side, even at equal 0s");
    c.addIncrement("dama");
    assert.equal(c.damaMs, 0, "no rescue after the fall");
  });
});

describe("formatClockMs", () => {
  it("renders mm:ss, flooring to the second", () => {
    assert.equal(formatClockMs(180_000), "03:00");
    assert.equal(formatClockMs(300_000), "05:00");
    assert.equal(formatClockMs(600_000), "10:00");
    assert.equal(formatClockMs(65_000), "01:05");
    assert.equal(formatClockMs(179_900), "02:59", "floor, not round");
    assert.equal(formatClockMs(0), "00:00");
    assert.equal(formatClockMs(-5), "00:00");
  });
});

describe("time-control storage", () => {
  it("ships the agreed presets 3+2 / 5+0 / 10+0", () => {
    assert.deepEqual(
      SVD_TIME_CONTROLS.map((c) => c.key),
      ["3+2", "5+0", "10+0"],
    );
    assert.equal(SVD_TIME_DEFAULT, "5+0");
  });

  it("parseTimeControl accepts m+s and canonicalises; junk is null", () => {
    assert.deepEqual(parseTimeControl("3+2"), { key: "3+2", minutes: 3, increment: 2 });
    assert.deepEqual(parseTimeControl("10+0"), { key: "10+0", minutes: 10, increment: 0 });
    assert.equal(parseTimeControl("05+2").key, "5+2");
    assert.equal(parseTimeControl("three+2"), null);
    assert.equal(parseTimeControl("3-2"), null);
    assert.equal(parseTimeControl(null), null);
    assert.equal(parseTimeControl(""), null);
  });

  it("the chosen format survives a storage round-trip; default is 5+0", () => {
    const store = memStore();
    assert.equal(loadTimeControl(store).key, "5+0", "first visit: the default");
    saveTimeControl(store, "10+0");
    assert.equal(store.map.get(SVD_TIME_KEY), "10+0");
    assert.equal(loadTimeControl(store).key, "10+0", "next visit remembers it");
    saveTimeControl(store, "3+2");
    assert.equal(loadTimeControl(store).minutes, 3);
    assert.equal(loadTimeControl(store).increment, 2);
  });

  it("a corrupt or blocked store falls back to 5+0", () => {
    assert.equal(loadTimeControl(memStore({ [SVD_TIME_KEY]: "spicy" })).key, "5+0");
    const blocked = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    assert.equal(loadTimeControl(blocked).key, "5+0");
    assert.equal(saveTimeControl(blocked, "3+2").key, "3+2", "session still applies");
  });
});