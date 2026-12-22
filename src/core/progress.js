// One player level across all five games, plus daily challenges (same for everyone each day).
import { Account } from './account.js';

const need = l => 250 + (l - 1) * 120;                       // xp from level l to l+1
export function levelOf(xp = Account.data.lvlxp || 0) { let l = 1; while (xp >= need(l)) { xp -= need(l); l++; } return { level: l, into: xp, need: need(l) }; }
const RANKS = [[1, 'Rookie'], [5, 'Regular'], [10, 'Skilled'], [16, 'Veteran'], [24, 'Elite'], [34, 'Master'], [46, 'Legend'], [60, 'Mythic']];
export const rankName = l => RANKS.filter(r => l >= r[0]).pop()[1];

const DAILY = {
  rift: [['kills', 25, 'Get 25 eliminations'], ['heads', 8, 'Land 8 headshot kills'], ['wins', 2, 'Win 2 matches'], ['streak5', 1, 'Reach a 5 streak'], ['gunwin', 1, 'Win a Gun Game']],
  velocity: [['medals', 2, 'Earn 2 medals'], ['racewins', 1, 'Beat every rival in a race'], ['drift', 3000, 'Score 3,000 drift points'], ['laps', 4, 'Finish 4 races']],
  skyfront: [['kills', 6, 'Shoot down 6 jets'], ['gunkills', 3, 'Get 3 gun kills'], ['missiles', 3, 'Get 3 missile kills']],
  starforge: [['clicks', 400, 'Click the star 400 times'], ['comets', 5, 'Catch 5 comets'], ['builds', 60, 'Build 60 things']],
  gambit: [['wins', 1, 'Win a game'], ['best', 10, 'Play 10 best moves'], ['puzzles', 5, 'Solve 5 puzzles']],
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
  const b = levelOf().level; if (b > a) { const c = 50 * (b - a); Account.addCoins(c); onLevel?.(b, c); }
}
