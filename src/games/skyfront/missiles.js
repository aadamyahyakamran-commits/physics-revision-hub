// Heat-seeking missiles: drop off the rail, light the motor, then proportional navigation onto the
// target with a thick smoke trail. Flares pull them off. Proximity fuse, big airburst.
import * as THREE from 'three';
import { MSL } from './data.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, -1);

function missileMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 10), new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.4, metalness: 0.2 }));
  body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 10), new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.3 }));
  nose.rotation.x = -Math.PI / 2; nose.position.z = -1.65; g.add(nose);
  const finG = new THREE.BoxGeometry(0.5, 0.02, 0.3), finM = new THREE.MeshStandardMaterial({ color: 0x9a9a94, roughness: 0.6 });
  for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(finG, finM); f.rotation.z = k * Math.PI / 2; f.position.z = 1.25; g.add(f); const c = f.clone(); c.scale.set(0.6, 1, 0.8); c.position.z = -0.9; g.add(c); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.6, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.7), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  flame.rotation.x = -Math.PI / 2; flame.position.z = 2.25; flame.name = 'flame'; g.add(flame);
  return g;
}

export class Missiles {
  constructor(scene, fx, world, crash) {
    this.scene = scene; this.fx = fx; this.world = world; this.crash = crash;
    this.list = []; this.flares = []; this.onHit = null; this.onBoom = null;
    this.proto = missileMesh();
  }
  fire(owner, target, real = true) {
    const fl = owner.fl;
    const mesh = this.proto.clone(); this.scene.add(mesh);
    // launch from whichever pylon still has a missile on it
    const rail = owner.vis.missiles.find(m => m.visible);
    if (rail) { rail.getWorldPosition(mesh.position); rail.visible = false; } else mesh.position.copy(fl.pos).addScaledVector(fl.up(_a), -1.5);
    mesh.quaternion.copy(fl.q);
    const m = { mesh, flame: mesh.getObjectByName('flame'), pos: mesh.position, vel: fl.vel.clone().addScaledVector(fl.up(_a), -6), owner, target, t: 0, trail: 0, real, decoy: null, rail };
    this.list.push(m);
    return m;
  }
  flare(pl) {
    const fl = pl.fl;
    for (let k = 0; k < 8; k++) {
      const v = fl.vel.clone().multiplyScalar(0.55).add(_a.set((Math.random() - 0.5) * 50, -10 - Math.random() * 25, (Math.random() - 0.5) * 50).applyQuaternion(fl.q));
      this.flares.push({ p: fl.pos.clone(), v, t: 0, life: 3.2, owner: pl, e: 0 });
    }
    // anything chasing this jet right now has a good chance of going for a flare instead
    for (const m of this.list) if (m.target === pl && !m.decoy && Math.random() < 0.8) m.decoy = this.flares[this.flares.length - 1 - Math.floor(Math.random() * 8)];
  }
  incoming(pl) { let best = null, bd = 1e9; for (const m of this.list) if (m.target === pl && !m.decoy) { const d = m.pos.distanceTo(pl.fl.pos); if (d < bd) { bd = d; best = m; } } return best ? { m: best, d: bd } : null; }

  update(dt) {
    const fx = this.fx;
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]; f.t += dt; f.v.y -= 9.81 * dt * 0.6; f.v.multiplyScalar(1 - dt * 0.9); f.p.addScaledVector(f.v, dt);
      f.e -= dt; if (f.e <= 0) { f.e = 0.03; fx.emit(f.p, null, { size: 2.6, life: 0.35, grow: 2, r: 3, g: 2.6, b: 2, a: 1, fire: true }); fx.emit(f.p, null, { size: 3, life: 2.4, grow: 6, r: 0.75, g: 0.75, b: 0.76, a: 0.35 }); }
      if (f.t > f.life) this.flares.splice(i, 1);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]; m.t += dt;
      const motor = m.t > 0.25;
      // guidance (after the drop): proportional navigation, turn-rate limited
      const tgt = m.decoy ? (this.flares.includes(m.decoy) ? m.decoy.p : null) : (m.target && !m.target.dead ? m.target.fl.pos : null);
      const tv = m.decoy ? m.decoy.v : m.target?.fl.vel;
      const sp = m.vel.length();
      if (motor) {
        const want = MSL.speed + (m.owner?.fl.speed || 200) * 0.4;
        const nsp = Math.min(want, sp + (m.t < MSL.boostT + 0.25 ? 520 : 60) * dt);
        m.vel.multiplyScalar(nsp / sp);
        if (tgt && m.t > 0.35) {
          const r = _a.copy(tgt).sub(m.pos), dist = r.length();
          const tGo = dist / Math.max(100, nsp);
          const aim = _b.copy(tgt).addScaledVector(tv, tGo * 0.9).sub(m.pos).normalize();
          const cur = _c.copy(m.vel).normalize();
          const ang = cur.angleTo(aim), maxT = MSL.turn * dt;
          if (ang > 1e-4) { _q.setFromUnitVectors(cur, aim); if (ang > maxT) _q.slerp(new THREE.Quaternion(), 1 - maxT / ang); m.vel.applyQuaternion(_q); }
          if (dist < MSL.prox) { this.explode(m, i); continue; }
        }
      } else m.vel.y -= 9.81 * dt;
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.quaternion.setFromUnitVectors(Z, _a.copy(m.vel).normalize());
      const fl = m.flame; fl.visible = motor; if (motor) fl.scale.set(1, 1, 0.8 + Math.random() * 0.5);
      // trail: dense white smoke with a hot core near the motor
      m.trail -= dt;
      if (motor && m.trail <= 0) {
        m.trail = 0.012; const mp = _a.copy(m.vel).multiplyScalar(0.05);
        const back = _b.copy(m.vel).normalize().multiplyScalar(-2.4).add(m.pos);
        for (let i = 0; i < 4; i++) fx.emit(_c.copy(back).addScaledVector(m.vel, -dt * i / 4), mp, { size: 1.6 + Math.random() * 0.8, life: 3 + Math.random() * 1.2, grow: 3.4, r: 0.92, g: 0.92, b: 0.93, a: 0.42 });
        fx.emit(back, null, { size: 1.6, life: 0.12, grow: 4, r: 3, g: 1.8, b: 0.6, a: 1, fire: true });
      }
      const h = this.world.height(m.pos.x, m.pos.z);
      if (m.t > MSL.life || m.pos.y < Math.max(0, h)) { this.explode(m, i, m.pos.y < Math.max(0, h)); continue; }
    }
  }
  explode(m, i, ground = false) {
    this.list.splice(i, 1); this.scene.remove(m.mesh);
    this.fx.explosion(m.pos, ground ? 0.9 : 1.2, null);
    this.onBoom?.(m.pos);
    if (m.real && m.target && !m.decoy && !m.target.dead) {
      const d = m.pos.distanceTo(m.target.fl.pos);
      if (m.owner?.mod?.boom) this.onSplash?.(m);
      if (d < MSL.prox * 2.2) this.onHit?.(m.owner, m.target, MSL.dmg * (d < MSL.prox ? 1 : 0.5), m.pos.clone());
    }
  }
  clear() { for (const m of this.list) this.scene.remove(m.mesh); this.list.length = 0; this.flares.length = 0; }
}
