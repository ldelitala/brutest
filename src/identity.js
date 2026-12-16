// src/identity.js
// Player identity store: one persistent local name + avatar mark.
// Pure + Node-testable, mirrors sound.js: storage access is guarded so the
// module runs in Node tests and in blocked-storage browsers without crashing.
//
// Data contract (DR-9): { name, avatar, createdAt }, localStorage key
// "brutest-identity". name "" renders as "Player"; avatar ∈ the base three
// ("initials" | "bone" | "blood", procedural marks only — no emoji or AI
// imagery) or any zombie-pack slug (DR-22). Unknown ids fall back to
// "initials": the tolerant validation of today, wider set.

import { PACK_IDS } from "./icons-pack.js";

export const IDENTITY_KEY = "brutest-identity";
export const AVATARS = ["initials", "bone", "blood"];

// A valid avatar id: one of the base three or a pack slug. Unknown ids
// (removed icon, corrupt storage) render as initials — never crash.
export function isAvatar(value) {
  return AVATARS.includes(value) || PACK_IDS.has(value);
}

// Canonical default name stored when the player never set one (mirrors
// RIVAL_NAME in highscore.js): records keep "Player", display translates it
// via t("profile.default") (DR-17).
export const DEFAULT_PLAYER_NAME = "Player";

// Resolve a storage that silently no-ops when localStorage is unavailable
// (Node/tests or blocked browser storage). Returns null when unusable.
function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

// The empty identity: no name yet, "initials" avatar, no setup timestamp.
export function createIdentity() {
  return { name: "", avatar: "initials", createdAt: "" };
}

// Coerce any parsed value into a valid identity shape. Unknown avatars and
// non-string fields fall back to the empty identity so corrupt storage never
// crashes rendering.
export function sanitizeIdentity(value) {
  if (!value || typeof value !== "object") return createIdentity();
  const name = typeof value.name === "string" ? value.name : "";
  const avatar = isAvatar(value.avatar) ? value.avatar : "initials";
  const createdAt = typeof value.createdAt === "string" ? value.createdAt : "";
  return { name, avatar, createdAt };
}

export function serializeIdentity(identity) {
  return JSON.stringify(identity);
}

// Parse stored JSON into an identity. Invalid JSON or a non-object falls back
// to the empty identity (never throws).
export function parseIdentity(json) {
  if (!json) return createIdentity();
  try {
    return sanitizeIdentity(JSON.parse(json));
  } catch {
    return createIdentity();
  }
}

export function readIdentity(storage = defaultStorage()) {
  if (!storage) return createIdentity();
  try {
    return parseIdentity(storage.getItem(IDENTITY_KEY));
  } catch {
    return createIdentity();
  }
}

// Persist an identity. Returns the identity; when storage is unavailable the
// write is a silent no-op (caller keeps the in-memory value for the session).
export function writeIdentity(identity, storage = defaultStorage()) {
  if (!storage) return identity;
  try {
    storage.setItem(IDENTITY_KEY, serializeIdentity(identity));
  } catch {
    // persist failed; the in-memory identity still applies for the session
  }
  return identity;
}

// Human-facing label: the stored name, or the default "Player" when unset.
export function displayName(identity) {
  const name = identity?.name?.trim() ?? "";
  return name || DEFAULT_PLAYER_NAME;
}

// Initials for the "initials" avatar mark: first letters of the first two
// words, uppercased. Empty name yields "?" so an unset player still gets a
// readable procedural mark.
export function initialsOf(identity) {
  const name = identity?.name?.trim() ?? "";
  if (!name) return "?";
  const words = name.split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}
