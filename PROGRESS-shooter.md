# Rift Protocol (shooter) upgrade, Dec 22

Run it: `npm install` then `npm run dev`, open http://localhost:5180/topics/fields.html and press Open interactive.

## Done
- Fixed: view could snap to the ceiling/floor the moment a match started (Chrome sends one huge mouse jump right after pointer lock). Now the first 120ms after locking and any absurd single jump are ignored
- Fixed: death cam rose 2m and clipped through low ceilings. Now it sinks a bit and turns to face your killer
- Killcam line: "Killed by X · N HP left" (or "Headshot by X")
- Floating damage numbers over whoever you hit, quick hits stack into one number, headshots are gold
- Kill-confirm marker: big red X pops on the crosshair when you get a kill
- Damage direction: red arcs round the crosshair point at whoever is shooting you, they follow as you turn
- XP and levels saved on the account (shooter.xp, old saves start at 0). XP from playing, kills, headshots, damage and winning
- Level up pays 50 coins per level, animated XP bar + LEVEL UP line on the end screen, level shown on the main menu
- Kill streaks pay a few extra coins (up to +10), the kill banner shows the coins
- Crosshair hides while you're dead

## Creative choices
- Damage numbers white, headshots gold (not red, so it doesn't clash with the red kill X and hurt arcs)
- Levels need 400 XP, then +150 more each level; a normal win is roughly 600 to 900 XP so you level about every match early on

## Stubbed / not done
- Nothing stubbed

## Known limitations
- Tested in a headless Chrome with a software renderer, so not on a real GPU or a Chromebook trackpad; the mouse fix is a filter, so a real flick faster than 400px in one event would also get dropped (very unlikely at normal sens)
- Killcam turns to the killer even through walls (it's a "here's who got you" view, not a replay)
- Didn't touch bot AI or maps this round; bots felt fine in a 2 minute sim (snipers stand still a lot, that's on purpose)
- XP only counts for the player's own account; in multiplayer each player gets their own XP
