// Contract: shared i18n API for DR-17 (S-1 produces, S-2 consumes).
// Declarations only — no runtime code. Plain-JS modules; this file is the
// agreed shape for src/i18n.js and the key convention for the dictionaries.

export type Language = "it" | "en";

/**
 * Active language. Storage: localStorage["brutest-lang"] = "it" | "en".
 * First visit (no stored value): navigator.language starts with "it" (case-
 * insensitive, any region) -> "it"; anything else -> "en".
 */
export declare function getLang(): Language;

/** Set, persist and notify. Triggers onLangChange listeners; no reload.
 * Blocked storage: the choice still applies for the session via an in-memory
 * fallback until a later persist succeeds. */
export declare function setLang(lang: Language): void;

/**
 * Translate. Lookup order: active language -> EN fallback -> key itself.
 * `vars` interpolate "{name}" placeholders, incl. numbers:
 *   t("hs.msg", { n: 3 })  // EN: "{n} skulli collected", IT: "..."
 */
export declare function t(key: string, vars?: Record<string, string | number>): string;

/** Subscribe to language changes (chrome repaint). Returns unsubscribe fn. */
export declare function onLangChange(fn: (lang: Language) => void): () => void;

/**
 * Dictionaries. Key convention: dot-namespaced, lowercase, per surface.
 *   "ticker.line1" | "hub.section.daily" | "status.turn" | "status.win"
 *   "ach.<slug>.name" | "ach.<slug>.desc" | "daily.label.<game>"
 *   "taunt.<tier>.<n>" | "hs.msg" | "season.msg" | "dialog.<slug>.<field>"
 *   S-2 additions: "ach.aria.<state>" | "season.line" | "season.none"
 *   | "mode.hvh" | "lbl.rival" | "doc.title".
 * Both dictionaries MUST share the identical key set (parity test).
 * Module-level data stores keys; render-time code resolves via t().
 */
export declare const STRINGS: {
  en: Record<string, string>;
  it: Record<string, string>;
};

/* --- Contract fixtures --- */

/** Representative keys both slices use, for parity/lookup fixtures. */
export const FIXTURE_KEYS: { key: string; en: string; it: string }[] = [
  { key: "ticker.line1", en: "INSERT COIN", it: "INSERISCI MONETA" },
  { key: "status.turn", en: "{side}'s turn", it: "Tocca a {side}" },
  { key: "status.win", en: "{side} wins the round!", it: "{side} vince il round!" },
  { key: "hs.msg", en: "{n} skulli collected", it: "{n} cranî raccolti" },
];

/** Detection fixture matrix. */
export const DETECTION_CASES: { nav: string | undefined; expected: Language }[] = [
  { nav: "it", expected: "it" },
  { nav: "it-IT", expected: "it" },
  { nav: "it-CH", expected: "it" },
  { nav: "en", expected: "en" },
  { nav: "en-US", expected: "en" },
  { nav: "de", expected: "en" },
  { nav: "fr-FR", expected: "en" },
  { nav: "", expected: "en" },
  { nav: undefined, expected: "en" },
];