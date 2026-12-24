# PROGRESS

Run it: `npm install`, then `npm run dev` → http://localhost:5180 (if another project is using that port: `npx vite --port 5190`)
Live: https://dezmos.org (Cloudflare Pages) and https://aadamyahyakamran-commits.github.io/physics-revision-hub/ (GitHub Pages). Both deploy on a push to `master`.

Older notes (previous versions of each game) are in this file's git history.

## The six games

| Page | Game | Code |
|---|---|---|
| topics/fields | Rift Protocol, online shooter | src/games/rift |
| topics/forces | Apex GP, realistic single-seater racing | src/games/apex |
| topics/motion | Velocity Line, arcade racer | src/games/velocity |
| topics/aero | Skyfront, jets | src/games/skyfront |
| topics/stellar | Starforge, clicker | src/games/starforge |
| topics/logic | Gambit, chess | src/games/gambit |

## Done: Breach goes indoors, Miami for Royale (25 December, later)

Asked for: Breach more like SANGUINE and Siege (indoors, tight rooms mixed with big ones, modern maps, starting with a datacenter), Miami for Royale with an interior in every building, more maps for both, and graphics like SANGUINE's that still run smoothly on a Chromebook. SANGUINE was only a look reference. None of its code, maps, models, names or HUD is used.

**Breach: two new indoor maps**
- **Datacenter**: tall server halls with walkways, low corridors, offices, a battery room, a loading dock.
- **Terminal**: an airport at night. Check-in, security, a baggage hall, lounges, a control room.
- The first map is picked at random online, then everyone votes. Practice has a map picker.
- Terrace is an Arena map now, it no longer comes up in Breach.

**Breach: how it plays now**
- Thin walls and window boards break. Bullets go through thin walls at 70% damage.
- Defenders get two steel plates a round to cover a wall. Attackers get one charge that blows a wall open, plated or not. Both on F.
- Q and E lean. Abilities moved to G and T in Breach only.
- Slower and tenser: a headshot from a player kills, shooting from the hip is loose, aiming is tight.
- Bots plate walls, smash boards and blow their own way in.

**Royale: Miami**
- 256 m of streets, beach, hotels, shops, a nightclub, an office tower, a building site and villas. You can go inside every building on the map, upstairs too, and most roofs. The low-detail skyline across the water is scenery.
- Online starts on Miami or the Island at random, then a vote.

**Fixed on the way**
- Online Breach was broken from round 2 for everyone except the host: the "new round" message was being thrown away. This was live since the last update. Seven rounds with a side swap now match on both screens.
- Damage you deal to other real players and to the host's bots now counts on the scoreboard.

**How it's built**
- Indoor maps: `tools/rift/datacenter.py` and `terminal.py` on top of `inkit.py`, `inprops.py`, `realtex.py`. Light is ray-traced offline by `bake2.c` (gcc line at the top of the file). Drawn by `indoor.js`, breakable walls in `walls.js`.
- Miami: `tools/rift/miami.py` on top of `city.py`, drawn by `openmap.js`. Full bake is about 8 minutes, `python3 miami.py fast` for a quick look.
- Run `tools/rift/squeeze.py` after any bake. It gzips the map files, which makes them about five times smaller.

**Checked**
- Three real browsers on Terminal, Datacenter and Miami: walls, plates, charges, leaning, loot, kills, late joiners, the vote, and the host leaving mid-match.
- Whole matches simulated with bots on all three maps.
- Low quality, JavaScript JIT off, processor slowed 2.5x, on the PC: Datacenter 114 fps, Terminal 117 fps, Miami 69 to 81 fps depending on where you stand.

**Known limitations**
- Not tried on the real Chromebook. Its graphics chip is far weaker than the PC's. Low drops its resolution by itself if it struggles.
- Only marked walls break, not every wall, and floors and ceilings don't.
- No drones, cameras or rappelling.
- Furniture in Miami is simple, and the insides of buildings only draw when you're within 30 m on Low.
- Royale still has no ammo to collect, no teams and no vehicles. Cars are cover.
- First-person arms are still the older gauntlet model.
- Sound was not listened to.

## Done: the shooter rebuilt round Valorant and Fortnite (25 December, earlier)

Asked for: the shooter modelled on Valorant and Fortnite, no building, just the movement, base mechanics and vibe. Everything in it is original: no Epic or Riot characters, maps, names or art.

**Three online queues, each with its own public servers**
- **Royale** (Fortnite side): third person. Drop from an airship, glide in, loot guns in five rarities from chests and the floor, shields and medkits, a storm that closes in five steps, last one standing. 16 seats, bots in the empty ones.
- **Breach** (Valorant side): first person 5v5. Buy phase with credits, two sites, set or shut down the Core, one life a round, sides swap after round 4, first to 5.
- **Arena**: team deathmatch, gun game and free for all with fast respawns, on the old maps plus Terrace.

**Shared**
- Six new agents with original outfits. Two abilities each, plus an ultimate on Z that charges with time and kills.
- Sprint with stamina, slide, mantle, wading. Recoil climbs then sways in a fixed pattern. Guns are accurate when you stop.
- Two new outdoor maps: the Island (256 m, seven places, houses you can enter) and Terrace.
- Bots buy, set and shut down the Core, loot, heal, and run from the storm.

**How it's built**
- Agents: `tools/rift/agents.py` + `agent_specs.py` (Blender as a Python module), then `pack.py`. Drawn and animated by `src/games/rift/chars.js`.
- Maps: `tools/rift/terrace.py` and `island.py`, lit offline by `bake.c` (build it with the gcc line at the top of the file). Drawn by `openmap.js`, terrain in `terrain.js`.
- Rules: `breach.js`, `royale.js`. HUD for both: `modehud.js`.

**Checked**
- Three real browsers in one Breach match and one Royale match: same clock, loot, chests, guns and kills on all of them, and both carried on after the host closed the tab.
- Whole matches of every mode simulated with bots.
- Low quality with JavaScript JIT off: Breach 116 fps, Royale 87 fps (on the PC, processor slowed 2.5x).

**Known limitations**
- Not tried on the real Chromebook. Its graphics chip is far weaker than the PC's; Low drops its resolution by itself if it struggles.
- Royale has no ammo to collect, no teams and no vehicles. Guns reload from an endless reserve.
- Dropped guns can't be picked up in Breach.
- First-person arms are still the older gauntlet model, recoloured per agent.
- Sound was not listened to.

## Done: PvP shooter, plain chess, Apex GP (24 December, later)

Asked for: PvP in the shooter, chess put back to normal chess, the racer kept, and a second racer that's realistic F1 with very good graphics.

**Shooter: online PvP is now the main thing**
- PLAY ONLINE puts you straight into a public match: up to 10 people, bots fill the empty seats and leave as people join. Everyone votes on the next map between matches.
- If the person hosting leaves, someone else takes over and the score is kept.
- Rating (Bronze to Apex) with an online table. Name box on the menu. Public servers only allow ready-made chat lines.
- Practice (bots, Overrun) and Friends (private room, no bots, so two people is a 1v1) are separate tabs.
- Relay change: a plain GET on a room returns how many people are in it. Already deployed.

**Chess**: put back to how it was before the extras. Flat green board, bots, play a friend, move ratings. Puzzle Rush, the 3D board and the unlockable boards are gone.

**Apex GP** (topics/forces)
- One made-up circuit (3.9 km, 13 corners), 11 made-up teams with their own colours, 15 rivals. Real F1 names, logos and liveries were left out on purpose.
- Grand Prix (3, 5 or 10 laps, five red lights, slipstream, DRS, boost battery, tyre wear, pit stops with a crew, track limits, damage) and Time Trial (your ghost, splits, online table).
- The car is a two-axle grip model run 240 times a second: downforce, weight transfer, braking and turning sharing the same grip.
- Three levels of help. Easy brakes and follows the road, the arrows choose where on the road you are, and it puts you back if you get stuck. Normal: you brake and steer, no spinning. Pro: nothing.
- Dusk, night and golden hour, dry or wet. Four cameras, including a cockpit with a working screen on the wheel.
- Graphics: the car was built and shaded in Blender; the light on the whole circuit was ray-traced offline (tools/gp/bake.py) and is stored as pictures, so it costs almost nothing to draw. Every person in the near stands is drawn upright from the camera's side, the rooms over the garages have depth, and High adds motion blur and live reflections.
- 6.9 MB of files, only downloaded when you open that page.
- Rebuild the files: `tools/gp/` (car_build.py and bake.py need Blender, the rest is Python).

## Done: "one more go" (24 December, earlier)

- Every game has a short run you can restart at once (src/core/run.js), with upgrade picks and an online best-run table. One unlock road across the games. No punishment for missing a day, no paid loot.
- Jets: Easy flying is the default. Point the mouse and the jet goes there. Pro has the full controls.
- Racer: Rush, an endless traffic run, is the default. Races, Grand Prix, Time Trial and rooms are still there.
- Shooter: Overrun waves with 17 perks (now under Practice). Aim assist against bots only, never against people.
- Clicker: faster start, weak spots, mutations, first supernova in the first session.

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
| Apex GP, 16 cars at the start, dry | 105 |
| Apex GP, the same in the wet | 101 |
| Shooter, online match full of bots | 82 |
| Racer, Rush | 152 (earlier today) |
| Racer, race with five rivals | 90 (earlier today) |
| Jets, in a fight | 80 (earlier today) |
| Clicker | 199 (earlier today) |

- Shooter PvP, three and four browsers over the live relay: joining, bots stepping out, positions agreeing, shots and kills between players, the host closing the tab with the score kept, voting, the next map loading.
- Apex GP: full 3 and 5 lap races by two test drivers at Club and Pro, wet and dry, results, Space to go again; a pit stop; Time Trial with a new best, ghost and split times; pause, changing help, camera and reset keys; all four cameras; all three times of day. No page errors.
- Chess on the live site: 32 half-moves against a bot, and a friend room played to checkmate with both boards agreeing.
- All six pages open on both live addresses with no errors, and two browsers met in the same live shooter match.
- Apex GP handling, simulated: on Easy, mashing the arrow keys at random for five laps never spun or left the road. On Normal, a simulated keyboard player with 0.15 s reactions lapped without spinning. On Pro the same player spun often, which is what Pro is for.

## Not checked
- **The real Chromebook.** The numbers above only imitate its processor. Its graphics chip is far weaker than the PC's. The resolution adjusts itself, but that's an estimate.
- **How it sounds.** Everything plays without errors, but I can't hear it. The engine note in Apex GP may need work.
- A physical controller, touch screens, and more than four people in one match.
- The online tables with a signed-in account.
- Whether people find the games fun. That needs your testers.

## Known limitations
- Browser games built to run on a cheap Chromebook, so not literally AAA or a full simulator.
- Apex GP has one circuit and no online racing yet. Rivals follow a line at the speed the car can carry, not the full physics you drive with. Pit stops drive themselves.
- Very little traffic means a shooter match is mostly bots until people join.
- Hits are decided by the shooter's browser, so there's no cheat protection.
- Rivals in the arcade racer also follow a line. If a host leaves a race room, that race ends.
- Controllers work in the shooter, both racers and the jets. Jets and Apex GP have no touch controls.
- The relay is on Cloudflare's free plan: about 100k requests a day.
- Racer ghosts are saved per browser. The backup chess engine is about club level.
- School filters: no guarantee either way.

## Broken
- Nothing known.
