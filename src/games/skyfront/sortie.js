// One flight, from take-off to getting shot down: kills, salvage and rings fill a level bar, every level
// is an upgrade picked in the air, and going down costs you half of them. Nothing here is synced: upgrades
// only change your own jet, and other browsers just see the hits and the hull.
import * as THREE from 'three';
export const UPS = [
  { id: 'gun', name: 'Heavy rounds', desc: 'Guns hit 25% harder', icon: 'gun', max: 5, w: 3, color: '#ffb14a' },
  { id: 'rate', name: 'Fast feed', desc: 'Guns fire 20% faster and run cooler', icon: 'bolt', max: 4, w: 3, color: '#ffe14d' },
  { id: 'msl', name: 'Extra rail', desc: 'One more missile, and they reload quicker', icon: 'rocket', max: 4, w: 2, color: '#ff7a5a' },
  { id: 'twin', name: 'Twin launch', desc: 'Every missile brings a second one', icon: 'split', max: 1, w: 1.2, color: '#ff7a5a', need: h => h.msl },
  { id: 'boom', name: 'Big warheads', desc: 'Missiles also hurt jets near the target', icon: 'flame', max: 2, w: 1, color: '#ff7a5a' },
  { id: 'hull', name: 'Thick skin', desc: '35 more hull, repaired now', icon: 'heart', max: 5, w: 3, color: '#7be07b' },
  { id: 'shield', name: 'Shield', desc: 'Soaks up 35 damage, then recharges', icon: 'shield', max: 3, w: 1.6, color: '#6ac8ff' },
  { id: 'vamp', name: 'Salvage crew', desc: 'Each kill repairs 25 hull', icon: 'plus', max: 3, w: 1.6, color: '#7be07b' },
  { id: 'turn', name: 'Sharp wings', desc: 'Turn 12% tighter', icon: 'wind', max: 4, w: 2, color: '#6ac8ff' },
  { id: 'eng', name: 'Bigger engine', desc: '10% faster everywhere', icon: 'flame', max: 3, w: 1.6, color: '#6ac8ff' },
  { id: 'chase', name: 'Long chase', desc: 'Chase lasts 2 seconds longer', icon: 'target', max: 3, w: 1.6, color: '#c79bff' },
  { id: 'mag', name: 'Magnet', desc: 'Pull in salvage from twice as far', icon: 'magnet', max: 2, w: 1.2, color: '#c79bff' },
  { id: 'turret', name: 'Tail turret', desc: 'A gun that shoots at anyone near you by itself', icon: 'skull', max: 3, w: 1, color: '#c79bff' },
];
export const need = l => 90 + l * 45;
const ORBS = 90, _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), HID = new THREE.Matrix4().makeScale(0, 0, 0);

export class Field {
  // salvage orbs and boost rings
  constructor(scene, fx, world) {
    this.fx = fx; this.orbs = []; const g = new THREE.OctahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.4), toneMapped: false, fog: false }), ORBS); this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh);
    // three looping courses of six rings each, low over the islands
    this.rings = []; for (let c = 0; c < 3; c++) { const a0 = c / 3 * 6.283 + 0.5, cx = Math.cos(a0) * 3300, cz = Math.sin(a0) * 3300; for (let i = 0; i < 6; i++) { const a = a0 + i / 6 * 6.283, R = 1150, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R * 0.75; this.rings.push({ p: new THREE.Vector3(x, Math.max(0, world.height(x, z)) + 300 + 130 * Math.sin(i * 1.7 + c), z), d: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a) * 0.75).normalize(), off: 0 }); } }
    this.rm = new THREE.InstancedMesh(new THREE.TorusGeometry(58, 4.6, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.5, 0.25), toneMapped: false, fog: false }), this.rings.length); this.rm.frustumCulled = false; scene.add(this.rm); this.drawRings();
  }
  show(v) { this.rm.visible = this.mesh.visible = v; }
  drawRings() { this.rings.forEach((r, i) => { if (r.off > 0) this.rm.setMatrixAt(i, HID); else this.rm.setMatrixAt(i, _m.compose(r.p, _q.setFromUnitVectors(Z, r.d), _s.set(1, 1, 1))); }); this.rm.instanceMatrix.needsUpdate = true; }
  drop(p, vel, n) { for (let i = 0; i < n && this.orbs.length < ORBS; i++) this.orbs.push({ p: p.clone(), v: vel.clone().multiplyScalar(0.25).add(_v.randomDirection().multiplyScalar(30 + Math.random() * 40)), t: 0, near: false }); }
  // returns what the player picked up this step
  step(dt, me, reach) {
    let got = 0, ring = null, ch = false; const p = me?.fl.pos, alive = me && !me.dead;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i]; o.t += dt; if (o.t > 16) { this.orbs.splice(i, 1); continue; } o.v.multiplyScalar(1 - Math.min(1, dt * 1.6));
      if (alive) { _v.copy(p).sub(o.p); const d = _v.length(); if (d < reach || o.near) { o.near = true; o.pull = (o.pull || 120) + 520 * dt; o.p.addScaledVector(_v.divideScalar(d || 1), Math.min(d, (o.pull + me.fl.speed) * dt)); if (d < 26) { got++; this.orbs.splice(i, 1); continue; } } }
      o.p.addScaledVector(o.v, dt);
    }
    for (const r of this.rings) { if (r.off > 0) { r.off -= dt; if (r.off <= 0) ch = true; } else if (alive && p.distanceToSquared(r.p) < 66 * 66) { r.off = 22; ring = r; ch = true; } }
    if (ch) this.drawRings(); return { got, ring };
  }
  draw(cam, t) { const n = this.orbs.length; for (let i = 0; i < n; i++) { const o = this.orbs[i], s = Math.max(1.4, cam.position.distanceTo(o.p) * 0.007) * (o.t > 13 ? (Math.sin(t * 20) > 0 ? 1 : 0.4) : 1); _q.setFromAxisAngle(_v.set(0, 1, 0), t * 3 + i); this.mesh.setMatrixAt(i, _m.compose(o.p, _q, _s.set(s, s * 1.4, s))); } this.mesh.count = n; if (n) this.mesh.instanceMatrix.needsUpdate = true; }
  clear() { this.orbs.length = 0; }
}
