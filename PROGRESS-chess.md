# PROGRESS: Gambit (chess) upgrade

Run it: `npm install` then `npm run dev`, open http://localhost:5180/topics/logic.html and press "Open interactive".
Branch preview (Cloudflare): https://claude-chess-upgrade.physics-revision-hub.pages.dev/topics/logic

## What was boring or broken (playtest on the live site + code read)
- Bot could sit frozen for up to a minute after your move while it waited for the move-rating animation
- No premoves, so blitz felt sluggish
- Pieces popped in one by one on a slow connection
- Friend games could hang on 0:00 if the other tab died (only the flagged player's tab ended the game)
- Bot games had no clock option at all, and bots never said anything during the game
- Mistakes showed a label but never the better move
- Nothing to do except full games: no puzzles, no streaks, no titles
- Tapping a selected piece again didn't put it down

## Done
- Bot replies: waits at most 3 s for your move's rating (was up to 60 s), plays fast when its own clock is low; if Stockfish fails to rate a move it carries on instead of hanging
- Premoves vs bots: queue one move while the bot thinks (purple squares), it fires the instant the bot moves if still legal, auto-queens, right-click cancels
- Timed bot games: Relaxed, 10 min, 5|3, 3|2, 1|1. Clocks pause during cutscenes so they never cost you time. Bot flagging gives you the win
- Bot chat: speech bubbles with per-bot personalities reacting to your brilliants, blunders, their checks and big captures (throttled so it doesn't spam)
- Green arrow shows the best move whenever you view an inaccuracy, mistake, miss or blunder
- Rating titles (Novice → Grandmaster) next to your rating, win streaks with 🔥 and bonus coins from 3 in a row
- Friend games: if the opponent's clock hits 0 and their tab doesn't report it, your side claims the win after 3 s grace
- All 12 piece images preload at startup
- Tap a selected piece again to deselect it; squares now have labels (screen readers + automated tests can click them)
- **Puzzles tab**: their mistake plays, you find the punishment. Wrong move flashes red and undoes, hint (piece, then square), solution replay, skip. Separate puzzle rating (Elo vs the puzzle's rating), solved count, streak coins. Eval bar hidden so it can't give the answer away
- **Puzzle Rush**: 3 minutes, 3 strikes, puzzles get harder as you go, no repeats in a run, personal best saved, coins per solve + bonus for a new best
- **Round 2 (after "keep going")**
  - 193 puzzles now (was 83), 104 of them multi-move combos where you have to find 2 or 3 moves in a row
  - Board themes: Green, Wood, Ocean, Grape, Ice, Coral (🎨 button, remembered per device)
  - Game review: advantage graph (tap it to jump to a move), "you played like a ~X" estimate, and Key moments with your worst mistakes
  - "Fix it": replays the position before a mistake as a mini puzzle so you can find the move you missed, then takes you back to the review (bot games, not rated)
  - Two new bots: Mirror Mia (550, copies your moves when she can, so you can bait her) and Chaos Carl (1150, throws captures and checks at you)
  - Premoves in friend games too
  - Phone layout: tighter spacing, no sideways scrolling during the effects, eval number fits, chat bubble sits under the player bar, the page no longer jumps when you tap things, and starting a game or puzzle scrolls up to the board
- Saves: new fields live in the account's chess data (`streak`, `bestStreak`, `puzzle: {rating, solved, tried, streak, rushBest}`), added safely so old saves keep working. Puzzles you've seen are kept in localStorage so you don't get repeats

## Creative decisions
- Puzzle rating starts at 800 and is separate from game rating, like chess.com
- Rush is 3 min / 3 strikes (the chess.com classic) rather than survival
- Bot lines are short and in character (Pip is clueless, Knox is fork-obsessed, Singularity is cold)

## Verified by actually playing (cloud browser on the branch preview)
- Round 2, at phone width (500px): picked Mirror Mia, she mirrored e5 and Qh4 as expected; resigned, review showed accuracy, the advantage graph and a Key moment for 3.a3; Fix it loaded the position, Qxh4 solved it, Back to review restored the game; theme button cycled Green → Wood → Ocean; picking a bot and starting a game kept the page in place then scrolled to the board
- All 193 puzzles replayed through chess.js to check every move is legal
- 3|2 game vs Pip: moves, bot replies in about a second, clocks tick with increment, check bubble ("Knock knock."), premove discarded correctly when the bot's check made it illegal, best-move arrow showed on an inaccuracy
- Puzzles: wrong move went red and undid, right move solved it, rating went 800 → 778 for a solve-after-retry, rating persisted after going back to the menu
- Rush: timer counts down, strike shows, stop shows the result card
- `npx vite build` passes

## Known limitations
- 193 puzzles, auto-generated from Stockfish self-play (no access to a real puzzle database from here). Mostly "win material" with 24 mates. Add more with `MULTI=1 node tools/chess_puzzles.mjs <count> <out.json>` (multi-move only, about 2 a minute per process) or without MULTI for quicker one-movers, then merge into src/games/gambit/puzzles.json
- Puzzle ratings are estimates from engine depth and eval swing, not crowd-sourced, so some will feel over or under rated
- Friend-game premoves are coded the same way as bot premoves but weren't tested live with two people
- Fix it only works for bot games (friend games don't have engine ratings for every move)
- The "you played like a ~X" number is a rough guess from accuracy, not a real rating
- Board colours only, no alternative piece sets yet. Sounds were already in and weren't changed
- Phone testing was at 500px wide in a desktop browser (the narrowest it goes), not on a real phone
- Couldn't test on a real Chromebook or touch screen; drag-and-drop premoves were only tested with clicks
- Shared code (`src/core/*`) untouched
