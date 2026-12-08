// Agents and guns modelled in Blender (public/models/*.glb), cloned per actor and
// animated procedurally by rotating named bones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { skinMat } from './models.js';

const TEAM = { a: 0x36a8ff, b: 0xff4d5e };
const base = new URL('../models/', location.href).href;
let agentGLTF = null, gunsGLTF = null;
export let ready = false;

export async function loadAssets(onProgress) {
  if (ready) return true;
  const loader = new GLTFLoader();
  try {
    const [a, g] = await Promise.all([loader.loadAsync(base + 'agent.glb', onProgress), loader.loadAsync(base + 'guns.glb')]);
    agentGLTF = a; gunsGLTF = g;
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

export function makeAgentRig(agent, team) {
  const root = skClone(agentGLTF.scene);
  const mats = agentMaterials(agent, team);
  root.traverse(o => {
    if (o.isMesh) {
      o.material = mats[o.material.name] || o.material;
      o.castShadow = true; o.frustumCulled = false;
      if (o.name.startsWith('acc_')) o.visible = o.name.startsWith('acc_' + agent.id + '_');
    }
  });
  const b = n => root.getObjectByName(n.replace('.', ''));
  const bones = {};
  for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'upperarm.L', 'upperarm.R', 'hand.R']) bones[n] = b(n);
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

export function makeGunModel(type, look) {
  const src = gunsGLTF.scene.getObjectByName('gun_' + type);
  const g = src.clone(true);
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  const skin = look ? skinMat(look) : null;
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const nm = mats.map(m => {
      if (m.name === 'GunBody' && skin) return skin;
      if (m.name === 'GunAccent' || m.name === 'GunGlass') { const c = m.clone(); c.toneMapped = false; c.emissiveIntensity = 2; return c; }
      return m;
    });
    o.material = Array.isArray(o.material) ? nm : nm[0];
  });
  const muzzle = g.getObjectByName('muzzle_' + type) || new THREE.Object3D();
  g.userData.muzzle = muzzle;
  return g;
}

export function setGun(rig, type, look) {
  if (rig.gun) rig.gunHold.remove(rig.gun);
  rig.gun = makeGunModel(type, look);
  rig.gunHold.add(rig.gun);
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
}

// First-person arms: same model, only arms + gun drawn
export function makeFPArms(agent, team) {
  const rig = makeAgentRig(agent, team);
  rig.model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = false;
    const keep = /^P_(bracer|glove)/.test(o.name);
    o.visible = keep;
    if (o.name.startsWith('P_bracer')) { o.material = o.material.clone(); o.material.color.set(agent.accent).lerp(new THREE.Color(0x3a3f4c), 0.5); }
  });
  rig.leftArm = [];
  rig.model.traverse(o => { if (o.isMesh && /^P_(bracer|glove)L/.test(o.name)) rig.leftArm.push(o); });
  return rig;
}
