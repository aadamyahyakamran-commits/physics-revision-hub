// SKYFRONT: arcade jet combat in ONE shared world. Everyone who opens the game, anywhere, joins the
// same sky (one well-known PeerJS room); bots fill the empty seats. Two teams, rounds to 40 kills. Mouse aim or direct keyboard control,
// inverted pitch by default (pull back / S = nose up).
import * as THREE from 'three';
import { esc, toast, coinToast, fmt } from '../../core/ui.js';
import { mountShell, Pad, Music } from '../../core/shell.js';
import { addXP, track, hasUnlock, levelFor } from '../../core/progress.js';
import { deal, icon, best, saveBest, scoreTable } from '../../core/run.js';
import { submitRecord } from '../../core/account.js';
import { UPS, need, Field } from './sortie.js';
import { Post } from '../../core/post.js';
import { Account } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality } from '../../core/quality.js';
import { guardZoom, isTrackpad } from '../../core/input.js';
import { AIRCRAFT, ORDER, TEAM, MSL, WORLD_SEATS, WORLD_HUMANS, ROUND_KILLS } from './data.js';
import { Flight, steerTo } from './flight.js';
import { buildWorld } from './world.js';
import { loadJets, makePlane, animatePlane } from './planes.js';
import { Particles } from '../../core/fxgpu.js';
import { Guns, solveLead } from './guns.js';
import { Missiles } from './missiles.js';
import { Pilot } from './ai.js';
import { Crash } from './crash.js';
import { Hud } from './hud.js';
import { audio } from './audio.js';
import './style.css';
guardZoom();

const shell = mountShell({ topic: 'Aerodynamics', accent: '#4ab0ff' });
document.title = 'Aerodynamics · Physics Revision Hub';

// ---------------------------------------------------------------- renderer
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);
let Q = getQuality();
const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.level === 'high' ? 1.5 : 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFShadowMap;
const post = new Post(renderer, { level: Q.level, bloom: 0.32, threshold: 1.25, exposure: 0.6, sat: 1.16, contrast: 0.26, vignette: 0.2, grain: 0.012, ca: 0.15, shadows: [0.96, 1, 1.05], lights: [1.03, 1, 0.96] });
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 1.2, 90000);
const hudC = document.createElement('canvas'); hudC.className = 'hudc'; stage.appendChild(hudC);
const hud = new Hud(hudC);
const ui = document.createElement('div'); ui.className = 'ui'; stage.appendChild(ui);
ui.innerHTML = `<div class="loading">Fuelling up…</div>`;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); const d = renderer.getPixelRatio(); post.setSize(Math.round(w * d), Math.round(h * d)); camera.aspect = w / h; camera.updateProjectionMatrix(); hud.resize(w, h);
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- settings
const SET = {
  invert: localStorage.getItem('sky2_inv') !== '0',        // pull back to climb, like a real stick
  invMouse: localStorage.getItem('sky2_invm') === '1',
  mouseAim: localStorage.getItem('sky2_maim') !== '0',
  assist: localStorage.getItem('sky2_assist') !== '0',
  sens: +(localStorage.getItem('sky2_sens') || 1),
  easy: localStorage.getItem('sky3_easy') !== '0',         // the jet flies itself, you point it
  tracer: localStorage.getItem('sky3_tracer') || 'amber',
};
const saveSet = () => { localStorage.setItem('sky2_inv', SET.invert ? '1' : '0'); localStorage.setItem('sky2_invm', SET.invMouse ? '1' : '0'); localStorage.setItem('sky2_maim', SET.mouseAim ? '1' : '0'); localStorage.setItem('sky2_assist', SET.assist ? '1' : '0'); localStorage.setItem('sky2_sens', SET.sens); localStorage.setItem('sky3_easy', SET.easy ? '1' : '0'); };
const TRACERS = { amber: [1.6, 0.55, 0.12], ice: [0.25, 0.9, 1.9], toxic: [0.4, 1.8, 0.2], violet: [1.1, 0.35, 1.9], gold: [2.0, 1.35, 0.25] };
const easy = () => SET.easy;

// ---------------------------------------------------------------- state
let world, fx, guns, missiles, crash, field;
const S = {
  mode: 'loading', game: null, planes: [], me: null, preview: null, t: 0,
  pick: AIRCRAFT[localStorage.getItem('sky_pick')] ? localStorage.getItem('sky_pick') : 'f16',
  view: 0, zoom: false, hitT: 0, killT: 0, dmgT: 0, shake: 0,
  lockTarget: null, lockT: 0, gunTarget: null, lead: new THREE.Vector3(), leadOk: false,
  aimYaw: 0, aimPitch: 0, manualT: -9, camQ: new THREE.Quaternion(), deadT: 0, feed: [],
  src: 'keys', mx: 0, my: 0, moved: 0, chase: false, chaseT: null, chaseE: 3.5, rollCd: 0, dodge: 0, run: null, tip: +(localStorage.getItem('sky3_tip') || 0), tipK: 0,
  room: null, online: false, host: true, myId: 'me-' + Math.random().toString(36).slice(2, 7), netT: 0,
};
const aimDir = new THREE.Vector3(0, 0, -1);
const wk = d => `<svg class="wk" viewBox="0 0 26 14"><path d="${d}" fill="currentColor"/></svg>`;
const WK = { gun: wk('M1 5h8v4H1zM11 6h7v2h-7zM20 6.3h5v1.4h-5z'), msl: wk('M1 3l4 2h13c3 0 5 1 7 2-2 1-4 2-7 2H5l-4 2 2-4z'), crash: wk('M13 0l2 4 5-2-2 4 6 1-6 1 2 4-5-2-2 4-2-4-5 2 2-4-6-1 6-1-2-4 5 2z') };
const BOT_NAMES = ['Viper', 'Ghost', 'Talon', 'Raven', 'Saber', 'Havoc', 'Nomad', 'Falcon', 'Wraith', 'Comet', 'Blaze', 'Kestrel', 'Rogue', 'Specter', 'Bandit', 'Orca', 'Jester', 'Iceman', 'Hornet', 'Cobra'];

// ---------------------------------------------------------------- your flight: levels, upgrades, score
// bots get sharper as you do better and ease off when you keep going down
const dda = () => Math.max(0, Math.min(1, Account.data.skyfront.dda ?? 0.08)), nudge = v => { Account.data.skyfront.dda = Math.max(0, Math.min(1, dda() + v)); };
const newRun = (keep = []) => ({ have: keep.reduce((h, id) => (h[id] = (h[id] || 0) + 1, h), {}), order: [...keep], lvl: keep.length, xp: 0, pts: 0, offer: null, score: 0, chain: 0, chainT: -99, kept: keep.length });
function applyUps() {
  const me = S.me, h = S.run.have, B = AIRCRAFT[me.acId], n = id => h[id] || 0; me.mod = me.fl.mod = { dmg: 1 + 0.25 * n('gun'), rate: 1 + 0.2 * n('rate'), heat: (easy() ? 0.6 : 1) / (1 + 0.35 * n('rate')), turn: 1 + 0.12 * n('turn'), speed: 1 + 0.1 * n('eng'), boom: n('boom') };
  me.ac.hp = B.hp + (easy() ? 30 : 0) + 35 * n('hull'); me.ac.msl.n = B.msl.n + n('msl'); me.ac.msl.reload = B.msl.reload * 0.82 ** n('msl'); me.maxSh = 35 * n('shield'); me.big = easy(); S.chaseMax = 3.5 + 2 * n('chase');
}
function gainXP(n) { const R = S.run; if (!R || S.me?.dead) return; R.xp += n; while (R.xp >= need(R.lvl)) { R.xp -= need(R.lvl); R.lvl++; R.pts++; banner('LEVEL ' + R.lvl, '#ffd23a', 'Pick an upgrade: 1, 2 or 3'); [523, 784, 1047].forEach((f, i) => audio.blip(f, 0.2, 0.09, i * 0.07)); } if (R.pts && !R.offer) offer(); }
function offer() { const R = S.run; R.offer = deal(UPS.filter(u => easy() || u.id !== 'chase'), R.have); if (!R.offer.length) { R.offer = null; R.pts = 0; } drawOffer(); }
function drawOffer() { const el = hudEls?.pick; if (!el) return; const R = S.run; el.innerHTML = R?.offer ? `<h4>${R.pts > 1 ? `${R.pts} upgrades to pick` : 'Pick an upgrade'}</h4><div>${R.offer.map((u, i) => `<button data-u="${i}" style="--k:${u.color}"><kbd>${i + 1}</kbd>${icon(u.icon)}<b>${u.name}${R.have[u.id] ? ' ' + 'I'.repeat(Math.min(3, R.have[u.id] + 1)).replace('III', 'III') : ''}</b><span>${u.desc}</span></button>`).join('')}</div>` : ''; el.classList.toggle('on', !!R?.offer); el.querySelectorAll('[data-u]').forEach(b => b.onclick = () => pickUp(+b.dataset.u)); }
function pickUp(i) { const R = S.run, u = R?.offer?.[i]; if (!u || S.me?.dead) return; R.have[u.id] = (R.have[u.id] || 0) + 1; R.order.push(u.id); R.pts--; R.offer = null; applyUps(); const me = S.me; if (u.id === 'hull') me.hp = Math.min(me.ac.hp, me.hp + 35); if (u.id === 'shield') me.sh = me.maxSh; if (u.id === 'msl') me.msl++; if (u.id === 'chase') S.chaseE = S.chaseMax; audio.blip(988, 0.25, 0.1); toast(u.name); if (R.pts) offer(); else drawOffer(); }
function points(n) { const R = S.run; if (!R) return; const b = best('skyfront_flight'); if (b && R.score <= b && R.score + n > b && b > 300) banner('NEW BEST FLIGHT', '#ffd23a', fmt(R.score + n) + ' points'); R.score += n; }
// what the other jets are "worth": kills since they last took off
const worth = p => p === S.me ? S.run?.score || 0 : p.kind === 'remote' ? p.sc || 0 : (p.runK || 0) * 100;
function endFlight() {
  const R = S.run; if (!R || R.ended) return; R.ended = true; R.res = saveBest('skyfront_flight', R.score); if (R.res.fresh && R.score > 0) submitRecord('skyfront_flight', 1e9 - R.score); R.next = R.order.slice(0, Math.ceil(R.order.length / 2));
}

// ---------------------------------------------------------------- planes
function createPlane({ id, name, acId, team, kind, skill = 0.5 }) {
  const ac = kind === 'me' ? { ...AIRCRAFT[acId], msl: { ...AIRCRAFT[acId].msl } } : AIRCRAFT[acId];   // yours gets upgraded, so it's a copy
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
  pl.runK = 0; if (pl === S.me) { setAimFromNose(); S.camQ.copy(pl.fl.q); S.cy = null; pl.safe = 3.5; pl.sh = pl.maxSh || 0; S.chase = false; S.chaseE = S.chaseMax || 3.5; S.src = 'keys'; S.moved = 0; }
}

// ---------------------------------------------------------------- damage + kills
function damage(by, pl, dmg, point, kind = 'gun') {
  if (pl.dead) return;
  // bots hit real players a bit softer, so a crowd of them doesn't melt you
  if (by?.kind === 'bot' && (pl.kind === 'me' || (pl.kind === 'remote' && !/\(bot\)$/.test(pl.name)))) dmg *= 0.28 + 0.3 * dda();
  if (pl === S.me) { if (S.dodge > 0 || pl.safe > 0) return; if (pl.sh > 0) { const a = Math.min(pl.sh, dmg); pl.sh -= a; dmg -= a; if (dmg <= 0) { pl.hitAt = S.t; S.shake = Math.max(S.shake, 0.3); return; } } }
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
  if (by) { by.kills++; by.runK = (by.runK || 0) + 1; }
  if (S.me && pl !== S.me && !fl.pos.equals(S.me.fl.pos)) field.drop(fl.pos, fl.vel, by === S.me ? (pl.ace ? 10 : 5) : 2);
  feed(by ? `<b style="color:${TEAM[by.team].color}">${esc(by.name)}</b> ${WK[kind] || WK.gun} <b style="color:${TEAM[pl.team].color}">${esc(pl.name)}</b>` : `<b style="color:${TEAM[pl.team].color}">${esc(pl.name)}</b> crashed`);
  const G = S.game;
  if (by === S.me && pl !== S.me) {
    const ace = pl.ace, quick = S.t - (S.lastKillT ?? -99) < 9; S.combo = quick ? (S.combo || 1) + 1 : 1; S.lastKillT = S.t;
    G.kills++; G.streak++; G.score += 100;
    const crown = S.top?.[0] === pl && worth(pl) >= 200; nudge(ace ? 0.05 : 0.035); S.chaseE = S.chaseMax; if (S.run.have.vamp) S.me.hp = Math.min(S.me.ac.hp, S.me.hp + 25 * S.run.have.vamp);
    points(Math.round(((ace ? 300 : 100) + (crown ? 200 : 0)) * (1 + Math.min(10, G.streak) * 0.1))); gainXP((ace ? 220 : 90) + (crown ? 80 : 0));
    const c = ace ? 60 : 15, x = (ace ? 400 : 120) + (S.combo - 1) * 60; G.coins += c; Account.addCoins(c); addXP(x);
    track('skyfront', 'kills'); if (kind === 'gun') track('skyfront', 'gunkills'); if (kind === 'msl') track('skyfront', 'missiles');
    const names = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'MULTI KILL', 'UNSTOPPABLE'];
    banner(crown ? 'TOP PILOT DOWN' : ace ? 'ACE DOWN' : names[Math.min(5, S.combo)] || (G.streak >= 5 ? 'ACE STREAK ' + G.streak : 'SPLASH ONE'), '#ffd23a', `${pl.name.replace(' (bot)', '')}  +${x} XP`);
    S.slow = 0.35; audio.kill(S.combo);
  }
  // the host keeps the official score (and sends it round); everyone else counts their own kills until it arrives
  if (G && by && by.team !== pl.team && (S.host || by === S.me)) G.teamScore[by.team]++;
  if (pl === S.me) { if (S.mode === 'paused') { ui.querySelector('.pause')?.remove(); document.body.classList.remove('sky-paused'); shell.hide(true); } S.deadT = 0; G.deaths++; G.streak = 0; S.mode = 'dead'; S.killer = by && by !== pl ? by : null; S.chase = false; nudge(-0.06); endFlight(); drawOffer(); }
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
  S.run = newRun(); guns.tint[2].setRGB(...(TRACERS[SET.tracer] || TRACERS.amber)); applyUps(); field.show(true); field.clear();
  if (S.host) fillBots();
  respawnTeam(S.me);
  S.mode = 'fly'; S.view = 0; S.deadT = 0;
  Account.update(d => { d.skyfront.sorties++; d.skyfront.plane = S.pick; });
  shell.hide(true); Music.play('skyfront', 0.5);
  flyHud();
  banner(`YOU'RE ON ${TEAM[team].name.toUpperCase()}`, TEAM[team].color, S.online ? (S.host ? 'You opened the world · bots are flying with you' : 'Joined the world') : 'Offline · flying with bots');
  lockMouse();
}
function endRun() {
  endFlight(); const G = S.game; if (!G || G.ended) return; G.ended = true;
  Account.update(d => { const s = d.skyfront; s.kills += G.kills; s.deaths += G.deaths; s.bestStreak = Math.max(s.bestStreak || 0, G.bestStreak || 0); });
}
function onRound({ w }) {
  const G = S.game; if (!G) return;
  G.won = w; G.boardTill = S.t + 7; const won = S.me && S.me.team === w;
  banner(won ? 'ROUND WON' : 'ROUND LOST', TEAM[w].color, won ? '+400 XP · +50 coins' : 'New round starting');
  if (won) { Account.update(d => { d.skyfront.wins++; }); Account.addCoins(50); addXP(400); G.coins += 50; } else addXP(120);
  audio.kill(won ? 5 : 1);
  G.teamScore = { a: 0, b: 0 }; setTimeout(() => { G.won = null; for (const p of S.planes) { p.kills = 0; p.deaths = 0; } }, 7000);
}

// ---------------------------------------------------------------- online
const QS = new URLSearchParams(location.search);
const WORLD_CODE = (QS.get('world') || 'SKY3').toUpperCase();
async function connect() {
  const room = new Room('skyfront3');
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
    if (S.room !== room) return;   // an old room saying goodbye twice mustn't knock us out of the new one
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
    const pl = createPlane({ id: 'bot-' + S.myId.slice(-4) + '-' + Math.random().toString(36).slice(2, 6), name: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)] + ' (bot)', acId: ORDER[Math.floor(Math.random() * 4)], team, kind: 'bot', skill: 0.4 });
    pl.grit = Math.random();
    respawnTeam(pl); bots.push(pl);
    // one bot per side is an ace: sharper, tougher, worth a bounty
    if (!S.planes.some(q => q.ace && q.team === team)) { pl.ace = true; pl.name = 'ACE ' + pl.name; } tune(pl);
  }
  while (bots.length > want) {
    // step a bot aside from whichever team is bigger, so the sides stay even
    const c = { a: 0, b: 0 }; for (const p of S.planes) c[p.team]++;
    const big = c.a > c.b ? 'a' : 'b';
    const i = Math.max(0, bots.findIndex(b => b.team === big));
    removePlane(bots.splice(i, 1)[0]);
  }
}
// how good a bot is right now: follows how the player is doing, aces always a step ahead
function tune(p) { if (!p.pilot) return; const d = dda(); p.pilot.skill = p.ace ? 0.35 + 0.55 * d : 0.05 + 0.62 * d + (p.grit || 0) * 0.16; p.fl.speedK = p.ace ? 0.88 + 0.1 * d : 0.74 + 0.2 * d; }
// everyone meets over the middle islands. You come back in sight of a fight, facing it, never on top of one
function respawnTeam(pl) {
  const side = pl.team === 'a' ? 1 : -1, y = (x, z) => Math.max(0, world.height(x, z)) + 650 + Math.random() * 500;
  if (pl.kind !== 'me') { const a = (Math.random() - 0.5) * 2.2 + (side > 0 ? 0 : Math.PI), R = 2600 + Math.random() * 1800, x = Math.sin(a) * R, z = Math.cos(a) * R; tune(pl); spawn(pl, new THREE.Vector3(x, y(x, z), z), Math.atan2(-x, z)); return; }
  const foes = S.planes.filter(p => p.team !== pl.team && !p.dead && p.kind !== 'preview'); let bx = 0, bz = side * 3800, bs = 1e9, t = null;
  for (let i = 0; i < 24 && foes.length; i++) { const f = foes[i % foes.length], a = Math.random() * 6.283, x = f.fl.pos.x + Math.cos(a) * 2300, z = f.fl.pos.z + Math.sin(a) * 2300; if (Math.hypot(x, z) > 7000) continue; let near = 1e9; for (const o of foes) near = Math.min(near, Math.hypot(o.fl.pos.x - x, o.fl.pos.z - z)); const sc = Math.abs(near - 2000); if (sc < bs) { bs = sc; bx = x; bz = z; t = f; } }
  const tx = t ? t.fl.pos.x : 0, tz = t ? t.fl.pos.z : 0; spawn(pl, new THREE.Vector3(bx, t ? Math.max(y(bx, bz), t.fl.pos.y + 150) : y(bx, bz), bz), Math.atan2(tx - bx, -(tz - bz)));
}
const pack = pl => ({ id: pl.id, n: pl.name, a: pl.acId, tm: pl.team, p: pl.fl.pos.toArray().map(v => +v.toFixed(1)), q: pl.fl.q.toArray().map(v => +v.toFixed(4)), v: pl.fl.vel.toArray().map(v => +v.toFixed(1)), b: pl.fl.boost ? 1 : 0, hp: Math.round(pl.hp), f: pl.firing ? 1 : 0, d: pl.dead ? 1 : 0, k: pl.kills, ms: pl.msl, sc: Math.round(worth(pl)) });
function applyState(s) {
  if (s.id === S.myId) return;
  let pl = S.planes.find(p => p.id === s.id);
  if (pl && pl.acId !== s.a) { removePlane(pl); pl = null; }
  if (!pl) pl = createPlane({ id: s.id, name: s.n, acId: s.a, team: s.tm, kind: 'remote' });
  pl.team = s.tm; pl.name = s.n; pl.ace = s.n.startsWith('ACE '); pl.kills = s.k; pl.sc = s.sc; pl.hp = s.hp; pl.firing = !!s.f; pl.fl.boost = !!s.b;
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
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n != null && !e.repeat) pickUp(n);
    if (S.mode === 'dead' && !e.repeat && (e.code === 'Space' || e.code === 'Enter') && S.deadT > 0.9) S.deadT = 99;
    if (easy() && e.code === 'KeyQ' && !e.repeat) barrelRoll();
    if (e.code === 'KeyC') S.view = (S.view + 1) % 3;
    if (e.code === 'KeyF') dropFlares(S.me);
    if (e.code === 'KeyR') fireMissile(S.me);
    if (e.code === 'KeyH') ui.querySelector('.keys')?.classList.toggle('show');
    if (e.code === 'KeyM') { audio.setMuted(!audio.muted); toast(audio.muted ? 'Sound off' : 'Sound on'); }
    if ((e.code === 'Escape' || e.code === 'KeyP') && S.mode === 'fly') pause();
  } else if (S.mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
  else if (S.mode === 'menu') { if (e.code === 'Enter') joinWorld(); if (e.code === 'ArrowLeft') S.cycle(-1); if (e.code === 'ArrowRight') S.cycle(1); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; });
canvas.addEventListener('mousedown', e => {
  if (S.mode === 'dead' && S.deadT > 0.9) { S.deadT = 99; return; }
  if (S.mode !== 'fly') return;
  if (!easy() && !mouse.locked && SET.mouseAim) { lockMouse(); return; }
  if (e.button === 0) mouse.l = true;
  if (e.button === 2) { mouse.r = true; fireMissile(S.me); }
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  mouse.locked = document.pointerLockElement === canvas;
  if (!mouse.locked && S.mode === 'fly' && SET.mouseAim && !easy() && !lockGrace) pause();
});
let lockGrace = false;
function lockMouse() { if (easy()) { audio.start(); return; } if (!SET.mouseAim) return; try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch {} audio.start(); }
addEventListener('mousemove', e => {
  // easy: how far the pointer sits from the middle of the screen is how hard you turn
  if (easy() && S.mode === 'fly') { const h = stage.clientHeight; S.mx = (e.clientX - stage.clientWidth / 2) / (h * 0.34); S.my = (e.clientY - h / 2) / (h * 0.34); S.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (S.moved > 14 && !steerKeys()) S.src = 'mouse'; return; }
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
  missiles.fire(pl, tgt, true); if (pl === S.me && S.run?.have.twin) setTimeout(() => { if (!pl.dead && S.game && !tgt.dead) missiles.fire(pl, tgt, true); }, 160);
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

// ---------------------------------------------------------------- simulation
const STEP = 1 / 60;
let acc = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const lead = { point: new THREE.Vector3(), t: 0, ok: false };

const steerKeys = () => keys.KeyA || keys.KeyD || keys.KeyW || keys.KeyS || keys.ArrowLeft || keys.ArrowRight || keys.ArrowUp || keys.ArrowDown;
function barrelRoll() { const me = S.me; if (!me || me.dead || S.rollCd > 0 || !me.fl.ez) return; S.rollCd = 3.5; S.dodge = 0.75; me.fl.ez.roll = (me.ez?.x || 0) < 0 ? -6.283 : 6.283; for (const m of missiles.list) if (m.target === me && m.pos.distanceTo(me.fl.pos) < 1100) m.target = null; audio.flare(); S.shake = Math.max(S.shake, 0.4); }
const _g = { yaw: 0, pitch: 0, k: 0, sharp: 1, speed: null, height: null };
// Easy flying: pointer, keys or stick say where to go; the nose drifts onto enemies near it, and holding E
// hands the jet over to a chase that sits behind whoever you were looking at.
function easyControls(dt) {
  const me = S.me, fl = me.fl, pd = Pad, kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); let ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); if (!SET.invert) ky = -ky;
  let x = 0, y = 0; const cv = (v, d) => { const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - d) / (1 - d)), 1.45); };
  if (kx || ky) { S.src = 'keys'; S.moved = 0; x = kx; y = ky * 0.8; } else if (pd.on && (pd.lx || pd.ly)) { S.src = 'pad'; x = cv(pd.lx, 0.02); y = cv(pd.ly, 0.02) * (SET.invert ? 1 : -1); } else if (S.src === 'mouse') { x = cv(S.mx, 0.07); y = -cv(S.my, 0.07) * (SET.invMouse ? -1 : 1); }
  if (S.src === 'keys') { const e = me.ez || { x: 0, y: 0 }; x = e.x + (x - e.x) * Math.min(1, dt * 7); y = e.y + (y - e.y) * Math.min(1, dt * 7); }
  me.ez = { x, y }; S.rollCd = Math.max(0, S.rollCd - dt); S.dodge = Math.max(0, S.dodge - dt);
  // chase
  const hold = keys.KeyE || pd.b[2]; if (hold && !S.chase && S.chaseE > 0.6 && !S.chaseWait) { let t = S.gunTarget || S.lockTarget; if (!t) { let bd = 4200; for (const p of S.planes) if (!p.dead && p.team !== me.team && p.kind !== 'preview') { const d = p.fl.pos.distanceTo(fl.pos); if (d < bd) { bd = d; t = p; } } } if (t) { S.chase = true; S.chaseT = t; audio.blip(660, 0.12, 0.08); } else if (!S.toldFar) { S.toldFar = S.t; toast('Nobody close enough to chase'); } }
  if (!hold) S.chaseWait = false; if (S.chase && (!hold || S.chaseT.dead || S.chaseE <= 0)) { if (S.chaseE <= 0) S.chaseWait = true; S.chase = false; } S.chaseE = S.chase ? Math.max(0, S.chaseE - dt) : Math.min(S.chaseMax, S.chaseE + dt * 0.55);
  const t = S.chase ? S.chaseT : S.gunTarget; _g.k = 0; _g.sharp = 1; _g.speed = null; _g.height = world.height;
  if (t && !t.dead) {
    const d = t.fl.pos.distanceTo(fl.pos); if (S.chase) { solveLead(fl.pos, fl.vel, me.ac.gun.vel, t.fl.pos, t.fl.vel, lead); _a.copy(lead.ok && d < 1500 ? lead.point : t.fl.pos); } else _a.copy(S.leadOk ? S.lead : t.fl.pos);
    _a.sub(fl.pos).normalize(); const ang = fl.fwd(_b).angleTo(_a); _g.yaw = Math.atan2(_a.x, -_a.z); _g.pitch = Math.asin(THREE.MathUtils.clamp(_a.y, -1, 1));
    if (S.chase) { _g.k = 1; _g.sharp = 2; _g.speed = d > 1000 ? me.ac.speed.boost : THREE.MathUtils.clamp(t.fl.speed + (d - 270) * 0.45, me.ac.speed.min * 1.1, me.ac.speed.boost); }
    else if (SET.assist && ang < 0.34 && d < 1700) _g.k = (me.firing ? 0.92 : 0.6) * (1 - ang / 0.34 * 0.6);
  }
  fl.boost = !!(keys.ShiftLeft || keys.ShiftRight || pd.b[0]) && !S.chase; fl.brake = !!(keys.KeyZ || keys.ControlLeft || pd.b[1]) && !fl.boost;
  const R = Math.hypot(fl.pos.x, fl.pos.z); S.outOfBounds = R > 9000; if (R > 10200) { _g.k = 1; _g.yaw = Math.atan2(-fl.pos.x, fl.pos.z); _g.pitch = 0; _g.sharp = 1.4; }
  // flares go by themselves when one gets close
  const inc = missiles.incoming(me); if (inc && inc.d < 620 && me.flares > 0 && S.t - (S.flT || -9) > 1.6) { S.flT = S.t; dropFlares(me); }
  tips(dt, x, y, t);
}
// first flight: one thing at a time, and only until you've done it
const TIPS = [['Point where you want to go and the jet follows', 'Move the mouse, or use WASD'], ['Hold E to chase the nearest enemy', 'The jet flies itself while the bar lasts'], ['When they\'re inside the circle, shoot', 'Hold click or Space'], ['It says LOCK? Fire a missile', 'Right click or R']];
function tips(dt, x, y, t) {
  const el = hudEls?.tip; if (!el) return; if (S.tip >= TIPS.length) { if (el.innerHTML) el.innerHTML = ''; return; } const i = S.tip; if (i === 0 && (x || y)) S.tipK += dt / 2.5; if (i === 1 && S.chase) S.tipK += dt / 1.3; if (i === 2 && S.me.firing && t) S.tipK += dt / 0.8; if (i === 3 && (S.me.msl < S.me.ac.msl.n || S.game.t > 90)) S.tipK = 1;
  el.style.visibility = i === 3 && !(S.lockT >= 1) ? 'hidden' : '';
  if (S.tipI !== i) { S.tipI = i; el.innerHTML = `<b>${TIPS[i][0]}</b><span>${TIPS[i][1]}</span><i><u></u></i>`; } el.lastChild.firstChild.style.width = Math.min(1, S.tipK) * 100 + '%'; if (S.tipK >= 1) { S.tip++; S.tipK = 0; localStorage.setItem('sky3_tip', S.tip); audio.blip(1175, 0.15, 0.08); }
}

function playerControls(dt) {
  if (easy()) return easyControls(dt);
  const me = S.me, fl = me.fl;
  const up = keys.KeyW || keys.ArrowUp, dn = keys.KeyS || keys.ArrowDown;
  let kp = (dn ? 1 : 0) - (up ? 1 : 0); if (!SET.invert) kp = -kp;
  const kr = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const ky = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
  const manual = kp !== 0 || kr !== 0;
  if (manual) S.manualT = S.t;
  const c = me.ctrl;
  const pd = Pad;
  if (pd.on && (pd.lx || pd.ly || !mouse.locked)) {
    // stick: left stick flies, pull back = nose up unless pitch isn't inverted
    const k = 1 - Math.exp(-dt * 10), cv = v => Math.sign(v) * Math.pow(Math.abs(v), 1.5), bank = fl.bank(), kr2 = cv(pd.lx);
    let roll = kr2, pull = 0; if (Math.abs(kr2) > 0.05) { roll = THREE.MathUtils.clamp((kr2 * 1.3 - bank) * 2.4, -1, 1); if (Math.abs(bank) < 1.6) pull = Math.abs(Math.sin(bank)) * 0.6 * Math.abs(kr2); }
    c.pitch += (THREE.MathUtils.clamp(cv(pd.ly) * (SET.invert ? 1 : -1) + pull, -1, 1) - c.pitch) * k; c.roll += (roll - c.roll) * k; c.yaw += (pd.rx * 0.8 - c.yaw) * k; setAimFromNose(); updateAimDir();
  } else if (SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35) {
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
  fl.boost = !!(keys.ShiftLeft || keys.ShiftRight || pd.b[0]);
  fl.brake = !!(keys.KeyZ || keys.ControlLeft || pd.b[1]) && !fl.boost;
  fl.throttle = 0.62;
  // keep the player inside the arena: past the edge the jet steers itself back in
  const R = Math.hypot(fl.pos.x, fl.pos.z);
  S.outOfBounds = R > 9500;
  if (R > 11500) steerTo(fl, _a.set(-fl.pos.x, 0, -fl.pos.z).normalize(), c, 1);
  if (fl.pos.y > 8500) c.pitch = Math.min(c.pitch, -0.3);
}

function targeting(dt) {
  const me = S.me, fl = me.fl, fwd = fl.fwd(_a);
  // missile lock: the enemy nearest the nose inside the seeker cone
  const E = easy(); let best = null, ba = E ? 0.62 : MSL.lockCone, gunBest = null, ga = 0.45;
  for (const p of S.planes) {
    if (p.dead || p.team === me.team || p === me) continue;
    const d = p.fl.pos.distanceTo(fl.pos), dir = _b.copy(p.fl.pos).sub(fl.pos).normalize(), ang = fwd.angleTo(dir);
    if (d < MSL.lockRange && d > 250 && ang < ba) { ba = ang; best = p; }
    if (d < 1600 && ang < ga) { ga = ang; gunBest = p; }
  }
  if (best !== S.lockTarget) { S.lockTarget = best; S.lockT = 0; }
  if (best && me.msl > 0) { const was = S.lockT; S.lockT = Math.min(1.2, S.lockT + dt / (E ? 0.65 : MSL.lockTime)); if (was < 1 && S.lockT >= 1) audio.blip(1760, 0.12, 0.1); } else S.lockT = 0;
  S.gunTarget = gunBest; S.leadOk = false;
  if (gunBest) { solveLead(fl.pos, fl.vel, me.ac.gun.vel, gunBest.fl.pos, gunBest.fl.vel, lead); if (lead.ok) { S.lead.copy(lead.point); S.leadOk = true; } }
}

function simulate(dt) {
  S.t += dt;
  const me = S.me;
  if (me && !me.dead && S.mode === 'fly') { playerControls(dt); targeting(dt); }
  else if (me && !me.dead && S.mode === 'paused') { me.fl.boost = me.fl.brake = false; Object.assign(me.ctrl, { pitch: THREE.MathUtils.clamp(-me.fl.pitchAngle() * 2 + (me.fl.pos.y < 1800 ? 0.3 : 0), -0.6, 0.6), roll: THREE.MathUtils.clamp(-me.fl.bank() * 1.5, -1, 1), yaw: 0 }); }
  if (me && !me.dead && S.autopilot) { if (!S.ap) { S.ap = new Pilot(me, 0.95); S.ap.fearless = true; me.fl.speedK = 1; } S.ap.update(dt, { planes: S.planes, world, missiles, flare: dropFlares, canShoot: true }); Object.assign(me.ctrl, S.ap.out); if (S.ap.wantMissile && S.lockT >= 1) fireMissile(me); }
  if (me) { me.safe = Math.max(0, (me.safe || 0) - dt); if (me.maxSh && me.sh < me.maxSh && S.t - (me.hitAt || -99) > 6 && !me.dead) me.sh = Math.min(me.maxSh, me.sh + dt * 14); }
  // turret upgrade: shoots at whoever is closest, whatever you're doing
  if (me && !me.dead && S.run?.have.turret) { S.turT = (S.turT || 0) - dt; if (S.turT <= 0) { S.turT = 0.15 / S.run.have.turret; let t = null, bd = 900; for (const p of S.planes) if (!p.dead && p.team !== me.team && p.kind !== 'preview') { const d = p.fl.pos.distanceTo(me.fl.pos); if (d < bd) { bd = d; t = p; } } if (t) { solveLead(me.fl.pos, _c.set(0, 0, 0), 1100, t.fl.pos, t.fl.vel, lead); if (lead.ok) guns.shot(me, me.fl.pos, lead.point, me.ac.gun.dmg * 1.3, 2); } } }
  if (me && S.run) { const r = field.step(dt, me, 260 * (1 + (S.run.have.mag || 0))); if (r.got) { points(5 * r.got); gainXP(12 * r.got); me.hp = Math.min(me.ac.hp, me.hp + 3 * r.got); audio.blip(1320 + Math.random() * 260, 0.07, 0.05); } if (r.ring) { const R = S.run; R.chain = S.t - R.chainT < 11 ? R.chain + 1 : 1; R.chainT = S.t; points(20 * R.chain); gainXP(22 + 6 * R.chain); addXP(10); S.chaseE = S.chaseMax; me.fl.speed = Math.max(me.fl.speed, me.ac.speed.boost); S.ringK = 1; toast(R.chain > 1 ? `Ring x${R.chain}  +${20 * R.chain}` : 'Ring  +20'); audio.blip(700 * 2 ** (Math.min(12, R.chain * 2) / 12), 0.25, 0.1); } }
  const ctx = { planes: S.planes, world, missiles, flare: dropFlares, canShoot: true, playerBias: 0.85, maxOn: dda() < 0.35 ? 1 : 2, soft: 1 - dda() };
  // out of the fight for a few seconds = the hull patches itself up
  if (me && !me.dead && S.t - (me.hitAt || -99) > (easy() ? 4.5 : 8) && me.hp < me.ac.hp) me.hp = Math.min(me.ac.hp, me.hp + dt * (easy() ? 11 : 6));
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
    if (pl === me && easy() && !S.autopilot) { if (S.mode === 'fly') pl.fl.easy(dt, pl.ez?.x || 0, pl.ez?.y || 0, _g); else { _g.k = 0; _g.speed = null; _g.sharp = 1; pl.fl.easy(dt, 0, 0, _g); } } else pl.fl.step(dt, pl.ctrl);
    // firing
    const shooting = pl === me ? (keys.Space || mouse.l || Pad.rt > 0.4 || (S.autopilot && S.ap?.firing)) && S.mode === 'fly' : pl.pilot?.firing;
    pl.firing = !!shooting && pl.overheat <= 0;
    if (pl.firing) {
      const auto = pl === me && S.autopilot && S.ap?.firing;
      const assist = pl === me && !auto ? (SET.assist && S.leadOk && S.gunTarget && pl.fl.fwd(_a).angleTo(_b.copy(S.lead).sub(pl.fl.pos).normalize()) < (easy() ? 0.17 : 0.09) ? S.lead : null) : (auto ? S.ap.leadPt : pl.pilot?.firing ? pl.pilot.leadPt : null);
      const n = guns.trigger(pl, dt, { real: true, assist, assistK: pl === me && !auto ? (easy() ? 1 : 0.92) : 1, colour: pl === me ? 2 : pl.team === me?.team ? 0 : 1 });
      if (n && pl === me) { for (let i = 0; i < n; i++) audio.gun(pl.ac.gun.dmg > 5 ? 30 : 20); S.shake = Math.max(S.shake, 0.12); }
      else if (n && Math.random() < 0.3) { const d = camera.position.distanceTo(pl.fl.pos); if (d < 1500) audio.gun(pl.ac.gun.dmg > 5 ? 30 : 20, Math.min(0.6, 200 / (d + 50))); }
    }
    // missiles + flares trickle back
    if (pl.msl < pl.ac.msl.n) { pl.mslReload -= dt; if (pl.mslReload <= 0) { pl.msl++; pl.mslReload = pl.msl < pl.ac.msl.n ? pl.ac.msl.reload : 0; const r = pl.vis.missiles.find(m => !m.visible); if (r) r.visible = true; } }
    if (pl.flares < pl.ac.flares) { pl.flareRe -= dt; if (pl.flareRe <= 0) { pl.flares++; pl.flareRe = 6; } }
    // ground
    const gh = Math.max(0, world.height(pl.fl.pos.x, pl.fl.pos.z));
    if (pl.fl.pos.y < gh + 2) { pl.fl.pos.y = gh + 1.5; pl.hp = 0; kill(pl, pl.lastHit, 'crash'); }
  }
  guns.update(dt, S.planes, camera, me);
  missiles.update(dt);
  // game flow
  const G = S.game;
  if (G && S.mode !== 'menu') {
    G.t += dt;
    G.bestStreak = Math.max(G.bestStreak, G.streak);
    if (S.host) {
      for (const p of S.planes) if (p.kind === 'bot' && p.dead && p.deadT > 3) respawnTeam(p);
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
    if (!v.broken.length) { const d2 = camera.position.distanceToSquared(fl.pos), z = 70 / camera.fov; v.show(pl.kind === 'me' || pl.kind === 'preview' || d2 < (Q.level === 'low' ? 130 * 130 : 240 * 240) * z * z ? 'near' : 'far'); }
    if (pl.dead) {
      if (pl.deadT > 0.05 && v.root.visible && pl.impactV) {
        const hit = crash.impact(fl.pos, pl.impactV, pl.ac.radius > 9 ? 1.3 : 1);
        audio.boom(camera.position.distanceTo(fl.pos), hit === 'water' ? 0.8 : 2);
        v.root.visible = false;
      }
      // burning wreck on the way down
      pl.smokeT -= dt;
      if (v.root.visible) { const q = _a.set(0, 0, pl.ac.len * 0.3).applyQuaternion(fl.q).add(fl.pos), n = 4; for (let i = 0; i < n; i++) { _b.copy(q).addScaledVector(fl.vel, -dt * (i + Math.random()) / n); fx.emit(_b, null, { size: 5 + Math.random() * 3, life: 3, grow: 8, r: 0.13, g: 0.12, b: 0.11, a: 0.5 }); if (i & 1) fx.emit(_b, null, { size: 4, life: 0.5, grow: 6, r: 2.4, g: 1.1, b: 0.3, a: 0.8, fire: true }); } }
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
      pl.tipT = 0;
      const n = camera.position.distanceToSquared(fl.pos) < 700 * 700 ? 4 : 1;   // several puffs per frame so the trail is a line, not beads
      for (const t of v.tips) { _c.copy(t).applyMatrix4(v.root.matrixWorld); for (let i = 0; i < n; i++) fx.emit(_b.copy(_c).addScaledVector(fl.vel, -dt * i / n), null, { size: 0.7 + (fl.g - 4) * 0.16, life: 0.55, grow: 1.5, r: 0.95, g: 0.97, b: 1, a: Math.min(0.5, (fl.g - 4) * 0.12) }); }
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
    const p = S.preview.fl.pos, a = 3.75 + Math.sin(S.t * 0.12) * 0.55, d = S.preview.ac.len * 1.15 + 4;
    camera.up.set(0, 1, 0); camera.position.set(p.x + Math.sin(a) * d, p.y + d * 0.2, p.z + Math.cos(a) * d);
    camera.lookAt(p.x - d * 0.3 * Math.cos(a), p.y - 0.5, p.z + d * 0.3 * Math.sin(a)); fov = 50;
  } else if (me && me.dead) {
    // watch your wreck go in, then orbit the crash site
    // your wreck first, then whoever got you
    const p = me.fl.pos, a = S.t * 0.25, d = 90, kl = S.killer && !S.killer.dead && S.deadT > 1.9 ? S.killer : null;
    if (kl) { const f = kl.fl.fwd(_b); _a.copy(kl.fl.pos).addScaledVector(f, -kl.ac.len * 1.5).add(_c.set(0, 6, 0)); if (camera.position.distanceTo(kl.fl.pos) > 150) camera.position.copy(_a); else camera.position.lerp(_a, 1 - Math.exp(-dt * 8)); camera.up.set(0, 1, 0); camera.lookAt(_c.copy(kl.fl.pos).addScaledVector(f, 30)); }
    else { _a.set(p.x + Math.sin(a) * d, Math.max(p.y + 35, Math.max(0, world.height(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)) + 25), p.z + Math.cos(a) * d); camera.up.set(0, 1, 0); if (camera.position.distanceTo(p) > 400) camera.position.copy(_a); else camera.position.lerp(_a, 1 - Math.exp(-dt * 2)); camera.lookAt(p); }
  } else if (me) {
    const fl = me.fl, len = me.ac.len;
    const aiming = SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35, ez = easy() && fl.ez;
    if (ez) { // level horizon, a little lean, looking slightly into the turn
      const e = fl.ez; if (S.cy == null) { S.cy = e.yaw; S.cp = e.pit; } let dy = e.yaw + (e.yr || 0) * 0.16 - S.cy; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); S.cy += dy * (1 - Math.exp(-dt * 5.5)); S.cp += (e.pit * 0.92 - S.cp) * (1 - Math.exp(-dt * 5)); S.camQ.setFromEuler(_e.set(S.cp, -S.cy, -e.bk * 0.16, 'YXZ'));
    } else {
    // desired camera orientation: along the aim direction (mouse aim, level horizon) or the jet's own
    if (aiming) { _m4.lookAt(_a.set(0, 0, 0), aimDir, _b.set(0, 1, 0)); _cq.setFromRotationMatrix(_m4); }
    else _cq.copy(fl.q);
    S.camQ.slerp(_cq, 1 - Math.exp(-dt * (aiming ? 14 : 6))); }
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
    fov = 70 + (fl.boost || S.chase ? 7 : 0) + (S.ringK = Math.max(0, (S.ringK || 0) - dt)) * 12 + Math.max(0, fl.speed - me.ac.speed.cruise) * 0.03;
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
    <div class="sbar"><b class="ta">0</b><div class="lane a"><i></i></div><span class="goal">${ROUND_KILLS}</span><div class="lane b"><i></i></div><b class="tb">0</b></div><div class="tb-sub"></div>
    <div class="feed"></div><div class="banner"></div><div class="kcam"></div><div class="board"></div><div class="tops"></div><div class="tip"></div><div class="pick"></div>
    <div class="lvb"><b>1</b><i><u></u></i><span></span></div>
    <div class="keys">${controlsHTML()}</div>
    <div class="hint">H controls · Tab scores · Esc pause</div>`;
  hudEls = { sa: ui.querySelector('.ta'), sb: ui.querySelector('.tb'), la: ui.querySelector('.lane.a i'), lb: ui.querySelector('.lane.b i'), kcam: ui.querySelector('.kcam'), tops: ui.querySelector('.tops'), tip: ui.querySelector('.tip'), pick: ui.querySelector('.pick'), lb1: ui.querySelector('.lvb b'), lbu: ui.querySelector('.lvb u'), lbs: ui.querySelector('.lvb span'), board: ui.querySelector('.board'), sub: ui.querySelector('.tb-sub'), feed: ui.querySelector('.feed'), banner: ui.querySelector('.banner') };
  S.tipI = -1; drawOffer(); if (!easy() && !localStorage.getItem('sky2_seen')) { ui.querySelector('.keys').classList.add('show'); localStorage.setItem('sky2_seen', '1'); setTimeout(() => ui.querySelector('.keys')?.classList.remove('show'), 9000); }
}
function controlsHTML() {
  if (easy()) return `<h3>Controls</h3>
    <div><kbd>Mouse</kbd> point where you want to go</div>
    <div>or <kbd>A</kbd><kbd>D</kbd> turn, <kbd>${SET.invert ? 'S' : 'W'}</kbd> climb, <kbd>${SET.invert ? 'W' : 'S'}</kbd> dive</div>
    <div><kbd>Click</kbd> or <kbd>Space</kbd> shoot · <kbd>R</kbd> or right click missile</div>
    <div><kbd>E</kbd> hold to chase an enemy</div>
    <div><kbd>Shift</kbd> go fast · <kbd>Q</kbd> roll out of the way</div>
    <div><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> pick an upgrade · <kbd>C</kbd> camera</div>
    <div>Controller: stick to fly, <kbd>RT</kbd> guns, <kbd>RB</kbd> missile, <kbd>X</kbd> chase, <kbd>A</kbd> fast</div>`;
  return `<h3>Controls</h3>
    <div><kbd>Mouse</kbd> point where you want to fly (mouse aim)</div>
    <div><kbd>${SET.invert ? 'S' : 'W'}</kbd>/<kbd>${SET.invert ? 'W' : 'S'}</kbd> nose up / down${SET.invert ? ' (inverted, like a real stick)' : ''}</div>
    <div><kbd>A</kbd>/<kbd>D</kbd> roll + turn · <kbd>Q</kbd>/<kbd>E</kbd> rudder</div>
    <div><kbd>Shift</kbd> afterburner · <kbd>Z</kbd> airbrake</div>
    <div><kbd>Left click</kbd>/<kbd>Space</kbd> guns · <kbd>Right click</kbd>/<kbd>R</kbd> missile (when LOCK)</div>
    <div><kbd>F</kbd> flares · <kbd>C</kbd> camera · <kbd>X</kbd>/wheel zoom · <kbd>M</kbd> mute</div>
    <div>Controller: left stick fly · <kbd>RT</kbd> guns · <kbd>RB</kbd> missile · <kbd>LB</kbd> flares · <kbd>A</kbd> burner</div>`;
}
function feed(html) { html = html.replace(/ \(bot\)/g, ''); S.feed.push({ html, t: 6 }); if (S.feed.length > 5) S.feed.shift(); if (hudEls) hudEls.feed.innerHTML = S.feed.map(f => `<div>${f.html}</div>`).join(''); }
let banTimer = 0;
function banner(text, color = '#fff', sub = '') {
  if (!hudEls) return; const b = hudEls.banner;
  b.innerHTML = `${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}`; b.style.color = color; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(banTimer); banTimer = setTimeout(() => b.classList.remove('show'), 2600);
}
function updateDom(dt) {
  if (!hudEls || !S.game) return;
  const G = S.game;
  let f = false; for (const x of S.feed) { x.t -= dt; if (x.t <= 0) f = true; } if (f) { S.feed = S.feed.filter(x => x.t > 0); hudEls.feed.innerHTML = S.feed.map(x => `<div>${x.html}</div>`).join(''); }
  const T = G.teamScore, me = S.me;
  if (G.sig !== T.a + '|' + T.b) { G.sig = T.a + '|' + T.b; hudEls.sa.textContent = T.a; hudEls.sb.textContent = T.b; hudEls.la.style.width = T.a / ROUND_KILLS * 100 + '%'; hudEls.lb.style.width = T.b / ROUND_KILLS * 100 + '%'; }
  const n = S.planes.reduce((c, p) => c + (p.kind === 'me' || (p.kind === 'remote' && !/\(bot\)$/.test(p.name)) ? 1 : 0), 0);
  const sub = S.outOfBounds ? '' : `${n > 1 ? n + ' pilots online · ' : ''}${G.kills} kill${G.kills === 1 ? '' : 's'}${G.streak > 2 ? ' · streak ' + G.streak : ''}`;
  if (hudEls.subT !== sub) hudEls.sub.textContent = hudEls.subT = sub;
  const R = S.run; if (R) {
    const q = R.xp / need(R.lvl); if (hudEls.xq !== q) { hudEls.xq = q; hudEls.lbu.style.width = q * 100 + '%'; } if (hudEls.lvN !== R.lvl) { hudEls.lvN = R.lvl; hudEls.lb1.textContent = R.lvl; } const b = best('skyfront_flight'), st = fmt(R.score) + (b ? ` · best ${fmt(Math.max(b, R.score))}` : ''); if (hudEls.scT !== st) hudEls.lbs.textContent = hudEls.scT = st;
    if ((hudEls.tpT = (hudEls.tpT || 0) - dt) <= 0) { hudEls.tpT = 0.7; S.top = S.planes.filter(p => p.kind !== 'preview' && !p.dead && worth(p) > 0).sort((a, b) => worth(b) - worth(a)); const i = S.top.indexOf(me), l = S.top.slice(0, 3); if (i > 2) l.push(me); hudEls.tops.innerHTML = l.map(p => `<div class="${p === me ? 'me' : p.team === me?.team ? 'fr' : 'en'}"><em>${S.top.indexOf(p) + 1}</em>${esc(p.name.replace(' (bot)', '').replace('ACE ', ''))}<b>${fmt(worth(p))}</b></div>`).join(''); }
  }
  const FR = me?.dead && S.run?.res ? `<div class="fres"><b>${fmt(S.run.score)}</b><span>${S.run.res.fresh ? (S.run.res.first ? 'points on your first flight' : 'New best flight') : `points · ${best('skyfront_flight') - S.run.score < best('skyfront_flight') * 0.15 ? 'so close, ' + fmt(best('skyfront_flight') - S.run.score) + ' off your best' : 'your best is ' + fmt(best('skyfront_flight'))}`}</span>${S.run.next.length ? `<span>You keep ${S.run.next.length} of ${S.run.order.length} upgrades</span>` : ''}</div>` : '';
  const kc = me?.dead ? `${S.killer ? `<small>SHOT DOWN BY</small><b style="color:${TEAM[S.killer.team].color}">${esc(S.killer.name)}</b><span>${esc(S.killer.ac.name)} · ${Math.max(1, Math.round(S.killer.hp / S.killer.ac.hp * 100))}% hull left</span>` : '<small>YOU WENT DOWN</small><b>Watch the ground</b>'}${FR}<em>Back in ${Math.max(1, Math.ceil(4.2 - S.deadT))} · Space to go now</em>` : '';
  if (hudEls.kcT !== kc) { hudEls.kcam.innerHTML = hudEls.kcT = kc; hudEls.kcam.classList.toggle('on', !!kc); }
  const show = !!keys.Tab || Pad.b[8] || S.t < (G.boardTill || 0); if (show !== hudEls.bOn) { hudEls.bOn = show; hudEls.board.classList.toggle('on', show); hudEls.bT = 0; }
  if (show && (hudEls.bT -= dt) <= 0) { hudEls.bT = 0.5; hudEls.board.innerHTML = boardHTML(); }
}
function boardHTML() {
  const col = t => `<div class="bc"><h3 style="color:${TEAM[t].color}">${TEAM[t].name} <span>${S.game.teamScore[t]}</span></h3>${S.planes.filter(p => p.team === t).sort((x, y) => y.kills - x.kills).map(p => `<div class="br ${p === S.me ? 'me' : ''}"><span>${esc(p.name.replace(' (bot)', ''))}${/\(bot\)$/.test(p.name) ? '<small>bot</small>' : ''}</span><i>${p.ac.short}</i><b>${p.kills}</b><u>${p.deaths}</u></div>`).join('')}</div>`;
  return `<div class="bh"><b>${S.game.won ? `${TEAM[S.game.won].name.toUpperCase()} TAKES THE ROUND` : 'SCORES'}</b><span>First side to ${ROUND_KILLS} takes the round · kills / losses</span></div><div class="bcs">${col('a')}${col('b')}</div>`;
}

// ---------------------------------------------------------------- screens
const SETTINGS = () => `
  <div class="fly2"><button data-ez="1" class="${easy() ? 'on' : ''}"><b>Easy</b><span>Point and go. Can't crash or stall</span></button><button data-ez="0" class="${easy() ? '' : 'on'}"><b>Pro</b><span>Full stick, loops and all</span></button></div>
  ${easy() ? '' : `<label>Mouse aim<input type="checkbox" data-s="mouseAim" ${SET.mouseAim ? 'checked' : ''}></label>`}
  <label>Aim assist<input type="checkbox" data-s="assist" ${SET.assist ? 'checked' : ''}></label>
  <label>Pull back (S) to climb<input type="checkbox" data-s="invert" ${SET.invert ? 'checked' : ''}></label>
  <label>Invert mouse<input type="checkbox" data-s="invMouse" ${SET.invMouse ? 'checked' : ''}></label>
  ${easy() ? '' : `<label>Mouse speed<input type="range" data-s="sens" min="0.4" max="2.5" step="0.1" value="${SET.sens}"></label>`}
  <label>Tracers<span class="trc">${Object.entries(TRACERS).map(([k, c]) => { const ok = k === 'amber' || hasUnlock('skyfront', k); return `<button data-tr="${k}" class="${SET.tracer === k ? 'on' : ''} ${ok ? '' : 'lk'}" title="${ok ? k : 'Level ' + levelFor('skyfront', k)}" style="background:rgb(${c.map(v => Math.min(255, v * 130 + 25 | 0)).join()})"></button>`; }).join('')}</span></label>
  <label>Graphics<select data-s="q">${['auto', 'low', 'medium', 'high'].map(q => `<option ${getQualityName() === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>`;
function wireSettings(el) {
  el.querySelectorAll('[data-ez]').forEach(b => b.onclick = () => { SET.easy = b.dataset.ez === '1'; saveSet(); const box = b.closest('.set'); box.innerHTML = SETTINGS(); wireSettings(box); ui.querySelectorAll('.keys').forEach(x => x.innerHTML = controlsHTML()); if (S.me) { S.me.fl.ez = null; applyUps(); setAimFromNose(); } });
  el.querySelectorAll('[data-tr]').forEach(b => b.onclick = e => { e.preventDefault(); const k = b.dataset.tr; if (k !== 'amber' && !hasUnlock('skyfront', k)) { toast(`Unlocks at level ${levelFor('skyfront', k)}`); return; } SET.tracer = k; localStorage.setItem('sky3_tracer', k); guns.tint[2].setRGB(...TRACERS[k]); el.querySelectorAll('[data-tr]').forEach(x => x.classList.toggle('on', x === b)); });
  el.querySelectorAll('[data-s]').forEach(i => i.oninput = () => {
    const k = i.dataset.s; if (k === 'q') { setQuality(i.value); location.reload(); return; }
    SET[k] = i.type === 'checkbox' ? i.checked : +i.value; saveSet(); ui.querySelectorAll('.keys').forEach(x => x.innerHTML = controlsHTML());
  });
}
function showHangar() {
  document.body.classList.remove('sky-paused');
  S.mode = 'menu'; clearPlanes(); S.game = null; hudEls = null; shell.hide(false); Music.play('skyfront', 0.1);
  if (S.room) { S.room.close(); S.room = null; S.online = false; S.host = true; }
  if (document.pointerLockElement) document.exitPointerLock();
  setPreview(S.pick);
  const sd = Account.data.skyfront;
  ui.innerHTML = `
  <div class="hangar">
    <div class="ht"><h1>SKYFRONT</h1><p>Two sides, one sky, everyone in it.</p><div class="hs"><h4>Best flights</h4><div class="hsl"></div></div></div>
    <div class="acinfo"></div>
    <div class="side"><button class="lnk" data-p="set">Settings</button><button class="lnk" data-p="ctl">Controls</button>
      <div class="hpop set">${SETTINGS()}</div><div class="hpop ctl"><div class="keys inline">${controlsHTML()}</div></div></div>
    <div class="dock">
      <div class="acs">${ORDER.map(id => `<button class="ac ${id === S.pick ? 'on' : ''}" data-ac="${id}"><b>${AIRCRAFT[id].short}</b><span>${AIRCRAFT[id].role}</span></button>`).join('')}</div>
      <div class="career"><span><b>${fmt(sd.kills)}</b> kills</span><span><b>${sd.wins || 0}</b> rounds won</span><span><b>${fmt(best('skyfront_flight'))}</b> best flight</span></div>
      <button class="fly" id="fly">FLY</button>
    </div>
  </div>`;
  const info = () => {
    const a = AIRCRAFT[S.pick], st = a.stats;
    ui.querySelector('.acinfo').innerHTML = `<h2>${a.name}</h2><p>${a.blurb}</p>
      <div class="bars">${[['Speed', st.speed], ['Turn', st.turn], ['Armour', st.armour], ['Guns', st.guns]].map(([n, v]) => `<span>${n}</span><div><i style="width:${v * 100}%"></i></div>`).join('')}</div>
      <p class="arms">${a.gun.name}<br>${a.msl.n} × ${a.msl.name}</p>`;
  };
  info();
  const pick = id => { if (id === S.pick) return; S.pick = id; localStorage.setItem('sky_pick', id); ui.querySelectorAll('.ac').forEach(x => x.classList.toggle('on', x.dataset.ac === id)); info(); setPreview(id); };
  S.cycle = d => pick(ORDER[(ORDER.indexOf(S.pick) + d + ORDER.length) % ORDER.length]);
  ui.querySelectorAll('.ac').forEach(b => b.onclick = () => pick(b.dataset.ac));
  warmWrecks(); scoreTable(ui.querySelector('.hsl'), 'skyfront_flight', 0, 5); field.show(false);
  ui.querySelector('#fly').onclick = joinWorld; wireSettings(ui);
  ui.querySelectorAll('.lnk').forEach(b => b.onclick = () => ui.querySelectorAll('.hpop').forEach(p => p.classList.toggle('on', p.classList.contains(b.dataset.p) && !p.classList.contains('on'))));
}
// draw each jet's break-apart model once while you're in the hangar, so the first kill of a flight doesn't hitch
let warmed = false;
function warmWrecks() {
  if (warmed) return; warmed = true; const list = ORDER.flatMap(id => ['a', 'b'].map(t => [id, t])); let old = null;
  const next = () => { if (old) { scene.remove(old.root); old = null; } if (S.mode !== 'menu') { warmed = list.length === 0; return; } const q = list.shift(); if (!q) return; old = makePlane(q[0], q[1]); old.show('split'); old.root.position.copy(camera.position).addScaledVector(camera.getWorldDirection(_a), 9000); scene.add(old.root); setTimeout(next, 260); }; setTimeout(next, 900);
}
function setPreview(id) {
  if (S.preview) removePlane(S.preview);
  S.preview = createPlane({ id: 'preview', name: '', acId: id, team: 'a', kind: 'preview' });
  S.preview.fl.reset(new THREE.Vector3(-4300, 1050, 7400), 0.9, 0);
}
function pause() {
  if (S.mode !== 'fly') return;
  S.mode = 'paused'; mouse.l = false;
  const p = document.createElement('div'); p.className = 'pause';
  p.innerHTML = `<div class="pbox"><h2>Paused</h2><button class="fly" id="p-res">Resume</button>
    <div class="pcols"><div class="set">${SETTINGS()}</div><div class="keys inline">${controlsHTML()}</div></div>
    <button class="lnk" id="p-quit">Back to the hangar</button></div>`;
  ui.appendChild(p); shell.hide(false); document.body.classList.add('sky-paused');
  p.querySelector('#p-res').onclick = resume; wireSettings(p);
  p.querySelector('#p-quit').onclick = () => { endRun(); showHangar(); };
}
function resume() { ui.querySelector('.pause')?.remove(); document.body.classList.remove('sky-paused'); shell.hide(true); S.mode = 'fly'; lockGrace = true; lockMouse(); setTimeout(() => lockGrace = false, 600); if (hudEls) ui.querySelectorAll('.keys').forEach(x => x.innerHTML = controlsHTML()); }
function deathScreen() {
  // back in after a few seconds, on your team's side of the map
  if (S.deadT > 4.2) { S.mode = 'fly'; S.run = newRun(S.run.next); applyUps(); respawnTeam(S.me); drawOffer(); if (!S.run.kept) banner('BACK IN THE FIGHT', TEAM[S.me.team].color); mouse.l = false; }
}

// ---------------------------------------------------------------- loop
let last = performance.now();
// world simulation + networking, separate from drawing so it can keep running in a background tab
function step(dt) {
  if (S.mode !== 'paused' || S.online) {   // a shared world can't stop because one player opened the menu
    acc += dt; let n = 0;
    while (acc >= STEP && n < 8) { simulate(STEP); acc -= STEP; n++; }
    if (n === 8) acc = 0;
    if (S.mode === 'dead') { S.deadT += dt; deathScreen(); }
    S.hitT = Math.max(0, S.hitT - dt); S.killT = Math.max(0, S.killT - dt); S.dmgT = Math.max(0, S.dmgT - dt * 0.6);
    fx.update(dt); crash.update(dt);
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
  const t0 = performance.now(); const pd = Pad.poll();
  if (pd.on) { if (pd.hit[9]) S.mode === 'fly' ? pause() : S.mode === 'paused' ? resume() : 0; if (S.mode === 'fly' && S.me) { if (pd.hit[5]) fireMissile(S.me); if (pd.hit[4]) dropFlares(S.me); if (pd.hit[3]) S.view = (S.view + 1) % 3; } else if (S.mode === 'menu') { if (pd.hit[0]) joinWorld(); if (pd.hit[14]) S.cycle(-1); if (pd.hit[15]) S.cycle(1); } }
  S.slow = Math.max(0, (S.slow || 0) - dt);
  step(S.slow > 0 && !S.online ? dt * 0.4 : dt);
  updateCamera(dt); if (S.me) world.follow(S.me.fl.pos); else if (S.preview) world.follow(S.preview.fl.pos);
  guns.draw(camera); field.draw(camera, S.t); canvas.style.cursor = easy() && S.mode === 'fly' ? 'none' : ''; fx.mat.uniforms.sc.value = post.vh / (2 * Math.tan(camera.fov * Math.PI / 360));
  { const U = post.u, m = S.me; U.uSpeed.value += ((m && !m.dead && S.mode === 'fly' ? Math.max(0, (m.fl.speed - m.ac.speed.max * 0.9) / 130) * (m.fl.boost ? 1 : 0.5) : 0) - U.uSpeed.value) * Math.min(1, dt * 4); U.uHurt.value = m && !m.dead ? Math.min(1, S.dmgT * 0.8 + (m.hp < 30 ? 0.25 : 0)) : 0;
    S.musT = (S.musT || 0) - dt; if (S.musT <= 0 && S.mode === 'fly' && m) { const hot = S.gunTarget || S.lockTarget || S.dmgT > 0.1 || missiles.incoming(m); Music.intensity(hot ? 1 : 0.5); S.musT = hot ? 5 : 1; } }
  post.render(scene, camera); post.adapt(now - (S.lastN || now), performance.now() - t0); S.lastN = now;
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
  hud.draw({ easy: easy() ? { mx: S.mx, my: S.my, src: S.src, chase: S.chase ? S.chaseT : null, ck: S.chaseE / (S.chaseMax || 1), roll: S.rollCd } : null, camera, me, planes: S.planes, hidden: !flying || S.view === -1, mouseAim: SET.mouseAim && mouse.locked && S.t - S.manualT > 0.35, aimDir,
    lockTarget: S.lockTarget, lockT: S.lockT, gunTarget: S.gunTarget, lead: S.leadOk ? S.lead : null, hitT: S.hitT, killT: S.killT,
    warn, warnDir, terrainWarn, vs, missileList: missiles.list, outOfBounds: S.outOfBounds });
  const g = me && !me.dead && flying ? me.fl.g : 1; post.u.uFade.value = Math.min(0.35, Math.max(0, (g - 8) * 0.14));
  audio.set({ alive: flying && !me.dead && S.mode !== 'paused', throttle: me?.fl.boost ? 1 : 0.6, speed: me?.fl.speed || 0, boost: me?.fl.boost, g, lock: S.lockTarget && me?.msl > 0 ? (S.lockT >= 1 ? 2 : 1) : 0, warn });
  updateDom(dt);
}

// ---------------------------------------------------------------- boot
(async () => {
  world = await buildWorld(scene, renderer, Q);
  fx = new Particles(scene, Q.level === 'low' ? 5000 : 14000);
  crash = new Crash(scene, fx, world, camera);
  crash.onBoom = p => audio.boom(camera.position.distanceTo(p), 0.6);
  field = new Field(scene, fx, world); field.show(false);
  guns = new Guns(scene, fx, world); guns.onHit = (by, pl, dmg, p) => damage(by, pl, dmg, p, 'gun');
  missiles = new Missiles(scene, fx, world, crash);
  missiles.onHit = (by, pl, dmg, p) => damage(by, pl, dmg, p, 'msl');
  missiles.onSplash = m => { for (const p of S.planes) if (p !== m.target && !p.dead && p.team !== m.owner.team && p.kind !== 'preview' && p.fl.pos.distanceTo(m.pos) < 110 * m.owner.mod.boom) damage(m.owner, p, 55, m.pos, 'msl'); };
  missiles.onBoom = p => { audio.boom(camera.position.distanceTo(p), 1); crash.addShake(p, 0.5); };
  await loadJets();
  showHangar();
  requestAnimationFrame(frame);
  addEventListener('beforeunload', () => { if (S.game && S.mode !== 'menu') endRun(); });
})();

window.__sky = { get field() { return field; }, post, renderer, get world() { return world; }, pause, S, SET, keys, mouse, joinWorld, showHangar, camera, get crash() { return crash; }, get fx() { return fx; }, get guns() { return guns; }, get missiles() { return missiles; }, damage, aimDir, setAim: (y, p) => { S.aimYaw = y; S.aimPitch = p; } };
