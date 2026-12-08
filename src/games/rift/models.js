import * as THREE from 'three';
import { skinTexture } from './textures.js';

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const TEAM = { a: 0x36a8ff, b: 0xff4d5e };

// ---------- guns
const metal = new THREE.MeshStandardMaterial({ color: 0x1f2229, roughness: 0.45, metalness: 0.6 });
const metal2 = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.5, metalness: 0.5 });
const skinMats = {};
export function skinMat(look) {
  if (!look) return new THREE.MeshStandardMaterial({ color: 0x5a606c, roughness: 0.6, metalness: 0.3 });
  if (skinMats[look]) return skinMats[look];
  const t = skinTexture(look);
  const anim = look === 'prism' || look === 'void';
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: look === 'gold' ? 0.25 : 0.5, metalness: look === 'gold' ? 0.8 : 0.25, emissive: anim || look === 'lava' || look === 'neongrid' || look === 'circuit' ? 0xffffff : 0, emissiveMap: anim || look === 'lava' || look === 'neongrid' || look === 'circuit' ? t : null, emissiveIntensity: anim ? 0.55 : 0.35 });
  m.userData.animated = anim;
  return (skinMats[look] = m);
}
export function tickSkins(t) {
  for (const m of Object.values(skinMats)) if (m.userData.animated) { m.map.offset.x = t * 0.12; m.map.offset.y = t * 0.05; }
}

export function makeGun(type, look) {
  const g = new THREE.Group();
  const s = skinMat(look);
  const add = (m, x, y, z, rx = 0) => { m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };
  if (type === 'rifle') {
    add(box(0.09, 0.13, 0.55, s), 0, 0, -0.05);
    add(box(0.07, 0.07, 0.42, metal), 0, 0.02, -0.5);
    add(box(0.05, 0.05, 0.12, metal2), 0, 0.02, -0.75);
    add(box(0.08, 0.2, 0.09, s), 0, -0.14, -0.1, 0.25);
    add(box(0.07, 0.15, 0.07, metal), 0, -0.12, 0.12, -0.3);
    add(box(0.08, 0.12, 0.26, s), 0, -0.03, 0.33);
    add(box(0.05, 0.06, 0.16, metal), 0, 0.1, -0.05);
    add(box(0.1, 0.015, 0.5, metal2), 0, 0.075, -0.1);
  } else if (type === 'smg') {
    add(box(0.09, 0.14, 0.4, s), 0, 0, 0);
    add(box(0.065, 0.065, 0.24, metal), 0, 0.02, -0.3);
    add(box(0.07, 0.26, 0.07, metal), 0, -0.18, -0.06);
    add(box(0.07, 0.14, 0.07, s), 0, -0.12, 0.13, -0.3);
    add(box(0.04, 0.04, 0.3, metal2), 0, 0.0, 0.33);
    add(box(0.05, 0.05, 0.1, metal), 0, 0.1, 0);
  } else if (type === 'sniper') {
    add(box(0.09, 0.13, 0.6, s), 0, 0, 0);
    add(box(0.06, 0.06, 0.75, metal), 0, 0.02, -0.65);
    add(box(0.08, 0.08, 0.12, metal2), 0, 0.02, -1.05);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 12), metal); scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.14, -0.05); g.add(scope);
    add(box(0.07, 0.14, 0.07, metal), 0, -0.12, 0.08, -0.3);
    add(box(0.09, 0.16, 0.32, s), 0, -0.03, 0.42);
    add(box(0.06, 0.12, 0.1, metal2), 0, -0.12, -0.15);
  } else {
    add(box(0.07, 0.1, 0.26, s), 0, 0.02, -0.04);
    add(box(0.065, 0.17, 0.08, metal), 0, -0.1, 0.05, -0.25);
    add(box(0.04, 0.04, 0.08, metal2), 0, 0.03, -0.2);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, { rifle: -0.82, smg: -0.45, sniper: -1.12, pistol: -0.25 }[type] ?? -0.55);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  return g;
}

// ---------- characters
export function makeCharacter(agent, team, look) {
  const root = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: agent.color, roughness: 0.55, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1f27, roughness: 0.7 });
  const acc = new THREE.MeshStandardMaterial({ color: agent.accent, roughness: 0.6 });
  const glow = new THREE.MeshBasicMaterial({ color: TEAM[team] });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.8 });
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const chest = box(0.5, 0.56, 0.28, body); chest.position.y = 0.32; torso.add(chest);
  const plate = box(0.42, 0.3, 0.06, acc); plate.position.set(0, 0.38, -0.16); torso.add(plate);
  const stripe = box(0.44, 0.04, 0.07, glow); stripe.position.set(0, 0.24, -0.165); torso.add(stripe);
  const belt = box(0.48, 0.1, 0.3, dark); belt.position.y = 0.02; torso.add(belt);
  const pack = box(0.36, 0.42, 0.16, dark); pack.position.set(0, 0.34, 0.21); torso.add(pack);
  const packGlow = box(0.05, 0.3, 0.02, glow); packGlow.position.set(0.1, 0.34, 0.3); torso.add(packGlow);
  for (const s of [-1, 1]) { const pad = box(0.18, 0.12, 0.3, acc); pad.position.set(s * 0.31, 0.57, 0); pad.rotation.z = s * 0.25; torso.add(pad); }
  // head
  const neck = new THREE.Group(); neck.position.y = 0.66; torso.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), skin); head.position.y = 0.14; neck.add(head);
  const helmetMat = acc;
  const hel = agent.helmet;
  if (hel === 'visor' || hel === 'dome' || hel === 'crest') {
    const h = new THREE.Mesh(new THREE.SphereGeometry(hel === 'dome' ? 0.2 : 0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hel === 'dome' ? body : helmetMat); h.position.y = 0.16; neck.add(h);
  }
  if (hel === 'hood') { const h = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 10), acc); h.position.y = 0.24; neck.add(h); }
  if (hel === 'crest') { const c = box(0.04, 0.14, 0.3, body); c.position.set(0, 0.34, 0.02); neck.add(c); }
  if (hel === 'halo') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 20), glow); t.rotation.x = Math.PI / 2; t.position.y = 0.42; neck.add(t); }
  if (hel === 'horns') for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), acc); c.position.set(s * 0.12, 0.33, 0); c.rotation.z = -s * 0.5; neck.add(c); }
  const visor = box(0.26, 0.07, 0.06, glow); visor.position.set(0, 0.16, -0.15); neck.add(visor);
  // arms (both reach to the gun)
  const arms = new THREE.Group(); arms.position.y = 0.5; torso.add(arms);
  const mkArm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.32, 0, 0); arms.add(sh);
    const up = box(0.13, 0.13, 0.36, body); up.position.z = -0.16; sh.add(up);
    const el = new THREE.Group(); el.position.z = -0.32; sh.add(el);
    const lo = box(0.11, 0.11, 0.32, dark); lo.position.z = -0.14; el.add(lo);
    const hand = box(0.1, 0.1, 0.1, skin); hand.position.z = -0.32; el.add(hand);
    return { sh, el };
  };
  const armR = mkArm(1), armL = mkArm(-1);
  armR.sh.rotation.y = 0.15; armL.sh.rotation.y = -0.5; armL.el.rotation.y = 0.55;
  const gunHold = new THREE.Group(); gunHold.position.set(0.12, -0.05, -0.55); arms.add(gunHold);
  // legs
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.14, 0, 0); hips.add(hip);
    const th = box(0.17, 0.46, 0.18, dark); th.position.y = -0.23; hip.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    const sh = box(0.15, 0.44, 0.16, body); sh.position.y = -0.22; knee.add(sh);
    const boot = box(0.16, 0.1, 0.26, dark); boot.position.set(0, -0.44, -0.04); knee.add(boot);
    legs.push({ hip, knee });
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const rig = { root, hips, torso, neck, arms, legs, gunHold, phase: Math.random() * 6, gun: null, deadT: 0 };
  root.userData.rig = rig;
  return rig;
}

export function setRigGun(rig, type, look) {
  if (rig.gun) rig.gunHold.remove(rig.gun);
  rig.gun = makeGun(type, look);
  rig.gunHold.add(rig.gun);
}

// pose the rig from movement state
export function animateRig(rig, s, dt) {
  const { hips, torso, neck, arms, legs, root } = rig;
  if (s.dead) {
    rig.deadT = Math.min(1, rig.deadT + dt * 3);
    root.rotation.x = -Math.PI / 2 * rig.deadT * (1 - 0.1 * Math.sin(rig.deadT * 3));
    root.position.y = s.p[1] + 0.15 * rig.deadT;
    return;
  }
  rig.deadT = 0; root.rotation.x = 0;
  root.position.set(s.p[0], s.p[1], s.p[2]);
  root.rotation.y = s.yaw;
  const sp = Math.min(1, s.speed / 8);
  rig.phase += dt * (4 + s.speed * 1.1);
  const crouch = s.crouch ? 1 : 0;
  hips.position.y = 0.95 - crouch * 0.4;
  const sw = Math.sin(rig.phase) * 0.75 * sp;
  if (s.air) {
    legs[0].hip.rotation.x = 0.7; legs[0].knee.rotation.x = -1.1;
    legs[1].hip.rotation.x = 0.2; legs[1].knee.rotation.x = -0.5;
  } else if (s.slide) {
    legs[0].hip.rotation.x = 1.2; legs[0].knee.rotation.x = -0.2; legs[1].hip.rotation.x = 0.6; legs[1].knee.rotation.x = -1.2;
    hips.position.y = 0.45;
  } else {
    legs[0].hip.rotation.x = sw + crouch * 1.1; legs[0].knee.rotation.x = -Math.max(0, -Math.sin(rig.phase)) * 0.9 * sp - crouch * 1.6;
    legs[1].hip.rotation.x = -sw + crouch * 1.1; legs[1].knee.rotation.x = -Math.max(0, Math.sin(rig.phase)) * 0.9 * sp - crouch * 1.6;
  }
  torso.rotation.x = -s.pitch * 0.35 + crouch * 0.15;
  arms.rotation.x = s.pitch * 0.65 - crouch * 0.15;
  neck.rotation.x = s.pitch * 0.3;
  torso.rotation.z = s.wall ? s.wall * 0.25 : 0;
  hips.position.y += Math.abs(Math.sin(rig.phase)) * 0.05 * sp;
}

// ---------- first-person viewmodel
export function makeViewmodel(agent) {
  const vm = new THREE.Group();
  const sleeve = new THREE.MeshStandardMaterial({ color: agent.color, roughness: 0.6 });
  const cuff = new THREE.MeshStandardMaterial({ color: agent.accent, roughness: 0.6 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x1c1f27, roughness: 0.7 });
  const holder = new THREE.Group(); vm.add(holder);
  holder.scale.setScalar(0.62);
  // right hand on the grip, forearm running back and down out of view
  const rh = box(0.1, 0.12, 0.12, glove); rh.position.set(0.02, -0.14, 0.1); holder.add(rh);
  const rArm = new THREE.Group(); rArm.position.set(0.04, -0.17, 0.16); rArm.rotation.set(-0.35, -0.12, 0); holder.add(rArm);
  const rf = box(0.13, 0.13, 0.55, sleeve); rf.position.z = 0.28; rArm.add(rf);
  const rc = box(0.15, 0.15, 0.06, cuff); rc.position.z = 0.02; rArm.add(rc);
  // left hand on the handguard
  const lh = box(0.11, 0.1, 0.13, glove); lh.position.set(-0.03, -0.09, -0.36); holder.add(lh);
  const lArm = new THREE.Group(); lArm.position.set(-0.07, -0.12, -0.3); lArm.rotation.set(-0.25, 0.75, 0); holder.add(lArm);
  const lf = box(0.12, 0.12, 0.6, sleeve); lf.position.z = 0.3; lArm.add(lf);
  const lc = box(0.14, 0.14, 0.06, cuff); lc.position.z = 0.03; lArm.add(lc);
  vm.userData.holder = holder;
  return vm;
}
