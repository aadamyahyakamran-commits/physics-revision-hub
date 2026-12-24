import * as THREE from 'three';

// ---------- synth sounds
import { ctx as audioCtx0, play, render, blip } from '../../core/audio.js';
export const audioCtx = audioCtx0;

// Gunshots: transient crack + driven noise body + sub thump + mechanical click, rendered once per weapon.
const GUN = {
  rifle:   { d: 0.42, crack: 5200, body: [2600, 420], bv: 0.75, sub: 125, sv: 0.6, tail: 0.32 },
  smg:     { d: 0.3, crack: 6200, body: [3600, 700], bv: 0.6, sub: 165, sv: 0.38, tail: 0.18 },
  burst:   { d: 0.36, crack: 5800, body: [3100, 520], bv: 0.7, sub: 140, sv: 0.5, tail: 0.24 },
  shotgun: { d: 0.75, crack: 3800, body: [1900, 180], bv: 1.0, sub: 82, sv: 0.9, tail: 0.6 },
  lmg:     { d: 0.45, crack: 4600, body: [2100, 330], bv: 0.8, sub: 105, sv: 0.7, tail: 0.34 },
  dmr:     { d: 0.6, crack: 5600, body: [2400, 260], bv: 0.9, sub: 96, sv: 0.8, tail: 0.5 },
  sniper:  { d: 1.1, crack: 6000, body: [2200, 140], bv: 1.0, sub: 70, sv: 1.0, tail: 0.95 },
  pistol:  { d: 0.3, crack: 6000, body: [3400, 600], bv: 0.65, sub: 170, sv: 0.42, tail: 0.18 },
  revolver:{ d: 0.62, crack: 5200, body: [2300, 240], bv: 0.95, sub: 90, sv: 0.85, tail: 0.5 },
  hornet:  { d: 0.24, crack: 7000, body: [4200, 1000], bv: 0.5, sub: 190, sv: 0.25, tail: 0.12 },
};
let baked = false;
export function bakeSounds() {
  if (baked) return; baked = true;
  for (const [w, g] of Object.entries(GUN)) render('g-' + w, g.d + 0.05, (oc, k) => {
    k.noise({ dur: 0.012, f: g.crack, type: 'highpass', vol: 0.9 });
    k.noise({ dur: g.d * 0.34, f: g.body[0], f2: g.body[1], vol: g.bv, drive: 3.5 });
    k.noise({ t: 0.012, dur: g.tail, f: g.body[1] * 2.2, f2: g.body[1] * 0.5, vol: 0.2 });
    k.osc({ dur: 0.16 + g.d * 0.16, f: g.sub * 2.1, f2: g.sub * 0.45, vol: g.sv, drive: 1.8 });
    k.noise({ t: 0.045, dur: 0.018, f: 3200, q: 4, type: 'bandpass', vol: 0.18 });   // bolt
  });
  render('hit', 0.09, (oc, k) => { k.noise({ dur: 0.02, f: 3800, type: 'bandpass', q: 2, vol: 0.5 }); k.osc({ dur: 0.06, f: 1250, f2: 900, type: 'triangle', vol: 0.4 }); });
  render('head', 0.3, (oc, k) => { k.osc({ dur: 0.26, f: 2350, vol: 0.34 }); k.osc({ dur: 0.18, f: 3560, vol: 0.2 }); k.osc({ dur: 0.12, f: 5210, vol: 0.12 }); k.noise({ dur: 0.02, f: 6000, type: 'highpass', vol: 0.4 }); });
  render('kill', 0.5, (oc, k) => { k.osc({ dur: 0.1, f: 90, f2: 45, vol: 0.8, drive: 2 }); k.osc({ t: 0.01, dur: 0.2, f: 660, type: 'triangle', vol: 0.28 }); k.osc({ t: 0.09, dur: 0.36, f: 990, type: 'triangle', vol: 0.32 }); k.osc({ t: 0.09, dur: 0.3, f: 1980, vol: 0.08 }); });
  render('boom', 1.5, (oc, k) => { k.noise({ dur: 0.05, f: 4000, vol: 0.9 }); k.noise({ dur: 0.7, f: 1300, f2: 70, vol: 1, drive: 4 }); k.osc({ dur: 0.7, f: 110, f2: 26, vol: 1, drive: 2 }); k.noise({ t: 0.1, dur: 1.3, f: 420, f2: 90, vol: 0.3 }); });
  render('step', 0.13, (oc, k) => { k.osc({ dur: 0.06, f: 110, f2: 60, vol: 0.6 }); k.noise({ dur: 0.05, f: 900, f2: 300, vol: 0.5 }); k.noise({ t: 0.03, dur: 0.06, f: 3000, type: 'bandpass', vol: 0.12 }); });
  render('land', 0.3, (oc, k) => { k.osc({ dur: 0.18, f: 95, f2: 42, vol: 0.9 }); k.noise({ dur: 0.12, f: 700, f2: 180, vol: 0.7 }); });
  render('slide', 0.7, (oc, k) => { k.noise({ dur: 0.6, a: 0.05, f: 1500, f2: 600, type: 'bandpass', q: 0.8, vol: 0.6 }); k.noise({ dur: 0.5, a: 0.03, f: 260, vol: 0.4 }); });
  render('magout', 0.16, (oc, k) => { k.noise({ dur: 0.02, f: 2600, type: 'bandpass', q: 3, vol: 0.7 }); k.noise({ t: 0.05, dur: 0.07, f: 900, type: 'bandpass', q: 2, vol: 0.4 }); });
  render('magin', 0.16, (oc, k) => { k.noise({ dur: 0.03, f: 1500, type: 'bandpass', q: 2.5, vol: 0.9 }); k.osc({ dur: 0.05, f: 210, f2: 120, vol: 0.5 }); });
  render('bolt', 0.2, (oc, k) => { k.noise({ dur: 0.03, f: 3400, type: 'bandpass', q: 3, vol: 0.7 }); k.noise({ t: 0.09, dur: 0.035, f: 2300, type: 'bandpass', q: 3, vol: 0.9 }); });
  render('whoosh', 0.32, (oc, k) => k.noise({ dur: 0.24, a: 0.06, f: 900, f2: 3000, type: 'bandpass', q: 1.2, vol: 0.9 }));
  render('slice', 0.2, (oc, k) => { k.noise({ dur: 0.09, f: 2600, f2: 700, vol: 0.8, drive: 2 }); k.osc({ dur: 0.08, f: 240, f2: 80, vol: 0.5 }); });
  render('hurt', 0.24, (oc, k) => { k.osc({ dur: 0.16, f: 150, f2: 60, vol: 0.9, drive: 2 }); k.noise({ dur: 0.08, f: 1200, f2: 300, vol: 0.5 }); });
  render('zap', 0.6, (oc, k) => { for (let i = 0; i < 9; i++) k.noise({ t: i * 0.045 * (1 + (i % 3) * 0.2), dur: 0.05, f: 3000 + i * 400, type: 'bandpass', q: 1.5, vol: 0.6 - i * 0.05, drive: 2 }); k.osc({ dur: 0.5, f: 70, f2: 38, type: 'sawtooth', vol: 0.4, cut: 700, drive: 3 }); });
  render('ability', 0.5, (oc, k) => { k.osc({ dur: 0.4, f: 220, f2: 880, type: 'sawtooth', vol: 0.22, cut: 900, cut2: 5000, q: 3 }); k.noise({ dur: 0.4, a: 0.05, f: 1500, f2: 7000, type: 'bandpass', vol: 0.4 }); });
}
const rv = (k = 0.05) => 1 + (Math.random() - 0.5) * 2 * k;
export const snd = {
  shot(w, vol = 1, pan = 0, dist = 0) {
    if (!GUN[w]) return;
    play('g-' + w, { vol: 0.62 * vol, rate: rv(0.04), pan, wet: 0.16 + Math.min(0.5, dist / 60), lp: dist > 6 ? Math.max(900, 14000 - dist * 330) : 0 });
    if (w === 'shotgun' && !dist) { play('bolt', { vol: 0.4 * vol, at: 0.3 }); }
    if (w === 'sniper' && !dist) { play('bolt', { vol: 0.45 * vol, at: 0.45 }); }
  },
  swing(w, vol = 1) { play('whoosh', { vol: 0.45 * vol, rate: w === 'hammer' ? 0.6 : w === 'katana' ? 1.25 : 1.1 }); },
  slice(w) { play(w === 'hammer' ? 'land' : 'slice', { vol: 0.8 }); },
  hit() { play('hit', { vol: 0.42, rate: rv(0.03), wet: 0 }); },
  head() { play('head', { vol: 0.5, wet: 0.05 }); },
  kill(combo = 1) { play('kill', { vol: 0.6, rate: 1 + Math.min(6, combo - 1) * 0.09, wet: 0.1 }); },
  hurt() { play('hurt', { vol: 0.55, rate: rv(0.1), wet: 0 }); },
  step(vol = 0.08, pan = 0) { play('step', { vol: vol * 4, rate: rv(0.12), pan, wet: 0.08 }); },
  jump() { play('whoosh', { vol: 0.12, rate: 1.4, wet: 0 }); },
  land() { play('land', { vol: 0.4, rate: rv(0.08) }); },
  slide() { play('slide', { vol: 0.35 }); },
  crash(v, pan, k) { play('boom', { vol: 0.42 * v, rate: k === 'soft' ? 1.7 : 2.3, pan, wet: 0.3 }); play('slide', { vol: 0.7 * v, rate: 0.8, pan, wet: 0.2 }); play('land', { vol: 0.8 * v, rate: k === 'soft' ? 0.8 : 1.7, pan }); },
  clank(v, pan, big) { play('bolt', { vol: 0.8 * v, rate: big ? 0.55 : 1.1, pan, wet: 0.25 }); play('magin', { vol: 0.8 * v, rate: big ? 0.6 : 0.9, pan, at: 0.09, wet: 0.2 }); },
  thud(v, pan) { play('land', { vol: 0.7 * v, rate: 1.5 + Math.random() * 0.3, pan, wet: 0.15 }); },
  reload(t = 2) { play('magout', { vol: 0.5, at: t * 0.14 }); play('magin', { vol: 0.6, at: t * 0.62 }); play('bolt', { vol: 0.45, at: t * 0.8 }); },
  ability() { play('ability', { vol: 0.4, wet: 0.3 }); },
  boom(vol = 1, pan = 0) { play('boom', { vol: 0.8 * vol, rate: rv(0.06), pan, wet: 0.35 }); },
  zap() { play('zap', { vol: 0.8, wet: 0.4 }); },
  chest(v) { blip(520, 0.12, { vol: 0.12 * v, slide: 1.5, wet: 0.3 }); setTimeout(() => blip(780, 0.16, { vol: 0.12 * v, slide: 1.4, wet: 0.35 }), 90); setTimeout(() => blip(1170, 0.3, { vol: 0.11 * v, slide: 1.2, wet: 0.45 }), 190); },
  beep(v, fast) { blip(fast ? 1240 : 980, 0.07, { vol: 0.16 * v, slide: 1, wet: 0.25 }); },
  pad() { blip(300, 0.3, { slide: 3, vol: 0.1, wet: 0.2 }); },
  empty() { blip(900, 0.03, { type: 'square', vol: 0.04 }); },
  ui() { blip(620, 0.04, { vol: 0.05 }); },
  crate() { blip(330, 0.07, { type: 'square', vol: 0.03 }); },
  streak() { [392, 523, 784].forEach((f, i) => blip(f, 0.22, { type: 'sawtooth', vol: 0.06, at: i * 0.07, wet: 0.3 })); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => blip(f, 0.5, { vol: 0.13, at: i * 0.11, wet: 0.3 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => blip(f, 0.55, { vol: 0.12, at: i * 0.17, wet: 0.3 })); },
};

// ---------- visual effects
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// bullet hole: dark core, chipped grey ring, a few cracks, soft edge
const holeTex = () => canvasTex(64, (g, S) => {
  const c = S / 2;
  let gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(70,68,64,0.55)'); gr.addColorStop(0.55, 'rgba(60,58,55,0.35)'); gr.addColorStop(1, 'rgba(60,58,55,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(20,20,20,0.55)'; g.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, r0 = 6, r1 = 12 + Math.random() * 16; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a + 0.2) * r1 * 0.6, c + Math.sin(a + 0.2) * r1 * 0.6); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke(); }
  gr = g.createRadialGradient(c, c, 0, c, c, 8); gr.addColorStop(0, 'rgba(5,5,5,1)'); gr.addColorStop(0.7, 'rgba(12,12,12,0.95)'); gr.addColorStop(1, 'rgba(12,12,12,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(c, c, 8, 0, 6.29); g.fill();
});
const softTex = () => canvasTex(64, (g, S) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); });
// four-point muzzle star with a hot core
const flashTex = () => canvasTex(128, (g, S) => {
  const c = S / 2;
  g.globalCompositeOperation = 'lighter';
  let gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.18, 'rgba(255,190,90,0.9)'); gr.addColorStop(0.5, 'rgba(255,110,30,0.25)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.translate(c, c);
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3 + (Math.random() - 0.5) * 0.4);
    const len = c * (0.55 + Math.random() * 0.45);
    gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, 'rgba(255,230,170,0.95)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(len, 0); g.lineTo(0, 5); g.fill();
  }
});

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.items = []; this.live = [];
    // sparks are short velocity-stretched streaks (one draw call for all of them)
    this.MAXP = 500;
    this.pPos = new Float32Array(this.MAXP * 3); this.pVel = new Float32Array(this.MAXP * 3); this.pLife = new Float32Array(this.MAXP); this.pMax = new Float32Array(this.MAXP); this.pBase = new Float32Array(this.MAXP * 3);
    this.sPos = new Float32Array(this.MAXP * 6); this.sCol = new Float32Array(this.MAXP * 6);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sCol, 3));
    this.sparks = new THREE.LineSegments(this.sparkGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.sparks.frustumCulled = false;
    scene.add(this.sparks);
    this.pi = 0;
    // tracers: travelling streaks, also one draw call
    this.MAXT = 48;
    this.tA = new Float32Array(this.MAXT * 3); this.tB = new Float32Array(this.MAXT * 3); this.tT = new Float32Array(this.MAXT).fill(1e9); this.tLen = new Float32Array(this.MAXT);
    this.trPos = new Float32Array(this.MAXT * 6); this.trCol = new Float32Array(this.MAXT * 6); this.tc = new Float32Array(this.MAXT * 3);
    this.trGeo = new THREE.BufferGeometry();
    this.trGeo.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3));
    this.trGeo.setAttribute('color', new THREE.BufferAttribute(this.trCol, 3));
    this.tracers = new THREE.LineSegments(this.trGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.tracers.frustumCulled = false; scene.add(this.tracers); this.ti = 0;
    // bullet holes: instanced, one draw call
    this.MAXD = 140;
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), this.MAXD);
    this.decals.count = 0; this.decals.frustumCulled = false; this.di = 0; scene.add(this.decals);
    // dust puffs from impacts
    this.soft = softTex();
    this.puffs = [];
    for (let i = 0; i < 28; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0x8c8a86, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; scene.add(sp); this.puffs.push({ s: sp, t: 1, life: 1, v: new THREE.Vector3() }); }
    this.pf = 0;
    this.flashTex = flashTex();
    // one shared light for the local player's muzzle flash: lights the walls around you
    this.mlight = new THREE.PointLight(0xffa850, 0, 9, 2);
    scene.add(this.mlight); this.mT = 1;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._n = new THREE.Vector3(); this._z = new THREE.Vector3(0, 0, 1);
  }
  spark(p, n = 10, color = [1, 0.75, 0.35], speed = 5, life = 0.35) {
    this.sparks.visible = true;
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.MAXP;
      this.pPos.set(p, i * 3);
      this.pVel[i * 3] = (Math.random() - .5) * speed; this.pVel[i * 3 + 1] = (Math.random() * 0.9 - 0.15) * speed; this.pVel[i * 3 + 2] = (Math.random() - .5) * speed;
      this.pLife[i] = this.pMax[i] = life * (0.4 + Math.random() * 0.8);
      this.pBase.set(color, i * 3);
    }
  }
  // sparks thrown mostly along the surface normal
  sparkDir(p, n, count, color, speed) {
    this.sparks.visible = true;
    for (let k = 0; k < count; k++) {
      const i = this.pi = (this.pi + 1) % this.MAXP;
      this.pPos.set(p, i * 3);
      const s = speed * (0.4 + Math.random());
      this.pVel[i * 3] = (n[0] * 0.8 + (Math.random() - .5) * 1.3) * s; this.pVel[i * 3 + 1] = (n[1] * 0.8 + (Math.random() - .2) * 1.3) * s; this.pVel[i * 3 + 2] = (n[2] * 0.8 + (Math.random() - .5) * 1.3) * s;
      this.pLife[i] = this.pMax[i] = 0.12 + Math.random() * 0.22;
      this.pBase.set(color, i * 3);
    }
  }
  tracer(a, b, color = 0xffe2a0) {
    this.tracers.visible = true; const i = this.ti = (this.ti + 1) % this.MAXT;
    this.tA.set(a, i * 3); this.tB.set(b, i * 3); this.tT[i] = 0;
    this.tLen[i] = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const c = new THREE.Color(color); this.tc[i * 3] = c.r * 1.6; this.tc[i * 3 + 1] = c.g * 1.4; this.tc[i * 3 + 2] = c.b;
  }
  puff(p, n, size = 0.35, color = 0x8c8a86) {
    const it = this.puffs[this.pf = (this.pf + 1) % this.puffs.length];
    it.s.position.set(p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05);
    it.v.set(n[0] * 0.6 + (Math.random() - .5) * 0.3, n[1] * 0.6 + 0.25, n[2] * 0.6 + (Math.random() - .5) * 0.3);
    it.t = 0; it.life = 0.55 + Math.random() * 0.35; it.size = size; it.s.visible = true; it.s.material.color.set(color); it.s.material.rotation = Math.random() * 6;
  }
  impact(p, n) {
    this.sparkDir(p, n, 7, [1, 0.72, 0.32], 6);
    this.puff(p, n, 0.3 + Math.random() * 0.15);
    // decal oriented to the surface
    const i = this.di = (this.di + 1) % this.MAXD;
    this._n.set(n[0], n[1], n[2]).normalize();
    this._q.setFromUnitVectors(this._z, this._n);
    const rq = new THREE.Quaternion().setFromAxisAngle(this._z, Math.random() * 6.28); this._q.multiply(rq);
    const sc = 0.07 + Math.random() * 0.03;
    this._m.compose(this._v.set(p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004), this._q, new THREE.Vector3(sc, sc, sc));
    this.decals.setMatrixAt(i, this._m); this.dp ||= new Float32Array(this.MAXD * 3); this.dp.set(p, i * 3);
    this.decals.count = Math.max(this.decals.count, i + 1);
    this.decals.instanceMatrix.needsUpdate = true;
  }
  wipe(b) { if (!this.dp) return; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.decals.count; i++) { const o = i * 3, d = this.dp; if (d[o] > b[0] - 0.05 && d[o] < b[3] + 0.05 && d[o + 1] > b[1] && d[o + 1] < b[4] && d[o + 2] > b[2] - 0.05 && d[o + 2] < b[5] + 0.05) this.decals.setMatrixAt(i, z); } this.decals.instanceMatrix.needsUpdate = true; }      // holes in a wall that's gone
  blood(p) { this.spark(p, 12, [1, 0.92, 0.6], 5, 0.3); }      // a clean pop of light, no blood
  flash(obj3d) {
    let f = obj3d.userData.fl;
    if (!f) {
      this.flMats ||= [0, 1, 2].map(i => new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, rotation: i * 2.1 }));
      f = obj3d.userData.fl = new THREE.Sprite(this.flMats[0]); f.visible = false; obj3d.add(f);
    }
    f.material = this.flMats[(Math.random() * 3) | 0]; f.scale.setScalar(0.34 + Math.random() * 0.2); f.visible = true;
    if (!this.live.includes(f)) this.live.push(f); f.userData.t = 0.04;
  }
  // lightning strike: jagged streaks from a to b
  bolt(a, b) {
    for (let r = 0; r < 3; r++) { let p = [...a]; for (let i = 1; i <= 7; i++) { const k = i / 7, q = [a[0] + (b[0] - a[0]) * k + (i < 7 ? (Math.random() - .5) * 0.9 : 0), a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + (i < 7 ? (Math.random() - .5) * 0.9 : 0)]; this.tracer(p, q, 0x9fd8ff); this.tLen[this.ti] = Math.max(this.tLen[this.ti], 0.01); p = q; } }
    this.sphere(b, 1.6, 0x8fd0ff, 0.25, 0.5); this.spark(b, 26, [0.6, 0.85, 1], 9, 0.5);
  }
  muzzleLight(pos, strength = 1) { this.mlight.position.set(pos.x, pos.y, pos.z); this.mT = 0; this.mStr = strength; }
  sphere(p, r, color, life, opacity = 0.8) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.position.set(...p); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, dispose: true, fade: opacity, grow: r });
    return m;
  }
  smoke(p, r, life) {
    const grp = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x5b4a8a, transparent: true, opacity: 0.92, depthWrite: false, emissive: 0x2a1d55 });
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.55 + Math.random() * 0.25), 1), mat); m.position.set((Math.random() - .5) * r * 0.7, (Math.random() - .3) * r * 0.6, (Math.random() - .5) * r * 0.7); grp.add(m); }
    grp.position.set(...p); this.scene.add(grp);
    this.items.push({ obj: grp, t: 0, life, smoke: mat, dispose: true });
  }
  fire(p, r, life) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.15, 24), new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.55, depthWrite: false }));
    m.position.set(p[0], p[1] + 0.08, p[2]); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, fire: p, r, dispose: true });
  }
  wall(bx, life) {
    const sx = bx.max[0] - bx.min[0], sy = bx.max[1] - bx.min[1], sz = bx.max[2] - bx.min[2];
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), bx.gate ? new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0x36dcff, emissive: 0x0f6a85, transparent: true, opacity: 0.7, roughness: 0.2 }));
    m.position.set((bx.min[0] + bx.max[0]) / 2, (bx.min[1] + bx.max[1]) / 2, (bx.min[2] + bx.max[2]) / 2);
    this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, dispose: true, rise: sy });
  }
  pad(p, life) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.2, 18), new THREE.MeshBasicMaterial({ color: 0x5dffb0 }));
    m.position.set(p[0], p[1] + 0.1, p[2]); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life, dispose: true });
  }
  projectile(color = 0xffffff) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color }));
    this.scene.add(m); return m;
  }
  ring(p, color, r = 6) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 32), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.rotation.x = Math.PI / 2; m.position.set(...p); this.scene.add(m);
    this.items.push({ obj: m, t: 0, life: 0.5, dispose: true, ring: r });
  }
  update(dt, cam) {
    for (let i = this.live.length - 1; i >= 0; i--) { const f = this.live[i]; if ((f.userData.t -= dt) <= 0) { f.visible = false; this.live.splice(i, 1); } }
    const P = this.pPos, V = this.pVel, SP = this.sPos, SC = this.sCol;
    let alive = 0; if (this.sparks.visible) for (let i = 0; i < this.MAXP; i++) {
      const o = i * 6;
      if (this.pLife[i] <= 0) { if (SP[o + 1] !== -999) { SP[o + 1] = SP[o + 4] = -999; } continue; }
      alive++; this.pLife[i] -= dt;
      V[i * 3 + 1] -= 14 * dt; V[i * 3] *= 1 - dt * 1.5; V[i * 3 + 2] *= 1 - dt * 1.5;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const k = Math.max(0, this.pLife[i] / this.pMax[i]);
      // head is hot white-yellow, tail fades to the base colour
      SP[o] = P[i * 3]; SP[o + 1] = P[i * 3 + 1]; SP[o + 2] = P[i * 3 + 2];
      SP[o + 3] = P[i * 3] - V[i * 3] * 0.018; SP[o + 4] = P[i * 3 + 1] - V[i * 3 + 1] * 0.018; SP[o + 5] = P[i * 3 + 2] - V[i * 3 + 2] * 0.018;
      const hb = 1.4 * k + 0.2;
      SC[o] = this.pBase[i * 3] * 2.2 * hb; SC[o + 1] = this.pBase[i * 3 + 1] * 2.2 * hb; SC[o + 2] = this.pBase[i * 3 + 2] * 2 * hb;
      SC[o + 3] = this.pBase[i * 3] * 0.3 * k; SC[o + 4] = this.pBase[i * 3 + 1] * 0.2 * k; SC[o + 5] = this.pBase[i * 3 + 2] * 0.15 * k;
      if (this.pLife[i] <= 0) SP[o + 1] = SP[o + 4] = -999;
    }
    if (this.sparks.visible) { this.sparkGeo.attributes.position.needsUpdate = true; this.sparkGeo.attributes.color.needsUpdate = true; if (!alive) this.sparks.visible = false; }
    // tracers travel at ~420 m/s as a 4 m streak
    const TP = this.trPos, TC = this.trCol; let tn = 0;
    if (this.tracers.visible) for (let i = 0; i < this.MAXT; i++) {
      const o = i * 6;
      if (this.tT[i] > 1e8) { TP[o + 1] = TP[o + 4] = -999; continue; }
      tn++; this.tT[i] += dt;
      const L = this.tLen[i] || 1, head = Math.min(L, this.tT[i] * 420), tail = Math.max(0, head - 4.5);
      if (tail >= L - 0.01) { this.tT[i] = 1e9; TP[o + 1] = TP[o + 4] = -999; continue; }
      const a = i * 3, f1 = head / L, f0 = tail / L;
      for (let j = 0; j < 3; j++) { TP[o + j] = this.tA[a + j] + (this.tB[a + j] - this.tA[a + j]) * f1; TP[o + 3 + j] = this.tA[a + j] + (this.tB[a + j] - this.tA[a + j]) * f0; }
      TC[o] = this.tc[a]; TC[o + 1] = this.tc[a + 1]; TC[o + 2] = this.tc[a + 2];
      TC[o + 3] = this.tc[a] * 0.05; TC[o + 4] = this.tc[a + 1] * 0.04; TC[o + 5] = this.tc[a + 2] * 0.03;
    }
    if (this.tracers.visible) { this.trGeo.attributes.position.needsUpdate = true; this.trGeo.attributes.color.needsUpdate = true; if (!tn) this.tracers.visible = false; }
    for (const it of this.puffs) {
      if (!it.s.visible) continue;
      it.t += dt; const k = it.t / it.life;
      if (k >= 1) { it.s.visible = false; continue; }
      it.s.position.addScaledVector(it.v, dt); it.v.multiplyScalar(1 - dt * 2.5);
      it.s.scale.setScalar(it.size * (0.35 + k * 1.3));
      it.s.material.opacity = (k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9) * 0.55;
    }
    if (this.mT < 1) { this.mT += dt; this.mlight.intensity = this.mT < 0.05 ? 26 * (this.mStr || 1) * (1 - this.mT / 0.05) : 0; } else this.mlight.intensity = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = it.t / it.life;
      if (it.fade != null) { it.obj.material.opacity = it.fade * (1 - k); if (it.grow) it.obj.scale.setScalar(0.4 + k * 0.8); }
      if (it.smoke) { it.obj.rotation.y += dt * 0.1; it.smoke.opacity = k < 0.08 ? k / 0.08 * 0.92 : k > 0.85 ? (1 - k) / 0.15 * 0.92 : 0.92; it.obj.scale.setScalar(Math.min(1, it.t * 3)); }
      if (it.fire) { it.obj.material.opacity = 0.4 + Math.sin(it.t * 20) * 0.15; if (Math.random() < 0.6) this.spark([it.fire[0] + (Math.random() - .5) * it.r * 1.6, it.fire[1] + 0.2, it.fire[2] + (Math.random() - .5) * it.r * 1.6], 1, [1, 0.5, 0.1], 2); }
      if (it.rise) { it.obj.scale.y = Math.min(1, it.t * 4); }
      if (it.ring) { it.obj.scale.setScalar(1 + k * it.ring); it.obj.material.opacity = 1 - k; }
      if (it.t >= it.life) {
        (it.parent || this.scene).remove(it.obj);
        if (it.dispose) it.obj.traverse?.(o => { o.geometry?.dispose(); });
        this.items.splice(i, 1);
      }
    }
  }
}

// Brass casings thrown from the viewmodel's ejection port (lives in the viewmodel scene).
export class Casings {
  constructor(scene) {
    this.N = 14;
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), new THREE.MeshStandardMaterial({ color: 0xc8963a, metalness: 0.9, roughness: 0.3, emissive: 0x2a1a05 }), this.N);
    this.mesh.frustumCulled = false; this.mesh.count = this.N;
    this.items = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 9 }));
    this.i = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1);
    scene.add(this.mesh);
    this.flash = new THREE.PointLight(0xffb060, 0, 1.6, 2); scene.add(this.flash); this.ft = 1;
  }
  eject(port, right, up) {
    const it = this.items[this.i = (this.i + 1) % this.N];
    it.p.copy(port); it.t = 0;
    it.v.copy(right).multiplyScalar(1.1 + Math.random() * 0.5).addScaledVector(up, 0.9 + Math.random() * 0.5);
    it.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); it.w.set((Math.random() - .5) * 40, (Math.random() - .5) * 40, (Math.random() - .5) * 40);
  }
  muzzle(pos) { this.flash.position.copy(pos); this.ft = 0; }
  update(dt) {
    for (let k = 0; k < this.N; k++) {
      const it = this.items[k];
      if (it.t < 1.2) { it.t += dt; it.v.y -= 6 * dt; it.p.addScaledVector(it.v, dt); it.r.x += it.w.x * dt; it.r.y += it.w.y * dt; it.r.z += it.w.z * dt; }
      else it.p.y = -99;
      this._q.setFromEuler(it.r); this._m.compose(it.p, this._q, this._s); this.mesh.setMatrixAt(k, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.ft < 1) { this.ft += dt; this.flash.intensity = this.ft < 0.05 ? 3 * (1 - this.ft / 0.05) : 0; } else this.flash.intensity = 0;
  }
}
