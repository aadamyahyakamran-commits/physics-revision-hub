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
- Fixed: spray bloom only reset on reload, so after 10 shots you lost first-shot accuracy until you reloaded. Now it resets after a short pause
- Fixed: the kill banner said GODLIKE on every single kill
- Sideways recoil that drifts one way then swings back, so sprays have a learnable pattern instead of going straight up
- Meatier hit, headshot and kill sounds
- Killcam only turns to face the killer when there's line of sight (no more staring through walls)
- Bots on low HP back off and strafe harder; bots sometimes flank the spot they last saw you from the side. In a 2 min bot sim this went from 41 to 55 kills, so fights happen more often
- First blood pays +10 coins
- End-of-match medals: Top fragger, Most damage, Sharpshooter, Untouchable, Dominator
- New mode, Gun Game (vs bots): every kill moves you to the next gun (SMG, rifle, Triad, shotgun, LMG, DMR, sniper, revolver, Hornet, pistol), last step is the knife and a knife kill wins. Weapon switching is locked, the objective panel shows your next gun, bots climb the ladder too and charge in when they're on the knife

## Creative choices
- Damage numbers white, headshots gold (not red, so it doesn't clash with the red kill X and hurt arcs)
- Levels need 400 XP, then +150 more each level; a normal win is roughly 600 to 900 XP so you level about every match early on

## Stubbed / not done
- Nothing stubbed

## Known limitations
- Tested in a headless Chrome with a software renderer, so not on a real GPU or a Chromebook trackpad; the mouse fix is a filter, so a real flick faster than 400px in one event would also get dropped (very unlikely at normal sens)
- Gun Game is offline only for now (not in the friends room lobby)
- Killcam isn't a replay, it just looks at your killer if it can see them
- No new map this round, and abilities and crates were left as they were (the crate reel was already solid)
- Checked the Cloudflare preview in a real Chrome on an RTX GPU (loads, plays, killcam and banners work, no errors), but the window was minimised so I couldn't look at it, only check it from code
- XP only counts for the player's own account; in multiplayer each player gets their own XP
