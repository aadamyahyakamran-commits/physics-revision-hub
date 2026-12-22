# Velocity Line (3D racer) progress

Run it: `npm ci` then `npm run dev`, open http://localhost:5180/topics/motion.html and press "Open interactive".
Headless physics check (no browser needed): `node tools/velbot.mjs` (grip driving) and `node tools/velbot.mjs drift` (drift boosts).

## Done
- Glitch: on a browser/PC with WebGL off the game sat on "Loading…" forever. It now says 3D is off and links the site check page.
- Glitch: Backspace restarted the race by accident (also the browser back key on some setups). Restart is Enter only now.
- Glitch: after a respawn the camera swooped in from where you fell. It now snaps behind the car with a quick white flash.
- Glitch: camera shake was random jitter every frame (looked like stutter). Now a smooth wobble that only kicks in above ~320 km/h and when boosting.
- Glitch: when FPS dropped and quality lowered, bloom and shadows stayed on, so slow PCs/Chromebooks stayed slow. They now switch off.
- Fun: drift boost. Hold Space while steering through a corner, a 3-bar meter fills (blue, orange, pink). Let go for BOOST / SUPER BOOST / ULTRA BOOST. Drifting now scrubs less speed, so good drifting beats grip driving (bot: neonmile 30.5 s grip vs 27.8 s drifting).
- Fun: rival car. On a track you have no PB on yet, a see-through rival (the autopilot's grip lap, a bit slower than gold) races you. Once you set a PB, your PB ghost replaces it.
- Fun: live gap timer under the clock, "PB −0.42" or "RIVAL +1.10", green when ahead, red when behind.
- Fun: bigger speed feel: FOV kick on boosts, extra FOV while boosting.
- Sound: engine is now two layered oscillators through a filter that opens with throttle, with fake gear shifts, plus wind noise that rises with speed and a whoosh on boosts.
- New track: Pulse Strip (Medium, cyan/orange). Long sweepers built for holding a drift charge, boost pad on every exit.
- New track: Void Run (Hard, magenta/yellow). Three big jumps back to back, a loop, then a narrow ridge to the line.
- Glitch: some checkpoints sat just before a jump (e.g. Razor Overpass, 40 m before a gap). Respawn there slowly and you could never clear it. Checkpoints now always go after the landing. Checked by respawning at every checkpoint on every track from 0 km/h: all make it.
- Medals retuned for drift boost: author = the autopilot's drifting lap, gold +6%. Driving without drifting now gets silver, gold needs drifts.
- Crash feel: wall hits and hard landings shake the camera and kick the FOV, big wall hits flash red, respawn shows a CHECKPOINT popup.
- Speed feel: radial blur and speed lines get stronger while boosting.
- Test tool: tools/velbot.mjs drives the real car physics round all 7 tracks and reports time, respawns, max speed. All 7 finish with 0 respawns, no NaN/stuck.

## Stubbed / not done
- Shortcuts and moving hazards not done: the track builder is one line with no branches, so a real shortcut needs a bigger rework.

## Known limitations
- Retuned medals are a bit harder than before, so someone who had gold on an old track may now show silver for the same PB.
- New tracks' scenery placement (buildings around the road) is unchecked by eye.
- I couldn't look at it in a real GPU browser: the cloud browser has no WebGL and Aadam's PC wasn't connected. Everything was checked by building and by the headless bot driving the real physics, not by eye. HUD layout (drift meter, gap timer, boost popup) and the new engine sound are unseen/unheard.
- The rival is computed when the race loads (about 50 ms), it's a recorded lap, it doesn't react to you and you can drive through it.
- Multiplayer unchanged (rival and PB ghost are off in multiplayer, same as before).
