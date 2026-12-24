// Walls that break, boards across doorways, and steel plates that stop both. The host keeps count of the damage;
// everyone else asks and is told. Each panel comes in three baked looks: a whole, b broken, c plated (n = never put up).
import * as THREE from 'three';
import { snd } from './fx.js';

const HP = { soft: 900, boards: 380 }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export class Walls {
  constructor(m, map) {
    const w = m.world; this.m = m; this.map = map; this.charges = [];
    this.P = map.def.panels.map((p, i) => ({ i, k: p.k, b: p.b, a: p.a, s: 'a', hp: HP[p.k], box: w.panel[i], n: p.n ? p.n.map(q => w.navBase + q) : null, c: [(p.b[0] + p.b[3]) / 2, (p.b[1] + p.b[4]) / 2, (p.b[2] + p.b[5]) / 2] }));
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 70); this.bits.frustumCulled = false; this.bits.visible = false; m.scene.add(this.bits); this.bp = []; this.reset(false);
  }
  reset(boards = true) { for (const c of this.charges) this.m.scene.remove(c.mesh); this.charges.length = 0; for (const p of this.P) this.put(p.i, p.k === 'soft' || boards ? 'a' : 'n', true); }
  solid(i) { const s = this.P[i].s; return s === 'a' || s === 'c'; }
  put(i, s, quiet) {      // change a panel: collision, looks, paths for bots, noise and mess
    const p = this.P[i], was = p.s; p.s = s; p.hp = HP[p.k]; const w = this.m.world, open = s === 'b' || s === 'n'; w.off[p.box] = open ? 1 : 0; this.map.setPanel(i, s);
    if (p.n) { const [a, b] = p.n, A = w.nodes[a].n, B = w.nodes[b].n, k = A.findIndex(e => e.j === b); if (open && k < 0) { A.push({ j: b, c: 1.6 }); B.push({ j: a, c: 1.6 }); } else if (!open && k >= 0) { A.splice(k, 1); B.splice(B.findIndex(e => e.j === a), 1); } }
    if (was !== s) this.m.fx.wipe?.(p.b); if (quiet || was === s) return; const d = this.near(p.c), v = Math.max(0.08, 1 - d / 38), pan = this.m.panTo(p.c);
    if (s === 'b') { snd.crash(p.k === 'soft' ? v : v * 0.7, pan, p.k); this.mess(p); } else snd.clank(v, pan, s === 'c');
  }
  near(c) { const q = this.m.me?.mover.p || c; return dist(q, c); }
  // ---- damage
  hit(i, d, by) { const p = this.P[i]; if (!p || !this.solid(i) || (p.s === 'c' && d < 5000)) return; if (!this.m.isAuthority) { this.m.net?.send({ t: 'wall', k: 'hit', i, d: Math.round(d), hostOnly: true }); return; } p.hp -= d; if (p.hp <= 0) this.tell(i, 'b'); }
  tell(i, s) { this.put(i, s); this.m.net?.send({ t: 'wall', k: 's', i, s }); }
  blast(p, r, d) { for (const q of this.P) { if (!this.solid(q.i)) continue; const x = Math.max(q.b[0] - p[0], 0, p[0] - q.b[3]), y = Math.max(q.b[1] - p[1], 0, p[1] - q.b[4]), z = Math.max(q.b[2] - p[2], 0, p[2] - q.b[5]); if (Math.hypot(x, y, z) < r) this.hit(q.i, d); } }
  // the panel you're looking at within reach, whatever state it's in
  aim(a, reach = 2.5) {
    const o = a.mover.eye(), y = a.mover.yaw, q = a.mover.pitch, d = [-Math.sin(y) * Math.cos(q), Math.sin(q), -Math.cos(y) * Math.cos(q)]; let best = null, bt = reach;
    for (const p of this.P) { const b = p.b; let t0 = 0, t1 = bt; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-6) { if (o[k] < b[k] || o[k] > b[k + 3]) { t1 = -1; break; } continue; } let u = (b[k] - o[k]) / d[k], v = (b[k + 3] - o[k]) / d[k]; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; } if (t1 >= t0 && t0 < bt) { best = p; bt = t0; } }
    if (!best) return null; const h = this.m.world.ray(o, d, bt - 0.06); return h ? null : { p: best, t: bt, d, o };
  }
  clear(i) { const b = this.P[i].b; return !this.m.actors.some(a => !a.dead && a.mover.p[0] > b[0] - 0.4 && a.mover.p[0] < b[3] + 0.4 && a.mover.p[2] > b[2] - 0.4 && a.mover.p[2] < b[5] + 0.4 && Math.abs(a.mover.p[1] - b[1]) < 2); }
  // ---- charges: stick one on, stand clear, and it takes out whatever is there
  stick(i, id, p, side) {
    const q = this.P[i], ax = q.a === 'x', g = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x23282c }), amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.1, 0.2) }); const slab = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.62 : 0.06, 0.42, ax ? 0.06 : 0.62), dark), l = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), amber); l.position.set(ax ? 0.2 : side * 0.05, 0.12, ax ? side * 0.05 : 0.2); g.add(slab, l);
    for (const y of [-0.15, 0.15]) { const t = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.7 : 0.075, 0.035, ax ? 0.075 : 0.7), new THREE.MeshBasicMaterial({ color: 0x8a6420 })); t.position.y = y; g.add(t); } const lift = q.s === 'c' ? 0.1 : 0.03; g.position.set(p[0] + (ax ? 0 : side * lift), p[1], p[2] + (ax ? side * lift : 0)); this.m.scene.add(g); this.charges.push({ i, id, t: 2.4, mesh: g, l, p, side }); snd.clank(Math.max(0.1, 1 - this.near(p) / 30), this.m.panTo(p), false);
  }
  step(dt) {
    for (let k = this.charges.length - 1; k >= 0; k--) { const c = this.charges[k]; c.t -= dt; c.l.visible = (c.t * (c.t < 0.9 ? 9 : 4)) % 1 < 0.5; c.bp = (c.bp || 0) - dt; if (c.bp <= 0) { c.bp = c.t < 0.9 ? 0.14 : 0.36; snd.beep(Math.max(0.04, 0.8 - this.near(c.p) / 26), c.t < 0.9); } if (c.t <= 0) { this.charges.splice(k, 1); this.m.scene.remove(c.mesh); this.boom(c); } }
    if (!this.bp.length) return; const M = _m, b = this.bits; let n = 0; for (const q of this.bp) { q.t -= dt; if (q.t <= 0) continue; q.v[1] -= 14 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; if (q.p[1] < q.y) { q.p[1] = q.y; q.v[1] *= -0.25; q.v[0] *= 0.6; q.v[2] *= 0.6; q.w *= 0.5; } q.r += q.w * dt; const s = Math.min(1, q.t * 3); M.compose(_p.set(...q.p), _q.setFromEuler(_e.set(q.r, q.r * 0.7, q.r * 0.4)), _s.set(q.s[0] * s, q.s[1] * s, q.s[2] * s)); b.setMatrixAt(n++, M); }
    b.count = n; b.visible = n > 0; b.instanceMatrix.needsUpdate = true; if (!n) this.bp.length = 0;
  }
  boom(c) {
    const m = this.m, q = this.P[c.i], by = m.actors.find(a => a.id === c.id); m.fx.sphere(c.p, 2.6, 0xffb060, 0.28, 0.7); m.fx.spark(c.p, 46, [1, 0.72, 0.35], 11, 0.5); snd.boom(Math.max(0.12, 1 - this.near(c.p) / 45), m.panTo(c.p)); m.map?.flash?.(c.p[0], c.p[1], c.p[2], 26); this.onBoom?.(this.near(c.p)); if (m.isAuthority && this.solid(c.i)) this.tell(c.i, 'b');
    for (const a of m.actors) if (m.owns(a) && !a.dead && by && m.isEnemy(by, a)) { const d = dist([a.mover.p[0], a.mover.p[1] + 1, a.mover.p[2]], q.c); if (d < 4.2) m.damage(a, Math.round(115 * (1 - d / 6)), by, false, 'charge'); }
  }
  mess(p) {      // bits of board and dust
    const soft = p.k === 'soft', ax = p.a === 'x', L = ax ? p.b[3] - p.b[0] : p.b[5] - p.b[2], H = p.b[4] - p.b[1], q = this.m.me?.mover.p || p.c, col = new THREE.Color(), ln = this.m.map ? 0.55 : 0.5;
    for (let i = 0; i < (soft ? 46 : 22); i++) { const u = Math.random(), v = Math.random(), c = [ax ? p.b[0] + u * L : p.c[0], p.b[1] + v * H, ax ? p.c[2] : p.b[2] + u * L], sd = Math.random() < 0.5 ? -1 : 1, k = 1 + Math.random() * 3.2; if (this.bp.length >= 70) this.bp.shift(); const s = soft ? [0.05 + Math.random() * 0.22, 0.02, 0.05 + Math.random() * 0.2] : [0.1 + Math.random() * 0.45, 0.03, 0.05 + Math.random() * 0.07]; this.bp.push({ p: c, v: [ax ? (Math.random() - 0.5) * 2 : sd * k, Math.random() * 3, ax ? sd * k : (Math.random() - 0.5) * 2], y: p.b[1] + 0.02, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, s, t: 1.2 + Math.random() * 0.7 }); }
    this.bp.forEach((_, i) => { const l = ln * (0.7 + Math.random() * 0.5); this.bits.setColorAt(i, soft ? col.setRGB(0.62 * l, 0.59 * l, 0.52 * l) : col.setRGB(0.42 * l, 0.27 * l, 0.14 * l)); }); if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
    for (let i = 0; i < (soft ? 12 : 5); i++) this.m.fx.puff([ax ? p.b[0] + Math.random() * L : p.c[0], p.b[1] + Math.random() * H, ax ? p.c[2] : p.b[2] + Math.random() * L], ax ? [0, 0, Math.random() < 0.5 ? 1 : -1] : [Math.random() < 0.5 ? 1 : -1, 0, 0], 0.9 + Math.random() * 0.8, soft ? 0x8d8778 : 0x6b5236);
  }
  // ---- network
  msg(x) { const m = this.m; if (x.k === 'hit') { if (m.isAuthority) this.hit(x.i, x.d); } else if (x.k === 's') this.put(x.i, x.s); else if (x.k === 'chg') this.stick(x.i, x.id, x.p, x.d); else if (x.k === 'ask' && m.isAuthority && this.P[x.i] && (x.s === 'c' ? this.P[x.i].s === 'a' : !this.solid(x.i))) this.tell(x.i, x.s); }
  ask(i, s) { if (this.m.isAuthority) this.tell(i, s); else this.m.net?.send({ t: 'wall', k: 'ask', i, s, hostOnly: true }); }
  pack() { return this.P.map(p => p.s).join(''); }
  unpack(s) { [...s].forEach((c, i) => { if (this.P[i] && this.P[i].s !== c) this.put(i, c, true); }); }
  dispose() { for (const c of this.charges) this.m.scene.remove(c.mesh); this.m.scene.remove(this.bits); this.reset(true); }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
