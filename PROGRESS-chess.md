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
- Saves: new fields live in the account's chess data (`streak`, `bestStreak`, `puzzle: {rating, solved, tried, streak, rushBest}`), added safely so old saves keep working. Puzzles you've seen are kept in localStorage so you don't get repeats

## Creative decisions
- Puzzle rating starts at 800 and is separate from game rating, like chess.com
- Rush is 3 min / 3 strikes (the chess.com classic) rather than survival
- Bot lines are short and in character (Pip is clueless, Knox is fork-obsessed, Singularity is cold)

## Verified by actually playing (cloud browser on the branch preview)
- 3|2 game vs Pip: moves, bot replies in about a second, clocks tick with increment, check bubble ("Knock knock."), premove discarded correctly when the bot's check made it illegal, best-move arrow showed on an inaccuracy
- Puzzles: wrong move went red and undid, right move solved it, rating went 800 → 778 for a solve-after-retry, rating persisted after going back to the menu
- Rush: timer counts down, strike shows, stop shows the result card
- `npx vite build` passes

## Known limitations
- Only 83 puzzles so far, auto-generated from Stockfish self-play, mostly "win material" one-movers with a few mates. Regenerate or add more with `node tools/chess_puzzles.mjs <count> <out.json>` (needs the npm `stockfish` package, about 5 puzzles a minute per process)
- Puzzle ratings are estimates from engine depth and eval swing, not crowd-sourced, so some will feel over or under rated
- Premoves only in bot games (friend games would need the other player's latency handled)
- Couldn't test on a real Chromebook or touch screen; drag-and-drop premoves were only tested with clicks
- Shared code (`src/core/*`) untouched
