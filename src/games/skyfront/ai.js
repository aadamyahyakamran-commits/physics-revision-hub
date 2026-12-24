// Bot pilots. Each one picks a target, flies lead pursuit, shoots when the pipper is on, fires
// missiles once locked, breaks hard and pops flares when something is on its tail, extends when it
// has overshot, and always keeps clear of the ground. Skill (0..1) scales aim, reaction and how
// hard it pulls.
import * as THREE from 'three';
import { steerTo } from './flight.js';
import { solveLead } from './guns.js';
import { MSL } from './data.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const lead = { point: new THREE.Vector3(), t: 0, ok: false };

export class Pilot {
  constructor(pl, skill = 0.5) {
    this.pl = pl; this.skill = skill;
    pl.fl.speedK = 0.86 + 0.12 * Math.min(1, skill);   // weaker bots are a bit slower, so you can run them down
    this.target = null; this.mode = 'hunt'; this.modeT = 0; this.think = 0;
    this.jink = new THREE.Vector3(); this.jinkT = 0; this.lockT = 0; this.mslCd = 3 + Math.random() * 4; this.flareCd = 0;
    this.out = { pitch: 0, roll: 0, yaw: 0 }; this.firing = false; this.wantMissile = false; this.leadPt = new THREE.Vector3();
    this.aimErr = new THREE.Vector3(); this.errT = 0;
    // trigger discipline: shoot in bursts, with longer pauses for weaker pilots
    this.burst = 0; this.burstT = Math.random() * 2; this.sixT = 0;
  }
  update(dt, ctx) {
    const pl = this.pl, fl = pl.fl, sk = this.skill;
    this.think -= dt; this.modeT += dt; this.mslCd -= dt; this.flareCd -= dt; this.errT -= dt;
    this.firing = false; this.wantMissile = false;
    // pick the closest enemy every so often (stick with the current one if it's still close)
    if (this.think <= 0) {
      this.think = 0.6 + Math.random() * 0.6;
      let best = null, bs = 1e12;
      for (const p of ctx.planes) {
        if (p === pl || p.dead || p.team === pl.team || p.kind === 'preview') continue;
        let s = p.fl.pos.distanceToSquared(fl.pos);
        if (p === this.target) s *= 0.6;
        if (p.kind === 'me' || (p.kind === 'remote' && !/\(bot\)$/.test(p.name))) { s *= ctx.playerBias ?? 0.8; let on = 0; for (const o of ctx.planes) if (o !== pl && o.pilot && !o.dead && o.pilot.target === p) on++; if (on >= (ctx.maxOn ?? 9)) continue; }
        if (s < bs) { bs = s; best = p; }
      }
      this.target = best;
    }
    const tgt = this.target;
    const fwd = fl.fwd(_a);
    let dir = _b.copy(fwd);
    fl.boost = false; fl.brake = false; fl.throttle = 0.7;

    // threats: a missile coming in, or an enemy sat on our six
    const inc = ctx.missiles.incoming(pl);
    let onSix = null;
    for (const p of ctx.planes) {
      if (p.team === pl.team || p.dead || p === pl) continue;
      const d = p.fl.pos.distanceTo(fl.pos);
      if (d < 900 && p.fl.fwd(_c).dot(_d.copy(fl.pos).sub(p.fl.pos).normalize()) > 0.94 && fwd.dot(_d) > 0.2) { onSix = p; break; }
    }
    this.sixT = onSix ? this.sixT + dt : Math.max(0, this.sixT - dt * 2);
    if (inc && inc.d < 1300 && !this.fearless) {
      this.mode = 'evade';
      if (inc.d < 900 && this.flareCd <= 0 && Math.random() < 0.35 + sk * 0.6 && pl.flares > 0) { ctx.flare(pl); this.flareCd = 2.5; }
      // beam the missile: turn so it's off our wingtip, nose a bit down
      const toM = _c.copy(inc.m.pos).sub(fl.pos).normalize();
      dir.crossVectors(toM, _d.set(0, 1, 0)).normalize();
      if (dir.dot(fwd) < 0) dir.negate();
      dir.y -= 0.25; fl.boost = true;
    } else if (onSix && this.sixT > 4 - sk * 3.4 && !this.fearless) {
      this.mode = 'break';
      // hard break turn plus random jinks
      this.jinkT -= dt;
      if (this.jinkT <= 0) { this.jinkT = 0.8 + Math.random() * 1.2; this.jink.set(Math.random() - 0.5, (Math.random() - 0.4) * 0.8, Math.random() - 0.5).normalize(); }
      const away = _c.copy(fl.pos).sub(onSix.fl.pos).normalize();
      dir.crossVectors(away, _d.set(0, 1, 0)).normalize().add(this.jink).normalize();
      if (dir.dot(fwd) < -0.3) dir.negate();
      if (pl.flares > 0 && this.flareCd <= 0 && Math.random() < dt * 0.5) { ctx.flare(pl); this.flareCd = 3; }
    } else if (tgt) {
      const tp = tgt.fl.pos, dist = tp.distanceTo(fl.pos);
      // aim error wanders over time; better pilots wander less
      if (this.errT <= 0) { this.errT = 0.5 + Math.random(); this.aimErr.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar((1 - sk) * 16 + 3); }
      if (this.mode === 'extend' && this.modeT < 2.5) {
        // overshot: run away fast, then come back round
        dir.copy(fwd).setY(0.15).normalize(); fl.boost = true;
      } else {
        this.mode = 'attack';
        const gun = pl.ac.gun;
        solveLead(fl.pos, fl.vel, gun.vel, tp, tgt.fl.vel, lead);
        const aimPt = dist < 1400 && lead.ok ? lead.point : _c.copy(tp).addScaledVector(tgt.fl.vel, 0.6);
        aimPt.add(this.aimErr);
        dir.copy(aimPt).sub(fl.pos).normalize();
        const off = fwd.angleTo(dir);
        this.burstT -= dt;
        if (this.burstT <= 0) { this.burst = !this.burst; this.burstT = this.burst ? 0.6 + sk * 0.9 : 0.4 + (1 - sk) * 2.2; }
        // guns: fire in a cone a few degrees wide; rounds are bent onto the lead point + this pilot's aim error
        if (this.burst && dist < 700 + sk * 400 && off < 0.07 + (1 - sk) * 0.05 && ctx.canShoot && lead.ok) { this.firing = true; this.leadPt.copy(lead.point); }
        // missiles: lock when the target's in front, fire when locked
        const toT = _c.copy(tp).sub(fl.pos).normalize();
        if (dist < MSL.lockRange && dist > 350 && fwd.angleTo(toT) < MSL.lockCone) this.lockT += dt; else this.lockT = Math.max(0, this.lockT - dt * 2);
        const calm = tgt.kind === 'me' && sk < 0.25; const busy = calm || ctx.missiles.list.some(m => m.target === tgt && m.owner?.team === pl.team);
        if (this.lockT > MSL.lockTime * (1.6 - sk * 0.6) && this.mslCd <= 0 && pl.msl > 0 && ctx.canShoot && !busy) { this.wantMissile = true; this.mslCd = 24 - sk * 15 + Math.random() * 6; this.lockT = 0; }
        // speed management: chase hard when far, ease off when about to overshoot
        const closing = -_d.copy(tgt.fl.vel).sub(fl.vel).dot(toT);
        if (dist > 1800) fl.boost = true;
        else if (dist < 300 && closing > 40) { fl.brake = true; }
        if (dist < 160 && fwd.dot(toT) < 0) { this.mode = 'extend'; this.modeT = 0; }
      }
    } else {
      // nobody around: cruise in a lazy circle around the middle of the map
      dir.set(-fl.pos.x, 0, -fl.pos.z).normalize().lerp(_c.copy(fwd).setY(0).normalize(), 0.5).normalize();
      dir.y = (1400 - fl.pos.y) / 4000;
    }

    // terrain + altitude guard always wins
    const look = _c.copy(fl.pos).addScaledVector(fl.vel, 3.5);
    const ground = Math.max(0, ctx.world.height(look.x, look.z), ctx.world.height(fl.pos.x, fl.pos.z));
    const clearance = fl.pos.y - ground, floor = 220 + fl.speed * 0.8;
    if (clearance < floor || look.y < ground + 160) { dir.y = Math.max(dir.y, 0.6 * (1 - clearance / floor) + 0.25); dir.normalize(); fl.brake = false; }
    if (fl.pos.y > 2600) dir.y = Math.min(dir.y, -0.12);
    // keep inside the map
    const R = Math.hypot(fl.pos.x, fl.pos.z); if (R > 5200) dir.lerp(_d.set(-fl.pos.x, 0, -fl.pos.z).normalize(), Math.min(1, (R - 5200) / 1500)).normalize();

    // weaker pilots can't pull as hard, so an attentive player can out-turn early waves
    steerTo(fl, dir, this.out, 0.36 + sk * 0.62);
  }
}
