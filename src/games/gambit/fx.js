// Hype animations for Brilliant / Great / Best / Blunder, plus chess sounds.
import { KINDS, badgeSVG } from './classify.js';

let ac;
function audio() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function tone(freq, t0, dur, { type = 'sine', vol = 0.2, slide = 0, attack = 0.005 } = {}) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), a.currentTime + t0 + dur);
  g.gain.setValueAtTime(0, a.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, a.currentTime + t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
function noise(t0, dur, vol = 0.2, freq = 1200) {
  const a = audio(); if (!a) return;
  const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = a.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + t0);
}
export const sfx = {
  move() { noise(0, 0.07, 0.5, 900); tone(180, 0, 0.06, { type: 'triangle', vol: 0.15 }); },
  capture() { noise(0, 0.12, 0.7, 1500); tone(120, 0, 0.1, { type: 'triangle', vol: 0.25 }); },
  check() { tone(660, 0, 0.12, { type: 'square', vol: 0.06 }); tone(880, 0.08, 0.16, { type: 'square', vol: 0.05 }); },
  castle() { noise(0, 0.07, 0.5, 900); noise(0.11, 0.07, 0.5, 900); },
  end() { [523, 659, 784].forEach((f, i) => tone(f, i * 0.12, 0.4, { type: 'triangle', vol: 0.12 })); },
  brilliant() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.06, 0.5, { type: 'triangle', vol: 0.11 })); tone(55, 0, 0.5, { type: 'sine', vol: 0.5, slide: 0.5 }); noise(0, 0.6, 0.25, 6000); },
  great() { [587, 740, 880, 1175].forEach((f, i) => tone(f, i * 0.07, 0.4, { type: 'triangle', vol: 0.11 })); tone(70, 0, 0.35, { vol: 0.35, slide: 0.6 }); },
  best() { [659, 988].forEach((f, i) => tone(f, i * 0.09, 0.35, { type: 'triangle', vol: 0.12 })); },
  blunder() { tone(330, 0, 0.35, { type: 'sawtooth', vol: 0.09, slide: 0.7 }); tone(247, 0.3, 0.35, { type: 'sawtooth', vol: 0.09, slide: 0.7 }); tone(165, 0.6, 0.8, { type: 'sawtooth', vol: 0.1, slide: 0.4 }); tone(45, 0, 0.6, { vol: 0.55, slide: 0.5 }); noise(0, 0.4, 0.5, 300); },
};

const FX_CSS = `
.fx-layer { position:absolute; inset:-14%; pointer-events:none; z-index:30; overflow:visible; }
.fx-layer canvas { position:absolute; inset:0; width:100%; height:100%; }
.fx-text { position:absolute; left:50%; top:46%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:6px; white-space:nowrap; }
.fx-word { font: italic 900 clamp(44px, 11vmin, 124px)/0.95 'Chakra Petch', 'Arial Black', sans-serif; letter-spacing: 1px; color:#fff; -webkit-text-stroke: 2px rgba(0,0,0,.25); }
.fx-page { position: fixed; inset: 0; z-index: 500; pointer-events: none; animation: fxPage .9s ease-out forwards; }
@keyframes fxPage { 0% { opacity: .85; } 100% { opacity: 0; } }
.page-shake { animation: pageShake .6s cubic-bezier(.36,.07,.19,.97); }
@keyframes pageShake { 10%,90% { transform: translate(-3px,2px); } 20%,80% { transform: translate(7px,-3px); } 30%,50%,70% { transform: translate(-12px,5px) rotate(-.4deg); } 40%,60% { transform: translate(12px,-5px) rotate(.4deg); } }
.board-sad { filter: grayscale(.85) brightness(.75); transition: filter .2s; }
.fx-sub { font: 700 clamp(13px,2vmin,18px) 'Inter', sans-serif; color:#fff; background:#0009; padding:4px 12px; border-radius:999px; letter-spacing:.5px; }
.fx-icon svg { width: clamp(56px, 11vmin, 104px); height: clamp(56px, 11vmin, 104px); filter: drop-shadow(0 6px 18px #000a); }
.fx-in-slam { animation: fxSlam .55s cubic-bezier(.2,1.6,.4,1) both; }
.fx-in-drop { animation: fxDrop .7s cubic-bezier(.3,1.5,.5,1) both; }
.fx-out { animation: fxOut .45s ease-in forwards; }
.fx-spin { animation: fxSpin .7s cubic-bezier(.2,1.4,.4,1) both; }
.fx-glitch { animation: fxGlitch .12s steps(2) 6; }
@keyframes fxSlam { 0% { transform: scale(3.2) rotate(-6deg); opacity:0; filter: blur(12px); } 60% { opacity:1; filter: blur(0); } 100% { transform: scale(1) rotate(-3deg); } }
@keyframes fxDrop { 0% { transform: translateY(-140%) scaleY(1.4); opacity:0; } 100% { transform: none; opacity:1; } }
@keyframes fxOut { to { transform: translateY(-30px) scale(.9); opacity:0; filter: blur(6px); } }
@keyframes fxSpin { 0% { transform: scale(0) rotate(-200deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes fxGlitch { 0% { transform: translate(-4px, 2px) skewX(8deg); } 50% { transform: translate(5px,-2px) skewX(-6deg); } 100% { transform: none; } }
.board-pulse { animation: boardPulse .6s cubic-bezier(.2,1.4,.4,1); }
@keyframes boardPulse { 0% { transform: scale(1); } 30% { transform: scale(1.028); } 100% { transform: scale(1); } }
.board-shake { animation: boardShake .55s cubic-bezier(.36,.07,.19,.97); }
@keyframes boardShake { 10%,90% { transform: translate(-2px,1px) rotate(-.3deg); } 20%,80% { transform: translate(5px,-2px) rotate(.4deg); } 30%,50%,70% { transform: translate(-9px,3px) rotate(-.7deg); } 40%,60% { transform: translate(9px,-3px) rotate(.7deg); } }
.fx-vignette { position:absolute; inset:14%; border-radius:6px; pointer-events:none; animation: vig 1.1s ease-out forwards; }
@keyframes vig { 0% { opacity:0; } 12% { opacity:1; } 100% { opacity:0; } }
`;
let cssDone = false;

const PRESET = {
  brilliant: { word: 'BRILLIANT', sub: 'An outstanding sacrifice', colors: ['#1baca6', '#4ff0e0', '#ffffff', '#9bfff4'], count: 220, rings: 3, rays: true, shake: false, sound: 'brilliant', grad: 'linear-gradient(180deg,#eafffd 10%,#4ff0e0 55%,#16958f)' },
  great: { word: 'GREAT MOVE', sub: 'The only good move', colors: ['#5c8bb0', '#8fc1ff', '#ffffff'], count: 240, rings: 3, rays: true, lightning: true, page: 'radial-gradient(circle, #8fc1ff66, #5c8bb000 70%)', sound: 'great', grad: 'linear-gradient(180deg,#f0f7ff 10%,#8fc1ff 55%,#3f6f9a)' },
  best: { word: 'BEST MOVE', sub: 'Exactly what the engine wanted', colors: ['#81b64c', '#c6f08a', '#ffffff', '#ffd36b'], count: 160, rings: 2, stars: true, rays: true, page: 'radial-gradient(circle, #c6f08a44, #81b64c00 70%)', sound: 'best', grad: 'linear-gradient(180deg,#f5ffe9 10%,#b6e47a 55%,#5f8f33)' },
  blunder: { word: 'BLUNDER', sub: 'Oh no.', colors: ['#fa412d', '#7a120a', '#2b0a07', '#ff8a7a'], count: 160, rings: 2, crack: true, shake: true, page: 'radial-gradient(circle, transparent 30%, #ff1a0a99 100%)', sound: 'blunder', grad: 'linear-gradient(180deg,#ffd9d4 5%,#ff5b47 50%,#8d1207)' },
};

export function playFX(kind, boardWrap, origin /* {x,y} 0..1 board coords */, { sound = true, mine = true } = {}) {
  const P = PRESET[kind];
  if (!P) return;
  if (!cssDone) { document.head.insertAdjacentHTML('beforeend', `<style>${FX_CSS}</style>`); cssDone = true; }
  if (sound) sfx[P.sound]?.();
  boardWrap.querySelectorAll('.fx-layer').forEach(l => l.remove());
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  const cv = document.createElement('canvas');
  layer.appendChild(cv);
  boardWrap.appendChild(layer);

  const board = boardWrap.querySelector('.board');
  board.classList.remove('board-pulse', 'board-shake'); void board.offsetWidth;
  board.classList.add(P.shake ? 'board-shake' : 'board-pulse');
  if (P.page) { const pg = document.createElement('div'); pg.className = 'fx-page'; pg.style.background = P.page; document.body.appendChild(pg); setTimeout(() => pg.remove(), 950); }
  const gm = boardWrap.closest('.gm');
  if (P.shake && gm) { gm.classList.remove('page-shake'); void gm.offsetWidth; gm.classList.add('page-shake'); board.classList.add('board-sad'); setTimeout(() => board.classList.remove('board-sad'), 1100); }

  if (P.shake) {
    const v = document.createElement('div');
    v.className = 'fx-vignette';
    v.style.boxShadow = 'inset 0 0 120px 40px rgba(250,30,10,.75)';
    v.style.background = 'rgba(160,0,0,.18)';
    layer.appendChild(v);
  }

  const bolts = [];
  if (P.lightning) for (let i = 0; i < 5; i++) bolts.push({ seed: Math.random(), a: Math.random() * Math.PI * 2, t: i * 90 });
  const txt = document.createElement('div');
  txt.className = 'fx-text';
  txt.innerHTML = `<div class="fx-icon fx-spin">${badgeSVG(kind, 100)}</div>
    <div class="fx-word ${P.shake ? 'fx-in-drop' : 'fx-in-slam'}" style="background:${P.grad};-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(-3px 0 0 #ff2a6a99) drop-shadow(3px 0 0 #2ad4ff99) drop-shadow(0 0 22px ${P.colors[0]}) drop-shadow(0 5px 0 #000a)">${P.word}${kind === 'brilliant' ? ' !!' : kind === 'great' ? ' !' : kind === 'blunder' ? ' ??' : ''}</div>
    <div class="fx-sub">${mine ? P.sub : 'Opponent: ' + P.sub.toLowerCase()}</div>`;
  layer.appendChild(txt);
  if (P.shake) setTimeout(() => txt.querySelector('.fx-word')?.classList.add('fx-glitch'), 650);

  // ---- particles
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  // origin is in board coords; layer is board inflated by 14% each side
  const bx = W / 1.28; // board size in px
  const pad = W * (0.14 / 1.28);
  const cx = pad + origin.x * bx, cy = pad + origin.y * bx;
  const parts = [];
  for (let i = 0; i < P.count; i++) {
    const a = Math.random() * Math.PI * 2, sp = (P.crack ? 2 : 4) + Math.random() * (P.crack ? 6 : 12);
    parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (P.crack ? 2 : 3), life: 1, decay: 0.008 + Math.random() * 0.018,
      size: 2 + Math.random() * (P.stars ? 7 : 5), color: P.colors[(Math.random() * P.colors.length) | 0], rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
      shape: P.stars && Math.random() < .5 ? 'star' : (Math.random() < .25 ? 'diamond' : 'dot') });
  }
  const cracks = [];
  if (P.crack) for (let i = 0; i < 9; i++) {
    let a = Math.random() * Math.PI * 2, x = cx, y = cy; const pts = [[x, y]];
    const len = bx * (0.2 + Math.random() * 0.35);
    for (let d = 0; d < len; d += 12) { a += (Math.random() - .5) * 0.9; x += Math.cos(a) * 12; y += Math.sin(a) * 12; pts.push([x, y]); }
    cracks.push(pts);
  }
  const start = performance.now();
  const DUR = 2200;
  function star(x, y, r, rot) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * .45 : r, a = rot + i * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
  function frame(now) {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    // light rays
    if (P.rays && t < 1500) {
      const al = Math.min(1, t / 200) * Math.max(0, 1 - (t - 900) / 600);
      ctx.save(); ctx.translate(W / 2, H * 0.46); ctx.rotate(t / 1400);
      for (let i = 0; i < 14; i++) {
        ctx.rotate(Math.PI * 2 / 14);
        const g = ctx.createLinearGradient(0, 0, W * 0.6, 0);
        g.addColorStop(0, P.colors[1] + 'aa'); g.addColorStop(1, P.colors[1] + '00');
        ctx.globalAlpha = al * 0.55; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.6, -W * 0.05); ctx.lineTo(W * 0.6, W * 0.05); ctx.closePath(); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    // lightning (Great)
    for (const b of bolts) {
      const tt = t - b.t; if (tt < 0 || tt > 380 || ((tt / 40) | 0) % 2) continue;
      ctx.strokeStyle = '#e6f2ff'; ctx.lineWidth = 3; ctx.shadowColor = '#8fc1ff'; ctx.shadowBlur = 18;
      ctx.beginPath(); let x = cx, y = cy; ctx.moveTo(x, y);
      const L = bx * 0.9, steps = 12;
      for (let i = 1; i <= steps; i++) { const r = L * i / steps; const j = (Math.sin(b.seed * 999 + i * 3.1 + ((tt / 80) | 0)) * 0.5) * 0.6; x = cx + Math.cos(b.a + j * 0.4) * r + (Math.random() - .5) * 14; y = cy + Math.sin(b.a + j * 0.4) * r + (Math.random() - .5) * 14; ctx.lineTo(x, y); }
      ctx.stroke(); ctx.shadowBlur = 0;
    }
    // shockwave rings
    for (let r = 0; r < P.rings; r++) {
      const tt = (t - r * 140) / 700;
      if (tt < 0 || tt > 1) continue;
      ctx.strokeStyle = P.colors[r % 2 ? 2 : 1]; ctx.globalAlpha = 1 - tt; ctx.lineWidth = 10 * (1 - tt) + 1;
      ctx.beginPath(); ctx.arc(cx, cy, bx * 0.6 * (1 - (1 - tt) ** 3), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // flash at origin
    if (t < 260) { const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, bx * 0.28); g.addColorStop(0, '#ffffffee'); g.addColorStop(1, P.colors[0] + '00'); ctx.globalAlpha = 1 - t / 260; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    // cracks
    if (cracks.length) {
      const grow = Math.min(1, t / 260), fade = t > 1200 ? Math.max(0, 1 - (t - 1200) / 600) : 1;
      ctx.strokeStyle = '#1a0503'; ctx.lineWidth = 3; ctx.globalAlpha = fade; ctx.lineJoin = 'round';
      for (const c of cracks) { ctx.beginPath(); const n = Math.max(2, Math.floor(c.length * grow)); for (let i = 0; i < n; i++) ctx.lineTo(c[i][0], c[i][1]); ctx.stroke(); }
      ctx.strokeStyle = '#ff6b58'; ctx.lineWidth = 1;
      for (const c of cracks) { ctx.beginPath(); const n = Math.max(2, Math.floor(c.length * grow)); for (let i = 0; i < n; i++) ctx.lineTo(c[i][0] + 1.5, c[i][1] + 1.5); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const p of parts) {
      if (p.life <= 0) continue;
      p.x += p.vx; p.y += p.vy; p.vy += P.crack ? 0.35 : 0.16; p.vx *= 0.985; p.life -= p.decay; p.rot += p.vr;
      ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
      if (p.shape === 'star') star(p.x, p.y, p.size, p.rot);
      else if (p.shape === 'diamond') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    if (t > DUR - 450 && !txt.classList.contains('fx-out')) txt.classList.add('fx-out');
    if (t < DUR) requestAnimationFrame(frame); else layer.remove();
  }
  requestAnimationFrame(frame);
}
