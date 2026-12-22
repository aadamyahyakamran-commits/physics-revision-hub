// SKYFRONT: arcade jet combat in ONE shared world. Everyone who opens the game, anywhere, joins the
// same sky (one well-known PeerJS room); bots fill the empty seats. Two teams, rounds to 40 kills. Mouse aim or direct keyboard control,
// inverted pitch by default (pull back / S = nose up).
import * as THREE from 'three';
import { mountHeader, esc, toast, coinToast, fmt } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality, dropQuality, fpsWatch } from '../../core/quality.js';
import { guardZoom, isTrackpad } from '../../core/input.js';
import { AIRCRAFT, ORDER, TEAM, MSL, WORLD_SEATS, WORLD_HUMANS, ROUND_KILLS } from './data.js';
import { Flight, steerTo } from './flight.js';
import { buildWorld } from './world.js';
import { loadJets, makePlane, animatePlane, Particles } from './planes.js';
import { Guns, solveLead } from './guns.js';
import { Missiles } from './missiles.js';
import { Pilot } from './ai.js';
import { Crash } from './crash.js';
import { Hud } from './hud.js';
import { Pickups, KINDS } from './pickups.js';
import { audio } from './audio.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Aerodynamics', home: '../index.html' });
document.title = 'Aerodynamics · Physics Revision Hub';

// ---------------------------------------------------------------- renderer
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);
let Q = getQuality();
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: Q.antialias, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }); }
catch (e) {
  // no WebGL (turned off by policy, old GPU driver): say so instead of sitting on "Loading…" forever
  document.getElementById('ld')?.remove();
  stage.innerHTML = `<div class="nogl"><h2>3D graphics are switched off in this browser</h2><p>This model needs WebGL. Turn on "Use graphics acceleration when available" in Chrome's settings (System), restart Chrome, then reload. On a managed Chromebook, the device check at <a href="../check.html">check.html</a> shows what's blocked.</p></div>`;
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio * Q.pixelRatio, Q.maxPR));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.42;
renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 300000);
const hudC = document.createElement('canvas'); hudC.className = 'hudc'; stage.appendChild(hudC);
const hud = new Hud(hudC);
const vign = document.createElement('div'); vign.className = 'vign'; stage.appendChild(vign);
const speedEl = document.createElement('div'); speedEl.className = 'speedl'; stage.appendChild(speedEl);
const ui = document.createElement('div'); ui.className = 'ui'; stage.appendChild(ui);
ui.innerHTML = `<div class="loading">Fuelling up…</div>`;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); hud.resize(w, h);
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- settings
const SET = {
  invert: localStorage.getItem('sky2_inv') !== '0',        // pull back to climb, like a real stick
  invMouse: localStorage.getItem('sky2_invm') === '1',
  mouseAim: localStorage.getItem('sky2_maim') !== '0',
  assist: localStorage.getItem('sky2_assist') !== '0',
  sens: +(localStorage.getItem('sky2_sens') || 1),
};
const saveSet = () => { localStorage.setItem('sky2_inv', SET.invert ? '1' : '0'); localStorage.setItem('sky2_invm', SET.invMouse ? '1' : '0'); localStorage.setItem('sky2_maim', SET.mouseAim ? '1' : '0'); localStorage.setItem('sky2_assist', SET.assist ? '1' : '0'); localStorage.setItem('sky2_sens', SET.sens); };

// ---------------------------------------------------------------- state
let world, fx, guns, missiles, crash, pickups;
const S = {
  mode: 'loading', game: null, planes: [], me: null, preview: null, t: 0,
  pick: AIRCRAFT[localStorage.getItem('sky_pick')] ? localStorage.getItem('sky_pick') : 'f16',
  view: 0, zoom: false, hitT: 0, killT: 0, dmgT: 0, shake: 0,
  lockTarget: null, lockT: 0, gunTarget: null, lead: new THREE.Vector3(), leadOk: false,
  aimYaw: 0, aimPitch: 0, manualT: -9, camQ: new THREE.Quaternion(), deadT: 0, feed: [],
  overdrive: 0, nemesis: null, lonelyT: 0, lonely: {}, boardT: 0, dodges: 0, popT: 0, speedK: 0,
  room: null, online: false, host: true, myId: 'me-' + Math.random().toString(36).slice(2, 7), netT: 0,
};
const aimDir = new THREE.Vector3(0, 0, -1);
const BOT_NAMES = ['Viper', 'Ghost', 'Talon', 'Raven', 'Saber', 'Havoc', 'Nomad', 'Falcon', 'Wraith', 'Comet', 'Blaze', 'Kestrel', 'Rogue', 'Specter', 'Bandit', 'Orca', 'Jester', 'Iceman', 'Hornet', 'Cobra'];

// ---------------------------------------------------------------- planes
function createPlane({ id, name, acId, team, kind, skill = 0.5 }) {
  const ac = AIRCRAFT[acId];
  const vis = makePlane(acId, team, { local: kind === 'me' });
  scene.add(vis.root);
  const pl = { id, name, acId, ac, team, kind, vis, fl: new Flight(ac), hp: ac.hp, dead: false, deadT: 0,
    msl: ac.msl.n, mslReload: 0, flares: ac.flares, flareRe: 0, ctrl: { pitch: 0, roll: 0, yaw: 0 }, firing: false, kills: 0, deaths: 0, smokeT: 0, tipT: 0, lastHit: null };
  if (kind === 'bot' || kind === 'drone') pl.pilot = new Pilot(pl, skill);
  guns.attach(pl);
  S.planes.push(pl);
  return pl;
}
function removePlane(pl) { scene.remove(pl.vis.root); const i = S.planes.indexOf(pl); if (i >= 0) S.planes.splice(i, 1); if (S.lockTarget === pl) S.lockTarget = null; }
function spawn(pl, pos, heading, speed = null) {
  pl.fl.reset(pos, heading, speed); pl.hp = pl.ac.hp; pl.dead = false; pl.deadT = 0; pl.msl = pl.ac.msl.n; pl.mslReload = 0; pl.flares = pl.ac.flares;
  pl.heat = 0; pl.overheat = 0; pl.vis.root.visible = true; pl.vis.missiles.forEach(m => m.visible = true); crash.restore(pl.vis); pl.impactV = null; pl.lastHit = null;
  pl.vis.root.position.copy(pl.fl.pos); pl.vis.root.quaternion.copy(pl.fl.q);
  if (pl === S.me) { setAimFromNose(); S.camQ.copy(pl.fl.q); }
}

// ---------------------------------------------------------------- damage + kills
function damage(by, pl, dmg, point, kind = 'gun') {
  if (pl.dead) return;
  if (by && by === S.me && S.overdrive > 0 && kind === 'gun') dmg *= 2;
  // bots hit real players a bit softer, so a crowd of them doesn't melt you
  if (by?.kind === 'bot' && (pl.kind === 'me' || (pl.kind === 'remote' && !/\(bot\)$/.test(pl.name)))) dmg *= 0.55;
  // online: only the owner of a jet decides its damage; everyone else forwards the hit
  if (S.online && pl.kind === 'remote') { if (by === S.me || (S.host && by?.kind === 'bot')) S.room.send({ t: 'hit', to: pl.id, by: by?.id, dmg, k: kind }); if (by === S.me) onHitMarker(false); return; }
  if (S.online && !S.host && pl.kind === 'bot') return;
  pl.hp -= dmg; pl.lastHit = by; pl.hitAt = S.t;
  if (pl === S.me) { S.dmgT = Math.min(1, S.dmgT + dmg / 40); S.shake = Math.max(S.shake, Math.min(1, dmg / 30)); audio.hurt(); }
  if (by === S.me) onHitMarker(pl.hp <= 0);
  if (pl.hp <= 0) kill(pl, by, kind);
}
function onHitMarker(kill) { S.hitT = kill ? 0.5 : 0.18; if (kill) S.killT = 0.5; audio.hit(); }
function kill(pl, by, kind) {
  const msg = { t: 'kill', v: pl.id, k: by?.id || null, kind };
  if (S.online) S.room.send(msg);
  onKill(msg);
}
function onKill({ v, k, kind }) {
  const pl = S.planes.find(p => p.id === v), by = S.planes.find(p => p.id === k);
  if (!pl || pl.dead) return;
  pl.dead = true; pl.deadT = 0; pl.deaths++;
  const fl = pl.fl, big = pl.ac.radius > 9 ? 1.3 : 1;
  if (fl.pos.y > Math.max(0, world.height(fl.pos.x, fl.pos.z)) + 25) {
    fx.explosion(fl.pos, 1.5 * big, fl.vel.clone().multiplyScalar(0.3));
    crash.breakup(pl.vis, fl, big); crash.addShake(fl.pos, 0.7);
    audio.boom(camera.position.distanceTo(fl.pos), 1.6);
  }
  if (by) by.kills++;
  // bounty: anyone on a 3+ kill streak is marked, and shooting them down pays extra
  const wasBounty = pl.streak >= 3; pl.streak = 0;
  if (by && by !== pl) { by.streak = (by.streak || 0) + 1; if (by.streak === 3) feed(`<b style="color:${TEAM[by.team].color}">${esc(by.name)}</b> is on a streak · <b style="color:#ff4fd8">BOUNTY</b>`); }
  feed(by ? `<b style="color:${TEAM[by.team].color}">${esc(by.name)}</b> <span class="wk">${kind === 'msl' ? '🚀' : kind === 'crash' ? '💥' : '✹'}</span> <b style="color:${TEAM[pl.team].color}">${esc(pl.name)}</b>` : `<b style="color:${TEAM[pl.team].color}">${esc(pl.name)}</b> crashed`);
  const G = S.game;
  if (by === S.me && pl !== S.me) {
    G.kills++; G.streak++; G.score += 100;
    let c = 15;
    const revenge = S.nemesis && pl === S.nemesis;
    if (revenge) { c += 25; G.score += 50; S.nemesis = null; }
    if (wasBounty) { c += 40; G.score += 100; }
    if (G.streak === 5) c += 50;
    G.coins += c; Account.addCoins(c); coinToast(c, revenge ? 'revenge' : 'kill');
    const names = ['SPLASH ONE', 'DOUBLE KILL', 'TRIPLE KILL', 'MULTI KILL', 'ACE', 'UNSTOPPABLE'];
    let sub = kind === 'msl' ? 'Missile kill' : kind === 'crash' ? 'Forced them into the ground' : '';
    // streak rewards: 3 in a row = free rearm + repair, 5 = ace bonus
    if (G.streak === 3) { S.me.hp = S.me.ac.hp; S.me.msl = S.me.ac.msl.n; S.me.flares = S.me.ac.flares; S.me.vis.missiles.forEach(m => m.visible = true); sub = 'Streak reward: repaired + rearmed'; }
    if (G.streak === 5) sub = 'Ace! +50 bonus coins';
    if (wasBounty) sub = 'Bounty claimed · +40 coins';
    banner(wasBounty ? 'BOUNTY CLAIMED' : revenge ? 'REVENGE' : names[Math.min(names.length - 1, G.streak - 1)], wasBounty ? '#ff4fd8' : revenge ? '#ff7a3a' : '#ffd23a', sub);
    popup(`+${100 + (revenge ? 50 : 0) + (wasBounty ? 100 : 0)}`, wasBounty ? '#ff4fd8' : revenge ? '#ff7a3a' : '#ffd23a');
  }
  // the host keeps the official score (and sends it round); everyone else counts their own kills until it arrives
  if (G && by && by.team !== pl.team && (S.host || by === S.me)) G.teamScore[by.team]++;
  if (pl === S.me) { S.deadT = 0; G.deaths++; G.streak = 0; S.mode = 'dead'; S.killer = by && by !== pl ? by : null; if (S.killer) S.nemesis = S.killer; S.overdrive = 0; }
}

// ---------------------------------------------------------------- the world
// There's one mode: everyone who opens Skyfront joins the same world. Real players are put on the
// team with fewer humans; bots fill the seats nobody's using and step aside as people join.
function clearPlanes() { for (const p of [...S.planes]) removePlane(p); missiles.clear(); S.me = null; S.lockTarget = null; }
async function joinWorld() {
  if (S.mode === 'joining') return;
  clearPlanes(); S.preview = null;
  S.mode = 'joining';
  ui.innerHTML = `<div class="loading">Joining the world…</div>`;
  S.game = { kills: 0, deaths: 0, streak: 0, bestStreak: 0, score: 0, coins: 0, teamScore: { a: 0, b: 0 }, t: 0 };
  localStorage.setItem('sky_pick', S.pick);
  audio.start();
  await connect();
  if (S.mode !== 'joining') return;            // left while connecting
  if (!S.host) await new Promise(r => setTimeout(r, 1200));   // hear who's already flying first
  const humans = { a: 0, b: 0 }, all = { a: 0, b: 0 };
  for (const p of S.planes) { all[p.team]++; if (p.kind === 'remote' && !/\(bot\)$/.test(p.name)) humans[p.team]++; }
  const team = humans.a !== humans.b ? (humans.a < humans.b ? 'a' : 'b') : all.a !== all.b ? (all.a < all.b ? 'a' : 'b') : (Math.random() < 0.5 ? 'a' : 'b');
  S.me = createPlane({ id: S.myId, name: Account.user?.name || 'Pilot', acId: S.pick, team, kind: 'me' });
  respawnTeam(S.me);
  S.mode = 'fly'; S.view = 0; S.deadT = 0;
  Account.update(d => { d.skyfront.sorties++; d.skyfront.plane = S.pick; });
  flyHud();
  banner(`YOU'RE ON ${TEAM[team].name.toUpperCase()}`, TEAM[team].color, S.online ? (S.host ? 'You opened the world · bots are flying with you' : 'Joined the world') : 'Offline · flying with bots');
  if (S.host) fillBots();
  lockMouse();
}
function endRun() {
  const G = S.game; if (!G || G.ended) return; G.ended = true;
  Account.update(d => { const s = d.skyfront; s.kills += G.kills; s.deaths += G.deaths; s.bestStreak = Math.max(s.bestStreak || 0, G.bestStreak || 0); });
}
function onRound({ w }) {
  const G = S.game; if (!G) return;
  G.teamScore = { a: 0, b: 0 };
  S.boardT = 7; S.boardW = w; drawBoard();
  banner(`${TEAM[w].name.toUpperCase()} WINS THE ROUND`, TEAM[w].color, 'Scores reset · keep flying');
  for (const p of S.planes) { p.kills = 0; p.deaths = 0; p.streak = 0; }
  if (S.me && S.me.team === w) { Account.update(d => { d.skyfront.wins++; }); Account.addCoins(50); coinToast(50, 'round win'); G.coins += 50; }
}

// ---------------------------------------------------------------- online
const QS = new URLSearchParams(location.search);
const WORLD_CODE = (QS.get('world') || 'SKY2').toUpperCase();
async function connect() {
  const room = new Room('skyfront2');
  let full = false;
  try { await room.join(WORLD_CODE, { name: Account.user?.name || 'Pilot' }); S.host = false; }
  catch (e) {
    full = /full/i.test(e?.message || '');
    try { if (full) throw e; await room.host(WORLD_HUMANS, WORLD_CODE); S.host = true; }
    catch { S.online = false; S.host = true; toast(full ? 'The world is full right now, flying with bots offline' : 'Couldn\'t reach the world, flying with bots offline'); return; }
  }
  if (S.mode !== 'joining' && S.mode !== 'fly') { room.close(); return; }
  S.room = room; S.online = true; S.myId = S.host ? room.id : room.myId; if (S.me) S.me.id = S.myId;
  // pick the smaller team
  room.on('msg', onMsg);
  room.on('leave', id => { const p = S.planes.find(q => q.id === id); if (p) removePlane(p); });
  room.on('hostleft', () => {
    // whoever opened the world left: someone else takes over (first to grab it), bots come back with them
    S.online = false; S.room = null; for (const p of [...S.planes]) if (p.kind === 'remote') removePlane(p);
    setTimeout(async () => { if (S.mode === 'menu' || !S.game) return; await connect(); if (S.host) { fillBots(); toast('You\'re now hosting the world'); } }, 400 + Math.random() * 1500);
  });
}
function fillBots() {
  if (!S.host) return;
  const humans = S.planes.filter(p => p.kind === 'me' || (p.kind === 'remote' && !/\(bot\)$/.test(p.name))).length;
  const bots = S.planes.filter(p => p.kind === 'bot');
  const want = Math.max(0, WORLD_SEATS - humans);
  while (bots.length < want) {
    const c = { a: 0, b: 0 }; for (const p of S.planes) c[p.team]++;
    const team = c.a <= c.b ? 'a' : 'b';
    const pl = createPlane({ id: 'bot-' + S.myId.slice(-4) + '-' + Math.random().toString(36).slice(2, 6), name: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + ' (bot)', acId: ORDER[Math.floor(Math.random() * 4)], team, kind: 'bot', skill: 0.35 + Math.random() * 0.35 });
    respawnTeam(pl); bots.push(pl);
  }
  while (bots.length > want) {
    // step a bot aside from whichever team is bigger, so the sides stay even
    const c = { a: 0, b: 0 }; for (const p of S.planes) c[p.team]++;
    const big = c.a > c.b ? 'a' : 'b';
    const i = Math.max(0, bots.findIndex(b => b.team === big));
    removePlane(bots.splice(i, 1)[0]);
  }
}
function respawnTeam(pl) {
  const side = pl.team === 'a' ? 1 : -1;
  // close enough to the middle that you're in the fight within ~20 s, not two minutes
  spawn(pl, new THREE.Vector3((Math.random() - 0.5) * 3000, 1900 + Math.random() * 700, side * 7000), side > 0 ? 0 : Math.PI);
}
const pack = pl => ({ id: pl.id, n: pl.name, a: pl.acId, tm: pl.team, p: pl.fl.pos.toArray().map(v => +v.toFixed(1)), q: pl.fl.q.toArray().map(v => +v.toFixed(4)), v: pl.fl.vel.toArray().map(v => +v.toFixed(1)), b: pl.fl.boost ? 1 : 0, hp: Math.round(pl.hp), f: pl.firing ? 1 : 0, d: pl.dead ? 1 : 0, k: pl.kills, ms: pl.msl });
function applyState(s) {
  if (s.id === S.myId) return;
  let pl = S.planes.find(p => p.id === s.id);
  if (pl && pl.acId !== s.a) { removePlane(pl); pl = null; }
  if (!pl) pl = createPlane({ id: s.id, name: s.n, acId: s.a, team: s.tm, kind: 'remote' });
  pl.team = s.tm; pl.name = s.n; pl.kills = s.k; pl.hp = s.hp; pl.firing = !!s.f; pl.fl.boost = !!s.b;
  pl.net = { p: new THREE.Vector3().fromArray(s.p), q: new THREE.Quaternion().fromArray(s.q), v: new THREE.Vector3().fromArray(s.v), at: performance.now() };
  if (!pl.seen) { pl.fl.pos.copy(pl.net.p); pl.fl.q.copy(pl.net.q); }
  if (!s.d && pl.dead) { pl.dead = false; pl.fl.pos.copy(pl.net.p); pl.vis.root.visible = true; pl.vis.missiles.forEach(m => m.visible = true); crash.restore(pl.vis); }
  for (let i = 0; i < pl.vis.missiles.length; i++) if (!pl.dead) pl.vis.missiles[i].visible = i < s.ms;
  pl.seen = performance.now();
}
function onMsg(m) {
  switch (m.t) {
    case 'st': applyState(m.s); break;
    case 'bots': if (!S.host) { for (const s of m.l) applyState(s); const ids = new Set(m.l.map(b => b.id)); for (const p of [...S.planes]) if (p.kind === 'remote' && /\(bot\)$/.test(p.name) && !ids.has(p.id)) removePlane(p); } break;
    case 'hit': { const pl = S.planes.find(p => p.id === m.to); if (pl && (pl.kind === 'me' || (pl.kind === 'bot' && S.host))) damage(S.planes.find(p => p.id === m.by) || null, pl, m.dmg, null, m.k); break; }
    case 'kill': onKill(m); break;
    case 'msl': { const pl = S.planes.find(p => p.id === m.id), tg = S.planes.find(p => p.id === m.to); if (pl) missiles.fire(pl, tg, false); break; }
    case 'flare': { const pl = S.planes.find(p => p.id === m.id); if (pl) missiles.flare(pl); break; }
    case 'score': if (!S.host && S.game) S.game.teamScore = m.s; break;
    case 'round': onRound(m); break;
    case 'pick': pickups?.take(m.i); break;
  }
}

// ---------------------------------------------------------------- input
const keys = {};
const mouse = { l: false, r: false, locked: false };
addEventListener('keydown', e => {
  if (e.target.closest?.('input, select, textarea')) return;
  keys[e.code] = true;
  if (S.mode === 'fly' || S.mode === 'dead') {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyC') S.view = (S.view + 1) % 3;
    if (e.code === 'KeyF') dropFlares(S.me);
    if (e.code === 'KeyR') fireMissile(S.me);
    if (e.code === 'KeyH') ui.querySelector('.keys')?.classList.toggle('show');
    if (e.code === 'KeyM') { audio.setMuted(!audio.muted); toast(audio.muted ? 'Sound off' : 'Sound on'); }
    if ((e.code === 'Escape' || e.code === 'KeyP') && S.mode === 'fly') pause();
  } else if (S.mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
  else if (S.mode === 'menu' && e.code === 'Enter') joinWorld();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
canvas.addEventListener('mousedown', e => {
  if (S.mode !== 'fly') return;
  if (!mouse.locked && SET.mouseAim) lockMouse();   // and keep going: the click still fires even if the browser refuses the lock
  if (e.button === 0) mouse.l = true;
  if (e.button === 2) { mouse.r = true; fireMissile(S.me); }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  mouse.locked = document.pointerLockElement === canvas;
  if (!mouse.locked && S.mode === 'fly' && SET.mouseAim && !lockGrace) pause();
});
let lockGrace = false;
function lockMouse() { if (!SET.mouseAim) return; try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch {} audio.start(); }
addEventListener('mousemove', e => {
  if (!mouse.locked || S.mode !== 'fly') return;
  const k = 0.0021 * SET.sens * (isTrackpad() ? 1.5 : 1);
  S.aimYaw -= e.movementX * k;
  S.aimPitch = THREE.MathUtils.clamp(S.aimPitch - e.movementY * k * (SET.invMouse ? -1 : 1), -1.45, 1.45);
});
canvas.addEventListener('wheel', e => { if (S.mode === 'fly') { e.preventDefault(); S.zoom = e.deltaY < 0; } }, { passive: false });
function setAimFromNose() { const f = S.me.fl.fwd(new THREE.Vector3()); S.aimYaw = Math.atan2(-f.x, -f.z); S.aimPitch = Math.asin(f.y); }
function updateAimDir() { const cp = Math.cos(S.aimPitch); aimDir.set(-Math.sin(S.aimYaw) * cp, Math.sin(S.aimPitch), -Math.cos(S.aimYaw) * cp); }

// ---------------------------------------------------------------- weapons
function fireMissile(pl) {
  if (!pl || pl.dead || pl.msl <= 0 || S.mode !== 'fly' && pl === S.me) return;
  const tgt = pl === S.me ? (S.lockT >= 1 ? S.lockTarget : null) : pl.pilot?.target;
  if (pl === S.me && !tgt) { audio.blip(300, 0.12, 0.1); if (S.lockTarget) toast('Hold the box on them until it says LOCK'); return; }
  pl.msl--; if (pl.mslReload <= 0) pl.mslReload = pl.ac.msl.reload;
  missiles.fire(pl, tgt, true);
  if (S.online) S.room.send({ t: 'msl', id: pl.id, to: tgt?.id });
  if (pl === S.me) { audio.launch(); S.lockT = 0; }
  else if (tgt === S.me) audio.blip(1400, 0.3, 0.08);
}
function dropFlares(pl) {
  if (!pl || pl.dead || pl.flares <= 0) return;
  pl.flares--; pl.flareRe = 6; missiles.flare(pl);
  if (S.online) S.room.send({ t: 'flare', id: pl.id });
  if (pl === S.me) audio.flare();
}

function takePickup(kind, it) {
  if (it) { fx.sparks(it.g.position, 30, 60); if (S.online) S.room.send({ t: 'pick', i: pickups.items.indexOf(it) }); }
  const me = S.me, K = KINDS[kind];
  if (kind === 'repair') me.hp = me.ac.hp;
  if (kind === 'ammo') { me.msl = me.ac.msl.n; me.flares = me.ac.flares; me.heat = 0; me.overheat = 0; me.vis.missiles.forEach(m => m.visible = true); }
  if (kind === 'overdrive') S.overdrive = 15;
  banner(K.name, K.color, K.sub); popup(K.name, K.color); audio.pickup(kind);
}
function popup(text, color) {
  const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; d.style.color = color;
  ui.appendChild(d); setTimeout(() => d.remove(), 1200);
}

// ---------------------------------------------------------------- simulation
const STEP = 1 / 120;
let acc = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const lead = { point: new THREE.Vector3(), t: 0, ok: false };

function playerControls(dt) {
  const me = S.me, fl = me.fl;
  const up = keys.KeyW || keys.ArrowUp, dn = keys.KeyS || keys.ArrowDown;
  let kp = (dn ? 1 : 0) - (up ? 1 : 0); if (!SET.invert) kp = -kp;
  const kr = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const ky = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
  const manual = kp !== 0 || kr !== 0;
  if (manual) S.manualT = S.t;
  const c = me.ctrl;
  if (SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35) {
    updateAimDir();
    steerTo(fl, aimDir, c, 1);
    c.yaw = THREE.MathUtils.clamp(c.yaw + ky, -1, 1);
  } else {
    // direct: W/S move the nose, A/D bank to ~70° and the jet pulls itself round (hold D = turn right).
    // The mouse aim point follows the nose so it's ready when you let go.
    const k = 1 - Math.exp(-dt * 10);
    const bank = fl.bank();
    let roll = kr, pull = 0;
    if (kr !== 0) { roll = THREE.MathUtils.clamp((kr * 1.2 - bank) * 2.4, -1, 1); if (Math.abs(bank) < 1.6) pull = Math.abs(Math.sin(bank)) * 0.6; }
    c.pitch += (THREE.MathUtils.clamp(kp + pull, -1, 1) - c.pitch) * k; c.roll += (roll - c.roll) * k; c.yaw += (ky - c.yaw) * k;
    setAimFromNose(); updateAimDir();
  }
  fl.boost = !!(keys.ShiftLeft || keys.ShiftRight);
  fl.brake = !!(keys.KeyZ || keys.ControlLeft) && !fl.boost;
  fl.throttle = 0.62;
  // keep the player inside the arena: past the edge the jet steers itself back in
  const R = Math.hypot(fl.pos.x, fl.pos.z);
  S.outOfBounds = R > 16500;
  if (R > 18500) steerTo(fl, _a.set(-fl.pos.x, 0, -fl.pos.z).normalize(), c, 1);
  if (fl.pos.y > 8500) c.pitch = Math.min(c.pitch, -0.3);
}

function targeting(dt) {
  const me = S.me, fl = me.fl, fwd = fl.fwd(_a);
  // missile lock: the enemy nearest the nose inside the seeker cone
  let best = null, ba = MSL.lockCone, gunBest = null, ga = 0.45;
  for (const p of S.planes) {
    if (p.dead || p.team === me.team || p === me) continue;
    const d = p.fl.pos.distanceTo(fl.pos), dir = _b.copy(p.fl.pos).sub(fl.pos).normalize(), ang = fwd.angleTo(dir);
    if (d < MSL.lockRange && d > 250 && ang < ba) { ba = ang; best = p; }
    if (d < 1600 && ang < ga) { ga = ang; gunBest = p; }
  }
  if (best !== S.lockTarget) { S.lockTarget = best; S.lockT = 0; }
  if (best && me.msl > 0) { const was = S.lockT; S.lockT = Math.min(1.2, S.lockT + dt / MSL.lockTime); if (was < 1 && S.lockT >= 1) audio.blip(1760, 0.12, 0.1); } else S.lockT = 0;
  S.gunTarget = gunBest; S.leadOk = false;
  if (gunBest) { solveLead(fl.pos, fl.vel, me.ac.gun.vel, gunBest.fl.pos, gunBest.fl.vel, lead); if (lead.ok) { S.lead.copy(lead.point); S.leadOk = true; } }
}

function simulate(dt) {
  S.t += dt;
  const me = S.me;
  if (me && !me.dead && S.mode === 'fly') { playerControls(dt); targeting(dt); }
  if (me && !me.dead && S.overdrive > 0) { S.overdrive -= dt; me.heat = 0; me.overheat = 0; if (S.overdrive <= 0) toast('Overdrive ran out'); }
  // nobody near a real pilot for a while: the host sends a couple of enemy bots their way, so nobody flies around bored.
  // Runs for every human in the world (the host's own jet and remote players), not only the host.
  if (S.host && S.mode !== 'menu' && S.mode !== 'paused') {
    for (const h of S.planes) {
      if (h.dead || !(h.kind === 'me' || (h.kind === 'remote' && !/\(bot\)$/.test(h.name)))) continue;
      let nd = 1e9; for (const p of S.planes) if (p.team !== h.team && !p.dead) nd = Math.min(nd, p.fl.pos.distanceTo(h.fl.pos));
      const lt = S.lonely[h.id] = nd > 3500 ? (S.lonely[h.id] || 0) + dt : 0;
      if (lt > 10) {
        S.lonely[h.id] = 0;
        const hunters = S.planes.filter(p => p.kind === 'bot' && !p.dead && p.team !== h.team).sort((a, b) => a.fl.pos.distanceToSquared(h.fl.pos) - b.fl.pos.distanceToSquared(h.fl.pos)).slice(0, 2);
        for (const b of hunters) { b.pilot.target = h; b.pilot.think = 9; }
      }
    }
  }
  if (me && !me.dead && S.autopilot) { if (!S.ap) { S.ap = new Pilot(me, 0.95); S.ap.fearless = true; me.fl.speedK = 1; } S.ap.update(dt, { planes: S.planes, world, missiles, flare: dropFlares, canShoot: true }); Object.assign(me.ctrl, S.ap.out); if (S.ap.wantMissile && S.lockT >= 1) fireMissile(me); }
  const G0 = S.game;
  const ctx = { planes: S.planes, world, missiles, flare: dropFlares, canShoot: true, playerBias: 0.85 };
  // out of the fight for a few seconds = the hull patches itself up
  if (me && !me.dead && S.t - (me.hitAt || -99) > 8 && me.hp < me.ac.hp) me.hp = Math.min(me.ac.hp, me.hp + dt * 6);
  for (const pl of S.planes) {
    if (pl.kind === 'preview') continue;
    if (pl.kind === 'remote') {
      // dead-reckon remote jets from their last update, easing into the received position
      if (pl.net) { const age = Math.min(0.5, (performance.now() - pl.net.at) / 1000); _a.copy(pl.net.p).addScaledVector(pl.net.v, age); pl.fl.pos.lerp(_a, 1 - Math.exp(-dt * 10)); pl.fl.q.slerp(pl.net.q, 1 - Math.exp(-dt * 12)); pl.fl.vel.copy(pl.net.v); pl.fl.speed = pl.fl.vel.length(); }
      if (pl.firing && !pl.dead) guns.trigger(pl, dt, { real: false, colour: pl.team === me?.team ? 0 : 1 });
      continue;
    }
    if (pl.dead) {
      pl.deadT += dt;
      const fl = pl.fl;
      fl.step(dt, { pitch: -0.35, roll: pl.vis.lostSide || 0.9, yaw: 0 }); fl.vel.y -= (pl.vis.lostSide ? 14 : 8) * dt;
      const wh = Math.max(0, world.height(fl.pos.x, fl.pos.z)) + 1;
      if (fl.pos.y < wh) { if (!pl.impactV) pl.impactV = fl.vel.clone(); fl.pos.y = wh; fl.vel.set(0, 0, 0); }
      continue;
    }
    if (pl.pilot) {
      if (pl.kind === 'drone') { pl.ctrl.pitch = (2300 - pl.fl.pos.y) / 800; pl.ctrl.roll = 0.32 - pl.fl.bank() * 0.5; pl.ctrl.yaw = 0; pl.fl.throttle = 0.15; }
      else { pl.pilot.update(dt, ctx); Object.assign(pl.ctrl, pl.pilot.out); if (pl.pilot.wantMissile) fireMissile(pl); }
    }
    pl.fl.step(dt, pl.ctrl);
    // firing
    const shooting = pl === me ? (keys.Space || mouse.l || (S.autopilot && S.ap?.firing)) && S.mode === 'fly' : pl.pilot?.firing;
    pl.firing = !!shooting && pl.overheat <= 0;
    if (pl.firing) {
      const auto = pl === me && S.autopilot && S.ap?.firing;
      const assist = pl === me && !auto ? (SET.assist && S.leadOk && S.gunTarget && pl.fl.fwd(_a).angleTo(_b.copy(S.lead).sub(pl.fl.pos).normalize()) < 0.09 ? S.lead : null) : (auto ? S.ap.leadPt : pl.pilot?.firing ? pl.pilot.leadPt : null);
      const n = guns.trigger(pl, dt, { real: true, assist, assistK: pl === me && !auto ? 0.92 : 1, colour: pl.team === me?.team ? 0 : 1 });
      if (n && pl === me) { for (let i = 0; i < n; i++) audio.gun(pl.ac.gun.dmg > 5 ? 30 : 20); S.shake = Math.max(S.shake, 0.12); }
      else if (n && Math.random() < 0.3) { const d = camera.position.distanceTo(pl.fl.pos); if (d < 1500) audio.gun(pl.ac.gun.dmg > 5 ? 30 : 20, Math.min(0.6, 200 / (d + 50))); }
    }
    // missiles + flares trickle back
    if (pl.msl < pl.ac.msl.n) { pl.mslReload -= dt; if (pl.mslReload <= 0) { pl.msl++; pl.mslReload = pl.msl < pl.ac.msl.n ? pl.ac.msl.reload : 0; const r = pl.vis.missiles.find(m => !m.visible); if (r) r.visible = true; } }
    if (pl.flares < pl.ac.flares) { pl.flareRe -= dt; if (pl.flareRe <= 0) { pl.flares++; pl.flareRe = 6; } }
    // ground
    const gh = Math.max(0, world.height(pl.fl.pos.x, pl.fl.pos.z));
    if (pl.fl.pos.y < gh + 2) { pl.fl.pos.y = gh + 1.5; pl.hp = 0; kill(pl, S.t - (pl.hitAt ?? -99) < 10 ? pl.lastHit : null, 'crash'); }
  }
  guns.update(dt, S.planes, camera, me);
  missiles.update(dt);
  // game flow
  const G = S.game;
  if (G && S.mode !== 'menu') {
    G.t += dt;
    G.bestStreak = Math.max(G.bestStreak, G.streak);
    if (S.host) {
      for (const p of S.planes) if (p.kind === 'bot' && p.dead && p.deadT > 5) respawnTeam(p);
      const w = G.teamScore.a >= ROUND_KILLS ? 'a' : G.teamScore.b >= ROUND_KILLS ? 'b' : null;
      if (w) { const m = { t: 'round', w }; if (S.online) S.room.send(m); onRound(m); }
    }
  }
}

// ---------------------------------------------------------------- visuals
function updateVisuals(dt) {
  for (const pl of S.planes) {
    const v = pl.vis, fl = pl.fl;
    v.root.position.copy(fl.pos); v.root.quaternion.copy(fl.q);
    if (pl.dead) {
      if (pl.deadT > 0.05 && v.root.visible && pl.impactV) {
        const hit = crash.impact(fl.pos, pl.impactV, pl.ac.radius > 9 ? 1.3 : 1);
        audio.boom(camera.position.distanceTo(fl.pos), hit === 'water' ? 0.8 : 2);
        v.root.visible = false;
      }
      // burning wreck on the way down
      pl.smokeT -= dt;
      if (v.root.visible && pl.smokeT <= 0) { pl.smokeT = 0.02; const p = _a.set((Math.random() - 0.5) * 2, 0, pl.ac.len * 0.3).applyQuaternion(fl.q).add(fl.pos).addScaledVector(fl.vel, -Math.random() * 0.02); fx.emit(p, null, { size: 6, life: 3, grow: 9, r: 0.12, g: 0.11, b: 0.1, a: 0.8 }); fx.emit(p, null, { size: 4, life: 0.6, grow: 6, r: 2.4, g: 1.1, b: 0.3, a: 0.9, fire: true }); }
      continue;
    }
    animatePlane(v, { pitch: pl.ctrl.pitch, roll: pl.ctrl.roll, yaw: pl.ctrl.yaw, throttle: fl.boost ? 1.1 : fl.brake ? 0.2 : 0.75, t: S.t, dt });
    // damage smoke, then fire
    const hpk = pl.hp / pl.ac.hp;
    pl.smokeT -= dt;
    if (hpk < 0.6 && pl.smokeT <= 0) {
      pl.smokeT = hpk < 0.3 ? 0.025 : 0.05;
      const p = _a.set(0, 0.4, pl.ac.len * 0.25).applyQuaternion(fl.q).add(fl.pos);
      fx.emit(p, null, { size: 3 + (1 - hpk) * 4, life: 2.2, grow: 6, r: hpk < 0.3 ? 0.12 : 0.4, g: hpk < 0.3 ? 0.11 : 0.4, b: hpk < 0.3 ? 0.1 : 0.42, a: 0.55 });
      if (hpk < 0.3) fx.emit(p, null, { size: 2.5, life: 0.35, grow: 4, r: 2.4, g: 1.2, b: 0.3, a: 0.9, fire: true });
    }
    // wingtip vapour in hard pulls
    pl.tipT -= dt;
    if (fl.g > 4.2 && pl.tipT <= 0 && camera.position.distanceToSquared(fl.pos) < 2500 * 2500) {
      pl.tipT = 0.016;
      for (const t of v.tips) { const p = _b.copy(t).applyMatrix4(v.root.matrixWorld); fx.emit(p, null, { size: 0.8 + (fl.g - 4) * 0.25, life: 0.7, grow: 1.6, r: 0.95, g: 0.97, b: 1, a: Math.min(0.75, (fl.g - 4) * 0.2) }); }
      if (fl.g > 6.5 && fl.speed > 200) { const p = _b.set((Math.random() - 0.5) * v.span * 0.6, 0.6, (Math.random() - 0.5) * 3).applyQuaternion(fl.q).add(fl.pos); fx.emit(p, null, { size: 3, life: 0.25, grow: 6, r: 1, g: 1, b: 1, a: 0.35 }); }
    }
  }
  if (S.preview) { const p = S.preview; animatePlane(p.vis, { throttle: 0.75, t: S.t, dt }); p.vis.root.position.copy(p.fl.pos); p.vis.root.quaternion.copy(p.fl.q); }
}

const _cq = new THREE.Quaternion(), _e = new THREE.Euler(), _off = new THREE.Vector3(), _look = new THREE.Vector3(), _m4 = new THREE.Matrix4();
function updateCamera(dt) {
  const me = S.me;
  let fov = 70;
  if (S.mode === 'menu' && S.preview) {
    const p = S.preview.fl.pos, a = S.t * 0.18, d = S.preview.ac.len * 1.6 + 6;
    camera.position.set(p.x + Math.sin(a) * d, p.y + d * 0.28, p.z + Math.cos(a) * d);
    camera.lookAt(p.x - d * 0.25 * Math.cos(a), p.y, p.z + d * 0.25 * Math.sin(a));
  } else if (me && me.dead && S.killer && !S.killer.dead && S.deadT > 1.3 && S.planes.includes(S.killer)) {
    // kill cam: chase whoever shot you down
    const k = S.killer.fl;
    _a.set(0, 8, 45).applyQuaternion(k.q).add(k.pos);
    camera.position.lerp(_a, 1 - Math.exp(-dt * 3)); camera.up.set(0, 1, 0); camera.lookAt(k.pos);
  } else if (me && me.dead) {
    // watch your wreck go in, then orbit the crash site
    const p = me.fl.pos, a = S.t * 0.25, d = 110;
    _a.set(p.x + Math.sin(a) * d, p.y + 45, p.z + Math.cos(a) * d);
    camera.position.lerp(_a, 1 - Math.exp(-dt * 2)); camera.lookAt(p);
  } else if (me) {
    const fl = me.fl, len = me.ac.len;
    const aiming = SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35;
    // desired camera orientation: along the aim direction (mouse aim, level horizon) or the jet's own
    if (aiming) { _m4.lookAt(_a.set(0, 0, 0), aimDir, _b.set(0, 1, 0)); _cq.setFromRotationMatrix(_m4); }
    else _cq.copy(fl.q);
    S.camQ.slerp(_cq, 1 - Math.exp(-dt * (aiming ? 14 : 6)));
    if (S.view === 2) {
      // cockpit
      camera.quaternion.copy(fl.q); camera.position.copy(_off.set(0, 1.05, -len * 0.27).applyQuaternion(fl.q).add(fl.pos));
      me.vis.root.visible = false;
    } else {
      me.vis.root.visible = true;
      const far = S.view === 1 ? 1.7 : 1;
      _off.set(0, (3.2 + len * 0.2) * far, (len * 0.95 + 6) * far).applyQuaternion(S.camQ);
      camera.position.copy(fl.pos).add(_off);
      _look.set(0, (len * 0.22) * far, -70).applyQuaternion(S.camQ).add(fl.pos);
      camera.up.set(0, 1, 0).applyQuaternion(S.camQ);
      camera.lookAt(_look);
    }
    fov = 70 + (fl.boost ? 7 : 0) + Math.max(0, fl.speed - me.ac.speed.cruise) * 0.03;
    if (S.zoom || keys.KeyX) fov = 38;
  }
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 5)); camera.updateProjectionMatrix();
  // shake
  if (S.shake > 0.001) { const s = S.shake * S.shake; camera.position.x += (Math.random() - 0.5) * s * 1.5; camera.position.y += (Math.random() - 0.5) * s * 1.5; camera.rotateZ((Math.random() - 0.5) * s * 0.02); S.shake = Math.max(0, S.shake - dt * 3); }
  crash.jitter(camera);
}

// ---------------------------------------------------------------- HUD + DOM
let hudEls = null;
function flyHud() {
  ui.innerHTML = `
    <div class="topbar"><div class="tb-main"></div><div class="tb-sub"></div></div>
    <div class="feed"></div><div class="banner"></div><div class="board"></div>
    <div class="keys">${controlsHTML()}</div>
    <div class="hint">H = controls · Tab = scores · C = camera · Esc = pause</div>`;
  hudEls = { main: ui.querySelector('.tb-main'), sub: ui.querySelector('.tb-sub'), feed: ui.querySelector('.feed'), banner: ui.querySelector('.banner'), board: ui.querySelector('.board') };
  if (!localStorage.getItem('sky2_seen')) { ui.querySelector('.keys').classList.add('show'); localStorage.setItem('sky2_seen', '1'); setTimeout(() => ui.querySelector('.keys')?.classList.remove('show'), 9000); }
}
function controlsHTML() {
  return `<h3>Controls</h3>
    <div><kbd>Mouse</kbd> point where you want to fly (mouse aim)</div>
    <div><kbd>${SET.invert ? 'S' : 'W'}</kbd>/<kbd>${SET.invert ? 'W' : 'S'}</kbd> nose up / down${SET.invert ? ' (inverted, like a real stick)' : ''}</div>
    <div><kbd>A</kbd>/<kbd>D</kbd> roll + turn · <kbd>Q</kbd>/<kbd>E</kbd> rudder</div>
    <div><kbd>Shift</kbd> afterburner · <kbd>Z</kbd> airbrake</div>
    <div><kbd>Left click</kbd>/<kbd>Space</kbd> guns · <kbd>Right click</kbd>/<kbd>R</kbd> missile (when LOCK)</div>
    <div><kbd>F</kbd> flares · <kbd>Tab</kbd> scores · <kbd>C</kbd> camera · <kbd>X</kbd>/wheel zoom · <kbd>M</kbd> mute</div>`;
}
function feed(html) { S.feed.push({ html, t: 6 }); if (S.feed.length > 5) S.feed.shift(); if (hudEls) hudEls.feed.innerHTML = S.feed.map(f => `<div>${f.html}</div>`).join(''); }
let banTimer = 0;
function banner(text, color = '#fff', sub = '') {
  if (!hudEls) return; const b = hudEls.banner;
  b.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`; b.style.color = color; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(banTimer); banTimer = setTimeout(() => b.classList.remove('show'), 2600);
}
function drawBoard() {
  if (!hudEls?.board) return;
  const col = t => { const l = S.planes.filter(p => p.team === t && p.kind !== 'preview').sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    return `<div class="bcol"><h4 style="color:${TEAM[t].color}">${esc(TEAM[t].name)} <span>${S.game?.teamScore[t] ?? 0}</span></h4>${l.map((p, i) => `<div class="brow${p === S.me ? ' me' : ''}"><span>${i === 0 && p.kills > 0 ? '★ ' : ''}${esc(p.name)}${p.streak >= 3 ? ' <b class="bty">BOUNTY</b>' : ''}</span><span>${p.kills}</span><span>${p.deaths}</span></div>`).join('')}</div>`; };
  hudEls.board.innerHTML = `${S.boardW ? `<h3 style="color:${TEAM[S.boardW].color}">${esc(TEAM[S.boardW].name)} won the round</h3>` : '<h3>Scores</h3>'}<div class="bhead"><span></span><span>K</span><span>D</span></div><div class="bcols">${col('a')}${col('b')}</div>`;
}
function updateDom(dt) {
  if (!hudEls || !S.game) return;
  const showB = keys.Tab || S.boardT > 0; if (S.boardT > 0) { S.boardT -= dt; if (S.boardT <= 0) S.boardW = null; }
  hudEls.board.classList.toggle('show', !!showB);
  if (showB) { S.boardRT = (S.boardRT || 0) - dt; if (S.boardRT <= 0) { S.boardRT = 0.25; drawBoard(); } } else S.boardRT = 0;
  const G = S.game;
  let f = false; for (const x of S.feed) { x.t -= dt; if (x.t <= 0) f = true; } if (f) { S.feed = S.feed.filter(x => x.t > 0); hudEls.feed.innerHTML = S.feed.map(x => `<div>${x.html}</div>`).join(''); }
  let main = '', sub = '';
  const n = S.planes.filter(p => p.kind === 'me' || (p.kind === 'remote' && !/\(bot\)$/.test(p.name))).length, nb = S.planes.length - n;
  main = `<span style="color:${TEAM.a.color}">${G.teamScore.a}</span> <small>first to ${ROUND_KILLS}</small> <span style="color:${TEAM.b.color}">${G.teamScore.b}</span>`;
  sub = S.mode === 'dead' ? `${S.killer ? `Shot down by ${S.killer.name} · ` : ''}Respawning in ${Math.max(0, Math.ceil(4 - S.deadT))}…` : `${n} pilot${n === 1 ? '' : 's'} + ${nb} bot${nb === 1 ? '' : 's'} in the world${S.online ? '' : ' (offline)'} · you're ${TEAM[S.me.team].name} · ${G.kills} kills`;
  if (hudEls.main.innerHTML !== main) hudEls.main.innerHTML = main;
  if (hudEls.sub.textContent !== sub) hudEls.sub.textContent = sub;
}

// ---------------------------------------------------------------- screens
function showHangar() {
  S.mode = 'menu'; clearPlanes(); S.game = null;
  if (S.room) { S.room.close(); S.room = null; S.online = false; S.host = true; }
  if (document.pointerLockElement) document.exitPointerLock();
  setPreview(S.pick);
  const sd = Account.data.skyfront;
  ui.innerHTML = `
  <div class="hangar"><div class="hl">
    <h1>SKY<span>FRONT</span></h1>
    <p class="sub">One sky for everyone. Every player who opens Skyfront flies in the same world, with bots filling the empty seats. Two teams, first to ${ROUND_KILLS} kills takes the round.</p>
    <div class="acs">${ORDER.map(id => `<button class="ac ${id === S.pick ? 'on' : ''}" data-ac="${id}"><b>${AIRCRAFT[id].short}</b><span>${AIRCRAFT[id].role}</span></button>`).join('')}</div>
    <div class="acinfo"></div>
    <button class="mode go fly" id="fly"><b>FLY</b><span>Join the world · real players + bots</span></button>
    <div class="setts">
      <label><input type="checkbox" id="s-inv" ${SET.invert ? 'checked' : ''}> Inverted pitch keys (S = nose up)</label>
      <label><input type="checkbox" id="s-maim" ${SET.mouseAim ? 'checked' : ''}> Mouse aim</label>
      <label><input type="checkbox" id="s-assist" ${SET.assist ? 'checked' : ''}> Aim assist</label>
      <label><input type="checkbox" id="s-invm" ${SET.invMouse ? 'checked' : ''}> Invert mouse</label>
      <label class="sl">Mouse speed <input type="range" id="s-sens" min="0.4" max="2.5" step="0.1" value="${SET.sens}"></label>
      <label class="sl">Graphics <select id="s-q">${['auto', 'low', 'medium', 'high'].map(q => `<option ${getQualityName() === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
    </div>
    <div class="stats"><div><b>${fmt(sd.kills)}</b><span>kills</span></div><div><b>${fmt(sd.sorties)}</b><span>flights</span></div><div><b>${sd.wins || 0}</b><span>rounds won</span></div><div><b>${sd.bestStreak || 0}</b><span>best streak</span></div></div>
    <div class="keys show inline">${controlsHTML()}</div>
  </div></div>`;
  const info = () => {
    const a = AIRCRAFT[S.pick], st = a.stats;
    ui.querySelector('.acinfo').innerHTML = `<h2>${a.name}</h2><p>${a.blurb}</p>
      <div class="bars">${[['Speed', st.speed], ['Turn', st.turn], ['Armour', st.armour], ['Firepower', st.guns]].map(([n, v]) => `<span>${n}</span><div><i style="width:${v * 100}%"></i></div>`).join('')}</div>
      <p class="arms">${a.gun.name} · ${a.msl.n} × ${a.msl.name}</p>`;
  };
  info();
  ui.querySelectorAll('.ac').forEach(b => b.onclick = () => { S.pick = b.dataset.ac; localStorage.setItem('sky_pick', S.pick); ui.querySelectorAll('.ac').forEach(x => x.classList.toggle('on', x === b)); info(); setPreview(S.pick); });
  ui.querySelector('#fly').onclick = joinWorld;
  const ck = (id, k) => ui.querySelector(id).onchange = e => { SET[k] = e.target.checked; saveSet(); if (k === 'invert') ui.querySelectorAll('.keys').forEach(x => x.innerHTML = controlsHTML()); };
  ck('#s-inv', 'invert'); ck('#s-maim', 'mouseAim'); ck('#s-assist', 'assist'); ck('#s-invm', 'invMouse');
  ui.querySelector('#s-sens').oninput = e => { SET.sens = +e.target.value; saveSet(); };
  ui.querySelector('#s-q').onchange = e => { setQuality(e.target.value); location.reload(); };
}
function setPreview(id) {
  if (S.preview) removePlane(S.preview);
  S.preview = createPlane({ id: 'preview', name: '', acId: id, team: 'a', kind: 'preview' });
  S.preview.fl.reset(new THREE.Vector3(-1200, 1500, 9000), 0.6, 0);
}
function pause() {
  if (S.mode !== 'fly') return;
  S.mode = 'paused'; mouse.l = false;
  const p = document.createElement('div'); p.className = 'pause';
  p.innerHTML = `<div class="pbox"><h2>Paused</h2>
    <button class="btn go" id="p-res">Resume</button>
    <div class="setts">
      <label><input type="checkbox" id="p-inv" ${SET.invert ? 'checked' : ''}> Inverted pitch keys</label>
      <label><input type="checkbox" id="p-maim" ${SET.mouseAim ? 'checked' : ''}> Mouse aim</label>
      <label><input type="checkbox" id="p-assist" ${SET.assist ? 'checked' : ''}> Aim assist</label>
      <label class="sl">Mouse speed <input type="range" id="p-sens" min="0.4" max="2.5" step="0.1" value="${SET.sens}"></label>
    </div>
    <div class="keys show inline">${controlsHTML()}</div>
    <button class="btn" id="p-quit">Leave the world</button></div>`;
  ui.appendChild(p);
  p.querySelector('#p-res').onclick = resume;
  p.querySelector('#p-quit').onclick = () => { endRun(); showHangar(); };
  const ck = (id, k) => p.querySelector(id).onchange = e => { SET[k] = e.target.checked; saveSet(); };
  ck('#p-inv', 'invert'); ck('#p-maim', 'mouseAim'); ck('#p-assist', 'assist');
  p.querySelector('#p-sens').oninput = e => { SET.sens = +e.target.value; saveSet(); };
}
function resume() { ui.querySelector('.pause')?.remove(); S.mode = 'fly'; lockGrace = true; lockMouse(); setTimeout(() => lockGrace = false, 600); if (hudEls) ui.querySelectorAll('.keys').forEach(x => x.innerHTML = controlsHTML()); }
function deathScreen() {
  // back in after a few seconds, on your team's side of the map
  if (S.deadT > 4) { S.mode = 'fly'; respawnTeam(S.me); banner('BACK IN THE FIGHT', TEAM[S.me.team].color); }
}

// ---------------------------------------------------------------- loop
let last = performance.now();
const watch = fpsWatch(Q, () => { dropQuality(); toast('Lowered graphics to keep it smooth'); });
// world simulation + networking, separate from drawing so it can keep running in a background tab
function step(dt) {
  if (S.mode !== 'paused') {
    acc += dt; let n = 0;
    while (acc >= STEP && n < 8) { simulate(STEP); acc -= STEP; n++; }
    if (n === 8) acc = 0;
    if (S.mode === 'dead') { S.deadT += dt; deathScreen(); }
    S.hitT = Math.max(0, S.hitT - dt); S.killT = Math.max(0, S.killT - dt); S.dmgT = Math.max(0, S.dmgT - dt * 0.6);
    fx.update(dt); crash.update(dt);
    if (pickups) { const got = pickups.update(dt, S.t, S.mode === 'fly' ? S.me : null); if (got) takePickup(got.kind, got); }
    updateVisuals(dt);
    world.update(dt, S.t, camera.position);
    // online: send our state ~15 times a second, the host sends its bots too
    if (S.online && S.me) { S.netT -= dt; if (S.netT <= 0) { S.netT = 1 / 15; S.room.send({ t: 'st', s: pack(S.me) }); if (S.host) { S.room.send({ t: 'bots', l: S.planes.filter(p => p.kind === 'bot').map(pack) }); if ((S.t * 15 | 0) % 15 === 0) S.room.send({ t: 'score', s: S.game.teamScore }); } } if (S.host && (S.t * 2 | 0) !== ((S.t - dt) * 2 | 0)) fillBots(); for (const p of [...S.planes]) if (p.kind === 'remote' && performance.now() - p.seen > 6000) removePlane(p); }
  }
}
// Background tabs stop requestAnimationFrame. A worker's timer keeps ticking, so if the browser
// hosting the world is hidden, its bots keep flying and everyone else keeps getting updates.
let lastBg = performance.now();
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
  w.onmessage = () => { const now = performance.now(); if (document.hidden && S.mode !== 'loading') { step(Math.min(0.1, (now - lastBg) / 1000)); last = now; } lastBg = now; };
} catch {}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.mode === 'loading') return;
  watch();
  step(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  // HUD
  const me = S.me;
  const flying = me && (S.mode === 'fly' || S.mode === 'dead' || S.mode === 'paused');
  let warn = null, warnDir = null, terrainWarn = false, vs = 0;
  if (flying && !me.dead) {
    const inc = missiles.incoming(me); warn = !!inc;
    if (inc) { _a.copy(inc.m.pos).applyMatrix4(camera.matrixWorldInverse); warnDir = { x: _a.x, y: -_a.y }; }
    const fl = me.fl, t = 4; _a.copy(fl.pos).addScaledVector(fl.vel, t);
    terrainWarn = fl.vel.y < -20 && _a.y < Math.max(0, world.height(_a.x, _a.z)) + 60;
    vs = fl.vel.y;
  }
  hud.draw({ camera, me, planes: S.planes, hidden: !flying || S.view === -1, mouseAim: SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35, aimDir,
    lockTarget: S.lockTarget, lockT: S.lockT, gunTarget: S.gunTarget, lead: S.leadOk ? S.lead : null, hitT: S.hitT, killT: S.killT,
    warn, warnDir, terrainWarn, vs, missileList: missiles.list, outOfBounds: S.outOfBounds });
  // G + damage vignette
  const g = me && !me.dead && flying ? me.fl.g : 1;
  const gv = Math.max(0, (g - 6) / 4), dv = S.dmgT;
  vign.style.opacity = Math.min(1, gv + dv * 0.8);
  const sk = flying && !me.dead ? Math.max(0, Math.min(1, (me.fl.speed - me.ac.speed.max * 0.95) / (me.ac.speed.boost - me.ac.speed.max * 0.95))) : 0;
  S.speedK += (sk - S.speedK) * Math.min(1, dt * 4);
  speedEl.style.opacity = (S.speedK * 0.55).toFixed(3);
  speedEl.classList.toggle('od', S.overdrive > 0);
  vign.style.background = `radial-gradient(ellipse at center, transparent ${55 - gv * 20}%, rgba(${Math.round(dv * 160)},0,0,${0.55 + dv * 0.3}) 100%)`;
  audio.set({ alive: flying && !me.dead && S.mode !== 'paused', throttle: me?.fl.boost ? 1 : 0.6, speed: me?.fl.speed || 0, boost: me?.fl.boost, g, lock: S.lockTarget && me?.msl > 0 ? (S.lockT >= 1 ? 2 : 1) : 0, warn });
  if (flying && !me.dead) drawPickupHud();
  updateDom(dt);
}
const _pp = {};
function drawPickupHud() {
  const g = hud.x;
  for (const it of pickups.items) {
    if (it.t > 0) continue;
    const d = it.g.position.distanceTo(S.me.fl.pos); if (d > 6000) continue;
    const p = hud.proj(camera, it.g.position, _pp); if (!p) continue;
    const col = KINDS[it.kind].color, r = 7;
    g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath();
    g.strokeStyle = col; g.lineWidth = 2; g.stroke();
    hud.text(`${KINDS[it.kind].name} ${(d / 1000).toFixed(1)}`, p.x, p.y + 16, col, 10);
  }
  if (S.overdrive > 0) hud.text(`OVERDRIVE ${Math.ceil(S.overdrive)}s`, hud.W / 2, hud.H - 70, KINDS.overdrive.color, 16);
  if (S.nemesis && !S.nemesis.dead && S.planes.includes(S.nemesis)) {
    const p = hud.proj(camera, S.nemesis.fl.pos, _pp); if (p) hud.text('REVENGE', p.x, p.y - 34, '#ff7a3a', 11);
  }
  for (const b of S.planes) if (b.streak >= 3 && !b.dead && b.team !== S.me.team && b !== S.nemesis) { const p = hud.proj(camera, b.fl.pos, _pp); if (p) hud.text('BOUNTY', p.x, p.y - 34, '#ff4fd8', 11); }
}

// ---------------------------------------------------------------- boot
(async () => {
  world = buildWorld(scene, renderer, Q);
  fx = new Particles(scene, Q.level === 'low' ? 5000 : 12000);
  crash = new Crash(scene, fx, world, camera);
  crash.onBoom = p => audio.boom(camera.position.distanceTo(p), 0.6);
  guns = new Guns(scene, fx, world); guns.onHit = (by, pl, dmg, p) => damage(by, pl, dmg, p, 'gun');
  missiles = new Missiles(scene, fx, world, crash);
  missiles.onHit = (by, pl, dmg, p) => damage(by, pl, dmg, p, 'msl');
  pickups = new Pickups(scene, world);
  missiles.onMiss = m => {
    if (m.target !== S.me || S.me.dead || S.mode !== 'fly') return;
    S.dodges++; audio.whoosh(); popup('MISSILE DODGED', '#7ee0ff');
    if (S.game) { S.game.coins += 5; S.game.score += 25; } Account.addCoins(5);
  };
  missiles.onBoom = p => { audio.boom(camera.position.distanceTo(p), 1); crash.addShake(p, 0.5); };
  await loadJets();
  showHangar();
  requestAnimationFrame(frame);
  addEventListener('beforeunload', () => { if (S.game && S.mode !== 'menu') endRun(); });
})();

window.__sky = { S, SET, keys, mouse, joinWorld, showHangar, camera, get crash() { return crash; }, get fx() { return fx; }, get guns() { return guns; }, get missiles() { return missiles; }, damage, aimDir, setAim: (y, p) => { S.aimYaw = y; S.aimPitch = p; } };
