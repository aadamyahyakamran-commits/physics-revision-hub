// STARFORGE: feed a dying star until it's a black hole, then blow it up and do it better. Clicking builds an
// overcharge, machines you buy really appear in orbit, and dark matter from supernovas buys permanent perks.
import { guardZoom } from '../../core/input.js';
import { esc, toast, coinToast, fmt } from '../../core/ui.js';
import { mountShell, Music, pop } from '../../core/shell.js';
import { addXP, track } from '../../core/progress.js';
import { render as bake, play, blip, setRoom, ctx as actx } from '../../core/audio.js';
import { getQuality } from '../../core/quality.js';
import { Account } from '../../core/account.js';
import { draft, drafting, icon as cardIcon } from '../../core/run.js';
import { Stage, LOOKS } from './scene.js';
import './style.css';
guardZoom();
mountShell({ topic: 'Stellar', accent: '#ffc531' });
document.title = 'Stellar · Physics Revision Hub';

// ---------------- data
const GENS = [
  { id: 'collector', name: 'Solar Collector', base: 15, rate: 0.3, icon: '◐', blurb: 'Panels that drink starlight.' },
  { id: 'miner', name: 'Orbital Miner', base: 120, rate: 2.2, icon: '⛏', blurb: 'Chews asteroids for stardust.' },
  { id: 'comet', name: 'Comet Harvester', base: 1300, rate: 15, icon: '☄', blurb: 'Nets passing comets.' },
  { id: 'swarm', name: 'Dyson Swarm', base: 14000, rate: 95, icon: '✺', blurb: 'A million mirrors around the star.' },
  { id: 'forge', name: 'Planet Forge', base: 160000, rate: 640, icon: '◉', blurb: 'Melts planets down. Ethically questionable.' },
  { id: 'nebula', name: 'Nebula Refinery', base: 2.1e6, rate: 4600, icon: '☁', blurb: 'Distils gas clouds into pure dust.' },
  { id: 'gate', name: 'Wormhole Gate', base: 3.2e7, rate: 34000, icon: '◎', blurb: 'Imports stardust from other universes.' },
  { id: 'engine', name: 'Galaxy Engine', base: 5e8, rate: 2.7e5, icon: '✸', blurb: 'Turns entire galaxies into a crank handle.' },
  { id: 'singularity', name: 'Tame Singularity', base: 8e9, rate: 2.2e6, icon: '●', blurb: 'A pet black hole. Feed it daily.' },
];
const GI = Object.fromEntries(GENS.map((g, i) => [g.id, i]));
const GCOL = ['#c6ff2e', '#36dcff', '#ffc531', '#ff3d7f', '#b18cff', '#7fffd4', '#ff8a4c', '#ffffff', '#9b7bff'];
const UPGRADES = [];
for (const g of GENS) for (const [k, [n, mult]] of [[10, 2], [25, 2], [50, 2], [75, 2], [100, 3], [150, 3], [200, 4], [300, 5], [400, 6]].entries()) UPGRADES.push({ id: `${g.id}_${n}`, name: `${g.name} ${['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][k]}`, desc: `${g.name}s make ${mult} times as much`, cost: g.base * n * 2.5 * (n > 250 ? 1e6 : 1), req: s => (s.owned[g.id] || 0) >= n, gen: g.id, mult });
for (const [i, c] of [[1, 60], [2, 900], [3, 14000], [4, 2.2e5], [5, 4e6], [6, 9e7], [7, 2.5e9]]) UPGRADES.push({ id: 'click' + i, name: ['Steady Hands', 'Plasma Gloves', 'Fusion Tap', 'Stellar Fist', 'Quasar Finger', 'Big Bang Button', 'Finger of God'][i - 1], desc: 'Clicking is twice as strong and gains 1% of your dust per second', cost: c, req: s => s.total >= c / 4, click: 2 });
UPGRADES.sort((a, b) => a.cost - b.cost);

const TIERS = [{ at: 0, name: 'Dying Ember', c1: '#ff7a45' }, { at: 1e3, name: 'Red Dwarf', c1: '#ff8a4c' }, { at: 1e5, name: 'Yellow Star', c1: '#ffd76a' }, { at: 1e7, name: 'Blue Giant', c1: '#9fd6ff' }, { at: 1e9, name: 'Hypergiant', c1: '#dcaaff' }, { at: 1e11, name: 'Black Hole', c1: '#ffb35c' }];
// mutations: one to pick every time the star changes, gone when it blows up, so no two stars play the same
const MUTS = [
  { id: 'all', name: 'Bright star', desc: 'Everything makes 50% more', icon: 'star', max: 6, w: 2.4, color: '#ffc531' }, { id: 'click', name: 'Hot hands', desc: 'Hits are worth three times as much', icon: 'hammer', max: 3, w: 2, color: '#ff8a5a' },
  { id: 'spot', name: 'Deep cracks', desc: 'Weak spots are worth twice as much', icon: 'target', max: 3, w: 2, color: '#ff8a5a' }, { id: 'crit', name: 'Loaded dice', desc: '8% more lucky hits', icon: 'coin', max: 3, w: 1.6, color: '#ff8a5a' },
  { id: 'over', name: 'Thin crust', desc: 'Overcharge fills twice as fast', icon: 'flame', max: 2, w: 1.6, color: '#ff8a5a' }, { id: 'cheap', name: 'Crowded orbit', desc: 'Machines cost 15% less', icon: 'chain', max: 3, w: 1.8, color: '#6ac8ff' },
  { id: 'low', name: 'Small and many', desc: 'Collectors, Miners and Harvesters make five times as much', icon: 'split', max: 2, w: 1.6, color: '#6ac8ff' }, { id: 'high', name: 'Heavy industry', desc: 'Swarms, Forges and Refineries make three times as much', icon: 'bolt', max: 2, w: 1.6, color: '#6ac8ff', need: () => S.total > 5e4 },
  { id: 'comet', name: 'Comet country', desc: 'Comets come twice as often', icon: 'rocket', max: 2, w: 1.6, color: '#c79bff' }, { id: 'long', name: 'Slow burn', desc: 'Comet bonuses last twice as long', icon: 'clock', max: 1, w: 1.2, color: '#c79bff' }, { id: 'fall', name: 'Windfall', desc: 'Ten minutes of dust, right now', icon: 'drop', max: 9, w: 1, color: '#c79bff' },
];
const mut = id => S.mut?.[id] || 0;
const MILESTONES = [1e3, 1e5, 1e7, 1e9, 1e11, 1e13, 1e15];

const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function num(n) {
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  const e = Math.min(SUF.length - 1, Math.floor(Math.log10(n) / 3));
  return (n / 10 ** (e * 3)).toFixed(n / 10 ** (e * 3) < 100 ? 2 : 1) + SUF[e];
}

// line icons (stroke uses currentColor)
const ICON = {
  collector: '<rect x="3" y="9" width="8" height="6" rx="1"/><rect x="13" y="9" width="8" height="6" rx="1"/><path d="M11 12h2M7 9V5M17 9V5M12 15v5"/>',
  miner: '<path d="M4 20 14 10M14 10l3-3 3 3-3 3z"/><circle cx="6" cy="6" r="2.5"/><path d="M9 4l2 1M4 9l1 2"/>',
  comet: '<circle cx="16" cy="8" r="3.5"/><path d="M13.5 10.5 4 20M12 8 5 15M16 11.5 9 19"/>',
  swarm: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  forge: '<circle cx="12" cy="13" r="6"/><path d="M6 13h12M12 7c-2 2-2 10 0 12M12 7c2 2 2 10 0 12M9 3l3 2 3-2"/>',
  nebula: '<path d="M5 15c-2-4 2-8 6-6 1-3 7-3 7 1 3 0 4 5 0 6-2 3-8 3-9 0-2 1-4 0-4-1z"/><circle cx="12" cy="13" r="1.3"/>',
  gate: '<ellipse cx="12" cy="12" rx="8" ry="8"/><ellipse cx="12" cy="12" rx="4.5" ry="8"/><ellipse cx="12" cy="12" rx="1.5" ry="8"/>',
  engine: '<circle cx="12" cy="12" r="2"/><path d="M12 4c5 0 8 3 8 8M12 20c-5 0-8-3-8-8M4 12c0-4 3-6 6-7M20 12c0 4-3 6-6 7"/>',
  singularity: '<circle cx="12" cy="12" r="3.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-20 12 12)"/>',
  click: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.4-1.8L9 15"/>',
};
const icon = id => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[id] || ICON.collector}</svg>`;

// permanent perks, bought with dark matter (spending it doesn't lower the bonus it gives)
const PERKS = [
  { id: 'magnet', name: 'Comet magnet', desc: 'Comets come twice as often', cost: 2 }, { id: 'spare', name: 'Spare parts', desc: 'Start every run with 10 of the first two machines', cost: 3 },
  { id: 'crit', name: 'Critical mass', desc: 'Lucky hits: 10% chance instead of 4%', cost: 4 }, { id: 'long', name: 'Long watch', desc: 'Earn at full speed while away, up to 24 hours', cost: 6 },
  { id: 'over', name: 'Runaway heat', desc: 'Overcharge lasts twice as long', cost: 8 }, { id: 'auto', name: 'Gravity hammer', desc: 'Hits the star 4 times a second for you', cost: 12 },
  { id: 'cheap', name: 'Matter printer', desc: 'Machines cost 15% less', cost: 18 }, { id: 'tail', name: 'Long tail', desc: 'Comet bonuses last twice as long', cost: 25 },
  { id: 'mind', name: 'Star memory', desc: 'Keep your click upgrades through a supernova', cost: 40 }, { id: 'dawn', name: 'Second dawn', desc: 'Everything makes three times as much', cost: 80 },
];
// goals: [id, text, have(S), need, XP]
const own = (s, id) => s.owned[id] || 0, all = s => GENS.reduce((a, g) => a + own(s, g.id), 0), G = (id, text, f, n, xp) => ({ id, text, f, n, xp });
const GOALS = [
  G('c1', 'Hit the star 25 times', s => s.life.clicks, 25, 40), G('b1', 'Build a Solar Collector', s => s.life.best.collector || 0, 1, 40), G('b10', 'Own 10 Solar Collectors', s => s.life.best.collector || 0, 10, 60), G('m1', 'Launch an Orbital Miner', s => s.life.best.miner || 0, 1, 60),
  G('o1', 'Fill the overcharge bar', s => s.life.over, 1, 80), G('t1', 'Reach Red Dwarf', s => s.allTime, 1e3, 60), G('k1', 'Catch a comet', s => s.life.comets, 1, 80), G('h1', 'Build a Comet Harvester', s => s.life.best.comet || 0, 1, 80),
  G('u5', 'Buy 5 upgrades', s => s.life.ups, 5, 100), G('t2', 'Reach Yellow Star', s => s.allTime, 1e5, 120), G('s1', 'Start a Dyson Swarm', s => s.life.best.swarm || 0, 1, 120), G('c500', 'Hit the star 500 times', s => s.life.clicks, 500, 150),
  G('f1', 'Melt your first planet', s => s.life.best.forge || 0, 1, 150), G('s25', 'Own 25 Dyson Swarms', s => s.life.best.swarm || 0, 25, 180), G('t3', 'Reach Blue Giant', s => s.allTime, 1e7, 200), G('o5', 'Overcharge 10 times', s => s.life.over, 10, 200), G('n1', 'Open a Nebula Refinery', s => s.life.best.nebula || 0, 1, 200),
  G('sp5', 'Hit 5 weak spots in a row', s => s.life.chain || 0, 5, 120), G('nova', 'Go supernova', s => s.supernovas, 1, 400), G('g1', 'Open a Wormhole Gate', s => s.life.best.gate || 0, 1, 250), G('t4', 'Reach Hypergiant', s => s.allTime, 1e9, 300), G('sp20', 'Hit 20 weak spots in a row', s => s.life.chain || 0, 20, 300), G('k15', 'Catch 15 comets', s => s.life.comets, 15, 300), G('p3', 'Own 3 perks', s => s.perks.length, 3, 300),
  G('e1', 'Start a Galaxy Engine', s => s.life.best.engine || 0, 1, 350), G('b300', 'Own 300 machines at once', s => s.life.best.all || 0, 300, 400), G('t5', 'Collapse into a Black Hole', s => s.allTime, 1e11, 500), G('q1', 'Tame a Singularity', s => s.life.best.singularity || 0, 1, 500), G('nova5', 'Go supernova 5 times', s => s.supernovas, 5, 800), G('t7', 'Make 1 quadrillion stardust', s => s.allTime, 1e15, 1000),
];

// ---------------- state
function fresh(prev) { return { dust: 0, total: 0, allTime: prev?.allTime || 0, clicks: 0, owned: {}, ups: [], dark: prev?.dark || 0, spent: prev?.spent || 0, perks: prev?.perks || [], goals: prev?.goals || [], life: prev?.life || { clicks: 0, comets: 0, over: 0, ups: 0, best: {} }, supernovas: prev?.supernovas || 0, milestones: prev?.milestones || [], mut: {}, picks: 0, gift: prev?.gift || 0, last: Date.now() }; }
let S = fresh(), buyMode = 1, tab = 'gens', frenzy = { prod: 1, click: 1, until: 0, label: '' }, heat = 0, overT = 0, C = null;
const perk = id => S.perks.includes(id);
// everything that depends on what you own is worked out once per change, not once per frame
function recalc() {
  const has = new Set(S.ups), mult = {}; for (const g of GENS) mult[g.id] = 1; let n = 0; for (const u of UPGRADES) if (has.has(u.id)) { if (u.click) n++; else mult[u.gen] *= u.mult; }
  for (const id of ['collector', 'miner', 'comet']) mult[id] *= 5 ** mut('low'); for (const id of ['swarm', 'forge', 'nebula']) mult[id] *= 3 ** mut('high');
  const dm = (1 + S.dark * 0.1) * (perk('dawn') ? 3 : 1) * 1.5 ** mut('all'); let d = 0; for (const g of GENS) d += own(S, g.id) * g.rate * mult[g.id]; C = { mult, dm, dps: d * dm, clickN: n, has }; const b = S.life.best; let a = 0; for (const g of GENS) { const o = own(S, g.id); a += o; if (o > (b[g.id] || 0)) b[g.id] = o; } if (a > (b.all || 0)) b.all = a; view?.counts(S.owned, C.dps); sig = '';
}
const live = () => performance.now() < frenzy.until, dps = () => C.dps * (live() ? frenzy.prod : 1), clickPower = () => (2 ** C.clickN * C.dm + C.dps * 0.012 * (C.clickN + 1)) * 3 ** mut('click') * (live() ? frenzy.click : 1) * (overT > 0 ? 5 : 1);
const cost = (g, k = 0) => Math.ceil(g.base * (perk('cheap') ? 0.85 : 1) * 0.85 ** mut('cheap') * 1.15 ** (own(S, g.id) + k)), bulk = (g, n) => Math.ceil(cost(g) * (1.15 ** n - 1) / 0.15), maxBuy = g => { const n = Math.floor(Math.log(S.dust * 0.15 / cost(g) + 1) / Math.log(1.15)); return Math.max(0, Math.min(1000, n)); };
const darkGain = () => S.total < 1e7 ? 0 : Math.floor(2.2 * (S.total / 1e6) ** 0.36), free = () => S.dark - S.spent;
function gain(n) { S.dust += n; S.total += n; S.allTime += n; }
function checks() { // a few times a second: milestones, goals, star tier
  for (const m of MILESTONES) if (S.allTime >= m && !S.milestones.includes(m)) { S.milestones.push(m); const c = 20 + MILESTONES.indexOf(m) * 25; Account.addCoins(c); coinToast(c, `${num(m)} stardust`); addXP(100 + MILESTONES.indexOf(m) * 80); }
  let t = 0; TIERS.forEach((x, i) => { if (S.total >= x.at) t = i; }); if (t !== tierI && view.nova < 0) { const up = t > tierI; tierI = t; view.setLook(t); if (up && booted) { banner(TIERS[t].name); play('s-tier', { vol: 0.8, wet: 0.5 }); view.shake = 1.2; view.burst(120, 40); view.tap(view.randomSpot(), true); Music.intensity(0.25 + t * 0.1); setTimeout(pickMut, 1500); } }
  const G = Account.data.darkGift || 0; if (G > (S.gift || 0)) { S.dark += G - (S.gift || 0); S.gift = G; recalc(); }   // unlock road
}
// picks owed: one per star stage reached, plus one for having gone supernova
const owed = () => Math.max(0, tierI) + (S.supernovas ? 1 : 0) - (S.picks || 0);
async function pickMut() {
  if (owed() <= 0 || drafting() || view.nova >= 0) return; S.mut ||= {}; const n = owed(), c = await draft({ pool: MUTS, have: S.mut, title: 'Your star is changing', sub: n > 1 ? `${n} mutations to pick. They last until it blows up` : 'Pick a mutation. It lasts until the star blows up', rerolls: 1 }); if (!c) return;
  S.picks = (S.picks || 0) + 1; if (c.id === 'fall') { const l = Math.max(C.dps * 600, clickPower() * 60); gain(l); banner('Windfall', `+${num(l)} stardust`); } recalc(); play('s-up', { vol: 0.6, wet: 0.4 }); view.burst(90, 36); save(); if (owed() > 0) pickMut(); }
let tierI = -1, booted = false;

// ---------------- layout
document.body.insertAdjacentHTML('beforeend', `<main class="sf"><div class="sky"></div>
  <div class="counter"><b id="dust">0</b><span id="dps"></span></div><div class="buff" id="buff"></div><div class="ban" id="ban"></div>
  <div class="goal" id="goal"></div><div class="tier" id="tier"><b></b><i><u></u></i><span></span></div>
  <div class="heat" id="heat"><i></i><span>OVERCHARGE</span></div><div class="nums" id="nums"></div>
  <div class="spot" id="spot"><i></i></div><button class="mutb" id="mutb"></button><div class="muts" id="muts"></div>
  <button class="comet" id="comet" aria-label="Catch the comet"><i></i></button>
  <aside class="shop"><div class="tabs">${[['gens', 'Build'], ['ups', 'Upgrades'], ['nova', 'Supernova'], ['goals', 'Goals']].map(([k, n]) => `<button data-t="${k}" class="${k === 'gens' ? 'on' : ''}">${n}<i></i></button>`).join('')}</div>
    <div class="buy" id="buyRow">${[1, 10, 100, 'max'].map(b => `<button data-b="${b}" class="${b === 1 ? 'on' : ''}">${b === 'max' ? 'Max' : '×' + b}</button>`).join('')}</div><div class="list" id="list"></div></aside></main>`);
const $ = q => document.querySelector(q), list = $('#list'), sky = $('.sky'), Q = getQuality();
const view = new Stage(sky, Q);
const panelW = () => innerWidth > 860 ? $('.shop').offsetWidth : 0, resize = () => view.resize(panelW()); addEventListener('resize', resize); resize();
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b)); $('#buyRow').style.display = tab === 'gens' ? '' : 'none'; sig = ''; list.scrollTop = 0; shop(); blip(520, 0.05, { vol: 0.05 }); });
document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { buyMode = b.dataset.b === 'max' ? 'max' : +b.dataset.b; document.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x === b)); sig = ''; shop(); });
let banT = 0; function banner(t, sub = '') { const b = $('#ban'); b.innerHTML = `<b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('on'), 2800); }

// ---------------- shop: rebuilt only when something in it changes
let sig = '';
function shop() {
  const av = UPGRADES.filter(u => !C.has.has(u.id) && u.req(S)), T = document.querySelectorAll('.tabs i'), nu = av.filter(u => u.cost <= S.dust).length, np = PERKS.filter(p => !perk(p.id) && p.cost <= free()).length; T[1].textContent = nu || ''; T[2].textContent = np || (darkGain() >= Math.max(3, S.dark * 0.5) ? '!' : '');
  if (tab === 'gens') {
    const rows = GENS.map((g, i) => { const n = buyMode === 'max' ? Math.max(1, maxBuy(g)) : buyMode, c = bulk(g, n); return { g, i, n, c, can: S.dust >= c, open: i === 0 || own(S, GENS[i - 1].id) > 0 || S.total >= g.base * 0.5 }; }), s = 'g' + rows.map(r => `${r.open | 0}${r.can | 0}${r.n},${own(S, r.g.id)}`).join('|'); if (s === sig) return; sig = s;
    const last = rows.findIndex(r => !r.open), vis = last < 0 ? rows : rows.slice(0, last + 1), tot = C.dps || 1;
    list.innerHTML = vis.map(({ g, i, n, c, can, open }) => open ? `<button class="gen ${can ? '' : 'no'}" data-g="${g.id}" style="--c:${GCOL[i]}"><span class="ic">${icon(g.id)}</span><span class="tx"><b>${g.name}</b><span>${own(S, g.id) ? `${num(own(S, g.id) * g.rate * C.mult[g.id] * C.dm)}/s · ${Math.round(own(S, g.id) * g.rate * C.mult[g.id] * C.dm / tot * 100)}% of output` : g.blurb}</span></span><span class="rt"><b>${own(S, g.id) || ''}</b><em>${num(c)}${n > 1 ? ` <small>×${n}</small>` : ''}</em></span>${bar(g)}</button>` : `<div class="gen locked"><span class="ic">?</span><span class="tx"><b>Unknown machine</b><span>Reach ${num(g.base * 0.5)} stardust to see it</span></span></div>`).join('');
  } else if (tab === 'ups') {
    const s = 'u' + av.map(u => u.id + (u.cost <= S.dust)).join(); if (s === sig) return; sig = s;
    list.innerHTML = av.length ? av.slice(0, 24).map(u => `<button class="gen ${u.cost <= S.dust ? '' : 'no'}" data-u="${u.id}" style="--c:${u.click ? '#ffc531' : GCOL[GI[u.gen]]}"><span class="ic">${icon(u.click ? 'click' : u.gen)}</span><span class="tx"><b>${u.name}</b><span>${u.desc}</span></span><span class="rt"><em>${num(u.cost)}</em></span></button>`).join('') : '<p class="empty">Nothing to upgrade yet. Own 10 of a machine to unlock its first one.</p>';
  } else if (tab === 'nova') {
    const g = darkGain(), s = 'n' + g + S.dark + S.perks.length + (S.total > 1e7); if (s === sig) return; sig = s;
    list.innerHTML = `<div class="nova"><p>Blow the star up and start again. You keep your <b>dark matter</b>: each one makes everything 10% stronger for good, and you can spend it on perks.</p>
      <div class="dmr"><div><b>${S.dark}</b><span>dark matter (+${fmt(S.dark * 10)}%)</span></div><div class="g"><b>+${g}</b><span>${g ? 'if you go now' : `at ${num(1e7)} this run`}</span></div></div>
      <button class="boom" id="boom" ${g ? '' : 'disabled'}>Go supernova</button></div>
      <h4>Perks <span>${free()} dark matter to spend</span></h4>${PERKS.map(p => `<button class="gen perk ${perk(p.id) ? 'have' : p.cost <= free() ? '' : 'no'}" data-p="${p.id}" style="--c:#c79bff"><span class="tx"><b>${p.name}</b><span>${p.desc}</span></span><span class="rt"><em>${perk(p.id) ? 'Owned' : p.cost}</em></span></button>`).join('')}`;
    $('#boom').onclick = supernova;
  } else {
    const s = 'o' + S.goals.length + GOALS.map(g => Math.min(100, g.f(S) / g.n * 100) | 0).join(); if (s === sig) return; sig = s;
    list.innerHTML = `<h4>Goals <span>${S.goals.length} of ${GOALS.length}</span></h4>` + [...GOALS].sort((a, b) => S.goals.includes(a.id) - S.goals.includes(b.id)).map(g => { const d = S.goals.includes(g.id); return `<div class="gl ${d ? 'ok' : ''}"><b>${g.text}</b><em>${d ? 'Done' : g.xp + ' XP'}</em>${d ? '' : `<i><u style="width:${Math.min(100, g.f(S) / g.n * 100)}%"></u></i>`}</div>`; }).join('');
  }
}
const bar = g => { const o = own(S, g.id), st = [0, 10, 25, 50, 75, 100, 150, 200, 300, 400], i = st.findIndex(x => x > o); return i > 0 ? `<i class="pb"><u style="width:${(o - st[i - 1]) / (st[i] - st[i - 1]) * 100}%"></u></i>` : ''; };
list.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.g) buyGen(GENS[GI[b.dataset.g]]); else if (b.dataset.u) buyUp(UPGRADES.find(u => u.id === b.dataset.u)); else if (b.dataset.p) buyPerk(PERKS.find(p => p.id === b.dataset.p)); });
function buyGen(g) {
  const n = buyMode === 'max' ? maxBuy(g) : buyMode, c = bulk(g, n); if (!n || S.dust < c) { blip(150, 0.1, { type: 'square', vol: 0.05 }); return; }
  const first = !own(S, g.id) && !S.life.best[g.id]; S.dust -= c; S.owned[g.id] = own(S, g.id) + n; track('starforge', 'builds', n); recalc(); play('s-buy', { vol: 0.55, rate: 0.8 + GI[g.id] * 0.09, wet: 0.2 }); view.tap(view.randomSpot()); if (first) { banner(g.name, g.blurb); view.shake = 0.6; } shop(); save();
}
function buyUp(u) { if (S.dust < u.cost) return; S.dust -= u.cost; S.ups.push(u.id); S.life.ups++; recalc(); play('s-up', { vol: 0.6, wet: 0.35 }); banner(u.name, u.desc); view.tap(view.randomSpot(), true); shop(); save(); }
function buyPerk(p) { if (perk(p.id) || p.cost > free()) return; S.perks.push(p.id); S.spent += p.cost; recalc(); play('s-up', { vol: 0.7, rate: 0.8, wet: 0.5 }); banner(p.name, p.desc); shop(); save(); }
function supernova() {
  const g = darkGain(); if (!g || view.nova >= 0) return; play('s-nova', { vol: 1, wet: 0.5 }); Music.intensity(0); $('.sf').classList.add('quiet');
  view.supernova(() => {
    const k = S; S = fresh(k); S.dark = k.dark + g; S.supernovas = k.supernovas + 1; if (perk('spare')) S.owned = { collector: 10, miner: 10 }; if (perk('mind')) S.ups = k.ups.filter(u => u.startsWith('click')); heat = overT = 0; spot.chain = 0; tierI = 0; view.setLook(0, true); recalc();
    Account.addCoins(150); coinToast(150, 'supernova'); addXP(500); banner('Supernova', `+${g} dark matter`); $('.sf').classList.remove('quiet'); Music.intensity(0.25); sig = ''; shop(); save(); setTimeout(pickMut, 1600);
  });
}

// ---------------- hitting the star
const pool = Array.from({ length: 16 }, () => { const e = document.createElement('span'); $('#nums').append(e); return e; }); let pi = 0, combo = 0, comboT = 0; const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
// weak spots: a crack opens somewhere on the star. Hit it before it closes, and again, and again
const spot = { p: null, t: 0, wait: 3, chain: 0, el: $('#spot') };
function stepSpot(dt) {
  if (view.nova >= 0 || S.life.clicks < 8) { if (spot.p) { spot.p = null; spot.el.classList.remove('on'); } return; }
  if (!spot.p) { if ((spot.wait -= dt) <= 0) { spot.p = view.randomSpot(); spot.t = 0; spot.life = Math.max(1.5, 3 - spot.chain * 0.05); spot.el.style.setProperty('--l', spot.life + 's'); spot.el.className = 'spot'; void spot.el.offsetWidth; spot.el.className = 'spot on'; } return; }
  spot.t += dt; const q = view.project(spot.p); spot.el.style.transform = `translate(${q[0]}px, ${q[1]}px)`; spot.x = q[0]; spot.y = q[1]; if (spot.t > spot.life) { spot.p = null; spot.el.className = 'spot'; if (spot.chain >= 5) banner('Chain over', `${spot.chain} in a row`); spot.chain = 0; spot.wait = 1.1; }
}
function hit(p, x, y, auto = false) {
  const bull = !auto && spot.p && x != null && Math.hypot(x - spot.x, y - spot.y) < 44; if (bull) { spot.chain++; S.life.chain = Math.max(S.life.chain || 0, spot.chain); heat = Math.min(1, heat + 0.05); spot.p = null; spot.el.className = 'spot hit'; spot.wait = 0.4; play('s-crit', { vol: 0.35, rate: 0.8 * 2 ** (Math.min(24, spot.chain) / 24), wet: 0.3 }); view.burst(26, 26); if (spot.chain % 10 === 0) { banner(`${spot.chain} in a row`, 'Weak spots'); view.shake = 0.8; } }
  const crit = Math.random() < (perk('crit') ? 0.10 : 0.04) + 0.08 * mut('crit'), v = clickPower() * (crit ? 12 : 1) * (bull ? 4 * (1 + Math.min(20, spot.chain) * 0.05) * 2 ** mut('spot') : 1); gain(v); view.tap(p, crit); if (auto) return; S.clicks++; S.life.clicks++; clicks++;
  comboT = 0.7; combo = Math.min(combo + 1, 44); if (overT <= 0) { heat = Math.min(1, heat + 0.028 * 2 ** mut('over')); if (heat >= 1) { overT = perk('over') ? 20 : 10; S.life.over++; play('s-over', { vol: 0.8, wet: 0.4 }); banner('Overcharged', 'Every hit is worth five'); view.shake = 1.4; } }
  play('s-hit', { vol: 0.42, rate: 2 ** ((SCALE[combo / 4 | 0] || 0) / 12) * (overT > 0 ? 1.5 : 1), wet: 0.25 }); if (crit) play('s-crit', { vol: 0.6, wet: 0.4 });
  if (x == null) [x, y] = view.project(p); const e = pool[pi = (pi + 1) % 16]; e.textContent = (crit ? 'LUCKY ' : bull ? `×${spot.chain} ` : '') + '+' + num(v); e.className = ''; e.style.left = x + (Math.random() - 0.5) * 30 + 'px'; e.style.top = y - 10 + 'px'; void e.offsetWidth; e.className = crit || bull ? 'on crit' : 'on';
}
let clicks = 0, dn = null; const cv = view.canvas;
cv.addEventListener('pointerdown', e => { start(); const p = view.nova < 0 && view.pick(e.offsetX, e.offsetY); if (p) { hit(p, e.offsetX, e.offsetY); return; } dn = { x: e.clientX, y: e.clientY }; view.drag = true; view.vy = 0; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (dn) { const dx = e.clientX - dn.x, dy = e.clientY - dn.y; dn = { x: e.clientX, y: e.clientY }; view.yaw -= dx * 0.006; view.vy = -dx * 0.25; view.pitch = Math.max(-0.2, Math.min(1.2, view.pitch + dy * 0.004)); } else cv.style.cursor = view.pick(e.offsetX, e.offsetY) ? 'pointer' : 'grab'; });
for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => { dn = null; view.drag = false; });
cv.addEventListener('wheel', e => { e.preventDefault(); view.zoom = Math.max(0.55, Math.min(1.7, (view.zoom || 1) * (1 + e.deltaY * 0.0009))); }, { passive: false });
addEventListener('keydown', e => { if (e.repeat || !['Space', 'Enter', 'NumpadEnter'].includes(e.code) || e.target.closest?.('input,textarea,button')) return; e.preventDefault(); start(); if (view.nova >= 0) return; const p = view.randomSpot(), q = view.project(p); hit(p, null, null); });

// ---------------- sound
let started = false;
function start() {
  if (started || !actx()) return; started = true; setRoom(2.6, 2.4, 0.7); Music.play('starforge', 0.25 + Math.max(0, tierI) * 0.1);
  bake('s-hit', 0.5, (oc, k) => { k.osc({ dur: 0.35, f: 330, type: 'triangle', vol: 0.5 }); k.osc({ dur: 0.18, f: 660, vol: 0.2 }); k.osc({ dur: 0.08, f: 120, f2: 60, vol: 0.5 }); k.noise({ dur: 0.02, f: 4000, vol: 0.15 }); });
  bake('s-crit', 0.9, (oc, k) => { [880, 1109, 1319, 1760].forEach((f, i) => k.osc({ t: i * 0.05, dur: 0.5, f, type: 'triangle', vol: 0.16 })); k.osc({ dur: 0.3, f: 90, f2: 40, vol: 0.7 }); });
  bake('s-buy', 0.6, (oc, k) => { k.osc({ dur: 0.12, f: 196, type: 'square', cut: 900, vol: 0.25 }); k.osc({ t: 0.06, dur: 0.4, f: 392, type: 'triangle', vol: 0.4 }); k.noise({ dur: 0.05, f: 2500, vol: 0.25 }); });
  bake('s-up', 1.4, (oc, k) => { [392, 494, 587, 784].forEach((f, i) => { k.osc({ t: i * 0.07, dur: 0.9, f, type: 'sawtooth', cut: 2600, cut2: 400, vol: 0.12 }); k.osc({ t: i * 0.07, dur: 0.8, f: f * 2, type: 'triangle', vol: 0.08 }); }); });
  bake('s-over', 1.6, (oc, k) => { k.osc({ dur: 0.8, f: 110, f2: 880, type: 'sawtooth', cut: 500, cut2: 5000, vol: 0.25, drive: 2 }); k.noise({ dur: 0.8, a: 0.4, f: 800, f2: 7000, type: 'bandpass', vol: 0.4 }); k.osc({ t: 0.7, dur: 0.8, f: 70, f2: 35, vol: 0.9, drive: 2 }); });
  bake('s-tier', 3, (oc, k) => { [131, 196, 262, 330, 392, 523].forEach((f, i) => k.osc({ t: i * 0.06, a: 0.05, dur: 2.2, f, type: 'sawtooth', cut: 3000, cut2: 300, vol: 0.12, det: i * 3 })); k.osc({ dur: 1.4, f: 60, f2: 30, vol: 0.8 }); k.noise({ dur: 1.6, f: 5000, f2: 300, vol: 0.2 }); });
  bake('s-comet', 1.2, (oc, k) => { [1047, 1319, 1568, 2093].forEach((f, i) => k.osc({ t: i * 0.06, dur: 0.7, f, vol: 0.2 })); });
  bake('s-nova', 6, (oc, k) => { k.osc({ dur: 0.05, hold: 1.4, a: 1.4, f: 60, f2: 700, type: 'sawtooth', cut: 200, cut2: 3000, vol: 0.4, drive: 2 }); k.noise({ dur: 0.05, a: 1.45, f: 300, f2: 6000, vol: 0.4 }); k.noise({ t: 1.5, dur: 0.6, f: 9000, f2: 400, vol: 1, drive: 4 }); k.osc({ t: 1.5, dur: 3, f: 90, f2: 22, vol: 1, drive: 3 }); k.noise({ t: 1.55, dur: 4.2, f: 900, f2: 60, vol: 0.8, drive: 2 }); });
}

// ---------------- comets cross the sky now and then
const cometEl = $('#comet'); let cometAt = 0, cometT = 0; const cometGap = () => (26 + Math.random() * 24) * (perk('magnet') ? 0.5 : 1) * 0.5 ** mut('comet');
function spawnComet() { cometT = 9; const w = innerWidth - panelW(), l = Math.random() < 0.5, y = innerHeight * (0.16 + Math.random() * 0.45); cometEl.style.setProperty('--x0', (l ? -90 : w + 20) + 'px'); cometEl.style.setProperty('--x1', (l ? w + 20 : -90) + 'px'); cometEl.style.setProperty('--y0', y + 'px'); cometEl.style.setProperty('--y1', y + (Math.random() - 0.5) * innerHeight * 0.4 + 'px'); cometEl.style.setProperty('--r', (l ? 0 : 180) + 'deg'); cometEl.classList.add('on'); play('s-comet', { vol: 0.25, rate: 0.6, wet: 0.6 }); }
cometEl.onclick = () => {
  if (!cometT) return; cometEl.classList.remove('on'); cometT = 0; cometAt = cometGap(); S.life.comets++; track('starforge', 'comets'); addXP(30); play('s-comet', { vol: 0.8, wet: 0.5 }); view.burst(140, 45); const r = Math.random(), L = (perk('tail') ? 2 : 1) * 2 ** mut('long'), now = performance.now();
  if (r < 0.45) frenzy = { prod: 7, click: 1, until: now + 30000 * L, label: 'Everything makes 7× more' }; else if (r < 0.75) frenzy = { prod: 1, click: 77, until: now + 12000 * L, label: 'Hits are worth 77× more' }; else { const lump = Math.max(C.dps * 600, clickPower() * 50); gain(lump); frenzy.label = ''; banner('Comet cargo', `+${num(lump)} stardust`); return; } banner('Comet caught', frenzy.label); Music.intensity(0.95);
};

// ---------------- loop & saving
let last = performance.now(), saveT = 0, uiT = 0, chkT = 0, autoT = 0, shown = 0; const E = { dust: $('#dust'), dps: $('#dps'), tb: $('#tier b'), tu: $('#tier u'), ts: $('#tier span'), buff: $('#buff'), heat: $('#heat'), hi: $('#heat i'), goal: $('#goal'), mb: $('#mutb'), ms: $('#muts') }, txt = (e, s) => { if (e._t !== s) e.textContent = e._t = s; };
function save() { S.last = Date.now(); Account.update(d => { d.clicker = JSON.parse(JSON.stringify(S)); }); }
function loop(now) {
  requestAnimationFrame(loop); const raw = now - last, dt = Math.min(1, raw / 1000), fdt = Math.min(0.05, dt); last = now; if (view.nova < 0) gain(dps() * dt);
  comboT -= dt; if (comboT < 0) combo = 0; if (overT > 0) { overT -= dt; heat = Math.max(0, overT / (perk('over') ? 20 : 10)); if (overT <= 0) { heat = 0; Music.intensity(0.25 + tierI * 0.1); } } else if (comboT < 0) heat = Math.max(0, heat - dt * 0.12);
  view.U.heat.value += ((overT > 0 ? 1 : heat * 0.35 + (live() ? 0.5 : 0)) - view.U.heat.value) * Math.min(1, dt * 4); if (perk('auto') && view.nova < 0) { autoT += dt; if (autoT > 0.25) { autoT %= 0.25; hit(view.randomSpot(), 0, 0, true); } }
  stepSpot(fdt); view.frame(fdt, now / 1000 % 7200, raw); E.hi.style.transform = `scaleX(${heat.toFixed(3)})`;
  uiT -= dt; if (uiT <= 0) {
    uiT = 0.08; txt(E.dust, num(S.dust)); txt(E.dps, `${num(dps())} a second · ${num(clickPower())} a hit`); const T = TIERS[tierI] || TIERS[0], N = TIERS[tierI + 1]; txt(E.tb, T.name); E.tu.style.transform = `scaleX(${N ? Math.min(1, (S.total - T.at) / (N.at - T.at)).toFixed(3) : 1})`; txt(E.ts, N ? `${N.name} at ${num(N.at)}` : 'As far as a star can go');
    const on = live(); txt(E.buff, on ? `${frenzy.label} · ${Math.ceil((frenzy.until - now) / 1000)}s` : ''); E.buff.classList.toggle('on', on); E.heat.classList.toggle('hot', overT > 0); E.heat.classList.toggle('show', heat > 0.02); const ow = drafting() || view.nova >= 0 ? 0 : owed(); E.mb.classList.toggle('on', ow > 0); txt(E.mb, ow > 0 ? `Pick ${ow > 1 ? ow + ' mutations' : 'a mutation'}` : ''); const ms = JSON.stringify(S.mut || {}); if (E.ms._t !== ms) { E.ms._t = ms; E.ms.innerHTML = MUTS.filter(m => mut(m.id) && m.id !== 'fall').map(m => `<span style="color:${m.color}" title="${m.name}: ${m.desc}">${cardIcon(m.icon)}${mut(m.id) > 1 ? `<b>${mut(m.id)}</b>` : ''}</span>`).join(''); } shop();
  }
  chkT -= dt; if (chkT <= 0) {
    chkT = 0.4; checks(); if (clicks) { track('starforge', 'clicks', clicks); clicks = 0; } const g = GOALS.find(x => !S.goals.includes(x.id)); for (const x of GOALS) if (!S.goals.includes(x.id) && x.f(S) >= x.n) { S.goals.push(x.id); addXP(x.xp); Account.addCoins(10); if (booted) pop('GOAL', x.text, `+${x.xp} XP · +10 coins`); break; }
    if (g) { const h = Math.min(g.n, g.f(S)), s = `<span>Goal</span><b>${g.text}</b>${g.n > 1 ? `<i><u style="width:${h / g.n * 100}%"></u></i>` : ''}`; if (E.goal._t !== s) E.goal.innerHTML = E.goal._t = s; } else E.goal.hidden = true;
  }
  if (cometT > 0) { cometT -= dt; if (cometT <= 0) { cometT = 0; cometEl.classList.remove('on'); cometAt = cometGap(); } } else if ((cometAt -= dt) <= 0 && view.nova < 0) spawnComet();
  saveT += dt; if (saveT > 6) { saveT = 0; if (view.nova < 0) save(); }
}
Account.ready.then(() => {
  const sv = Account.data.clicker; if (sv) { S = { ...fresh(), ...sv, life: { ...fresh().life, ...(sv.life || {}) } }; if (!sv.life) { S.life.clicks = sv.clicks || 0; S.life.ups = (sv.ups || []).length; S.life.best = { ...sv.owned }; } } cometAt = 18 + Math.random() * 12; recalc(); let t = 0; TIERS.forEach((x, i) => { if (S.total >= x.at) t = i; }); tierI = t; view.setLook(t, true);
  if (sv) { const h = perk('long') ? 24 : 8, away = Math.min(h * 3600, (Date.now() - (sv.last || Date.now())) / 1000); if (away > 60) { const e = C.dps * away * (perk('long') ? 1 : 0.5); if (e > 0) { gain(e); setTimeout(() => banner('Welcome back', `+${num(e)} stardust while you were away`), 700); } } }
  resize(); shop(); checks(); setTimeout(() => { booted = true; }, 900); requestAnimationFrame(loop);
});
$('#mutb').onclick = pickMut;
addEventListener('beforeunload', () => { if (view.nova < 0) save(); });
window.__sf = { pickMut, spot, MUTS, get S() { return S; }, view, gain, buyGen, buyUp, recalc, GENS, UPGRADES, spawnComet, supernova, hit, shop, checks };
