// The pit crew: fourteen people in team overalls who step in when the car stops and step back when it goes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TEAMS } from './car.js';
import { SKY } from './shaders.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0), q = new THREE.Quaternion();
function limb(a, b, r, m) { const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 3, 9); g.applyQuaternion(q.setFromUnitVectors(up, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return tag(g, m); }
function ball(p, r, m, s = [1, 1, 1]) { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(...s); g.translate(p.x, p.y, p.z); return tag(g, m); }
function tag(g, m) { g.deleteAttribute('uv'); g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(m), 1)); return g; }
// m: 0 overalls, 1 helmet, 2 visor and gloves, 3 boots. Facing +z
function figure(kneel, gun) {
  const hip = kneel ? V(0, 0.52, -0.10) : V(0, 0.95, 0), nk = kneel ? V(0, 1.02, 0.12) : V(0, 1.46, 0.05), L = [limb(hip, nk.clone().add(V(0, -0.10, 0)), 0.155, 0), ball(nk.clone().add(V(0, 0.17, 0.05)), 0.145, 1, [0.92, 1.05, 1.08]), ball(nk.clone().add(V(0, 0.185, 0.115)), 0.108, 2, [1.02, 0.52, 0.9])];
  for (const s of [1, -1]) {
    const sh = nk.clone().add(V(s * 0.20, -0.07, 0)), el = kneel ? V(s * 0.27, 0.70, 0.33) : V(s * 0.27, 1.12, 0.22), hd = kneel ? V(s * (gun ? 0.06 : 0.20), 0.50, 0.62) : V(s * 0.10, 1.02, 0.48); L.push(limb(sh, el, 0.058, 0), limb(el, hd, 0.047, 0), ball(hd, 0.062, 2));
    const hj = hip.clone().add(V(s * 0.10, -0.03, 0)); if (kneel) { const kn = s > 0 ? V(0.16, 0.50, 0.36) : V(-0.14, 0.09, 0.14), ft = s > 0 ? V(0.16, 0.08, 0.34) : V(-0.14, 0.08, -0.34); L.push(limb(hj, kn, 0.082, 0), limb(kn, ft, 0.062, 0), ball(ft.clone().add(V(0, -0.02, 0.05)), 0.075, 3, [0.75, 0.75, 1.6])); } else { const ft = V(s * 0.14, 0.07, 0); L.push(limb(hj, ft, 0.078, 0), ball(ft.clone().add(V(0, -0.01, 0.06)), 0.078, 3, [0.75, 0.75, 1.6])); }
  }
  if (gun) L.push(limb(V(0, 0.50, 0.60), V(0, 0.44, 0.92), 0.050, 3)); return mergeGeometries(L);
}
const SPOT = [];     // [side, forward, facing, figure]
for (const s of [1, -1]) for (const f of [1.70, -1.70]) SPOT.push([s * 1.72, f, s > 0 ? -1 : 1, 1], [s * 1.62, f + 0.78, s > 0 ? -1 : 1, 0, -0.45], [s * 1.62, f - 0.78, s > 0 ? -1 : 1, 0, 0.45]);
SPOT.push([0, 3.35, 0, 2], [0, -3.25, 2, 0]);
export class Crew {
  constructor(W) {
    this.u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uL: { value: new THREE.Vector3(1, 1, 1) } }; const mat = W.mk(`attribute float aM; varying vec3 vN, vW; varying float vM, vY; void main(){ vM = aM; vY = position.y; vN = normalize(mat3(instanceMatrix) * normal); vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `varying vec3 vN, vW; varying float vM, vY; uniform vec3 uA, uB, uL; ${SKY}
void main(){ vec3 N = normalize(vN), rel = vW - cameraPosition, V = -normalize(rel); vec3 a = vM < 0.5 ? (vY > 0.86 && vY < 0.93 ? uB : uA) : vM < 1.5 ? uB : vM < 2.5 ? vec3(0.012) : vec3(0.02); vec3 c = a * uL * (0.24 + 0.34 * N.y) * smoothstep(-0.25, 0.7, vY + 0.25); float f = pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 r = reflect(-V, N); r.y = abs(r.y); c += skyAt(r, vM > 0.5 && vM < 2.5 ? 2.0 : 7.0) * (vM > 0.5 && vM < 2.5 ? 0.05 + 0.5 * f : 0.10 * f); gl_FragColor = vec4(addFog(c, rel), 0.0); }`, this.u);
    this.m = [figure(true, false), figure(true, true), figure(false, false)].map((g, i) => { const m = new THREE.InstancedMesh(g, mat, SPOT.filter(s => s[3] === i).length); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; W.scene.add(m); return m; }); this.k = 0; this.d = new THREE.Object3D(); this.W = W;
  }
  // x, z: the middle of the box, the car points along +x. on: stopped and being worked on
  update(dt, show, on, x, z, team, L) {
    for (const m of this.m) m.visible = show; if (!show) { this.k = 0; return; } this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * (on ? 11 : 7)); const c = TEAMS[team].c; this.u.uA.value.set(c[0]); this.u.uB.value.set(c[1]); this.u.uL.value.set(L[0], L[1], L[2]); const n = [0, 0, 0], d = this.d, out = (1 - this.k) * 1.5;
    for (const [s, f, face, fig, turn = 0] of SPOT) { const jack = s === 0; d.position.set(x + f + (jack ? 0 : 0), 0.08, z + (jack ? out * 1.7 : s + Math.sign(s) * out)); d.rotation.set(0, jack ? (face ? Math.PI / 2 : -Math.PI / 2) : (face > 0 ? 0 : Math.PI) + turn * face, 0); d.updateMatrix(); this.m[fig].setMatrixAt(n[fig]++, d.matrix); }
    for (const m of this.m) m.instanceMatrix.needsUpdate = true;
  }
}
