import { mountHeader, esc, toast, coinToast } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import './style.css';

mountHeader({ crumb: 'Orbit Golf', home: '../index.html' });
document.title = 'Orbit Golf · Physics Revision Hub';

// World is 1600 x 900. Planet: {x,y,r,mu,col}, black hole: {hole:true}, moving: orbit {cx,cy,R,w,ph}
const P = (x, y, r, mu, col, extra = {}) => ({ x, y, r, mu, col, ...extra });
const BH = (x, y, r, mu) => ({ x, y, r, mu, hole: true });
const LEVELS = [
  { name: 'First Contact', par: 1, tee: [220, 450], cup: [0, Math.PI], bodies: [P(1250, 450, 120, 9e6, '#4fb3ff')] },
  { name: 'In the Way', par: 2, tee: [180, 600], cup: [1, Math.PI * 1.1], bodies: [P(760, 520, 150, 1.4e7, '#ff8a4c'), P(1350, 380, 100, 7e6, '#7fdc6a')] },
  { name: 'Slingshot', par: 2, tee: [180, 220], cup: [1, Math.PI * 0.25], bodies: [P(760, 470, 120, 2.4e7, '#b18cff'), P(1260, 640, 90, 5e6, '#ffc531')] },
  { name: 'Moonlight', par: 2, tee: [200, 450], cup: [0, Math.PI * 0.95], bodies: [P(1200, 450, 130, 1.2e7, '#36dcff'), P(1200, 450, 32, 1.5e6, '#d7dbe6', { orbit: { R: 260, w: 0.7, ph: 0 } })] },
  { name: 'Event Horizon', par: 2, tee: [180, 450], cup: [1, Math.PI], bodies: [BH(780, 450, 40, 2.2e7), P(1340, 450, 110, 8e6, '#ff3d7f')] },
  { name: 'Binary', par: 3, tee: [160, 760], cup: [2, -Math.PI * 0.6], bodies: [P(650, 420, 110, 1.2e7, '#ffc531'), P(1000, 560, 90, 1e7, '#ff8a4c'), P(1380, 260, 100, 7e6, '#7fdc6a')] },
  { name: 'Asteroid Belt', par: 2, tee: [180, 450], cup: [0, Math.PI], walls: [[760, 80, 760, 380], [760, 520, 760, 820], [960, 260, 960, 640]], bodies: [P(1330, 450, 120, 9e6, '#4fb3ff')] },
  { name: 'Upside Down', par: 2, tee: [220, 160], cup: [0, Math.PI * 0.5], bodies: [P(900, 380, 150, 1.6e7, '#9b7bff')] },
  { name: 'Moving Target', par: 3, tee: [200, 450], cup: [1, Math.PI], bodies: [P(1000, 450, 70, 1.6e7, '#ffc531'), P(1000, 450, 70, 4e6, '#36dcff', { orbit: { R: 330, w: 0.35, ph: 1.2 } })] },
  { name: 'Whirlpool', par: 3, tee: [160, 160], cup: [1, -Math.PI * 0.5], bodies: [BH(800, 450, 50, 3.6e7), P(1380, 760, 90, 6e6, '#7fdc6a'), P(420, 720, 70, 4e6, '#ff8a4c')] },
  { name: 'The Gauntlet', par: 3, tee: [140, 800], cup: [0, Math.PI * 1.25], walls: [[400, 600, 900, 600], [700, 300, 1200, 300], [1200, 300, 1200, 600]], bodies: [P(1420, 160, 90, 7e6, '#ff3d7f'), P(560, 330, 70, 5e6, '#4fb3ff')] },
  { name: 'Triple Threat', par: 3, tee: [160, 450], cup: [3, Math.PI], bodies: [BH(600, 260, 34, 1.4e7), BH(600, 640, 34, 1.4e7), BH(1000, 450, 34, 1.6e7), P(1420, 450, 100, 8e6, '#ffc531')] },
  { name: 'Long Shot', par: 2, tee: [120, 780], cup: [0, Math.PI * 1.2], bodies: [P(1480, 140, 45, 1.6e6, '#d7dbe6'), P(800, 700, 80, 9e6, '#9b7bff')] },
  { name: 'Solar System', par: 3, tee: [140, 140], cup: [2, 0], bodies: [P(800, 450, 110, 3.2e7, '#ffc531', { sun: true }), P(800, 450, 40, 3e6, '#4fb3ff', { orbit: { R: 250, w: 0.55, ph: 0 } }), P(800, 450, 55, 5e6, '#ff8a4c', { orbit: { R: 400, w: -0.32, ph: 2.5 } })] },
  { name: 'Grand Finale', par: 4, tee: [120, 450], cup: [3, Math.PI * 0.8], walls: [[520, 120, 520, 380], [520, 520, 520, 780]], bodies: [BH(820, 450, 46, 2.8e7), P(820, 450, 34, 2e6, '#d7dbe6', { orbit: { R: 200, w: 0.9, ph: 0 } }), P(1180, 220, 70, 6e6, '#36dcff'), P(1360, 660, 100, 8e6, '#ff3d7f')] },
];

// ---------------- dom
document.body.insertAdjacentHTML('beforeend', `
<main class="og"><canvas id="cv"></canvas>
  <div class="hudt"><b id="hn"></b><span id="hp"></span></div>
  <div class="hudr"><span id="hs"></span><button class="btn small" id="reset">Reset ball (R)</button><button class="btn small ghost" id="lv">Holes</button></div>
  <div class="ovl" id="ovl"></div>
</main>`);
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const ovl = document.getElementById('ovl');
let W, H, scale, ox, oy;
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scale = Math.min(W / 1600, H / 900); ox = (W - 1600 * scale) / 2; oy = (H - 900 * scale) / 2;
}
addEventListener('resize', resize);
const toWorld = (x, y) => [(x - ox) / scale, (y - oy) / scale];

// ---------------- state
const G = { li: 0, lv: null, ball: null, strokes: 0, t: 0, state: 'menu', trail: [], drag: null, rest: null, flightT: 0, won: false };
const bgStars = Array.from({ length: 260 }, () => [Math.random() * 1600, Math.random() * 900, Math.random() * 1.5 + 0.3, Math.random() * 6]);

function bodyPos(b, t) {
  if (!b.orbit) return [b.x, b.y];
  const a = b.orbit.ph + t * b.orbit.w;
  return [b.x + Math.cos(a) * b.orbit.R, b.y + Math.sin(a) * b.orbit.R];
}
function cupPos(t) {
  const [bi, ang] = G.lv.cup, b = G.lv.bodies[bi], [x, y] = bodyPos(b, t);
  return [x + Math.cos(ang) * b.r, y + Math.sin(ang) * b.r, ang];
}
function load(i) {
  G.li = i; G.lv = LEVELS[i]; G.t = 0; G.strokes = 0; G.won = false; G.trail = [];
  G.ball = { x: G.lv.tee[0], y: G.lv.tee[1], vx: 0, vy: 0 };
  G.rest = { tee: true, x: G.lv.tee[0], y: G.lv.tee[1] };
  G.lastRest = { ...G.rest };
  G.state = 'aim';
  ovl.innerHTML = ''; ovl.style.display = 'none';
  hud();
}
function hud() {
  document.getElementById('hn').textContent = `Hole ${G.li + 1} · ${G.lv.name}`;
  document.getElementById('hp').textContent = `Par ${G.lv.par}`;
  document.getElementById('hs').textContent = `Strokes ${G.strokes}`;
}

// ---------------- physics
function accel(x, y, t) {
  let ax = 0, ay = 0;
  for (const b of G.lv.bodies) {
    const [bx, by] = bodyPos(b, t);
    const dx = bx - x, dy = by - y, d2 = Math.max(dx * dx + dy * dy, (b.r * 0.8) ** 2), d = Math.sqrt(d2);
    const a = b.mu / d2;
    ax += a * dx / d; ay += a * dy / d;
  }
  return [ax, ay];
}
function segHit(px, py, x1, y1, x2, y2, r) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L2));
  const cx = x1 + dx * t, cy = y1 + dy * t, d = Math.hypot(px - cx, py - cy);
  return d < r ? { nx: (px - cx) / (d || 1), ny: (py - cy) / (d || 1), pen: r - d } : null;
}
const BR = 9;
function step(dt) {
  const b = G.ball;
  G.t += dt;
  if (G.rest) {
    // follow the body we rest on
    if (G.rest.body != null) { const bd = G.lv.bodies[G.rest.body], [x, y] = bodyPos(bd, G.t); b.x = x + Math.cos(G.rest.ang) * (bd.r + BR); b.y = y + Math.sin(G.rest.ang) * (bd.r + BR); }
    return;
  }
  G.flightT += dt;
  const [ax, ay] = accel(b.x, b.y, G.t);
  b.vx += ax * dt; b.vy += ay * dt;
  b.x += b.vx * dt; b.y += b.vy * dt;
  // cup check
  const [cx, cy] = cupPos(G.t);
  if (Math.hypot(b.x - cx, b.y - cy) < 20 && Math.hypot(b.vx, b.vy) < 520) return sink();
  for (let i = 0; i < G.lv.bodies.length; i++) {
    const bd = G.lv.bodies[i], [px, py] = bodyPos(bd, G.t);
    const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy);
    if (bd.hole) { if (d < bd.r) return lose('Swallowed by a black hole'); continue; }
    if (d < bd.r + BR) {
      const nx = dx / d, ny = dy / d;
      b.x = px + nx * (bd.r + BR); b.y = py + ny * (bd.r + BR);
      // moving body velocity
      let bvx = 0, bvy = 0;
      if (bd.orbit) { const a = bd.orbit.ph + G.t * bd.orbit.w; bvx = -Math.sin(a) * bd.orbit.R * bd.orbit.w; bvy = Math.cos(a) * bd.orbit.R * bd.orbit.w; }
      let rvx = b.vx - bvx, rvy = b.vy - bvy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        rvx -= 1.55 * vn * nx; rvy -= 1.55 * vn * ny;
        const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
        rvx -= vt * 0.25 * tx; rvy -= vt * 0.25 * ty;
        if (Math.abs(vn) > 60) blip(220 + Math.random() * 60, 0.06, 0.08);
      }
      b.vx = rvx + bvx; b.vy = rvy + bvy;
      if (Math.hypot(rvx, rvy) < 55) { G.rest = { body: i, ang: Math.atan2(ny, nx) }; G.lastRest = { ...G.rest }; b.vx = b.vy = 0; G.state = 'aim'; return; }
    }
  }
  for (const w of G.lv.walls || []) {
    const h = segHit(b.x, b.y, ...w, BR + 3);
    if (h) { b.x += h.nx * h.pen; b.y += h.ny * h.pen; const vn = b.vx * h.nx + b.vy * h.ny; if (vn < 0) { b.vx -= 1.7 * vn * h.nx; b.vy -= 1.7 * vn * h.ny; blip(400, 0.05, 0.06); } }
  }
  if (b.x < -250 || b.x > 1850 || b.y < -250 || b.y > 1150) return lose('Lost in space');
  if (G.flightT > 14) return lose('Stuck in orbit');
}
function lose(msg) {
  toast(`${msg} · +1 stroke`); blip(120, 0.3, 0.12, 'sawtooth');
  G.strokes++;
  G.rest = { ...G.lastRest };
  if (G.rest.tee) { G.ball.x = G.rest.x; G.ball.y = G.rest.y; }
  G.ball.vx = G.ball.vy = 0; G.state = 'aim'; G.trail = []; hud();
}
function sink() {
  G.state = 'won'; G.rest = { done: true };
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.25, 0.12), i * 90));
  const stars = G.strokes <= G.lv.par ? 3 : G.strokes <= G.lv.par + 1 ? 2 : 1;
  const prevStars = Account.data.golf.stars[G.li] || 0;
  const prevBest = Account.data.golf.best[G.li];
  let coins = 0;
  if (prevBest == null) coins += 10;
  if (stars > prevStars) coins += (stars - prevStars) * 10;
  Account.update(d => { d.golf.stars[G.li] = Math.max(prevStars, stars); d.golf.best[G.li] = Math.min(prevBest ?? 99, G.strokes); });
  if (coins) { Account.addCoins(coins); coinToast(coins, 'golf'); }
  const label = G.strokes === 1 ? 'HOLE IN ONE!' : G.strokes - G.lv.par <= -2 ? 'EAGLE' : G.strokes - G.lv.par === -1 ? 'BIRDIE' : G.strokes === G.lv.par ? 'PAR' : G.strokes - G.lv.par === 1 ? 'BOGEY' : `+${G.strokes - G.lv.par}`;
  setTimeout(() => {
    ovl.style.display = 'grid';
    ovl.innerHTML = `<div class="box"><div class="big">${label}</div><div class="stars">${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}">★</span>`).join('')}</div>
      <p>${G.strokes} stroke${G.strokes > 1 ? 's' : ''} · par ${G.lv.par}${prevBest != null ? ` · best ${Math.min(prevBest, G.strokes)}` : ''}</p>
      <div class="row">${G.li < LEVELS.length - 1 ? '<button class="btn primary" id="nx">Next hole</button>' : ''}<button class="btn" id="rt">Retry</button><button class="btn ghost" id="mn">All holes</button></div></div>`;
    ovl.querySelector('#nx')?.addEventListener('click', () => load(G.li + 1));
    ovl.querySelector('#rt').onclick = () => load(G.li);
    ovl.querySelector('#mn').onclick = showLevels;
  }, 700);
}

// ---------------- input (slingshot)
const MAXD = 230, MAXV = 950;
function shotVec() {
  if (!G.drag) return null;
  const dx = G.drag.sx - G.drag.x, dy = G.drag.sy - G.drag.y, d = Math.hypot(dx, dy);
  if (d < 8) return null;
  const k = Math.min(d, MAXD) / MAXD;
  return [dx / d * MAXV * k, dy / d * MAXV * k, k];
}
cv.addEventListener('pointerdown', e => {
  if (G.state !== 'aim') return;
  const r = cv.getBoundingClientRect(); const [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top);
  G.drag = { sx: x, sy: y, x, y }; cv.setPointerCapture(e.pointerId); audio();
});
cv.addEventListener('pointermove', e => { if (!G.drag) return; const r = cv.getBoundingClientRect(); const [x, y] = toWorld(e.clientX - r.left, e.clientY - r.top); G.drag.x = x; G.drag.y = y; });
cv.addEventListener('pointerup', () => {
  const v = shotVec(); G.drag = null;
  if (!v || G.state !== 'aim') return;
  if (G.rest?.body != null) G.lastRest = { ...G.rest };
  else if (G.rest?.tee) G.lastRest = { ...G.rest };
  G.rest = null; G.flightT = 0;
  G.ball.vx = v[0]; G.ball.vy = v[1];
  // push off the surface a touch
  G.strokes++; G.state = 'fly'; G.trail = []; hud();
  blip(300 + v[2] * 300, 0.12, 0.15, 'triangle');
});
addEventListener('keydown', e => { if (e.code === 'KeyR' && G.state === 'fly') lose('Reset'); });
document.getElementById('reset').onclick = () => { if (G.state === 'fly') lose('Reset'); };
document.getElementById('lv').onclick = showLevels;

let ac;
function audio() { if (!ac) try { ac = new AudioContext(); } catch {} return ac; }
function blip(f, dur, vol, type = 'sine') { const a = ac; if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur); }

// ---------------- drawing
function draw() {
  ctx.fillStyle = '#05060d'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
  const neb = ctx.createRadialGradient(1100, 300, 0, 1100, 300, 900); neb.addColorStop(0, '#2a1660aa'); neb.addColorStop(1, '#05060d00');
  ctx.fillStyle = neb; ctx.fillRect(0, 0, 1600, 900);
  const neb2 = ctx.createRadialGradient(300, 750, 0, 300, 750, 700); neb2.addColorStop(0, '#0f3a5a99'); neb2.addColorStop(1, '#05060d00');
  ctx.fillStyle = neb2; ctx.fillRect(0, 0, 1600, 900);
  for (const s of bgStars) { ctx.globalAlpha = 0.5 + Math.sin(G.t * 2 + s[3]) * 0.3; ctx.fillStyle = '#fff'; ctx.fillRect(s[0], s[1], s[2], s[2]); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffffff10'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, 1600, 900);
  if (!G.lv) { ctx.restore(); return; }
  // orbits
  for (const b of G.lv.bodies) if (b.orbit) { ctx.strokeStyle = '#ffffff14'; ctx.setLineDash([6, 10]); ctx.beginPath(); ctx.arc(b.x, b.y, b.orbit.R, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // walls
  for (const w of G.lv.walls || []) {
    ctx.strokeStyle = '#8b7a66'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke();
    ctx.strokeStyle = '#c9b79f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(w[0], w[1] - 3); ctx.lineTo(w[2], w[3] - 3); ctx.stroke();
  }
  // bodies
  for (const b of G.lv.bodies) {
    const [x, y] = bodyPos(b, G.t);
    if (b.hole) {
      for (let i = 0; i < 3; i++) { ctx.strokeStyle = `hsla(${280 + i * 30},90%,60%,${0.5 - i * 0.12})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(x, y, b.r * (1.8 + i * 0.55), b.r * (0.55 + i * 0.18), G.t * (0.8 + i * 0.3), 0, 7); ctx.stroke(); }
      const g = ctx.createRadialGradient(x, y, b.r * 0.6, x, y, b.r * 2.4); g.addColorStop(0, '#000'); g.addColorStop(0.4, '#5a1a8c88'); g.addColorStop(1, '#00000000');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, b.r * 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, b.r, 0, 7); ctx.fill();
      continue;
    }
    // gravity well hint
    ctx.strokeStyle = b.col + '22'; ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(x, y, b.r + Math.sqrt(b.mu) / 60 * i * 0.6, 0, 7); ctx.stroke(); }
    if (b.sun) { const g = ctx.createRadialGradient(x, y, b.r, x, y, b.r * 2.2); g.addColorStop(0, '#ffc53166'); g.addColorStop(1, '#ffc53100'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, b.r * 2.2, 0, 7); ctx.fill(); }
    const g = ctx.createRadialGradient(x - b.r * 0.35, y - b.r * 0.35, b.r * 0.1, x, y, b.r);
    g.addColorStop(0, '#ffffffcc'); g.addColorStop(0.25, b.col); g.addColorStop(1, '#0a0b14');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, b.r, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, b.r, 0, 7); ctx.clip();
    ctx.fillStyle = '#00000022'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x + Math.sin(i * 2.1) * b.r * 0.5, y + Math.cos(i * 1.3) * b.r * 0.4, b.r * 0.22, b.r * 0.12, i, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // cup + flag
  const [cx, cy, ca] = cupPos(G.t);
  ctx.fillStyle = '#05060d'; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.stroke();
  const fx = cx + Math.cos(ca) * 70, fy = cy + Math.sin(ca) * 70;
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(fx, fy); ctx.stroke();
  const px = -Math.sin(ca), py = Math.cos(ca), wav = Math.sin(G.t * 4) * 5;
  ctx.fillStyle = '#ff3d7f'; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + px * 34 - Math.cos(ca) * (10 + wav), fy + py * 34 - Math.sin(ca) * (10 + wav)); ctx.lineTo(fx - Math.cos(ca) * 22, fy - Math.sin(ca) * 22); ctx.closePath(); ctx.fill();
  // tee
  if (G.rest?.tee) { ctx.fillStyle = '#c6ff2e33'; ctx.beginPath(); ctx.ellipse(G.lv.tee[0], G.lv.tee[1] + 14, 26, 8, 0, 0, 7); ctx.fill(); }
  // trail
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 3; ctx.beginPath(); G.trail.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  // aim preview
  const v = shotVec();
  if (v && G.state === 'aim') {
    let x = G.ball.x, y = G.ball.y, vx = v[0], vy = v[1], t = G.t;
    ctx.fillStyle = '#c6ff2e';
    for (let i = 0; i < 70; i++) {
      for (let s = 0; s < 2; s++) { const [ax, ay] = accel(x, y, t); vx += ax / 120; vy += ay / 120; x += vx / 120; y += vy / 120; t += 1 / 120; }
      if (i % 3 === 0) { ctx.globalAlpha = 1 - i / 70; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(G.ball.x, G.ball.y); ctx.lineTo(G.ball.x - (G.drag.sx - G.drag.x) * 0.6, G.ball.y - (G.drag.sy - G.drag.y) * 0.6); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '700 22px "Chakra Petch",sans-serif'; ctx.fillText(Math.round(v[2] * 100) + '%', G.ball.x + 18, G.ball.y - 18);
  }
  // ball
  if (G.state !== 'won') {
    const g = ctx.createRadialGradient(G.ball.x - 3, G.ball.y - 3, 1, G.ball.x, G.ball.y, BR); g.addColorStop(0, '#fff'); g.addColorStop(1, '#b8c0d0');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(G.ball.x, G.ball.y, BR, 0, 7); ctx.fill();
    if (G.state === 'aim' && !G.drag) { ctx.strokeStyle = '#c6ff2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(G.ball.x, G.ball.y, BR + 8 + Math.sin(G.t * 5) * 3, 0, 7); ctx.stroke(); }
  }
  ctx.restore();
}

function showLevels() {
  G.state = 'menu';
  ovl.style.display = 'grid';
  const st = Account.data.golf.stars, best = Account.data.golf.best;
  const total = Object.values(st).reduce((a, b) => a + b, 0);
  ovl.innerHTML = `<div class="box wide"><h2>ORBIT GOLF</h2><p>Drag back from the ball and let go. Planets pull your ball in, black holes eat it. Land in the cup in as few strokes as you can.</p>
    <div class="tot">★ ${total} / ${LEVELS.length * 3}</div>
    <div class="levels">${LEVELS.map((l, i) => `<button data-l="${i}"><b>${i + 1}</b><span>${esc(l.name)}</span><i>${[1, 2, 3].map(k => `<em class="${k <= (st[i] || 0) ? 'on' : ''}">★</em>`).join('')}</i><small>par ${l.par}${best[i] != null ? ` · best ${best[i]}` : ''}</small></button>`).join('')}</div></div>`;
  ovl.querySelectorAll('[data-l]').forEach(b => b.onclick = () => load(+b.dataset.l));
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.lv && G.state !== 'menu') {
    const n = 4;
    for (let i = 0; i < n; i++) { if (G.state === 'won') break; step(dt / n); }
    if (G.state === 'fly') { G.trail.push([G.ball.x, G.ball.y]); if (G.trail.length > 90) G.trail.shift(); }
  } else G.t += dt;
  draw();
}
Account.ready.then(() => { resize(); load(0); showLevels(); requestAnimationFrame(loop); });
window.__og = { G, load, LEVELS, step };
