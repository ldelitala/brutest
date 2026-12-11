# AGENTS.md — Mini Arcade

Guidelines for coding agents working in this repository:

- **Zero runtime dependencies:** use standard ES modules (`"type": "module"`), plain HTML/CSS/JS, and Node's built-in `node:test` + `node:assert/strict` + `node:http`.
- **Keep logic testable:** put pure game state and rules in `src/<game>.js` so `tests/<game>.test.js` runs directly in Node without a browser.
- **Always verify:** run `npm test` after every change and report exact pass counts.
- **Do not edit `.agents/norte/`** and **never `git push`**.
