// Agents, weapons, skins and crates for Rift Protocol.
export const AGENTS = [
  { id: 'volt', name: 'Volt', role: 'Duelist', color: 0xc6ff2e, accent: 0x2b3a10, helmet: 'visor', blurb: 'Fast and loud. Dashes into fights and shocks everyone in them.',
    q: { id: 'dash', name: 'Surge Dash', cd: 6, desc: 'Burst forward at high speed.' },
    e: { id: 'shock', name: 'Shock Grenade', cd: 14, desc: 'Throw a grenade that zaps everything nearby for 70.' } },
  { id: 'wraith', name: 'Wraith', role: 'Controller', color: 0x9b7bff, accent: 0x231a40, helmet: 'hood', blurb: 'Blinks through space and hides the battlefield in smoke.',
    q: { id: 'blink', name: 'Blink', cd: 7, desc: 'Teleport 9 metres where you are looking.' },
    e: { id: 'smoke', name: 'Void Smoke', cd: 16, desc: 'Drop a smoke sphere that blocks sight for 9s.' } },
  { id: 'bastion', name: 'Bastion', role: 'Sentinel', color: 0x36dcff, accent: 0x0f2c3a, helmet: 'dome', blurb: 'Builds cover anywhere and soaks up damage.',
    q: { id: 'wall', name: 'Barrier', cd: 15, desc: 'Raise a wall that stops bullets for 8s.' },
    e: { id: 'overshield', name: 'Overshield', cd: 18, desc: 'Gain +50 shield instantly.' } },
  { id: 'hawk', name: 'Hawk', role: 'Initiator', color: 0xffa531, accent: 0x3a2408, helmet: 'crest', blurb: 'Scans for enemies and grapples onto high ground.',
    q: { id: 'recon', name: 'Recon Pulse', cd: 16, desc: 'Reveal all enemies through walls for 4s.' },
    e: { id: 'grapple', name: 'Grapple', cd: 8, desc: 'Pull yourself to the surface you aim at.' } },
  { id: 'pulse', name: 'Pulse', role: 'Support', color: 0x5dffb0, accent: 0x0d3324, helmet: 'halo', blurb: 'Heals up, places launch pads and keeps the team moving.',
    q: { id: 'heal', name: 'Regen', cd: 14, desc: 'Heal 70 HP over 3 seconds.' },
    e: { id: 'pad', name: 'Launch Pad', cd: 12, desc: 'Place a pad that launches anyone who steps on it.' } },
  { id: 'blaze', name: 'Blaze', role: 'Duelist', color: 0xff4d5e, accent: 0x3a0d12, helmet: 'horns', blurb: 'Sets the floor on fire and rockets into the sky.',
    q: { id: 'fire', name: 'Firebomb', cd: 14, desc: 'Throw a bomb that leaves a burning zone.' },
    e: { id: 'updraft', name: 'Updraft', cd: 9, desc: 'Launch yourself high into the air.' } },
];

export const WEAPONS = {
  rifle: { id: 'rifle', name: 'Arc Rifle', slot: 1, auto: true, rpm: 600, dmg: 34, head: 2.9, mag: 25, reload: 2.2, spread: 0.004, moveSpread: 0.03, airSpread: 0.09, recoil: 0.012, range: 120, zoom: 1.25, speedMul: 0.95 },
  smg: { id: 'smg', name: 'Viper SMG', slot: 1, auto: true, rpm: 900, dmg: 22, head: 2.5, mag: 30, reload: 1.8, spread: 0.012, moveSpread: 0.016, airSpread: 0.04, recoil: 0.007, range: 60, zoom: 1.15, speedMul: 1.05 },
  sniper: { id: 'sniper', name: 'Longshot', slot: 1, auto: false, rpm: 45, dmg: 95, head: 2.2, mag: 5, reload: 3.0, spread: 0.0, moveSpread: 0.07, airSpread: 0.15, recoil: 0.06, range: 300, zoom: 3.5, scopedSpread: 0.0, speedMul: 0.9 },
  pistol: { id: 'pistol', name: 'Flicker', slot: 2, auto: false, rpm: 380, dmg: 28, head: 3.2, mag: 12, reload: 1.4, spread: 0.006, moveSpread: 0.02, airSpread: 0.05, recoil: 0.018, range: 70, zoom: 1.15, speedMul: 1.08 },
};
export const PRIMARIES = ['rifle', 'smg', 'sniper'];

export const RARITY = {
  common: { name: 'Common', color: '#9aa3b5', weight: 60 },
  rare: { name: 'Rare', color: '#4b8dff', weight: 26 },
  epic: { name: 'Epic', color: '#b25cff', weight: 10 },
  legendary: { name: 'Legendary', color: '#ffc531', weight: 3.4 },
  mythic: { name: 'Mythic', color: '#ff3d5a', weight: 0.6 },
};

// Skin "looks" are drawn procedurally in textures.js
export const LOOKS = [
  { id: 'urban', name: 'Urban', rarity: 'common' },
  { id: 'sand', name: 'Dune', rarity: 'common' },
  { id: 'forest', name: 'Woodland', rarity: 'common' },
  { id: 'slate', name: 'Slate', rarity: 'common' },
  { id: 'carbon', name: 'Carbon', rarity: 'rare' },
  { id: 'tiger', name: 'Tiger', rarity: 'rare' },
  { id: 'ice', name: 'Glacier', rarity: 'rare' },
  { id: 'circuit', name: 'Circuit', rarity: 'rare' },
  { id: 'neongrid', name: 'Neon Grid', rarity: 'epic' },
  { id: 'lava', name: 'Magma', rarity: 'epic' },
  { id: 'sakura', name: 'Sakura', rarity: 'epic' },
  { id: 'galaxy', name: 'Galaxy', rarity: 'legendary' },
  { id: 'gold', name: 'Gilded', rarity: 'legendary' },
  { id: 'prism', name: 'Prism', rarity: 'mythic', animated: true },
  { id: 'void', name: 'Event Horizon', rarity: 'mythic', animated: true },
];
export const SKINS = [];
for (const w of Object.keys(WEAPONS)) for (const l of LOOKS) SKINS.push({ id: `${w}_${l.id}`, weapon: w, look: l.id, name: `${WEAPONS[w].name} | ${l.name}`, rarity: l.rarity, animated: !!l.animated });
export const skinById = id => SKINS.find(s => s.id === id);

export const CRATES = [
  { id: 'standard', name: 'Standard Crate', price: 250, color: '#36dcff', odds: { common: 60, rare: 28, epic: 9, legendary: 2.5, mythic: 0.5 } },
  { id: 'elite', name: 'Elite Crate', price: 650, color: '#ffc531', odds: { common: 0, rare: 52, epic: 33, legendary: 12, mythic: 3 } },
  { id: 'mythic', name: 'Rift Crate', price: 1500, color: '#ff3d5a', odds: { common: 0, rare: 0, epic: 55, legendary: 35, mythic: 10 } },
];
export function rollSkin(crate) {
  const r = Math.random() * 100;
  let acc = 0, rar = 'common';
  for (const [k, v] of Object.entries(crate.odds)) { acc += v; if (r < acc) { rar = k; break; } }
  const pool = SKINS.filter(s => s.rarity === rar);
  return pool[(Math.random() * pool.length) | 0];
}
export const DUPE_REFUND = { common: 40, rare: 90, epic: 200, legendary: 450, mythic: 900 };

export const MAPS = [
  { id: 'facility', name: 'Facility', blurb: 'Indoor research complex: catwalk hall, storage and server wings.' },
  { id: 'yard', name: 'Neon Yard', blurb: 'Open courtyard, central tower, wall-run lanes.' },
  { id: 'skyline', name: 'Skyline', blurb: 'Night rooftops linked by launch pads and bridges.' },
];
export const DIFFS = {
  easy: { name: 'Easy', react: 0.55, aim: 2.6, err: 0.09, burst: 0.35 },
  normal: { name: 'Normal', react: 0.34, aim: 4.5, err: 0.055, burst: 0.55 },
  hard: { name: 'Hard', react: 0.22, aim: 7, err: 0.032, burst: 0.75 },
  insane: { name: 'Insane', react: 0.13, aim: 11, err: 0.016, burst: 0.95 },
};
export const BOT_NAMES = ['Rook', 'Nova', 'Kite', 'Ember', 'Zero', 'Jinx', 'Halo', 'Static', 'Moss', 'Vex', 'Orbit', 'Quill', 'Rune', 'Sable', 'Tango', 'Echo'];
