// Tracks are written as turtle commands, then turned into a dense, smooth centreline
// with a frame (tangent / right / up) at every sample.
import * as THREE from 'three';

const DEG = Math.PI / 180;

class Turtle {
  constructor(width = 12, S = 1) { this.S = S; this.p = new THREE.Vector3(0, 6, 0); this.yaw = 0; this.pts = []; this.width = width; this.emit({}); }
  w(width) { this.width = width; return this; }
  dir() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  emit(flags) { this.pts.push({ p: this.p.clone(), bank: flags.bank || 0, flags: { ...flags }, width: flags.width || this.width }); }
  // straight with optional climb (smoothstepped)
  straight(len, dy = 0, flags = {}) {
    len *= this.S; dy *= this.S;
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
    radius *= this.S; dy *= this.S;
    const n = Math.max(3, Math.round(Math.abs(angle * DEG) * radius / 4));
    const startY = this.p.y, sgn = Math.sign(angle);
    const autoBank = bank ?? Math.min(30, 3200 / radius);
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
    radius *= this.S * 1.25; offset *= this.S * 1.25;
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
    this.p.y += drop * this.S;
    const w = this.width; this.width = w + 3;
    this.straight(40, -3);
    this.width = w;
    return this.straight(30, 0);
  }
}

// ---- the tracks
// All five run through the same invented neon megacity at night, one district each.
// Polytrack rules: narrow road, no rails on corners (only loops have them), fall off and you're back
// at the last checkpoint carrying the speed you had there. Medal times come from the autopilot
// (`node tools/velbot.mjs drift`) driving the real physics with drift boosts: author ≈ that lap, gold +5%, silver +18%, bronze +40%.
export const TRACKS = [
  {
    id: 'neonmile', author: 27820, name: 'Neon Mile', diff: 'Easy', sky: ['#07051a', '#4a1a6e'], neon: ['#ff2bd6', '#22e8ff'], haze: '#2a0f45', night: true, width: 17,
    build: t => t.straight(70).straight(16, 0, { boost: true }).straight(50).turn(-90, 46).straight(60, 6).turn(40, 50).turn(-40, 50)
      .straight(20).straight(14, 0, { boost: true }).jump(24, 3, -3).turn(140, 52, { dy: -6 }).straight(50).turn(-60, 70)
      .straight(14, 0, { boost: true }).straight(70).turn(165, 30).straight(60).straight(14, 0, { boost: true }).straight(60).straight(20, 0, { finish: true }),
  },
  {
    id: 'loopdist', author: 34060, name: 'Loop District', diff: 'Medium', sky: ['#050816', '#123a5e'], neon: ['#22e8ff', '#f8ff3a'], haze: '#0c2238', night: true, width: 15,
    build: t => t.straight(60).straight(16, 0, { boost: true }).straight(40).loop(17, 20).straight(40).turn(95, 40).straight(50, 10)
      .turn(-50, 36).turn(50, 36).straight(20).turn(-90, 34, { dy: 4 }).straight(14, 0, { boost: true }).jump(28, 2, -6)
      .turn(170, 36, { dy: -6 }).straight(30).straight(14, 0, { boost: true }).loop(19, 22).straight(50).turn(-70, 45).turn(70, 45)
      .straight(40).straight(20, 0, { finish: true }),
  },
  {
    id: 'skydrop', author: 33250, name: 'Skyline Drop', diff: 'Medium', sky: ['#0d0512', '#6a1c2e'], neon: ['#ff4d3d', '#ffc531'], haze: '#3a1020', night: true, width: 15,
    build: t => t.straight(50).straight(100, 28).straight(20).turn(-90, 38).straight(14, 0, { boost: true }).straight(90, -24).straight(20)
      .turn(130, 36, { dy: -6 }).straight(26).jump(32, 4, -9).turn(-90, 30).turn(90, 30).straight(14, 0, { boost: true }).straight(50)
      .turn(180, 32, { dy: 10 }).straight(36, -8).turn(-45, 40).turn(45, 40).straight(14, 0, { boost: true }).jump(36, 3, -4)
      .straight(50).straight(20, 0, { finish: true }),
  },
  {
    id: 'arcology', author: 38600, name: 'Arcology Spiral', diff: 'Hard', sky: ['#060312', '#3d1a7a'], neon: ['#b15cff', '#22e8ff'], haze: '#1c0d3d', night: true, width: 14,
    build: t => t.straight(50).straight(16, 0, { boost: true }).turn(270, 40, { dy: 34 }).straight(30).turn(-110, 28).straight(14, 0, { boost: true })
      .loop(18, 22).straight(36).turn(80, 26, { bank: 30 }).turn(-80, 26, { bank: 30 }).straight(10).jump(32, 3, -12)
      .turn(-200, 34, { dy: -18 }).straight(14, 0, { boost: true }).loop(16, 20).straight(24).turn(90, 24).turn(-90, 24)
      .straight(60, -10).straight(20, 0, { finish: true }),
  },
  {
    id: 'razorpass', author: 39270, name: 'Razor Overpass', diff: 'Hard', sky: ['#04070c', '#0f4a4a'], neon: ['#2bff88', '#ff2bd6'], haze: '#06261f', night: true, width: 13,
    build: t => t.straight(50).straight(14, 0, { boost: true }).straight(60).turn(-90, 22).straight(40, 4).turn(90, 22).straight(30)
      .turn(90, 22).straight(14, 0, { boost: true }).straight(50, 8).jump(30, 3, -5).turn(-120, 26).straight(20).turn(60, 30).turn(-60, 30)
      .straight(14, 0, { boost: true }).straight(70, -10).turn(180, 24).straight(40).w(12).turn(-35, 40).turn(35, 40).turn(-35, 40).w(13)
      .straight(14, 0, { boost: true }).jump(34, 3, -8).turn(90, 22).straight(30).turn(-90, 22).straight(50).straight(20, 0, { finish: true }),
  },
  {
    id: 'pulsestrip', author: 31320, name: 'Pulse Strip', diff: 'Medium', sky: ['#020a10', '#0b5a6e'], neon: ['#36dcff', '#ff9a2b'], haze: '#06303a', night: true, width: 16,
    // drift playground: long sweepers you can hold a full charge through, boost pads on every exit
    build: t => t.straight(60).straight(16, 0, { boost: true }).straight(40).turn(-120, 36).straight(14, 0, { boost: true }).straight(50, 6)
      .turn(150, 32).straight(30).straight(14, 0, { boost: true }).turn(-75, 48).turn(75, 48).straight(20).jump(26, 3, -4)
      .turn(-160, 38, { dy: -4 }).straight(14, 0, { boost: true }).straight(60).turn(110, 36).turn(-50, 50).straight(40)
      .straight(14, 0, { boost: true }).straight(40).straight(20, 0, { finish: true }),
  },
  {
    id: 'voidrun', author: 31410, name: 'Void Run', diff: 'Hard', sky: ['#05020a', '#5a0f4a'], neon: ['#ff2bd6', '#f8ff3a'], haze: '#2a0626', night: true, width: 13,
    // big air over the void: three jumps back to back, a loop, then a narrow ridge to the line
    build: t => t.straight(50).straight(16, 0, { boost: true }).straight(40).jump(30, 3, -6).straight(14, 0, { boost: true }).jump(34, 3, -6)
      .w(15).turn(-100, 56).straight(44, 5).straight(16).turn(100, 56).w(13).straight(14, 0, { boost: true }).loop(18, 22).straight(30)
      .turn(140, 30, { dy: -6 }).straight(14, 0, { boost: true }).jump(38, 4, -10).turn(-90, 28).w(11).straight(50).turn(40, 40).turn(-40, 40)
      .w(13).straight(14, 0, { boost: true }).straight(50).straight(20, 0, { finish: true }),
  },
];
export const MEDALS = [
  { id: 'author', name: 'Author', color: '#36dcff', mul: 1 },
  { id: 'gold', name: 'Gold', color: '#ffc531', mul: 1.06 },
  { id: 'silver', name: 'Silver', color: '#d7dde8', mul: 1.2 },
  { id: 'bronze', name: 'Bronze', color: '#d08a4f', mul: 1.45 },
];
export const medalTime = (def, m) => Math.round(def.author * m.mul / 10) * 10;
export const medalFor = (def, ms) => ms == null ? null : MEDALS.find(m => ms <= medalTime(def, m)) || null;
export const nextMedal = (def, ms) => { const have = medalFor(def, ms); const i = have ? MEDALS.indexOf(have) : MEDALS.length; return i > 0 ? MEDALS[i - 1] : null; };

// ---- dense sampling with frames
export function buildTrack(def) {
  const t = new Turtle(def.width || 12, def.scale || 1.8);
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
    // never put a checkpoint just before a jump: respawning there slowly meant failing the same gap forever
    for (let k = idx; k < Math.min(N, idx + 300); k++) if (flags[k].gap) { idx = k; while (idx < N && flags[idx].gap) idx++; idx = Math.min(N - 20, idx + 80); break; }
    while (idx < N && (flags[idx].gap || flags[idx].loop)) idx++;
    if (idx < N - 20 && (!cps.length || idx > cps[cps.length - 1] + 40)) cps.push(idx);
  }
  let minY = Infinity; for (const p of pos) minY = Math.min(minY, p.y);
  return { def, pos, tan, right, up, width, flags, dist, kappa, length, N, SP, cps, finish: N - 8, minY };
}

