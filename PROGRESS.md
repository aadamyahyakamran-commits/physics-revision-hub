# PROGRESS

Run it: `npm install`, then `npm run dev` → http://localhost:5180 (if another project is using that port: `npx vite --port 5190`)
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

## Done: "one more go" (24 December)

Asked for: the old chessboard back, jets that are easier to fly, games that are harder to put down.

**Every game now has a short run you can restart at once** (src/core/run.js)
- Same shape each time: play a few minutes, pick one of three upgrades as you go, lose, see how close you were to your best, press Space.
- Best runs go on an online table per game when you're signed in. They sit in the existing `records` collection, so the Firestore rules didn't change.
- One unlock road across all five games: a reward at 20 of the first 50 levels (paints, tracers, boards, gun skins, dark matter). The next one is shown on every results screen.
- Kept out on purpose: punishments for missing a day, paid loot, anything that takes progress away.

**Chess**: the flat green board is the default again. 3D is a button and isn't downloaded unless it's chosen. Puzzle Rush (3 minutes, 3 lives, streaks add time). After beating a bot the main button is the next bot. Ocean, rosewood and frost boards unlock.

**Jets**: Easy flying is the default. Point the mouse and the jet goes there; it can't stall or hit the ground, flares go off by themselves, and holding E chases the nearest enemy. Pro has the old full controls. You start next to a fight. Kills give salvage, salvage gives levels, levels give upgrades (13 of them) without leaving the air. Bots get better or worse with how you're doing.

**Racer**: Rush, the new default. An endless ring road full of traffic: pass close for points and nitro, chain passes for a multiplier, smash through cars on nitro, three hits and it's over. 11 upgrades. Races, Grand Prix, Time Trial and rooms are still there.

**Shooter**: Overrun, the new default. Waves of grunts, blades, heavies and snipers with a boss every fifth, 17 perks to stack. Aim assist against bots (never against real players), on by default because a trackpad is hard to aim with; the switch is in Settings and on the pause screen. Fixed an old bug where the katana lunge could throw someone out of the map. The other modes are still there.

**Clicker**: faster start, weak spots on the star that chain, a mutation to pick at each star stage, comets twice as often, first supernova in the first session instead of after hours. Old saves carry over.

**Also fixed**: in the jets, when the host left the next player could end up alone offline; in race rooms the results could say "You win" to whoever came second.

## Done: the earlier December rework

**Shared by every game** (src/core)
- `post.js`: one small post-processing chain (bloom, tone mapping, grade, edge smoothing, speed blur). It lowers and raises the 3D resolution by itself to hold the frame rate. The HUD always stays sharp.
- `audio.js`: all sounds and music are generated and pre-rendered, nothing is downloaded. Music has layers that come in when things get tense. Effects and music have separate sliders.
- `progress.js`: one player level across all games, plus five daily challenges (200 XP and 75 coins each).
- `shell.js`: full-screen games with a slim bar (home, challenges, coins, level, sound, fullscreen), level-up pop-ups, controller support.

**Shooter**: each soldier is one draw call; ray casts use a grid; bots think in turns. New HUD, minimap, medals, killcam, killstreak rewards, Gun Game mode, layered gun sounds, menu on the real map.

**Racer**: races against five rivals who drive a racing line, block, get shoved and make up ground. Five-track Grand Prix with points. Nitro (filled by drifting and slipstreaming), drift scoring, perfect starts, guard rails on all but the Hard tracks, a run-off after the line. New city drawn in a shader with lit rooms, wet roads that mirror it, a different sky and weather per track. New car model (tools/car_build.py). Time Trial has no nitro so the old records still count.

**Jets**: new 36 km island world, eroded and sun-lit offline (art/world/*.c), with sea, coasts and clouds in shaders. GPU smoke and fire. Far jets are one mesh. Clean HUD, new hangar, scoreboard, killcam on whoever got you, ace bots worth a bounty, multi-kill medals.

**Clicker**: 3D star that reacts where you hit it and changes through six stages up to a black hole. Machines you buy appear in orbit. Overcharge, lucky hits, 28 goals, 10 permanent perks bought with dark matter, animated supernova. Old saves carry over.

**Chess**: optional 3D board and Staunton set (tools/chess_build.py). Puzzles made for this site by running Stockfish over its own games (tools/puzzles.mjs) with a puzzle rating and streaks. A sentence on why a move was bad, an arrow for the better one, a graph of the whole game, a 3D checkmate scene, a bot ladder. The per-rating flying-piece animations are on the 2D board; the full-screen Brilliant and Great scenes play on both.

## Done earlier and still in place
- Topic pages open on revision notes; a game loads when you press "Open interactive".
- Google sign-in and cloud saves (Firebase project `physics-hub-aadam`), racing leaderboard.
- Rooms go through a WebSocket relay (`rooms-worker/`, live at dezmos.org/rooms/*), with peer-to-peer as a backup. Redeploy with `cd rooms-worker && wrangler deploy`.
- Chess falls back to a small JavaScript engine where WebAssembly is switched off (the managed Chromebook).
- `/check.html` tests what a device or network blocks.

## Checked by running it (real Chrome on the PC)
Speed with JavaScript compiling switched off and the CPU slowed 2.5×, to imitate the managed Chromebook, Low graphics, 1366×768:

| Screen | fps |
|---|---|
| Shooter, Overrun with 8 enemies | 76 |
| Racer, Rush | 152 |
| Racer, race with five rivals | 90 |
| Jets, in a fight | 80 |
| Clicker | 199 |
| Chess, Puzzle Rush | 111 |

The jets still have the odd hitch of just under a tenth of a second.

- Every game: menu, a full run in the new mode, upgrade cards, results, instant restart, and the older modes, with no page errors.
- Two browsers over the live relay: shooter (team match, positions, kill, respawn, host leaving), racer (lobby, start, positions, result order), jets (see each other, hits, kills, host leaving and coming back), chess (join, moves both ways).
- Jets on Easy with a test player that only holds E and Space: 10 to 13 kills in about a minute, never below 58 m when diving at the ground.
- Overrun and Rush were tuned with simulated players of three skill levels, not with people.
- Racer: two full races driven by a test bot, and a Grand Prix clicked through to the end by skipping each race to its last few metres.
- Chess: castling, en passant and promotion in both views, dragging in 3D, puzzles, checkmate, review.
- Controller in shooter, racer and jets, using a simulated pad.
- Clicker: all six stages, comet, supernova, old-save loading path.

## Not checked
- **The real Chromebook.** The numbers above only imitate its processor. Its graphics chip is far weaker than the PC's; from GPU timings I expect the games to hold up because the resolution adjusts itself, but that's an estimate.
- **How it sounds.** Everything plays without errors, but I can't hear it. Volumes and the music may need changing.
- A physical controller, touch screens, and more than two people in one room.
- The online best-run tables with a signed-in account. Guests see their own best only.
- Whether people really do find it harder to put down. That needs your testers.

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
