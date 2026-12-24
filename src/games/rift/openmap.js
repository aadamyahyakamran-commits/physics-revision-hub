// The sunny outdoor maps: built and lit offline (tools/rift), drawn here with one cheap material.
// Flat faces read a lightmap, props carry their light per corner, and a small texture array adds the
// painted brick, plank and paving detail. Nothing is lit or shadowed at run time.
import * as THREE from 'three';
import terrace from './world/terrace.json';
import { setCharLight, LIGHT } from './chars.js';

const R = new URL('../rift/', location.href).href, MATS = ['stone', 'wood', 'metal', 'glass', 'fabric', 'rock'];
export const OPEN = { terrace };
const K = 0.40;       // world light to screen light
let surf = null; const surfReady = () => surf ||= new Promise(done => {
  const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), n = im.width, k = im.height / n; c.width = n; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, im.height).data.buffer), n, n, k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; done(t); }; im.src = R + 'surf.webp';
});
const tex = (f, srgb) => new THREE.TextureLoader().loadAsync(R + f).then(t => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });

export const FOG = /* glsl */`uniform vec3 uFog; uniform float uFogD; vec3 fogged(vec3 c, float d){ return mix(uFog, c, exp(-d*d*uFogD*uFogD)); }`;
const VS = `attribute vec4 aP, aN, aC, aV; attribute vec2 aL; uniform float uScale; uniform float uTile[16];
varying vec3 vC, vV, vN, vL; varying vec2 vU, vM; varying float vG, vT; varying float vS;
void main(){
  vec3 p = aP.xyz * uScale, n = aN.xyz; float l = aP.w; int i = int(l + 0.5); vec4 W = modelMatrix * vec4(p, 1.0); vec3 a = abs(n);
  vU = i == 11 ? vec2(aV.x, 1.0 - aV.y) : (i == 15 || i == 7) ? vec2(p.x + p.z * 0.6, p.y + (p.x - p.z) * 0.35) * uTile[i] : (a.y > 0.62 ? p.xz : a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y)) * uTile[i];
  vC = aC.rgb * aC.rgb; vS = aC.a; vM = aL; vL = aV.rgb * aV.rgb * 4.0; vG = aN.w; vT = l; vN = n; vV = cameraPosition - W.xyz; gl_Position = projectionMatrix * viewMatrix * W;
}`;
const FS = `precision highp sampler2DArray; uniform sampler2DArray uSurf; uniform sampler2D uLM; uniform vec3 uSunD, uSkyC; varying vec3 vC, vV, vN, vL; varying vec2 vU, vM; varying float vG, vT, vS; ${FOG}
void main(){
  vec3 t = texture(uSurf, vec3(vU, floor(vT + 0.5))).rgb * 2.0; t *= t; vec3 L = vL; if (vS < 0.5) { L = texture2D(uLM, vM).rgb; L = L * L * 4.0; }
  vec3 c = vC * t * L; float d = length(vV), g = vG;
  if (g < -0.001) c = vC * (1.0 + 2.2 * (1.0 + g)) * 1.6;
  else if (g > 0.05) { vec3 v = vV / d, n = normalize(vN), r = reflect(-v, n); float f = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 5.0); c = mix(c, uSkyC * (0.55 + 0.75 * max(r.y, 0.0)) * (0.35 + 0.5 * dot(L, vec3(0.33))), min(0.9, f + 0.22) * g); c += pow(max(dot(r, uSunD), 0.0), 90.0) * 3.0 * g * step(1.2, L.r); }
  gl_FragColor = vec4(fogged(c * ${K.toFixed(2)}, d), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const TILE = [1, .3, .5, .55, .42, .4, .3, .22, .42, .6, .33, 1, .3, .36, .8, .8];
const skyMat = t => new THREE.ShaderMaterial({ uniforms: { t: { value: t }, k: { value: 1 } }, depthWrite: false, depthTest: false, side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: `uniform sampler2D t; varying vec3 d; void main(){ vec3 n = normalize(d); float u = atan(n.z, n.x) * 0.15915494; u = u < 0.0 ? u + 1.0 : u; float v = 1.0 - (asin(clamp(n.y, -1.0, 1.0)) + 0.12) / 1.690796; vec3 c = textureGrad(t, vec2(u, clamp(v, 0.003, 0.997)), vec2(0.0), vec2(0.0)).rgb; gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
const waterMat = (o) => new THREE.ShaderMaterial({ uniforms: { uFog: o.fog, uFogD: o.fogD, uT: { value: 0 }, uSunD: { value: o.sun }, uSkyC: { value: o.skyC }, uDeep: { value: new THREE.Color(0x1577a8) }, uShore: { value: new THREE.Color(0x3fc4cf) }, uShoreT: { value: o.shore || null }, uHasShore: { value: o.shore ? 1 : 0 }, uHalf: { value: o.half || 1 } }, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `uniform float uT, uHasShore, uHalf; uniform vec3 uSunD, uSkyC, uDeep, uShore; uniform sampler2D uShoreT; varying vec3 w; ${FOG}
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
const files = {}; export const fetchOpen = id => files[id] ||= Promise.all([fetch(R + id + '.bin').then(r => r.arrayBuffer()), tex(id + '_lm.webp'), tex(id + '_sky.webp', true), surfReady()]);

export function buildOpen(id, scene, Q) {
  const M = OPEN[id], group = new THREE.Group(), sun = new THREE.Vector3(...M.sun), fog = { value: new THREE.Color(...(M.fogC || [0.62, 0.79, 0.92])) }, fogD = { value: M.fogD || 0.0055 }, skyC = new THREE.Color(...(M.skyC || [0.45, 0.68, 0.95]));
  const def = { spawns: M.spawns || { a: [], b: [] }, free: M.free || [], sites: M.sites, pads: [], padMeshes: [], killY: -30, navStep: 2, open: true, sun: M.sun, bounds: M.bounds, meta: M }, boxes = unpackBoxes(M.boxes);
  const u = { uSurf: { value: null }, uLM: { value: null }, uScale: { value: M.scale }, uTile: { value: TILE }, uSunD: { value: sun }, uSkyC: { value: skyC }, uFog: fog, uFogD: fogD }, mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), waterMat({ fog, fogD, sun, skyC })); water.position.y = M.water ?? -5; water.renderOrder = -1; group.add(water);
  const baked = { ready: false, onReady: null, k: 0, open: true }, out = { def, group, boxes, baked, mat, u, water, fog: null, id, dispose() { group.removeFromParent(); }, tick(t) { water.material.uniforms.uT.value = t; }, enter(sc) { sc.background = fog.value; sc.fog = null; sc.environment = null; setCharLight({ dir: M.sun, sun: [1.42, 1.24, 0.98], sky: [0.5, 0.6, 0.78], ground: [0.36, 0.33, 0.28], fog: fog.value, fogD: fogD.value }); } };
  scene.add(group); out.enter(scene);
  fetchOpen(id).then(([buf, lm, sky, sf]) => {
    u.uSurf.value = sf; u.uLM.value = lm; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter; lm.needsUpdate = true;
    for (const c of M.chunks) { const m = new THREE.Mesh(geometryFrom(buf, M, c), mat); m.matrixAutoUpdate = false; group.add(m); }
    sky.wrapS = THREE.RepeatWrapping; sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat(sky)); dome.frustumCulled = false; dome.renderOrder = -2; group.add(dome); out.sky = dome;
    baked.ready = true; baked.onReady?.();
  });
  return out;
}
// something bright for the gun's metal to reflect
let env = null; export function skyEnv(renderer) {
  if (env) return env; const s = new THREE.Scene(), b = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 p; void main(){ float y = normalize(p).y; gl_FragColor = vec4(y > 0.0 ? mix(vec3(1.05, 1.1, 1.12), vec3(0.35, 0.62, 1.1), sqrt(y)) : vec3(0.52, 0.45, 0.36), 1.0); }' })));
  b(0xfff0d8, 9, 14, 20, 12, 9, 9, 9); b(0xe8dcc8, 0.9, -18, 2, -6, 2, 12, 16); b(0xc8a890, 0.7, 16, 1, -14, 12, 9, 2); const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(s, 0.03).texture; g.dispose(); return env;
}
export { LIGHT };
