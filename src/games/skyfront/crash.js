// Crashes: jets that get shot down shed a wing and tail surfaces in mid-air, the wreck spins towards the
// missing wing, and whatever hits the ground goes up in a fireball with a shockwave, a flash, sparks and
// burning chunks that bounce and skid across the terrain. Hitting the sea throws up a spray column instead.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();

// a handful of jagged low-poly chunks, made once and shared
const CHUNKS = [0, 1, 2, 3].map(k => {
  const g = k % 2 ? new THREE.DodecahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.5 + Math.random()), p.getY(i) * (0.25 + Math.random() * 0.5), p.getZ(i) * (0.6 + Math.random() * 0.9));
  g.computeVertexNormals();
  return g;
});

export class Crash {
  constructor(scene, fx, world, camera) {
    this.scene = scene; this.fx = fx; this.world = world; this.camera = camera;
    this.debris = []; this.rings = []; this.fires = []; this.later = []; this.shake = 0;
    this.flash = new THREE.PointLight(0xffa860, 0, 2200, 0); this.flash.visible = false; scene.add(this.flash);
    this.flashT = 0; this.flashMax = 0;
    this.ringGeo = new THREE.RingGeometry(0.93, 1, 72, 1); this.ringGeo.rotateX(-Math.PI / 2);
  }
  ground(x, z) { return this.world.height(x, z); }

  addShake(p, amount) {
    const d = this.camera.position.distanceTo(p);
    this.shake = Math.min(1, Math.max(this.shake, amount * 0.75 / (1 + (d / 260) ** 2)));
  }

  // mid-air kill: rip off one wing (with its aileron, pylons and missiles) plus a tail surface
  breakup(vis, fl, big = 1) {
    if (vis.broken.length) return;
    const side = Math.random() < 0.5 ? 'L' : 'R', sx = side === 'L' ? -1 : 1;
    vis.lostSide = sx; vis.show('split');
    vis.root.updateMatrixWorld(true);
    const parts = [];
    vis.model.traverse(o => {
      if (!o.isMesh) return;
      const n = o.name;
      if (n.endsWith(`_wing_${side}`) || n.endsWith(`_ail_${side}`) || n.endsWith(`_lerx_${side}`)) parts.push(o);
      else if (Math.random() < 0.6 && (n.endsWith(`_elev_${side}`) || n.endsWith(`fin${side}`) || n.endsWith(`rud${side}`))) parts.push(o);
      else if (/_msl_\d$|_pylon/.test(n) && o.visible) { o.getWorldPosition(_v); vis.root.worldToLocal(_v); if (Math.sign(_v.x) === sx) parts.push(o); }
    });
    const right = _v.set(1, 0, 0).applyQuaternion(fl.q).clone();
    for (const o of parts) {
      const mesh = new THREE.Mesh(o.geometry, o.material);
      o.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      this.scene.add(mesh);
      o.geometry.computeBoundingSphere();
      const vel = fl.vel.clone().multiplyScalar(0.85).addScaledVector(right, sx * (12 + Math.random() * 25)).addScaledVector(UP, 6 + Math.random() * 18);
      const w = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 5);
      this.debris.push({ obj: mesh, own: false, v: vel, w, life: 30, r: o.geometry.boundingSphere.radius * 0.35, burn: 8 + Math.random() * 6, trail: 0, big: 0.6, landed: false });
      o.visible = false; vis.broken.push(o);
    }
    // the root break: a spray of small burning bits and sparks from the wing root
    const root = vis.root.localToWorld(new THREE.Vector3(sx * vis.span * 0.12, 0, 0));
    this.fx.sparks(root, 60, 55, fl.vel.clone().multiplyScalar(0.8));
    for (let k = 0; k < 5 * big; k++) this.chunk(root, fl.vel.clone().multiplyScalar(0.8), 0.25 + Math.random() * 0.5, 30);
  }

  restore(vis) { for (const o of vis.broken) o.visible = true; vis.broken.length = 0; vis.lostSide = 0; vis.show('near'); }

  chunk(p, baseV, size, spread) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.6, roughness: 0.55, emissive: 0xff5a10, emissiveIntensity: 2.5 });
    const mesh = new THREE.Mesh(CHUNKS[(Math.random() * CHUNKS.length) | 0], mat);
    mesh.scale.setScalar(size); mesh.position.copy(p); mesh.quaternion.random();
    this.scene.add(mesh);
    const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 1.3 + 0.2; v.multiplyScalar(spread * (0.4 + Math.random())).add(baseV);
    this.debris.push({ obj: mesh, own: true, v, w: new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 10), life: 14 + Math.random() * 8, r: size * 0.7, burn: 4 + Math.random() * 5, trail: 0, big: size, landed: false });
  }

  ring(p, r0, r1, dur, color, opacity, additive = true) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !additive, fog: true });
    const m = new THREE.Mesh(this.ringGeo, mat); m.position.copy(p); m.renderOrder = 7; this.scene.add(m);
    this.rings.push({ m, r0, r1, dur, t: 0, o: opacity });
  }

  // something big hit the ground or the sea
  impact(p, vel, big = 1) {
    const h = this.ground(p.x, p.z);
    const at = p.clone(); at.y = Math.max(0, h) + 1;
    const fx = this.fx;
    if (h < 0) {
      // sea: a tall white column, a skirt of spray and a ring on the water
      const d = new THREE.Vector3();
      for (let k = 0; k < 140 * big; k++) { d.set((Math.random() - 0.5) * 14, 45 + Math.random() * 70 * big, (Math.random() - 0.5) * 14).addScaledVector(vel, 0.08);
        fx.emit(at, d, { size: 3 + Math.random() * 7, life: 2 + Math.random() * 2.5, grow: 5, r: 0.92, g: 0.96, b: 1, a: 0.85, kind: 3 }); }
      for (let k = 0; k < 110 * big; k++) { const a = Math.random() * Math.PI * 2, s = 25 + Math.random() * 45;
        d.set(Math.cos(a) * s, 10 + Math.random() * 22, Math.sin(a) * s);
        fx.emit(at, d, { size: 2 + Math.random() * 4, life: 1.2 + Math.random() * 1.5, grow: 4, r: 0.9, g: 0.95, b: 1, a: 0.8, kind: 3 }); }
      for (let k = 0; k < 18 * big; k++) fx.emit(at.clone().add(d.set((Math.random() - 0.5) * 30, Math.random() * 20, (Math.random() - 0.5) * 30)), d.set(0, 4, 0), { size: 22 * big, life: 5 + Math.random() * 3, grow: 8, r: 0.85, g: 0.88, b: 0.9, a: 0.35 });
      at.y = 0.4; this.ring(at, 4, 120 * big, 2.6, 0xeaf4ff, 0.35, false);
      this.addShake(at, 0.5 * big);
      return 'water';
    }
    fx.blast(at, 1.6 * big, vel.clone().multiplyScalar(0.2));
    // a rising mushroom of fire on top of the blast, then a few fuel and ammo cook-offs
    for (let k = 0; k < 45 * big; k++) fx.emit(at.clone().add(_s.set((Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.5) * 10)),
      new THREE.Vector3((Math.random() - 0.5) * 18, 22 + Math.random() * 48, (Math.random() - 0.5) * 18).addScaledVector(vel, 0.06),
      { size: (14 + Math.random() * 18) * big, life: 1.6 + Math.random() * 1.8, grow: 16 * big, r: 2.3, g: 1.05 + Math.random() * 0.3, b: 0.3, a: 0.95, fire: true });
    for (let k = 0; k < 3 + 2 * big; k++) this.later.push({ t: 0.35 + Math.random() * 2.2, p: at.clone().add(_s.set((Math.random() - 0.5) * 50 * big, 2 + Math.random() * 10, (Math.random() - 0.5) * 50 * big).addScaledVector(vel, 0.12)) });
    // flash
    this.flash.position.copy(at).y += 25; this.flash.visible = true; this.flashMax = 18 * big; this.flashT = 0;
    // shockwave: a hot fast ring then a slower dust ring
    const gp = at.clone(); gp.y += 1.2;
    this.ring(gp, 4, 230 * big, 0.75, 0xffd29a, 0.95);
    this.ring(gp, 6, 170 * big, 2.4, 0x6e6252, 0.35, false);
    const d = new THREE.Vector3();
    for (let k = 0; k < 70 * big; k++) { const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 60;
      d.set(Math.cos(a) * s, 2 + Math.random() * 6, Math.sin(a) * s);
      fx.emit(at, d, { size: 14 + Math.random() * 12, life: 3 + Math.random() * 3, grow: 14, r: 0.36, g: 0.32, b: 0.27, a: 0.55 }); }
    // burning chunks thrown along the direction of travel
    const along = vel.clone().setY(0).multiplyScalar(0.3);
    for (let k = 0; k < 12 * big; k++) this.chunk(at.clone().add(d.set(0, 2, 0)), along, 0.5 + Math.random() * 1.3 * big, 48);
    // the wreck burns for a while with a tall smoke column
    this.fires.push({ p: at.clone(), t: 0, life: 24, big, e: 0 });
    this.addShake(at, 1.6 * big);
    return 'ground';
  }

  update(dt) {
    const fx = this.fx;
    // flash light
    if (this.flash.visible) { this.flashT += dt; const f = Math.max(0, 1 - this.flashT / 0.6); this.flash.intensity = this.flashMax * f * f * (0.8 + Math.random() * 0.4); if (f <= 0) this.flash.visible = false; }
    // delayed cook-offs
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { fx.explosion(l.p, 0.7 + Math.random() * 0.5); this.addShake(l.p, 0.35); this.onBoom?.(l.p); this.later.splice(i, 1); } }
    // shockwaves
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const k = Math.min(1, r.t / r.dur), e = 1 - (1 - k) ** 3;
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e); r.m.material.opacity = r.o * (1 - k) * (1 - k);
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    // debris: gravity, drag, spin, bounce and skid on terrain, splash in the sea
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i], o = d.obj;
      d.life -= dt; d.burn -= dt;
      if (!d.landed) {
        d.v.y -= 9.81 * dt; d.v.multiplyScalar(1 - dt * (d.own ? 0.08 : 0.22));
        o.position.addScaledVector(d.v, dt);
        _q.setFromAxisAngle(_s.copy(d.w).normalize(), d.w.length() * dt); o.quaternion.premultiply(_q);
        const h = this.ground(o.position.x, o.position.z);
        if (h < 0 && o.position.y < 0) {
          // into the sea: small splash and gone
          for (let k = 0; k < 14 + d.big * 20; k++) fx.emit(o.position, _v.set((Math.random() - 0.5) * 10, 12 + Math.random() * 25, (Math.random() - 0.5) * 10), { size: 2 + Math.random() * 3, life: 1.4, grow: 3, r: 0.92, g: 0.96, b: 1, a: 0.8, kind: 3 });
          d.life = 0;
        } else if (o.position.y < h + d.r) {
          o.position.y = h + d.r;
          const hard = -d.v.y;
          if (hard > 5) {
            d.v.y = hard * 0.38; d.v.x *= 0.72; d.v.z *= 0.72; d.w.multiplyScalar(0.6);
            fx.sparks(o.position, Math.min(30, 4 + hard * 0.6), Math.min(30, hard * 0.8));
            fx.emit(o.position, _v.set(0, 3, 0), { size: 6 + d.big * 4, life: 2.2, grow: 8, r: 0.38, g: 0.34, b: 0.29, a: 0.5 });
            if (!d.own && hard > 18) fx.explosion(o.position, 0.5);
          } else {
            // skid: friction scrapes it to a stop, throwing sparks while it's fast
            d.v.y = 0; const sp = Math.hypot(d.v.x, d.v.z);
            d.v.x *= Math.max(0, 1 - dt * 2.6); d.v.z *= Math.max(0, 1 - dt * 2.6); d.w.multiplyScalar(Math.max(0, 1 - dt * 3));
            if (sp > 8 && Math.random() < dt * 30) fx.sparks(o.position, 2, 8, _v.set(d.v.x * 0.3, 2, d.v.z * 0.3));
            if (sp < 0.6 && d.w.length() < 0.3) d.landed = true;
          }
        }
      }
      // fire + smoke trail while it burns, smouldering smoke after
      d.trail -= dt;
      if (d.trail <= 0) {
        const iv = d.landed ? 0.18 : 0.04; d.trail = iv;
        const n = d.landed ? 1 : Math.min(6, 1 + Math.floor(d.v.length() * iv / 3));
        for (let k = 0; k < n; k++) {
          const p = d.landed ? o.position : _s.copy(o.position).addScaledVector(d.v, -iv * (k + Math.random()) / n);
          if (d.burn > -6) fx.emit(p, d.landed ? _v.set(0, 6, 0) : null, { size: 2.5 + d.big * 3.5, life: d.landed ? 5 : 2.6, grow: 6, r: 0.3, g: 0.29, b: 0.28, a: 0.5 });
          if (d.burn > 0) fx.emit(p, d.landed ? _v.set(0, 3, 0) : null, { size: 2 + d.big * 3, life: 0.45 + Math.random() * 0.35, grow: 6, r: 2.4, g: 1.2, b: 0.35, a: 0.9, fire: true });
        }
      }
      if (d.own) o.material.emissiveIntensity = Math.max(0, 2.5 * Math.min(1, d.burn / 4));
      if (d.life <= 0) { this.scene.remove(o); if (d.own) o.material.dispose(); this.debris.splice(i, 1); }
    }
    // burning wrecks
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t += dt; f.e += dt;
      const k = 1 - f.t / f.life;
      while (f.e > 0.06) {
        f.e -= 0.06;
        const p = _v.copy(f.p).add(_s.set((Math.random() - 0.5) * 16 * f.big, 0, (Math.random() - 0.5) * 16 * f.big));
        if (Math.random() < k) fx.emit(p, _s.set((Math.random() - 0.5) * 3, 6 + Math.random() * 8, (Math.random() - 0.5) * 3), { size: 6 + Math.random() * 8 * f.big, life: 0.9 + Math.random() * 0.6, grow: 8, r: 2.3, g: 1.1, b: 0.3, a: 0.9, fire: true });
        fx.emit(p, _s.set(1.5, 14 + Math.random() * 10, 0.8), { size: 12 * f.big + Math.random() * 10, life: 9 + Math.random() * 5, grow: 9, r: 0.2, g: 0.19, b: 0.18, a: 0.5 * (0.3 + k * 0.7) });
      }
      if (f.t > f.life) this.fires.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 1.1);
  }
  jitter(camera) {
    if (this.shake <= 0.001) return;
    const s = this.shake * this.shake, t = performance.now() / 1000;
    // smooth-ish rumble (sum of sines) instead of white noise so it reads as a shockwave, not a glitch
    camera.position.x += (Math.sin(t * 61) + Math.sin(t * 37.3) * 0.6) * s * 1.6;
    camera.position.y += (Math.sin(t * 53.7) + Math.sin(t * 29.1) * 0.6) * s * 1.6;
    camera.rotateZ(Math.sin(t * 41.9) * s * 0.03);
  }
}
