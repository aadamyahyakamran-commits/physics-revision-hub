// Skyfront aircraft. Arcade numbers tuned for feel: every jet is easy to fly, and they differ
// in speed, turn, toughness and firepower rather than in how hard they are to control.
export const AIRCRAFT = {
  f16: {
    id: 'f16', name: 'F-16C Fighting Falcon', short: 'F-16C', role: 'Agile multirole', color: '#36dcff',
    blurb: 'Light, quick-rolling and fast. The Vulcan cannon sprays a thick stream of 20 mm.',
    len: 15, radius: 7.5, hp: 100,
    speed: { min: 70, cruise: 230, max: 310, boost: 420 }, accel: 34,
    pitch: 72, roll: 260, yaw: 22,
    guns: [{ x: -0.95, y: 0.35, z: -4.6 }],
    gun: { name: 'M61 Vulcan 20 mm', rate: 50, vel: 1150, dmg: 3.2, heat: 0.0085 },
    msl: { n: 4, name: 'AIM-9X Sidewinder', reload: 9 }, flares: 3,
    stats: { speed: 0.8, turn: 0.85, armour: 0.45, guns: 0.6 },
  },
  mig29: {
    id: 'mig29', name: 'MiG-29A Fulcrum', short: 'MiG-29', role: 'Dogfighter', color: '#ff6a5a',
    blurb: 'Huge thrust and the tightest turn here. Its 30 mm hits like a truck but fires slower.',
    len: 17.3, radius: 8, hp: 110,
    speed: { min: 72, cruise: 225, max: 300, boost: 410 }, accel: 40,
    pitch: 80, roll: 240, yaw: 24,
    guns: [{ x: -1.05, y: 0.15, z: -4.2 }],
    gun: { name: 'GSh-30-1 30 mm', rate: 26, vel: 1000, dmg: 6.6, heat: 0.0125 },
    msl: { n: 4, name: 'R-73 Archer', reload: 9 }, flares: 3,
    stats: { speed: 0.75, turn: 1, armour: 0.55, guns: 0.75 },
  },
  su27: {
    id: 'su27', name: 'Su-27S Flanker', short: 'Su-27', role: 'Heavy fighter', color: '#ffb02e',
    blurb: 'Big, tough and long-legged. Six missiles and a 30 mm, but it rolls like the heavy jet it is.',
    len: 22, radius: 10, hp: 160,
    speed: { min: 75, cruise: 235, max: 320, boost: 430 }, accel: 32,
    pitch: 64, roll: 200, yaw: 20,
    guns: [{ x: 1.25, y: 0.25, z: -5.4 }],
    gun: { name: 'GSh-30-1 30 mm', rate: 26, vel: 1000, dmg: 6.6, heat: 0.0115 },
    msl: { n: 6, name: 'R-73 Archer', reload: 8 }, flares: 4,
    stats: { speed: 0.85, turn: 0.65, armour: 0.85, guns: 0.75 },
  },
  m2000: {
    id: 'm2000', name: 'Mirage 2000C', short: 'Mirage 2000', role: 'Interceptor', color: '#2bff88',
    blurb: 'The fastest jet here, with twin 30 mm cannons. A delta: amazing instant turn, but it bleeds speed.',
    len: 14.4, radius: 7, hp: 90,
    speed: { min: 80, cruise: 245, max: 335, boost: 450 }, accel: 36,
    pitch: 76, roll: 280, yaw: 20,
    guns: [{ x: -0.62, y: -0.45, z: -3.4 }, { x: 0.62, y: -0.45, z: -3.4 }],
    gun: { name: '2 × DEFA 554 30 mm', rate: 36, vel: 1050, dmg: 4.4, heat: 0.011 },
    msl: { n: 4, name: 'Magic 2', reload: 10 }, flares: 3,
    stats: { speed: 1, turn: 0.8, armour: 0.35, guns: 0.85 },
  },
};
export const ORDER = ['f16', 'mig29', 'su27', 'm2000'];

export const G = 9.81;
export const WORLD = { size: 36000, sea: 0, ceiling: 9000 };
export const TEAM = { a: { name: 'Blue', color: '#4ab0ff' }, b: { name: 'Red', color: '#ff4d5a' } };
export const MSL = { speed: 620, boostT: 0.7, life: 9, turn: 2.6, lockRange: 2600, lockCone: 0.42, lockTime: 1.0, prox: 14, dmg: 85 };
export const GUN_RANGE = 1400;      // bullets fade after this distance
export const WORLD_SEATS = 12;      // bots fill the world up to this many jets
export const WORLD_HUMANS = 24;     // most real players one world can hold (the host browser relays everyone)
export const ROUND_KILLS = 40;      // first team to this many kills wins the round
