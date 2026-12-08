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
  hit() { tone(1500, 0.06, { type: 'square', vol: 0.06 }); },
  head() { tone(2300, 0.08, { type: 'square', vol: 0.08 }); tone(3100, 0.1, { type: 'triangle', vol: 0.06, at: 0.03 }); },
  kill() { tone(880, 0.12, { type: 'triangle', vol: 0.15 }); tone(1320, 0.2, { type: 'triangle', vol: 0.15, at: 0.08 }); },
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
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.sparkGeo = new THREE.BufferGeometry();
    this.MAXP = 600;
    this.pPos = new Float32Array(this.MAXP * 3); this.pVel = new Float32Array(this.MAXP * 3); this.pLife = new Float32Array(this.MAXP); this.pCol = new Float32Array(this.MAXP * 3);
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.sparks = new THREE.Points(this.sparkGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    scene.add(this.sparks);
    this.pi = 0;
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.9 });
    this.decalGeo = new THREE.CircleGeometry(0.07, 8);
    this.decalMat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.decals = [];
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const g = fc.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, '#ffd36b'); gr.addColorStop(1, '#ff7a0000'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.flashTex = new THREE.CanvasTexture(fc);
  }
  spark(p, n = 10, color = [1, 0.85, 0.4], speed = 5) {
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.MAXP;
      this.pPos.set(p, i * 3);
      this.pVel[i * 3] = (Math.random() - .5) * speed; this.pVel[i * 3 + 1] = Math.random() * speed * 0.8; this.pVel[i * 3 + 2] = (Math.random() - .5) * speed;
      this.pLife[i] = 0.3 + Math.random() * 0.4;
      this.pCol.set(color, i * 3);
    }
  }
  tracer(a, b, color = 0xfff2b0) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
    const l = new THREE.Line(g, color === 0xfff2b0 ? this.tracerMat : new THREE.LineBasicMaterial({ color, transparent: true }));
    this.scene.add(l);
    this.items.push({ obj: l, t: 0, life: 0.06, dispose: true });
  }
  impact(p, n) {
    this.spark(p, 8);
    const d = new THREE.Mesh(this.decalGeo, this.decalMat);
    d.position.set(p[0] + n[0] * 0.01, p[1] + n[1] * 0.01, p[2] + n[2] * 0.01);
    d.lookAt(d.position.x + n[0], d.position.y + n[1], d.position.z + n[2]);
    this.scene.add(d); this.decals.push(d);
    if (this.decals.length > 80) this.scene.remove(this.decals.shift());
  }
  blood(p) { this.spark(p, 12, [1, 0.25, 0.3], 4); }
  flash(obj3d) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(0.45 + Math.random() * 0.2); s.material.rotation = Math.random() * 6;
    obj3d.add(s);
    this.items.push({ obj: s, t: 0, life: 0.045, parent: obj3d });
  }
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
  update(dt) {
    for (let i = 0; i < this.MAXP; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= 12 * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      if (this.pLife[i] <= 0) this.pPos[i * 3 + 1] = -999;
    }
    this.sparkGeo.attributes.position.needsUpdate = true; this.sparkGeo.attributes.color.needsUpdate = true;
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
