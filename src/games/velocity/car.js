import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let carGLTF = null;
export async function loadCar() {
  if (carGLTF) return true;
  try { carGLTF = await new GLTFLoader().loadAsync(new URL('../models/car.glb', location.href).href); return true; }
  catch (e) { console.warn('car model failed, using fallback', e); return false; }
}
function makeGLBCar(color, ghost) {
  const root = carGLTF.scene.clone(true);
  const car = new THREE.Group();
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).map(m => {
      const c = m.clone();
      if (m.name === 'CarPaint') { c.color.set(color); c.metalness = 0.55; c.roughness = 0.28; c.envMapIntensity = 1.4; }
      if (m.name === 'CarHead' || m.name === 'CarTail') { c.toneMapped = false; c.emissiveIntensity = 3; }
      if (ghost) { c.transparent = true; c.opacity = 0.4; c.depthWrite = false; }
      return c;
    });
    o.material = Array.isArray(o.material) ? mats : mats[0];
    o.castShadow = !ghost;
  });
  car.add(root);
  const wheels = [];
  for (const n of ['FL', 'FR', 'RL', 'RR']) {
    const w = root.getObjectByName('CAR_wheel' + n);
    if (!w) continue;
    const pivot = new THREE.Group(); pivot.position.copy(w.position);
    root.add(pivot); w.position.set(0, 0, 0); pivot.add(w);
    wheels.push({ pivot, spin: w, front: n[0] === 'F' });
  }
  car.userData.wheels = wheels;
  return car;
}

export const CAR_COLORS = [
  { id: 'lime', hex: 0xc6ff2e, name: 'Volt' },
  { id: 'red', hex: 0xff3b4e, name: 'Ember' },
  { id: 'cyan', hex: 0x36dcff, name: 'Glacier' },
  { id: 'gold', hex: 0xffc531, name: 'Solar' },
  { id: 'purple', hex: 0xa070ff, name: 'Nebula' },
  { id: 'white', hex: 0xf2f4f8, name: 'Ghost' },
];

// Stylised low-poly racer built from extruded profiles.
export function makeCarModel(color = 0xc6ff2e, { ghost = false } = {}) {
  if (carGLTF) return makeGLBCar(color, ghost);
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.35, transparent: ghost, opacity: ghost ? 0.45 : 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171d, roughness: 0.6, transparent: ghost, opacity: ghost ? 0.4 : 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.1, metalness: 0.6, transparent: true, opacity: ghost ? 0.3 : 0.85 });
  const lightF = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
  const lightR = new THREE.MeshBasicMaterial({ color: 0xff2a3a });

  // body side profile (z forward), extruded across width
  const prof = new THREE.Shape();
  prof.moveTo(-2.15, 0.25); prof.lineTo(2.2, 0.25); prof.lineTo(2.25, 0.55); prof.quadraticCurveTo(2.15, 0.78, 1.5, 0.82);
  prof.lineTo(-1.9, 0.9); prof.lineTo(-2.2, 0.75); prof.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: 1.9, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, steps: 1 });
  bodyGeo.translate(0, 0, -0.95); bodyGeo.rotateY(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, paint); car.add(body);

  const cab = new THREE.Shape();
  cab.moveTo(-1.35, 0.85); cab.lineTo(0.75, 0.85); cab.quadraticCurveTo(0.25, 1.38, -0.35, 1.4); cab.lineTo(-1.05, 1.38); cab.closePath();
  const cabGeo = new THREE.ExtrudeGeometry(cab, { depth: 1.45, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
  cabGeo.translate(0, 0, -0.725); cabGeo.rotateY(-Math.PI / 2);
  car.add(new THREE.Mesh(cabGeo, glass));

  // stripe + spoiler
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 4.0), dark); stripe.position.set(0, 0.92, -0.1); car.add(stripe);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.5), dark); wing.position.set(0, 1.35, -2.0); car.add(wing);
  for (const s of [-0.7, 0.7]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.25), dark); st.position.set(s, 1.1, -1.95); car.add(st); }
  // splitter + skirts
  const split = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.4), dark); split.position.set(0, 0.24, 2.15); car.add(split);
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 2.6), dark); sk.position.set(s * 1.0, 0.33, 0); car.add(sk); }
  // lights
  for (const s of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.05), lightF); hl.position.set(s, 0.66, 2.24); car.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.05), lightR); tl.position.set(s, 0.72, -2.24); car.add(tl);
  }
  // wheels
  const tyre = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 18); tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.26, 0.26, 0.36, 6); rim.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9dde6, metalness: 0.8, roughness: 0.3, transparent: ghost, opacity: ghost ? 0.4 : 1 });
  const wheels = [];
  for (const [x, z, front] of [[-0.98, 1.35, 1], [0.98, 1.35, 1], [-0.98, -1.4, 0], [0.98, -1.4, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.42, z);
    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(tyre, dark), new THREE.Mesh(rim, rimMat));
    pivot.add(spin); car.add(pivot);
    wheels.push({ pivot, spin, front: !!front });
  }
  if (!ghost) car.traverse(o => { if (o.isMesh) o.castShadow = true; });
  car.userData.wheels = wheels;
  return car;
}

const G = new THREE.Vector3(0, -30, 0); // arcade gravity
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

export class CarPhysics {
  constructor(track) {
    this.track = track;
    this.p = new THREE.Vector3(); this.v = new THREE.Vector3();
    this.f = new THREE.Vector3(0, 0, 1); this.n = new THREE.Vector3(0, 1, 0);
    this.i = 0; this.grounded = true; this.airTime = 0; this.drift = 0; this.lastBoost = -9; this.time = 0;
    this.steerVis = 0; this.wheelSpin = 0; this.offTrack = false;
    this.charge = 0; this.boostT = 0; // drift-boost: charge 0..3 while sliding, released as a speed kick
    this.place(6);
  }
  place(idx, speed = 0) {
    const t = this.track;
    this.i = idx;
    this.p.copy(t.pos[idx]);
    this.n.copy(t.up[idx]);
    this.f.copy(t.tan[idx]);
    this.v.copy(t.tan[idx]).multiplyScalar(speed);
    this.grounded = true; this.airTime = 0; this.fallDepth = 0; this.drift = 0;
    this.charge = 0; this.boostT = 0; this.wasDrift = false; this.slip = 0; this.slipAngle = 0;
  }
  chargeLevel() { return this.charge >= 3 ? 3 : this.charge >= 2 ? 2 : this.charge >= 1 ? 1 : 0; }
  speed() { return this.v.length(); }

  nearest(from, to) {
    const t = this.track;
    let best = -1, bd = Infinity;
    from = Math.max(0, from); to = Math.min(t.N, to);
    for (let k = from; k <= to; k++) {
      const d = t.pos[k].distanceToSquared(this.p);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  local(k) {
    const t = this.track;
    tmp.copy(this.p).sub(t.pos[k]);
    return { d: tmp.dot(t.right[k]), h: tmp.dot(t.up[k]), s: tmp.dot(t.tan[k]) };
  }

  step(dt, input) {
    const t = this.track;
    this.time += dt;
    const sp = this.v.length();
    if (this.grounded) {
      const k = this.i;
      const n = t.up[k];
      this.n.lerp(n, 0.5).normalize();
      // keep forward on the surface plane
      this.f.addScaledVector(this.n, -this.f.dot(this.n)).normalize();
      const fwdSpeed = this.v.dot(this.f);
      const side = tmp2.crossVectors(this.n, this.f).normalize();
      // steering: the nose can rotate faster than the tyres can drag the car round, so the back steps out
      // and you drift; let go (or counter-steer) and the grip pulls the car straight again.
      const drifting = input.drift && sp > 14;
      this.drift += ((drifting ? 1 : 0) - this.drift) * Math.min(1, dt * 7);
      const want = input.steer * (2.5 - Math.min(1.0, sp / 110)) * (1 + this.drift * 0.35);
      const cap = (94 * (1 + this.drift * 0.7)) / Math.max(8, sp);
      const yawRate = Math.max(-cap, Math.min(cap, want)) * Math.min(1, Math.abs(fwdSpeed) / 5) * Math.sign(fwdSpeed || 1);
      this.f.applyAxisAngle(this.n, -yawRate * dt).normalize();
      // never let the car swap ends: keep the nose within ~50° of where it's actually going
      if (sp > 10 && fwdSpeed > 0) {
        const vh = tmp.copy(this.v).addScaledVector(this.n, -this.v.dot(this.n)).normalize();
        const ang = Math.acos(Math.max(-1, Math.min(1, vh.dot(this.f))));
        if (ang > 0.87) { const ax = tmp.crossVectors(this.f, vh).normalize(); this.f.applyAxisAngle(ax, ang - 0.87).normalize(); }
      }
      this.steerVis += (input.steer - this.steerVis) * Math.min(1, dt * 10);
      // engine / brakes
      const vmax = 122;
      if (input.throttle > 0) this.v.addScaledVector(this.f, input.throttle * 34 * Math.max(0.05, 1 - fwdSpeed / vmax) * dt);
      if (input.brake > 0) {
        if (fwdSpeed > 1) this.v.addScaledVector(this.f, -72 * dt);
        else this.v.addScaledVector(this.f, -18 * Math.max(0, 1 + fwdSpeed / 14) * dt);
      }
      // grip: sideways velocity is removed at most latGrip m/s², so asking for more than that slides
      const lat = this.v.dot(side);
      const latGrip = this.drift > 0.5 ? 22 : 44;
      const fix = Math.min(Math.abs(lat), latGrip * dt + Math.abs(lat) * (1 - Math.exp(-(sp < 10 ? 10 : 1.2) * dt)));
      this.v.addScaledVector(side, -Math.sign(lat) * fix);
      this.slip = Math.abs(lat);
      this.slipAngle = Math.atan2(lat, Math.max(1, Math.abs(fwdSpeed)));
      this.understeer = Math.min(1, Math.max(0, (this.slip - 4) / 14));
      // drift boost: hold a real slide (button held, steering, nose angled to the travel) to charge it,
      // let go of drift to cash it in. 3 levels like a kart mini-turbo.
      if (drifting && input.steer && Math.abs(this.slipAngle) > 0.04 && fwdSpeed > 20) {
        this.charge = Math.min(3.2, this.charge + dt * 1.7 * (1.1 + Math.min(1.6, Math.abs(this.slipAngle) * 4)));
      } else if (!input.drift && this.wasDrift) {
        const lvl = this.chargeLevel();
        if (lvl > 0) {
          const kick = [0, 9, 16, 25][lvl];
          const vh = tmp.copy(this.v).addScaledVector(this.n, -this.v.dot(this.n));
          // straighten the car out a bit and push it along its nose
          this.v.copy(vh).lerp(tmp2.copy(this.f).multiplyScalar(vh.length()), 0.5);
          this.v.addScaledVector(this.f, Math.min(kick, Math.max(0, 175 - Math.max(0, this.v.dot(this.f)))));
          this.boostT = 0.5 + lvl * 0.35;
          this.onDriftBoost?.(lvl);
        }
        this.charge = 0;
      } else if (!input.drift) this.charge = Math.max(0, this.charge - dt * 4);
      this.wasDrift = !!input.drift;
      if (this.boostT > 0) { this.boostT -= dt; if (input.throttle) this.v.addScaledVector(this.f, 14 * dt); }
      // rolling resistance, drag and the speed you burn sliding sideways
      this.v.multiplyScalar(1 - (0.08 + (input.throttle ? 0 : 0.3) + Math.min(0.5, Math.abs(this.slipAngle) * 0.55) * (1 - this.drift * 0.45)) * dt * (sp < 3 && !input.throttle ? 4 : 1) - 0.00006 * sp * dt);
      // boost pads
      if (t.flags[k].boost && this.time - this.lastBoost > 0.6) {
        this.lastBoost = this.time;
        const fs = Math.max(this.v.dot(this.f), 0);
        this.v.addScaledVector(this.f, Math.min(34, Math.max(0, 158 - fs)));
        this.boostT = Math.max(this.boostT, 0.8);
        this.onBoost?.();
      }
      // gravity along the surface + normal force check
      const gN = G.dot(this.n);
      const vT = this.v.dot(t.tan[k]);
      const normalForce = vT * vT * t.kappa[k] - gN; // must stay >= 0 to keep contact
      this.v.addScaledVector(G, dt);
      this.p.addScaledVector(this.v, dt);
      // re-find surface
      const k2 = this.nearest(k - 24, k + 24);
      this.i = k2;
      const L = this.local(k2);
      const hw = t.width[k2] / 2;
      if (t.flags[k2].wall && Math.abs(L.d) > hw - 1.0) {
        // rails (loops and a few landings only): push back and bounce
        const s = Math.sign(L.d), R = t.right[k2];
        this.p.addScaledVector(R, -(Math.abs(L.d) - (hw - 1.0)) * s);
        const vl = this.v.dot(R);
        if (vl * s > 0) { this.v.addScaledVector(R, -vl * 1.5); this.v.multiplyScalar(0.95); this.onWall?.(Math.abs(vl)); }
      }
      const onRoad = Math.abs(this.local(k2).d) <= hw + 0.35 && !t.flags[k2].gap;
      if (!onRoad || normalForce < -2 || L.h > 0.9) {
        this.grounded = false; this.airTime = 0;
      } else {
        // glue to surface
        const L2 = this.local(k2);
        this.p.addScaledVector(t.up[k2], -L2.h);
        const vn = this.v.dot(t.up[k2]);
        this.v.addScaledVector(t.up[k2], -vn);
      }
    } else {
      this.airTime += dt;
      this.understeer = 0; this.slip = 0; this.charge = 0; this.wasDrift = !!input.drift;
      // air control: a little yaw, level out gently
      this.f.applyAxisAngle(this.n, -input.steer * 1.6 * dt);
      this.v.addScaledVector(G, dt);
      this.v.multiplyScalar(1 - 0.02 * dt);
      this.p.addScaledVector(this.v, dt);
      const k2 = this.nearest(this.i - 60, this.i + 500);
      const L = this.local(k2);
      const hw = t.width[k2] / 2;
      const right = tmp2.crossVectors(this.f, this.n).normalize();
      this.n.lerp(new THREE.Vector3(0, 1, 0), dt * 0.8).normalize();
      this.f.copy(new THREE.Vector3().crossVectors(this.n, right).normalize());
      const vUp = this.v.dot(t.up[k2]);
      if (Math.abs(L.d) < hw + 0.3 && !t.flags[k2].gap && L.h < 0.4 && L.h > -1.6 && vUp < 1 && k2 >= this.i - 20) {
        // land
        this.i = k2; this.grounded = true;
        this.p.addScaledVector(t.up[k2], -L.h);
        this.v.addScaledVector(t.up[k2], -vUp);
        this.n.copy(t.up[k2]);
        this.fallDepth = 0;
        this.onLand?.(Math.abs(vUp));
      } else if (Math.abs(L.d) >= hw + 0.3 && Math.abs(L.d) < hw + 1.1 && L.h <= 0.4 && L.h > -1.6 && !t.flags[k2].gap) {
        // brushing the side of the road slab: slide off it instead of sticking to it
        const s = Math.sign(L.d) || 1, R = t.right[k2];
        this.p.addScaledVector(R, (hw + 1.1 - Math.abs(L.d)) * s);
        const vl = this.v.dot(R);
        if (vl * s < 0) this.v.addScaledVector(R, -vl);
      }
      this.fallDepth = t.flags[k2].gap ? 0 : -L.h;
      if (k2 > this.i - 20) this.i = Math.max(this.i, k2 - 5);
    }
  }
}
