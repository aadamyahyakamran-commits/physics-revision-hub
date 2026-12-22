import * as THREE from 'three';

// ---------- synth sounds
let ac = null, master = null;
export function audioCtx() {
  if (!ac) { try { ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function noiseBuf(dur) {
  const a = audioCtx(); const b = a.createBuffer(1, Math.max(1, a.sampleRate * dur), a.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
let nb = null;
function burst({ dur = 0.15, freq = 1800, q = 0.7, vol = 0.4, type = 'lowpass', at = 0, pan = 0 }) {
  const a = audioCtx(); if (!a) return;
  nb ||= noiseBuf(1.2);
  const s = a.createBufferSource(); s.buffer = nb;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); const t = a.currentTime + at;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  const p = a.createStereoPanner ? a.createStereoPanner() : null;
  if (p) { p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(master); } else s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 1, at = 0 } = {}) {
  const a = audioCtx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(); const t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
export const snd = {
  shot(w, vol = 1, pan = 0) {
    if (w === 'sniper') { burst({ dur: 0.45, freq: 900, vol: 0.9 * vol, pan }); tone(70, 0.35, { vol: 0.5 * vol, slide: 0.5 }); }
    else if (w === 'pistol') { burst({ dur: 0.12, freq: 2600, vol: 0.5 * vol, pan }); tone(160, 0.08, { vol: 0.2 * vol, slide: 0.5 }); }
    else if (w === 'revolver') { burst({ dur: 0.28, freq: 1400, vol: 0.75 * vol, pan }); tone(90, 0.22, { vol: 0.4 * vol, slide: 0.45 }); }
    else if (w === 'hornet') { burst({ dur: 0.06, freq: 3600, vol: 0.32 * vol, pan }); }
    else if (w === 'smg') { burst({ dur: 0.08, freq: 3000, vol: 0.35 * vol, pan }); }
    else if (w === 'shotgun') { burst({ dur: 0.38, freq: 800, vol: 0.95 * vol, pan }); tone(60, 0.3, { vol: 0.55 * vol, slide: 0.5 }); tone(700, 0.05, { type: 'square', vol: 0.05 * vol, at: 0.32 }); tone(500, 0.05, { type: 'square', vol: 0.05 * vol, at: 0.42 }); }
    else if (w === 'lmg') { burst({ dur: 0.16, freq: 1300, vol: 0.6 * vol, pan }); tone(85, 0.12, { vol: 0.32 * vol, slide: 0.5 }); }
    else if (w === 'dmr') { burst({ dur: 0.26, freq: 1150, vol: 0.75 * vol, pan }); tone(80, 0.2, { vol: 0.42 * vol, slide: 0.5 }); }
    else if (w === 'burst') { burst({ dur: 0.1, freq: 2100, vol: 0.5 * vol, pan }); tone(130, 0.08, { vol: 0.24 * vol, slide: 0.5 }); }
    else { burst({ dur: 0.14, freq: 1700, vol: 0.55 * vol, pan }); tone(110, 0.1, { vol: 0.28 * vol, slide: 0.5 }); }
  },
  swing(w, vol = 1) {
    if (w === 'hammer') { burst({ dur: 0.35, freq: 420, type: 'bandpass', vol: 0.22 * vol }); tone(140, 0.3, { type: 'sawtooth', vol: 0.05 * vol, slide: 0.5 }); }
    else if (w === 'katana') { burst({ dur: 0.22, freq: 3800, type: 'bandpass', vol: 0.2 * vol }); tone(2400, 0.18, { type: 'sine', vol: 0.035 * vol, slide: 1.4 }); }
    else burst({ dur: 0.14, freq: 2600, type: 'bandpass', vol: 0.16 * vol });
  },
  slice(w) {
    if (w === 'hammer') { burst({ dur: 0.25, freq: 260, vol: 0.6 }); tone(70, 0.25, { vol: 0.45, slide: 0.5 }); }
    else { burst({ dur: 0.1, freq: 1800, vol: 0.35 }); tone(420, 0.09, { type: 'square', vol: 0.05, slide: 0.6 }); }
  },
  // hit/head/kill confirms: a short thump under the tick so hits feel solid, a bright ding for headshots
  hit() { tone(1500, 0.06, { type: 'square', vol: 0.06 }); burst({ dur: 0.07, freq: 380, vol: 0.28 }); },
  head() { tone(2300, 0.08, { type: 'square', vol: 0.08 }); tone(3100, 0.14, { type: 'triangle', vol: 0.09, at: 0.03 }); tone(4650, 0.22, { type: 'sine', vol: 0.05, at: 0.03 }); burst({ dur: 0.08, freq: 520, vol: 0.3 }); },
  kill() { tone(880, 0.12, { type: 'triangle', vol: 0.15 }); tone(1320, 0.2, { type: 'triangle', vol: 0.15, at: 0.08 }); tone(55, 0.3, { vol: 0.35, slide: 0.6 }); burst({ dur: 0.18, freq: 300, vol: 0.3 }); },
  hurt() { tone(220, 0.15, { type: 'sawtooth', vol: 0.08, slide: 0.6 }); },
  step(vol = 0.08) { burst({ dur: 0.05, freq: 500, vol }); },
  jump() { burst({ dur: 0.08, freq: 900, vol: 0.08 }); },
  land() { burst({ dur: 0.1, freq: 300, vol: 0.18 }); },
  slide() { burst({ dur: 0.5, freq: 1200, type: 'bandpass', vol: 0.12 }); },
  reload() { tone(400, 0.05, { type: 'square', vol: 0.05 }); tone(300, 0.05, { type: 'square', vol: 0.05, at: 0.35 }); tone(500, 0.06, { type: 'square', vol: 0.06, at: 0.9 }); },
  ability() { tone(500, 0.25, { type: 'sawtooth', vol: 0.08, slide: 2 }); burst({ dur: 0.3, freq: 3000, type: 'highpass', vol: 0.1 }); },
  boom() { burst({ dur: 0.6, freq: 500, vol: 0.9 }); tone(55, 0.5, { vol: 0.5, slide: 0.5 }); },
  pad() { tone(300, 0.3, { type: 'triangle', vol: 0.12, slide: 3 }); },
  empty() { tone(900, 0.03, { type: 'square', vol: 0.05 }); },
  crate() { tone(330, 0.1, { type: 'square', vol: 0.03 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.15, at: i * 0.12 })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.14, at: i * 0.16 })); },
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
    this.items = [];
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
    const i = this.ti = (this.ti + 1) % this.MAXT;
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
    this.decals.setMatrixAt(i, this._m);
    this.decals.count = Math.max(this.decals.count, i + 1);
    this.decals.instanceMatrix.needsUpdate = true;
  }
  blood(p) { this.spark(p, 10, [0.9, 0.12, 0.12], 3.5, 0.4); this.puff(p, [0, 0.3, 0], 0.4, 0x7a1414); }
  flash(obj3d, light = false) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    s.scale.setScalar(0.32 + Math.random() * 0.16); s.material.rotation = Math.random() * 6;
    obj3d.add(s);
    this.items.push({ obj: s, t: 0, life: 0.04, parent: obj3d });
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
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshStandardMaterial({ color: 0x36dcff, emissive: 0x0f6a85, transparent: true, opacity: 0.7, roughness: 0.2 }));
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
    const P = this.pPos, V = this.pVel, SP = this.sPos, SC = this.sCol;
    for (let i = 0; i < this.MAXP; i++) {
      const o = i * 6;
      if (this.pLife[i] <= 0) { if (SP[o + 1] !== -999) { SP[o + 1] = SP[o + 4] = -999; } continue; }
      this.pLife[i] -= dt;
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
    this.sparkGeo.attributes.position.needsUpdate = true; this.sparkGeo.attributes.color.needsUpdate = true;
    // tracers travel at ~420 m/s as a 4 m streak
    const TP = this.trPos, TC = this.trCol;
    for (let i = 0; i < this.MAXT; i++) {
      const o = i * 6;
      if (this.tT[i] > 1e8) { TP[o + 1] = TP[o + 4] = -999; continue; }
      this.tT[i] += dt;
      const L = this.tLen[i] || 1, head = Math.min(L, this.tT[i] * 420), tail = Math.max(0, head - 4.5);
      if (tail >= L - 0.01) { this.tT[i] = 1e9; TP[o + 1] = TP[o + 4] = -999; continue; }
      const a = i * 3, f1 = head / L, f0 = tail / L;
      for (let j = 0; j < 3; j++) { TP[o + j] = this.tA[a + j] + (this.tB[a + j] - this.tA[a + j]) * f1; TP[o + 3 + j] = this.tA[a + j] + (this.tB[a + j] - this.tA[a + j]) * f0; }
      TC[o] = this.tc[a]; TC[o + 1] = this.tc[a + 1]; TC[o + 2] = this.tc[a + 2];
      TC[o + 3] = this.tc[a] * 0.05; TC[o + 4] = this.tc[a + 1] * 0.04; TC[o + 5] = this.tc[a + 2] * 0.03;
    }
    this.trGeo.attributes.position.needsUpdate = true; this.trGeo.attributes.color.needsUpdate = true;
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
