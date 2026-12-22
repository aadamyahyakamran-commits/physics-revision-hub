// Starforge canvas: painted nebula sky, the star at its current life stage, orbiting buildings,
// heat ring, click particles, comets, meteors and the supernova blast.
import { GENS } from './data.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hexA = (hex, a) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');

export class Sky {
  constructor(canvas, { low = false } = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.low = low;
    this.W = 0; this.H = 0; this.dpr = 1;
    this.parts = []; this.floats = []; this.rings = []; this.meteors = [];
    this.comet = null; this.shake = 0; this.pulse = 0; this.flash = 0;
    this.nova = null; // supernova animation
    this.twinkles = [];
    this.gran = Array.from({ length: 26 }, () => ({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * 0.85, s: rnd(0.08, 0.2), sp: rnd(-0.05, 0.05) }));
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(this.low ? 1 : 2, devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.paintBackdrop();
  }
  get cx() { return this.W / 2; }
  get cy() { return this.H * 0.52; }
  radius(stage) { return Math.min(this.W, this.H) * 0.22 * stage.size * (1 + this.pulse * 0.06); }

  // the nebula sky is painted once per resize into an offscreen canvas (cheap on Chromebooks)
  paintBackdrop() {
    const W = this.W, H = this.H, c = document.createElement('canvas');
    c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr);
    const g = c.getContext('2d'); g.scale(this.dpr, this.dpr);
    const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#1a1240'); bg.addColorStop(0.55, '#0b0a22'); bg.addColorStop(1, '#03030a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const R = seeded(7);
    g.globalCompositeOperation = 'lighter';
    const cols = ['#ff3d9a', '#7a3dff', '#1fb7d6', '#ff7a3d', '#3d5cff'];
    for (let i = 0; i < 9; i++) {
      const x = R() * W, y = R() * H, rr = (0.25 + R() * 0.45) * Math.max(W, H), col = cols[i % cols.length];
      const n = g.createRadialGradient(x, y, 0, x, y, rr);
      n.addColorStop(0, hexA(col, 0.16)); n.addColorStop(0.5, hexA(col, 0.05)); n.addColorStop(1, hexA(col, 0));
      g.fillStyle = n; g.beginPath(); g.ellipse(x, y, rr, rr * (0.4 + R() * 0.5), R() * 3, 0, TAU); g.fill();
    }
    // dust lanes
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 5; i++) {
      const x = R() * W, y = R() * H, rr = (0.2 + R() * 0.3) * Math.max(W, H);
      const n = g.createRadialGradient(x, y, 0, x, y, rr);
      n.addColorStop(0, '#02020866'); n.addColorStop(1, '#02020800');
      g.fillStyle = n; g.beginPath(); g.ellipse(x, y, rr, rr * 0.3, R() * 3, 0, TAU); g.fill();
    }
    // star field
    for (let i = 0; i < (this.low ? 260 : 520); i++) {
      const s = R() ** 3 * 1.8 + 0.3;
      g.globalAlpha = 0.25 + R() * 0.7;
      g.fillStyle = ['#ffffff', '#cfe0ff', '#ffe9cf', '#ffd0f0'][Math.floor(R() * 4)];
      g.beginPath(); g.arc(R() * W, R() * H, s / 2, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    this.backdrop = c;
    const T = seeded(99);
    this.twinkles = Array.from({ length: this.low ? 25 : 50 }, () => ({ x: T() * W, y: T() * H, s: T() * 1.5 + 1, p: T() * TAU, sp: 1 + T() * 2.5 }));
  }

  // ------------------------------------------------------------- effects triggered by the game
  clickBurst(x, y, col, crit) {
    const n = this.low ? (crit ? 26 : 8) : (crit ? 50 : 14);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), sp = rnd(1.5, crit ? 9 : 5);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, dec: rnd(0.02, 0.04), col: crit && i % 2 ? '#ffffff' : col, s: rnd(1.5, crit ? 4 : 3) });
    }
    this.rings.push({ x: this.cx, y: this.cy, t: 0, col: crit ? '#ffffff' : col, w: crit ? 6 : 3 });
    this.pulse = Math.min(1.6, this.pulse + (crit ? 1.2 : 0.6));
    if (crit) this.shake = Math.min(14, this.shake + 8);
    if (this.parts.length > 600) this.parts.splice(0, this.parts.length - 600);
  }
  float(x, y, txt, { crit = false, col = '#ffffff', size = 22 } = {}) {
    this.floats.push({ x: x + rnd(-14, 14), y, t: 0, txt, crit, col, size: crit ? size * 1.6 : size });
    if (this.floats.length > 40) this.floats.shift();
  }
  buyBurst(col) { for (let i = 0; i < 16; i++) { const a = rnd(0, TAU); this.parts.push({ x: this.cx + Math.cos(a) * 30, y: this.cy + Math.sin(a) * 30, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 1, dec: 0.03, col, s: 2.5 }); } }
  milestoneBurst(col) { this.rings.push({ x: this.cx, y: this.cy, t: 0, col, w: 8 }); this.flash = 0.25; for (let i = 0; i < 60; i++) { const a = rnd(0, TAU), sp = rnd(2, 10); this.parts.push({ x: this.cx, y: this.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, dec: 0.015, col, s: 3 }); } }

  spawnComet(life) {
    const fromLeft = Math.random() < 0.5, y0 = rnd(0.12, 0.45) * this.H, y1 = y0 + rnd(0.15, 0.4) * this.H;
    this.comet = { x0: fromLeft ? -60 : this.W + 60, x1: fromLeft ? this.W + 60 : -60, y0, y1, born: performance.now(), life: life * 1000, x: -999, y: -999 };
  }
  hitComet(x, y) { const c = this.comet; return c && Math.hypot(x - c.x, y - c.y) < 48; }
  spawnMeteors(n) {
    for (let i = 0; i < n; i++) this.meteors.push({ x: rnd(0.08, 0.92) * this.W, y: -rnd(20, 40) - i * this.H * 0.09, vy: rnd(0.09, 0.15), vx: rnd(-0.02, 0.02), r: rnd(14, 20), rot: rnd(0, TAU) });
  }
  hitMeteor(x, y) {
    const i = this.meteors.findIndex(m => Math.hypot(x - m.x, y - m.y) < m.r + 16);
    if (i < 0) return null;
    const [m] = this.meteors.splice(i, 1);
    for (let k = 0; k < 18; k++) { const a = rnd(0, TAU), sp = rnd(1, 5); this.parts.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, dec: 0.03, col: '#ffb35c', s: 2.5 }); }
    return m;
  }
  startNova(fromStage) { this.nova = { t: 0, st: fromStage, born: performance.now() }; this.shake = 20; }
  hitStar(x, y, stage) { return Math.hypot(x - this.cx, y - this.cy) < this.radius(stage) * 1.3 + 12; }

  // ------------------------------------------------------------- frame
  draw(now, v) {
    // v: { stage, heat, owned, supernovas, superheated }
    const { ctx: g, W, H } = this, t = now / 1000;
    // f60 = this frame's length in 60 fps frames, so effects run at the same speed at 30, 60 or 144 fps
    this.f60 = Math.min(4, Math.max(0.1, (now - (this.lastNow || now - 16.7)) / 16.67)); this.lastNow = now; const f = this.f60;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.drawImage(this.backdrop, 0, 0, W, H);
    // twinkles
    for (const s of this.twinkles) { const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * s.sp + s.p)); g.globalAlpha = a; g.fillStyle = '#fff'; g.fillRect(s.x - s.s / 2, s.y - 0.4, s.s, 0.8); g.fillRect(s.x - 0.4, s.y - s.s / 2, 0.8, s.s); }
    g.globalAlpha = 1;
    // remnants of past supernovas: little pulsars sweeping beams
    const RS = seeded(1234), nRem = Math.min(14, v.supernovas);
    for (let i = 0; i < nRem; i++) {
      const x = (0.06 + RS() * 0.88) * W, y = (0.06 + RS() * 0.88) * H;
      if (Math.hypot(x - this.cx, y - this.cy) < Math.min(W, H) * 0.3) continue;
      const a = t * (1 + RS() * 2) + i;
      g.strokeStyle = '#9fd6ff55'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x - Math.cos(a) * 16, y - Math.sin(a) * 16); g.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 16); g.stroke();
      g.fillStyle = '#e8f6ff'; g.beginPath(); g.arc(x, y, 1.8, 0, TAU); g.fill();
    }

    this.pulse *= 0.86 ** f;
    let sx = 0, sy = 0;
    if (this.shake > 0.2) { sx = rnd(-1, 1) * this.shake; sy = rnd(-1, 1) * this.shake; this.shake *= 0.85 ** this.f60; } else this.shake = 0;
    g.save(); g.translate(sx, sy);

    const st = this.nova && this.nova.t < 0.45 ? this.nova.st : v.stage;
    if (!this.nova || this.nova.t < 0.45 || this.nova.t > 0.75) {
      this.drawOrbits(g, t, v, st, 'back');
      this.drawStar(g, t, st, v);
      this.drawOrbits(g, t, v, st, 'front');
      this.drawHeat(g, t, st, v);
    }
    // rings
    const R0 = this.radius(st);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += 0.028 * f;
      if (r.t >= 1) { this.rings.splice(i, 1); continue; }
      g.strokeStyle = r.col; g.globalAlpha = (1 - r.t) * 0.7; g.lineWidth = r.w * (1 - r.t) + 0.5;
      g.beginPath(); g.arc(r.x, r.y, R0 * (1 + r.t * 1.1), 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
    this.drawComet(g, now);
    this.drawMeteors(g);
    // particles
    g.globalCompositeOperation = 'lighter';
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.x += p.vx * f; p.y += p.vy * f; p.vx *= 0.95 ** f; p.vy = p.vy * 0.95 ** f + 0.04 * f; p.life -= p.dec * f;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      g.globalAlpha = p.life; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s * (0.5 + p.life * 0.5), 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // floating numbers
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const fl = this.floats[i]; fl.t += (fl.crit ? 0.012 : 0.018) * f;
      if (fl.t > 1) { this.floats.splice(i, 1); continue; }
      const pop = fl.t < 0.12 ? 0.6 + fl.t / 0.12 * 0.6 : 1.2 - Math.min(0.2, (fl.t - 0.12));
      g.font = `700 ${Math.round(fl.size * pop)}px "Chakra Petch", system-ui, sans-serif`;
      g.globalAlpha = 1 - fl.t ** 2;
      g.lineWidth = 4; g.strokeStyle = '#05040f'; g.strokeText(fl.txt, fl.x, fl.y - fl.t * 80);
      g.fillStyle = fl.col; g.fillText(fl.txt, fl.x, fl.y - fl.t * 80);
    }
    g.globalAlpha = 1;
    if (this.nova) this.drawNova(g, v);
    g.restore();
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${this.flash})`; g.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - 0.02 * f); }
  }

  drawStar(g, t, st, v) {
    const cx = this.cx, cy = this.cy, R = this.radius(st) * (1 + Math.sin(t * 1.4) * 0.012);
    const heat = v.heat, hot = v.superheated;
    const c1 = st.c1, c2 = st.c2;
    if (st.kind === 'nebula') {
      // a swirling gas cloud collapsing toward a bright knot
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = t * 0.2 + i * 0.9, rr = R * (1.1 + 0.25 * Math.sin(t * 0.5 + i));
        const x = cx + Math.cos(a) * R * 0.35, y = cy + Math.sin(a) * R * 0.25;
        const n = g.createRadialGradient(x, y, 0, x, y, rr);
        n.addColorStop(0, hexA(i % 2 ? c1 : '#8a6bff', 0.35)); n.addColorStop(1, hexA(c2, 0));
        g.fillStyle = n; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
      }
      const k = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.45);
      k.addColorStop(0, '#ffffff'); k.addColorStop(0.3, hexA(c1, 0.8)); k.addColorStop(1, hexA(c1, 0));
      g.fillStyle = k; g.beginPath(); g.arc(cx, cy, R * 0.45, 0, TAU); g.fill();
      g.restore();
      return;
    }
    // corona
    g.save(); g.globalCompositeOperation = 'lighter';
    const coronaCol = hot ? '#bfe4ff' : c1;
    for (let i = 3; i >= 1; i--) {
      const rr = R * (1.35 + i * 0.45 + heat * 0.3);
      const n = g.createRadialGradient(cx, cy, R * 0.7, cx, cy, rr);
      n.addColorStop(0, hexA(coronaCol, 0.3)); n.addColorStop(1, hexA(coronaCol, 0));
      g.fillStyle = n; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
    }
    // rays
    g.translate(cx, cy); g.rotate(t * 0.04);
    for (let i = 0; i < 18; i++) {
      g.rotate(TAU / 18);
      const L = R * (2 + 0.5 * Math.sin(t * 0.7 + i * 1.7) + heat);
      g.fillStyle = hexA(coronaCol, 0.07); g.beginPath(); g.moveTo(0, -R * 0.18); g.lineTo(L, -R * 0.04); g.lineTo(L, R * 0.04); g.lineTo(0, R * 0.18); g.fill();
    }
    g.restore();
    g.save();
    // quasar: accretion disk + jets behind the core
    if (st.kind === 'quasar') {
      g.globalCompositeOperation = 'lighter';
      for (const dir of [-1, 1]) {
        const j = g.createLinearGradient(cx, cy, cx, cy + dir * R * 4);
        j.addColorStop(0, '#9fdcffcc'); j.addColorStop(1, '#9fdcff00');
        g.fillStyle = j; g.beginPath(); g.moveTo(cx - R * 0.12, cy); g.lineTo(cx - R * 0.35, cy + dir * R * 4); g.lineTo(cx + R * 0.35, cy + dir * R * 4); g.lineTo(cx + R * 0.12, cy); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // flares (loops off the limb)
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const nFl = hot ? 8 : 5;
    for (let i = 0; i < nFl; i++) {
      const a = t * 0.13 + i * TAU / nFl, len = R * (0.3 + 0.25 * Math.sin(t * 1.2 + i * 2) + heat * 0.4);
      g.strokeStyle = hexA(coronaCol, 0.45); g.lineWidth = R * 0.05;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97);
      g.quadraticCurveTo(cx + Math.cos(a + 0.18) * (R + len * 1.7), cy + Math.sin(a + 0.18) * (R + len * 1.7), cx + Math.cos(a + 0.36) * R * 0.97, cy + Math.sin(a + 0.36) * R * 0.97);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // body
    const bg = g.createRadialGradient(cx - R * 0.28, cy - R * 0.3, R * 0.05, cx, cy, R);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.3, hot ? '#e8f4ff' : c1); bg.addColorStop(0.85, c2); bg.addColorStop(1, hexA(c2, 0.9));
    g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    // granulation + sunspots rotating with the star
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    for (const s of this.gran) {
      const a = s.a + t * (0.08 + s.sp), x = cx + Math.cos(a) * s.r * R, y = cy + Math.sin(a) * s.r * R * 0.9;
      const n = g.createRadialGradient(x, y, 0, x, y, s.s * R);
      n.addColorStop(0, '#ffffff30'); n.addColorStop(1, '#ffffff00');
      g.fillStyle = n; g.beginPath(); g.arc(x, y, s.s * R, 0, TAU); g.fill();
    }
    for (let i = 0; i < 3; i++) { const a = t * 0.09 + i * 2.1, x = cx + Math.cos(a) * R * 0.55, y = cy + Math.sin(a * 0.7) * R * 0.4; g.fillStyle = hexA(c2, 0.35); g.beginPath(); g.ellipse(x, y, R * 0.07, R * 0.05, a, 0, TAU); g.fill(); }
    // limb darkening
    const lb = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    lb.addColorStop(0, '#00000000'); lb.addColorStop(1, '#00000066');
    g.fillStyle = lb; g.fillRect(cx - R, cy - R, R * 2, R * 2);
    g.restore();
    if (st.kind === 'quasar') {
      g.save(); g.translate(cx, cy); g.rotate(-0.25); g.scale(1, 0.28);
      const d = g.createRadialGradient(0, 0, R * 1.05, 0, 0, R * 2.4);
      d.addColorStop(0, '#ffd2ffee'); d.addColorStop(0.5, '#ff6ad5aa'); d.addColorStop(1, '#ff6ad500');
      g.fillStyle = d; g.beginPath(); g.arc(0, 0, R * 2.4, 0, TAU); g.arc(0, 0, R * 1.05, 0, TAU, true); g.fill('evenodd');
      g.restore();
    }
  }

  drawOrbits(g, t, v, st, half) {
    const R = this.radius(st), cx = this.cx, cy = this.cy;
    GENS.forEach((gen, gi) => {
      const n = Math.min(this.low ? 8 : 14, v.owned[gen.id] || 0);
      if (!n) return;
      const orbit = R * (1.5 + gi * 0.17), tilt = 0.36, sp = 0.35 / (1 + gi * 0.25);
      if (half === 'back') { g.strokeStyle = '#ffffff0d'; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, orbit, orbit * tilt, 0, Math.PI, TAU); g.stroke(); }
      else { g.strokeStyle = '#ffffff14'; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, orbit, orbit * tilt, 0, 0, Math.PI); g.stroke(); }
      for (let i = 0; i < n; i++) {
        const a = t * sp + i / n * TAU + gi * 1.3, y = Math.sin(a);
        if ((half === 'back') !== (y < 0)) continue;
        const x = cx + Math.cos(a) * orbit, yy = cy + y * orbit * tilt;
        const size = (2.2 + gi * 0.28) * (0.75 + 0.25 * (y + 1));
        g.globalAlpha = half === 'back' ? 0.5 : 1;
        g.fillStyle = gen.col;
        g.shadowColor = gen.col; g.shadowBlur = this.low ? 0 : 6;
        if (gi % 3 === 0) { g.beginPath(); g.arc(x, yy, size, 0, TAU); g.fill(); }
        else if (gi % 3 === 1) { g.fillRect(x - size, yy - size, size * 2, size * 2); }
        else { g.beginPath(); g.moveTo(x, yy - size * 1.3); g.lineTo(x + size * 1.2, yy + size); g.lineTo(x - size * 1.2, yy + size); g.fill(); }
        g.shadowBlur = 0;
      }
    });
    g.globalAlpha = 1;
  }

  drawHeat(g, t, st, v) {
    if (v.heat < 0.01 || st.kind === 'nebula') return;
    const R = this.radius(st) * 1.16, cx = this.cx, cy = this.cy;
    g.lineCap = 'round';
    g.strokeStyle = '#ffffff12'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    const col = v.heat > 0.999 ? '#bfe4ff' : v.heat > 0.6 ? '#ffd36b' : '#ff8a3d';
    g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = this.low ? 0 : 14;
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * v.heat); g.stroke();
    g.shadowBlur = 0;
  }

  drawComet(g, now) {
    const c = this.comet; if (!c) return;
    const k = (now - c.born) / c.life;
    if (k >= 1) { this.comet = null; return; }
    // slow ease so it lingers in the middle where it's easy to tap
    const e = 0.5 - Math.cos(k * Math.PI) / 2;
    const x = c.x0 + (c.x1 - c.x0) * (0.15 + e * 0.7), y = c.y0 + (c.y1 - c.y0) * e + Math.sin(now / 300) * 6;
    const dx = Math.sign(c.x1 - c.x0);
    c.x = x; c.y = y;
    g.save(); g.globalCompositeOperation = 'lighter';
    const tail = g.createLinearGradient(x, y, x - dx * 160, y - 40);
    tail.addColorStop(0, '#fff6c9dd'); tail.addColorStop(1, '#ffc53100');
    g.fillStyle = tail; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x - dx * 170, y - 52); g.lineTo(x - dx * 160, y - 20); g.lineTo(x, y + 10); g.fill();
    const h = g.createRadialGradient(x, y, 0, x, y, 34);
    h.addColorStop(0, '#ffffff'); h.addColorStop(0.3, '#ffe27a'); h.addColorStop(1, '#ffc53100');
    g.fillStyle = h; g.beginPath(); g.arc(x, y, 34 + Math.sin(now / 120) * 3, 0, TAU); g.fill();
    g.restore();
    if (Math.random() < 0.5) this.parts.push({ x, y, vx: -dx * rnd(1, 3), vy: rnd(-1, 1), life: 0.8, dec: 0.03, col: '#ffe27a', s: 2 });
  }
  drawMeteors(g) {
    // speeds are screen heights per second, so meteors fall at the same pace on any screen or frame rate
    const now = performance.now(), dt = Math.min(0.05, ((now - (this.mT || now)) / 1000)); this.mT = now;
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]; m.y += m.vy * this.H * dt; m.x += m.vx * this.H * dt; m.rot += dt * 2;
      if (m.y > this.H + 40) { this.meteors.splice(i, 1); continue; }
      if (m.y < -30) continue;
      g.save(); g.translate(m.x, m.y); g.rotate(m.rot);
      g.fillStyle = '#ff9a3d33'; g.beginPath(); g.arc(0, 0, m.r * 1.8, 0, TAU); g.fill();
      g.fillStyle = '#8a5a3a'; g.beginPath();
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, rr = m.r * (0.8 + ((k * 37) % 5) / 12); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.fill(); g.fillStyle = '#ffb35c'; g.beginPath(); g.arc(-m.r * 0.25, -m.r * 0.25, m.r * 0.3, 0, TAU); g.fill();
      g.restore();
    }
  }
  drawNova(g, v) {
    const n = this.nova; n.t = Math.min(1, (performance.now() - n.born) / 2800); // 2.8 s on any frame rate
    const cx = this.cx, cy = this.cy, R = this.radius(n.st), M = Math.max(this.W, this.H);
    if (n.t < 0.45) { // swell and whiten
      const k = n.t / 0.45, rr = R * (1 + k * 0.8);
      const w = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
      w.addColorStop(0, `rgba(255,255,255,${k})`); w.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = w; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
      this.shake = Math.max(this.shake, k * 10);
    } else {
      const k = (n.t - 0.45) / 0.55;
      if (!n.boom) { n.boom = true; this.flash = 1; for (let i = 0; i < (this.low ? 120 : 260); i++) { const a = rnd(0, TAU), sp = rnd(2, 16); this.parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, dec: rnd(0.006, 0.014), col: ['#ffffff', '#ff8af5', '#9fdcff', '#ffd36b'][i % 4], s: rnd(2, 4) }); } }
      g.strokeStyle = `rgba(255,200,240,${1 - k})`; g.lineWidth = 30 * (1 - k) + 2;
      g.beginPath(); g.arc(cx, cy, k * M, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(150,210,255,${(1 - k) * 0.7})`; g.lineWidth = 14 * (1 - k) + 1;
      g.beginPath(); g.arc(cx, cy, k * M * 0.7, 0, TAU); g.stroke();
    }
    if (n.t >= 1) this.nova = null;
  }
}
