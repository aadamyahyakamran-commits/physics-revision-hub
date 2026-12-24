// Shared sound for every game: one context, a compressor, a synthesised room reverb, pre-rendered
// one-shots and adaptive music. Everything is generated here (no samples), rendered once through
// OfflineAudioContext (native code) and then just played back, so it costs next to nothing per frame.
let ac = null, master = null, sfxBus = null, musBus = null, verb = null, verbIn = null;
const LS = 'prh_audio';
const vol = Object.assign({ sfx: 0.8, music: 0.45 }, (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } })());

export function ctx() {
  if (!ac) {
    try {
      ac = new AudioContext({ latencyHint: 'interactive' });
      master = ac.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 5; master.attack.value = 0.003; master.release.value = 0.18;
      master.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
      musBus = ac.createGain(); musBus.gain.value = vol.music; musBus.connect(master);
      verb = ac.createConvolver(); verb.buffer = impulse(1.1, 3.2); verbIn = ac.createGain(); verbIn.gain.value = 0.55; verbIn.connect(verb).connect(sfxBus);
    } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function impulse(dur, decay) {
  const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.7 - t * 0.55); d[i] = lp * Math.pow(1 - t, decay) * (i < 300 ? i / 300 : 1); } }
  return b;
}
export function setRoom(dur, decay = 3, wet = 0.55) { if (ctx()) { verb.buffer = impulse(dur, decay); verbIn.gain.value = wet; } }
// where older sound code should plug in, so the volume slider reaches it
export const sfxOut = () => { ctx(); return sfxBus; };
export const volume = {
  get sfx() { return vol.sfx; }, get music() { return vol.music; },
  set(k, v) { vol[k] = v; try { localStorage.setItem(LS, JSON.stringify(vol)); } catch {} const b = k === 'sfx' ? sfxBus : musBus; if (b) b.gain.setTargetAtTime(v, ac.currentTime, 0.05); },
};

let noise = null;
function noiseBuf(oc) {
  if (!noise) { noise = new Float32Array(44100 * 2); let s = 12345; for (let i = 0; i < noise.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; noise[i] = s / 0x3fffffff - 1; } }
  const b = oc.createBuffer(1, noise.length, 44100); b.copyToChannel(noise, 0); return b;
}
// render(oc, helpers) -> cached AudioBuffer (promise)
const cache = new Map();
export function render(key, dur, build, ch = 1) {
  if (!cache.has(key)) {
    const oc = new OfflineAudioContext(ch, Math.ceil(44100 * dur), 44100);
    build(oc, kit(oc));
    cache.set(key, oc.startRendering().then(b => { cache.set(key + '#', b); return b; }).catch(() => null));
  }
  return cache.get(key);
}
// small synth toolkit used by both the one-shots and the music renderer
export function kit(oc) {
  const nb = noiseBuf(oc);
  const env = (g, t, a, peak, d, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); };
  const shaper = k => { const s = oc.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } s.curve = c; return s; };
  return {
    oc, env, shaper,
    noise({ t = 0, dur = 0.2, f = 2000, f2 = null, q = 0.7, type = 'lowpass', vol = 0.5, a = 0.001, out = oc.destination, drive = 0, pan = 0 }) {
      const s = oc.createBufferSource(); s.buffer = nb; s.loop = true;
      const fl = oc.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
      const g = oc.createGain(); env(g, t, a, vol, dur);
      let n = s.connect(fl); if (drive) n = n.connect(shaper(drive)); n = n.connect(g);
      if (pan) { const p = oc.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
      n.connect(out); s.start(t, (t * 7.3) % 1.2); s.stop(t + a + dur + 0.02);
    },
    osc({ t = 0, dur = 0.2, f = 200, f2 = null, type = 'sine', vol = 0.3, a = 0.002, out = oc.destination, det = 0, cut = 0, cut2 = 0, q = 0.8, drive = 0, pan = 0, hold = 0 }) {
      const o = oc.createOscillator(); o.type = type; o.detune.value = det; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      const g = oc.createGain();
      if (hold) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); }
      else env(g, t, a, vol, dur);
      let n = o;
      if (cut) { const fl = oc.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(cut, t); if (cut2) fl.frequency.exponentialRampToValueAtTime(cut2, t + dur + hold); n = n.connect(fl); }
      if (drive) n = n.connect(shaper(drive));
      n = n.connect(g); if (pan) { const p = oc.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
      n.connect(out); o.start(t); o.stop(t + a + hold + dur + 0.02);
    },
  };
}
// play a rendered buffer. lp = low-pass cutoff for distance, wet = reverb send
export function play(key, { vol: v = 1, rate = 1, pan = 0, wet = 0.15, lp = 0, at = 0 } = {}) {
  const a = ctx(); if (!a) return null; const b = cache.get(key + '#'); if (!b) return null;
  const s = a.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = a.createGain(); g.gain.value = v; let n = s;
  if (lp) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; n = n.connect(f); }
  n = n.connect(g); if (pan) { const p = a.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
  n.connect(sfxBus); if (wet) { const w = a.createGain(); w.gain.value = wet; n.connect(w).connect(verbIn); }
  s.start(a.currentTime + at); return s;
}
// quick live tone for UI blips
export function blip(freq, dur = 0.08, { type = 'triangle', vol: v = 0.12, slide = 1, at = 0, wet = 0 } = {}) {
  const a = ctx(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus); if (wet) { const w = a.createGain(); w.gain.value = wet; g.connect(w).connect(verbIn); } o.start(t); o.stop(t + dur + 0.02);
}

// ---------------------------------------------------------------- music
// A song is 8 bars split into layers (pad, bass, drums, lead). Each layer is rendered to a loop and they
// all play in sync; intensity (0..1) fades layers in, so menus are calm and fights / fast laps are full.
const N = n => 440 * Math.pow(2, (n - 69) / 12);
const SONGS = {
  // dark, driving, half-time menace
  rift: { bpm: 100, chords: [[38, [50, 57, 60, 65]], [34, [46, 53, 58, 62]], [36, [48, 55, 60, 63]], [33, [45, 52, 57, 61]]], pad: 'dark', bass: 'pulse', drums: 'heavy', lead: 'stab' },
  // synthwave
  velocity: { bpm: 124, chords: [[33, [57, 60, 64, 69]], [29, [53, 57, 60, 65]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 67]]], pad: 'warm', bass: 'octave', drums: 'four', lead: 'arp' },
  // heroic
  skyfront: { bpm: 112, chords: [[38, [50, 57, 62, 66]], [35, [47, 54, 59, 62]], [31, [50, 55, 59, 62]], [33, [49, 52, 57, 61]]], pad: 'strings', bass: 'pulse', drums: 'march', lead: 'horn' },
  // grid build-up: driving strings
  apex: { bpm: 128, chords: [[38, [50, 53, 57, 62]], [34, [46, 53, 58, 62]], [41, [48, 53, 57, 60]], [36, [48, 52, 55, 60]]], pad: 'strings', bass: 'pulse', drums: 'march', lead: 'horn' },
  // drifting space ambient
  starforge: { bpm: 72, chords: [[36, [55, 60, 64, 71]], [33, [52, 57, 60, 67]], [29, [53, 57, 60, 64]], [31, [50, 55, 59, 66]]], pad: 'warm', bass: 'soft', drums: 'none', lead: 'bells' },
  // late-night chess
  gambit: { bpm: 78, chords: [[34, [50, 53, 57, 60]], [31, [46, 50, 53, 58]], [27, [46, 50, 55, 58]], [29, [45, 51, 53, 57]]], pad: 'keys', bass: 'soft', drums: 'lofi', lead: 'none' },
};
function renderLayer(name, layer) {
  const S = SONGS[name], beat = 60 / S.bpm, bar = beat * 4, len = bar * 8;
  return render(`m-${name}-${layer}`, len, (oc, k) => {
    const out = oc.createGain(); out.connect(oc.destination);
    for (let b = 0; b < 8; b++) {
      const [root, notes] = S.chords[(b >> 1) % 4], t = b * bar;
      if (layer === 'pad' && b % 2 === 0) {
        const L = bar * 2 - 0.05;
        notes.forEach((n, i) => {
          if (S.pad === 'keys') { for (const [bt, v] of [[0, 1], [2.5, 0.6], [4, 0.85], [6.5, 0.5]]) { k.osc({ t: t + bt * beat + i * 0.012, dur: 1.4, f: N(n), vol: 0.05 * v, a: 0.006, pan: (i - 1.5) * 0.25 }); k.osc({ t: t + bt * beat + i * 0.012, dur: 0.5, f: N(n) * 2, vol: 0.014 * v, a: 0.004, pan: (i - 1.5) * 0.25 }); } return; }
          const dark = S.pad === 'dark', str = S.pad === 'strings';
          for (const d of [-9, 0, 8]) k.osc({ t, dur: 0.5, hold: L - 0.9, a: 0.4, f: N(n + (dark ? -12 : 0)), type: 'sawtooth', det: d + i * 2, vol: str ? 0.02 : 0.017, cut: dark ? 420 : str ? 1500 : 900, cut2: dark ? 700 : str ? 2300 : 1300, q: 1.5, pan: (i - 1.5) * 0.35 + d * 0.02, out });
        });
      }
      if (layer === 'bass') {
        const f = N(root);
        if (S.bass === 'pulse') for (let i = 0; i < 8; i++) { if (i === 3 && b % 2) continue; k.osc({ t: t + i * beat / 2, dur: beat * 0.42, f: f * (i === 7 ? 2 : 1), type: 'sawtooth', vol: 0.16, cut: 900, cut2: 140, q: 5, drive: 1.6, out }); k.osc({ t: t + i * beat / 2, dur: beat * 0.4, f, vol: 0.16, out }); }
        if (S.bass === 'octave') for (let i = 0; i < 16; i++) { const o = i % 4 === 2 ? 2 : 1; k.osc({ t: t + i * beat / 4, dur: beat * 0.2, f: f * o, type: 'sawtooth', vol: i % 4 === 0 ? 0.07 : 0.12, cut: 1200, cut2: 220, q: 3, out }); k.osc({ t: t + i * beat / 4, dur: beat * 0.18, f: f * o, vol: 0.1, out }); }
        if (S.bass === 'soft' && b % 1 === 0) { k.osc({ t, dur: beat * 1.8, hold: beat, f, vol: 0.14, a: 0.03, out }); k.osc({ t: t + beat * 2.5, dur: beat * 1.2, f: f * 1.5, vol: 0.07, a: 0.03, out }); }
      }
      if (layer === 'drums' && S.drums !== 'none') {
        const kick = (x, v = 1) => { k.osc({ t: t + x * beat, dur: 0.24, f: 150, f2: 42, vol: 0.5 * v, out }); k.noise({ t: t + x * beat, dur: 0.02, f: 5000, vol: 0.12 * v, out }); };
        const snare = (x, v = 1) => { k.noise({ t: t + x * beat, dur: 0.17, f: 1900, type: 'bandpass', q: 0.6, vol: 0.34 * v, out }); k.osc({ t: t + x * beat, dur: 0.1, f: 230, f2: 150, type: 'triangle', vol: 0.16 * v, out }); };
        const hat = (x, v = 1, d = 0.04) => k.noise({ t: t + x * beat, dur: d, f: 8000, type: 'highpass', vol: 0.09 * v, out, pan: 0.2 });
        if (S.drums === 'heavy') { kick(0); kick(1.5, 0.8); kick(2.75, 0.6); snare(2); for (let i = 0; i < 16; i++) hat(i / 4, i % 4 === 2 ? 1 : 0.45); if (b % 4 === 3) { snare(3.25, 0.5); snare(3.5, 0.7); snare(3.75, 0.85); } }
        if (S.drums === 'four') { for (let i = 0; i < 4; i++) { kick(i); hat(i + 0.5, 1.2, 0.08); hat(i + 0.25, 0.5); hat(i + 0.75, 0.5); } snare(1); snare(3); if (b === 7) { snare(3.5, 0.7); snare(3.75, 0.8); } }
        if (S.drums === 'march') { kick(0); kick(2); kick(2.5, 0.6); for (const x of [1, 1.75, 2, 3, 3.5, 3.75]) snare(x, x % 1 ? 0.35 : 0.8); for (let i = 0; i < 4; i++) k.osc({ t: t + i * beat, dur: 0.5, f: 90, f2: 60, vol: i ? 0.12 : 0.3, out }); }
        if (S.drums === 'lofi') { kick(0, 0.55); kick(2.5, 0.4); snare(1, 0.35); snare(3, 0.35); for (let i = 0; i < 8; i++) hat(i / 2 + (i % 2 ? 0.06 : 0), 0.4); }
      }
      if (layer === 'lead' && S.lead !== 'none') {
        if (S.lead === 'arp') for (let i = 0; i < 16; i++) { const n = notes[[0, 1, 2, 3, 2, 1, 2, 3][i % 8]] + (i % 8 > 5 ? 12 : 0) + 12; for (const [e, v] of [[0, 1], [3, 0.35], [6, 0.15]]) if (t + (i + e) * beat / 4 < len - 0.3) k.osc({ t: t + (i + e) * beat / 4, dur: 0.22, f: N(n), type: 'square', vol: 0.028 * v, cut: 2600, cut2: 700, pan: e ? (i % 2 ? 0.5 : -0.5) : 0, out }); }
        if (S.lead === 'stab') for (const x of b % 2 ? [0, 0.75, 1.5] : [0, 0.75, 1.5, 3, 3.5]) notes.forEach((n, i) => k.osc({ t: t + x * beat, dur: 0.2, f: N(n), type: 'sawtooth', det: i * 5, vol: 0.03, cut: 2200, cut2: 400, q: 3, drive: 1.3, pan: (i - 1.5) * 0.3, out }));
        if (S.lead === 'horn') { const mel = [[0, 0, 1.5], [1.5, 1, 0.5], [2, 2, 2]], m2 = [[0, 3, 1], [1, 2, 1], [2, 1, 2]]; for (const [x, i, d] of b % 2 ? m2 : mel) for (const dt of [-6, 6]) k.osc({ t: t + x * beat, dur: 0.25, hold: d * beat - 0.3, a: 0.06, f: N(notes[i] + 12), type: 'sawtooth', det: dt, vol: 0.032, cut: 1300, cut2: 1900, pan: dt * 0.05, out }); }
        if (S.lead === 'bells') for (const [x, i] of b % 2 ? [[0.5, 3], [2, 1]] : [[0, 2], [1.5, 3], [3, 0]]) { k.osc({ t: t + x * beat, dur: 2.2, f: N(notes[i] + 12), vol: 0.05, a: 0.004, pan: i * 0.3 - 0.4, out }); k.osc({ t: t + x * beat, dur: 0.9, f: N(notes[i] + 12) * 2.76, vol: 0.012, a: 0.002, pan: i * 0.3 - 0.4, out }); }
      }
    }
  }, 2);
}
const LAYERS = ['pad', 'bass', 'drums', 'lead'], FROM = { pad: 0, bass: 0.2, drums: 0.45, lead: 0.7 };
let cur = null, wantI = 0;
export const Music = {
  async play(name, intensity = 0) {
    wantI = intensity; if (cur?.name === name) { this.intensity(intensity); return; }
    this.stop(); const me = cur = { name, g: {}, src: [] };
    const a = ctx(); if (!a) return;
    const bufs = await Promise.all(LAYERS.map(l => renderLayer(name, l)));
    if (cur !== me) return;
    const t = a.currentTime + 0.1;
    LAYERS.forEach((l, i) => { if (!bufs[i]) return; const s = a.createBufferSource(); s.buffer = bufs[i]; s.loop = true; const g = a.createGain(); g.gain.value = 0; s.connect(g).connect(musBus); s.start(t); me.g[l] = g; me.src.push(s); });
    this.intensity(wantI);
  },
  intensity(v) {
    wantI = v; if (!cur || !ac) return;
    for (const l of LAYERS) { const g = cur.g[l]; if (g) g.gain.setTargetAtTime(v >= FROM[l] ? 0.75 + 0.25 * v : 0, ac.currentTime, 0.7); }
  },
  stop() { const c = cur; cur = null; if (!c || !ac) return; for (const g of Object.values(c.g)) g.gain.setTargetAtTime(0, ac.currentTime, 0.3); setTimeout(() => c.src.forEach(s => { try { s.stop(); } catch {} }), 1500); },
  get level() { return wantI; },
};
// browsers only allow sound after a click or key
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (ac?.state === 'suspended') ac.resume(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (musBus) musBus.gain.setTargetAtTime(document.hidden ? 0 : vol.music, ac.currentTime, 0.2); });
