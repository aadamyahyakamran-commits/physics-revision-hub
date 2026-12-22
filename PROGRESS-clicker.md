# Starforge (Stellar idle clicker) rebuild

Branch: `claude/clicker-rebuild`. Not merged to master.

## Run it
- `npm install` then `npm run dev`, open http://localhost:5180/topics/stellar.html and press **Open interactive**
- Or the Cloudflare preview for this branch: https://claude-clicker-rebuild.physics-revision-hub.pages.dev/topics/stellar.html
- Pacing check: `node tools/starforge-sim.mjs 30 4` (hours, clicks per second). `V=1` prints more

## Done (and played in a real Chrome on the preview)
- Star theme kept because the page is about the star life cycle. The star grows Nebula → Protostar → Red Dwarf → Yellow Star → Blue Giant → Red Supergiant → Hypergiant → Quasar
- 12 buildings, each with its own icon, colour, orbiting ships around the star and a ×2 boost at 10/25/50/100… owned (progress bar on each row)
- 138 upgrades: per-building tiers, click upgrades, synergies, global multipliers, trophy boosts, comet and combo upgrades. Quick-buy strip on the Build tab plus a "buy all" button
- Buy ×1 / ×10 / ×100 / To boost / Max
- Heat combo: clicking fast heats the star up to ×2+ per click, SUPERHEATED at full heat (more crits). 4% chance of a ×10 flare crit
- Comets fly across the sky: Comet Rush (×7 production), Click Storm (×30 clicks), Cargo (lump of dust) or a Meteor Shower you click
- Supernova prestige with a two-click confirm, gives Dark Matter (+3% each, soft-capped), 150 coins, a big explosion and a pulsar left in the sky
- 15 Dark Matter perks (auto-buy upgrades, auto-buy buildings, 24 h offline, full-speed offline, cheaper buildings…) and a repeatable Stellar Echo
- 102 trophies, each +0.5% production and 8 coins
- Offline earnings (50% speed, up to 8 h; perks raise both) with a welcome-back popup
- Synth sound effects with a mute button. Space/Enter also clicks the star
- Stats tab, scientific number option

## Glitches fixed from the old version
- Shop buttons got rebuilt every frame so clicks were lost. Rows now update in place and never rebuild while you're pressing
- Production stopped in background tabs. Now it keeps earning at full speed
- Signing in with Google mid-game could overwrite the cloud save with the guest one. Now it loads that account's star
- Saved every 5 s (lots of Firestore writes). Now every 20 s, after purchases, and when the tab is hidden or closed
- Meteors moved per frame, so on fast monitors showers were over instantly. Now time based
- Supernova explosion, shake, rings, particles, floating numbers and flash also ran per frame (shorter on 144 Hz). Now all time based; the explosion lasts 2.8 s on any screen

## Second pass (pacing and layout)
- Dark Matter no longer jumps to millions around 10 h. Past 1e15 lifetime stardust it grows with the 6th root, and its bonus is softened past 100 and 1000. Sim (30 h, 4 clicks/s): ~900 DM at 10 h, ~10k at 14 h, ~31k at 30 h, novas every 1 to 2 h
- Layout checked at 375x667 (phone), 740x360 (landscape phone), 820x1180 (tablet), 1024x576 and 1366x768 (Chromebooks). Landscape phones and short windows now keep the shop beside the sky instead of squashing it to a sliver; portrait phones show the first building row without scrolling and the counter no longer overlaps the star

## Save migration
- Saves now have `v: 2`. Old saves (no version) start a fresh run, but keep lifetime stardust, supernova count and clicks, and get Dark Matter = max(old Dark Matter × 3, what their lifetime stardust is worth). Trophies they already earned are granted quietly
- Tested on the preview with a fake old save: 4 old Dark Matter + 5e10 lifetime → 36 Dark Matter, popup explains it

## Shared code
- None changed. Only `src/games/starforge/*`, `tools/starforge-sim.mjs` and this file

## Known limitations
- I couldn't see the screen while testing: your Chrome window was minimised, so screenshots failed. Everything above was tested by driving the page with scripts (clicks, buys, supernova, perks, save, reload, offline, migration, comets, meteors, no console errors), but how it *looks* is unchecked by eye
- Layout was checked with fixed-size frames in your Chrome, not on a real phone or Chromebook, and touch was not tested on a touchscreen
- Very late game (20 h+) still has gaps of 15 to 30 min between buys of the last buildings. Content runs out around 1e30+ stardust
- No leaderboard or cloud-only features added
