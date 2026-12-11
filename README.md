# Mini Arcade

A tiny, zero-dependency browser arcade built as the baseline **Test Product** for **Norte**.

## Run & Test

```sh
npm test        # runs node --test (pure game logic & scoreboard tests)
npm run serve   # serves the app on http://localhost:4173
```

## Included in v0.1.0

- **Arcade Lobby:** dark editorial shell with game switcher and live session scoreboard.
- **Tic-Tac-Toe:** two-player local 3×3 board (`X` / `O`), win line highlighting, draw detection, New Round, and Reset Scores.
- **Othello (Reversi):** two-player local 8×8 board starting with four center discs. Legal moves flank opponent discs in all 8 directions; captured discs flip. A player with no legal move is skipped automatically. The round ends when neither side can move; most discs wins, equal counts are a draw. Includes New Round and Reset Scores.
- **Zombie sound engine:** every action plays a loud, zombie-themed Web Audio sound (move/win/draw/menu) — wet squelch, long low zombie groan on win, dead-air buzz, and a really long, loud low creak/growl on menu — clearly audible and distinct. A mute toggle persists across visits via localStorage (`brutest-muted`); if browser storage is blocked or unavailable, mute still applies for the current session.

## Natural Next Versions (for Norte Discovery / Quick Fix testing)

- **v0.2:** Connect Four game module + win-streak badge in the scoreboard.
- **Quick Fix ideas:** sound effects toggle, keyboard navigation (`1`–`9`), custom theme accent picker, or "Play vs Bot" easy AI.
