// Fighter-style HUD on a 2D canvas: gun cross, flight-path marker, mouse-aim circle, pitch ladder,
// heading tape, speed/altitude boxes, target boxes with distance, lead pipper, lock diamond,
// off-screen arrows, hit markers, missile warning, radar.
import * as THREE from 'three';

const C = '#c8f7ff', R = '#ff4b55', Y = '#ffd23a', B = '#5ab8ff', SH = 'rgba(0,10,20,0.65)';
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _c0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _d1 = new THREE.Vector3();
const DEG = 180 / Math.PI;

export class Hud {
  constructor(canvas) { this.cv = canvas; this.x = canvas.getContext('2d'); this.W = 1; this.H = 1; }
  resize(w, h) { const d = Math.min(2, devicePixelRatio || 1); this.cv.width = w * d; this.cv.height = h * d; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.W = w; this.H = h; this.d = d; }
  // world point -> screen px, or null if behind the camera
  proj(cam, p, out = {}) {
    _v.copy(p).applyMatrix4(cam.matrixWorldInverse);
    if (_v.z > -1) return null;
    _v.applyMatrix4(cam.projectionMatrix);
    out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; return out;
  }
  text(s, x, y, col = C, size = 13, align = 'center', bold = true) {
    const g = this.x; g.font = `${bold ? '700 ' : ''}${size}px "Space Grotesk", system-ui, sans-serif`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = SH; g.fillText(s, x + 1, y + 1); g.fillStyle = col; g.fillText(s, x, y);
  }
  line(pts, col = C, w = 1.6, shadow = true) {
    const g = this.x;
    const draw = () => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };
    if (shadow) { g.strokeStyle = SH; g.lineWidth = w + 2; draw(); }
    g.strokeStyle = col; g.lineWidth = w; draw();
  }
  circle(x, y, r, col = C, w = 1.6, fill = null) {
    const g = this.x; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    g.strokeStyle = SH; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  }

  draw(st) {
    const g = this.x, W = this.W, H = this.H, cam = st.camera, me = st.me;
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, W, H);
    if (!me || st.hidden) return;
    const fl = me.fl, cx = W / 2, cy = H / 2;
    const s = Math.min(W, H) / 800;          // HUD scale
    const p = {};

    if (!me.dead) {
      // ---- pitch ladder: lines at fixed pitch angles along the current heading
      const hd = fl.heading();
      _u.set(Math.sin(hd), 0, -Math.cos(hd)); _r.set(Math.cos(hd), 0, Math.sin(hd));
      g.globalAlpha = 0.55;
      for (let a = -60; a <= 60; a += 10) {
        const t = a / DEG; _d1.copy(_u).multiplyScalar(Math.cos(t)).y = Math.sin(t);
        _c0.copy(cam.position).addScaledVector(_d1, 2000);
        const L = this.proj(cam, _p1.copy(_c0).addScaledVector(_r, a === 0 ? -520 : -230), {}), Rr = this.proj(cam, _p1.copy(_c0).addScaledVector(_r, a === 0 ? 520 : 230), {});
        if (!L || !Rr) continue;
        const gap = a === 0 ? 0.18 : 0.32;
        const mx = (L.x + Rr.x) / 2, my = (L.y + Rr.y) / 2;
        if (Math.abs(my - cy) > H * 0.42 || Math.abs(mx - cx) > W * 0.4) continue;
        const ax = L.x + (Rr.x - L.x) * (0.5 - gap), ay = L.y + (Rr.y - L.y) * (0.5 - gap), bx = L.x + (Rr.x - L.x) * (0.5 + gap), by = L.y + (Rr.y - L.y) * (0.5 + gap);
        if (a < 0) g.setLineDash([7, 5]);
        this.line([L.x, L.y, ax, ay], C, a === 0 ? 2 : 1.3); this.line([bx, by, Rr.x, Rr.y], C, a === 0 ? 2 : 1.3);
        g.setLineDash([]);
        if (a !== 0) { this.text(Math.abs(a) + '', L.x - 14, L.y, C, 11); this.text(Math.abs(a) + '', Rr.x + 14, Rr.y, C, 11); }
      }
      g.globalAlpha = 1;

      // ---- gun cross (where the guns converge) + flight path marker
      const gc = this.proj(cam, _v.copy(fl.pos).addScaledVector(fl.fwd(_w), 600), p);
      let gx = cx, gy = cy;
      if (gc) { gx = gc.x; gy = gc.y; const r = 12 * s + 6; this.line([gx - r * 2, gy, gx - r, gy]); this.line([gx + r, gy, gx + r * 2, gy]); this.line([gx, gy - r * 2, gx, gy - r]); this.line([gx, gy + r, gx, gy + r * 1.6]); this.circle(gx, gy, 2, C, 2, C); }
      const fpm = this.proj(cam, _v.copy(fl.pos).addScaledVector(_w.copy(fl.vel).normalize(), 1000), {});
      if (fpm) { this.circle(fpm.x, fpm.y, 7, C, 1.6); this.line([fpm.x - 18, fpm.y, fpm.x - 7, fpm.y]); this.line([fpm.x + 7, fpm.y, fpm.x + 18, fpm.y]); this.line([fpm.x, fpm.y - 7, fpm.x, fpm.y - 14]); }
      // ---- mouse aim circle
      if (st.mouseAim) { const ma = this.proj(cam, _v.copy(cam.position).addScaledVector(st.aimDir, 2000), {}); if (ma) { this.circle(ma.x, ma.y, 14, 'rgba(200,247,255,0.85)', 1.6); this.circle(ma.x, ma.y, 2, C, 1, C); } }

      // ---- targets
      let pip = null;
      for (const t of st.planes) {
        if (t === me || t.dead || !t.vis.root.visible) continue;
        const enemy = t.team !== me.team, d = t.fl.pos.distanceTo(fl.pos);
        const sp = this.proj(cam, t.fl.pos, {});
        const col = enemy ? R : B;
        const on = sp && sp.x > 10 && sp.x < W - 10 && sp.y > 10 && sp.y < H - 10;
        if (on) {
          if (enemy) {
            const r = Math.max(14, Math.min(70, 9000 / Math.max(80, d))) * (0.8 + s * 0.2);
            const k = r * 0.45;
            this.line([sp.x - r, sp.y - r + k, sp.x - r, sp.y - r, sp.x - r + k, sp.y - r], col, 2); this.line([sp.x + r - k, sp.y - r, sp.x + r, sp.y - r, sp.x + r, sp.y - r + k], col, 2);
            this.line([sp.x - r, sp.y + r - k, sp.x - r, sp.y + r, sp.x - r + k, sp.y + r], col, 2); this.line([sp.x + r - k, sp.y + r, sp.x + r, sp.y + r, sp.x + r, sp.y + r - k], col, 2);
            this.text((d / 1000).toFixed(1) + ' km', sp.x, sp.y + r + 11, col, 11);
            if (d < 2500) this.text(t.name, sp.x, sp.y - r - 10, col, 11);
            // hp sliver
            if (t.hp < t.ac.hp) { g.fillStyle = SH; g.fillRect(sp.x - r, sp.y + r + 20, r * 2, 4); g.fillStyle = col; g.fillRect(sp.x - r, sp.y + r + 20, r * 2 * Math.max(0, t.hp / t.ac.hp), 4); }
            if (t === st.lockTarget) {
              const lk = st.lockT;
              const rr = r + 8 + (1 - Math.min(1, lk)) * 40;
              g.save(); g.translate(sp.x, sp.y); g.rotate(Math.PI / 4); g.strokeStyle = lk >= 1 ? Y : 'rgba(255,210,58,0.7)'; g.lineWidth = lk >= 1 ? 3 : 1.5; g.strokeRect(-rr * 0.72, -rr * 0.72, rr * 1.44, rr * 1.44); g.restore();
              this.text(lk >= 1 ? 'LOCK' : 'LOCKING', sp.x, sp.y - r - 26, Y, 12);
            }
          } else {
            this.line([sp.x - 8, sp.y - 6, sp.x, sp.y + 2, sp.x + 8, sp.y - 6], col, 2);
            this.text(t.name, sp.x, sp.y - 16, col, 11, 'center', false);
          }
        } else if (enemy && d < 6000) {
          // off-screen arrow on a ring around the centre
          _v.copy(t.fl.pos).applyMatrix4(cam.matrixWorldInverse);
          const a = Math.atan2(-_v.y, _v.x), rr = Math.min(W, H) * 0.42;
          const ax = cx + Math.cos(a) * rr, ay = cy + Math.sin(a) * rr;
          g.save(); g.translate(ax, ay); g.rotate(a);
          g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -10); g.lineTo(-3, 0); g.lineTo(-8, 10); g.closePath();
          g.fillStyle = SH; g.fill(); g.fillStyle = col; g.globalAlpha = Math.max(0.35, 1 - d / 6000); g.fill(); g.restore(); g.globalAlpha = 1;
          this.text((d / 1000).toFixed(1), ax - Math.cos(a) * 24, ay - Math.sin(a) * 24, col, 10);
        }
        if (enemy && t === st.gunTarget && st.lead) pip = st.lead;
      }
      // ---- lead pipper: put the gun cross on it and fire
      if (pip) {
        const lp = this.proj(cam, pip, {});
        if (lp) {
          const onTgt = Math.hypot(lp.x - gx, lp.y - gy) < 16 * s + 10;
          this.circle(lp.x, lp.y, 11 * s + 5, onTgt ? Y : R, onTgt ? 3 : 2);
          this.circle(lp.x, lp.y, 2.5, onTgt ? Y : R, 1, onTgt ? Y : R);
          if (onTgt) this.text('FIRE', lp.x + 30 * s + 16, lp.y, Y, 13, 'left');
        }
      }
      // ---- hit marker
      if (st.hitT > 0) {
        const a = Math.min(1, st.hitT / 0.15), k = 10 + (1 - a) * 6, col = st.killT > 0 ? Y : '#ffffff';
        g.globalAlpha = a;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.line([gx + sx * k, gy + sy * k, gx + sx * (k + 9), gy + sy * (k + 9)], col, st.killT > 0 ? 3.5 : 2.5);
        g.globalAlpha = 1;
      }

      // ---- heading tape
      const hdg = ((hd * DEG) % 360 + 360) % 360, tw = Math.min(420, W * 0.4), ty = 34;
      g.save(); g.beginPath(); g.rect(cx - tw / 2, ty - 16, tw, 34); g.clip();
      for (let a = Math.floor((hdg - 40) / 5) * 5; a <= hdg + 40; a += 5) {
        const x = cx + (a - hdg) / 40 * tw / 2, m = ((a % 360) + 360) % 360;
        this.line([x, ty + 6, x, ty + (m % 10 === 0 ? -2 : 2)], C, 1.2);
        if (m % 30 === 0) this.text(({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' })[m] || String(m / 10).padStart(2, '0'), x, ty - 9, C, 11);
      }
      g.restore();
      this.line([cx, ty + 9, cx - 5, ty + 15, cx + 5, ty + 15, cx, ty + 9], C, 1.5);

      // ---- speed + altitude boxes beside the centre
      const bx = Math.max(90, cx - 230 * s - 80), by = cy;
      const kmh = Math.round(fl.speed * 3.6), alt = Math.round(fl.pos.y);
      const box = (x, y, val, lab, align, col = C) => {
        g.fillStyle = 'rgba(4,14,24,0.45)'; g.strokeStyle = col; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(x - 44, y - 16, 88, 32, 6); g.fill(); g.stroke();
        this.text(val, x, y + 1, col, 18); this.text(lab, x, y + 26, col, 10, 'center', false);
      };
      box(bx, by, kmh, me.fl.boost ? 'KM/H  BOOST' : 'KM/H', 'right', fl.stall > 0 ? R : me.fl.boost ? Y : C);
      box(W - bx, by, alt, 'ALT M', 'left', st.terrainWarn ? R : C);
      this.text('G ' + fl.g.toFixed(1), bx, by - 34, fl.g > 7 ? Y : C, 12);
      this.text((st.vs >= 0 ? '+' : '') + Math.round(st.vs) + ' m/s', W - bx, by - 34, C, 11, 'center', false);

      // ---- weapons panel (bottom left)
      const px = 22, py = H - 22;
      g.fillStyle = 'rgba(4,14,24,0.5)'; g.beginPath(); g.roundRect(px - 8, py - 104, 228, 112, 10); g.fill();
      // hp
      this.text('HULL', px, py - 88, C, 11, 'left'); g.fillStyle = '#ffffff22'; g.fillRect(px + 46, py - 93, 160, 9);
      const hpk = Math.min(1, Math.max(0, me.hp / me.ac.hp)); g.fillStyle = hpk > 0.5 ? '#6dffb0' : hpk > 0.25 ? Y : R; g.fillRect(px + 46, py - 93, 160 * hpk, 9);
      // gun heat
      this.text('GUN', px, py - 66, me.overheat > 0 ? R : C, 11, 'left'); g.fillStyle = '#ffffff22'; g.fillRect(px + 46, py - 71, 160, 9);
      g.fillStyle = me.overheat > 0 ? R : me.heat > 0.75 ? '#ff9a3a' : '#ffc96a'; g.fillRect(px + 46, py - 71, 160 * me.heat, 9);
      if (me.overheat > 0) this.text('OVERHEAT', px + 126, py - 66, '#fff', 10);
      // missiles: one icon per missile, refilling ones show progress
      this.text('MSL', px, py - 44, C, 11, 'left');
      for (let i = 0; i < me.ac.msl.n; i++) {
        const x = px + 50 + i * 26, have = i < me.msl;
        g.fillStyle = have ? '#ffffff' : '#ffffff25'; g.fillRect(x, py - 47, 20, 6);
        if (i === me.msl && me.mslReload > 0) { g.fillStyle = '#ffffff70'; g.fillRect(x, py - 47, 20 * (1 - me.mslReload / me.ac.msl.reload), 6); }
      }
      this.text('FLR', px, py - 22, C, 11, 'left');
      for (let i = 0; i < me.ac.flares; i++) { g.fillStyle = i < me.flares ? '#ffd23a' : '#ffffff25'; g.beginPath(); g.arc(px + 56 + i * 18, py - 22, 5, 0, 7); g.fill(); }
      // throttle
      this.text('THR', px + 150, py - 22, C, 11, 'left');
      g.fillStyle = '#ffffff22'; g.fillRect(px + 178, py - 40, 8, 34);
      const thr = fl.boost ? 1 : fl.brake ? 0.05 : fl.throttle * 0.85; g.fillStyle = fl.boost ? '#ff8a3a' : C; g.fillRect(px + 178, py - 6 - 34 * thr, 8, 34 * thr);

      // ---- warnings
      if (st.warn) {
        const blink = (performance.now() / 160 | 0) % 2;
        if (blink) this.text('MISSILE', cx, cy - 150 * s - 20, R, 30);
        if (st.warnDir) { const wp = st.warnDir; const a = Math.atan2(wp.y, wp.x); g.save(); g.translate(cx + Math.cos(a) * 120, cy + Math.sin(a) * 120); g.rotate(a); g.fillStyle = R; g.beginPath(); g.moveTo(22, 0); g.lineTo(-10, -14); g.lineTo(-10, 14); g.fill(); g.restore(); }
      }
      if (st.terrainWarn && (performance.now() / 200 | 0) % 2) this.text('PULL UP', cx, cy + 120 * s + 40, R, 26);
      else if (fl.stall > 0.2) this.text('STALL', cx, cy + 120 * s + 40, Y, 22);
      if (me.overheat > 0) this.text('GUNS OVERHEATED', cx, cy + 90 * s + 30, R, 14);
      if (st.lockTarget && st.lockT >= 1) this.text('MISSILE READY  [RMB]', cx, cy + 90 * s + 50, Y, 13);
      if (st.outOfBounds) this.text('LEAVING THE COMBAT AREA - TURN BACK', cx, cy - 110 * s - 40, Y, 16);
    }

    // ---- radar (bottom right)
    const rr = 74, rx = W - rr - 22, ry = H - rr - 22, range = 6000;
    g.fillStyle = 'rgba(4,14,24,0.55)'; g.beginPath(); g.arc(rx, ry, rr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(200,247,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(rx, ry, rr * 0.5, 0, 7); g.stroke(); g.beginPath(); g.arc(rx, ry, rr, 0, 7); g.stroke();
    const hd = fl.heading();
    for (const t of st.planes) {
      if (t === me || t.dead) continue;
      const dx = t.fl.pos.x - fl.pos.x, dz = t.fl.pos.z - fl.pos.z;
      const lx = dx * Math.cos(hd) + dz * Math.sin(hd), lz = -dx * Math.sin(hd) + dz * Math.cos(hd);
      let x = lx / range * rr, y = lz / range * rr; const m = Math.hypot(x, y); if (m > rr - 4) { x *= (rr - 4) / m; y *= (rr - 4) / m; }
      g.fillStyle = t.team !== me.team ? R : B; g.beginPath(); g.arc(rx + x, ry + y, t === st.lockTarget ? 4.5 : 3.2, 0, 7); g.fill();
    }
    for (const m of st.missileList) {
      const dx = m.pos.x - fl.pos.x, dz = m.pos.z - fl.pos.z;
      const lx = dx * Math.cos(hd) + dz * Math.sin(hd), lz = -dx * Math.sin(hd) + dz * Math.cos(hd);
      if (Math.hypot(lx, lz) < range) { g.fillStyle = m.target === me ? '#ff9a3a' : '#ffffff'; g.fillRect(rx + lx / range * rr - 1.5, ry + lz / range * rr - 1.5, 3, 3); }
    }
    this.line([rx, ry - 7, rx - 5, ry + 5, rx, ry + 2, rx + 5, ry + 5, rx, ry - 7], C, 1.4, false);
  }
}
