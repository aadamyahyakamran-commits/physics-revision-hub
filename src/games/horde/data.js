// Weapons, passives and enemies for Hordebreaker.
export const WEAPONS = {
  blaster: { name: 'Pulse Blaster', icon: '✦', color: '#c6ff2e', desc: ['Fires at the nearest enemy', '+1 projectile', '+30% damage', '+1 projectile, pierce 1', '+40% fire rate'], base: { cd: 0.55, dmg: 14, count: 1, pierce: 0, speed: 620 } },
  orbit: { name: 'Orbit Blades', icon: '◌', color: '#36dcff', desc: ['2 blades circle you', '+1 blade', '+35% damage', '+1 blade, +25% radius', '+1 blade, faster spin'], base: { dmg: 10, count: 2, radius: 70, spin: 3.2 } },
  nova: { name: 'Shock Nova', icon: '◎', color: '#ffc531', desc: ['Blast ring every 2.4s', '+35% radius', '+40% damage', 'Knocks enemies back harder', 'Every 1.6s'], base: { cd: 2.4, dmg: 22, radius: 120, knock: 260 } },
  chain: { name: 'Chain Lightning', icon: 'ϟ', color: '#b18cff', desc: ['Zaps 3 enemies in a chain', '+2 jumps', '+35% damage', '+2 jumps', 'Twice as often'], base: { cd: 1.6, dmg: 18, jumps: 3 } },
  rockets: { name: 'Swarm Rockets', icon: '➹', color: '#ff7a3d', desc: ['Homing rockets that explode', '+1 rocket', '+40% blast radius', '+1 rocket, +30% damage', '+2 rockets'], base: { cd: 2.0, dmg: 26, count: 2, blast: 60 } },
  lance: { name: 'Laser Lance', icon: '⟋', color: '#ff3d7f', desc: ['Piercing beam where you move', '+40% damage', 'Beam twice as wide', '+1 beam behind you', 'Every 0.9s'], base: { cd: 1.3, dmg: 30, width: 14, back: false } },
};
export const PASSIVES = {
  might: { name: 'Overclock', icon: '▲', desc: '+15% damage', max: 5 },
  haste: { name: 'Coolant', icon: '❄', desc: '-8% cooldowns', max: 5 },
  vigor: { name: 'Plating', icon: '♥', desc: '+25 max HP and heal 25', max: 5 },
  boots: { name: 'Thrusters', icon: '»', desc: '+10% move speed', max: 4 },
  magnet: { name: 'Magnet', icon: '◆', desc: '+40% pickup range', max: 4 },
  area: { name: 'Amplifier', icon: '◍', desc: '+12% area', max: 4 },
  regen: { name: 'Nanites', icon: '+', desc: 'Regenerate 1 HP/s', max: 3 },
};
export const ENEMIES = {
  grunt: { hp: 18, speed: 70, r: 13, dmg: 8, xp: 1, color: '#ff4d6a', shape: 'circle' },
  dasher: { hp: 12, speed: 140, r: 10, dmg: 6, xp: 1, color: '#ffb13d', shape: 'tri' },
  tank: { hp: 120, speed: 42, r: 24, dmg: 16, xp: 5, color: '#9b5cff', shape: 'square' },
  spitter: { hp: 30, speed: 55, r: 14, dmg: 6, xp: 3, color: '#3dffb0', shape: 'diamond', ranged: true },
  swarm: { hp: 6, speed: 115, r: 7, dmg: 4, xp: 1, color: '#ff7ad9', shape: 'circle' },
  elite: { hp: 420, speed: 65, r: 30, dmg: 22, xp: 25, color: '#ffe14d', shape: 'hex', elite: true },
  boss: { hp: 5200, speed: 58, r: 64, dmg: 34, xp: 200, color: '#ff2a3a', shape: 'boss', boss: true },
};
// what spawns over time (minutes)
export function waveAt(min) {
  const pool = [['grunt', 10]];
  if (min > 0.6) pool.push(['dasher', 6]);
  if (min > 1.5) pool.push(['swarm', 8]);
  if (min > 2.2) pool.push(['spitter', 4]);
  if (min > 3) pool.push(['tank', 3]);
  const rate = 1.4 + min * 1.25;         // spawns per second
  const hpMul = 1 + min * 0.28;
  return { pool, rate, hpMul };
}
export const RUN_LENGTH = 600; // 10 minutes to win
