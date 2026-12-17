// src/spider-ui.js
// Spider Solitaire page (DR-23): start screen, board, foundations, stock and
// the win flash. All Spider DOM work lives here — app.js only registers the
// view, its tile and the deep links (D6: app.js is crowded; heavy games keep
// their own module, following svd-clock/svd-bot).
//
// Interaction (D3): click-to-move. Tap a column to select its topmost
// same-suit run (blood outline), tap the destination column to drop. Cards
// are <button>s, so mouse, touch and keyboard share one code path.
//
// The UI renders through the injected i18n `t` and re-paints on language
// change; the engine (src/spider.js) owns every rule.

import {
  TIERS,
  createGame,
  pickRun,
  move,
  dealStock,
  dealsLeft,
  rankLabel,
  SUIT_GLYPHS,
} from "./spider.js";
import { winMoment } from "./fx.js";

export function createSpiderUi({ root, i18n = {}, play = () => {}, onWin = () => {}, win, rng } = {}) {
  const t = i18n.t ?? ((key) => key);
  const doc = root.ownerDocument ?? (typeof document !== "undefined" ? document : null);
  const offs = [];

  // ---- state ----
  let tier = 1; // tier picked on the start screen
  let state = null; // engine state once dealt
  let selected = null; // selected column index, or null
  let wonFlagged = false; // the win flash fires once per deal

  const el = (tag, className, id) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (id) node.id = id;
    return node;
  };

  // ---- start screen ----
  const startEl = el("div", "spi-start", "spi-start");
  const startTitle = el("h3", "spi-start-title");
  startTitle.textContent = t("spi.pick");
  const tierRow = el("div", "spi-tier-row");
  const tierBtns = TIERS.map((value) => {
    const btn = el("button", "spi-tier", `spi-tier-${value}`);
    btn.type = "button";
    btn.dataset.tier = String(value);
    const num = el("span", "spi-tier-no");
    num.textContent = String(value);
    btn.appendChild(num);
    const small = el("small", "spi-tier-label");
    small.textContent = value === 1 ? t("spi.tier.deck") : t("spi.tier.decks");
    btn.appendChild(small);
    btn.addEventListener("click", () => {
      tier = value;
      play("menu");
      renderStart();
    });
    tierRow.appendChild(btn);
    return btn;
  });
  const pipsEl = el("div", "spi-pips");
  const dealBtn = el("button", "spi-deal-btn", "spi-deal-btn");
  dealBtn.type = "button";
  dealBtn.textContent = t("spi.deal");
  dealBtn.addEventListener("click", () => {
    play("card");
    newDeal(tier);
  });
  const hintEl = el("p", "spi-hint");
  startEl.append(startTitle, tierRow, pipsEl, dealBtn, hintEl);

  // ---- game area ----
  const gameEl = el("div", "spi-game", "spi-game");
  gameEl.hidden = true;
  const topbar = el("div", "spi-topbar");
  const foundLabel = el("span", "spi-found-label");
  const foundRow = el("div", "spi-foundations");
  const foundSlots = [];
  for (let i = 0; i < 8; i++) {
    const slot = el("div", "spi-fslot", `spi-fslot-${i}`);
    slot.textContent = "✦";
    foundRow.appendChild(slot);
    foundSlots.push(slot);
  }
  const newBtn = el("button", "btn btn-secondary spi-new-btn", "spi-new-btn");
  newBtn.type = "button";
  newBtn.textContent = t("spi.newdeal");
  newBtn.addEventListener("click", () => {
    play("card");
    newDeal(state ? state.tier : tier); // D8: instant reset, no modal
  });
  topbar.append(foundLabel, foundRow, newBtn);

  const boardEl = el("div", "spi-board", "spi-board");
  const colEls = [];
  for (let c = 0; c < 10; c++) {
    const col = el("div", "spi-col");
    col.dataset.col = String(c);
    col.addEventListener("click", () => onColumnClick(c));
    boardEl.appendChild(col);
    colEls.push(col);
  }

  const stockRow = el("div", "spi-stock-row");
  const stockLabel = el("span", "spi-stock-label");
  const stockBtn = el("button", "spi-stock", "spi-stock");
  stockBtn.type = "button";
  stockBtn.addEventListener("click", () => {
    if (!state || state.status === "won") return;
    const next = dealStock(state);
    if (!next) return;
    state = next;
    selected = null;
    play("card");
    render();
  });
  stockRow.append(stockLabel, stockBtn);
  gameEl.append(topbar, boardEl, stockRow);

  // ---- win band ----
  const winEl = el("div", "spi-win", "spi-win");
  winEl.hidden = true;

  root.append(startEl, gameEl, winEl);

  // ---- behaviour ----

  function renderStart() {
    for (const [i, btn] of tierBtns.entries()) {
      btn.setAttribute("aria-pressed", String(TIERS[i] === tier));
      btn.classList.toggle("on", TIERS[i] === tier);
    }
    startTitle.textContent = t("spi.pick");
    tierBtns.forEach((btn, i) => {
      const small = btn.querySelector("small"); // HTMLCollection, not an array: no .find (T-122)
      if (small) small.textContent = TIERS[i] === 1 ? t("spi.tier.deck") : t("spi.tier.decks");
    });
    dealBtn.textContent = t("spi.deal");
    newBtn.textContent = t("spi.newdeal");
    hintEl.textContent = t(`spi.hint.${tier}`);
    // Pips: one glyph per 13-card set — spades ×8, spades/hearts ×4, all ×2.
    const pool = tier === 1 ? ["spades"] : tier === 2 ? ["spades", "hearts"] : ["spades", "hearts", "clubs", "diamonds"];
    const reps = 8 / pool.length;
    pipsEl.innerHTML = "";
    for (let set = 0; set < reps; set++) {
      for (const suit of pool) {
        const pip = el("span", `spi-pip spi-pip-${suit}`);
        pip.textContent = SUIT_GLYPHS[suit];
        pipsEl.appendChild(pip);
      }
    }
  }

  function newDeal(nextTier) {
    tier = TIERS.includes(nextTier) ? nextTier : tier;
    state = createGame(tier, rng);
    selected = null;
    wonFlagged = false;
    startEl.hidden = true;
    gameEl.hidden = false;
    winEl.hidden = true;
    render();
  }

  function onColumnClick(c) {
    if (!state || state.status === "won") return;
    if (selected === null) {
      selected = pickRun(state, c) ? c : null;
    } else if (selected === c) {
      selected = null; // tap the selection again: deselect
    } else {
      const next = move(state, selected, c);
      if (next) {
        state = next;
        selected = null;
        play("card");
      } else {
        // Illegal drop: re-select the tapped column when it offers a run,
        // otherwise clear the selection (board unchanged either way).
        selected = pickRun(state, c) ? c : null;
      }
    }
    render();
  }

  function render() {
    if (!state) return;
    // Foundations.
    foundLabel.textContent = t("spi.found", { n: state.foundations });
    foundSlots.forEach((slot, i) => {
      slot.classList.toggle("filled", i < state.foundations);
    });
    // Stock.
    const left = dealsLeft(state);
    stockLabel.textContent = t("spi.stock", { n: left });
    stockBtn.setAttribute("aria-label", t("spi.stock.aria"));
    stockBtn.disabled = left === 0;
    // Board (column containers stay put; only their cards repaint).
    const selPick = selected !== null ? pickRun(state, selected) : null;
    state.columns.forEach((col, c) => {
      const colEl = colEls[c];
      colEl.innerHTML = "";
      col.cards.forEach((card, i) => {
        const cardEl = el("button", "spi-card " + (card.faceUp ? "faceup" : "down"));
        cardEl.type = "button";
        cardEl.dataset.col = String(c);
        if (card.faceUp) {
          const corner = el("span", "corner");
          corner.textContent = rankLabel(card.rank);
          const suit = el("span", "suit");
          suit.textContent = SUIT_GLYPHS[card.suit];
          cardEl.append(corner, suit);
          cardEl.setAttribute(
            "aria-label",
            t("spi.card.aria", { rank: rankLabel(card.rank), suit: t(`spi.suit.${card.suit}`) }),
          );
        } else {
          const glyph = el("span", "glyph");
          glyph.textContent = "✦";
          cardEl.appendChild(glyph);
          cardEl.disabled = true;
        }
        if (selPick && selected === c && i >= selPick.from) cardEl.classList.add("sel");
        colEl.appendChild(cardEl);
      });
      colEl.classList.toggle("spi-col-empty", col.cards.length === 0);
    });
    // Win flash (once per deal).
    if (state.status === "won" && !wonFlagged) {
      wonFlagged = true;
      winEl.hidden = false;
      winEl.textContent = t("spi.win");
      play("win");
      winMoment(winEl, win);
      onWin();
    }
    if (state.status === "won") {
      winEl.hidden = false;
      winEl.textContent = t("spi.win");
    }
  }

  // Language switch repaints every label (start screen + game chrome).
  if (i18n.onLangChange) {
    offs.push(
      i18n.onLangChange(() => {
        renderStart();
        if (state) render();
        else startEl.hidden = false;
      }),
    );
  }

  renderStart();

  return {
    mount() {
      startEl.hidden = false;
      gameEl.hidden = true;
    },
    startScreen() {
      state = null;
      selected = null;
      wonFlagged = false;
      startEl.hidden = false;
      gameEl.hidden = true;
      winEl.hidden = true;
      renderStart();
    },
    newDeal,
    render,
    getState: () => state,
    destroy() {
      for (const off of offs) off();
    },
  };
}