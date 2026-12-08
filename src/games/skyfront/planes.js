// Aircraft visuals: the Blender jets, team markings, moving control surfaces, afterburner flames,
// wingtip vapour, nav lights and damage smoke.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let gltf = null;
export async function loadJets() {
  gltf = await new GLTFLoader().loadAsync(new URL('../models/jets.glb', location.href).href);
  return gltf;
}

const flameMat = (() => {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uPow: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uPow; uniform float uT; varying vec2 vUv; varying float vY;
      void main(){ float l = vUv.y; float core = smoothstep(0.0, 0.5, 1.0 - l);
        float diamonds = 0.6 + 0.4 * sin(l * 38.0 - uT * 40.0);
        vec3 c = mix(vec3(1.0, 0.55, 0.2), vec3(0.55, 0.65, 1.0), core * 0.7) * (1.6 + diamonds * uPow);
        float a = (1.0 - l) * (0.25 + uPow * 0.75) * (0.6 + 0.4 * diamonds);
        gl_FragColor = vec4(c * a, a); }`,
  });
  return m;
})();

export function makePlane(acId, team, { local = false } = {}) {
  const src = gltf.scene.getObjectByName(acId);
  const root = new THREE.Group();
  const model = src.clone(true);
  model.position.set(0, 0, 0);
  root.add(model);
  const teamCol = new THREE.Color(team === 'a' ? 0x2f8bff : 0xff3b4b);
  const surfaces = [], missiles = [], bays = [];
  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = local; o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      o.material = mats.map(m => {
        if (m.name === 'Team') { const c = m.clone(); c.color.copy(teamCol); c.emissive = teamCol.clone().multiplyScalar(0.35); return c; }
        if (m.name === 'Burner') { const c = m.clone(); c.emissiveIntensity = 1.2; c.toneMapped = false; return c; }
        if (m.name === 'Glass') { const c = m.clone(); c.transparent = true; c.opacity = 0.85; return c; }
        return m;
      });
      if (o.material.length === 1) o.material = o.material[0];
    }
    const n = o.name;
    const kind = /_ail_[LR]$/.test(n) ? 'ail' : /_elev_[LR]$/.test(n) ? 'elev' : /_rud[LR]?$/.test(n) ? 'rud' : /_bay_/.test(n) ? 'bay' : null;
    if (kind) {
      const s = { o, kind, side: /R$|_R|Ro$|Ri$/.test(n) ? 1 : -1, rest: o.quaternion.clone() };
      if (kind === 'bay') { s.side = /o$/.test(n) ? 1 : -1; s.side *= /_bay_R/.test(n) ? 1 : -1; bays.push(s); } else surfaces.push(s);
    }
    if (/_msl_\d$/.test(n)) missiles.push(o);
  });
  missiles.sort((a, b) => a.name.localeCompare(b.name));

  // afterburner flames at each nozzle
  const flames = [];
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh || !/_nozzle[LR]?$/.test(o.name)) return;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const r = (bb.max.x - bb.min.x) / 2 * 0.85;
    const geo = new THREE.ConeGeometry(r, 1, 18, 1, true); geo.translate(0, -0.5, 0); geo.rotateX(-Math.PI / 2); // tip points +Z (backwards)
    const fm = flameMat.clone();
    const f = new THREE.Mesh(geo, fm); f.position.set((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, bb.max.z + 0.15);
    f.frustumCulled = false; f.userData.k = flames.length * 1.7; root.add(f); flames.push(f);
  });
  // bounding box for wingtips + size
  const box = new THREE.Box3().setFromObject(model);
  const span = box.max.x - box.min.x;
  const tips = [new THREE.Vector3(box.min.x + 0.3, (box.min.y + box.max.y) / 2 - 0.2, 0), new THREE.Vector3(box.max.x - 0.3, (box.min.y + box.max.y) / 2 - 0.2, 0)];
  // find the actual wingtip z from the vertices of the wing meshes
  model.traverse(o => { if (o.isMesh && /_wing_[LR]$/.test(o.name)) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); const t = o.name.endsWith('_L') ? tips[0] : tips[1]; t.z = b.max.z - (b.max.z - b.min.z) * 0.15; } });
  // nav lights
  const navGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const nl = (c, p) => { const m = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.copy(p); root.add(m); return m; };
  nl(new THREE.Color(3, 0.1, 0.1), tips[0]); nl(new THREE.Color(0.1, 3, 0.2), tips[1]);
  return { root, model, surfaces, missiles, bays, flames, tips, span, box, teamCol, bayOpen: 0 };
}

const qa = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
export function animatePlane(p, { pitch = 0, roll = 0, yaw = 0, throttle = 0.8, bay = 0, t = 0, dt = 0.016 }) {
  for (const s of p.surfaces) {
    let a = 0;
    if (s.kind === 'ail') a = roll * 0.35 * s.side;             // right aileron up when rolling right
    else if (s.kind === 'elev') a = -pitch * 0.32 + roll * 0.12 * s.side;
    else if (s.kind === 'rud') a = yaw * 0.35;
    s.cur = (s.cur || 0) + (a - (s.cur || 0)) * Math.min(1, dt * 14);
    s.o.quaternion.copy(s.rest).multiply(qa.setFromAxisAngle(X, s.cur));
  }
  p.bayOpen += (bay - p.bayOpen) * Math.min(1, dt * 3);
  for (const s of p.bays) s.o.quaternion.copy(s.rest).multiply(qa.setFromAxisAngle(X, -p.bayOpen * 1.4));
  const ab = Math.max(0, (throttle - 1) / 0.1);
  for (const f of p.flames) {
    const len = 0.6 + throttle * 1.6 + ab * 5.5 + Math.sin(t * 60 + f.userData.k) * 0.25 * ab;
    f.scale.set(1, 1, len); f.material.uniforms.uPow.value = ab; f.material.uniforms.uT.value = t;
    f.visible = throttle > 0.05;
  }
}

// ---------------------------------------------------------------- shared particle system
// One big Points cloud for smoke, fire, vapour and explosions, so 16 jets fighting stays cheap.
export class Particles {
  constructor(scene, n = 6000) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n); this.kind = new Uint8Array(n); this.base = new Float32Array(n * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: tex }, uScale: { value: 600 } }]),
      vertexShader: `attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uScale;
        #include <common>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        void main(){ vC = aCol; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(900.0, aSize * uScale / -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vC;
        #include <common>
        #include <fog_pars_fragment>
        #include <logdepthbuf_pars_fragment>
        void main(){
          #include <logdepthbuf_fragment>
          float a = texture2D(map, gl_PointCoord).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb, a);
          #include <fog_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6;
    scene.add(this.points);
  }
  // kind: 0 smoke, 1 fire (bright, fades to smoke)
  emit(p, v, { size = 6, life = 2, grow = 4, r = 0.6, g = 0.6, b = 0.62, a = 0.6, fire = false } = {}) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v ? v.x : 0, v ? v.y : 0, v ? v.z : 0], i * 3);
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.grow[i] = grow; this.kind[i] = fire ? 1 : 0;
    this.base.set([r, g, b, a], i * 4);
  }
  update(dt) {
    const { n, pos, vel, life, max, size, grow, col, base, kind } = this;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      const k = i * 3, t = 1 - life[i] / max[i];
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      const drag = 1 - Math.min(1, dt * 1.2); vel[k] *= drag; vel[k + 1] = vel[k + 1] * drag + dt * 2.0; vel[k + 2] *= drag;
      size[i] += grow[i] * dt;
      const c = i * 4;
      if (kind[i] === 1) {
        // fire: white-yellow -> orange -> dark smoke
        const f = Math.min(1, t * 2.5);
        col[c] = base[c] * (1 - f) + 0.18 * f; col[c + 1] = base[c + 1] * (1 - f) + 0.16 * f; col[c + 2] = base[c + 2] * (1 - f) + 0.15 * f;
        col[c + 3] = base[c + 3] * (1 - t) * (1 - t * 0.3);
      } else { col[c] = base[c]; col[c + 1] = base[c + 1]; col[c + 2] = base[c + 2]; col[c + 3] = base[c + 3] * (1 - t) * Math.min(1, t * 8 + 0.2); }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true;
  }
  explosion(p, big = 1, v = null) {
    for (let k = 0; k < 26 * big; k++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 40 * big);
      if (v) d.addScaledVector(v, 0.4);
      this.emit(p, d, { size: (10 + Math.random() * 12) * big, life: 0.9 + Math.random() * 0.8, grow: 30 * big, r: 1.8, g: 1.1, b: 0.45, a: 0.95, fire: true });
    }
    for (let k = 0; k < 20 * big; k++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(8 + Math.random() * 18 * big);
      if (v) d.addScaledVector(v, 0.3);
      this.emit(p, d, { size: (14 + Math.random() * 10) * big, life: 3 + Math.random() * 3, grow: 14 * big, r: 0.22, g: 0.21, b: 0.2, a: 0.7 });
    }
  }
}
