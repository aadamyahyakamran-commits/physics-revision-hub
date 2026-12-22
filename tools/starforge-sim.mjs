// Pacing sim for Starforge: a player who clicks for the first stretch, buys the best building and
// every affordable upgrade, and goes supernova when it would double their Dark Matter (+40% once past 1000 earned).
// node tools/starforge-sim.mjs [hours] [clicksPerSec]
import * as E from '../src/games/starforge/engine.js';
import { GENS, PERKS, ACHS } from '../src/games/starforge/data.js';
const hours = +process.argv[2] || 6, cps = +(process.argv[3] ?? 4);
let S = E.freshRun();
const fmt = n => n < 1e3 ? n.toFixed(1) : n.toExponential(2);
const hm = t => `${Math.floor(t / 3600)}h${String(Math.floor(t / 60) % 60).padStart(2, '0')}m`;
const marks = [1e3, 1e5, 1e7, 1e9, 1e11, 1e13, 1e15, 1e18, 1e21];
const seen = new Set(); let lastUpT = 0, longestGap = 0, nextComet = 100;
for (let t = 0; t < hours * 3600; t++) {
  const active = t % 3600 < 1200; // clicks for 20 min of every hour
  const heat = 0.7;
  if (active) for (let i = 0; i < cps; i++) { E.gain(S, E.clickValue(S, heat)); S.stats.clicks++; }
  let buff = null;
  if (t >= nextComet) { nextComet = t + 110; S.stats.comets++; E.gain(S, E.cargoLump(S)); }
  E.gain(S, E.dps(S, buff));
  let bought = false;
  for (const u of E.availableUps(S)) if (S.dust >= u.cost) { E.buyUp(S, u); bought = true; }
  for (let k = 0; k < 50; k++) { const g = E.bestGen(S); if (!g || E.cost(S, g) > S.dust) break; E.buyGen(S, g, 1); bought = true; }
  if (bought) { longestGap = Math.max(longestGap, t - lastUpT); lastUpT = t; }
  E.checkAchievements(S);
  for (const m of marks) if (S.total >= m && !seen.has(S.supernovas + ':' + m)) { seen.add(S.supernovas + ':' + m); console.log(`${hm(t)} run${S.supernovas} total ${fmt(m)}  dps ${fmt(E.baseDps(S))} click ${fmt(E.clickValue(S, heat))} ups ${S.ups.length} achs ${S.achs.length}`); }
  const p = E.pendingDM(S);
  if (p >= Math.max(10, (S.dm + S.perks.length * 3) * (S.dmEarned > 1000 ? 0.4 : 1))) {
    if (process.env.V) console.log(`   end-of-run total ${fmt(S.total)} gm ${fmt(E.globalMult(S))} dmMult ${fmt(E.dmMult(S.dm))} click ${fmt(E.clickValue(S,0.7))} dps ${fmt(E.baseDps(S))} perks ${S.perks.join(",")}`);
    const r = E.supernova(S); S = r.S;
    console.log(`${hm(t)} *** SUPERNOVA #${S.supernovas} +${r.gained} DM (now ${S.dm}), longest buy gap ${longestGap}s`);
    for (const pk of PERKS) if (S.dm >= pk.cost * 3 && !S.perks.includes(pk.id)) { E.buyPerk(S, pk.id); console.log('   perk', pk.name); }
    while (S.perks.length >= PERKS.length && S.dm >= E.echoCost(S) * 2) E.buyEcho(S);
    longestGap = 0;
  }
}
console.log('end', hm(hours * 3600), 'novas', S.supernovas, 'dm', S.dm, 'perks', S.perks.length, 'achs', S.achs.length + '/' + ACHS.length, 'longest buy gap this run', longestGap + 's');
