// FACILITY: an indoor research complex, built for baked lighting.
// Pure data (no three.js) so the same layout can be exported to Blender, which builds the
// detailed meshes and bakes the lighting around exactly these collision boxes.
//
//            B spawn (z+)
//   +-------+---------+-------+
//   | SERV  |  HALL   | STOR  |   wings: 5 m ceilings, partitions with doors
//   | (E)   |  13 m   | (W)   |   hall: catwalks at 5 m on both long walls,
//   |       | bridge  |       |   a bridge across the middle, stairs at opposite ends
//   +-------+---------+-------+
//            A spawn (z-)
// The layout is point-symmetric: (x, z) -> (-x, -z) swaps the teams.

const B = (x0, y0, z0, x1, y1, z1, mat = 'wall', extra = {}) => ({ min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...extra });
const C = (cx, y0, cz, sx, sy, sz, mat, extra) => B(cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + sy, cz + sz / 2, mat, extra);

// a wall along z (thin in x) with door openings [{a, b, h}]
function wallZ(x0, x1, z0, z1, h, openings = [], mat = 'wall', y0 = 0) {
  const out = []; let z = z0;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    if (o.a > z) out.push(B(x0, y0, z, x1, y0 + h, o.a, mat));
    out.push(B(x0, y0 + o.h, o.a, x1, y0 + h, o.b, mat, { lintel: true }));
    z = o.b;
  }
  if (z < z1) out.push(B(x0, y0, z, x1, y0 + h, z1, mat));
  return out;
}
function wallX(z0, z1, x0, x1, h, openings = [], mat = 'wall', y0 = 0) {
  const out = []; let x = x0;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    if (o.a > x) out.push(B(x, y0, z0, o.a, y0 + h, z1, mat));
    out.push(B(o.a, y0 + o.h, z0, o.b, y0 + h, z1, mat, { lintel: true }));
    x = o.b;
  }
  if (x < x1) out.push(B(x, y0, z0, x1, y0 + h, z1, mat));
  return out;
}
function stairs(x, z0, dir, steps, width, mat = 'metal') {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * 0.5, cz = z0 + dir * (i * 0.9 + 0.45);
    out.push(C(x, 0, cz, width, h, 0.9, mat, { stair: true }));
  }
  return out;
}
const mirror = b => ({ ...b, min: [-b.max[0], b.min[1], -b.max[2]], max: [-b.min[0], b.max[1], -b.min[2]] });
const mirrorP = p => [-p[0], p[1], -p[2]];

export function facilityLayout() {
  const half = [];       // A half; mirrored for B
  const shared = [];     // already symmetric pieces
  const HALL_H = 13, WING_H = 5, SPAWN_H = 5.5, CAT = 5;

  // floors
  shared.push(B(-14, -1, -30, 14, 0, 30, 'floor'));
  shared.push(B(-30, -1, -46, -14, 0, 46, 'floor2'), B(14, -1, -46, 30, 0, 46, 'floor2'));
  shared.push(B(-14, -1, -46, 14, 0, -30, 'floor2'), B(-14, -1, 30, 14, 0, 46, 'floor2'));
  // outer shell
  shared.push(B(-31, 0, -47, 31, SPAWN_H + 1, -45, 'wall2', { nonav: true }), B(-31, 0, 45, 31, SPAWN_H + 1, 47, 'wall2', { nonav: true }));
  shared.push(B(-31, 0, -45, -29, WING_H + 1, 45, 'wall2', { nonav: true }), B(29, 0, -45, 31, WING_H + 1, 45, 'wall2', { nonav: true }));
  // ceilings
  shared.push(B(-15, HALL_H, -31, 15, HALL_H + 1, 31, 'ceil', { nonav: true }));
  shared.push(B(-29, WING_H, -45, -15, WING_H + 1, 45, 'ceil2', { nonav: true }), B(15, WING_H, -45, 29, WING_H + 1, 45, 'ceil2', { nonav: true }));
  shared.push(B(-15, SPAWN_H, -45, 15, SPAWN_H + 1, -31, 'ceil2', { nonav: true }), B(-15, SPAWN_H, 31, 15, SPAWN_H + 1, 45, 'ceil2', { nonav: true }));

  // hall long walls (shared, symmetric openings at z = +-10)
  const hallDoors = [{ a: -12, b: -8, h: 3.6 }, { a: 8, b: 12, h: 3.6 }];
  shared.push(...wallZ(-15, -14, -31, 31, HALL_H, hallDoors, 'wall', 0).map(b => ({ ...b, nonav: true })));
  shared.push(...wallZ(14, 15, -31, 31, HALL_H, hallDoors, 'wall', 0).map(b => ({ ...b, nonav: true })));
  // the hall walls continue as the spawn rooms' side walls, with doors into the wings
  half.push(...wallZ(-15, -14, -45, -31, SPAWN_H, [{ a: -40, b: -36, h: 3.6 }], 'wall2').map(b => ({ ...b, nonav: true })));
  half.push(...wallZ(14, 15, -45, -31, SPAWN_H, [{ a: -40, b: -36, h: 3.6 }], 'wall2').map(b => ({ ...b, nonav: true })));
  // hall end wall between spawn and hall, two doors
  half.push(...wallX(-31, -30, -14, 14, HALL_H, [{ a: -7, b: -3, h: 4 }, { a: 3, b: 7, h: 4 }], 'wall').map(b => ({ ...b, nonav: true })));

  // catwalk on the west wall (A side has the stairs), bridge across the middle
  half.push(B(-14, CAT - 0.3, -17, -10.5, CAT, 26, 'grate', { catwalk: true }));
  half.push(B(-10.6, CAT, -17, -10.5, CAT + 1.05, -1.5, 'rail', { nonav: true }), B(-10.6, CAT, 1.5, -10.5, CAT + 1.05, 26, 'rail', { nonav: true }));
  half.push(B(-14, CAT, 25.9, -10.5, CAT + 1.05, 26, 'rail', { nonav: true }));
  half.push(...stairs(-12.25, -26, 1, 10, 3.5));
  half.push(B(-10.6, 0, -26, -10.5, 1.05, -17, 'rail', { nonav: true, stairRail: true }));
  half.push(B(-10.5, CAT - 0.3, -1.5, 0, CAT, 1.5, 'grate', { catwalk: true }));                       // bridge (each half builds its side)
  half.push(B(-10.5, CAT, -1.5, 0, CAT + 1.05, -1.4, 'rail', { nonav: true }), B(-10.5, CAT, 1.4, 0, CAT + 1.05, 1.5, 'rail', { nonav: true }));
  // catwalk supports
  for (const z of [-8, 8, 20]) half.push(C(-10.8, 0, z, 0.35, CAT - 0.3, 0.35, 'metal', { nonav: true, post: true }));

  // hall floor cover (A half)
  half.push(C(-5.2, 0, -19, 2.5, 2.6, 6.1, 'container'));
  half.push(C(6.2, 0, -21.5, 1.6, 1.6, 1.6, 'crate'), C(7.8, 0, -21.5, 1.6, 1.6, 1.6, 'crate'), C(7.0, 1.6, -21.5, 1.6, 1.6, 1.6, 'crate'), C(7.6, 0, -19.9, 1.6, 1.6, 1.6, 'crate'));
  half.push(C(0, 0, -11, 4.2, 1.1, 0.7, 'barrier'), C(-8.5, 0, -6, 0.7, 1.1, 3.4, 'barrier'), C(7.5, 0, -12, 3.0, 1.1, 0.7, 'barrier'));
  half.push(C(-3.5, 0, -25.5, 1.2, 1.0, 1.2, 'crate'), C(3.8, 0, -26, 2.4, 1.0, 1.2, 'crate'));
  half.push(C(10.5, 0, -27, 2.4, 3.2, 1.0, 'shelf'));
  // centre: machine block under the bridge (one, symmetric)
  shared.push(C(0, 0, 0, 3.2, 1.7, 3.2, 'machine'));
  shared.push(C(-5.5, 0, 0, 1.2, 1.1, 1.2, 'crate'), C(5.5, 0, 0, 1.2, 1.1, 1.2, 'crate'));

  // spawn room A props
  half.push(C(-9, 0, -42.5, 4, 1.0, 1.0, 'metal', { bench: true }), C(9, 0, -42.5, 4, 1.0, 1.0, 'metal', { bench: true }));
  half.push(C(0, 0, -35, 6, 1.2, 0.8, 'barrier'));

  // west wing "STORAGE": partitions with doors at z = +-15, shelving rows
  half.push(...wallX(-15.5, -14.5, -29, -15, WING_H, [{ a: -26, b: -22.5, h: 3.4 }], 'wall2').map(b => ({ ...b, nonav: true })));
  half.push(...wallX(14.5, 15.5, -29, -15, WING_H, [{ a: -21.5, b: -18, h: 3.4 }], 'wall2').map(b => ({ ...b, nonav: true })));
  for (const [x, z, l] of [[-25.5, -36, 7], [-19, -40, 6], [-22, -24, 7], [-26, -6, 6], [-18.5, -3, 6], [-22.5, 6, 5], [-26, 24, 7], [-18.5, 28, 6], [-22, 38, 6]]) half.push(C(x, 0, z, 1.1, 3.0, l, 'shelf'));
  half.push(C(-17, 0, -30, 1.4, 1.4, 1.4, 'crate'), C(-27.5, 0, -16.5, 1.4, 1.4, 1.4, 'crate'), C(-27.5, 1.4, -16.5, 1.4, 1.2, 1.4, 'crate'), C(-16.5, 0, 12, 1.4, 1.4, 1.4, 'crate'));

  const all = [...shared, ...half, ...half.map(b => {
    const m = mirror(b);
    if (m.mat === 'shelf' && m.min[0] > 14) m.mat = 'rack';       // the east wing is the server room
    return m;
  })];
  // shelves on the west side keep their mat; east wing racks
  for (const b of all) if (b.mat === 'shelf' && b.min[0] > 14) b.mat = 'rack';

  const spawnsA = [[-6, 0, -40], [-2, 0, -38], [2, 0, -38], [6, 0, -40], [0, 0, -42]];
  // ---- lights and decoration for the Blender build (not colliders)
  const deco = [];
  const light = (p, size, color, power, kind = 'strip') => deco.push({ type: 'light', kind, p, size, color, power });
  // hall: long ceiling strips + catwalk underglow
  for (const x of [-7, 0, 7]) for (const z of [-24, -12, 0, 12, 24]) light([x, 12.6, z], [0.35, 0.08, 9], [1, 0.97, 0.92], 1, 'strip');
  for (const z of [-20, -8, 4, 16]) light([-12.25, 4.62, z], [3.0, 0.05, 0.25], [0.85, 0.95, 1], 0.5, 'panel');
  for (const z of [-16, -4, 8, 20]) light([12.25, 4.62, z], [3.0, 0.05, 0.25], [0.85, 0.95, 1], 0.5, 'panel');
  // wings: fluorescent panels
  for (const s of [-1, 1]) for (let z = -40; z <= 40; z += 8) light([s * 22, 4.93, z], [1.2, 0.05, 2.4], [0.95, 0.97, 1], 1.1, 'panel');
  // spawns: white panels + team neon around the ceiling
  for (const s of [-1, 1]) {
    for (const x of [-8, 0, 8]) light([x, 5.43, s * 38], [2.4, 0.05, 1.2], [1, 1, 1], 1.0, 'panel');
    const col = s < 0 ? [0.2, 0.55, 1] : [1, 0.25, 0.3];
    light([0, 5.3, s * 44.9], [27, 0.12, 0.06], col, 2.0, 'neon');
    light([-13.9, 5.3, s * 38], [0.06, 0.12, 13], col, 2.0, 'neon');
    light([13.9, 5.3, s * 38], [0.06, 0.12, 13], col, 2.0, 'neon');
  }
  // door signs (emissive) above the hall doors
  for (const s of [-1, 1]) for (const x of [-5, 5]) deco.push({ type: 'sign', p: [x, 4.4, s * (30 - 0.02) * 1], face: -s, text: s < 0 ? 'A' : 'B', color: s < 0 ? [0.2, 0.55, 1] : [1, 0.25, 0.3] });
  // pipes along the hall walls, cable trays, roof trusses
  for (const s of [-1, 1]) {
    deco.push({ type: 'pipe', a: [s * 13.7, 8.6, -30], b: [s * 13.7, 8.6, 30], r: 0.22 });
    deco.push({ type: 'pipe', a: [s * 13.75, 9.2, -30], b: [s * 13.75, 9.2, 30], r: 0.12 });
    deco.push({ type: 'pipe', a: [s * 13.8, 2.6, -30], b: [s * 13.8, 2.6, 30], r: 0.09, skipDoors: true });
    deco.push({ type: 'tray', a: [s * 8.5, 11.2, -30], b: [s * 8.5, 11.2, 30] });
  }
  for (let z = -27; z <= 27; z += 6) deco.push({ type: 'truss', z, y: 12.2, x0: -14, x1: 14 });
  // hazard stripes on the stair fronts, floor lines in the hall
  deco.push({ type: 'floorline', a: [-10, 0, -30], b: [-10, 0, 30] }, { type: 'floorline', a: [10, 0, -30], b: [10, 0, 30] });

  return {
    boxes: all,
    pads: [],
    spawns: { a: spawnsA, b: spawnsA.map(mirrorP) },
    deco,
    night: false, indoor: true, baked: 'facility', mirrorFloor: [-14, -30, 14, 30], killY: -30, size: 96,
  };
}
