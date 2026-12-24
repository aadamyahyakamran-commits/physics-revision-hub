// Stylised piece movement. The moved piece lifts and hovers while the engine rates the move,
// then travels in a way that matches the rating:
//   brilliant -> flies off the top of the screen and comes back down as a flaming meteor
//   great     -> hangs in the air, then slams into the square (squash, shockwave, shake)
//   best/good -> a clean confident arc
//   inaccuracy-> hesitates halfway, then goes
//   mistake   -> goes, second-guesses, backs up, goes again
//   blunder   -> trembles, lurches, backs off, overshoots, trips and wobbles into place
// Coordinates are in "board squares": translate(x*100%, y*100%) on a 12.5%-wide piece element.

const T = (x, y, extra = '') => `translate(${x * 100}%, ${y * 100}%) ${extra}`;
const lerp = (a, b, t) => a + (b - a) * t;
const wait = ms => new Promise(r => setTimeout(r, ms));

let ac;
function A() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function tone(f, t0, dur, vol, type = 'sine', slide = 1) { const a = A(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, a.currentTime + t0); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), a.currentTime + t0 + dur); g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur); o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05); }
function whoosh(t0, dur, vol, f0, f1) { const a = A(); if (!a) return; const len = a.sampleRate * dur, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(f0, a.currentTime + t0); f.frequency.exponentialRampToValueAtTime(f1, a.currentTime + t0 + dur); const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, a.currentTime + t0 + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur); s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + t0); }
function boom(vol = 0.8) { tone(65, 0, 0.9, vol, 'sine', 0.45); whoosh(0, 0.5, vol * 0.6, 2200, 200); }

const CSS = `
.pc.lift { z-index: 25; filter: drop-shadow(0 14px 12px #0007); }
.pc.meteor { z-index: 60; filter: drop-shadow(0 0 12px #ffb347) drop-shadow(0 0 30px #ff5a1f) brightness(1.2); }
.ma-ghost { position: absolute; width: 12.5%; height: 12.5%; background-size: 100%; pointer-events: none; z-index: 2; }
.ma-crack { position: absolute; pointer-events: none; z-index: 2; }
.ma-dark { position: absolute; inset: 0; pointer-events: none; z-index: 22; background: radial-gradient(circle at var(--x) var(--y), #0000 0, #000a 40%, #000d 100%); opacity: 0; transition: opacity .25s; border-radius: 4px; }
.ma-dark.on { opacity: 1; }
.ma-fire { position: fixed; inset: 0; pointer-events: none; z-index: 9990; }
.ma-flash { position: fixed; inset: 0; pointer-events: none; z-index: 9991; background: #fff; animation: maFlash .45s ease-out forwards; }
@keyframes maFlash { from { opacity: 1; } to { opacity: 0; } }
.ma-q { position: absolute; z-index: 40; pointer-events: none; font: 900 26px 'Chakra Petch', sans-serif; color: #fa412d; text-shadow: 0 2px 0 #0008; animation: maQ 1.1s ease-out forwards; }
@keyframes maQ { 0% { opacity: 0; transform: translate(-50%, 0) scale(.4); } 25% { opacity: 1; transform: translate(-50%, -30px) scale(1.2); } 100% { opacity: 0; transform: translate(-50%, -60px) scale(1); } }
`;
function css() { if (document.getElementById('ma-css')) return; const s = document.createElement('style'); s.id = 'ma-css'; s.textContent = CSS; document.head.appendChild(s); }

function anim(el, frames, opts) { return el.animate(frames, { fill: 'forwards', ...opts }).finished.catch(() => {}); }
function shake(el, amp = 8, dur = 380) {
  const k = []; for (let i = 0; i <= 10; i++) { const a = amp * (1 - i / 10); k.push({ transform: `translate(${(Math.random() - .5) * 2 * a}px, ${(Math.random() - .5) * 2 * a}px)` }); }
  k[10] = { transform: 'translate(0,0)' };
  return el.animate(k, { duration: dur });
}

// canvas shockwave + debris drawn over the board wrap
function burst(wrap, x, y, { color = '#fff', rings = 2, debris = 18, scale = 1, dur = 700 } = {}) {
  const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:-25%;width:150%;height:150%;pointer-events:none;z-index:45';
  wrap.appendChild(c);
  const r = c.getBoundingClientRect(); c.width = r.width * devicePixelRatio; c.height = r.height * devicePixelRatio;
  const g = c.getContext('2d'), W = c.width, sq = W / 1.5 / 8;
  const cx = (0.25 + (x + 0.5) / 8 / 1.5) * W, cy = (0.25 + (y + 0.5) / 8 / 1.5) * c.height;
  const parts = Array.from({ length: debris }, () => ({ a: Math.random() * Math.PI * 2, v: (0.6 + Math.random()) * sq * 5 * scale, s: 2 + Math.random() * 5, h: Math.random() }));
  const t0 = performance.now();
  return new Promise(res => {
    (function f(now) {
      const t = (now - t0) / dur;
      g.clearRect(0, 0, W, c.height);
      for (let k = 0; k < rings; k++) {
        const tt = Math.max(0, t - k * 0.12);
        if (tt <= 0 || tt >= 1) continue;
        g.strokeStyle = color; g.globalAlpha = (1 - tt) * 0.9; g.lineWidth = (10 - k * 3) * (1 - tt) * devicePixelRatio * scale + 1;
        g.beginPath(); g.arc(cx, cy, sq * (0.4 + tt * 3.2 * scale), 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = Math.max(0, 1 - t);
      for (const p of parts) {
        const d = p.v * Math.min(1, t * 1.4);
        g.fillStyle = p.h > 0.5 ? color : '#ffffff';
        g.fillRect(cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d + t * t * sq * 2, p.s * devicePixelRatio, p.s * devicePixelRatio);
      }
      g.globalAlpha = 1;
      if (t < 1) requestAnimationFrame(f); else { c.remove(); res(); }
    })(t0);
  });
}
function cracks(wrap, x, y, color = '#4ff0e0') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '-50 -50 100 100'); s.classList.add('ma-crack');
  s.style.cssText = `left:${(x - 1) * 12.5}%;top:${(y - 1) * 12.5}%;width:37.5%;height:37.5%;`;
  let d = '';
  for (let i = 0; i < 9; i++) { let a = i / 9 * Math.PI * 2 + Math.random() * 0.4, r = 6, px = Math.cos(a) * r, py = Math.sin(a) * r; d += `M${px.toFixed(1)} ${py.toFixed(1)}`; for (let k = 0; k < 4; k++) { a += (Math.random() - 0.5) * 0.8; r += 8 + Math.random() * 8; px = Math.cos(a) * r; py = Math.sin(a) * r; d += `L${px.toFixed(1)} ${py.toFixed(1)}`; } }
  s.innerHTML = `<path d="${d}" stroke="${color}" stroke-width="2.2" fill="none" stroke-linecap="round" style="filter:drop-shadow(0 0 3px ${color})"/><circle r="9" fill="#000a"/>`;
  wrap.appendChild(s);
  s.animate([{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 2600, fill: 'forwards' }).finished.then(() => s.remove());
}
// the captured piece gets knocked off the board
function blastGhost(ghost, dir = 1, power = 1) {
  if (!ghost) return;
  ghost.style.zIndex = 50;
  const [gx, gy] = ghost.__xy;
  anim(ghost, [{ transform: T(gx, gy) }, { transform: T(gx + dir * 3 * power, gy - 2.5 * power, `rotate(${dir * 540}deg) scale(.6)`), opacity: 0 }], { duration: 700 * power, easing: 'cubic-bezier(.2,.7,.4,1)' }).then(() => ghost.remove());
}
function fadeGhost(ghost) { if (ghost) anim(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).then(() => ghost.remove()); }

// fire trail for the meteor: tracks the element's screen position every frame
function fireTrail(el) {
  const c = document.createElement('canvas'); c.className = 'ma-fire'; document.body.appendChild(c);
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  const g = c.getContext('2d'), parts = [];
  let on = true, last = performance.now();
  (function f() {
    const now = performance.now(), fr = Math.min(3, (now - last) / 16.7); last = now;   // frame-rate independent
    const r = el.getBoundingClientRect(), k = devicePixelRatio;
    const x = (r.left + r.width / 2) * k, y = (r.top + r.height / 2) * k, s = r.width * k;
    if (on) for (let i = 0; i < Math.round(9 * fr); i++) parts.push({ x: x + (Math.random() - .5) * s * .5, y: y + (Math.random() - .5) * s * .5, vx: (Math.random() - .5) * 2, vy: (Math.random() - .5) * 2 - 1, life: 1, r: s * (0.18 + Math.random() * 0.22) });
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= 0.035 * fr; p.x += p.vx * k * fr; p.y += p.vy * k * fr; p.r *= Math.pow(0.985, fr);
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      const hot = p.life > 0.6;
      gr.addColorStop(0, `rgba(255,${hot ? 240 : 170},${hot ? 180 : 60},${p.life * 0.9})`); gr.addColorStop(0.5, `rgba(255,${hot ? 120 : 70},20,${p.life * 0.45})`); gr.addColorStop(1, 'rgba(80,20,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
    if (on || parts.length) requestAnimationFrame(f); else c.remove();
  })();
  return { stop() { on = false; } };
}

// ------------------------------------------------------------------ public API
// Start a move: the piece launches toward its target straight away (no waiting in place). Returns a
// controller; call .go(kind) once the engine has rated the move and the rest of the flight plays in
// that rating's style from wherever the piece is. If the rating is slow, the piece keeps drifting
// forward slowly instead of stopping.
export function startMove({ el, from, to, wrap, ghost, mover }) {
  css();
  el.classList.remove('anim');
  el.classList.add('lift');
  const [ox, oy] = from, [tx0, ty0] = to;
  const at = (k, lift) => [lerp(ox, tx0, k), lerp(oy, ty0, k) - lift];
  const L1 = at(0.32, 0.32), L2 = at(0.45, 0.42);
  el.style.transform = T(ox, oy);
  const launch = el.animate([{ transform: T(ox, oy) }, { transform: T(...L1, 'scale(1.12)') }], { duration: 170, fill: 'forwards', easing: 'cubic-bezier(.2,.8,.4,1)' });
  let drift = null;
  const launched = launch.finished.catch(() => {}).then(() => {
    if (started) return;
    drift = el.animate([{ transform: T(...L1, 'scale(1.12)') }, { transform: T(...L2, 'scale(1.14)') }], { duration: 900, fill: 'forwards', easing: 'ease-out' });
  });
  let started = false;
  async function go(kind) {
    if (started) return; started = true;
    await launched;
    // where is the piece right now?
    let p = 0;
    if (drift) { const ct = drift.currentTime || 0; const x = Math.min(1, ct / 900); p = 1 - (1 - x) * (1 - x); drift.cancel(); }
    launch.cancel();
    const lifted = [lerp(L1[0], L2[0], p), lerp(L1[1], L2[1], p)];
    el.style.transform = T(...lifted, 'scale(1.12)');
    const [fx, fy] = lifted, [tx, ty] = to;
    const dir = Math.sign(tx - fx) || 1;
    const land = async (squash = 1) => {
      await anim(el, [{ transform: T(tx, ty, `scale(${1 + 0.18 * squash}, ${1 - 0.22 * squash})`) }, { transform: T(tx, ty, `scale(${1 - 0.06 * squash}, ${1 + 0.08 * squash})`) }, { transform: T(tx, ty) }], { duration: 260, easing: 'ease-out' });
    };
    if (kind === 'brilliant') {
      // 1. blast off upwards, spinning
      whoosh(0, 0.5, 0.35, 400, 3000);
      await anim(el, [{ transform: T(fx, fy, 'scale(1.12)') }, { transform: T(fx, fy + 0.25, 'scale(1.05, .9)'), offset: 0.25 }, { transform: T(fx + dir * 0.6, -9, 'rotate(' + dir * 420 + 'deg) scale(1.6)') }], { duration: 620, easing: 'cubic-bezier(.5,0,.9,.4)' });
      // 2. the board goes dark and waits
      const dark = document.createElement('div'); dark.className = 'ma-dark'; dark.style.setProperty('--x', `${(tx + 0.5) * 12.5}%`); dark.style.setProperty('--y', `${(ty + 0.5) * 12.5}%`); wrap.appendChild(dark);
      requestAnimationFrame(() => dark.classList.add('on'));
      tone(55, 0, 0.5, 0.4, 'sine', 0.8);
      await wait(380);
      // 3. meteor comes in from the top corner, on fire
      el.classList.add('meteor');
      const sx = tx - dir * 6, sy = ty - 10;
      el.style.transform = T(sx, sy, 'scale(2.2) rotate(' + (-dir * 30) + 'deg)');
      const trail = fireTrail(el);
      whoosh(0, 0.62, 0.6, 3500, 150);
      tone(900, 0, 0.6, 0.06, 'sawtooth', 0.15);
      await anim(el, [{ transform: T(sx, sy, `scale(2.2) rotate(${-dir * 30}deg)`) }, { transform: T(tx, ty, 'scale(1.3) rotate(0deg)') }], { duration: 620, easing: 'cubic-bezier(.55,0,1,.6)' });
      trail.stop();
      // 4. IMPACT
      const fl = document.createElement('div'); fl.className = 'ma-flash'; document.body.appendChild(fl); setTimeout(() => fl.remove(), 500);
      boom(0.9);
      el.classList.remove('meteor');
      blastGhost(ghost, dir, 1.4);
      cracks(wrap, tx, ty);
      shake(wrap.closest('.gm') || wrap, 14, 520);
      for (const p of wrap.querySelectorAll('.pc')) if (p !== el) { const tr = p.style.transform; p.animate([{ transform: tr }, { transform: tr + ' translateY(-22%)', offset: 0.35 }, { transform: tr }], { duration: 420, easing: 'ease-out', delay: Math.random() * 80 }); }
      const b = burst(wrap, tx, ty, { color: '#ffb347', rings: 3, debris: 40, scale: 1.4, dur: 900 });
      await land(1.4);
      dark.classList.remove('on'); setTimeout(() => dark.remove(), 300);
      await b;
    } else if (kind === 'great') {
      // rise up high above the target, hang there, then SLAM
      const hy = ty - 1.3;
      await anim(el, [{ transform: T(fx, fy, 'scale(1.12)') }, { transform: T(lerp(fx, tx, 0.5), Math.min(fy, hy) - 0.6, 'scale(1.5) rotate(' + dir * -12 + 'deg)'), offset: 0.55 }, { transform: T(tx, hy, 'scale(1.6) rotate(' + dir * -18 + 'deg)') }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
      tone(220, 0, 0.25, 0.08, 'triangle', 2);
      await wait(130);
      await anim(el, [{ transform: T(tx, hy, `scale(1.6) rotate(${dir * -18}deg)`) }, { transform: T(tx, ty, 'scale(1.05) rotate(0deg)') }], { duration: 120, easing: 'cubic-bezier(.7,0,1,.5)' });
      boom(0.6);
      blastGhost(ghost, dir, 1);
      shake(wrap.closest('.gm') || wrap, 8, 380);
      const b = burst(wrap, tx, ty, { color: '#7fb6ff', rings: 2, debris: 22, scale: 1, dur: 650 });
      await land(1.2);
      await b;
    } else if (kind === 'inaccuracy') {
      await anim(el, [{ transform: T(fx, fy, 'scale(1.12)') }, { transform: T(lerp(fx, tx, 0.45), lerp(fy, ty, 0.45) - 0.2, 'scale(1.1)') }], { duration: 230, easing: 'ease-out' });
      // ...hmm
      await anim(el, [0, 1, 0, -1, 0].map(k => ({ transform: T(lerp(fx, tx, 0.45), lerp(fy, ty, 0.45) - 0.2, `scale(1.1) rotate(${k * 5}deg)`) })), { duration: 340 });
      await anim(el, [{ transform: T(lerp(fx, tx, 0.45), lerp(fy, ty, 0.45) - 0.2, 'scale(1.1)') }, { transform: T(tx, ty) }], { duration: 200, easing: 'ease-in' });
      fadeGhost(ghost); await land(0.5);
    } else if (kind === 'mistake' || kind === 'miss') {
      const P = t => [lerp(fx, tx, t), lerp(fy, ty, t) - 0.2 * Math.sin(Math.PI * t)];
      await anim(el, [{ transform: T(...P(0), 'scale(1.12)') }, { transform: T(...P(0.6), 'scale(1.1) rotate(6deg)') }], { duration: 260, easing: 'ease-out' });
      await anim(el, [{ transform: T(...P(0.6), 'scale(1.1) rotate(6deg)') }, { transform: T(...P(0.25), 'scale(1.08) rotate(-8deg)') }], { duration: 300, easing: 'ease-in-out' }); // second thoughts
      await anim(el, [-1, 1, -1, 1, 0].map(k => ({ transform: T(...P(0.25), `scale(1.08) rotate(${k * 7}deg)`) })), { duration: 300 });
      await anim(el, [{ transform: T(...P(0.25), 'scale(1.08)') }, { transform: T(...P(1.08), 'scale(1.04) rotate(5deg)'), offset: 0.8 }, { transform: T(tx, ty) }], { duration: 330, easing: 'ease-in' });
      fadeGhost(ghost); await land(0.6);
    } else if (kind === 'blunder') {
      const P = t => [lerp(fx, tx, t), lerp(fy, ty, t) - 0.25 * Math.sin(Math.PI * Math.min(1, t))];
      // trembling
      const tr = []; for (let i = 0; i < 14; i++) tr.push({ transform: T(fx + (Math.random() - .5) * 0.07, fy + (Math.random() - .5) * 0.07, `scale(1.1) rotate(${(Math.random() - .5) * 10}deg)`) });
      await anim(el, tr, { duration: 380 });
      tone(300, 0, 0.18, 0.05, 'square', 0.8);
      await anim(el, [{ transform: T(...P(0), 'scale(1.1)') }, { transform: T(...P(0.6), 'scale(1.1) rotate(-10deg)') }], { duration: 200, easing: 'ease-out' });
      await anim(el, [{ transform: T(...P(0.6), 'scale(1.1) rotate(-10deg)') }, { transform: T(...P(0.1), 'scale(1.06) rotate(12deg)') }], { duration: 300, easing: 'ease-in-out' });
      tone(260, 0, 0.18, 0.05, 'square', 0.8);
      // lurch forward, overshoot, trip
      await anim(el, [{ transform: T(...P(0.1), 'scale(1.06) rotate(12deg)') }, { transform: T(...P(1.25), 'scale(1.05) rotate(38deg)') }], { duration: 300, easing: 'cubic-bezier(.6,0,.9,.6)' });
      tone(150, 0, 0.35, 0.08, 'sawtooth', 0.5);
      await anim(el, [{ transform: T(...P(1.25), 'rotate(38deg)') }, { transform: T(tx, ty, 'rotate(-22deg) scale(1.08,.9)'), offset: 0.4 }, { transform: T(tx, ty, 'rotate(12deg)'), offset: 0.65 }, { transform: T(tx, ty, 'rotate(-6deg)'), offset: 0.85 }, { transform: T(tx, ty) }], { duration: 620, easing: 'ease-out' });
      fadeGhost(ghost);
      const q = document.createElement('div'); q.className = 'ma-q'; q.textContent = '??'; q.style.left = `${(tx + 0.5) * 12.5}%`; q.style.top = `${ty * 12.5}%`; wrap.appendChild(q); setTimeout(() => q.remove(), 1200);
    } else {
      // confident arc
      const P = t => [lerp(fx, tx, t), lerp(fy, ty, t) - 0.35 * Math.sin(Math.PI * t)];
      const steps = [0, 0.25, 0.5, 0.75, 1].map(t => ({ transform: T(...P(t), `scale(${1.12 - 0.06 * t})`) }));
      await anim(el, steps, { duration: 170, easing: 'cubic-bezier(.3,.7,.4,1)' });
      fadeGhost(ghost); await land(kind === 'best' ? 0.5 : 0.3);
    }
    el.classList.remove('lift', 'meteor');
    el.getAnimations().forEach(a => a.cancel());
    el.style.transform = T(tx, ty);
  }
  return { go };
}
