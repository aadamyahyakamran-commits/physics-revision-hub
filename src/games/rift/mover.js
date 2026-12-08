// Movement shared by the player and bots: Source-style air strafing + auto bunny-hop,
// slides, wall-runs, double jump and step-up on stairs.
export const MV = {
  grav: 22, jump: 7.4, djump: 6.8, run: 8.2, crouch: 3.6, accel: 12, airAccel: 80, airCap: 1.1,
  friction: 7.5, stop: 3, maxH: 26, slideBoost: 4.2, slideFric: 0.55, stepH: 0.62,
  R: 0.4, H: 1.8, HC: 1.05,
};

export class Mover {
  constructor(world) {
    this.world = world;
    this.p = [0, 0, 0]; this.v = [0, 0, 0];
    this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.crouch = false; this.slide = 0; this.slideCd = 0;
    this.wall = null; this.wallT = 0; this.wallCd = 0; this.jumps = 1; this.jumpHeld = false;
    this.speedMul = 1; this.landed = 0; this.airT = 0; this.events = [];
  }
  height() { return this.crouch || this.slide > 0 ? MV.HC : MV.H; }
  eye() { return [this.p[0], this.p[1] + (this.crouch || this.slide > 0 ? 0.92 : 1.62), this.p[2]]; }
  hspeed() { return Math.hypot(this.v[0], this.v[2]); }
  aabb(p = this.p, h = this.height()) { return [[p[0] - MV.R, p[1], p[2] - MV.R], [p[0] + MV.R, p[1] + h, p[2] + MV.R]]; }
  blocked(p, h) { const [a, b] = this.aabb(p, h); return this.world.overlaps(a, b); }

  step(dt, inp) {
    const v = this.v;
    this.yaw = inp.yaw; this.pitch = inp.pitch;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // forward = -z rotated by yaw
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let wx = fx * inp.fwd + rx * inp.right, wz = fz * inp.fwd + rz * inp.right;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    this.slideCd -= dt; this.wallCd -= dt;

    // crouch / slide
    const wantCrouch = !!inp.crouch;
    if (wantCrouch && !this.crouch && this.slide <= 0) {
      if (this.grounded && this.hspeed() > 6 && this.slideCd <= 0) {
        this.slide = 1.05; this.slideCd = 1.1;
        const hs = this.hspeed();
        const k = (hs + MV.slideBoost) / hs; v[0] *= k; v[2] *= k;
        this.events.push('slide');
      }
    }
    if (!wantCrouch) {
      if (this.crouch || this.slide > 0) {
        // stand up only if there's room
        if (!this.blocked(this.p, MV.H)) { this.crouch = false; this.slide = 0; }
      }
    } else if (this.slide <= 0) this.crouch = true;
    if (this.slide > 0) { this.slide -= dt; if (this.slide <= 0 || this.hspeed() < 4) { this.slide = 0; this.crouch = wantCrouch; } }

    // jumping (auto bunny-hop while held)
    const jumpPressed = inp.jump && !this.jumpHeld;
    this.jumpHeld = !!inp.jump;
    if (this.wall && jumpPressed) {
      const n = this.wall.n;
      v[0] += n[0] * 7.5; v[2] += n[2] * 7.5; v[1] = MV.jump * 1.02;
      this.wall = null; this.wallCd = 0.35; this.jumps = 1; this.events.push('walljump');
    } else if (this.grounded && inp.jump) {
      v[1] = MV.jump; this.grounded = false; this.events.push('jump');
      if (this.slide > 0) { this.slide = 0; this.crouch = false; } // slide-hop keeps momentum
    } else if (!this.grounded && jumpPressed && this.jumps > 0) {
      this.jumps--; v[1] = MV.djump; this.events.push('djump');
      // double jump lets you redirect a little
      if (wl > 0) { const hs = this.hspeed(); const nx = v[0] * 0.55 + wx * hs * 0.45, nz = v[2] * 0.55 + wz * hs * 0.45; const nl = Math.hypot(nx, nz) || 1; v[0] = nx / nl * hs; v[2] = nz / nl * hs; }
    }

    if (this.grounded) {
      // friction (skipped while sliding)
      const sp = this.hspeed();
      if (sp > 0) {
        const fr = this.slide > 0 ? MV.slideFric : MV.friction;
        const drop = Math.max(sp, MV.stop) * fr * dt;
        const ns = Math.max(0, sp - drop) / sp; v[0] *= ns; v[2] *= ns;
      }
      if (this.slide <= 0) {
        const wish = (this.crouch ? MV.crouch : MV.run) * this.speedMul;
        accelerate(v, wx, wz, wl > 0 ? wish : 0, MV.accel, dt);
      }
    } else if (this.wall) {
      // wall-run: hug the wall, fall slowly
      this.wallT += dt;
      v[1] = Math.max(v[1] - MV.grav * 0.12 * dt, -1.2);
      if (v[1] > 2) v[1] -= MV.grav * dt;
      const n = this.wall.n;
      const into = v[0] * n[0] + v[2] * n[2];
      v[0] -= n[0] * into; v[2] -= n[2] * into;
      const hs = this.hspeed();
      if (hs < 11 * this.speedMul) { const k = (hs + 6 * dt) / (hs || 1); v[0] *= k; v[2] *= k; }
      if (this.wallT > 1.7 || inp.fwd <= 0 || hs < 4) { this.wall = null; this.wallCd = 0.4; }
    } else {
      accelerateAir(v, wx, wz, wl > 0 ? MV.run * this.speedMul : 0, dt);
    }
    if (!this.wall) v[1] -= MV.grav * dt;
    // cap horizontal speed
    const hs = this.hspeed();
    if (hs > MV.maxH) { v[0] *= MV.maxH / hs; v[2] *= MV.maxH / hs; }

    this.move(dt, inp, fx, fz);
  }

  move(dt, inp, fx, fz) {
    const p = this.p, v = this.v, w = this.world;
    const h = this.height();
    const wasGrounded = this.grounded;
    // X then Z with step-up
    for (const a of [0, 2]) {
      const old = p[a];
      p[a] += v[a] * dt;
      const hit = this.blocked(p, h);
      if (hit) {
        // try stepping up
        if (wasGrounded || this.airT < 0.15) {
          const up = hit.max[1] - p[1];
          if (up > 0 && up <= MV.stepH) {
            const q = [p[0], hit.max[1] + 0.01, p[2]];
            if (!this.blocked(q, h)) { p[1] = q[1]; continue; }
          }
        }
        p[a] = old;
        // wall-run check
        if (!this.grounded && a !== 1 && this.wallCd <= 0 && !this.wall && inp.fwd > 0 && this.hspeed() > 6.5 && hit.max[1] - hit.min[1] > 2.2) {
          const n = [0, 0, 0]; n[a] = v[a] > 0 ? -1 : 1;
          // only if running roughly along the wall
          const along = Math.abs(fx * n[2] - fz * n[0]);
          if (along > 0.35) { this.wall = { n, box: hit }; this.wallT = 0; this.jumps = 1; if (v[1] < 0) v[1] = 0; this.events.push('wallrun'); }
        }
        v[a] = 0;
      }
    }
    // start a wall-run when a tall wall is right beside us mid-air
    if (!this.grounded && !this.wall && this.wallCd <= 0 && inp.fwd > 0 && this.hspeed() > 6.5 && this.airT > 0.08) {
      for (const [ax, sgn] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
        const q = [p[0], p[1] + 0.2, p[2]]; q[ax] += sgn * 0.45;
        const hb = this.blocked(q, h - 0.4);
        if (!hb || hb.max[1] - hb.min[1] < 2.2 || hb.max[1] < p[1] + 1.2) continue;
        const n = [0, 0, 0]; n[ax] = -sgn;
        const along = Math.abs(fx * n[2] - fz * n[0]);
        if (along < 0.35) continue;
        this.wall = { n, box: hb }; this.wallT = 0; this.jumps = 1; if (v[1] < 0) v[1] = 0; this.events.push('wallrun');
        break;
      }
    }
    // keep wall-run only while still touching the wall
    if (this.wall) {
      const n = this.wall.n, probe = [p[0] - n[0] * 0.5, p[1] + 0.2, p[2] - n[2] * 0.5];
      if (!this.blocked(probe, h - 0.4)) { this.wall = null; this.wallCd = 0.2; }
    }
    // Y
    p[1] += v[1] * dt;
    const hitY = this.blocked(p, h);
    this.grounded = false;
    if (hitY) {
      if (v[1] <= 0) {
        p[1] = hitY.max[1] + 0.001;
        if (!wasGrounded && this.airT > 0.25) this.events.push('land');
        this.grounded = true; this.jumps = 1; this.wall = null;
      } else p[1] = hitY.min[1] - h - 0.001;
      v[1] = 0;
    } else if (wasGrounded && v[1] <= 0) {
      // stick to ground when walking down steps
      const q = [p[0], p[1] - 0.3, p[2]];
      const hb = this.blocked(q, h);
      if (hb && hb.max[1] <= p[1] + 0.01) { p[1] = hb.max[1] + 0.001; this.grounded = true; v[1] = 0; }
    }
    this.airT = this.grounded ? 0 : this.airT + dt;
    // jump pads
    if (this.grounded) for (const pad of w.def.pads) {
      if (Math.abs(p[1] - pad.p[1]) < 0.6 && Math.hypot(p[0] - pad.p[0], p[2] - pad.p[2]) < 1.5) {
        v[0] = pad.v[0]; v[1] = pad.v[1]; v[2] = pad.v[2]; p[1] += 0.05; this.grounded = false; this.jumps = 1; this.events.push('pad');
      }
    }
  }
}

function accelerate(v, wx, wz, wish, accel, dt) {
  const cur = v[0] * wx + v[2] * wz;
  const add = wish - cur;
  if (add <= 0) return;
  const a = Math.min(accel * wish * dt, add);
  v[0] += a * wx; v[2] += a * wz;
}
function accelerateAir(v, wx, wz, wish, dt) {
  if (!wish) return;
  const cur = v[0] * wx + v[2] * wz;
  const add = Math.min(wish, MV.airCap) - cur;
  if (add <= 0) return;
  const a = Math.min(MV.airAccel * wish * dt * 0.1, add);
  v[0] += a * wx; v[2] += a * wz;
}
