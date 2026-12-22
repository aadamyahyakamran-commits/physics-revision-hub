// What cars leave behind: tail-light ribbons, tyre smoke, wet-road spray, sparks and nitro flame, for the
// player and every rival through one shared GPU particle system and one shared set of light halos.
import * as THREE from 'three';
import { Particles } from '../../core/fxgpu.js';
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _v = new THREE.Vector3();
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.15, 'rgba(255,255,255,.5)'); q.addColorStop(0.5, 'rgba(255,255,255,.09)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const flameG = new THREE.ConeGeometry(0.16, 1, 10, 1, true); flameG.translate(0, 0.5, 0); flameG.rotateX(-Math.PI / 2);
const flameM = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying float l; void main(){ l = -position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float t; varying float l; void main(){ float d = 0.7 + 0.3 * sin(l * 26.0 - t * 60.0); vec3 c = mix(vec3(0.7, 0.9, 1.0), vec3(0.15, 0.35, 1.0), l) * d * 4.0 * (1.0 - l); gl_FragColor = vec4(c, 1.0); }' });

export class CarFX {
  constructor(scene, low, wet) {
    this.scene = scene; this.low = low; this.wet = wet; this.P = new Particles(scene, low ? 1800 : 5000); this.cars = []; this.root = new THREE.Group(); scene.add(this.root);
    const n = 32, g = this.hg = new THREE.BufferGeometry(); this.hp = new Float32Array(n * 3); this.hc = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.hp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.hc, 3));
    this.halos = new THREE.Points(g, new THREE.PointsMaterial({ map: halo, size: 1.9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.halos.frustumCulled = false; this.halos.renderOrder = 6; this.halos.layers.enable(1); this.root.add(this.halos);
  }
  // c: { model, pos, fwd, up, vel(), speed, slide 0-1, nitro, brake, main }
  add(c) {
    const TN = this.low ? 10 : 16, pos = new Float32Array(TN * 12), col = new Float32Array(TN * 12), idx = [], flames = []; for (let r = 0; r < 2; r++) for (let i = 0; i < TN - 1; i++) { const a = (r * TN + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    c.TN = TN; c.trail = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); c.trail.frustumCulled = false; c.fresh = true; this.root.add(c.trail);
    const m = flameM(); for (const x of [-0.22, 0.22]) { const f = new THREE.Mesh(flameG, m); f.position.set(x, 0.435, -2.28); f.visible = false; f.frustumCulled = false; c.model.add(f); flames.push(f); } c.flames = flames; this.cars.push(c); return c;
  }
  clear() { for (const c of this.cars) { this.root.remove(c.trail); c.trail.geometry.dispose(); c.trail.material.dispose(); for (const f of c.flames) c.model.remove(f); } this.cars.length = 0; }
  update(dt, t, camera, sc) {
    let h = 0; const HP = this.hp, HC = this.hc;
    for (const c of this.cars) {
      const M = c.model.matrixWorld; c.model.updateMatrixWorld(); const far = camera.position.distanceToSquared(c.model.position) > 120 * 120, sp = c.speed, k = Math.min(1, Math.max(0, (sp - 18) / 50)) * (c.brake ? 1.5 : 1), TN = c.TN, A = c.trail.geometry.attributes, p = A.position.array, q = A.color.array; c.trail.visible = c.model.visible && k > 0.02;
      if (c.trail.visible) for (let r = 0; r < 2; r++) {
        const o = r * TN * 6; _a.set(r ? 0.74 : -0.74, 0.66, -2.25).applyMatrix4(M); if (c.fresh) for (let i = 0; i < TN; i++) for (let z = 0; z < 6; z += 3) p.set([_a.x, _a.y, _a.z], o + i * 6 + z);
        p.copyWithin(o + 6, o, o + (TN - 1) * 6); const w = 0.05; p[o] = _a.x + c.up.x * w; p[o + 1] = _a.y + c.up.y * w; p[o + 2] = _a.z + c.up.z * w; p[o + 3] = _a.x - c.up.x * w; p[o + 4] = _a.y - c.up.y * w; p[o + 5] = _a.z - c.up.z * w;
        for (let i = 0; i < TN; i++) { const f = (1 - i / (TN - 1)) ** 2 * k * 1.7; for (let z = 0; z < 6; z += 3) { q[o + i * 6 + z] = f; q[o + i * 6 + z + 1] = f * 0.05; q[o + i * 6 + z + 2] = f * 0.09; } }
      } c.fresh = !c.trail.visible; A.position.needsUpdate = A.color.needsUpdate = true;
      if (c.model.visible) for (const [x, y, z, r, g, b] of [[-0.72, 0.66, -2.3, 1, 0.05, 0.06], [0.72, 0.66, -2.3, 1, 0.05, 0.06], [-0.66, 0.51, 2.16, 0.9, 0.95, 1], [0.66, 0.51, 2.16, 0.9, 0.95, 1]]) { if (h >= 32) break; _a.set(x, y, z).applyMatrix4(M); const f = z < 0 ? (c.brake ? 0.9 : 0.32) : 0.8; HP[h * 3] = _a.x; HP[h * 3 + 1] = _a.y; HP[h * 3 + 2] = _a.z; HC[h * 3] = r * f; HC[h * 3 + 1] = g * f; HC[h * 3 + 2] = b * f; h++; }
      const nit = c.nitro && c.model.visible; for (const f of c.flames) { f.visible = !!nit; if (nit) { f.scale.set(1, 1, 1.3 + Math.random() * 0.7); f.material.uniforms.t.value = t; } }
      if (far || !c.model.visible) continue; c.vel(_v);
      const slide = c.slide || 0; if (slide > 0.05) { c.sm = (c.sm || 0) + dt * (this.low ? 34 : 90) * Math.min(1, slide + 0.25); while (c.sm > 1) { c.sm--; _a.set(Math.random() < 0.5 ? -0.95 : 0.95, 0.18, -1.45).applyMatrix4(M).addScaledVector(_v, -dt * Math.random()); this.P.emit(_a, _b.copy(_v).multiplyScalar(0.25).add({ x: (Math.random() - 0.5) * 2, y: 1.2, z: (Math.random() - 0.5) * 2 }), { size: 0.9 + Math.random() * 0.6, life: 0.9 + Math.random() * 0.6, grow: 4.2, r: 0.42, g: 0.42, b: 0.47, a: 0.20 + slide * 0.18 }); } }
      if (this.wet > 0.8 && sp > 25 && c.ground !== false) { c.sp = (c.sp || 0) + dt * (this.low ? 26 : 70) * Math.min(1, sp / 80); while (c.sp > 1) { c.sp--; _a.set(Math.random() < 0.5 ? -0.9 : 0.9, 0.15, -1.9).applyMatrix4(M).addScaledVector(_v, -dt * Math.random()); this.P.emit(_a, _b.copy(_v).multiplyScalar(0.55).add({ x: (Math.random() - 0.5) * 3, y: 2.5 + Math.random() * 2.5, z: (Math.random() - 0.5) * 3 }), { size: 0.4, life: 0.5, grow: 5, r: 0.55, g: 0.56, b: 0.64, a: 0.14 }); } }
    }
    this.hg.setDrawRange(0, h); this.hg.attributes.position.needsUpdate = this.hg.attributes.color.needsUpdate = true; this.P.mat.uniforms.sc.value = sc; this.P.update(dt);
  }
  sparks(p, v, n = 14) { for (let i = 0; i < n; i++) this.P.emit(p, _b.copy(v).multiplyScalar(0.5 + Math.random() * 0.4).add({ x: (Math.random() - 0.5) * 12, y: Math.random() * 7, z: (Math.random() - 0.5) * 12 }), { size: 0.09 + Math.random() * 0.08, life: 0.25 + Math.random() * 0.4, grow: 0, r: 5, g: 2.6, b: 0.9, a: 1, kind: 2 }); }
  dispose() { this.clear(); this.scene.remove(this.root, this.P.points); this.P.g.dispose(); this.P.mat.dispose(); }
}
