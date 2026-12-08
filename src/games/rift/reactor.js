// REACTOR: a nuclear power plant, close to mid range. Point-symmetric like every Rift map.
//
//                    B spawn (z+)
//   +--------+---------------------+--------+
//   | STORE  |   TURBINE HALL B    | DECON  |   turbine halls: 9 m, two turbine sets as lane cover
//   |WORKSHOP|                     |  PUMPS |
//   +--------+---------------------+--------+
//   | TUNNEL |   REACTOR HALL      | TUNNEL |   reactor hall: 14 m, glowing core, coolant pumps,
//   |  tank  |  core + galleries   |  tank  |   a gallery at 5 m on each team's side
//   +--------+---------------------+--------+
//   | PUMPS  |   TURBINE HALL A    |WORKSHOP|
//   | DECON  |                     | STORE  |
//   +--------+---------------------+--------+
//                    A spawn (z-)
import { B, C, wallX, wallZ, stairs, mirror, mirrorP, mirrorD, mirrorAir, wall2 } from './layoutkit.js';

export function reactorLayout() {
  const half = [], shared = [], deco = [], decoS = [];
  const SH = 4.5, RH = 5, TH = 9, HH = 14, DH = 3, GAL = 5;
  const nn = b => ({ ...b, nonav: true });
  const D = (a, b) => ({ a, b, h: DH });
  const cyl = (a, b, r, mat, o = {}) => deco.push({ type: 'cyl', a, b, r, mat, seg: o.seg || 20, caps: o.caps ?? true, r2: o.r2 });
  const ecyl = (a, b, r, emit) => deco.push({ type: 'ecyl', a, b, r, emit });
  const box = (min, max, mat) => deco.push({ type: 'box', min, max, mat });
  const ebox = (min, max, emit) => deco.push({ type: 'ebox', min, max, emit });

  // floors
  shared.push(B(-18, -1, -12, 18, 0, 12, 'pfloor'));
  half.push(B(-18, -1, -24, 18, 0, -12, 'pfloor'), B(-26, -1, -30, 26, 0, -24, 'floor2'), B(-26, -1, -24, -18, 0, -6, 'rgrate'), B(18, -1, -24, 26, 0, -6, 'floor2'), B(-26, -1, -6, -18, 0, 6, 'rgrate'));
  // shell
  shared.push(nn(B(-27, 0, -31, 27, RH + 1, -30, 'brick')), nn(B(-27, 0, 30, 27, RH + 1, 31, 'brick')), nn(B(-27, 0, -30, -26, RH + 1, 30, 'brick')), nn(B(26, 0, -30, 27, RH + 1, 30, 'brick')));
  // ceilings
  shared.push(nn(B(-18.2, HH, -12.2, 18.2, HH + 1, 12.2, 'clad')));
  half.push(nn(B(-18, TH, -24, 18, TH + 1, -12, 'clad')), nn(B(-7, SH, -30, 7, SH + 1, -24, 'ceil2')), nn(B(-26, RH, -30, -7, RH + 1, -24, 'ceil2')), nn(B(7, RH, -30, 26, RH + 1, -24, 'ceil2')));
  half.push(nn(B(-26, RH, -24, -18, RH + 1, -6, 'ceil2')), nn(B(18, RH, -24, 26, RH + 1, -6, 'ceil2')), nn(B(-26, RH, -6, -18, RH + 1, 6, 'ceil2')));

  // ---- walls (A half)
  half.push(...wallX(-24.2, -23.8, -26, -18, RH, [D(-23.4, -20.6)], 'brick').map(nn));                                     // decon | pumps
  half.push(...wall2(wallX, -24.2, -23.8, -18, 18, TH, [D(-14, -11.2), D(-5.6, -2.8), D(2.8, 5.6), D(11.2, 14)], 'brick', 'clad').map(nn)); // south wall of the turbine hall
  half.push(...wallX(-24.2, -23.8, 18, 26, RH, [D(20.6, 23.4)], 'brick').map(nn));                                         // store | workshop
  half.push(...wallZ(-7.2, -6.8, -30, -24.2, SH, [D(-28.6, -25.8)], 'brick').map(nn), ...wallZ(6.8, 7.2, -30, -24.2, SH, [D(-28.6, -25.8)], 'brick').map(nn));
  half.push(...wall2(wallZ, -18.2, -17.8, -23.8, -12.2, TH, [D(-20, -17.2)], 'brick', 'clad').map(nn));                   // pumps | turbine hall
  half.push(...wall2(wallZ, 17.8, 18.2, -23.8, -12.2, TH, [D(-20, -17.2)], 'brick', 'clad').map(nn));                     // turbine hall | workshop
  half.push(...wallX(-6.2, -5.8, -26, -18.2, RH, [D(-23.4, -20.6)], 'brick').map(nn), ...wallX(-6.2, -5.8, 18.2, 26, RH, [D(20.6, 23.4)], 'brick').map(nn));
  half.push(...wall2(wallZ, -18.2, -17.8, -11.8, -6.2, HH, [D(-10.4, -7.6)], 'brick', 'clad').map(nn));                   // pumps | reactor hall
  half.push(...wall2(wallZ, 17.8, 18.2, -11.8, -6.2, HH, [D(-10.4, -7.6)], 'brick', 'clad').map(nn));                     // workshop | reactor hall
  half.push(...wall2(wallZ, -18.2, -17.8, -5.8, 5.8, HH, [D(-1.4, 1.4)], 'brick', 'clad').map(nn));                       // tunnel | reactor hall
  half.push(...wall2(wallX, -12.2, -11.8, -18, 18, HH, [D(-12.4, -9.6), D(-1.4, 1.4), D(9.6, 12.4)], 'brick', 'clad').map(nn)); // turbine hall | reactor hall
  // wall cap between the turbine hall roof and the taller reactor hall is part of the 14 m wall above

  // ---- turbine hall A: two turbine sets on plinths, columns, pallets
  for (const [x0, x1] of [[-13, -3.4], [3.4, 13]]) {
    half.push(B(x0, 0, -19.3, x1, 2.4, -16.7, 'turbine', { prop: 'turbine', invisible: true }));
    cyl([x0 + 0.3, 1.35, -18], [x1 - 0.3, 1.35, -18], 1.3, 'turbine', { seg: 28 });
    for (let x = x0 + 1.2; x < x1 - 0.5; x += 1.8) cyl([x - 0.08, 1.35, -18], [x + 0.08, 1.35, -18], 1.42, 'rust', { seg: 28 });
    box([x0, 0, -19.45], [x1, 0.35, -16.55], 'trim');
    cyl([(x0 + x1) / 2, 2.4, -18], [(x0 + x1) / 2, TH, -18], 0.45, 'pipe', { caps: false });
    box([x1 - 0.8, 2.3, -18.6], [x1 - 0.1, 2.9, -17.4], 'machine');
    ebox([x1 - 0.75, 2.5, -18.62], [x1 - 0.15, 2.7, -18.6], 'emit_amber');
  }
  half.push(C(0, 0, -18, 1.4, 1.3, 1.4, 'machine'));
  for (const x of [-16.2, -8.4, 0, 8.4, 16.2]) half.push(nn(C(x, 0, -23.4, 0.8, TH, 0.8, 'clad', { post: true })));
  half.push(C(-15.6, 0, -14.6, 1.3, 1.2, 1.3, 'crate'), C(15.4, 0, -21.2, 1.3, 1.2, 1.3, 'crate'), C(-6.5, 0, -13.6, 2.6, 1.1, 0.6, 'barrier'), C(6.8, 0, -22.2, 2.4, 1.1, 0.6, 'barrier'));

  // ---- reactor hall: the core, coolant pumps, A's gallery on the west wall
  shared.push(C(0, 0, 0, 5.6, HH, 5.6, 'core', { prop: 'core', invisible: true }));
  decoS.push({ type: 'cyl', a: [0, 0, 0], b: [0, 0.6, 0], r: 4.0, mat: 'rust', seg: 40, caps: true });
  decoS.push({ type: 'cyl', a: [0, 0.6, 0], b: [0, 9.5, 0], r: 3.3, mat: 'core', seg: 40, caps: false });
  decoS.push({ type: 'cyl', a: [0, 9.5, 0], b: [0, 11, 0], r: 3.3, r2: 2.2, mat: 'core', seg: 40, caps: false });
  decoS.push({ type: 'cyl', a: [0, 11, 0], b: [0, HH, 0], r: 2.2, mat: 'rust', seg: 32, caps: false });
  for (const y of [1.6, 3.6, 5.6, 7.6]) decoS.push({ type: 'ecyl', a: [0, y, 0], b: [0, y + 0.22, 0], r: 3.34, emit: 'emit_cyan' });
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; decoS.push({ type: 'cyl', a: [Math.cos(a) * 3.45, 0, Math.sin(a) * 3.45], b: [Math.cos(a) * 3.45, HH, Math.sin(a) * 3.45], r: 0.55, mat: 'pipe', seg: 16, caps: false }); }
  for (const [x, z] of [[-8.5, -6.5], [8.2, -7.4]]) {
    half.push(C(x, 0, z, 2.2, 2.6, 2.2, 'rust', { prop: 'pump', invisible: true }));
    cyl([x, 0, z], [x, 2.2, z], 1.05, 'rust', { seg: 24 });
    cyl([x, 2.2, z], [x, 2.6, z], 0.7, 'machine', { seg: 20 });
    cyl([x, 2.45, z], [x * 0.36, 2.45, z * 0.36], 0.3, 'pipe', { caps: false, seg: 14 }); cyl([x, 2.2, z], [x, 2.75, z], 0.32, 'pipe', { caps: true, seg: 14 });
    ebox([x - 0.15, 1.6, z - 1.07], [x + 0.15, 1.75, z - 1.05], 'emit_green');
  }
  half.push(C(-4.5, 0, -9.6, 2.6, 1.1, 0.6, 'barrier'), C(10.6, 0, -3.5, 0.6, 1.1, 2.6, 'barrier'), C(4.6, 0, -9.3, 1.3, 1.3, 1.3, 'crate'));
  // gallery
  half.push(B(-17.8, GAL - 0.3, -11.8, -14.4, GAL, 11.8, 'rgrate', { catwalk: true }));
  half.push(nn(B(-14.5, GAL, -11.8, -14.4, GAL + 1.05, 0.6, 'rail')), nn(B(-14.5, GAL, 2.1, -14.4, GAL + 1.05, 11.8, 'rail')));
  half.push(...stairs(-13.4, 10.2, -1, 10, 2.0));
  for (const z of [-8, -3, 4, 9]) half.push(nn(C(-14.7, 0, z, 0.3, GAL - 0.3, 0.3, 'metal', { post: true })));

  // ---- pump room (A west): vertical tanks and a pipe rack
  for (const [x, z, r] of [[-23.4, -21, 1.1], [-20.6, -15, 0.9], [-23.6, -10.4, 1.0]]) {
    half.push(C(x, 0, z, r * 2, 3.2, r * 2, 'rust', { prop: 'tank', invisible: true }));
    cyl([x, 0, z], [x, 3.2, z], r, 'rust', { seg: 24 }); cyl([x, 3.2, z], [x, RH, z], 0.18, 'pipe', { caps: false, seg: 10 });
  }
  for (const y of [3.9, 4.3]) cyl([-25.5, y, -23.6], [-25.5, y, -6.4], 0.16, 'pipe', { seg: 12 });
  half.push(C(-19.2, 0, -21.5, 1.1, 1.1, 1.1, 'crate'), C(-24.8, 0, -7.6, 1.2, 1.6, 1.2, 'crate'));
  // decon / locker room (A south-west)
  half.push(C(-12.5, 0, -29.6, 6, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(-22, 0, -29.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }));
  half.push(C(-17, 0, -27, 0.15, 2.2, 3.6, 'cubicle'), C(-10, 0, -26.2, 3.4, 0.48, 0.6, 'metal', { bench: true }));
  // workshop (A east): benches, shelves, crates
  half.push(C(24.9, 0, -15, 1.0, 0.9, 4.0, 'desk', { face: [-1, 0, 0] }), C(25.2, 0, -21.5, 0.8, 2.4, 3.2, 'shelf'), C(20.2, 0, -10.2, 1.4, 1.4, 1.4, 'crate'), C(21.6, 0, -10.2, 1.2, 1.0, 1.2, 'crate'), C(19.6, 0, -19.8, 1.0, 1.0, 1.0, 'crate'));
  // store (A south-east): shelving and drums
  for (const x of [11, 15.5, 20]) half.push(C(x, 0, -28.4, 3.2, 2.4, 0.9, 'shelf'));
  for (const [x, z] of [[23.8, -26], [24.6, -26.6], [24.2, -25.2]]) { half.push(C(x, 0, z, 0.62, 0.95, 0.62, 'rust', { prop: 'drum', invisible: true })); cyl([x, 0, z], [x, 0.95, z], 0.3, 'rust', { seg: 16 }); }
  // tunnel (west middle): a horizontal coolant tank down the middle
  half.push(C(-22, 0, 0, 2.8, 2.9, 8, 'rust', { prop: 'htank', invisible: true }));
  cyl([-22, 1.45, -4], [-22, 1.45, 4], 1.4, 'rust', { seg: 28 });
  for (const z of [-2.6, 2.6]) box([-23.4, 0, z - 0.2], [-20.6, 0.5, z + 0.2], 'trim');
  ebox([-20.58, 1.6, -0.4], [-20.56, 1.9, 0.4], 'emit_amber');
  // spawn A
  half.push(C(-3.6, 0, -29.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(3.6, 0, -29.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(0, 0, -25.6, 2.4, 1.1, 0.6, 'barrier'));

  // ---- lights
  const light = (p, size, color, power, kind = 'panel', o = {}) => deco.push({ type: 'light', kind, p, size, color, power, ...o });
  const SOD = [1, 0.7, 0.42], W = [1, 0.97, 0.92], COOL = [0.85, 0.95, 1];
  for (const x of [-13, -6.5, 0, 6.5, 13]) light([x, TH - 0.4, -18], [0.35, 0.08, 4], x % 13 === 0 && x ? SOD : W, 1.0, 'strip', { emit: x % 13 === 0 && x ? 'emit_orange' : 'emit_white', ceil: TH });     // turbine hall sodium bays
  for (const [x, z] of [[-11, -9], [0, -9.5], [11, -9]]) light([x, HH - 0.6, z], [0.4, 0.08, 4], SOD, 1.4, 'strip', { emit: 'emit_orange', ceil: HH });
  for (const z of [-8, -1, 6]) light([-16.1, GAL - 0.35, z], [2.4, 0.04, 0.3], COOL, 0.45, 'panel');
  for (const z of [-21, -14, -8.5]) light([-22, RH - 0.07, z], [1.2, 0.05, 0.6], COOL, 0.8);
  for (const z of [-21, -14, -8.5]) light([22, RH - 0.07, z], [1.2, 0.05, 0.6], W, 0.8);
  for (const x of [-22, -12.5]) light([x, RH - 0.07, -27], [1.2, 0.05, 0.6], COOL, 0.85);
  for (const x of [12, 21]) light([x, RH - 0.07, -27], [1.2, 0.05, 0.6], W, 0.8);
  for (const z of [-3.5, 3.5]) light([-22, RH - 0.07, z], [0.6, 0.05, 1.6], SOD, 0.7, 'panel', { emit: 'emit_orange' });
  for (const x of [-4, 4]) light([x, SH - 0.07, -27.5], [1.6, 0.05, 0.8], W, 0.9);
  light([0, SH - 0.2, -29.9], [13, 0.12, 0.06], [0.2, 0.55, 1], 2.0, 'neon', { team: 'a' });
  // the core lights the hall: four cyan area lights around it, plus amber warning beacons
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; decoS.push({ type: 'light', kind: 'panel', p: [Math.cos(a) * 3.7, 4.6, Math.sin(a) * 3.7], size: [0.5, 0.05, 0.5], color: [0.3, 0.9, 1], power: 2.2, emit: 'emit_cyan', hidden: true }); }
  for (const x of [-13.8, 13.8]) light([x, 3.4, -12.35], [0.3, 0.3, 0.06], [1, 0.65, 0.15], 0.35, 'panel', { emit: 'emit_amber' });
  // hazard lines
  deco.push({ type: 'floorline', a: [-18, 0, -12.6], b: [18, 0, -12.6] }, { type: 'floorline', a: [-15.5, 0, -16.3], b: [15.5, 0, -16.3] }, { type: 'floorline', a: [-15.5, 0, -19.7], b: [15.5, 0, -19.7] });
  // overhead pipes
  cyl([-17.6, 7.2, -23.4], [17.6, 7.2, -23.4], 0.3, 'pipe', { caps: false });
  cyl([-17.6, 7.8, -12.7], [17.6, 7.8, -12.7], 0.22, 'pipe', { caps: false });
  cyl([-17.4, 11.5, -11.5], [17.4, 11.5, -11.5], 0.35, 'rust', { caps: false });

  const all = [...shared, ...half, ...half.map(b => { const m = mirror(b); if (m.face) m.face = [-m.face[0], 0, -m.face[2]]; return m; })];
  const spawnsA = [[-4, 0, -27.6], [-1.5, 0, -28.4], [1.5, 0, -28.4], [4, 0, -27.6], [0, 0, -27]];
  const airA = [[[-7, 0, -30], [7, SH, -24]], [[-26, 0, -30], [-7, RH, -24]], [[7, 0, -30], [26, RH, -24]], [[-26, 0, -24], [-18, RH, -6]], [[18, 0, -24], [26, RH, -6]], [[-18, 0, -24], [18, TH, -12]], [[-26, 0, -6], [-18, RH, 6]]];
  const air = [[[-18, 0, -12], [18, HH, 12]], ...airA, ...airA.map(mirrorAir)];
  return {
    boxes: all, pads: [], deco: [...decoS, ...deco, ...deco.map(mirrorD)], air,
    spawns: { a: spawnsA, b: spawnsA.map(mirrorP) },
    navStep: 1.25,
    probes: { main: [-9, 2.5, -4], side: [0, 2.2, -19], sideMats: ['brick', 'clad', 'turbine', 'floor2', 'rgrate', 'ceil2', 'shelf', 'locker'] },
    mirrorFloor: [-18, -12, 18, 12], mirrorMat: 'pfloor',
    look: { bg: 0x0a0806, fog: 0x14100c, fogDensity: 0.004, sky: 0xffe0c0, ground: 0x2a2018 },
    indoor: true, baked: 'reactor', killY: -30, size: 60,
  };
}
