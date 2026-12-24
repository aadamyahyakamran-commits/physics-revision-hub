// Bot brain: perception, aiming with human-like reaction and error, strafing,
// path following over the nav graph and ability use.
const TAU = Math.PI * 2;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const rand = (a, b) => a + Math.random() * (b - a);

const fireOk = b => b.burstT > 0 || b.reactT < 0.08 && b.pauseT <= 0;
export class BotBrain {
  constructor(actor, match, diff) {
    this.a = actor; this.m = match; this.d = diff;
    this.target = null; this.reactT = 0; this.seenT = 0; this.lastSeen = null; this.lastSeenT = -99;
    this.path = null; this.pi = 0; this.goal = null; this.stuckT = 0; this.lastPos = [0, 0, 0];
    this.strafe = 1; this.strafeT = 0; this.burstT = 0; this.pauseT = 0; this.think = Math.random() * 0.1;
    this.err = [0, 0]; this.jumpT = rand(1, 3); this.crouchT = 0; this.abilT = rand(3, 8);
    this.aimHead = Math.random() < diff.burst * 0.6;
    this.inp = { fwd: 0, right: 0, jump: false, crouch: false, yaw: actor.mover.yaw, pitch: 0 };
  }
  enemiesVisible() {
    const a = this.a, eye = a.mover.eye(), out = [];
    for (const e of this.m.actors) {
      if (e === a || e.dead || e.aboard || !this.m.isEnemy(a, e) || e.protect > 0) continue;
      const dx = e.mover.p[0] - eye[0], dz = e.mover.p[2] - eye[2], dist = Math.hypot(dx, dz);
      if (dist > 75) continue;
      const ang = Math.abs(wrap(Math.atan2(-dx, -dz) - a.mover.yaw));
      if (ang > 1.25 && dist > 9 && !(this.target === e)) continue;
      if (this.m.rules?.sightOf && dist > this.m.rules.sightOf(a)) continue;
      const tgt = [e.mover.p[0], e.mover.p[1] + 1.25, e.mover.p[2]];
      if (!this.m.world.los(eye, tgt)) continue;
      out.push({ e, dist });
    }
    out.sort((x, y) => x.dist - y.dist);
    return out;
  }
  open(p, dx, dz, d, now) { if (now < (this.opT || 0) && this.opP === p) return this.opV; this.opT = now + 0.3; this.opP = p; const q = this.a.mover.p; return this.opV = !this.m.world.ray([q[0], q[1] + 0.8, q[2]], [dx / d, 0, dz / d], d) && this.m.world.clearWalk(q, p); }
  // boards across the way: hit them until they give
  smash(dt, inp) {
    const a = this.a, mv = a.mover; this.wallT = (this.wallT || 0) - dt; if (this.wallT <= 0) { this.wallT = 0.16; const h = this.m.world.ray([mv.p[0], mv.p[1] + 1.1, mv.p[2]], [-Math.sin(mv.yaw), 0, -Math.cos(mv.yaw)], 1.25), i = h?.box.panel; this.board = i !== undefined && this.m.walls.P[i].k === 'boards' ? i : -1; }
    if (!(this.board >= 0) || !this.m.walls.solid(this.board)) return false; inp.fwd = 0; inp.right = 0; inp.jump = inp.crouch = inp.sprint = false; inp.pitch *= 0.8; this.stuckT = 0; this.hitT = (this.hitT || 0) - dt; if (this.hitT <= 0) { this.hitT = rand(0.45, 0.8); this.m.quickMelee(a); } return true;
  }
  update(dt) {
    const a = this.a, mv = a.mover, inp = this.inp, now = this.m.time;
    if (a.dead) { inp.fwd = inp.right = 0; inp.jump = false; return inp; }
    if (mv.fly && this.m.rules?.steer) return this.m.rules.steer(a, inp);
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.1;
      const vis = this.enemiesVisible();
      const best = vis[0]?.e || null;
      if (best && best !== this.target) { this.target = best; this.reactT = this.d.react * rand(0.8, 1.35); this.seenT = 0; this.err = [rand(-1, 1) * 0.25, rand(-0.5, 0.5) * 0.15]; this.aimHead = Math.random() < this.d.burst * 0.55; }
      if (!best && this.target) { this.lastSeen = [...this.target.mover.p]; this.lastSeenT = now; this.target = null; this.path = null; }
      if (best) { this.lastSeen = [...best.mover.p]; this.lastSeenT = now; }
      // stuck detection
      const moved = Math.hypot(mv.p[0] - this.lastPos[0], mv.p[2] - this.lastPos[2]);
      this.lastPos = [...mv.p];
      if (!this.target && inp.fwd > 0 && moved < 0.05) this.stuckT += 0.1; else this.stuckT = 0;
    }
    const w = a.weapon(), od = this.m.rules?.order?.(a); a.useWant = false; inp.sprint = false;
    // blades run straight at you, and take the stairs if you're on another floor or they get stuck
    if (this.rush && this.target) { const y = this.target.mover.p[1] - mv.p[1], sp = mv.hspeed(); this.rushS = sp < 1.5 && Math.hypot(this.target.mover.p[0] - mv.p[0], this.target.mover.p[2] - mv.p[2]) > 2.4 ? (this.rushS || 0) + dt : Math.max(0, (this.rushS || 0) - dt * 2); if (this.rushS > 0.5) { this.detourT = now + 1.6; this.rushS = 0; } if (Math.abs(y) > 1.1) this.detourT = Math.max(this.detourT || 0, now + 0.25); }
    if (this.target && !this.target.dead && !(this.rush && this.detourT > now)) {
      const t = this.target;
      this.seenT += dt; this.reactT -= dt;
      const eye = mv.eye();
      const tp = t.mover.p;
      const aimY = tp[1] + (t.mover.crouch || t.mover.slide > 0 ? 0.6 : 1.1) + (this.aimHead ? (t.mover.crouch ? 0.32 : 0.52) : 0);
      // lead a little
      const lead = 0.04;
      const dx = tp[0] + t.mover.v[0] * lead - eye[0], dy = aimY - eye[1], dz = tp[2] + t.mover.v[2] * lead - eye[2];
      const hd = Math.hypot(dx, dz);
      const errShrink = Math.max(0.12, 1 - this.seenT * 1.6);
      const wantYaw = Math.atan2(-dx, -dz) + this.err[0] * this.d.err * 6 * errShrink;
      const wantPitch = Math.atan2(dy, hd) + this.err[1] * this.d.err * 4 * errShrink;
      const k = Math.min(1, this.d.aim * dt);
      inp.yaw = mv.yaw + wrap(wantYaw - mv.yaw) * k;
      inp.pitch = mv.pitch + (wantPitch - mv.pitch) * k;
      const offYaw = Math.abs(wrap(wantYaw - inp.yaw)), offPitch = Math.abs(wantPitch - inp.pitch);
      if (this.rush) { inp.fwd = hd > 1.5 ? 1 : 0; this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(0.4, 1); } inp.right = hd > 5 ? this.strafe * 0.55 : 0; inp.crouch = false; this.jumpT -= dt; inp.jump = false; if (this.jumpT <= 0) { inp.jump = hd > 4 && Math.random() < 0.5; this.jumpT = rand(1.2, 3); } a.wantFire = hd < w.reach + 0.3 && offYaw < 0.6 && this.reactT <= 0; return inp; }
      // combat movement
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(0.35, 1.2); }
      // don't strafe off ledges
      const sy = Math.sin(mv.yaw), cy = Math.cos(mv.yaw);
      const probe = [mv.p[0] + cy * this.strafe * 1.4, mv.p[1] + 0.3, mv.p[2] - sy * this.strafe * 1.4];
      this.probeT = (this.probeT || 0) - dt; const chk = this.probeT <= 0; if (chk) this.probeT = 0.12;
      if (chk && !this.m.world.ray(probe, [0, -1, 0], 3.5)) { this.strafe = -this.strafe; this.strafeT = 0.6; }
      inp.right = hd > 14 && fireOk(this) ? 0 : this.strafe;
      inp.fwd = hd > (this.m.run ? 13 : 28) ? 1 : hd < (this.m.run ? 5 : 9) ? -0.6 : 0;   // in Overrun they keep coming
      if (inp.fwd) { const f = inp.fwd > 0 ? 1 : -1; const pr = [mv.p[0] - sy * f * 1.4, mv.p[1] + 0.3, mv.p[2] - cy * f * 1.4]; if (chk) this.ledge = !this.m.world.ray(pr, [0, -1, 0], 3.5); if (this.ledge) inp.fwd = 0; } else this.ledge = false;
      if (w.id === 'sniper') inp.fwd = hd < 18 ? -1 : 0;
      else if (w.pellets || w.id === 'smg' || w.id === 'hornet') inp.fwd = hd > 7 ? 1 : hd < 3 ? -0.5 : 0;   // close-range guns push in
      // knife fights: anyone within arm's reach gets a quick melee
      this.meleeT = (this.meleeT || 0) - dt;
      if (hd < 2.3 && this.reactT <= 0 && this.meleeT <= 0 && offYaw < 0.5) { this.meleeT = rand(0.6, 1.4); if (Math.random() < 0.55 + this.d.burst * 0.3) this.m.quickMelee(a); }
      this.jumpT -= dt;
      inp.jump = false;
      if (this.jumpT <= 0) { inp.jump = !this.m.rules && this.d.burst > 0.5 && Math.random() < 0.3; this.jumpT = rand(1.2, 3.5); }
      this.crouchT -= dt;
      if (this.crouchT <= 0) { inp.crouch = Math.random() < 0.18 && hd > 10; this.crouchT = rand(0.6, 1.8); }
      // fire control with bursts
      let fire = false;
      if (this.reactT <= 0 && offYaw < 0.06 + 0.5 / Math.max(4, hd) && offPitch < 0.08) {
        if (this.pauseT > 0) this.pauseT -= dt;
        else {
          fire = true;
          this.burstT += dt;
          if (this.burstT > 0.25 + this.d.burst * 0.9) { this.burstT = 0; this.pauseT = rand(0.15, 0.5) * (1.2 - this.d.burst); }
        }
      }
      a.wantFire = fire;
      // abilities
      this.abilT -= dt;
      if (this.abilT <= 0) {
        this.abilT = rand(4, 10);
        const pick = Math.random() < 0.5 ? 'q' : 'e';
        const id = a.agent[pick].id;
        const useful = { heal: a.hp < 60, overshield: true, dash: hd < 25, blink: hd < 30, shock: hd < 25 && hd > 4, smoke: a.hp < 50, wall: a.hp < 70, recon: false, grapple: false, pad: false, fire: hd < 22 && hd > 4, updraft: Math.random() < 0.3 }[id];
        if (useful) this.m.useAbility(a, pick);
      }
      if (a.ammo[w.id] === 0) a.startReload();
    } else {
      a.wantFire = false;
      this.target = null;
      // navigate
      if (od?.hold) { inp.fwd = inp.right = 0; inp.jump = inp.crouch = false; this.path = null; return inp; }
      if (od?.use) { inp.fwd = inp.right = 0; inp.jump = inp.crouch = false; a.useWant = true; if (od.face) { inp.yaw = mv.yaw + wrap(Math.atan2(mv.p[0] - od.face[0], mv.p[2] - od.face[2]) - mv.yaw) * Math.min(1, 9 * dt); inp.pitch *= 0.8; } else inp.yaw = mv.yaw; return inp; }
      if (this.m.walls && this.smash(dt, inp)) return inp;
      const dest = (this.lastSeen && now - this.lastSeenT < (od ? 2.5 : 6)) ? this.lastSeen : od ? od.p : null;
      if (od && od.key !== this.odKey) { this.odKey = od.key; this.path = null; this.pathCd = Math.random() * 0.3; }
      if (od && od.k !== 'loot' && od.k !== 'box' && dest === od.p && Math.hypot(od.p[0] - mv.p[0], od.p[2] - mv.p[2]) < 1.3) {      // in position: watch the ways in
        this.scanT = (this.scanT || 0) - dt; if (this.scanT <= 0) { this.scanT = rand(1.2, 3); let by = mv.yaw, bs = 0; for (let i = 0; i < 6; i++) { const y = Math.random() * TAU, h = this.m.world.ray(mv.eye(), [-Math.sin(y), 0, -Math.cos(y)], 40), d = h ? h.t : 40; if (d > bs) { bs = d; by = y; } } this.scanY = by; }
        inp.yaw = mv.yaw + wrap((this.scanY ?? mv.yaw) - mv.yaw) * Math.min(1, 5 * dt); inp.pitch *= 0.9; inp.fwd = inp.right = 0; inp.jump = false; inp.crouch = this.d.burst > 0.6 && ((a.idx * 7) % 3 === 0); if (a.ammo[w.id] < w.mag * 0.6) a.startReload(); return inp;
      }
      if (od?.p && dest === od.p) {      // the last few metres, or no path from here (a rooftop, say): walk straight at it
        const dx = od.p[0] - mv.p[0], dz = od.p[2] - mv.p[2], d = Math.hypot(dx, dz); this.beeT = (this.beeT || 0) - dt;
        if ((d < 4.5 && Math.abs(od.p[1] - mv.p[1]) < 1.3 && (!this.m.walls || d < 0.5 || this.open(od.p, dx, dz, d, now))) || this.beeT > 0) {
          const y = Math.atan2(-dx, -dz) + (this.dodge || 0); inp.yaw = mv.yaw + wrap(y - mv.yaw) * Math.min(1, 12 * dt); inp.pitch *= 0.9; inp.fwd = Math.abs(wrap(y - mv.yaw)) < 0.8 ? 1 : 0; inp.right = 0; inp.crouch = false; inp.sprint = d > 6; inp.jump = this.stuckT > 0.25; if (this.stuckT > 0.7) { this.stuckT = 0; this.dodge = rand(-1.6, 1.6); } else if (this.dodge) this.dodge *= Math.exp(-dt * 1.2); if (a.ammo[w.id] < w.mag * 0.4) a.startReload(); return inp;
        }
      }
      this.pathCd = (this.pathCd || 0) - dt; if (this.m.run && this.path && now - (this.pathAt || 0) > 2.2 && this.pathCd <= 0) this.path = null;
      if ((!this.path || this.pi >= this.path.length || this.stuckT > 1.2) && this.pathCd <= 0 && this.m.pathBudget > 0) {
        this.pathCd = 0.6; this.m.pathBudget--; this.pathAt = now;
        if (this.stuckT > 1.2) { inp.jump = true; this.stuckT = 0; }
        let goalP = dest;
        if (!goalP) {
          // drift towards likely enemy areas
          const enemies = this.m.actors.filter(e => !e.dead && this.m.isEnemy(a, e));
          const pickE = enemies.length && Math.random() < 0.55 ? enemies[(Math.random() * enemies.length) | 0] : null;
          goalP = pickE ? pickE.mover.p : this.m.world.randomNode().p;
        }
        this.path = this.m.world.path(mv.p, goalP) || null;
        this.pi = 1; if (!this.path && od?.p) { this.beeT = 1.6; return inp; }
        if (!this.path) { const r = this.m.world.randomNode(); this.path = this.m.world.path(mv.p, r.p); this.pi = 1; }
      }
      if (this.path && this.pi < this.path.length) {
        const node = this.path[this.pi];
        const dx = node.p[0] - mv.p[0], dz = node.p[2] - mv.p[2], d = Math.hypot(dx, dz);
        const want = Math.atan2(-dx, -dz);
        inp.yaw = mv.yaw + wrap(want - mv.yaw) * Math.min(1, 12 * dt);
        inp.pitch *= 0.9;
        const off = Math.abs(wrap(want - mv.yaw));
        inp.fwd = off < 0.6 ? 1 : off < 1.2 && d > 2.5 ? 0.6 : 0;      // slow down to turn instead of orbiting the waypoint
        inp.right = 0; inp.sprint = off < 0.4 && !this.m.run;
        inp.crouch = false;
        inp.jump = (!node.walk && node.p[1] - mv.p[1] > 0.65 && d < 2.6) || (this.d.burst > 0.7 && d > 6 && mv.grounded && Math.random() < 0.01);
        if (d < (node.r || (this.m.walls ? 0.85 : 1.25)) || (Math.abs(node.p[1] - mv.p[1]) > 2.5 && d < 1.8)) this.pi++;
      } else { inp.fwd = 0; inp.jump = false; }
      if (a.ammo[w.id] < w.mag * 0.4) a.startReload();
    }
    return inp;
  }
}
