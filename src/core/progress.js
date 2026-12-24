// One player level across all the games, plus daily challenges (same for everyone each day).
import { Account } from './account.js';

const need = l => 250 + (l - 1) * 120;                       // xp from level l to l+1
export function levelOf(xp = Account.data.lvlxp || 0) { let l = 1; while (xp >= need(l)) { xp -= need(l); l++; } return { level: l, into: xp, need: need(l) }; }
const RANKS = [[1, 'Rookie'], [5, 'Regular'], [10, 'Skilled'], [16, 'Veteran'], [24, 'Elite'], [34, 'Master'], [46, 'Legend'], [60, 'Mythic']];
export const rankName = l => RANKS.filter(r => l >= r[0]).pop()[1];

const DAILY = {
  rift: [['pvp', 5, 'Beat 5 real players online'], ['kills', 25, 'Get 25 eliminations'], ['heads', 8, 'Land 8 headshot kills'], ['wins', 2, 'Win 2 matches'], ['streak5', 1, 'Reach a 5 streak'], ['gunwin', 1, 'Win a Gun Game']],
  velocity: [['medals', 2, 'Earn 2 medals'], ['racewins', 1, 'Beat every rival in a race'], ['drift', 3000, 'Score 3,000 drift points'], ['laps', 4, 'Finish 4 races']],
  apex: [['passes', 10, 'Gain 10 places in races'], ['podium', 1, 'Finish on the podium'], ['laps', 8, 'Complete 8 laps'], ['pb', 1, 'Beat your best lap']],
  skyfront: [['kills', 6, 'Shoot down 6 jets'], ['gunkills', 3, 'Get 3 gun kills'], ['missiles', 3, 'Get 3 missile kills']],
  starforge: [['clicks', 400, 'Click the star 400 times'], ['comets', 5, 'Catch 5 comets'], ['builds', 60, 'Build 60 things']],
};
const day = () => Math.floor((Date.now() + 4 * 3600e3) / 86400e3);
export function dailies() {
  const d = day(); let D = Account.data.daily;
  if (!D || D.day !== d) D = Account.data.daily = { day: d, p: {}, done: {} };
  let s = d * 7919; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  return Object.entries(DAILY).map(([g, l]) => { const [k, n, text] = l[Math.floor(rnd() * l.length)]; const id = g + ':' + k; return { id, game: g, n, text, have: Math.min(n, D.p[id] || 0), done: !!D.done[id], xp: 200, coins: 75 }; });
}
let onDone = null; export const onDailyDone = f => { onDone = f; };
export function track(game, key, n = 1) {
  const list = dailies(), id = game + ':' + key, c = list.find(x => x.id === id); if (!c || c.done) return;
  const D = Account.data.daily; D.p[id] = (D.p[id] || 0) + n;
  if (D.p[id] >= c.n) { D.done[id] = 1; addXP(c.xp); Account.addCoins(c.coins); onDone?.(c); } else Account.scheduleSave();
}
let onLevel = null; export const onLevelUp = f => { onLevel = f; };
export function addXP(n) {
  if (!(n > 0)) return; const a = levelOf().level;
  Account.update(d => { d.lvlxp = (d.lvlxp || 0) + Math.round(n); });
  const b = levelOf().level; if (b > a) { const c = 50 * (b - a); Account.addCoins(c); grantUnlocks(); onLevel?.(b, c); }
}

// ---------------- the unlock road: every few levels gives you something real in one of the games
// [level, game, id, what it says]. Paints, boards and tracers are switched on by level; skins and dark matter are handed over once.
const GN = { rift: 'Fields', velocity: 'Motion', skyfront: 'Aerodynamics', starforge: 'Stellar' };
export const UNLOCKS = [
  [2, 'velocity', 'rose', 'Rose car paint'], [3, 'rift', 'rifle_circuit', 'Circuit skin for the Arc Rifle'], [4, 'skyfront', 'ice', 'Ice blue tracers'], [5, 'starforge', 'dark3', '3 free dark matter'],
  [7, 'velocity', 'midnight', 'Midnight car paint'], [8, 'rift', 'smg_tiger', 'Tiger skin for the Viper SMG'], [10, 'skyfront', 'toxic', 'Toxic green tracers'], [12, 'starforge', 'dark8', '8 free dark matter'], [16, 'velocity', 'copper', 'Copper car paint'],
  [18, 'rift', 'katana_sakura', 'Sakura skin for the Arc Blade'], [20, 'skyfront', 'violet', 'Violet tracers'], [23, 'velocity', 'chrome', 'Chrome car paint'], [26, 'rift', 'rifle_galaxy', 'Galaxy skin for the Arc Rifle'], [29, 'starforge', 'dark25', '25 free dark matter'], [36, 'skyfront', 'gold', 'Gold tracers'], [42, 'velocity', 'blackgold', 'Black gold car paint'], [50, 'rift', 'rifle_prism', 'Prism skin for the Arc Rifle'],
];
export const levelFor = (game, id) => UNLOCKS.find(u => u[1] === game && u[2] === id)?.[0] || 0;
export const hasUnlock = (game, id) => levelOf().level >= levelFor(game, id);
export const nextUnlocks = (n = 1) => { const l = levelOf().level; return UNLOCKS.filter(u => u[0] > l).slice(0, n).map(([level, game, id, text]) => ({ level, game, id, text, where: GN[game] })); };
export const unlocksAt = l => UNLOCKS.filter(u => u[0] === l).map(u => `${u[3]} (${GN[u[1]]})`);
// hand over the one-time things for every level reached so far (skins, dark matter)
export function grantUnlocks() {
  const l = levelOf().level, had = Account.data.granted || 0, due = UNLOCKS.filter(u => u[0] <= l && u[0] > had); if (l <= had) return;
  Account.update(d => { for (const [, game, id] of due) { if (game === 'rift' && !d.shooter.inventory.includes(id)) d.shooter.inventory.push(id); if (game === 'starforge') d.darkGift = (d.darkGift || 0) + +id.slice(4); } d.granted = l; });
}
