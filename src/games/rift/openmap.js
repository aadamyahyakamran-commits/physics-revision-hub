// The sunny outdoor maps: built and lit offline (tools/rift), drawn here with one cheap material.
// Flat faces read a lightmap, props carry their light per corner, and a small texture array adds the
// painted brick, plank and paving detail. Nothing is lit or shadowed at run time.
import * as THREE from 'three';
import terrace from './world/terrace.json';
import island from './world/island.json';
import miami from './world/miami.json';
import { setCharLight, LIGHT } from './chars.js';
import { HeightField } from './terrain.js';

const R = new URL('../rift/', location.href).href, MATS = ['stone', 'wood', 'metal', 'glass', 'fabric', 'rock'];
export const OPEN = { terrace, island, miami };
// packed files are gzipped; the browser unpacks them
export const bin = f => fetch(R + f).then(r => r.arrayBuffer()).then(b => { const h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; });
const K = 0.40;       // world light to screen light
let surf = null; const surfReady = () => surf ||= new Promise(done => {
  const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), n = im.width, k = im.height / n; c.width = n; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, im.height).data.buffer), n, n, k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; done(t); }; im.src = R + 'surf.webp';
});
const tex = (f, srgb) => new THREE.TextureLoader().loadAsync(R + f).then(t => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });

export const FOG = /* glsl */`uniform vec3 uFog; uniform float uFogD; vec3 fogged(vec3 c, float d){ return mix(uFog, c, exp(-d*d*uFogD*uFogD)); }`;
const VS = `attribute vec4 aP, aN, aC, aV; attribute vec2 aL; uniform float uScale; uniform float uTile[16];
#ifdef INST
attribute vec4 aI; uniform float uT, uSway;
#endif
varying vec3 vC, vV, vN, vL; varying vec2 vU, vM; varying float vG, vT; varying float vS;
void main(){
  vec3 p = aP.xyz * uScale, n = aN.xyz; float l = aP.w; int i = int(l + 0.5); vec3 a = abs(n);
  #ifdef INST
  float sw = uSway * p.y * p.y * sin(uT * 1.7 + aI.x * 0.7 + aI.z * 0.5 + p.y * 0.4); vec4 W = vec4(aI.xyz + p * aI.w + vec3(sw, 0.0, sw * 0.6), 1.0);
  #else
  vec4 W = modelMatrix * vec4(p, 1.0);
  #endif
  vU = i == 11 ? vec2(aV.x, 1.0 - aV.y) : (i == 15 || i == 7) ? vec2(p.x + p.z * 0.6, p.y + (p.x - p.z) * 0.35) * uTile[i] : (a.y > 0.62 ? p.xz : a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y)) * uTile[i];
  vC = aC.rgb * aC.rgb; vS = aC.a; vM = aL; vL = aV.rgb * aV.rgb * 4.0; vG = aN.w; vT = l; vN = n; vV = cameraPosition - W.xyz; gl_Position = projectionMatrix * viewMatrix * W;
}`;
const FS = `precision highp sampler2DArray; uniform sampler2DArray uSurf; uniform sampler2D uLM; uniform vec3 uSunD, uSkyC; varying vec3 vC, vV, vN, vL; varying vec2 vU, vM; varying float vG, vT, vS; ${FOG}
void main(){
  vec3 t = texture(uSurf, vec3(vU, floor(vT + 0.5))).rgb * 2.0; t *= t; vec3 L = vL; if (vS < 0.5) { L = texture2D(uLM, vM).rgb; L = L * L * 4.0; }
  L += vec3(0.34, 0.31, 0.28) * max(0.0, 1.0 - dot(L, vec3(0.62)));      // rooms never go black
  vec3 c = vC * t * L; float d = length(vV), g = vG;
  if (g < -0.001) c = vC * (1.0 + 2.2 * (1.0 + g)) * 1.6;
  else if (g > 0.05) { vec3 v = vV / d, n = normalize(vN), r = reflect(-v, n); float f = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 5.0); c = mix(c, uSkyC * (0.55 + 0.75 * max(r.y, 0.0)) * (0.35 + 0.5 * dot(L, vec3(0.33))), min(0.9, f + 0.22) * g); c += pow(max(dot(r, uSunD), 0.0), 90.0) * 3.0 * g * step(1.2, L.r); }
  gl_FragColor = vec4(fogged(c * ${K.toFixed(2)}, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const PVS = `attribute vec4 aP, aN, aC; uniform float uScale; varying vec3 vN, vV, vW; varying float vR; void main(){ vec3 p = aP.xyz * uScale; vN = aN.xyz; vW = p; vR = aC.r; vV = cameraPosition - p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const PFS = `uniform sampler2D uSky; uniform float uNear; varying vec3 vN, vV, vW; varying float vR; ${FOG}
void main(){ float d = length(vV); if (smoothstep(uNear - 8.0, uNear - 2.0, d) < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) + 0.004) discard; vec3 v = vV / d, n = normalize(vN), r = reflect(-v, n); float u = atan(r.z, r.x) * 0.15915494; u = u < 0.0 ? u + 1.0 : u; vec3 s = texture2D(uSky, vec2(u, clamp(1.0 - (asin(clamp(r.y, -1.0, 1.0)) + 0.12) / 1.690796, 0.02, 0.98))).rgb; r.y = max(r.y, 0.03); float f = 0.42 + 0.58 * pow(1.0 - max(dot(n, v), 0.0), 3.0), lit = step(0.52, vR); vec3 c = s * f * 0.9 + vec3(0.02, 0.03, 0.05) + lit * mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.85, 1.0), step(0.86, vR)) * (0.55 + 0.35 * fract(vR * 17.0)) * (0.75 + 0.25 * sin(vW.y * 2.0));
  gl_FragColor = vec4(fogged(c, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const TILE = [1, .3, .5, .55, .42, .4, .3, .22, .42, .6, .33, 1, .3, .36, .8, .8];
const skyMat = t => new THREE.ShaderMaterial({ uniforms: { t: { value: t }, k: { value: 1 } }, depthWrite: false, depthTest: false, side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: `uniform sampler2D t; varying vec3 d; void main(){ vec3 n = normalize(d); float u = atan(n.z, n.x) * 0.15915494; u = u < 0.0 ? u + 1.0 : u; float v = 1.0 - (asin(clamp(n.y, -1.0, 1.0)) + 0.12) / 1.690796; vec3 c = textureGrad(t, vec2(u, clamp(v, 0.003, 0.997)), vec2(0.0), vec2(0.0)).rgb; gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
const waterMat = (o) => new THREE.ShaderMaterial({ uniforms: { uFog: o.fog, uFogD: o.fogD, uT: { value: 0 }, uSunD: { value: o.sun }, uSkyC: { value: o.skyC }, uDeep: { value: o.sea ? new THREE.Color(...o.sea.deep) : new THREE.Color(0x1577a8) }, uShore: { value: o.sea ? new THREE.Color(...o.sea.shore) : new THREE.Color(0x3fc4cf) }, uShoreT: { value: o.shore || null }, uHasShore: { value: o.shore ? 1 : 0 }, uHalf: { value: o.half || 1 } }, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `uniform float uT, uHasShore, uHalf; uniform vec3 uSunD, uSkyC, uDeep, uShore; uniform sampler2D uShoreT; varying vec3 w; ${FOG}
void main(){ vec3 v = cameraPosition - w; float d = length(v); v /= d; vec2 p = w.xz; float k = 1.0 / (1.0 + d * 0.022); vec2 g = vec2(cos(p.x * 0.9 + p.y * 0.35 + uT * 1.1) + 0.7 * cos(p.x * 2.1 - p.y * 1.3 - uT * 1.7) + 0.5 * cos(p.x * 4.3 + p.y * 2.9 + uT * 2.3), cos(p.y * 0.8 - p.x * 0.5 + uT * 0.9) + 0.7 * cos(p.y * 2.3 + p.x * 1.1 + uT * 1.9) + 0.5 * cos(p.y * 3.9 - p.x * 3.1 - uT * 2.6)) * 0.055 * k;
  vec3 n = normalize(vec3(g.x, 1.0, g.y)), r = reflect(-v, n); float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 5.0), s = 0.0; if (uHasShore > 0.5) s = texture2D(uShoreT, w.xz / (2.0 * uHalf) + 0.5).r; vec3 c = mix(uDeep, uShore, s) * (0.75 + 3.0 * (g.x + g.y)); c = mix(c, uSkyC * 1.05, min(0.75, f)); c += pow(max(dot(r, uSunD), 0.0), 220.0) * 2.5; float w1 = sin(s * 26.0 - uT * 1.4 + (g.x - g.y) * 9.0); c = mix(c, vec3(0.95), smoothstep(0.72, 0.98, s) * smoothstep(0.35, 0.9, w1) * 0.8);
  gl_FragColor = vec4(fogged(c * 0.92, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });

export const unpackBoxes = l => l.map(b => ({ min: [b[0], b[1], b[2]], max: [b[3], b[4], b[5]], mat: MATS[b[6]], nonav: !!(b[7] & 1), stair: !!(b[7] & 2), noclimb: !!(b[7] & 4) }));
export function geometryFrom(buf, m, c) {      // one chunk of the packed file
  const N = m.verts, [vo, vn, io, inn, ...bb] = c, g = new THREE.BufferGeometry(), at = (n, T, off, s, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(new T(buf, off + vo * s, vn * k), k, norm));
  at('aP', Int16Array, 0, 8, 4, false); at('aN', Int8Array, N * 8, 4, 4, true); at('aC', Uint8Array, N * 12, 4, 4, true); at('aL', Uint16Array, N * 16, 4, 2, true); at('aV', Uint8Array, N * 20, 4, 4, true);
  const I = m.wide ? Uint32Array : Uint16Array; g.setIndex(new THREE.BufferAttribute(new I(buf, N * 24 + io * I.BYTES_PER_ELEMENT, inn), 1)); g.boundingBox = new THREE.Box3(new THREE.Vector3(bb[0], bb[1], bb[2]), new THREE.Vector3(bb[3], bb[4], bb[5])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
}
const files = {}; export const fetchOpen = id => files[id] ||= Promise.all([bin(id + '.bin'), tex(id + '_lm.webp'), tex(id + '_sky.webp', true), surfReady(), ...(OPEN[id].terrain ? [bin(id + '_t.bin'), tex(id + '_g.webp')] : [])]);

export function buildOpen(id, scene, Q) {
  const M = OPEN[id], group = new THREE.Group(), sun = new THREE.Vector3(...M.sun), fog = { value: new THREE.Color(...(M.fogC || [0.62, 0.79, 0.92])) }, fogD = { value: M.fogD || 0.0055 }, skyC = new THREE.Color(...(M.skyC || [0.45, 0.68, 0.95]));
  const def = { spawns: M.spawns || { a: [], b: [] }, free: M.free || [], sites: M.sites, pads: [], padMeshes: [], killY: -30, navStep: 2, open: true, sun: M.sun, bounds: M.bounds, meta: M }, boxes = unpackBoxes(M.boxes);
  const u = { uSurf: { value: null }, uLM: { value: null }, uScale: { value: M.scale }, uTile: { value: TILE }, uSunD: { value: sun }, uSkyC: { value: skyC }, uFog: fog, uFogD: fogD }, mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u });
  if (M.hf) { def.hf = new HeightField(M.hf); def.waterY = M.water; def.nav = M.nav; def.loot = M.loot; def.chests = M.chests; def.places = M.places; }
  const shore = M.terrain ? new THREE.TextureLoader().load(R + id + '_shore.webp') : null; if (shore) shore.flipY = false;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), waterMat({ fog, fogD, sun, skyC, shore, half: M.hf?.half, sea: M.sea })); water.position.y = M.water ?? -5; water.renderOrder = -1; group.add(water);
  const near = Q.level === 'low' ? 30 : 46, rooms = [], baked = { ready: false, onReady: null, k: 0, open: true, dusk: !!M.city }, out = { def, group, boxes, baked, mat, u, water, fog: null, id, dispose() { group.removeFromParent(); }, tick(t, cam) { water.material.uniforms.uT.value = t; if (out.inst && cam) out.inst.update(t, cam); if (cam && rooms.length) { const c = cam.position; for (const r of rooms) { const b = r.b, x = Math.max(b[0] - c.x, 0, c.x - b[2]), z = Math.max(b[1] - c.z, 0, c.z - b[3]), y = Math.max(0, c.y - b[4]); r.m.visible = x * x + z * z + y * y < near * near; } } }, enter(sc) { sc.background = fog.value; sc.fog = null; sc.environment = null; setCharLight({ dir: M.sun, sun: M.cl?.sun || [1.42, 1.24, 0.98], sky: M.cl?.sky || [0.5, 0.6, 0.78], ground: M.cl?.ground || [0.36, 0.33, 0.28], fog: fog.value, fogD: fogD.value }); } };
  scene.add(group); out.enter(scene);
  fetchOpen(id).then(([buf, lm, sky, sf, tb, gt]) => {
    u.uSurf.value = sf; u.uLM.value = lm; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter; lm.needsUpdate = true;
    // insides of buildings only exist close up; further away their windows are glass that mirrors the sky
    const glass = M.bld ? new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uScale: u.uScale, uSky: { value: sky }, uNear: { value: near }, uFog: fog, uFogD: fogD } }) : null;
    for (const c of M.chunks) { const n = c[10] || 'o', m = new THREE.Mesh(geometryFrom(buf, M, c), n === 'pane' ? glass : mat); m.matrixAutoUpdate = false; group.add(m); if (n[0] === 'i') { m.visible = false; rooms.push({ m, b: M.bld[+n.slice(1)] }); } }
    sky.wrapS = THREE.RepeatWrapping; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat(sky)); dome.frustumCulled = false; dome.renderOrder = -2; group.add(dome); out.sky = dome;
    if (tb) { addTerrain(def.hf, group, gt, u, M.city); out.inst = new Scatter(tb, M, group, u, mat, Q); }
    baked.ready = true; baked.onReady?.();
  });
  return out;
}
// ---------------------------------------------------------------- island ground
function addTerrain(hf, group, gt, u, city) {
  gt.generateMipmaps = true; gt.minFilter = THREE.LinearMipmapLinearFilter; gt.anisotropy = 4; gt.needsUpdate = true; const m = new THREE.ShaderMaterial({ uniforms: { uG: { value: gt }, uSurf: u.uSurf, uFog: u.uFog, uFogD: u.uFogD, uHalf: { value: hf.half } }, vertexShader: 'varying vec3 w; varying vec3 vV; void main(){ w = position; vV = cameraPosition - position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uSurf; uniform sampler2D uG; uniform float uHalf; varying vec3 w, vV; ${FOG}
void main(){ vec3 c = texture2D(uG, w.xz / (2.0 * uHalf) + 0.5).rgb; c = c * c * 4.0; float g = smoothstep(0.02, 0.16, (c.g - c.r) / (c.g + c.r + 0.01)), d = length(vV); vec3 a = texture(uSurf, vec3(w.xz * 0.36, 5.0)).rgb, b = ${city ? 'mix(texture(uSurf, vec3(w.xz * 0.31, 10.0)).rgb, texture(uSurf, vec3(w.xz * 0.30, 6.0)).rgb, smoothstep(76.0, 79.0, w.x))' : 'texture(uSurf, vec3(w.xz * 0.30, 6.0)).rgb * 0.5 + texture(uSurf, vec3(w.xz * 0.23, 12.0)).rgb * 0.5'}; vec3 t = mix(b, a, g) * 2.0; t *= t; c *= mix(t, vec3(1.0), smoothstep(12.0, 70.0, d) * 0.75);
  gl_FragColor = vec4(fogged(c * ${K.toFixed(2)}, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const n = hf.n, C = 16; for (let cz = 0; cz < n - 1; cz += C) for (let cx = 0; cx < n - 1; cx += C) {
    const P = [], I = []; let top = -9; for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { const h = hf.h[(cz + j) * n + cx + i]; if (h > top) top = h; P.push((cx + i) * hf.s - hf.half, h, (cz + j) * hf.s - hf.half); } if (top < -2) continue; const W = C + 1;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = j * W + i; if (Math.max(P[a * 3 + 1], P[a * 3 + 4], P[(a + W) * 3 + 1], P[(a + W + 1) * 3 + 1]) < -2.2) continue; I.push(a, a + W + 1, a + 1, a, a + W, a + W + 1); }
    if (!I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingSphere(); const q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; group.add(q);
  }
}
// trees, rocks, bushes and grass: one draw per shape, refilled with whatever is in view
const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), _lp = new THREE.Vector3(1e9, 0, 0), _ld = new THREE.Vector3(), _dir = new THREE.Vector3();
class Scatter {
  constructor(buf, M, group, u, mat, Q) {
    const { t, names, d } = M.inst, m2 = { verts: M.tn, scale: M.scale }; this.uT = { value: 0 }; this.low = Q.level === 'low'; this.kinds = []; const by = {};
    for (const n of names) { const c = t[n], g = geometryFrom(buf, m2, [...c, 0, 0, 0, 0, 0, 0]), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k in g.attributes) ig.setAttribute(k, g.attributes[k]); const cap = n.startsWith('tuft') ? 420 : d.filter(r => names[r[0]] === n.replace(/l$/, '')).length + 1, at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('aI', at); ig.instanceCount = 0;
      const k = mat.clone(); k.defines = { INST: 1 }; k.uniforms = { ...u, uT: this.uT, uSway: { value: n.startsWith('tuft') ? 0.35 : /oak|palm/.test(n) ? 0.0022 : 0 } }; const mesh = new THREE.Mesh(ig, k); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; group.add(mesh); by[n] = { n, at, ig, mesh, cap, c: 0 }; this.kinds.push(by[n]); }
    this.list = d.map(([k, x, y, z, s]) => { const n = names[k], tuft = n.startsWith('tuft'); return { x, y, z, s, hi: by[n], lo: by[n + 'l'] || by[n], r: (tuft ? 0.6 : /oak|pine|palm/.test(n) ? 5.2 : 1.4) * s, h: /oak|pine|palm/.test(n) ? 3.4 * s : 0.4, far: tuft ? (this.low ? 26 : 42) ** 2 : /bush|rock/.test(n) ? 130 ** 2 : 1e9 }; }); this.f = 0;
  }
  update(t, cam) {
    this.uT.value = t; cam.getWorldDirection(_dir); if (++this.f % 24 && _lp.distanceToSquared(cam.position) < 1 && _dir.dot(_ld) > 0.9985) return; _lp.copy(cam.position); _ld.copy(_dir); _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv); for (const k of this.kinds) k.c = 0; const cx = cam.position.x, cz = cam.position.z, near = this.low ? 34 * 34 : 70 * 70;
    for (const o of this.list) { const dx = o.x - cx, dz = o.z - cz, d = dx * dx + dz * dz; if (d > o.far) continue; if (d > 60 && (dx * _dir.x + dz * _dir.z) < -o.r - 4) continue; _sp.center.set(o.x, o.y + o.h, o.z); _sp.radius = o.r + 1.5; if (!_fr.intersectsSphere(_sp)) continue; const k = d < near ? o.hi : o.lo; if (k.c >= k.cap) continue; const a = k.at.array, i = k.c++ * 4; a[i] = o.x; a[i + 1] = o.y; a[i + 2] = o.z; a[i + 3] = o.s; }
    for (const k of this.kinds) { k.ig.instanceCount = k.c; k.mesh.visible = k.c > 0; if (k.c) { k.at.clearUpdateRanges(); k.at.addUpdateRange(0, k.c * 4); k.at.needsUpdate = true; } }
  }
}

// something bright for the gun's metal to reflect
let env = null; export function skyEnv(renderer) {
  if (env) return env; const s = new THREE.Scene(), b = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 p; void main(){ float y = normalize(p).y; gl_FragColor = vec4(y > 0.0 ? mix(vec3(1.05, 1.1, 1.12), vec3(0.35, 0.62, 1.1), sqrt(y)) : vec3(0.52, 0.45, 0.36), 1.0); }' })));
  b(0xfff0d8, 9, 14, 20, 12, 9, 9, 9); b(0xe8dcc8, 0.9, -18, 2, -6, 2, 12, 16); b(0xc8a890, 0.7, 16, 1, -14, 12, 9, 2); const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(s, 0.03).texture; g.dispose(); return env;
}
export { LIGHT };
