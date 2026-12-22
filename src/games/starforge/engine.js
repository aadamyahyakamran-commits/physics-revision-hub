// Starforge rules: state, production maths, buying, prestige, achievements, saves.
// No DOM in here, so it runs the same in the page and in the node pacing sim.
import { GENS, COST_GROWTH, MILESTONES, UPGRADES, UP_BY_ID, PERK_BY_ID, DM_BONUS, STAGES, ACHS, COMET_FX, ECHO } from './data.js';

export const SAVE_VERSION = 2;
export const BASE_CRIT = 0.04, CRIT_MULT = 10;

export function freshRun(prev) {
  const p = prev || {};
  const S = {
    v: SAVE_VERSION,
    dust: 0, total: 0, allTime: p.allTime || 0,
    owned: {}, ups: [],
    dm: p.dm || 0, dmEarned: p.dmEarned || 0, supernovas: p.supernovas || 0,
    perks: p.perks ? [...p.perks] : [], achs: p.achs ? [...p.achs] : [], echo: p.echo || 0,
    stats: { clicks: 0, crits: 0, comets: 0, maxHeat: 0, offline: 0, playSec: 0, bestDps: 0, ...(p.stats || {}) },
    run: { started: Date.now(), clicks: 0 },
    settings: { sound: true, autoUp: true, autoBuy: true, buyMode: 1, ...(p.settings || {}) },
    last: Date.now(),
  };
  if (has(S, 'seed')) S.dust = 500;
  if (has(S, 'headstart')) { S.owned.collector = 25; S.owned.scoop = 10; }
  return S;
}

export const has = (S, perk) => S.perks.includes(perk);
const owned = (S, id) => S.owned[id] || 0;

// ---------------------------------------------------------------- production
export function milestoneCount(n) { let k = 0; for (const m of MILESTONES) if (n >= m) k++; return k; }
export function nextMilestone(n) { return MILESTONES.find(m => m > n) || null; }

// +3% per unspent Dark Matter up to 100, then it keeps growing but more slowly, so supernovas
// speed you up a steady amount each time instead of running away
export function dmMult(dm) { if (dm <= 100) return 1 + dm * DM_BONUS; const a = (1 + 100 * DM_BONUS) * (Math.min(dm, 1000) / 100) ** 0.5; return dm <= 1000 ? a : a * (dm / 1000) ** 0.3; }

export function genMult(S, id) {
  let m = 2 ** milestoneCount(owned(S, id));
  for (const u of S.ups) { const up = UP_BY_ID[u]; if (up && up.kind === 'gen' && up.gen === id) m *= up.mult; }
  return m;
}
function synergyPerCollector(S) {
  let v = 0;
  for (const u of S.ups) { const up = UP_BY_ID[u]; if (up?.kind === 'synergy') v += up.v; }
  if (!v) return 0;
  let others = 0; for (const g of GENS) if (g.id !== 'collector') others += owned(S, g.id);
  return v * others;
}
export function achPct(S) {
  let p = 0.01;
  for (const u of S.ups) if (UP_BY_ID[u]?.kind === 'achboost') p += 0.005;
  if (has(S, 'horizon')) p += 0.01;
  return p;
}
export function globalMult(S) {
  let m = 1;
  for (const u of S.ups) { const up = UP_BY_ID[u]; if (up?.kind === 'global') m *= up.mult; }
  m *= dmMult(S.dm);
  m *= 1 + S.achs.length * achPct(S);
  if (has(S, 'gravity')) m *= 1 + 0.15 * Math.min(20, S.supernovas);
  if (has(S, 'quasar')) m *= 3;
  if (has(S, 'eternal')) m *= 10;
  m *= ECHO.mult ** (S.echo || 0);
  return m;
}
// stardust per second of one building of this kind, everything included
export function eachRate(S, g, gm = globalMult(S)) {
  let r = g.rate * genMult(S, g.id);
  if (g.id === 'collector') r += synergyPerCollector(S);
  return r * gm;
}
export function baseDps(S) {
  const gm = globalMult(S);
  let t = 0;
  for (const g of GENS) { const n = owned(S, g.id); if (n) t += n * eachRate(S, g, gm); }
  return t;
}
export function dps(S, buff) { return baseDps(S) * (buff?.prod || 1); }

export function maxHeatMult(S) {
  let m = 2;
  for (const u of S.ups) { const up = UP_BY_ID[u]; if (up?.kind === 'combo') m += up.v; }
  if (has(S, 'kindling')) m += 1;
  return m;
}
export function clickBase(S) {
  let add = 1, mult = 1, pct = 0;
  for (const u of S.ups) {
    const up = UP_BY_ID[u];
    if (up?.kind !== 'click') continue;
    if (up.mode === 'add') add += up.v; else if (up.mode === 'mult') mult *= up.v; else pct += up.v;
  }
  if (has(S, 'hands')) mult *= 3;
  if (has(S, 'eternal')) mult *= 10;
  return (add * mult + baseDps(S) * pct) * dmMult(S.dm);
}
// heat 0..1, buff from comets
export function clickValue(S, heat = 0, buff) {
  return clickBase(S) * (1 + heat * (maxHeatMult(S) - 1)) * (buff?.click || 1);
}
export const critChance = S => has(S, 'lucky') ? 0.10 : BASE_CRIT;

// ---------------------------------------------------------------- buying
const costScale = S => has(S, 'cheap') ? 0.9 : 1;
export function cost(S, g, k = 0) { return Math.ceil(g.base * costScale(S) * COST_GROWTH ** (owned(S, g.id) + k)); }
export function bulkCost(S, g, n) {
  const c0 = g.base * costScale(S) * COST_GROWTH ** owned(S, g.id);
  return Math.ceil(c0 * (COST_GROWTH ** n - 1) / (COST_GROWTH - 1));
}
export function maxBuy(S, g) {
  const c0 = g.base * costScale(S) * COST_GROWTH ** owned(S, g.id);
  if (S.dust < c0) return 0;
  let n = Math.floor(Math.log(S.dust * (COST_GROWTH - 1) / c0 + 1) / Math.log(COST_GROWTH));
  while (n > 0 && bulkCost(S, g, n) > S.dust) n--;
  return Math.min(n, 5000);
}
export function genUnlocked(S, i) {
  if (i === 0) return true;
  return owned(S, GENS[i - 1].id) > 0 || owned(S, GENS[i].id) > 0 || S.total >= GENS[i].base * 0.3;
}
export function buyGen(S, g, n) {
  if (n === 'max') n = maxBuy(S, g);
  if (!n) return 0;
  const c = bulkCost(S, g, n);
  if (S.dust < c) return 0;
  S.dust -= c;
  S.owned[g.id] = owned(S, g.id) + n;
  return n;
}
export function upAvailable(S, up) {
  if (S.ups.includes(up.id)) return false;
  switch (up.kind) {
    case 'gen': return owned(S, up.gen) >= up.at;
    case 'click': return S.total >= up.needTotal;
    case 'synergy': return owned(S, up.needGen[0]) >= up.needGen[1] && S.total >= up.cost / 5;
    case 'global': return S.total >= up.needTotal;
    case 'achboost': return S.achs.length >= up.needAch;
    case 'comet': return up.needComets ? S.stats.comets >= up.needComets && S.total >= up.cost / 5 : S.total >= up.cost / 5;
    case 'combo': return S.stats.clicks >= up.needClicks;
  }
  return false;
}
export function availableUps(S) { return UPGRADES.filter(u => upAvailable(S, u)); }
export function buyUp(S, up) {
  if (!upAvailable(S, up) || S.dust < up.cost) return false;
  S.dust -= up.cost; S.ups.push(up.id);
  return true;
}
// best value building: lowest seconds-to-pay-back, among the ones you can afford right now
export function bestGen(S) {
  const d = baseDps(S) || 0.1, gm = globalMult(S);
  let best = null, bestScore = Infinity;
  GENS.forEach((g, i) => {
    if (!genUnlocked(S, i)) return;
    const c = cost(S, g);
    const n = owned(S, g.id);
    // gain from one more, counting a milestone it would complete
    let gain = eachRate(S, g, gm);
    const nm = nextMilestone(n);
    if (nm === n + 1) gain += n * eachRate(S, g, gm);
    const score = c / gain + c / d;
    if (score < bestScore) { bestScore = score; best = g; }
  });
  return best;
}

// ---------------------------------------------------------------- earning
export function gain(S, n) {
  if (!(n > 0) || !isFinite(n)) return;
  S.dust += n; S.total += n; S.allTime += n;
}
export function stage(S) { let st = STAGES[0]; for (const x of STAGES) if (S.total >= x.at) st = x; return st; }
export function nextStage(S) { return STAGES[STAGES.indexOf(stage(S)) + 1] || null; }

// ---------------------------------------------------------------- supernova
export const NOVA_MIN = 1e9;
// 10 DM at 1e9 lifetime stardust, cube-root growth to 1000 DM at 1e15, then a gentler 6th root.
// The softer tail stops the late-game runaway where each supernova doubled the last one.
export const DM_SOFT_AT = 1e15;
export function dmFor(lifetime) {
  const L = Math.max(0, lifetime);
  if (L <= DM_SOFT_AT) return Math.floor(10 * Math.cbrt(L / NOVA_MIN));
  return Math.floor(1000 * (L / DM_SOFT_AT) ** (1 / 6));
}
export function pendingDM(S) { return Math.max(0, dmFor(S.allTime) - S.dmEarned); }
// stardust needed (lifetime) for the next Dark Matter point
export function nextDMAt(S) { const k = Math.max(dmFor(S.allTime), S.dmEarned) + 1; return k <= 1000 ? NOVA_MIN * (k / 10) ** 3 : DM_SOFT_AT * (k / 1000) ** 6; }
export function supernova(S) {
  const g = pendingDM(S);
  if (g < 1) return null;
  const next = freshRun({ ...S, dm: S.dm + g, dmEarned: S.dmEarned + g, supernovas: S.supernovas + 1 });
  return { S: next, gained: g };
}
export function buyPerk(S, id) {
  const p = PERK_BY_ID[id];
  if (!p || has(S, id) || S.dm < p.cost) return false;
  S.dm -= p.cost; S.perks.push(id);
  if (id === 'headstart') { S.owned.collector = Math.max(owned(S, 'collector'), 25); S.owned.scoop = Math.max(owned(S, 'scoop'), 10); }
  return true;
}

export const echoCost = S => ECHO.base * ECHO.growth ** (S.echo || 0);
export function buyEcho(S) { const c = echoCost(S); if (S.dm < c) return false; S.dm -= c; S.echo = (S.echo || 0) + 1; return true; }

// ---------------------------------------------------------------- achievements
export function checkAchievements(S) {
  const e = { dps: baseDps(S) }, got = [];
  for (const a of ACHS) if (!S.achs.includes(a.id) && a.test(S, e)) { S.achs.push(a.id); got.push(a); }
  return got;
}

// ---------------------------------------------------------------- comets
export function cometGap(S) {
  let f = 1;
  for (const u of S.ups) { const up = UP_BY_ID[u]; if (up?.kind === 'comet' && up.eff === 'freq') f *= 1.25; }
  if (has(S, 'magnet')) f *= 2;
  return [70 / f, 150 / f]; // seconds, min..max
}
export function cometDurMult(S) { return S.ups.includes('comet1') ? 2 : 1; }
export function cometPowMult(S) { return S.ups.includes('comet3') ? 2 : 1; }
export function rollComet(rand = Math.random) {
  const tot = COMET_FX.reduce((a, c) => a + c.w, 0);
  let r = rand() * tot;
  for (const c of COMET_FX) { if ((r -= c.w) < 0) return c; }
  return COMET_FX[0];
}
// a lump: the smaller of 15% of the bank and 15 minutes of production, but never tiny
export function cargoLump(S) {
  const d = baseDps(S);
  return Math.max(Math.min(S.dust * 0.15, d * 900), d * 60, clickBase(S) * 30) * cometPowMult(S);
}

// ---------------------------------------------------------------- offline
export const offlineCap = S => (has(S, 'sleep') ? 24 : 8) * 3600;
export const offlineRate = S => has(S, 'memory') ? 1 : 0.5;
export function offlineEarn(S, seconds) {
  const sec = Math.min(offlineCap(S), Math.max(0, seconds));
  return { sec, amount: baseDps(S) * sec * offlineRate(S) };
}

// ---------------------------------------------------------------- saves
const num0 = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0);
// takes whatever is in the account (null, an old v1 save, a v2 save) and returns a clean v2 state
export function loadSave(raw) {
  if (!raw || typeof raw !== 'object') return { S: freshRun(), migrated: false };
  if (raw.v === SAVE_VERSION) {
    const S = freshRun(raw);
    S.dust = num0(raw.dust); S.total = num0(raw.total); S.allTime = Math.max(num0(raw.allTime), S.total);
    S.owned = {}; for (const g of GENS) if (num0(raw.owned?.[g.id])) S.owned[g.id] = Math.floor(raw.owned[g.id]);
    S.ups = Array.isArray(raw.ups) ? raw.ups.filter(id => UP_BY_ID[id]) : [];
    S.perks = (raw.perks || []).filter(id => PERK_BY_ID[id]);
    S.achs = (raw.achs || []).filter(id => ACHS.some(a => a.id === id));
    S.echo = Math.floor(num0(raw.echo)); S.dm = num0(raw.dm); S.dmEarned = num0(raw.dmEarned); S.supernovas = num0(raw.supernovas);
    S.run = { started: raw.run?.started || Date.now(), clicks: num0(raw.run?.clicks) };
    S.last = num0(raw.last) || Date.now();
    return { S, migrated: false };
  }
  // v1 (the first Starforge): different buildings, so the run starts over. Lifetime stardust,
  // supernovas and clicks carry over, and old Dark Matter (worth 10% each) becomes 3x as many
  // new points (3% each) so the bonus stays about the same.
  const oldDark = num0(raw.dark), allTime = num0(raw.allTime);
  const dm = Math.max(oldDark * 3, dmFor(allTime));
  const S = freshRun({ allTime, dm, dmEarned: Math.max(dm, dmFor(allTime)), supernovas: num0(raw.supernovas), stats: { clicks: num0(raw.clicks) } });
  return { S, migrated: true, oldDark, dm };
}
export function toSave(S) {
  const o = JSON.parse(JSON.stringify(S));
  o.last = Date.now();
  return o;
}
