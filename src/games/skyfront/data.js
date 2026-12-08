// Aircraft and weapon data. Numbers are based on the real jets (mass, thrust, wing area),
// then nudged so they feel good in a game: same ballpark speeds, turn rates and energy bleed.
export const AIRCRAFT = {
  f16: {
    id: 'f16', name: 'F-16C Fighting Falcon', short: 'F-16C', role: 'Multirole fighter', nation: 'USA',
    mass: 12000, thrustMil: 76000, thrustAB: 127000, S: 27.9, CLa: 4.6, stall: 25, CD0: 0.021, K: 0.12,
    gMax: 9, roll: 300, pitchRate: 26, hp: 100, radius: 6.5, len: 15,
    gun: { name: 'M61A1 Vulcan 20 mm', rate: 40, muzzle: 1050, dmg: 8, ammo: 510, spread: 0.0016 },
    missiles: { n: 4, name: 'AIM-9M Sidewinder', range: 3500, turnG: 35, speed: 850, seeker: 14 },
    flares: 40, bombs: 0, color: '#36dcff',
    blurb: 'Light, twitchy and brutally fast in a sustained turn. The Vulcan shreds anything in front of it.',
  },
  mig29: {
    id: 'mig29', name: 'MiG-29A Fulcrum', short: 'MiG-29', role: 'Air superiority', nation: 'USSR',
    mass: 13500, thrustMil: 98000, thrustAB: 162000, S: 38, CLa: 4.6, stall: 28, CD0: 0.024, K: 0.11,
    gMax: 9, roll: 270, pitchRate: 28, hp: 110, radius: 7, len: 17.3,
    gun: { name: 'GSh-30-1 30 mm', rate: 24, muzzle: 870, dmg: 16, ammo: 150, spread: 0.0018 },
    missiles: { n: 4, name: 'R-73 Archer', range: 3800, turnG: 42, speed: 820, seeker: 22 },
    flares: 40, bombs: 0, color: '#ff4d5a',
    blurb: 'Huge thrust, a dogfight missile that can look way off-boresight, and a 30 mm that hits like a truck.',
  },
  su27: {
    id: 'su27', name: 'Su-27S Flanker', short: 'Su-27', role: 'Heavy fighter', nation: 'USSR',
    mass: 23000, thrustMil: 150000, thrustAB: 250000, S: 62, CLa: 4.7, stall: 30, CD0: 0.024, K: 0.11,
    gMax: 9, roll: 230, pitchRate: 25, hp: 150, radius: 9, len: 22,
    gun: { name: 'GSh-30-1 30 mm', rate: 24, muzzle: 870, dmg: 16, ammo: 150, spread: 0.0018 },
    missiles: { n: 6, name: 'R-73 Archer', range: 3800, turnG: 42, speed: 820, seeker: 22 },
    flares: 60, bombs: 0, color: '#ffb02e',
    blurb: 'Big, tough and full of fuel. Six missiles and the high-alpha manners of a much smaller jet.',
  },
  m2000: {
    id: 'm2000', name: 'Mirage 2000C', short: 'Mirage 2000', role: 'Interceptor', nation: 'France',
    mass: 10500, thrustMil: 64000, thrustAB: 95000, S: 41, CLa: 3.9, stall: 30, CD0: 0.019, K: 0.16,
    gMax: 9, roll: 290, pitchRate: 28, hp: 95, radius: 6.5, len: 14.4,
    gun: { name: '2 × DEFA 554 30 mm', rate: 34, muzzle: 820, dmg: 13, ammo: 250, spread: 0.002 },
    missiles: { n: 4, name: 'R.550 Magic 2', range: 3300, turnG: 38, speed: 860, seeker: 16 },
    flares: 40, bombs: 0, color: '#2bff88',
    blurb: 'A delta: incredible instant turn and climb, but pull too long and it bleeds speed like crazy.',
  },
  b2: {
    id: 'b2', name: 'B-2A Spirit', short: 'B-2', role: 'Stealth bomber', nation: 'USA',
    mass: 150000, thrustMil: 340000, thrustAB: 340000, S: 478, CLa: 3.6, stall: 18, CD0: 0.013, K: 0.05,
    gMax: 3, roll: 55, pitchRate: 9, hp: 650, radius: 24, len: 21, stealth: true,
    gun: null,
    missiles: { n: 0 },
    flares: 80, bombs: 16, bomb: { name: 'GBU-31 2000 lb', dmg: 900, radius: 70 }, color: '#b15cff',
    blurb: 'Slow and enormous, but missiles struggle to lock it and it hides from radar until close. Sixteen 2000 lb bombs for the enemy bases.',
  },
};
export const ORDER = ['f16', 'mig29', 'su27', 'm2000', 'b2'];

export const G = 9.81;
export const WORLD = { size: 36000, sea: 0, ceiling: 15000 };
export const TEAM = { a: { name: 'Blue', color: '#36a6ff' }, b: { name: 'Red', color: '#ff4d5a' } };
export const ROUND_SCORE = 60;          // first team to this many points wins the round
export const BASE_RESPAWN = 120;        // seconds before a destroyed base is rebuilt
export const MAX_PLANES = 16;           // humans + bots on the map

// air density with altitude (ISA-ish, exponential)
export const rho = h => 1.225 * Math.exp(-Math.max(0, h) / 8500);
// speed of sound falls a bit with altitude
export const sos = h => 340 - Math.min(45, Math.max(0, h) * 0.004);
