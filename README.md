# BRUTEST — Zombie Arcade Cabinet

**BRUTEST** ("brutto test") is a tiny, zero-dependency browser arcade built as
the baseline **Test Product** for **Norte**. A loud modern horror zombie cabinet:
blood-heavy pixel-art palette, cabinet chrome, a marquee and a CSS zombie logo.

## Run & Test

```sh
npm test        # runs node --test (pure game logic, sound, high-score tests)
npm run serve   # serves the app on http://localhost:4173
```

## The Cabinet (v1.0.0)

- **Identity:** BRUTEST name + CSS pixel-art zombie logo (zero-dep, no image assets).
- **Theme:** toxic green + blood red on near-black, neon glow, cabinet chrome, scanline hint.
- **Sounds:** zombie-themed Web Audio (move / win / draw / menu) + persistent mute.
- **Home hub:** marquee + logo, 3 game tiles (Tic-Tac-Toe, Connect Four, Othello)
  + one "more coming" slot, local-session high-score table, History + mute.
- **Navigation:** hub + pages — Home, one page per game, History. Adding a game
  is one tile + one page, no shell rework.

## Games

- **Tic-Tac-Toe:** two-player local 3×3 board (`X` / `O`), win line highlighting,
  draw detection, New Round, Reset Scores, and an Easy vs-Bot mode.
- **Connect Four:** two-player local 7×6 drop board, win-streak badge, New Round,
  Reset Scores, and an Easy vs-Bot mode.
- **Othello (Reversi):** two-player local 8×8 board starting with four center discs.
  Legal moves flank opponent discs in all 8 directions; captured discs flip. A player
  with no legal move is skipped automatically. The round ends when neither side can
  move; most discs wins, equal counts are a draw. Includes New Round and Reset Scores.

## Non-goals (this release)

No new game content, no daily challenge, no backend, no persistent identity — those
are later ideas. High scores are local to the current browser session only.
