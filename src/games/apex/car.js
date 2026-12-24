// Every car on the grid, drawn as instances: one near version, one far version, each a handful of draws
// however many cars there are. Paint is a real two-layer finish: flake underneath, clear coat on top.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SKY, LAMPS, shadowVS, shadowFS } from './shaders.js';
import { tex } from './scene.js';
import { SPEC } from './physics.js';

const VS = `attribute vec4 iA, iB, iC; attribute vec4 iL; varying vec4 vA, vB; varying vec3 vCc, vL, vW, vN, vO; varying vec2 vU; varying float vX;
void main(){ vA = iA; vB = iB; vCc = iC.rgb; vL = iL.rgb; vX = iL.a; vU = uv; vO = position; vec3 P = position;
#ifdef HANDS
  { float k = smoothstep(0.20, 0.32, -P.z) * (1.0 - smoothstep(0.40, 0.43, -P.z)) * (1.0 - smoothstep(0.185, 0.20, abs(P.x))) * step(0.44, P.y) * step(P.y, 0.64); if (k > 0.0) { vec3 h = vec3(0.0, 0.565, -0.372), ax = vec3(0.0, 0.375, 0.927), q = P - h; float a = iC.w * 5.2 * k, c = cos(a), s = sin(a); P = h + q * c + cross(ax, q) * s + ax * dot(ax, q) * (1.0 - c); } }
#endif
  vec4 w = instanceMatrix * vec4(P, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const HEAD = `varying vec4 vA, vB; varying vec3 vCc, vL, vW, vN, vO; varying vec2 vU; varying float vX; uniform sampler2D uA, uM; uniform vec3 uAmb; ${SKY} ${LAMPS}
#ifdef CUBE
uniform samplerCube uEnv; vec3 envS(vec3 r, float l){ vec3 c = skyAt(vec3(r.x, abs(r.y) + 0.01, r.z), l + 2.0); return r.y < 0.0 ? vL * 0.055 : c; }
vec3 env(vec3 r, float l){ vec3 c = textureLod(uEnv, vec3(-r.x, r.yz), min(l, 4.0)).rgb; return l > 2.5 ? mix(c, envS(r, l), smoothstep(2.5, 4.5, l) * 0.9) : c; }
#else
vec3 env(vec3 r, float l){ vec3 c = skyAt(vec3(r.x, abs(r.y) + 0.01, r.z), l + 2.0); return r.y < 0.0 ? vL * 0.055 : c; }
#endif
float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }`;
const LIT = `
  float nv = max(dot(N, V), 0.03); vec3 up = vL * (0.5 + 0.5 * N.y), dn = vL * 0.075 * (0.5 - 0.5 * N.y); vec3 irr = (up * (0.62 + 0.38 * max(N.y, 0.0)) + dn) * ao; vec3 R = reflect(-V, N); vec3 dif = alb * (1.0 - metal) * irr, spc = vec3(0.0), coat = vec3(0.0); vec3 F0 = mix(vec3(0.04), alb, metal); vec3 nx = dFdx(N), ny = dFdy(N); float sa = min((dot(nx, nx) + dot(ny, ny)) * 0.5, 0.12), a = sqrt(max(rough * rough * rough * rough, 0.0009) + sa), ca = sqrt(0.0003 + sa);
#if NL > 0
  for (int i = 0; i < NL; i++) { vec3 L = uLamp[i].xyz - vW; float l2 = dot(L, L); L *= inversesqrt(l2); float nl = max(dot(N, L), 0.0), E = uLamp[i].w * nl / l2; vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0), fr = pow(1.0 - vh, 5.0); dif += alb * (1.0 - metal) * E * 0.10 * ao; spc += (F0 + (1.0 - F0) * fr) * min(ggx(nh, a), 40.0) * E * 0.25 / (nv * 0.7 + 0.2) * ao; coat += vec3((0.04 + 0.96 * fr) * min(ggx(nh, ca), 180.0) * E * 0.10); } spc *= uLampC; coat *= uLampC;
#endif
  if (uSunC.x > 0.0) { float nl = max(dot(N, uSun), 0.0) * vX; vec3 H = normalize(uSun + V); float nh = max(dot(N, H), 0.0), fr = pow(1.0 - max(dot(V, H), 0.0), 5.0); dif += alb * (1.0 - metal) * uSunC * nl * 0.32; spc += (F0 + (1.0 - F0) * fr) * min(ggx(nh, a), 40.0) * uSunC * nl * 0.25 / (nv * 0.7 + 0.2); coat += uSunC * nl * (0.04 + 0.96 * fr) * min(ggx(nh, ca), 180.0) * 0.12; }
  float ro = clamp(ao * 1.5 - 0.15, 0.0, 1.0);`;
const BODY = `${HEAD}
uniform sampler2D uNum; uniform float uTime;
void main(){
  vec3 A = texture2D(uA, vU).rgb, M = texture2D(uM, vU).rgb; float p = smoothstep(0.4, 0.6, M.b), ao = M.r; ao *= ao * 0.35 + 0.65; ao = mix(ao, 1.0, 0.07); vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
  float dec = A.b;
#ifdef NUMS
  { float n = vA.w, two = step(9.5, n), sd = vO.x > 0.0 ? 1.0 : -1.0; vec2 q = vec2(9.0); if (abs(vO.x) > 0.045 && vO.y > 0.55 && vO.z > 0.62 && vO.z < 1.18) q = vec2((0.92 - vO.z) * sd / 0.20, (vO.y - 0.775) / 0.20 + (vO.z - 0.92) * 0.12); else if (vO.z < -1.55 && vO.z > -2.5 && N.y > -9.0 && abs(vO.x) < 0.14) q = vec2(vO.x / 0.155, (-vO.z - 2.08) / 0.20); if (abs(q.y) < 0.5) { float w = two > 0.5 ? 0.62 : 0.0, dg = -1.0, x = 0.0; if (two > 0.5) { if (abs(q.x) < w) { dg = q.x < 0.0 ? floor(n / 10.0) : mod(n, 10.0); x = fract(q.x / w) ; } } else if (abs(q.x) < 0.42) { dg = n; x = q.x / 0.84 + 0.5; } if (dg >= 0.0) dec = max(dec, texture2D(uNum, vec2((dg + 0.12 + 0.76 * x) / 10.0, q.y + 0.5)).r * p); } }
#endif
  vec3 pt = mix(mix(vA.rgb, vB.rgb, A.r), vCc, A.g); pt = mix(pt, vec3(0.86), dec); vec3 alb = mix(A * A, pt, p); float rough = mix(M.g, 0.34, p), metal = p * max(vB.w, 0.0) * (1.0 - dec) * 0.55;
#ifdef DETAIL
  if (p < 0.5) { float tw = step(0.5, fract((vO.x + vO.y + vO.z) * 90.0)) ; alb *= 0.86 + 0.28 * tw * (1.0 - smoothstep(2.0, 7.0, length(cameraPosition - vW))); } else if (vB.w > 0.0) { float fl = h3(floor(vO * 900.0)); N = normalize(N + (vec3(h3(floor(vO * 900.0) + 1.0), h3(floor(vO * 900.0) + 2.0), fl) - 0.5) * 0.022 * (1.0 - smoothstep(1.2, 3.6, length(cameraPosition - vW)))); }
#endif
  ${LIT}
  vec3 c = dif + spc * (p > 0.5 ? 0.55 : 1.0); c += env(R, 1.5 + rough * 5.0) * (F0 + (1.0 - F0) * (1.0 - rough) * pow(1.0 - nv, 5.0)) * ro; float Fc = p * (0.04 + 0.96 * pow(1.0 - nv, 5.0)); c = c * (1.0 - Fc) + env(R, 0.0) * Fc * ro + coat * p * ro;
  if (vB.w < -0.5) { if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) > 0.5) discard; c = vec3(0.35, 0.75, 1.0) * (0.10 + 0.9 * pow(1.0 - nv, 2.0)); }
  gl_FragColor = vec4(addFog(c, vW - cameraPosition), 0.0);
}`;
const WHEEL = `${HEAD} void main(){ vec3 A = texture2D(uA, vU).rgb, M = texture2D(uM, vU).rgb; vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float ao = M.r, metal = M.b, rough = M.g; vec3 alb = vec3(A.g * A.g); alb = mix(alb, vA.rgb, A.r); alb = mix(alb, vec3(0.8), A.b * 0.9); ${LIT} vec3 c = dif + spc + env(R, 1.5 + rough * 5.0) * (F0 + (1.0 - F0) * (1.0 - rough) * pow(1.0 - nv, 5.0)) * ro; c += vec3(0.62, 0.10, 0.012) * vA.w * vA.w * step(0.4, metal) * ao * ao; gl_FragColor = vec4(addFog(c, vW - cameraPosition), 0.0); }`;
const LAMP = `${HEAD} void main(){ float on = vA.w; gl_FragColor = vec4(addFog(mix(vec3(0.05, 0.006, 0.006), vec3(9.0, 0.25, 0.12), on), vW - cameraPosition), 0.0); }`;

// eleven made-up teams, two cars each: base, first accent, second accent, metallic
export const TEAMS = [
  { name: 'Dezmos', c: ['#1d0a5e', '#b8ff14', '#07060d'], m: 1, eng: 1.0 }, { name: 'Oryx', c: ['#e9edf2', '#c8102e', '#15171c'], m: 0.2, eng: 0.985 }, { name: 'Nimbus', c: ['#0b63c9', '#ffffff', '#061833'], m: 0.8, eng: 0.98 }, { name: 'Falcata', c: ['#c4160f', '#ffd400', '#1a0505'], m: 0.5, eng: 0.975 }, { name: 'Halden', c: ['#0b5d43', '#e6d7a0', '#04150f'], m: 0.9, eng: 0.965 }, { name: 'Solara', c: ['#ff6a00', '#10131a', '#ffffff'], m: 0.1, eng: 0.96 }, { name: 'Vantor', c: ['#17191e', '#00d5e0', '#2c3038'], m: 0.9, eng: 0.95 }, { name: 'Kestrel', c: ['#f2c200', '#0a0c10', '#6e5600'], m: 0.2, eng: 0.94 }, { name: 'Aurelis', c: ['#e84a9a', '#1a1f3d', '#ffffff'], m: 0.4, eng: 0.93 }, { name: 'Tarn', c: ['#7f8a96', '#ff5a2a', '#1a1e23'], m: 1, eng: 0.92 }, { name: 'Marid', c: ['#0a1b4d', '#ff3d3d', '#e8edf5'], m: 0.6, eng: 0.91 },
];
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const Z = new THREE.Matrix4().makeScale(0, 0, 0), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(1, 1, 1), e0 = new THREE.Euler();

export class Cars {
  constructor(world, renderer, Q) { this.W = world; this.r = renderer; this.Q = Q; this.max = 22; this.list = []; this.root = new THREE.Matrix4(); }
  async load() {
    const Q = this.Q, low = Q.level === 'low', hi = Q.level === 'high', P = '../gp/', gl = new GLTFLoader(), get = f => gl.loadAsync(P + f); const an = low ? 2 : 6, t = (f, o) => tex(f, { flip: false, an, ...o });
    const [g0, g1, a0, m0, w0, x0, a1, m1, w1, x1, num, sh] = await Promise.all([get('lod0.glb'), get('lod1.glb'), t('lod0_a.webp'), t('lod0_m.webp'), t('lod0_wa.webp'), t('lod0_wm.webp'), t('lod1_a.webp'), t('lod1_m.webp'), t('lod1_wa.webp'), t('lod1_wm.webp'), tex('digits.webp', { an, flip: false }), tex('shadow.webp')]);
    if (hi) { this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam6 = new THREE.CubeCamera(0.8, 1800, this.cube); this.face = 0; }
    const def = { ...(hi ? { CUBE: 1 } : {}) }, mat = (fs, u, d = {}) => this.W.mk(VS, fs, { uEnv: { value: this.cube?.texture || null }, uNum: { value: num }, ...u }, { defines: { NL: this.W.NL, ...(low ? {} : { DETAIL: 1 }), ...def, ...d } });
    this.sets = [g0, g1].map((g, l) => {
      const [A, M, WA, WM] = l ? [a1, m1, w1, x1] : [a0, m0, w0, x0], body = mat(BODY, { uA: { value: A }, uM: { value: M } }, l ? {} : { NUMS: 1, HANDS: 1 }), wheel = mat(WHEEL, { uA: { value: WA }, uM: { value: WM } }), lamp = mat(LAMP, { uA: { value: A }, uM: { value: M } }), S = {}; body.defines.LOD = l;
      g.scene.updateMatrixWorld(true); g.scene.traverse(o => {
        if (!o.isMesh) return; const n = o.name, geo = o.geometry; const T = o.matrixWorld.clone(); const piv = ['Flap', 'SteeringWheel', 'Screen'].includes(n); for (const k of ['position', 'normal', 'uv']) { const a = geo.attributes[k], n = a.itemSize, f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let q = 0; q < n; q++) f[i * n + q] = a.getComponent(i, q); geo.setAttribute(k, new THREE.BufferAttribute(f, n)); } if (!piv) geo.applyMatrix4(T); else { const pv = PIV[n].clone(), Q4 = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(); T.decompose(P3, Q4, S3); const base = new THREE.Matrix4().compose(pv, Q4, v1); geo.applyMatrix4(base.clone().invert().multiply(T)); T.copy(base); } const im = new THREE.InstancedMesh(geo, n.startsWith('Wheel') ? wheel : n === 'RainLight' || n === 'Screen' ? lamp : body, n.startsWith('Wheel') ? this.max * 2 : this.max); im.frustumCulled = false; im.matrixAutoUpdate = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const N = im.count; for (const [k, sz] of [['iA', 4], ['iB', 4], ['iC', 4], ['iL', 4]]) { const at = new THREE.InstancedBufferAttribute(new Float32Array(N * sz), sz); at.setUsage(THREE.DynamicDrawUsage); im[k] = at; }
        im.geometry = geo.clone(); for (const k of ['iA', 'iB', 'iC', 'iL']) im.geometry.setAttribute(k, im[k]); im.count = 0; im.base = piv ? T : null; S[n] = im; this.W.scene.add(im);
      }); return S;
    });
    const sg = new THREE.PlaneGeometry(3.2, 7.0); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, -0.1); const sm = this.shadow = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ vertexShader: shadowVS, fragmentShader: shadowFS, uniforms: { uT: { value: sh } }, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), this.max * 4); sm.aS = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 16), 4); sm.geometry.setAttribute('aS', sm.aS); sm.frustumCulled = false; sm.matrixAutoUpdate = false; sm.renderOrder = 6; this.W.scene.add(sm);
    // the screen on the steering wheel, redrawn a few times a second while you can see it
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; this.dc = cv.getContext('2d'); this.dt = new THREE.CanvasTexture(cv); this.dt.colorSpace = THREE.SRGBColorSpace; const dash = this.dash = new THREE.Mesh(new THREE.PlaneGeometry(0.106, 0.053), new THREE.ShaderMaterial({ uniforms: { t: { value: this.dt } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb; gl_FragColor = vec4(c * 1.1 + 0.004, 0.0); }', toneMapped: false })); dash.matrixAutoUpdate = false; dash.matrixWorldAutoUpdate = false; dash.visible = false; this.W.scene.add(dash);
    return this;
  }
  drawDash(sim, o) {
    const g = this.dc, k = Math.max(0, Math.min(1, (sim.rpm - 7000) / 4900)), n = Math.round(k * 15), F = 'Chakra Petch, Saira, sans-serif'; g.fillStyle = '#05060a'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 15; i++) { g.fillStyle = i < n ? (i < 5 ? '#33e06f' : i < 10 ? '#ff3b3b' : '#7a7dff') : '#15171f'; g.beginPath(); g.arc(16 + i * 16, 11, 5.6, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b8ff14'; g.font = `800 84px ${F}`; g.fillText(o.gear, 128, 76); g.fillStyle = '#fff'; g.font = `700 34px ${F}`; g.fillText(Math.round(sim.speed * 3.6), 46, 50); g.fillText('P' + o.pos, 210, 50); g.font = `600 22px ${F}`; g.fillStyle = o.delta == null ? '#8a90a0' : o.delta < 0 ? '#33e06f' : '#ff6a6a'; g.fillText(o.delta == null ? o.lap : (o.delta < 0 ? '' : '+') + o.delta.toFixed(2), 210, 84); g.fillStyle = '#ffd12e'; g.fillRect(14, 104, 64 * sim.ers, 10); g.strokeStyle = '#3a3f4d'; g.strokeRect(14, 104, 64, 10); g.fillStyle = sim.drs > 0.5 ? '#33e06f' : '#1a1d26'; g.fillRect(178, 102, 64, 16); g.fillStyle = sim.drs > 0.5 ? '#000' : '#666c7a'; g.font = `700 14px ${F}`; g.fillText('DRS', 210, 111); this.dt.needsUpdate = true;
  }
  // a car's fixed look
  add(team, num, comp = '#ffd12e') { const t = TEAMS[team % TEAMS.length], c = { team: t, num, base: lin(t.c[0]), a1: lin(t.c[1]), a2: lin(t.c[2]), m: t.m, comp: lin(comp), x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, heave: 0, steer: 0, spinF: 0, spinR: 0, drs: 0, brake: 0, glow: 0, rain: 0, hide: false, near: false, s: 0, lat: 0, L: [1, 1, 1], sunK: 1, vis: true }; this.list.push(c); return c; }
  clear() { this.list.length = 0; }
  setPaint(c, team) { const t = TEAMS[team % TEAMS.length]; c.team = t; c.base = lin(t.c[0]); c.a1 = lin(t.c[1]); c.a2 = lin(t.c[2]); c.m = t.m; }
  // write every instance for this frame
  update(cam, dt) {
    const T = this.W.T, low = this.Q.level === 'low', nearD = low ? 0 : this.Q.level === 'high' ? 3600 : 700, S = this.sets, cnt = [{}, {}], sm = this.shadow; let ns = 0; const mR = _m[0], mL = _m[1], mB = _m[2], mW = _m[3], L3 = [0, 0, 0], sun = this.W.u.uSunC.value.x > 0, lampOn = this.W.u.uOn.value;
    const put = (set, l, name, m, c, a, tint) => { const im = set[name]; if (!im) return; const i = cnt[l][name] = (cnt[l][name] ?? -1) + 1; if (i >= im.instanceMatrix.count) return; im.setMatrixAt(i, m); im.iA.array.set(a || c.a4, i * 4); im.iB.array.set(c.b4, i * 4); im.iC.array.set(c.c4, i * 4); im.iL.array.set(c.l4, i * 4); };
    for (const c of this.list) {
      const dx = c.x - cam.position.x, dz = c.z - cam.position.z, d2 = dx * dx + dz * dz; if (c.hide || d2 > 1.4e6) continue; const l = c.near || d2 < nearD ? 0 : 1, set = S[l];
      this.W.lightAt(c.s, c.lat, L3); const k = Math.min(1, dt * 14); for (let i = 0; i < 3; i++) c.L[i] += (L3[i] - c.L[i]) * k; const sk = sun ? Math.max(0, Math.min(1, (L3[0] / this.W.lmScale - 0.52) / 0.25)) : 0; c.sunK += (sk - c.sunK) * k; c.l4 ||= [0, 0, 0, 0]; const am = sun ? 0.62 : 0.80; c.l4[0] = c.L[0] * am; c.l4[1] = c.L[1] * am; c.l4[2] = c.L[2] * am; c.l4[3] = c.sunK; c.a4 = [...c.base, c.num]; c.b4 = [...c.a1, c.m]; c.c4 = [...c.a2, c.steer]; c.w4 = [...c.comp, c.glow];
      // road slope under the car
      const y0 = c.y, s = c.s, sl = (T.get(T.y, s + 1.7) - T.get(T.y, s - 1.7)) / 3.4, bk = T.get(T.bank, s); q0.setFromEuler(e0.set(-sl, c.h, -bk * 1.0, 'YXZ')); mR.compose(v0.set(c.x, y0, c.z), q0, v1); mR.multiply(ROT);
      mL.compose(v0.set(0, c.heave, 0), q0.setFromEuler(e0.set(-c.pitch, 0, -c.roll, 'XYZ')), v1); mB.multiplyMatrices(mR, mL);
      put(set, l, 'Car', mB, c); if (!l) { mW.copy(set.Flap.base); _m[4].makeRotationX(c.drs * 0.62); mW.multiply(_m[4]); _m[4].multiplyMatrices(mB, mW); put(set, l, 'Flap', _m[4], c); put(set, l, 'Visor', mB, c); _m[4].multiplyMatrices(mB, set.SteeringWheel.base); _m[5].makeRotationZ(c.steer * 5.2); _m[4].multiply(_m[5]); put(set, l, 'SteeringWheel', _m[4], c); if (c.player && this.dash) { this.dash.matrix.multiplyMatrices(_m[4], DASH); this.dash.matrixWorld.copy(this.dash.matrix); } }
      put(set, l, 'RainLight', mB, c, [0, 0, 0, c.rain]);
      for (let i = 0; i < 4; i++) { const f = i < 2, r = i % 2 === 0, X = f ? 0.80 : 0.755, zz = f ? -1.70 : 1.70; q0.setFromEuler(e0.set((f ? c.spinF : c.spinR) * (r ? -1 : 1), (f ? c.steer : 0) + (r ? 0 : Math.PI), 0, 'YXZ')); mW.compose(v0.set(r ? X : -X, 0.355, zz), q0, v1); _m[4].multiplyMatrices(mR, mW); put(set, l, f ? 'WheelF' : 'WheelR', _m[4], c, c.w4); }
      // contact shadow, plus one leaning away from each of the two nearest lamps
      if (d2 < 40000) { _m[4].copy(mR); sm.setMatrixAt(ns, _m[4]); sm.aS.setX(ns++, sun ? 0.55 + 0.40 * c.sunK : 0.80); const U = this.W.u.uLamp.value, two = sun ? 1 : lampOn ? Math.min(2, this.W.NL) : 0; for (let i = 0; i < two && ns < this.max * 4; i++) { let ax, az, k2, st; if (sun) { const s3 = this.W.u.uSun.value; ax = -s3.x / s3.y; az = -s3.z / s3.y; k2 = 0.55 * c.sunK; st = 0.42; } else { const u = U[i]; if (!u.w) continue; ax = (c.x - u.x) / (u.y - c.y); az = (c.z - u.z) / (u.y - c.y); k2 = 0.40; st = 0.42; } _m[5].makeTranslation(ax * st, 0.004, az * st); _m[5].multiply(mR); sm.setMatrixAt(ns, _m[5]); sm.aS.setX(ns++, k2); } }
    }
    for (let l = 0; l < 2; l++) for (const n in S[l]) { const im = S[l][n], k = (cnt[l][n] ?? -1) + 1; im.count = k; im.visible = k > 0; if (k) { im.instanceMatrix.needsUpdate = true; for (const a of ['iA', 'iB', 'iC', 'iL']) im[a].needsUpdate = true; } }
    sm.count = ns; sm.visible = ns > 0; sm.instanceMatrix.needsUpdate = true; sm.aS.needsUpdate = true;
  }
  // reflections: what's really around the car, a couple of cube faces a frame
  reflect(c, faces = 2) {
    if (!this.cube) return; const r = this.r, C = this.cam6, W = this.W, was = c.hide; if (C.coordinateSystem !== r.coordinateSystem) { C.coordinateSystem = r.coordinateSystem; C.updateCoordinateSystem(); }
    const hid = [this.shadow, ...Object.values(this.sets[0])].map(o => [o, o.visible]); hid.forEach(([o]) => { o.visible = false; }); for (let i = 0; i < faces; i++) { const f = this.face; this.face = (f + 1) % 6; if (f === 0) { C.position.set(c.x, c.y + 0.95, c.z); C.updateMatrix(); C.updateMatrixWorld(true); } this.cube.texture.generateMipmaps = this.face === 0; const cam = C.children[f]; r.setRenderTarget(this.cube, f); r.render(W.scene, cam); } r.setRenderTarget(null); hid.forEach(([o, v]) => { o.visible = v; });
  }
}
const DASH = new THREE.Matrix4().makeTranslation(0, 0.012, 0.0160), PIV = { Flap: new THREE.Vector3(0, 0.905, 2.478), SteeringWheel: new THREE.Vector3(0, 0.565, -0.372), Screen: new THREE.Vector3(0, 0.565, -0.372) }; const _m = Array.from({ length: 6 }, () => new THREE.Matrix4()), ROT = new THREE.Matrix4().makeRotationY(Math.PI);     // the model faces -z, headings point +z
