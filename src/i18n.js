// src/i18n.js
// Zero-dependency i18n core (DR-17 S-1; contract: src/i18n.d.ts). EN is the
// base dictionary (the strings the app shipped with); IT is transcreated.
// Keys are dot-namespaced per surface. Lookup: active language -> EN fallback
// -> the key itself (dev aid). `vars` interpolate "{name}" placeholders.
//
// Storage: localStorage["brutest-lang"] = "it" | "en" (explicit taps only;
// absent/corrupt value = browser-language default). Storage is guarded so the
// module runs in Node tests and blocked-storage browsers, mirroring identity.js.

export const LANG_KEY = "brutest-lang";

// ---- Dictionaries (identical key sets — parity is tested) ----

const NB = "\u00a0"; // &nbsp; inside the ticker string

export const STRINGS = {
  en: {
    // header / chrome
    "lang.label": "Language",
    "ticker.line1": "INSERT COIN",
    "ticker.line":
      `INSERT COIN ${NB}///${NB} THE HORDE HUNGERS ${NB}///${NB} BLOOD VS BONE ${NB}///${NB} NOBODY LEAVES THE CABINET ${NB}///${NB} BRAINS NOT INCLUDED ${NB}///${NB}` +
      ` INSERT COIN ${NB}///${NB} THE HORDE HUNGERS ${NB}///${NB} BLOOD VS BONE ${NB}///${NB} NOBODY LEAVES THE CABINET ${NB}///${NB} BRAINS NOT INCLUDED ${NB}///${NB}${NB}`,
    // DR-20 S-2 ticker personalities: base battle cries (rebuilt into the
    // marquee by src/sparks.js) + the flavour pool — rumours, tiny haiku,
    // and the eight moon phases. Language-aware like the rest of the site.
    "ticker.cries":
      `INSERT COIN${NB}///${NB}THE HORDE HUNGERS${NB}///${NB}BLOOD VS BONE${NB}///${NB}NOBODY LEAVES THE CABINET${NB}///${NB}BRAINS NOT INCLUDED`,
    "ticker.moon.0": "NEW MOON",
    "ticker.moon.1": "WAXING CRESCENT",
    "ticker.moon.2": "FIRST QUARTER",
    "ticker.moon.3": "WAXING GIBBOUS",
    "ticker.moon.4": "FULL MOON",
    "ticker.moon.5": "WANING GIBBOUS",
    "ticker.moon.6": "LAST QUARTER",
    "ticker.moon.7": "WANING CRESCENT",
    "ticker.flav.r1": "RUMOUR: Z3 HASN'T BLINKED SINCE TUESDAY",
    "ticker.flav.r2": "RUMOUR: THE COFFEE IN THE SERVER ROOM IS BLOOD",
    "ticker.flav.r3": "RUMOUR: SOMEBODY FED THE ZOMBIES AFTER MIDNIGHT",
    "ticker.flav.r4": "RUMOUR: THE LEADERBOARD REMEMBERS YOUR NAME",
    "ticker.flav.r5": "RUMOUR: THE GRAVEYARD WAS WEEDED TWICE",
    "ticker.flav.r6": "RUMOUR: A BONE NEEDLE TAPS THE GLASS",
    "ticker.flav.r7": "RUMOUR: THE DAILY CHALLENGE BIT BACK",
    "ticker.flav.r8": "RUMOUR: THE CABINET COUNTS YOUR HEARTBEATS",
    "ticker.flav.r9": "RUMOUR: THE HIGH SCORES DIG GRAVES AT DUSK",
    "ticker.flav.r10": "RUMOUR: THE ZOMBIES PRACTISED THEIR WAVING",
    "ticker.flav.r11": "RUMOUR: THE MARQUEE HAS NEVER SEEN THE SUN",
    "ticker.flav.r12": "RUMOUR: SOMEWHERE, A GRAVESTONE SNIFFS THE RAIN",
    "ticker.flav.h1": "HAIKU: BRAINS NOT INCLUDED / NOBODY LEAVES THE CABINET / IT STILL SMELLS NICE",
    "ticker.flav.h2": "HAIKU: SIX WHITE LINES — THE BOT SEES / A GAP AT THE CENTRE / IT SMILES WITHOUT A FACE",
    "ticker.flav.h3": "HAIKU: BONE ON BONE SCORE / THE LEDGER TURNS ITS OWN PAGE / SOMETHING READS TOO",
    "ticker.flav.h4": "HAIKU: STAKED THROUGH THE HEART / TIC TAC TOE, THREE IN A ROW / SAME OLD MELODY",
    "ticker.flav.h5": "HAIKU: FOUR ROWS DEEP DARK / THE DISC FINDS ITS OWN WAY DOWN / THE HORDE ANSWERS LAST",
    "ticker.flav.h6": "HAIKU: CHECKERED COUNCIL / BLOOD MOVES FIRST, BONE MOVES NEXT / THE BOARD HOLDS ITS BREATH",
    "ticker.flav.h7": "HAIKU: SLITHERING SNAKE LINES / THE SERPENT SWALLOWS THE SCREEN / NOBODY LEAVES",
    "ticker.flav.h8": "HAIKU: INSERT COIN, DIG / THE GRAVE HAS ROOM FOR ONE MORE / THE CABINET HUMS LOW",

    // home hub
    "home.aria": "BRUTEST home",
    "home.kicker": "Zombie arcade / est. 2026 · v@VERSION@",
    "home.graveyard.aria": "The graveyard",
    "home.rip": "RIP",
    "hub.identity.line": "Set your name and avatar once — the cabinet greets you by name across games and visits.",
    "hub.identity.aria": "Set up your player identity",
    "hub.identity.skip": "Skip",
    "hub.profile.title": "Player Profile",
    "hub.profile.aria": "Player profile",
    "hub.profile.hint": "Your name and mark follow you across games and visits.",
    "hub.profile.name": "Name",
    "hub.profile.placeholder": "Player",
    "hub.profile.avatars": "Avatar mark",
    "hub.profile.avatar.initials": "Initials",
    "hub.profile.avatar.bone": "Bone",
    "hub.profile.avatar.blood": "Blood",
    "hub.profile.pack.title": "Zombie pack",
    "hub.profile.pack.count": "{count} icons",
    "hub.profile.pack.aria": "Zombie icon pack",
    "hub.profile.pack.close": "Close",
    "hub.profile.who.aria": "Edit player profile",
    "hub.pick": "Pick your poison",
    "hub.pick.count": "7 games",
    "hub.tiles.aria": "Game selection",
    "hub.tiles.aria.ttt": "Open Tic-Tac-Toe",
    "hub.tiles.aria.cf4": "Open Connect Four",
    "hub.tiles.aria.oth": "Open Othello",
    "hub.tiles.aria.zom": "Open Zombie City Sweep",
    "hub.tiles.aria.serp": "Open Serpents",
    "hub.tile.ttt.title": "Tic<em>/</em>Tac Toe",
    "hub.tile.ttt.sub": "Blood vs Bone · 3×3",
    "hub.tile.cf4.title": "Connect <em>Four</em>",
    "hub.tile.cf4.sub": "Skull drops · 7×6",
    "hub.tile.oth.title": "Othel<em>lo</em>",
    "hub.tile.oth.sub": "Light vs Dark · 8×8",
    "hub.tile.zom.title": "Zombie City <em>Sweep</em>",
    "hub.tile.zom.sub": "Infection vs blocks · city sweep",
    "hub.tile.serp.title": "Serp<em>ents</em>",
    "hub.tile.serp.sub": "Bone vs Blood · Breakthrough",
    "hub.tiles.aria.svd": "Open Chess vs Draughts",
    "hub.tile.svd.title": "Chess <em>vs</em> Draughts",
    "hub.tile.svd.sub": "Asymmetric · 8×8 · one board",
    "hub.tiles.aria.spi": "Open Spider Solitaire",
    "hub.tile.spi.title": "Spid<em>er</em>",
    "hub.tile.spi.sub": "Pure play · 1/2/4 decks",
    "hub.saved.title": "Unfinished business",
    "hub.saved.tag": "saved",
    "hub.saved.aria": "Continue saved games",
    "hub.daily.title": "Daily Challenge",
    "hub.daily.aria": "Today's daily challenge",
    "hub.daily.hint": "Finish a round of today's game to bank +1 leaderboard point. A new pick lands every day.",
    "hub.board.title": "Body count",
    "hub.board.tag": "leaderboard",
    "hub.board.aria": "Leaderboard",
    "hub.trophy.title": "Trophy shelf",
    "hub.trophy.tag": "badges",
    "hub.trophy.aria": "Trophy shelf",
    "hub.trophy.hint": "Badges unlock from wins, streaks, mastery, and daily play — decorative only, nothing is gated.",
    "hub.scores.btn": "Scores",
    "hub.scores.aria": "Open the high scores page",
    "hub.season.aria": "Current season",
    "daily.state.done": "Done — +1 point banked",
    "daily.state.open": "Open — finish today's game to bank +1 point",

    // shared labels / buttons / games
    "game.ttt": "Tic-Tac-Toe",
    "game.cf4": "Connect Four",
    "game.oth": "Othello",
    "game.zom": "Zombie",
    "game.serp": "Serpents",
    "game.vsd": "Chess vs Draughts",
    "game.spi": "Spider Solitaire",
    "game.svd": "Chess vs Draughts",
    "lbl.game": "Game",
    "lbl.rank": "Rank",
    "lbl.name": "Name",
    "lbl.wins": "Wins",
    "lbl.draws": "Draws",
    "lbl.initials": "Initials",
    "lbl.score": "Score",
    "btn.continue": "Continue",
    "btn.discard": "Discard",
    "btn.save": "Save",
    "btn.cancel": "Cancel",
    "btn.reset": "Reset",
    "profile.default": "Player",

    // game pages
    "page.kicker": "BRUTEST · v@VERSION@ · Zombie Arcade",
    "page.back": "Back to Home",
    "page.back.return": "Return to Home",
    "page.aria.ttt": "Tic-Tac-Toe",
    "page.aria.cf4": "Connect Four",
    "page.aria.oth": "Othello",
    "page.aria.zom": "Zombie City Sweep",
    "board.aria.ttt": "Tic-Tac-Toe board",
    "board.aria.cf4": "Connect Four board",
    "board.aria.oth": "Othello board",
    "board.aria.zom": "Zombie city board",
    "zom.hud.aria": "City status",
    "zom.newcity.aria": "New city",
    "oth.discs.aria": "Disc counts",
    "brand.aria": "BRUTEST",
    "page.scoreboard.aria.ttt": "Tic-Tac-Toe scoreboard",
    "page.scoreboard.aria.cf4": "Connect Four scoreboard",
    "page.scoreboard.aria.oth": "Othello scoreboard",
    "score.player-x": "Player X",
    "score.player-o": "Player O",
    "score.zombie": "Zombie",
    "status.init": "Player X's turn",
    "status.turn": "{side}'s turn",
    "status.win": "{side} wins the round!",
    "status.draw": "Draw round — evenly matched.",
    "cf4.status.win": "{side} connects four!",
    "cf4.status.draw": "Draw — board full, no winner.",
    "oth.status.win": "{side} wins {hi}–{lo}!",
    "oth.status.draw": "Draw round — {n} discs each.",
    "oth.pass": "{a} has no legal move — {b} plays again.",
    "cell.aria": "Cell {n}",
    "cell.aria.rc": "Cell {r},{c}",
    "cf4.cell.aria": "Column {c}, Row {r}",
    "streak.x": "Streak ×{n}",
    "arena.infection": "Infection",
    "arena.brain": "brain claimed",
    "arena.infected": "INFECTED",
    "arena.new-round": "New Round",
    "arena.reset-scores": "Reset Scores",
    "bot.off": "Play vs Bot: Off",
    "bot.on": "Play vs Bot: On",
    "bot.aria.ttt": "Play vs bot in Tic-Tac-Toe",
    "bot.aria.cf4": "Play vs bot in Connect Four",
    "bot.aria.oth": "Play vs bot in Othello",
    "difficulty.label": "Difficulty",
    "tier.easy": "Easy",
    "tier.medium": "Medium",
    "tier.hard": "Hard",
    "demo.duel": "Watch Bots Duel",
    "demo.duel.aria.ttt": "Watch two bots battle in Tic-Tac-Toe",
    "demo.duel.aria.cf4": "Watch two bots battle in Connect Four",
    "demo.duel.aria.oth": "Watch two bots battle in Othello",
    "demo.duel.aria.serp": "Watch two bots battle in Serpents",
    "serp.bot.aria": "Serpents bot difficulty",
    "serp.pnp.aria": "Pass and Play: two humans, one phone",
    "serp.hud.aria": "Serpents HUD",
    "serp.mode.aria": "Serpents mode",
    "serp.board.aria": "Serpents board",
    "serp.side.bone": "Bone",
    "serp.side.blood": "Blood",
    "serp.chip.turn": "Turn",
    "serp.now.moving": "Now moving",
    "serp.turn.tag": "Flip after each move",
    "serp.band.breakthrough": "BREAKTHROUGH",
    "serp.band.eliminated": "ELIMINATED",
    "serp.status.win": "{side} wins — {reason}!",
    "serp.status.turn": "{side} to move — tap a piece",
    "serp.status.blood-thinking": "Blood is moving…",
    "serp.note": "Reach the far line — or wipe the horde.",
    "serp.new-battle": "New Battle",
    "serp.pnp": "Pass & Play",
    "serp.hub.diff": "Serpents bot",
    "serp.hub.note": "Pass & Play = two humans, one phone. No bot, no scores.",

    // Scacchi vs Dama (DR-21 S-1)
    "page.aria.vsd": "Chess vs Draughts",
    "svd.board.aria": "Chess vs Draughts board",
    "svd.hud.aria": "Match status",
    "svd.side.chess": "Chess",
    "svd.side.dama": "Draughts",
    "svd.chip.turn": "Turn",
    "svd.chip.move": "Move",
    "svd.status.turn": "{side} to move — tap a piece",
    "svd.status.win": "{side} wins — {reason}!",
    "svd.status.chain": "Chain jump — the same piece jumps again",
    "svd.status.bot": "{side} thinks…",
    "svd.status.sealed": "Sealed — the turn passes from {side}",
    "svd.status.stalled": "Stalled — neither side can move",
    "svd.mode.aria": "Game mode",
    "svd.mode.bot": "Bot",
    "svd.mode.pnp": "Pass & Play",
    "svd.coin": "COIN FLIP: {side} opens",
    "svd.band.wipe": "WIPE-OUT",
    "svd.band.king": "KING DOWN",
    "svd.cond.chess.tag": "Chess wins if",
    "svd.cond.chess.txt": "Captures every disc",
    "svd.cond.dama.tag": "Dama wins if",
    "svd.cond.dama.txt": "Captures the King",
    "svd.new": "New Match",
    "svd.clock.aria": "Chess clocks",
    "svd.time.label": "Time",
    "svd.time.aria": "Time control",
    "svd.band.flag": "FLAG FALL",
    "svd.status.flag": "{side} wins — {loser} flagged!",
    "svd.note":
      "Chess: standard moves, castling, auto-queen — no en passant, no mate; the King is captured. Dama: diagonals, jumps, multi-jump, crown at the far end. A sealed side — no legal move — passes its turn.",

    // Spider Solitaire (DR-23)
    "page.aria.spi": "Spider Solitaire",
    "spi.pick": "Pick your decks",
    "spi.tier.deck": "Deck",
    "spi.tier.decks": "Decks",
    "spi.deal": "Deal",
    "spi.hint.1": "1 deck · spades only · classic spider",
    "spi.hint.2": "2 decks · spades + hearts",
    "spi.hint.4": "4 decks · all suits",
    "spi.found": "Foundations {n}/8",
    "spi.newdeal": "New Deal",
    "spi.stock": "Stock ×{n}",
    "spi.stock.aria": "Deal one card to each column",
    "spi.win": "Eight runs cleared — you win",
    "spi.card.aria": "{rank} of {suit}",
    "spi.suit.spades": "Spades",
    "spi.suit.hearts": "Hearts",
    "spi.suit.clubs": "Clubs",
    "spi.suit.diamonds": "Diamonds",
    "demo.pick.x": "X tier",
    "demo.pick.o": "O tier",
    "demo.pick.bone": "Bone tier",
    "demo.pick.blood": "Blood tier",
    "demo.aria.x": "Demo X tier",
    "demo.aria.o": "Demo O tier",
    "demo.aria.bone": "Demo Bone tier",
    "demo.aria.blood": "Demo Blood tier",
    "demo.status": "Bots dueling…",
    "demo.stop": "Stop",

    // coin flip + high score moment
    "coin.pick": "Picking who starts…",
    "coin.start": "Player {p} starts!",
    "score.moment": "New high score! {n} — type your initials:",
    "score.initials": "Your initials",

    // scores page + board
    "scores.title": "High Scores",
    "scores.aria": "High Scores",
    "scores.card.aria.ttt": "Tic-Tac-Toe top scores",
    "scores.card.aria.cf4": "Connect Four top scores",
    "scores.card.aria.oth": "Othello top scores",
    "scores.card.aria.zom": "Zombie City Sweep top scores",
    "scores.card.aria.serp": "Serpents top scores",
    "scores.card.aria.svd": "Chess vs Draughts top scores",
    "scores.reset.aria.ttt": "Reset the Tic-Tac-Toe high-score table",
    "scores.reset.aria.cf4": "Reset the Connect Four high-score table",
    "scores.reset.aria.oth": "Reset the Othello high-score table",
    "scores.reset.aria.zom": "Reset the Zombie City Sweep high-score table",
    "scores.reset.aria.serp": "Reset the Serpents high-score table",
    "scores.reset.aria.svd": "Reset the Chess vs Draughts high-score table",
    "scores.empty": "No scores yet — play a round to start the board.",
    "board.empty": "No scores yet — finish a round to top the board.",

    // history page
    "hist.title": "Match History",
    "hist.aria": "Match History",
    "hist.clear": "Clear History",
    "hist.empty": "No matches yet — play a round to build history.",
    "hist.won": "{name} won",
    "hist.xwin": "X win",
    "hist.owin": "O win",
    "hist.draw": "draw",
    "hist.row.aria": "Replay {game} match from {time}",
    "hist.moves": "{n} moves",

    // footer + dock
    "foot.line1": "Local only · no account · no trackers · the horde runs this cabinet",
    "foot.line2": "© 2026 BRUTEST — made of bone, CSS and bad decisions",
    "foot.icons": "Icons: game-icons.net contributors — CC BY",
    "foot.links.aria": "Contact",
    "dock.aria": "Cabinet dock",
    "dock.home": "Cabinet",
    "dock.home.aria": "Back to the cabinet home",
    "dock.ledger": "Ledger",
    "dock.ledger.aria": "Open the match history page",
    "dock.sound": "Sound",
    "dock.sound.aria": "Mute all sound",
    "dock.sound.aria.on": "Unmute all sound",
    "dock.music": "Music",
    "dock.music.aria": "Turn the music off",
    "dock.music.aria.on": "Turn the music on",

    // contract fixture (S-2 high-score messages)
    "hs.msg": "{n} skulli collected",

    // S-2 sweep — achievements, season, daily modes, rival, doc title
    "ach.first-win.name": "First Win",
    "ach.first-win.desc": "Won your first round",
    "ach.streak-x3.name": "Streak x3",
    "ach.streak-x3.desc": "Three wins in a row",
    "ach.win-each-game.name": "Game Master",
    "ach.win-each-game.desc": "Won in all three games",
    "ach.daily-complete.name": "Daily Grind",
    "ach.daily-complete.desc": "Completed a daily challenge",
    "ach.play-3-days.name": "Regular",
    "ach.play-3-days.desc": "Played three days straight",
    "ach.aria.unlocked": "{name} — unlocked",
    "ach.aria.locked": "{name} — locked",
    "season.line": "Season {id} · Champion: {champion}",
    "season.none": "No champion yet",

    // DR-20 S-3: name-greeting theatre + champion tombstone
    "greet.sign": "Welcome back, {name}",
    "hub.tomb.aria": "Champion tombstone",
    "hub.tomb.title": "The champion's rest",
    "hub.tomb.tag": "season",
    "tomb.week": "Week {week} champion",
    "tomb.soil": "Fresh soil — no champion crowned yet",
    "tomb.tap": "Tap for the epitaph of {name}",
    "tomb.epitaph.title": "Epitaph",
    "tomb.close": "Close",
    "tomb.best": "best",
    "tomb.nostats": "No scores on record — buried in glory",
    "epitaph.1": "He walked so we could run. Mostly waddled.",
    "epitaph.2": "Lost his head — and finally got a head start.",
    "epitaph.3": "Eaten by the very horde he once commanded.",
    "epitaph.4": "R.I.P. — still leading from six feet under.",
    "epitaph.5": "Two fingers short, one crown long.",
    "epitaph.6": "Buried with his crown. The rot took the rest.",
    "epitaph.7": "A fine champion. The fog simply wanted him more.",
    "epitaph.8": "His score stands. His spine does not.",
    "epitaph.9": "Here lies the week's best. The week was cruel.",
    "epitaph.10": "Dug this grave himself. Bravest of the dead.",
    "mode.hvh": "Human vs Human",
    "lbl.rival": "Rival",
    "doc.title": "BRUTEST — Zombie Arcade",
  },

  it: {
    // header / chrome
    "lang.label": "Lingua",
    "ticker.line1": "INSERISCI MONETA",
    "ticker.line":
      `INSERISCI MONETA ${NB}///${NB} LA BRANCATA AFFAMA ${NB}///${NB} SANGUE VS OSSA ${NB}///${NB} NESSUN ESCE DALL'ARARIO ${NB}///${NB} CERVELLI NON INCLUSI ${NB}///${NB}` +
      ` INSERISCI MONETA ${NB}///${NB} LA BRANCATA AFFAMA ${NB}///${NB} SANGUE VS OSSA ${NB}///${NB} NESSUN ESCE DALL'ARARIO ${NB}///${NB} CERVELLI NON INCLUSI ${NB}///${NB}${NB}`,
    // DR-20 S-2 ticker personalities (IT).
    "ticker.cries":
      `INSERISCI MONETA${NB}///${NB}LA BRANCATA AFFAMA${NB}///${NB}SANGUE VS OSSA${NB}///${NB}NESSUN ESCE DALL'ARARIO${NB}///${NB}CERVELLI NON INCLUSI`,
    "ticker.moon.0": "LUNA NUOVA",
    "ticker.moon.1": "LUNA CRESCENTE",
    "ticker.moon.2": "PRIMO QUARTO",
    "ticker.moon.3": "LUNA GIBBOSA CRESCENTE",
    "ticker.moon.4": "LUNA PIENA",
    "ticker.moon.5": "LUNA GIBBOSA CALANTE",
    "ticker.moon.6": "ULTIMO QUARTO",
    "ticker.moon.7": "LUNA CALANTE",
    "ticker.flav.r1": "RUMORE: Z3 NON SBATTA LE PALELLE DA MARTEDÌ",
    "ticker.flav.r2": "RUMORE: IL CAFFÈ NEL SERVER È SANGUE",
    "ticker.flav.r3": "RUMORE: QUALCUNO HA SFAMATO ZOMBIE A MEZZANOTTE",
    "ticker.flav.r4": "RUMORE: LA CLASSIFICA RICORDA IL TUO NOME",
    "ticker.flav.r5": "RUMORE: HANNO DISERBATO IL CIMITERO DUE VOLTE",
    "ticker.flav.r6": "RUMORE: UN AGO D'OSSO TOCCA IL VETRO",
    "ticker.flav.r7": "RUMORE: LA SFIDA GIORNALIERA HA MORSO",
    "ticker.flav.r8": "RUMORE: L'ARARIO CONTA I TUOI BATTITI",
    "ticker.flav.r9": "RUMORE: I PRIMARI SCOVANO LE TOMBE AL TRAMONTO",
    "ticker.flav.r10": "RUMORE: GLI ZOMBIE PROVANO IL SALUTO",
    "ticker.flav.r11": "RUMORE: IL MARQUEE NON HA MAI VISTO IL SOLE",
    "ticker.flav.r12": "RUMORE: DA PARTE, UNA LAPIDE ANNUSA LA PIOGGIA",
    "ticker.flav.h1": "HAIKU: CERVELLI NON INCLUSI / NESSUN ESCE DALL'ARARIO / E PROFUMA ANCORA",
    "ticker.flav.h2": "HAIKU: SEI RIGHE BIANCHE — IL BOT VEDE / UN VUOTO AL CENTRO / SORRIDE SENZA FACCIA",
    "ticker.flav.h3": "HAIKU: OSSA SU OSSA SEGNO / IL REGISTRO VOLTA PAGINA / QUALCOSA LEGGE GIÀ",
    "ticker.flav.h4": "HAIKU: TRAFITTO AL CUORE / TRE DI FILA, TIC TAC TOE / STESSA VECCHIA CANZONE",
    "ticker.flav.h5": "HAIKU: QUATTRO RIGHE NERE / LA FETTIA TROVA LA PROPRIA STRADA / LA BRANCATA RISPONDE",
    "ticker.flav.h6": "HAIKU: CONSIGLIO A SCACCHIERE / SANGUE PRIMA, POI LE OSSA / LA SCACCHIERA TRATTIENE IL RESPIRO",
    "ticker.flav.h7": "HAIKU: SERPENTI DI LINEE / IL SERPENTE INGOIA LO SCHERMO / NESSUN ESCE",
    "ticker.flav.h8": "HAIKU: INSERISCI MONETA, SCAVA / LA TOMBA HA POSTO PER UNO / L'ARARIO BRUISA BASSO",

    // home hub
    "home.aria": "BRUTEST casa",
    "home.kicker": "Arcade zombie / est. 2026 · v@VERSION@",
    "home.graveyard.aria": "Il cimitero",
    "home.rip": "RIP",
    "hub.identity.line": "Imposta nome e avatar una volta — il cabinetto ti saluta per nome in ogni gioco e visita.",
    "hub.identity.aria": "Configura la tua identità",
    "hub.identity.skip": "Salta",
    "hub.profile.title": "Profilo giocatore",
    "hub.profile.aria": "Profilo del giocatore",
    "hub.profile.hint": "Nome e segno ti seguono tra giochi e visite.",
    "hub.profile.name": "Nome",
    "hub.profile.placeholder": "Giocatore",
    "hub.profile.avatars": "Contrassegno avatar",
    "hub.profile.avatar.initials": "Iniziali",
    "hub.profile.avatar.bone": "Ossa",
    "hub.profile.avatar.blood": "Sangue",
    "hub.profile.pack.title": "Pacco zombie",
    "hub.profile.pack.count": "{count} icone",
    "hub.profile.pack.aria": "Pacco di icone zombie",
    "hub.profile.pack.close": "Chiudi",
    "hub.profile.who.aria": "Modifica profilo giocatore",
    "hub.pick": "Scegli la tua condanna",
    "hub.pick.count": "7 giochi",
    "hub.tiles.aria": "Selezione dei giochi",
    "hub.tiles.aria.ttt": "Apri Tris",
    "hub.tiles.aria.cf4": "Apri Forza 4",
    "hub.tiles.aria.oth": "Apri Othello",
    "hub.tiles.aria.zom": "Apri Zombie City Sweep",
    "hub.tiles.aria.serp": "Apri Serpenti",
    "hub.tile.ttt.title": "T<em>r</em>is",
    "hub.tile.ttt.sub": "Sangue vs Ossa · 3×3",
    "hub.tile.cf4.title": "Forza <em>4</em>",
    "hub.tile.cf4.sub": "Cranî che cadono · 7×6",
    "hub.tile.oth.title": "Othel<em>lo</em>",
    "hub.tile.oth.sub": "Luce vs Buio · 8×8",
    "hub.tile.zom.title": "Zombie City <em>Sweep</em>",
    "hub.tile.zom.sub": "Infezione vs blocchi · city sweep",
    "hub.tile.serp.title": "Serp<em>enti</em>",
    "hub.tile.serp.sub": "Ossa vs Sangue · Breakthrough",
    "hub.tiles.aria.svd": "Apri Scacchi vs Dama",
    "hub.tile.svd.title": "Scacchi <em>vs</em> Dama",
    "hub.tile.svd.sub": "Asimmetrico · 8×8 · una sola scacchiera",
    "hub.tiles.aria.spi": "Apri il Solitario",
    "hub.tile.spi.title": "Spid<em>er</em>",
    "hub.tile.spi.sub": "Gioco puro · 1/2/4 mazzi",
    "hub.saved.title": "Affari sospesi",
    "hub.saved.tag": "salvati",
    "hub.saved.aria": "Continua le partite salvate",
    "hub.daily.title": "Sfida del giorno",
    "hub.daily.aria": "La sfida di oggi",
    "hub.daily.hint": "Completa un round del gioco di oggi per incassare +1 punto in classifica. Ogni giorno un nuovo azzardo.",
    "hub.board.title": "Conto dei caduti",
    "hub.board.tag": "classifica",
    "hub.board.aria": "Classifica",
    "hub.trophy.title": "Scaffale trofei",
    "hub.trophy.tag": "badge",
    "hub.trophy.aria": "Scaffale trofei",
    "hub.trophy.hint": "I badge si sbloccano con vittorie, serie, maestria e gioco quotidiano — solo decoro, niente è bloccato.",
    "hub.scores.btn": "Punteggi",
    "hub.scores.aria": "Apri la pagina dei punteggi",
    "hub.season.aria": "Stagione in corso",
    "daily.state.done": "Fatta — +1 punto incassato",
    "daily.state.open": "Aperta — chiudi il gioco di oggi per incassare +1 punto",

    // shared labels / buttons / games
    "game.ttt": "Tris",
    "game.cf4": "Forza 4",
    "game.oth": "Othello",
    "game.zom": "Zombie",
    "game.serp": "Serpenti",
    "game.vsd": "Scacchi vs Dama",
    "game.spi": "Solitario",
    "game.svd": "Scacchi vs Dama",
    "lbl.game": "Gioco",
    "lbl.rank": "Pos.",
    "lbl.name": "Nome",
    "lbl.wins": "Vittorie",
    "lbl.draws": "Pari",
    "lbl.initials": "Iniziali",
    "lbl.score": "Punti",
    "btn.continue": "Continua",
    "btn.discard": "Scarta",
    "btn.save": "Salva",
    "btn.cancel": "Annulla",
    "btn.reset": "Azzera",
    "profile.default": "Giocatore",

    // game pages
    "page.kicker": "BRUTEST · v@VERSION@ · Arcade zombie",
    "page.back": "Torna a Casa",
    "page.back.return": "Torna a Casa",
    "page.aria.ttt": "Tris",
    "page.aria.cf4": "Forza 4",
    "page.aria.oth": "Othello",
    "page.aria.zom": "Zombie City Sweep",
    "board.aria.ttt": "Planca di Tris",
    "board.aria.cf4": "Planca di Forza 4",
    "board.aria.oth": "Planca di Othello",
    "board.aria.zom": "Planca della città zombie",
    "zom.hud.aria": "Stato della città",
    "zom.newcity.aria": "Nuova città",
    "oth.discs.aria": "Conteggio dischi",
    "brand.aria": "BRUTEST",
    "page.scoreboard.aria.ttt": "Punteggi di Tris",
    "page.scoreboard.aria.cf4": "Punteggi di Forza 4",
    "page.scoreboard.aria.oth": "Punteggi di Othello",
    "score.player-x": "Giocatore X",
    "score.player-o": "Giocatore O",
    "score.zombie": "Zombie",
    "status.init": "Tocca a X",
    "status.turn": "Tocca a {side}",
    "status.win": "{side} vince il round!",
    "status.draw": "Pareggio — due valori.",
    "cf4.status.win": "{side} fa quattro in fila!",
    "cf4.status.draw": "Pareggio — plance piene, nessun vincitore.",
    "oth.status.win": "{side} vince {hi}–{lo}!",
    "oth.status.draw": "Pareggio — {n} dischi a testa.",
    "oth.pass": "{a} non ha mosse — {b} rigioca.",
    "cell.aria": "Cella {n}",
    "cell.aria.rc": "Cella {r},{c}",
    "cf4.cell.aria": "Colonna {c}, riga {r}",
    "streak.x": "Serie ×{n}",
    "arena.infection": "Infezione",
    "arena.brain": "cervello preso",
    "arena.infected": "INFETTATO",
    "arena.new-round": "Nuovo round",
    "arena.reset-scores": "Azzera punteggi",
    "bot.off": "Bot: OFF",
    "bot.on": "Bot: ON",
    "bot.aria.ttt": "Gioca contro il bot a Tris",
    "bot.aria.cf4": "Gioca contro il bot a Forza 4",
    "bot.aria.oth": "Gioca contro il bot a Othello",
    "difficulty.label": "Difficoltà",
    "tier.easy": "Facile",
    "tier.medium": "Medio",
    "tier.hard": "Difficile",
    "demo.duel": "Guarda il duello",
    "demo.duel.aria.ttt": "Guarda due bot duellare a Tris",
    "demo.duel.aria.cf4": "Guarda due bot duellare a Forza 4",
    "demo.duel.aria.oth": "Guarda due bot duellare a Othello",
    "demo.duel.aria.serp": "Guarda due bot duellare a Serpenti",
    "serp.bot.aria": "Difficoltà del bot Serpenti",
    "serp.pnp.aria": "Pass & Play: due umani, un telefono",
    "serp.hud.aria": "HUD di Serpenti",
    "serp.mode.aria": "Modalità di Serpenti",
    "serp.board.aria": "Scacchiera di Serpenti",
    "serp.side.bone": "Ossa",
    "serp.side.blood": "Sangue",
    "serp.chip.turn": "Turno",
    "serp.now.moving": "Ora muove",
    "serp.turn.tag": "Si ruota dopo ogni mossa",
    "serp.band.breakthrough": "BREAKTHROUGH",
    "serp.band.eliminated": "ELIMINATO",
    "serp.status.win": "{side} vince — {reason}!",
    "serp.status.turn": "{side} da muovere — tocca un pezzo",
    "serp.status.blood-thinking": "Sangue si muove…",
    "serp.note": "Raggiungi la linea opposta — o stermina la brancata.",
    "serp.new-battle": "Nuova Battaglia",
    "serp.pnp": "Pass & Play",
    "serp.hub.diff": "Bot Serpenti",
    "serp.hub.note": "Pass & Play = due umani, un telefono. Niente bot, niente punteggi.",

    // Scacchi vs Dama (DR-21 S-1)
    "page.aria.vsd": "Scacchi vs Dama",
    "svd.board.aria": "Scacchiera di Scacchi vs Dama",
    "svd.hud.aria": "Stato della partita",
    "svd.side.chess": "Scacchi",
    "svd.side.dama": "Dama",
    "svd.chip.turn": "Turno",
    "svd.chip.move": "Mossa",
    "svd.status.turn": "{side} al turno — tocca un pezzo",
    "svd.status.win": "{side} vince — {reason}!",
    "svd.status.chain": "Salto in catena — salta ancora lo stesso pezzo",
    "svd.status.bot": "{side} sta pensando…",
    "svd.status.sealed": "Sigillo — il turno passa da {side}",
    "svd.status.stalled": "Stallo — nessuna delle due parti può muovere",
    "svd.mode.aria": "Modalità di gioco",
    "svd.mode.bot": "Bot",
    "svd.mode.pnp": "Pass & Play",
    "svd.coin": "COIN FLIP: apre {side}",
    "svd.band.wipe": "ANIENTAMENTO",
    "svd.band.king": "RE CATTURATO",
    "svd.cond.chess.tag": "Scacchi vince se",
    "svd.cond.chess.txt": "Prende tutte le pedine dama",
    "svd.cond.dama.tag": "Dama vince se",
    "svd.cond.dama.txt": "Cattura il Re",
    "svd.new": "Nuova partita",
    "svd.clock.aria": "Orologi",
    "svd.time.label": "Tempo",
    "svd.time.aria": "Controllo del tempo",
    "svd.band.flag": "BANDIERA",
    "svd.status.flag": "{side} vince — bandiera di {loser}!",
    "svd.note":
      "Scacchi: regole standard, arrocco, promozione a donna — niente en passant, niente matto; il Re si cattura. Dama: diagonali, salti, multi-jump, corona in fondo. Il lato sigillato — senza mosse — passa il turno.",

    // Solitario (DR-23)
    "page.aria.spi": "Solitario",
    "spi.pick": "Scegli i mazzi",
    "spi.tier.deck": "Mazzo",
    "spi.tier.decks": "Mazzi",
    "spi.deal": "Distribuisci",
    "spi.hint.1": "1 mazzo · solo picche · spider classico",
    "spi.hint.2": "2 mazzi · picche + cuori",
    "spi.hint.4": "4 mazzi · tutti i semi",
    "spi.found": "Fondazioni {n}/8",
    "spi.newdeal": "Rimescola",
    "spi.stock": "Riserva ×{n}",
    "spi.stock.aria": "Distribuisci una carta per colonna",
    "spi.win": "Otte file complete — hai vinto!",
    "spi.card.aria": "{rank} di {suit}",
    "spi.suit.spades": "Picche",
    "spi.suit.hearts": "Cuori",
    "spi.suit.clubs": "Fiori",
    "spi.suit.diamonds": "Quadri",
    "demo.pick.x": "Livello X",
    "demo.pick.o": "Livello O",
    "demo.pick.bone": "Livello Ossa",
    "demo.pick.blood": "Livello Sangue",
    "demo.aria.x": "Livello X del duello",
    "demo.aria.o": "Livello O del duello",
    "demo.aria.bone": "Livello Osso del duello",
    "demo.aria.blood": "Livello Sangue del duello",
    "demo.status": "Bot che duellano…",
    "demo.stop": "Stop",

    // coin flip + high score moment
    "coin.pick": "Scelgo chi apre…",
    "coin.start": "Apre {p}!",
    "score.moment": "Nuovo record! {n} — scrivi le iniziali:",
    "score.initials": "Le tue iniziali",

    // scores page + board
    "scores.title": "Punteggi",
    "scores.aria": "Punteggi",
    "scores.card.aria.ttt": "Migliori punteggi di Tris",
    "scores.card.aria.cf4": "Migliori punteggi di Forza 4",
    "scores.card.aria.oth": "Migliori punteggi di Othello",
    "scores.card.aria.zom": "Migliori punteggi di Zombie City Sweep",
    "scores.card.aria.serp": "Migliori punteggi di Serpenti",
    "scores.card.aria.svd": "Migliori punteggi di Scacchi vs Dama",
    "scores.reset.aria.ttt": "Azzera i punteggi di Tris",
    "scores.reset.aria.cf4": "Azzera i punteggi di Forza 4",
    "scores.reset.aria.oth": "Azzera i punteggi di Othello",
    "scores.reset.aria.zom": "Azzera i punteggi di Zombie City Sweep",
    "scores.reset.aria.serp": "Azzera i punteggi di Serpenti",
    "scores.reset.aria.svd": "Azzera i punteggi di Scacchi vs Dama",
    "scores.empty": "Ancora nessun punteggio — gioca un round per aprire la classifica.",
    "board.empty": "Ancora nessun punteggio — chiudi un round per vendere la classifica.",

    // history page
    "hist.title": "Storico partite",
    "hist.aria": "Storico partite",
    "hist.clear": "Svuota storico",
    "hist.empty": "Nessuna partita — gioca un round per costruire lo storico.",
    "hist.won": "{name} ha vinto",
    "hist.xwin": "Vince X",
    "hist.owin": "Vince O",
    "hist.draw": "pareggio",
    "hist.row.aria": "Replay di {game} del {time}",
    "hist.moves": "{n} mosse",

    // footer + dock
    "foot.line1": "Solo locale · niente account · niente tracker · il cabinetto è della brancata",
    "foot.line2": "© 2026 BRUTEST — fatto di ossa, CSS e cattive decisioni",
    "foot.icons": "Icone: contributor di game-icons.net — CC BY",
    "foot.links.aria": "Contatti",
    "dock.aria": "Dock del cabinetto",
    "dock.home": "Cabinetto",
    "dock.home.aria": "Torna al cabinetto",
    "dock.ledger": "Registro",
    "dock.ledger.aria": "Apri lo storico partite",
    "dock.sound": "Suono",
    "dock.sound.aria": "Silenzia tutto l'audio",
    "dock.sound.aria.on": "Riattiva l'audio",
    "dock.music": "Musica",
    "dock.music.aria": "Spegni la musica",
    "dock.music.aria.on": "Accendi la musica",

    // contract fixture (S-2 high-score messages)
    "hs.msg": "{n} cranî raccolti",

    // S-2 sweep — achievements, season, daily modes, rival, doc title
    "ach.first-win.name": "Prima Vittoria",
    "ach.first-win.desc": "Vinto il tuo primo round",
    "ach.streak-x3.name": "Serie x3",
    "ach.streak-x3.desc": "Tre vittorie di fila",
    "ach.win-each-game.name": "Maestro di Gioco",
    "ach.win-each-game.desc": "Vinto in tutti e tre i giochi",
    "ach.daily-complete.name": "Tigna Quotidiana",
    "ach.daily-complete.desc": "Completata una sfida giornaliera",
    "ach.play-3-days.name": "Cliente Assiduo",
    "ach.play-3-days.desc": "Giocato tre giorni di fila",
    "ach.aria.unlocked": "{name} — sbloccato",
    "ach.aria.locked": "{name} — bloccato",
    "season.line": "Stagione {id} · Campione: {champion}",
    "season.none": "Ancora nessun campione",

    // DR-20 S-3: saluto con cartello + lapide del campione
    "greet.sign": "Bentornato, {name}",
    "hub.tomb.aria": "Lapide del campione",
    "hub.tomb.title": "Il riposo del campione",
    "hub.tomb.tag": "stagione",
    "tomb.week": "Campione della settimana {week}",
    "tomb.soil": "Terra fresca — ancora nessun campione",
    "tomb.tap": "Tocca per l'epitaffio di {name}",
    "tomb.epitaph.title": "Epitaffio",
    "tomb.close": "Chiudi",
    "tomb.best": "record",
    "tomb.nostats": "Nessun punteggio — sepolto in gloria",
    "epitaph.1": "Camminò perché noi potessimo correre. Soprattutto rotolò.",
    "epitaph.2": "Perse la testa — e finalmente partì in anticipo.",
    "epitaph.3": "Mangiato dall'esercito che una volta comandava.",
    "epitaph.4": "R.I.P. — resta primo da sei piedi di profondità.",
    "epitaph.5": "Due dita in meno, una corona in più.",
    "epitaph.6": "Sepolto con la sua corona. La marcescenza prese il resto.",
    "epitaph.7": "Un degno campione. La nebbia lo voleva di più.",
    "epitaph.8": "Il suo punteggio resiste. La sua schiena no.",
    "epitaph.9": "Qui giace il migliore della settimana. La settimana fu crudele.",
    "epitaph.10": "Si scavò la tomba da solo. Il più coraggioso dei morti.",
    "mode.hvh": "Uomo contro Uomo",
    "lbl.rival": "Rivale",
    "doc.title": "BRUTEST — Arcade zombie",
  },
};

// ---- Language store ----

// Resolve a storage that silently no-ops when localStorage is unavailable
// (Node/tests or blocked browser storage), mirroring identity.js.
function defaultStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

/**
 * Browser-language default: navigator.language starting "it" (any case, any
 * region) -> "it"; anything else (incl. empty/undefined) -> "en".
 */
export function detectLang(nav) {
  return typeof nav === "string" && nav.toLowerCase().startsWith("it") ? "it" : "en";
}

/** Active language: stored explicit choice wins; else browser default. */
export function getLang() {
  if (memoryLang) return memoryLang;
  const storage = defaultStorage();
  let stored = null;
  try {
    stored = storage ? storage.getItem(LANG_KEY) : null;
  } catch {
    stored = null;
  }
  if (stored === "it" || stored === "en") return stored;
  const nav = typeof navigator !== "undefined" ? navigator.language : undefined;
  return detectLang(nav);
}

const listeners = new Set();

// In-memory fallback for blocked-storage browsers (and Node): the last explicit
// choice for this session when the write could not be persisted. Cleared as
// soon as a persist succeeds, so storage stays the source of truth.
let memoryLang = null;

/**
 * Set the language, persist it, update <html lang>, and notify subscribers.
 * No reload — callers repaint via onLangChange.
 */
export function setLang(next) {
  const lang = next === "it" ? "it" : "en";
  const prev = getLang();
  const storage = defaultStorage();
  let persisted = false;
  try {
    if (storage) {
      storage.setItem(LANG_KEY, lang);
      persisted = true;
    }
  } catch {
    // persist failed; the in-memory value still applies for the session
  }
  memoryLang = persisted ? null : lang;
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = lang;
  }
  if (lang !== prev) {
    for (const fn of [...listeners]) fn(lang);
  }
  return lang;
}

/** Translate. Active language -> EN fallback -> the key itself. */
export function t(key, vars) {
  const lang = getLang();
  let value = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
  if (vars) {
    value = value.replace(/\{(\w+)\}/g, (match, name) =>
      name in vars ? String(vars[name]) : match,
    );
  }
  return value;
}

/** Subscribe to language changes (chrome repaint). Returns unsubscribe fn. */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}