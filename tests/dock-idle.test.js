// DR-20 S-1 — dock idle life: `.idling` micro-loops (Ledger page-turn,
// Sound wave ripples, Cabinet jiggle) plus the press-and-hold `.riled`
// one-shot. Quick taps keep their normal behaviour; reduced motion stays still.
// T-113: the Ledger page-turn and the Sound wave ripples no longer wait for
// `.idling` — they run constantly from the base state, and so does the
// Cabinet jiggle. The idle spell now only wakes the graveyard (hero.awake).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { initIdleLife, IDLE_GRAVEYARD_MS, DOCK_HOLD_MS, DOCK_HOLD_SLOP_PX } from "../src/fx.js";
import { makeDocument } from "./dom-stub.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

const DOCK_IDS = ["dock-home", "history-btn", "mute-toggle"];

// --- test doubles -----------------------------------------------------------

function fakeClock() {
  const timers = new Map();
  let seq = 1;
  let now = 0;
  return {
    setTimeout(fn, ms) {
      const id = seq++;
      timers.set(id, { fn, at: now + (ms || 0) });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
    },
    size() {
      return timers.size;
    },
  };
}

function setup({ reduced = false } = {}) {
  const document = makeDocument(html);
  const docListeners = new Map();
  document.addEventListener = (type, fn) => {
    (docListeners.get(type) ?? docListeners.set(type, []).get(type)).push(fn);
  };
  const winListeners = new Map();
  const clock = fakeClock();
  const win = {
    document,
    clock,
    matchMedia: (q) => ({ matches: reduced && q.includes("reduce"), media: q }),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    addEventListener(type, fn) {
      (winListeners.get(type) ?? winListeners.set(type, []).get(type)).push(fn);
    },
    _fireWin(type, event = {}) {
      for (const fn of winListeners.get(type) ?? []) fn(event);
    },
    _fireDoc(type, event = {}) {
      for (const fn of docListeners.get(type) ?? []) fn(event);
    },
  };
  initIdleLife(win);
  const btns = {};
  for (const id of DOCK_IDS) btns[id] = document.getElementById(id);
  return { win, document, btns };
}

function press(btn, win, { x = 0, y = 0 } = {}) {
  btn.dispatch("pointerdown", { clientX: x, clientY: y });
}

// --- idle classes ------------------------------------------------------------

describe("dock .idling", () => {
  it("lands on all three dock buttons after the idle spell", () => {
    const { win, btns } = setup();
    win.clock.advance(IDLE_GRAVEYARD_MS);
    for (const id of DOCK_IDS) assert.ok(btns[id].classList.contains("idling"), id);
  });

  it("clears on the first activity", () => {
    const { win, btns } = setup();
    win.clock.advance(IDLE_GRAVEYARD_MS);
    win._fireDoc("pointermove");
    for (const id of DOCK_IDS) assert.ok(!btns[id].classList.contains("idling"), id);
  });

  it("reduced motion: no .idling, no hold visuals", () => {
    const { win, btns } = setup({ reduced: true });
    win.clock.advance(IDLE_GRAVEYARD_MS);
    press(btns["history-btn"], win);
    win.clock.advance(DOCK_HOLD_MS + 50);
    for (const id of DOCK_IDS) assert.ok(!btns[id].classList.contains("idling"), id);
    assert.ok(!btns["history-btn"].classList.contains("riled"), "no .riled");
  });
});

// --- press and hold ----------------------------------------------------------

describe("press and hold", () => {
  it("fires .riled once the hold passes 500ms", () => {
    const { win, btns } = setup();
    const btn = btns["history-btn"];
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS - 1);
    assert.ok(!btn.classList.contains("riled"), "not yet");
    win.clock.advance(1);
    assert.ok(btn.classList.contains("riled"), "riled one-shot");
  });

  it("a quick tap cancels: pointerup under 500ms never riles", () => {
    const { win, btns } = setup();
    const btn = btns["history-btn"];
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS - 10);
    btn.dispatch("pointerup");
    win.clock.advance(DOCK_HOLD_MS + 100);
    assert.ok(!btn.classList.contains("riled"), "quick tap stays quiet");
  });

  it("a drag beyond the slop cancels the hold", () => {
    const { win, btns } = setup();
    const btn = btns["mute-toggle"];
    press(btn, win);
    btn.dispatch("pointermove", { clientX: DOCK_HOLD_SLOP_PX + 1, clientY: 0 });
    win.clock.advance(DOCK_HOLD_MS + 100);
    assert.ok(!btn.classList.contains("riled"), "moved too far");
  });

  it("a wiggle within the slop still holds", () => {
    const { win, btns } = setup();
    const btn = btns["mute-toggle"];
    press(btn, win);
    btn.dispatch("pointermove", { clientX: DOCK_HOLD_SLOP_PX - 1, clientY: 2 });
    win.clock.advance(DOCK_HOLD_MS);
    assert.ok(btn.classList.contains("riled"), "small wiggle rides through");
  });

  it("animationend removes .riled; unrelated animations do not", () => {
    const { win, btns } = setup();
    const btn = btns["history-btn"];
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS);
    assert.ok(btn.classList.contains("riled"));
    btn.dispatch("animationend", { animationName: "ledger-page-flip" });
    assert.ok(btn.classList.contains("riled"), "idle loop ending is not the riled shot");
    btn.dispatch("animationend", { animationName: "riled-bookflip" });
    assert.ok(!btn.classList.contains("riled"), "the riled shot re-arms");
  });

  it("re-armed: a second hold fires again", () => {
    const { win, btns } = setup();
    const btn = btns["dock-home"];
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS);
    btn.dispatch("animationend", { animationName: "riled-rumble" });
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS);
    assert.ok(btn.classList.contains("riled"), "second hold works");
  });

  it("quick taps keep normal click behaviour (click still dispatches, no riled)", () => {
    const { win, btns } = setup();
    const btn = btns["mute-toggle"];
    let clicks = 0;
    btn.addEventListener("click", () => (clicks += 1));
    press(btn, win);
    win.clock.advance(DOCK_HOLD_MS - 20);
    btn.dispatch("pointerup");
    btn.click();
    assert.equal(clicks, 1, "click untouched by the hold wiring");
    assert.ok(!btn.classList.contains("riled"));
  });

  it("the graveyard is not holdable — only dock buttons", () => {
    const { win, document } = setup();
    const hero = document.querySelector(".hero");
    hero.dispatch("pointerdown", { clientX: 0, clientY: 0 });
    win.clock.advance(DOCK_HOLD_MS + 10);
    assert.ok(!hero.classList.contains("riled"));
  });
});

// --- markup + CSS ------------------------------------------------------------

describe("dock idle visuals (markup + CSS)", () => {
  it("the Ledger icon is an open book with a right-page flip clone", () => {
    const btn = html.match(/<button id="history-btn"[\s\S]*?<\/button>/);
    assert.ok(btn, "#history-btn exists");
    assert.match(btn[0], /class="ledger-flip"/, "flip overlay clone exists");
    const flip = btn[0].match(/class="ledger-flip"[^>]*>\s*<path d="([^"]+)"/);
    assert.ok(flip, "flip carries its own path");
    const d = flip[1];
    // "Exactly the same as the book page": a curved page, spined at the
    // centre — not a rectangle.
    assert.match(d, /^M12 5\.2c/, "page silhouette starts on the spine");
    assert.match(d, /c/, "curved page edge, not straight lines");
    assert.doesNotMatch(d, /h1[0-9]/, "no rectangle body");
    assert.match(btn[0], /M12 5\.2v14\.3/, "base book keeps its spine + page lines");
  });

  it("the page turns in 3D around the spine — constantly, not only idling", () => {
    assert.match(
      css,
      /#history-btn \.ledger-flip \{[^}]*animation: ledger-page-flip[^}]*infinite/,
      "turn runs from the base state, infinite",
    );
    assert.doesNotMatch(css, /\.idling \.ledger-flip/, "no longer keyed to .idling");
    assert.match(css, /@keyframes ledger-page-flip \{[\s\S]*?perspective\(90px\) rotateY\(-160deg\)/, "3D page turn");
    assert.match(css, /\.ledger-flip \{[^}]*transform-origin: 50% 50%/, "spined at the book centre");
  });

  it("the Sound icon ripples two staggered wave arcs (no pulse ring)", () => {
    const btn = html.match(/<button id="mute-toggle"[\s\S]*?<\/button>/);
    assert.ok(btn, "#mute-toggle exists");
    assert.match(btn[0], /class="wave wave-1"/, "first ripple arc");
    assert.match(btn[0], /class="wave wave-2"/, "second ripple arc");
    assert.doesNotMatch(btn[0], /<circle|<rect/, "no pulse ring shape");
    assert.match(btn[0], /class="slash"/, "mute slash state untouched");
    assert.match(
      css,
      /#mute-toggle \.wave-1 \{[^}]*animation: wave-ripple[^}]*infinite/,
      "ripple 1 runs constantly, infinite",
    );
    assert.match(
      css,
      /#mute-toggle \.wave-2 \{[^}]*animation: wave-ripple[^}]*?\.4s[^}]*infinite|#mute-toggle \.wave-2 \{[^}]*animation-delay: \.4s/,
      "ripple 2 staggered",
    );
    assert.doesNotMatch(css, /\.idling \.wave-[12]/, "ripples no longer keyed to .idling");
  });

  it("the Cabinet button jiggles constantly, not only idling", () => {
    assert.match(
      css,
      /#dock-home svg \{[^}]*animation: dock-jig[^}]*infinite/,
      "jiggle runs from the base state, infinite",
    );
    assert.doesNotMatch(css, /#dock-home\.idling svg/, "no longer keyed to .idling");
  });

  it("the Cabinet press-and-hold shot outranks the constant jiggle", () => {
    assert.match(
      css,
      /#dock-home\.riled > svg:not\(\.ledger-flip\) \{[^}]*animation: riled-rumble/,
      "id-specific .riled rule beats the base jiggle",
    );
  });

  it(".riled one-shots exist per dock button and are keyed off .riled", () => {
    assert.match(css, /\.dock-btn\.riled/, "riled styles exist");
    assert.match(css, /@keyframes riled-rumble/, "shared rumble shot");
    assert.match(css, /@keyframes riled-bookflip/, "book flip shot");
  });

  it("aria-pressed is not fought: the flip/ripple rules never touch it", () => {
    assert.doesNotMatch(css, /idling[^}]*aria-pressed/, "idle rules ignore aria-pressed");
    assert.match(css, /\.sound-toggle\[aria-pressed="true"\] \.waves \{/, "mute styling stays attribute-driven");
  });
});