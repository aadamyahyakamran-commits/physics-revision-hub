# PROGRESS

Run it: `npm install` then `npm run dev` → http://localhost:8090

## Done
- **Hub**: home page with all five games, player stats, coin wallet, account menu (Google sign-in button, local profiles, rename). Shared header on every game.
- **Accounts**: one save per account covering every game. Firebase Google sign-in + Firestore cloud saves when configured, local profiles otherwise. Guest progress carries over on first Google sign-in.
- **Gambit (chess)**: ten bots from 250 to full-strength Stockfish, every move rated live (Brilliant !!, Great !, Best ★, Excellent, Good, Book, Inaccuracy ?!, Mistake ?, Miss, Blunder ??) with badges on the board, hype animations + sounds for Brilliant / Great / Best / Blunder, eval bar, hint, takeback, game review with accuracy and counts, Elo rating vs bots, friend games over room codes with clocks (1, 3|2, 5, 10 min), draw offers, rematch.
- **Velocity Line (racer)**: 4 tracks with banked turns, jumps, loops and boost pads, checkpoints with split times vs your PB, PB ghost car, personal bests per account, leaderboard per track, friend races (everyone races at once, others shown as ghost cars with name tags), 6 car colours, touch buttons on touchscreens.
- **Rift Protocol (shooter)**: movement with bunny-hop + air strafing, slides, wall-runs, wall-jumps and double jumps; 6 agents with 2 abilities each (dash, shock grenade, blink, smoke, barrier, overshield, recon, grapple, heal, launch pad, firebomb, updraft); rifle / SMG / sniper + pistol with recoil and spread; bots with nav-graph pathing, reaction times, aim error and 4 difficulties; Team Deathmatch and FFA; 2 maps (Neon Yard, Skyline); kill feed, scoreboard, hit markers, kill streak banners; crates (3 tiers, spinning reel) with 60 weapon skins across 5 rarities incl. animated Mythics; loadout + skin equip; friend lobbies with bot fill; settings for sensitivity, FOV, crosshair colour and graphics.
- **Starforge (idle clicker)**: 9 buildings, 52 upgrades, star that evolves through 6 forms, comet events (×7 production, ×77 clicks, lump sums), supernova prestige with Dark Matter, offline earnings, coin milestones.
- **Orbit Golf (my pick for game 5)**: 15 holes with planets, moons, moving planets, black holes and asteroid walls; slingshot aiming with trajectory preview; par and 3-star scoring saved per account.
- **Coins**: earned in every game, spent on Rift crates.
- **Chromebook mode**: graphics presets (auto / low / medium / high). Auto picks Low on ChromeOS or weak hardware and drops to Low by itself if FPS falls under ~42.

## Verified by actually running it (headless Chromium)
- Every page of the production build loads with zero console errors.
- Chess: moves get classified (tested Qd8+ queen-sac mate = Brilliant, hanging queen = Blunder, Scholar's mate = Best, opening = Book). All four hype animations captured. Two browsers joined a friend room and a move went across.
- Racer: an autopilot finished all four tracks; loops hold the car; jumps land.
- Shooter: 60 s bot-vs-bot simulations on both maps produce kills on both teams; movement test confirmed slide boost (7.8 → 11.9 m/s), bunny-hop gain (7.4 → 10.3 m/s), wall-run (1.7 s, speed held), double jump, stairs. Two browsers joined a lobby, started a match, and a shot from the host killed the client with the kill feed syncing. Crate opening tested end to end (coins spent, skin added).
- Orbit Golf: a solver found a solution for all 15 holes.

## Stubbed / not done
- Google sign-in needs your own Firebase project (SETUP.md, ~5 minutes). Until then: local profiles, and the racing "world record" only covers profiles in that browser.

## Known limitations
- Chess look: green board and a shaded piece set in the same spirit as chess.com, not chess.com's own art. Rating symbols are the standard annotation marks plus my own icons. Ratings come from my approximation of chess.com's system with a lite Stockfish thinking ~0.4 s per position, so they can differ from chess.com.
- Shooter characters are stylised low-poly models built in code with procedural animation, not sculpted/rigged models. Friend matches are peer-to-peer through the host's browser, hits are decided by the shooter's browser (no anti-cheat, no lag compensation), up to 10 players. If the host leaves, the match ends.
- Racer ghosts are stored per browser, not in the cloud. Friend cars don't collide.
- Frame rate was tested in a software renderer, not on a real Chromebook. Low preset is the one to use there.
- Multiplayer uses the free PeerJS broker; strict school/work networks can block peer-to-peer.

## Broken
- Nothing known.
