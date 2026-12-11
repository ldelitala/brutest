# BRUTEST — Zombie Arcade

BRUTEST is a tiny, zero-dependency browser arcade cabinet. It is a horror zombie
arcade: a blood-heavy dark theme with cabinet chrome, a marquee and pixel-art
logo, three playable games, zombie-themed sound effects, a local high-score
table, and match history. Everything runs client-side; scores and settings live
in your browser (localStorage only — no server, no account).

## Play it

Live site: **<https://brutest.delit.cc>** — works on any device, no install.

## Games

- **Tic-Tac-Toe** — two-player local 3×3 board.
- **Connect Four** — two-player drop-disc board with win streaks and an optional
  easy "Play vs Bot" AI.
- **Othello (Reversi)** — two-player local 8×8 board with legal-move flanking and
  automatic pass.

## Run locally

```sh
npm install      # no dependencies — just metadata
npm test         # run the test suite (pure game logic, high-score, sound, palette)
npm run serve    # serve the app on http://localhost:4173
```

Open http://localhost:4173 in a browser. The cabinet is fully static; `public/`
holds the site, `src/` holds the game logic.

## How it's hosted

The live site is built from this repo's `public/` tree and deployed statically
(Cloudflare Pages). Pushing to `main` triggers an automatic rebuild, so the live
site stays in sync with the source.

## Version

v0.4.0 — see the git history for what shipped in each release.
