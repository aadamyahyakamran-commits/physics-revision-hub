// All sound is synthesised with WebAudio, nothing to download: turbine whine + roar, afterburner
// rumble, wind that rises with speed, per-round cannon thumps, missile whoosh, lock tones, the
// missile warning, hit clanks and explosions.
export const audio = {
  ctx: null, muted: localStorage.getItem('sky_mute') === '1', vol: 1,
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const c = this.ctx = new AudioContext();
      this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.out.connect(comp).connect(c.destination);
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0);
      let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }
      this.noise = nb;
      const src = () => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random()); return s; };
      const filt = (type, f, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
      const gain = v => { const g = c.createGain(); g.gain.value = v; return g; };
      // engine: roar (low noise) + turbine whine (two detuned saws through a bandpass)
      this.roarF = filt('lowpass', 300); this.roarG = gain(0); src().connect(this.roarF).connect(this.roarG).connect(this.out);
      this.whF = filt('bandpass', 1200, 4); this.whG = gain(0);
      this.wh = [c.createOscillator(), c.createOscillator()]; this.wh.forEach((o, i) => { o.type = 'sawtooth'; o.frequency.value = 900 + i * 7; o.connect(this.whF); o.start(); });
      this.whF.connect(this.whG).connect(this.out);
      // afterburner: deep rumble
      this.abF = filt('lowpass', 140, 1.2); this.abG = gain(0); src().connect(this.abF).connect(this.abG).connect(this.out);
      // wind
      this.wF = filt('bandpass', 700, 0.6); this.wG = gain(0); src().connect(this.wF).connect(this.wG).connect(this.out);
      // lock tone + warning
      this.lockO = c.createOscillator(); this.lockO.type = 'sine'; this.lockG = gain(0); this.lockO.connect(this.lockG).connect(this.out); this.lockO.start();
      this.warnO = c.createOscillator(); this.warnO.type = 'square'; this.warnO.frequency.value = 1450; this.warnG = gain(0); this.warnO.connect(filt('lowpass', 3000)).connect(this.warnG).connect(this.out); this.warnO.start();
      // one cannon round: a sharp crack + thump, cached per calibre
      this.shot = {};
    } catch {}
  },
  setMuted(m) { this.muted = m; localStorage.setItem('sky_mute', m ? '1' : '0'); if (this.out) this.out.gain.value = m ? 0 : 0.8; },
  shotBuf(cal) {
    if (this.shot[cal]) return this.shot[cal];
    const c = this.ctx, len = Math.floor(c.sampleRate * 0.12), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    const f0 = cal === 30 ? 70 : 110;
    for (let i = 0; i < len; i++) { const t = i / c.sampleRate; const env = Math.exp(-t * (cal === 30 ? 32 : 45)); d[i] = ((Math.random() * 2 - 1) * Math.exp(-t * 90) * 0.9 + Math.sin(t * f0 * 6.283 * (1 - t * 3)) * env) * 0.8; }
    return this.shot[cal] = b;
  },
  // called once per round fired by the local player (others are quieter + further away)
  gun(cal = 20, vol = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.shotBuf(cal); s.playbackRate.value = 0.92 + Math.random() * 0.16;
    const g = c.createGain(); g.gain.value = 0.32 * vol; s.connect(g).connect(this.out); s.start();
  },
  burst(dur, f0, f1, vol, type = 'noise', q = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    let s; if (type === 'noise') { s = c.createBufferSource(); s.buffer = this.noise; s.start(t, Math.random()); s.stop(t + dur); } else { s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); s.start(t); s.stop(t + dur); }
    s.connect(f).connect(g).connect(this.out);
  },
  boom(dist = 300, big = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, len = Math.floor(c.sampleRate * 2.2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.08; d[i] = lp * 4 * Math.pow(1 - i / len, 2.4); }
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200 + 2400 / (1 + dist / 350);
    const g = c.createGain(); g.gain.value = Math.min(1.2, big * 700 / (dist + 250)); s.connect(f).connect(g).connect(this.out);
    s.start(c.currentTime + Math.min(1.5, dist / 1200));   // a little sound delay for far-off blasts
  },
  hit() { this.burst(0.09, 2400, 900, 0.35, 'noise', 3); this.burst(0.06, 900, 500, 0.12, 'square'); },       // you hit something
  hurt() { this.burst(0.18, 600, 200, 0.6, 'noise', 1.5); this.burst(0.12, 180, 90, 0.4, 'square'); },       // something hit you
  launch() { this.burst(1.4, 300, 2000, 0.5, 'noise', 0.8); this.burst(0.5, 120, 60, 0.4, 'sawtooth'); },
  flare() { for (let i = 0; i < 4; i++) setTimeout(() => this.burst(0.12, 1800, 700, 0.18, 'noise', 2), i * 60); },
  pickup(kind) {   // a bright little arpeggio, different per pickup
    const notes = kind === 'overdrive' ? [392, 523, 659, 1046] : kind === 'repair' ? [523, 659, 784] : [659, 880, 1175];
    notes.forEach((f, i) => setTimeout(() => { this.burst(0.22, f, f * 1.01, 0.13, 'triangle', 1); this.burst(0.15, f * 2, f * 2, 0.04, 'sine', 1); }, i * 70));
  },
  whoosh() { this.burst(0.7, 2600, 300, 0.4, 'noise', 1.2); },
  blip(f = 1200, d = 0.07, v = 0.12) { this.burst(d, f, f, v, 'sine', 1); },
  set(st) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = st.alive ? 1 : 0;
    const thr = st.throttle, sp = st.speed;
    this.roarG.gain.setTargetAtTime(on * (0.1 + thr * 0.16), t, 0.15);
    this.roarF.frequency.setTargetAtTime(200 + thr * 500, t, 0.2);
    for (const o of this.wh) o.frequency.setTargetAtTime(700 + thr * 900 + sp * 0.6, t, 0.3);
    this.whF.frequency.setTargetAtTime(900 + thr * 1400, t, 0.3);
    this.whG.gain.setTargetAtTime(on * (0.012 + thr * 0.02), t, 0.2);
    this.abG.gain.setTargetAtTime(on * (st.boost ? 0.55 : 0), t, st.boost ? 0.08 : 0.4);
    this.wG.gain.setTargetAtTime(on * Math.min(0.22, sp / 2200 + st.g * 0.012), t, 0.2);
    this.wF.frequency.setTargetAtTime(400 + sp * 2.2, t, 0.3);
    this.lockG.gain.setTargetAtTime(st.lock === 2 ? 0.07 : st.lock === 1 ? 0.035 : 0, t, 0.02);
    this.lockO.frequency.setTargetAtTime(st.lock === 2 ? 1760 : 880 + Math.sin(t * 30) * 60, t, 0.01);
    this.warnG.gain.setTargetAtTime(st.warn && (t * 8 % 1) < 0.5 ? 0.06 : 0, t, 0.004);
  },
};
