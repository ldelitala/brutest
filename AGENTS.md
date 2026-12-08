# AGENTS.md — Mini Arcade

Guidelines for coding agents working in this repository:

- **Zero runtime dependencies:** use standard ES modules (`"type": "module"`), plain HTML/CSS/JS, and Node's built-in `node:test` + `node:assert/strict` + `node:http`.
- **Keep logic testable:** put pure game state and rules in `src/<game>.js` so `tests/<game>.test.js` runs directly in Node without a browser.
- **Always verify:** run `npm test` after every change and report exact pass counts.
- **Visual screenshots:** for UI changes, save PNG/JPG screenshots under `screenshots/` (for example `screenshots/before.png`, `screenshots/after.png`) and attach them on `norte_finish_ticket`.
- **Do not edit `.agents/norte/`** and **never `git push`**.
