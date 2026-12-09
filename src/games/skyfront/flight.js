// Flight model: thrust, lift with angle of attack and stall, induced + wave drag, gravity.
// Rotation is fly-by-wire: the stick commands body rates, limited by G, AoA and by how much air
// is flowing over the control surfaces. Energy is real: turning hard bleeds speed, climbing trades it.
// Body frame: nose = -Z, up = +Y, right = +X.
import * as THREE from 'three';
import { G, rho, sos } from './data.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _l = new THREE.Vector3(), _qi = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _e = new THREE.Vector3();

export class Flight {
  constructor(ac) {
    this.ac = ac;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(0, 0, -200);
    this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.throttle = 0.9; this.alpha = 0; this.beta = 0; this.load = 1; this.mach = 0; this.ias = 0;
    this.stalled = false; this.airbrake = 0;
  }
  fwd(o = new THREE.Vector3()) { return o.set(0, 0, -1).applyQuaternion(this.q); }
  up(o = new THREE.Vector3()) { return o.set(0, 1, 0).applyQuaternion(this.q); }
  right(o = new THREE.Vector3()) { return o.set(1, 0, 0).applyQuaternion(this.q); }
  speed() { return this.vel.length(); }
  bank() { this.right(_r); this.up(_u); return Math.atan2(-_r.y, _u.y); }

  thrust(h) {
    const ac = this.ac, t = this.throttle;
    const base = t <= 1 ? ac.thrustMil * t : ac.thrustMil + (ac.thrustAB - ac.thrustMil) * clamp((t - 1) / 0.1, 0, 1);
    return base * Math.pow(rho(h) / 1.225, 0.7) * (1 + 0.25 * Math.min(this.mach, 1.6));
  }

  // ctrl: { pitch, roll, yaw } in -1..1, throttle set separately
  step(dt, ctrl) {
    const ac = this.ac;
    const h = this.pos.y, rh = rho(h);
    const V = Math.max(1, this.vel.length());
    _qi.copy(this.q).invert();
    const vb = _v.copy(this.vel).applyQuaternion(_qi);
    this.alpha = Math.atan2(-vb.y, -vb.z);
    this.beta = Math.atan2(vb.x, -vb.z);
    const qbar = 0.5 * rh * V * V;
    this.mach = V / sos(h);
    this.ias = V * Math.sqrt(rh / 1.225);
    const stall = ac.stall * D2R;
    const a = this.alpha, aa = Math.abs(a);
    let CL;
    if (aa < stall) CL = ac.CLa * a;
    else CL = Math.sign(a) * ac.CLa * stall * Math.max(0.3, 1 - (aa - stall) / 0.5);
    this.stalled = aa > stall * 1.02 && V > 20;
    const M = this.mach;
    const cd0 = ac.CD0 * (1 + 2.4 * smooth(0.8, 1.05, M) - 0.7 * smooth(1.15, 2.0, M)) + this.airbrake * 0.06;
    // assist (Easy controls): turns bleed less speed and the stall limiter kicks in earlier
    const CD = cd0 + ac.K * (this.assist ? 0.55 : 1) * CL * CL + 0.1 * Math.abs(this.beta);
    this.fwd(_f); this.up(_u); this.right(_r);
    _d.copy(this.vel).divideScalar(V);
    _l.crossVectors(_r, _d).normalize();
    const L = qbar * ac.S * CL, Dr = qbar * ac.S * CD, Y = -qbar * ac.S * 0.5 * this.beta;
    const T = this.thrust(h);
    const acc = _e.set(0, 0, 0).addScaledVector(_f, T).addScaledVector(_l, L).addScaledVector(_d, -Dr).addScaledVector(_r, Y).divideScalar(ac.mass);
    this.load = acc.dot(_u) / G;
    acc.y -= G;
    this.vel.addScaledVector(acc, dt);
    this.pos.addScaledVector(this.vel, dt);

    // ---- rotation (fly-by-wire)
    const auth = clamp(qbar / (0.5 * 1.225 * 130 * 130), 0.06, 1);
    // the AoA this jet needs to hold 1 g right now: the neutral stick holds the flight path
    const a1g = clamp((ac.mass * G * Math.max(0.2, _u.y)) / Math.max(1, qbar * ac.S * ac.CLa), -0.1, stall * 0.9);
    const gRate = (ac.gMax * G) / V;                       // pitch rate that would pull max G
    let pc = ctrl.pitch >= 0 ? ctrl.pitch * Math.min(ac.pitchRate * D2R * auth, gRate) : ctrl.pitch * Math.min(ac.pitchRate * D2R * auth, gRate * 0.4);
    pc += -(a - a1g) * 3.0 * auth * (1 - Math.min(1, Math.abs(ctrl.pitch) * 1.5));   // weathervane towards trim AoA when the stick is centred
    const lim = this.assist ? 0.75 : 0.92;
    if (a > stall * lim && pc > 0) pc *= Math.max(0, 1 - (a - stall * lim) / (stall * 0.12));   // AoA limiter
    if (this.load > ac.gMax && pc > 0) pc *= 0.3;
    const rc = -ctrl.roll * ac.roll * D2R * Math.sqrt(auth) * (this.assist ? 1.15 : 1);
    let yc = -(ctrl.yaw || 0) * 0.35 * auth - this.beta * 4 * auth;
    if (this.stalled) { pc -= (aa - stall) * 2.5; }       // nose drops when the wing lets go
    const tau = ac.mass > 50000 ? 0.55 : 0.12;
    const k = 1 - Math.exp(-dt / tau);
    this.w.x += (pc - this.w.x) * k;
    this.w.z += (rc - this.w.z) * k;
    this.w.y += (yc - this.w.y) * k;
    _e.copy(this.w).multiplyScalar(dt);
    const ang = _e.length();
    if (ang > 1e-9) { _dq.setFromAxisAngle(_e.divideScalar(ang), ang); this.q.multiply(_dq).normalize(); }
  }
}

// "Instructor": turns a world-space aim direction into stick inputs, like War Thunder's mouse aim.
const _loc = new THREE.Vector3();
export function steerTo(fl, aimDir, out = {}, dt = 1 / 120) {
  _qi.copy(fl.q).invert();
  _loc.copy(aimDir).applyQuaternion(_qi).normalize();
  const ang = Math.acos(clamp(-_loc.z, -1, 1));
  const pitchErr = Math.atan2(_loc.y, -_loc.z);   // the guns are bore-sighted, so the nose goes exactly where you aim
  const yawErr = Math.atan2(_loc.x, -_loc.z);
  // integral terms remove the last degree of lag when you track a turning target (that degree is a miss at 600 m)
  const fine = ang < 0.12;
  fl.iP = fine ? clamp((fl.iP || 0) + pitchErr * dt, -0.08, 0.08) : (fl.iP || 0) * 0.9;
  fl.iY = fine ? clamp((fl.iY || 0) + yawErr * dt, -0.08, 0.08) : (fl.iY || 0) * 0.9;
  // bank so the target sits "above" the canopy, then pull; near the nose just keep wings level
  let rollErr = Math.atan2(_loc.x, _loc.y);
  if (_loc.y < 0 && ang < 0.5) rollErr = Math.atan2(_loc.x, Math.abs(_loc.y) + 0.2); // small dips: don't roll inverted
  const wRoll = smooth(0.03, 0.22, ang);
  const level = -fl.bank();
  out.roll = clamp((wRoll * rollErr * 2.6 + (1 - wRoll) * (level * 1.4 + yawErr * 3)) + fl.w.z * 0.12, -1, 1);
  out.pitch = clamp(pitchErr * 14 + fl.iP * 60 - fl.w.x * 0.3, -0.6, 1);
  out.yaw = clamp(yawErr * 9 + fl.iY * 50, -1, 1);
  return out;
}
