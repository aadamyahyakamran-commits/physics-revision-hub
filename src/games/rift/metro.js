// METRO: an underground station. Two platforms either side of a sunken track with a parked
// train for cover, footbridges over the track, ticket hall + passages behind each platform.
//
//   z+  B spawn / staff room / depot
//       B passages + ticket hall (gates)
//       B platform  (pillars, benches, kiosks, stairs up to the bridges)
//   ==== track pit (1.3 m deep), train cars at x -22..-6 and 6..22, bridges at x = -14 and 14 ====
//       A platform
//       A passages + ticket hall
//   z-  A spawn / staff room / depot
import { B, C, wallX, wallZ, stairs, stairsX, mirror, mirrorP, mirrorD, mirrorAir, wall2 } from './layoutkit.js';

export function metroLayout() {
  const half = [], shared = [], deco = [], decoS = [];
  const PH = 6.5, VH = 8.5, RH = 4, SH = 4.5, DH = 3, PIT = -1.2, BR = 4;
  const nn = b => ({ ...b, nonav: true });
  const D = (a, b) => ({ a, b, h: DH });
  const cyl = (a, b, r, mat, o = {}) => deco.push({ type: 'cyl', a, b, r, mat, seg: o.seg || 16, caps: o.caps ?? true, r2: o.r2 });
  const box = (min, max, mat) => deco.push({ type: 'box', min, max, mat });
  const ebox = (min, max, emit) => deco.push({ type: 'ebox', min, max, emit });

  // ---- track pit + platforms (platform boxes are solid down to the track bed, so they form the pit walls)
  shared.push(B(-30, PIT - 1, -3.5, 30, PIT, 3.5, 'ballast'));
  half.push(B(-30, PIT - 1, -11, 30, 0, -3.5, 'terrazzo'));
  half.push(B(-30, -1, -24, 30, 0, -11, 'gtile'));
  // shell
  shared.push(nn(B(-31, PIT - 1, -25, 31, VH + 1, -24, 'tile')), nn(B(-31, PIT - 1, 24, 31, VH + 1, 25, 'tile')), nn(B(-31, PIT - 1, -24, -30, VH + 1, 24, 'tile')), nn(B(30, PIT - 1, -24, 31, VH + 1, 24, 'tile')));
  // ceilings: vault over the track, platform ceilings, rooms
  shared.push(nn(B(-30, VH, -3.6, 30, VH + 1, 3.6, 'ceil')));
  half.push(nn(B(-30, PH, -11, 30, PH + 1, -3.5, 'ceil2')), nn(B(-30, RH, -17, 30, RH + 1, -11, 'ceil2')), nn(B(-30, SH, -24, 30, SH + 1, -17, 'ceil2')));
  // the strip of wall between the platform ceiling and the track vault
  half.push(nn(B(-30, PH, -3.7, 30, VH, -3.5, 'tile')));

  // ---- platform A: pillars, benches, kiosks, vending machines; stairs to the bridges
  for (const x of [-24, -16, -8, 0, 8, 16, 24]) half.push(nn(C(x, 0, -7.6, 0.9, PH, 0.9, 'tile', { post: true, pillar: true })));
  for (const x of [-20, -4, 12]) half.push(C(x, 0, -9.6, 2.4, 0.48, 0.6, 'seat', { prop: 'bench' }));
  for (const x of [-12, 4, 20]) half.push(C(x, 0, -10.55, 1.1, 2.0, 0.8, 'machine', { prop: 'vending', face: [0, 0, 1] }));
  half.push(C(-26.5, 0, -8.6, 2.6, 2.6, 2.0, 'glass', { prop: 'kiosk' }), C(-0.2, 0, -5.4, 1.2, 1.1, 1.2, 'crate'));
  // bridge at x = -14: A-side stairs rise to -x, B-side stairs rise to +x
  half.push(...stairsX(-4.7, -5.9, -1, 8, 2.0));
  half.push(...stairsX(4.7, -22.1, 1, 8, 2.0));
  half.push(B(-15, BR - 0.3, -5.7, -13, BR, 5.7, 'grate', { catwalk: true }));
  half.push(nn(B(-15.05, BR, -3.7, -14.95, BR + 1.05, 3.7, 'rail')), nn(B(-13.05, BR, -3.7, -12.95, BR + 1.05, 3.7, 'rail')));
  half.push(nn(B(-15.05, BR, -5.7, -14.95, BR + 1.05, -3.7, 'rail')), nn(B(-13.05, BR, 3.7, -12.95, BR + 1.05, 5.7, 'rail')));
  // track access steps (centre and the far end)
  for (const x of [0.9, -26, -4.2]) half.push(C(x, PIT, -3.25, 1.6, 0.8, 0.5, 'metal', { stair: true }), C(x, PIT, -2.75, 1.6, 0.4, 0.5, 'metal', { stair: true }));
  // the train (one car per half; the gap in the middle is open track)
  half.push(B(-22, PIT, -1.45, -6.2, 2.6, 1.45, 'train', { prop: 'train' }));
  // rails + sleepers
  for (const z of [-0.72, 0.72]) box([-30, PIT, z - 0.04], [30, PIT + 0.16, z + 0.04], 'steelrail');
  for (let x = -29.5; x < 0; x += 0.7) box([x - 0.12, PIT, -1.25], [x + 0.12, PIT + 0.08, 1.25], 'trim');
  // platform edge: yellow line and the dark nosing
  box([-30, 0, -3.95], [30, 0.004, -3.75], 'hazard');
  box([-30, -0.12, -3.56], [30, 0.0, -3.48], 'trim');
  box([-30, PIT, -3.49], [30, -0.12, -3.47], 'tile');

  // ---- back wall of the platform (tiles), doors to the passages and ticket hall
  half.push(...wall2(wallX, -11.2, -10.8, -30, 30, PH, [D(-21.4, -18.6), D(-5.8, -3.0), D(3.0, 5.8), D(18.6, 21.4)], 'tile', 'tile').map(nn));
  // passages (x beyond +-10) and ticket hall (centre)
  half.push(...wallZ(-10.2, -9.8, -17, -11.2, RH, [D(-15.4, -12.6)], 'tile').map(nn), ...wallZ(9.8, 10.2, -17, -11.2, RH, [D(-15.4, -12.6)], 'tile').map(nn));
  for (const x of [-7.2, -5.2, -3.2, 3.2, 5.2, 7.2]) half.push(C(x, 0, -14, 0.35, 1.05, 1.5, 'machine', { prop: 'gate' }));
  half.push(C(0, 0, -14, 3.2, 2.6, 1.8, 'glass', { prop: 'kiosk' }));
  for (const x of [-26, -16]) half.push(C(x, 0, -14, 0.7, RH, 0.7, 'tile', { pillar: true }));
  for (const x of [16, 26]) half.push(C(x, 0, -14, 0.7, RH, 0.7, 'tile', { pillar: true }));
  half.push(C(-21, 0, -16.5, 2.4, 0.48, 0.6, 'seat', { prop: 'bench' }), C(21.5, 0, -11.6, 2.4, 0.48, 0.6, 'seat', { prop: 'bench' }));
  // ---- rooms at the back: spawn, staff room (west), depot (east)
  half.push(...wallX(-17.2, -16.8, -30, 30, SH, [D(-20.4, -17.6), D(-6.2, -3.4), D(3.4, 6.2), D(17.6, 20.4)], 'tile').map(nn));
  half.push(...wallZ(-8.2, -7.8, -24, -17.2, SH, [D(-22, -19.2)], 'tile').map(nn), ...wallZ(7.8, 8.2, -24, -17.2, SH, [D(-22, -19.2)], 'tile').map(nn));
  half.push(C(-4, 0, -23.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(4, 0, -23.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(0, 0, -20.6, 2.4, 1.1, 0.6, 'barrier'));
  half.push(C(-25, 0, -20.6, 2.2, 0.78, 1.0, 'desk', { face: [0, 0, 1] }), C(-14, 0, -23.6, 4.4, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(-29.6, 0, -20.5, 0.6, 2.1, 4, 'locker', { face: [1, 0, 0] }), C(-18.5, 0, -20, 1.2, 1.1, 1.2, 'crate'));
  half.push(C(13, 0, -23.4, 4, 2.4, 0.9, 'shelf'), C(22, 0, -23.4, 4, 2.4, 0.9, 'shelf'), C(27.5, 0, -19.2, 1.4, 1.4, 1.4, 'crate'), C(27.5, 1.4, -19.2, 1.2, 1.1, 1.2, 'crate'), C(16, 0, -19.6, 1.3, 1.2, 1.3, 'crate'));

  // ---- train detail: windows, doors, stripe, roof, bogies (A car; mirrored for B)
  const tx0 = -22, tx1 = -6.2;
  for (const s of [-1, 1]) {
    const zf = s * 1.46;
    box([tx0, 0.9, Math.min(zf, zf + s * 0.01)], [tx1, 1.0, Math.max(zf, zf + s * 0.01)], 'trainstripe');
    for (let x = tx0 + 0.8; x < tx1 - 1; x += 2.6) box([x, 1.15, Math.min(zf, zf + s * 0.012)], [x + 1.6, 2.05, Math.max(zf, zf + s * 0.012)], 'glass');
    for (const x of [tx0 + 3.6, tx1 - 4.6]) box([x, PIT + 0.3, Math.min(zf, zf + s * 0.015)], [x + 1.3, 2.3, Math.max(zf, zf + s * 0.015)], 'dark');
  }
  box([tx0 + 0.2, 2.6, -1.2], [tx1 - 0.2, 2.75, 1.2], 'train');
  for (const x of [tx0 + 2.2, tx1 - 2.2]) box([x - 1.2, PIT, -1.3], [x + 1.2, PIT + 0.45, 1.3], 'dark');
  ebox([tx1 - 0.02, 1.8, -0.9], [tx1, 2.0, -0.5], 'emit_white'); ebox([tx1 - 0.02, 1.8, 0.5], [tx1, 2.0, 0.9], 'emit_white');
  ebox([tx0 + 1, 2.2, -1.2], [tx1 - 1, 2.24, 1.2], 'emit_cool');  // interior glow through the windows
  // lit adverts on the passage and platform walls, station name boards
  for (const x of [-27, -14.5, 13.5, 26]) ebox([x - 1.2, 1.2, -16.99], [x + 1.2, 2.8, -16.97], x < 0 ? 'emit_warm' : 'emit_screen');
  for (const x of [-27.5, -10, 9.5, 26.5]) { box([x - 1.6, 1.0, -10.8], [x + 1.6, 3.0, -10.76], 'trim'); ebox([x - 1.5, 1.1, -10.76], [x + 1.5, 2.9, -10.74], x % 2 ? 'emit_warm' : 'emit_screen'); }
  for (const x of [-18, 2, 22]) { box([x - 1.8, 3.6, -10.8], [x + 1.8, 4.2, -10.7], 'trainstripe'); }
  // tunnel mouths at the track ends
  for (const x of [-29.9]) box([x, PIT, -3.4], [x + 0.08, 4.5, 3.4], 'dark');

  // ---- lights
  const light = (p, size, color, power, kind = 'panel', o = {}) => deco.push({ type: 'light', kind, p, size, color, power, ...o });
  const W = [1, 0.97, 0.92], COOL = [0.85, 0.95, 1], WARM = [1, 0.86, 0.68];
  for (let x = -26; x <= 26; x += 6.5) light([x, PH - 0.35, -9.2], [3.2, 0.08, 0.3], COOL, 0.3, 'strip', { ceil: PH });
  for (let x = -26; x <= 26; x += 8.6) light([x, PH - 0.35, -5.2], [3.0, 0.08, 0.3], COOL, 0.26, 'strip', { ceil: PH });
  for (const x of [-24, -12, 0, 12, 24]) light([x, VH - 0.4, -1.8], [0.3, 0.08, 2.0], W, 0.3, 'strip', { ceil: VH });
  for (const x of [-25, -15, 15, 25]) light([x, RH - 0.07, -14], [1.2, 0.05, 0.6], WARM, 0.85);
  for (const x of [-6, 0, 6]) light([x, RH - 0.07, -12.4], [1.2, 0.05, 0.6], W, 0.9);
  for (const x of [-4, 4]) light([x, SH - 0.07, -21], [1.6, 0.05, 0.8], W, 0.9);
  for (const x of [-24, -15]) light([x, SH - 0.07, -21], [1.2, 0.05, 0.6], WARM, 0.8);
  for (const x of [15, 24]) light([x, SH - 0.07, -21], [1.2, 0.05, 0.6], COOL, 0.8);
  light([0, SH - 0.2, -23.9], [15, 0.12, 0.06], [0.2, 0.55, 1], 2.0, 'neon', { team: 'a' });
  for (const x of [-29.6]) light([x, 3.5, 0], [0.06, 0.2, 1.0], [1, 0.25, 0.2], 0.6, 'panel', { emit: 'emit_red' });

  const all = [...shared, ...half, ...half.map(b => { const m = mirror(b); if (m.face) m.face = [-m.face[0], 0, -m.face[2]]; return m; })];
  const spawnsA = [[-4, 0, -21.2], [-1.5, 0, -22.2], [1.5, 0, -22.2], [4, 0, -21.2], [0, 0, -18.6]];
  const airA = [[[-30, 0, -11], [30, PH, -3.5]], [[-30, 0, -17], [30, RH, -11]], [[-30, 0, -24], [30, SH, -17]]];
  const air = [[[-30, PIT, -3.5], [30, VH, 3.5]], [[-30, PH, -3.5], [30, VH, 3.5]], ...airA, ...airA.map(mirrorAir)];
  return {
    boxes: all, pads: [], deco: [...decoS, ...deco, ...deco.map(mirrorD)], air,
    spawns: { a: spawnsA, b: spawnsA.map(mirrorP) },
    navStep: 1.25,
    probes: { main: [-10, 2.2, -7], side: [0, 2, -14], sideMats: ['gtile', 'ceil2', 'locker', 'shelf', 'desk', 'machine', 'seat'] },
    mirrorFloor: [-30, -11, 30, 11], mirrorMat: 'terrazzo',
    look: { bg: 0x06080a, fog: 0x0c1014, fogDensity: 0.0035, sky: 0xdfe8ff, ground: 0x262626 },
    indoor: true, baked: 'metro', killY: -30, size: 64,
  };
}
