// Bot pilots. They fly the same flight model through the same "instructor" as the player,
// so they bleed energy, stall and crash exactly like you do. Priorities, top to bottom:
// don't hit the ground > dodge missiles (break + flares) > shake a tail > attack (lead the target,
// guns in close, missiles when the seeker has them) > bombers go for enemy bases.
import * as THREE from 'three';
import { steerTo } from './flight.js';
import { solveLead, predictImpact } from './weapons.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _lead = { dir: new THREE.Vector3(), point: new THREE.Vector3(), t: 0 };

export class Brain {
  constructor(pl, skill = 0.6) {
    this.pl = pl; this.skill = skill;
    this.target = null; this.retarget = 0; this.flareCd = 0; this.mslCd = 4 + Math.random() * 4; this.lockT = 0;
    this.jink = Math.random() * 10; this.aim = new THREE.Vector3(0, 0, -1); this.mode = 'cruise'; this.breakSide = Math.random() < 0.5 ? 1 : -1;
    this.bombCd = 0;
  }
  think(dt, ctx) {
    const pl = this.pl, fl = pl.fl, out = { fire: false, missile: null, flare: false, bomb: false };
    const pos = fl.pos, vel = fl.vel, sp = fl.speed();
    const fwd = fl.fwd(_f);
    this.jink += dt;
    this.flareCd -= dt; this.mslCd -= dt; this.retarget -= dt; this.bombCd -= dt;
    const enemies = ctx.planes.filter(p => !p.dead && p.team !== pl.team);
    // ---- 1. terrain: look a few seconds ahead
    const look = 3 + sp / 120;
    const ahead = _v.copy(pos).addScaledVector(vel, look);
    const gAhead = Math.max(0, ctx.height(ahead.x, ahead.z)), gHere = Math.max(0, ctx.height(pos.x, pos.z));
    const floor = Math.max(gAhead, gHere) + (pl.ac.mass > 50000 ? 900 : 380);
    let aim = this.aim, throttle = 1.0;
    if (ahead.y < floor || pos.y < floor * 0.8) {
      this.mode = 'pullup';
      aim.set(fwd.x, 0, fwd.z).normalize(); aim.y = 0.75; aim.normalize();
      throttle = 1.1;
    } else {
      // ---- 2. missile coming?
      const threat = ctx.missiles.find(m => m.target === pl && m.p.distanceTo(pos) < 2600);
      if (threat) {
        this.mode = 'defend';
        const toM = _v.copy(threat.p).sub(pos).normalize();
        // turn hard across the missile's path (beam it) and drop flares
        _w.crossVectors(toM, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(this.breakSide);
        aim.copy(_w).addScaledVector(new THREE.Vector3(0, 1, 0), -0.15).normalize();
        throttle = 0.7;
        if (this.flareCd <= 0 && pl.flares > 0 && threat.p.distanceTo(pos) < 700 + this.skill * 900 && Math.random() < 0.35 + this.skill * 0.5) { out.flare = true; this.flareCd = 0.8 + (1 - this.skill) * 0.8; }
      } else {
        // ---- 3. pick a target
        if (!this.target || this.target.dead || this.retarget <= 0) {
          this.retarget = 3 + Math.random() * 2;
          let best = null, bs = Infinity;
          for (const e of enemies) {
            const d = e.fl.pos.distanceTo(pos);
            if (e.ac.stealth && d > 4000) continue;            // the B-2 is hard to find
            const ang = Math.acos(Math.max(-1, Math.min(1, _v.copy(e.fl.pos).sub(pos).normalize().dot(fwd))));
            const score = d * (1 + ang * 0.6) * (e.isPlayer ? 0.85 : 1);
            if (score < bs) { bs = score; best = e; }
          }
          this.target = best;
        }
        const bomber = pl.ac.bombs > 0;
        if (bomber) {
          this.mode = 'bomb';
          const base = ctx.bases.filter(b => !b.dead && b.team !== pl.team).sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos))[0];
          const wantAlt = 4200;
          if (base && pl.bombs > 0) {
            const imp = predictImpact(pos, vel, ctx.height, _w);
            const to = _v.set(base.x - pos.x, 0, base.z - pos.z);
            const dist = to.length(); to.normalize();
            aim.copy(to); aim.y = (wantAlt - pos.y) / 3000; aim.normalize();
            const miss = Math.hypot(imp.x - base.x, imp.z - base.z);
            if (miss < 140 && this.bombCd <= 0) { out.bomb = true; this.bombCd = 0.35; }
            out.bay = dist < 9000;
          } else {
            // circle home at altitude
            aim.set(-pos.z, 0, pos.x).normalize(); aim.y = (wantAlt - pos.y) / 3000; aim.normalize();
          }
          throttle = 1;
        } else if (this.target) {
          const t = this.target, tp = t.fl.pos, tv = t.fl.vel;
          const toT = _v.copy(tp).sub(pos), dist = toT.length(); toT.normalize();
          // ---- 4. is someone on my six?
          const chaser = enemies.find(e => { const d = e.fl.pos.distanceTo(pos); if (d > 1300) return false; const fromE = _w.copy(pos).sub(e.fl.pos).normalize(); return fromE.dot(e.fl.fwd(new THREE.Vector3())) > 0.94 && fromE.dot(fwd) > 0.4; });
          if (chaser && chaser !== t && Math.random() < 0.9) {
            this.mode = 'evade';
            const side = Math.sin(this.jink * 0.7) > 0 ? 1 : -1;
            _w.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(side * this.breakSide);
            aim.copy(fwd).addScaledVector(_w, 2.2).add(new THREE.Vector3(0, Math.sin(this.jink * 1.3) * 0.6, 0)).normalize();
            throttle = 1.1;
          } else {
            this.mode = 'attack';
            const lead = dist < 1600 && pl.ac.gun ? solveLead(pos, vel, pl.ac.gun.muzzle, tp, tv, _lead) : null;
            if (lead) aim.copy(lead.dir);
            else aim.copy(tp).addScaledVector(tv, Math.min(3, dist / 400)).sub(pos).normalize();
            // skill: aim wobble
            const wob = (1 - this.skill) * 0.03;
            aim.x += Math.sin(this.jink * 3.1) * wob; aim.y += Math.cos(this.jink * 2.3) * wob; aim.normalize();
            throttle = dist > 2500 ? 1.1 : dist < 500 && toT.dot(fwd) > 0.8 ? 0.75 : 1.0;
            // guns
            const off = Math.acos(Math.max(-1, Math.min(1, fwd.dot(lead ? lead.dir : toT))));
            if (pl.ac.gun && pl.ammo > 0 && lead && dist < 1100 && off < 0.035 + (1 - this.skill) * 0.03) out.fire = true;
            // missiles: the seeker needs the target near the nose for a moment
            const spec = pl.ac.missiles;
            if (pl.missilesLeft > 0 && this.mslCd <= 0 && dist > 500 && dist < spec.range * (t.ac.stealth ? 0.45 : 1) && toT.dot(fwd) > Math.cos(spec.seeker * Math.PI / 180)) {
              this.lockT += dt;
              if (this.lockT > 1.2 - this.skill * 0.5) { out.missile = t; this.mslCd = 5 + Math.random() * 5; this.lockT = 0; }
            } else this.lockT = Math.max(0, this.lockT - dt);
          }
        } else {
          this.mode = 'cruise';
          aim.set(-pos.x, 2500 - pos.y, -pos.z).normalize();
        }
      }
    }
    // stay inside the map
    if (Math.abs(pos.x) > 17000 || Math.abs(pos.z) > 17000) aim.set(-pos.x, 0, -pos.z).normalize();
    out.ctrl = steerTo(fl, aim, out.ctrl || {}, dt);
    out.throttle = throttle;
    return out;
  }
}
