import { guardZoom, wheelStepper, isTrackpad, inputPickerHTML, bindInputPicker } from '../../core/input.js';
import * as THREE from 'three';
import { esc, toast, coinToast, fmt } from '../../core/ui.js';
import { mountShell, Pad, Music, xpLine } from '../../core/shell.js';
import { addXP, track, levelOf } from '../../core/progress.js';
import { Post } from '../../core/post.js';
import { setRoom } from '../../core/audio.js';
import { createHUD, abilIcon } from './hud.js';
import { Account, submitRecord } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality, dropQuality, fpsWatch } from '../../core/quality.js';
import { AGENTS, WEAPONS, PRIMARIES, SECONDARIES, MELEES, SKINS, skinById, RARITY, CRATES, rollSkin, DUPE_REFUND, MAPS, DIFFS } from './data.js';
import { buildMap } from './maps.js';
import { World } from './world.js';
import { Match, makeBots, matchLimit, LADDER, ULTS } from './game.js';
import { FX, Casings, snd, audioCtx, bakeSounds } from './fx.js';
import { makeCharacter, setRigGun, animateRig, makeGun, makeViewmodel, tickSkins } from './models.js';
import { skinTexture } from './textures.js';
import * as R3 from './rig3d.js';
import * as CH from './chars.js';
import { createChat } from './chat.js';
import { Overrun, PERKS } from './overrun.js';
import { draft, icon, best, saveBest, versus, scoreTable, closeDraft } from '../../core/run.js';
import { warmBaked, bakedProgress } from './bakedmap.js';
import { skyEnv, fetchOpen, OPEN } from './openmap.js';
import { stripEnv, fetchIndoor, INDOOR } from './indoor.js';
import { Breach } from './breach.js';
import { Walls } from './walls.js';
import { breachHUD, royaleHUD, setPics } from './modehud.js';
import { Royale, RAR, HEAL, glider } from './royale.js';
import { createOnline, playersOnline, PID, MODE_NAME, AWAY } from './online.js';
import './style.css';

const shell = mountShell({ topic: 'Fields', accent: '#ff3d7f' });
document.title = 'Fields · Physics Revision Hub';
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);

// ---------------- renderer
let Q = getQuality();
const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.level === 'high' ? 1.5 : 1));
renderer.shadowMap.enabled = Q.shadows;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;
let scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 900);
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.4); vmSun.position.set(1, 2, 1); vmScene.add(vmSun);
// scene -> glow -> one final pass (see core/post.js); the gun and hands are drawn into the same picture
let post = new Post(renderer, { level: Q.level, bloom: 0.55, threshold: 0.95, exposure: 0.95, sat: 1.04, contrast: 0.24, vignette: 0.3, grain: 0.022, ca: 0.8 });
const drawVM = r => { if (!G.vm?.visible) return; r.render(vmScene, vmCam); };
function resize() { const w = stage.clientWidth || 1, h = stage.clientHeight || 1; renderer.setSize(w, h, false); const d = renderer.getPixelRatio(); post.setSize(Math.round(w * d), Math.round(h * d)); camera.aspect = vmCam.aspect = w / h; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const ui = document.createElement('div'); ui.style.cssText = 'position:absolute;inset:0'; stage.appendChild(ui);
const sd = () => Account.data.shooter;
// what other people see you as. Guests get a number so a server full of guests still makes sense
const myName = () => { const n = Account.user?.name; return n && n !== 'Guest' ? n : 'Guest ' + (parseInt(PID.slice(1, 6), 36) % 9000 + 1000); };
const settings = () => ({ sens: sd().sens || 1, fov: sd().fov || 90, xc: sd().xc || '#c6ff2e', ads: sd().ads || 'auto', assist: sd().assist !== false });
// trackpad-friendly: aim down sights toggles on a (two-finger) click instead of needing a held click
const adsToggle = () => { const a = settings().ads; return a === 'toggle' || (a === 'auto' && isTrackpad()); };
guardZoom();

// ---------------- menu scene (agent on a pedestal)
const menu = { scene: new THREE.Scene(), rig: null, gun: null, tab: 'play', mode: localStorage.getItem('rift_mode') || 'tdm', q: localStorage.getItem('rift_q') || 'royale', map: 'facility', diff: 'normal', size: 5, preview: 'agent', yaw: 0, look: 0 };
const menuLight = new THREE.Group();
{
  // the agent stands in the atrium of the real map, lit like a photo shoot
  const key = new THREE.SpotLight(0xfff0dc, 90, 14, 0.75, 0.7); key.position.set(2.6, 3.6, 3.4); key.target.position.set(0, 1.1, 0);
  const rim = new THREE.SpotLight(0xff3d7f, 160, 14, 0.8, 0.8); rim.position.set(-3, 2.8, -3.2); rim.target.position.set(0, 1.2, 0);
  const rim2 = new THREE.SpotLight(0x36b8ff, 110, 14, 0.8, 0.8); rim2.position.set(3.2, 2.4, -3); rim2.target.position.set(0, 1.2, 0);
  menuLight.add(key, key.target, rim, rim.target, rim2, rim2.target, new THREE.HemisphereLight(0xcfd8ff, 0x3a3040, 0.7)); menu.rimLight = rim;
}
const MENU_POS = new THREE.Vector3(0.6, 0, 13.4);
function menuWorld() {
  menu.scene = new THREE.Scene(); menu.mapObj = buildMap('terrace', menu.scene, Q, renderer); menu.scene.environment = skyEnv(renderer); grade(true);
  menuLight.position.copy(MENU_POS); menu.scene.add(menuLight); for (const l of menuLight.children) if (l.isSpotLight) l.visible = false; if (menu.rig) menu.scene.add(menu.rig.root); if (menu.gun) menu.scene.add(menu.gun);
}
const menuCam = new THREE.PerspectiveCamera(34, 1, 0.05, 120);
function setMenuAgent() {
  if (menu.rig) menu.scene.remove(menu.rig.root);
  if (menu.gun) { menu.scene.remove(menu.gun); menu.gun = null; }
  const agent = AGENTS.find(a => a.id === sd().agent) || AGENTS[0];
  const prim = sd().primary || 'rifle';
  if (CH.ready) { menu.rig = CH.makeChar(agent, 'a'); CH.setLod(menu.rig, true); CH.charGun(menu.rig, R3.makeWorldGun(prim, skinById(sd().equipped[prim])?.look), prim); }
  else if (R3.ready) { menu.rig = R3.makeAgentRig(agent, 'a'); R3.setGun(menu.rig, prim, skinById(sd().equipped[prim])?.look); }
  else { menu.rig = makeCharacter(agent, 'a', null); setRigGun(menu.rig, prim, skinById(sd().equipped[prim])?.look); }
  menu.scene.add(menu.rig.root);
  menu.rimLight.color.set(agent.color).lerp(new THREE.Color(0xffffff), 0.15);
  menu.rig.root.position.copy(MENU_POS);
  menu.preview = 'agent';
}
function setMenuGun(skin) {
  if (menu.gun) menu.scene.remove(menu.gun);
  menu.gun = R3.ready ? R3.makeWorldGun(skin.weapon, skin.look) : makeGun(skin.weapon, skin.look);
  menu.gun.scale.setScalar(2.1);
  menu.gun.position.copy(MENU_POS).y = 1.25;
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
  if (G.runEnd && ['Space', 'Enter', 'KeyR'].includes(e.code)) { e.preventDefault(); if (!e.repeat && performance.now() > G.runEnd) runAgain(); return; }
  if (!G.match && e.code === 'Enter') { const go = ui.querySelector('#go'); if (go) { e.preventDefault(); go.click(); return; } }
  if (G.match && !G.match.over && (e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'KeyY' && G.match.teams))) {
    e.preventDefault(); keys[e.code] = false; chat.open(e.code === 'KeyY' ? 'team' : 'all'); return;
  }
  if (G.match && locked && G.mh?.open && !e.repeat) { const r = G.mh.key(e.code); if (r) { e.preventDefault(); r === 'ok' ? snd.pad() : snd.empty(); return; } }
  if (G.match && locked) {
    if (['Space', 'Tab', 'ControlLeft', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault();
    const me = G.match.me;
    if (e.code === 'Digit1') me.switchTo(1);
    if (e.code === 'Digit2') me.switchTo(2);
    if (e.code === 'Digit3') me.switchTo(3); if (e.code === 'Digit4' && me.inv) me.switchTo(4); if (e.code === 'KeyM' && G.mh?.map) G.mh.map();
    if (me.dead && G.match.cfg.mode === 'royale' && e.code === 'KeyR' && performance.now() - (G.outT || 0) > 1200) { if (G.match.cfg.online) { toast('Finding a new match'); G.online.elsewhere(); } else G.match.end(); return; }
    if (e.code === 'KeyF' && !e.repeat && !me.dead && G.match.rules?.interact && G.match.rules.interact(me)) return;
    if (e.code === 'KeyB' && G.mh?.toggle) G.mh.toggle();
    if (e.code === 'KeyF' && !G.mh?.usable?.(me) && !G.match.rules?.mine) G.match.quickMelee(me);
    if (e.code === 'KeyR') me.startReload();
    const tac = G.match.cfg.mode === 'breach'; if (e.code === (tac ? 'KeyG' : 'KeyQ') && !e.repeat) G.match.useAbility(me, 'q');      // Q and E lean in Breach
    if (e.code === (tac ? 'KeyT' : 'KeyE') && !e.repeat) G.match.useAbility(me, 'e');
    if (e.code === 'KeyZ') { if (!G.match.useUlt(me)) snd.empty(); }
    if (e.code === 'KeyV') { G.match.thirdPerson = !G.match.thirdPerson; me.rig.root.visible = G.match.thirdPerson; }
    if (e.code === 'KeyH' || (e.code === 'KeyG' && !tac)) { if (!(G.match.rules?.heal ? G.match.rules.heal(me) : G.match.useMed(me))) snd.empty(); }
  }
  if (e.code === 'Tab' && G.match) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const wheelStep = wheelStepper();   // one weapon per swipe on a trackpad, one per notch on a wheel
addEventListener('wheel', e => { if (G.match && locked) { const st = wheelStep(e); if (st) { const me = G.match.me, n = me.inv ? 4 : 3; let q = me.slot; for (let i = 0; i < n; i++) { q = ((q - 1 + (st > 0 ? 1 : n - 1)) % n) + 1; if (!me.inv || me.inv.has(q)) break; } me.switchTo(q); } } }, { passive: true });
canvas.addEventListener('mousedown', e => {
  if (!G.match) return;
  if (!locked) { lockPointer(); return; }
  if (e.button === 0) { mouse.l = true; if (G.match.me.dead && G.match.rules) G.match.rules.spec++; }
  if (e.button === 2) { mouse.r = adsToggle() ? !mouse.r : true; const me = G.match.me; if (me.weapon().id === 'sniper' && me.reloadT <= 0) me.scoped = !me.scoped; }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2 && !adsToggle()) mouse.r = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } });
function lockPointer() {
  audioCtx();
  const fail = () => { if (G.match && !G.match.over && !G.drafting && !G.runEnd && document.pointerLockElement !== canvas) showPause(); };
  const plain = () => { try { const q = canvas.requestPointerLock(); q?.catch?.(fail); } catch { fail(); } };
  try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) p.catch(plain); } catch { plain(); }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (G.match && !G.match.over && !G.drafting && !G.runEnd) { if (!locked) { if (!chat.isOpen) showPause(); } else hidePause(); }
});

// ---------------- game state
const G = { match: null, world: null, map: null, fx: null, room: null, look: { yaw: 0, pitch: 0 }, vm: null, vmGun: null, bob: 0, dip: 0, roll: 0, kick: 0, hud: null, earned: 0, lobby: null };

const chat = createChat({
  ui, getRoom: () => G.room,
  me: () => G.match ? { name: G.match.me.name, team: G.match.teams ? G.match.me.team : null } : { name: myName(), team: null }, quick: () => !!G.online?.on,
  teamOf: a => a.team,
  onOpenChange: open => { if (open) { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; } },
});
G.chat = chat;
G.online = createOnline({
  G, entry: (id, team) => myRosterEntry(id, team), start: (cfg, roster, auth) => startMatch(cfg, roster, PID, auth),
  ui: {
    system: t => chat.system(t), votes: () => drawVotes(), msg: x => gameMsg(x),
    joined: n => { G.hud?.streak({ name: 'NEW PLAYER', text: `${n} joined the fight` }); snd.streak(); },
    lost: t => { toast(t); G.room = null; endMatchCleanup(); document.exitPointerLock?.(); showMenu('play'); },
    offline: () => { toast('Couldn\'t reach the match server, so this one is bots only'); menu.mode = G.online.q === 'arena' ? 'tdm' : G.online.q; menu.size = 5; ui.querySelector('.joining')?.remove(); quickPlay(); },
  },
});
function playOnline(q = menu.q) {
  if (typeof q !== 'string') q = menu.q; localStorage.setItem('rift_q', q);
  audioCtx(); ui.querySelector('.joining')?.remove(); const j = document.createElement('div'); j.className = 'mapload joining'; j.innerHTML = '<div><b>FINDING A MATCH</b><span>Looking for players</span><i><u style="width:35%"></u></i></div>'; ui.append(j); lockPointer(); G.online.join(q);
}

// the outdoor maps want a clean, bright picture; the indoor ones keep their moody grade
function grade(open, dc) {
  const u = post.u, s = (k, a, b) => { u[k].value = open ? a : b; }; s('uExp', 1.12, 0.95); s('uSat', 1.18, 1.04); s('uCon', 0.10, 0.24); s('uVig', 0.08, 0.3); s('uGrain', 0, 0.022); s('uBloom', 0.32, 0.55); s('uCA', 0, Q.level === 'low' ? 0 : 0.8); u.uLo.value.set(...(open ? [0.99, 1, 1.03] : [0.94, 1, 1.05])); u.uHi.value.set(...(open ? [1.02, 1, 0.98] : [1.04, 1, 0.95])); post.mBright.uniforms.th.value = open ? 1.25 : 0.95;
  if (dc === 'dusk') { u.uExp.value = 1.08; u.uSat.value = 1.14; u.uCon.value = 0.14; u.uVig.value = 0.14; u.uBloom.value = 0.46; u.uLo.value.set(0.98, 0.985, 1.05); u.uHi.value.set(1.03, 1.0, 0.97); post.mBright.uniforms.th.value = 1.12; }
  else if (dc) { u.uExp.value = 1.06; u.uSat.value = 0.92; u.uCon.value = 0.20; u.uVig.value = 0.32; u.uGrain.value = 0.034; u.uBloom.value = 0.42; u.uLo.value.set(0.93, 1.0, 1.05); u.uHi.value.set(1.02, 1.0, 0.98); post.mBright.uniforms.th.value = 1.1; }
}
function startMatch(cfg, roster, myId, isAuthority) {
  endMatchCleanup();
  if (menu.mapObj) { menu.mapObj.group.removeFromParent(); }
  scene = new THREE.Scene(); bakeSounds();
  G.map = buildMap(cfg.map, scene, Q, renderer);
  setRoom(G.map.baked.open ? 0.35 : cfg.map === 'metro' ? 1.9 : cfg.map === 'reactor' ? 1.6 : 1.1, 3, 0.5);
  G.world = new World(G.map.boxes, G.map.def);
  G.world.buildNav();
  G.fx = new FX(scene);
  const net = G.room || cfg.online ? { send: x => G.room?.send(x) } : null; ui.querySelector('.joining')?.remove();
  const m = G.match = new Match({ scene, world: G.world, fx: G.fx, cfg: { ...cfg, diff: DIFFS[cfg.diff] }, roster, myId, isAuthority, net, low: Q.level === 'low' });
  m.camera = camera; camera.updateProjectionMatrix();
  G.earned = 0; G.xp = 0; G.combo = 0; G.lastKill = -9; G.kc = null; G.stats = { best: 0, pk: 0, pd: 0 };
  const me = m.me;
  G.look.yaw = me.mover.yaw; G.look.pitch = 0;
  // viewmodel
  R3.GRIT.value = G.map.baked.indoor ? 1 : 0; vmSun.intensity = 1.1; vmCam.fov = 62; vmCam.updateProjectionMatrix();
  vmScene.clear(); vmScene.add(new THREE.HemisphereLight(0xdfe8ff, 0x445066, 0.75), vmSun);
  if (R3.ready && R3.hasFPArms()) { G.fpRig = R3.makeFPRig(me.agent, 'a'); G.vm = G.fpRig.root; vmScene.add(G.fpRig.arms); }
  else if (R3.ready) { G.fpRig = R3.makeFPArms(me.agent, cfg.mode === 'ffa' ? 'a' : me.team); G.vm = G.fpRig.root; }
  else { G.fpRig = null; G.vm = makeViewmodel(me.agent); }
  vmScene.add(G.vm);
  G.casings = new Casings(vmScene);
  const open = !!G.map.baked.open; if (open) { scene.environment = skyEnv(renderer); scene.environmentIntensity = 0.75; } vmScene.environmentIntensity = open ? 0.42 : 1; vmScene.environment = open ? skyEnv(renderer) : scene.environment; if (open) { vmScene.children[0].intensity = 1.1; vmSun.intensity = 2.6; } grade(open, G.map.baked.dusk ? 'dusk' : G.map.baked.indoor); if (G.map.baked.indoor) { scene.environment = stripEnv(renderer); vmScene.environment = scene.environment; vmScene.environmentIntensity = 0.9; G.vmL = { dir: new THREE.Vector3(0.3, 1, 0.3), sun: vmSun.color, sky: vmScene.children[0].color, ground: vmScene.children[0].groundColor }; vmScene.children[0].intensity = 3.4; vmSun.intensity = 3.4; } else G.vmL = null;
  refreshVM();
  m.onSwitch = a => { if (a.local) refreshVM(); };
  m.vmMuzzle = () => { G.vm.updateMatrixWorld(true); const p = G.vmGun.userData.muzzle.getWorldPosition(new THREE.Vector3()); return vmToWorld(p); };
  m.onLocalShot = w => {
    snd.shot(w.id, 1); G.kick = Math.min(1, G.kick + (w.id === 'sniper' ? 1 : 0.35)); if (m.thirdPerson) { G.shake = Math.min(1, (G.shake || 0) + 0.12); const mz = me.rig.gun?.userData.muzzle; if (mz) G.fx.flash(mz); return; } G.fx.flash(G.vmGun.userData.muzzle);
    { const p = m.vmMuzzle(); G.fx.muzzleLight(p, w.id === 'sniper' || w.id === 'shotgun' ? 1.6 : 1); G.map.flash?.(p.x, p.y, p.z, w.id === 'sniper' || w.id === 'shotgun' ? 7 : 3.6); }
    // brass out of the ejection port, light on the hands
    const mz = G.vmGun.userData.muzzle, gq = G.vmGun.getWorldQuaternion(new THREE.Quaternion());
    const port = mz.localToWorld(new THREE.Vector3(0.015, 0.02, Math.abs(mz.position.z) * 0.62));
    G.casings.eject(port, new THREE.Vector3(1, 0.2, 0.15).applyQuaternion(gq), new THREE.Vector3(0, 1, 0).applyQuaternion(gq));
    G.casings.muzzle(mz.getWorldPosition(new THREE.Vector3()));
    G.shake = Math.min(1, (G.shake || 0) + (w.id === 'sniper' || w.id === 'shotgun' ? 0.5 : 0.12));
  };
  m.onLocalSwing = (w, hit) => { G.kick = Math.min(1, G.kick + 0.2); };
  m.onLocalHit = (to, dmg, head, kills) => { head ? snd.head() : snd.hit(); const c = to.mover.p; G.hud?.hit(dmg, head, kills, [c[0], c[1] + (head ? 1.75 : 1.25), c[2]], camera, tmpV); if (Pad.on) Pad.rumble(0.25, 40); };
  m.onLocalHurt = (from, dmg) => { snd.hurt(); G.hurtA = Math.min(0.7, (G.hurtA || 0) + dmg / 110); G.shake = Math.min(1, (G.shake || 0) + dmg / 120); G.hud?.hurt(from); if (Pad.on) Pad.rumble(0.7, 90); };
  m.onLocalSpawn = yaw => { G.look.yaw = yaw; G.look.pitch = 0; G.kc = null; mouse.dx = mouse.dy = 0; };
  m.onUlt = () => { snd.streak(); G.hud?.hint(`<kbd>Z</kbd> ${ULTS[me.agent.id].name} is ready`, 4000); }; m.onUlted = (a, u) => { if (a.local) { snd.streak(); if (a.agent.id === 'volt') { snd.zap(); G.flash = 0.35; } } else if (m.isEnemy(me, a)) G.hud?.medal(u.name.toUpperCase(), a.name, 'enemy'); };
  m.onStreak = r => { snd.streak(); if (r.id === 'storm') { snd.zap(); G.flash = 0.35; } G.hud?.streak(r); };
  m.onKill = (k, v, head) => {
    if (k?.local && v !== k) {
      const quick = m.time - G.lastKill < 4; G.combo = quick ? G.combo + 1 : 1; G.lastKill = m.time;
      snd.kill(G.combo);
      const rn = m.run, pvp = !!m.net && !v.isBot, c = rn ? 2 : 8 + (head ? 4 : 0) + (pvp ? 12 : 0), x = rn ? 10 + (head ? 5 : 0) : 100 + (head ? 50 : 0) + (G.combo - 1) * 50 + (pvp ? 150 : 0); if (pvp) { G.stats.pk++; Account.update(d => { d.shooter.pk = (d.shooter.pk || 0) + 1; }); track('rift', 'pvp'); } G.earned += c; G.xp += x; G.stats.best = Math.max(G.stats.best, k.streak);
      Account.update(d => { d.shooter.kills++; }); track('rift', 'kills'); if (head) track('rift', 'heads'); if (k.streak === 5) track('rift', 'streak5');
      const multi = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE'][Math.min(5, G.combo)];
      G.hud?.medal(multi || (v.kind === 'boss' ? 'BOSS DOWN' : head ? 'HEADSHOT' : pvp ? 'PLAYER DOWN' : 'ELIMINATED'), rn ? `+${fmt(m.lastPts || 0)}` : `${v.name}  +${x} XP`, multi ? 'multi' : head ? 'head' : '');
    }
    if (v.local) { if (m.net && k && !k.isBot && k !== v) G.stats.pd++; Account.update(d => { d.shooter.deaths++; }); G.kc = { p: [...camera.position.toArray()], t: 0, k }; }
    if (m.isAuthority && k && k !== v && !m.run) {
      if (k.isBot) chat.botSay(k, head ? 'head' : 'kill', 0.12);
      else if (v.isBot) chat.botSay(v, 'died', 0.16);
    }
  };
  m.onEnd = () => { if (m.isAuthority) { const bots = m.actors.filter(a => a.isBot); for (const b of bots.slice(0, 2)) chat.botSay(b, 'end', 0.7); } showEnd(); if (m.cfg.online) G.online.ended(); };
  if (G.map.def.panels) { m.map = G.map; m.walls = new Walls(m, G.map); m.walls.onBoom = d => { G.shake = Math.max(G.shake || 0, Math.max(0, 1.4 - d / 14)); }; if (cfg.walls) m.walls.unpack(cfg.walls); }
  G.runEnd = 0; G.drafting = false; if (cfg.mode === 'run') { m.runBest = best('rift_overrun'); new Overrun(m, runCB(m)); }
  if (isAuthority && cfg.mode !== 'run') setTimeout(() => { const b = m.actors.filter(a => a.isBot); if (b.length) chat.botSay(b[(Math.random() * b.length) | 0], 'start', 0.8); }, 1500);
  G.mh = null; if (cfg.mode === 'breach') new Breach(m, breachCB(m)); if (cfg.mode === 'royale') { m.thirdPerson = true; m.makeGlider = a => glider(a.agent.color); new Royale(m, royaleCB(m), cfg.seed); me.rig.root.visible = true; } G.tpB = undefined; G.flyA = 0; if (cfg.rules) m.rules?.unpack(cfg.rules); if (m.rules) refreshVM();
  G.look.yaw = me.mover.yaw;
  buildHUD();
  ui.querySelector('.screen')?.remove(); ui.querySelector('.lobby')?.remove();
  shell.hide(true); resize(); Music.play('rift', 0.5);
  lockPointer();
}
// ---------------- royale
const royaleCB = m => { const me = m.me; return {
  jumped: () => { G.mh?.map(false); Music.intensity(0.4); }, ring: n => { G.mh?.banner('STORM MOVING SOON', 'Get inside the white circle', ''); snd.streak(); }, burn: () => { G.hurtA = Math.min(0.6, (G.hurtA || 0) + 0.25); snd.hurt(); },
  took: it => { G.hud?.hint(it.k === 'gun' ? `<b style="color:${RAR[it.r][1]}">${RAR[it.r][0]} ${WEAPONS[it.w].name}</b>` : HEAL[it.k].name + (it.n > 1 ? ' x' + it.n : ''), 1600); },
  out: (place, k) => { G.mh?.banner('#' + place, k && k !== me ? `Taken out by ${k.name}` : 'The storm got you', 'l'); G.outT = performance.now(); setTimeout(() => { if (G.match === m && !m.over && me.dead) G.hud?.hint(`<kbd>R</kbd> ${m.cfg.online ? 'find a new match' : 'see results'} &nbsp; or keep watching`, 60000); }, 2600); },
  won: w => { if (w === me) { G.mh?.banner('LAST ONE STANDING', `${me.kills} kills`, 'g'); snd.win(); Account.update(d => { d.shooter.rwins = (d.shooter.rwins || 0) + 1; }); } else if (w) G.mh?.banner(w.name.toUpperCase() + ' WINS', `${w.kills} kills`, ''); },
}; };
// ---------------- breach
const breachCB = m => { const me = m.me, mine = t => t === me.team; return {
  round: (R, swap) => { if (G.match !== m) return; G.kc = null; G.mh?.banner(swap ? 'SWITCHING SIDES' : 'ROUND ' + R.round, R.attacking(me) ? 'You attack' : 'You defend', 'g'); setTimeout(() => { if (G.match === m && R.phase === "buy") G.mh?.toggle(true); }, 1100); refreshVM(); snd.streak(); Music.intensity(0.3); },
  live: () => Music.intensity(0.7), got: () => G.hud?.hint('You picked up the Core', 2500), dropped: v => { if (mine(v.team)) G.hud?.hint('The Core was dropped', 3000); },
  set: (a, s) => { G.mh?.banner('CORE SET', `Site ${(s || 'a').toUpperCase()} · 38 seconds`, m.rules.attacking(me) ? 'w' : 'l'); Music.intensity(1); },
  blow: d => { G.shake = Math.max(G.shake || 0, Math.max(0, 1.6 - d / 40)); if (d < 40) G.flash = 0.5 * (1 - d / 40); },
  won: (t, why) => { const w = mine(t); G.mh?.banner(w ? 'ROUND WON' : 'ROUND LOST', why, w ? 'w' : 'l'); w ? snd.win() : snd.lose(); if (w) { G.xp += 120; G.earned += 12; } },
}; };
// ---------------- overrun
const runCB = m => ({
  wave: (n, c, kind) => { G.hud?.streak({ name: kind === 'boss' ? 'BOSS WAVE' : 'WAVE ' + n, text: kind === 'boss' ? 'Something big is coming' : kind === 'blade' ? `${c} blades. Keep your distance` : `${c} incoming` }); kind === 'boss' ? snd.boom() : snd.streak(); Music.intensity(kind === 'boss' ? 1 : 0.7); },
  boss: () => {}, down: () => { if (G.match === m) runOver(); },
  clear: async n => {
    snd.win(); G.hud?.streak({ name: 'WAVE CLEARED', text: `+${fmt(200 + n * 60)}` }); Music.intensity(0.3); await new Promise(r => setTimeout(r, 1300)); const R = m.run; if (G.match !== m || m.me.dead || R.state !== 'clear') return;
    G.drafting = true; for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; const c = await draft({ pool: PERKS, have: R.have, title: `Wave ${n} cleared`, sub: `${fmt(R.score)} points${best('rift_overrun') ? ` · best ${fmt(best('rift_overrun'))}` : ''}`, rerolls: 1 }); if (G.match !== m) { G.drafting = false; return; }
    R.take(c); R.go(); last = performance.now(); acc = 0; lockPointer(); setTimeout(() => { G.drafting = false; if (!locked && G.match === m && !m.over) showPause(); }, 500);
  },
});
function runOver() {
  const m = G.match, R = m.run, me = m.me, sc = R.score, before = Account.data.lvlxp || 0; m.over = true; G.runEnd = performance.now() + 500; const res = saveBest('rift_overrun', sc), coins = 10 + R.wave * 6 + G.earned, xp = G.xp + R.wave * 25 + (res.fresh ? 80 : 0);
  Account.update(d => { d.shooter.matches++; d.shooter.bestWave = Math.max(d.shooter.bestWave || 0, R.wave); }); Account.addCoins(coins); addXP(xp); Music.intensity(0.1); res.fresh ? snd.win() : snd.lose(); document.exitPointerLock?.(); G.hud.el.style.display = 'none';
  const p = document.createElement('div'); p.className = 'endscr rov'; p.innerHTML = `<div class="endbox"><h2>WAVE ${R.wave}</h2><div class="rsco">${fmt(sc)}</div><p>${esc(versus(res, sc))}</p><div class="estats">${[['Kills', R.kills], ['Headshots', me.headshots], ['Damage', fmt(me.damage)]].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('')}</div><div class="rperks">${PERKS.filter(u => R.have[u.id]).map(u => `<span style="color:${u.color}" title="${u.name}">${icon(u.icon)}${R.have[u.id] > 1 ? `<b>${R.have[u.id]}</b>` : ''}</span>`).join('')}</div>${xpLine(before, xp)}<div class="ecoin">+${coins} coins</div><h4>Top runs</h4><div class="rl"></div><div class="ebtn"><button class="btn go" id="again">AGAIN</button><button class="btn" id="menu">Main menu</button><span class="kh">Space to go again</span></div></div>`; ui.appendChild(p); p.querySelector('#again').onclick = runAgain; p.querySelector('#menu').onclick = () => leaveMatch(); scoreTable(p.querySelector('.rl'), 'rift_overrun', sc, 6);
}
// straight back in: same map, nothing reloaded
function runAgain() { const m = G.match; if (!m?.run) return; ui.querySelector('.endscr')?.remove(); G.runEnd = 0; G.earned = G.xp = G.combo = 0; G.kc = null; G.hurtA = 0; m.runBest = best('rift_overrun'); m.run.ended = false; m.run.reset(); G.hud.el.style.display = ''; Music.play('rift', 0.5); last = performance.now(); acc = 0; lockPointer(); }

function endMatchCleanup() {
  closeDraft(); G.runEnd = 0; G.drafting = false;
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
const tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpC = new THREE.Color();
function vmToWorld(p) {
  // project the viewmodel-space muzzle into the world camera's view
  tmpV.copy(p).project(vmCam);
  tmpV.unproject(camera);
  const eye = camera.position;
  const dir = tmpV.sub(eye).normalize();
  return [eye.x + dir.x * 0.9, eye.y + dir.y * 0.9, eye.z + dir.z * 0.9];
}

// ---------------- HUD (hud.js)
function buildHUD() {
  G.hud?.remove();
  const h = G.hud = createHUD({ parent: ui, match: G.match, map: G.map, colour: settings().xc });
  chat.attach(h.chat); if (G.match.cfg.mode === 'breach') { gunPics(); G.mh = breachHUD(h, G.match, G.match.rules); } if (G.match.cfg.mode === 'royale') { gunPics(); G.mh = royaleHUD(h, G.match, G.match.rules); }
  const baked = G.map.baked, name = MAPS.find(x => x.id === G.match.cfg.map)?.name || '';
  const go = () => { if (G.match.cfg.mode === 'royale') { if (G.match.me.aboard) { G.mh.map(true); setTimeout(() => { if (G.hud === h && G.match.me.aboard) G.mh.map(false); }, 5200); } h.hint('<kbd>M</kbd> map &nbsp; <kbd>F</kbd> pick up &nbsp; <kbd>H</kbd> heal &nbsp; <kbd>Shift</kbd> sprint &nbsp; <kbd>C</kbd> slide', 9000); return; } if (G.match.cfg.mode === 'run') { h.hint(isTrackpad() ? '<kbd>X</kbd> or click to shoot <kbd>Q</kbd><kbd>E</kbd> abilities <kbd>H</kbd> medkit <kbd>Shift</kbd> sprint' : '<kbd>Shift</kbd> sprint <kbd>C</kbd> while sprinting to slide <kbd>Q</kbd><kbd>E</kbd> abilities <kbd>H</kbd> medkit', 8000); return; } if (G.match.cfg.mode === 'breach') { const R = G.match.rules; G.mh.banner('ROUND ' + R.round, R.attacking(G.match.me) ? 'You attack' : 'You defend', 'g'); G.mh.toggle(true); h.hint('<kbd>Q</kbd><kbd>E</kbd> lean &nbsp; <kbd>F</kbd> plates, boards, charges &nbsp; <kbd>G</kbd><kbd>T</kbd> abilities &nbsp; pale walls and boards can be shot through', 14000); return; } const mode = { tdm: 'Team Deathmatch', ffa: 'Free for all', gun: 'Gun Game' }[G.match.cfg.mode]; h.streak({ name: mode.toUpperCase(), text: { tdm: `${name} · first team to ${G.match.limit}`, ffa: `${name} · first to ${G.match.limit}`, gun: `${name} · a new weapon every kill, first through all ${LADDER.length} wins` }[G.match.cfg.mode] }); if (sd().matches < 3) setTimeout(() => G.hud === h && h.hint('<kbd>Shift</kbd> sprint &nbsp; <kbd>C</kbd> slide &nbsp; <kbd>Q</kbd> <kbd>E</kbd> abilities &nbsp; <kbd>Z</kbd> ultimate &nbsp; <kbd>H</kbd> medkit'), 3200); };
  if (baked && !baked.ready) {
    const ov = document.createElement('div'); ov.className = 'mapload'; ov.innerHTML = `<div><b>${esc(name.toUpperCase())}</b><span>Loading the map</span><i><u></u></i></div>`; h.el.appendChild(ov);
    const tick = () => { if (!ov.isConnected) return; ov.querySelector('u').style.width = Math.round(bakedProgress() * 100) + '%'; if (!baked.ready) setTimeout(tick, 150); };
    tick(); baked.onReady = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 500); go(); };
  } else go();
}
function updateHUD(dt) {
  const m = G.match; if (!m || !G.hud) return; const me = m.me;
  const holoAds = (G.vmAds || 0) > 0.7 && G.vm?.visible && !me.weapon().melee;
  G.hud.update(dt, { keys, camera, scoped: me.scoped, ads: holoAds, tmp: tmpV, scoreboard: scoreboardHTML });
}
function scoreboardHTML() {
  const m = G.match;
  const rows = [...m.actors].sort((a, b) => (m.teams ? (a.team === m.me.team ? 0 : 1) - (b.team === m.me.team ? 0 : 1) : m.cfg.mode === 'gun' ? b.gg - a.gg : 0) || b.kills - a.kills || a.deaths - b.deaths);
  return `<div class="sb"><table><tr><th>Player</th><th>Agent</th><th class="n">K</th><th class="n">D</th><th class="n">HS</th><th class="n">DMG</th></tr>
    ${rows.map(a => `<tr class="${a.local ? 'me' : ''} t${m.teams ? (a.team === m.me.team ? 'a' : 'b') : ''}"><td>${esc(a.name)}${a.isBot ? ' <span style="color:var(--dim)">bot</span>' : ''}</td><td>${esc(a.agent.name)}</td><td class="n">${a.kills}</td><td class="n">${a.deaths}</td><td class="n">${a.headshots}</td><td class="n">${a.damage}</td></tr>`).join('')}</table></div>`;
}

function showPause() {
  if (ui.querySelector('.pause')) return;
  const p = document.createElement('div'); p.className = 'pause';
  p.innerHTML = `<div class="pbox"><h2>PAUSED</h2><p style="color:var(--dim);margin:0">${G.room ? 'The match keeps running for everyone else.' : 'Bots are still out there.'}</p>
    <button class="btn go" id="res">Resume</button>
    <label class="lbl">Sensitivity <b id="sv">${settings().sens.toFixed(2)}</b></label><input type="range" min="0.2" max="4" step="0.05" value="${settings().sens}" id="sens">
    <label class="lbl">Field of view <b id="fv">${settings().fov}</b></label><input type="range" min="70" max="110" step="1" value="${settings().fov}" id="fov">
    <label class="lbl" style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="asst" ${settings().assist ? 'checked' : ''}> Aim assist against bots</label>
    <button class="btn" id="leave">Leave match</button></div>`;
  ui.appendChild(p);
  p.querySelector('#res').onclick = () => lockPointer();
  p.querySelector('#sens').oninput = e => { Account.update(d => { d.shooter.sens = +e.target.value; }); p.querySelector('#sv').textContent = (+e.target.value).toFixed(2); };
  p.querySelector('#fov').oninput = e => { Account.update(d => { d.shooter.fov = +e.target.value; }); p.querySelector('#fv').textContent = e.target.value; };
  p.querySelector('#asst').onchange = e => Account.update(d => { d.shooter.assist = e.target.checked; });
  p.querySelector('#leave').onclick = () => leaveMatch();
}
addEventListener('pagehide', () => G.online?.leave());
function hidePause() { ui.querySelector('.pause')?.remove(); }
function leaveMatch() {
  if (G.online.on) G.online.leave(); else if (G.room) { G.room.send({ t: 'bye' }); G.room.close(); G.room = null; }
  endMatchCleanup(); document.exitPointerLock?.(); showMenu();
}

// online rating: goes up for wins and for beating real players. Bots never count
const TIERS = [[0, 'Bronze', '#d0905c'], [100, 'Silver', '#cfd8e4'], [250, 'Gold', '#ffd23a'], [450, 'Platinum', '#6fe0d8'], [700, 'Diamond', '#7fb8ff'], [1000, 'Apex', '#ff5d8f']];
const tierOf = rp => { let i = 0; while (TIERS[i + 1] && rp >= TIERS[i + 1][0]) i++; const [a, name, col] = TIERS[i], n = TIERS[i + 1]; return { name, col, f: n ? (rp - a) / (n[0] - a) : 1, next: n ? `${n[0] - rp} to ${n[1]}` : 'Top rank' }; };
const badge = col => `<svg class="bdg" viewBox="0 0 24 24" style="color:${col}"><path fill="currentColor" d="M12 1.5 21 5v7c0 5.4-3.8 8.8-9 10.5C6.800 20.800 3 17.400 3 12V5z" opacity=".28"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 1.500 21 5v7c0 5.400-3.800 8.800-9 10.500C6.800 20.800 3 17.400 3 12V5z"/><path fill="currentColor" d="m12 6.500 1.700 3.600 3.900.500-2.900 2.700.8 3.900L12 15.300l-3.500 1.900.8-3.900-2.900-2.700 3.900-.5z"/></svg>`;
function rankLine(rp, d, live) { const t = tierOf(rp); return `<div class="rank">${badge(t.col)}<div><b style="color:${t.col}">${t.name}</b><span>${rp} rating${live ? ` <em class="${d < 0 ? 'dn' : ''}">${d >= 0 ? '+' : ''}${d}</em>` : ''} · ${live || d === null ? t.next : 'no change, everyone else was a bot'}</span><i><u style="width:${t.f * 100}%;background:${t.col}"></u></i></div></div>`; }
function showEnd() {
  const m = G.match, me = m.me;
  document.exitPointerLock?.();
  const mode = m.cfg.mode, team = m.teams, board = [...m.actors].sort((a, b) => mode === 'gun' ? b.gg - a.gg || b.kills - a.kills : b.kills - a.kills);
  const won = mode === 'royale' ? me.place === 1 : team ? m.score[me.team] > m.score[me.team === 'a' ? 'b' : 'a'] : board[0] === me;
  const pb = mode === 'royale' && me.place ? Math.max(0, 11 - me.place) : 0, coins = G.earned + 40 + (won ? 60 : 0) + pb * 6, before = Account.data.lvlxp || 0, xp = G.xp + 150 + (won ? 250 : 0) + pb * 40;
  G.mh?.toggle?.(false); Account.update(d => { d.shooter.matches++; if (won) d.shooter.wins++; }); if (won) { track('rift', 'wins'); if (mode === 'gun') track('rift', 'gunwin'); }
  Account.addCoins(coins); addXP(xp); Music.intensity(0.2);
  won ? snd.win() : snd.lose();
  const on = !!m.cfg.online, others = m.actors.filter(a => !a.isBot && !a.local).length, live = on && (others > 0 || G.stats.pk + G.stats.pd > 0), rp0 = sd().rp || 0, drp = live ? Math.max(-rp0, (won ? 20 : -8) + G.stats.pk * 3 - G.stats.pd) : 0;
  if (live) { Account.update(d => { d.shooter.rp = rp0 + drp; if (won) d.shooter.pvpWins = (d.shooter.pvpWins || 0) + 1; }); const pk = saveBest('rift_rank', rp0 + drp); if (pk.fresh) submitRecord('rift_rank', 1e9 - (rp0 + drp)).catch(() => {}); }
  const mvp = board[0], acc = [['Kills', me.kills], ['Deaths', me.deaths], ['Headshots', me.headshots], ['Damage', fmt(me.damage)], ['Best streak', G.stats.best]];
  const p = document.createElement('div'); p.className = 'endscr';
  p.innerHTML = `<div class="endbox ${won ? 'w' : 'l'}"><h2>${won ? 'VICTORY' : mode === 'royale' ? 'PLACED #' + (me.place || '?') : 'DEFEAT'}</h2>
    <div class="esub">${team ? `<b class="a">${m.score[me.team]}</b> <i>to</i> <b class="b">${m.score[me.team === 'a' ? 'b' : 'a']}</b>` : mode === 'royale' ? `You finished <b class="a">#${me.place || 1}</b> of ${board.length}` : `You finished ${board.indexOf(me) + 1} of ${board.length}`} <span>MVP ${esc(mvp.name)} · ${mvp.kills} kills</span></div>
    <div class="estats">${acc.map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('')}</div>${on ? rankLine(rp0 + drp, drp, live) : xpLine(before, xp)}<div class="ecoin">+${coins} coins</div>${on ? '<div class="vote"></div>' : ''}
    <div class="esb">${scoreboardHTML().replace('class="sb"', 'class="sb st"')}</div>
    <div class="ebtn">${on ? '' : G.room ? (G.room.isHost ? '<button class="btn go" id="again">Back to lobby</button>' : '<span style="color:var(--dim)">Waiting for host…</span>') : '<button class="btn go" id="again">Play again</button>'}<button class="btn" id="menu">Main menu</button></div></div>`;
  ui.appendChild(p);
  p.querySelector('#again')?.addEventListener('click', () => { if (G.room) { endMatchCleanup(); G.room.send({ t: 'lobby' }); showLobby(); } else quickPlay(); });
  p.querySelector('#menu').onclick = () => leaveMatch(); if (on) drawVotes();
}
// the vote on what's next, with a countdown. Keys 1 to 3 work too
function drawVotes() {
  const el = ui.querySelector('.endscr .vote'), V = G.online.votes; if (!el) return; if (!V) { el.innerHTML = '<span class="vh">Waiting for the next match</span>'; return; }
  el.innerHTML = `<span class="vh">Next match in <b class="vt"></b></span><div class="vo">${V.opts.map((o, i) => `<button data-i="${i}" class="${V.mine === i ? 'on' : ''}" style="background-image:linear-gradient(0deg,#05060bf0,#05060b30 70%),url(../thumbs/map_${o.map}.jpg)"><kbd>${i + 1}</kbd><b>${MODE_NAME[o.mode]}</b><span>${MAPS.find(x => x.id === o.map).name}</span><em>${V.c[i] || ''}</em></button>`).join('')}</div>`;
  el.querySelectorAll('button').forEach(b => b.onclick = () => { snd.ui(); G.online.vote(+b.dataset.i); }); clearInterval(G.voteT); const t = () => { const x = el.querySelector('.vt'); if (!x) return clearInterval(G.voteT); x.textContent = Math.ceil(G.online.left()); }; t(); G.voteT = setInterval(t, 250);
}
addEventListener('keydown', e => { const i = { Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]; if (i != null && G.online?.votes && G.match?.over && !chat.isOpen) G.online.vote(i); });

// ---------------- local per-frame update
const STEP = 1 / 120;
let acc = 0, last = performance.now(), netT = 0;
function gameFrame(dt) {
  const m = G.match, me = m.me;
  const s = settings();
  if (!G.map.baked.open && vmScene.environment !== scene.environment) vmScene.environment = scene.environment;
  // look
  const zoom = me.scoped ? WEAPONS.sniper.zoom : ((mouse.r || Pad.lt > 0.4) && me.weapon().id !== 'sniper' && !me.weapon().melee ? me.weapon().zoom : 1);
  const sens = 0.0022 * s.sens * (isTrackpad() ? 1.5 : 1) / zoom;
  me.help = s.assist;
  if (!me.dead) {
    // aim assist: the view slows down over a bot and leans onto it while you fire
    const shooting = mouse.l || keys.KeyX || Pad.rt > 0.4; let k = 1; if (s.assist && !me.weapon().melee && !(me.weapon().id === 'sniper' && me.scoped)) { const t = m.nearestBot(me, me.mover.eye(), G.look.yaw, G.look.pitch, shooting ? 0.16 : 0.05); if (t) { if (t.off < 0.05) k = 0.62; if (shooting) { const v = 1.5 * dt, c = (x, l) => Math.max(-l, Math.min(l, x)); G.look.yaw += c(t.dy * dt * 7, v); G.look.pitch += c(t.dp * dt * 7, v * 0.7); } } }
    G.look.yaw -= mouse.dx * sens * k; G.look.pitch -= mouse.dy * sens * k;
    G.look.pitch = Math.max(-1.5, Math.min(1.5, G.look.pitch));
  }
  mouse.lastDx = mouse.lastDx * 0.6 + mouse.dx * 0.4; mouse.dx = mouse.dy = 0;
  // controller: left stick moves, right stick aims (with a curve and light slowdown on targets)
  const pd = Pad.poll(); if (pd.on) padInput(pd, dt, m, me, zoom, s);
  const inp = {
    fwd: (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + (pd.on ? -pd.ly : 0), right: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (pd.on ? pd.lx : 0),
    jump: !!keys.Space || !!pd.b[0], crouch: !!(keys.ControlLeft || keys.KeyC || pd.b[1]), sprint: !!(keys.ShiftLeft || keys.ShiftRight || pd.b[10]), yaw: G.look.yaw, pitch: G.look.pitch, lean: m.cfg.mode === 'breach' ? (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0) : 0, use: !!keys.KeyF || !!pd.b[2], fire: ((locked && (mouse.l || !!keys.KeyX)) || pd.rt > 0.4) && !me.dead && !m.over,
  };
  const aimDown = mouse.r || pd.lt > 0.4;
  me.ads = aimDown && !me.weapon().melee;
  acc += dt;
  if (G.drafting) acc = 0; while (acc >= STEP) { acc -= STEP; m.step(STEP, inp); }
  // recoil pushes view up and recovers
  G.look.pitch += me.recoil * 0.0;
  // movement events -> sounds / camera
  for (const ev of me.mover.events) { if (ev === 'jump' || ev === 'mantle') snd.jump(); if (ev === 'land') { snd.land(); G.dip = 0.12; } if (ev === 'slide') snd.slide(); if (ev === 'pad') snd.pad(); }
  me.mover.events.length = 0;
  for (const a of m.actors) if (!a.local) a.mover.events.length = 0;
  m.animate(dt);
  G.fx.update(dt);
  G.casings?.update(dt);
  tickSkins(m.time);
  G.hurtA = (G.hurtA || 0) * Math.exp(-dt * 2.2); G.flash = (G.flash || 0) * Math.exp(-dt * 6);
  // music follows the action
  { const near = m.actors.some(a => !a.dead && m.isEnemy(me, a) && Math.abs(a.mover.p[0] - me.mover.p[0]) + Math.abs(a.mover.p[2] - me.mover.p[2]) < 16), want = me.dead ? 0.3 : near || G.hurtA > 0.2 || m.time - G.lastKill < 6 ? 1 : 0.5; G.musT = (G.musT || 0) - dt; if (G.musT <= 0 && Math.abs(want - (G.mus || 0)) > 0.1) { G.mus = want; G.musT = want > 0.6 ? 5 : 1.5; Music.intensity(want); } }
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
  let targetRoll = -Math.max(-1, Math.min(1, vRight / 11)) * 0.022; if (mv.slide > 0) targetRoll -= 0.05;
  targetRoll -= Math.max(-0.02, Math.min(0.02, mouse.lastDx * 0.0006));
  G.roll += (targetRoll - G.roll) * Math.min(1, dt * 10);
  const targetLean = Math.max(-1, Math.min(1, vFwd / 11)) * (mv.grounded ? 0.012 : 0) + (mv.slide > 0 ? -0.03 : 0);
  G.lean = (G.lean || 0) + (targetLean - (G.lean || 0)) * Math.min(1, dt * 6);
  G.kick *= Math.exp(-dt * 12);
  const tp = m.thirdPerson && !me.scoped, yawR = G.look.yaw + me.recoilY, pitR = G.look.pitch + me.recoil; G.tpA = (G.tpA || 0) + ((me.ads ? 1 : 0) - (G.tpA || 0)) * Math.min(1, dt * 12); m.camRay = null;
  if (tp && !me.dead) {
    // over the right shoulder; walls push the camera in, and shots go where the crosshair points
    const fly = mv.fly ? 1 : 0; G.flyA = (G.flyA || 0) + (fly - (G.flyA || 0)) * Math.min(1, dt * 3); const A = G.tpA, sy = Math.sin(yawR), cy = Math.cos(yawR), cp = Math.cos(pitR), sp2 = Math.sin(pitR), side = 0.62 - A * 0.08, back = 3.1 - A * 1.35 + G.flyA * 3.2, d = [-sy * cp, sp2, -cy * cp], pv = [mv.p[0], mv.p[1] + mv.eyeH + 0.12 + G.flyA * 0.5, mv.p[2]];
    const s1 = m.world.ray(pv, [cy, 0, -sy], side + 0.25), sd = s1 ? Math.max(0, s1.t - 0.25) : side, q = [pv[0] + cy * sd, pv[1], pv[2] - sy * sd], h1 = m.world.ray(q, [-d[0], -d[1], -d[2]], back + 0.25), b1 = h1 ? Math.max(0.35, h1.t - 0.25) : back; G.tpB = (G.tpB ?? back); G.tpB = b1 < G.tpB ? b1 : G.tpB + (b1 - G.tpB) * Math.min(1, dt * 8);
    camera.position.set(q[0] - d[0] * G.tpB, q[1] - d[1] * G.tpB, q[2] - d[2] * G.tpB); const o = G.tpB * 0.9; m.camRay = { o: [camera.position.x + d[0] * o, camera.position.y + d[1] * o, camera.position.z + d[2] * o], d }; me.rig.u && (me.rig.u.uFade.value = me.voidT > 0 ? 0.45 : G.tpB < 1 ? 0.35 : 1);
  } else camera.position.set(eye[0], eye[1] - G.dip + (mv.grounded ? Math.sin(G.bob * 2) * 0.025 : 0), eye[2]);
  camera.rotation.set(pitR - (tp ? 0 : G.lean), yawR, tp ? 0 : G.roll - mv.lean * 0.17, 'YXZ');
  if (me.aboard) { const s = m.rules.shipAt(), y = G.look.yaw, p = Math.max(-1.1, Math.min(0.2, G.look.pitch - 0.25)), d = [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)]; camera.position.set(s[0] - d[0] * 26, s[1] + 3 - d[1] * 26, s[2] - d[2] * 26); camera.rotation.set(p, y, 0, 'YXZ'); }
  m.rules?.vis?.frame(dt, camera, m.time);
  // out of the round: ride along with someone who is still in it
  G.specT = null; if (me.dead && m.rules?.specTarget && !(G.kc && G.kc.t < 1.9)) {
    const s = G.specT = m.rules.specTarget(); if (s) { const q = s.mover, y = G.spY = G.spA === s ? G.spY + (((q.yaw - G.spY + 9.42478) % 6.28318 + 6.28318) % 6.28318 - 3.14159) * Math.min(1, dt * 10) : q.yaw, pt = q.pitch * 0.7 - 0.08; G.spA = s; const pv = [q.p[0] + Math.cos(y) * 0.5, q.p[1] + 1.75, q.p[2] - Math.sin(y) * 0.5], d = [-Math.sin(y) * Math.cos(pt), Math.sin(pt), -Math.cos(y) * Math.cos(pt)], h = m.world.ray(pv, d.map(v => -v), 3.4), r = h ? Math.max(0.4, h.t - 0.3) : 3.1; camera.position.set(pv[0] - d[0] * r, pv[1] - d[1] * r, pv[2] - d[2] * r); camera.rotation.set(pt, y, 0, 'YXZ'); }
  } else
  // killcam: pull back over your body and swing round to whoever got you
  if (me.dead && G.kc) {
    const kc = G.kc; kc.t += dt; const e = 1 - Math.pow(1 - Math.min(1, kc.t / 0.9), 3), b = me.mover.p, k = kc.k && kc.k !== me ? kc.k : null, kp = k ? k.mover.p : [b[0], b[1], b[2] - 3];
    let dx = b[0] - kp[0], dz = b[2] - kp[2]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const from = [b[0], b[1] + 0.9, b[2]], dir = [dx * 0.86, 0.5, dz * 0.86], hit = m.world.ray(from, dir, 3.2), r = (hit ? Math.max(0.3, hit.t - 0.3) : 3.2) * e;
    camera.position.set(from[0] + dir[0] * r, from[1] + dir[1] * r, from[2] + dir[2] * r);
    tmpV.set(kp[0], kp[1] + 1.3, kp[2]); camera.up.set(0, 1, 0); const q0 = camera.quaternion.clone(); camera.lookAt(tmpV); const q1 = camera.quaternion.clone(); camera.quaternion.copy(q0).slerp(q1, e);
  }
  if (G.FREE) { camera.position.set(G.FREE[0], G.FREE[1], G.FREE[2]); camera.rotation.set(G.FREE[4], G.FREE[3], 0, 'YXZ'); if (G.vm) G.vm.visible = false; if (G.fpRig?.arms) G.fpRig.arms.visible = false; if (G.vmGun) G.vmGun.visible = false; }
  if (G.shake > 0.002) { const k = G.shake * G.shake * 0.012; camera.rotation.x += (Math.random() - 0.5) * k; camera.rotation.y += (Math.random() - 0.5) * k; G.shake *= Math.exp(-dt * 14); }
  const fovBase = s.fov * 0.78;
  const wantFov = fovBase / zoom + Math.min(7, Math.max(0, sp - 7) * 1.5);
  camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix();
  // viewmodel motion
  if (G.vm) {
    G.vm.visible = !me.dead && !me.scoped && !m.thirdPerson && !mv.fly;
    const bx = mv.grounded ? Math.sin(G.bob) * 0.012 * Math.min(1, sp / 6) : 0, by = mv.grounded ? Math.abs(Math.cos(G.bob)) * 0.012 * Math.min(1, sp / 6) : 0;
    const reload = me.reloadT > 0 ? Math.sin(Math.min(1, me.reloadT / me.weapon().reload) * Math.PI) : 0;
    const ads = me.ads && !me.scoped && !me.weapon().melee ? 1 : 0;
    if (G.fpRig) {
      // right hand rests at (0.12, 1.2, -0.38) in model space; put it low-right of the view
      G.vmAds = (G.vmAds || 0) + (ads - (G.vmAds || 0)) * Math.min(1, dt * 14);
      const a = G.vmAds, w0 = me.weapon().id;
      if (G.fpRig.fp) R3.fpReload(G.fpRig, me.reloadT > 0 ? 1 - me.reloadT / me.weapon().reload : 0);
      const tilt = G.fpRig.reloadTilt || 0;
      if (G.fpRig.fp) G.vm.position.set(bx * 1.4 - tilt * 0.05, by + tilt * 0.06 - (mv.slide > 0 ? 0.04 : 0) - (G.run || 0) * 0.05, G.kick * 0.06 - tilt * 0.02); if (G.fpRig.fp && G.map.baked.indoor && me.weapon().slot < 3) { const c = 1 - a; G.vm.position.x -= 0.03 * c; G.vm.position.y -= 0.028 * c; G.vm.position.z += (me.weapon().slot === 1 ? 0.15 : 0.05) * c; }      // held in close indoors
      else G.vm.position.set(0.1 - a * 0.215 + bx, -1.45 + a * 0.085 + by - reload * 0.12 - (mv.slide > 0 ? 0.04 : 0), -0.07 + G.kick * 0.07 + a * 0.04);
      G.sway = (G.sway || 0) + ((Math.max(-40, Math.min(40, mouse.lastDx)) * 0.0012 * (1 - a)) - (G.sway || 0)) * Math.min(1, dt * 10);
      G.run = (G.run || 0) + ((mv.sprint && !me.weapon().melee ? 1 : 0) - (G.run || 0)) * Math.min(1, dt * 11); const rn = G.run;
      if (G.fpRig.fp) G.vm.rotation.set(G.kick * 0.1 - rn * 0.28 + Math.abs(Math.sin(G.bob)) * rn * 0.05, -0.03 + a * 0.03 + G.sway + rn * 0.5, -G.roll * 1.2 + (mv.slide > 0 ? 0.2 : 0) + rn * 0.12);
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
  camera.updateMatrixWorld();
  G.map.tick?.(m.time, camera, dt); if (G.map.lightRig) { for (const a of m.actors) if (a.rig.u && a.rig.root.visible) G.map.lightRig(a.rig, dt); if (G.vmL) { const p = camera.position, L = G.vmL; G.map.lightAt(L, p.x, p.y - 1, p.z, Math.min(1, dt * 8)); vmSun.position.copy(L.dir).applyQuaternion(tmpQ.copy(camera.quaternion).invert()); } } G.mh?.frame?.(dt); updateHUD(dt);
  // network
  if (G.room) {
    netT += dt;
    if (netT > 0.05) {
      netT = 0;
      const st = me.state();
      G.room.send({ t: 'st', T: Math.round(performance.now()), id: me.id, p: st.p.map(v => +v.toFixed(2)), v: mv.v.map(v => +v.toFixed(1)), yaw: +st.yaw.toFixed(3), pitch: +st.pitch.toFixed(3), crouch: st.crouch, ln: mv.lean ? +mv.lean.toFixed(2) : undefined, slide: st.slide, air: st.air, fly: mv.fly || 0, hp: Math.round(me.hp), slot: me.slot, dead: me.dead, rl: me.reloadT > 0 ? 1 : 0, wp: me.inv ? me.weapon().id + me.inv.rar(me) : undefined, ab: me.aboard ? 1 : 0, dm: Math.round(me.damage) });
      if (G.room.isHost) {
        const l = m.actors.filter(a => a.isBot).map(a => { const s2 = a.state(); return [a.id, ...s2.p.map(v => +v.toFixed(2)), +s2.yaw.toFixed(3), +s2.pitch.toFixed(3), (s2.crouch ? 1 : 0) | (s2.slide ? 2 : 0) | (s2.air ? 4 : 0) | (a.reloadT > 0 ? 8 : 0) | (a.mover.fly === 2 ? 16 : a.mover.fly === 1 ? 32 : 0), Math.round(a.hp), a.slot, (a.dead ? 1 : 0) | (a.aboard ? 2 : 0), ...(a.inv ? [a.weapon().id + a.inv.rar(a)] : [])]; });
        G.room.send({ t: 'bots', T: Math.round(performance.now()), l, time: +m.time.toFixed(1), score: m.score, ck: m.rules?.clk?.(), dm: (G.dmN = (G.dmN || 0) + 1) % 20 ? undefined : m.actors.filter(a => a.isBot && a.damage).map(a => [a.id, Math.round(a.damage)]) });
      }
    }
  }
}

// aim with the right stick; slows a little when the crosshair is on someone
function padInput(pd, dt, m, me, zoom, s) {
  if (me.dead) return; const c = v => Math.sign(v) * Math.pow(Math.abs(v), 1.8); let slow = 1;
  for (const a of m.actors) { if (a.dead || !a.inView || !m.isEnemy(me, a)) continue; const e = me.mover.eye(), dx = a.mover.p[0] - e[0], dz = a.mover.p[2] - e[2], d = Math.hypot(dx, dz); let y = Math.atan2(-dx, -dz) - G.look.yaw; while (y > Math.PI) y -= 6.2832; while (y < -Math.PI) y += 6.2832; if (Math.abs(y) < 0.9 / Math.max(3, d) + 0.02) { slow = 0.5; break; } }
  G.look.yaw -= c(pd.rx) * 3.6 * s.sens / zoom * slow * dt; G.look.pitch = Math.max(-1.5, Math.min(1.5, G.look.pitch - c(pd.ry) * 2.5 * s.sens / zoom * slow * dt));
  if (pd.hit[2]) me.startReload(); if (pd.hit[3]) me.switchTo(me.slot % 3 + 1); if (pd.hit[4]) m.useAbility(me, 'q'); if (pd.hit[5]) m.useAbility(me, 'e'); if (pd.hit[11]) m.quickMelee(me); if (pd.hit[12]) m.useMed(me); if (pd.hit[9]) { if (document.pointerLockElement) document.exitPointerLock(); else ui.querySelector('.pause') ? hidePause() : showPause(); }
  if (pd.lt > 0.4 && me.weapon().id === 'sniper') { if (!G.padScope) { G.padScope = true; me.scoped = true; } } else if (G.padScope) { G.padScope = false; me.scoped = false; } keys.Tab = !!pd.b[8];
}

const NO_RENDER = /[?&]norender/.test(location.search); // headless netcode tests
let lastNow = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const t0 = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.match) {
    gameFrame(dt);
    if (NO_RENDER) return;
    const U = post.u, hp = G.match.me?.hp ?? 100;
    U.uHurt.value = Math.min(1, G.hurtA + (hp < 35 && hp > 0 ? 0.35 + Math.sin(now / 160) * 0.12 : 0)); U.uFlash.value = G.flash || 0; U.uSpeed.value = G.match.me.over > 0 ? 0.5 : 0;
    U.uFade.value = Math.max(0, (U.uFade.value || 0) - dt * 2);
    post.render(scene, camera, drawVM);
  } else {
    const t = now / 1000; menu.look += (menu.yaw - menu.look) * Math.min(1, dt * 6);
    if (menu.rig && menu.preview === 'agent') {
      const y = 0.25 + Math.sin(t * 0.35) * 0.12 + menu.look;
      const ms = { p: [MENU_POS.x, 0, MENU_POS.z], yaw: y + Math.PI, pitch: Math.sin(t * 0.7) * 0.04 - 0.12, speed: 0, crouch: false, slide: false, air: false, wall: 0, dead: false, swing: 0, reload: 0 };
      if (menu.rig.u) CH.animateChar(menu.rig, ms, dt); else if (menu.rig.glb) R3.animateAgent(menu.rig, ms, dt); else animateRig(menu.rig, ms, dt);
    }
    if (menu.gun) { menu.gun.rotation.y = t * 0.7 + menu.look; tickSkins(t); }
    const w = stage.clientWidth, h = stage.clientHeight, a = w / h; menuCam.aspect = a; menuCam.updateProjectionMatrix();
    const gun = menu.preview === 'gun', side = a > 1.2 ? 0.32 : 0; menuCam.position.set(MENU_POS.x + Math.sin(t * 0.2) * 0.06, 1.35 + Math.sin(t * 0.31) * 0.02, MENU_POS.z + (gun ? 3.4 : 4.1)); menuCam.lookAt(MENU_POS.x, gun ? 1.25 : 1.02, MENU_POS.z); menuCam.setViewOffset(w, h, w * side * 0.0, 0, w, h);
    const U = post.u; U.uHurt.value = U.uFlash.value = U.uSpeed.value = 0;
    post.render(menu.scene, menuCam);
  }
  post.adapt(now - lastNow, performance.now() - t0); lastNow = now;
}

{
  let bg = performance.now(), hid = 0;
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
  w.onmessage = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - bg) / 1000); bg = now; if (!G.match || !(G.room || G.online.on)) { hid = 0; return; } G.online.tick(now);
    if (!document.hidden) { hid = 0; return; } last = now; hid += dt; for (const k in keys) keys[k] = false; mouse.l = false; if (!G.match.over) gameFrame(dt);
    if (G.online.on && hid > AWAY) { hid = 0; leaveMatch(); toast('You were away for a while, so you left the match'); }
  };
}

// ---------------- menus
const warm = id => INDOOR[id] ? fetchIndoor(id, Q.level === 'low') : OPEN[id] ? fetchOpen(id) : warmBaked(id, Q.level === 'low');
// which maps each mode is played on
const mapsFor = mode => MAPS.filter(x => mode === 'royale' ? x.only === 'royale' : mode === 'breach' ? x.for === 'breach' : !x.only), mapFor = (mode, id) => { const l = mapsFor(mode); return (l.find(x => x.id === id) || l[0]).id; };
const QCARDS = [['royale', 'Royale', 'Land, loot, outlast the storm', 'island'], ['breach', 'Breach', '5v5 indoors. Break walls, set the Core, one life', 'datacenter'], ['arena', 'Arena', 'Fast respawns: team fights, gun game', 'facility']];
if (!QCARDS.some(x => x[0] === menu.q)) menu.q = 'breach';
function showMenu(tab = menu.tab) {
  chat.detach(); if (!G.room) chat.clear();
  menu.tab = tab; if (!menu.mapObj || !menu.mapObj.group.parent || menu.mapObj.group.parent !== menu.scene) menuWorld();
  shell.hide(false); resize(); Music.play('rift', 0.15);
  if (!menu.rig || menu.preview === 'gun') setMenuAgent();
  menu.rig.root.visible = true;
  ui.querySelector('.screen')?.remove();
  ui.querySelector('.lobby')?.remove();
  const s = document.createElement('div'); s.className = 'screen';
  const d = sd();
  const agent = AGENTS.find(a => a.id === d.agent) || AGENTS[0];
  const navs = [['play', 'Online'], ['practice', 'Practice'], ['friends', 'Friends'], ['agents', 'Agents'], ['loadout', 'Loadout'], ['crates', 'Crates'], ['settings', 'Settings']];
  const MODES = [['royale', 'Royale', 'Drop in, loot up, last one standing'], ['breach', 'Breach', 'Rounds, credits, set the Core'], ['tdm', 'Team Deathmatch', 'Two teams, first to 40'], ['gun', 'Gun Game', 'New weapon every kill'], ['ffa', 'Free for all', 'Everyone is a target'], ['run', 'Overrun', 'Waves of bots, a new perk after each one']];
  let body = '';
  if (tab === 'play') body = `<h2 class="olh">Fight real players</h2><p class="olp">Bots only sit in empty seats and step out as people join.</p>
      <div class="qs">${QCARDS.map(([k, l, t, map]) => `<button data-q="${k}" class="qc ${menu.q === k ? 'on' : ''}" style="background-image:linear-gradient(0deg,#0a1020e8 8%,#0a102000 75%),url(../thumbs/map_${map}.jpg)"><b>${l}</b><span>${t}</span><em></em></button>`).join('')}</div>
      <span class="lbl">Your name</span><input class="input" id="nick" maxlength="18" value="${esc(myName())}" spellcheck="false">
      ${rankLine(d.rp || 0, null, false)}
      <span class="lbl">Highest rated</span><div class="rl"></div>`;
  if (tab === 'practice') body = `<span class="lbl">Mode</span><div class="mcards">${MODES.map(([k, l, t]) => `<button data-set="mode" data-v="${k}" class="mcard ${menu.mode === k ? 'on' : ''}"><b>${l}</b><span>${t}</span></button>`).join('')}</div>
      <span class="lbl">Map</span><div class="maps">${mapsFor(menu.mode).map(mp => `<button data-set="map" data-v="${mp.id}" class="mapc ${mapFor(menu.mode, menu.map) === mp.id ? 'on' : ''}" style="background-image:linear-gradient(0deg,#05060be0,#05060b22 60%),url(../thumbs/map_${mp.id}.jpg)"><b>${mp.name}</b></button>`).join('')}</div>
      ${menu.mode === 'run' ? `<div class="rbst"><b>${fmt(best('rift_overrun'))}</b><span>best score${d.bestWave ? ` · wave ${d.bestWave}` : ''}</span></div><div class="rl"></div>` : `<span class="lbl">Bots</span><div class="seg" data-g="diff">${Object.entries(DIFFS).map(([k, v]) => `<button data-v="${k}" class="${menu.diff === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
      <span class="lbl"${menu.mode === 'royale' ? ' style="display:none"' : ''}>${menu.mode === 'tdm' || menu.mode === 'breach' ? 'Team size' : 'Players'}</span><div class="seg"${menu.mode === 'royale' ? ' style="display:none"' : ''} data-g="size">${(menu.mode === 'tdm' || menu.mode === 'breach' ? [2, 3, 4, 5] : [4, 6, 8]).map(n => `<button data-v="${n}" class="${menu.size === n ? 'on' : ''}">${menu.mode === 'tdm' || menu.mode === 'breach' ? n + 'v' + n : n}</button>`).join('')}</div>`}`;
  if (tab === 'friends') body = `<div class="card2"><span class="lbl">Host a room</span><p style="margin:0 0 10px;color:var(--dim);font-size:13.5px">Friends join with a code. Just you and them, or add bots. Two of you makes it a 1v1.</p><button class="btn go" id="host" style="width:100%">Create room</button>
      <span class="lbl" style="margin-top:14px">Join a room</span><form id="jf" style="display:flex;gap:8px"><input class="input" id="code" maxlength="5" placeholder="CODE" style="flex:1;text-transform:uppercase;letter-spacing:3px;font-weight:700"><button class="btn">Join</button></form></div>`;
  if (tab === 'agents') body = `<div class="agents">${AGENTS.map(a => `<button class="ag ${a.id === d.agent ? 'on' : ''}" data-ag="${a.id}" style="--c:#${a.color.toString(16).padStart(6, '0')}"><b>${a.name}</b><span>${a.role}</span></button>`).join('')}</div>
    <div class="card2"><b style="font:700 20px var(--head)">${agent.name}</b> <span style="color:var(--dim)">${agent.role}</span><p style="margin:6px 0 0;color:#c9cdd9;font-size:14px">${agent.blurb}</p>
      ${['q', 'e'].map(k => `<div class="abil"><kbd>${k.toUpperCase()}</kbd><div><b>${agent[k].name}</b> <span style="color:var(--dim);font-size:12px">${agent[k].cd}s</span><p>${agent[k].desc}</p></div></div>`).join('')}<div class="abil"><kbd>Z</kbd><div><b>${ULTS[agent.id].name}</b> <span style="color:var(--dim);font-size:12px">ultimate, charges as you play</span><p>${ULTS[agent.id].desc}</p></div></div></div>`;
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
      <label class="lbl" style="margin-top:12px;display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="asst" ${settings().assist ? 'checked' : ''}> Aim assist against bots</label>
      <span class="lbl" style="margin-top:12px">Sensitivity <b id="sv">${settings().sens.toFixed(2)}</b></span><input type="range" min="0.2" max="4" step="0.05" value="${settings().sens}" id="sens" style="width:100%">
      <span class="lbl" style="margin-top:12px">Field of view <b id="fv">${settings().fov}</b></span><input type="range" min="70" max="110" step="1" value="${settings().fov}" id="fov" style="width:100%">
      <span class="lbl" style="margin-top:12px">Crosshair colour</span><div style="display:flex;gap:8px">${['#c6ff2e', '#36dcff', '#ff3d7f', '#ffffff', '#ffc531'].map(c => `<button data-xc="${c}" style="width:34px;height:34px;border-radius:50%;background:${c};border:3px solid ${settings().xc === c ? '#fff' : 'transparent'}"></button>`).join('')}</div></div>`;
  const L = levelOf();
  s.innerHTML = `<div class="mtop"><div class="logo2">RIFT<b>PROTOCOL</b></div><nav>${navs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav></div>
    <div class="mpanel">${body}</div>
    <div class="magent"><b>${esc(agent.name)}</b><span>${esc(agent.role)}</span><div>${['q', 'e'].map(k => `<i title="${esc(agent[k].name)}">${abilIcon(agent[k].id)}</i>`).join('')}</div></div>
    <div class="mgo"><div class="mst"><div><b>${fmt(d.kills)}</b>kills</div><div><b>${(d.kills / Math.max(1, d.deaths)).toFixed(2)}</b>K/D</div><div><b>${d.wins}</b>wins</div></div>
      <button class="deploy" id="go">${tab === 'practice' ? `<b>PRACTICE</b><span>${MODES.find(m => m[0] === menu.mode)[1]} · ${MAPS.find(m => m.id === mapFor(menu.mode, menu.map)).name} · bots</span>` : `<b>PLAY ONLINE</b><span>${QCARDS.find(x => x[0] === menu.q)[1]}</span>`}</button></div>`;
  ui.appendChild(s);
  s.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { snd.ui(); showMenu(b.dataset.tab); });
  s.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { snd.ui(); const g = b.dataset.set, v = b.dataset.v; if (g === 'mode') { menu.mode = v; localStorage.setItem('rift_mode', v); menu.size = v === 'tdm' ? 5 : 8; } else { menu.map = v; warm(v); } showMenu(tab); });
  s.querySelectorAll('.seg[data-g] button').forEach(b => b.onclick = () => {
    snd.ui(); const g = b.parentElement.dataset.g, v = b.dataset.v;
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
  if (tab === 'practice' && menu.mode === 'run') scoreTable(s.querySelector('.rl'), 'rift_overrun', 0, 4);
  s.querySelector('#go')?.addEventListener('click', tab === 'practice' ? quickPlay : playOnline);
  if (tab === 'play') {
    scoreTable(s.querySelector('.rl'), 'rift_rank', 0, 5); s.querySelector('#nick').onchange = e => { const v = e.target.value.trim(); if (v && v !== myName()) Account.rename(v); e.target.value = myName(); };
s.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { snd.ui(); menu.q = b.dataset.q; localStorage.setItem('rift_q', menu.q); showMenu(tab); });
    const poll = async () => { if (!s.isConnected) return; await Promise.all(QCARDS.map(async ([k]) => { const n = await playersOnline(k), e = s.querySelector(`[data-q="${k}"] em`); if (e) { e.textContent = n ? `${n} playing` : ''; e.classList.toggle('live', n > 0); } })); setTimeout(poll, 10000); }; poll();
  }
  s.querySelectorAll('[data-ag]').forEach(b => b.onclick = () => { Account.update(d2 => { d2.shooter.agent = b.dataset.ag; }); setMenuAgent(); showMenu('agents'); });
  s.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const w = menu.lw || d.primary || 'rifle'; Account.update(d2 => { if (b.dataset.eq) d2.shooter.equipped[w] = b.dataset.eq; else delete d2.shooter.equipped[w]; }); if (b.dataset.eq) setMenuGun(skinById(b.dataset.eq)); else setMenuAgent(); showMenu('loadout'); });
  s.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openCrate(CRATES.find(c => c.id === b.dataset.open)));
  s.querySelector('#asst')?.addEventListener('change', e => Account.update(d2 => { d2.shooter.assist = e.target.checked; }));
  s.querySelector('#sens')?.addEventListener('input', e => { Account.update(d2 => { d2.shooter.sens = +e.target.value; }); s.querySelector('#sv').textContent = (+e.target.value).toFixed(2); });
  s.querySelector('#fov')?.addEventListener('input', e => { Account.update(d2 => { d2.shooter.fov = +e.target.value; }); s.querySelector('#fv').textContent = e.target.value; });
  s.querySelectorAll('[data-xc]').forEach(b => b.onclick = () => { Account.update(d2 => { d2.shooter.xc = b.dataset.xc; }); showMenu('settings'); });
  bindInputPicker(s, () => showMenu(tab));
  s.querySelector('#host')?.addEventListener('click', hostRoom);
  s.querySelector('#jf')?.addEventListener('submit', e => { e.preventDefault(); joinRoom(s.querySelector('#code').value); });
}

// remote players' reloads: start the animation when their flag goes up, stop it when it drops
function netReload(a, on) { const w = a.weapon(); if (on && a.reloadT <= 0 && !w.melee) a.reloadT = w.reload; else if (!on) a.reloadT = 0; }
function myRosterEntry(id, team) { const d = sd(); return { id, name: myName(), rp: d.rp || 0, team, agent: d.agent, primary: d.primary || 'rifle', secondary: d.secondary || 'pistol', melee: d.melee || 'knife', skins: d.equipped }; }
function wstat(w) { return w.pellets ? `${w.pellets} pellets x ${w.dmg}, ${w.mag} shells` : `${w.dmg} dmg, ${w.burst ? w.burst + '-round burst' : w.auto ? w.rpm + ' rpm' : 'semi-auto'}, ${w.mag} rounds`; }
function quickPlay() {
  const cfg = { mode: menu.mode, map: mapFor(menu.mode, menu.map), diff: menu.diff };
  const me = myRosterEntry('me', 'a');
  if (menu.mode === 'run') return startMatch(cfg, [me, ...makeBots(Q.level === 'low' ? 7 : 9, () => 'b')], 'me', true);
  const tm = menu.mode === 'tdm' || menu.mode === 'breach'; if (menu.mode === 'royale') { me.team = 'me'; return startMatch(cfg, [me, ...makeBots(15, i => 'f' + i)], 'me', true); }
  const n = tm ? menu.size * 2 - 1 : menu.size - 1;
  const bots = makeBots(n, i => tm ? (i < menu.size - 1 ? 'a' : 'b') : 'f' + i);
  if (!tm) me.team = 'me';
  startMatch(cfg, [me, ...bots], 'me', true);
}

// little side-on pictures of the guns for the buy menu and pickups, drawn once
let picsDone = false; function gunPics() {
  if (picsDone || !R3.ready) return; picsDone = true; const W = 220, H = 88, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 0.4, -0.4, 0.1, 10), px = new Uint8Array(W * H * 4), out = {}; sc.environment = skyEnv(renderer); sc.add(new THREE.HemisphereLight(0xffffff, 0x99aabb, 2.2)); const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  for (const id of Object.keys(WEAPONS)) { const g = R3.makeWorldGun(id, null); sc.add(g); g.updateMatrixWorld(true); box.setFromObject(g).getCenter(c); box.getSize(s); const k = Math.max(s.z / 2, s.y / 2 * W / H) * 1.06; cam.left = -k; cam.right = k; cam.top = k * H / W; cam.bottom = -cam.top; cam.updateProjectionMatrix(); cam.position.set(c.x + 4, c.y, c.z); cam.lookAt(c); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const a = (y * W + i) * 4, b = ((H - 1 - y) * W + i) * 4, al = px[a + 3]; for (let q = 0; q < 3; q++) im.data[b + q] = Math.min(255, Math.pow(px[a + q] / 255, 1 / 2.2) * 255 * 1.15 + 18); im.data[b + 3] = al; } x.putImageData(im, 0, 0); out[id] = cv.toDataURL(); sc.remove(g); }
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); rt.dispose(); setPics(out);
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
  room.on('msg', msg => {
    switch (msg.t) {
      case 'hello': if (room.isHost) { G.lobby.players.set(msg.from, { id: msg.from, name: msg.name, agent: msg.agent, primary: msg.primary, secondary: msg.secondary, melee: msg.melee, skins: msg.skins }); pushLobby(); showLobby(); chat.system(`${msg.name} joined`); room.send({ t: 'sys', text: `${msg.name} joined` }); } break;
      case 'lobbyState': if (!room.isHost) { G.lobby = { players: new Map(msg.players.map(p => [p.id, p])), cfg: msg.cfg }; if (!G.match) showLobby(); } break;
      case 'lobby': if (!room.isHost) { endMatchCleanup(); showLobby(); } break;
      case 'start': startMatch(msg.cfg, msg.roster, room.id, room.isHost); break;
      case 'bye': if (room.isHost) { G.lobby?.players.delete(msg.from); pushLobby(); if (!G.match) showLobby(); } G.match?.removeActor(msg.from); break;
      default: gameMsg(msg);
    }
  });
  room.on('leave', id => {
    const who = G.lobby?.players.get(id)?.name || G.match?.actors.find(a => a.id === id)?.name;
    if (who) { chat.system(`${who} left`); if (room.isHost) room.send({ t: 'sys', text: `${who} left` }); } G.lobby?.players.delete(id); if (G.match) G.match.removeActor(id); else if (room.isHost) { pushLobby(); showLobby(); } });
  room.on('hostleft', () => { toast('Host left'); G.room = null; endMatchCleanup(); document.exitPointerLock?.(); showMenu(); });
}
// everything that happens inside a match, the same for friend rooms and public servers
// in Royale the gun someone holds is sent with their position (slots mean nothing to other players)
function netInv(a, wp, ab) { if (!a.inv || !wp) return; a.aboard = !!ab; const w = wp.slice(0, -1), r = +wp.slice(-1); if (a.inv.net !== w || a.inv.netR !== r) { a.inv.net = w; a.inv.netR = r; a.inv.apply(); a.refreshGun(); } }
function gameMsg(msg) {
    const m = G.match;
    switch (msg.t) {
      case 'sys': chat.system(msg.text); break;
      case 'st': if (m) { const a = m.actors.find(x => x.id === msg.id); if (a && !a.local) { m.snap(a, msg, msg.T || performance.now()); a.hp = msg.hp; if (msg.dm != null) a.damage = msg.dm; netInv(a, msg.wp, msg.ab); if (a.slot !== msg.slot) { a.slot = msg.slot; a.refreshGun(); } netReload(a, msg.rl); if (!msg.dead && a.dead) { a.dead = false; a.mover.p = [...msg.p]; } } } break;
      case 'bots': if (m && !m.isAuthority) {
        if (msg.dm) for (const [id, d] of msg.dm) { const a = m.actors.find(x => x.id === id); if (a) a.damage = d; }
        for (const r of msg.l) { const a = m.actors.find(x => x.id === r[0]); if (!a) continue; m.snap(a, { p: [r[1], r[2], r[3]], yaw: r[4], pitch: r[5], crouch: !!(r[6] & 1), slide: !!(r[6] & 2), air: !!(r[6] & 4) }, msg.T || performance.now()); a.hp = r[7]; a.net.fly = r[6] & 16 ? 2 : r[6] & 32 ? 1 : 0; netInv(a, r[10], r[9] & 2); if (a.slot !== r[8]) { a.slot = r[8]; a.refreshGun(); } netReload(a, r[6] & 8); if (!(r[9] & 1) && a.dead) { a.dead = false; a.mover.p = [r[1], r[2], r[3]]; } }
        m.time = msg.time; m.score = msg.score; if (msg.ck) m.rules?.setClk?.(msg.ck);
      } break;
      case 'shot': if (m) { const a = m.actors.find(x => x.id === msg.from); if (a && !a.local) m.shotFx(a, msg.b, { n: msg.n, hitActor: msg.hitActor }); } break;
      case 'hit': if (m) { const to = m.actors.find(x => x.id === msg.to), fr = m.actors.find(x => x.id === msg.from); if (to && m.owns(to)) m.damage(to, msg.dmg, fr, msg.head, msg.w); } break;
      case 'kill': if (m) m.kill(msg.victim, msg.killer, msg.head, msg.w); break;
      case 'abil': if (m) m.remoteAbility(msg); break;
      case 'br': case 'ry': m?.rules?.msg?.(msg); break; case 'wall': m?.walls?.msg(msg); break;
      case 'melee': if (m) { const a = m.actors.find(x => x.id === msg.from); if (a && !a.local) { const w = WEAPONS[msg.w]; if (w) { a.swingT = a.swingDur = 60 / w.rpm; a.swingW = w.id; snd.swing(w.id, 0.5); } } } break;
      case 'chat': chat.push(msg); break;
      case 'end': if (m && !m.over) { m.score = msg.score; m.end(); } break;
    }
}
async function hostRoom() {
  G.room?.close();
  const room = G.room = new Room('rift');
  setupRoomHandlers(room);
  try { await room.host(10); } catch { toast('Could not create room'); G.room = null; return; }
  G.lobby = { players: new Map(), cfg: { mode: 'tdm', map: menu.map, diff: menu.diff, fill: 0 } };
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
  room.send({ t: 'hello', name: myName(), agent: d.agent, primary: d.primary || 'rifle', secondary: d.secondary || 'pistol', melee: d.melee || 'knife', skins: d.equipped });
  G.lobby = { players: new Map(), cfg: {} };
  showLobby();
}
function pushLobby() {
  if (!G.room?.isHost) return;
  const d = sd();
  const players = [{ id: G.room.id, name: myName(), agent: d.agent, primary: d.primary || 'rifle', skins: d.equipped, host: true }, ...G.lobby.players.values()];
  G.room.send({ t: 'lobbyState', players, cfg: G.lobby.cfg });
}
function showLobby() {
  ui.querySelector('.screen')?.remove(); ui.querySelector('.lobby')?.remove();
  shell.hide(false); resize(); Music.play('rift', 0.15);
  const host = G.room?.isHost, cfg = G.lobby.cfg;
  const players = host ? [{ name: myName() + ' (you)', agent: sd().agent }, ...G.lobby.players.values()] : [...G.lobby.players.values()];
  const l = document.createElement('div'); l.className = 'lobby';
  l.innerHTML = `<div class="pbox"><h2>LOBBY</h2>
    <div class="code">${esc(G.room?.code || '')}</div><p style="margin:0;color:var(--dim)">${host ? 'Share this code with friends. Turn bots on below if you want them.' : 'Waiting for the host to start…'}</p>
    <div class="card2">${players.map(p => `<div style="display:flex;justify-content:space-between;padding:4px 0"><b>${esc(p.name)}</b><span style="color:var(--dim)">${esc(AGENTS.find(a => a.id === p.agent)?.name || '')}</span></div>`).join('') || '<span style="color:var(--dim)">Connecting…</span>'}</div>
    ${host ? `<span class="lbl">Mode</span><div class="seg" data-g="mode">${[['royale', 'Royale'], ['breach', 'Breach'], ['tdm', 'Deathmatch'], ['gun', 'Gun Game'], ['ffa', 'Free for all']].map(([k, t]) => `<button data-v="${k}" class="${cfg.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <span class="lbl">Map</span><div class="seg" data-g="map">${mapsFor(cfg.mode).map(mp => `<button data-v="${mp.id}" class="${mapFor(cfg.mode, cfg.map) === mp.id ? 'on' : ''}">${mp.name}</button>`).join('')}</div>
    <span class="lbl">Bots</span><div class="seg" data-g="diff">${Object.entries(DIFFS).map(([k, v]) => `<button data-v="${k}" class="${cfg.diff === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
    <span class="lbl">${cfg.mode === 'tdm' || cfg.mode === 'breach' ? 'Team size (filled with bots)' : 'Total players (filled with bots)'}</span><div class="seg" data-g="fill">${(cfg.mode === 'tdm' || cfg.mode === 'breach' ? [0, 2, 3, 4, 5] : cfg.mode === 'royale' ? [0, 8, 12, 16] : [0, 4, 6, 8]).map(n => `<button data-v="${n}" class="${cfg.fill === n ? 'on' : ''}">${n === 0 ? 'No bots' : n}</button>`).join('')}</div>
    <button class="btn go" id="start">START MATCH</button>` : ''}
    <button class="btn ghost" id="leave">Leave room</button></div>`;
  ui.appendChild(l);
  chat.attach(l.querySelector('.pbox'), { lobby: true }); l.querySelector('.pbox').insertBefore(chat.el, l.querySelector('#start') || l.querySelector('#leave'));
  l.querySelectorAll('.seg[data-g] button').forEach(b => b.onclick = () => { const g = b.parentElement.dataset.g; cfg[g] = ['fill'].includes(g) ? +b.dataset.v : b.dataset.v; if (g === 'mode') cfg.fill = 0; pushLobby(); showLobby(); });
  l.querySelector('#leave').onclick = () => { G.room?.send({ t: 'bye' }); G.room?.close(); G.room = null; l.remove(); showMenu('friends'); };
  l.querySelector('#start')?.addEventListener('click', () => {
    const humans = [myRosterEntry(G.room.id, 'a'), ...[...G.lobby.players.values()].map(p => ({ id: p.id, name: p.name, agent: p.agent, primary: p.primary, secondary: p.secondary, melee: p.melee, skins: p.skins || {} }))];
    humans.forEach((h, i) => { h.team = cfg.mode === 'tdm' || cfg.mode === 'breach' ? (i % 2 ? 'b' : 'a') : 'p' + i; });
    let bots = [];
    cfg.map = mapFor(cfg.mode, cfg.map); if (cfg.mode === 'tdm' || cfg.mode === 'breach') {
      const na = humans.filter(h => h.team === 'a').length, nb = humans.filter(h => h.team === 'b').length;
      const fa = Math.max(0, cfg.fill - na), fb = Math.max(0, cfg.fill - nb);
      bots = makeBots(fa + fb, i => i < fa ? 'a' : 'b');
    } else bots = makeBots(Math.max(0, cfg.fill - humans.length), i => 'f' + i);
    const roster = [...humans, ...bots];
    const c2 = { seed: (Math.random() * 1e9) | 0, mode: cfg.mode, map: cfg.map, diff: cfg.diff, limit: matchLimit(cfg.mode, roster.length) };
    G.room.send({ t: 'start', cfg: c2, roster });
    startMatch(c2, roster, G.room.id, true);
  });
}

// ---------------- boot
CH.useGrips(R3.HANDS, R3.reloadPose, t => WEAPONS[t]?.slot === 2 ? 2 : 0);
Promise.all([Account.ready, R3.loadAssets(), Account.ready.then(() => CH.loadChars([sd().agent || 'volt']).catch(e => console.warn('characters failed to load', e)))]).then(() => {
  const d = sd();
  if (!d.primary) Account.update(x => { x.shooter.primary = 'rifle'; });
  setMenuAgent();
  showMenu('play');
  setTimeout(() => { if (CH.ready) CH.loadChars(AGENTS.map(a => a.id)); }, 400);
});
requestAnimationFrame(frame);
// drag the agent round in the menu
stage.addEventListener('pointerdown', e => { if (G.match || e.target !== canvas) return; let x = e.clientX; const mv = ev => { menu.yaw += (ev.clientX - x) * 0.008; x = ev.clientX; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
addEventListener('pointerdown', () => { bakeSounds(); if (!G.match) Music.play('rift', 0.15); }, { once: true });
window.__rift = { PID, playOnline, leaveMatch, G, keys, mouse, quickPlay, menu, openCrate, showMenu, hostRoom, joinRoom, renderer, R3, post, camera };
