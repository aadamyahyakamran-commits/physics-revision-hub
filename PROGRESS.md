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
- **Hordebreaker (new game 5, replaces Orbit Golf)**: survive 10 minutes against a neon horde. 6 auto-firing weapons (Pulse Blaster, Orbit Blades, Shock Nova, Chain Lightning, Swarm Rockets, Laser Lance) with 5 levels each, 7 passives, level-up cards, elites with chests, The Warden boss at 5:00 and 9:00, damage numbers, combos, touch joystick. Best time, kills and wins saved to the account; coins per run.
- **Coins**: earned in every game, spent on Rift crates.
- **Chromebook mode**: auto / low / medium / high presets. Low skips bloom, shadows and most normal maps.

## Verified by actually running it (headless Chromium)
- Production build: every page loads with zero console errors.
- Rift: new models load and animate (screenshots of running, crouching, first-person). 60 s bot-vs-bot simulation still produces kills on both teams. Friend room: host shot the client dead and the kill feed synced (run with rendering switched off via `?norender`, because two software-rendered 3D pages at once crash the headless test machine, not the game).
- Chess: move ratings still correct; walkout and all four animations captured frame by frame.
- Racer: all four tracks render with the new car and scenery; autopilot drives them.
- Hordebreaker: simulated a 5-minute run (3,000 kills, level 26, boss spawn); a game step costs about 5 ms at peak and a frame draws in about 5 ms.

## Stubbed / not done
- Google sign-in needs your own Firebase project (SETUP.md, ~5 minutes). Until then: local profiles, and the racing "world record" only covers profiles in that browser.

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
- The redesigned tracks have new ids, so PBs, ghosts and world records from the old layouts don't carry over.
- Rift first-person sights: the modelled optics were solid blocks that hid the target when aiming. On your own gun the rifle and SMG now get open holo sights (thin frame, clear glass, red dot) and aiming lines the dot up with the crosshair; the left forearm tucks away while aiming. Other players still see the original modelled optic. The sniper keeps its full-screen scope.
- Rift's DEPLOY button is pinned to the bottom of the menu (it used to sit below the fold on shorter screens) and Enter also deploys. If the browser refuses mouse lock, the pause screen comes up so one more click grabs the mouse.
- Orbit Golf was removed with the physics theme. Its code is still in git history if you ever want it back.
- Agent animation is procedural (bones rotated in code), not motion-captured clips.
- Chess look: green board and a shaded piece set in the same spirit as chess.com, not chess.com's own art. Rating symbols are the standard annotation marks plus my own icons. Ratings come from my approximation of chess.com's system with a lite Stockfish thinking ~0.4 s per position, so they can differ from chess.com.
Friend matches are peer-to-peer through the host's browser, hits are decided by the shooter's browser (no anti-cheat, no lag compensation), up to 10 players. If the host leaves, the match ends.
- Racer ghosts are stored per browser, not in the cloud. Friend cars don't collide.
- Frame rate was tested in a software renderer, not on a real Chromebook. Low preset is the one to use there.
- Multiplayer uses the free PeerJS broker; strict school/work networks can block peer-to-peer.

## Broken
- Nothing known.
