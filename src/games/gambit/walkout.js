// Brilliant move "aura walkout": a full-screen cinematic like a card-pack walkout.
// Blackout → tunnel beams → piece rises in a spotlight with an aura → title slam → stat card.
let ac = null;
function A() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
function out(a) { if (!out.m) { out.m = a.createGain(); out.m.gain.value = 0.9; const comp = a.createDynamicsCompressor(); out.m.connect(comp).connect(a.destination); } return out.m; }
function noise(a, dur) { const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; return s; }
function osc(a, type, f, t0, dur, vol, slideTo) {
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.08, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out(a)); o.start(t0); o.stop(t0 + dur + 0.05);
}
function walkoutSound() {
  const a = A(); if (!a) return;
  const t = a.currentTime;
  // heartbeat
  for (const k of [0, 0.32, 0.9, 1.22]) osc(a, 'sine', 62, t + k, 0.22, 0.7, 38);
  // riser
  const n = noise(a, 2.2), f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(300, t + 0.3); f.frequency.exponentialRampToValueAtTime(6000, t + 2.2);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, t + 0.3); g.gain.exponentialRampToValueAtTime(0.35, t + 2.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.25);
  n.connect(f).connect(g).connect(out(a)); n.start(t + 0.3);
  osc(a, 'sawtooth', 110, t + 0.6, 1.6, 0.06, 440);
  // IMPACT at 2.2s
  const T = t + 2.2;
  osc(a, 'sine', 70, T, 1.4, 0.9, 30);
  const b = noise(a, 1.2), bf = a.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 1800;
  const bg = a.createGain(); bg.gain.setValueAtTime(0.7, T); bg.gain.exponentialRampToValueAtTime(0.0001, T + 1.1);
  b.connect(bf).connect(bg).connect(out(a)); b.start(T);
  // choir-ish chord (detuned saws through a soft filter)
  const chord = [261.6, 329.6, 392, 523.3, 659.3];
  for (const fr of chord) for (const det of [-6, 0, 7]) {
    const o = a.createOscillator(), lp = a.createBiquadFilter(), gg = a.createGain();
    o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(600, T); lp.frequency.linearRampToValueAtTime(2400, T + 1.2);
    gg.gain.setValueAtTime(0.0001, T); gg.gain.exponentialRampToValueAtTime(0.018, T + 0.25); gg.gain.setValueAtTime(0.018, T + 2.2); gg.gain.exponentialRampToValueAtTime(0.0001, T + 3.4);
    o.connect(lp).connect(gg).connect(out(a)); o.start(T); o.stop(T + 3.5);
  }
  // sparkle arpeggio
  [1047, 1319, 1568, 2093, 2637, 3136].forEach((fr, i) => osc(a, 'triangle', fr, T + 0.15 + i * 0.07, 0.6, 0.06));
  [1568, 2093, 2637].forEach((fr, i) => osc(a, 'triangle', fr, T + 1.6 + i * 0.09, 0.5, 0.04));
}

const CSS = `
.wo { position: fixed; inset: 0; z-index: 9999; overflow: hidden; background: #000; cursor: pointer; animation: woIn .35s ease-out; font-family: 'Chakra Petch', 'Arial Black', sans-serif; }
@keyframes woIn { from { opacity: 0; } }
.wo canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.wo .stage { position: absolute; inset: 0; display: grid; place-items: center; }
.wo .piece { position: absolute; left: 50%; top: 46%; width: min(42vh, 60vw); height: min(42vh, 60vw); transform: translate(-50%, 60vh) scale(.6); filter: brightness(0) drop-shadow(0 0 0 #000); opacity: 0; }
.wo .piece.rise { animation: woRise 1.1s cubic-bezier(.16,1,.3,1) forwards; }
@keyframes woRise { 0% { opacity: 1; transform: translate(-50%, 50vh) scale(.6); filter: brightness(0); } 55% { filter: brightness(0) drop-shadow(0 0 30px #4ff0e0); } 100% { opacity: 1; transform: translate(-50%, -50%) scale(1); filter: brightness(1.05) drop-shadow(0 0 22px #4ff0e0) drop-shadow(0 0 60px #1baca6); } }
.wo .piece.float { animation: woFloat 2.6s ease-in-out infinite; opacity: 1; transform: translate(-50%, -50%); filter: brightness(1.08) drop-shadow(0 0 24px #4ff0e0) drop-shadow(0 0 70px #1baca6); }
@keyframes woFloat { 50% { transform: translate(-50%, -53%) scale(1.02); } }
.wo .reveal { position: absolute; left: 50%; transform: translateX(-50%); color: #fff; text-align: center; white-space: nowrap; opacity: 0; letter-spacing: 2px; }
.wo .r1 { top: 30%; font: 700 clamp(20px, 3vw, 34px) 'Chakra Petch', sans-serif; color: #9bfff4; }
.wo .r2 { top: 42%; font: 700 clamp(48px, 9vw, 120px) 'Chakra Petch', sans-serif; }
.wo .show { animation: woFlash .7s ease-out forwards; }
@keyframes woFlash { 0% { opacity: 0; transform: translateX(-50%) scale(1.6); filter: blur(10px); } 30% { opacity: 1; filter: blur(0); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateX(-50%) scale(.95); } }
.wo .title { position: absolute; left: 50%; top: 9%; transform: translateX(-50%); text-align: center; opacity: 0; white-space: nowrap; }
.wo .title b { display: block; font: italic 900 clamp(56px, 12vw, 170px)/0.9 'Chakra Petch', 'Arial Black', sans-serif; letter-spacing: 4px; background: linear-gradient(180deg, #ffffff 0%, #c9fff8 35%, #4ff0e0 60%, #0e8f88 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 0 25px #4ff0e0) drop-shadow(0 6px 0 #04302d); }
.wo .title .bang { display: inline-block; margin-left: .18em; background: linear-gradient(180deg,#fff,#4ff0e0); -webkit-background-clip: text; background-clip: text; color: transparent; }
.wo .title i { display: block; font: italic 900 clamp(40px, 7vw, 96px)/1 'Arial Black', sans-serif; color: #fff; text-shadow: 0 0 30px #4ff0e0, 0 0 60px #1baca6; margin-top: 4px; }
.wo .title.slam { animation: woSlam .55s cubic-bezier(.2,1.7,.35,1) forwards; }
@keyframes woSlam { 0% { opacity: 0; transform: translateX(-50%) scale(3.5) rotate(-4deg); filter: blur(16px); } 60% { opacity: 1; filter: blur(0); } 100% { opacity: 1; transform: translateX(-50%) scale(1) rotate(-2deg); } }
.wo .title.glitch b { animation: woGlitch 2.4s steps(1) infinite; }
@keyframes woGlitch { 0%, 100% { transform: none; } 3% { transform: translate(-4px, 1px) skewX(-6deg); } 4% { transform: translate(5px, -1px); } 5% { transform: none; } 52% { transform: translate(3px, 0) skewX(5deg); } 53% { transform: none; } }
.wo .card { position: absolute; left: 50%; bottom: 7%; transform: translateX(-50%) translateY(30px); opacity: 0; display: flex; gap: clamp(10px, 2vw, 28px); background: linear-gradient(180deg, #072a28ee, #021312ee); border: 1px solid #4ff0e088; border-radius: 16px; padding: 14px clamp(14px, 3vw, 30px); box-shadow: 0 0 40px #1baca666, inset 0 0 30px #1baca633; transition: all .5s cubic-bezier(.2,1.4,.4,1); }
.wo .card.on { opacity: 1; transform: translateX(-50%); }
.wo .card div { text-align: center; color: #fff; min-width: 70px; }
.wo .card small { display: block; font: 600 11px 'Inter', sans-serif; color: #8fd9d1; letter-spacing: 1.5px; text-transform: uppercase; }
.wo .card b { font: 700 clamp(18px, 2.6vw, 30px) 'Chakra Petch', sans-serif; }
.wo .skip { position: absolute; right: 18px; bottom: 14px; color: #ffffff66; font: 600 12px 'Inter', sans-serif; }
.wo .flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
.wo .flash.go { animation: woWhite .9s ease-out; }
@keyframes woWhite { 0% { opacity: 1; } 100% { opacity: 0; } }
.wo.shake { animation: woShake .5s cubic-bezier(.36,.07,.19,.97); }
@keyframes woShake { 10%, 90% { transform: translate(-3px, 2px); } 30%, 70% { transform: translate(-12px, 6px); } 50% { transform: translate(12px, -6px); } }
.wo.out { animation: woOut .55s ease-in forwards; }
@keyframes woOut { to { opacity: 0; transform: scale(1.08); filter: blur(6px); } }
`;
let cssDone = false;

export function playWalkout({ pieceUrl, san, moveNo, detail, coins, mine = true, onDone }) {
  if (!cssDone) { document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`); cssDone = true; }
  walkoutSound();
  const el = document.createElement('div');
  el.className = 'wo';
  el.innerHTML = `<canvas></canvas>
    <div class="reveal r1">${mine ? 'YOUR MOVE' : 'OPPONENT'} · MOVE ${moveNo}</div>
    <div class="reveal r2">${san}</div>
    <img class="piece" src="${pieceUrl}" alt="">
    <div class="title"><b>BRILLIANT<span class="bang">!!</span></b></div>
    <div class="card">
      <div><small>Move</small><b>${san}</b></div>
      <div><small>Rating</small><b style="color:#4ff0e0">!!</b></div>
      <div><small>Why</small><b style="font-size:clamp(14px,1.8vw,20px)">${detail}</b></div>
      ${coins ? `<div><small>Reward</small><b style="color:#ffc531">+${coins}</b></div>` : ''}
    </div>
    <div class="flash"></div><div class="skip">click to skip</div>`;
  document.body.appendChild(el);
  const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  let W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
  const parts = [], embers = [], stars = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + .3, t: Math.random() * 6 }));
  const t0 = performance.now();
  let done = false, phase = 0;
  const T_RISE = 1500, T_IMPACT = 2200, T_CARD = 3000, T_END = 6200;
  const tl = [
    [450, () => el.querySelector('.r1').classList.add('show')],
    [900, () => el.querySelector('.r2').classList.add('show')],
    [T_RISE, () => el.querySelector('.piece').classList.add('rise')],
    [T_IMPACT, () => {
      phase = 1;
      el.querySelector('.flash').classList.add('go');
      el.classList.add('shake');
      el.querySelector('.title').classList.add('slam');
      for (let i = 0; i < 260; i++) { const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 16; parts.push({ x: W / 2, y: H * 0.46, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, d: 0.006 + Math.random() * 0.012, c: Math.random() < 0.5 ? '#4ff0e0' : Math.random() < 0.5 ? '#ffffff' : '#ffd36b', s: 2 + Math.random() * 4, g: 0.06 }); }
    }],
    [T_IMPACT + 600, () => { const p = el.querySelector('.piece'); p.classList.remove('rise'); p.classList.add('float'); el.querySelector('.title').classList.add('glitch'); el.classList.remove('shake'); }],
    [T_CARD, () => el.querySelector('.card').classList.add('on')],
  ];
  const timers = tl.map(([ms, fn]) => setTimeout(fn, ms));
  function finish() {
    if (done) return; done = true;
    timers.forEach(clearTimeout);
    el.classList.add('out');
    setTimeout(() => { el.remove(); onDone?.(); }, 550);
  }
  el.addEventListener('click', finish);
  const endTimer = setTimeout(finish, T_END);
  timers.push(endTimer);

  function frame(now) {
    if (done && !el.isConnected) return;
    const t = now - t0;
    ctx.clearRect(0, 0, W, H);
    // starfield
    for (const s of stars) { ctx.globalAlpha = 0.25 + Math.sin(t / 400 + s.t) * 0.2; ctx.fillStyle = '#9bfff4'; ctx.fillRect(s.x, s.y, s.s, s.s); }
    ctx.globalAlpha = 1;
    const cx = W / 2, cy = H * 0.46;
    // tunnel beams sweeping up from the floor
    const beamA = Math.min(1, Math.max(0, (t - 300) / 600));
    if (beamA > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const sway = Math.sin(t / 700 + i) * 0.18 + (phase ? 0 : (1 - beamA) * 0.6 * side);
        const bx = cx + side * W * (0.12 + (i >> 1) * 0.14);
        ctx.save(); ctx.translate(bx, H + 20); ctx.rotate(-side * (0.18 + (i >> 1) * 0.12) + sway * 0.3);
        const g = ctx.createLinearGradient(0, 0, 0, -H * 1.3);
        g.addColorStop(0, `rgba(79,240,224,${0.55 * beamA})`); g.addColorStop(1, 'rgba(79,240,224,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(90, -H * 1.3); ctx.lineTo(-90, -H * 1.3); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // spotlight + floor glow
    if (t > T_RISE - 200) {
      const k = Math.min(1, (t - T_RISE + 200) / 500);
      const sp = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.55);
      sp.addColorStop(0, `rgba(160,255,245,${0.35 * k})`); sp.addColorStop(0.4, `rgba(27,172,166,${0.22 * k})`); sp.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sp; ctx.fillRect(0, 0, W, H);
      const fl = ctx.createRadialGradient(cx, H * 0.82, 0, cx, H * 0.82, W * 0.35);
      fl.addColorStop(0, `rgba(79,240,224,${0.45 * k})`); fl.addColorStop(1, 'rgba(79,240,224,0)');
      ctx.save(); ctx.translate(0, H * 0.82); ctx.scale(1, 0.18); ctx.translate(0, -H * 0.82); ctx.fillStyle = fl; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    // rotating god-rays after impact
    if (phase) {
      const k = Math.min(1, (t - T_IMPACT) / 300);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t / 2600); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        ctx.rotate(Math.PI * 2 / 18);
        const g = ctx.createLinearGradient(0, 0, Math.max(W, H), 0); g.addColorStop(0, `rgba(155,255,244,${0.22 * k})`); g.addColorStop(1, 'rgba(155,255,244,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.max(W, H), -40); ctx.lineTo(Math.max(W, H), 40); ctx.fill();
      }
      ctx.restore();
      // shockwave rings
      for (let r = 0; r < 3; r++) {
        const tt = (t - T_IMPACT - r * 160) / 900; if (tt < 0 || tt > 1) continue;
        ctx.strokeStyle = `rgba(155,255,244,${1 - tt})`; ctx.lineWidth = 14 * (1 - tt) + 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(W, H) * 0.7 * (1 - (1 - tt) ** 3), Math.max(W, H) * 0.7 * (1 - (1 - tt) ** 3) * 0.9, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // aura flames rising around the piece
    if (t > T_RISE + 300) {
      const size = Math.min(H * 0.42, W * 0.6);
      for (let i = 0; i < (phase ? 9 : 4); i++) {
        const ang = Math.random() * Math.PI * 2, rr = size * (0.28 + Math.random() * 0.12);
        embers.push({ x: cx + Math.cos(ang) * rr * 0.75, y: cy + Math.sin(ang) * rr * 0.9 + size * 0.1, vx: (Math.random() - .5) * 0.6, vy: -1.5 - Math.random() * 2.8, life: 1, d: 0.012 + Math.random() * 0.012, s: 6 + Math.random() * 16 });
      }
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.x += e.vx + Math.sin((t + i * 40) / 200) * 0.4; e.y += e.vy; e.life -= e.d;
      if (e.life <= 0) { embers.splice(i, 1); continue; }
      const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.s * e.life + 1);
      g.addColorStop(0, `rgba(230,255,252,${0.55 * e.life})`); g.addColorStop(0.4, `rgba(79,240,224,${0.35 * e.life})`); g.addColorStop(1, 'rgba(27,172,166,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, e.s * e.life + 1, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.life -= p.d;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = p.life; ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t / 200 + i); ctx.fillRect(-p.s / 2, -p.s, p.s, p.s * 2); ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    // confetti trickle during the hold
    if (t > T_CARD && Math.random() < 0.6) parts.push({ x: Math.random() * W, y: -10, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, life: 1, d: 0.004, c: ['#4ff0e0', '#ffffff', '#ffd36b', '#1baca6'][(Math.random() * 4) | 0], s: 4 + Math.random() * 4, g: 0.02 });
    // vignette
    const vg = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.35, cx, cy, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.85)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (!done) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return finish;
}
