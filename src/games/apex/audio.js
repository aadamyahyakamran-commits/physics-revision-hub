// The sound of a turbo hybrid V6: a stack of engine orders shaped by the throttle, turbo and motor whine,
// gear cuts, wind, tyres. Two more voices follow the nearest rivals, with doppler.
import { ctx, sfxOut, blip } from '../../core/audio.js';
let A = null;
function wave(ac, h) { const n = h.length + 1, re = new Float32Array(n), im = new Float32Array(n); h.forEach((a, i) => { const p = (i * 2.399) % 6.283; re[i + 1] = a * Math.cos(p); im[i + 1] = a * Math.sin(p); }); return ac.createPeriodicWave(re, im); }
function noise(ac) { const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; }
function voice(ac, out, lite) {
  const g = ac.createGain(); g.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8; const pk = ac.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1250; pk.gain.value = 7; pk.Q.value = 0.9; const sh = ac.createWaveShaper(), c = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; c[i] = Math.tanh(x * 2.6 + 0.18) * 0.8; } sh.curve = c;
  // base = one crank turn. A V6 fires three times a turn, so orders 3, 6, 9 lead; the odd ones give it the rasp
  const w = wave(ac, [0.16, 0.12, 1, 0.14, 0.22, 0.78, 0.12, 0.14, 0.50, 0.10, 0.10, 0.34, 0.06, 0.06, 0.22, 0.05, 0.05, 0.15, 0.04, 0.04, 0.10]), o = [0, 7, ...(lite ? [] : [-6])].map((d, i) => { const q = ac.createOscillator(); q.setPeriodicWave(w); q.detune.value = d; const k = ac.createGain(); k.gain.value = i ? 0.28 : 0.42; q.connect(k).connect(sh); q.start(); return q; });
  const pan = ac.createStereoPanner(); sh.connect(pk).connect(lp).connect(g).connect(pan).connect(out); return { g, lp, pk, o, pan, set(rpm, thr, vol, dop = 1, pn = 0) { const t = ac.currentTime, f = rpm / 60 * dop; for (const q of o) q.frequency.setTargetAtTime(f, t, 0.018); lp.frequency.setTargetAtTime(500 + rpm * (0.16 + 0.42 * thr), t, 0.03); pk.frequency.setTargetAtTime(800 + rpm * 0.085, t, 0.05); g.gain.setTargetAtTime(vol, t, 0.03); pan.pan.setTargetAtTime(pn, t, 0.05); } };
}
export const Sound = {
  start() {
    const ac = ctx(); if (!ac || A) return; const out = ac.createGain(); out.gain.value = 0; out.connect(sfxOut()); const me = voice(ac, out), rv = [voice(ac, out, true), voice(ac, out, true)], n = noise(ac);
    const band = (type, f, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; n.connect(b).connect(g).connect(out); return { b, g }; }; const wind = band('lowpass', 700, 0.4), tyre = band('bandpass', 1050, 3.5), grav = band('lowpass', 420, 0.8), rain = band('highpass', 2400, 0.5); const wh = ac.createOscillator(); wh.type = 'sine'; const wg = ac.createGain(); wg.gain.value = 0; wh.connect(wg).connect(out); wh.start(); const kerb = ac.createOscillator(); kerb.type = 'square'; const kf = ac.createBiquadFilter(); kf.type = 'lowpass'; kf.frequency.value = 260; const kg = ac.createGain(); kg.gain.value = 0; kerb.connect(kf).connect(kg).connect(out); kerb.start(); const crowd = band('bandpass', 900, 0.6);
    A = { ac, out, me, rv, wind, tyre, grav, rain, wh, wg, kerb, kg, crowd, cut: 0 };
  },
  on(v) { if (A) A.out.gain.setTargetAtTime(v, A.ac.currentTime, 0.15); },
  update(c, near, cam, crowd, wet) {
    if (!A) return; const t = A.ac.currentTime, v = c.speed, k = Math.min(1, v / 90), cut = c.shiftT > 0 ? 0.35 : c.limiter ? 0.6 + 0.4 * Math.sign(Math.sin(t * 90)) : 1, inside = cam === 2 ? 1.15 : 1; A.me.set(c.rpm, c.thr, (0.17 + 0.20 * c.thr) * cut * inside);
    A.wh.frequency.setTargetAtTime(1400 + c.rpm * 0.42 + v * 9, t, 0.03); A.wg.gain.setTargetAtTime(0.006 + 0.012 * c.thr + (c.boosting ? 0.02 : 0) + c.brk * 0.012 * k, t, 0.05); A.wind.g.gain.setTargetAtTime(k * k * 0.24, t, 0.1); A.wind.b.frequency.setTargetAtTime(300 + v * 12, t, 0.1); const sq = Math.max(0, Math.max(c.slipF - 0.92, c.slipR - 0.95)) * 1.6 + c.lock * 0.9 + c.wheelspin * 0.6; A.tyre.g.gain.setTargetAtTime(c.surf === 'gravel' ? 0 : Math.min(0.20, sq * 0.16) * Math.min(1, v / 12), t, 0.04); A.tyre.b.frequency.setTargetAtTime(760 + v * 5 + c.lock * 420, t, 0.05); A.grav.g.gain.setTargetAtTime(c.surf === 'gravel' ? k * 0.9 : 0, t, 0.05); A.kerb.frequency.setTargetAtTime(Math.max(12, v * 2.4), t, 0.02); A.kg.gain.setTargetAtTime(c.surf === 'kerb' ? 0.13 * Math.min(1, v / 25) : 0, t, 0.02); A.rain.g.gain.setTargetAtTime(wet * (0.02 + k * 0.10), t, 0.2); A.crowd.g.gain.setTargetAtTime(crowd * 0.05, t, 0.3);
    A.rv.forEach((r, i) => { const n = near[i]; if (!n) { r.set(6000, 0, 0); return; } r.set(n.rpm, n.thr, 0.20 / (1 + n.d * n.d / 260), n.dop, n.pan); });
  },
  shift(d) { if (!A) return; blip(d > 0 ? 150 : 210, 0.05, { type: 'square', vol: 0.05 }); if (d < 0) for (let i = 0; i < 2; i++) setTimeout(() => blip(90 + Math.random() * 60, 0.04, { type: 'sawtooth', vol: 0.06 }), 30 + i * 45); },
  hit(k) { if (!A) return; blip(70, 0.16, { type: 'square', vol: Math.min(0.22, 0.05 + k * 0.012) }); blip(1900, 0.05, { type: 'sawtooth', vol: 0.04 }); },
  light(last) { blip(last ? 1250 : 720, last ? 0.5 : 0.16, { type: 'sine', vol: 0.14 }); }, ui() { blip(520, 0.05, { vol: 0.05 }); }, gun() { [0, 1, 2].forEach(i => setTimeout(() => blip(2400 + i * 130, 0.10, { type: 'sawtooth', vol: 0.05 }), i * 85)); },
};
