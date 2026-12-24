// The agents: vertex-coloured characters posed on the CPU by a small custom animator.
// Every bone keeps a model-space rotation (how far it has turned from the T-pose), so clips can be
// layered freely: legs turn towards the way you run, the chest and head follow the aim, and the arms
// are solved onto whatever gun is held. One draw call per character, no textures.
import * as THREE from 'three';

const base = new URL('../rift/', location.href).href;
let meta = null, clips = null; const geos = new Map(), loading = new Map();
export let ready = false;
const NB = 22, B = {};
const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export async function loadChars(ids, onProgress) {
  if (!meta) {
    const [m, c] = await Promise.all([fetch(base + 'chars.json').then(r => r.json()), fetch(base + 'clips.bin').then(r => r.arrayBuffer())]);
    meta = m; clips = {}; m.bones.forEach((n, i) => { B[n] = i; });
    for (const [n, [o, k, t]] of Object.entries(m.clips)) clips[n] = { q: new Int16Array(c, o, k * NB * 4), o: new Int16Array(c, o + k * NB * 8, k * 3), k, t, n };
  }
  let done = 0; const list = ids.flatMap(i => [i + '_lo', i]);
  await Promise.all(list.map(n => load(n).then(() => onProgress?.(++done / list.length))));
  ready = true; return true;
}
function load(n) {
  if (loading.has(n)) return loading.get(n);
  const p = fetch(base + n + '.bin').then(r => r.arrayBuffer()).then(b => {
    const lo = n.endsWith('_lo'), a = meta.agents[lo ? n.slice(0, -3) : n], [v, i] = a[lo ? 'lo' : 'hi'], g = new THREE.BufferGeometry();
    g.setAttribute('aP', new THREE.BufferAttribute(new Int16Array(b, 0, v * 4), 4)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(b, v * 8, v * 4), 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(b, v * 12, v * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, v * 16, i), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6); geos.set(n, g); return g;
  });
  loading.set(n, p); return p;
}

// light shared by every character; each map sets it once
export const LIGHT = { dir: new THREE.Vector3(0.4, 0.8, 0.45).normalize(), sun: new THREE.Color(1.9, 1.75, 1.5), sky: new THREE.Color(0.75, 0.85, 1.05), ground: new THREE.Color(0.42, 0.38, 0.34), fog: new THREE.Color(0xbcd8ee), fogD: { value: 0 }, exposure: { value: 1 }, grit: { value: 0 } };
export function setCharLight(o) { if (o.dir) LIGHT.dir.set(...o.dir).normalize(); for (const k of ['sun', 'sky', 'ground', 'fog']) if (o[k] !== undefined) Array.isArray(o[k]) ? LIGHT[k].setRGB(...o[k]) : LIGHT[k].set(o[k]); if (o.fogD !== undefined) LIGHT.fogD.value = o.fogD; LIGHT.grit.value = o.grit || 0; }
const SKIN = `attribute vec4 aP, aN, aC; uniform vec4 uB[44];
vec3 qr(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`;
const VS = `${SKIN}
varying vec3 vC, vN, vV, vW; varying float vG;
void main(){
  vec3 p = aP.xyz * 0.000125; float b1 = floor(aP.w / 32.0), b0 = aP.w - b1 * 32.0; int i = int(b0 + 0.5) * 2, j = int(b1 + 0.5) * 2; float w = aN.w;
  vec3 a = qr(uB[i], p) + uB[i+1].xyz, b = qr(uB[j], p) + uB[j+1].xyz; vec3 n = normalize(mix(qr(uB[j], aN.xyz), qr(uB[i], aN.xyz), w));
  vec4 W = modelMatrix * vec4(mix(b, a, w), 1.0); vN = mat3(modelMatrix) * n; vW = W.xyz; vV = cameraPosition - W.xyz; vC = aC.rgb * aC.rgb; vG = aC.a;
  gl_Position = projectionMatrix * viewMatrix * W;
}`;
const FS = `uniform vec3 uSunD, uSun, uSky, uGround, uTeam, uFog, uTint; uniform float uLit, uRim, uFogD, uFade, uGrit; varying vec3 vC, vN, vV, vW; varying float vG;
void main(){
  vec3 n = normalize(vN), v = normalize(vV); if (uFade < 1.0 && fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00584)))) > uFade) discard;
  float d = dot(n, uSunD), wrap = smoothstep(-0.12, 0.42, d) * uLit, glow = vG > 0.5 ? (vG - 0.5) * 2.0 : 0.0, gl = vG > 0.5 ? 0.0 : vG * 2.0;
  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5), K = mix(vC, vec3(dot(vC, vec3(0.3, 0.55, 0.15))), uGrit * 0.42) * (1.0 - uGrit * 0.14); vec3 c = K * (amb + uSun * wrap);
  vec3 h = normalize(uSunD + v); float sp = pow(max(dot(n, h), 0.0), 8.0 + 90.0 * gl) * (0.06 + 0.7 * gl * gl) * uLit; c += uSun * sp;
  float f = 1.0 - max(dot(n, v), 0.0); f = f * f * f; c += (uSky * (0.18 + 0.22 * gl) * (0.4 + 0.6 * max(n.y + 0.3, 0.0)) + uTeam * uRim) * f; c += vC * glow * 2.6; c = mix(c, uTint, 0.0);
  float D = length(vV); c = mix(uFog, c, exp(-D * D * uFogD * uFogD)); gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const MAT = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: {} });
const DEPTH = `${SKIN} varying vec2 vZ;
void main(){ vec3 p = aP.xyz * 0.000125; float b1 = floor(aP.w / 32.0), b0 = aP.w - b1 * 32.0; int i = int(b0 + 0.5) * 2, j = int(b1 + 0.5) * 2; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(mix(qr(uB[j], p) + uB[j+1].xyz, qr(uB[i], p) + uB[i+1].xyz, aN.w), 1.0); vZ = gl_Position.zw; }`;
const DFS = `varying vec2 vZ; const vec3 pf = vec3(16777216., 65536., 256.); void main(){ float z = 0.5 * vZ.x / vZ.y + 0.5; vec4 r = vec4(fract(z * pf), z); r.yzw -= r.xyz / 256.; gl_FragColor = r * (256. / 255.); }`;

const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(10,14,30,.62)'); g.addColorStop(.55, 'rgba(10,14,30,.34)'); g.addColorStop(1, 'rgba(10,14,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }), blobGeo = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2);
const TEAM = { a: new THREE.Color(0x2f9bff), b: new THREE.Color(0xff3b4e) };

export function makeChar(agent, side, { shadow = false } = {}) {
  const id = meta.agents[agent.id] ? agent.id : 'volt', J = meta.agents[id].J, uB = new Float32Array(176), root = new THREE.Group();
  const u = { uB: { value: uB }, uSunD: { value: LIGHT.dir }, uSun: { value: LIGHT.sun }, uSky: { value: LIGHT.sky }, uGround: { value: LIGHT.ground }, uFog: { value: LIGHT.fog }, uFogD: LIGHT.fogD, uGrit: LIGHT.grit, uLit: { value: 1 }, uTeam: { value: TEAM[side] || TEAM.a }, uRim: { value: side === 'b' ? 1.5 : 0.35 }, uFade: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  const mat = MAT.clone(); mat.uniforms = u; const mesh = new THREE.Mesh(geos.get(id + '_lo'), mat); mesh.frustumCulled = false; root.add(mesh); if (!mesh.geometry.index) load(id + '_lo').then(g => { mesh.geometry = g; load(id); });
  if (shadow) { mesh.castShadow = true; mesh.customDepthMaterial = new THREE.ShaderMaterial({ vertexShader: DEPTH, fragmentShader: DFS, uniforms: { uB: u.uB } }); }
  const blob = new THREE.Mesh(blobGeo, blobMat); blob.position.y = 0.03; blob.renderOrder = 1; root.add(blob);
  const gunHold = new THREE.Group(); root.add(gunHold);
  const rig = { root, mesh, blob, gunHold, gun: null, glb: true, id, J, u, q: new Float32Array(NB * 4), p: new Float32Array(NB * 3), pel: [0, 0, 0], cur: 'idle', t: 0, prev: null, pt: 0, f: 1, fd: 0.15, lean: 0, hipYaw: 0, wasAir: false, landT: 0, act: null, actT: 0, deadT: -1, carry: 0, kick: 0, ph: J[0][1], flinch: 0, lod: 1 };
  return rig;
}
export const setLod = (rig, near) => { if (rig.lod !== (near ? 0 : 1)) { const g = geos.get(near ? rig.id : rig.id + '_lo'); if (g) { rig.lod = near ? 0 : 1; rig.mesh.geometry = g; } } };

// ---------------------------------------------------------------- clip sampling
const A = new Float32Array(NB * 4), A2 = new Float32Array(NB * 4), Oa = [0, 0, 0], Ob = [0, 0, 0];
function sample(c, t, loop, out, off) {
  const n = c.k - 1; let x = t / c.t * n; x = loop ? ((x % n) + n) % n : Math.min(n, Math.max(0, x)); const i = Math.min(n - 1, x | 0), f = x - i, q = c.q, a = i * 88, b = a + 88, g = (1 - f) * 3.0518509e-5, h = f * 3.0518509e-5;
  for (let k = 0; k < 88; k++) out[k] = q[a + k] * g + q[b + k] * h;
  const o = c.o, d = i * 3; for (let k = 0; k < 3; k++) off[k] = (o[d + k] * (1 - f) + o[d + 3 + k] * f) / 8000;
}
function mixInto(a, b, w, i0 = 0, i1 = NB) { for (let i = i0 * 4; i < i1 * 4; i += 4) { const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -w : w, u = 1 - w; a[i] = a[i] * u + b[i] * s; a[i + 1] = a[i + 1] * u + b[i + 1] * s; a[i + 2] = a[i + 2] * u + b[i + 2] * s; a[i + 3] = a[i + 3] * u + b[i + 3] * s; } }
// left-multiply bone i by yaw (about y) then pitch (about x)
function turn(q, i, yaw, pitch, roll = 0) {
  i *= 4; let x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3], c, s, a, b, d, e;
  if (roll) { c = Math.cos(roll / 2); s = Math.sin(roll / 2); a = c * x - s * y; b = c * y + s * x; d = c * z + s * w; e = c * w - s * z; x = a; y = b; z = d; w = e; }
  if (pitch) { c = Math.cos(pitch / 2); s = Math.sin(pitch / 2); a = c * x + s * w; b = c * y - s * z; d = c * z + s * y; e = c * w - s * x; x = a; y = b; z = d; w = e; }
  if (yaw) { c = Math.cos(yaw / 2); s = Math.sin(yaw / 2); a = c * x + s * z; b = c * y + s * w; d = c * z - s * x; e = c * w - s * y; x = a; y = b; z = d; w = e; }
  q[i] = x; q[i + 1] = y; q[i + 2] = z; q[i + 3] = w;
}
const LOOP = { idle: 1, walk: 1, jog: 1, sprint: 1, cidle: 1, cwalk: 1, air: 1, slide: 1, dance: 1, fold: 1 };
const PACE = { walk: 1.65, jog: 4.6, sprint: 7.2, cwalk: 1.5 };      // metres a second the clip was made for
function play(r, n, fade = 0.15, at = 0) { if (r.cur === n) return; r.prev = r.cur; r.pt = r.t; r.cur = n; r.t = at; r.f = 0; r.fd = fade; }
export function doAction(r, n, dur) { if (!clips[n]) return; r.act = n; r.actT = 0; r.actD = dur || clips[n].t; }
export function stopAction(r) { r.act = null; }

const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** s: p, yaw, pitch, speed, move (angle of travel relative to where you look), crouch, sprint, slide, air, vy, dead, reload, swing, glide, emote, gun kind */
export function animateChar(r, s, dt) {
  const q = r.q, J = r.J;
  r.root.position.set(s.p[0], s.p[1], s.p[2]); r.root.rotation.y = s.yaw;
  // ---- which clip
  let rate = 1;
  if (s.dead) { if (r.deadT < 0) { r.deadT = 0; play(r, 'death', 0.1, 0.25); r.act = null; } r.deadT += dt; rate = 1.7; }
  else {
    if (r.deadT >= 0) { r.deadT = -1; r.cur = 'idle'; r.f = 1; r.prev = null; }
    if (s.emote) play(r, s.emote, 0.2);
    else if (s.mantle > 0) { play(r, 'mantle', 0.07); rate = 1.6; }
    else if (s.slide) play(r, 'slide', 0.12);
    else if (s.glide) play(r, 'air', 0.2);
    else if (s.air) { r.airT = (r.airT || 0) + dt; if (r.airT > 0.06 || s.vy > 3) play(r, 'air', 0.14); }
    else {
      if (r.airT > 0.35) r.landT = 0.22; r.airT = 0;
      const v = s.speed, n = s.crouch ? (v > 0.4 ? 'cwalk' : 'cidle') : v < 0.4 ? 'idle' : s.sprint ? 'sprint' : v < 2.6 ? 'walk' : 'jog';
      play(r, n, 0.16, PACE[n] && PACE[r.cur] ? r.t / clips[r.cur].t * clips[n].t : 0); if (PACE[n]) rate = Math.min(2.6, v / PACE[n]) * (n === 'jog' ? 0.92 : 1);
    }
  }
  r.landT = Math.max(0, r.landT - dt);
  // hips turn towards the way you run; past 100 degrees you backpedal instead
  let my = s.dead || s.emote || s.air || s.slide || s.speed < 0.4 ? 0 : s.move || 0, back = false; if (Math.abs(my) > 1.75) { my -= Math.sign(my) * Math.PI; back = true; }
  r.hipYaw = damp(r.hipYaw, s.slide ? 0 : my, 12, dt); r.t += dt * rate * (back ? -1 : 1);
  sample(clips[r.cur], r.t, LOOP[r.cur], q, Oa);
  if (r.f < 1) { r.f = Math.min(1, r.f + dt / r.fd); if (r.prev) { r.pt += dt; sample(clips[r.prev], r.pt, LOOP[r.prev], A, Ob); const w = 1 - ss(r.f); mixInto(q, A, w); for (let k = 0; k < 3; k++) Oa[k] += (Ob[k] - Oa[k]) * w; } }
  if (r.landT > 0) { const k = Math.sin(r.landT / 0.22 * Math.PI) * 0.12; Oa[1] -= k; }
  r.mesh.rotation.x = s.dive ? -1.15 : 0; r.mesh.position.set(0, s.dive ? 0.9 : 0, s.dive ? 0.8 : 0); const free = s.dead || s.emote || r.cur === 'mantle', hy = r.hipYaw;
  if (hy) { for (let i = 14; i < NB; i++) turn(q, i, hy, 0); turn(q, 0, hy, 0); turn(q, 1, hy * 0.6, 0); turn(q, 2, hy * 0.25, 0); const c = Math.cos(hy), n = Math.sin(hy), x = Oa[0]; Oa[0] = c * x + n * Oa[2]; Oa[2] = c * Oa[2] - n * x; }
  // ---- upper body: steadier than the clip, facing where you aim
  let armsFree = free, actW = 0;
  if (!free) {
    const st = s.sprint || s.slide ? 0.3 : 0.62, P = s.pitch, bend = s.slide ? -0.3 : s.crouch ? 0 : s.sprint ? 0.1 : 0.05;
    for (let i = 1; i < 14; i++) { const w = i < 2 ? st * 0.5 : st, o = i * 4, k = q[o + 3] < 0 ? -1 : 1; q[o] *= 1 - w; q[o + 1] *= 1 - w; q[o + 2] *= 1 - w; q[o + 3] = q[o + 3] * (1 - w) + w * k; }
    r.kick = Math.max(0, r.kick - dt * 6); r.flinch = Math.max(0, r.flinch - dt * 5); const kk = r.kick * 0.05 + Math.sin(r.flinch * Math.PI) * -0.16;
    turn(q, 1, 0, P * 0.15 - bend); turn(q, 2, 0, P * 0.38 - bend + kk * 0.5); turn(q, 3, 0, P * 0.62 - bend + kk); turn(q, 4, 0, P * 0.8 + kk * 0.5); turn(q, 5, 0, P * 0.92);
    for (let i = 6; i < 14; i++) turn(q, i, 0, P * 0.62 - bend + kk);
    if (r.act) { r.actT += dt; const c = clips[r.act], L = r.actD || c.t, a = r.actT / L; if (a >= 1) r.act = null; else { actW = ss(a / 0.12) * ss((1 - a) / 0.15); sample(c, a * c.t, false, A2, Ob); mixInto(q, A2, actW, 6, 14); mixInto(q, A2, actW * 0.5, 2, 5); } }
    if (s.lean) for (let i = 1; i < 14; i++) turn(q, i, 0, 0, -s.lean * (i < 2 ? 0.2 : 0.34));
  } else if (s.dead) r.kick = 0;
  if (s.glide) { const u = s.dive ? 0.15 : 1.15; for (const i of [7, 8, 9]) { q[i * 4] = q[i * 4 + 1] = q[i * 4 + 2] = 0; q[i * 4 + 3] = 1; turn(q, i, 0, 0, u); } for (const i of [11, 12, 13]) { q[i * 4] = q[i * 4 + 1] = q[i * 4 + 2] = 0; q[i * 4 + 3] = 1; turn(q, i, 0, 0, -u); } }
  // ---- joints
  for (let i = 0; i < 88; i += 4) { const l = 1 / Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; }
  const p = r.p; p[0] = J[0][0] + Oa[0] * r.ph; p[1] = J[0][1] + Oa[1] * r.ph; p[2] = J[0][2] + Oa[2] * r.ph;
  for (let i = 1; i < NB; i++) joint(r, i);
  r.gunHold.visible = !!r.gun && !s.dead && !s.emote && !s.glide && actW < 0.5 && r.cur !== 'mantle';
  if (!armsFree && r.gun && !s.glide) holdGun(r, s, dt, actW);
  // ---- to the shader
  const uB = r.u.uB.value;
  for (let i = 0; i < NB; i++) {
    const a = i * 4, x = q[a], y = q[a + 1], z = q[a + 2], w = q[a + 3], j = J[i], o = i * 8; uB[o] = x; uB[o + 1] = y; uB[o + 2] = z; uB[o + 3] = w;
    const tx = 2 * (y * j[2] - z * j[1]), ty = 2 * (z * j[0] - x * j[2]), tz = 2 * (x * j[1] - y * j[0]);
    uB[o + 4] = p[i * 3] - (j[0] + w * tx + y * tz - z * ty); uB[o + 5] = p[i * 3 + 1] - (j[1] + w * ty + z * tx - x * tz); uB[o + 6] = p[i * 3 + 2] - (j[2] + w * tz + x * ty - y * tx);
  }
  r.blob.visible = !s.air || s.floor !== undefined; if (s.floor !== undefined) r.blob.position.y = s.floor - s.p[1] + 0.03;
}
function joint(r, i) {
  const k = PAR[i], q = r.q, p = r.p, a = k * 4, x = q[a], y = q[a + 1], z = q[a + 2], w = q[a + 3], j = r.J[i], g = r.J[k], vx = j[0] - g[0], vy = j[1] - g[1], vz = j[2] - g[2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  p[i * 3] = p[k * 3] + vx + w * tx + y * tz - z * ty; p[i * 3 + 1] = p[k * 3 + 1] + vy + w * ty + z * tx - x * tz; p[i * 3 + 2] = p[k * 3 + 2] + vz + w * tz + x * ty - y * tx;
}

// ---------------------------------------------------------------- arms onto the gun
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M = () => new THREE.Matrix4();
const _s = V(), _t = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _pl = V(), _g = V(), _o = V(), _m = M(), _r = M(), _qg = Q(), _qh = Q(), _qi = Q(), _eu = new THREE.Euler(), _h = V();
let HANDS = null, reloadPose = null, KIND = () => 0; export function useGrips(h, rp, k) { HANDS = h; reloadPose = rp; KIND = k; }
// rest bases of the upper and lower arm: along the bone, and the way the elbow points
const restB = r => r.rb ||= [[7, 8, 9], [11, 12, 13]].map(([u, l, h]) => { const v = i => new THREE.Vector3(...r.J[i]), S = v(u), E = v(l), W = v(h), f = (a, b) => { const X = b.clone().sub(a).normalize(), Y = new THREE.Vector3(0, 0, 1).addScaledVector(X, -X.z).normalize(), Z = X.clone().cross(Y); return new THREE.Matrix4().makeBasis(X, Y, Z).transpose(); }; return { a: S.distanceTo(E), b: E.distanceTo(W), U: f(S, E), L: f(E, W) }; });
function setQ(r, i, m, w) { _qi.setFromRotationMatrix(m); const o = i * 4, q = r.q, s = (q[o] * _qi.x + q[o + 1] * _qi.y + q[o + 2] * _qi.z + q[o + 3] * _qi.w < 0 ? -1 : 1) * w, u = 1 - w; let x = q[o] * u + _qi.x * s, y = q[o + 1] * u + _qi.y * s, z = q[o + 2] * u + _qi.z * s, c = q[o + 3] * u + _qi.w * s; const l = 1 / Math.hypot(x, y, z, c); q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = c * l; }
function arm(r, k, wrist, pole, w) {
  const u = k ? 11 : 7, R = restB(r)[k]; _s.set(r.p[u * 3], r.p[u * 3 + 1], r.p[u * 3 + 2]); _d.copy(wrist).sub(_s); let d = _d.length(); const dm = (R.a + R.b) * 0.995; _d.divideScalar(d); d = Math.min(dm, Math.max(Math.abs(R.a - R.b) + 0.02, d));
  const x = (R.a * R.a - R.b * R.b + d * d) / (2 * d), h = Math.sqrt(Math.max(1e-6, R.a * R.a - x * x)); _pl.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); _e.copy(_d).multiplyScalar(x).addScaledVector(_pl, h);
  _x.copy(_e).normalize(); _y.copy(_pl).addScaledVector(_x, -_pl.dot(_x)).normalize(); _z.crossVectors(_x, _y); setQ(r, u, _m.makeBasis(_x, _y, _z).multiply(R.U), w);
  _x.copy(_d).multiplyScalar(d).sub(_e).normalize(); _y.copy(_pl).addScaledVector(_x, -_pl.dot(_x)).normalize(); _z.crossVectors(_x, _y); setQ(r, u + 1, _m.makeBasis(_x, _y, _z).multiply(R.L), w); joint(r, u + 1); joint(r, u + 2);
}
// hand orientations in gun space, as rotations away from the T-pose
const basis = (X, Y) => { const x = new THREE.Vector3(...X).normalize(), y = new THREE.Vector3(...Y); y.addScaledVector(x, -x.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
// right hand: fingers (+x at rest) point forward, palm (-y) faces the grip. left hand mirrors it, or cups the handguard from below
const HR = basis([0, -0.25, -1], [1, 0.1, 0]), HLv = basis([-0.12, 0.2, 1], [-1, 0, 0]), HLh = basis([-0.62, -0.25, 0.75], [-0.1, -1, 0]);
const GR = new THREE.Vector3(0.088, -0.034, 0.004), GL = new THREE.Vector3(-0.088, -0.034, 0.004), PR = V(), PL = V();
export const TP = { size: 1.12 };
function holdGun(r, s, dt, actW) {
  const type = r.gunType, H = HANDS[type] || HANDS.rifle, k = KIND(type), melee = !!H.r.melee, w = 1 - actW, p = r.p;
  const carry = r.carry = damp(r.carry, s.sprint && !s.fire && !melee ? 1 : 0, 10, dt), rl = s.reload > 0 ? reloadPose(type, r.gun, s.reload, _h.set(0, 0, 0)) : null;
  // pivot between the shoulders; the gun sits forward of it along the aim
  _o.set((p[21] + p[33]) / 2, (p[22] + p[34]) / 2, (p[23] + p[35]) / 2);
  let px = s.pitch, py = 0, pz = 0, x = k === 2 ? 0.05 : 0.115, y = k === 2 ? 0.03 : -0.045, z = k === 2 ? -0.47 : -0.30;
  if (s.crouch) y += 0.02; z += r.kick * 0.035; px += r.kick * 0.05;
  if (s.scoped) { y += 0.035; x -= 0.03; }
  if (carry > 0.01) { const c = carry, b = Math.sin(r.t / clips.sprint.t * Math.PI * 2); px = px * (1 - c) - 0.62 * c; py += c * 0.75; pz += c * 0.35; x += c * (0.05 + b * 0.03); y += c * (-0.17 + Math.abs(b) * 0.02); z += c * 0.03; }
  if (rl) { px += rl.tilt * 0.35; pz -= rl.tilt * 0.35; y -= rl.tilt * 0.04; }
  if (melee) { const t = s.swing, e = Math.sin(Math.min(1, t * 1.5) * Math.PI); x = 0.2 - e * 0.22; y = -0.16 + (t > 0 ? 0.24 * (1 - Math.min(1, t * 1.7)) : 0); z = -0.34 - e * 0.18; px += 0.75 - (t > 0 ? e * 1.5 : 0); py += t > 0 ? 0.7 - Math.min(1, t * 1.7) * 1.5 : 0.1; pz = t > 0 ? 0.6 - t : -0.15; }
  _qg.setFromEuler(_eu.set(s.pitch * (1 - carry * 0.6), 0, 0)); _g.set(x, y, z).applyQuaternion(_qg).add(_o); _qg.setFromEuler(_eu.set(px, py, pz, 'YXZ'));
  const S = TP.size, hold = r.gunHold, gp = H.r.v ||= new THREE.Vector3(H.r.p[0], H.r.p[2], -H.r.p[1]);
  hold.quaternion.copy(_qg); hold.scale.setScalar(S); hold.position.copy(gp).multiplyScalar(-S).applyQuaternion(_qg).add(_g);
  // right hand
  _qh.copy(_qg).multiply(melee ? HLm : HR); _t.copy(GR).applyQuaternion(_qh).negate().add(_g); arm(r, 1, _t, PR.set(0.75, -0.8, 0.35), w); setQ(r, 13, _r.makeRotationFromQuaternion(_qh), w);
  // left hand: handguard, magazine while reloading, or free for one-handed weapons
  const L = H.l; if (!L) { return; }
  const lp = L.v ||= new THREE.Vector3(L.p[0], L.p[2], -L.p[1]); _h.copy(lp); if (L.kind === 'h') _h.y -= 0.035; if (rl) _h.lerp(rl.hand, rl.blend); _h.multiplyScalar(S).applyQuaternion(_qg).add(hold.position);
  _qh.copy(_qg).multiply(L.kind === 'h' ? HLh : L.kind === 'm' ? HLm2 : HLv); _t.copy(GL).applyQuaternion(_qh).negate().add(_h); arm(r, 0, _t, PL.set(-0.7, -1, 0.2), w); setQ(r, 9, _r.makeRotationFromQuaternion(_qh), w);
}
const HLm = basis([-0.3, 0.1, -0.5], [1, 0, 0]), HLm2 = basis([0.3, 0.1, 0.5], [-1, 0, 0]);
export function charGun(r, gun, type) { if (r.gun) r.gunHold.remove(r.gun); r.gun = gun; r.gunType = type; if (gun) r.gunHold.add(gun); }
