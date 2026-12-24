// Fighter HUD on a 2D canvas, kept sparse: your nose, your aim, the enemies that matter, the lead
// pipper, and what you've got left. Names only appear for whoever you're looking at.
import * as THREE from 'three';
const C = '#ffffff', R = '#ff4b55', Y = '#ffd23a', B = '#5ab8ff', SH = 'rgba(0,14,30,0.6)';
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _c0 = new THREE.Vector3(), _d1 = new THREE.Vector3();
const FONT = '"Chakra Petch", system-ui, sans-serif';

export class Hud {
  constructor(canvas) { this.cv = canvas; this.x = canvas.getContext('2d'); this.W = 1; this.H = 1; this.font = ''; }
  resize(w, h) { const d = Math.min(1.5, devicePixelRatio || 1); this.cv.width = w * d; this.cv.height = h * d; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.W = w; this.H = h; this.d = d; }
  proj(cam, p) { _v.copy(p).applyMatrix4(cam.matrixWorldInverse); if (_v.z > -1) return null; _v.applyMatrix4(cam.projectionMatrix); return { x: (_v.x * 0.5 + 0.5) * this.W, y: (-_v.y * 0.5 + 0.5) * this.H }; }
  text(s, x, y, col = C, size = 13, align = 'center') { const g = this.x, f = `700 ${size}px ${FONT}`; if (this.font !== f) g.font = this.font = f; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = SH; g.fillText(s, x + 1, y + 1.5); g.fillStyle = col; g.fillText(s, x, y); }
  path(pts) { const g = this.x; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); }
  line(pts, col = C, w = 1.6) { const g = this.x; this.path(pts); g.strokeStyle = SH; g.lineWidth = w + 1.8; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  circle(x, y, r, col = C, w = 1.6, fill = null) { const g = this.x; g.beginPath(); g.arc(x, y, r, 0, 6.2832); if (fill) { g.fillStyle = fill; g.fill(); return; } g.strokeStyle = SH; g.lineWidth = w + 1.8; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  arc(x, y, r, a, b, col, w) { const g = this.x; g.beginPath(); g.arc(x, y, r, a, b); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }

  draw(st) {
    const g = this.x, W = this.W, H = this.H, cam = st.camera, me = st.me;
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, W, H); this.font = '';
    if (!me || st.hidden) return;
    const fl = me.fl, cx = W / 2, cy = H / 2, s = Math.min(W, H) / 800, now = performance.now();
    if (!me.dead) {
      // horizon + two faint pitch bars
      const E = st.easy; if (!E) { const hd = fl.heading(); _u.set(Math.sin(hd), 0, -Math.cos(hd)); _r.set(Math.cos(hd), 0, Math.sin(hd)); g.globalAlpha = 0.4;
      for (const a of [-20, 0, 20]) { const t = a / 57.3; _d1.copy(_u).multiplyScalar(Math.cos(t)).y = Math.sin(t); _c0.copy(cam.position).addScaledVector(_d1, 2000); const L = this.proj(cam, _w.copy(_c0).addScaledVector(_r, a ? -260 : -560)), Q = this.proj(cam, _w.copy(_c0).addScaledVector(_r, a ? 260 : 560)); if (!L || !Q || Math.abs((L.y + Q.y) / 2 - cy) > H * 0.36) continue; const k = a ? 0.3 : 0.24, dx = Q.x - L.x, dy = Q.y - L.y; this.line([L.x, L.y, L.x + dx * (0.5 - k), L.y + dy * (0.5 - k)], C, a ? 1.2 : 2); this.line([L.x + dx * (0.5 + k), L.y + dy * (0.5 + k), Q.x, Q.y], C, a ? 1.2 : 2); } }
      g.globalAlpha = 1;
      // nose cross with gun heat (left arc) and hull (right arc) wrapped round it
      const gc = this.proj(cam, _v.copy(fl.pos).addScaledVector(fl.fwd(_w), 600)), gx = gc ? gc.x : cx, gy = gc ? gc.y : cy, r0 = 11 + 5 * s;
      // easy: a big circle round the nose. Anyone whose aim point is inside it can be hit
      const zone = Math.tan(0.15) / Math.tan(cam.fov * Math.PI / 360) * H / 2;
      if (E) {
        const lp = st.lead && this.proj(cam, st.lead), hot = lp && Math.hypot(lp.x - gx, lp.y - gy) < zone; this.circle(gx, gy, zone, hot ? Y : 'rgba(255,255,255,0.55)', hot ? 3 : 1.6);
        if (E.src === 'mouse' && !E.chase) { const k = Math.min(1, 1 / Math.max(0.001, Math.hypot(E.mx, E.my))), px = cx + E.mx * k * H * 0.34, py = cy + E.my * k * H * 0.34; g.globalAlpha = 0.5; this.line([cx, cy, px, py], C, 1.4); g.globalAlpha = 1; this.circle(px, py, 9, C, 2.4); this.circle(px, py, 2.4, C, 1, C); }
        // chase bar under the circle
        const bw = 110, by = gy + zone + 16; if (E.chase || E.ck < 0.99) { g.fillStyle = SH; g.fillRect(gx - bw / 2 - 1, by - 1, bw + 2, 8); g.fillStyle = E.chase ? '#c79bff' : 'rgba(255,255,255,0.6)'; g.fillRect(gx - bw / 2, by, bw * E.ck, 6); } if (E.chase) this.text('CHASING ' + E.chase.name.replace(' (bot)', '').replace('ACE ', '').toUpperCase(), gx, by + 22, '#d9bcff', 14);
        else if (st.gunTarget && !hot && E.ck > 0.3) this.text('E  CHASE', gx, by + (E.ck < 0.99 ? 22 : 4), C, 13);
        this.circle(gx, gy, 2.6, C, 1, C);
      }
      if (gc && !E) { this.line([gx - r0 * 2, gy, gx - r0, gy]); this.line([gx + r0, gy, gx + r0 * 2, gy]); this.line([gx, gy - r0 * 2, gx, gy - r0]); this.circle(gx, gy, 2, C, 1, C); }
      const RR = E ? zone + 12 : 58 + 26 * s; g.lineCap = 'round';
      if (me.heat > 0.03 || me.overheat > 0) { this.arc(gx, gy, RR, 2.5, 3.78, 'rgba(255,255,255,0.18)', 5); this.arc(gx, gy, RR, 3.78 - 1.28 * Math.max(0.02, me.heat), 3.78, me.overheat > 0 ? R : me.heat > 0.75 ? '#ff9a3a' : '#ffc96a', 5); }
      const hpk = Math.max(0, me.hp / me.ac.hp); if (hpk < 0.999) { this.arc(gx, gy, RR, -0.64, 0.64, 'rgba(255,255,255,0.18)', 5); this.arc(gx, gy, RR, 0.64 - 1.28 * Math.max(0.02, hpk), 0.64, hpk > 0.5 ? '#ffffff' : hpk > 0.25 ? Y : R, 5); } g.lineCap = 'butt';
      if (st.mouseAim) { const ma = this.proj(cam, _v.copy(cam.position).addScaledVector(st.aimDir, 2000)); if (ma) { this.circle(ma.x, ma.y, 15, C, 1.8); this.circle(ma.x, ma.y, 2, C, 1, C); } }

      // targets: brackets for enemies, a small tick for friends; the 3 nearest to your nose get details
      const seen = [];
      for (const t of st.planes) { if (t === me || t.dead || !t.vis.root.visible) continue; const sp = this.proj(cam, t.fl.pos), d = t.fl.pos.distanceTo(fl.pos), en = t.team !== me.team; if (sp && sp.x > 6 && sp.x < W - 6 && sp.y > 6 && sp.y < H - 6) seen.push({ t, sp, d, en, k: Math.hypot(sp.x - gx, sp.y - gy) }); else if (en && d < 5000) this.arrow(cam, t, d, cx, cy); }
      seen.sort((a, b) => a.k - b.k); let shown = 0;
      for (const { t, sp, d, en, k } of seen) {
        if (!en) { g.globalAlpha = 0.75; this.line([sp.x - 6, sp.y - 13, sp.x, sp.y - 7, sp.x + 6, sp.y - 13], B, 2); if (k < 90) this.text(t.name.replace(' (bot)', ''), sp.x, sp.y - 24, B, 11); g.globalAlpha = 1; continue; }
        const lockd = t === st.lockTarget, r = Math.max(9, Math.min(60, 7600 / Math.max(80, d))) * (0.8 + s * 0.2), det = lockd || t === st.gunTarget || (shown < 2 && k < W * 0.3), col = t.ace ? '#ff9a2e' : R, q = r * 0.45; if (det) shown++;
        g.globalAlpha = det ? 1 : 0.6; for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.line([sp.x + ax * r, sp.y + ay * (r - q), sp.x + ax * r, sp.y + ay * r, sp.x + ax * (r - q), sp.y + ay * r], col, det ? 2 : 1.5);
        if (det && !(E && E.chase === t)) { this.text(d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km', sp.x, sp.y + r + 12, col, 12); if (d < 2600 || t.ace) this.text(t.name.replace(' (bot)', ''), sp.x, sp.y - r - 11, col, 12); if (t.hp < t.ac.hp) { g.fillStyle = SH; g.fillRect(sp.x - 20, sp.y + r + 21, 40, 4); g.fillStyle = '#fff'; g.fillRect(sp.x - 20, sp.y + r + 21, 40 * Math.max(0, t.hp / t.ac.hp), 4); } }
        g.globalAlpha = 1;
        if (lockd && me.msl > 0) { const lk = Math.min(1, st.lockT), rr = (r + 8 + (1 - lk) * 46) * 0.72; g.save(); g.translate(sp.x, sp.y); g.rotate(Math.PI / 4 + (1 - lk) * 1.2); g.strokeStyle = lk >= 1 ? Y : 'rgba(255,210,58,0.75)'; g.lineWidth = lk >= 1 ? 3 : 1.6; g.strokeRect(-rr, -rr, rr * 2, rr * 2); g.restore(); if (lk >= 1) E ? this.text('LOCK  [R]', gx, gy - zone - 14, Y, 15) : this.text('LOCK', sp.x, sp.y - r - 27, Y, 14); }
      }
      // lead pipper: put the cross on it and fire
      if (st.lead) { const lp = this.proj(cam, st.lead); if (lp) { const on = Math.hypot(lp.x - gx, lp.y - gy) < (E ? zone : 16 * s + 11), c = on ? Y : R; if (st.gunTarget) { const tp = this.proj(cam, st.gunTarget.fl.pos); if (tp) { g.globalAlpha = 0.5; this.line([tp.x, tp.y, lp.x, lp.y], c, 1); g.globalAlpha = 1; } } this.circle(lp.x, lp.y, 11 * s + 5, c, on ? 3.2 : 2); this.circle(lp.x, lp.y, 2.5, c, 1, c); if (on && !E) this.text('FIRE', lp.x, lp.y - 26 - 10 * s, Y, 15); } }
      if (st.hitT > 0) { const a = Math.min(1, st.hitT / 0.15), k = 9 + (1 - a) * 6, kl = st.killT > 0; g.globalAlpha = a; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.line([gx + sx * k, gy + sy * k, gx + sx * (k + (kl ? 15 : 9)), gy + sy * (k + (kl ? 15 : 9))], kl ? R : '#fff', kl ? 4 : 2.6); g.globalAlpha = 1; }

      // speed left, altitude right
      const bx = Math.max(96, cx - 250 * s - 90), kmh = Math.round(fl.speed * 3.6), alt = Math.round(fl.pos.y); g.textAlign = 'right';
      this.text(kmh, bx + 26, cy, fl.stall > 0 ? R : fl.boost ? Y : C, 27, 'right'); this.text(fl.boost ? 'AFTERBURNER' : 'KM/H', bx + 26, cy + 21, fl.boost ? Y : C, 10, 'right'); if (fl.g > 4 && !E) this.text(fl.g.toFixed(1) + ' G', bx + 26, cy - 24, fl.g > 7 ? R : C, 13, 'right');
      if (!E) { this.text(alt, W - bx - 26, cy, st.terrainWarn ? R : C, 27, 'left'); this.text('METRES', W - bx - 26, cy + 21, C, 10, 'left'); }

      // missiles, flares and hull, bottom left
      const x0 = 28, y0 = H - 34; this.text(Math.max(0, Math.ceil(me.hp)), x0, y0 - 2, hpk > 0.35 ? '#fff' : R, 38, 'left');
      const mx = x0 + (me.hp >= 100 ? 96 : 88); if (me.maxSh) { g.fillStyle = '#ffffff30'; g.fillRect(x0, y0 + 27, 70, 4); g.fillStyle = '#6ac8ff'; g.fillRect(x0, y0 + 27, 70 * me.sh / me.maxSh, 4); } for (let i = 0; i < me.ac.msl.n; i++) { const x = mx + i * 17, have = i < me.msl; g.save(); g.translate(x, y0 - 12); g.fillStyle = have ? '#fff' : 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(0, -11); g.lineTo(3, -5); g.lineTo(3, 7); g.lineTo(6, 12); g.lineTo(-6, 12); g.lineTo(-3, 7); g.lineTo(-3, -5); g.fill(); if (i === me.msl && me.mslReload > 0) { const q = 1 - me.mslReload / me.ac.msl.reload; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-3, 12 - 23 * q, 6, 23 * q); } g.restore(); }
      for (let i = 0; i < me.ac.flares; i++) this.circle(mx + i * 14, y0 + 15, 4, C, 1, i < me.flares ? Y : 'rgba(255,255,255,0.22)'); g.fillStyle = '#ffffff30'; g.fillRect(x0, y0 + 20, 70, 4); g.fillStyle = hpk > 0.35 ? '#fff' : R; g.fillRect(x0, y0 + 20, 70 * hpk, 4);

      const blink = (now / 150 | 0) % 2;
      if (st.warn) { if (blink) this.text(E ? (E.roll > 0 ? 'MISSILE' : 'MISSILE  ·  ROLL [Q]') : 'MISSILE  ·  FLARES [F]', cx, cy - 170 * s - 10, R, 26); if (st.warnDir) { const a = Math.atan2(st.warnDir.y, st.warnDir.x); g.save(); g.translate(cx + Math.cos(a) * 135, cy + Math.sin(a) * 135); g.rotate(a); this.path([24, 0, -10, -15, -3, 0, -10, 15]); g.fillStyle = R; g.fill(); g.restore(); } }
      if (st.terrainWarn && blink && !E) this.text('PULL UP', cx, cy + 130 * s + 40, R, 28); else if (fl.stall > 0.2) this.text('TOO SLOW', cx, cy + 130 * s + 40, Y, 20); else if (me.overheat > 0) this.text('GUNS OVERHEATED', cx, cy + 130 * s + 40, R, 15);
      if (st.outOfBounds) this.text('TURN BACK', cx, cy - 120 * s - 40, Y, 20);
    }
    // radar
    const rr = 78, rx = W - rr - 24, ry = H - rr - 24, range = 6500, hd = fl.heading(), ch = Math.cos(hd), sh = Math.sin(hd), at = p => { const dx = p.x - fl.pos.x, dz = p.z - fl.pos.z; let x = (dx * ch + dz * sh) / range * rr, y = (-dx * sh + dz * ch) / range * rr; const m = Math.hypot(x, y); if (m > rr - 5) { x *= (rr - 5) / m; y *= (rr - 5) / m; } return [rx + x, ry + y, m]; };
    g.fillStyle = 'rgba(4,14,26,0.55)'; g.beginPath(); g.arc(rx, ry, rr, 0, 7); g.fill(); g.strokeStyle = 'rgba(214,251,255,0.3)'; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(rx, ry, rr / 2, 0, 7); g.stroke(); const sw = now / 900 % 6.283; g.fillStyle = 'rgba(214,251,255,0.10)'; g.beginPath(); g.moveTo(rx, ry); g.arc(rx, ry, rr, sw - 0.5, sw); g.fill();
    for (const t of st.planes) { if (t === me || t.dead) continue; const [x, y] = at(t.fl.pos); g.fillStyle = t.team !== me.team ? (t.ace ? '#ff9a2e' : R) : B; g.beginPath(); g.arc(x, y, t === st.lockTarget ? 5 : 3.5, 0, 7); g.fill(); }
    for (const m of st.missileList) { const [x, y, d] = at(m.pos); if (d < rr) { g.fillStyle = m.target === me ? Y : '#fff'; g.fillRect(x - 1.5, y - 1.5, 3, 3); } }
    this.path([rx, ry - 7, rx - 5, ry + 6, rx, ry + 2, rx + 5, ry + 6]); g.fillStyle = '#fff'; g.fill();
  }
  arrow(cam, t, d, cx, cy) { const g = this.x; _v.copy(t.fl.pos).applyMatrix4(cam.matrixWorldInverse); const a = Math.atan2(-_v.y, _v.x), rr = Math.min(this.W, this.H) * 0.42; g.save(); g.translate(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.rotate(a); this.path([12, 0, -6, -8, -2, 0, -6, 8]); g.globalAlpha = Math.max(0.25, 0.9 - d / 5000); g.fillStyle = R; g.fill(); g.restore(); g.globalAlpha = 1; }
}
