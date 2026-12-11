# PROGRESS

Run it: `npm install` then `npm run dev` → http://localhost:5180

## Done
- **Hub**: new hex logo (atom/physics look removed), Blender key art and fresh screenshots on the cards, stats, coin wallet, account menu (Google sign-in button, local profiles, rename).
- **Accounts**: one save per account across all games. Firebase Google sign-in + Firestore when configured, local profiles otherwise. Guest progress carries over on first Google sign-in.
- **Rift Protocol (shooter)**:
  - Agents are now modelled in Blender: rigged armoured soldiers with curved armour plates, helmets with glowing visors, backpacks, and per-agent kit (Volt antenna and fins, Wraith hood and cape, Bastion dome helmet and pauldrons, Hawk crest and goggles, Pulse halo and medic cross, Blaze horns and vents). Team colour on the glow strips. Procedural run, crouch, slide, jump, aim and death poses on the real bones.
  - 13 guns and melee weapons modelled in Blender with rails, optics, removable mags and accent lights; skins paint the gun body. First person uses modelled armoured gauntlets.
  - Three light-baked indoor maps: Facility, Reactor, Metro (details below).
  - Movement (bhop, slides, wall-runs, double jump), 6 agents with abilities, smart bots, TDM/FFA, crates with skins, friend lobbies, chat.
- **Gambit (chess)**: Brilliant now plays a full-screen aura walkout (blackout, heartbeat, tunnel light beams, the piece rises into a spotlight wrapped in a teal aura, impact flash and shake, BRILLIANT !! slam, stat card with the sacrifice and reward, confetti, choir hit). Great gets lightning and a page flash, Best a star burst, Blunder a page shake, red flash, cracks and a greyed-out board. The bot now waits for your move's rating and animation before replying. Bots, live ratings, review, friend games: unchanged.
- **Velocity Line (racer)**: hypercar modelled in Blender (spinning wheels, steering, glowing head and tail lights), Poly Haven asphalt road and grass, HDRI reflections on the paint, bloom, speed lines over 160 km/h, rugged snow-capped mountains and three-tier pines, closer chase camera. 4 tracks, PB ghosts, splits, records, friend races: unchanged.
- **Starforge (idle clicker)**: custom line icons, orbit guides, click ripples and solar flares on the star. Buildings, upgrades, comets, supernova prestige, offline earnings: unchanged.
- **Skyfront (game 5, replaces Hordebreaker)**: War Thunder-style jet combat in one shared sky.
  - Jets modelled in Blender for this project (art/skyfront_jets.blend): F-16C, MiG-29A, Su-27S, Mirage 2000C and the B-2A Spirit. Moving ailerons, stabilators/elevons and rudders, opening B-2 bomb bays, afterburner flames, nav lights, missiles that disappear off the rails when fired.
  - Flight model: thrust falling with altitude, lift from angle of attack with a real stall, induced + transonic drag, G and AoA limiters. Energy matters: hard turns bleed speed, climbs trade it. Per-jet stats from the real aircraft (mass, thrust, wing area).
  - Mouse aim like War Thunder: the mouse sets where you want to go and an instructor flies the jet there (PI controller so the nose settles exactly on the aim). Keyboard roll/rudder on top, throttle with afterburner, free look, nose view, zoom.
  - Weapons: ballistic guns (bullet drop, shooter's velocity) with tracers; lead indicator that solves the intercept so you put the pipper on it and fire; IR missiles with a seeker cone, lock tone and proportional navigation; flares that can spoof them; B-2 bombs with an impact marker.
  - World: 36 km archipelago (same for every player), physical sky with a real sun, reflective animated ocean, cumulus clouds, forests, snow-capped peaks. Each team has 3 bases with AA guns; destroyed bases burn and rebuild after 2 minutes.
  - Bots fly the same physics: terrain avoidance, missile defence (beam + flares), shaking a tail, lead-pursuit gunnery, missile locks, and B-2 bots doing bombing runs.
  - One shared world: everyone joins the same PeerJS room. The first player hosts (bots, scores, bases) and everyone else connects to them; if the host leaves, someone else takes over. Bots fill up to 16 planes.
  - Teams score 1 per kill and 5 per base; first to 60 wins the round. Coins: 20 per bot kill, 30 per player kill, 40 per base, 60 per round win. Kills, deaths, bases, wins and best streak saved to the account.
- **Coins**: earned in every game, spent on Rift crates.
- **Chromebook mode**: auto / low / medium / high presets. Low skips bloom, shadows and most normal maps.

## Verified by actually running it (headless Chromium)
- Production build: every page loads with zero console errors.
- Rift: new models load and animate (screenshots of running, crouching, first-person). 60 s bot-vs-bot simulation still produces kills on both teams. Friend room: host shot the client dead and the kill feed synced (run with rendering switched off via `?norender`, because two software-rendered 3D pages at once crash the headless test machine, not the game).
- Chess: move ratings still correct; walkout and all four animations captured frame by frame.
- Racer: all four tracks render with the new car and scenery; autopilot drives them.
- Skyfront: flight test per jet (tools/flighttest.mjs): F-16 tops out around 1,380 km/h, pulls 9 G and bleeds to ~640 km/h in a sustained turn; B-2 about 1,040 km/h and 3.5 G. Gunnery (tools/skygun.mjs): aiming at the lead marker, guns kill a manoeuvring jet at ~620 m in about 1 s with the nose within 0.15-0.25° of the mark. Missiles killed targets in 3-8 s; a 7.6 G break dodged one. Bombing (tools/skybomb.mjs): 5 bombs on the impact marker destroyed a base. A 3-minute bot war (tools/skybattle.mjs) produced 14 kills (missiles, guns, a crash) and a base kill, with no errors, at ~0.2 s of CPU per game-minute. Two-player test (tools/skymp.mjs, private ?world= code): both players see each other, the joiner shot a host-run bot, the kill registered on the host and the score synced back. Visuals checked on the real GPU on the PC.

## Stubbed / not done
- Google sign-in needs your own Firebase project (SETUP.md, ~5 minutes). Until then: local profiles, and the racing "world record" only covers profiles in that browser.

## Multiplayer room server + chess backup engine + device check (Dec 2026)
- Rooms now go through a small WebSocket relay (rooms-worker/, a Cloudflare Worker with one Durable Object per room) instead of straight browser-to-browser WebRTC. Before, there was no fallback server, so locked-down networks (managed Chromebooks, school Wi-Fi) got "room not found" every time.
- Same Room API for all games (rift, gambit, velocity, skyfront2). The relay forwards host messages to clients and client messages to the host plus other clients, like before. PeerJS is only used if the relay can't be reached at all (now with two STUN servers).
- Live: worker prh-rooms on Cloudflare, routed at dezmos.org/rooms/* (also prh-rooms.aadamyahyakamran.workers.dev). Redeploy with `cd rooms-worker && wrangler deploy`. `?relay=ws://127.0.0.1:8787/rooms` on any page points at a local `wrangler dev`.
- Chess: if Stockfish can't start (WebAssembly turned off by policy, or the .wasm blocked or timing out after 15 s), a built-in JavaScript engine takes over (src/games/gambit/jsengine.worker.js: own 0x88 move generator checked with perft, alpha-beta + quiescence, depth 3-4 in 0.4 s). Ratings and bots keep working, just weaker.
- /check.html: device diagnostics (WebAssembly, workers, chess engine, PeerJS, WebRTC, STUN, Firebase, room server, WebGL) with a copy-paste summary.
- Verified: local relay with two and three browsers: join, room full, wrong code, sendTo, leave, host leaving, fixed-code clash (Skyfront world). Rift friend lobby end to end over the relay: lobby, start, both see 10 actors, client movement shows up on the host. Live on dezmos.org: /check shows both room server rows OK; a Rift friend match with WebRTC switched off on the joining browser ran fully over the relay (lobby, start, movement synced). Chess with Chrome run as `--js-flags=--jitless` (no WebAssembly): lite engine boots in 34 ms and rates moves; normal Chrome still uses Stockfish.

## Rift: SANGUINE-style weapon feel and grade
- Shooting effects rebuilt: velocity-stretched spark streaks (one draw call), travelling tracer streaks, instanced bullet-hole decals with cracks, dust puffs, a star-shaped muzzle flash, a real muzzle light that lights the walls around you and the gun itself, brass casings flying out of the ejection port, small camera shake (bigger on sniper and shotgun). Fixes the big pale squares and black blobs you got when shooting near a wall.
- Film grade on every quality level including Low: contrast curve, teal shadows / warm highlights, vignette, grain, edge fringing (not on Low), red edges when hurt. The viewmodel is now drawn inside the post chain so it gets bloom and the grade too. Stronger bloom indoors so light panels glow.
- Medkits: start each life with 1, +1 per kill (max 3), H (or G) heals 50 over about 2 s. Shown as MED x/3 [H] in the suit panel.
- HUD shows LINK RELAY / LINK P2P / LINK LOCAL.
- Verified: screenshots of all three maps before and after while firing; medkit healed 40 to 90 in a live friend match.

## Skyfront rebuilt from scratch (arcade jet combat)
Run: `npm run dev`, open http://localhost:5180/topics/aero.html (live: /topics/aero.html).
- **New flight model** (flight.js): arcade "point and it goes there". No spins or stalls you can't recover from, wings auto-level when you let go, banking turns the jet like a coordinated turn, climbing slows you and diving speeds you up, too slow and the nose gently drops.
- **Controls**: inverted pitch by default (S / Down = nose up, W / Up = nose down, toggle in settings). A/D bank to ~70° and the jet pulls itself round (hold D = turn right, let go = wings level). Q/E rudder, Shift afterburner, Z airbrake. Mouse aim (War Thunder style, camera follows the cursor, jet flies to it) is on by default; touching W/S/A/D takes over instantly and the aim point follows the nose. Sensitivity slider, invert-mouse, trackpad boost.
- **Guns** (guns.js): every round is a real projectile with travel time, drawn as a bright glowing tracer dash; muzzle-flash sprites + flash cones at each real gun port (Mirage fires from two), a light on your nose while firing, per-round cannon thumps, camera shake. Impacts throw sparks, a flash and smoke; misses splash the sea or kick up dust. Gun heat + overheat instead of ammo. Lead pipper ("FIRE" when the gun cross is on it) and a gentle aim assist (toggle).
- **Missiles** (missiles.js): hold the target box in the seeker cone until LOCK (tone changes), right-click / R. Drop off the rail, motor, thick smoke trail, proportional navigation, proximity fuse. Flares (F) pull them off. Missiles and flares slowly refill.
- **AI** (ai.js): lead pursuit, burst fire, missile locks, breaks when someone sits on its six, beams incoming missiles and pops flares, extends after overshooting, terrain avoidance. Skill scales aim error, turn authority and top speed, so early waves are beatable and later ones aren't pushovers.
- **One shared world (the only mode)**: everyone who opens Skyfront, anywhere, joins the same sky (PeerJS room `skyfront2` / `SKY2`). The first browser in opens the world and runs the bots; everyone else joins it. You're put on the team with fewer humans. Bots fill the world up to 12 jets and step aside (from the bigger team) as real players arrive. Up to 24 real players. Two teams, first to 40 kills wins the round (+50 coins), scores reset and everyone keeps flying. Respawn 4 s after being shot down. If the hosting player leaves, the next browser to grab the room takes over and brings the bots back. A worker timer keeps the host's world running even if their tab is in the background. Bots hit real players at 55% damage.
- Verified with two browsers on the PC: both see 2 pilots + 10 bots, teams 6 v 6, second player auto-placed on the other team, removed bots disappear for the joiner too.
- **HUD** (hud.js): gun cross, flight-path marker, mouse-aim circle, pitch ladder, heading tape, speed/alt boxes, G, vertical speed, enemy brackets with distance + HP sliver, lock diamond, off-screen arrows, hit/kill markers, MISSILE warning with direction arrow, PULL UP / STALL, radar, hull/gun heat/missiles/flares/throttle panel. G and damage vignette.
- **Audio** (audio.js, all synthesised): turbine whine + roar, afterburner rumble, wind with speed, cannon rounds, missile launch, lock tones, missile warning, hit / hurt sounds, delayed far explosions.
- Kept from before: the refined jet models + paint shader, crash physics, island world (sky tweaked bluer). Removed: the B-2, bombs, bases/AA gameplay (the bases are still there as scenery).
- Verified on the PC GPU: inverted pitch (S raised the nose 43°), A/D turn (84° in 2 s, levels on release), mouse aim (lands within 0.4° of the cursor), gun burst killed a target at 420 m, missile lock + kill, autopilot cleared wave 1 (3 kills in 36 s) while bots landed some hits back, two-browser online session (host + 9 bots + remote, client sees all 10).

## Google sign-in + cloud saves live
- Firebase project `physics-hub-aadam` (Spark, free). Firestore `(default)` in eur3, rules from `firestore.rules` deployed with `firebase deploy --only firestore:rules`.
- The first project (`physics-db160`) had a stuck Security Rules service (every ruleset upload returned 400, in the console too), so it was abandoned.
- Authorised sign-in domains needed: `aadamyahyakamran-commits.github.io`, `desmoz.org` (add `www.desmoz.org` if that's used).

## Skyfront: crash physics + sharper jets
- **Mid-air kills**: fireball, then a wing (with its aileron, pylons and missiles) and sometimes a tailplane or fin rip off as real pieces of the model. They tumble, burn and trail smoke, bounce on the ground or splash into the sea. The wreck loses its lift and spirals in towards the missing wing.
- **Ground impact**: white-hot flash plus a light that lights up the terrain, rolling fireball with a rising mushroom of fire, a hot shockwave ring and a slower dust ring, a spray of sparks (new spark particles with gravity), 12+ burning chunks that bounce and skid with sparks, 3-5 delayed cook-off explosions, and a burning wreck with a smoke column for ~24 s.
- **Sea impact**: tall spray column, a skirt of spray, mist and a ring on the water.
- **Camera shake** from impacts, mid-air kills and bombs, scaled by distance (smooth rumble, capped so the horizon never flips).
- Mid-air breakups now run in onKill, so every player in an online match sees them, not only the host.
- **Jets** (tools/jets_refine.py, art/skyfront_jets.blend; old version kept locally as skyfront_jets_v1.blend): wings and tails rebuilt as real airfoils with sharp trailing edges, subdivided smooth fuselages, pitot tubes, blade antennas, formation light strips, nozzle petals and intake lips.
- **Paint shader** (procedural, no textures): irregular panel lines and rivet rows that fade with distance, per-jet camo (F-16 two greys, MiG-29 grey-green, Su-27 blue splinter, Mirage grey, B-2 near-black with big quiet panels), soot streaks towards the tail, roughness variation, less chrome.
- Verified on the PC GPU with tools in _to_delete/skycap.py: close-ups of each jet, a mid-air kill over land (breakup, spiral, impact), a low-level kill, and a sea crash.

## Home page looks like a study page
- The home page is the revision notes, then "Interactive topics" cards (screenshot, topic name, "Interactive model" tag, one neutral line, "Open" on hover) for Aerodynamics, Motion, Stellar, Fields and Logic. No game names, Play buttons, coins, chess rating or level, and the coin counter in the header is hidden there.
- Logo + favicon changed from a play button to an atom. Footer links a plain licences.txt (keeps the Stockfish GPL notice).

## Topic pages open on revision notes
- Every topic page (topics/aero, motion, stellar, fields, logic) now opens on real revision notes for that topic (aerodynamics, SUVAT + momentum + circular motion, stellar life cycle, projectiles + fields + reaction time, problem-solving + exam review) with an "Open interactive" button. The game code isn't downloaded until it's clicked (src/topic.js dynamic-imports it); after one click the page goes straight in for the rest of the browser session. Same page for every visitor.
- Tab titles and header labels use the topic names (Aerodynamics, Motion, Stellar, Fields, Logic) instead of the game names.
- Verified: on all five pages no game module is requested before the click, the button loads the game with no errors, a reload in the same session skips the notes.

## Low-profile URLs for school filters (Securly etc.)
- Game pages moved from `/games/*.html` to `/topics/*.html`: Rift Protocol = `topics/fields.html`, Gambit = `topics/logic.html`, Velocity Line = `topics/motion.html`, Starforge = `topics/stellar.html`, Skyfront = `topics/aero.html`. Old `/games/` links and bookmarks no longer work.
- Build output uses hash-only file names (no `rift-*.js`, `UnrealBloomPass-*.js` etc. in request URLs). `guns.glb` renamed to `kit.glb`. Unused Rift key art (robots with guns) moved out of `public/` to `art/`.
- Every page has a neutral meta description and `noindex, nofollow, noarchive` so it stays out of search results and crawls.
- Hub copy keeps the game names and the fun tone, just drops the most violent / "games site" wording ("Rift kills" stat, "Five games", "crates", "heat-seekers, bombing runs").

## Skyfront: Easy controls + trackpad support across the hub
- Skyfront now starts in **Easy** controls (switch to **Pro** in the hangar for the old War Thunder mouse aim):
  - WASD or the arrow keys steer the jet: W climbs, S dives, A/D turn. You can also just move the mouse / trackpad. Let go and it levels out by itself.
  - Throttle is automatic (it also opens up if you get slow). Shift boosts, Ctrl slows down.
  - Space or click fires the guns, E or right-click fires a missile once it says LOCK, F drops flares, B (hold) opens the bay and drops bombs, X zooms, V switches view.
  - Assists: auto pull-up before you hit the ground or sea (AUTO PULL-UP on screen), stall protection, turns bleed less speed, and gun rounds bend onto the lead point when your nose is within ~3° of it.
  - The hangar has a "How to fly" card with every control, an invert up/down option and an Auto / Mouse / Trackpad picker. In flight the control list sits top left (H makes it big). First three flights show a quick tip.
- Trackpads everywhere (src/core/input.js):
  - Pinch-zoom and ctrl+scroll no longer zoom the page in any game.
  - Two-finger swipes count as one step: one weapon per swipe in Rift, one zoom step per swipe in Skyfront (before, a single swipe fired 20+ wheel events).
  - Trackpads are detected automatically from their scroll events, or you can pick Mouse / Trackpad in the settings. On a trackpad, look speed gets a boost.
  - Rift: aim down sights can be "click to toggle" (automatic on a trackpad, so a two-finger click aims), X also fires, sensitivity goes up to 4.
  - Starforge: Space or Enter taps the star.
  - Gambit: a click that wobbles a few pixels on a trackpad no longer turns into a drag; click a piece then click the square still works.
  - Velocity is keyboard-driven already, it just got the zoom guard.
- Tested: headless flights with keys only (hands-off stays level, holding D turns ~16°/s, holding S for 40 s dives to 200 m and the auto pull-up saves it every time, boost + turn stays stable), an off-axis gun test (target 9 m off the nose at 500 m goes down with the assist), real Chrome on the PC with real key presses (steering works without capturing the mouse), a burst of tiny trackpad wheel events = exactly one zoom step, Starforge Space taps.

## Rift: three SANGUINE-style maps (Neon Yard and Skyline removed)
- The old outdoor maps (Neon Yard, Skyline) are gone, along with their sky HDRs and textures. Every map is now an indoor, light-baked one built the same way as Facility.
- **Reactor** (new): a power plant. Two 9 m turbine halls (one per team) with turbine sets as lane cover and sodium lighting, a 14 m reactor hall with a glowing core (cyan bands, coolant pipes, pumps) and a 5 m gallery on each side with stairs, pump rooms with vertical tanks, decon/locker rooms, a workshop, storage with drums, and side tunnels with a big coolant tank. Brick lower walls, ribbed cladding above, rusty grating in the service areas.
- **Metro** (new): an underground station. Two tiled platforms either side of a 1.2 m deep track pit with a parked two-car train (windows, doors, lit interior) as the main cover, footbridges over the track on both ends, steps down to the track, pillars, benches, vending machines, lit adverts, a ticket hall with gates and a booth behind each platform, passages, a staff room and a maintenance depot.
- Pipeline is now shared: each map is a layout file (src/games/rift/facility.js, reactor.js, metro.js) on shared helpers (layoutkit.js), built and baked by the same scripts with `FAC_NAME=<map>` (tools/facility_build.py, tools/facility_bake.py), synced with `bash tools/map_sync.sh <map>`. Layouts can add cylinders, glowing rings and extra boxes as decoration; collision-only boxes can be hidden so the modelled shape shows.
- The game only builds the materials a map uses, so each map downloads just its own textures.
- 8 new Poly Haven texture sets (CREDITS.md).
- Tested: real-GPU screenshots in every zone of both new maps; headless bot matches on all three maps (kills on both teams, melee kills, paths to every room, galleries and bridges, bots climb out of the track pit).

## Rift: reload animations and two-handed third person
- First person: magazines are now separate parts of the gun models. On reload the gun cants to show its side, the left hand goes to the mag, pulls it, drops away, comes back with a fresh one, seats it and slaps it home. Pistols do the same with the mag in the grip. The shotgun takes three shells (the hand carries a red shell up into the loading port), the revolver gets the hand at the cylinder.
- Third person: other players and bots now hold every gun with two hands. Both arms are solved with two-bone IK every frame: the right hand holds the gun out along the aim (pitch included), the left hand grips the handguard / foregrip / pistol cup / second spot on the katana or hammer. Reloads, swings and the shotgun pump pose all go through the same IK.
- Reloads show for other players online too (a reload flag in the player and bot state messages).
- Tested: real-GPU screenshots of the reload frames and of a bot holding rifle, pistol, shotgun and katana; two real Chrome windows in a friend room on Metro, the host saw the client's reload start and finish, and the client saw the bots reload.

## Rift: faster movement, 13 weapons, melee, gauntlets
- Movement: run speed 11 m/s (was ~8), snappier ground accel and friction so you stop where you aim, stronger air strafing, longer slides, wall-runs at 14 m/s.
- Camera tilts with movement: leans into strafes, more on slides, tilts off the wall during wall-runs, a little with fast mouse turns, plus a slight dip when you run forward. The FOV kicks out at high speed.
- 13 weapons, all modelled in Blender (art/rift_weapons.blend, tools in outputs): primaries Arc Rifle, Viper SMG, Triad (3-round burst bullpup), Breacher (pump shotgun, 8 pellets, damage falls off), Torrent (100-round LMG), Lancer (DMR, 1.9x zoom), Longshot (sniper). Sidearms Flicker (pistol), Judge (heavy revolver), Hornet (machine pistol). Melee Fang (knife, huge backstab bonus), Arc Blade (katana, lunges at targets up to 7 m away), Breaker (hammer, knocks enemies back).
- Loadout tab: pick primary, sidearm and melee. Keys: 1/2/3 to switch, wheel cycles, F = quick melee with whatever you're holding.
- Melee works online (swing sound and animation shown to other players) and bots use it when you get close. Bots now carry random loadouts and shotgun/SMG bots push in.
- New sounds for each gun plus swing / slice / hammer impact.
- First-person gauntlets modelled in Blender (fparms.glb): armoured glove with curled fingers and knuckle plates, segmented bracer with a team-colour glow line and a wrist display. Hands sit on each weapon's grip and handguard (vertical foregrip, under the handguard, pistol cup grip, two hands on the katana and hammer) and the forearms aim themselves at fixed elbow points, so they follow recoil, reloads and swings.
- Holo sights on the new guns have a red dot + ring drawn on top; aiming lines up the gun's own sight point with the crosshair.
- Tested: weapon screenshots for every gun, ADS, swings and strafing tilt on the real GPU; headless bot match with every weapon dealing damage (melee hits included) and no errors.

## Rift: Facility rebuilt as a close-quarters map
- New layout (src/games/rift/facility.js): 48 x 68 m, 4 m ceilings, rooms and corridors instead of one big hall. Longest sightline is about 24 m. Still point-symmetric.
- Zones per team side: spawn room with lockers and benches, a security lobby (reception counter, pillars, planters), two labs (lab benches with analysers, lockers, fume hood, gas tank) joined by a service corridor with pipes, an open-plan office (cubicle clusters with desks and monitors, plus a manager's office). In the middle: a server room with rack aisles on one side, storage shelving on the other, and an 8.5 m atrium with a core machine, mezzanines on both sides and stairs.
- Detail modelled in Blender on top of the collision boxes (tools/facility_build.py): locker doors, vents and handles, desk tops with monitors (lit screens) and keyboards, lab bench cabinets and sample tubes, cubicle frames, rack doors with LEDs, shelves full of boxes, crate frames, pillar bases and caps, planters with plants, skirting boards, door frames with hazard thresholds, ceiling vents, pipes and cable trays on hangers, stair nosings.
- Re-baked: 106 area lights, 4096 lightmap, 768 samples (about 3 minutes on the RTX 5070). Lobby panels are warm, labs and servers cool, team neon in the spawns. The atrium floor is the polished one with the live mirror reflection.
- Bots: navigation grid is finer on this map (1.25 m) so they get through 2.8 m doors, stair steps get their own nav points so bots can climb to the mezzanines, and they slow down to turn instead of circling waypoints at the new speeds.
- Tested: screenshots on the real GPU in every zone; headless bot matches with kills in every area and paths spawn to spawn and up both mezzanines.
- Still from the first Facility version: PBR textures, tactical HUD, boot sequence, preload + loading screen, reflection probes.

## Rift: chat
- Lobby chat: a chat box in the friend lobby, everyone in the room sees it, plus "joined"/"left" notices.
- In-match chat: Enter = all chat, Y = team chat (team deathmatch only, only your team sees it). Messages fade after 10 s and come back when you open chat. Movement keys are released while you type, so you don't run off.
- Bots chat a bit too (glhf at the start, gg at the end, the odd "ns" or "ez" after kills), sparingly and only on the host.
- Messages go through the friend room (host relays), 120 characters max, short cooldown against spam.
- Tested: two browsers in a room chatting both ways in the lobby; in a match, all and team chat, keys not stuck while typing, bot lines showing up.

## Chess: cutscenes and stylised moves
- No more hovering: your piece launches toward its square the instant you move. Stockfish rates the move while it's in the air (about 0.3-0.5 s) and the rest of the flight switches to that rating's style mid-air. If the rating is slow the piece keeps gliding forward instead of stopping. The bot's moves are rated while it's "thinking", so they fly in style with no delay at all. The rating badge only appears once the piece lands.
  - Brilliant: blasts off the top of the board, the board goes dark, then it comes back down as a flaming meteor. Impact flash, cracks in the board, the captured piece gets launched, every other piece hops, the screen shakes.
  - Great: hangs in the air, then slams into the square with a shockwave and shake.
  - Best/good/excellent: a clean confident arc.
  - Inaccuracy: stops halfway and wobbles before carrying on. Mistake: goes, backs off, shakes, overshoots. Blunder: trembles, lurches, retreats, overshoots, trips over and wobbles into place, then a red ?? pops up.
- Brilliant cutscene (new, 3D, about 14 s, click to skip): a meteor tears across a starfield into a glowing chessboard arena, the piece that played the move rises out of the crater as a 3D hero (glowing eyes, teal aura, orbiting energy rings) and says two lines out loud (deep synthesized voice plus subtitles, picked per piece type, with sacrifice lines when it was a sac, e.g. the queen: "I gave you a queen, and you gave me the whole game."). Lightning, it leaps and slams back down, BRILLIANT !! title, stat card, confetti. Falls back to the old 2D walkout if WebGL isn't available.
- Great cutscene (new, about 3.5 s, click to skip): letterbox bars, speed lines, the piece smashes into frame, two inverted impact frames, GREAT MOVE ! stamp with shockwave rings and a one-liner from the piece.
- FX setting still works: "off" turns the stylised moves off too, "mine" only plays cutscenes for your own moves.
- Checkmate scene (new, about 6.5 s, click to skip): plays after the mating move lands (and after any brilliant/great cutscene). The page goes dark, the camera swoops in on the mated king with the board tilting back and the pieces standing up like figures, red lasers lock on from every checking piece, the floor cracks, the king shakes, topples and shatters into glass shards, the shockwave knocks the loser's whole army over while the winner's pieces jump and glow, then CHECKMATE slams in letter by letter. Win: gold, a crown drops in, sparks. Loss: red, the title cracks and glitches, ash drifts up. The mated king is left lying on its side under the result banner. Test hook: `__gambit.mate()` (you mate) / `__gambit.mate(false)` (you get mated). Checked headless frame by frame and on the real GPU (200+ fps).
- Brilliant cutscene for every piece recorded on the real GPU (RTX 5070) through headless Chrome, with the game's own synth audio rendered offline and the lines voiced by the Windows David voice (pitched down). `__gambit.demo(fen, from, to, 'brilliant', sacPiece)` plays any move as a given rating from any position.
- Tested: a bot game where I hung a rook (blunder stumble, then the red FX, bot waited for both) and the bot's Bxa3 got rated great (slam, then the great cutscene, both before the board unlocked). 30-move bot game with no stalls. Brilliant cutscene checked on the real GPU for the queen and the knight.

## Racer: neon megacity + drift + 400 km/h
- All five tracks now run through an invented neon megacity at night (no real game's names or logos): ~650-1900 towers with lit windows from one instanced shader, invented neon signs (EN + JP) on the faces looking at the track, holo billboards, street lights, flying traffic, rain, purple haze, wet reflective road picking up neon from a generated environment map, glowing edge strips and neon arch gates.
- Graphics: stronger bloom plus a speed pass (radial blur, chromatic split, vignette) that ramps with speed; car underglow, headlights lighting the road, tail-light trails, tyre smoke while sliding. The camera shakes above ~300 km/h and the FOV opens to ~100°. Low quality (Chromebook) skips bloom, blur, rain, traffic and car lights.
- Speed: top speed ~440 km/h, boost pads up to ~570 km/h. Tracks scaled up 1.8x to fit, roads 13-17 m.
- Drift handling: the nose can rotate faster than the tyres hold, so the back steps out (~15-25° on normal steering, ~50° holding Space) and grip pulls it straight when you let go. A limiter stops it swapping ends. Sliding costs speed.
- New track ids again (neonmile, loopdist, skydrop, arcology, razorpass), so records restart. Author times re-set from the autopilot on the new physics.

## Racer rework (Polytrack-style)
- Fixed: driving onto the road edge froze the car in place while the speedo climbed (an old "bump back" rule reset its position every tick). The car now slides off the edge and falls; the fall is caught about a second later and you respawn. Tested on all 5 tracks from 4 angles/speeds (tools/veledge.mjs): zero freeze ticks.
- Handling: tyres hold about 36 m/s² of cornering, so flat out you can only turn gently. Over the limit the car understeers wide (with tyre squeal). Space drift trades grip for rotation and scrubs speed. Stronger brakes, top speed about 310 km/h, a bit softer launch.
- Tracks redesigned: 10-14 m roads, no rails on corners (only loops keep them), sharper corners, chicanes. New 5th track Razor Ridge (10 m road, square 90° corners). A driver who never brakes falls off every track.
- Checkpoint respawn keeps the speed you had at the checkpoint, like Polytrack.
- Medals: author / gold / silver / bronze. Author times are a clean autopilot lap on the real physics (tools/velbot.mjs); gold +6%, silver +20%, bronze +45%. Next medal target shows under the timer, medals on the track cards and finish screen, coins per medal (doubled the first time).

## Known limitations
- Skyfront: no touch controls yet (keyboard / mouse / trackpad only). The world is hosted by one player's browser (peer-to-peer, no server), so it holds 24 real players at most; when it's full, extra players fly offline with bots. If the host's connection is bad everyone feels it. Hits are decided by the shooter, so lag can make hits look like near misses.
- Skyfront crashes: which wing breaks off is random on each client, and debris/fires aren't networked, so two players can see slightly different wreckage. jets.glb grew from 0.7 MB to 3.7 MB with the smoother bodies.
- School filters: no guarantee. Securly's PageScan is an LLM that reads the rendered page text, images and structure, and its verdict is shared across every school using it. A page full of game cards and screenshots can still land in Games. If the domain was already categorised before this change, it stays that way until someone requests a recategorisation; the reliable fix then is a new domain.
- Facility lighting is baked; only your own muzzle flash adds live light (other players' and abilities don't), and players don't cast shadows on the floor (the floor reflection grounds them instead). Only the atrium floor has the live mirror reflection; the rest use two reflection probes.
- Bots use the track pit on Metro more than the side passages because it's the shortest route between the spawns.
- Arms are posed procedurally (IK + scripted reload timeline), not motion-captured: fingers don't re-grip, the dropped magazine just disappears instead of falling with physics, and there's no bolt/charging-handle pull.
- Melee hit detection is a cone check from the attacker's side (no lag compensation), same trust model as guns.
- The redesigned tracks have new ids, so PBs, ghosts and world records from the old layouts don't carry over.
- Rift sights: guns with holo optics get a see-through window and a drawn red dot in first person. The sniper keeps its full-screen scope.
- Rift's DEPLOY button is pinned to the bottom of the menu (it used to sit below the fold on shorter screens) and Enter also deploys. If the browser refuses mouse lock, the pause screen comes up so one more click grabs the mouse.
- Orbit Golf and Hordebreaker were replaced (Orbit Golf with the physics theme, Hordebreaker by Skyfront). Both are still in git history.
- Skyfront's shared world runs peer-to-peer through the free PeerJS broker: the host's browser runs the bots and relays everyone (16 planes max). If the host has a slow connection everyone feels it. A real dedicated server would fix that.
- Skyfront hit detection trusts the shooter (whoever fired decides if it hit), so a cheater could fake hits. Fine for friends, not for a public competitive game.
- Skyfront has no bloom (the physical sun smeared it across the screen) and the coastline still shows the 100 m terrain grid up close.
- The jets are my own Blender models built from the real shapes and proportions, not licensed CAD-accurate models.
- Agent animation is procedural (bones rotated in code), not motion-captured clips.
- Chess cutscene voice uses your browser's built-in speech voice, so it sounds different on each computer (and is silent if the browser has none). The 3D heroes are made from simple shapes in code, not sculpted models.
- Chess look: green board and a shaded piece set in the same spirit as chess.com, not chess.com's own art. Rating symbols are the standard annotation marks plus my own icons. Ratings come from my approximation of chess.com's system with a lite Stockfish thinking ~0.4 s per position, so they can differ from chess.com.
Friend matches are peer-to-peer through the host's browser, hits are decided by the shooter's browser (no anti-cheat, no lag compensation), up to 10 players. If the host leaves, the match ends.
- Racer ghosts are stored per browser, not in the cloud. Friend cars don't collide.
- Frame rate was tested in a software renderer, not on a real Chromebook. Low preset is the one to use there.
- Multiplayer relay on Cloudflare's free plan: about 100k requests a day, which is roughly 7 hours of a 4-player Rift match per day before it hits the cap. If the relay is down, games fall back to peer-to-peer, which strict networks block.
- The chess backup engine is far weaker than Stockfish (about club level), so on devices that need it ratings are rougher.
- I couldn't test on the real managed Chromebook or its network. The VirtualBox Chromebook image runs on the home network without the school's policies, so /check.html on the real device is the way to see what's blocked.

## Broken
- Nothing known.
