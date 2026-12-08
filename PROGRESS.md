# PROGRESS

Run it: `npm install` then `npm run dev` → http://localhost:5180

## Done
- **Hub**: new hex logo (atom/physics look removed), Blender key art and fresh screenshots on the cards, stats, coin wallet, account menu (Google sign-in button, local profiles, rename).
- **Accounts**: one save per account across all games. Firebase Google sign-in + Firestore when configured, local profiles otherwise. Guest progress carries over on first Google sign-in.
- **Rift Protocol (shooter)**:
  - Agents are now modelled in Blender: rigged armoured soldiers with curved armour plates, helmets with glowing visors, backpacks, and per-agent kit (Volt antenna and fins, Wraith hood and cape, Bastion dome helmet and pauldrons, Hawk crest and goggles, Pulse halo and medic cross, Blaze horns and vents). Team colour on the glow strips. Procedural run, crouch, slide, jump, aim and death poses on the real bones.
  - Guns modelled in Blender (rifle, SMG, sniper with scope, pistol) with rails, optics, mags and accent lights; skins paint the gun body.
  - First-person view shows the model's own gloved hands on the gun.
  - Maps use Poly Haven PBR textures (concrete tiles, concrete panels, painted metal, diamond plate, shutter-metal crates) and HDRI skies (clear afternoon for Neon Yard, pink twilight for Skyline) with image-based lighting and bloom.
  - Movement (bhop, slides, wall-runs, double jump), 6 agents with abilities, smart bots, TDM/FFA, 2 maps, crates with 60 skins, friend lobbies: all still there.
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

## Rift: SANGUINE-level visuals (new map FACILITY)
- New default map **Facility**: an indoor research complex. A 13 m tall main hall with glossy concrete floor, catwalks on both long walls at 5 m (stairs at opposite ends), a bridge across the middle, containers, crates and concrete barriers; a storage wing (shelving) and a server wing (racks with blinking LEDs) on the sides; team spawn rooms at each end with blue/red neon. Point-symmetric so neither team has an advantage.
- Built in Blender from the same collision boxes the game uses (src/games/rift/facility.js -> art/facility_layout.json -> tools/facility_build.py), with detail on top: pipes, cable trays, roof trusses, hanging strip lights, wall ribs, door frames, real railings, floor lines.
- **Baked lighting**: 57 area lights baked in Cycles on the RTX into a 4096x4096 lightmap (tools/facility_bake.py), so every surface has soft shadows, bounce light and ambient occlusion like the reference. In-game the static world gets its light only from the lightmap.
- **Reflections**: two reflection probes captured in-engine (hall and wings) for glossy metal and concrete, dimmed in dark corners using the lightmap. The hall floor has a real-time **planar mirror reflection** (half resolution), so lights, barriers and players reflect in the polished floor.
- Proper PBR textures (Poly Haven, 2K) for floors, walls, ceilings, metal; desaturated toward the reference's grey palette.
- **Tactical HUD** (all maps): mono type, thin mint panels with corner brackets. REC timer + operator tag, COMMS panel (this is where chat shows, "NO TRANSMISSIONS" when quiet), compass tape with heading, OBJECTIVE panel with progress, HULL panel with segmented suit-integrity bar (NOMINAL / DAMAGED / CRITICAL), SUIT panel (speed, altitude, movement mode, ability readiness), ARMS panel (slots, weapon, ammo, READY / RELOADING / LOW AMMO), scanlines and vignette, screen-corner brackets.
- **Boot sequence**: on spawn the suit "powers up" with a terminal log ([ OK ] lines) that fades out after ~2 s, without blocking play.
- First-person: gun and arm materials switched to real metal / rubber / armour values so the map's reflections show on them.
- Indoor exposure and bloom tuned so the lights read as bright bars without haze.
- Loading: the Facility files (~6 MB: lightmap, GLB, textures cut down to 2K/1K) start downloading while you're in the menu, and if you deploy before they're in, an ESTABLISHING LINK screen with a progress bar shows until the map is ready.
- Tested: bots path through the doors, catwalks and wings and fight (headless sim), screenshots on the real GPU in the hall, wings and spawn.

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
- Facility lighting is baked, so muzzle flashes and abilities don't cast new light on the walls, and players don't cast shadows on the floor (the floor reflection grounds them instead). Only the hall floor has the live mirror reflection; the wings use the reflection probes.
- The other two maps (Neon Yard, Skyline) keep their old real-time lighting; only Facility is baked so far.
- First-person arms are rigid (hand + forearm aimed at an elbow point), no reload hand animation: the gun just dips. Other players still see the agent's body with the gun in one hand.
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
- Multiplayer uses the free PeerJS broker; strict school/work networks can block peer-to-peer.

## Broken
- Nothing known.
