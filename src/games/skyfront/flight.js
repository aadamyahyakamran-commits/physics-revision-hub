// Arcade flight model. The jet goes where its nose points (high "grip"), banking turns it like a
// coordinated turn, it auto-levels when you let go, and it never spins out. Energy still matters a
// little: climbing slows you down, diving speeds you up, hard pulls bleed speed, and if you get too
// slow the nose gently drops until you're flying again.
import * as THREE from 'three';
import { G } from './data.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _m = new THREE.Quaternion();

export class Flight {
  constructor(ac) {
    this.ac = ac;
    this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion();
    this.speed = ac.speed.cruise; this.vel = new THREE.Vector3(0, 0, -this.speed);
    this.rate = new THREE.Vector3();     // x pitch, y yaw, z roll (rad/s, + = up / right / right-wing-down)
    this.throttle = 0.55; this.boost = false; this.brake = false;
    this.g = 1; this.slip = 0; this.assist = true; this.stall = 0; this.speedK = 1;
  }
  fwd(o = new THREE.Vector3()) { return o.set(0, 0, -1).applyQuaternion(this.q); }
  up(o = new THREE.Vector3()) { return o.set(0, 1, 0).applyQuaternion(this.q); }
  right(o = new THREE.Vector3()) { return o.set(1, 0, 0).applyQuaternion(this.q); }
  // bank angle: + = right wing down, 0 = wings level, ±π = upside down
  bank() {
    const r = this.right(_a), u = this.up(_w);
    return Math.atan2(-r.y, u.y);
  }
  pitchAngle() { return Math.asin(clamp(this.fwd(_a).y, -1, 1)); }
  heading() { const f = this.fwd(_a); return Math.atan2(f.x, -f.z); }
  reset(pos, heading = 0, speed = null) {
    this.pos.copy(pos); this.q.setFromAxisAngle(UP, -heading);
    this.speed = speed ?? this.ac.speed.cruise; this.fwd(this.vel).multiplyScalar(this.speed);
    this.rate.set(0, 0, 0); this.throttle = 0.55; this.boost = this.brake = false; this.stall = 0;
  }

  // inp: { pitch, roll, yaw } in -1..1 (pitch + = nose up), plus fl.throttle / fl.boost / fl.brake
  step(dt, inp) {
    const ac = this.ac, sp = ac.speed;
    // controls get mushy when slow, a touch stiffer near top speed
    const eff = clamp((this.speed - sp.min * 0.55) / (sp.min * 0.7), 0.3, 1);
    const hi = 1 - 0.22 * clamp((this.speed - sp.max) / (sp.boost - sp.max), 0, 1);
    const tp = clamp(inp.pitch, -1, 1) * ac.pitch * DEG * eff * hi * (inp.pitch < 0 ? 0.7 : 1);
    const tr = clamp(inp.roll, -1, 1) * ac.roll * DEG * Math.max(0.55, eff);
    const ty = clamp(inp.yaw, -1, 1) * ac.yaw * DEG * eff;
    const k = 1 - Math.exp(-dt * 8), kr = 1 - Math.exp(-dt * 11);
    this.rate.x += (tp - this.rate.x) * k; this.rate.y += (ty - this.rate.y) * k; this.rate.z += (tr - this.rate.z) * kr;

    let rollRate = this.rate.z;
    const bank = this.bank();
    if (this.assist) {
      // let go of roll and the wings come back level (unless you're mid-loop)
      if (Math.abs(inp.roll) < 0.05 && Math.abs(this.pitchAngle()) < 1.2) rollRate += clamp(-bank * 1.6, -1.6, 1.6) * (Math.abs(bank) > 2.4 ? 0.6 : 1);
    }
    this.q.multiply(_q.setFromEuler(_e.set(this.rate.x * dt, -this.rate.y * dt, -rollRate * dt, 'XYZ')));

    if (this.assist) {
      // bank to turn: a banked jet swings its heading around like a coordinated turn
      const cp = Math.cos(this.pitchAngle());
      const w = G * Math.sin(bank) * 3.6 / Math.max(70, this.speed) * cp * cp;   // sin, so upside down doesn't turn
      this.q.premultiply(_q.setFromAxisAngle(UP, -w * dt));
    }

    // speed: throttle sets a target, gravity and hard pulls trade with it
    const f = this.fwd(_v);
    const target = (this.boost ? sp.boost : this.brake ? sp.min * 1.1 : sp.min * 1.25 + (sp.max - sp.min * 1.25) * this.throttle) * this.speedK;
    const d = target - this.speed;
    this.speed += d > 0 ? Math.min(d, ac.accel * (this.boost ? 1.7 : 1) * dt) : Math.max(d, -ac.accel * (this.brake ? 2.2 : 0.9) * dt);
    this.speed -= G * f.y * dt * 0.85;
    this.speed -= Math.abs(this.rate.x) * this.speed * 0.05 * dt;
    this.speed = clamp(this.speed, sp.min * 0.45, sp.boost * 1.15);

    // too slow: the nose drops towards the ground until there's airspeed again
    this.stall = clamp((sp.min - this.speed) / (sp.min * 0.5), 0, 1);
    if (this.stall > 0) {
      _a.crossVectors(f, _w.set(0, -1, 0));
      if (_a.lengthSq() > 1e-6) this.q.premultiply(_q.setFromAxisAngle(_a.normalize(), this.stall * 1.4 * dt));
    }
    this.q.normalize();

    // velocity chases the nose; a little lag gives a sense of momentum in hard turns
    this.fwd(_w).multiplyScalar(this.speed);
    this.vel.lerp(_w, 1 - Math.exp(-dt * 6));
    this.vel.y -= G * this.stall * 0.6 * dt;
    this.pos.addScaledVector(this.vel, dt);
    this.slip = this.vel.angleTo(_w);
    const gNow = 1 + this.rate.x * this.speed / G * 0.22;   // these jets turn at arcade rates; shown as a believable G
    this.g += (gNow - this.g) * (1 - Math.exp(-dt * 6));
  }
}

// Instructor: commands that swing the nose onto a world direction. Used by mouse aim and the AI.
// Rolls the target into the lift plane, pulls, then fine-tunes with rudder once nearly on target.
const _l = new THREE.Vector3(), _iq = new THREE.Quaternion();
export function steerTo(fl, dir, out = {}, aggr = 1) {
  _l.copy(dir).applyQuaternion(_iq.copy(fl.q).invert()).normalize();
  const ang = Math.acos(clamp(-_l.z, -1, 1));
  const elev = Math.atan2(_l.y, -_l.z), az = Math.atan2(_l.x, -_l.z);
  const want = Math.atan2(_l.x, _l.y);          // roll needed to put the target overhead (+ = right)
  const bank = fl.bank();
  if (ang < 0.14) {
    // nearly there: stay roughly level, small pitch and rudder corrections
    out.roll = clamp(-bank * 1.2 + az * 2.5, -1, 1);
    out.pitch = clamp(elev * 6, -1, 1);
    out.yaw = clamp(az * 7, -1, 1);
  } else {
    const blend = clamp((ang - 0.14) / 0.35, 0, 1);
    const levelRoll = clamp(-bank * 1.2 + az * 2.5, -1, 1);
    out.roll = clamp((want * 2.6) * blend + levelRoll * (1 - blend), -1, 1) * aggr;
    out.pitch = clamp(Math.max(0, Math.cos(want)) * ang * 3.2 + elev * 2 * (1 - blend), -0.7, 1) * aggr;
    out.yaw = clamp(az * 2, -1, 1) * (1 - blend);
  }
  return out;
}
