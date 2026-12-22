// Tiny synth for Starforge. No sound files: everything is a few oscillators, so it loads instantly.
let ctx = null, master = null, on = true;
const VOL = 0.22;

function ac() {
  if (!on) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = VOL; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function setSound(v) { on = !!v; if (master) master.gain.value = on ? VOL : 0; }

function tone({ f = 440, f2 = null, t = 0.12, type = 'sine', g = 0.5, at = 0, q = null }) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator(), a = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + t);
  a.gain.setValueAtTime(0.0001, t0);
  a.gain.exponentialRampToValueAtTime(g, t0 + 0.006);
  a.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  let node = o;
  if (q) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = q; o.connect(fl); node = fl; }
  node.connect(a); a.connect(master);
  o.start(t0); o.stop(t0 + t + 0.02);
}
function noise({ t = 0.4, g = 0.4, f = 900, at = 0 }) {
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * t), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = c.createBufferSource(); s.buffer = buf;
  const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f;
  const a = c.createGain(); a.gain.value = g;
  s.connect(fl); fl.connect(a); a.connect(master); s.start(c.currentTime + at);
}

let lastClick = 0;
// pitch climbs with heat so a fast streak sounds like it's revving up
export function sClick(heat = 0) {
  const now = performance.now(); if (now - lastClick < 28) return; lastClick = now;
  const base = 330 + heat * 420 + Math.random() * 30;
  tone({ f: base * 2, f2: base, t: 0.07, type: 'triangle', g: 0.35 });
  tone({ f: base * 3, t: 0.04, type: 'sine', g: 0.08 });
}
export function sCrit() { tone({ f: 880, f2: 1760, t: 0.18, type: 'square', g: 0.12, q: 3000 }); tone({ f: 1320, f2: 2640, t: 0.25, type: 'triangle', g: 0.2, at: 0.03 }); noise({ t: 0.15, g: 0.15, f: 4000 }); }
export function sBuy() { tone({ f: 520, t: 0.08, type: 'triangle', g: 0.25 }); tone({ f: 780, t: 0.1, type: 'triangle', g: 0.2, at: 0.05 }); }
export function sUpgrade() { [523, 659, 784, 1047].forEach((f, i) => tone({ f, t: 0.18, type: 'triangle', g: 0.2, at: i * 0.05 })); }
export function sMilestone() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, t: 0.25, type: 'sine', g: 0.22, at: i * 0.045 })); }
export function sComet() { [1568, 1976, 2349, 2637].forEach((f, i) => tone({ f, t: 0.3, type: 'sine', g: 0.12, at: i * 0.06 })); }
export function sCatch() { tone({ f: 440, f2: 1760, t: 0.35, type: 'sawtooth', g: 0.1, q: 2500 }); [880, 1109, 1319, 1760].forEach((f, i) => tone({ f, t: 0.3, type: 'triangle', g: 0.18, at: 0.08 + i * 0.06 })); }
export function sTrophy() { [659, 880, 1319].forEach((f, i) => tone({ f, t: 0.35, type: 'sine', g: 0.2, at: i * 0.09 })); }
export function sNova() { noise({ t: 2.2, g: 0.7, f: 500 }); tone({ f: 120, f2: 30, t: 2, type: 'sawtooth', g: 0.35, q: 600 }); tone({ f: 60, f2: 25, t: 2.5, type: 'sine', g: 0.5 }); }
export function sMeteor() { tone({ f: 1200, f2: 600, t: 0.12, type: 'triangle', g: 0.2 }); }
