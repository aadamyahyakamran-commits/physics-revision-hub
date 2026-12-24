// CHECKMATE - about 6.5 s on the real board, click to skip.
// Time freezes: the page goes dark, the board tilts back like a camera swooping in on the king and the
// pieces stand up. Red lasers lock on from every checking piece, the floor cracks under the king, it
// shakes, topples over and shatters into shards. Shockwave: the loser's army falls over, the winner's
// pieces jump and glow. Then CHECKMATE slams in letter by letter with a crown (win) or a crack (loss).

// ------------------------------------------------------------------ sound
let ac;
function A() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function o(t, f, d, v, type = 'sine', sl = 1) { const a = A(); if (!a) return; t += a.currentTime; const x = a.createOscillator(), g = a.createGain(); x.type = type; x.frequency.setValueAtTime(f, t); if (sl !== 1) x.frequency.exponentialRampToValueAtTime(Math.max(18, f * sl), t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.02, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); x.connect(g).connect(a.destination); x.start(t); x.stop(t + d + 0.05); }
function nz(t, d, v, f0, f1, type = 'bandpass', q = 1.2) { const a = A(); if (!a) return; t += a.currentTime; const len = Math.max(1, a.sampleRate * d), b = a.createBuffer(1, len, a.sampleRate), dd = b.getChannelData(0); for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(a.destination); s.start(t); }
const SND = {
  freeze() { nz(0, 0.5, 0.35, 4000, 200, 'lowpass', 0.7); o(0, 900, 0.5, 0.08, 'sawtooth', 0.1); o(0, 46, 2.2, 0.35, 'sine', 0.8); },
  beat(v = 0.6) { o(0, 58, 0.22, v, 'sine', 0.55); o(0.2, 52, 0.22, v * 0.7, 'sine', 0.55); },
  laser() { o(0, 1800, 0.35, 0.09, 'sawtooth', 0.25); o(0, 2400, 0.25, 0.05, 'square', 0.4); nz(0, 0.2, 0.15, 6000, 2000, 'highpass'); },
  crack() { nz(0, 0.25, 0.5, 5000, 800, 'highpass', 0.6); o(0, 120, 0.2, 0.2, 'triangle', 0.5); },
  tock() { o(0, 190, 0.18, 0.5, 'triangle', 0.6); nz(0, 0.12, 0.4, 1800, 600); },
  shatter() { for (let i = 0; i < 9; i++) nz(i * 0.025, 0.35 + Math.random() * 0.4, 0.22, 7000 + Math.random() * 4000, 1500, 'highpass', 0.8); o(0, 50, 1.6, 0.9, 'sine', 0.4); nz(0, 1.2, 0.7, 2500, 80, 'lowpass', 0.7); },
  slam(i) { o(0, 70 - i * 2, 0.35, 0.5, 'sine', 0.5); nz(0, 0.18, 0.3, 3000, 300, 'lowpass'); },
  win() { [261.6, 329.6, 392, 523.3, 659.3, 784].forEach((f, i) => { o(0.05 * i, f, 2.4, 0.06, 'sawtooth'); o(0.05 * i, f * 2, 2.4, 0.025, 'triangle'); }); [1568, 2093, 2637, 3136].forEach((f, i) => o(0.6 + i * 0.09, f, 0.8, 0.05, 'triangle')); },
  lose() { [220, 207.7, 196, 174.6].forEach((f, i) => o(i * 0.35, f, 1.0, 0.09, 'sawtooth', 0.97)); o(0, 41, 2.6, 0.6, 'sine', 0.8); },
};

const CSS = `
.ms-dim { position: fixed; inset: 0; background: radial-gradient(circle at var(--x) var(--y), #0000 0, #000b 30%, #000f 75%); z-index: 8000; opacity: 0; transition: opacity .35s; pointer-events: none; }
.ms-dim.on { opacity: 1; }
.ms-stage { position: relative; z-index: 8001 !important; transform-style: preserve-3d; }
.ms-stage .pieces { transform-style: preserve-3d; }
.ms-stage .board { transition: filter .5s; }
.ms-stage.gray .board { filter: grayscale(.85) brightness(.55); }
.ms-stage .pc { filter: drop-shadow(0 6px 4px #000a); }
.ms-stage .pc.ms-dead { filter: grayscale(1) brightness(.5); }
.ms-stage .pc.ms-hero { filter: drop-shadow(0 0 10px var(--hc)) drop-shadow(0 0 22px var(--hc)); z-index: 30; }
.ms-stage .pc.ms-king { z-index: 40; filter: drop-shadow(0 0 8px #ff2a2a) drop-shadow(0 0 20px #ff0000aa); }
.ms-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 25; overflow: visible; }
.ms-catch { position: fixed; inset: 0; z-index: 9100; cursor: pointer; }
.ms-skip { position: fixed; right: 18px; bottom: 16px; z-index: 9102; font: 700 11px 'Chakra Petch', sans-serif; letter-spacing: 3px; color: #fff8; pointer-events: none; }
.ms-cv { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 9050; }
.ms-flash { position: fixed; inset: 0; background: #fff; z-index: 9060; pointer-events: none; animation: msFl .6s ease-out forwards; }
@keyframes msFl { from { opacity: .95; } to { opacity: 0; } }
.ms-ttl { position: fixed; inset: 0; z-index: 9080; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; font-family: 'Chakra Petch', 'Arial Black', sans-serif; }
.ms-ttl .bar { position: absolute; left: 0; right: 0; top: 50%; height: 0; transform: translateY(-50%); background: linear-gradient(90deg, #0000, var(--c2) 20%, var(--c2) 80%, #0000); opacity: .25; transition: height .35s cubic-bezier(.2,1.4,.4,1); }
.ms-ttl.on .bar { height: 34vh; }
.ms-ttl .word { position: relative; display: flex; gap: .02em; font: italic 900 clamp(48px, 10.5vw, 170px)/1 'Chakra Petch', 'Arial Black', sans-serif; letter-spacing: .04em; }
.ms-ttl .word span { display: inline-block; opacity: 0; background: var(--grad); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 0 22px var(--c1)) drop-shadow(0 7px 0 #000c); }
.ms-ttl .word span.in { animation: msL .32s cubic-bezier(.2,1.6,.4,1) forwards; }
@keyframes msL { 0% { opacity: 0; transform: translateY(-80px) scale(2.6) rotate(-12deg); filter: blur(10px); } 100% { opacity: 1; transform: none; } }
.ms-ttl .sub { margin-top: 14px; font: 700 clamp(15px, 2vw, 26px) 'Chakra Petch', sans-serif; letter-spacing: .4em; color: #fff; opacity: 0; transform: translateY(14px); transition: all .45s ease-out; text-shadow: 0 0 18px var(--c1); }
.ms-ttl.sub-on .sub { opacity: 1; transform: none; }
.ms-ttl .crown { width: clamp(70px, 9vw, 130px); margin-bottom: -6px; opacity: 0; transform: translateY(-60vh) rotate(-20deg); }
.ms-ttl .crown.in { animation: msC .7s cubic-bezier(.3,1.5,.5,1) forwards, msCg 1.6s ease-in-out .7s infinite; }
@keyframes msC { to { opacity: 1; transform: none; } }
@keyframes msCg { 50% { filter: drop-shadow(0 0 26px #ffd54a) brightness(1.2); } }
.ms-ttl .crk { position: absolute; width: min(80vw, 1100px); height: 30vh; opacity: 0; }
.ms-ttl .crk.in { opacity: 1; transition: opacity .1s; }
.ms-ttl.glitch .word { animation: msG .18s steps(2) 6; }
@keyframes msG { 50% { transform: translate(6px, -3px) skewX(-8deg); filter: hue-rotate(40deg); } }
.ms-quake { animation: msQ .55s ease-out; }
@keyframes msQ { 10% { transform: translate(16px, -12px); } 25% { transform: translate(-14px, 10px); } 40% { transform: translate(10px, 8px); } 60% { transform: translate(-6px, -5px); } 80% { transform: translate(3px, 2px); } }
`;

const wait = ms => new Promise(r => setTimeout(r, ms));

export function playMate({ wrap, kingEl, kingXY, attackers = [], atkEls = [], kingUrl, win = true, sub = '', loserColor = 'b', onDone }) {
  if (!document.getElementById('ms-css')) { const s = document.createElement('style'); s.id = 'ms-css'; s.textContent = CSS; document.head.appendChild(s); }
  const C1 = win ? '#ffd54a' : '#ff3b2f', C2 = win ? '#ffb300' : '#b3120a';
  const GRAD = win ? 'linear-gradient(180deg,#fffbe6 8%,#ffe07a 40%,#ffb300 62%,#8a4b00 100%)' : 'linear-gradient(180deg,#ffe1dc 6%,#ff6a55 42%,#c8170b 66%,#4a0703 100%)';
  const cleanup = [];
  const add = el => { document.body.appendChild(el); cleanup.push(() => el.remove()); return el; };
  let dead = false, finished = false;
  const [kx, ky] = kingXY;
  const pieces = [...wrap.querySelectorAll('.pc')];
  const baseTf = new Map(pieces.map(p => [p, p.style.transform]));
  const anims = [];
  const A2 = (el, k, o) => { const a = el.animate(k, { fill: 'forwards', ...o }); anims.push(a); return a; };

  // ---- 0. freeze
  const r0 = wrap.getBoundingClientRect();
  const dim = add(document.createElement('div')); dim.className = 'ms-dim';
  dim.style.setProperty('--x', `${r0.left + r0.width * (kx + 0.5) / 8}px`); dim.style.setProperty('--y', `${r0.top + r0.height * (ky + 0.5) / 8}px`);
  const catcher = add(document.createElement('div')); catcher.className = 'ms-catch';
  const skip = add(document.createElement('div')); skip.className = 'ms-skip'; skip.textContent = 'CLICK TO SKIP';
  wrap.classList.add('ms-stage');
  const origin = `${(kx + 0.5) * 12.5}% ${(ky + 0.5) * 12.5}%`;
  // pull the king toward the middle of the screen while zooming in
  const ksx = r0.left + r0.width * (kx + 0.5) / 8, ksy = r0.top + r0.height * (ky + 0.5) / 8;
  const DX = (innerWidth / 2 - ksx) * 0.85, DY = (innerHeight * 0.52 - ksy) * 0.85;
  const CAM = (tilt, sc, k = 1) => `translate(${DX * k}px, ${DY * k}px) perspective(900px) rotateX(${tilt}deg) scale(${sc})`;
  wrap.style.transformOrigin = origin;
  const isKing = p => p === kingEl;
  const loserEls = pieces.filter(p => p.style.backgroundImage.includes(`/${loserColor}`) && !isKing(p));
  const winnerEls = pieces.filter(p => !loserEls.includes(p) && !isKing(p));

  async function run() {
    SND.freeze();
    requestAnimationFrame(() => dim.classList.add('on'));
    wrap.classList.add('gray');
    kingEl.classList.add('ms-king');
    for (const p of atkEls) { p.classList.add('ms-hero'); p.style.setProperty('--hc', C1); }
    // ---- 1. camera swoops in: board tilts back, pieces stand up like figures
    const TILT = 50, ZOOM = 1.6;
    A2(wrap, [{ transform: CAM(0, 1, 0) }, { transform: CAM(TILT, ZOOM) }], { duration: 900, easing: 'cubic-bezier(.6,0,.2,1)' });
    dim.style.transition = 'opacity .35s, background-position .9s'; dim.style.setProperty('--x', `${ksx + DX}px`); dim.style.setProperty('--y', `${ksy + DY}px`);
    for (const p of pieces) {
      p.style.transformOrigin = '50% 88%';
      A2(p, [{ transform: baseTf.get(p) }, { transform: `${baseTf.get(p)} rotateX(${-TILT}deg) scale(1.15)` }], { duration: 700, delay: 150 + Math.random() * 250, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    }
    SND.beat(0.5);
    await wait(700); if (dead) return;
    // ---- 2. lasers lock on
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 8 8'); svg.classList.add('ms-svg');
    svg.innerHTML = `<defs><filter id="msg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".08" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
    wrap.appendChild(svg); cleanup.push(() => svg.remove());
    const kc = [kx + 0.5, ky + 0.5];
    for (const [x, y] of attackers) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', x + 0.5); l.setAttribute('y1', y + 0.5); l.setAttribute('x2', kc[0]); l.setAttribute('y2', kc[1]);
      l.setAttribute('stroke', '#ff2a2a'); l.setAttribute('stroke-width', '.09'); l.setAttribute('stroke-linecap', 'round'); l.setAttribute('filter', 'url(#msg)');
      const len = Math.hypot(kc[0] - x - 0.5, kc[1] - y - 0.5);
      l.style.strokeDasharray = len; l.style.strokeDashoffset = len;
      svg.appendChild(l);
      l.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
      l.animate([{ strokeWidth: .05 }, { strokeWidth: .13 }, { strokeWidth: .07 }], { duration: 160, iterations: Infinity, delay: 220 });
      SND.laser();
      await wait(240); if (dead) return;
    }
    // target rings on the king's square
    for (let i = 0; i < 3; i++) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', kc[0]); c.setAttribute('cy', kc[1]); c.setAttribute('r', .2); c.setAttribute('fill', 'none'); c.setAttribute('stroke', '#ff3b2f'); c.setAttribute('stroke-width', '.05'); c.setAttribute('filter', 'url(#msg)');
      svg.appendChild(c);
      c.animate([{ r: .15, opacity: 1 }, { r: .95, opacity: 0 }], { duration: 900, delay: i * 300, iterations: Infinity });
    }
    // ---- 3. the floor cracks, the king shakes harder and harder
    const crack = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    let d = '';
    for (let i = 0; i < 11; i++) { let a = i / 11 * Math.PI * 2 + Math.random() * 0.4, r = 0.2; d += `M${(kc[0] + Math.cos(a) * r).toFixed(2)} ${(kc[1] + Math.sin(a) * r).toFixed(2)}`; for (let k = 0; k < 5; k++) { a += (Math.random() - 0.5) * 0.9; r += 0.1 + Math.random() * 0.16; d += `L${(kc[0] + Math.cos(a) * r).toFixed(2)} ${(kc[1] + Math.sin(a) * r).toFixed(2)}`; } }
    crack.setAttribute('d', d); crack.setAttribute('stroke', '#ff5a3a'); crack.setAttribute('stroke-width', '.03'); crack.setAttribute('fill', 'none'); crack.setAttribute('filter', 'url(#msg)'); crack.setAttribute('pathLength', '1');
    crack.style.strokeDasharray = 1; crack.style.strokeDashoffset = 1;
    svg.insertBefore(crack, svg.children[1]);
    crack.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1100, fill: 'forwards', easing: 'cubic-bezier(.3,0,.3,1)' });
    const kb = `${baseTf.get(kingEl)} rotateX(${-TILT}deg) scale(1.15)`;
    for (let i = 0; i < 4; i++) {
      SND.beat(0.55 + i * 0.12); if (i % 2) SND.crack();
      const amp = 2 + i * 3;
      const k = []; for (let j = 0; j < 8; j++) k.push({ transform: `${kb} translateX(${(Math.random() - .5) * amp}%) rotate(${(Math.random() - .5) * amp * 0.9}deg)` });
      k.push({ transform: kb });
      A2(kingEl, k, { duration: 300 - i * 30 });
      await wait(300 - i * 30); if (dead) return;
    }
    // ---- 4. the king topples...
    const side = Math.random() < 0.5 ? -1 : 1;
    SND.tock();
    await A2(kingEl, [{ transform: kb }, { transform: `${kb} rotate(${side * 18}deg)`, offset: 0.25 }, { transform: `${kb} rotate(${side * 96}deg)`, offset: 0.85 }, { transform: `${kb} rotate(${side * 88}deg)` }], { duration: 520, easing: 'cubic-bezier(.5,0,.9,.5)' }).finished.catch(() => {});
    if (dead) return;
    // ...and shatters
    const kr = kingEl.getBoundingClientRect();
    kingEl.style.visibility = 'hidden';
    add(Object.assign(document.createElement('div'), { className: 'ms-flash' }));
    SND.shatter();
    document.querySelector('.gm')?.classList.add('ms-quake'); cleanup.push(() => document.querySelector('.gm')?.classList.remove('ms-quake'));
    shatter(kingUrl, kr, side * 88, add, C1);
    svg.querySelectorAll('line').forEach(l => l.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }));
    // shockwave: the loser's army falls over, the winners jump and glow
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    ring.setAttribute('cx', kc[0]); ring.setAttribute('cy', kc[1]); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', '#fff'); ring.setAttribute('filter', 'url(#msg)');
    svg.appendChild(ring);
    ring.animate([{ r: .2, strokeWidth: .35, opacity: 1 }, { r: 12, strokeWidth: .02, opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
    for (const p of [...loserEls, ...winnerEls]) {
      const [px, py] = (baseTf.get(p).match(/-?[\d.]+/g) || [0, 0]).map(v => +v / 100);
      const dist = Math.hypot(px - kx, py - ky), delay = dist * 70;
      const st = `${baseTf.get(p)} rotateX(${-TILT}deg) scale(1.15)`;
      if (loserEls.includes(p)) {
        const dir = Math.sign(px - kx) || (Math.random() < .5 ? -1 : 1);
        A2(p, [{ transform: st }, { transform: `${st} translateY(-14%) rotate(${dir * 30}deg)`, offset: 0.4 }, { transform: `${st} rotate(${dir * (80 + Math.random() * 15)}deg)` }], { duration: 620, delay, easing: 'cubic-bezier(.3,0,.7,1)' });
        setTimeout(() => p.classList.add('ms-dead'), delay + 200);
      } else {
        p.style.setProperty('--hc', C1);
        A2(p, [{ transform: st }, { transform: `${st} translateY(-30%) scale(1.1)`, offset: 0.4 }, { transform: st }], { duration: 560, delay, easing: 'ease-out' });
        setTimeout(() => p.classList.add('ms-hero'), delay);
      }
    }
    await wait(650); if (dead) return;
    // ---- 5. pull back, CHECKMATE
    A2(wrap, [{ transform: CAM(TILT, ZOOM) }, { transform: CAM(22, 0.9, 0.3) }], { duration: 1400, easing: 'cubic-bezier(.3,0,.2,1)' });
    const t = add(document.createElement('div')); t.className = 'ms-ttl';
    t.style.setProperty('--c1', C1); t.style.setProperty('--c2', C2); t.style.setProperty('--grad', GRAD);
    t.innerHTML = `${win ? `<svg class="crown" viewBox="0 0 100 70"><defs><linearGradient id="mscg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c7"/><stop offset=".5" stop-color="#ffd54a"/><stop offset="1" stop-color="#b06b00"/></linearGradient></defs><path d="M6 62 L2 14 L28 38 L50 4 L72 38 L98 14 L94 62 Z" fill="url(#mscg)" stroke="#5a3300" stroke-width="3" stroke-linejoin="round"/><circle cx="2" cy="14" r="5" fill="#ffe680"/><circle cx="50" cy="4" r="5" fill="#ffe680"/><circle cx="98" cy="14" r="5" fill="#ffe680"/><rect x="6" y="56" width="88" height="8" fill="#8a4b00"/><circle cx="50" cy="46" r="6" fill="#ff3b5c"/><circle cx="28" cy="50" r="4" fill="#3bb4ff"/><circle cx="72" cy="50" r="4" fill="#3bb4ff"/></svg>` : ''}
      <div class="bar"></div><div class="word">${[...'CHECKMATE'].map(c => `<span>${c}</span>`).join('')}</div>
      ${win ? '' : `<svg class="crk" viewBox="0 0 400 100" preserveAspectRatio="none"><path d="M0 52 L60 48 L95 60 L140 41 L175 55 L210 44 L250 58 L290 40 L330 54 L360 47 L400 50" stroke="#fff" stroke-width="2.2" fill="none" style="filter:drop-shadow(0 0 6px #ff3b2f)"/></svg>`}
      <div class="sub">${sub}</div>`;
    requestAnimationFrame(() => t.classList.add('on'));
    const spans = t.querySelectorAll('.word span');
    for (let i = 0; i < spans.length; i++) {
      spans[i].classList.add('in'); SND.slam(i);
      if (i % 3 === 2) { const w = t.querySelector('.word'); w.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(Math.random() - .5) * 18}px, ${(Math.random() - .5) * 12}px)` }, { transform: 'translate(0,0)' }], { duration: 160 }); }
      await wait(85); if (dead) return;
    }
    await wait(180); if (dead) return;
    if (win) { t.querySelector('.crown').classList.add('in'); SND.win(); sparkle(add, C1); }
    else { t.querySelector('.crk').classList.add('in'); t.classList.add('glitch'); SND.lose(); ash(add); }
    t.classList.add('sub-on');
    await wait(2600); if (dead) return;
    finish();
  }
  function finish() {
    if (finished) return; finished = true; dead = true;
    const outs = [...document.querySelectorAll('.ms-ttl,.ms-dim,.ms-cv')];
    Promise.all(outs.map(e => e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 350, fill: 'forwards' }).finished.catch(() => {}))).then(() => {
      anims.forEach(a => a.cancel());
      wrap.classList.remove('ms-stage', 'gray'); wrap.style.transformOrigin = '';
      for (const p of pieces) { p.classList.remove('ms-hero', 'ms-dead', 'ms-king'); p.style.transformOrigin = ''; p.style.removeProperty('--hc'); }
      kingEl.style.visibility = ''; kingEl.style.transform = baseTf.get(kingEl) + ' rotate(90deg)'; kingEl.style.opacity = '.55';   // leave the king lying down
      cleanup.forEach(f => f());
      onDone?.();
    });
  }
  catcher.addEventListener('click', finish);
  run();
  return { finish };
}

// the king breaks into ~40 glass shards that fly out and fall
function shatter(url, rect, rot, add, glow) {
  const cv = add(document.createElement('canvas')); cv.className = 'ms-cv';
  const k = devicePixelRatio || 1; cv.width = innerWidth * k; cv.height = innerHeight * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  const img = new Image(); img.src = url;
  const S = Math.max(rect.width, rect.height) * 1.15, cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const N = 5, shards = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = i / N - 0.5, y0 = j / N - 0.5, s = 1 / N, jt = () => (Math.random() - 0.5) * s * 0.5;
    const quad = [[x0 + jt(), y0 + jt()], [x0 + s + jt(), y0 + jt()], [x0 + s + jt(), y0 + s + jt()], [x0 + jt(), y0 + s + jt()]];
    for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) {
      const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const a = Math.atan2(my, mx) + (Math.random() - 0.5) * 0.8, sp = 250 + Math.random() * 650;
      shards.push({ tri, mx, my, x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 350 - Math.random() * 300, r: 0, vr: (Math.random() - 0.5) * 14 });
    }
  }
  const t0 = performance.now(); let last = t0;
  (function f(now) {
    const dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    g.clearRect(0, 0, innerWidth, innerHeight);
    const fade = Math.max(0, 1 - t / 1.6);
    for (const p of shards) {
      p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.vx *= 0.99;
      g.save();
      g.translate(cx + p.x, cy + p.y); g.rotate(rot * Math.PI / 180 + p.r);
      g.beginPath(); p.tri.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, (x - p.mx) * S, (y - p.my) * S)); g.closePath();
      g.globalAlpha = fade;
      g.save(); g.clip(); if (img.complete) g.drawImage(img, (-0.5 - p.mx) * S, (-0.5 - p.my) * S, S, S); g.restore();
      g.strokeStyle = glow; g.lineWidth = 1.5; g.shadowColor = glow; g.shadowBlur = 12; g.globalAlpha = fade * 0.9; g.stroke();
      g.restore();
    }
    if (t < 1.7 && cv.isConnected) requestAnimationFrame(f); else cv.remove();
  })(t0);
}
// gold sparks raining down (win)
function sparkle(add, col) {
  const cv = add(document.createElement('canvas')); cv.className = 'ms-cv'; cv.style.zIndex = 9070;
  const k = devicePixelRatio || 1; cv.width = innerWidth * k; cv.height = innerHeight * k; const g = cv.getContext('2d'); g.scale(k, k);
  const P = Array.from({ length: 220 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * 0.42, vx: (Math.random() - .5) * 1400, vy: -200 - Math.random() * 900, s: 2 + Math.random() * 4, h: Math.random() }));
  const t0 = performance.now(); let last = t0;
  (function f(now) {
    const dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    g.clearRect(0, 0, innerWidth, innerHeight); g.globalCompositeOperation = 'lighter';
    for (const p of P) { p.vy += 900 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.max(0, 1 - t / 2.8); g.fillStyle = p.h > 0.3 ? col : '#fff'; g.fillRect(p.x, p.y, p.s, p.s * (1 + Math.abs(Math.sin(t * 9 + p.h * 9)))); }
    if (t < 2.8 && cv.isConnected) requestAnimationFrame(f); else cv.remove();
  })(t0);
}
// ash and embers drifting up (loss)
function ash(add) {
  const cv = add(document.createElement('canvas')); cv.className = 'ms-cv'; cv.style.zIndex = 9070;
  const k = devicePixelRatio || 1; cv.width = innerWidth * k; cv.height = innerHeight * k; const g = cv.getContext('2d'); g.scale(k, k);
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * innerWidth, y: innerHeight + Math.random() * 300, vy: -60 - Math.random() * 140, w: Math.random() * 6, s: 1.5 + Math.random() * 3, e: Math.random() < 0.4 }));
  const t0 = performance.now(); let last = t0;
  (function f(now) {
    const dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of P) { p.y += p.vy * dt; p.x += Math.sin(t * 2 + p.w) * 20 * dt; g.globalAlpha = Math.min(1, t * 2) * Math.max(0, 1 - t / 3); g.fillStyle = p.e ? '#ff5a2a' : '#8a8a8a'; g.fillRect(p.x, p.y, p.s, p.s); }
    if (t < 3 && cv.isConnected) requestAnimationFrame(f); else cv.remove();
  })(t0);
}
