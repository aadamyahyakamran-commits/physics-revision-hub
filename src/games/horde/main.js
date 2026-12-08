import { mountHeader, esc, toast, coinToast, fmt } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { WEAPONS, PASSIVES, ENEMIES, waveAt, RUN_LENGTH } from './data.js';
import './style.css';

mountHeader({ crumb: 'Hordebreaker', home: '../index.html' });
document.title = 'Hordebreaker · Physics Revision Hub';

document.body.insertAdjacentHTML('beforeend', `
<main class="hb">
  <canvas id="cv"></canvas>
  <div class="hud" id="hud">
    <div class="xp"><i id="xpbar"></i><span id="lvl">LV 1</span></div>
    <div class="top"><b id="clock">00:00</b><span id="kills">0 kills</span></div>
    <div class="slots" id="slots"></div>
    <button class="btn small ghost pause" id="pauseBtn">Pause (Esc)</button>
  </div>
  <div class="ov" id="ov"></div>
</main>`);
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const ov = document.getElementById('ov');
let W = 0, H = 0, dpr = 1;
function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
addEventListener('resize', resize);

// ---------------- sprites (pre-rendered glow so we can draw hundreds cheaply)
function sprite(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.translate(size / 2, size / 2); draw(g); return c;
}
function shapePath(g, shape, r) {
  g.beginPath();
  if (shape === 'circle') g.arc(0, 0, r, 0, 7);
  else if (shape === 'tri') { g.moveTo(r, 0); g.lineTo(-r * .8, r * .8); g.lineTo(-r * .8, -r * .8); g.closePath(); }
  else if (shape === 'square') { g.rect(-r * .85, -r * .85, r * 1.7, r * 1.7); }
  else if (shape === 'diamond') { g.moveTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.lineTo(0, -r); g.closePath(); }
  else if (shape === 'hex') { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
  else { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = i % 2 ? r * .72 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); }
}
const SPR = {};
for (const [k, e] of Object.entries(ENEMIES)) {
  const size = Math.ceil(e.r * 4.2);
  SPR[k] = sprite(size, g => {
    g.shadowColor = e.color; g.shadowBlur = e.r * 0.9;
    shapePath(g, e.shape, e.r); g.fillStyle = '#0d0e18'; g.fill();
    g.lineWidth = Math.max(2.5, e.r * 0.18); g.strokeStyle = e.color; g.stroke();
    g.shadowBlur = 0;
    // eyes
    g.fillStyle = '#fff'; const ey = e.r * 0.28;
    g.beginPath(); g.arc(e.r * 0.25, -ey, e.r * 0.13, 0, 7); g.arc(e.r * 0.25, ey, e.r * 0.13, 0, 7); g.fill();
    g.fillStyle = e.color; g.beginPath(); g.arc(e.r * 0.3, -ey, e.r * 0.06, 0, 7); g.arc(e.r * 0.3, ey, e.r * 0.06, 0, 7); g.fill();
  });
  SPR[k + '_hit'] = sprite(size, g => { shapePath(g, e.shape, e.r); g.fillStyle = '#fff'; g.fill(); });
}
const GEM = { 1: sprite(24, g => { g.shadowColor = '#36dcff'; g.shadowBlur = 8; shapePath(g, 'diamond', 6); g.fillStyle = '#36dcff'; g.fill(); }),
  5: sprite(30, g => { g.shadowColor = '#c6ff2e'; g.shadowBlur = 10; shapePath(g, 'diamond', 8); g.fillStyle = '#c6ff2e'; g.fill(); }),
  25: sprite(40, g => { g.shadowColor = '#ff3d7f'; g.shadowBlur = 14; shapePath(g, 'diamond', 11); g.fillStyle = '#ff3d7f'; g.fill(); }) };
const GLOW = sprite(64, g => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); });

// ---------------- audio
let ac;
function A() { if (!ac) try { ac = new AudioContext(); } catch {} if (ac?.state === 'suspended') ac.resume(); return ac; }
const lastSnd = {};
function snd(kind) {
  const a = A(); if (!a) return;
  const now = a.currentTime;
  if (lastSnd[kind] && now - lastSnd[kind] < ({ hit: 0.03, shoot: 0.05, gem: 0.03, die: 0.03 }[kind] || 0)) return;
  lastSnd[kind] = now;
  const o = a.createOscillator(), g = a.createGain();
  const P = { shoot: ['square', 880, 440, 0.03, 0.06], hit: ['triangle', 300, 120, 0.05, 0.06], die: ['sawtooth', 200, 60, 0.04, 0.1], gem: ['sine', 1200 + Math.random() * 400, 1800, 0.04, 0.08], hurt: ['sawtooth', 180, 60, 0.12, 0.25], level: ['triangle', 440, 1320, 0.14, 0.5], nova: ['sine', 120, 40, 0.25, 0.35], zap: ['square', 1400, 300, 0.04, 0.1], boom: ['sawtooth', 120, 30, 0.14, 0.35], boss: ['sawtooth', 70, 40, 0.3, 1.4] }[kind];
  o.type = P[0]; o.frequency.setValueAtTime(P[1], now); o.frequency.exponentialRampToValueAtTime(P[2], now + P[4]);
  g.gain.setValueAtTime(P[3], now); g.gain.exponentialRampToValueAtTime(0.0001, now + P[4]);
  o.connect(g).connect(a.destination); o.start(now); o.stop(now + P[4] + 0.02);
}

// ---------------- input
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape' && S && !S.over) togglePause();
  if (S?.choosing && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) pickCard(+e.code.slice(-1) - 1);
});
addEventListener('keyup', e => { keys[e.code] = false; });
const stick = { on: false, x0: 0, y0: 0, x: 0, y: 0 };
cv.addEventListener('pointerdown', e => { A(); stick.on = true; stick.x0 = stick.x = e.clientX; stick.y0 = stick.y = e.clientY; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (stick.on) { stick.x = e.clientX; stick.y = e.clientY; } });
cv.addEventListener('pointerup', () => { stick.on = false; });
document.getElementById('pauseBtn').onclick = () => togglePause();

// ---------------- state
let S = null;
function newRun() {
  S = {
    t: 0, kills: 0, over: false, paused: false, choosing: false, slowmo: 0,
    p: { x: 0, y: 0, vx: 0, vy: 0, hp: 100, max: 100, speed: 210, ang: 0, inv: 0, level: 1, xp: 0, next: 6, trail: [] },
    weapons: { blaster: 1 }, passives: {}, cds: {}, orbitA: 0,
    enemies: [], bullets: [], ebullets: [], gems: [], parts: [], texts: [], rings: [], bolts: [], beams: [], rockets: [],
    spawnAcc: 0, nextElite: 90, bossAt: [300, 540], bossIdx: 0, shake: 0, hurtFlash: 0, combo: 0, comboT: 0,
  };
  ov.style.display = 'none'; ov.innerHTML = '';
  renderSlots();
}
const lv = id => S.weapons[id] || 0;
const pv = id => S.passives[id] || 0;
const dmgMul = () => 1 + pv('might') * 0.15;
const cdMul = () => Math.pow(0.92, pv('haste'));
const areaMul = () => 1 + pv('area') * 0.12;

// ---------------- spatial hash
const CELL = 64;
let grid = new Map();
function rebuildGrid() {
  grid = new Map();
  for (const e of S.enemies) { const k = ((e.x / CELL) | 0) + ',' + ((e.y / CELL) | 0); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); }
}
function near(x, y, r, fn) {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const l = grid.get(i + ',' + j); if (l) for (const e of l) if (!e.dead) fn(e); }
}
function nearest(x, y, maxR = 700, exclude) {
  let best = null, bd = maxR * maxR;
  for (const e of S.enemies) { if (e.dead || exclude?.has(e)) continue; const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd) { bd = d; best = e; } }
  return best;
}

// ---------------- enemies
function spawn(type, hpMul = 1, at) {
  const d = ENEMIES[type];
  const a = Math.random() * Math.PI * 2, R = Math.hypot(W, H) / 2 + 60;
  const x = at ? at[0] : S.p.x + Math.cos(a) * R, y = at ? at[1] : S.p.y + Math.sin(a) * R;
  S.enemies.push({ type, d, x, y, vx: 0, vy: 0, hp: d.hp * hpMul, max: d.hp * hpMul, r: d.r, flash: 0, kb: 0, shotT: 2 + Math.random() * 2, dead: false });
}
function hurtEnemy(e, dmg, kx = 0, ky = 0, knock = 120) {
  if (e.dead) return;
  const crit = Math.random() < 0.08;
  dmg = Math.round(dmg * dmgMul() * (crit ? 2 : 1));
  e.hp -= dmg; e.flash = 0.08;
  const kl = Math.hypot(kx, ky) || 1;
  if (!e.d.boss) { e.vx += kx / kl * knock; e.vy += ky / kl * knock; }
  S.texts.push({ x: e.x + (Math.random() - .5) * 10, y: e.y - e.r, v: crit ? `${dmg}!` : dmg, t: 0, crit });
  snd('hit');
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.dead = true; S.kills++; S.combo++; S.comboT = 2;
  snd('die');
  burst(e.x, e.y, e.d.boss ? 120 : e.d.elite ? 50 : 12, e.d.color, e.d.boss ? 9 : 5);
  const xp = e.d.xp;
  const tier = xp >= 25 ? 25 : xp >= 5 ? 5 : 1;
  S.gems.push({ x: e.x, y: e.y, v: xp, tier, pull: false });
  if (e.d.elite || e.d.boss) { S.gems.push({ x: e.x + 20, y: e.y, v: 0, chest: true }); S.shake = Math.max(S.shake, e.d.boss ? 22 : 10); }
  if (e.d.boss) { snd('boom'); S.rings.push({ x: e.x, y: e.y, r: 0, max: 600, color: '#ff2a3a', life: 1 }); }
}
function burst(x, y, n, color, sp = 5) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (0.4 + Math.random()); S.parts.push({ x, y, vx: Math.cos(a) * v * 60, vy: Math.sin(a) * v * 60, life: 0.5 + Math.random() * 0.4, t: 0, color, s: 2 + Math.random() * 3 }); }
}

// ---------------- weapons
function fireWeapons(dt) {
  const p = S.p;
  for (const id of Object.keys(S.weapons)) {
    const L = lv(id), B = WEAPONS[id].base;
    S.cds[id] = (S.cds[id] || 0) - dt;
    if (id === 'orbit') continue;
    if (S.cds[id] > 0) continue;
    if (id === 'blaster') {
      const cd = B.cd * cdMul() * (L >= 5 ? 0.6 : 1);
      S.cds[id] = cd;
      const tgt = nearest(p.x, p.y, 650); if (!tgt) { S.cds[id] = 0.1; continue; }
      const n = B.count + (L >= 2 ? 1 : 0) + (L >= 4 ? 1 : 0);
      const base = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.14;
        S.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * B.speed, vy: Math.sin(a) * B.speed, dmg: B.dmg * (L >= 3 ? 1.3 : 1), pierce: L >= 4 ? 1 : 0, life: 1.2, hit: new Set(), color: '#c6ff2e', r: 5 });
      }
      snd('shoot');
    } else if (id === 'nova') {
      S.cds[id] = (L >= 5 ? 1.6 : B.cd) * cdMul();
      const R = B.radius * (L >= 2 ? 1.35 : 1) * areaMul(), dmg = B.dmg * (L >= 3 ? 1.4 : 1), kn = L >= 4 ? 520 : B.knock;
      S.rings.push({ x: p.x, y: p.y, r: 0, max: R, color: '#ffc531', life: 1 });
      near(p.x, p.y, R, e => { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < R + e.r) hurtEnemy(e, dmg, e.x - p.x, e.y - p.y, kn); });
      snd('nova'); S.shake = Math.max(S.shake, 4);
    } else if (id === 'chain') {
      S.cds[id] = B.cd * cdMul() * (L >= 5 ? 0.5 : 1);
      let jumps = B.jumps + (L >= 2 ? 2 : 0) + (L >= 4 ? 2 : 0), from = { x: p.x, y: p.y }, hit = new Set(), pts = [[p.x, p.y]];
      const dmg = B.dmg * (L >= 3 ? 1.35 : 1);
      while (jumps-- > 0) { const e = nearest(from.x, from.y, hit.size ? 220 : 450, hit); if (!e) break; hit.add(e); pts.push([e.x, e.y]); hurtEnemy(e, dmg, e.x - from.x, e.y - from.y, 60); from = e; }
      if (pts.length > 1) { S.bolts.push({ pts, life: 0.18 }); snd('zap'); } else S.cds[id] = 0.2;
    } else if (id === 'rockets') {
      S.cds[id] = B.cd * cdMul();
      const n = B.count + (L >= 2 ? 1 : 0) + (L >= 4 ? 1 : 0) + (L >= 5 ? 2 : 0);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; S.rockets.push({ x: p.x, y: p.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, life: 3, tgt: null, dmg: B.dmg * (L >= 4 ? 1.3 : 1), blast: B.blast * (L >= 3 ? 1.4 : 1) * areaMul() }); }
    } else if (id === 'lance') {
      S.cds[id] = (L >= 5 ? 0.9 : B.cd) * cdMul();
      const dirs = [p.ang]; if (L >= 4) dirs.push(p.ang + Math.PI);
      const w = B.width * (L >= 3 ? 2 : 1) * areaMul(), dmg = B.dmg * (L >= 2 ? 1.4 : 1), len = 520;
      for (const a of dirs) {
        S.beams.push({ x: p.x, y: p.y, a, len, w, life: 0.25 });
        const cx = Math.cos(a), cy = Math.sin(a);
        for (const e of S.enemies) {
          if (e.dead) continue;
          const rx = e.x - p.x, ry = e.y - p.y, along = rx * cx + ry * cy;
          if (along < 0 || along > len) continue;
          if (Math.abs(rx * cy - ry * cx) < w + e.r) hurtEnemy(e, dmg, cx, cy, 90);
        }
      }
      snd('zap');
    }
  }
  // orbit blades: continuous
  if (lv('orbit')) {
    const L = lv('orbit'), B = WEAPONS.orbit.base;
    const n = B.count + (L >= 2 ? 1 : 0) + (L >= 4 ? 1 : 0) + (L >= 5 ? 1 : 0);
    const R = B.radius * (L >= 4 ? 1.25 : 1) * areaMul();
    S.orbitA += dt * B.spin * (L >= 5 ? 1.4 : 1);
    S.orbitPts = [];
    for (let i = 0; i < n; i++) {
      const a = S.orbitA + i / n * Math.PI * 2, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R;
      S.orbitPts.push([x, y, a]);
      near(x, y, 30, e => { if (Math.hypot(e.x - x, e.y - y) < e.r + 14 && (!e.orbT || S.t - e.orbT > 0.35)) { e.orbT = S.t; hurtEnemy(e, B.dmg * (L >= 3 ? 1.35 : 1), e.x - p.x, e.y - p.y, 160); } });
    }
  }
}

// ---------------- level ups
function choices() {
  const opts = [];
  const ownedW = Object.keys(S.weapons), ownedP = Object.keys(S.passives);
  for (const id of Object.keys(WEAPONS)) {
    const L = lv(id);
    if (L >= 5) continue;
    if (!L && ownedW.length >= 5) continue;
    opts.push({ kind: 'w', id, L, w: L ? 3 : 2 });
  }
  for (const id of Object.keys(PASSIVES)) {
    const L = pv(id);
    if (L >= PASSIVES[id].max) continue;
    if (!L && ownedP.length >= 5) continue;
    opts.push({ kind: 'p', id, L, w: 2 });
  }
  const out = [];
  while (out.length < 3 && opts.length) {
    const tot = opts.reduce((a, o) => a + o.w, 0); let r = Math.random() * tot, i = 0;
    for (; i < opts.length; i++) { r -= opts[i].w; if (r <= 0) break; }
    out.push(opts.splice(Math.min(i, opts.length - 1), 1)[0]);
  }
  if (!out.length) out.push({ kind: 'heal' });
  return out;
}
let cards = [];
function levelUp() {
  S.choosing = true; snd('level');
  S.rings.push({ x: S.p.x, y: S.p.y, r: 0, max: 260, color: '#c6ff2e', life: 1 });
  cards = choices();
  ov.style.display = 'grid';
  ov.innerHTML = `<div class="lvl"><h2>LEVEL ${S.p.level}</h2><p>Pick an upgrade</p><div class="cards">${cards.map((c, i) => {
    if (c.kind === 'heal') return `<button class="card" data-i="${i}"><span class="ic" style="--c:#ff3d7f">♥</span><b>Full repair</b><span>Restore all HP</span><kbd>${i + 1}</kbd></button>`;
    const D = c.kind === 'w' ? WEAPONS[c.id] : PASSIVES[c.id];
    const desc = c.kind === 'w' ? D.desc[c.L] : D.desc;
    return `<button class="card ${c.L ? '' : 'new'}" data-i="${i}"><span class="ic" style="--c:${D.color || '#ffffff'}">${D.icon}</span><b>${esc(D.name)}</b><em>${c.L ? `Level ${c.L + 1}` : 'NEW'}</em><span>${esc(desc)}</span><kbd>${i + 1}</kbd></button>`;
  }).join('')}</div></div>`;
  ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pickCard(+b.dataset.i));
}
function pickCard(i) {
  const c = cards[i]; if (!c || !S.choosing) return;
  if (c.kind === 'w') S.weapons[c.id] = (S.weapons[c.id] || 0) + 1;
  else if (c.kind === 'p') { S.passives[c.id] = (S.passives[c.id] || 0) + 1; if (c.id === 'vigor') { S.p.max += 25; S.p.hp = Math.min(S.p.max, S.p.hp + 25); } }
  else S.p.hp = S.p.max;
  S.choosing = false; ov.style.display = 'none'; ov.innerHTML = '';
  renderSlots();
  if (S.p.xp >= S.p.next) gainLevel();
}
function gainLevel() { S.p.xp -= S.p.next; S.p.level++; S.p.next = Math.floor(6 + S.p.level * 4.5 + S.p.level ** 1.6); levelUp(); }
function openChest() {
  const owned = Object.keys(S.weapons).filter(id => lv(id) < 5);
  if (owned.length) { const id = owned[(Math.random() * owned.length) | 0]; S.weapons[id]++; toast(`Chest: ${WEAPONS[id].name} → level ${S.weapons[id]}`); }
  else { S.p.hp = S.p.max; toast('Chest: full repair'); }
  renderSlots(); snd('level');
}
function renderSlots() {
  document.getElementById('slots').innerHTML = Object.entries(S.weapons).map(([id, L]) => `<span class="slot" title="${WEAPONS[id].name}" style="--c:${WEAPONS[id].color}">${WEAPONS[id].icon}<i>${L}</i></span>`).join('') + Object.entries(S.passives).map(([id, L]) => `<span class="slot p" title="${PASSIVES[id].name}">${PASSIVES[id].icon}<i>${L}</i></span>`).join('');
}

// ---------------- update
function update(dt) {
  const p = S.p;
  S.t += dt;
  // movement
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (stick.on) { const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy); if (d > 8) { mx = dx / Math.max(d, 50); my = dy / Math.max(d, 50); } }
  const ml = Math.hypot(mx, my);
  const spd = p.speed * (1 + pv('boots') * 0.1);
  if (ml > 0) { mx /= Math.max(1, ml); my /= Math.max(1, ml); p.ang = Math.atan2(my, mx); }
  p.vx += (mx * spd - p.vx) * Math.min(1, dt * 12); p.vy += (my * spd - p.vy) * Math.min(1, dt * 12);
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.trail.push([p.x, p.y]); if (p.trail.length > 14) p.trail.shift();
  p.inv -= dt; if (pv('regen')) p.hp = Math.min(p.max, p.hp + pv('regen') * dt);
  // spawning
  const w = waveAt(S.t / 60);
  S.spawnAcc += dt * w.rate;
  while (S.spawnAcc > 1 && S.enemies.length < 420) {
    S.spawnAcc--;
    const tot = w.pool.reduce((a, b) => a + b[1], 0); let r = Math.random() * tot, type = w.pool[0][0];
    for (const [k, wt] of w.pool) { r -= wt; if (r <= 0) { type = k; break; } }
    if (type === 'swarm') { const a = Math.random() * 6.283, R = Math.hypot(W, H) / 2 + 60; for (let i = 0; i < 6; i++) spawn('swarm', w.hpMul, [p.x + Math.cos(a) * R + (Math.random() - .5) * 60, p.y + Math.sin(a) * R + (Math.random() - .5) * 60]); }
    else spawn(type, w.hpMul);
  }
  if (S.t > S.nextElite) { S.nextElite += 60; spawn('elite', w.hpMul); toast('An elite appeared'); }
  if (S.bossIdx < S.bossAt.length && S.t > S.bossAt[S.bossIdx]) { S.bossIdx++; spawn('boss', 1 + S.bossIdx * 0.6); snd('boss'); S.shake = 14; bossBanner(); }
  rebuildGrid();
  // enemies
  for (const e of S.enemies) {
    if (e.dead) continue;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    let sp = e.d.speed * (e.type === 'dasher' ? (0.6 + 0.8 * (Math.sin(S.t * 3 + e.x) > 0.3 ? 1.4 : 0.6)) : 1);
    if (e.d.ranged && d < 300) sp *= -0.3;
    e.vx += (dx / d * sp - e.vx) * Math.min(1, dt * 4); e.vy += (dy / d * sp - e.vy) * Math.min(1, dt * 4);
    // separation
    near(e.x, e.y, e.r * 2, o => { if (o === e) return; const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy), min = e.r + o.r; if (od > 0 && od < min) { const push = (min - od) / od * 0.5; e.x += ox * push; e.y += oy * push; } });
    e.x += e.vx * dt; e.y += e.vy * dt; e.flash -= dt;
    if (d < e.r + 14 && p.inv <= 0) { p.hp -= e.d.dmg; p.inv = 0.5; S.shake = 9; S.hurtFlash = 1; snd('hurt'); }
    if (e.d.ranged) { e.shotT -= dt; if (e.shotT <= 0 && d < 520) { e.shotT = 2.4; S.ebullets.push({ x: e.x, y: e.y, vx: dx / d * 220, vy: dy / d * 220, life: 4, dmg: e.d.dmg }); } }
    if (e.d.boss) { e.shotT -= dt; if (e.shotT <= 0) { e.shotT = 1.8; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + S.t; S.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, life: 5, dmg: 12 }); } } }
    if (d > 1600) e.dead = true;
  }
  fireWeapons(dt);
  // bullets
  for (const b of S.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    near(b.x, b.y, 30, e => { if (b.life <= 0 || b.hit.has(e)) return; if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) { b.hit.add(e); hurtEnemy(e, b.dmg, b.vx, b.vy, 110); if (b.pierce-- <= 0) b.life = 0; burst(b.x, b.y, 3, b.color, 2); } });
  }
  for (const r of S.rockets) {
    r.life -= dt;
    if (!r.tgt || r.tgt.dead) r.tgt = nearest(r.x, r.y, 600);
    if (r.tgt) { const dx = r.tgt.x - r.x, dy = r.tgt.y - r.y, d = Math.hypot(dx, dy) || 1; r.vx += dx / d * 1400 * dt; r.vy += dy / d * 1400 * dt; const sp = Math.hypot(r.vx, r.vy); if (sp > 520) { r.vx *= 520 / sp; r.vy *= 520 / sp; } if (d < r.tgt.r + 8) r.life = 0; }
    r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.random() < 0.6) S.parts.push({ x: r.x, y: r.y, vx: 0, vy: 0, life: 0.3, t: 0, color: '#ff9a3d', s: 3 });
    if (r.life <= 0) { S.rings.push({ x: r.x, y: r.y, r: 0, max: r.blast, color: '#ff7a3d', life: 1 }); near(r.x, r.y, r.blast, e => { if (Math.hypot(e.x - r.x, e.y - r.y) < r.blast + e.r) hurtEnemy(e, r.dmg, e.x - r.x, e.y - r.y, 200); }); burst(r.x, r.y, 14, '#ff7a3d', 4); snd('boom'); S.shake = Math.max(S.shake, 3); }
  }
  for (const b of S.ebullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (Math.hypot(b.x - p.x, b.y - p.y) < 16 && p.inv <= 0) { p.hp -= b.dmg; p.inv = 0.5; b.life = 0; S.shake = 8; S.hurtFlash = 1; snd('hurt'); }
  }
  // gems
  const mag = 90 * (1 + pv('magnet') * 0.4);
  for (const g of S.gems) {
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (d < mag) g.pull = true;
    if (g.pull) { const sp = 520; g.x += dx / d * sp * dt; g.y += dy / d * sp * dt; }
    if (d < 18) {
      g.taken = true;
      if (g.chest) openChest();
      else { p.xp += g.v; snd('gem'); }
    }
  }
  // cleanup
  S.enemies = S.enemies.filter(e => !e.dead);
  S.bullets = S.bullets.filter(b => b.life > 0);
  S.rockets = S.rockets.filter(r => r.life > 0);
  S.ebullets = S.ebullets.filter(b => b.life > 0);
  S.gems = S.gems.filter(g => !g.taken);
  if (S.gems.length > 500) S.gems.splice(0, S.gems.length - 500);
  for (const q of S.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; }
  S.parts = S.parts.filter(q => q.t < q.life);
  for (const t of S.texts) t.t += dt;
  S.texts = S.texts.filter(t => t.t < 0.7);
  for (const r of S.rings) { r.life -= dt * 2.2; r.r = r.max * (1 - r.life ** 3); }
  S.rings = S.rings.filter(r => r.life > 0);
  for (const b of S.bolts) b.life -= dt; S.bolts = S.bolts.filter(b => b.life > 0);
  for (const b of S.beams) b.life -= dt; S.beams = S.beams.filter(b => b.life > 0);
  S.comboT -= dt; if (S.comboT <= 0) S.combo = 0;
  S.shake *= Math.exp(-dt * 10); S.hurtFlash *= Math.exp(-dt * 5);
  if (p.xp >= p.next && !S.choosing) gainLevel();
  if (p.hp <= 0) endRun(false);
  if (S.t >= RUN_LENGTH) endRun(true);
}

function bossBanner() {
  const b = document.createElement('div'); b.className = 'boss-ban'; b.innerHTML = '<b>THE WARDEN</b><span>has entered the arena</span>';
  document.querySelector('.hb').appendChild(b); setTimeout(() => b.remove(), 2600);
}

// ---------------- draw
function draw() {
  const p = S.p;
  const sx = (Math.random() - .5) * S.shake, sy = (Math.random() - .5) * S.shake;
  const ox = W / 2 - p.x + sx, oy = H / 2 - p.y + sy;
  ctx.fillStyle = '#07070d'; ctx.fillRect(0, 0, W, H);
  // floor grid with hex-ish dots
  ctx.save(); ctx.translate(ox, oy);
  const g = 80, x0 = Math.floor((p.x - W / 2) / g) * g - g, y0 = Math.floor((p.y - H / 2) / g) * g - g;
  ctx.strokeStyle = '#151627'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x < p.x + W / 2 + g; x += g) { ctx.moveTo(x, y0); ctx.lineTo(x, p.y + H / 2 + g); }
  for (let y = y0; y < p.y + H / 2 + g; y += g) { ctx.moveTo(x0, y); ctx.lineTo(p.x + W / 2 + g, y); }
  ctx.stroke();
  ctx.fillStyle = '#23254080';
  for (let x = x0; x < p.x + W / 2 + g; x += g) for (let y = y0; y < p.y + H / 2 + g; y += g) ctx.fillRect(x - 2, y - 2, 4, 4);
  // gems
  for (const gm of S.gems) {
    if (gm.chest) { ctx.save(); ctx.translate(gm.x, gm.y); ctx.rotate(Math.sin(S.t * 4) * 0.2); ctx.shadowColor = '#ffe14d'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffe14d'; ctx.fillRect(-12, -9, 24, 18); ctx.fillStyle = '#7a5a00'; ctx.fillRect(-12, -2, 24, 4); ctx.restore(); ctx.shadowBlur = 0; continue; }
    const s = GEM[gm.tier]; ctx.drawImage(s, gm.x - s.width / 2, gm.y - s.height / 2);
  }
  // nova rings
  for (const r of S.rings) { ctx.strokeStyle = r.color; ctx.globalAlpha = Math.max(0, r.life); ctx.lineWidth = 8 * r.life + 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // enemies
  for (const e of S.enemies) {
    const s = e.flash > 0 ? SPR[e.type + '_hit'] : SPR[e.type];
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(a); const wob = 1 + Math.sin(S.t * 10 + e.x * 0.1) * 0.04; ctx.scale(wob, 1 / wob);
    ctx.drawImage(s, -s.width / 2, -s.height / 2); ctx.restore();
    if (e.d.elite || e.d.boss) { ctx.fillStyle = '#000a'; ctx.fillRect(e.x - e.r, e.y - e.r - 14, e.r * 2, 5); ctx.fillStyle = e.d.color; ctx.fillRect(e.x - e.r, e.y - e.r - 14, e.r * 2 * Math.max(0, e.hp / e.max), 5); }
  }
  // additive layer
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.bullets) { ctx.drawImage(GLOW, b.x - 14, b.y - 14, 28, 28); ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
  for (const b of S.ebullets) { ctx.globalAlpha = 0.9; ctx.fillStyle = '#ff3d7f'; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, 7); ctx.fill(); ctx.drawImage(GLOW, b.x - 14, b.y - 14, 28, 28); }
  ctx.globalAlpha = 1;
  for (const r of S.rockets) { ctx.fillStyle = '#ffd38a'; ctx.beginPath(); ctx.arc(r.x, r.y, 4, 0, 7); ctx.fill(); ctx.drawImage(GLOW, r.x - 12, r.y - 12, 24, 24); }
  for (const q of S.parts) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); }
  ctx.globalAlpha = 1;
  for (const b of S.bolts) {
    ctx.strokeStyle = `rgba(200,170,255,${b.life / 0.18})`; ctx.lineWidth = 3;
    ctx.beginPath(); b.pts.forEach(([x, y], i) => { if (!i) ctx.moveTo(x, y); else { const [px, py] = b.pts[i - 1]; for (let k = 1; k <= 4; k++) ctx.lineTo(px + (x - px) * k / 4 + (Math.random() - .5) * 18, py + (y - py) * k / 4 + (Math.random() - .5) * 18); } }); ctx.stroke();
  }
  for (const bm of S.beams) {
    ctx.save(); ctx.translate(bm.x, bm.y); ctx.rotate(bm.a); ctx.globalAlpha = bm.life / 0.25;
    const gr = ctx.createLinearGradient(0, -bm.w, 0, bm.w); gr.addColorStop(0, 'rgba(255,61,127,0)'); gr.addColorStop(0.5, 'rgba(255,200,230,1)'); gr.addColorStop(1, 'rgba(255,61,127,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, -bm.w, bm.len, bm.w * 2); ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (S.orbitPts) for (const [x, y, a] of S.orbitPts) { ctx.drawImage(GLOW, x - 20, y - 20, 40, 40); ctx.save(); ctx.translate(x, y); ctx.rotate(a * 3); ctx.fillStyle = '#36dcff'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(0, 4); ctx.lineTo(-12, 0); ctx.lineTo(0, -4); ctx.fill(); ctx.restore(); }
  // player trail + ship
  p.trail.forEach(([x, y], i) => { ctx.globalAlpha = i / p.trail.length * 0.5; ctx.drawImage(GLOW, x - 10, y - 10, 20, 20); });
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
  if (p.inv > 0 && Math.floor(S.t * 20) % 2) ctx.globalAlpha = 0.45;
  ctx.shadowColor = '#c6ff2e'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#10140a'; ctx.strokeStyle = '#c6ff2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, 12); ctx.lineTo(-6, 0); ctx.lineTo(-12, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, 7); ctx.fill();
  ctx.restore(); ctx.globalAlpha = 1;
  // hp bar
  ctx.fillStyle = '#000a'; ctx.fillRect(p.x - 22, p.y + 24, 44, 5); ctx.fillStyle = p.hp / p.max > 0.35 ? '#c6ff2e' : '#ff3d5a'; ctx.fillRect(p.x - 22, p.y + 24, 44 * Math.max(0, p.hp / p.max), 5);
  // damage numbers
  ctx.textAlign = 'center';
  for (const t of S.texts) { ctx.globalAlpha = 1 - t.t / 0.7; ctx.font = `700 ${t.crit ? 20 : 14}px "Chakra Petch", sans-serif`; ctx.fillStyle = t.crit ? '#ffe14d' : '#fff'; ctx.fillText(t.v, t.x, t.y - t.t * 40); }
  ctx.globalAlpha = 1;
  ctx.restore();
  // vignette + hurt flash
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(${S.hurtFlash > 0.05 ? '120,0,20' : '0,0,0'},${0.55 + S.hurtFlash * 0.3})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (S.combo >= 15) { ctx.font = '700 24px "Chakra Petch", sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffc531'; ctx.fillText(`${S.combo} COMBO`, W - 20, H - 64); }
  // stick
  if (stick.on) { ctx.strokeStyle = '#ffffff44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(stick.x0, stick.y0 - cv.getBoundingClientRect().top, 50, 0, 7); ctx.stroke(); }
}
function hud() {
  const p = S.p;
  document.getElementById('xpbar').style.width = Math.min(100, p.xp / p.next * 100) + '%';
  document.getElementById('lvl').textContent = 'LV ' + p.level;
  const left = Math.max(0, RUN_LENGTH - S.t);
  document.getElementById('clock').textContent = `${String(Math.floor(S.t / 60)).padStart(2, '0')}:${String(Math.floor(S.t % 60)).padStart(2, '0')}`;
  document.getElementById('kills').textContent = `${fmt(S.kills)} kills · survive ${Math.ceil(left / 60)} more min`;
}

// ---------------- flow
function togglePause() {
  if (!S || S.over || S.choosing) return;
  S.paused = !S.paused;
  ov.style.display = S.paused ? 'grid' : 'none';
  if (S.paused) { ov.innerHTML = `<div class="lvl"><h2>PAUSED</h2><div class="row"><button class="btn primary" id="res">Resume</button><button class="btn" id="quit">Give up</button></div></div>`; ov.querySelector('#res').onclick = togglePause; ov.querySelector('#quit').onclick = () => { S.paused = false; endRun(false); }; }
}
function endRun(won) {
  if (S.over) return;
  S.over = true;
  const mins = S.t / 60;
  const coins = Math.round(S.kills / 12 + mins * 12 + S.p.level * 2 + (won ? 150 : 0));
  const hd = Account.data.horde;
  const best = { time: Math.max(hd.bestTime, Math.round(S.t)), kills: Math.max(hd.bestKills, S.kills), wins: hd.wins + (won ? 1 : 0), runs: hd.runs + 1 };
  const newBest = S.t > hd.bestTime + 0.5;
  Account.update(d => { d.horde.bestTime = best.time; d.horde.bestKills = best.kills; d.horde.wins = best.wins; d.horde.runs = best.runs; });
  Account.addCoins(coins); coinToast(coins, 'run');
  ov.style.display = 'grid';
  ov.innerHTML = `<div class="lvl end ${won ? 'won' : ''}"><h2>${won ? 'YOU SURVIVED' : 'OVERRUN'}</h2>
    <div class="stats"><div><small>Time</small><b>${Math.floor(S.t / 60)}:${String(Math.floor(S.t % 60)).padStart(2, '0')}</b>${newBest ? '<em>NEW BEST</em>' : ''}</div><div><small>Kills</small><b>${fmt(S.kills)}</b></div><div><small>Level</small><b>${S.p.level}</b></div><div><small>Coins</small><b style="color:var(--gold)">+${coins}</b></div></div>
    <div class="row"><button class="btn primary" id="again">Run again</button><button class="btn ghost" id="menu">Menu</button></div></div>`;
  ov.querySelector('#again').onclick = () => { newRun(); };
  ov.querySelector('#menu').onclick = showMenu;
}
function showMenu() {
  S = null;
  ov.style.display = 'grid';
  const hd = Account.data.horde;
  ov.innerHTML = `<div class="lvl start"><h1>HORDE<span>BREAKER</span></h1>
    <p>Survive ten minutes against an endless neon horde. Your weapons fire on their own. You just move, grab the XP and pick upgrades.</p>
    <div class="stats"><div><small>Best time</small><b>${Math.floor(hd.bestTime / 60)}:${String(hd.bestTime % 60).padStart(2, '0')}</b></div><div><small>Best kills</small><b>${fmt(hd.bestKills)}</b></div><div><small>Wins</small><b>${hd.wins}</b></div></div>
    <button class="btn primary big" id="go">START RUN</button>
    <p class="keys">WASD / arrows to move · drag on touchscreens · Esc to pause · 1/2/3 to pick upgrades</p></div>`;
  ov.querySelector('#go').onclick = () => { A(); newRun(); };
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S) { ctx.fillStyle = '#07070d'; ctx.fillRect(0, 0, W, H); return; }
  if (!S.paused && !S.choosing && !S.over) { const steps = 2; for (let i = 0; i < steps; i++) update(dt / steps); }
  draw(); hud();
}
Account.ready.then(() => { resize(); showMenu(); requestAnimationFrame(loop); });
window.__hb = { get S() { return S; }, newRun, keys, endRun, pickCard, step: dt => update(dt), draw };
