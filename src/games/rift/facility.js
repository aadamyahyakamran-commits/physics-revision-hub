// FACILITY: a close-quarters research complex, built for baked lighting.
// Pure data (no three.js) so the same layout can be exported to Blender, which builds the
// detailed meshes and bakes the lighting around exactly these collision boxes.
//
//                 B spawn (z+)
//   +---------+-------------+---------+
//   | OFFICES |    LOBBY    |  LABS   |      4 m ceilings everywhere except the atrium
//   +---------+-------------+---------+
//   | STORAGE |   ATRIUM    | SERVERS |      atrium: 8.5 m, mezzanines on both sides,
//   |  (E)    |  core, 2 lv |  (W)    |      racks / shelving make 2-3 m aisles
//   +---------+-------------+---------+
//   |  LABS   |    LOBBY    | OFFICES |      labs: two rooms + a service corridor
//   +---------+-------------+---------+      offices: cubicle clusters + manager office
//                 A spawn (z-)
// Point-symmetric: (x, z) -> (-x, -z) swaps the teams. Longest sightline is about 24 m.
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
  const H = 4, SH = 4.5, AH = 8.5, DH = 3;   // room, spawn, atrium and door heights
  const nn = b => ({ ...b, nonav: true });
  const D = (a, b) => ({ a, b, h: DH });

  // floors (the atrium floor is the polished, reflective one)
  shared.push(B(-9, -1, -10, 9, 0, 10, 'floor'));
  shared.push(B(-24, -1, -34, 24, 0, -10, 'floor2'), B(-24, -1, 10, 24, 0, 34, 'floor2'));
  shared.push(B(-24, -1, -10, -9, 0, 10, 'floor2'), B(9, -1, -10, 24, 0, 10, 'floor2'));
  // outer shell
  shared.push(nn(B(-25, 0, -35, 25, SH + 1, -34, 'wall2')), nn(B(-25, 0, 34, 25, SH + 1, 35, 'wall2')));
  shared.push(nn(B(-25, 0, -34, -24, H + 1, 34, 'wall2')), nn(B(24, 0, -34, 25, H + 1, 34, 'wall2')));
  // ceilings
  shared.push(nn(B(-9.2, AH, -10.2, 9.2, AH + 1, 10.2, 'ceil')));
  half.push(nn(B(-24, H, -34, -9, H + 1, -10, 'ceil2')), nn(B(-9, H, -26, 9, H + 1, -10, 'ceil2')), nn(B(9, H, -34, 24, H + 1, -10, 'ceil2')));
  half.push(nn(B(-9, SH, -34, 9, SH + 1, -26, 'ceil2')), nn(B(-24, H, -10, -9, H + 1, 10, 'ceil2')));

  // ---- walls (A half)
  half.push(...wallX(-26.2, -25.8, -9.2, 9.2, SH, [D(-6.6, -3.6), D(3.6, 6.6)], 'wall').map(nn));             // spawn -> lobby
  half.push(...wallZ(-9.2, -8.8, -34, -26.2, SH, [D(-31.4, -28.6)], 'wall').map(nn));                         // spawn -> service corridor
  half.push(...wallZ(8.8, 9.2, -34, -26.2, SH, [D(-31.4, -28.6)], 'wall').map(nn));                           // spawn -> offices
  half.push(...wallZ(-13.2, -12.8, -34, -10.2, H, [D(-29.4, -26.6), D(-17.8, -15)], 'wall2').map(nn));         // labs | corridor
  half.push(...wallX(-21.2, -20.8, -24, -13.2, H, [D(-20.4, -17.6)], 'wall2').map(nn));                       // lab 1 | lab 2
  half.push(...wallX(-10.2, -9.8, -24, -9.2, H, [D(-22.4, -19.6), D(-12.6, -9.6)], 'wall2').map(nn));          // west block -> server room
  half.push(...wallZ(-9.2, -8.8, -25.8, -10.2, H, [D(-20.4, -17.6)], 'wall').map(nn));                        // lobby | corridor
  half.push(...wallZ(8.8, 9.2, -25.8, -10.2, H, [D(-20.4, -17.6)], 'wall').map(nn));                          // lobby | offices
  half.push(...wallX(-10.2, -9.8, -9.2, 9.2, AH, [D(-6.6, -3.6), D(3.6, 6.6)], 'wall').map(nn));              // lobby -> atrium
  half.push(...wallZ(17.8, 18.2, -34, -26.2, H, [], 'wall2').map(nn));                                         // manager office
  half.push(...wallX(-26.2, -25.8, 17.8, 24, H, [D(19.4, 22.2)], 'wall2').map(nn));
  half.push(...wallX(-10.2, -9.8, 9.2, 24, H, [D(10.8, 13.8), D(19.4, 22.2)], 'wall2').map(nn));               // offices -> storage
  half.push(...wallZ(-9.2, -8.8, -9.8, 9.8, AH, [D(-7.2, -4.4), D(2.8, 5.6)], 'wall').map(nn));               // server room | atrium

  // ---- atrium: core, mezzanine with stairs (B gets the mirrored set on the east side)
  shared.push(C(0, 0, 0, 3.2, 3.2, 3.2, 'machine', { prop: 'core' }));
  half.push(B(-8.8, 3.7, -9.8, -5.8, 4.0, 9.8, 'grate', { catwalk: true }));
  half.push(nn(B(-5.9, 4, -9.8, -5.8, 5.05, 0.6, 'rail')), nn(B(-5.9, 4, 2.1, -5.8, 5.05, 9.8, 'rail')));
  half.push(...stairs(-4.55, 8.2, -1, 8, 2.0));
  for (const z of [-7, -2, 5]) half.push(nn(C(-6.1, 0, z, 0.3, 3.7, 0.3, 'metal', { post: true })));
  half.push(C(-2.2, 0, -6.4, 2.8, 1.1, 0.6, 'barrier'), C(2.0, 0, -7.6, 1.3, 1.3, 1.3, 'crate'), C(-1.2, 0, -3.4, 0.6, 1.1, 1.8, 'barrier'));
  half.push(C(-7.4, 0, -8.6, 1.2, 1.2, 1.2, 'crate'), C(-7.4, 1.2, -8.6, 1.0, 1.0, 1.0, 'crate'));

  // ---- spawn A
  half.push(C(-5.5, 0, -33.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }), C(5.5, 0, -33.6, 5, 2.1, 0.6, 'locker', { face: [0, 0, 1] }));
  half.push(C(-5.5, 0, -31.2, 3.2, 0.48, 0.6, 'metal', { bench: true }), C(5.5, 0, -31.2, 3.2, 0.48, 0.6, 'metal', { bench: true }));
  half.push(C(0, 0, -28.6, 2.4, 1.1, 0.7, 'barrier'));

  // ---- labs (west block) + service corridor
  half.push(C(-19.5, 0, -30.5, 4.2, 1.0, 1.2, 'labbench', { face: [0, 0, 1] }), C(-19.5, 0, -25.6, 4.2, 1.0, 1.2, 'labbench', { face: [0, 0, -1] }));
  half.push(C(-23.6, 0, -27.5, 0.7, 2.1, 4.2, 'locker', { face: [1, 0, 0] }));
  half.push(C(-15.2, 0, -33.4, 2.4, 2.3, 1.1, 'machine', { prop: 'hood' }));
  half.push(C(-18.8, 0, -16.5, 1.2, 1.0, 4.4, 'labbench', { face: [1, 0, 0] }), C(-15.4, 0, -12.2, 2.8, 1.0, 1.2, 'labbench', { face: [0, 0, -1] }));
  half.push(C(-22.6, 0, -12.2, 1.8, 2.5, 1.8, 'machine', { prop: 'tank' }), C(-22.9, 0, -19.2, 1.4, 1.4, 1.4, 'crate'));
  half.push(C(-10.0, 0, -22.8, 1.1, 1.1, 1.1, 'crate'), C(-12.1, 0, -33.2, 1.3, 1.6, 1.3, 'crate'), C(-12.2, 0, -12.6, 0.9, 1.6, 2.2, 'shelf'));

  // ---- lobby / security
  half.push(C(0, 0, -18.6, 5.2, 1.15, 1.0, 'desk', { face: [0, 0, -1], counter: true }));
  half.push(C(-5.2, 0, -13.8, 0.9, H, 0.9, 'pillar'), C(5.2, 0, -22.4, 0.9, H, 0.9, 'pillar'));
  half.push(C(-7.2, 0, -23.8, 1.2, 0.9, 1.2, 'planter'), C(7.4, 0, -11.6, 1.2, 0.9, 1.2, 'planter'));
  half.push(C(4.6, 0, -13.4, 3.0, 1.1, 0.5, 'barrier'), C(-4.0, 0, -22.4, 2.4, 1.1, 0.5, 'barrier'));

  // ---- offices (east block): cubicle clusters, manager office
  const cub = (cx, cz) => {
    half.push(C(cx, 0, cz, 4.0, 1.3, 0.12, 'cubicle'), C(cx, 0, cz, 0.12, 1.3, 4.0, 'cubicle'));
    half.push(C(cx - 1.1, 0, cz - 0.6, 1.5, 0.76, 0.75, 'desk', { face: [0, 0, -1] }), C(cx + 1.1, 0, cz + 0.6, 1.5, 0.76, 0.75, 'desk', { face: [0, 0, 1] }));
  };
  cub(13.2, -30.4); cub(13.2, -21.2); cub(19.6, -20.4); cub(13.6, -14.4); cub(20.2, -13.6);
  half.push(C(21.6, 0, -31.2, 2.0, 0.78, 0.9, 'desk', { face: [0, 0, 1] }), C(23.4, 0, -29.6, 0.6, 2.2, 3.0, 'shelf'), C(19.0, 0, -33.4, 1.6, 0.9, 0.8, 'crate'));

  // ---- server room (west middle); the mirrored east room is storage shelving
  for (const [x, z0, z1] of [[-21.5, -8.2, -2.6], [-21.5, 1.0, 7.6], [-17.5, -7.2, -1.2], [-17.5, 2.6, 8.4], [-13.4, -8.0, -4.2], [-13.4, -1.2, 3.0], [-13.4, 5.6, 7.4]])
    half.push(B(x - 0.5, 0, z0, x + 0.5, 2.3, z1, 'rack'));
  half.push(C(-23.4, 0, 0, 0.9, 1.1, 2.2, 'desk', { face: [1, 0, 0] }));

  const all = [...shared, ...half, ...half.map(b => {
    const m = mirror(b);
    if (m.face) m.face = [-m.face[0], 0, -m.face[2]];
    if (m.mat === 'rack' && m.min[0] > 9) m.mat = 'shelf';       // the east middle room is storage
    return m;
  })];

  const spawnsA = [[-5.5, 0, -30], [-2, 0, -31.5], [2, 0, -31.5], [5.5, 0, -30], [0, 0, -32.6]];
  // volumes that are open air, used by the Blender build to cull hidden faces
  const airA = [[[-9, 0, -34], [9, SH, -26]], [[-24, 0, -34], [-9, H, -10]], [[-9, 0, -26], [9, H, -10]], [[9, 0, -34], [24, H, -10]], [[-24, 0, -10], [-9, H, 10]]];
  const air = [[[-9, 0, -10], [9, AH, 10]], ...airA, ...airA.map(([a, b]) => [[-b[0], a[1], -b[2]], [-a[0], b[1], -a[2]]])];

  // ---- lights and decoration for the Blender build (not colliders)
  const deco = [];
  const light = (p, size, color, power, kind = 'panel', ceil) => deco.push({ type: 'light', kind, p, size, color, power, ceil });
  const S2 = f => { f(1); f(-1); };                        // run for both halves (point mirror)
  const P = (s, p) => [s * p[0], p[1], s * p[2]];
  const W = [1, 0.97, 0.92], COOL = [0.85, 0.95, 1], WARM = [1, 0.86, 0.68];
  // atrium: hanging strips + mezzanine underglow
  for (const x of [-3.5, 3.5]) for (const z of [-6, 0, 6]) light([x, 8.0, z], [0.3, 0.08, 3.6], W, 0.75, 'strip', AH);
  S2(s => { for (const z of [-6, 0, 6]) light(P(s, [-7.3, 3.66, z]), [1.6, 0.04, 0.3], COOL, 0.5, 'panel'); });
  // room panels
  const grid = (x0, x1, z0, z1, nx, nz, y, col, pw) => { for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) S2(s => light(P(s, [x0 + (x1 - x0) * (i + 0.5) / nx, y, z0 + (z1 - z0) * (k + 0.5) / nz]), [1.2, 0.05, 0.6], col, pw)); };
  grid(-8, 8, -33, -27, 3, 1, SH - 0.07, W, 0.95);         // spawn
  grid(-23.5, -13.5, -33.5, -21.5, 2, 2, H - 0.07, COOL, 0.9);   // lab 1
  grid(-23.5, -13.5, -20.5, -10.5, 2, 2, H - 0.07, COOL, 0.9);   // lab 2
  grid(-12.6, -9.4, -33, -11, 1, 4, H - 0.07, W, 0.7);     // service corridor
  grid(-8, 8, -25, -11, 3, 3, H - 0.07, WARM, 0.85);       // lobby
  grid(9.5, 23.5, -25, -10.5, 3, 3, H - 0.07, W, 0.8);     // offices
  grid(9.5, 17.5, -33.5, -26.5, 2, 1, H - 0.07, W, 0.8);
  grid(18.5, 23.5, -33.5, -26.5, 1, 1, H - 0.07, WARM, 0.8);   // manager office
  for (const x of [-23, -19.5, -15.4, -11]) for (const z of [-5, 5]) S2(s => light(P(s, [x, H - 0.07, z]), [0.4, 0.05, 2.4], COOL, 0.55, 'panel'));   // server room aisles
  // spawn team neon round the ceiling
  S2(s => {
    const col = s > 0 ? [0.2, 0.55, 1] : [1, 0.25, 0.3];
    light(P(s, [0, SH - 0.2, -33.9]), [17, 0.12, 0.06], col, 2.0, 'neon');
    light(P(s, [-8.75, SH - 0.2, -30]), [0.06, 0.12, 7.5], col, 2.0, 'neon');
    light(P(s, [8.75, SH - 0.2, -30]), [0.06, 0.12, 7.5], col, 2.0, 'neon');
  });
  // door signs facing into the lobby
  S2(s => { for (const x of [-5.1, 5.1]) deco.push({ type: 'sign', p: P(s, [x, 3.45, -25.75]), face: s, text: s > 0 ? 'A' : 'B', color: s > 0 ? [0.2, 0.55, 1] : [1, 0.25, 0.3] }); });
  // pipes and cable trays under the ceilings, vents
  S2(s => {
    deco.push({ type: 'pipe', a: P(s, [-12.45, 3.55, -33.8]), b: P(s, [-12.45, 3.55, -10.4]), r: 0.14, ceil: H });
    deco.push({ type: 'pipe', a: P(s, [-12.05, 3.7, -33.8]), b: P(s, [-12.05, 3.7, -10.4]), r: 0.08, ceil: H });
    deco.push({ type: 'pipe', a: P(s, [-23.7, 3.5, -9.6]), b: P(s, [-23.7, 3.5, 9.6]), r: 0.12, ceil: H });
    deco.push({ type: 'pipe', a: P(s, [-8.6, 7.6, -9.6]), b: P(s, [-8.6, 7.6, 9.6]), r: 0.18, ceil: AH });
    for (const x of [-19.5, -15.4]) deco.push({ type: 'tray', a: P(s, [x, 3.3, -9.6]), b: P(s, [x, 3.3, 9.6]), ceil: H });
    deco.push({ type: 'tray', a: P(s, [16.5, 3.5, -33.6]), b: P(s, [16.5, 3.5, -10.4]), ceil: H });
    for (const [x, z] of [[-17, -27], [-17, -16], [0, -14], [0, -24], [14, -18], [21, -24], [-16, 0]]) deco.push({ type: 'vent', p: P(s, [x, H, z]), size: [1.0, 0.6] });
    deco.push({ type: 'floorline', a: P(s, [-9, 0, -26]), b: P(s, [9, 0, -26]) });
  });

  return {
    boxes: all,
    pads: [],
    spawns: { a: spawnsA, b: spawnsA.map(mirrorP) },
    deco, air,
    navStep: 1.25,
    probes: { main: [0, 2.4, -4], side: [-16.5, 1.8, 0], sideMats: ['floor2', 'wall2', 'ceil2', 'shelf', 'rack', 'desk', 'locker', 'labbench', 'cubicle'] },
    night: false, indoor: true, baked: 'facility', mirrorFloor: [-9, -10, 9, 10], killY: -30, size: 72,
  };
}
