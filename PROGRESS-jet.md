# Skyfront (jet sim) progress

Branch: claude/jet-upgrade (not merged, master is live)

## How to run
- Local: `npm install` then `npm run dev`, open http://localhost:5180/topics/aero.html
- Preview build: https://claude-jet-upgrade.physics-revision-hub.pages.dev/topics/aero.html
- Add `?world=ANYCODE` to fly in a private world instead of the shared SKY2 one

## What playtesting found (live version)
- Flew hands-off for 2 minutes and no enemy came within 3.8 km, so you could fly for ages and see nothing
- Teams spawned 22 km apart
- Game sat on "Loading..." forever in browsers with 3D graphics switched off
- First click only grabbed the mouse and didn't fire
- Planes that crashed while running from you gave nobody the kill

## Done
- Teams spawn 14 km apart and lower, so the fight starts in about 20-30 s (checked: nearest enemy went 11 km to 825 m in 33 s)
- If no enemy is within 3.5 km for 10 s, the two nearest enemy bots come hunting you
- Sky pickups: 12 glowing orbs on two rings round the map, respawn after 25 s
  - Green REPAIR: full health
  - Gold REARM: missiles and flares refilled
  - Purple OVERDRIVE: 15 s of double gun damage with no overheating, purple speed lines
- HUD markers and distance for pickups within 6 km
- Kill cam: after you die the camera follows whoever killed you, top bar says who and the respawn countdown
- Revenge: your killer is tagged REVENGE, killing them gives +25 coins and +50 score
- Streaks: 3 kills = free repair and rearm, 5 kills = +50 coins, new ACE banner
- +100 / +150 score popups on kills
- Speed lines when going fast or boosting
- Crash kills: if you hit a plane in the last 10 s and it crashes, you get the kill
- Clicking fires even if the browser refuses mouse lock
- Clear "3D graphics are switched off" message with a link to the check page instead of endless loading

## Creative choices (mine)
- Pickup colours green / gold / purple, names REPAIR / REARM / OVERDRIVE
- Revenge and streak reward amounts above

## Known limitations
- Pickups are per player, not synced online, so two players can both grab the same orb
- The "bots come hunting you" director only runs on whoever is hosting the world
- I couldn't take screenshots (the game renders too fast for the screenshot tool), so I checked things by reading game state while it ran, not by eye. Worth a look at the pickup orbs and speed lines yourself
- No new sounds for pickups yet

## Shared code changed
- None. Only src/games/skyfront/ files
