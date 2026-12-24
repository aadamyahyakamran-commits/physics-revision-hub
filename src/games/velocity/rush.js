// RUSH: one long night drive through traffic on a ring road that never ends. Skim past cars to build a
// combo and fill the nitro; with nitro lit you go straight through them. Pick an upgrade every other
// checkpoint, three crashes and it's over. The car here runs on rails with a steering wheel: distance along
// the road and distance across it, no tyre physics, so it's quick to learn and cheap to run.
import * as THREE from 'three';
import { mergeParts, mergedMaterial } from '../../core/merge.js';

export const RUSH = {
  id: 'ringroad', name: 'Ring Road', diff: 'Rush', author: 31337, neon: ['#ff3d8f', '#2fd8ff'], width: 25, loop: true,
  points() {
    const R = t => 720 + 150 * Math.sin(2 * t + 0.6) + 95 * Math.sin(3 * t + 2.1) + 38 * Math.sin(5 * t), at = t => new THREE.Vector3(Math.cos(t) * R(t), 16 + 9 * Math.sin(2 * t + 1) + 4 * Math.sin(3 * t), Math.sin(t) * R(t)), out = [], e = 0.004;
    for (let t = -0.03; t < 6.2832 + 1.05;) { const a = at(t - e), b = at(t), c = at(t + e), x1 = b.x - a.x, z1 = b.z - a.z, x2 = c.x - b.x, z2 = c.z - b.z, k = Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2) / Math.hypot(x1, z1); out.push({ p: b, bank: Math.max(-13, Math.min(13, k * 3000)), width: 25, flags: { wall: true } }); t += 9 / Math.hypot(c.x - a.x, c.z - a.z) * e * 2; }
    return out;
  },
};
export const UPS = [
  { id: 'hull', name: 'Spare panels', desc: 'One more crash before you\'re out, and fixes one now', icon: 'shield', max: 3, w: 2, color: '#7be07b' },
  { id: 'tank', name: 'Big bottle', desc: 'Nitro lasts 35% longer', icon: 'flame', max: 3, w: 2.4, color: '#4ec3ff' },
  { id: 'fill', name: 'Adrenaline', desc: 'Close passes fill 35% more nitro', icon: 'bolt', max: 3, w: 2.4, color: '#4ec3ff' },
  { id: 'near', name: 'Cool nerves', desc: 'Skims count from further away', icon: 'eye', max: 2, w: 2, color: '#ffc531' },
  { id: 'keep', name: 'Long memory', desc: 'Combos last a second and a half longer', icon: 'clock', max: 3, w: 2, color: '#ffc531' },
  { id: 'show', name: 'Show-off', desc: 'All points ×1.25', icon: 'star', max: 4, w: 2.2, color: '#ffc531' },
  { id: 'grip', name: 'Slicks', desc: 'Change lanes faster', icon: 'wind', max: 3, w: 2, color: '#ff7ab0' },
  { id: 'mag', name: 'Magnet', desc: 'Coins come to you', icon: 'magnet', max: 2, w: 1.4, color: '#c79bff' },
  { id: 'ram', name: 'Battering ram', desc: 'Every car you smash gives nitro back', icon: 'hammer', max: 2, w: 1.4, color: '#ff7a5a' },
  { id: 'wave', name: 'Shockwave', desc: 'Lighting the nitro blows away the cars just ahead', icon: 'target', max: 1, w: 1.1, color: '#ff7a5a' },
  { id: 'last', name: 'Last chance', desc: 'The crash that should end your run doesn\'t. Once', icon: 'heart', max: 1, w: 1.1, color: '#7be07b' },
];

// ---------------------------------------------------------------- traffic models: a side outline pulled across, windows, wheels, lights
const C = h => new THREE.Color(h);
function vehicle(kind, paint) {
  const parts = [], add = (g, color, o = {}, x = 0, y = 0, z = 0) => parts.push({ geometry: g, matrix: new THREE.Matrix4().makeTranslation(x, y, z), surf: () => ({ color: C(color), rough: o.r ?? 0.4, metal: o.m ?? 0.2, glow: o.g || 0 }) }), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const side = (pts, w) => { const s = new THREE.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); return g; };
  let len, w, wheels, tail, head, hy;
  if (kind === 'car') { len = 4.5; w = 1.86; add(side([[-2.2, 0.32], [2.15, 0.32], [2.2, 0.62], [1.9, 0.78], [0.9, 0.9], [-1.7, 0.95], [-2.2, 0.86]], w - 0.12), paint, { r: 0.3, m: 0.3 }); add(side([[-1.75, 0.9], [0.95, 0.88], [0.2, 1.36], [-1.05, 1.4]], w - 0.42), '#0d1420', { r: 0.12, m: 0.5 }); add(box(w - 0.4, 0.05, 1.15), paint, { r: 0.3, m: 0.3 }, 0, 1.43, -0.45); wheels = [1.35, -1.35]; tail = -2.27; head = 2.24; hy = 0.72; }
  else if (kind === 'van') { len = 5.6; w = 2.1; add(side([[-2.7, 0.4], [2.6, 0.4], [2.72, 1.0], [2.05, 1.25], [1.45, 2.2], [-2.7, 2.25]], w - 0.12), paint, { r: 0.45 }); add(side([[1.0, 1.25], [2.1, 1.22], [1.5, 2.08], [1.0, 2.1]], w + 0.02), '#0d1420', { r: 0.12, m: 0.5 }); add(box(w - 0.3, 0.72, 0.04), '#0d1420', { r: 0.12, m: 0.5 }, 0, 1.72, -2.78); wheels = [1.7, -1.7]; tail = -2.79; head = 2.72; hy = 0.85; }
  else { len = 11; w = 2.6; add(box(w, 2.85, 7.9), paint, { r: 0.6, m: 0.05 }, 0, 2.3, -1.45); add(box(w + 0.02, 0.32, 7.92), '#e9ecf2', { r: 0.6 }, 0, 2.1, -1.45); add(side([[2.75, 0.55], [5.4, 0.55], [5.45, 1.7], [5.1, 2.9], [2.75, 3.0]], w - 0.3), '#d9dde6', { r: 0.4 }); add(side([[4.3, 1.75], [5.46, 1.72], [5.16, 2.75], [4.3, 2.78]], w - 0.2), '#0d1420', { r: 0.12, m: 0.5 }); add(box(1.0, 0.4, 10.4), '#15171d', { r: 0.8 }, 0, 0.75, 0); wheels = [4.2, -1.6, -3.0, -4.4]; tail = -5.42; head = 5.46; hy = 0.95; for (const y of [0.95, 3.6]) add(box(w - 0.2, 0.09, 0.05), '#ff2436', { g: 2.4 }, 0, y, tail - 0.02); }
  const wr = kind === 'truck' ? 0.5 : 0.37, wg = new THREE.CylinderGeometry(wr, wr, 0.28, 12); wg.rotateZ(Math.PI / 2); for (const z of wheels) for (const s of [-1, 1]) add(wg, '#0b0c0f', { r: 0.85, m: 0 }, s * (w / 2 - 0.1), wr, z);
  for (const s of [-1, 1]) { add(box(0.46, 0.13, 0.06), '#ff1c30', { g: 4.2 }, s * (w / 2 - 0.34), hy + 0.06, tail); add(box(0.44, 0.13, 0.06), '#fff2d6', { g: 3.4 }, s * (w / 2 - 0.34), hy, head); }
  return { geo: mergeParts(parts), len, w };
}
const FLEET = [['car', '#d8dde6', 3], ['car', '#2a5fd0', 2], ['car', '#b9222e', 2], ['car', '#20242c', 2], ['car', '#e0a21c', 1.5], ['van', '#e8eaee', 1.6], ['van', '#2d8a6a', 1], ['truck', '#c8472a', 1.1], ['truck', '#2f4f86', 1]];
const PER = 16, COINS = 90, LANES = 5, LW = 4.5, HW = 0.94, laneX = l => (l - 2) * LW;
const Y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _q2 = new THREE.Quaternion(), HID = new THREE.Matrix4().makeScale(0, 0, 0);

export class Rush {
  // cb: say(text, sub, big), sfx(name, opts), near(car, combo), crash(over), smash(car), gate(n), coin()
  constructor(scene, track, low, cb) {
    this.t = track; this.scene = scene; this.cb = cb; this.group = new THREE.Group(); scene.add(this.group); const mat = mergedMaterial(0);
    this.kinds = FLEET.map(([k, c, w]) => { const v = vehicle(k, c), m = new THREE.InstancedMesh(v.geo, mat, PER); m.frustumCulled = false; m.count = 0; if (!low) m.layers.enable(1); this.group.add(m); return { ...v, w8: w, kind: k, m, n: 0 }; });
    const cg = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 14); cg.rotateX(Math.PI / 2); this.coinM = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.55, 0.25), toneMapped: false }), COINS); this.coinM.frustumCulled = false; this.coinM.count = 0; this.group.add(this.coinM);
    this.L = track.loopN * track.SP; this.reset();
  }
  get max() { return 3 + (this.have.hull || 0); }
  reset() { Object.assign(this, { s: 60, x: 0, vx: 0, v: 46, yaw: 0, cars: [], coins: [], front: 210, free: 2, dist: 0, score: 0, combo: 0, comboT: 0, topCombo: 0, nitro: 0.35, on: false, hull: 3, safe: 0, have: {}, gates: 0, nextGate: this.L / 4, time: 0, near: 0, skims: 0, smashed: 0, got: 0, wreck: false, wreckT: 0, slow: 0, lastUsed: false, slide: 0, did: 0 }); }
  // road frame at a distance; distances run on for ever and wrap round the ring
  frame(s, x) { const t = this.t, e = (((s - 60) % this.L) + this.L) % this.L / t.SP + 120, i = e | 0, k = e - i, j = i + 1; _p.lerpVectors(t.pos[i], t.pos[j], k); _u.lerpVectors(t.up[i], t.up[j], k).normalize(); _r.lerpVectors(t.right[i], t.right[j], k).normalize(); _f.crossVectors(_u, _r).normalize(); _p.addScaledVector(_r, x); return i; }
  mult() { return (1 + Math.min(45, this.combo) * 0.2) * 1.25 ** (this.have.show || 0); }
  gain(n) { const g = Math.round(n * this.mult()); this.score += g; return g; }

  // a row of cars across the road, always leaving a lane open that you can reach from the last open one
  row(s) {
    const h = this.hard, n = Math.min(LANES - 1, 1 + Math.floor(Math.random() * (2.4 + h * 1.7))); let f = this.free + Math.floor(Math.random() * 3) - 1; if (Math.random() < 0.25) f = this.free + (Math.random() < 0.5 ? -2 : 2); f = Math.max(0, Math.min(LANES - 1, f));
    const lanes = [0, 1, 2, 3, 4].filter(l => l !== f).sort(() => Math.random() - 0.5).slice(0, n), v = 40 + Math.random() * 5;
    for (const l of lanes) { let k, tot = FLEET.reduce((a, q) => a + q[2], 0) * Math.random(); for (k = 0; k < FLEET.length - 1 && (tot -= FLEET[k][2]) > 0; k++); const K = this.kinds[k]; if (this.cars.filter(c => c.k === k).length >= PER) continue; this.cars.push({ k, K, s: s + (Math.random() - 0.5) * 9, x: laneX(l) + (Math.random() - 0.5) * 0.5, l, v, gap: 9, seen: false, sw: K.kind !== 'truck' && Math.random() < h * 0.32 ? 1 : 0, bl: 0 }); }
    // coins lead you to the open lane
    if (Math.random() < 0.62) { const a = laneX(this.free), b = laneX(f); for (let i = 0; i < 6 && this.coins.length < COINS; i++) { const q = i / 5, e = q * q * (3 - 2 * q); this.coins.push({ s: s - 52 + i * 9.5, x: a + (b - a) * e }); } }
    this.free = f;
  }
  crashInto(c, hard) {
    const cb = this.cb; if (this.on || this.safe > 0) { this.throw(c, this.on ? 1 : 0.6); if (this.on) { this.smashed++; this.combo++; this.comboT = this.keepT; this.topCombo = Math.max(this.topCombo, this.combo); this.nitro = Math.min(1, this.nitro + 0.05 * (this.have.ram || 0)); cb.smash(c, this.gain(150)); } return; }
    this.throw(c, 0.7); this.hull--; const over = this.hull <= 0; if (over && this.have.last && !this.lastUsed) { this.lastUsed = true; this.hull = 1; cb.say('LAST CHANCE', 'No more spares', true); } this.combo = 0; this.v *= 0.42; this.safe = 1.7; this.vx = (Math.sign(this.x - c.x) || 1) * 9; cb.crash(this.hull <= 0, c); if (this.hull <= 0) { this.wreck = true; this.wreckT = 0; this.on = false; }
  }
  throw(c, k) { if (c.fly) return; c.fly = { t: 0, vs: this.v * (0.75 + Math.random() * 0.25) * k + c.v * (1 - k), vx: (Math.sign(c.x - this.x) || (Math.random() < 0.5 ? -1 : 1)) * (6 + Math.random() * 14), vy: 7 + Math.random() * 9 * k, y: 0, rx: (Math.random() - 0.5) * 7, ry: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 8 }; }

  step(dt, inp) {
    const h = this.have, cb = this.cb, t = this.t; this.time += dt; this.hard = Math.min(1, this.dist / 9000); this.keepT = 2.6 + 1.5 * (h.keep || 0);
    if (this.wreck) { this.wreckT += dt; this.v *= Math.exp(-dt * 1.5); inp = { steer: 0, brake: 0, nitro: 0 }; }
    // nitro
    const can = inp.nitro && this.nitro > (this.on ? 0 : 0.12) && !this.wreck; if (can && !this.on) { cb.nitro(); if (h.wave) for (const c of this.cars) if (!c.fly && c.s > this.s && c.s < this.s + 75) { this.throw(c, 1); this.smashed++; this.gain(60); } } this.on = can; if (can) this.nitro = Math.max(0, this.nitro - dt / (3.1 * (1 + 0.35 * (h.tank || 0))));
    // speed builds by itself; brake if you need a breath
    const top = 90 + 32 * this.hard, want = this.wreck ? 0 : inp.brake ? 46 : this.on ? top + 34 : top; this.v += Math.max(-60 * dt, Math.min((this.on ? 60 : this.v < 60 ? 34 : 13) * dt, want - this.v));
    const i = this.frame(this.s, this.x), kh = t.kh[i], g = 1 + 0.16 * (h.grip || 0), tx = inp.steer * 25 * g * Math.min(1, this.v / 50); this.vx += (tx - this.vx) * (1 - Math.exp(-dt * (inp.steer ? 8.5 : 11) * g)); const push = -kh * this.v * this.v * 0.10;
    this.x += (this.vx + push) * dt; const lim = 25 / 2 - 1.15; if (Math.abs(this.x) > lim) { const sd = Math.sign(this.x); this.x = sd * lim; if (this.vx * sd > 5) { cb.scrape(sd, this.vx * sd); this.vx *= -0.35; this.v *= 0.97; } else this.vx = Math.min(0, this.vx * sd) * sd; }
    const ds = this.v * dt; this.s += ds; this.dist += ds; if (!this.wreck) this.score += ds * 0.5 * this.mult(); this.safe = Math.max(0, this.safe - dt);
    if (this.combo && !this.wreck && (this.comboT -= dt) <= 0) { cb.lost?.(); if (this.combo >= 12) cb.say('COMBO OVER', `×${this.combo}`); this.combo = 0; }
    // traffic
    this.front += 42 * dt; const gap = 60 - 20 * this.hard; while (this.front < this.s + 640) { this.front += gap * (0.85 + Math.random() * 0.4); this.row(this.front); }
    const nearK = 2.85 + 0.9 * (h.near || 0), skimK = 1.0 + 0.4 * (h.near || 0); let side = 0;
    for (let n = this.cars.length - 1; n >= 0; n--) {
      const c = this.cars[n]; if (c.fly) { const f = c.fly; f.t += dt; f.vy -= 24 * dt; f.y = Math.max(0, f.y + f.vy * dt); if (f.y === 0 && f.vy < 0) { f.vy *= -0.35; f.vs *= 0.8; } c.s += f.vs * dt; c.x += f.vx * dt; if (f.t > 1.9 || c.s < this.s - 60) this.cars.splice(n, 1); continue; }
      c.s += c.v * dt; const d = c.s - this.s; if (d < -70) { this.cars.splice(n, 1); continue; }
      // some change lanes: blink, then drift across
      if (c.sw && d < 190 && d > 40) { if (!c.bl) { const to = c.l + (Math.random() < 0.5 ? -1 : 1); if (to < 0 || to > 4 || this.cars.some(o => o !== c && !o.fly && o.l === to && Math.abs(o.s - c.s) < 34)) c.sw = 0; else { c.to = to; c.bl = 0.001; } } } if (c.bl) { c.bl += dt; if (c.bl > 0.75) { const X = laneX(c.to), q = Math.min(1, dt * 1.9); c.x += (X - c.x) * q; c.l = c.to; } }
      const reach = c.K.len / 2 + 2.15, side1 = Math.abs(c.x - this.x) - c.K.w / 2 - HW;
      if (Math.abs(d) < reach) { if (side1 < 0 && !this.wreck) { if (side1 > -0.35 && !this.on && this.safe <= 0) { const sd = Math.sign(this.x - c.x) || 1; this.x += sd * (-side1 + 0.05); this.vx = sd * 5; c.x -= sd * 0.25; c.gap = 0; this.v *= 0.985; cb.scrape(-sd, 6); } else { this.crashInto(c); continue; } } else c.gap = Math.min(c.gap, side1); }
      else if (d < 0 && !c.seen) { c.seen = true; if (c.gap < nearK && !this.wreck && this.v > 55) { const skim = c.gap < skimK; side++; this.combo += skim ? 2 : 1; this.near++; if (skim) this.skims++; this.topCombo = Math.max(this.topCombo, this.combo); this.comboT = this.keepT; this.nitro = Math.min(1, this.nitro + (skim ? 0.10 : 0.035) * (1 + 0.35 * (h.fill || 0)) * (c.K.kind === 'truck' ? 1.4 : 1)); cb.near(c, this.gain(skim ? 90 : 20), Math.sign(c.x - this.x), skim); } }
    }
    if (side > 1) { cb.say('THREADED', '+' + this.gain(200)); this.nitro = Math.min(1, this.nitro + 0.1); }
    const pull = [2.0, 5.5, 9][h.mag || 0]; for (let n = this.coins.length - 1; n >= 0; n--) { const c = this.coins[n], d = c.s - this.s; if (d < -6) { this.coins.splice(n, 1); continue; } if (d < 26 && h.mag) c.x += (this.x - c.x) * Math.min(1, dt * 7 * (Math.abs(c.x - this.x) < pull ? 1 : 0)); if (Math.abs(d) < 3.2 && Math.abs(c.x - this.x) < 2.0) { this.coins.splice(n, 1); this.got++; this.gain(10); this.nitro = Math.min(1, this.nitro + 0.008); cb.coin(); } }
    if (this.dist >= this.nextGate && !this.wreck) { this.gates++; this.nextGate += this.L / 4; cb.gate(this.gates); }
    const wy = Math.atan2(this.vx * 1.15, Math.max(30, this.v)); this.yaw += (wy - this.yaw) * (1 - Math.exp(-dt * 10)); this.slide = Math.min(1, Math.abs(this.vx) / 40);
  }
  // hand the car's place to everything that draws it
  apply(ph) { const i = this.frame(this.s, this.x), c = Math.cos(this.yaw), s = Math.sin(this.yaw); ph.i = i; ph.p.copy(_p); ph.n.copy(_u); ph.f.copy(_f).multiplyScalar(c).addScaledVector(_r, s); ph.v.copy(_f).multiplyScalar(this.v).addScaledVector(_r, this.vx); ph.grounded = true; ph.steerVis += (this.vx / 26 - ph.steerVis) * 0.25; ph.slipAngle = this.vx / 190; }
  draw(time) {
    for (const k of this.kinds) k.n = 0;
    for (const c of this.cars) { const K = c.K; if (K.n >= PER) continue; this.frame(c.s, c.x); if (c.fly) { const f = c.fly; _p.addScaledVector(_u, f.y); _m.makeBasis(_r.negate(), _u, _f); _q.setFromRotationMatrix(_m).multiply(_q2.setFromEuler(_e.set(f.rx * f.t, f.ry * f.t, f.rz * f.t))); } else { const y = c.bl > 0.75 ? Math.max(-0.12, Math.min(0.12, (laneX(c.to) - c.x) * 0.05)) : 0; if (y) _f.addScaledVector(_r, y).normalize(); _m.makeBasis(_s.crossVectors(_u, _f), _u, _f); _q.setFromRotationMatrix(_m); _s.set(1, 1, 1); } K.m.setMatrixAt(K.n++, _m.compose(_p, _q, _s.set(1, 1, 1))); }
    for (const k of this.kinds) { k.m.count = k.n; if (k.n) k.m.instanceMatrix.needsUpdate = true; }
    let n = 0; _q2.setFromAxisAngle(Y, time * 3.4); for (const c of this.coins) { if (c.s - this.s > 260) continue; this.frame(c.s, c.x); _p.addScaledVector(_u, 1.05); this.coinM.setMatrixAt(n++, _m.compose(_p, _q2, _s.set(1, 1, 1))); } this.coinM.count = n; if (n) this.coinM.instanceMatrix.needsUpdate = true;
  }
  // where soft shadows go: the closest cars
  shadows(put) { const L = this.cars.filter(c => !c.fly && c.s > this.s - 12 && c.s < this.s + 130).sort((a, b) => a.s - b.s).slice(0, 6); for (const c of L) { this.frame(c.s, c.x); put(_p, _f); } }
  spot(c, o) { this.frame(c.s, c.x); return o.copy(_p).addScaledVector(_u, 0.8); }
  show(v) { this.group.visible = v; }
  dispose() { this.scene.remove(this.group); for (const k of this.kinds) k.m.geometry.dispose(); this.coinM.geometry.dispose(); }
}
