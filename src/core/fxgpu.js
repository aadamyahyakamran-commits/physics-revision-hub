// Smoke, fire, sparks and spray. The CPU only writes a particle when it's born; the vertex shader works
// out where it is, how big and what colour from its age, so thousands of them cost nothing per frame.
import * as THREE from 'three';
export class Particles {
  constructor(scene, n = 10000) {
    this.n = n; this.i = 0; this.t = 0; this.from = -1; this.wrapped = false; this.last = 0;
    this.A = new Float32Array(n * 4); this.V = new Float32Array(n * 4); this.C = new Float32Array(n * 4); this.D = new Float32Array(n * 3);
    const g = this.g = new THREE.BufferGeometry(); const at = (k, a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; };
    this.b = [at('position', this.A, 4), at('aV', this.V, 4), at('aC', this.C, 4), at('aD', this.D, 3)];
    const tex = (() => { const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.random() * 24, R = 20 + Math.random() * 18, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r, q = x.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, 'rgba(255,255,255,0.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, S, S); } return new THREE.CanvasTexture(c); })();
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: tex }, T: { value: 0 }, sc: { value: 600 } },
      vertexShader: `attribute vec4 position4; attribute vec4 aV, aC; attribute vec3 aD; uniform float T, sc; varying vec4 vC; varying vec2 vR;
        void main(){ float age = T - PW, L = aV.w, k = age / L; vC = vec4(0.0); if (age < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); gl_PointSize = 0.0; return; }
          float kd = aD.z; float dr = kd < 1.5 ? 1.2 : kd < 2.5 ? 0.35 : 0.9, g = kd < 1.5 ? 2.0 : kd < 2.5 ? -14.0 : kd < 3.5 ? -11.0 : 0.0, e = (1.0 - exp(-dr * age)) / dr;
          vec3 p = PXYZ + aV.xyz * e; p.y += g * (age - e) / dr; float sz = max(0.05, aD.x + aD.y * age * (kd < 1.5 ? (1.0 - k * 0.45) : 1.0));
          if (kd > 1.5) { float f = kd < 2.5 ? 1.0 - k : (1.0 - k) * (1.0 - k); vC = vec4(kd < 2.5 ? aC.rgb * vec3(0.4 + 0.6 * f, f * f, f * f * f) : aC.rgb, aC.a * f); }
          else if (kd > 0.5) { float f = min(1.0, k * 2.5); vC = vec4(mix(aC.rgb * mix(vec3(1.0), vec3(1.0, 0.55, 0.2), f), vec3(0.16, 0.145, 0.14), smoothstep(0.35, 1.0, f)), aC.a * (1.0 - k) * (1.0 - k * 0.3)); }
          else vC = vec4(aC.rgb, aC.a * (1.0 - k) * min(1.0, k * 8.0 + 0.2));
          vec4 m = viewMatrix * vec4(p, 1.0); float a = fract(PW * 7.13 + aV.x) * 6.283 + age * 0.25; vR = vec2(cos(a), sin(a)); vC.a *= smoothstep(1.0, 7.0, -m.z);
          gl_PointSize = min(700.0, sz * sc / max(-m.z, 0.5)); gl_Position = projectionMatrix * m; }`.replace('attribute vec4 position4;', '').replace(/PXYZ/g, 'position.xyz').replace(/PW/g, 'aT'),
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; varying vec2 vR; void main(){ vec2 q = gl_PointCoord - 0.5; q = mat2(vR.x, -vR.y, vR.y, vR.x) * q; float r = dot(q, q); if (r > 0.25) discard; float a = min(1.0, texture2D(map, q + 0.5).a * 1.25) * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb * (0.86 + 0.28 * (0.5 - q.y)), a); }' });
    // birth time travels in its own attribute (three declares `position` as vec3)
    this.TT = new Float32Array(n).fill(-1e4); this.b.push(at('aT', this.TT, 1)); this.mat.vertexShader = 'attribute float aT;\n' + this.mat.vertexShader;
    this.A = new Float32Array(n * 3); this.b[0] = at('position', this.A, 3);
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
  }
  // kind: 0 smoke, 1 fire (bright, fades to smoke), 2 spark (falls, burns out), 3 water spray (falls, fades)
  emit(p, v, { size = 6, life = 2, grow = 4, r = 0.6, g = 0.6, b = 0.62, a = 0.6, fire = false, kind = null } = {}) {
    const i = this.i, k = i * 3, q = i * 4; if (this.from < 0) this.from = i; this.i = i + 1; if (this.i >= this.n) { this.i = 0; this.wrapped = true; } this.last = this.t + life;
    const A = this.A, V = this.V, C = this.C, D = this.D; A[k] = p.x; A[k + 1] = p.y; A[k + 2] = p.z; if (v) { V[q] = v.x; V[q + 1] = v.y; V[q + 2] = v.z; } else V[q] = V[q + 1] = V[q + 2] = 0; V[q + 3] = life;
    C[q] = r; C[q + 1] = g; C[q + 2] = b; C[q + 3] = a; D[k] = size; D[k + 1] = grow; D[k + 2] = kind ?? (fire ? 1 : 0); this.TT[i] = this.t;
  }
  update(dt) {
    this.t += dt; this.mat.uniforms.T.value = this.t;
    if (this.from >= 0) { // upload only what was written
      for (const b of this.b) { b.clearUpdateRanges(); const s = b.itemSize; if (this.wrapped) { b.addUpdateRange(this.from * s, (this.n - this.from) * s); if (this.i) b.addUpdateRange(0, this.i * s); } else b.addUpdateRange(this.from * s, (this.i - this.from) * s); b.needsUpdate = true; }
      this.from = -1; this.wrapped = false;
    }
  }
  // the big one: white-hot flash, rolling fireball, a shower of sparks and a fat smoke cloud
  blast(p, big = 1, v = null) {
    const d = new THREE.Vector3();
    for (let k = 0; k < 40 * big; k++) {
      d.randomDirection(); d.y = Math.abs(d.y) * 0.6; d.multiplyScalar(6 + Math.random() * 22 * big);
      this.emit(p, d, { size: (16 + Math.random() * 14) * big, life: 5 + Math.random() * 6, grow: 10 * big, r: 0.3, g: 0.29, b: 0.28, a: 0.6 });
    }
    for (let k = 0; k < 70 * big; k++) {
      d.randomDirection(); d.y = Math.abs(d.y) * 0.8 + 0.1; d.multiplyScalar(10 + Math.random() * 45 * big); if (v) d.addScaledVector(v, 0.25);
      this.emit(p, d, { size: (9 + Math.random() * 16) * big, life: 1 + Math.random() * 1.6, grow: 26 * big, r: 2.2, g: 1.15 + Math.random() * 0.3, b: 0.35, a: 0.95, fire: true });
    }
    for (let k = 0; k < 6; k++) this.emit(p, null, { size: 40 * big, life: 0.18, grow: 400 * big, r: 3, g: 2.6, b: 2.0, a: 1, fire: true });
    for (let k = 0; k < 90 * big; k++) {
      d.randomDirection(); d.y = Math.abs(d.y) + 0.2; d.multiplyScalar(40 + Math.random() * 110); if (v) d.addScaledVector(v, 0.3);
      this.emit(p, d, { size: 0.9 + Math.random() * 1.2, life: 1.2 + Math.random() * 2.2, grow: -0.3, r: 3, g: 1.8, b: 0.7, a: 1, kind: 2 });
    }
  }
  sparks(p, n = 20, speed = 40, v = null) {
    const d = new THREE.Vector3();
    for (let k = 0; k < n; k++) { d.randomDirection(); d.y = Math.abs(d.y); d.multiplyScalar(speed * (0.3 + Math.random())); if (v) d.add(v);
      this.emit(p, d, { size: 0.7 + Math.random(), life: 0.6 + Math.random() * 1.2, grow: -0.2, r: 3, g: 1.7, b: 0.6, a: 1, kind: 2 }); }
  }
  explosion(p, big = 1, v = null) {
    // smoke goes in first: points draw in buffer order, so the fire emitted after it sits on top
    for (let k = 0; k < 20 * big; k++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(8 + Math.random() * 18 * big);
      if (v) d.addScaledVector(v, 0.3);
      this.emit(p, d, { size: (14 + Math.random() * 10) * big, life: 3 + Math.random() * 3, grow: 14 * big, r: 0.34, g: 0.33, b: 0.32, a: 0.55 });
    }
    for (let k = 0; k < 30 * big; k++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 40 * big);
      if (v) d.addScaledVector(v, 0.4);
      this.emit(p, d, { size: (10 + Math.random() * 12) * big, life: 0.9 + Math.random() * 0.8, grow: 30 * big, r: 2.2, g: 1.2, b: 0.45, a: 0.95, fire: true });
    }
    this.sparks(p, 30 * big, 60, v ? v.clone().multiplyScalar(0.4) : null);
  }

}
