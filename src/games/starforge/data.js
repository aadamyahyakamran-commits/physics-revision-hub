// Starforge content: buildings, upgrades, perks, achievements, star stages.
// Pure data, no DOM, so the pacing sim in tools/starforge-sim.mjs can import it.

// base = first cost, rate = stardust per second each. Cost grows 15% per copy owned.
export const GENS = [
  { id: 'collector', name: 'Dust Collector', base: 15, rate: 0.1, col: '#c6ff2e', blurb: 'A tin dish that catches drifting stardust.' },
  { id: 'scoop', name: 'Ion Scoop', base: 100, rate: 1, col: '#36dcff', blurb: 'Skims charged particles off the solar wind.' },
  { id: 'miner', name: 'Asteroid Miner', base: 1100, rate: 8, col: '#ffc531', blurb: 'Chews rocks, spits out shiny dust.' },
  { id: 'trawler', name: 'Comet Trawler', base: 12000, rate: 47, col: '#7fffd4', blurb: 'Nets comets and wrings them out.' },
  { id: 'foundry', name: 'Orbital Foundry', base: 130000, rate: 260, col: '#ff8a4c', blurb: 'Smelts moons into something useful.' },
  { id: 'swarm', name: 'Dyson Swarm', base: 1.4e6, rate: 1400, col: '#ff3d7f', blurb: 'A million mirrors pointed at the star.' },
  { id: 'refinery', name: 'Nebula Refinery', base: 2e7, rate: 7800, col: '#b18cff', blurb: 'Distils whole gas clouds into pure dust.' },
  { id: 'gate', name: 'Wormhole Gate', base: 3.3e8, rate: 44000, col: '#5ec8ff', blurb: 'Imports stardust from next door universes.' },
  { id: 'engine', name: 'Galaxy Engine', base: 5.1e9, rate: 260000, col: '#ffe27a', blurb: 'Uses a spiral galaxy as a crank handle.' },
  { id: 'singularity', name: 'Pet Singularity', base: 7.5e10, rate: 1.6e6, col: '#9b7bff', blurb: 'A tame black hole. Do not feed after midnight.' },
  { id: 'press', name: 'Big Bang Press', base: 1e12, rate: 1e7, col: '#ff6af0', blurb: 'Squeezes out a tiny new universe every second.' },
  { id: 'loom', name: 'Multiverse Loom', base: 1.4e13, rate: 6.5e7, col: '#ffffff', blurb: 'Weaves realities together at the seams.' },
];
export const COST_GROWTH = 1.15;

// owning this many of one building doubles its output (each one stacks)
export const MILESTONES = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1400, 1600, 1800, 2000, 2500, 3000, 4000, 5000];

// ---------------------------------------------------------------- upgrades
// kinds: gen (multiplies one building), click, global, synergy, comet, combo
export const UPGRADES = [];
const TIER_AT = [1, 5, 25, 50, 100, 150, 200, 300];
const TIER_COST = [10, 50, 500, 5e4, 5e6, 5e8, 5e10, 5e13];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const GEN_UP_NAMES = {
  collector: ['Wider Dishes', 'Static Cling', 'Magnet Rims', 'Self-Polishing', 'Gravity Lenses', 'Dust Devils', 'Sky Funnels', 'Galactic Sieve'],
};
for (const g of GENS) {
  TIER_AT.forEach((at, i) => UPGRADES.push({
    id: `${g.id}_${i}`, kind: 'gen', gen: g.id, mult: 2, at,
    name: GEN_UP_NAMES[g.id]?.[i] || `${g.name} ${ROMAN[i]}`,
    desc: `${g.name}s make twice as much.`,
    cost: g.base * TIER_COST[i],
  }));
}
// clicking
[
  ['Steady Hands', 100, 'add', 1], ['Plasma Gloves', 500, 'mult', 2], ['Fusion Tap', 1e4, 'pct', 0.01],
  ['Stellar Fist', 1e5, 'mult', 2], ['Quasar Finger', 1e7, 'pct', 0.01], ['Gamma Knuckles', 1e9, 'pct', 0.01],
  ['Big Bang Button', 1e11, 'mult', 3], ['Finger of Creation', 1e13, 'pct', 0.02], ['Omnipotent Poke', 1e16, 'pct', 0.02],
  ['Tap of Ages', 1e19, 'mult', 5],
].forEach(([name, cost, mode, v], i) => UPGRADES.push({
  id: 'click' + i, kind: 'click', mode, v, name, cost, needTotal: cost / 3,
  desc: mode === 'add' ? 'Each click gives +1 more stardust.' : mode === 'mult' ? `Clicks are ×${v} as strong.` : `Each click also gains ${v * 100}% of your stardust per second.`,
}));
// collector synergy, cookie-clicker cursor style: keeps the first building useful forever
[[0.1, 1e4], [0.5, 1e6], [5, 1e8], [50, 1e10], [500, 1e12], [5000, 1e14]].forEach(([v, cost], i) => UPGRADES.push({
  id: 'syn' + i, kind: 'synergy', v, cost, name: ['Dust Network', 'Collector Mesh', 'Hive Dishes', 'Star Web', 'Lattice of Light', 'Infinite Array'][i],
  desc: `Each Dust Collector gains +${v} stardust/s for every other building you own.`, needGen: ['collector', 1 + i * 20],
}));
// global multipliers, unlocked by run total
[[1e6, 1.1], [1e8, 1.15], [1e10, 1.2], [1e12, 1.25], [1e14, 1.3], [1e16, 1.4], [1e18, 1.5], [1e21, 1.75], [1e24, 2], [1e27, 2], [1e30, 2.5], [1e34, 3]].forEach(([at, m], i) => UPGRADES.push({
  id: 'glob' + i, kind: 'global', mult: m, cost: at * 3, needTotal: at,
  name: ['Solar Tuning', 'Fusion Boost', 'Plasma Lattice', 'Neutrino Loom', 'Magnetar Core', 'Pulsar Clock', 'Quasar Heart', 'Cosmic String', 'Primordial Spark', 'False Vacuum', 'Inflaton Field', 'Heat Death Delay'][i],
  desc: `All production ×${m}.`,
}));
// achievement scaling: each trophy gives more
[[5, 1e5], [15, 1e8], [30, 1e11], [45, 1e14], [60, 1e18]].forEach(([n, cost], i) => UPGRADES.push({
  id: 'ach' + i, kind: 'achboost', v: 0.5, cost, needAch: n,
  name: ['Trophy Shelf', 'Glass Cabinet', 'Hall of Stars', 'Museum of Light', 'Legend Archive'][i],
  desc: 'Each trophy gives +0.5% more production.',
}));
// comets
[['Comet Lure', 5e4, 'freq'], ['Long Tails', 5e6, 'dur'], ['Comet Lure II', 5e8, 'freq'], ['Rich Ice', 5e10, 'power'], ['Comet Lure III', 5e12, 'freq']].forEach(([name, cost, eff], i) => UPGRADES.push({
  id: 'comet' + i, kind: 'comet', eff, cost, name, needComets: i === 0 ? 0 : 1,
  desc: eff === 'freq' ? 'Comets show up 25% more often.' : eff === 'dur' ? 'Comet effects last twice as long.' : 'Comet rewards are twice as big.',
}));
// combo heat
[['Heat Sink', 2e3, 0.5], ['Thermal Core', 2e6, 0.5], ['White Heat', 2e9, 1], ['Blue Flame', 2e12, 1]].forEach(([name, cost, v], i) => UPGRADES.push({
  id: 'combo' + i, kind: 'combo', v, cost, name, needClicks: [50, 400, 1500, 4000][i],
  desc: `Full heat multiplies clicks by +${v} more.`,
}));
UPGRADES.sort((a, b) => a.cost - b.cost);
export const UP_BY_ID = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

// ---------------------------------------------------------------- prestige perks (bought with Dark Matter)
export const PERKS = [
  { id: 'seed', cost: 1, name: 'Seed Cloud', desc: 'Start every run with 500 stardust.' },
  { id: 'hands', cost: 2, name: 'Warm Hands', desc: 'Clicks are ×3 as strong.' },
  { id: 'memory', cost: 3, name: 'Long Memory', desc: 'Offline earnings go from 50% to 100% speed.' },
  { id: 'magnet', cost: 5, name: 'Comet Magnet', desc: 'Comets show up twice as often.' },
  { id: 'kindling', cost: 8, name: 'Kindling', desc: 'Combo heat cools half as fast, and full heat gives +1 more.' },
  { id: 'headstart', cost: 12, name: 'Head Start', desc: 'Start every run with 25 Dust Collectors and 10 Ion Scoops.' },
  { id: 'sleep', cost: 18, name: 'Deep Sleep', desc: 'Offline earnings build up for 24 hours instead of 8.' },
  { id: 'autoup', cost: 25, name: 'Auto-Forge', desc: 'Automatically buys upgrades you can afford (you can turn it off).' },
  { id: 'lucky', cost: 40, name: 'Lucky Star', desc: 'Flare crits happen 10% of the time instead of 4%.' },
  { id: 'cheap', cost: 60, name: 'Engineer', desc: 'Every building costs 10% less.' },
  { id: 'gravity', cost: 100, name: 'Gravity Well', desc: 'All production +15% for every supernova you have done (up to 20).' },
  { id: 'autobuy', cost: 150, name: 'Auto-Builder', desc: 'Automatically buys the best-value building every second (you can turn it off).' },
  { id: 'quasar', cost: 300, name: 'Quasar Core', desc: 'All production ×3.' },
  { id: 'horizon', cost: 750, name: 'Event Horizon', desc: 'Each trophy gives +1% more production.' },
  { id: 'eternal', cost: 2000, name: 'Eternal Flame', desc: 'All production ×10. Clicks ×10.' },
];
// repeatable sink for late game: every level is +50% production, each costs 4x the last
export const ECHO = { base: 500, growth: 4, mult: 1.5, name: 'Stellar Echo', desc: 'All production +50%. Can be bought again and again (each costs 4× more).' };
export const PERK_BY_ID = Object.fromEntries(PERKS.map(p => [p.id, p]));
export const DM_BONUS = 0.03;   // +3% production per unspent Dark Matter

// ---------------------------------------------------------------- star stages (by stardust made this run)
export const STAGES = [
  { at: 0, name: 'Nebula', c1: '#ff9ad5', c2: '#5a1f7a', size: 0.5, kind: 'nebula' },
  { at: 500, name: 'Protostar', c1: '#ffb37a', c2: '#8a2a1a', size: 0.55 },
  { at: 1e5, name: 'Red Dwarf', c1: '#ff8a4c', c2: '#a8270e', size: 0.6 },
  { at: 1e7, name: 'Yellow Star', c1: '#ffe27a', c2: '#ff9a1f', size: 0.68 },
  { at: 1e9, name: 'Blue Giant', c1: '#bfe8ff', c2: '#3d7bff', size: 0.78 },
  { at: 1e11, name: 'Red Supergiant', c1: '#ffb08a', c2: '#c01f2c', size: 0.9 },
  { at: 1e13, name: 'Hypergiant', c1: '#f3d9ff', c2: '#9b3dff', size: 0.95 },
  { at: 1e16, name: 'Quasar', c1: '#ffffff', c2: '#ff3df2', size: 1, kind: 'quasar' },
];

// ---------------------------------------------------------------- achievements (+1% production each)
export const ACHS = [];
const tot = [[1e2, 'Spark'], [1e3, 'Kindling'], [1e4, 'Glow'], [1e5, 'Shine'], [1e6, 'Blaze'], [1e7, 'Inferno'], [1e8, 'Sunburst'], [1e9, 'Starfire'], [1e10, 'Nova Bright'], [1e12, 'Galactic'], [1e14, 'Cosmic'], [1e16, 'Universal'], [1e18, 'Multiversal'], [1e21, 'Beyond Numbers'], [1e24, 'Infinite Shine'], [1e27, 'Hyperluminous'], [1e30, 'End of Time'], [1e36, 'Starforged']];
tot.forEach(([n, name]) => ACHS.push({ id: 'tot' + n, name, desc: `Make ${n} stardust in total.`, test: s => s.allTime >= n, numDesc: n, group: 'Stardust' }));
for (const g of GENS) for (const n of [1, 50, 100, 200]) ACHS.push({ id: `own_${g.id}_${n}`, name: n === 1 ? `First ${g.name}` : `${n} ${g.name}s`, desc: `Own ${n} ${g.name}${n > 1 ? 's' : ''} at once.`, test: s => (s.owned[g.id] || 0) >= n, group: 'Buildings' });
[[100, 'Tapper'], [1000, 'Clicker'], [5000, 'Finger Athlete'], [20000, 'Unstoppable'], [100000, 'Carpal Legend']].forEach(([n, name]) => ACHS.push({ id: 'clk' + n, name, desc: `Click the star ${n} times.`, test: s => s.stats.clicks >= n, group: 'Clicking' }));
[[1, 'Lucky Flare'], [100, 'Flare Hunter'], [1000, 'Solar Storm']].forEach(([n, name]) => ACHS.push({ id: 'crit' + n, name, desc: `Land ${n} flare crit${n > 1 ? 's' : ''}.`, test: s => s.stats.crits >= n, group: 'Clicking' }));
ACHS.push({ id: 'hot', name: 'Superheated', desc: 'Fill the heat bar all the way.', test: s => s.stats.maxHeat >= 0.999, group: 'Clicking' });
[[1, 'Wish Upon'], [10, 'Comet Chaser'], [50, 'Tail Puller'], [200, 'Comet Whisperer']].forEach(([n, name]) => ACHS.push({ id: 'cmt' + n, name, desc: `Catch ${n} comet${n > 1 ? 's' : ''}.`, test: s => s.stats.comets >= n, group: 'Comets' }));
[[1, 'Boom'], [3, 'Again!'], [10, 'Serial Exploder'], [25, 'Star Killer'], [50, 'Nova Machine']].forEach(([n, name]) => ACHS.push({ id: 'nova' + n, name, desc: `Go supernova ${n} time${n > 1 ? 's' : ''}.`, test: s => s.supernovas >= n, group: 'Supernova' }));
[[10, 'Ticking'], [1e3, 'Humming'], [1e6, 'Roaring'], [1e9, 'Thundering'], [1e12, 'Ascendant']].forEach(([n, name]) => ACHS.push({ id: 'dps' + n, name, desc: `Make ${n} stardust per second.`, test: (s, e) => e.dps >= n, numDesc: n, group: 'Speed' }));
[[10, 'Tinkerer'], [40, 'Engineer'], [80, 'Architect']].forEach(([n, name]) => ACHS.push({ id: 'ups' + n, name, desc: `Own ${n} upgrades at once.`, test: s => s.ups.length >= n, group: 'Upgrades' }));
STAGES.slice(1).forEach(st => ACHS.push({ id: 'stage_' + st.name, name: st.name, desc: `Grow your star into a ${st.name}.`, test: s => s.total >= st.at, group: 'Stages' }));
ACHS.push({ id: 'away', name: 'Welcome Back', desc: 'Collect offline earnings.', test: s => s.stats.offline > 0, group: 'Misc' });
ACHS.push({ id: 'perk1', name: 'Constellation', desc: 'Buy your first perk.', test: s => s.perks.length >= 1, group: 'Supernova' });
ACHS.push({ id: 'perkall', name: 'Full Sky', desc: 'Own every perk.', test: s => s.perks.length >= PERKS.length, group: 'Supernova' });
export const ACH_BY_ID = Object.fromEntries(ACHS.map(a => [a.id, a]));

// comet effects
export const COMET_FX = [
  { id: 'rush', w: 40, name: 'Comet Rush', desc: 'Production ×7' },
  { id: 'storm', w: 25, name: 'Click Storm', desc: 'Clicks ×30' },
  { id: 'cargo', w: 25, name: 'Comet Cargo', desc: 'A big lump of stardust' },
  { id: 'shower', w: 10, name: 'Meteor Shower', desc: 'Click the falling meteors' },
];
