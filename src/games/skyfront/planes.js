// Aircraft visuals: the Blender jets, team markings, moving control surfaces, afterburner flames,
// wingtip vapour, nav lights and damage smoke.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeParts, mergedMaterial } from '../../core/merge.js';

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

// Each jet exists in three forms: `intact` (fixed parts merged by material, only control surfaces and
// missiles separate), `far` (one mesh, used past ~250 m) and `model` (every part loose, only swapped in
// when it's being torn apart). Everything heavy is built once per type + team and shared.
const matCache = new Map(), protoCache = new Map();
let farMat = null;
function teamMat(m, team, col) {
  const key = m.name + '|' + (m.name === 'Team' ? team : ''); if (matCache.has(key)) return matCache.get(key);
  let c = m;
  if (m.name === 'Team') { c = m.clone(); c.color.copy(col); c.emissive = col.clone().multiplyScalar(0.25); }
  if (m.name === 'Burner') { c = m.clone(); c.emissiveIntensity = 1.6; }
  if (m.name === 'Glass') { c = m.clone(); c.transparent = false; c.roughness = 0.06; c.metalness = 0.6; c.envMapIntensity = 1.5; }
  if (m.name === 'Formation') { c = m.clone(); c.emissiveIntensity = 1.8; }
  matCache.set(key, c); return c;
}
const KIND = n => /_ail_[LR]$/.test(n) ? 'ail' : /_elev_[LR]$/.test(n) ? 'elev' : /_rud[LR]?$/.test(n) ? 'rud' : /_bay_/.test(n) ? 'bay' : null;
function proto(acId, team) {
  const key = acId + team; if (protoCache.has(key)) return protoCache.get(key);
  const teamCol = new THREE.Color(team === 'a' ? 0x2f8bff : 0xff3b4b);
  const loose = gltf.scene.getObjectByName(acId).clone(true); loose.position.set(0, 0, 0);
  loose.traverse(o => { if (o.isMesh) o.material = teamMat(o.material, team, teamCol); });
  loose.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(loose), span = box.max.x - box.min.x;
  const tips = [new THREE.Vector3(box.min.x + 0.3, (box.min.y + box.max.y) / 2 - 0.2, 0), new THREE.Vector3(box.max.x - 0.3, (box.min.y + box.max.y) / 2 - 0.2, 0)], nozzles = [];
  loose.traverse(o => {
    if (!o.isMesh) return; const nm = o.name.replace(/_\d+$/, m => (o.parent && !o.parent.isScene && o.parent.name === o.name.slice(0, -m.length) ? '' : m)), bb = () => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); };
    if (/_wing_[LR]$/.test(nm)) { const b = bb(), t = nm.endsWith('_L') ? tips[0] : tips[1]; t.z = b.max.z - (b.max.z - b.min.z) * 0.15; }
  });
  loose.traverse(o => { if (/_nozzle[LR]?$/.test(o.name)) { const b = new THREE.Box3().setFromObject(o); nozzles.push({ r: (b.max.x - b.min.x) / 2 * 0.85, x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: b.max.z + 0.15 }); } });
  // which moving part (if any) each mesh belongs to
  const moverOf = o => { for (; o && o !== loose; o = o.parent) if (KIND(o.name) || /_msl_\d$/.test(o.name)) return o; return null; };
  const intact = new THREE.Group(), fixed = new Map(), movers = new Set(), all = [];
  loose.traverse(o => {
    if (!o.isMesh) return; const m = o.material, mv = moverOf(o);
    all.push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), surf: () => ({ color: m.color, rough: Math.max(0.35, m.roughness ?? 0.5), metal: 0, glow: m.name === 'Burner' ? 1.2 : m.name === 'Team' ? 0.25 : 0 }) });
    if (mv) { movers.add(mv); return; }
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aJet']) if (o.geometry.attributes[k]) g.setAttribute(k, o.geometry.attributes[k].isInterleavedBufferAttribute ? o.geometry.attributes[k].clone() : o.geometry.attributes[k]);
    if (o.geometry.index) g.setIndex(o.geometry.index); const w = g.clone().applyMatrix4(o.matrixWorld); if (!fixed.has(m)) fixed.set(m, []); fixed.get(m).push(w);
  });
  for (const [m, l] of fixed) { const me = new THREE.Mesh(l.length > 1 ? mergeGeometries(l) : l[0], m); me.frustumCulled = false; intact.add(me); }
  for (const mv of movers) { const c = mv.clone(true); mv.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.userData.kind = KIND(mv.name); intact.add(c); }
  const out = { loose, intact, far: mergeParts(all), box, span, tips, nozzles, teamCol }; protoCache.set(key, out); return out;
}
const navGeo = new THREE.SphereGeometry(0.085, 6, 5), navL = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.15, 0.1) }), navR = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 5, 0.3) });
export function makePlane(acId, team, { local = false } = {}) {
  const P = proto(acId, team), root = new THREE.Group();
  const intact = P.intact.clone(true), surfaces = [], missiles = [], bays = [], flames = [];
  intact.traverse(o => {
    if (o.isMesh) { o.castShadow = o.receiveShadow = local; o.frustumCulled = false; }
    const n = o.name, kind = o.parent === intact ? KIND(n) : null;
    if (kind) { const s = { o, kind, side: /R$|_R|Ro$|Ri$/.test(n) ? 1 : -1, rest: o.quaternion.clone() }; if (kind === 'bay') { s.side = /o$/.test(n) ? 1 : -1; s.side *= /_bay_R/.test(n) ? 1 : -1; bays.push(s); } else surfaces.push(s); }
    if (o.parent === intact && /_msl_\d$/.test(n)) missiles.push(o);
  });
  missiles.sort((a, b) => a.name.localeCompare(b.name));
  const nl = (m, p) => { const o = new THREE.Mesh(navGeo, m); o.position.copy(p); o.frustumCulled = false; intact.add(o); }; nl(navL, P.tips[0]); nl(navR, P.tips[1]);
  farMat ||= mergedMaterial(0); const far = new THREE.Mesh(P.far, farMat); far.frustumCulled = true;
  for (const z of P.nozzles) {
    const geo = z.geo ||= (() => { const g = new THREE.ConeGeometry(z.r, 1, 14, 1, true); g.translate(0, -0.5, 0); g.rotateX(-Math.PI / 2); return g; })();   // tip points +Z (backwards)
    const f = new THREE.Mesh(geo, flameMat.clone()); f.position.set(z.x, z.y, z.z); f.frustumCulled = false; f.userData.k = flames.length * 1.7; root.add(f); flames.push(f);
  }
  root.add(intact);
  const v = { root, acId, team, model: null, intact, far, state: 'near', surfaces, missiles, bays, flames, tips: P.tips, span: P.span, box: P.box, teamCol: P.teamCol, bayOpen: 0, broken: [], lostSide: 0 };
  v.show = state => {
    if (v.state === state) return; const cur = { near: intact, far, split: v.model }[v.state]; if (cur) root.remove(cur);
    if (state === 'split' && !v.model) { v.model = P.loose.clone(true); v.model.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); }
    if (state === 'split') for (const m of missiles) { const o = v.model.getObjectByName(m.name); if (o) o.visible = m.visible; }
    v.state = state; root.add({ near: intact, far, split: v.model }[state]);
  };
  return v;
}

const qa = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
export function animatePlane(p, { pitch = 0, roll = 0, yaw = 0, throttle = 0.8, bay = 0, t = 0, dt = 0.016 }) {
  if (p.state === 'near') {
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
  }
  const ab = Math.max(0, (throttle - 1) / 0.1);
  for (const f of p.flames) {
    const len = 0.6 + throttle * 1.6 + ab * 5.5 + Math.sin(t * 60 + f.userData.k) * 0.25 * ab;
    f.scale.set(1, 1, len); f.material.uniforms.uPow.value = ab; f.material.uniforms.uT.value = t;
    f.visible = p.state === 'far' ? ab > 0 : throttle > 0.05;
  }
}
