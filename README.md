# BRUTEST — Zombie Arcade

BRUTEST is a tiny, zero-dependency browser arcade cabinet. It is a horror zombie
arcade: a neo-brutal dark theme of near-black surfaces, blood red and bone/ivory,
a graveyard hero strip with a shambling horde and eyes that follow your finger, a
sticky top bar and blood ticker banner above an animated two-line BRU/TEST glitch
logo, a bottom dock (Cabinet / Ledger / Sound / Music), seven playable games, zombie-themed
sound effects, a generative zombie-metal soundtrack (see below), a persistent leaderboard
that ranks you and your local pass-and-play rivals by name, and match history. All motion
respects `prefers-reduced-motion`; everything runs client-side; scores and settings live
in your browser (localStorage only — no server, no account). Set a name and
avatar once — initials or any icon from the bundled zombie pack (game-icons.net,
CC BY), picked from a menu opened by the Zombie pack button — and the cabinet
greets you by name across games and visits; the top-right user icon carries the
picked mark, and clicking it (or your name) reopens the profile card, which
folds away after saving; every
win is credited to your name on scorecards, status banners, and match history.
The leaderboard resets each week (Monday) and crowns that week's champion.
Each day the cabinet picks one game and mode; finish a round of that game to
bank +1 leaderboard point. Badges unlock from a first win, a three-win streak,
a win in each game, completing a daily challenge, or playing three days
straight — a trophy shelf on Home shows what you've earned (decorative only,
nothing is gated). The blood ticker slips rumours, moon phases and tiny
haiku between its battle cries, a tap on any trophy badge rattles it,
and typing `norte` anywhere on Home raises a cratered red moon with a blood
shadow under the logo for a moment (see `src/sparks.js`). A multi-move round (Tic-Tac-Toe, Connect Four, Othello,
and Serpents vs the bot) that you leave mid-way is saved automatically — Home
lists a Continue button to pick up exactly where you stopped, and a Discard
control drops the slot. While the zombie clutch is on (`clutch` on
`#saved-games`), a little guard also holds each saved row: tap the guard and
it hands the round over (same as Continue), or hit Discard and the guard tugs
the row back — the round stays (drop the class for the plain Discard).

## Games

- **Tic-Tac-Toe** — two-player local 3×3 board with an optional bot that plays Easy, Medium, or Hard. The round ends as a draw the moment neither side can still complete a line, even before the board is full.
- **Connect Four** — two-player drop-disc board with win streaks and an optional
  bot that plays Easy, Medium, or Hard.
- **Othello (Reversi)** — two-player local 8×8 board with legal-move flanking,
  automatic pass, and an optional bot that plays Easy, Medium, or Hard.
- **Serpents** — Breakthrough-style 8×8 battle: advance forward or capture
  diagonally; reach the far line or wipe the horde to win. Bot tiers Easy,
  Medium, and Hard, or Pass & Play: two humans, one phone, the board rotates
  so the side to move sees their goal row on top. Mode is picked on the home
  hub or in the mode row above the in-game board; P&P rounds record no scores
  or streaks, and P&P rounds are not saved — only Serpents vs the bot leaves a
  Continue row. `#serp-pnp` (also `#pass-play`
  or `#pnp`) opens straight into a Pass & Play round, and the hub's Pass &
  Play button is that link. `#serp-save` seeds a mid-game round and lands on
  the home hub scrolled to the "Unfinished business" section, so the Continue
  row is on screen without playing first (it never overwrites a real saved
  round).
- **Zombie City Sweep** — minesweeper deduction over a city grid: sweep safe
  blocks, flag suspected zombies (long-press on touch, or the Flag-mode
  button), and beat the infection that rumbles outward as you move. Easy,
  Medium and Hard tiers; win by clearing every safe block, lose by opening a
  zombie or letting the infection hit its cap (the toolbar's Demo button
  shows a losing run on demand). A zombie the player opens springs out of its
  block with a short lunge and a small blood burst; the lose banner rises a
  beat later so the lunge is seen first. Zombie wins count on the weekly
  leaderboard
  and the High Scores page like the other games; a loss counts the city as
  played with no win.
- **Scacchi vs Dama** — asymmetric hot-seat duel on one 8×8 board: the chess
  side moves a full army with standard chess moves (castling, auto-queen,
  no en passant, no check/checkmate — the King is captured physically), the
  dama side moves checkers discs (diagonal steps, jump captures, multi-jump
  chains, crown at the far end). A coin flip at the start decides who opens;
  chess wins by capturing every disc, dama wins by capturing the King. Pass &
  Play on one device, or against the single greedy Bot opponent (mode toggle,
  remembered between visits) — bot wins land on the high-score board. The chess
  clock runs both sides' time: pick 3+2, 5+0 or 10+0 before the match
  (remembered for the next visit), the ticking side burns its clock, and a
  flag fall loses the game.
- **Spider Solitaire** — classic spider solitaire, pure play: pick 1, 2 or 4
  decks (spades-only, spades+hearts or all four suits) and press Deal. Ten
  columns, click a card then click where it goes; a descending same-suit run
  carries together (tap a card inside it to move just that card and the ones
  below; a run dropped on a card moves the part that fits), and a full K→A
  same-suit run clears to the foundations.
  The stock deals one card to every column five times; clear all eight runs
  to win. No undo, no hints, no stats — every visit deals fresh.
  `#spider` (also `#sol`, `#solitario`, `#spid`) opens the page.

Every game also has a **Watch Bots Duel** button: pick a tier for the X side and
the O side and watch two bots play the round on their own. Bot duels are
watch-only — they never record scores, streaks, high scores, or match history.

Each game wears its own zombie skin: tic-tac-toe tracks an infection meter,
labels the bot "Zombie" with a rotting head, and ends in a brain trophy (win)
or an INFECTED band with hands grabbing up from the grave (loss); Connect Four
skulls clot the column as discs drop; Othello's blood-red skull and bone-white
bat tokens blaze as they flip and the
board flares dark on a win. Every win lands a gore burst with a short screen
shake — all of it still under the reduced-motion and small-particle budget.

## Music

The cabinet plays its own soundtrack, synthesized live in the browser (no
audio files, `src/music.js`): zombie metal — an 8-bar drop-D Phrygian riff of
distorted power chords and palm-muted chugs (through a hard-clipping amp),
leaning on the flat second and the tritone, with pounding drums, an anvil
clang and a screaming bent lead. Home, Ledger and Scores play it as 72 BPM
doom ("crypt": ringing chords, half-time drums, a sub drop each loop); inside
a game it turns into 152 BPM thrash ("hunt": sixteenth chugs, kick on every
eighth with double-kick fills, backbeat snare), and each game plays it in its
own key. Music is on by default and starts on the
first tap (browsers block audio before that); the dock's Music button turns it
off (remembered as `brutest-music-off`), the Sound button mutes everything,
and it pauses while the tab is hidden.

## Run locally

```sh
npm install      # no dependencies — just metadata
npm test         # run the test suite (pure game logic, leaderboard, sound, palette)
npm run serve    # serve the app on http://localhost:4173
```

Open http://localhost:4173 in a browser. The cabinet is fully static; `public/`
holds the page shell, `src/` holds the game logic and the app entry point
(`/src/app.js`). The site needs both trees — `public/` alone cannot build the
running page.

Each page is deep-linkable via its address hash: `#ttt`, `#tic-tac-toe`,
`#cf4`, `#connect-four`, `#othello` (or `#oth`), `#serp` (or `#serpents`),
`#serp-pnp` for Serpents Pass & Play, `#serp-save` for the Home Continue row,
`#vsd` (also `#chess`, `#dama`, `#checkers`, `#scacchi`) for Scacchi vs Dama,
`#spider` (also `#sol`, `#solitario`, `#spid`) for Spider Solitaire,
`#zombie` (or `#zom`, `#zombie-sweep`), `#scores` (or `#high-scores`,
`#highscores`), `#history` (or `#ledger`, `#registro`), and `#trophy` (or
`#shelf`, `#badges`) open straight
on that page instead of the home intro — on first load and on same-page hash
changes. `#profile` (alias `#pack`) stays on the home page but collapses the
graveyard hero and unfolds the Player Profile card — name and the Zombie pack
button (which opens the full icon menu with its count badge) — at the top of
the screen on load, without a scroll jump. `#serp?mid` additionally opens the Serpents board seeded mid-play,
with a selected piece and a highlighted enemy ready to capture. `#trophy` lands
on Home with the graveyard hero collapsed and the trophy shelf lifted to the
top, so the shelf's constant sway (and the dock's constant ledger page-turn,
sound ripples and Cabinet jiggle) are on screen at load — no scroll jump, the
page stands at scrollY 0 at any width (a boot-time scroll, instant or settled,
once rendered cold headless captures wholly black).

The cabinet speaks IT and EN (`src/i18n.js`). Italian browsers open in
Italian, everyone else in English; the `IT | EN` pill in the header switches
instantly (no reload) and the choice is remembered locally (`brutest-lang`).
Full coverage: achievements, daily challenges, high-score and season messages,
dialogs, and the ticker all render from the dictionaries in either language.
Switching mid-entry keeps what you have typed (e.g. the high-score initials
field) — a repaint never discards it.

## Hosting

The site is designed for static hosting with no server logic. A public
deployment and auto-deploy on push to `main` are planned but not yet live.

## Version

v1.0.0
