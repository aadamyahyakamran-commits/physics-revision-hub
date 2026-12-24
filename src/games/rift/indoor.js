// The indoor maps: every light is baked offline (two bounces), every room has its own baked reflection, and one
// material draws the lot. Rooms that can't be seen from the one you stand in are never sent to the graphics chip.
import * as THREE from 'three';
import datacenter from './world/datacenter.json';
import terminal from './world/terminal.json';
import { setCharLight, LIGHT } from './chars.js';
import { geometryFrom, unpackBoxes, bin } from './openmap.js';

const R = new URL('../rift/', location.href).href;
export const INDOOR = { datacenter, terminal };
//            paint concrete floor panel tilefl perf rack vent ceil carpet wood case plaster corr boards marble
const TILE = [0.5, 0.4, 0.333, 0.417, 0.5556, 0.5556, 1, 0.8, 0.5556, 0.5, 0.8, 1, 0.8333, 0.6, 1, 0.8333];
const sheet = (f, low) => new Promise(done => {      // a 4x4 sheet cut into a 16-layer texture, one tile at a time so memory stays small
  const im = new Image(); im.onload = () => {
    const n = im.width / 4, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }), a = new Uint8Array(n * n * 64);
    for (let i = 0; i < 16; i++) { x.drawImage(im, -(i % 4) * n, -((i / 4) | 0) * n); a.set(x.getImageData(0, 0, n, n).data, i * n * n * 4); }
    const t = new THREE.DataArrayTexture(a, n, n, 16); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 4 : 8; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; done(t);
  }; im.src = R + f + (low ? '_lo' : '') + '.webp';
});
let surf = null; const surfaces = low => surf ||= Promise.all([sheet('real_c', low), sheet('real_n', low)]);
const tex = (f, mips) => new THREE.TextureLoader().loadAsync(R + f).then(t => { t.flipY = false; t.generateMipmaps = !!mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; if (mips) t.anisotropy = 4; return t; });
const files = {}; export const fetchIndoor = (id, low) => files[id] ||= Promise.all([bin(id + '.bin'), tex(id + '_lm.webp'), tex(id + '_rf.webp', true), tex(id + '_sg.webp', true), surfaces(low)]);

const HEAD = /* glsl */`uniform vec3 uFog; uniform float uFogD, uK; uniform vec4 uFl; uniform sampler2D uRf;
varying vec3 vC, vW, vN, vL; varying vec2 vU, vM; varying float vG; flat varying vec3 bA, bB, bP; flat varying float vT, vS, vR;
vec2 oct(vec3 d){ d /= abs(d.x) + abs(d.y) + abs(d.z); return d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0); }
vec3 refl(vec3 r, vec3 w, float ro){      // what the room looks like in direction r, corrected for where you stand in it
  vec3 a = (bA - w) / r, b = (bB - w) / r, m = max(a, b); vec3 d = w + r * max(min(m.x, min(m.y, m.z)), 0.0) - bP; vec2 o = oct(d); float i = vR; vec3 s = vec3(0.0), q = vec3(0.0); float k = smoothstep(0.10, 0.50, ro);
  if (k < 1.0) s = textureLod(uRf, (vec2(mod(i, 8.0), floor(i / 8.0)) + (o * 0.984375 + 1.0) * 0.5) * 0.125, 0.6 + ro * 6.0).rgb;
  if (k > 0.0) q = textureLod(uRf, (vec2(mod(i, 32.0), floor(i / 32.0)) + (o * 0.9375 + 1.0) * 0.5) * 0.03125 + vec2(0.0, 0.75), 0.0).rgb;
  s = mix(s, q, k); return s * s * 16.0; }
vec3 flash(vec3 n){ vec3 l = uFl.xyz - vW; float d2 = dot(l, l); return vec3(1.0, 0.72, 0.42) * uFl.w * max(dot(n, l) / sqrt(d2 + 0.01), 0.0) / (1.0 + d2 * 0.55); }
vec3 fin(vec3 c, float d){ return mix(uFog, c, exp(-d * uFogD)) * uK; }
`;
const VS = /* glsl */`attribute vec4 aP, aN, aC, aV; attribute vec2 aL; uniform float uScale; uniform float uTile[16]; uniform vec4 uRB[32], uRP[32]; uniform float uRH[32];
varying vec3 vC, vW, vN, vL; varying vec2 vU, vM; varying float vG; flat varying vec3 bA, bB, bP; flat varying float vT, vS, vR;
void main(){
  vec3 p = aP.xyz * uScale, n = aN.xyz, a = abs(n); int l = int(aP.w + 0.5), r = int(aV.w * 255.0 + 0.5); vec2 u = a.y > 0.62 ? p.xz : a.x > a.z ? vec2(p.z, -p.y) : vec2(p.x, -p.y);
  vU = l == 6 || l == 11 ? vec2(aV.x, 1.0 - aV.y) : (a.y > 0.62 && (l == 10 || l == 14) ? u.yx : u) * uTile[l]; vC = aC.rgb * aC.rgb; vS = aC.a; vM = aL; vL = aV.rgb * aV.rgb * 4.0; vG = aN.w; vT = float(l); vN = n; vW = p; vR = float(r);
  vec4 B = uRB[r], P = uRP[r]; bA = vec3(B.x, P.w, B.y) - 0.02; bB = vec3(B.z, P.w + uRH[r], B.w) + 0.02; bP = P.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FS = /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uCol, uNor; uniform sampler2D uLM; uniform float uT; ${HEAD}
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 L = vL; if (vS < 0.5) { L = texture2D(uLM, vM).rgb; L = L * L * 4.0; }
  float g = vG; vec3 e = cameraPosition - vW; float d = length(e); e /= d;
  if (g < -0.001) { gl_FragColor = vec4(fin(vC * (1.0 + 7.0 * (1.0 + g)) * 1.1, d), 1.0); }
  else {
    vec3 w = vec3(vU, vT), t = texture(uCol, w).rgb * 2.0, m = texture(uNor, w).rgb, N = normalize(vN), a = abs(N), T, U; t *= t; vec2 s = (m.xy * 2.0 - 1.0) * 1.25;
    bool cor = vT == 6.0 || vT == 11.0; if (a.y > 0.62) { T = vec3(1.0, 0.0, 0.0); U = vec3(0.0, 0.0, -1.0); } else { U = vec3(0.0, 1.0, 0.0); T = cor ? vec3(N.z, 0.0, -N.x) : a.x > a.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); }
    vec3 n = normalize(N + (T * s.x + U * s.y) * (1.0 - smoothstep(18.0, 40.0, d) * 0.7)), l = normalize(bP + vec3(0.0, 2.2, 0.0) - vW); float ro = m.z, gl = max(g, 0.0);
    L *= clamp(1.0 + (dot(n, l) - dot(N, l)) * 1.35, 0.25, 2.0); L += flash(n); L += vec3(0.055, 0.060, 0.068);
    vec3 r = reflect(-e, normalize(N + (n - N) * 0.55)); r.y = N.y > 0.7 ? abs(r.y) : r.y; float nv = max(dot(n, e), 0.0), f0 = mix(0.025, 0.34, gl * gl), f = f0 + (max(1.0 - ro, f0) - f0) * pow(1.0 - nv, 5.0) * smoothstep(0.0, 0.35, gl + 0.12);
    vec3 S = refl(r, vW, min(1.0, ro * 1.05 + (1.0 - gl) * 0.12)), c = vC * t * L * (1.0 - f0 * 0.8) + S * f * mix(vec3(1.0), min(vC * t * 2.4, vec3(1.0)), gl * 0.55);
    if (vT == 6.0) {      // drive lights on the racks: most steady, some busy
      vec2 q = vU * vec2(30.0, 48.0), i = floor(q), o = fract(q) - 0.5; float k = h1(i + floor(vW.xz * 1.25 + 0.01) * 17.0), v = fwidth(q.y), on = step(0.83, k) * step(0.09, vU.x) * step(vU.x, 0.91) * (mod(i.y, 4.0) > 1.5 ? 1.0 : 0.0), b = k > 0.93 ? step(0.45, fract(uT * (1.5 + 40.0 * (k - 0.93)) + k * 97.0)) : 1.0;
      vec3 z = k > 0.965 ? vec3(1.0, 0.55, 0.12) : k > 0.90 ? vec3(0.15, 0.75, 1.0) : vec3(0.18, 1.0, 0.42); c += z * on * b * mix(smoothstep(0.32, 0.12, length(o * vec2(1.0, 0.8))) * 3.2, 0.42, clamp(v * 1.6 - 0.35, 0.0, 1.0));
    }
    gl_FragColor = vec4(fin(c, d), 1.0);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SIGN = /* glsl */`uniform sampler2D uSg; ${HEAD}
void main(){ vec4 t = texture2D(uSg, vM); if (t.a < 0.02) discard; vec3 c = t.rgb * t.rgb * vC; float d = length(cameraPosition - vW); if (vG < -0.001) { vec3 e = normalize(cameraPosition - vW), N = normalize(vN); c = c * (0.6 + 5.0 * (1.0 + vG)) + refl(reflect(-e, N), vW, 0.12) * (0.04 + 0.5 * pow(1.0 - max(dot(N, e), 0.0), 5.0)); } else c *= vL + flash(normalize(vN)); gl_FragColor = vec4(fin(c, d), t.a * (vG < -0.001 ? 1.0 : 0.88));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const GLASS = /* glsl */`${HEAD}
void main(){ vec3 e = cameraPosition - vW; float d = length(e); e /= d; vec3 N = normalize(vN); if (dot(N, e) < 0.0) N = -N; float f = 0.05 + 0.85 * pow(1.0 - max(dot(N, e), 0.0), 4.0), s = smoothstep(0.46, 0.5, fract((vW.x + vW.y + vW.z) * 0.32)) * 0.02; vec3 r = refl(reflect(-e, N), vW, 0.10); float a = clamp(0.07 + f, 0.0, 0.92); gl_FragColor = vec4(fin((r * f + vC * 0.02 + s * 0.6) / a, d), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _c = [0, 0, 0], _v = new THREE.Vector3();
export function buildIndoor(id, scene, Q) {
  const M = INDOOR[id], low = Q.level === 'low', group = new THREE.Group(), fog = new THREE.Color(...(M.fog || [0.05, 0.06, 0.07])), pad = (a, z) => { const o = a.slice(); while (o.length < 32) o.push(z.clone ? z.clone() : z); return o; };
  const boxes = [...unpackBoxes(M.boxes), ...M.rooms.filter(r => !r.nf).map(r => ({ min: [r.b[0], r.y - 0.6, r.b[1]], max: [r.b[2], r.y, r.b[3]], mat: 'stone', nonav: true })), ...M.panels.map((p, i) => ({ min: p.b.slice(0, 3), max: p.b.slice(3), mat: p.k === 'soft' ? 'plaster' : 'wood', panel: i, nonav: true, noclimb: true }))], def = { spawns: M.spawns, free: M.free, sites: M.sites, gates: M.gates, pads: [], padMeshes: [], killY: -30, indoor: true, bounds: M.bounds, meta: M, nav: M.nav, rooms: M.rooms, panels: M.panels };
  const u = { uCol: { value: null }, uNor: { value: null }, uLM: { value: null }, uRf: { value: null }, uSg: { value: null }, uT: { value: 0 }, uScale: { value: M.scale }, uTile: { value: TILE }, uFog: { value: fog }, uFogD: { value: M.fogD || 0.006 }, uK: { value: M.k || 0.80 }, uFl: { value: new THREE.Vector4(0, 0, 0, 0) },
    uRB: { value: pad(M.rooms.map(r => new THREE.Vector4(...r.b)), new THREE.Vector4()) }, uRP: { value: pad(M.rooms.map(r => new THREE.Vector4(...r.p, r.y)), new THREE.Vector4()) }, uRH: { value: pad(M.rooms.map(r => r.h), 1) } };
  const mk = (fs, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, ...o }), mat = mk(FS), sign = mk(SIGN, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), glass = mk(GLASS, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const idx = Object.fromEntries(M.rooms.map((r, i) => [r.n, i])), rooms = M.rooms.map(() => []), panels = M.panels.map(p => ({ a: null, b: null, c: null, s: 'a', r: p.r, on: true })), vis = M.rooms.map(r => { const s = new Uint8Array(M.rooms.length); for (const i of r.v) s[i] = 1; return s; });
  const baked = { ready: false, onReady: null, k: 0, indoor: true }; let cur = -1, dirty = true;
  // light for people and guns, from the baked grid
  const G = M.grid, gd = Uint8Array.from(atob(G.d), c => c.charCodeAt(0)), layer = G.w * G.h * 18, dec = new Float32Array(256).map((_, i) => (i / 255) ** 2 * 4), cube = new Float32Array(18);
  const lightAt = (x, y, z) => {      // six colours, one per direction, blended from the open cells around
    cube.fill(0); let W = 0; const fx = (x - G.x) / G.g - 0.5, fz = (z - G.z) / G.g - 0.5, i0 = Math.floor(fx), j0 = Math.floor(fz), ky = y + 1 > 2.6 ? 1 : 0;
    for (let k = 0; k < 4; k++) { const i = i0 + (k & 1), j = j0 + (k >> 1); if (i < 0 || j < 0 || i >= G.w || j >= G.h) continue; const o = ky * layer + (j * G.w + i) * 18, w0 = (1 - Math.abs(fx - i)) * (1 - Math.abs(fz - j)); let s = 0; for (let q = 0; q < 18; q++) s += gd[o + q]; if (s < 160) continue; const w = w0 + 1e-3; W += w; for (let q = 0; q < 18; q++) cube[q] += dec[gd[o + q]] * w; }
    if (W) for (let q = 0; q < 18; q++) cube[q] /= W; else cube.fill(0.12); return cube;
  };
  const lum = o => cube[o] * 0.3 + cube[o + 1] * 0.55 + cube[o + 2] * 0.15;
  const light = (o, x, y, z, k = 1) => {      // turned into one key light plus sky and floor colours
    lightAt(x, y, z); const a = lum(0) - lum(3), b = lum(6) - lum(9), c = lum(12) - lum(15), L = Math.hypot(a, b, c) || 1; _v.set(a / L, Math.max(b / L, 0.25), c / L).normalize(); o.dir.lerp(_v, k).normalize(); const s = [a > 0 ? 0 : 3, 6, c > 0 ? 12 : 15], wx = Math.abs(a), wy = Math.max(b, 0.05), wz = Math.abs(c), w = wx + wy + wz, K = u.uK.value * 1.5;
    for (let q = 0; q < 3; q++) { const e = 'rgb'[q], sun = (cube[s[0] + q] * wx + cube[6 + q] * wy + cube[s[2] + q] * wz) / w * 0.8 * K, side = (cube[q] + cube[3 + q] + cube[12 + q] + cube[15 + q]) / 4; o.sun[e] += (sun - o.sun[e]) * k; o.sky[e] += ((side * 0.55 + cube[6 + q] * 0.25) * K + 0.02 - o.sky[e]) * k; o.ground[e] += ((cube[9 + q] * 0.6 + side * 0.25) * K + 0.012 - o.ground[e]) * k; }
    const m = Math.max(o.sun.r + o.sky.r, o.sun.g + o.sky.g); if (m > 1.15) { const f = 1.15 / m; o.sun.multiplyScalar(f); o.sky.multiplyScalar(f); }      // nobody glows under a bright lamp
  };
  const roomAt = (x, y, z) => { const inn = i => { const r = M.rooms[i], b = r.b; return x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && y >= r.y - 0.3 && y <= r.y + r.h + 0.3; }; if (cur >= 0 && inn(cur)) return cur; for (let i = 0; i < M.rooms.length; i++) if (inn(i)) return i; return cur; };
  const show = () => { dirty = false; const v = cur >= 0 ? vis[cur] : null; rooms.forEach((l, i) => { const on = !v || v[i] === 1; for (const m of l) m.visible = on; }); for (const p of panels) { const on = !v || v[p.r[0]] === 1 || v[p.r[1]] === 1; for (const k of 'abc') if (p[k]) p[k].visible = on && p.s === k; } };
  const out = { def, group, boxes, baked, mat, u, id, fog: null, panels, lightAt: light,
    setPanel(i, s) { panels[i].s = s; dirty = true; },
    flash(x, y, z, k) { const f = u.uFl.value; f.set(x, y, z, Math.max(f.w, k)); },
    tick(t, cam, dt = 0.016) { u.uT.value = t % 1000; u.uFl.value.w *= Math.exp(-dt * 26); if (cam) { const c = roomAt(cam.position.x, cam.position.y, cam.position.z); if (c !== cur || dirty) { cur = c; show(); } } },
    lightRig(r, dt) { const q = r.u; let o = r.il; const n = !o; if (n) { o = r.il = { dir: new THREE.Vector3(0, 1, 0), sun: new THREE.Color(), sky: new THREE.Color(), ground: new THREE.Color() }; q.uSunD.value = o.dir; q.uSun.value = o.sun; q.uSky.value = o.sky; q.uGround.value = o.ground; } const p = r.root.position; light(o, p.x, p.y, p.z, n ? 1 : Math.min(1, dt * 7)); },
    dispose() { group.removeFromParent(); }, enter(sc) { sc.background = fog.clone().multiplyScalar(u.uK.value); sc.fog = null; sc.environment = null; setCharLight({ grit: 1, dir: [0.3, 0.9, 0.3], sun: [0.8, 0.8, 0.8], sky: [0.4, 0.42, 0.46], ground: [0.16, 0.16, 0.16], fog: [fog.r * u.uK.value, fog.g * u.uK.value, fog.b * u.uK.value], fogD: 0.005 }); } };
  scene.add(group); out.enter(scene);
  fetchIndoor(id, low).then(([buf, lm, rf, sg, [cl, nr]]) => {
    u.uLM.value = lm; u.uRf.value = rf; u.uSg.value = sg; u.uCol.value = cl; u.uNor.value = nr;
    for (const c of M.chunks) { const n = c[10], m = new THREE.Mesh(geometryFrom(buf, M, c), n.startsWith('#s') ? sign : n.startsWith('#g') ? glass : mat); m.matrixAutoUpdate = false; group.add(m); if (n[0] === '#') { m.renderOrder = n[1] === 's' ? 1 : 3; rooms[idx[n.replace(/^#(sign|glass)/, '')]].push(m); } else if (n in idx) rooms[idx[n]].push(m); else { const p = panels[+n.slice(1, -1)]; p[n.slice(-1)] = m; } }
    dirty = true; show(); baked.ready = true; baked.onReady?.();
  });
  return out;
}
// strip lights and grey walls for the gun and hands to reflect
let env = null; export function stripEnv(renderer) {
  if (env) return env; const s = new THREE.Scene(), b = (c, k, x, y, z, w, h, d, side) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side || THREE.FrontSide })); m.position.set(x, y, z); s.add(m); };
  b(0x565d64, 0.42, 0, 0, 0, 16, 7, 22, THREE.BackSide); b(0x30353a, 0.35, 0, -3.3, 0, 16, 0.2, 22); for (const x of [-4.5, 0, 4.5]) b(0xeaf4ff, 11, x, 3.3, 0, 0.35, 0.1, 15); for (const [x, z] of [[-7.7, -6], [7.7, -3], [-7.7, 5], [7.7, 8]]) b(0xdff0ff, 6, x, 0, z, 0.1, 4.6, 0.22); b(0x5fd8ff, 3, 0, 1.2, -10.8, 6, 0.2, 0.1); b(0x22272b, 0.4, -4, -1.6, -8, 3, 4, 2); b(0x22272b, 0.4, 5, -1.4, 6, 2, 4, 3); const g = new THREE.PMREMGenerator(renderer); env = g.fromScene(s, 0.015).texture; g.dispose(); return env;
}
