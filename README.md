# BRUTEST — Zombie Arcade

BRUTEST is a tiny, zero-dependency browser arcade cabinet. It is a horror zombie
arcade: a blood-heavy dark theme with cabinet chrome, a marquee and pixel-art
logo, three playable games, zombie-themed sound effects, a local high-score
table, and match history. Everything runs client-side; scores and settings live
in your browser (localStorage only — no server, no account).

## Games

- **Tic-Tac-Toe** — two-player local 3×3 board with an optional bot that plays Easy, Medium, or Hard.
- **Connect Four** — two-player drop-disc board with win streaks and an optional
  bot that plays Easy, Medium, or Hard.
- **Othello (Reversi)** — two-player local 8×8 board with legal-move flanking,
  automatic pass, and an optional bot that plays Easy, Medium, or Hard.

Every game also has a **Demo** button: pick a tier for the X side and the O side
and watch two bots duel the round on its own. Demos are watch-only — they never
record scores, streaks, high scores, or match history.

## Run locally

```sh
npm install      # no dependencies — just metadata
npm test         # run the test suite (pure game logic, high-score, sound, palette)
npm run serve    # serve the app on http://localhost:4173
```

Open http://localhost:4173 in a browser. The cabinet is fully static; `public/`
holds the page shell, `src/` holds the game logic and the app entry point
(`/src/app.js`). The site needs both trees — `public/` alone cannot build the
running page.

## Hosting

The site is designed for static hosting with no server logic. A public
deployment and auto-deploy on push to `main` are planned but not yet live.

## Version

v1.0.0
