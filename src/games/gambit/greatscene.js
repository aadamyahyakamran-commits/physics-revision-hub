// "Great move" cutscene: about 3.5 s, anime-style. Letterbox bars snap in, speed lines rush at the
// centre, the piece smashes into frame, two inverted impact frames, a GREAT stamp with a shockwave,
// and a one-liner from the piece. Click to skip.
const LINES = {
  p: ['Small piece. Big problem.', 'Every step counts. That one counted double.'],
  n: ['Saw that coming? No. Nobody does.', 'Hop. Fork. Goodbye.'],
  b: ['Long diagonal, short game.', 'Corner to corner. Clean.'],
  r: ['Open file. Open season.', 'Straight line, straight to the point.'],
  q: ['Was that too much? No.', 'All of the power, none of the mercy.'],
  k: ['The king is stepping in.', 'I move when it matters.'],
};
let ac;
function A() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function snd() {
  const a = A(); if (!a) return; const t = a.currentTime;
  const o = (f, t0, d, v, type = 'sine', sl = 1) => { const x = a.createOscillator(), g = a.createGain(); x.type = type; x.frequency.setValueAtTime(f, t + t0); if (sl !== 1) x.frequency.exponentialRampToValueAtTime(f * sl, t + t0 + d); g.gain.setValueAtTime(0.0001, t + t0); g.gain.exponentialRampToValueAtTime(v, t + t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + t0 + d); x.connect(g).connect(a.destination); x.start(t + t0); x.stop(t + t0 + d + 0.05); };
  const n = (t0, d, v, f0, f1) => { const len = a.sampleRate * d, b = a.createBuffer(1, len, a.sampleRate), dd = b.getChannelData(0); for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t + t0); f.frequency.exponentialRampToValueAtTime(f1, t + t0 + d); const g = a.createGain(); g.gain.setValueAtTime(v, t + t0); g.gain.exponentialRampToValueAtTime(0.0001, t + t0 + d); s.connect(f).connect(g).connect(a.destination); s.start(t + t0); };
  n(0, 0.45, 0.4, 500, 5000);                 // rush in
  o(70, 0.45, 0.9, 0.9, 'sine', 0.45);        // impact
  n(0.45, 0.6, 0.6, 3000, 200);
  [587, 740, 880, 1175, 1480].forEach((f, i) => o(f, 0.55 + i * 0.06, 0.5, 0.08, 'triangle'));
  o(1175, 1.3, 0.8, 0.05, 'triangle'); o(1760, 1.38, 0.8, 0.04, 'triangle');
}
const CSS = `
.gs { position: fixed; inset: 0; z-index: 9999; overflow: hidden; cursor: pointer; background: radial-gradient(circle at 50% 50%, #183552 0%, #08111d 70%); font-family: 'Chakra Petch', 'Arial Black', sans-serif; animation: gsIn .18s ease-out; }
@keyframes gsIn { from { opacity: 0; } }
.gs canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.gs .bar { position: absolute; left: 0; right: 0; height: 13vh; background: #000; z-index: 5; }
.gs .bar.t { top: 0; animation: gsBarT .25s cubic-bezier(.2,1,.3,1); } .gs .bar.b { bottom: 0; animation: gsBarB .25s cubic-bezier(.2,1,.3,1); }
@keyframes gsBarT { from { transform: translateY(-100%); } } @keyframes gsBarB { from { transform: translateY(100%); } }
.gs .pc3 { position: absolute; left: 50%; top: 50%; width: min(46vh, 60vw); height: min(46vh, 60vw); background-size: contain; background-repeat: no-repeat; background-position: center; transform: translate(-50%, -50%) translateX(-120vw) rotate(-25deg) scale(1.4); filter: drop-shadow(0 0 30px #5c8bb0) drop-shadow(0 20px 30px #000a); z-index: 3; }
.gs .pc3.in { animation: gsPc .45s cubic-bezier(.7,0,.9,.3) forwards, gsFloat 3s ease-in-out .9s infinite; }
@keyframes gsPc { to { transform: translate(-50%, -50%) rotate(0) scale(1); } }
@keyframes gsFloat { 50% { transform: translate(-50%, -52%) scale(1.02) rotate(1.5deg); } }
.gs.inv { filter: invert(1) contrast(1.6); } .gs.inv2 { filter: invert(1) hue-rotate(180deg) contrast(2) grayscale(1); }
.gs .stamp { position: absolute; left: 50%; top: 21vh; transform: translateX(-50%) scale(4) rotate(-8deg); opacity: 0; z-index: 4; white-space: nowrap; text-align: center; }
.gs .stamp b { font: italic 900 clamp(56px, 11vw, 150px)/1 'Chakra Petch', 'Arial Black', sans-serif; letter-spacing: 4px; color: #fff; -webkit-text-stroke: 3px #0b2238; text-shadow: 0 0 30px #5c8bb0, 8px 8px 0 #5c8bb0; }
.gs .stamp b i { font-style: normal; color: #9cc6ff; }
.gs .stamp.on { animation: gsStamp .32s cubic-bezier(.3,1.7,.5,1) forwards; }
@keyframes gsStamp { to { opacity: 1; transform: translateX(-50%) scale(1) rotate(-4deg); } }
.gs .line { position: absolute; left: 50%; bottom: 16vh; transform: translateX(-50%); z-index: 6; background: #000c; border: 2px solid #5c8bb0; border-radius: 10px; padding: 10px 18px; color: #fff; font: 600 clamp(15px, 2vw, 22px) 'Chakra Petch', sans-serif; white-space: nowrap; opacity: 0; transition: opacity .2s; }
.gs .line.on { opacity: 1; }
.gs .line small { display: block; font-size: 11px; letter-spacing: 2px; color: #9cc6ff; }
.gs .meta { position: absolute; right: 3vw; bottom: 3vh; color: #9cc6ff; z-index: 6; font: 600 13px 'Chakra Petch', sans-serif; letter-spacing: 2px; }
`;
export function playGreatScene({ pieceUrl, piece = 'q', san = '', moveNo = 1, mine = true, onDone }) {
  if (!document.getElementById('gs-css')) { const s = document.createElement('style'); s.id = 'gs-css'; s.textContent = CSS; document.head.appendChild(s); }
  const el = document.createElement('div'); el.className = 'gs';
  const line = (LINES[piece] || LINES.q)[Math.floor(Math.random() * 2)];
  const NAME = { p: 'PAWN', n: 'KNIGHT', b: 'BISHOP', r: 'ROOK', q: 'QUEEN', k: 'KING' }[piece] || 'PIECE';
  el.innerHTML = `<canvas></canvas><div class="bar t"></div><div class="bar b"></div><div class="pc3" style="background-image:url(${pieceUrl})"></div>
    <div class="stamp"><b>GREAT MOVE <i>!</i></b></div><div class="line"><small>${mine ? 'YOUR' : 'THEIR'} ${NAME}</small><span></span></div><div class="meta">MOVE ${moveNo} · ${san} · CLICK TO SKIP</div>`;
  document.body.appendChild(el);
  snd();
  const c = el.querySelector('canvas'), g = c.getContext('2d');
  const W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio;
  const lines = Array.from({ length: 90 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), w: 1 + Math.random() * 4, sp: 0.6 + Math.random() }));
  const t0 = performance.now(); let impact = false, done = false, ringT = -1;
  setTimeout(() => el.querySelector('.pc3').classList.add('in'), 40);
  setTimeout(() => { impact = true; ringT = performance.now(); el.classList.add('inv'); setTimeout(() => { el.classList.remove('inv'); el.classList.add('inv2'); }, 50); setTimeout(() => el.classList.remove('inv2'), 110); el.animate([{ transform: 'translate(12px,-8px)' }, { transform: 'translate(-10px,6px)' }, { transform: 'translate(6px,4px)' }, { transform: 'none' }], { duration: 300 }); el.querySelector('.stamp').classList.add('on'); }, 490);
  setTimeout(() => {
    const L = el.querySelector('.line'); L.classList.add('on');
    const sp = L.querySelector('span'); let i = 0;
    const iv = setInterval(() => { sp.textContent = line.slice(0, ++i); if (i >= line.length) clearInterval(iv); }, 28);
  }, 1050);
  function frame(now) {
    if (done) return;
    const t = (now - t0) / 1000;
    g.clearRect(0, 0, W, H);
    // speed lines rushing at the centre (faster before the impact)
    const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
    g.strokeStyle = 'rgba(200,225,255,0.55)';
    for (const l of lines) {
      l.r -= (impact ? 0.006 : 0.03) * l.sp; if (l.r < 0.15) l.r += 0.85;
      const r1 = R * l.r, r2 = r1 + R * (impact ? 0.08 : 0.25);
      g.lineWidth = l.w * devicePixelRatio;
      g.beginPath(); g.moveTo(cx + Math.cos(l.a) * r1, cy + Math.sin(l.a) * r1); g.lineTo(cx + Math.cos(l.a) * r2, cy + Math.sin(l.a) * r2); g.stroke();
    }
    if (ringT > 0) {
      const k = (now - ringT) / 700;
      for (let j = 0; j < 3; j++) { const kk = k - j * 0.12; if (kk <= 0 || kk >= 1) continue; g.strokeStyle = `rgba(156,198,255,${1 - kk})`; g.lineWidth = (14 - j * 4) * (1 - kk) * devicePixelRatio + 1; g.beginPath(); g.arc(cx, cy, R * 0.15 + kk * R * 0.9, 0, Math.PI * 2); g.stroke(); }
    }
    if (t > 3.6) return finish();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  function finish() {
    if (done) return; done = true;
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).finished.then(() => { el.remove(); onDone?.(); });
  }
  el.addEventListener('click', finish);
}
