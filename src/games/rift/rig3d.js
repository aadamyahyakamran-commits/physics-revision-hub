// Agents and guns modelled in Blender (public/models/*.glb), cloned per actor and
// animated procedurally by rotating named bones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { skinMat } from './models.js';
import { WEAPONS } from './data.js';
import { mergeParts, mergedMaterial } from '../../core/merge.js';

const TEAM = { a: 0x36a8ff, b: 0xff4d5e };
const base = new URL('../models/', location.href).href;
let agentGLTF = null, gunsGLTF = null, armsGLTF = null;
export let ready = false;

export async function loadAssets(onProgress) {
  if (ready) return true;
  const loader = new GLTFLoader();
  try {
    const [a, g] = await Promise.all([loader.loadAsync(base + 'agent.glb', onProgress), loader.loadAsync(base + 'kit.glb')]);
    agentGLTF = a; gunsGLTF = g;
    armsGLTF = await loader.loadAsync(base + 'fparms.glb').catch(() => null);
    calibrate();
    ready = true;
  } catch (e) { console.warn('model load failed, using fallback models', e); }
  return ready;
}

// Work out which way each bone has to turn for "leg forward", "knee bend" and "aim up",
// so the animation doesn't depend on Blender's bone roll.
const SIGN = { thigh: 1, shin: 1, chest: 1, spine: 1 };
function calibrate() {
  const root = skClone(agentGLTF.scene);
  root.updateMatrixWorld(true);
  const bone = n => root.getObjectByName(n.replace('.', ''));
  const probe = (b, child, axisIdx) => {
    const before = child.getWorldPosition(new THREE.Vector3());
    const q0 = b.quaternion.clone();
    b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.3));
    root.updateMatrixWorld(true);
    const after = child.getWorldPosition(new THREE.Vector3());
    b.quaternion.copy(q0); root.updateMatrixWorld(true);
    return after.getComponent(axisIdx) - before.getComponent(axisIdx);
  };
  // leg forward = foot moves to -Z
  SIGN.thigh = probe(bone('thigh.L'), bone('foot.L'), 2) < 0 ? 1 : -1;
  // knee bend = foot moves to +Z (backwards)
  SIGN.shin = probe(bone('shin.L'), bone('foot.L'), 2) > 0 ? 1 : -1;
  // aim up = hand moves up (+Y)
  SIGN.chest = probe(bone('chest'), bone('hand.R'), 1) > 0 ? 1 : -1;
  SIGN.spine = probe(bone('spine'), bone('hand.R'), 1) > 0 ? 1 : -1;
}

const matCache = new Map();
function agentMaterials(agent, team) {
  const key = agent.id + team;
  if (matCache.has(key)) return matCache.get(key);
  const out = {};
  agentGLTF.scene.traverse(o => {
    if (!o.isMesh || out[o.material.name]) return;
    const m = o.material.clone();
    m.side = THREE.FrontSide;
    if (m.name === 'Armor') { m.color.set(agent.color); m.roughness = 0.38; m.metalness = 0.15; }
    if (m.name === 'Trim') { m.color.set(agent.accent).lerp(new THREE.Color(0x2a2e38), 0.55); }
    if (m.name === 'Glow') { m.color.set(TEAM[team] || 0xffffff); m.emissive = new THREE.Color(TEAM[team] || 0xffffff); m.emissiveIntensity = 2.2; m.toneMapped = false; }
    if (m.name === 'Armor2') { m.color.set(0x5d6474); m.metalness = 0.45; m.roughness = 0.4; }
    if (m.name === 'Visor') { m.emissive = new THREE.Color(0x0b1824); m.envMapIntensity = 2; }
    if (m.name === 'Hot') { m.emissiveIntensity = 2; m.toneMapped = false; }
    out[m.name] = m;
  });
  matCache.set(key, out);
  return out;
}

// one merged skinned geometry per agent + team colour, shared by every copy of that soldier
const agentGeo = new Map(), agentMat = {};
const surfOf = m => ({ color: m.color, rough: m.roughness ?? 0.6, metal: m.metalness ?? 0, glow: 0 });
function mergedAgent(agent, team) {
  const key = agent.id + team;
  if (agentGeo.has(key)) return agentGeo.get(key);
  const src = skClone(agentGLTF.scene); src.updateMatrixWorld(true);
  const mats = agentMaterials(agent, team);
  let body = null; src.traverse(o => { if (o.isSkinnedMesh) body = o; });
  const { bones, boneInverses } = body.skeleton, invBind = body.bindMatrix.clone().invert(), M = new THREE.Matrix4();
  const parts = [];
  src.traverse(o => {
    if (!o.isMesh || (o.name.startsWith('acc_') && !o.name.startsWith('acc_' + agent.id + '_'))) return;
    const m = mats[o.material.name] || o.material, sf = surfOf(m);
    if (m.name === 'Glow' || m.name === 'Hot') sf.glow = 2.4;
    if (m.name === 'Suit') sf.color = new THREE.Color(m.color).lerp(new THREE.Color(0x3a4150), 0.35);
    if (o === body) { parts.push({ geometry: o.geometry, surf: () => sf }); return; }
    let bn = o.parent; while (bn && !bn.isBone) bn = bn.parent;
    const i = Math.max(0, bones.indexOf(bn));
    // vertex in bind space such that bone * inverseBind * v lands where the loose part sits at rest
    M.copy(bones[i].matrixWorld).multiply(boneInverses[i]).invert().multiply(o.matrixWorld).premultiply(invBind);
    parts.push({ geometry: o.geometry, matrix: M.clone(), surf: () => sf, bone: i });
  });
  const g = mergeParts(parts, { skinned: true });
  agentGeo.set(key, g);
  return g;
}
export function makeAgentRig(agent, team, { loose = false } = {}) {
  const root = skClone(agentGLTF.scene);
  if (loose) {
    const mats = agentMaterials(agent, team);
    root.traverse(o => {
      if (!o.isMesh) return;
      o.material = mats[o.material.name] || o.material; o.castShadow = true; o.frustumCulled = false;
      if (o.name.startsWith('acc_')) o.visible = o.name.startsWith('acc_' + agent.id + '_');
    });
  } else {
    const drop = [];
    root.traverse(o => {
      if (o.isSkinnedMesh) { o.geometry = mergedAgent(agent, team); o.material = agentMat[team] ||= mergedMaterial(TEAM[team] || 0xffffff, 0.55); o.castShadow = true; o.frustumCulled = false; }
      else if (o.isMesh) drop.push(o);
    });
    for (const o of drop) if (!o.children.some(c => c.isBone)) o.removeFromParent();
  }
  const b = n => root.getObjectByName(n.replace('.', ''));
  const bones = {};
  for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'upperarm.L', 'upperarm.R', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R']) bones[n] = b(n);
  const rest = {};
  for (const [n, bn] of Object.entries(bones)) rest[n] = { q: bn.quaternion.clone(), p: bn.position.clone() };
  // gun holder on the right hand, aligned with the model's forward axis
  root.updateMatrixWorld(true);
  const hand = bones['hand.R'];
  const holder = new THREE.Object3D();
  const handPos = hand.getWorldPosition(new THREE.Vector3());
  const want = new THREE.Matrix4().makeTranslation(handPos.x, handPos.y, handPos.z - 0.02);
  holder.matrix.copy(hand.matrixWorld.clone().invert().multiply(want));
  holder.matrix.decompose(holder.position, holder.quaternion, holder.scale);
  hand.add(holder);
  const wrap = new THREE.Group(); wrap.add(root);
  return { root: wrap, model: root, bones, rest, gunHold: holder, phase: Math.random() * 6, gun: null, deadT: 0, glb: true };
}

// sights: every gun carries a sight_<id> empty at the point you aim through. Holo optics get a
// see-through window and a red dot + ring drawn on top so ADS lines up with the crosshair.
function redDot(sight, big) {
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a44, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false });
  const r = big ? 0.0016 : 0.0013;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(r, 16), red); dot.renderOrder = 10;
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 5.5, r * 6.3, 40), red); ring.renderOrder = 10;
  sight.add(dot, ring);
}

// scratches, smudges and fine grain on the gun and hands, plus a gunmetal look for the indoor maps
export const GRIT = { value: 0 }; const WEAR = { value: null };
function worn(m, k = 1) {
  if (!WEAR.value) { const t = WEAR.value = new THREE.TextureLoader().load(new URL('../rift/wear.webp', location.href).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); s.uniforms.uGrit = GRIT; s.uniforms.uWear = WEAR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position; vOn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp, vOn; uniform float uGrit; uniform sampler2D uWear; vec3 wearT; vec3 wear(){ vec3 a = abs(vOn), p = vOp * 5.5; return a.x > a.y && a.x > a.z ? texture2D(uWear, p.zy).rgb : a.y > a.z ? texture2D(uWear, p.xz).rgb : texture2D(uWear, p.xy).rgb; }')
      .replace('#include <color_fragment>', `#include <color_fragment>\nwearT = wear(); { float l = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(l), diffuseColor.rgb, 0.16) * ${k.toFixed(2)} + ${k < 0.4 ? '0.028' : '0.012'}, uGrit * 0.94); diffuseColor.rgb *= 0.62 + wearT.r * 0.76; }`)
      .replace('float metalnessFactor = vSurf.y;', 'float metalnessFactor = vSurf.y;\nroughnessFactor = clamp(roughnessFactor + (wearT.g - 0.5) * 0.75, 0.08, 1.0); metalnessFactor = clamp(metalnessFactor + uGrit * 0.25 * step(0.15, metalnessFactor), 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float hx = dFdx(wearT.b), hy = dFdy(wearT.b), dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (hx * r1 + hy * r2) * 0.00035); }');
  }; const key = m.customProgramCacheKey?.() || ''; m.customProgramCacheKey = () => key + 'worn' + k; return m;
}
const FPSURF = { GunBody: [0.36, 0.55, 1], GunMetal: [0.28, 0.92, 1], GunGrip: [0.72, 0, 0.8] };
const fpGeo = new Map(); let fpMat = null;
function compactFP(g, type, skinned) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), mag = g.getObjectByName('mag_' + type), key = type + (skinned ? '|s' : '');
  const inMag = o => { for (; o && o !== g; o = o.parent) if (o === mag) return true; return false; };
  const body = [], mg = [], drop = [];
  g.traverse(o => {
    if (!o.isMesh) return; const m = o.material, nm = m.name;
    if (nm === 'GunGlass' || (nm === 'GunBody' && skinned)) return;
    const f = FPSURF[nm], sf = { color: m.color.clone().multiplyScalar(f ? f[2] : 1), rough: f ? f[0] : m.roughness, metal: f ? Math.max(f[1], nm === 'GunBody' ? m.metalness : 0) : m.metalness, glow: nm === 'GunAccent' ? 1.6 : 0 };
    const im = inMag(o), M = im ? mag.matrixWorld.clone().invert().multiply(o.matrixWorld) : inv.clone().multiply(o.matrixWorld);
    (im ? mg : body).push({ geometry: o.geometry, matrix: M, surf: () => sf }); drop.push(o);
  });
  if (!fpGeo.has(key)) fpGeo.set(key, { body: mergeParts(body), mag: mg.length ? mergeParts(mg) : null });
  const c = fpGeo.get(key); if (!fpMat) { fpMat = worn(mergedMaterial(0), 0.62); fpMat.envMapIntensity = 1.2; }
  for (const o of drop) { if (o === mag || o.children.length) { o.geometry = EMPTY; } else o.removeFromParent(); }
  const a = new THREE.Mesh(c.body, fpMat); a.frustumCulled = false; g.add(a);
  if (c.mag) { const b = new THREE.Mesh(c.mag, fpMat); b.frustumCulled = false; mag.add(b); }
}
const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
export function makeGunModel(type, look, fp = false) {
  const src = gunsGLTF.scene.getObjectByName('gun_' + type) || gunsGLTF.scene.getObjectByName('gun_rifle');
  const g = src.clone(true);
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  const skin = look ? skinMat(look) : null;
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const nm = mats.map(m => {
      if (m.name === 'GunBody' && skin) return skin;
      if (m.name === 'GunAccent') { const c = m.clone(); c.toneMapped = false; c.emissiveIntensity = 2; return c; }
      if (m.name === 'GunGlass') { const c = m.clone(); c.transparent = true; c.opacity = fp ? 0.08 : 0.35; c.depthWrite = false; c.side = THREE.DoubleSide; c.roughness = 0.05; c.metalness = 0; return c; }
      return m;
    });
    o.material = Array.isArray(o.material) ? nm : nm[0];
  });
  if (fp) compactFP(g, type, !!skin);
  const muzzle = g.getObjectByName('muzzle_' + type) || new THREE.Object3D();
  g.userData.muzzle = muzzle;
  const mag = g.getObjectByName('mag_' + type);
  if (mag) { g.userData.mag = mag; mag.userData.rest = mag.position.clone(); }
  g.userData.port = g.getObjectByName('port_' + type) || mag || null;
  const sight = g.getObjectByName('sight_' + type);
  if (sight) {
    g.userData.sight = sight;
    if (fp && WEAPONS[type]?.holo) redDot(sight, type === 'lmg' || type === 'dmr');
  }
  return g;
}

// third-person guns: everything except a skinned body panel merged into one mesh
const gunGeo = new Map(); let gunMat = null;
export function makeWorldGun(type, look) {
  const key = type + (look ? '|s' : '');
  if (!gunGeo.has(key)) {
    const src = gunsGLTF.scene.getObjectByName('gun_' + type) || gunsGLTF.scene.getObjectByName('gun_rifle');
    const g = src.clone(true); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
    const parts = [], skinParts = [];
    g.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (look && m.name === 'GunBody') { const gg = o.geometry.clone().applyMatrix4(o.matrixWorld); skinParts.push(gg); return; }
      const sf = surfOf(m);
      if (m.name === 'GunAccent') sf.glow = 1.6;
      if (m.name === 'GunGlass') { sf.rough = 0.08; sf.metal = 0.4; }
      parts.push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), surf: () => sf });
    });
    const at = n => { const o = g.getObjectByName(n); return o ? o.getWorldPosition(new THREE.Vector3()) : null; };
    gunGeo.set(key, { geo: mergeParts(parts), skinParts, muzzle: at('muzzle_' + type), port: at('port_' + type) || at('mag_' + type) });
  }
  const c = gunGeo.get(key), out = new THREE.Group();
  gunMat ||= mergedMaterial(0x000000);
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.frustumCulled = false; out.add(o); };
  add(c.geo, gunMat);
  if (look) for (const g of c.skinParts) add(g, skinMat(look));
  const muzzle = new THREE.Object3D(); if (c.muzzle) muzzle.position.copy(c.muzzle); out.add(muzzle); out.userData.muzzle = muzzle;
  if (c.port) { const pt = new THREE.Object3D(); pt.position.copy(c.port); out.userData.port = pt; }
  return out;
}

export function setGun(rig, type, look, fp = false) {
  if (rig.gun) rig.gunHold.remove(rig.gun);
  rig.gun = fp ? makeGunModel(type, look, fp) : makeWorldGun(type, look);
  rig.gunHold.add(rig.gun);
  rig.gunType = type;
}

const qa = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Yv = new THREE.Vector3(0, 1, 0), Zv = new THREE.Vector3(0, 0, 1);
function rotX(rig, n, ang) { rig.bones[n].quaternion.copy(rig.rest[n].q).multiply(qa.setFromAxisAngle(X, ang)); }

export function animateAgent(rig, s, dt) {
  const { root, bones, rest } = rig;
  if (s.dead) {
    rig.deadT = Math.min(1, rig.deadT + dt * 3.2);
    const e = 1 - (1 - rig.deadT) ** 3;
    root.position.set(s.p[0], s.p[1], s.p[2]);
    rig.model.rotation.x = -Math.PI / 2 * e;
    rig.model.position.set(0, 0.25 * e, 0.9 * e);
    rotX(rig, 'thigh.L', SIGN.thigh * 0.4 * e); rotX(rig, 'shin.L', SIGN.shin * 0.8 * e);
    return;
  }
  rig.deadT = 0; rig.model.rotation.set(0, 0, 0); rig.model.position.set(0, 0, 0);
  root.position.set(s.p[0], s.p[1], s.p[2]);
  root.rotation.y = s.yaw;
  const sp = Math.min(1, s.speed / 8);
  rig.phase += dt * (3 + s.speed * 1.15);
  const ph = rig.phase;
  const crouch = s.crouch ? 1 : 0;
  let hipDrop = crouch * 0.32, th = [0, 0], sh = [0, 0], lean = 0;
  if (s.slide) { th = [1.25, 0.5]; sh = [0.25, 1.3]; hipDrop = 0.48; lean = -0.35; }
  else if (s.air) { th = [0.9, 0.25]; sh = [1.4, 0.6]; lean = 0.05; }
  else {
    const sw = Math.sin(ph) * 0.7 * sp;
    th = [sw + crouch * 1.15, -sw + crouch * 1.15];
    sh = [Math.max(0, -Math.sin(ph)) * 1.1 * sp + crouch * 1.9, Math.max(0, Math.sin(ph)) * 1.1 * sp + crouch * 1.9];
    lean = sp * 0.12 + crouch * 0.18;
    hipDrop -= Math.abs(Math.sin(ph)) * 0.04 * sp - 0.02 * sp;
  }
  rotX(rig, 'thigh.L', SIGN.thigh * th[0]); rotX(rig, 'thigh.R', SIGN.thigh * th[1]);
  rotX(rig, 'shin.L', SIGN.shin * sh[0]); rotX(rig, 'shin.R', SIGN.shin * sh[1]);
  bones.hips.position.copy(rest.hips.p); bones.hips.position.y -= hipDrop;
  // lean the torso into the run, then aim with the chest so the gun follows pitch
  rotX(rig, 'spine', SIGN.spine * -lean * 0.6);
  rotX(rig, 'chest', SIGN.chest * (s.pitch * 0.85 + lean * 0.6));
  rotX(rig, 'head', SIGN.chest * s.pitch * 0.15);
  bones.hips.quaternion.copy(rest.hips.q).multiply(qa.setFromAxisAngle(Yv, Math.sin(ph) * 0.08 * sp));
  if (s.wall) rig.model.rotation.z = s.wall * 0.3; else rig.model.rotation.z = 0;
  armsIK(rig, s);
}

// First-person arms: same model, only arms + gun drawn
export function makeFPArms(agent, team) {
  const rig = makeAgentRig(agent, team, { loose: true });
  rig.model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = false;
    const keep = /^P_(bracer|glove)/.test(o.name);
    o.visible = keep;
    if (o.name.startsWith('P_bracer')) { o.material = o.material.clone(); o.material.color.set(agent.accent).lerp(new THREE.Color(0x3a3f4c), 0.5); }
  });
  rig.leftArm = []; rig.leftBracer = [];
  rig.model.traverse(o => { if (o.isMesh && /^P_(bracer|glove)L/.test(o.name)) { rig.leftArm.push(o); if (o.name.startsWith('P_bracerL')) rig.leftBracer.push(o); } });
  return rig;
}

// ---------------------------------------------------------------- first-person gauntlets
// Hands are modelled around a handle (grip axis +Y, fingers wrapping -Z, palm on +X, wrist behind);
// they ride on the weapon at its grip points, and each forearm is aimed from the wrist to an elbow
// point fixed in camera space, so the arms follow recoil, reloads and melee swings on their own.
const D2R = Math.PI / 180;
// gun-local grip centres in Blender units (x, forward, up) -> three (x, up, -forward)
const pg = (y = -0.005, z = -0.065, ang = 17, zr = -0.034) => ({ p: [0, y + zr * Math.sin(ang * D2R), z + 0.035 + zr * Math.cos(ang * D2R)], ang });
export const HANDS = {
  rifle: { r: pg(), l: { p: [0, 0.3, -0.01], ang: 12, kind: 'v' } },
  smg: { r: pg(-0.02), l: { p: [0, 0.255, 0.035], kind: 'h' } },
  sniper: { r: pg(-0.02, -0.065, 22), l: { p: [0, 0.4, 0.035], kind: 'h' } },
  shotgun: { r: pg(-0.02, -0.065, 20), l: { p: [0, 0.33, 0.028], kind: 'h' } },
  lmg: { r: pg(-0.02, -0.065, 18), l: { p: [0, 0.36, 0.05], kind: 'h' } },
  dmr: { r: pg(), l: { p: [0, 0.36, 0.05], kind: 'h' } },
  burst: { r: pg(0.03), l: { p: [0, 0.18, -0.025], ang: 8, kind: 'v' } },
  pistol: { r: pg(-0.035, -0.04, 18), l: { p: [-0.016, -0.028, -0.05], ang: 18, kind: 'cup' } },
  revolver: { r: pg(-0.03, -0.035, 25), l: { p: [-0.016, -0.024, -0.045], ang: 25, kind: 'cup' } },
  hornet: { r: pg(-0.035, -0.04, 18), l: { p: [0, 0.09, -0.025], ang: 5, kind: 'v' } },
  knife: { r: { p: [0, -0.045, 0], melee: true }, l: null },
  katana: { r: { p: [0, -0.03, 0], melee: true }, l: { p: [0, -0.15, 0], kind: 'm' } },
  hammer: { r: { p: [0, 0.05, 0], melee: true }, l: { p: [0, -0.09, 0], kind: 'm' } },
};
const b2t = p => new THREE.Vector3(p[0], p[2], -p[1]);
// where the weapon's grip sits in camera space at the hip, and how melee weapons are carried
export const HIP = new THREE.Vector3(0.185, -0.225, -0.52), HIP_P = new THREE.Vector3(0.12, -0.15, -0.46), HIP_M = new THREE.Vector3(0.19, -0.22, -0.4);
export const MELEE_POSE = { knife: [0.5, 0.25, -0.3], katana: [0.95, 0.12, -0.45], hammer: [1.05, 0.2, -0.65] };
export const ELBOW_R = new THREE.Vector3(0.36, -0.55, 0.05), ELBOW_L = new THREE.Vector3(-0.45, -0.62, -0.25), ELBOW_LP = new THREE.Vector3(-0.25, -0.62, -0.05);
export const FPT = { HIP, HIP_P, HIP_M, ELBOW_R, ELBOW_L, ELBOW_LP, MELEE_POSE };

const SLEEVE = { volt: 0xa8cc18, wraith: 0x4a2f9e, bastion: 0xd5dbe3, hawk: 0xe07018, pulse: 0xe6eaec, blaze: 0x2a222b };
export function hasFPArms() { return !!armsGLTF; }
export function makeFPRig(agent, team) {
  const plate = new THREE.Color(agent.color).lerp(new THREE.Color(0x2a2d33), 0.55);
  const mats = {};
  armsGLTF.scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (mats[m.name]) continue;
      const c = m.clone();
      if (c.name === 'GlovePlate') { c.color.copy(plate); c.metalness = 0.6; c.roughness = 0.34; }
      if (c.name === 'ArmGlow') { const t = new THREE.Color(TEAM[team] || 0x7ff6ff); c.color.copy(t); c.emissive = t; c.emissiveIntensity = 0.6; c.toneMapped = false; }
      if (c.name === 'Sleeve') { c.color.set(SLEEVE[agent.id] || agent.accent); c.roughness = 0.92; }
      if (c.name === 'Glove') { c.roughness = 0.62; }
      if (c.name === 'ArmMetal') { c.metalness = 0.9; c.roughness = 0.3; }
      mats[c.name] = c;
    }
  });
  const handMat = worn(mergedMaterial(0), 0.17); handMat.envMapIntensity = 1.1;
  const part = (name, mirror) => {
    const o = armsGLTF.scene.getObjectByName(name).clone(true);
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrixWorld(true);
    const parts = [], drop = [], inv = o.matrixWorld.clone().invert();
    o.traverse(m => { if (!m.isMesh) return; const c = mats[m.material.name] || m.material; parts.push({ geometry: m.geometry, matrix: inv.clone().multiply(m.matrixWorld), surf: () => ({ color: c.color, rough: c.roughness, metal: c.metalness, glow: c.name === 'ArmGlow' ? 0.9 : 0 }) }); drop.push(m); });
    for (const m of drop) { if (m === o || m.children.length) m.geometry = EMPTY; else m.removeFromParent(); }
    const mm = new THREE.Mesh(mergeParts(parts), handMat); mm.frustumCulled = false; o.add(mm);
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
    if (mirror) o.scale.x = -1;
    return o;
  };
  const root = new THREE.Group();          // moved by bob / sway / ADS / swings
  const pivot = new THREE.Group(); root.add(pivot);   // sits at the right-hand grip
  const handR = part('hand_R'), handL = part('hand_R', true);
  const foreR = part('forearm_R'), foreL = part('forearm_R', true);
  const wristR = handR.getObjectByName('wrist_R'), wristL = handL.getObjectByName('wrist_R');
  const arms = new THREE.Group(); arms.add(foreR, foreL);
  const rig = { root, pivot, arms, handR, handL, foreR, foreL, wristR, wristL, gun: null, gunHold: pivot, leftArm: [handL, foreL], leftBracer: [], hands: null, fp: true };
  return rig;
}
const _w = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _qa = new THREE.Quaternion();
export function setFPWeapon(rig, type, look) {
  if (rig.gun) rig.pivot.remove(rig.gun);
  const g = rig.gun = makeGunModel(type, look, true);
  const H = HANDS[type] || HANDS.rifle; rig.hands = H; rig.gunType = type;
  const grip = b2t(H.r.p);
  g.position.copy(grip).multiplyScalar(-1);
  const hold = new THREE.Group(); hold.add(g); rig.pivot.add(hold); rig.gun = hold;
  hold.userData = g.userData;       // muzzle / sight lookups keep working
  rig.pivot.position.copy(WEAPONS[type]?.slot === 2 ? HIP_P : HIP); rig.pivot.rotation.set(0, 0.035, 0);
  // right hand on the grip
  hold.add(rig.handR); rig.handR.position.set(0, 0, 0);
  if (H.r.melee) {
    const mp = MELEE_POSE[type];
    hold.rotation.set(mp[0], mp[1], mp[2]);
    rig.handR.rotation.set(-Math.PI / 2, 0, 0);
    rig.pivot.position.copy(HIP_M);
  } else { hold.rotation.set(0, 0, 0); rig.handR.rotation.set(-H.r.ang * D2R, 0, 0); }
  // left hand
  const L = H.l;
  rig.handL.visible = rig.foreL.visible = !!L;
  if (L) {
    hold.add(rig.handL);
    rig.handL.position.copy(b2t(L.p)).sub(grip);
    if (L.kind === 'v' || L.kind === 'cup') rig.handL.rotation.set(-(L.ang || 0) * D2R, L.kind === 'cup' ? 0.35 : 0, 0);
    else if (L.kind === 'm') rig.handL.rotation.set(-Math.PI / 2, 0, 0);
    else { // round the handguard from below: grip axis forward, palm underneath
      rig.handL.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).multiply(_qa.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
      rig.handL.rotation.setFromQuaternion(rig.handL.quaternion);
    }
  }
  rig.elbowL = H.l?.kind === 'cup' ? ELBOW_LP : ELBOW_L;
  return hold;
}
export function updateFPArms(rig) {
  rig.root.updateMatrixWorld(true);
  const aim = (fore, wrist, elbow) => {
    wrist.getWorldPosition(_w);
    fore.position.copy(_w);
    fore.lookAt(_e.copy(elbow));
  };
  aim(rig.foreR, rig.wristR, ELBOW_R);
  if (rig.handL.visible) aim(rig.foreL, rig.wristL, rig.elbowL);
}

// ---------------------------------------------------------------- reloads (shared by first and third person)
// Returns the support hand's target and the magazine offset (gun-local, three.js units) for reload
// progress k (0..1), plus how far the gun is tilted. Mag weapons: hand to mag, pull it, fetch a new
// one, seat it, slap it home. Shotgun: three shells into the loading port. Revolver: hand to the cylinder.
const _rp = { hand: new THREE.Vector3(), mag: new THREE.Vector3(), blend: 0, tilt: 0, magVis: true, shell: false };
const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const seg = (k, a, b) => ss((k - a) / (b - a));
export function reloadPose(type, gun, k, rest) {
  const r = _rp; r.mag.set(0, 0, 0); r.magVis = true; r.shell = false;
  r.tilt = ss(k / 0.14) * (1 - seg(k, 0.84, 1));
  const port = gun.userData.port, mag = gun.userData.mag;
  if (!port) { r.blend = 0; r.hand.copy(rest); return r; }
  const p0 = (mag ? mag.userData.rest : port.position);
  if (type === 'shotgun') {
    const n = 3, u = Math.min(0.999, Math.max(0, (k - 0.1) / 0.75)), i = Math.floor(u * n), f = u * n - i;
    const down = Math.sin(f * Math.PI);           // down to the shell belt and back up into the port
    r.hand.copy(port.position).add(new THREE.Vector3(0.04, -0.03 - down * 0.14, 0.04 * down));
    r.shell = f < 0.8;
    r.blend = seg(k, 0, 0.1) * (1 - seg(k, 0.85, 0.97));
    return r;
  }
  if (type === 'revolver') {
    r.hand.copy(port.position).add(new THREE.Vector3(-0.02, -0.03 - 0.12 * Math.sin(seg(k, 0.3, 0.7) * Math.PI), 0));
    r.blend = seg(k, 0, 0.15) * (1 - seg(k, 0.82, 0.97));
    return r;
  }
  // magazine weapons
  const out = seg(k, 0.12, 0.3), away = seg(k, 0.3, 0.42), back = seg(k, 0.45, 0.6), seat = seg(k, 0.6, 0.72);
  const drop = 0.16 * out + 0.22 * away - 0.22 * back - 0.16 * seat;
  r.mag.set(0, -Math.max(0, drop), 0.03 * Math.max(0, drop));
  r.magVis = !(k > 0.36 && k < 0.47);
  r.hand.copy(p0).add(r.mag).add(new THREE.Vector3(0, -0.035, 0.01));
  const slap = seg(k, 0.72, 0.76) * (1 - seg(k, 0.76, 0.8));
  r.hand.y -= slap * 0.03;
  r.blend = seg(k, 0, 0.12) * (1 - seg(k, 0.8, 0.95));
  return r;
}
const shellGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.055, 10), shellMat = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.5 });
function shellMesh() { const m = new THREE.Mesh(shellGeo, shellMat); m.rotation.x = Math.PI / 2; m.visible = false; return m; }
// first person: drive the left hand + magazine from reload progress (k = 0 when not reloading)
const _rest = new THREE.Vector3(), _hl = new THREE.Vector3();
export function fpReload(rig, k) {
  const g = rig.gun?.children[0]; if (!g || !rig.hands) return;
  const mag = g.userData.mag;
  if (!rig.handLRest) rig.handLRest = new THREE.Vector3();
  if (rig.handL.userData.base === undefined || rig.handL.userData.baseFor !== g) { rig.handL.userData.baseFor = g; rig.handLRest.copy(rig.handL.position); rig.handL.userData.base = rig.handL.quaternion.clone(); }
  if (!rig.shell) { rig.shell = shellMesh(); rig.handL.add(rig.shell); rig.shell.position.set(-0.01, 0.02, -0.03); }
  if (k <= 0 || WEAPONS[rig.gunType]?.melee) {
    if (mag) { mag.position.copy(mag.userData.rest); mag.visible = true; }
    rig.handL.position.copy(rig.handLRest); rig.handL.quaternion.copy(rig.handL.userData.base);
    rig.shell.visible = false; rig.reloadTilt = 0; rig.pivot.rotation.set(0, 0.035, 0, 'YXZ'); return;
  }
  // the hold is offset by -grip, so gun-local points need +g.position to land in hold space
  const r = reloadPose(rig.gunType || '', g, k, _rest.copy(rig.handLRest).sub(g.position));
  if (mag) { mag.position.copy(mag.userData.rest).add(r.mag); mag.visible = r.magVis; }
  _hl.copy(r.hand).add(g.position);
  rig.handL.position.lerpVectors(rig.handLRest, _hl, r.blend);
  rig.handL.visible = rig.foreL.visible = true;
  rig.shell.visible = r.shell && r.blend > 0.5;
  rig.reloadTilt = r.tilt;
  // tilt the weapon about its grip (not the camera) so it stays in frame
  rig.pivot.rotation.set(r.tilt * 0.12, 0.035 + r.tilt * 0.55, r.tilt * 0.4, 'YXZ');
}

// ---------------------------------------------------------------- third person: two-bone IK
const V = () => new THREE.Vector3();
const _S = V(), _E = V(), _W = V(), _T = V(), _P = V(), _d1 = V(), _d2 = V(), _ed = V(), _dir = V(), _pl = V();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _aim = new THREE.Quaternion(), _rq = new THREE.Quaternion();
const _ex = new THREE.Euler();
function rotateBoneWorld(bone, from, to) {
  _q1.setFromUnitVectors(from, to);
  // no scaling in the rig, so rotations can be read straight off the (fresh) world matrices
  _q1.multiply(_q2.setFromRotationMatrix(bone.matrixWorld));
  bone.quaternion.copy(_pq.setFromRotationMatrix(bone.parent.matrixWorld).invert().multiply(_q1));
  bone.updateMatrixWorld(true);
}
function ik2(up, fore, hand, target, pole) {
  _S.setFromMatrixPosition(up.matrixWorld); _E.setFromMatrixPosition(fore.matrixWorld); _W.setFromMatrixPosition(hand.matrixWorld);
  const a = _S.distanceTo(_E), b = _E.distanceTo(_W);
  const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, _S.distanceTo(target)));
  _dir.copy(target).sub(_S).normalize();
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  _pl.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
  _ed.copy(_S).addScaledVector(_dir, x).addScaledVector(_pl, h);
  rotateBoneWorld(up, _d1.copy(_E).sub(_S).normalize(), _d2.copy(_ed).sub(_S).normalize());
  _E.setFromMatrixPosition(fore.matrixWorld); _W.setFromMatrixPosition(hand.matrixWorld);
  _T.copy(_S).addScaledVector(_dir, d);
  rotateBoneWorld(fore, _d1.copy(_W).sub(_E).normalize(), _d2.copy(_T).sub(_E).normalize());
}
const _sup = V(), _tmp = V();
function armsIK(rig, s) {
  const { bones, rest } = rig;
  if (!bones['forearm.R'] || !rig.gun) return;
  for (const n of ['upperarm.L', 'upperarm.R', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R']) bones[n].quaternion.copy(rest[n].q);
  rig.root.updateMatrixWorld(true);
  const type = rig.gunType, H = HANDS[type] || HANDS.rifle, melee = !!H.r.melee, pistol = WEAPONS[type]?.slot === 2;
  _rq.setFromRotationMatrix(rig.model.matrixWorld);
  // aim frame: body yaw + view pitch (+ melee swing arcs, + a reload tilt)
  let px = s.pitch, py = 0, pz = 0, fwd = pistol ? 0.62 : 0.5, side = pistol ? -0.1 : -0.04, drop = pistol ? -0.05 : -0.12;
  if (melee) {
    const w = s.swing, e = Math.sin(Math.min(1, w * 1.6) * Math.PI);
    const kind = WEAPONS[type]?.swing;
    if (kind === 'slash') { const k = Math.min(1, w * 1.8); px += 0.7 - e * 0.5; pz += (0.9 - k * 1.8) * (w > 0 ? 1 : 0.4); py += w > 0 ? 0.6 - k * 1.2 : 0; side += w > 0 ? 0.15 - k * 0.35 : 0; }
    else if (kind === 'smash') { const k = Math.min(1, w * 1.5); px += w > 0 ? 1.4 - k * 2.3 : 0.9; drop += w > 0 ? 0.25 - k * 0.3 : 0; }
    else { px += 0.25; fwd += e * 0.18; drop -= 0.05; }
  }
  if (s.reload > 0) { const t = ss(s.reload / 0.14) * (1 - ss((s.reload - 0.84) / 0.16)); px += t * 0.35; pz += t * 0.5; }
  _aim.copy(_rq).multiply(_q1.setFromEuler(_ex.set(px, py, pz, 'YXZ')));
  // right hand: in front of the right shoulder along the aim direction
  _S.setFromMatrixPosition(bones['upperarm.R'].matrixWorld); _E.setFromMatrixPosition(bones['forearm.R'].matrixWorld); _W.setFromMatrixPosition(bones['hand.R'].matrixWorld);
  const reach = _S.distanceTo(_E) + _E.distanceTo(_W);
  _T.set(side, drop, -fwd * reach).applyQuaternion(_aim).add(_S);
  ik2(bones['upperarm.R'], bones['forearm.R'], bones['hand.R'], _T, _P.set(0.6, -1, 0.3).applyQuaternion(_rq));
  // orient the hand so the gun holder lines up with the aim
  const hand = bones['hand.R'];
  _q2.copy(_aim).multiply(_pq.copy(rig.gunHold.quaternion).invert());
  hand.quaternion.copy(_pq.setFromRotationMatrix(hand.parent.matrixWorld).invert().multiply(_q2)); hand.updateMatrixWorld(true);
  // left hand: the weapon's support point (handguard, foregrip, pistol cup, second hand on the handle)
  const L = H.l;
  if (!L) return;
  _sup.set(L.p[0], L.p[2], -L.p[1]);
  const g = rig.gun;
  if (s.reload > 0) { const r = reloadPose(type, g, s.reload, _tmp.copy(_sup)); _sup.lerp(r.hand, r.blend); if (g.userData.mag) { g.userData.mag.position.copy(g.userData.mag.userData.rest).add(r.mag); g.userData.mag.visible = r.magVis; } }
  else if (g.userData.mag) { g.userData.mag.position.copy(g.userData.mag.userData.rest); g.userData.mag.visible = true; }
  g.localToWorld(_sup);
  ik2(bones['upperarm.L'], bones['forearm.L'], bones['hand.L'], _sup, _P.set(-0.6, -1, 0.2).applyQuaternion(_rq));
}
