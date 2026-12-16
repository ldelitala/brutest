import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createIdentity,
  sanitizeIdentity,
  serializeIdentity,
  parseIdentity,
  readIdentity,
  writeIdentity,
  displayName,
  initialsOf,
  IDENTITY_KEY,
  AVATARS,
  isAvatar,
} from "../src/identity.js";

// A minimal in-memory storage that mimics localStorage's get/set API.
function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

// A storage whose get/set throw, like blocked browser storage.
function throwingStorage() {
  return {
    getItem: () => { throw new Error("storage blocked"); },
    setItem: () => { throw new Error("storage blocked"); },
    removeItem: () => { throw new Error("storage blocked"); },
  };
}

describe("BRUTEST player identity (DR-9 S-1)", () => {
  it("starts as an empty identity with the initials avatar", () => {
    assert.deepEqual(createIdentity(), {
      name: "",
      avatar: "initials",
      createdAt: "",
    });
  });

  it("serialize/parse round-trips a set name and avatar", () => {
    const identity = { name: "Deli", avatar: "bone", createdAt: "2026-12-12T00:00:00.000Z" };
    const parsed = parseIdentity(serializeIdentity(identity));
    assert.deepEqual(parsed, identity);
  });

  it("parse of corrupt JSON falls back to the empty identity", () => {
    assert.deepEqual(parseIdentity("not json"), createIdentity());
    assert.deepEqual(parseIdentity("{}"), createIdentity());
    assert.deepEqual(parseIdentity(null), createIdentity());
  });

  it("sanitize coerces unknown avatars and non-string fields back to defaults", () => {
    const parsed = sanitizeIdentity({ name: 12, avatar: "emoji", createdAt: 0 });
    assert.deepEqual(parsed, createIdentity());
    assert.deepEqual(sanitizeIdentity(null), createIdentity());
  });

  it("readIdentity no-ops to the empty identity without storage", () => {
    assert.deepEqual(readIdentity(null), createIdentity());
    assert.doesNotThrow(() => readIdentity(null));
  });

  it("readIdentity no-ops to the empty identity when storage reads fail", () => {
    assert.deepEqual(readIdentity(throwingStorage()), createIdentity());
    assert.doesNotThrow(() => readIdentity(throwingStorage()));
  });

  it("writeIdentity persists under the brutest-identity key", () => {
    const storage = fakeStorage();
    const identity = { name: "Deli", avatar: "blood", createdAt: "2026-12-12T00:00:00.000Z" };
    writeIdentity(identity, storage);
    assert.equal(storage.getItem(IDENTITY_KEY), serializeIdentity(identity));
    assert.deepEqual(readIdentity(storage), identity);
    assert.equal(IDENTITY_KEY, "brutest-identity");
  });

  it("writeIdentity is a silent no-op without storage and still returns the identity", () => {
    const identity = { name: "Deli", avatar: "initials", createdAt: "" };
    assert.deepEqual(writeIdentity(identity, null), identity);
    assert.doesNotThrow(() => writeIdentity(identity, null));
  });

  it("writeIdentity survives a throwing storage (session value still applies)", () => {
    const identity = { name: "Deli", avatar: "bone", createdAt: "" };
    assert.deepEqual(writeIdentity(identity, throwingStorage()), identity);
    assert.doesNotThrow(() => writeIdentity(identity, throwingStorage()));
  });

  it("displayName falls back to Player for an unset name", () => {
    assert.equal(displayName(createIdentity()), "Player");
    assert.equal(displayName({ name: "  " }), "Player");
    assert.equal(displayName({ name: "Deli" }), "Deli");
  });

  it("initialsOf builds a procedural initials mark, or ? when unset", () => {
    assert.equal(initialsOf(createIdentity()), "?");
    assert.equal(initialsOf({ name: "Deli" }), "D");
    assert.equal(initialsOf({ name: "Deli Norte" }), "DN");
    assert.equal(initialsOf({ name: "ana maria lopez" }), "AM");
  });

  it("exposes only the allowed procedural avatar kinds", () => {
    assert.deepEqual(AVATARS, ["initials", "bone", "blood"]);
  });
});

describe("DR-22 zombie pack avatar acceptance", () => {
  it("isAvatar accepts the base three and any pack slug", () => {
    assert.ok(isAvatar("initials") && isAvatar("bone") && isAvatar("blood"));
    assert.ok(isAvatar("brain"), "a real pack slug is accepted");
    assert.ok(isAvatar("shambling-zombie"));
    assert.ok(!isAvatar("ghost-icon"), "unknown ids are rejected");
    assert.ok(!isAvatar("") && !isAvatar(null) && !isAvatar(42));
  });

  it("sanitizeIdentity keeps a pack id", () => {
    const kept = sanitizeIdentity({ name: "Deli", avatar: "brain", createdAt: "" });
    assert.equal(kept.avatar, "brain");
  });

  it("an unknown or removed pack id falls back to initials", () => {
    const kept = sanitizeIdentity({ name: "Deli", avatar: "ghost-icon", createdAt: "" });
    assert.equal(kept.avatar, "initials");
    assert.equal(kept.name, "Deli", "the rest of the identity survives");
  });

  it("a pack id round-trips through storage", () => {
    const storage = fakeStorage();
    writeIdentity({ name: "Deli", avatar: "gas-mask", createdAt: "" }, storage);
    const back = readIdentity(storage);
    assert.equal(back.avatar, "gas-mask");
  });
});
