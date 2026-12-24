// Movement shared by the player and bots: snappy ground control, sprint with stamina, slides, mantling
// over ledges, and (island only) skydiving and gliding. Works over boxes and over a terrain heightfield.
export const MV = {
  grav: 21, jump: 7.4, stepH: 0.62, R: 0.38, H: 1.8, HC: 1.15,
  accel: 62, stop: 52, air: 13, slideV: 11, slideDrag: 6.2, mantle: 2.1,
};
// how fast each mode moves. tac: no slides, no tiring, and you can lean
export const PACE = { arena: { run: 6.8, sprint: 9.6, crouch: 3.4 }, breach: { run: 5.0, sprint: 6.9, crouch: 2.5, tac: true }, royale: { run: 6.4, sprint: 9.4, crouch: 3.2 } };

export class Mover {
  constructor(world, pace = PACE.arena) {
    this.world = world; this.pace = pace;
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.crouch = false; this.slide = 0; this.slideCd = 0; this.sprint = false; this.stam = 1; this.stamT = 0; this.winded = false; this.walking = false;
    this.wall = null; this.jumpHeld = false; this.crouchHeld = false; this.mantle = null; this.fly = 0; this.coyote = 0; this.buf = 0;
    this.speedMul = 1; this.airT = 0; this.fallV = 0; this.events = []; this.moveYaw = 0; this.eyeH = 1.62; this.noSprint = false; this.lean = 0;
  }
  height() { return this.crouch || this.slide > 0 ? MV.HC : MV.H; }
  eye() { const l = this.lean * 0.42; return [this.p[0] + Math.cos(this.yaw) * l, this.p[1] + this.eyeH - Math.abs(l) * 0.16, this.p[2] - Math.sin(this.yaw) * l]; }
  hspeed() { const v = this.v; return Math.sqrt(v[0] * v[0] + v[2] * v[2]); }
  blocked(p, h) { return this.world.overlap6(p[0] - MV.R, p[1], p[2] - MV.R, p[0] + MV.R, p[1] + h, p[2] + MV.R); }
  floor(p) { return this.world.hf ? this.world.ground(p[0], p[2]) : -1e9; }

  step(dt, inp) {
    const v = this.v, P = this.pace; this.yaw = inp.yaw; this.pitch = inp.pitch;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); let wx = -sy * inp.fwd + cy * inp.right, wz = -cy * inp.fwd - sy * inp.right; const wl = Math.sqrt(wx * wx + wz * wz), amt = Math.min(1, wl); if (wl > 0) { wx /= wl; wz /= wl; this.moveYaw = Math.atan2(-inp.right, inp.fwd); }
    this.slideCd -= dt; this.buf -= dt; this.coyote -= dt;
    const jumpHit = inp.jump && !this.jumpHeld, crouchHit = inp.crouch && !this.crouchHeld; this.jumpHeld = !!inp.jump; this.crouchHeld = !!inp.crouch; if (jumpHit) this.buf = 0.14;
    if (this.mantle) { this.climb(dt); this.setEye(dt); return; }
    if (this.fly) { this.soar(dt, wx, wz, wl, jumpHit); this.setEye(dt); return; }

    // sprint: needs forward input, stops while you shoot, aim or crouch
    const want = !!inp.sprint && inp.fwd > 0.3 && amt > 0.5 && !inp.crouch && !this.noSprint; if (this.winded && this.stam > 0.3) this.winded = false;
    this.sprint = want && !this.winded && this.slide <= 0 && (this.grounded || this.sprint);
    if (P.tac || inp.lean || this.lean) this.leanBy(dt, inp);
    if (this.sprint && this.grounded && !P.tac) { this.stam -= dt / 7; this.stamT = 0.7; if (this.stam <= 0) { this.stam = 0; this.winded = true; } } else { this.stamT -= dt; if (this.stamT <= 0) this.stam = Math.min(1, this.stam + dt / 3.2); }

    // crouch, or slide when you're moving fast
    if (crouchHit && this.grounded && this.slide <= 0 && this.slideCd <= 0 && !P.tac && this.hspeed() > P.run * this.speedMul * 1.08) {
      const hs = this.hspeed(), k = Math.max(hs, MV.slideV * Math.min(1, this.speedMul)) / hs; v[0] *= k; v[2] *= k; this.slide = 1.25; this.slideCd = 0.55; this.events.push('slide');
    }
    if (!inp.crouch) { if ((this.crouch || this.slide > 0) && !this.blocked(this.p, MV.H)) { this.crouch = false; this.slide = 0; } } else if (this.slide <= 0) this.crouch = true;
    if (this.slide > 0) { this.slide -= dt; if (this.slide <= 0 || this.hspeed() < 3.6) { this.slide = 0; this.crouch = !!inp.crouch || !!this.blocked(this.p, MV.H); } }

    // jump, with a little forgiveness at ledges and just before landing
    if (this.buf > 0 && (this.grounded || this.coyote > 0)) {
      this.buf = 0; this.coyote = 0; v[1] = MV.jump; this.grounded = false; this.events.push('jump'); if (this.slide > 0) { this.slide = 0; if (!this.blocked(this.p, MV.H)) this.crouch = false; }
    }

    if (this.grounded && this.slide > 0) {
      const hs = this.hspeed() || 1, ns = Math.max(0, hs - MV.slideDrag * dt) / hs; v[0] *= ns; v[2] *= ns; v[0] += wx * amt * 5 * dt; v[2] += wz * amt * 5 * dt;
      const n = this.world.hf?.normal(this.p[0], this.p[2]); if (n && n[1] < 0.985) { v[0] += n[0] * 26 * dt; v[2] += n[2] * 26 * dt; if (n[0] * v[0] + n[2] * v[2] > 0) this.slide = Math.max(this.slide, 0.25); }      // downhill keeps going
    } else if (this.grounded) {
      const sp = (this.crouch ? P.crouch : this.sprint ? P.sprint : P.run) * this.speedMul * amt * (this.world.waterY !== undefined && this.p[1] < this.world.waterY - 0.45 ? 0.65 : 1), back = inp.fwd < -0.2 ? 0.88 : 1; let tx = wx * sp * back, tz = wz * sp * back;
      toward(v, tx, tz, (wl > 0 ? MV.accel : MV.stop) * dt);
    } else if (wl > 0) {      // in the air you steer, but never gain speed
      const hs = this.hspeed(), cap = Math.max(hs, P.run * this.speedMul); v[0] += wx * MV.air * dt; v[2] += wz * MV.air * dt; const ns = this.hspeed(); if (ns > cap) { v[0] *= cap / ns; v[2] *= cap / ns; }
    }
    v[1] -= MV.grav * dt; if (v[1] < -42) v[1] = -42; this.fallV = v[1];
    const hs = this.hspeed(); if (hs > 26) { v[0] *= 26 / hs; v[2] *= 26 / hs; }
    this.move(dt, inp, wx, wz, wl); this.setEye(dt);
  }
  leanBy(dt, inp) {      // peek round a corner; a wall beside you stops you leaning into it
    let t = this.sprint || !this.grounded ? 0 : inp.lean || 0; if (t) { const c = Math.cos(this.yaw) * t, s = -Math.sin(this.yaw) * t, h = this.world.ray([this.p[0], this.p[1] + this.eyeH, this.p[2]], [c, 0, s], 0.62); if (h) t *= Math.max(0, (h.t - 0.2) / 0.42); } this.lean += (t - this.lean) * Math.min(1, dt * 11); if (Math.abs(this.lean) < 0.004) this.lean = 0;
  }
  setEye(dt) { const e = this.crouch || this.slide > 0 ? 1.0 : 1.62; this.eyeH += (e - this.eyeH) * Math.min(1, dt * 14); }

  move(dt, inp, wx, wz, wl) {
    const p = this.p, v = this.v, w = this.world, h = this.height(), was = this.grounded, hf = w.hf, y0 = hf ? w.ground(p[0], p[2]) : 0; let hitBox = null;
    for (const a of [0, 2]) {
      const old = p[a]; p[a] += v[a] * dt; if (hf) { const g = w.ground(p[0], p[2]), run = Math.abs(p[a] - old); if (g > p[1] + 0.02 && g - Math.max(y0, p[1] - 0.05) > run * 1.35 + 0.01) { p[a] = old; v[a] = 0; continue; } }
      const hit = this.blocked(p, h); if (!hit) continue;
      if (was || this.airT < 0.12) { const up = hit.max[1] - p[1]; if (up > 0 && up <= MV.stepH) { const q = [p[0], hit.max[1] + 0.01, p[2]]; if (!this.blocked(q, h)) { p[1] = q[1]; continue; } } }
      p[a] = old; hitBox = { hit, a, s: Math.sign(v[a]) }; v[a] = 0;
    }
    // grab the ledge when you jump at something you can't step onto
    if (hitBox && !was && wl > 0 && (inp.jump || v[1] < 1) && this.airT > 0.05 && !hitBox.hit.noclimb) {
      const { hit, a, s } = hitBox, into = (a ? wz : wx) * s, top = hit.max[1], up = top - p[1];
      if (into > 0.45 && up > 0.25 && up <= MV.mantle) { const q = [p[0], top + 0.02, p[2]]; q[a] += s * 0.62; if (!this.blocked(q, MV.HC)) { this.mantle = { t: 0, d: 0.2 + up * 0.12, a: [...p], b: q }; this.events.push('mantle'); this.slide = 0; v[0] = v[1] = v[2] = 0; return; } }
    }
    p[1] += v[1] * dt; this.grounded = false; const hitY = this.blocked(p, h);
    if (hitY) { if (v[1] <= 0) { p[1] = hitY.max[1] + 0.001; this.grounded = true; } else p[1] = hitY.min[1] - h - 0.001; v[1] = 0; }
    else if (was && v[1] <= 0) { const hb = this.blocked([p[0], p[1] - 0.3, p[2]], h); if (hb && hb.max[1] <= p[1] + 0.01) { p[1] = hb.max[1] + 0.001; this.grounded = true; v[1] = 0; } }
    if (hf) { const g = w.ground(p[0], p[2]); if (p[1] <= g || (was && v[1] <= 0 && !this.grounded && p[1] - g < 0.45)) { p[1] = g; this.grounded = true; if (v[1] < 0) v[1] = 0; } }
    if (this.grounded) { if (!was && this.airT > 0.3) this.events.push('land'); this.airT = 0; } else { if (was && v[1] <= 0) this.coyote = 0.1; this.airT += dt; }
    if (this.grounded) for (const pad of w.def.pads) if (Math.abs(p[1] - pad.p[1]) < 0.6 && Math.hypot(p[0] - pad.p[0], p[2] - pad.p[2]) < 1.5) { v[0] = pad.v[0]; v[1] = pad.v[1]; v[2] = pad.v[2]; p[1] += 0.05; this.grounded = false; this.slide = 0; this.events.push('pad'); }
  }
  climb(dt) {
    const m = this.mantle; m.t += dt; const k = Math.min(1, m.t / m.d), y = Math.min(1, k * 1.5), f = Math.max(0, (k - 0.45) / 0.55); this.p[1] = m.a[1] + (m.b[1] - m.a[1]) * (1 - (1 - y) * (1 - y)); this.p[0] = m.a[0] + (m.b[0] - m.a[0]) * f; this.p[2] = m.a[2] + (m.b[2] - m.a[2]) * f;
    if (k >= 1) { this.mantle = null; const L = m.d * 1.6; this.v = [(m.b[0] - m.a[0]) / L * 1.6, 0, (m.b[2] - m.a[2]) / L * 1.6]; this.grounded = true; this.airT = 0; this.crouch = !!this.blocked(this.p, MV.H); }
  }
  // 1 = falling from the drop ship, 2 = glider open
  soar(dt, wx, wz, wl, jump) {
    const p = this.p, v = this.v, g = Math.max(this.floor(p), this.world.waterY ?? -1e9), alt = p[1] - g, dive = this.fly === 1; if (dive && (alt < 34 || (jump && alt < 120))) { this.fly = 2; this.events.push('glide'); }
    const sp = dive ? 17 : 13.5, k = Math.min(1, dt * (dive ? 2.2 : 2.6)), down = dive ? -24 - Math.max(0, -this.pitch) * 14 : -5.2 - Math.max(0, -this.pitch) * 3.5; v[0] += ((wl > 0 ? wx * sp : 0) - v[0]) * k; v[2] += ((wl > 0 ? wz * sp : 0) - v[2]) * k; v[1] += (down - v[1]) * Math.min(1, dt * (dive ? 1.4 : 5));
    for (const a of [0, 2]) { const o = p[a]; p[a] += v[a] * dt; if (this.blocked(p, MV.H)) { p[a] = o; v[a] = 0; } } p[1] += v[1] * dt; const hb = this.blocked(p, MV.H), gy = this.floor(p);
    if (hb && hb.max[1] - p[1] < 1.2) { p[1] = hb.max[1] + 0.001; this.landFly(); } else if (hb) { p[1] -= v[1] * dt; } else if (p[1] <= gy) { p[1] = gy; this.landFly(); } this.grounded = !this.fly;
  }
  landFly() { this.fly = 0; this.v[1] = 0; this.airT = 0; this.grounded = true; this.events.push('land'); }
}
function toward(v, tx, tz, max) { const dx = tx - v[0], dz = tz - v[2], d = Math.sqrt(dx * dx + dz * dz); if (d <= max || d < 1e-6) { v[0] = tx; v[2] = tz; } else { v[0] += dx / d * max; v[2] += dz / d * max; } }
