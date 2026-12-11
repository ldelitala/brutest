# BRUTEST — Zombie Arcade

A tiny, zero-dependency browser arcade cabinet built as the baseline **Test Product** for **Norte**. Horror zombie shell: BRUTEST name, marquee + pixel-art logo, blood-heavy theme, zombie Web Audio sounds with persistent mute.

## Run & Test

```sh
npm test        # runs node --test (pure game logic, high-score, sound, palette)
npm run serve   # serves the app on http://localhost:4173
```

## The Cabinet (v1.0.0, DR-2)

- **Home hub:** BRUTEST marquee + zombie logo, 3 game tiles (Tic-Tac-Toe, Connect Four, Othello) plus a "more coming" slot, a local-session high-score table, and History + mute buttons.
- **Hub + pages shell:** Home is the default hub; each game is its own page reached from a Home tile; History is its own page with Back to Home. Adding a future game = one tile + one page, no shell rework.
- **Zombie sound engine:** every action plays a formant-filtered zombie voice (move/win/draw/menu/enter/nav) — a wet squelch, a long rising-and-falling groan on win, a gated death rattle on draw, a short low creak for controls, a long, slow creaking-door entrance when a game opens, and a soft voiceless air shift when moving between Home and History. Every sound swells in and fades out instead of starting and stopping hard. The voice is built from a sawtooth glottal buzz through three vocal formants plus breath noise, so it reads as a groan rather than a beep. Menu sounds fire on controls but stay short so they never stack into noise; page transitions avoid the creak entirely so going Home or opening History stays quiet and unobtrusive.
- **Local-session high scores:** best score + leading player per game, in-memory only (no persistence — identity is a later idea). Draw-only sessions still count as played and show the draw count instead of "no scores yet".
- **Tic-Tac-Toe:** two-player local 3×3 board (`X` / `O`), win line highlighting, draw detection, New Round, and Reset Scores.
- **Connect Four:** two-player local drop-disc board with win streaks and an optional "Play vs Bot" easy AI.
- **Othello (Reversi):** two-player local 8×8 board starting with four center discs. Legal moves flank opponent discs in all 8 directions; captured discs flip. A player with no legal move is skipped automatically. The round ends when neither side can move; most discs wins, equal counts are a draw. Includes New Round and Reset Scores.
- **Persistent mute:** a mute toggle persists across visits via localStorage (`brutest-muted`); if browser storage is blocked or unavailable, mute still applies for the current session.

## Natural Next Versions (for Norte Discovery / Quick Fix testing)

- **Ideas:** persistent high-score identity, a daily challenge, and more games behind the "more coming" slot.
- **Quick Fix ideas:** keyboard navigation (`1`–`9`), theme accent picker, or a "Play vs Bot" hard AI.
