// Guns: every round is a real projectile (travel time, inherits the jet's speed) drawn as a bright
// glowing tracer. Muzzle flashes at each gun port, sparks + flashes + smoke where rounds land.
import * as THREE from 'three';
import { GUN_RANGE } from './data.js';

const MAX = 2400, CONV = 550;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

// soft star used for muzzle flashes
const flashTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.18, 'rgba(255,220,120,0.95)'); r.addColorStop(0.45, 'rgba(255,140,40,0.35)'); r.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,230,160,0.9)'; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; g.lineWidth = 6 - (i % 2) * 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// solve where to point so a round fired now meets a target moving at constant velocity
export function solveLead(from, ownVel, muzzleV, tPos, tVel, out = { point: new THREE.Vector3(), t: 0, ok: false }) {
  const rx = tPos.x - from.x, ry = tPos.y - from.y, rz = tPos.z - from.z;
  const wx = tVel.x - ownVel.x, wy = tVel.y - ownVel.y, wz = tVel.z - ownVel.z;
  const a = wx * wx + wy * wy + wz * wz - muzzleV * muzzleV, b = 2 * (rx * wx + ry * wy + rz * wz), c = rx * rx + ry * ry + rz * rz;
  let t;
  if (Math.abs(a) < 1e-6) t = -c / b; else { const disc = b * b - 4 * a * c; if (disc < 0) { out.ok = false; return out; } const s = Math.sqrt(disc); const t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a); t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2); }
  if (!(t > 0)) { out.ok = false; return out; }
  // where the nose has to point: target's future position relative to the shooter's own motion
  out.point.set(from.x + rx + wx * t, from.y + ry + wy * t, from.z + rz + wz * t);
  out.t = t; out.ok = true; return out;
}

export class Guns {
  constructor(scene, fx, world) {
    this.scene = scene; this.fx = fx; this.world = world;
    this.p = new Float32Array(MAX * 3); this.v = new Float32Array(MAX * 3); this.life = new Float32Array(MAX); this.dist = new Float32Array(MAX);
    this.dmg = new Float32Array(MAX); this.own = new Array(MAX).fill(null); this.col = new Uint8Array(MAX); this.real = new Uint8Array(MAX);
    this.n = 0; this.onHit = null;
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true); geo.rotateX(Math.PI / 2);   // along Z, length 1
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 1.6), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.55, 0.12), toneMapped: false, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.core = new THREE.InstancedMesh(geo, core, MAX); this.glow = new THREE.InstancedMesh(geo, glow, MAX);
    for (const m of [this.core, this.glow]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 8; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.glow.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.tint = [new THREE.Color(1.6, 0.55, 0.12), new THREE.Color(1.7, 0.25, 0.12), new THREE.Color(1.6, 0.55, 0.12)];   // 2 = your own tracers
    // one light for the local player's muzzle flash (cheap, but it lights the nose up when firing)
    this.light = new THREE.PointLight(0xffc070, 0, 40, 2); scene.add(this.light);
    this.flashMat = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, color: new THREE.Color(2.2, 1.8, 1.3), fog: false });
  }

  // muzzle-flash sprites + a little forward cone at each gun port
  attach(pl) {
    pl.muzzles = pl.ac.guns.map(g => {
      const s = new THREE.Sprite(this.flashMat); s.position.set(g.x, g.y, g.z - 0.6); s.visible = false; s.renderOrder = 9;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 8, 1, true), new THREE.MeshBasicMaterial({ map: flashTex, color: new THREE.Color(2.4, 1.7, 0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      cone.rotation.x = -Math.PI / 2; cone.position.set(g.x, g.y, g.z - 1.6); cone.visible = false;
      pl.vis.root.add(s, cone);
      return { g, s, cone, t: 0 };
    });
    pl.gunT = 0; pl.heat = 0; pl.overheat = 0; pl.gunIdx = 0;
  }

  // fire for dt seconds: spawns rounds at the gun's rate, alternating ports. Returns rounds fired.
  trigger(pl, dt, { real = true, assist = null, assistK = 0.85, colour = 0 } = {}) {
    const gun = pl.ac.gun, M = pl.mod || {};
    if (pl.overheat > 0) return 0;
    pl.gunT += dt; const iv = 1 / (gun.rate * (M.rate || 1)); let n = 0;
    const fl = pl.fl, root = pl.vis.root;
    while (pl.gunT >= iv) {
      pl.gunT -= iv; n++;
      const mz = pl.muzzles[pl.gunIdx++ % pl.muzzles.length];
      root.updateMatrixWorld();
      const from = _a.set(mz.g.x, mz.g.y, mz.g.z - 1.2).applyMatrix4(root.matrixWorld);
      // converge on a point ahead of the nose so every port hits the same spot
      const dir = _b.set(0, 0, -CONV).applyMatrix4(root.matrixWorld).sub(from).normalize();
      if (assist) dir.lerp(_c.copy(assist).sub(from).normalize(), assistK).normalize();
      dir.x += (Math.random() - 0.5) * 0.004; dir.y += (Math.random() - 0.5) * 0.004; dir.z += (Math.random() - 0.5) * 0.004; dir.normalize();
      if (this.n >= MAX) return n; const i = this.n++;
      // start a few metres down the barrel's line so the tracer leaves from the gun, not inside it
      this.p[i * 3] = from.x; this.p[i * 3 + 1] = from.y; this.p[i * 3 + 2] = from.z;
      this.v[i * 3] = dir.x * gun.vel + fl.vel.x; this.v[i * 3 + 1] = dir.y * gun.vel + fl.vel.y; this.v[i * 3 + 2] = dir.z * gun.vel + fl.vel.z;
      this.life[i] = GUN_RANGE / gun.vel + 0.3; this.dist[i] = 0; this.dmg[i] = gun.dmg * (M.dmg || 1); this.own[i] = pl; this.col[i] = colour; this.real[i] = real ? 1 : 0;
      mz.t = 0.045;
      pl.heat = Math.min(1, pl.heat + gun.heat * (M.heat ?? 1));
    }
    if (pl.heat >= 1) { pl.overheat = 2.2; }
    return n;
  }

  update(dt, planes, camera, me) {
    const { p, v, life } = this;
    for (let i = this.n - 1; i >= 0; i--) {
      if (life[i] <= 0) { this.kill(i); continue; }
      life[i] -= dt;
      const x0 = p[i * 3], y0 = p[i * 3 + 1], z0 = p[i * 3 + 2];
      const x1 = x0 + v[i * 3] * dt, y1 = y0 + v[i * 3 + 1] * dt, z1 = z0 + v[i * 3 + 2] * dt;
      v[i * 3 + 1] -= 9.81 * dt * 0.5;
      // hit test: segment vs each plane's sphere
      if (this.real[i]) {
        const own = this.own[i];
        for (const pl of planes) {
          if (pl === own || pl.dead || !pl.vis.root.visible || (own && own.team === pl.team && pl.team)) continue;
          const c = pl.fl.pos, r = pl.ac.radius * (own?.big ? 1.25 : 0.8);
          const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0, fx = x0 - c.x, fy = y0 - c.y, fz = z0 - c.z;
          const L2 = ex * ex + ey * ey + ez * ez; let t = -(fx * ex + fy * ey + fz * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = fx + ex * t, dy = fy + ey * t, dz = fz + ez * t;
          if (dx * dx + dy * dy + dz * dz < r * r) {
            const hp = _d.set(x0 + ex * t, y0 + ey * t, z0 + ez * t);
            this.impact(hp, pl.fl.vel, pl === me);
            this.onHit?.(own, pl, this.dmg[i], hp);
            life[i] = 0; break;
          }
        }
        if (life[i] <= 0) { this.kill(i); continue; }
      }
      // ground / sea
      const h = this.world.height(x1, z1);
      if (y1 < Math.max(0, h)) {
        if (h < 0) this.fx.emit(_d.set(x1, 0.5, z1), _c.set(0, 12 + Math.random() * 10, 0), { size: 2 + Math.random() * 2, life: 0.9, grow: 3, r: 0.92, g: 0.96, b: 1, a: 0.8, kind: 3 });
        else { this.fx.emit(_d.set(x1, h + 0.5, z1), _c.set(0, 4, 0), { size: 3, life: 1.2, grow: 5, r: 0.42, g: 0.37, b: 0.3, a: 0.6 }); if (Math.random() < 0.4) this.fx.sparks(_d, 3, 12); }
        this.kill(i); continue;
      }
      p[i * 3] = x1; p[i * 3 + 1] = y1; p[i * 3 + 2] = z1;
      this.dist[i] += Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    }
    // muzzle flashes + heat
    let lit = 0;
    for (const pl of planes) {
      if (!pl.muzzles) continue;
      pl.heat = Math.max(0, pl.heat - dt * (pl.overheat > 0 ? 0.45 : 0.32)); if (pl.overheat > 0) { pl.overheat -= dt; if (pl.overheat <= 0) pl.heat = 0.35; }
      for (const mz of pl.muzzles) {
        mz.t -= dt; const on = mz.t > 0 && !pl.dead;
        mz.s.visible = mz.cone.visible = on;
        if (on) {
          const s = 2.4 + Math.random() * 2.2; mz.s.scale.set(s, s, 1); mz.s.material.rotation = Math.random() * 6.28;
          mz.cone.scale.set(0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.8, 0.8 + Math.random() * 0.6); mz.cone.rotation.y = Math.random() * 6.28;
          if (pl === me) { lit = 1; mz.s.getWorldPosition(this.light.position); }
        }
      }
    }
    this.light.intensity = lit ? 60 + Math.random() * 60 : 0;
  }

  // one round from anywhere on the jet straight at a point (the turret upgrade)
  shot(pl, from, at, dmg, colour) {
    if (this.n >= MAX) return; const i = this.n++, vel = 1100, d = _b.copy(at).sub(from).normalize(); this.p[i * 3] = from.x; this.p[i * 3 + 1] = from.y; this.p[i * 3 + 2] = from.z; this.v[i * 3] = d.x * vel; this.v[i * 3 + 1] = d.y * vel; this.v[i * 3 + 2] = d.z * vel;
    this.life[i] = 1.2; this.dist[i] = 0; this.dmg[i] = dmg; this.own[i] = pl; this.col[i] = colour; this.real[i] = 1;
  }
  // rounds live in the first n slots; a dead one is replaced by the last
  kill(i) { const j = --this.n; if (i !== j) { for (let q = 0; q < 3; q++) { this.p[i * 3 + q] = this.p[j * 3 + q]; this.v[i * 3 + q] = this.v[j * 3 + q]; } this.life[i] = this.life[j]; this.dist[i] = this.dist[j]; this.dmg[i] = this.dmg[j]; this.own[i] = this.own[j]; this.col[i] = this.col[j]; this.real[i] = this.real[j]; } this.own[j] = null; }
  // once per drawn frame
  draw(camera) {
    const { p, v } = this, camPos = camera.position; let k = 0;
    for (let i = 0; i < this.n; i++) {
      const x1 = p[i * 3], y1 = p[i * 3 + 1], z1 = p[i * 3 + 2];
      // draw: a streak behind the round, thicker with distance so it stays visible far away
      const sp = Math.sqrt(v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2);
      const dCam = Math.hypot(x1 - camPos.x, y1 - camPos.y, z1 - camPos.z);
      if (dCam < 3) continue;
      // short bright dashes (not a solid beam), never longer than the distance flown so far
      const len = Math.min(sp * 0.011, 13, this.dist[i] * 0.8);
      if (len < 0.5) continue;
      const w = 0.07 + dCam * 0.0026, gk = 1.2 + 2.6 * Math.min(1, dCam / 70);
      _q.setFromUnitVectors(Z, _s.set(v[i * 3] / sp, v[i * 3 + 1] / sp, v[i * 3 + 2] / sp));
      _c.set(x1 - _s.x * len * 0.5, y1 - _s.y * len * 0.5, z1 - _s.z * len * 0.5);
      _m.compose(_c, _q, _b.set(w, w, len)); this.core.setMatrixAt(k, _m);
      _m.compose(_c, _q, _b.set(w * gk, w * gk, len * 1.2)); this.glow.setMatrixAt(k, _m);
      this.glow.instanceColor.setXYZ(k, this.tint[this.col[i]].r, this.tint[this.col[i]].g, this.tint[this.col[i]].b);
      k++;
    }
    this.core.count = this.glow.count = k; this.core.visible = this.glow.visible = k > 0; if (!k) return;
    this.core.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true; this.glow.instanceColor.needsUpdate = true;
  }

  impact(p, vel, onMe) {
    const fx = this.fx;
    fx.sparks(p, 9, 38, _c.copy(vel).multiplyScalar(0.9));
    fx.emit(p, _c.copy(vel).multiplyScalar(0.9), { size: 4 + Math.random() * 3, life: 0.12, grow: 30, r: 3, g: 2.4, b: 1.4, a: 1, fire: true });
    fx.emit(p, _c.copy(vel).multiplyScalar(0.7), { size: 3, life: 1.4, grow: 5, r: 0.25, g: 0.24, b: 0.23, a: 0.45 });
  }
}
