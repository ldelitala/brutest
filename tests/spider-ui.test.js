// DR-23 — Spider page at the UI/markup level: start screen, click-to-move
// board, stock, foundations, win flash and New Deal via tests/dom-stub.js,
// plus hub tile, deep links and dictionary coverage. Rules live in
// tests/spider.test.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { makeDocument, makeWindow } from "./dom-stub.js";
import { createSpiderUi } from "../src/spider-ui.js";
import { createGame, canDrop, dealsLeft } from "../src/spider.js";
import { viewFromHash } from "../src/nav.js";
import { STRINGS, setLang, t } from "../src/i18n.js";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const css = readFileSync(join(here, "..", "public", "styles.css"), "utf8");

// Deterministic seeded rng (mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Boot the Spider page against a bare section: start screen + game area.
function boot({ seed = 1234 } = {}) {
  const document = makeDocument('<div id="wrap"><section id="game-spi" hidden></section></div>');
  const window = makeWindow({ document });
  globalThis.window = window; // fx.js winMoment rides the injected window
  const root = document.getElementById("game-spi");
  const plays = [];
  let wins = 0;
  const ui = createSpiderUi({
    root,
    i18n: { t },
    play: (cue) => plays.push(cue),
    onWin: () => {
      wins += 1;
    },
    win: window,
    rng: seeded(seed),
  });
  ui.mount();
  const $ = (sel) => root.querySelector(sel);
  const $$ = (sel) => root.querySelectorAll(sel);
  return { ui, root, $, $$, plays, getWins: () => wins, document };
}

const colOf = ($$, i) => $$(".spi-col")[i];
const cardsOf = ($$, i) => colOf($$, i).querySelectorAll(".spi-card");

describe("Spider start screen (test-plan 10)", () => {
  it("mounts with three tier buttons and a DEAL button, board empty until DEAL", () => {
    const { $, $$ } = boot();
    const tiers = $$(".spi-tier");
    assert.equal(tiers.length, 3, "three tier buttons");
    assert.deepEqual(tiers.map((b) => b.dataset.tier), ["1", "2", "4"], "tiers are 1/2/4 decks");
    assert.ok($("#spi-deal-btn"), "DEAL button exists");
    assert.equal($(".spi-game").hidden, true, "the game area is hidden until the deal");
  });

  it("DEAL lays out ten columns with the classic 6/6/6/6/5×6 counts", () => {
    const { $, $$, ui } = boot();
    $("#spi-deal-btn").click();
    const cols = $$(".spi-col");
    assert.equal(cols.length, 10, "ten columns");
    cols.forEach((col, i) => {
      assert.equal(col.querySelectorAll(".spi-card").length, i < 4 ? 6 : 5, `column ${i} count`);
    });
    const faceUps = cols.map((col) => {
      const cards = col.querySelectorAll(".spi-card");
      return cards[cards.length - 1].classList.contains("faceup");
    });
    assert.ok(faceUps.every(Boolean), "every top card renders face-up");
    assert.equal(dealsLeft(ui.getState()), 5, "five stock deals");
  });

  it("the tier picker toggles aria-pressed", () => {
    const { $$ } = boot();
    const tiers = $$(".spi-tier");
    assert.equal(tiers[0].getAttribute("aria-pressed"), "true", "1 deck preselected");
    tiers[2].click();
    assert.equal(tiers[2].getAttribute("aria-pressed"), "true", "4 decks selected");
    assert.equal(tiers[0].getAttribute("aria-pressed"), "false");
  });
});

describe("Spider click-to-move (test-plan 11)", () => {
  it("tap selects (blood outline), tap-legal drops, tap-illegal deselects", () => {
    const b = boot();
    b.$("#spi-deal-btn").click();
    const state = b.ui.getState();
    // Known layout: col0 [buried 5, Q, J spades], col3 empty, col1 top K♥.
    state.columns.forEach((col) => (col.cards = []));
    state.columns[0].cards = [
      { suit: "hearts", rank: 5, faceUp: false },
      { suit: "spades", rank: 12, faceUp: true },
      { suit: "spades", rank: 11, faceUp: true },
    ];
    state.columns[1].cards = [{ suit: "hearts", rank: 13, faceUp: true }];
    state.columns[3].cards = [];
    b.ui.render();

    // Select col0: its Q-J run outlines.
    b.$$(".spi-col")[0].click();
    const sel0 = b.$$(".spi-col")[0].querySelectorAll(".spi-card.sel");
    assert.equal(sel0.length, 2, "the Q-J run outlines as one selection");

    // Legal drop on the empty column.
    b.$$(".spi-col")[3].click();
    assert.equal(colOf(b.$$, 3).querySelectorAll(".spi-card").length, 2, "the run carries onto the empty column");
    assert.equal(colOf(b.$$, 0).querySelectorAll(".spi-card").length, 1, "the source keeps the buried card");
    assert.equal(colOf(b.$$, 0).querySelectorAll(".spi-card")[0].classList.contains("faceup"), true, "revealed card flips");
    assert.equal(b.$$(".spi-col")[0].querySelectorAll(".spi-card.sel").length, 0, "selection clears after the move");

    // Illegal drop: the K on col1 needs a base of Q — select col1, tap col0.
    b.$$(".spi-col")[1].click(); // select the K
    assert.equal(colOf(b.$$, 1).querySelectorAll(".spi-card.sel").length, 1, "K selects");
    b.$$(".spi-col")[0].click(); // top is the flipped 5 — no legal drop
    assert.equal(colOf(b.$$, 1).querySelectorAll(".spi-card").length, 1, "board unchanged on the illegal drop");
  });
});

describe("Spider stock (test-plan 12)", () => {
  it("renders the deals left, deals ten per press, disables when dry", () => {
    const { $, $$, ui } = boot();
    $("#spi-deal-btn").click();
    const stock = $("#spi-stock");
    assert.match($(".spi-stock-label").textContent, /×5/, "five deals shown");
    assert.equal(stock.disabled, false);
    for (let n = 4; n >= 0; n--) {
      stock.click();
      assert.match($(".spi-stock-label").textContent, new RegExp(`×${n}`), `label counts down to ${n}`);
    }
    assert.equal(stock.disabled, true, "disabled after the fifth deal");
    stock.click();
    assert.equal(ui.getState().stock.length, 0, "a sixth press no-ops");
    $$(".spi-col").forEach((col, i) => {
      assert.equal(col.querySelectorAll(".spi-card").length, (i < 4 ? 6 : 5) + 5, `column ${i} grew by five`);
    });
  });
});

describe("Spider foundations + win (test-plans 13–14)", () => {
  it("two completed runs light two foundation slots", () => {
    const { $, ui } = boot();
    $("#spi-deal-btn").click();
    ui.getState().foundations = 2;
    ui.render();
    const filled = $("#spi-game").querySelectorAll(".spi-fslot.filled");
    assert.equal(filled.length, 2, "two slots lit");
    assert.match($(".spi-found-label").textContent, /2\/8/, "the counter reads 2/8");
  });

  it("eight runs show the win flash and ring the win cue once", () => {
    const { $, ui, plays, getWins } = boot();
    $("#spi-deal-btn").click();
    const state = ui.getState();
    state.foundations = 8;
    state.status = "won";
    ui.render();
    ui.render(); // a second render must not double-fire
    const winEl = $("#spi-win");
    assert.equal(winEl.hidden, false, "the win band is visible");
    assert.equal(plays.filter((c) => c === "win").length, 1, "play(\"win\") fires once");
    assert.equal(getWins(), 1, "onWin fires once");
  });
});

describe("Spider New Deal (test-plan 15)", () => {
  it("re-deals the same tier instantly: fresh layout, empty foundations", () => {
    const { $, $$, ui } = boot();
    $("#spi-deal-btn").click();
    const tierBtns = $$(".spi-tier");
    tierBtns[1].click(); // 2 decks
    $("#spi-deal-btn").click();
    ui.getState().foundations = 3;
    ui.render();
    $("#spi-new-btn").click();
    const state = ui.getState();
    assert.equal(state.tier, 2, "same tier re-dealt");
    assert.equal(state.foundations, 0, "foundations reset");
    assert.equal(dealsLeft(state), 5, "stock back to five deals");
    $$(".spi-col").forEach((col, i) => {
      assert.equal(col.querySelectorAll(".spi-card").length, i < 4 ? 6 : 5, `column ${i} fresh`);
    });
    assert.equal($("#spi-game").querySelectorAll(".spi-fslot.filled").length, 0, "slots dark again");
  });
});

describe("Spider registration (test-plans 16–18)", () => {
  it("deep links #spider/#sol/#solitario/#spid open the spi view", () => {
    const views = [{ id: "home" }, { id: "spi" }];
    for (const hash of ["#spider", "#sol", "#solitario", "#spid", "#spi"]) {
      assert.equal(viewFromHash(hash, views), "spi", `${hash} resolves`);
    }
  });

  it("the hub carries tile 07 and the count says seven games", () => {
    assert.match(html, /id="tile-spi"/, "hub tile exists");
    assert.match(html, /<span class="no" aria-hidden="true">07<\/span>/, "the tile is numbered 07");
    assert.match(html, /hub\.pick\.count">7 games</, "the hub counts seven games");
    assert.match(html, /<section id="game-spi"/, "the game page exists");
  });

  it("the app registers the spi view, its tile and the UI module", () => {
    const appSource = readFileSync(join(here, "..", "src", "app.js"), "utf8");
    assert.match(appSource, /\{ id: "spi", type: "game" \}/, "spi view registered");
    assert.match(appSource, /spi: gameSpi/, "spi view maps to the game page");
    assert.match(appSource, /tileSpi\.addEventListener\("click"/, "tile opens the game");
    assert.match(appSource, /createSpiderUi/, "the UI module is wired");
    assert.doesNotMatch(appSource, /pickRun|dealStock\(/, "no Spider rules leak into app.js");
  });

  it("every spi data-i18n key exists in IT and EN, and resolves", () => {
    const keys = new Set();
    for (const m of html.matchAll(/"((?:spi|game\.spi|page\.aria\.spi|hub\.tile\.spi|hub\.tiles\.aria\.spi)[\w.]*)"/g)) keys.add(m[1]);
    for (const key of ["game.spi", "page.aria.spi", "hub.tile.spi.title", "hub.tile.spi.sub", "hub.tiles.aria.spi"]) {
      assert.ok(keys.has(key), `index.html mentions ${key}`);
    }
    // Runtime-built labels live in the UI module; the dictionary still carries them.
    const appUi = readFileSync(join(here, "..", "src", "spider-ui.js"), "utf8");
    for (const key of ["spi.pick", "spi.deal", "spi.newdeal", "spi.win", "spi.found", "spi.stock", "spi.stock.aria", "spi.card.aria", "spi.tier.deck", "spi.tier.decks", "spi.hint.", "spi.suit."]) {
      assert.ok(appUi.includes(`"${key}`) || appUi.includes(key), `the UI reads ${key}`);
      const variants =
        key === "spi.hint."
          ? ["spi.hint.1", "spi.hint.2", "spi.hint.4"]
          : key === "spi.suit."
            ? ["spi.suit.spades", "spi.suit.hearts", "spi.suit.clubs", "spi.suit.diamonds"]
            : [key];
      for (const v of variants) {
        assert.ok(v in STRINGS.en, `EN has ${v}`);
        assert.ok(v in STRINGS.it, `IT has ${v}`);
        assert.notEqual(STRINGS.en[v], v, `${v} resolves in EN`);
        assert.notEqual(STRINGS.it[v], v, `${v} resolves in IT`);
      }
    }
  });

  it("a sample string renders in both languages", () => {
    setLang("en");
    assert.equal(t("spi.deal"), "Deal");
    setLang("it");
    assert.equal(t("spi.deal"), "Distribuisci");
    assert.equal(t("spi.stock", { n: 4 }), "Riserva ×4");
    setLang("en");
  });

  it("the board look follows the mockup: bone faces, blood selection, rot backs", () => {
    assert.match(css, /\.spi-card \{/, "card block exists");
    assert.match(css, /\.spi-card\.sel \{[^}]*var\(--blood\)/, "selection is blood");
    assert.match(css, /\.spi-card\.down \{[^}]*var\(--rot\)/, "backs are rot-green");
    assert.match(css, /\.spi-board \{[^}]*repeat\(10,/, "the board is ten columns");
    assert.match(css, /\.spi-fslot\.filled/, "filled foundations are styled");
  });
});

// T-125: full card faces — card-shaped cards with centred pips, overlap
// offsets that reveal most of each face-up card at any viewport.
describe("Spider full card faces (T-125)", () => {
  function laid() {
    const b = boot();
    b.$("#spi-deal-btn").click();
    const state = b.ui.getState();
    state.columns.forEach((col) => (col.cards = []));
    state.columns[0].cards = [
      { suit: "hearts", rank: 2, faceUp: false },
      { suit: "spades", rank: 9, faceUp: true },
      { suit: "spades", rank: 8, faceUp: true },
    ];
    state.columns[1].cards = [{ suit: "hearts", rank: 13, faceUp: true }];
    b.ui.render();
    return b;
  }

  it("a face-up card renders rank corner, suit and a centred pip", () => {
    const b = laid();
    const card = cardsOf(b.$$, 1)[0]; // K♥
    assert.equal(card.querySelector(".corner").textContent, "K", "rank in the corner");
    assert.equal(card.querySelector(".suit").textContent, "♥", "suit beside the rank");
    const pip = card.querySelector(".pip");
    assert.ok(pip, "a centred pip exists");
    assert.equal(pip.textContent, "♥", "the pip carries the suit glyph");
    assert.match(css, /\.spi-card \.pip \{[^}]*place-items:\s*center/, "the pip is centred on the card");
  });

  it("cards are card-shaped and the overlap reveals most of each face-up card", () => {
    assert.match(css, /\.spi-card \{[^}]*aspect-ratio: 5 \/ 7/, "cards keep a playing-card 5:7 shape");
    // Percentage margins resolve against the column (= card) width; card
    // height is 1.4x that. Visible fraction = (1.4 - |overlap|) / 1.4.
    const overlapPct = (rule) => {
      const m = css.match(new RegExp(rule + " \\{[^}]*margin-top: -([\\d.]+)%"));
      assert.ok(m, `${rule} uses a percentage overlap`);
      return Number(m[1]) / 100;
    };
    const faceUpVisible = (1.4 - overlapPct("\\.spi-card\\.faceup \\+ \\.spi-card\\.faceup")) / 1.4;
    assert.ok(faceUpVisible >= 0.5, `face-up cards show at least half their face (got ${faceUpVisible.toFixed(2)})`);
    const downVisible = (1.4 - overlapPct("\\.spi-card \\+ \\.spi-card")) / 1.4;
    assert.ok(downVisible >= 0.2, `face-down stacks keep a readable sliver (got ${downVisible.toFixed(2)})`);
    assert.ok(downVisible < faceUpVisible, "face-down cards hide more than face-up ones");
  });
});

// T-124: split runs from the board, red suits, face-down taps reach the column.
describe("Spider split runs on the board (T-124)", () => {
  function laid() {
    const b = boot();
    b.$("#spi-deal-btn").click();
    const state = b.ui.getState();
    state.columns.forEach((col) => (col.cards = []));
    state.columns[0].cards = [
      { suit: "hearts", rank: 2, faceUp: false },
      { suit: "spades", rank: 9, faceUp: true },
      { suit: "spades", rank: 8, faceUp: true },
      { suit: "spades", rank: 7, faceUp: true },
    ];
    state.columns[1].cards = [
      { suit: "spades", rank: 4, faceUp: false },
      { suit: "hearts", rank: 8, faceUp: true },
    ];
    b.ui.render();
    return b;
  }
  const ranks = (b, c) => b.ui.getState().columns[c].cards.map((card) => card.rank);

  it("a whole run tapped onto a card drops the part that fits", () => {
    const b = laid();
    b.$$(".spi-col")[0].click(); // select 9-8-7
    b.$$(".spi-col")[1].click(); // the 8♥ takes the 7
    assert.deepEqual(ranks(b, 1), [4, 8, 7], "the 7 split off onto the 8");
    assert.deepEqual(ranks(b, 0), [2, 9, 8], "9-8 stay");
    assert.equal(b.plays.at(-1), "card", "the move plays the card cue");
  });

  it("tapping a card inside a run selects from that card down", () => {
    const b = laid();
    cardsOf(b.$$, 0)[2].click(); // the 8♠
    const sel = cardsOf(b.$$, 0).map((el) => el.classList.contains("sel"));
    assert.deepEqual(sel, [false, false, true, true], "8-7 outlined, the 9 not");
    b.$$(".spi-col")[5].click(); // empty column
    assert.deepEqual(ranks(b, 5), [8, 7], "8-7 carried to the empty column");
    assert.deepEqual(ranks(b, 0), [2, 9]);
  });

  it("tapping a face-down card of the target column still drops there", () => {
    const b = laid();
    b.$$(".spi-col")[0].click();
    const down = cardsOf(b.$$, 1)[0];
    assert.notEqual(down.disabled, true, "face-down cards are not disabled buttons (clicks must reach the column)");
    assert.equal(down.getAttribute("aria-disabled"), "true", "still inert for assistive tech");
    down.click();
    assert.deepEqual(ranks(b, 1), [4, 8, 7], "the drop landed");
  });

  it("hearts and diamonds cards carry a red-suit class, styled blood red", () => {
    const b = laid();
    assert.ok(cardsOf(b.$$, 1)[1].classList.contains("spi-suit-hearts"), "hearts class on the card");
    assert.ok(cardsOf(b.$$, 0)[1].classList.contains("spi-suit-spades"), "spades class on the card");
    assert.match(css, /\.spi-card\.spi-suit-hearts[^{]*\{[^}]*var\(--blood\)/, "red suits are blood red");
  });
});