// Tracks are written as turtle commands, then turned into a dense, smooth centreline
// with a frame (tangent / right / up) at every sample.
import * as THREE from 'three';

const DEG = Math.PI / 180;

class Turtle {
  constructor() { this.p = new THREE.Vector3(0, 6, 0); this.yaw = 0; this.pts = []; this.width = 16; this.emit({}); }
  dir() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  emit(flags) { this.pts.push({ p: this.p.clone(), bank: flags.bank || 0, flags: { ...flags }, width: flags.width || this.width }); }
  // straight with optional climb (smoothstepped)
  straight(len, dy = 0, flags = {}) {
    const n = Math.max(2, Math.round(len / 4)), start = this.p.clone(), d = this.dir();
    for (let i = 1; i <= n; i++) {
      const t = i / n, s = t * t * (3 - 2 * t);
      this.p = start.clone().addScaledVector(d, len * t); this.p.y = start.y + dy * s;
      this.emit(flags);
    }
    return this;
  }
  // arc turn: angle in degrees (+ = left, - = right), radius in metres
  turn(angle, radius, { dy = 0, bank = null, ...flags } = {}) {
    const n = Math.max(3, Math.round(Math.abs(angle * DEG) * radius / 4));
    const startY = this.p.y, sgn = Math.sign(angle);
    const autoBank = bank ?? Math.min(28, 1800 / radius);
    if (radius < 60 && flags.wall === undefined) flags.wall = true;
    for (let i = 1; i <= n; i++) {
      const dyaw = angle * DEG / n;
      // move along chord of a small arc step
      const step = Math.abs(dyaw) * radius;
      this.yaw += dyaw / 2;
      this.p.addScaledVector(this.dir(), step);
      this.yaw += dyaw / 2;
      const t = i / n;
      this.p.y = startY + dy * (t * t * (3 - 2 * t));
      const ramp = Math.min(1, Math.min(i, n - i + 1) / 3);
      this.emit({ ...flags, bank: -sgn * autoBank * ramp });
    }
    return this;
  }
  loop(radius = 16, offset = 18, flags = {}) {
    const start = this.p.clone(), d = this.dir(), r = this.right();
    const n = Math.round(2 * Math.PI * radius / 3);
    for (let i = 1; i <= n; i++) {
      const th = (i / n) * Math.PI * 2;
      this.p = start.clone().addScaledVector(d, radius * Math.sin(th)).addScaledVector(r, offset * (th - Math.sin(th)) / (Math.PI * 2));
      this.p.y = start.y + radius * (1 - Math.cos(th));
      this.emit({ ...flags, loop: true, wall: true });
    }
    return this;
  }
  gap(len) { return this.straight(len, 0, { gap: true }); }
  // kicker ramp, gap, then a long landing that slopes down so landings feel smooth
  jump(gapLen, rise = 3, drop = -2) {
    this.straight(24, Math.min(rise, 2.2));
    this.gap(gapLen);
    this.p.y += drop;
    this.straight(40, -3, { wall: true });
    return this.straight(36, 0);
  }
}

// ---- the tracks
export const TRACKS = [
  {
    id: 'sunrise', name: 'Sunrise Sprint', diff: 'Easy', sky: ['#7ec8ff', '#ffe7c4'], ground: '#7fc26b', author: 17000,
    build: t => t.straight(70).straight(20, 0, { boost: true }).straight(40).turn(90, 70).straight(80, 8).turn(-70, 60).straight(40)
      .straight(16, 0, { boost: true }).jump(26, 3, -3).turn(120, 55, { dy: -6 }).straight(60).turn(-60, 80).straight(30, 0, { boost: true }).straight(90).straight(20, 0, { finish: true }),
  },
  {
    id: 'loopline', name: 'Loop Line', diff: 'Medium', sky: ['#4f7dff', '#ffd2f1'], ground: '#6bb7a1', author: 24500,
    build: t => t.straight(60).straight(18, 0, { boost: true }).straight(40).loop(17, 20).straight(50).turn(100, 50).straight(70, 12).straight(20)
      .turn(-90, 45, { dy: 4 }).straight(20, 0, { boost: true }).jump(30, 2, -6).turn(160, 42, { dy: -6 }).straight(40)
      .straight(16, 0, { boost: true }).loop(19, 22).straight(70).turn(-45, 90).straight(60).straight(20, 0, { finish: true }),
  },
  {
    id: 'canyon', name: 'Canyon Drop', diff: 'Medium', sky: ['#ff9a5a', '#ffe3a8'], ground: '#d9a066', author: 23000,
    build: t => t.straight(50).straight(110, 30).straight(24).turn(-90, 60).straight(18, 0, { boost: true }).straight(90, -26).straight(24).turn(120, 50, { dy: -6 })
      .straight(30).jump(34, 4, -10).turn(-90, 38).turn(90, 38).straight(16, 0, { boost: true }).straight(60).turn(180, 44, { dy: 10 })
      .straight(40, -8).straight(18, 0, { boost: true }).jump(38, 3, -4).straight(60).straight(20, 0, { finish: true }),
  },
  {
    id: 'neon', name: 'Neon Spiral', diff: 'Hard', sky: ['#0b1040', '#6a2a8a'], ground: '#1a1d3a', night: true, author: 26500,
    build: t => t.straight(50).straight(18, 0, { boost: true }).turn(270, 46, { dy: 36 }).straight(40).turn(-120, 34).straight(16, 0, { boost: true })
      .loop(18, 22).straight(40).turn(90, 30, { bank: 32 }).turn(-90, 30, { bank: 32 }).jump(34, 3, -14).turn(-200, 40, { dy: -18 })
      .straight(14, 0, { boost: true }).loop(16, 20).straight(30).turn(60, 70).straight(80, -10).straight(20, 0, { finish: true }),
  },
];

// ---- dense sampling with frames
export function buildTrack(def) {
  const t = new Turtle();
  def.build(t);
  const ctrl = t.pts;
  const curve = new THREE.CatmullRomCurve3(ctrl.map(c => c.p), false, 'centripetal');
  curve.arcLengthDivisions = ctrl.length * 10;
  const length = curve.getLength();
  const SP = 0.5;
  const N = Math.floor(length / SP);
  const pos = [], tan = [], right = [], up = [], width = [], flags = [], dist = [];
  const worldUp = new THREE.Vector3(0, 1, 0);
  let prevUp = worldUp.clone(), prevT = null;
  for (let i = 0; i <= N; i++) {
    const u = curve.getUtoTmapping(0, i * SP); // u -> t
    const p = curve.getPoint(u), T = curve.getTangent(u).normalize();
    const ci = Math.min(ctrl.length - 1, Math.round(u * (ctrl.length - 1)));
    const cf = ctrl[ci].flags;
    let R, U;
    if (cf.loop) {
      // parallel transport through loops
      const axis = new THREE.Vector3().crossVectors(prevT, T);
      const ang = Math.asin(Math.min(1, axis.length()));
      U = prevUp.clone();
      if (ang > 1e-6) U.applyAxisAngle(axis.normalize(), ang);
      U.addScaledVector(T, -U.dot(T)).normalize();
      R = new THREE.Vector3().crossVectors(T, U).normalize();
    } else {
      R = new THREE.Vector3().crossVectors(T, worldUp).normalize();
      U = new THREE.Vector3().crossVectors(R, T).normalize();
      // bank (interpolate between neighbour control points)
      const fi = u * (ctrl.length - 1), i0 = Math.floor(fi), i1 = Math.min(ctrl.length - 1, i0 + 1), f = fi - i0;
      const bank = (ctrl[i0].bank * (1 - f) + ctrl[i1].bank * f) * DEG;
      if (bank) { U.applyAxisAngle(T, bank); R.applyAxisAngle(T, bank); }
    }
    pos.push(p); tan.push(T); right.push(R); up.push(U); width.push(ctrl[ci].width); flags.push(cf); dist.push(i * SP);
    prevUp = U; prevT = T;
  }
  // smooth up vectors a little so loop entries/exits blend
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < up.length - 1; i++) {
    if (!flags[i].loop && !flags[i - 1].loop && !flags[i + 1].loop) continue;
    const u = up[i - 1].clone().add(up[i]).add(up[i + 1]).normalize();
    u.addScaledVector(tan[i], -u.dot(tan[i])).normalize();
    up[i] = u; right[i] = new THREE.Vector3().crossVectors(tan[i], u).normalize();
  }
  // normal curvature (for leaving the ground on crests / staying in loops)
  const kappa = pos.map((_, i) => {
    const a = tan[Math.max(0, i - 2)], b = tan[Math.min(tan.length - 1, i + 2)];
    const ds = SP * (Math.min(tan.length - 1, i + 2) - Math.max(0, i - 2));
    return b.clone().sub(a).dot(up[i]) / ds;
  });
  // checkpoints every ~1/5 of the track, finish at the end
  const cps = [];
  const nCp = Math.max(3, Math.round(length / 220));
  for (let k = 1; k < nCp; k++) {
    let idx = Math.round((k / nCp) * N);
    while (idx < N && (flags[idx].gap || flags[idx].loop)) idx++;
    cps.push(idx);
  }
  let minY = Infinity; for (const p of pos) minY = Math.min(minY, p.y);
  return { def, pos, tan, right, up, width, flags, dist, kappa, length, N, SP, cps, finish: N - 8, minY };
}
