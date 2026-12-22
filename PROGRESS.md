# PROGRESS

Run it: `npm install`, then `npm run dev` → http://localhost:5180
Live: https://dezmos.org (Cloudflare Pages) and https://aadamyahyakamran-commits.github.io/physics-revision-hub/ (GitHub Pages). Both deploy on a push to `master`.

Older notes (previous versions of each game) are in this file's git history.

## The five games

| Page | Game | Code |
|---|---|---|
| topics/fields | Rift Protocol, shooter | src/games/rift |
| topics/logic | Gambit, chess | src/games/gambit |
| topics/motion | Velocity Line, racer | src/games/velocity |
| topics/stellar | Starforge, clicker | src/games/starforge |
| topics/aero | Skyfront, jets | src/games/skyfront |

## Done: the December rework

**Shared by every game** (src/core)
- `post.js`: one small post-processing chain (bloom, tone mapping, grade, edge smoothing, speed blur). It lowers and raises the 3D resolution by itself to hold the frame rate. The HUD always stays sharp.
- `audio.js`: all sounds and music are generated and pre-rendered, nothing is downloaded. Music has layers that come in when things get tense. Effects and music have separate sliders.
- `progress.js`: one player level across all games, plus five daily challenges (200 XP and 75 coins each).
- `shell.js`: full-screen games with a slim bar (home, challenges, coins, level, sound, fullscreen), level-up pop-ups, controller support.

**Shooter**: each soldier is one draw call; ray casts use a grid; bots think in turns. New HUD, minimap, medals, killcam, killstreak rewards, Gun Game mode, layered gun sounds, menu on the real map.

**Racer**: races against five rivals who drive a racing line, block, get shoved and make up ground. Five-track Grand Prix with points. Nitro (filled by drifting and slipstreaming), drift scoring, perfect starts, guard rails on all but the Hard tracks, a run-off after the line. New city drawn in a shader with lit rooms, wet roads that mirror it, a different sky and weather per track. New car model (tools/car_build.py). Time Trial has no nitro so the old records still count.

**Jets**: new 36 km island world, eroded and sun-lit offline (art/world/*.c), with sea, coasts and clouds in shaders. GPU smoke and fire. Far jets are one mesh. Clean HUD, new hangar, scoreboard, killcam on whoever got you, ace bots worth a bounty, multi-kill medals.

**Clicker**: 3D star that reacts where you hit it and changes through six stages up to a black hole. Machines you buy appear in orbit. Overcharge, lucky hits, 28 goals, 10 permanent perks bought with dark matter, animated supernova. Old saves carry over.

**Chess**: 3D board and Staunton set (tools/chess_build.py), or a 2D board in four styles; the button is in the menu and in the game. Puzzles made for this site by running Stockfish over its own games (tools/puzzles.mjs) with a puzzle rating and streaks. A sentence on why a move was bad, an arrow for the better one, a graph of the whole game, a 3D checkmate scene, a bot ladder. The per-rating flying-piece animations are on the 2D board; the full-screen Brilliant and Great scenes play on both.

## Done earlier and still in place
- Topic pages open on revision notes; a game loads when you press "Open interactive".
- Google sign-in and cloud saves (Firebase project `physics-hub-aadam`), racing leaderboard.
- Rooms go through a WebSocket relay (`rooms-worker/`, live at dezmos.org/rooms/*), with peer-to-peer as a backup. Redeploy with `cd rooms-worker && wrangler deploy`.
- Chess falls back to a small JavaScript engine where WebAssembly is switched off (the managed Chromebook).
- `/check.html` tests what a device or network blocks.

## Checked by running it (real Chrome on the PC)
Speed with JavaScript compiling switched off and the CPU slowed 2.5×, to imitate the managed Chromebook, Low graphics, 1366×768:

| Game | Before | Now |
|---|---|---|
| Shooter | 35 fps | 82 fps |
| Racer | 129 fps | 100 fps (now with five rivals and reflections) |
| Jets | 24 fps | 154 fps |
| Clicker | 1273 fps (flat 2D) | 589 fps (full 3D) |
| Chess | not measured | 342 fps in the menu, draws nothing while you think |

- Every game: menu, play, death or finish, results, on Low and High or Medium, with no page errors.
- Two browsers over the live relay: shooter (team match and Gun Game), racer (lobby, start, positions, result), jets (see each other, hits, kills), chess (join, moves).
- Racer: two full races driven by a test bot, and a Grand Prix clicked through to the end by skipping each race to its last few metres.
- Chess: castling, en passant and promotion in both views, dragging in 3D, puzzles, checkmate, review.
- Controller in shooter, racer and jets, using a simulated pad.
- Clicker: all six stages, comet, supernova, old-save loading path.

## Not checked
- **The real Chromebook.** The numbers above only imitate its processor. Its graphics chip is far weaker than the PC's; from GPU timings I expect the games to hold up because the resolution adjusts itself, but that's an estimate.
- **How it sounds.** Everything plays without errors, but I can't hear it. Volumes and the music may need changing.
- A physical controller, touch screens, and more than two people in one room.

## Known limitations
- These are browser games built to run on a cheap Chromebook, so not literally AAA: no motion capture, voice acting or story.
- Rivals in the racer follow a line rather than using the player's full car physics.
- Controllers work in the shooter, racer and jets. Chess and the clicker are mouse and keyboard.
- Jets have no touch controls.
- The shooter's old compass and suit panels were removed on purpose to clear the screen.
- Hits are decided by the shooter's browser, so there's no cheat protection. If a host leaves a shooter or race room, that match ends; the jets' world hands over to someone else.
- The relay is on Cloudflare's free plan: about 100k requests a day.
- Racer ghosts are saved per browser. The backup chess engine is about club level.
- School filters: no guarantee either way.

## Broken
- Nothing known.
