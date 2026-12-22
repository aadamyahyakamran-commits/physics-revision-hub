// Computer drivers. They follow a racing line worked out from the track's bends at the speed those bends
// allow, scaled so each driver would finish in a chosen time. Cheap (no tyre physics per car), and they
// still jostle: they pick a side to pass, get shoved, tuck in behind and make up ground if you run away.
import * as THREE from 'three';
export const DRIVERS = [
  { name: 'Mika Voss', color: 0xff3b4e }, { name: 'Juno Reyes', color: 0x36dcff }, { name: 'Dex Okafor', color: 0xffc531 },
  { name: 'Sable', color: 0xa070ff }, { name: 'Tomo Ito', color: 0xf2f4f8 }, { name: 'Rhea Quill', color: 0x2bff88 }, { name: 'Kit Marlowe', color: 0xff8a2e },
];
export const LEVELS = [
  { id: 'easy', name: 'Rookie', f: [1.20, 1.52], xp: 1 }, { id: 'mid', name: 'Pro', f: [1.04, 1.27], xp: 1.5 }, { id: 'hard', name: 'Elite', f: [0.95, 1.10], xp: 2.2 },
];

export function racingLine(track) {
  if (track.line) return track.line;
  const { N, SP, kh, width, flags } = track, v = new Float32Array(N + 1), x = new Float32Array(N + 1), y = new Float32Array(N + 1), ds = SP;
  for (let i = 0; i <= N; i++) { const k = Math.abs(kh[i]); v[i] = Math.min(flags[i].loop ? 92 : 132, k > 1e-4 ? Math.sqrt(74 / k) : 132); x[i] = Math.max(-1, Math.min(1, kh[i] * 90)) * (width[i] / 2 - 2.6); }
  for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 42 * ds));
  let s = 4; for (let i = 0; i <= N; i++) { const a = 36 * Math.max(0.05, 1 - s / 124); s = Math.min(v[i], Math.sqrt(s * s + 2 * a * ds)); if (flags[i].boost) s = Math.min(v[i], s + 0.9); v[i] = Math.max(8, s); }
  for (let pass = 0; pass < 3; pass++) { const R = 44; let sum = 0; const o = x.slice(); for (let i = -R; i <= N; i++) { if (i + R <= N) sum += o[i + R]; if (i - R - 1 >= 0) sum -= o[i - R - 1]; if (i >= 0) x[i] = sum / (2 * R + 1); } }   // wide smoothing = turn in early, run out late
  for (let i = 0; i <= N; i++) if (flags[i].gap && !flags[i - 1]?.gap) { let j = i; while (j < N && flags[j].gap) j++; const T = (j - i) * ds / Math.max(30, v[i]), h = 30 * T * T / 8; for (let k = i; k < j; k++) { const q = (k - i) / (j - i); y[k] = 4 * h * q * (1 - q); } }
  let T = 0; for (let i = 6; i < track.finish; i++) T += ds / v[i];
  return track.line = { v, x, y, T };
}
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
export class Rival {
  constructor(track, model, who, target, slot) {
    this.t = track; this.L = racingLine(track); this.model = model; this.name = who.name; this.color = who.color; this.k = this.L.T * 1000 / target; this.s = slot.i * track.SP; this.x = slot.x; this.tx = slot.x;
    this.bias = (Math.random() - 0.5) * 3; this.v = 0; this.slip = 0; this.yaw = 0; this.roll = 0; this.pass = 0; this.push = 0; this.bump = 0; this.done = null; this.wob = Math.random() * 9; this.react = 0.05 + Math.random() * 0.35; this.pos = model.position; this.fwd = new THREE.Vector3(0, 0, 1); this.spin = 0; this.burn = 0; this.sync(0);
  }
  get i() { return Math.min(this.t.N - 1, this.s / this.t.SP); }
  step(dt, me, all, ms) {
    if (this.react > 0) { this.react -= dt; return this.sync(dt); }
    const t = this.t, L = this.L, i = this.i | 0, gap = me ? this.s - me.s : 0;         // + = ahead of you
    const rub = me && !this.done ? 1 + Math.max(-0.10, Math.min(0.09, -gap / 1500)) : 1;
    let want = this.done ? Math.max(0, L.v[i] * 0.5 * (1 - (this.s - t.finish * t.SP) / 190)) : L.v[i] * this.k * rub; if (this.done && i > t.N - 60) want = 0;
    want += this.bump; this.bump *= Math.exp(-dt * 2.2); this.v += Math.max(-60 * dt, Math.min((this.burn > 0 ? 52 : 40) * dt, want - this.v)); this.s = Math.min((t.N - 4) * t.SP, this.s + this.v * dt); this.burn -= dt; if (this.burn < -6 && Math.random() < dt * 0.25 && Math.abs(t.kh[i]) < 0.002 && !this.done) this.burn = 1.2;
    // don't drive into the car in front: move over to whichever side has more room
    let side = 0; for (const o of all) { if (o === this) continue; const g = o.s - this.s; if (g > 0 && g < 9 + this.v * 0.14 && Math.abs(o.x - this.x) < 2.7) { side = o.x > L.x[i] ? -1 : 1; if (g < 5.5 && o.v < this.v) this.v = Math.max(o.v, this.v - 60 * dt); break; } }
    this.pass += (side - this.pass) * Math.min(1, dt * 2.4); const hw = t.width[i] / 2 - 1.5;
    this.push *= Math.exp(-dt * 1.6); this.tx = Math.max(-hw, Math.min(hw, L.x[i] + this.bias * (1 - Math.min(1, Math.abs(t.kh[i]) * 70)) + this.pass * 3.6 + Math.sin(ms * 0.0006 + this.wob) * 0.4 + this.push));
    const dx = (this.tx - this.x) * Math.min(1, dt * 2.6); this.x += dx; const lat = dt ? dx / dt : 0, g = Math.abs(t.kh[i]) * this.v * this.v;
    const sl = Math.max(0, Math.min(0.42, (g - 34) / 90)) * Math.sign(t.kh[i]); this.slip += (sl - this.slip) * Math.min(1, dt * 5); this.yaw += (Math.atan2(lat, Math.max(12, this.v)) + this.slip - this.yaw) * Math.min(1, dt * 9); this.roll += (-Math.sign(t.kh[i]) * Math.min(0.06, g / 900) - this.roll) * Math.min(1, dt * 6);
    this.sync(dt);
  }
  sync(dt) {
    const t = this.t, e = this.i, i = e | 0, j = Math.min(t.N, i + 1), k = e - i;
    _p.lerpVectors(t.pos[i], t.pos[j], k); _u.lerpVectors(t.up[i], t.up[j], k).normalize(); _r.lerpVectors(t.right[i], t.right[j], k).normalize(); _f.crossVectors(_u, _r).normalize();
    _p.addScaledVector(_r, this.x).addScaledVector(_u, this.L.y[i] + (this.L.y[j] - this.L.y[i]) * k); this.pos.copy(_p); this.up = this.up || new THREE.Vector3(); this.up.copy(_u);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.fwd.copy(_f).multiplyScalar(c).addScaledVector(_r, s); _r.crossVectors(this.fwd, _u); _m.makeBasis(_r.negate(), _u, this.fwd); this.model.quaternion.setFromRotationMatrix(_m);
    this.spin += this.v * dt / 0.4; const U = this.model.userData; if (U.hull) U.hull.rotation.z = this.roll; for (const w of U.wheels) { w.spin.rotation.x = this.spin; if (w.front) w.pivot.rotation.y = -Math.max(-0.5, Math.min(0.5, this.slip * 1.2 - t.kh[i] * 9)); }
  }
}
