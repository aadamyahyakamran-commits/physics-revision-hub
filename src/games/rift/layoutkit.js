// Shared helpers for the baked maps' layouts: boxes, walls with door openings, stairs, point mirror.
// Pure data (no three.js) so layouts can be exported to Blender as JSON.
export const B = (x0, y0, z0, x1, y1, z1, mat = 'wall', extra = {}) => ({ min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...extra });
export const C = (cx, y0, cz, sx, sy, sz, mat, extra) => B(cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + sy, cz + sz / 2, mat, extra);

// a wall along z (thin in x) with door openings [{a, b, h}]
export function wallZ(x0, x1, z0, z1, h, openings = [], mat = 'wall', y0 = 0) {
  const out = []; let z = z0;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    if (o.a > z) out.push(B(x0, y0, z, x1, y0 + h, o.a, mat));
    out.push(B(x0, y0 + o.h, o.a, x1, y0 + h, o.b, mat, { lintel: true }));
    z = o.b;
  }
  if (z < z1) out.push(B(x0, y0, z, x1, y0 + h, z1, mat));
  return out;
}
export function wallX(z0, z1, x0, x1, h, openings = [], mat = 'wall', y0 = 0) {
  const out = []; let x = x0;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    if (o.a > x) out.push(B(x, y0, z0, o.a, y0 + h, z1, mat));
    out.push(B(o.a, y0 + o.h, z0, o.b, y0 + h, z1, mat, { lintel: true }));
    x = o.b;
  }
  if (x < x1) out.push(B(x, y0, z0, x1, y0 + h, z1, mat));
  return out;
}
export function stairs(x, z0, dir, steps, width, mat = 'metal') {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * 0.5, cz = z0 + dir * (i * 0.9 + 0.45);
    out.push(C(x, 0, cz, width, h, 0.9, mat, { stair: true }));
  }
  return out;
}
export const mirror = b => ({ ...b, min: [-b.max[0], b.min[1], -b.max[2]], max: [-b.min[0], b.max[1], -b.min[2]] });
export const mirrorP = p => [-p[0], p[1], -p[2]];

// mirror a decoration entry (points a/b/p, boxes min/max)
export function mirrorD(d) {
  const o = { ...d };
  for (const k of ['a', 'b', 'p']) if (d[k]) o[k] = mirrorP(d[k]);
  if (d.min) { o.min = [-d.max[0], d.min[1], -d.max[2]]; o.max = [-d.min[0], d.max[1], -d.min[2]]; }
  if (d.face != null && typeof d.face === 'number') o.face = -d.face;
  if (d.team) { o.team = d.team === 'a' ? 'b' : 'a'; o.color = o.team === 'a' ? [0.2, 0.55, 1] : [1, 0.25, 0.3]; if (o.text) o.text = o.team.toUpperCase(); }
  return o;
}
export const mirrorAir = ([a, b]) => [[-b[0], a[1], -b[2]], [-a[0], b[1], -a[2]]];
// two-tone wall: `lo` material up to `split`, `hi` above (door openings must be lower than split)
export function wall2(fn, a0, a1, b0, b1, h, openings, lo, hi, split = 4) {
  return [...fn(a0, a1, b0, b1, split, openings, lo), ...fn(a0, a1, b0, b1, h - split, [], hi, split)];
}
// stairs running along x (centre line at z)
export function stairsX(z, x0, dir, steps, width, mat = 'metal') {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * 0.5, cx = x0 + dir * (i * 0.9 + 0.45);
    out.push(C(cx, 0, z, 0.9, h, width, mat, { stair: true }));
  }
  return out;
}
