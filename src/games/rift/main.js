import { guardZoom, wheelStepper, isTrackpad, inputPickerHTML, bindInputPicker } from '../../core/input.js';
import * as THREE from 'three';
import { mountHeader, esc, toast, coinToast, fmt } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality, dropQuality, fpsWatch } from '../../core/quality.js';
import { AGENTS, WEAPONS, PRIMARIES, SECONDARIES, MELEES, SKINS, skinById, RARITY, CRATES, rollSkin, DUPE_REFUND, MAPS, DIFFS } from './data.js';
import { buildMap } from './maps.js';
import { World } from './world.js';
import { Match, makeBots, GUN_LADDER } from './game.js';
import { FX, Casings, snd, audioCtx } from './fx.js';
import { makeCharacter, setRigGun, animateRig, makeGun, makeViewmodel, tickSkins } from './models.js';
import { skinTexture } from './textures.js';
import * as R3 from './rig3d.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { createChat } from './chat.js';
import { warmBaked, bakedProgress } from './bakedmap.js';
import './style.css';

const header = mountHeader({ crumb: 'Fields', home: '../index.html' });
document.title = 'Fields · Physics Revision Hub';
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);

// ---------------- renderer
let Q = getQuality();
const renderer = new THREE.WebGLRenderer({ antialias: Q.antialias, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio * Q.pixelRatio, Q.maxPR));
renderer.shadowMap.enabled = Q.shadows;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;
let scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 900);
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.4); vmSun.position.set(1, 2, 1); vmScene.add(vmSun);
let composer = null, bloom = null, renderPass = null, gradePass = null;
// viewmodel drawn inside the post chain so bloom and the grade hit the gun and hands too
class VMPass extends Pass {
  constructor() { super(); this.needsSwap = false; }
  render(r, writeBuffer, readBuffer) {
    if (!G.vm?.visible) return;
    r.setRenderTarget(this.renderToScreen ? null : readBuffer);
    const ac = r.autoClear; r.autoClear = false; r.clearDepth(); vmCam.fov = 62; vmCam.updateProjectionMatrix();
    r.render(vmScene, vmCam); r.autoClear = ac;
  }
}
// film-style grade in display space: contrast, cool shadows / warm highlights, vignette, grain, edge fringing
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 1 }, uGrain: { value: 1 }, uHurt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uCA, uGrain, uHurt; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 61.7) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec3 c;
      if (uCA > 0.0) { vec2 o = d * 0.006 * uCA * r2 * 4.0; c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b); }
      else c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 0.86);                                   // a little desaturated
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);                    // s-curve contrast
      c *= mix(vec3(0.9, 1.0, 1.06), vec3(1.05, 1.0, 0.93), smoothstep(0.15, 0.75, l)); // teal shadows, warm highlights
      c = max(c - 0.012, 0.0) * 1.012;                              // deeper blacks
      c *= 1.0 - smoothstep(0.12, 0.62, r2 * 1.6) * 0.42;           // vignette
      c = mix(c, vec3(0.55, 0.02, 0.02), uHurt * smoothstep(0.05, 0.4, r2) * 0.6);
      c += (h(vUv * 913.0) - 0.5) * 0.035 * uGrain;                 // grain
      gl_FragColor = vec4(c, 1.0);
    }`,
};
function buildComposer() {
  composer = new EffectComposer(renderer);
  renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  composer.addPass(new VMPass());
  bloom = null;
  if (Q.level !== 'low') { bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.4, 0.85); composer.addPass(bloom); }
  composer.addPass(new OutputPass());
  gradePass = new ShaderPass(GradeShader); gradePass.uniforms.uCA.value = Q.level === 'low' ? 0 : 1; gradePass.uniforms.uGrain.value = 1;
  composer.addPass(gradePass);
}
buildComposer();
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); composer?.setSize(w, h); camera.aspect = vmCam.aspect = w / h; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const ui = document.createElement('div'); ui.style.cssText = 'position:absolute;inset:0'; stage.appendChild(ui);
const sd = () => Account.data.shooter;
const settings = () => ({ sens: sd().sens || 1, fov: sd().fov || 90, xc: sd().xc || '#c6ff2e', ads: sd().ads || 'auto' });
// trackpad-friendly: aim down sights toggles on a (two-finger) click instead of needing a held click
const adsToggle = () => { const a = settings().ads; return a === 'toggle' || (a === 'auto' && isTrackpad()); };
guardZoom();

// ---------------- menu scene (agent on a pedestal)
const menu = { scene: new THREE.Scene(), rig: null, gun: null, tab: 'play', mode: 'tdm', map: 'facility', diff: 'normal', size: 5, preview: 'agent' };
{
  const s = menu.scene;
  s.background = new THREE.Color(0x0a0b12);
  s.fog = new THREE.Fog(0x0a0b12, 8, 30);
  s.add(new THREE.HemisphereLight(0xb8c4ff, 0x221a33, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); s.add(key);
  const rim = new THREE.DirectionalLight(0xff3d7f, 2.5); rim.position.set(-4, 3, -3); s.add(rim);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 40), new THREE.MeshStandardMaterial({ color: 0x1a1d29, roughness: 0.4, metalness: 0.6 }));
  ped.position.y = -0.15; s.add(ped);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.03, 8, 64), new THREE.MeshBasicMaterial({ color: 0xff3d7f })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; s.add(ring);
  const grid = new THREE.GridHelper(60, 60, 0x2a2e40, 0x161925); grid.position.y = -0.3; s.add(grid);
  menu.ring = ring;
}
const menuCam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
function setMenuAgent() {
  if (menu.rig) menu.scene.remove(menu.rig.root);
  if (menu.gun) { menu.scene.remove(menu.gun); menu.gun = null; }
  const agent = AGENTS.find(a => a.id === sd().agent) || AGENTS[0];
  const prim = sd().primary || 'rifle';
  if (R3.ready) { menu.rig = R3.makeAgentRig(agent, 'a'); R3.setGun(menu.rig, prim, skinById(sd().equipped[prim])?.look); }
  else { menu.rig = makeCharacter(agent, 'a', null); setRigGun(menu.rig, prim, skinById(sd().equipped[prim])?.look); }
  menu.scene.add(menu.rig.root);
  menu.ring.material.color.set(agent.color);
  menu.preview = 'agent';
}
function setMenuGun(skin) {
  if (menu.gun) menu.scene.remove(menu.gun);
  menu.gun = R3.ready ? R3.makeGunModel(skin.weapon, skin.look) : makeGun(skin.weapon, skin.look);
  menu.gun.scale.setScalar(2.2);
  menu.gun.position.set(0, 1.3, 0);
  menu.scene.add(menu.gun);
  if (menu.rig) menu.rig.root.visible = false;
  menu.preview = 'gun';
}

// ---------------- input
const keys = {};
const mouse = { dx: 0, dy: 0, l: false, r: false, lastDx: 0 };
let locked = false;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (!G.match && e.code === 'Enter') { const go = ui.querySelector('#go'); if (go) { e.preventDefault(); go.click(); return; } }
  if (G.match && !G.match.over && (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'KeyY' && G.match.cfg.mode === 'tdm'))) {
    e.preventDefault(); keys[e.code] = false; chat.open(e.code === 'KeyY' ? 'team' : 'all'); return;
  }
  if (G.match && locked) {
    if (['Space', 'Tab', 'ControlLeft', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
    const me = G.match.me;
    if (e.code === 'Digit1') me.switchTo(1);
    if (e.code === 'Digit2') me.switchTo(2);
    if (e.code === 'Digit3') me.switchTo(3);
    if (e.code === 'KeyF') G.match.quickMelee(me);
    if (e.code === 'KeyR') me.startReload();
    if (e.code === 'KeyQ') G.match.useAbility(me, 'q');
    if (e.code === 'KeyE') G.match.useAbility(me, 'e');
    if (e.code === 'KeyV') G.match.thirdPerson = !G.match.thirdPerson;
    if (e.code === 'KeyH' || e.code === 'KeyG') { if (!G.match.useMed(me)) snd.empty(); }
  }
  if (e.code === 'Tab' && G.match) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const wheelStep = wheelStepper();   // one weapon per swipe on a trackpad, one per notch on a wheel
addEventListener('wheel', e => { if (G.match && locked) { const st = wheelStep(e); if (st) { const me = G.match.me; me.switchTo(((me.slot - 1 + (st > 0 ? 1 : 2)) % 3) + 1); } } }, { passive: true });
canvas.addEventListener('mousedown', e => {
  if (!G.match) return;
  if (!locked) { lockPointer(); return; }
  if (e.button === 0) mouse.l = true;
  if (e.button === 2) { mouse.r = adsToggle() ? !mouse.r : true; const me = G.match.me; if (me.weapon().id === 'sniper' && me.reloadT <= 0) me.scoped = !me.scoped; }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2 && !adsToggle()) mouse.r = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// Chrome sometimes reports one huge movement right after pointer lock (or when the cursor warps), which used to
// snap the view to the ceiling at match start. Drop the first few ms after locking and any single absurd jump.
let lockAt = 0;
addEventListener('mousemove', e => {
  if (!locked) return;
  if (performance.now() - lockAt < 120) return;
  if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 300) return;
  mouse.dx += e.movementX; mouse.dy += e.movementY;
});
function lockPointer() {
  audioCtx();
  const fail = () => { if (G.match && !G.match.over && document.pointerLockElement !== canvas) showPause(); };
  const plain = () => { try { const q = canvas.requestPointerLock(); q?.catch?.(fail); } catch { fail(); } };
  try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) p.catch(plain); } catch { plain(); }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) { lockAt = performance.now(); mouse.dx = 0; mouse.dy = 0; }
  if (G.match && !G.match.over) { if (!locked) { if (!chat.isOpen) showPause(); } else hidePause(); }
});

// ---------------- game state
const G = { match: null, world: null, map: null, fx: null, room: null, look: { yaw: 0, pitch: 0 }, vm: null, vmGun: null, bob: 0, dip: 0, roll: 0, kick: 0, hud: null, earned: 0, lobby: null };

const chat = createChat({
  ui, getRoom: () => G.room,
  me: () => G.match ? { name: G.match.me.name, team: G.match.cfg.mode === 'tdm' ? G.match.me.team : null } : { name: Account.user?.name || 'Guest', team: null },
  teamOf: a => a.team,
  onOpenChange: open => { if (open) { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; } },
});
G.chat = chat;

function startMatch(cfg, roster, myId, isAuthority) {
  endMatchCleanup();
  scene = new THREE.Scene();
  G.map = buildMap(cfg.map, scene, Q, renderer);
  if (renderPass) renderPass.scene = scene;
  G.world = new World(G.map.boxes, G.map.def);
  G.world.buildNav();
  G.fx = new FX(scene);
  const net = G.room ? { send: m => G.room.send(m) } : null;
  const m = G.match = new Match({ scene, world: G.world, fx: G.fx, cfg: { ...cfg, diff: DIFFS[cfg.diff] }, roster, myId, isAuthority, net });
  G.earned = 0;
  const me = m.me;
  G.look.yaw = me.mover.yaw; G.look.pitch = 0;
  // viewmodel
  const indoor = !!G.map.def.indoor; vmSun.intensity = indoor ? 0.7 : 1.4;
  vmScene.clear(); vmScene.add(new THREE.HemisphereLight(0xffffff, 0x445566, indoor ? 0.55 : 2.2), vmSun);
  renderer.toneMappingExposure = indoor ? 0.75 : 1.05;
  if (bloom) { bloom.strength = indoor ? 0.32 : (Q.level === 'high' ? 0.55 : 0.4); bloom.threshold = indoor ? 0.86 : 0.82; bloom.radius = indoor ? 0.35 : 0.5; }
  if (R3.ready && R3.hasFPArms()) { G.fpRig = R3.makeFPRig(me.agent, cfg.mode === 'ffa' ? 'a' : me.team); G.vm = G.fpRig.root; vmScene.add(G.fpRig.arms); }
  else if (R3.ready) { G.fpRig = R3.makeFPArms(me.agent, cfg.mode === 'ffa' ? 'a' : me.team); G.vm = G.fpRig.root; }
  else { G.fpRig = null; G.vm = makeViewmodel(me.agent); }
  vmScene.add(G.vm);
  G.casings = new Casings(vmScene);
  vmScene.environment = scene.environment;
  refreshVM();
  m.onSwitch = a => { if (a.local) refreshVM(); };
  m.vmMuzzle = () => { scene.updateMatrixWorld(); const p = G.vmGun.userData.muzzle.getWorldPosition(new THREE.Vector3()); return vmToWorld(p); };
  m.onLocalShot = w => {
    snd.shot(w.id, 1); G.kick = Math.min(1, G.kick + (w.id === 'sniper' ? 1 : 0.35)); G.fx.flash(G.vmGun.userData.muzzle);
    G.fx.muzzleLight(m.vmMuzzle(), w.id === 'sniper' || w.id === 'shotgun' ? 1.6 : 1);
    // brass out of the ejection port, light on the hands
    vmScene.updateMatrixWorld();
    const mz = G.vmGun.userData.muzzle, gq = G.vmGun.getWorldQuaternion(new THREE.Quaternion());
    const port = mz.localToWorld(new THREE.Vector3(0.015, 0.02, Math.abs(mz.position.z) * 0.62));
    G.casings.eject(port, new THREE.Vector3(1, 0.2, 0.15).applyQuaternion(gq), new THREE.Vector3(0, 1, 0).applyQuaternion(gq));
    G.casings.muzzle(mz.getWorldPosition(new THREE.Vector3()));
    G.shake = Math.min(1, (G.shake || 0) + (w.id === 'sniper' || w.id === 'shotgun' ? 0.5 : 0.12));
  };
  m.onLocalSwing = (w, hit) => { G.kick = Math.min(1, G.kick + 0.2); };
  m.onLocalHit = (to, dmg, head) => { head ? snd.head() : snd.hit(); flashHit(head); dmgNumber(to, dmg, head); };
  m.onLocalHurt = (from, dmg) => { if (from && from !== m.me) hurtFrom(from); snd.hurt(); const h = G.hud?.querySelector('.hurt'); if (h) { h.classList.add('on'); setTimeout(() => h.classList.remove('on'), 80); } };
  m.onKill = (k, v, head) => {
    if (k && k !== v && !k.local) m.firstBlood = true;
    if (k?.local && v !== k) {
      snd.kill(); flashKill();
      const first = !m.firstBlood; m.firstBlood = true;
      const c = 8 + (head ? 4 : 0) + Math.min(10, Math.max(0, k.streak - 1) * 2) + (first ? 10 : 0); // streaks and first blood pay a little extra
      G.earned += c;
      Account.update(d => { d.shooter.kills++; });
      const streakTxt = k.streak >= 7 ? 'GODLIKE' : ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE', 'UNSTOPPABLE'][k.streak] || ''; // used to say GODLIKE on every single kill
      killBanner(`ELIMINATED ${v.name}`, `${first ? 'FIRST BLOOD · ' : ''}${head ? 'Headshot · ' : ''}${streakTxt ? `${streakTxt} · ` : ''}+${c} coins`);
    }
    if (v.local) { Account.update(d => { d.shooter.deaths++; }); G.killcam = k && k !== v ? { id: k.id, name: k.name, hp: k.dead ? 0 : Math.max(1, Math.round(k.hp)), head } : null; G.kcLook = null; }
    if (m.isAuthority && k && k !== v) {
      if (k.isBot) chat.botSay(k, head ? 'head' : 'kill', 0.18);
      else if (v.isBot) chat.botSay(v, 'died', 0.22);
    }
  };
  m.onEnd = () => { if (m.isAuthority) { const bots = m.actors.filter(a => a.isBot); for (const b of bots.slice(0, 2)) chat.botSay(b, 'end', 0.7); } showEnd(); };
  if (isAuthority) setTimeout(() => { const b = m.actors.filter(a => a.isBot); if (b.length) chat.botSay(b[(Math.random() * b.length) | 0], 'start', 0.8); }, 1500);
  buildHUD();
  ui.querySelector('.screen')?.remove(); ui.querySelector('.lobby')?.remove();
  stage.classList.add('full'); header.style.display = 'none'; resize();
  lockPointer();
}
function endMatchCleanup() {
  if (G.match) { G.match.dispose(); G.match = null; }
  if (G.map) { G.map.dispose(); G.map = null; }
  chat.detach();
  G.hud?.remove(); G.hud = null;
  ui.querySelectorAll('.pause,.endscr').forEach(x => x.remove());
}
// first-person materials: real metal, rubber gloves, armoured bracers, so the map's reflections read on them
const VM_LOOK = {
  GunBody: m => { m.metalness = Math.max(m.metalness, 0.55); m.roughness = 0.36; },
  GunMetal: m => { m.metalness = 0.92; m.roughness = 0.28; },
  GunGrip: m => { m.roughness = 0.72; m.color.multiplyScalar(0.8); },
  Trim: m => { m.color.set(0x23262b); m.roughness = 0.55; m.metalness = 0.3; },
  Armor2: m => { m.color.set(0x6d7584); m.metalness = 0.75; m.roughness = 0.3; },
  Suit: m => { m.roughness = 0.85; },
};
function tacticalVM(root) {
  root.traverse(o => {
    if (!o.isMesh || o.userData.tac) return;
    const f = VM_LOOK[o.material?.name];
    if (!f) return;
    o.material = o.material.clone(); f(o.material); o.material.envMapIntensity = 1.15; o.userData.tac = true;
  });
}
function refreshVM() {
  const me = G.match.me, w = me.weapon();
  if (G.fpRig) {
    if (G.fpRig.fp) R3.setFPWeapon(G.fpRig, w.id, skinById(sd().equipped[w.id])?.look);
    else R3.setGun(G.fpRig, w.id, skinById(sd().equipped[w.id])?.look, true);
    G.vmGun = G.fpRig.gun;
    tacticalVM(G.vm);
    if (!G.fpRig.fp) for (const o of G.fpRig.leftArm) o.visible = w.slot === 1;
    G.fpRig.gun.traverse(o => { if (o.isMesh) o.castShadow = false; });
    return;
  }
  const holder = G.vm.userData.holder;
  if (G.vmGun) holder.remove(G.vmGun);
  G.vmGun = makeGun(w.id, skinById(sd().equipped[w.id])?.look);
  holder.add(G.vmGun);
  holder.position.set(0, 0, 0);
  G.vmGun.position.set(0, 0, 0);
  G.vm.position.set(0.2, -0.2, -0.45);
}
const tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
function vmToWorld(p) {
  // project the viewmodel-space muzzle into the world camera's view
  tmpV.copy(p).project(vmCam);
  tmpV.unproject(camera);
  const eye = camera.position;
  const dir = tmpV.sub(eye).normalize();
  return [eye.x + dir.x * 0.9, eye.y + dir.y * 0.9, eye.z + dir.z * 0.9];
}

// ---------------- HUD
function buildHUD() {
  G.hud?.remove();
  const h = G.hud = document.createElement('div');
  h.className = 'hud';
  const me = G.match.me;
  const ag = me.agent, col = '#' + ag.color.toString(16).padStart(6, '0');
  const tdm = G.match.cfg.mode === 'tdm';
  const ticks = []; for (let d = -360; d <= 720; d += 5) { const n = ((d % 360) + 360) % 360; const lab = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[n]; ticks.push(`<i class="${lab ? 'big' : d % 15 === 0 ? 'mid' : ''}" style="left:${(d + 360) * 4}px">${lab ? `<b>${lab}</b>` : d % 15 === 0 ? `<small>${String(n).padStart(3, '0')}</small>` : ''}</i>`); }
  h.innerHTML = `
    <div class="hurt"></div>
    <div class="scope" style="display:none"></div>
    <div class="corners"><i></i><i></i><i></i><i></i></div>
    <div class="xh" style="--xc:${settings().xc}"><i class="h1"></i><i class="h2"></i><i class="v1"></i><i class="v2"></i><i class="dot"></i></div>
    <div class="hm"></div><div class="dmgs"></div><div class="dirs"></div>
    <div class="speed"></div>
    <div class="tpanel tl"><div class="rec"><i></i>REC <span class="rect">00:00:00</span></div><div class="opr">OPR ${esc((Account.user?.name || 'GUEST').toUpperCase())} · ${esc(ag.name.toUpperCase())}</div></div>
    <div class="tpanel comms"><span class="tag">COMMS</span><div class="nocomms">NO TRANSMISSIONS</div></div>
    <div class="compass"><div class="tape">${ticks.join('')}</div><div class="caret"></div><div class="hdg">000° N</div></div>
    <div class="top"></div>
    <div class="tpanel obj"><span class="tag">OBJECTIVE</span><div class="oname">${tdm ? 'TEAM DEATHMATCH' : G.match.cfg.gun ? 'GUN GAME' : 'FREE FOR ALL'}</div><div class="orow"><span class="otext"></span><span class="oval"></span></div><div class="obar"><i></i></div></div>
    <div class="feed"></div>
    <div class="marks"></div>
    <div class="killban"><b></b><span></span></div>
    <div class="tpanel hull"><span class="tag">HULL</span><div class="hrow"><span>SUIT INTEGRITY</span><em class="hstate">NOMINAL</em></div><div class="segs">${'<i></i>'.repeat(20)}</div><div class="hnum"><b class="hpnum">100</b><span>/ 100</span><em class="shv"></em></div><div class="bar sh"><i style="width:0"></i></div></div>
    <div class="tpanel suit"><span class="tag">SUIT</span><div class="kv"><span>SPD</span><b class="vspd">0.0 m/s</b></div><div class="kv"><span>ALT</span><b class="valt">0.0 m</b></div><div class="kv"><span>MODE</span><b class="vmode">STILL</b></div><div class="kv med"><span>MED</span><b class="vmed">1/3 [H]</b></div>
      ${['q', 'e'].map(k => `<div class="kv ab" data-k="${k}" style="--c:${col}"><span>${k.toUpperCase()}</span><b class="abn">${esc(ag[k].name.toUpperCase())}</b><em></em><div class="cd"></div></div>`).join('')}</div>
    <div class="tpanel wpn"><span class="tag">ARMS</span><div class="slots"><span class="s1">1 PRIMARY</span><span class="s2">2 SIDEARM</span><span class="s3">3 MELEE</span></div><div class="wname"></div><div class="ammo"><b>0</b><span>/0</span></div><div class="wstate">READY</div></div>
    <div class="perf"></div>
    <div class="deadwrap"></div>
    <div class="sbwrap"></div>`;
  ui.appendChild(h);
  chat.attach(h.querySelector('.comms'));
  const baked = G.map.baked;
  if (baked && !baked.ready) {
    const ov = document.createElement('div'); ov.className = 'mapload';
    ov.innerHTML = `<div><b>ESTABLISHING LINK</b><span>loading ${esc((MAPS.find(x => x.id === G.match.cfg.map)?.name || '').toUpperCase())}</span><i><u></u></i></div>`;
    h.appendChild(ov);
    const tick = () => { if (!ov.isConnected) return; ov.querySelector('u').style.width = Math.round(bakedProgress() * 100) + '%'; if (!baked.ready) setTimeout(tick, 150); };
    tick();
    baked.onReady = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 500); bootSequence(); };
  } else bootSequence();
}
let perfFps = 60, perfLast = performance.now();
function perfTick() { const n = performance.now(), d = n - perfLast; perfLast = n; if (d > 0 && d < 500) perfFps += (1000 / d - perfFps) * 0.05; requestAnimationFrame(perfTick); }
requestAnimationFrame(perfTick);
function bootSequence() {
  const me = G.match.me, mapName = (MAPS.find(x => x.id === G.match.cfg.map)?.name || '').toUpperCase();
  const lines = [['link', `RIFT PROTOCOL // ${mapName}`], ['unit', `${me.agent.name.toUpperCase()} · ${me.agent.role.toUpperCase()}`], ['opr', (Account.user?.name || 'Guest').toUpperCase()],
    ['arms', `${WEAPONS[me.primary]?.name || ''} · ${WEAPONS[me.secondary]?.name || ''} · ${WEAPONS[me.meleeW]?.name || ''}`.toUpperCase()], ['suit', 'hull integrity nominal'], ['comms', 'channel open']];
  const b = document.createElement('div'); b.className = 'boot';
  G.hud.appendChild(b);
  lines.forEach(([k, v], i) => setTimeout(() => { if (!b.isConnected) return; const t = (i * 0.37 + Math.random() * 0.08).toFixed(3); b.insertAdjacentHTML('beforeend', `<div><span>[${t.padStart(7, ' ')}]</span><b>${k}</b><em>${esc(v)}</em><i>[ OK ]</i></div>`); }, 120 + i * 190));
  setTimeout(() => b.classList.add('out'), 120 + lines.length * 190 + 500);
  setTimeout(() => b.remove(), 120 + lines.length * 190 + 1100);
}
function flashHit(head) { const hm = G.hud?.querySelector('.hm'); if (!hm) return; hm.classList.toggle('head', head); hm.classList.add('on'); clearTimeout(flashHit.t); flashHit.t = setTimeout(() => hm.classList.remove('on'), 90); }
// floating damage numbers above whoever you hit; rapid hits on the same target stack into one number
const _v = new THREE.Vector3();
function dmgNumber(to, dmg, head) {
  const box = G.hud?.querySelector('.dmgs'); if (!box) return;
  G.dmgNums = G.dmgNums || [];
  let n = G.dmgNums.find(x => x.id === to.id && x.age < 0.7);
  if (!n) { n = { id: to.id, total: 0, age: 0, el: document.createElement('b'), jx: (Math.random() - 0.5) * 30 }; box.appendChild(n.el); G.dmgNums.push(n); }
  n.total += dmg; n.age = 0; n.head = n.head || head;
  n.el.textContent = Math.round(n.total); n.el.className = head ? 'head' : '';
  n.el.style.animation = 'none'; void n.el.offsetWidth; n.el.style.animation = '';
}
// red arcs round the crosshair pointing at whoever is shooting you
function hurtFrom(from) {
  const box = G.hud?.querySelector('.dirs'); if (!box) return;
  G.hurtDirs = G.hurtDirs || [];
  let d = G.hurtDirs.find(x => x.id === from.id);
  if (!d) { d = { id: from.id, el: document.createElement('i') }; box.appendChild(d.el); G.hurtDirs.push(d); }
  d.p = [...from.mover.p]; d.t = 1.2;
}
function tickCombatFX(dt) {
  const me = G.match.me, w = innerWidth, h = innerHeight;
  for (const n of G.dmgNums || []) {
    n.age += dt;
    const a = G.match.actors.find(x => x.id === n.id);
    if (a) { n.p = [a.mover.p[0], a.mover.p[1] + 2.05, a.mover.p[2]]; }
    if (n.p) {
      _v.set(n.p[0], n.p[1], n.p[2]).project(camera);
      const on = _v.z < 1;
      n.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w + n.jx}px, ${(-_v.y * 0.5 + 0.5) * h - n.age * 60}px) translate(-50%, -50%)`;
      n.el.style.opacity = on ? Math.max(0, Math.min(1, 1.6 - n.age * 1.6)) : 0;
    }
  }
  if (G.dmgNums) G.dmgNums = G.dmgNums.filter(n => { if (n.age > 1.1) { n.el.remove(); return false; } return true; });
  const yaw = G.look.yaw, p = me.mover.p;
  for (const d of G.hurtDirs || []) {
    d.t -= dt;
    const dx = d.p[0] - p[0], dz = d.p[2] - p[2];
    const x = dx * Math.cos(yaw) - dz * Math.sin(yaw), z = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    d.el.style.transform = `rotate(${Math.atan2(x, z)}rad)`;
    d.el.style.opacity = Math.max(0, Math.min(1, d.t));
  }
  if (G.hurtDirs) G.hurtDirs = G.hurtDirs.filter(d => { if (d.t <= 0) { d.el.remove(); return false; } return true; });
}
function flashKill() { const hm = G.hud?.querySelector('.hm'); if (!hm) return; hm.classList.remove('kill'); void hm.offsetWidth; hm.classList.add('kill'); clearTimeout(flashKill.t); flashKill.t = setTimeout(() => hm.classList.remove('kill'), 450); }
function killBanner(a, b) { const k = G.hud?.querySelector('.killban'); if (!k) return; k.querySelector('b').textContent = a; k.querySelector('span').textContent = b; k.classList.remove('on'); void k.offsetWidth; k.classList.add('on'); }
const fmtClock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let hudT = 0;
function updateHUD(dt) {
  const m = G.match, h = G.hud; if (!m || !h) return;
  const me = m.me, w = me.weapon();
  const hp = Math.max(0, Math.ceil(me.hp));
  h.querySelector('.hpnum').textContent = hp;
  const segOn = Math.ceil(hp / 5);
  h.querySelectorAll('.segs i').forEach((e, i) => { e.className = i < segOn ? (hp <= 30 ? 'crit' : hp <= 60 ? 'warn' : 'on') : ''; });
  const hs = h.querySelector('.hstate'); hs.textContent = me.dead ? 'OFFLINE' : hp <= 30 ? 'CRITICAL' : hp <= 60 ? 'DAMAGED' : 'NOMINAL'; hs.className = 'hstate ' + (hp <= 30 ? 'crit' : hp <= 60 ? 'warn' : '');
  h.querySelector('.bar.sh i').style.width = me.shield + '%';
  h.querySelector('.shv').textContent = me.shield > 0 ? `+${Math.ceil(me.shield)} SHIELD` : '';
  h.querySelector('.ammo b').textContent = w.melee ? '∞' : me.reloadT > 0 ? '--' : String(me.ammo[w.id]).padStart(2, '0');
  h.querySelector('.ammo span').textContent = w.melee ? ' MELEE' : ' / ' + w.mag;
  h.querySelector('.wname').textContent = w.name.toUpperCase();
  const low = !w.melee && me.ammo[w.id] <= Math.ceil(w.mag * 0.25);
  const ws = h.querySelector('.wstate'); ws.textContent = w.melee ? (me.swingT > 0 ? 'SWING' : 'READY') : me.reloadT > 0 ? 'RELOADING' : low ? 'LOW AMMO' : w.burst ? 'BURST' : 'READY'; ws.className = 'wstate ' + (me.reloadT > 0 || low ? 'warn' : '');
  for (const k of [1, 2, 3]) h.querySelector('.s' + k).classList.toggle('on', me.slot === k);
  for (const k of ['q', 'e']) {
    const el = h.querySelector(`.ab[data-k="${k}"]`), ab = me.agent[k];
    const frac = me.cd[k] / ab.cd;
    el.querySelector('.cd').style.width = ((1 - frac) * 100) + '%';
    el.querySelector('em').textContent = me.cd[k] > 0 ? Math.ceil(me.cd[k]) + 's' : 'READY';
    el.classList.toggle('ready', me.cd[k] <= 0);
  }
  { const vm = h.querySelector('.vmed'); if (vm) { vm.textContent = `${me.med || 0}/3 [H]`; vm.parentElement.classList.toggle('ready', (me.med || 0) > 0 && me.hp < 100); } }
  { const mv = me.mover, sp = mv.hspeed();
    h.querySelector('.vspd').textContent = sp.toFixed(1) + ' m/s';
    h.querySelector('.valt').textContent = Math.max(0, mv.p[1]).toFixed(1) + ' m';
    h.querySelector('.vmode').textContent = me.dead ? 'DOWN' : mv.wall ? 'WALLRUN' : mv.slide > 0 ? 'SLIDE' : !mv.grounded ? 'AIRBORNE' : mv.crouch ? 'CROUCH' : sp > 7 ? 'SPRINT' : sp > 0.5 ? 'MOVING' : 'STILL';
    const hdg = ((-G.look.yaw * 180 / Math.PI) % 360 + 360) % 360;
    h.querySelector('.tape').style.transform = `translateX(${-(hdg + 360) * 4}px)`;
    const card = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(hdg / 45) % 8];
    h.querySelector('.hdg').textContent = `${String(Math.round(hdg) % 360).padStart(3, '0')}° ${card}`;
    h.querySelector('.rect').textContent = new Date(m.time * 1000).toISOString().slice(11, 19);
  }
  h.querySelector('.scope').style.display = me.scoped ? 'block' : 'none';
  const holoAds = (G.vmAds || 0) > 0.7 && G.vmGun?.getObjectByName('holo') && G.vm?.visible;
  h.querySelector('.xh').style.display = me.scoped || holoAds || me.dead ? 'none' : 'block';
  // dynamic crosshair gap
  const mv = me.mover;
  const gap = 4 + Math.min(14, mv.hspeed() * 0.8 + (mv.grounded ? 0 : 8) + me.shots * 0.8);
  const xh = h.querySelector('.xh');
  xh.querySelector('.h1').style.left = (-gap - 8) + 'px'; xh.querySelector('.h2').style.left = gap + 'px';
  xh.querySelector('.v1').style.top = (-gap - 8) + 'px'; xh.querySelector('.v2').style.top = gap + 'px';
  h.querySelector('.speed').textContent = mv.hspeed() > 9 ? `${mv.hspeed().toFixed(1)} m/s` : '';
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.2;
    const left = Math.max(0, m.duration - m.time);
    h.querySelector('.top').innerHTML = m.cfg.mode === 'tdm'
      ? `<span class="tn ta">ALPHA</span><span class="sc ta">${String(m.score.a).padStart(2, '0')}</span><span class="clock">${fmtClock(left)}</span><span class="sc tb">${String(m.score.b).padStart(2, '0')}</span><span class="tn tb">BRAVO</span>`
      : `<span class="clock">${fmtClock(left)}</span>`;
    { const tdmMode = m.cfg.mode === 'tdm', mine = tdmMode ? m.score[me.team] : me.kills, best = tdmMode ? Math.max(m.score.a, m.score.b) : Math.max(...m.actors.map(a => a.kills));
      h.querySelector('.otext').textContent = m.cfg.gun ? (GUN_LADDER[me.kills + 1] ? `Next: ${GUN_LADDER[me.kills + 1] === 'melee' ? 'Knife (final)' : WEAPONS[GUN_LADDER[me.kills + 1]].name}` : 'Get a knife kill to win') : tdmMode ? 'Eliminate hostiles' : (mine >= best && mine > 0 ? 'Hold the lead' : 'Top the board');
      h.querySelector('.oval').textContent = `${String(mine).padStart(2, '0')}/${m.limit}`;
      h.querySelector('.obar i').style.width = Math.min(100, mine / m.limit * 100) + '%';
      h.querySelector('.perf').textContent = `FPS ${Math.round(perfFps)}  ·  ${m.actors.length} SIGNALS  ·  ${G.room ? (G.room.transport === 'relay' ? 'LINK RELAY' : 'LINK P2P') : 'LINK LOCAL'}`; }
    h.querySelector('.feed').innerHTML = m.feed.filter(f => m.time - f.t < 7).map(f => `<div class="${f.mine ? 'mine' : ''}"><span class="${m.cfg.mode === 'ffa' ? 'F' : f.kt === 'a' ? 'A' : 'B'}">${esc(f.k)}</span><span>${f.head ? '<span class="hs">◎</span>' : ''}${esc(WEAPONS[f.w]?.name || f.w)}</span><span class="${m.cfg.mode === 'ffa' ? 'F' : f.vt === 'a' ? 'A' : 'B'}">${esc(f.v)}</span></div>`).join('');
    h.querySelector('.deadwrap').innerHTML = me.dead ? `<div class="dead"><div><b>ELIMINATED</b>${G.killcam ? `<span class="kc">${G.killcam.head ? 'Headshot by' : 'Killed by'} <i>${esc(G.killcam.name)}</i> ${G.killcam.hp ? ` · ${G.killcam.hp} HP left` : ''}</span>` : ''}Respawning in ${Math.max(0, me.respawnT).toFixed(1)}s</div></div>` : '';
  }
  h.querySelector('.sbwrap').innerHTML = keys.Tab ? scoreboardHTML() : '';
  // recon markers
  const marks = [];
  for (const a of m.actors) {
    if (a.dead || !m.isEnemy(me, a) || a.revealUntil < m.time) continue;
    tmpV.set(a.mover.p[0], a.mover.p[1] + 2.1, a.mover.p[2]).project(camera);
    if (tmpV.z > 1) continue;
    marks.push(`<div class="mark" style="left:${(tmpV.x * .5 + .5) * 100}%;top:${(-tmpV.y * .5 + .5) * 100}%"><i></i>${esc(a.name)}</div>`);
  }
  h.querySelector('.marks').innerHTML = marks.join('');
}
function scoreboardHTML() {
  const m = G.match;
  const rows = [...m.actors].sort((a, b) => (m.cfg.mode === 'tdm' ? a.team.localeCompare(b.team) : 0) || b.kills - a.kills || a.deaths - b.deaths);
  return `<div class="sb"><table><tr><th>Player</th><th>Agent</th><th class="n">K</th><th class="n">D</th><th class="n">HS</th><th class="n">DMG</th></tr>
    ${rows.map(a => `<tr class="${a.local ? 'me' : ''} t${a.team}"><td>${esc(a.name)}${a.isBot ? ' <span style="color:var(--dim)">bot</span>' : ''}</td><td>${esc(a.agent.name)}</td><td class="n">${a.kills}</td><td class="n">${a.deaths}</td><td class="n">${a.headshots}</td><td class="n">${a.damage}</td></tr>`).join('')}</table></div>`;
}

function showPause() {
  if (ui.querySelector('.pause')) return;
  const p = document.createElement('div'); p.className = 'pause';
  p.innerHTML = `<div class="pbox"><h2>PAUSED</h2><p style="color:var(--dim);margin:0">${G.room ? 'The match keeps running for everyone else.' : 'Bots are still out there.'}</p>
    <button class="btn go" id="res">Resume</button>
    <label class="lbl">Sensitivity <b id="sv">${settings().sens.toFixed(2)}</b></label><input type="range" min="0.2" max="4" step="0.05" value="${settings().sens}" id="sens">
    <label class="lbl">Field of view <b id="fv">${settings().fov}</b></label><input type="range" min="70" max="110" step="1" value="${settings().fov}" id="fov">
    <button class="btn" id="leave">Leave match</button></div>`;
  ui.appendChild(p);
  p.querySelector('#res').onclick = () => lockPointer();
  p.querySelector('#sens').oninput = e => { Account.update(d => { d.shooter.sens = +e.target.value; }); p.querySelector('#sv').textContent = (+e.target.value).toFixed(2); };
  p.querySelector('#fov').oninput = e => { Account.update(d => { d.shooter.fov = +e.target.value; }); p.querySelector('#fv').textContent = e.target.value; };
  p.querySelector('#leave').onclick = () => leaveMatch();
}
function hidePause() { ui.querySelector('.pause')?.remove(); }
function leaveMatch() {
  if (G.room) { G.room.send({ t: 'bye' }); G.room.close(); G.room = null; }
  endMatchCleanup(); document.exitPointerLock?.(); showMenu();
}

// ---------------- XP and levels (saved on the account; older saves without xp start at 0)
const xpNeed = lv => 400 + 150 * (lv - 1);
function levelOf(xp) { let lv = 1; xp = xp || 0; while (xp >= xpNeed(lv)) { xp -= xpNeed(lv); lv++; } return { lv, into: xp, need: xpNeed(lv) }; }
const LEVEL_COINS = 50;
// little end-of-match medals so even a loss has something to show off
function medalsHTML(m, me) {
  const all = m.actors, top = f => Math.max(...all.map(f));
  const md = [];
  if (me.kills && me.kills === top(a => a.kills)) md.push(['Top fragger', `${me.kills} kills`]);
  if (me.damage && me.damage === top(a => a.damage)) md.push(['Most damage', `${me.damage}`]);
  if (me.headshots >= 3 && me.headshots === top(a => a.headshots)) md.push(['Sharpshooter', `${me.headshots} headshots`]);
  if (me.kills >= 5 && me.deaths === 0) md.push(['Untouchable', 'no deaths']);
  else if (me.kills >= me.deaths * 2 && me.kills >= 6) md.push(['Dominator', `${me.kills}/${me.deaths}`]);
  if (!md.length) return '';
  return `<div class="medals">${md.map(([t, s]) => `<div><b>${t}</b><span>${s}</span></div>`).join('')}</div>`;
}

function showEnd() {
  const m = G.match, me = m.me;
  document.exitPointerLock?.();
  const won = m.cfg.mode === 'tdm' ? m.score[me.team] > m.score[me.team === 'a' ? 'b' : 'a'] : [...m.actors].sort((a, b) => b.kills - a.kills)[0] === me;
  const xpGain = 150 + me.kills * 40 + me.headshots * 20 + Math.floor(me.damage / 25) + (won ? 250 : 0);
  const xpBefore = sd().xp || 0, lvA = levelOf(xpBefore), lvB = levelOf(xpBefore + xpGain);
  const ups = lvB.lv - lvA.lv;
  const coins = G.earned + 40 + (won ? 60 : 0) + ups * LEVEL_COINS;
  Account.update(d => { d.shooter.matches++; if (won) d.shooter.wins++; d.shooter.xp = (d.shooter.xp || 0) + xpGain; });
  Account.addCoins(coins);
  won ? snd.win() : snd.lose();
  const p = document.createElement('div'); p.className = 'endscr';
  p.innerHTML = `<div class="pbox" style="width:min(780px,100%)"><h2 style="color:${won ? 'var(--lime)' : 'var(--pink)'}">${won ? 'VICTORY' : 'DEFEAT'}</h2>
    <p style="margin:0;color:var(--dim)">${m.cfg.mode === 'tdm' ? `${m.score.a} – ${m.score.b}` : m.cfg.gun ? 'Gun Game' : 'Free for all'} · ${me.kills} kills · ${me.deaths} deaths · <span style="color:var(--gold)">+${coins} coins</span></p>
    ${medalsHTML(m, me)}<div class="xpbox"><div class="xprow"><b>LEVEL <span class="xplv">${lvA.lv}</span></b><span>+${xpGain} XP</span></div><div class="xpbar"><i style="width:${(lvA.into / lvA.need * 100).toFixed(1)}%"></i></div>${ups ? `<div class="lvup">LEVEL UP! Now level ${lvB.lv} · +${ups * LEVEL_COINS} coins</div>` : ''}</div>
    <div style="position:relative;min-height:220px">${scoreboardHTML().replace('class="sb"', 'class="sb" style="position:static;transform:none;width:100%"')}</div>
    <div style="display:flex;gap:8px">${G.room ? (G.room.isHost ? '<button class="btn go" id="again" style="flex:1">Back to lobby</button>' : '<span style="color:var(--dim)">Waiting for host…</span>') : '<button class="btn go" id="again" style="flex:1">Play again</button>'}<button class="btn" id="menu">Main menu</button></div></div>`;
  ui.appendChild(p);
  coinToast(coins, 'match');
  // fill the XP bar, wrapping round for every level gained
  { const bar = p.querySelector('.xpbar i'), lvEl = p.querySelector('.xplv'); let step = 0;
    const next = () => { if (step < ups) { bar.style.width = '100%'; setTimeout(() => { step++; lvEl.textContent = lvA.lv + step; bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth; bar.style.transition = ''; if (step === ups) snd.kill?.(); next(); }, 750); } else bar.style.width = (lvB.into / lvB.need * 100).toFixed(1) + '%'; };
    setTimeout(next, 400); }
  p.querySelector('#again')?.addEventListener('click', () => { if (G.room) { endMatchCleanup(); G.room.send({ t: 'lobby' }); showLobby(); } else quickPlay(); });
  p.querySelector('#menu').onclick = () => leaveMatch();
}

// ---------------- local per-frame update
const STEP = 1 / 120;
let acc = 0, last = performance.now(), netT = 0;
const watch = fpsWatch(Q, () => { dropQuality(); Q = getQuality(); renderer.setPixelRatio(Math.min(devicePixelRatio * Q.pixelRatio, Q.maxPR)); if (bloom) { composer.removePass(bloom); bloom = null; } gradePass.uniforms.uCA.value = 0; toast('Graphics switched to Low for smoother play'); });
function gameFrame(dt) {
  const m = G.match, me = m.me;
  const s = settings();
  if (vmScene.environment !== scene.environment) vmScene.environment = scene.environment;
  // look
  const zoom = me.scoped ? WEAPONS.sniper.zoom : (mouse.r && me.weapon().id !== 'sniper' && !me.weapon().melee ? me.weapon().zoom : 1);
  const sens = 0.0022 * s.sens * (isTrackpad() ? 1.5 : 1) / zoom;
  if (!me.dead) {
    G.look.yaw -= mouse.dx * sens; G.look.pitch -= mouse.dy * sens;
    G.look.pitch = Math.max(-1.5, Math.min(1.5, G.look.pitch));
  }
  mouse.lastDx = mouse.lastDx * 0.6 + mouse.dx * 0.4; mouse.dx = mouse.dy = 0;
  const inp = {
    fwd: (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), right: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0),
    jump: !!keys.Space, crouch: !!(keys.ControlLeft || keys.KeyC || keys.ShiftLeft), yaw: G.look.yaw, pitch: G.look.pitch, fire: locked && (mouse.l || !!keys.KeyX) && !me.dead,
  };
  me.ads = mouse.r && !me.weapon().melee;
  acc += dt;
  while (acc >= STEP) { acc -= STEP; m.step(STEP, inp); }
  // recoil pushes view up and recovers
  G.look.pitch += me.recoil * 0.0;
  // movement events -> sounds / camera
  for (const ev of me.mover.events) { if (ev === 'jump' || ev === 'djump' || ev === 'walljump') snd.jump(); if (ev === 'land') { snd.land(); G.dip = 0.12; } if (ev === 'slide') snd.slide(); if (ev === 'pad') snd.pad(); }
  me.mover.events.length = 0;
  for (const a of m.actors) if (!a.local) a.mover.events.length = 0;
  m.animate(dt);
  G.fx.update(dt);
  G.casings?.update(dt);
  tickSkins(m.time);
  for (const r of G.map.def.padMeshes) r.position.y += Math.sin(m.time * 4) * 0.004;
  // camera
  const mv = me.mover;
  const eye = mv.eye();
  G.dip *= Math.exp(-dt * 8);
  const sp = mv.hspeed();
  if (mv.grounded && sp > 1) G.bob += dt * sp * 1.4;
  // camera tilt: lean into strafes, away from walls when wall-running, a little more when sliding
  const vRight = mv.v[0] * Math.cos(G.look.yaw) - mv.v[2] * Math.sin(G.look.yaw);
  const vFwd = -mv.v[0] * Math.sin(G.look.yaw) - mv.v[2] * Math.cos(G.look.yaw);
  let targetRoll = -Math.max(-1, Math.min(1, vRight / 11)) * (mv.grounded ? 0.05 : 0.035);
  if (mv.slide > 0) targetRoll *= 1.8;
  if (mv.wall) targetRoll = (mv.wall.n[0] * Math.cos(G.look.yaw) - mv.wall.n[2] * Math.sin(G.look.yaw)) * -0.16;
  targetRoll -= Math.max(-0.02, Math.min(0.02, mouse.lastDx * 0.0006));
  G.roll += (targetRoll - G.roll) * Math.min(1, dt * 10);
  const targetLean = Math.max(-1, Math.min(1, vFwd / 11)) * (mv.grounded ? 0.012 : 0) + (mv.slide > 0 ? -0.03 : 0);
  G.lean = (G.lean || 0) + (targetLean - (G.lean || 0)) * Math.min(1, dt * 6);
  G.kick *= Math.exp(-dt * 12);
  if (m.thirdPerson && !me.dead) {
    const back = [Math.sin(G.look.yaw) * 3.5, 1.2, Math.cos(G.look.yaw) * 3.5];
    camera.position.set(eye[0] + back[0], eye[1] + 0.3 + back[1] - G.look.pitch * 2, eye[2] + back[2]);
  } else camera.position.set(eye[0], eye[1] - G.dip + (mv.grounded ? Math.sin(G.bob * 2) * 0.025 : 0), eye[2]);
  let camPitch = G.look.pitch + me.recoil - G.lean, camYaw = G.look.yaw + (me.recoilX || 0);
  if (me.dead) {
    // death cam: sink a little, then turn to face whoever got you (old cam rose 2m and clipped through ceilings)
    camera.position.y -= Math.min(0.7, (3 - me.respawnT) * 1.4);
    const k = G.killcam && m.actors.find(a => a.id === G.killcam.id);
    if (!G.kcLook) G.kcLook = { yaw: G.look.yaw, pitch: G.look.pitch };
    // only swing round when you could actually see them, so the death cam never stares through a wall
    if (k && !k.dead && m.world.los([camera.position.x, camera.position.y, camera.position.z], [k.mover.p[0], k.mover.p[1] + 1.3, k.mover.p[2]])) {
      const kp = k.mover.p, dx = kp[0] - camera.position.x, dz = kp[2] - camera.position.z, dy = kp[1] + 1.3 - camera.position.y;
      const ty = Math.atan2(-dx, -dz), tp = Math.atan2(dy, Math.hypot(dx, dz));
      let d = ty - G.kcLook.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const t = Math.min(1, dt * 4);
      G.kcLook.yaw += d * t; G.kcLook.pitch += (tp - G.kcLook.pitch) * t;
    }
    camYaw = G.kcLook.yaw; camPitch = G.kcLook.pitch;
  } else if (G.kcLook) { G.kcLook = null; G.killcam = null; }
  camera.rotation.set(camPitch, camYaw, G.roll, 'YXZ');
  camera.updateMatrixWorld(); tickCombatFX(dt);
  if (G.shake > 0.002) { const k = G.shake * G.shake * 0.012; camera.rotation.x += (Math.random() - 0.5) * k; camera.rotation.y += (Math.random() - 0.5) * k; G.shake *= Math.exp(-dt * 14); }
  const fovBase = s.fov * 0.78;
  const wantFov = fovBase / zoom + Math.min(10, Math.max(0, sp - 11.5) * 0.7);
  camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix();
  // viewmodel motion
  if (G.vm) {
    G.vm.visible = !me.dead && !me.scoped && !m.thirdPerson;
    const bx = mv.grounded ? Math.sin(G.bob) * 0.012 * Math.min(1, sp / 6) : 0, by = mv.grounded ? Math.abs(Math.cos(G.bob)) * 0.012 * Math.min(1, sp / 6) : 0;
    const reload = me.reloadT > 0 ? Math.sin(Math.min(1, me.reloadT / me.weapon().reload) * Math.PI) : 0;
    const ads = mouse.r && !me.scoped && !me.weapon().melee ? 1 : 0;
    if (G.fpRig) {
      // right hand rests at (0.12, 1.2, -0.38) in model space; put it low-right of the view
      G.vmAds = (G.vmAds || 0) + (ads - (G.vmAds || 0)) * Math.min(1, dt * 14);
      const a = G.vmAds, w0 = me.weapon().id;
      if (G.fpRig.fp) R3.fpReload(G.fpRig, me.reloadT > 0 ? 1 - me.reloadT / me.weapon().reload : 0);
      const tilt = G.fpRig.reloadTilt || 0;
      if (G.fpRig.fp) G.vm.position.set(bx * 1.4 - tilt * 0.05, by + tilt * 0.06 - (mv.slide > 0 ? 0.04 : 0), G.kick * 0.06 - tilt * 0.02);
      else G.vm.position.set(0.1 - a * 0.215 + bx, -1.45 + a * 0.085 + by - reload * 0.12 - (mv.slide > 0 ? 0.04 : 0), -0.07 + G.kick * 0.07 + a * 0.04);
      G.sway = (G.sway || 0) + ((Math.max(-40, Math.min(40, mouse.lastDx)) * 0.0012 * (1 - a)) - (G.sway || 0)) * Math.min(1, dt * 10);
      if (G.fpRig.fp) G.vm.rotation.set(G.kick * 0.1, -0.03 + a * 0.03 + G.sway, -G.roll * 1.2 + (mv.slide > 0 ? 0.2 : 0));
      else G.vm.rotation.set(G.kick * 0.1 + reload * 0.45, -0.03 + a * 0.03 + G.sway, -G.roll * 1.2 + (mv.slide > 0 ? 0.2 : 0));
      // aim down sights: slide the gun so the eye looks straight through the sight (red dot on the crosshair)
      // the forearm runs back towards the eye when aiming and fills half the screen, so tuck it away
      if (!G.fpRig.fp && me.weapon().slot === 1) for (const o of G.fpRig.leftBracer) o.visible = a < 0.45;
      // melee swings: stab / slash / smash arcs; quick-melee punches the gun forward
      const sw = me.swingT > 0 ? 1 - me.swingT / me.swingDur : 0;
      if (sw > 0) {
        const kind = WEAPONS[me.swingW]?.swing, e = Math.sin(Math.min(1, sw * 1.6) * Math.PI);
        if (me.quickT > 0 && !me.weapon().melee) { G.vm.position.z -= e * 0.16; G.vm.position.y -= e * 0.05; G.vm.rotation.x -= e * 0.35; G.vm.rotation.z += e * 0.4; }
        else if (kind === 'stab') { G.vm.position.z -= e * 0.22; G.vm.position.x -= e * 0.06; G.vm.rotation.y += e * 0.25; }
        else if (kind === 'slash') { const k = Math.min(1, sw * 1.8); G.vm.position.x += 0.18 - k * 0.42; G.vm.position.y += 0.1 - k * 0.2; G.vm.rotation.z += 0.9 - k * 1.8; G.vm.rotation.y += -0.5 + k * 1.0; G.vm.rotation.x -= e * 0.4; }
        else if (kind === 'smash') { const k = Math.min(1, sw * 1.5); G.vm.rotation.x += 0.9 - k * 1.9; G.vm.position.y += 0.12 - k * 0.22; G.vm.position.z -= e * 0.1; }
      }
      const sight = G.vmGun?.userData.sight;
      if (sight && a > 0.002) {
        G.vm.updateMatrixWorld(true);
        const s = sight.getWorldPosition(tmpS), sa = Math.min(1, a * 1.15);
        G.vm.position.x -= s.x * sa; G.vm.position.y -= s.y * sa;
        G.vm.position.z += (-0.33 - s.z) * sa;
      }
      if (G.fpRig.fp) { G.fpRig.arms.visible = G.vm.visible; R3.updateFPArms(G.fpRig); }
    } else {
      G.vm.position.set(0.2 + bx - (ads ? 0.2 : 0), -0.2 + by - reload * 0.12 - (mv.slide > 0 ? 0.04 : 0) + (ads ? 0.07 : 0), -0.45 + G.kick * 0.06);
      G.vm.rotation.set(G.kick * 0.12 + reload * 0.5, 0, -G.roll * 0.6 + (mv.slide > 0 ? 0.25 : 0));
    }
  }
  updateHUD(dt);
  // network
  if (G.room) {
    netT += dt;
    if (netT > 0.05) {
      netT = 0;
      const st = me.state();
      G.room.send({ t: 'st', id: me.id, p: st.p.map(v => +v.toFixed(2)), v: mv.v.map(v => +v.toFixed(1)), yaw: +st.yaw.toFixed(3), pitch: +st.pitch.toFixed(3), crouch: st.crouch, slide: st.slide, air: st.air, hp: Math.round(me.hp), slot: me.slot, dead: me.dead, rl: me.reloadT > 0 ? 1 : 0 });
      if (G.room.isHost) {
        const l = m.actors.filter(a => a.isBot).map(a => { const s2 = a.state(); return [a.id, ...s2.p.map(v => +v.toFixed(2)), +s2.yaw.toFixed(3), +s2.pitch.toFixed(3), (s2.crouch ? 1 : 0) | (s2.slide ? 2 : 0) | (s2.air ? 4 : 0) | (a.reloadT > 0 ? 8 : 0), Math.round(a.hp), a.slot, a.dead ? 1 : 0]; });
        G.room.send({ t: 'bots', l, time: +m.time.toFixed(1), score: m.score });
      }
    }
  }
}

const NO_RENDER = /[?&]norender/.test(location.search); // headless netcode tests
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  watch();
  if (G.match) {
    gameFrame(dt);
    renderer.autoClear = true;
    if (NO_RENDER) return;
    gradePass.uniforms.uTime.value = now / 1000 % 100;
    gradePass.uniforms.uHurt.value = Math.max(0, 1 - (G.match.me?.hp ?? 100) / 100) * 0.8;
    composer.render();
  } else {
    // menu scene
    const t = now / 1000;
    if (menu.rig) {
      menu.rig.root.rotation.y = Math.sin(t * 0.4) * 0.6 + 0.4;
      const ms = { p: [0, 0, 0], yaw: Math.sin(t * 0.4) * 0.6 + 0.4 + Math.PI, pitch: Math.sin(t * 0.7) * 0.05, speed: 0, crouch: false, slide: false, air: false, wall: 0, dead: false };
      if (menu.rig.glb) R3.animateAgent(menu.rig, ms, dt); else animateRig(menu.rig, ms, dt);
    }
    if (menu.gun) { menu.gun.rotation.y = t * 0.8; tickSkins(t); }
    const w = stage.clientWidth, h = stage.clientHeight;
    menuCam.aspect = w / h; menuCam.updateProjectionMatrix();
    const offset = w > 760 ? -1.6 : 0;
    menuCam.position.set(offset + 0.2, 1.6, 6.2); menuCam.lookAt(offset, 1.05, 0);
    renderer.render(menu.scene, menuCam);
  }
}

// ---------------- menus
function showMenu(tab = menu.tab) {
  chat.detach(); if (!G.room) chat.clear();
  menu.tab = tab;
  stage.classList.remove('full'); header.style.display = ''; resize();
  if (!menu.rig || menu.preview === 'gun') setMenuAgent();
  menu.rig.root.visible = true;
  ui.querySelector('.screen')?.remove();
  ui.querySelector('.lobby')?.remove();
  const s = document.createElement('div'); s.className = 'screen';
  const d = sd();
  const agent = AGENTS.find(a => a.id === d.agent) || AGENTS[0];
  const navs = [['play', 'Play', 'vs bots'], ['friends', 'Friends', 'room codes'], ['agents', 'Agents', agent.name], ['loadout', 'Loadout', WEAPONS[d.primary || 'rifle'].name], ['crates', 'Crates', `${fmt(Account.data.coins)} coins`], ['settings', 'Settings', '']];
  let body = '';
  if (tab === 'play') body = `<div class="card2">
      <span class="lbl">Mode</span><div class="seg" data-g="mode">${[['tdm', 'Team Deathmatch'], ['ffa', 'Free for all'], ['gun', 'Gun Game']].map(([k, l]) => `<button data-v="${k}" class="${menu.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="lbl" style="margin-top:10px">Map</span><div class="seg" data-g="map">${MAPS.map(mp => `<button data-v="${mp.id}" class="${menu.map === mp.id ? 'on' : ''}">${mp.name}</button>`).join('')}</div>
      <span class="lbl" style="margin-top:10px">Bot difficulty</span><div class="seg" data-g="diff">${Object.entries(DIFFS).map(([k, v]) => `<button data-v="${k}" class="${menu.diff === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
      <span class="lbl" style="margin-top:10px">${menu.mode === 'tdm' ? 'Team size' : 'Players'}</span><div class="seg" data-g="size">${(menu.mode === 'tdm' ? [2, 3, 4, 5] : [4, 6, 8]).map(n => `<button data-v="${n}" class="${menu.size === n ? 'on' : ''}">${menu.mode === 'tdm' ? n + 'v' + n : n}</button>`).join('')}</div>
    </div><button class="btn go" id="go">DEPLOY <span style="font:600 12px var(--body);opacity:.7;font-style:normal;margin-left:6px">Enter</span></button>
    <div style="color:var(--dim);font-size:12.5px">WASD move · Space jump (hold to bunny-hop, tap again to double jump) · Ctrl/C slide · run into walls mid-air to wall-run · Click or X fire · Right-click aim · Q/E abilities · 1/2/3 or swipe weapons · F quick melee · H medkit (earn more with kills) · R reload · Tab scores · V third person</div>`;
  if (tab === 'friends') body = `<div class="card2"><span class="lbl">Host a room</span><p style="margin:0 0 10px;color:var(--dim);font-size:13.5px">Friends join with a code. Empty slots fill with bots.</p><button class="btn go" id="host" style="width:100%">Create room</button>
      <span class="lbl" style="margin-top:14px">Join a room</span><form id="jf" style="display:flex;gap:8px"><input class="input" id="code" maxlength="5" placeholder="CODE" style="flex:1;text-transform:uppercase;letter-spacing:3px;font-weight:700"><button class="btn">Join</button></form></div>`;
  if (tab === 'agents') body = `<div class="agents">${AGENTS.map(a => `<button class="ag ${a.id === d.agent ? 'on' : ''}" data-ag="${a.id}" style="--c:#${a.color.toString(16).padStart(6, '0')}"><b>${a.name}</b><span>${a.role}</span></button>`).join('')}</div>
    <div class="card2"><b style="font:700 20px var(--head)">${agent.name}</b> <span style="color:var(--dim)">${agent.role}</span><p style="margin:6px 0 0;color:#c9cdd9;font-size:14px">${agent.blurb}</p>
      ${['q', 'e'].map(k => `<div class="abil"><kbd>${k.toUpperCase()}</kbd><div><b>${agent[k].name}</b> <span style="color:var(--dim);font-size:12px">${agent[k].cd}s</span><p>${agent[k].desc}</p></div></div>`).join('')}</div>`;
  if (tab === 'loadout') {
    const prim = d.primary || 'rifle';
    const wsel = menu.lw || prim;
    const owned = SKINS.filter(sk => sk.weapon === wsel && d.inventory.includes(sk.id));
    body = `<div class="card2"><span class="lbl">Primary weapon</span><div class="seg" data-g="primary">${PRIMARIES.map(w => `<button data-v="${w}" class="${prim === w ? 'on' : ''}">${WEAPONS[w].name}</button>`).join('')}</div>
      <p style="margin:6px 0 0;font-size:12.5px;color:var(--dim)">${WEAPONS[prim].kind} · ${wstat(WEAPONS[prim])}</p>
      <span class="lbl" style="margin-top:12px">Sidearm</span><div class="seg" data-g="secondary">${SECONDARIES.map(w => `<button data-v="${w}" class="${(d.secondary || 'pistol') === w ? 'on' : ''}">${WEAPONS[w].name}</button>`).join('')}</div>
      <span class="lbl" style="margin-top:12px">Melee <span style="opacity:.6">(3 to equip, F to quick-swing)</span></span><div class="seg" data-g="melee">${MELEES.map(w => `<button data-v="${w}" class="${(d.melee || 'knife') === w ? 'on' : ''}">${WEAPONS[w].name}</button>`).join('')}</div>
      <p style="margin:6px 0 0;font-size:12.5px;color:var(--dim)">${WEAPONS[d.melee || 'knife'].kind} · ${WEAPONS[d.melee || 'knife'].dmg} damage, ${WEAPONS[d.melee || 'knife'].back > 1.4 ? 'big backstab bonus' : WEAPONS[d.melee || 'knife'].lunge ? 'lunges at targets' : 'knocks enemies back'}</p></div>
      <div class="card2"><span class="lbl">Skins for</span><div class="seg" data-g="lw">${Object.keys(WEAPONS).map(w => `<button data-v="${w}" class="${wsel === w ? 'on' : ''}">${WEAPONS[w].name}</button>`).join('')}</div>
      <div class="skins" style="margin-top:10px"><button class="sk ${!d.equipped[wsel] ? 'on' : ''}" data-eq=""><div class="sw" style="background:#5a606c"></div><b>Default</b><i style="color:var(--dim)">Standard</i></button>
      ${owned.map(sk => `<button class="sk ${d.equipped[wsel] === sk.id ? 'on' : ''}" data-eq="${sk.id}"><div class="sw" style="background-image:url(${skinTexture(sk.look).userData.canvas.toDataURL()})"></div><b>${esc(sk.name.split(' | ')[1])}</b><i style="color:${RARITY[sk.rarity].color}">${RARITY[sk.rarity].name}</i></button>`).join('')}</div>
      ${owned.length ? '' : '<p style="color:var(--dim);font-size:13px">No skins for this weapon yet. Open crates to get some.</p>'}</div>`;
  }
  if (tab === 'crates') body = `<div class="crates">${CRATES.map(c => `<div class="crate" style="--c:${c.color}"><div class="box3"></div><b>${c.name}</b><div class="odds">${Object.entries(c.odds).filter(([, v]) => v).map(([k, v]) => `<span style="color:${RARITY[k].color}">${RARITY[k].name} ${v}%</span>`).join('<br>')}</div><button class="btn small primary" data-open="${c.id}" ${Account.data.coins < c.price ? 'disabled' : ''}>${fmt(c.price)} coins</button></div>`).join('')}</div>
    <div class="card2" style="font-size:13px;color:var(--dim)">You own ${d.inventory.length} of ${SKINS.length} skins. Duplicates turn back into coins. Earn coins from kills and matches here, and from every other game on the hub.</div>`;
  if (tab === 'settings') body = `<div class="card2">
      <span class="lbl">Graphics</span><div class="seg" data-g="quality">${['auto', 'low', 'medium', 'high'].map(q => `<button data-v="${q}" class="${getQualityName() === q ? 'on' : ''}">${q}</button>`).join('')}</div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">Low is tuned for Chromebooks. Auto drops to Low by itself if the frame rate dips.</p>
      <span class="lbl" style="margin-top:12px">Playing with</span>${inputPickerHTML()}
      <span class="lbl" style="margin-top:12px">Aim down sights</span><div class="seg" data-g="ads">${[['auto', 'Auto'], ['hold', 'Hold right-click'], ['toggle', 'Click to toggle']].map(([v, l]) => `<button data-v="${v}" class="${settings().ads === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">On a trackpad: two-finger click toggles aiming, <b>X</b> fires as well as clicking, and one swipe switches one weapon.</p>
      <span class="lbl" style="margin-top:12px">Sensitivity <b id="sv">${settings().sens.toFixed(2)}</b></span><input type="range" min="0.2" max="4" step="0.05" value="${settings().sens}" id="sens" style="width:100%">
      <span class="lbl" style="margin-top:12px">Field of view <b id="fv">${settings().fov}</b></span><input type="range" min="70" max="110" step="1" value="${settings().fov}" id="fov" style="width:100%">
      <span class="lbl" style="margin-top:12px">Crosshair colour</span><div style="display:flex;gap:8px">${['#c6ff2e', '#36dcff', '#ff3d7f', '#ffffff', '#ffc531'].map(c => `<button data-xc="${c}" style="width:34px;height:34px;border-radius:50%;background:${c};border:3px solid ${settings().xc === c ? '#fff' : 'transparent'}"></button>`).join('')}</div></div>`;
  s.innerHTML = `<div class="menu-l"><h1>RIFT<b>PROTOCOL</b></h1><div class="tag">Level ${levelOf(d.xp).lv} · ${fmt(d.kills)} kills · ${d.wins} wins · K/D ${(d.kills / Math.max(1, d.deaths)).toFixed(2)}</div>
    <div class="nav">${navs.map(([k, l, sm]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l} <small>${esc(sm)}</small></button>`).join('')}</div>${body}</div>`;
  ui.appendChild(s);
  s.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showMenu(b.dataset.tab));
  s.querySelectorAll('.seg[data-g] button').forEach(b => b.onclick = () => {
    const g = b.parentElement.dataset.g, v = b.dataset.v;
    if (g === 'mode') { menu.mode = v; menu.size = v === 'tdm' ? 5 : 6; }
    else if (g === 'size') menu.size = +v;
    else if (g === 'primary') { Account.update(d2 => { d2.shooter.primary = v; }); menu.lw = v; setMenuAgent(); }
    else if (g === 'secondary') { Account.update(d2 => { d2.shooter.secondary = v; }); menu.lw = v; }
    else if (g === 'melee') { Account.update(d2 => { d2.shooter.melee = v; }); menu.lw = v; }
    else if (g === 'lw') menu.lw = v;
    else if (g === 'quality') { setQuality(v); location.reload(); return; }
    else if (g === 'ads') { Account.update(d2 => { d2.shooter.ads = v; }); }
    else menu[g] = v;
    showMenu(tab);
  });
  s.querySelector('#go')?.addEventListener('click', quickPlay);
  s.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { Account.update(d2 => { d2.shooter.agent = b.dataset.ag; }); setMenuAgent(); showMenu('agents'); });
  s.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const w = menu.lw || d.primary || 'rifle'; Account.update(d2 => { if (b.dataset.eq) d2.shooter.equipped[w] = b.dataset.eq; else delete d2.shooter.equipped[w]; }); if (b.dataset.eq) setMenuGun(skinById(b.dataset.eq)); else setMenuAgent(); showMenu('loadout'); });
  s.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openCrate(CRATES.find(c => c.id === b.dataset.open)));
  s.querySelector('#sens')?.addEventListener('input', e => { Account.update(d2 => { d2.shooter.sens = +e.target.value; }); s.querySelector('#sv').textContent = (+e.target.value).toFixed(2); });
  s.querySelector('#fov')?.addEventListener('input', e => { Account.update(d2 => { d2.shooter.fov = +e.target.value; }); s.querySelector('#fv').textContent = e.target.value; });
  s.querySelectorAll('[data-xc]').forEach(b => b.onclick = () => { Account.update(d2 => { d2.shooter.xc = b.dataset.xc; }); showMenu('settings'); });
  bindInputPicker(s, () => showMenu(tab));
  s.querySelector('#host')?.addEventListener('click', hostRoom);
  s.querySelector('#jf')?.addEventListener('submit', e => { e.preventDefault(); joinRoom(s.querySelector('#code').value); });
}

// remote players' reloads: start the animation when their flag goes up, stop it when it drops
function netReload(a, on) { const w = a.weapon(); if (on && a.reloadT <= 0 && !w.melee) a.reloadT = w.reload; else if (!on) a.reloadT = 0; }
function myRosterEntry(id, team) { const d = sd(); return { id, name: Account.user?.name || 'Guest', team, agent: d.agent, primary: d.primary || 'rifle', secondary: d.secondary || 'pistol', melee: d.melee || 'knife', skins: d.equipped }; }
function wstat(w) { return w.pellets ? `${w.pellets} pellets x ${w.dmg}, ${w.mag} shells` : `${w.dmg} dmg, ${w.burst ? w.burst + '-round burst' : w.auto ? w.rpm + ' rpm' : 'semi-auto'}, ${w.mag} rounds`; }
function quickPlay() {
  const gun = menu.mode === 'gun';
  const cfg = { mode: gun ? 'ffa' : menu.mode, gun, map: menu.map, diff: menu.diff };
  const me = myRosterEntry('me', 'a');
  const n = menu.mode === 'tdm' ? menu.size * 2 - 1 : menu.size - 1;
  const bots = makeBots(n, i => menu.mode === 'tdm' ? (i < menu.size - 1 ? 'a' : 'b') : 'f' + i);
  if (menu.mode !== 'tdm') me.team = 'me';
  startMatch(cfg, [me, ...bots], 'me', true);
}

// ---------------- crates
function openCrate(c) {
  if (!Account.spendCoins(c.price)) { toast('Not enough coins'); return; }
  audioCtx();
  const win = rollSkin(c);
  const items = [];
  for (let i = 0; i < 56; i++) items.push(i === 46 ? win : rollSkin(c));
  const w = document.createElement('div'); w.className = 'reel-wrap';
  const sw = sk => `background-image:url(${skinTexture(sk.look).userData.canvas.toDataURL()})`;
  w.innerHTML = `<div style="font:700 22px var(--head)">${esc(c.name)}</div><div class="reel"><div class="mark"></div><div class="strip">${items.map(sk => `<div class="it" style="--c:${RARITY[sk.rarity].color}"><div class="sw" style="${sw(sk)}"></div><b>${esc(sk.name)}</b></div>`).join('')}</div></div><div class="res"></div>`;
  ui.appendChild(w);
  const strip = w.querySelector('.strip'), reel = w.querySelector('.reel');
  const itemW = 148, target = 46 * itemW + 70 - reel.clientWidth / 2 + (Math.random() - .5) * 110;
  const t0 = performance.now(), DUR = 5600;
  let lastIdx = -1;
  function spin(now) {
    const k = Math.min(1, (now - t0) / DUR);
    const e = 1 - Math.pow(1 - k, 4);
    const x = target * e;
    strip.style.transform = `translateX(${-x}px)`;
    const idx = Math.floor((x + reel.clientWidth / 2) / itemW);
    if (idx !== lastIdx) { lastIdx = idx; snd.crate(); }
    if (k < 1) requestAnimationFrame(spin); else reveal();
  }
  requestAnimationFrame(spin);
  function reveal() {
    const dupe = sd().inventory.includes(win.id);
    const R = RARITY[win.rarity];
    if (dupe) { Account.addCoins(DUPE_REFUND[win.rarity]); }
    else Account.update(d => { d.shooter.inventory.push(win.id); });
    ['legendary', 'mythic'].includes(win.rarity) ? snd.win() : snd.kill();
    w.querySelector('.res').innerHTML = `<div class="won" style="--c:${R.color}"><div style="color:${R.color};font:700 16px var(--head)">${R.name}</div><div class="big">${esc(win.name)}</div><div class="sw" style="${sw(win)}"></div>
      <div style="color:var(--dim);margin-bottom:12px">${dupe ? `Duplicate · converted to ${DUPE_REFUND[win.rarity]} coins` : 'Added to your loadout'}</div>
      <div style="display:flex;gap:8px;justify-content:center">${dupe ? '' : `<button class="btn primary" id="eq">Equip</button>`}<button class="btn" id="again" ${Account.data.coins < c.price ? 'disabled' : ''}>Open another (${fmt(c.price)})</button><button class="btn ghost" id="cl">Close</button></div></div>`;
    setMenuGun(win);
    w.querySelector('#eq')?.addEventListener('click', () => { Account.update(d => { d.shooter.equipped[win.weapon] = win.id; }); toast('Equipped'); w.remove(); menu.lw = win.weapon; showMenu('loadout'); });
    w.querySelector('#again').onclick = () => { w.remove(); openCrate(c); };
    w.querySelector('#cl').onclick = () => { w.remove(); showMenu('crates'); };
  }
}

// ---------------- friends (rooms)
function setupRoomHandlers(room) {
  room.on('msg', (msg, from) => {
    const m = G.match;
    switch (msg.t) {
      case 'hello': if (room.isHost) { G.lobby.players.set(msg.from, { id: msg.from, name: msg.name, agent: msg.agent, primary: msg.primary, secondary: msg.secondary, melee: msg.melee, skins: msg.skins }); pushLobby(); showLobby(); chat.system(`${msg.name} joined`); room.send({ t: 'sys', text: `${msg.name} joined` }); } break;
      case 'sys': chat.system(msg.text); break;
      case 'lobbyState': if (!room.isHost) { G.lobby = { players: new Map(msg.players.map(p => [p.id, p])), cfg: msg.cfg }; if (!G.match) showLobby(); } break;
      case 'lobby': if (!room.isHost) { endMatchCleanup(); showLobby(); } break;
      case 'start': startMatch(msg.cfg, msg.roster, room.id, room.isHost); break;
      case 'st': if (m) { const a = m.actors.find(x => x.id === msg.id); if (a && !a.local) { a.net = msg; a.hp = msg.hp; if (a.slot !== msg.slot) { a.slot = msg.slot; a.refreshGun(); } netReload(a, msg.rl); if (!msg.dead && a.dead) { a.dead = false; a.mover.p = [...msg.p]; } } } break;
      case 'bots': if (m && !room.isHost) {
        for (const r of msg.l) { const a = m.actors.find(x => x.id === r[0]); if (!a) continue; a.net = { p: [r[1], r[2], r[3]], yaw: r[4], pitch: r[5], crouch: !!(r[6] & 1), slide: !!(r[6] & 2), air: !!(r[6] & 4) }; a.hp = r[7]; if (a.slot !== r[8]) { a.slot = r[8]; a.refreshGun(); } netReload(a, r[6] & 8); if (!r[9] && a.dead) { a.dead = false; a.mover.p = [r[1], r[2], r[3]]; } }
        m.time = msg.time; m.score = msg.score;
      } break;
      case 'shot': if (m) { const a = m.actors.find(x => x.id === msg.from); if (a && !a.local) m.shotFx(a, msg.b, { n: msg.n, hitActor: msg.hitActor }); } break;
      case 'hit': if (m) { const to = m.actors.find(x => x.id === msg.to), fr = m.actors.find(x => x.id === msg.from); if (to && m.owns(to)) m.damage(to, msg.dmg, fr, msg.head, msg.w); } break;
      case 'kill': if (m) m.kill(msg.victim, msg.killer, msg.head, msg.w); break;
      case 'abil': if (m) m.remoteAbility(msg); break;
      case 'melee': if (m) { const a = m.actors.find(x => x.id === msg.from); if (a && !a.local) { const w = WEAPONS[msg.w]; if (w) { a.swingT = a.swingDur = 60 / w.rpm; a.swingW = w.id; snd.swing(w.id, 0.5); } } } break;
      case 'chat': chat.push(msg); break;
      case 'end': if (m && !m.over) { m.score = msg.score; m.end(); } break;
      case 'bye': if (room.isHost) { G.lobby?.players.delete(msg.from); pushLobby(); if (!G.match) showLobby(); } if (m) m.removeActor(msg.from); break;
    }
  });
  room.on('leave', id => {
    const who = G.lobby?.players.get(id)?.name || G.match?.actors.find(a => a.id === id)?.name;
    if (who) { chat.system(`${who} left`); if (room.isHost) room.send({ t: 'sys', text: `${who} left` }); } G.lobby?.players.delete(id); if (G.match) G.match.removeActor(id); else if (room.isHost) { pushLobby(); showLobby(); } });
  room.on('hostleft', () => { toast('Host left'); G.room = null; endMatchCleanup(); document.exitPointerLock?.(); showMenu(); });
}
async function hostRoom() {
  G.room?.close();
  const room = G.room = new Room('rift');
  setupRoomHandlers(room);
  try { await room.host(10); } catch { toast('Could not create room'); G.room = null; return; }
  G.lobby = { players: new Map(), cfg: { mode: 'tdm', map: menu.map, diff: menu.diff, fill: 5 } };
  showLobby();
}
async function joinRoom(code) {
  if (!code || code.trim().length < 4) return toast('Enter the room code');
  G.room?.close();
  const room = G.room = new Room('rift');
  setupRoomHandlers(room);
  toast('Connecting…');
  try { await room.join(code); } catch (e) { toast(e.message || 'Could not join'); G.room = null; return; }
  const d = sd();
  room.send({ t: 'hello', name: Account.user?.name || 'Guest', agent: d.agent, primary: d.primary || 'rifle', secondary: d.secondary || 'pistol', melee: d.melee || 'knife', skins: d.equipped });
  G.lobby = { players: new Map(), cfg: {} };
  showLobby();
}
function pushLobby() {
  if (!G.room?.isHost) return;
  const d = sd();
  const players = [{ id: G.room.id, name: Account.user?.name || 'Guest', agent: d.agent, primary: d.primary || 'rifle', skins: d.equipped, host: true }, ...G.lobby.players.values()];
  G.room.send({ t: 'lobbyState', players, cfg: G.lobby.cfg });
}
function showLobby() {
  ui.querySelector('.screen')?.remove(); ui.querySelector('.lobby')?.remove();
  stage.classList.remove('full'); header.style.display = ''; resize();
  const host = G.room?.isHost, cfg = G.lobby.cfg;
  const players = host ? [{ name: Account.user?.name + ' (you)', agent: sd().agent }, ...G.lobby.players.values()] : [...G.lobby.players.values()];
  const l = document.createElement('div'); l.className = 'lobby';
  l.innerHTML = `<div class="pbox"><h2>LOBBY</h2>
    <div class="code">${esc(G.room?.code || '')}</div><p style="margin:0;color:var(--dim)">${host ? 'Share this code with friends. Bots fill empty slots.' : 'Waiting for the host to start…'}</p>
    <div class="card2">${players.map(p => `<div style="display:flex;justify-content:space-between;padding:4px 0"><b>${esc(p.name)}</b><span style="color:var(--dim)">${esc(AGENTS.find(a => a.id === p.agent)?.name || '')}</span></div>`).join('') || '<span style="color:var(--dim)">Connecting…</span>'}</div>
    ${host ? `<span class="lbl">Mode</span><div class="seg" data-g="mode">${[['tdm', 'Team Deathmatch'], ['ffa', 'Free for all']].map(([k, t]) => `<button data-v="${k}" class="${cfg.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <span class="lbl">Map</span><div class="seg" data-g="map">${MAPS.map(mp => `<button data-v="${mp.id}" class="${cfg.map === mp.id ? 'on' : ''}">${mp.name}</button>`).join('')}</div>
    <span class="lbl">Bots</span><div class="seg" data-g="diff">${Object.entries(DIFFS).map(([k, v]) => `<button data-v="${k}" class="${cfg.diff === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
    <span class="lbl">${cfg.mode === 'tdm' ? 'Team size (filled with bots)' : 'Total players (filled with bots)'}</span><div class="seg" data-g="fill">${(cfg.mode === 'tdm' ? [0, 2, 3, 4, 5] : [0, 4, 6, 8]).map(n => `<button data-v="${n}" class="${cfg.fill === n ? 'on' : ''}">${n === 0 ? 'No bots' : n}</button>`).join('')}</div>
    <button class="btn go" id="start">START MATCH</button>` : ''}
    <button class="btn ghost" id="leave">Leave room</button></div>`;
  ui.appendChild(l);
  chat.attach(l.querySelector('.pbox'), { lobby: true }); l.querySelector('.pbox').insertBefore(chat.el, l.querySelector('#start') || l.querySelector('#leave'));
  l.querySelectorAll('.seg[data-g] button').forEach(b => b.onclick = () => { const g = b.parentElement.dataset.g; cfg[g] = ['fill'].includes(g) ? +b.dataset.v : b.dataset.v; if (g === 'mode') cfg.fill = cfg.mode === 'tdm' ? 5 : 6; pushLobby(); showLobby(); });
  l.querySelector('#leave').onclick = () => { G.room?.send({ t: 'bye' }); G.room?.close(); G.room = null; l.remove(); showMenu('friends'); };
  l.querySelector('#start')?.addEventListener('click', () => {
    const humans = [myRosterEntry(G.room.id, 'a'), ...[...G.lobby.players.values()].map(p => ({ id: p.id, name: p.name, agent: p.agent, primary: p.primary, secondary: p.secondary, melee: p.melee, skins: p.skins || {} }))];
    humans.forEach((h, i) => { h.team = cfg.mode === 'tdm' ? (i % 2 ? 'b' : 'a') : 'p' + i; });
    let bots = [];
    if (cfg.mode === 'tdm') {
      const na = humans.filter(h => h.team === 'a').length, nb = humans.filter(h => h.team === 'b').length;
      const fa = Math.max(0, cfg.fill - na), fb = Math.max(0, cfg.fill - nb);
      bots = makeBots(fa + fb, i => i < fa ? 'a' : 'b');
    } else bots = makeBots(Math.max(0, cfg.fill - humans.length), i => 'f' + i);
    const roster = [...humans, ...bots];
    const c2 = { mode: cfg.mode, map: cfg.map, diff: cfg.diff };
    G.room.send({ t: 'start', cfg: c2, roster });
    startMatch(c2, roster, G.room.id, true);
  });
}

// ---------------- boot
Promise.all([Account.ready, R3.loadAssets()]).then(() => {
  const d = sd();
  if (!d.primary) Account.update(x => { x.shooter.primary = 'rifle'; });
  setMenuAgent();
  showMenu('play');
  setTimeout(() => warmBaked('facility', Q.level === 'low'), 400);
});
requestAnimationFrame(frame);
window.__rift = { G, keys, mouse, quickPlay, menu, openCrate, showMenu, hostRoom, joinRoom, renderer, R3, get bloom() { return bloom; } };
