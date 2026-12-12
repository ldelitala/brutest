// Contract: identity store (DR-9). Inert schema — types only, no runtime code.
// localStorage key: "brutest-identity" (JSON-serialized).
// Shared by S-1 (writes), S-2 (reads name for ranking), S-3 (reads name for attribution).

/**
 * @typedef {Object} IdentityStore
 * @property {string} name      - Display name. "" means unset → UI shows "Player".
 * @property {string} avatar    - Avatar mark id: "initials" | "bone" | "blood".
 * @property {string} createdAt - ISO timestamp of setup.
 */
