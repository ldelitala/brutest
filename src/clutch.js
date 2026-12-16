// src/clutch.js
// DR-20 S-4 — the zombie clutch: a little guard holds each saved round.
//
// Prototype-first and class-gated: the whole delight lives behind `.clutch`
// on #saved-games. Drop the class and the guards hide (CSS) while Discard
// falls back to its plain behaviour — one class, no rollback surgery.
//
// - Guard tap: the `.clutch-zed` at the head of a row runs the exact same
//   handler as the row's Continue button (discovered per row; new rows get
//   the wiring for free).
// - Discard: the app asks `tugRow(row)`; under `.clutch` the guard tugs the
//   row back (`.tug`, one 2.6s there-and-back cycle run twice) and the round
//   persists. Without the class the discard falls through to a plain clear.
// - Reduced motion: the tug (and with it the swing) is skipped; the discard
//   is still consumed and the round still stays.
//
// Zero deps; rows are discovered by class, nothing hand-listed.

export function initClutch(savedGamesEl, { reducedMotion = () => false } = {}) {
  if (!savedGamesEl) return { tugRow: () => false };

  // Guard tap == the row's own Continue button, per row.
  for (const row of savedGamesEl.querySelectorAll(".saved-row")) {
    const guard = row.querySelector(".clutch-zed");
    const continueBtn = row.querySelector(".saved-actions .btn-primary");
    if (guard && continueBtn) {
      guard.addEventListener("click", () => continueBtn.click());
    }
  }

  // The tug cycle: add `.tug` (re-armed via a reflow), drop it when the
  // animation completes. The head-pinning and body pendulum ride purely on
  // CSS, phase-locked to the same 2.6s alternate cycle.
  function tugRow(row) {
    if (!row || !row.classList.contains("saved-row")) return false;
    if (!savedGamesEl.classList.contains("clutch")) return false;
    if (!reducedMotion()) {
      const drop = () => {
        row.removeEventListener("animationend", drop);
        row.classList.remove("tug");
      };
      row.addEventListener("animationend", drop);
      row.classList.remove("tug");
      void row.offsetWidth; // reflow: restart the cycle when re-armed
      row.classList.add("tug");
    }
    return true;
  }

  return { tugRow };
}