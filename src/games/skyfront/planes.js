// Aircraft visuals: the Blender jets, team markings, moving control surfaces, afterburner flames,
// wingtip vapour, nav lights and damage smoke.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let gltf = null;
export async function loadJets() {
  gltf = await new GLTFLoader().loadAsync(new URL('../models/jets.glb', location.href).href);
  // bake every vertex's position in its jet's own space into an attribute, so the paint shader's panel
  // lines and camo run continuously across body, wings and tail (parts have their own transforms)
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const root of gltf.scene.children) {
    root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    root.traverse(o => {
      if (!o.isMesh || o.geometry.attributes.aJet) return;
      m.multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position, a = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
      o.geometry.setAttribute('aJet', new THREE.BufferAttribute(a, 3));
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mt of mats) { const id = /^Paint2?_(\w+)$/.exec(mt.name); if (id) paintShader(mt, id[1], mt.name.startsWith('Paint2')); }
    });
  }
  return gltf;
}

// Paint: panel lines + rivets that fade out with distance, per-jet camouflage, exhaust grime and
// roughness variation, all procedural in jet space (no textures to download).
const CAMO = {
  f16: { b: [0.2, 0.22, 0.25], amt: 1, sc: 0.16, sharp: 0 },              // two-tone grey
  mig29: { b: [0.27, 0.33, 0.27], amt: 1, sc: 0.13, sharp: 0 },            // grey-green blotches
  su27: { b: [0.16, 0.26, 0.42], c: [0.72, 0.78, 0.84], amt: 1, sc: 0.16, sharp: 1 }, // blue splinter
  m2000: { b: [0.3, 0.31, 0.32], amt: 1, sc: 0.12, sharp: 0 },             // grey
  b2: { b: [0.1, 0.105, 0.115], amt: 0.35, sc: 0.05, sharp: 0, cell: [3.2, 2.2] }, // near-black, big quiet panels
};
const NOISE = `
float pHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float h1(float n){ return fract(sin(n * 91.345) * 43758.5453); }
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
// id of the nearest jittered cell point: flat-edged polygons, i.e. a splinter scheme
float splinter(vec2 p){ vec2 i = floor(p), f = fract(p); float best = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); float d = dot(g + o - f, g + o - f); if (d < best) { best = d; id = h2(i + g + 17.0).x; } }
  return id; }
// distance-faded panel seams + rivet rows on one projection plane
vec2 pPanel(vec2 uv, vec2 cell){
  // irregular panels: every row gets its own height offset and panel width, and some seams are skipped
  float row = floor(uv.y / cell.y);
  float w = cell.x * (0.6 + h1(row) * 1.1);
  vec2 g = vec2(uv.x / w + h1(row + 3.7), uv.y / cell.y);
  vec2 f = fract(g), d = min(f, 1.0 - f) * vec2(w, cell.y);
  float keepV = step(0.35, h1(floor(g.x) * 7.13 + row * 1.7));    // ~1/3 of the vertical seams aren't there
  vec2 fw = fwidth(uv); float px = max(fw.x, fw.y);
  float fade = 1.0 - smoothstep(0.03, 0.1, px);
  float lineH = 1.0 - smoothstep(0.008, 0.008 + px, d.y), lineV = (1.0 - smoothstep(0.008, 0.008 + px, d.x)) * keepV;
  float line = max(lineH, lineV);
  vec2 rv = vec2((fract(uv.x / 0.14) - 0.5) * 0.14, d.y - 0.03);
  float riv = (1.0 - smoothstep(0.008, 0.008 + px, length(rv))) * step(0.5, h1(row + 9.1));
  return vec2(line * fade, riv * (1.0 - smoothstep(0.01, 0.03, px)));
}`;
function paintShader(mat, id, second) {
  if (mat.userData.pp) return; mat.userData.pp = true;
  const c = CAMO[id] || CAMO.f16;
  const U = {
    uCamoB: { value: new THREE.Color(...c.b) }, uCamoC: { value: new THREE.Color(...(c.c || c.b)) },
    uCamo: { value: second ? 0 : c.amt }, uSc: { value: c.sc }, uSharp: { value: c.sharp }, uThree: { value: c.c ? 1 : 0 },
    uCell: { value: new THREE.Vector2(...(c.cell || [1.4, 0.95])) },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aJet; varying vec3 vJ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJ = aJet;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vJ; uniform vec3 uCamoB, uCamoC; uniform float uCamo, uSc, uSharp, uThree; uniform vec2 uCell;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 jn = normalize(cross(dFdx(vJ), dFdy(vJ))); vec3 tw = pow(abs(jn), vec3(4.0)); tw /= (tw.x + tw.y + tw.z + 1e-4);
      vec2 pz = pPanel(vJ.xz, uCell) * tw.y, px = pPanel(vJ.zy, uCell) * tw.x, py = pPanel(vJ.xy, uCell) * tw.z;
      float pLine = pz.x + px.x + py.x, pRiv = pz.y + px.y + py.y;
      // camo: big soft (or splintered) blotches, mostly seen from above like real paint schemes
      vec3 cp = vec3(vJ.x, vJ.y * 0.5, vJ.z) * uSc;
      float cn = pNoise(cp) * 0.65 + pNoise(cp * 2.3 + 7.1) * 0.35;
      float sp = splinter(cp.xz * 1.6 + cp.y * 0.7);
      float cm = uSharp > 0.5 ? step(0.38, sp) * step(sp, 0.72) : smoothstep(0.5, 0.55, cn);
      diffuseColor.rgb = mix(diffuseColor.rgb, uCamoB, cm * uCamo);
      if (uThree > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, uCamoC, step(0.72, sp) * uCamo);
      // grime: blotchy wear plus soot streaks blown back towards the tail (+z)
      float gr = pNoise(vJ * 1.7) * 0.6 + pNoise(vJ * 6.0) * 0.4;
      float streak = pNoise(vec3(vJ.x * 5.0, vJ.y * 5.0, vJ.z * 0.35)) * smoothstep(-2.0, 6.0, vJ.z);
      float pGrime = gr * 0.16 + streak * 0.22;
      diffuseColor.rgb *= (1.0 - pLine * 0.32) * (1.0 - pRiv * 0.15) * (1.0 - pGrime) * (0.96 + pNoise(vJ * 13.0) * 0.08);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor * (0.8 + gr * 0.45) + pLine * 0.2 + pGrime * 0.25, 0.04, 1.0);`);
  };
  mat.envMapIntensity = 0.55; mat.metalness = Math.min(mat.metalness, 0.06); // paint isn't bare metal: kills the chrome look
  mat.customProgramCacheKey = () => 'paint2';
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
        if (m.name === 'Formation') { const c = m.clone(); c.emissiveIntensity = 1.6; c.toneMapped = false; return c; }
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
  return { root, model, surfaces, missiles, bays, flames, tips, span, box, teamCol, bayOpen: 0, broken: [], lostSide: 0 };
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
  constructor(scene, n = 10000) {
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
  // kind: 0 smoke, 1 fire (bright, fades to smoke), 2 spark (falls, burns out), 3 water spray (falls, fades)
  emit(p, v, { size = 6, life = 2, grow = 4, r = 0.6, g = 0.6, b = 0.62, a = 0.6, fire = false, kind = null } = {}) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v ? v.x : 0, v ? v.y : 0, v ? v.z : 0], i * 3);
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.grow[i] = grow; this.kind[i] = kind ?? (fire ? 1 : 0);
    this.base.set([r, g, b, a], i * 4);
  }
  update(dt) {
    const { n, pos, vel, life, max, size, grow, col, base, kind } = this;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      const k = i * 3, t = 1 - life[i] / max[i];
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      const c = i * 4, kd = kind[i];
      if (kd >= 2) {
        // sparks and spray are heavy: gravity, light drag, no buoyancy
        const drag = 1 - Math.min(1, dt * (kd === 2 ? 0.35 : 0.9)); vel[k] *= drag; vel[k + 1] = vel[k + 1] * drag - dt * (kd === 2 ? 14 : 11); vel[k + 2] *= drag;
        size[i] = Math.max(0.05, size[i] + grow[i] * dt);
        const f = kd === 2 ? (1 - t) : (1 - t) * (1 - t);
        col[c] = base[c] * (kd === 2 ? 0.4 + 0.6 * f : 1); col[c + 1] = base[c + 1] * (kd === 2 ? f * f : 1); col[c + 2] = base[c + 2] * (kd === 2 ? f * f * f : 1);
        col[c + 3] = base[c + 3] * f;
        continue;
      }
      const drag = 1 - Math.min(1, dt * 1.2); vel[k] *= drag; vel[k + 1] = vel[k + 1] * drag + dt * 2.0; vel[k + 2] *= drag;
      size[i] += grow[i] * dt;
      if (kd === 1) {
        // fire: white-yellow -> orange -> dark smoke
        const f = Math.min(1, t * 2.5);
        col[c] = base[c] * (1 - f) + 0.18 * f; col[c + 1] = base[c + 1] * (1 - f) + 0.16 * f; col[c + 2] = base[c + 2] * (1 - f) + 0.15 * f;
        col[c + 3] = base[c + 3] * (1 - t) * (1 - t * 0.3);
      } else { col[c] = base[c]; col[c + 1] = base[c + 1]; col[c + 2] = base[c + 2]; col[c + 3] = base[c + 3] * (1 - t) * Math.min(1, t * 8 + 0.2); }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true;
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
