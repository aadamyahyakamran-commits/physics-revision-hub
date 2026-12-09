// Guns (ballistic tracers), IR missiles (proportional navigation, flares can spoof them),
// flares, and free-fall bombs. Plus the maths for the lead indicator and the bomb impact marker.
import * as THREE from 'three';
import { G } from './data.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _z = new THREE.Vector3(0, 0, 1);

// Where to point the guns so the bullets meet a target flying at constant velocity.
// Bullets keep the shooter's velocity and drop with gravity. Returns { dir, t, point } or null.
export function solveLead(shooterPos, shooterVel, muzzle, tPos, tVel, out = { dir: new THREE.Vector3(), point: new THREE.Vector3(), t: 0 }) {
  let t = shooterPos.distanceTo(tPos) / muzzle;
  for (let i = 0; i < 8; i++) {
    // relative motion: where the target will be minus where the shooter's own velocity carries the bullet, plus gravity drop compensation
    _a.copy(tPos).addScaledVector(tVel, t).addScaledVector(shooterVel, -t).sub(shooterPos);
    _a.y += 0.5 * G * t * t;
    const nt = _a.length() / muzzle;
    if (Math.abs(nt - t) < 1e-4) { t = nt; break; }
    t = nt;
  }
  if (!(t > 0) || t > 4) return null;
  out.t = t; out.dir.copy(_a).normalize();
  out.point.copy(tPos).addScaledVector(tVel, t);
  return out;
}

// Ballistic bomb fall until it reaches the ground (heightFn). Returns the impact point.
export function predictImpact(p, v, heightFn, out = new THREE.Vector3()) {
  const pp = _b.copy(p), vv = _c.copy(v);
  const dt = 0.1;
  for (let i = 0; i < 900; i++) {
    vv.y -= G * dt; vv.multiplyScalar(1 - 0.01 * dt);
    pp.addScaledVector(vv, dt);
    if (pp.y <= Math.max(0, heightFn(pp.x, pp.z))) break;
  }
  return out.copy(pp);
}

export class Weapons {
  constructor(scene, fx, heightFn) {
    this.scene = scene; this.fx = fx; this.height = heightFn;
    this.bullets = []; this.missiles = []; this.bombs = []; this.flares = [];
    this.MAXB = 900;
    const tg = new THREE.BoxGeometry(0.22, 0.22, 1); tg.translate(0, 0, -0.5);
    this.tracers = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.7), toneMapped: false }), this.MAXB);
    this.tracers.frustumCulled = false; this.tracers.count = 0; scene.add(this.tracers);
    // missile + bomb meshes
    this.mslGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.9, 8); this.mslGeo.rotateX(Math.PI / 2);
    this.mslMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.4, metalness: 0.2 });
    this.bombGeo = new THREE.CapsuleGeometry(0.22, 2.6, 4, 10); this.bombGeo.rotateX(Math.PI / 2);
    this.bombMat = new THREE.MeshStandardMaterial({ color: 0x5b6046, roughness: 0.7 });
    this.flash = new THREE.PointLight(0xffb060, 0, 400, 1.6); scene.add(this.flash);
    this.onHitPlane = null;   // (bullet/missile/bomb, plane, dmg, kind)
    this.onHitBase = null;    // (owner, base, dmg)
  }

  fireGun(pl, real, assist) {
    const fl = pl.fl, gun = pl.ac.gun;
    const f = fl.fwd(_a);
    const dir = f.clone();
    if (assist) dir.lerp(assist, 0.85).normalize();   // Easy controls: rounds bend onto the lead point
    dir.x += (Math.random() - 0.5) * gun.spread * 2; dir.y += (Math.random() - 0.5) * gun.spread * 2; dir.z += (Math.random() - 0.5) * gun.spread * 2; dir.normalize();
    const muzzle = fl.pos.clone().addScaledVector(f, pl.ac.len * 0.45);
    if (this.bullets.length >= this.MAXB) this.bullets.shift();
    this.bullets.push({ p: muzzle, prev: muzzle.clone(), v: fl.vel.clone().addScaledVector(dir, gun.muzzle), life: 3.2, owner: pl, team: pl.team, dmg: gun.dmg, real });
  }
  fireAA(pos, dir, team, real, owner) {
    if (this.bullets.length >= this.MAXB) this.bullets.shift();
    this.bullets.push({ p: pos.clone(), prev: pos.clone(), v: dir.clone().multiplyScalar(900), life: 4, owner, team, dmg: 3.5, real, aa: true });
  }

  fireMissile(pl, target, real, id) {
    const fl = pl.fl, spec = pl.ac.missiles;
    const f = fl.fwd(new THREE.Vector3());
    const p = fl.pos.clone().addScaledVector(fl.up(_a), -1.2);
    const mesh = new THREE.Mesh(this.mslGeo, this.mslMat); mesh.position.copy(p); this.scene.add(mesh);
    const m = { id, p, v: fl.vel.clone().addScaledVector(f, 25), owner: pl, team: pl.team, target, t: 0, spec, real, mesh, alive: true, trailT: 0, spoofed: false };
    this.missiles.push(m);
    return m;
  }

  dropBomb(pl, real) {
    const fl = pl.fl;
    const p = fl.pos.clone().addScaledVector(fl.up(_a), -2.5);
    const mesh = new THREE.Mesh(this.bombGeo, this.bombMat); mesh.position.copy(p); this.scene.add(mesh);
    this.bombs.push({ p, v: fl.vel.clone().addScaledVector(fl.up(_a), -3), owner: pl, team: pl.team, real, mesh, spec: pl.ac.bomb });
  }

  dropFlares(pl) {
    const fl = pl.fl;
    for (let k = 0; k < 2; k++) {
      const v = fl.vel.clone().multiplyScalar(0.55).add(new THREE.Vector3((Math.random() - 0.5) * 40, -15 - Math.random() * 20, (Math.random() - 0.5) * 40)).addScaledVector(fl.right(_a), (k ? 1 : -1) * 25);
      this.flares.push({ p: fl.pos.clone(), v, life: 4.5, owner: pl });
    }
    // every missile chasing this plane gets a chance to bite on the flare
    for (const m of this.missiles) if (m.alive && m.target === pl && !m.spoofed) {
      const chance = 0.26 * (pl.ac.stealth ? 1.6 : 1) * (m.spec.seeker > 18 ? 0.8 : 1) * (m.flaresSeen = (m.flaresSeen || 0) + 1) ** -0.5;
      if (Math.random() < chance) { m.spoofed = true; m.target = { decoy: this.flares[this.flares.length - 1] }; }
    }
  }

  update(dt, planes, bases) {
    const fx = this.fx;
    // ---- bullets
    let n = 0;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prev.copy(b.p);
      b.v.y -= G * dt;
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      let dead = b.life <= 0;
      if (!dead && b.p.y < Math.max(0, this.height(b.p.x, b.p.z))) {
        dead = true;
        if (Math.random() < 0.3) fx.emit(b.p, new THREE.Vector3(0, 6, 0), { size: 3, life: 1.2, grow: 5, r: b.p.y < 1 ? 0.85 : 0.5, g: b.p.y < 1 ? 0.9 : 0.45, b: b.p.y < 1 ? 0.95 : 0.38, a: 0.6 });
      }
      if (!dead) {
        // swept sphere test against every plane
        const seg = _a.copy(b.p).sub(b.prev), L2 = seg.lengthSq();
        for (const pl of planes) {
          if (pl.dead || pl === b.owner || pl.team === b.team) continue;
          const r = pl.ac.radius * 0.72;
          const w = _b.copy(pl.fl.pos).sub(b.prev);
          const tt = Math.max(0, Math.min(1, w.dot(seg) / (L2 || 1)));
          const d2 = w.sub(_c.copy(seg).multiplyScalar(tt)).lengthSq();
          if (d2 < r * r) {
            dead = true;
            fx.emit(b.p, pl.fl.vel.clone().multiplyScalar(0.8), { size: 2.5, life: 0.25, grow: 6, r: 3, g: 2.2, b: 1, a: 1, fire: true });
            if (b.real) this.onHitPlane?.(b.owner, pl, b.dmg, b.aa ? 'aa' : 'gun');
            break;
          }
        }
      }
      if (dead) { this.bullets.splice(i, 1); continue; }
      if (n < this.MAXB) {
        const len = Math.min(16, b.v.length() * 0.016);
        _q.setFromUnitVectors(_z, _c.copy(b.v).normalize().negate());
        _m.compose(b.p, _q, _s.set(1, 1, len)); this.tracers.setMatrixAt(n++, _m);
      }
    }
    this.tracers.count = n; this.tracers.instanceMatrix.needsUpdate = true;

    // ---- flares
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.v.y -= G * 0.6 * dt; f.v.multiplyScalar(1 - dt * 0.8); f.p.addScaledVector(f.v, dt); f.life -= dt;
      fx.emit(f.p, null, { size: 5, life: 0.25, grow: 2, r: 3, g: 2.4, b: 1.4, a: 0.9, fire: true });
      if (Math.random() < 0.5) fx.emit(f.p, null, { size: 4, life: 2.4, grow: 5, r: 0.85, g: 0.85, b: 0.85, a: 0.35 });
      if (f.life <= 0) this.flares.splice(i, 1);
    }

    // ---- missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.t += dt;
      const spec = m.spec;
      const sp = m.v.length();
      // motor burns ~2.6 s, then it coasts and slowly loses speed
      const thrust = m.t < 2.6 ? 260 : 0;
      const fwd = _a.copy(m.v).normalize();
      m.v.addScaledVector(fwd, (thrust - sp * sp * 0.00011) * dt);
      // guidance: proportional navigation towards the target (or the flare it bit on)
      let tp = null, tv = null;
      if (m.target?.decoy) { const f = m.target.decoy; if (f.life > 0) { tp = f.p; tv = f.v; } }
      else if (m.target && !m.target.dead) { tp = m.target.fl.pos; tv = m.target.fl.vel; }
      if (tp && m.t > 0.25) {
        const r = _b.copy(tp).sub(m.p), dist = r.length();
        const vr = _c.copy(tv).sub(m.v);
        // seeker gimbal limit: lose the target if it's too far off the nose
        if (r.dot(fwd) / dist < Math.cos(Math.PI / 180 * 60)) { m.target = null; }
        else {
          const omega = new THREE.Vector3().crossVectors(r, vr).divideScalar(dist * dist);
          const acc = new THREE.Vector3().crossVectors(omega, fwd).multiplyScalar(4 * Math.max(200, sp));   // PN: a = N · Ω × V
          // gravity compensation + G limit
          acc.y += G;
          const maxA = spec.turnG * G * Math.min(1, sp / 500);
          if (acc.length() > maxA) acc.setLength(maxA);
          m.v.addScaledVector(acc, dt);
          // proximity fuse
          if (dist < 14 && !m.target?.decoy) { this.detonate(m, i, planes); continue; }
          if (m.target?.decoy && dist < 6) { this.detonate(m, i, planes); continue; }
        }
      }
      m.v.y -= G * dt * 0.3;
      m.p.addScaledVector(m.v, dt);
      m.mesh.position.copy(m.p); m.mesh.quaternion.setFromUnitVectors(_z, _a.copy(m.v).normalize().negate());
      m.trailT += dt;
      while (m.trailT > 0.012) {
        m.trailT -= 0.012;
        if (m.t < 2.6) fx.emit(m.p, null, { size: 2.4, life: 0.12, grow: 2, r: 3, g: 2, b: 1.2, a: 1, fire: true });
        fx.emit(m.p, null, { size: 2.2, life: m.t < 2.6 ? 3.5 : 1.2, grow: 4.5, r: 0.92, g: 0.92, b: 0.94, a: 0.5 });
      }
      if (m.t > 14 || m.p.y < Math.max(0, this.height(m.p.x, m.p.z))) { this.detonate(m, i, planes); continue; }
    }

    // ---- bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.v.y -= G * dt; b.v.multiplyScalar(1 - 0.01 * dt); b.p.addScaledVector(b.v, dt);
      b.mesh.position.copy(b.p); b.mesh.quaternion.setFromUnitVectors(_z, _a.copy(b.v).normalize().negate());
      const gh = Math.max(0, this.height(b.p.x, b.p.z));
      if (b.p.y <= gh) {
        b.p.y = gh;
        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
        fx.explosion(b.p, 3.2);
        for (let k = 0; k < 40; k++) fx.emit(b.p, new THREE.Vector3((Math.random() - 0.5) * 60, 40 + Math.random() * 80, (Math.random() - 0.5) * 60), { size: 14, life: 5, grow: 10, r: gh < 1 ? 0.9 : 0.45, g: gh < 1 ? 0.95 : 0.38, b: gh < 1 ? 1 : 0.3, a: 0.6 });
        this.flash.position.copy(b.p).y += 30; this.flash.intensity = 60000;
        this.onBomb?.(b);
        if (b.real) for (const base of bases) {
          if (base.dead || base.team === b.team) continue;
          const d = Math.hypot(base.x - b.p.x, base.z - b.p.z);
          if (d < 380) this.onHitBase?.(b.owner, base, b.spec.dmg * (d < b.spec.radius ? 1 : Math.max(0.1, 1 - (d - b.spec.radius) / 310)));
        }
      }
    }
    if (this.flash.intensity > 0) this.flash.intensity *= Math.exp(-dt * 6);
  }

  detonate(m, i, planes) {
    this.scene.remove(m.mesh);
    this.missiles.splice(i, 1);
    this.fx.explosion(m.p, 0.9, m.v.clone().multiplyScalar(0.05));
    this.flash.position.copy(m.p); this.flash.intensity = 20000;
    if (!m.real) return;
    for (const pl of planes) {
      if (pl.dead || pl.team === m.team) continue;
      const d = pl.fl.pos.distanceTo(m.p);
      if (d < 26) this.onHitPlane?.(m.owner, pl, 85 * (1 - d / 34), 'missile');
    }
  }
  clear() {
    for (const m of this.missiles) this.scene.remove(m.mesh);
    for (const b of this.bombs) this.scene.remove(b.mesh);
    this.bullets.length = this.missiles.length = this.bombs.length = this.flares.length = 0;
  }
}
