// SKYFRONT: jet combat over a shared archipelago. Everyone who opens the game joins the same
// world (one well-known PeerJS room); bots fill the empty seats. War Thunder-style mouse aim.
import * as THREE from 'three';
import { mountHeader, esc, toast, coinToast } from '../../core/ui.js';
import { Account } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality, dropQuality, fpsWatch } from '../../core/quality.js';
import { AIRCRAFT, ORDER, TEAM, ROUND_SCORE, BASE_RESPAWN, MAX_PLANES, G } from './data.js';
import { Flight, steerTo } from './flight.js';
import { buildWorld, BASES } from './world.js';
import { loadJets, makePlane, animatePlane, Particles } from './planes.js';
import { Weapons, solveLead, predictImpact } from './weapons.js';
import { Brain } from './ai.js';
import { Crash } from './crash.js';
import { guardZoom, wheelStepper, isTrackpad, inputPickerHTML, bindInputPicker } from '../../core/input.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Skyfront', home: '../index.html' });
document.title = 'Skyfront · Physics Revision Hub';
const header = document.querySelector('header');

// ---------------------------------------------------------------- renderer
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);
let Q = getQuality();
const renderer = new THREE.WebGLRenderer({ antialias: Q.antialias, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio * Q.pixelRatio, Q.maxPR));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.42;
renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 300000);
// no bloom here: the physical sky's sun is so bright that any bloom pass smears a white veil over
// the whole frame whenever you face it. Tracers and fire are already over-bright so they still pop.
const composer = null;
const hud = document.createElement('canvas'); hud.className = 'hudc'; stage.appendChild(hud);
const hx = hud.getContext('2d');
const ui = document.createElement('div'); ui.className = 'ui'; stage.appendChild(ui);
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h); composer?.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  hud.width = w * devicePixelRatio; hud.height = h * devicePixelRatio; hud.style.width = w + 'px'; hud.style.height = h + 'px';
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- state
let world, fx, wpn, crash;
const S = {
  mode: 'loading', planes: [], me: null, pick: localStorage.getItem('sky_pick') || 'f16',
  score: { a: 0, b: 0 }, round: 1, roundOver: 0, feed: [], t: 0,
  room: null, host: true, online: false, myId: 'me-' + Math.random().toString(36).slice(2, 7), netT: 0, scoreT: 0,
  stats: {}, sortieKills: 0, deadT: 0, killer: null, view: 'chase', zoom: 0, freeLook: false, flY: 0, flP: 0,
  // Easy (default): WASD/arrows or the mouse point the jet, auto throttle, auto-level, auto pull-up, gun assist.
  // Pro: the original War Thunder-style mouse aim with manual throttle, roll and rudder.
  easy: localStorage.getItem('sky_ctrl') !== 'pro', invert: localStorage.getItem('sky_inv') === '1', mouseT: -99, autoPull: 0,
};
const sd = () => Account.data.skyfront;

// ---------------------------------------------------------------- audio
const audio = {
  ctx: null, eng: null, engG: null, gunG: null, lockO: null, lockG: null, warnG: null, muted: localStorage.getItem('sky_mute') === '1',
  start() {
    if (this.ctx) return;
    try {
      const c = this.ctx = new AudioContext();
      const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const mkNoise = () => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); return s; };
      // engine: filtered noise roar + low saw whine
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; this.engF = f;
      this.engG = c.createGain(); this.engG.gain.value = 0; mkNoise().connect(f).connect(this.engG).connect(c.destination);
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 80; this.eng = o; const og = c.createGain(); og.gain.value = 0.25; o.connect(og).connect(f); o.start();
      // gun: band-passed noise gated on/off
      const gf = c.createBiquadFilter(); gf.type = 'bandpass'; gf.frequency.value = 180; gf.Q.value = 0.8;
      this.gunG = c.createGain(); this.gunG.gain.value = 0; mkNoise().connect(gf).connect(this.gunG).connect(c.destination);
      this.gunLfo = c.createOscillator(); this.gunLfo.type = 'square'; this.gunLfo.frequency.value = 40; const lg = c.createGain(); lg.gain.value = 0.5; this.gunLfo.connect(lg).connect(this.gunG.gain); this.gunLfo.start();
      // missile seeker tone (growl when searching, high tone when locked)
      this.lockO = c.createOscillator(); this.lockO.type = 'triangle'; this.lockO.frequency.value = 900; this.lockG = c.createGain(); this.lockG.gain.value = 0; this.lockO.connect(this.lockG).connect(c.destination); this.lockO.start();
      // missile warning beeper
      this.warnO = c.createOscillator(); this.warnO.type = 'square'; this.warnO.frequency.value = 1300; this.warnG = c.createGain(); this.warnG.gain.value = 0; this.warnO.connect(this.warnG).connect(c.destination); this.warnO.start();
    } catch {}
  },
  boom(dist = 300, big = 1) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, s = c.createBufferSource(); const len = c.sampleRate * 1.6; const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    s.buffer = b; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + 1500 / (1 + dist / 400);
    const g = c.createGain(); g.gain.value = Math.min(0.9, big * 600 / (dist + 300)); s.connect(f).connect(g).connect(c.destination); s.start();
  },
  blip(freq, dur = 0.12, vol = 0.1) { if (!this.ctx || this.muted) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = freq; g.gain.setValueAtTime(vol, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur); o.connect(g).connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + dur); },
  set(me, firing, lockState, warn) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, m = this.muted ? 0 : 1;
    const thr = me && !me.dead ? me.fl.throttle : 0;
    this.engG.gain.setTargetAtTime(m * (me && !me.dead ? 0.06 + thr * 0.1 : 0), t, 0.1);
    this.engF.frequency.setTargetAtTime(250 + thr * 900, t, 0.2);
    this.eng.frequency.setTargetAtTime(60 + thr * 70, t, 0.2);
    this.gunG.gain.setTargetAtTime(m * (firing ? 0.22 : 0), t, 0.01);
    this.lockG.gain.setTargetAtTime(m * (lockState === 2 ? 0.05 : lockState === 1 ? 0.025 : 0), t, 0.03);
    this.lockO.frequency.setTargetAtTime(lockState === 2 ? 1700 : 700 + Math.sin(S.t * 40) * 120, t, 0.02);
    this.warnG.gain.setTargetAtTime(m * (warn && Math.sin(S.t * 30) > 0 ? 0.05 : 0), t, 0.005);
  },
};

// ---------------------------------------------------------------- planes
function createPlane({ id, name, acId, team, kind }) {
  const ac = AIRCRAFT[acId];
  const vis = makePlane(acId, team, { local: kind === 'me' });
  scene.add(vis.root);
  const pl = {
    id, name, ac, acId, team, kind, isPlayer: kind !== 'bot', fl: new Flight(ac), vis,
    hp: ac.hp, dead: false, deadT: 0, ammo: ac.gun ? ac.gun.ammo : 0, missilesLeft: ac.missiles.n || 0, flares: ac.flares, bombs: ac.bombs,
    ctrl: { pitch: 0, roll: 0, yaw: 0 }, gunCd: 0, firing: false, bay: 0, lastHitBy: null, lastHitT: -99, smokeT: 0, vapT: 0, kills: 0, deaths: 0,
    net: null, seen: performance.now(),
  };
  if (kind === 'bot') pl.brain = new Brain(pl, 0.45 + Math.random() * 0.45);
  S.planes.push(pl);
  return pl;
}
function removePlane(pl) { scene.remove(pl.vis.root); S.planes.splice(S.planes.indexOf(pl), 1); }
function spawn(pl) {
  const w = pl.team === 'a' ? -1 : 1;
  const big = pl.ac.mass > 50000;
  pl.fl.pos.set(w * (15000 + Math.random() * 1500), big ? 5200 : 2800 + Math.random() * 900, (Math.random() - 0.5) * 9000);
  const yaw = w > 0 ? Math.PI / 2 : -Math.PI / 2; // face the middle of the map
  pl.fl.q.setFromEuler(new THREE.Euler(0, yaw, 0));
  pl.fl.vel.set(0, 0, -1).applyQuaternion(pl.fl.q).multiplyScalar(big ? 200 : 240);
  pl.fl.w.set(0, 0, 0); pl.fl.throttle = big ? 1 : 0.95;
  pl.hp = pl.ac.hp; pl.dead = false; pl.deadT = 0; pl.ammo = pl.ac.gun ? pl.ac.gun.ammo : 0; pl.missilesLeft = pl.ac.missiles.n || 0; pl.flares = pl.ac.flares; pl.bombs = pl.ac.bombs;
  pl.lastHitBy = null; pl.vis.root.visible = true; pl.vis.missiles.forEach(m => m.visible = true); crash?.restore(pl.vis); pl.impactV = null;
  if (pl === S.me) { S.aimYaw = yaw; S.aimPitch = 0; }
}
function teamCounts() { const c = { a: 0, b: 0 }; for (const p of S.planes) if (p.kind !== 'preview') c[p.team]++; return c; }

// ---------------------------------------------------------------- damage + kills
function applyDamage(attacker, pl, dmg, kind) {
  if (pl.dead) return;
  const local = pl.kind === 'me' || (pl.kind === 'bot' && S.host);
  if (!local) { S.room?.send({ t: 'hit', to: pl.id, dmg, by: attacker?.id, k: kind }); if (attacker === S.me) hitMarker(); return; }
  if (attacker === S.me) hitMarker();
  pl.hp -= dmg * (kind === 'aa' && pl.ac.stealth ? 0.5 : 1);
  pl.lastHitBy = attacker?.id || 'aa'; pl.lastHitT = S.t;
  if (pl === S.me) S.hurt = 1;
  if (pl.hp <= 0) killPlane(pl, pl.lastHitBy, kind);
}
function killPlane(pl, byId, kind) {
  if (pl.dead) return;
  pl.dead = true; pl.deadT = 0; pl.hp = 0;
  const killer = S.planes.find(p => p.id === byId);
  const msg = { t: 'kill', victim: pl.id, killer: byId, k: kind };
  S.room?.send(msg);
  onKill(msg);
}
function onKill({ victim, killer: kid, k }) {
  S.stats[k] = (S.stats[k] || 0) + 1;
  const v = S.planes.find(p => p.id === victim), killer = S.planes.find(p => p.id === kid);
  if (v) {
    // mid-air kill: fireball, a wing and tail bits come off, the wreck spirals in (ground hits are handled on impact)
    const fl = v.fl, big = v.ac.mass > 50000 ? 2 : 1;
    if (!v.vis.broken.length && fl.pos.y > Math.max(0, world.height(fl.pos.x, fl.pos.z)) + 25) {
      fx.explosion(fl.pos, 1.4 * big, fl.vel.clone().multiplyScalar(0.3));
      crash.breakup(v.vis, fl, big);
      crash.addShake(fl.pos, 0.7 * big);
      audio.boom(camera.position.distanceTo(fl.pos), 1.5);
    }
    v.dead = true; v.deaths++;
  }
  if (killer) killer.kills++;
  const vName = v ? `${v.name}` : '?', kName = killer ? killer.name : k === 'crash' ? '' : k === 'aa' ? 'AA fire' : '';
  feed(killer ? `<b style="color:${TEAM[killer.team].color}">${esc(kName)}</b> <span class="wk">${k === 'missile' ? '⟶' : k === 'bomb' ? '✸' : '⁍'}</span> <b style="color:${v ? TEAM[v.team].color : '#fff'}">${esc(vName)}</b>` : `<b style="color:${v ? TEAM[v.team].color : '#fff'}">${esc(vName)}</b> ${k === 'aa' ? 'was shot down by AA' : 'crashed'}`);
  if (S.host && v) { const t = v.team === 'a' ? 'b' : 'a'; S.score[t] += 1; checkRound(); }
  if (killer === S.me && v !== S.me) {
    S.sortieKills++; Account.update(d => { d.skyfront.kills++; d.skyfront.bestStreak = Math.max(d.skyfront.bestStreak, S.sortieKills); });
    const c = v?.isPlayer ? 30 : 20; Account.addCoins(c); coinToast(c, 'kill');
    banner(v?.ac.stealth ? 'SPIRIT DOWN' : 'TARGET DESTROYED', '#ffcf3a');
  }
  if (v === S.me) { S.mode = 'dead'; S.deadT = 0; S.killer = killer; Account.update(d => { d.skyfront.deaths++; }); document.exitPointerLock?.(); }
}
function damageBase(attacker, base, dmg) {
  if (!S.host) { S.room?.send({ t: 'basehit', base: base.id, dmg, by: attacker?.id }); return; }
  if (base.dead) return;
  base.hp -= dmg;
  if (base.hp <= 0) destroyBase(base, attacker?.id);
}
function destroyBase(base, byId) {
  if (base.dead) return;
  base.dead = true; base.deadT = 0; base.hp = 0;
  for (const p of base.parts) { if (!p.userData.orig) p.userData.orig = p.material; p.material = p.material.clone(); p.material.color.setHex(0x1d1b19); p.material.emissive?.setHex(0); }
  fx.explosion(base.pos.clone().setY(base.pos.y + 20), 4);
  audio.boom(camera.position.distanceTo(base.pos), 3);
  feed(`<b style="color:${TEAM[base.team].color}">${esc(base.name)}</b> destroyed`);
  if (S.host) { const t = base.team === 'a' ? 'b' : 'a'; S.score[t] += 5; checkRound(); S.room?.send({ t: 'basedead', base: base.id, by: byId }); }
  const by = S.planes.find(p => p.id === byId);
  if (by === S.me) { Account.update(d => { d.skyfront.bases++; }); Account.addCoins(40); coinToast(40, 'base'); banner('BASE DESTROYED', '#ffcf3a'); }
}
function rebuildBase(base) {
  base.dead = false; base.hp = base.maxHp;
  for (const p of base.parts) if (p.userData.orig) p.material = p.userData.orig;
}
function checkRound() {
  if (S.roundOver > 0) return;
  for (const t of ['a', 'b']) if (S.score[t] >= ROUND_SCORE) {
    S.roundOver = 12; S.winner = t;
    S.room?.send({ t: 'round', winner: t });
    onRound(t);
  }
}
function onRound(t) {
  banner(`${TEAM[t].name.toUpperCase()} WINS THE ROUND`, TEAM[t].color, 6);
  if (S.me && S.me.team === t) { Account.update(d => { d.skyfront.wins++; }); Account.addCoins(60); coinToast(60, 'round win'); }
}

// ---------------------------------------------------------------- networking: one shared world
const QS = new URLSearchParams(location.search);
const WORLD_CODE = (QS.get('world') || 'WORLD').toUpperCase();   // ?world=XYZ only for testing; everyone else shares WORLD
const NORENDER = QS.has('norender');
async function connect() {
  const room = new Room('skyfront');
  const meta = { name: Account.user?.name || 'Pilot' };
  try {
    await room.join(WORLD_CODE, meta);
    S.host = false; S.myId = room.myId;
    // the host runs the bots now; drop the ones we started while connecting
    for (const p of [...S.planes]) if (p.kind === 'bot') removePlane(p);
  } catch {
    try { await room.host(MAX_PLANES, WORLD_CODE); S.host = true; S.myId = room.id; }
    catch { S.online = false; S.host = true; ui.querySelector('#net') && (ui.querySelector('#net').textContent = 'Offline: just you and the bots'); return; }
  }
  S.room = room; S.online = true;
  if (S.me) S.me.id = S.myId;
  room.on('msg', onMsg);
  room.on('leave', id => { const p = S.planes.find(q => q.id === id); if (p) removePlane(p); });
  room.on('hostleft', () => {
    // the host closed the game: the first one to grab the room becomes the new host
    S.room = null; S.online = false;
    for (const p of [...S.planes]) if (p.kind === 'remote') removePlane(p);
    setTimeout(() => connect().then(() => { if (S.host) { toast('You are now hosting the world'); } }), 300 + Math.random() * 1500);
  });
  const n = ui.querySelector('#net'); if (n) n.textContent = S.host ? 'Hosting the world' : 'Connected to the world';
}
const pack = pl => ({ id: pl.id, n: pl.name, a: pl.acId, tm: pl.team, p: pl.fl.pos.toArray().map(v => +v.toFixed(1)), q: pl.fl.q.toArray().map(v => +v.toFixed(4)), v: pl.fl.vel.toArray().map(v => +v.toFixed(1)), th: +pl.fl.throttle.toFixed(2), c: [pl.ctrl.pitch, pl.ctrl.roll, pl.ctrl.yaw].map(v => +(v || 0).toFixed(2)), hp: Math.round(pl.hp), d: pl.dead ? 1 : 0, f: pl.firing ? 1 : 0, by: pl.bay > 0.5 ? 1 : 0, k: pl.kills, dt: pl.deaths });
function applyState(s, kind) {
  if (s.id === S.myId) return;
  let pl = S.planes.find(p => p.id === s.id);
  if (pl && pl.acId !== s.a) { removePlane(pl); pl = null; }
  if (!pl) { pl = createPlane({ id: s.id, name: s.n, acId: s.a, team: s.tm, kind }); }
  pl.team = s.tm; pl.name = s.n;
  pl.net = { p: new THREE.Vector3().fromArray(s.p), q: new THREE.Quaternion().fromArray(s.q), v: new THREE.Vector3().fromArray(s.v), at: performance.now() };
  pl.fl.throttle = s.th; pl.ctrl.pitch = s.c[0]; pl.ctrl.roll = s.c[1]; pl.ctrl.yaw = s.c[2];
  pl.hp = s.hp; pl.firing = !!s.f; pl.bay = s.by; pl.kills = s.k; pl.deaths = s.dt;
  if (s.d && !pl.dead) { pl.dead = true; pl.deadT = 0; }
  if (!s.d && pl.dead) { pl.dead = false; pl.fl.pos.copy(pl.net.p); pl.vis.root.visible = true; pl.vis.missiles.forEach(m => m.visible = true); crash.restore(pl.vis); }
  pl.seen = performance.now();
}
function onMsg(m) {
  switch (m.t) {
    case 'st': applyState(m.s, 'remote'); break;
    case 'bots': if (!S.host) for (const s of m.l) applyState(s, 'remote'); break;
    case 'hit': {
      const pl = S.planes.find(p => p.id === m.to);
      if (pl && (pl.kind === 'me' || (pl.kind === 'bot' && S.host))) applyDamage(S.planes.find(p => p.id === m.by) || null, pl, m.dmg, m.k);
      break;
    }
    case 'kill': onKill(m); break;
    case 'msl': { const pl = S.planes.find(p => p.id === m.id); const tg = S.planes.find(p => p.id === m.to); if (pl) { wpn.fireMissile(pl, tg, false); hideMissile(pl); } break; }
    case 'flare': { const pl = S.planes.find(p => p.id === m.id); if (pl) wpn.dropFlares(pl); break; }
    case 'bomb': { const pl = S.planes.find(p => p.id === m.id); if (pl) wpn.dropBomb(pl, false); break; }
    case 'basehit': if (S.host) damageBase(S.planes.find(p => p.id === m.by), world.bases[m.base], m.dmg); break;
    case 'basedead': if (!S.host) destroyBase(world.bases[m.base], m.by); break;
    case 'score':
      if (!S.host) {
        S.score = m.s; S.round = m.r;
        m.b.forEach(([hp, dead], i) => { const b = world.bases[i]; b.hp = hp; if (!dead && b.dead) rebuildBase(b); if (dead && !b.dead) destroyBase(b, null); });
      }
      break;
    case 'round': if (!S.host) { S.roundOver = 12; onRound(m.winner); } break;
  }
}
function hideMissile(pl) { const m = pl.vis.missiles.find(x => x.visible); if (m) m.visible = false; }

// ---------------------------------------------------------------- bots (host only)
let botN = 0;
const BOT_NAMES = ['Viper', 'Maverick', 'Ghost', 'Talon', 'Raven', 'Saber', 'Havoc', 'Nomad', 'Falcon', 'Wraith', 'Comet', 'Blaze', 'Kestrel', 'Rogue', 'Specter', 'Atlas', 'Bandit', 'Orca'];
function manageBots() {
  if (!S.host) return;
  const humans = S.planes.filter(p => p.kind === 'me' || p.kind === 'remote').length;
  const bots = S.planes.filter(p => p.kind === 'bot');
  const want = Math.max(0, MAX_PLANES - humans);
  while (bots.length < want) {
    const c = teamCounts(); const team = c.a <= c.b ? 'a' : 'b';
    const acId = Math.random() < 0.08 && !S.planes.some(p => p.acId === 'b2' && p.team === team && p.kind === 'bot') ? 'b2' : ['f16', 'mig29', 'su27', 'm2000'][Math.floor(Math.random() * 4)];
    const pl = createPlane({ id: 'bot-' + S.myId.slice(-4) + '-' + (botN++), name: BOT_NAMES[botN % BOT_NAMES.length] + ' (bot)', acId, team, kind: 'bot' });
    spawn(pl); bots.push(pl);
  }
  while (bots.length > want) { removePlane(bots.pop()); }
  // keep teams even by moving bots across
  const c = teamCounts();
  if (Math.abs(c.a - c.b) > 1) { const big = c.a > c.b ? 'a' : 'b'; const b = bots.find(x => x.team === big && x.dead); if (b) { b.team = big === 'a' ? 'b' : 'a'; } }
}

// ---------------------------------------------------------------- input
const keys = {};
let mouseL = false, mouseR = false;
const STEER_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (['Space', 'Tab'].includes(e.code) || (S.mode === 'fly' && STEER_KEYS.includes(e.code))) e.preventDefault();
  if (S.mode === 'fly') {
    audio.start();
    if (e.code === 'KeyV') S.view = S.view === 'chase' ? 'nose' : 'chase';
    if (e.code === 'KeyX') S.zoom = S.zoom > 0 ? 0 : 1;
    if (e.code === 'KeyM') { audio.muted = !audio.muted; localStorage.setItem('sky_mute', audio.muted ? '1' : '0'); toast(audio.muted ? 'Sound off' : 'Sound on'); }
    if (e.code === 'KeyJ' && S.me && !S.me.dead) applyDamage(null, S.me, 9999, 'crash');
    if (e.code === 'KeyG') S.bayToggle = !S.bayToggle;
    if (e.code === 'KeyH') { const k = ui.querySelector('.keys'); if (k) k.classList.toggle('big'); }
  }
  if (S.mode === 'dead' && e.code === 'Enter' && S.deadT > 2) showHangar();
  if (e.code === 'Escape' && S.mode === 'fly') showPause();
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('mousedown', e => {
  if (S.mode !== 'fly') return;
  if (document.pointerLockElement !== canvas) { lockMouse(); return; }
  if (e.button === 0) mouseL = true; if (e.button === 2) mouseR = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// trackpads send dozens of tiny wheel events per swipe: turn them into one zoom step per swipe
const zoomStep = wheelStepper({ threshold: 80, cooldown: 280 });
addEventListener('wheel', e => { if (S.mode !== 'fly') return; const st = zoomStep(e); if (st) S.zoom = Math.max(0, Math.min(1, S.zoom + (st < 0 ? 0.5 : -0.5))); }, { passive: true });
function lockMouse() { try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch {} audio.start(); }
const sensMul = () => (+localStorage.getItem('sky_sens') || 1) * (isTrackpad() ? 1.6 : 1);
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas || S.mode !== 'fly') return;
  const sens = 0.0016 * (1 - S.zoom * 0.6) * sensMul();
  if (keys.KeyC) { S.flY -= e.movementX * sens; S.flP = Math.max(-1.2, Math.min(1.2, S.flP - e.movementY * sens)); return; }
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) S.mouseT = S.t;
  S.aimYaw -= e.movementX * sens; S.aimPitch = Math.max(-1.5, Math.min(1.5, S.aimPitch - e.movementY * sens * (S.easy && S.invert ? -1 : 1)));
});
const aimDir = new THREE.Vector3();
function updateAimDir() { const cp = Math.cos(S.aimPitch); aimDir.set(-Math.sin(S.aimYaw) * cp, Math.sin(S.aimPitch), -Math.cos(S.aimYaw) * cp); }

// ---------------------------------------------------------------- player control each step
let lockT = 0, lockTarget = null, lockState = 0, mslCd = 0, flareCd = 0, bombCd = 0;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
// Easy steering: keys move the aim point at a steady rate, the aim point never runs more than ~30°
// ahead of where the jet is going (so turns stay smooth), the jet levels itself when you let go,
// and it pulls up on its own before you fly into the ground or the sea.
function easySteer(dt, me) {
  const fl = me.fl, v = fl.vel, sp = Math.max(1, v.length());
  const L = keys.KeyA || keys.ArrowLeft, R = keys.KeyD || keys.ArrowRight, U = keys.KeyW || keys.ArrowUp, D = keys.KeyS || keys.ArrowDown;
  const inv = S.invert ? -1 : 1;
  if (L) S.aimYaw += 1.0 * dt; if (R) S.aimYaw -= 1.0 * dt;
  if (U) S.aimPitch += 0.75 * dt * inv; if (D) S.aimPitch -= 0.75 * dt * inv;
  const steering = L || R || U || D;
  const vYaw = Math.atan2(-v.x, -v.z), vPitch = Math.asin(Math.max(-1, Math.min(1, v.y / sp)));
  if (steering) {
    const dy = wrapA(S.aimYaw - vYaw), dp = S.aimPitch - vPitch;
    S.aimYaw = vYaw + Math.max(-0.55, Math.min(0.55, dy));
    S.aimPitch = vPitch + Math.max(-0.45, Math.min(0.45, dp));
  }
  // no up/down input (keys or mouse): ease the nose back to level flight
  if (!U && !D && S.t - S.mouseT > 1.2) S.aimPitch -= S.aimPitch * Math.min(1, dt * 0.9);
  S.aimPitch = Math.max(-1.2, Math.min(1.2, S.aimPitch));
  // auto pull-up: look 4 s ahead (and straight down) for terrain or water
  const gh = Math.max(0, world.height(fl.pos.x, fl.pos.z));
  const ax = fl.pos.x + v.x * 3, az = fl.pos.z + v.z * 3, gAhead = Math.max(0, world.height(ax, az));
  const agl = fl.pos.y - Math.max(gh, gAhead * 0.9);
  const tti = v.y < 0 ? agl / -v.y : 99;
  if (tti < 4 || agl < 120) { S.aimPitch = Math.max(S.aimPitch, agl < 60 ? 0.6 : 0.3); S.autoPull = 0.8; }
  S.autoPull = Math.max(0, S.autoPull - dt);
}
function playerStep(dt) {
  const me = S.me; if (!me || me.dead) return;
  if (S.easy) easySteer(dt, me);
  updateAimDir();
  steerTo(me.fl, aimDir, me.ctrl);
  let missileKey, flareKey, bombKey;
  if (S.easy) {
    const boost = keys.ShiftLeft || keys.ShiftRight, slow = keys.ControlLeft || keys.ControlRight || keys.KeyZ;
    const minSpd = me.ac.mass > 50000 ? 150 : 165;
    const want = boost ? 1.1 : slow ? 0.3 : me.fl.speed() < minSpd ? 1.05 : 0.9;
    me.fl.throttle += (want - me.fl.throttle) * Math.min(1, dt * 2.5);
    me.fl.airbrake = slow ? 1 : 0;
    me.firing = (mouseL || keys.Space) && me.ammo > 0 && !!me.ac.gun;
    missileKey = keys.KeyE || mouseR; flareKey = keys.KeyF || keys.KeyQ; bombKey = keys.KeyB;
    me.bay = me.ac.bombs > 0 && (S.bayToggle || keys.KeyB) ? 1 : 0;
    // gun assist: if the nose is within a few degrees of the lead point, the rounds go to it
    me.assist = null;
    if (me.firing) {
      const f = me.fl.fwd(new THREE.Vector3());
      let best = 0.06;
      for (const p of S.planes) {
        if (p.dead || p.team === me.team || p.fl.pos.distanceTo(me.fl.pos) > 1600) continue;
        const L = solveLead(me.fl.pos, me.fl.vel, me.ac.gun.muzzle, p.fl.pos, p.fl.vel);
        if (!L) continue;
        const a = Math.acos(Math.max(-1, Math.min(1, L.dir.dot(f))));
        if (a < best) { best = a; me.assist = L.dir.clone(); }
      }
    }
  } else {
    // keyboard assist on top of mouse aim
    if (keys.KeyA) me.ctrl.yaw = -1; if (keys.KeyD) me.ctrl.yaw = 1;
    if (keys.KeyQ) me.ctrl.roll = -1; if (keys.KeyE) me.ctrl.roll = 1;
    if (keys.KeyW) me.fl.throttle = Math.min(1.1, me.fl.throttle + dt * 0.5);
    if (keys.KeyS) me.fl.throttle = Math.max(0, me.fl.throttle - dt * 0.5);
    me.fl.airbrake = keys.KeyS && me.fl.throttle < 0.05 ? 1 : 0;
    me.firing = (mouseL || keys.ControlLeft) && me.ammo > 0 && !!me.ac.gun;
    missileKey = keys.Space || mouseR; flareKey = keys.KeyF; bombKey = keys.KeyB;
    me.bay = me.ac.bombs > 0 && (S.bayToggle || keys.KeyB) ? 1 : 0;
    me.assist = null;
  }
  // IR seeker: find the enemy nearest the nose inside the seeker cone
  lockState = 0;
  if (me.missilesLeft > 0) {
    const spec = me.ac.missiles, f = me.fl.fwd(new THREE.Vector3());
    let best = null, ba = spec.seeker * Math.PI / 180;
    for (const p of S.planes) {
      if (p.dead || p.team === me.team) continue;
      const to = p.fl.pos.clone().sub(me.fl.pos), d = to.length();
      if (d > spec.range * (p.ac.stealth ? 0.45 : 1) * 1.15) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, to.normalize().dot(f))));
      if (a < ba) { ba = a; best = p; }
    }
    if (best && best === lockTarget) lockT += dt; else { lockT = 0; lockTarget = best; }
    lockState = lockTarget ? (lockT > 0.8 ? 2 : 1) : 0;
  }
  mslCd -= dt; flareCd -= dt; bombCd -= dt;
  if (missileKey && lockState === 2 && mslCd <= 0) {
    mslCd = 1.2; me.missilesLeft--; hideMissile(me);
    wpn.fireMissile(me, lockTarget, true);
    S.room?.send({ t: 'msl', id: me.id, to: lockTarget.id });
    audio.blip(400, 0.4, 0.12); lockT = 0;
  } else if (missileKey && me.missilesLeft > 0 && lockState !== 2 && mslCd <= 0) { mslCd = 0.5; audio.blip(200, 0.08, 0.05); if (S.easy) banner('No lock yet: keep the enemy in the big circle', '#ffcf3a', 1.6); }
  if (flareKey && flareCd <= 0 && me.flares > 0) { flareCd = 0.3; me.flares -= 2; wpn.dropFlares(me); S.room?.send({ t: 'flare', id: me.id }); }
  if (bombKey && me.bombs > 0 && bombCd <= 0 && me.vis.bayOpen > 0.6) { bombCd = 0.3; me.bombs--; wpn.dropBomb(me, true); S.room?.send({ t: 'bomb', id: me.id }); }
}

// ---------------------------------------------------------------- simulation
const STEP = 1 / 120;
let acc = 0;
function simulate(dt) {
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    S.t += STEP;
    playerStep(STEP);
    for (const pl of S.planes) {
      if (pl.kind === 'remote' || pl.kind === 'preview') continue;
      const fl = pl.fl;
      if (pl.dead) {
        // wreck: no thrust, tumbles and falls
        fl.throttle = 0; pl.deadT += STEP;
        fl.step(STEP, { pitch: -0.3, roll: pl.vis.lostSide ? pl.vis.lostSide : 0.8, yaw: 0 });
        fl.vel.multiplyScalar(1 - STEP * 0.15); fl.vel.y -= STEP * (pl.vis.lostSide ? 16 : 9);
        const wh = Math.max(0, world.height(fl.pos.x, fl.pos.z)) + 1;
        if (fl.pos.y < wh) { if (!pl.impactV) pl.impactV = fl.vel.clone(); fl.pos.y = wh; fl.vel.set(0, 0, 0); fl.w.set(0, 0, 0); }
        continue;
      }
      if (pl.kind === 'bot') {
        pl.thinkT = (pl.thinkT || 0) - STEP;
        if (pl.thinkT <= 0) {
          pl.thinkT = 0.05;
          const o = pl.brain.think(0.05, { planes: S.planes, missiles: wpn.missiles, bases: world.bases, height: world.height });
          pl.ctrl = o.ctrl; fl.throttle += (o.throttle - fl.throttle) * 0.2;
          pl.firing = o.fire && pl.ammo > 0;
          if (o.flare && pl.flares > 0) { pl.flares -= 2; wpn.dropFlares(pl); S.room?.send({ t: 'flare', id: pl.id }); }
          if (o.missile && pl.missilesLeft > 0) { pl.missilesLeft--; hideMissile(pl); wpn.fireMissile(pl, o.missile, true); S.room?.send({ t: 'msl', id: pl.id, to: o.missile.id }); }
          pl.bay = o.bay ? 1 : 0;
          if (o.bomb && pl.bombs > 0 && pl.vis.bayOpen > 0.6) { pl.bombs--; wpn.dropBomb(pl, true); S.room?.send({ t: 'bomb', id: pl.id }); }
        }
      }
      fl.step(STEP, pl.ctrl);
      // guns
      if (pl.firing && pl.ac.gun) {
        pl.gunCd -= STEP;
        while (pl.gunCd <= 0 && pl.ammo > 0) { pl.gunCd += 1 / pl.ac.gun.rate; pl.ammo--; wpn.fireGun(pl, true, pl.assist); }
      } else pl.gunCd = Math.max(0, pl.gunCd - STEP);
      // ground / sea / ceiling
      const gh = Math.max(0, world.height(fl.pos.x, fl.pos.z));
      if (fl.pos.y < gh + 1.5) {
        fl.pos.y = gh + 1.5;
        const by = pl.lastHitBy && S.t - pl.lastHitT < 12 ? pl.lastHitBy : null;
        if (pl.kind === 'me' || S.host) { pl.hp = 0; killPlane(pl, by, by ? 'gun' : 'crash'); }
      }
      if (fl.pos.y > 16000) fl.vel.y = Math.min(fl.vel.y, 0);
    }
    // remote planes: dead-reckon from their last state and ease towards it
    const now = performance.now();
    for (const pl of S.planes) {
      if (pl.kind !== 'remote' || !pl.net) continue;
      const age = (now - pl.net.at) / 1000;
      const target = pl.net.p.clone().addScaledVector(pl.net.v, Math.min(age, 0.5));
      if (pl.fl.pos.distanceTo(target) > 300) pl.fl.pos.copy(target);
      else pl.fl.pos.lerp(target, Math.min(1, STEP * 12));
      pl.fl.vel.copy(pl.net.v);
      pl.fl.q.slerp(pl.net.q, Math.min(1, STEP * 14));
      if (pl.firing && pl.ac.gun) { pl.gunCd -= STEP; while (pl.gunCd <= 0) { pl.gunCd += 1 / pl.ac.gun.rate; wpn.fireGun(pl, false); } }
    }
  }
}

// AA guns at every living base shoot at enemies in range (real damage on the host only)
function updateAA(dt) {
  for (const b of world.bases) {
    if (b.dead) { b.deadT += dt; if (S.host && b.deadT > BASE_RESPAWN) rebuildBase(b); if (Math.random() < dt * 12) fx.emit(b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 300, 5, (Math.random() - 0.5) * 240)), new THREE.Vector3(0, 25, 0), { size: 30, life: 8, grow: 18, r: 0.12, g: 0.11, b: 0.1, a: 0.6 }); continue; }
    for (const g of b.aa) {
      g.cd -= dt;
      const gp = g.obj.getWorldPosition(new THREE.Vector3()); gp.y += 4;
      let tgt = null, bd = 2600;
      for (const p of S.planes) { if (p.dead || p.team === b.team) continue; const d = p.fl.pos.distanceTo(gp); if (d < bd && !(p.ac.stealth && d > 1400)) { bd = d; tgt = p; } }
      if (!tgt) continue;
      const lead = solveLead(gp, new THREE.Vector3(), 900, tgt.fl.pos, tgt.fl.vel);
      if (!lead) continue;
      g.head.lookAt(gp.clone().add(lead.dir));
      if (g.cd <= 0) {
        g.burst = (g.burst || 0) + 1;
        g.cd = g.burst % 8 === 0 ? 1.4 : 0.09;
        const d = lead.dir.clone(); d.x += (Math.random() - 0.5) * 0.02; d.y += (Math.random() - 0.5) * 0.02; d.z += (Math.random() - 0.5) * 0.02; d.normalize();
        wpn.fireAA(gp.clone().addScaledVector(d, 6), d, b.team, S.host, { id: 'aa', team: b.team });
      }
    }
  }
}

// ---------------------------------------------------------------- visuals per frame
const _t = new THREE.Vector3(), _u = new THREE.Vector3();
function updateVisuals(dt) {
  for (const pl of S.planes) {
    const v = pl.vis, fl = pl.fl;
    v.root.position.copy(fl.pos); v.root.quaternion.copy(fl.q);
    if (pl.dead && pl.deadT > 0.05 && fl.pos.y <= Math.max(0, world.height(fl.pos.x, fl.pos.z)) + 3) {
      if (v.root.visible) {
        const hit = crash.impact(fl.pos, pl.impactV || fl.vel, pl.ac.mass > 50000 ? 2 : 1);
        audio.boom(camera.position.distanceTo(fl.pos), hit === 'water' ? 0.7 : 2);
      }
      v.root.visible = false;
    }
    animatePlane(v, { pitch: pl.ctrl.pitch, roll: pl.ctrl.roll, yaw: pl.ctrl.yaw, throttle: pl.dead ? 0 : fl.throttle, bay: pl.bay, t: S.t, dt });
    if (!v.root.visible) continue;
    // damage smoke + fire, and the burning wreck
    pl.smokeT += dt;
    const frac = pl.hp / pl.ac.hp;
    if ((pl.dead || frac < 0.55) && pl.smokeT > 0.03) {
      pl.smokeT = 0;
      const p = _t.set((Math.random() - 0.5) * 2, 0, pl.ac.len * 0.3).applyQuaternion(fl.q).add(fl.pos).addScaledVector(fl.vel, -Math.random() * 0.03);
      if (pl.dead || frac < 0.3) fx.emit(p, fl.vel.clone().multiplyScalar(0.1), { size: 4, life: 0.5, grow: 8, r: 2.4, g: 1.2, b: 0.4, a: 0.9, fire: true });
      fx.emit(p, fl.vel.clone().multiplyScalar(0.05), { size: 5, life: pl.dead ? 6 : 3.5, grow: 9, r: 0.16, g: 0.15, b: 0.15, a: pl.dead ? 0.75 : 0.45 });
    }
    // wingtip vapour when pulling hard, contrails up high
    pl.vapT += dt;
    if (!pl.dead && pl.vapT > 0.02) {
      pl.vapT = 0;
      if ((fl.load > 5 || fl.alpha > 0.2) && fl.speed() > 120) for (const tip of v.tips) fx.emit(_t.copy(tip).applyQuaternion(fl.q).add(fl.pos), fl.vel.clone().multiplyScalar(0.92), { size: 1.4, life: 0.8, grow: 2.5, r: 1, g: 1, b: 1, a: 0.5 });
      if (fl.pos.y > 8500) fx.emit(_t.set(0, 0, pl.ac.len * 0.55).applyQuaternion(fl.q).add(fl.pos), null, { size: 5, life: 14, grow: 3, r: 1, g: 1, b: 1, a: 0.35 });
    }
  }
}

// ---------------------------------------------------------------- camera
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt) {
  const me = S.me;
  if (S.mode === 'hangar' || S.mode === 'loading') {
    const p = S.preview?.fl.pos || new THREE.Vector3(0, 3000, 0);
    const a = S.t * 0.15;
    camera.position.set(p.x + Math.sin(a) * 42, p.y + 9, p.z + Math.cos(a) * 42);
    camera.up.set(0, 1, 0); camera.lookAt(p.x, p.y, p.z);
    camera.fov = 45; camera.updateProjectionMatrix();
    return;
  }
  if (!me) return;
  const fl = me.fl;
  if (S.mode === 'dead') {
    const a = S.t * 0.25;
    const p = fl.pos;
    camera.position.lerp(_t.set(p.x + Math.sin(a) * 120, p.y + 50, p.z + Math.cos(a) * 120), Math.min(1, dt * 2));
    camera.lookAt(p);
    return;
  }
  updateAimDir();
  const fov = 70 - S.zoom * 40;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
  if (S.view === 'nose') {
    camera.position.copy(_t.set(0, 1.1, -me.ac.len * 0.28).applyQuaternion(fl.q).add(fl.pos));
    camera.quaternion.copy(fl.q);
    camera.up.copy(_u.set(0, 1, 0).applyQuaternion(fl.q));
    return;
  }
  // chase camera rides along the aim direction, horizon kept level (War Thunder mouse aim)
  let dir = aimDir.clone();
  if (keys.KeyC) { dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), S.flY); const r = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(); dir.applyAxisAngle(r, S.flP); }
  else { S.flY *= 0.8; S.flP *= 0.8; }
  const dist = (me.ac.len * 1.15 + 10) * (1 - S.zoom * 0.3);
  const want = _t.copy(fl.pos).addScaledVector(dir, -dist).add(_u.set(0, me.ac.len * 0.22 + 2.5, 0));
  camPos.lerp(want.sub(fl.pos), 1 - Math.exp(-dt * 10)); // camera offset is relative to the jet so it never lags behind at speed
  camera.position.copy(fl.pos).add(camPos);
  camLook.copy(fl.pos).addScaledVector(dir, 400);
  camera.up.set(0, 1, 0); camera.lookAt(camLook);
  // shake at high G and when hit
  const shake = Math.max(0, fl.load - 6) * 0.03 + (S.hurt || 0) * 0.4;
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
  S.hurt = Math.max(0, (S.hurt || 0) - dt * 2);
}

// ---------------------------------------------------------------- HUD
const proj = (v, out = {}) => {
  _u.copy(v).project(camera);
  const behind = _t.copy(v).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) < 0;
  out.x = (_u.x * 0.5 + 0.5) * hud.width; out.y = (-_u.y * 0.5 + 0.5) * hud.height; out.ok = !behind && Math.abs(_u.x) < 1.2 && Math.abs(_u.y) < 1.2; out.behind = behind;
  return out;
};
let hitT = 0;
function hitMarker() { hitT = 0.25; audio.blip(1800, 0.05, 0.05); }
const LEAD = { dir: new THREE.Vector3(), point: new THREE.Vector3(), t: 0 };
function drawHUD(dt) {
  const W = hud.width, H = hud.height, k = devicePixelRatio;
  hx.clearRect(0, 0, W, H);
  if (S.mode !== 'fly' || !S.me) return;
  const me = S.me, fl = me.fl;
  hx.lineWidth = 2 * k; hx.font = `${600} ${11 * k}px Inter, system-ui, sans-serif`; hx.textAlign = 'center';
  // ---- markers on every plane
  let focus = null, fa = 0.35;
  const f = fl.fwd(new THREE.Vector3());
  for (const p of S.planes) {
    if (p === me || p.dead || !p.vis.root.visible) continue;
    const d = p.fl.pos.distanceTo(fl.pos);
    const enemy = p.team !== me.team;
    if (enemy && p.ac.stealth && d > 2500) continue;        // the B-2 doesn't show on your HUD until it's close
    if (d > 16000) continue;
    const s = proj(p.fl.pos);
    const col = enemy ? '#ff4d5a' : '#4ab0ff';
    if (s.ok) {
      hx.strokeStyle = col; hx.fillStyle = col;
      const r = Math.max(6, Math.min(26, 900 / d * 9)) * k;
      if (enemy) { hx.beginPath(); hx.moveTo(s.x, s.y - r - 6 * k); hx.lineTo(s.x - 6 * k, s.y - r - 16 * k); hx.lineTo(s.x + 6 * k, s.y - r - 16 * k); hx.closePath(); hx.fill(); }
      else { hx.beginPath(); hx.arc(s.x, s.y - r - 11 * k, 4 * k, 0, Math.PI * 2); hx.fill(); }
      if (d < 5000) { hx.globalAlpha = 0.9; hx.fillText(`${p.ac.short} ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}`, s.x, s.y - r - 22 * k); hx.globalAlpha = 1; }
      if (enemy) { const a = Math.acos(Math.max(-1, Math.min(1, p.fl.pos.clone().sub(fl.pos).normalize().dot(aimDir)))); if (a < fa && d < 3000) { fa = a; focus = p; } }
    } else if (enemy && d < 5000) {
      // edge arrow for nearby enemies off screen
      const ang = Math.atan2(s.behind ? -(s.y - H / 2) : s.y - H / 2, s.behind ? -(s.x - W / 2) : s.x - W / 2);
      const ex = W / 2 + Math.cos(ang) * Math.min(W, H) * 0.42, ey = H / 2 + Math.sin(ang) * Math.min(W, H) * 0.42;
      hx.fillStyle = col; hx.save(); hx.translate(ex, ey); hx.rotate(ang); hx.beginPath(); hx.moveTo(12 * k, 0); hx.lineTo(-6 * k, -7 * k); hx.lineTo(-6 * k, 7 * k); hx.closePath(); hx.fill(); hx.restore();
    }
  }
  // ---- gun pipper (where the nose points), mouse-aim circle
  const pip = proj(_t.copy(fl.pos).addScaledVector(f, 700));
  if (pip.ok && me.ac.gun) { hx.strokeStyle = '#d8ffe0'; hx.beginPath(); hx.moveTo(pip.x - 10 * k, pip.y); hx.lineTo(pip.x - 3 * k, pip.y); hx.moveTo(pip.x + 3 * k, pip.y); hx.lineTo(pip.x + 10 * k, pip.y); hx.moveTo(pip.x, pip.y - 10 * k); hx.lineTo(pip.x, pip.y - 3 * k); hx.moveTo(pip.x, pip.y + 3 * k); hx.lineTo(pip.x, pip.y + 10 * k); hx.stroke(); }
  const am = proj(_t.copy(fl.pos).addScaledVector(aimDir, 2000));
  if (am.ok) { hx.strokeStyle = 'rgba(255,255,255,0.75)'; hx.beginPath(); hx.arc(am.x, am.y, 9 * k, 0, Math.PI * 2); hx.stroke(); hx.fillStyle = '#fff'; hx.beginPath(); hx.arc(am.x, am.y, 1.6 * k, 0, Math.PI * 2); hx.fill(); }
  // ---- lead indicator: put the pipper on this and fire
  if (focus && me.ac.gun) {
    const L = solveLead(fl.pos, fl.vel, me.ac.gun.muzzle, focus.fl.pos, focus.fl.vel, LEAD);
    if (L) {
      const d = focus.fl.pos.distanceTo(fl.pos);
      const lp = proj(_t.copy(fl.pos).addScaledVector(L.dir, d));
      const tp = proj(focus.fl.pos);
      if (lp.ok) {
        const inRange = d < 1300;
        hx.strokeStyle = inRange ? '#ffe14d' : 'rgba(255,225,77,0.5)';
        if (tp.ok) { hx.setLineDash([4 * k, 4 * k]); hx.beginPath(); hx.moveTo(tp.x, tp.y); hx.lineTo(lp.x, lp.y); hx.stroke(); hx.setLineDash([]); }
        hx.beginPath(); hx.arc(lp.x, lp.y, 11 * k, 0, Math.PI * 2); hx.stroke();
        hx.beginPath(); hx.arc(lp.x, lp.y, 2.5 * k, 0, Math.PI * 2); hx.fillStyle = hx.strokeStyle; hx.fill();
        // on-target: pipper within the lead circle
        if (pip.ok && Math.hypot(pip.x - lp.x, pip.y - lp.y) < 12 * k && inRange) { hx.fillStyle = '#ffe14d'; hx.fillText('ON TARGET', lp.x, lp.y + 26 * k); }
      }
    }
  }
  // ---- missile seeker
  if (me.missilesLeft > 0) {
    const sc = proj(_t.copy(fl.pos).addScaledVector(f, 1000));
    const rr = Math.tan(me.ac.missiles.seeker * Math.PI / 180) * 1000;
    const edge = proj(_u.copy(fl.pos).addScaledVector(f, 1000).addScaledVector(fl.up(new THREE.Vector3()), rr));
    if (sc.ok) { hx.strokeStyle = lockState === 2 ? 'rgba(255,80,90,0.9)' : 'rgba(255,255,255,0.18)'; hx.beginPath(); hx.arc(sc.x, sc.y, Math.hypot(edge.x - sc.x, edge.y - sc.y), 0, Math.PI * 2); hx.stroke(); }
    if (lockTarget && lockState) {
      const tp = proj(lockTarget.fl.pos);
      if (tp.ok) { const r = (lockState === 2 ? 16 : 22) * k; hx.strokeStyle = lockState === 2 ? '#ff4d5a' : '#ffffff'; hx.save(); hx.translate(tp.x, tp.y); hx.rotate(Math.PI / 4); hx.strokeRect(-r, -r, r * 2, r * 2); hx.restore(); if (lockState === 2) { hx.fillStyle = '#ff4d5a'; hx.fillText('LOCK', tp.x, tp.y + 34 * k); } }
    }
  }
  // ---- bomb sight
  if (me.bombs > 0 && me.vis.bayOpen > 0.3) {
    const imp = predictImpact(fl.pos, fl.vel, world.height);
    const ip = proj(imp);
    if (ip.ok) { hx.strokeStyle = '#ffb02e'; hx.beginPath(); hx.arc(ip.x, ip.y, 14 * k, 0, Math.PI * 2); hx.moveTo(ip.x - 22 * k, ip.y); hx.lineTo(ip.x + 22 * k, ip.y); hx.moveTo(ip.x, ip.y - 22 * k); hx.lineTo(ip.x, ip.y + 22 * k); hx.stroke(); hx.fillStyle = '#ffb02e'; hx.fillText('IMPACT', ip.x, ip.y + 34 * k); }
  }
  // ---- base markers
  for (const b of world.bases) {
    const s = proj(_t.copy(b.pos).setY(b.pos.y + 40));
    if (!s.ok) continue;
    const enemy = b.team !== me.team;
    hx.fillStyle = b.dead ? 'rgba(160,160,160,0.6)' : enemy ? '#ff4d5a' : '#4ab0ff';
    hx.fillRect(s.x - 7 * k, s.y - 7 * k, 14 * k, 14 * k);
    hx.fillStyle = '#000'; hx.fillRect(s.x - 4 * k, s.y - 4 * k, 8 * k, 8 * k);
    if (!b.dead) { hx.fillStyle = hx.strokeStyle = enemy ? '#ff4d5a' : '#4ab0ff'; hx.fillRect(s.x - 16 * k, s.y + 11 * k, 32 * k * (b.hp / b.maxHp), 3 * k); }
  }
  // ---- hit marker
  if (hitT > 0) { hitT -= dt; hx.strokeStyle = '#fff'; const c = { x: W / 2, y: H / 2 }; if (pip.ok) { c.x = pip.x; c.y = pip.y; } hx.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { hx.moveTo(c.x + a * 8 * k, c.y + b * 8 * k); hx.lineTo(c.x + a * 15 * k, c.y + b * 15 * k); } hx.stroke(); }
  // ---- warnings
  const incoming = wpn.missiles.filter(m => m.target === me);
  hx.font = `800 ${20 * k}px Inter, system-ui, sans-serif`;
  if (incoming.length && Math.sin(S.t * 14) > -0.2) {
    hx.fillStyle = '#ff3b4b'; hx.fillText('MISSILE', W / 2, H * 0.26);
    for (const m of incoming) { const s = proj(m.p); const ang = Math.atan2((s.behind ? -1 : 1) * (s.y - H / 2), (s.behind ? -1 : 1) * (s.x - W / 2)); hx.save(); hx.translate(W / 2 + Math.cos(ang) * 120 * k, H / 2 + Math.sin(ang) * 120 * k); hx.rotate(ang); hx.beginPath(); hx.moveTo(16 * k, 0); hx.lineTo(-8 * k, -10 * k); hx.lineTo(-8 * k, 10 * k); hx.closePath(); hx.fill(); hx.restore(); }
  }
  const gh = Math.max(0, world.height(fl.pos.x, fl.pos.z));
  const tti = fl.vel.y < 0 ? (fl.pos.y - gh) / -fl.vel.y : 99;
  if (S.easy && S.autoPull > 0) { hx.fillStyle = '#7dff8a'; hx.fillText('AUTO PULL-UP', W / 2, H * 0.7); }
  else if (tti < 5 && Math.sin(S.t * 18) > 0) { hx.fillStyle = '#ffcf3a'; hx.fillText('PULL UP', W / 2, H * 0.7); }
  if (fl.stalled && Math.sin(S.t * 12) > 0) { hx.fillStyle = '#ffcf3a'; hx.fillText('STALL', W / 2, H * 0.74); }
  audio.set(me, me.firing, lockState, incoming.length > 0);
}

// ---------------------------------------------------------------- DOM HUD + minimap
let mini = null;
function buildMinimap() {
  const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d');
  const img = g.createImageData(200, 200);
  for (let j = 0; j < 200; j++) for (let i = 0; i < 200; i++) {
    const x = (i / 200 - 0.5) * 36000, z = (j / 200 - 0.5) * 36000, h = world.height(x, z), k = (j * 200 + i) * 4;
    const c3 = h < 0 ? [18, 52, 74] : h < 15 ? [170, 160, 120] : h > 1400 ? [220, 225, 230] : h > 800 ? [110, 105, 98] : [60 + h * 0.04, 95, 50];
    img.data[k] = c3[0]; img.data[k + 1] = c3[1]; img.data[k + 2] = c3[2]; img.data[k + 3] = 220;
  }
  g.putImageData(img, 0, 0);
  mini = c;
}
function updateDomHud() {
  const me = S.me;
  const sb = ui.querySelector('.scorebar');
  if (sb) sb.innerHTML = `<span class="ta">${S.score.a}</span><div class="bar"><i style="width:${S.score.a / ROUND_SCORE * 100}%;background:${TEAM.a.color}"></i></div><span class="vs">ROUND ${S.round} · first to ${ROUND_SCORE}</span><div class="bar r"><i style="width:${S.score.b / ROUND_SCORE * 100}%;background:${TEAM.b.color}"></i></div><span class="tb">${S.score.b}</span>`;
  const ins = ui.querySelector('.inst');
  if (ins && me && S.mode === 'fly') {
    const fl = me.fl;
    ins.innerHTML = `<div><b>${Math.round(fl.ias * 3.6)}</b><span>IAS km/h · M${fl.mach.toFixed(2)}</span></div>
      <div><b>${Math.round(fl.pos.y)}</b><span>ALT m</span></div>
      <div><b style="color:${fl.throttle > 1 ? '#ff9a2b' : '#fff'}">${fl.throttle > 1 ? 'AB' : Math.round(fl.throttle * 100) + '%'}</b><span>THR</span></div>
      <div><b style="color:${fl.load > 7.5 ? '#ff4d5a' : '#fff'}">${fl.load.toFixed(1)}</b><span>G</span></div>`;
    const ws = ui.querySelector('.weps');
    ws.innerHTML = `<div class="hpbar"><i style="width:${Math.max(0, me.hp / me.ac.hp * 100)}%;background:${me.hp / me.ac.hp < 0.3 ? '#ff4d5a' : '#7dff8a'}"></i></div>
      ${me.ac.gun ? `<div><span>GUN</span><b>${me.ammo}</b></div>` : ''}${me.ac.missiles.n ? `<div><span>${me.ac.missiles.name.split(' ')[0]}</span><b>${me.missilesLeft}</b></div>` : ''}${me.ac.bombs ? `<div><span>BOMBS</span><b>${me.bombs}</b></div>` : ''}<div><span>FLARES</span><b>${me.flares}</b></div>`;
  }
  // minimap
  const mm = ui.querySelector('.mini canvas');
  if (mm && mini) {
    const g = mm.getContext('2d'); g.clearRect(0, 0, 200, 200); g.drawImage(mini, 0, 0);
    const P = (x, z) => [(x / 36000 + 0.5) * 200, (z / 36000 + 0.5) * 200];
    for (const b of world.bases) { const [x, y] = P(b.x, b.z); g.fillStyle = b.dead ? '#777' : TEAM[b.team].color; g.fillRect(x - 4, y - 4, 8, 8); g.fillStyle = '#000'; g.fillRect(x - 2, y - 2, 4, 4); }
    for (const p of S.planes) {
      if (p.dead) continue;
      if (me && p.team !== me.team && p.ac.stealth && p.fl.pos.distanceTo(me.fl.pos) > 2500) continue;
      const [x, y] = P(p.fl.pos.x, p.fl.pos.z); const f = p.fl.fwd(new THREE.Vector3());
      g.fillStyle = p === me ? '#ffffff' : TEAM[p.team].color;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(f.x, -f.z)); g.beginPath(); g.moveTo(0, p === me ? -7 : -5); g.lineTo(p === me ? 4.5 : 3.5, 4); g.lineTo(p === me ? -4.5 : -3.5, 4); g.closePath(); g.fill(); g.restore();
    }
  }
  const sbd = ui.querySelector('.board');
  if (sbd) {
    sbd.style.display = keys.Tab ? 'grid' : 'none';
    if (keys.Tab) sbd.innerHTML = ['a', 'b'].map(t => `<div><h3 style="color:${TEAM[t].color}">${TEAM[t].name} · ${S.score[t]}</h3>${S.planes.filter(p => p.team === t).sort((x, y) => y.kills - x.kills).map(p => `<p class="${p === me ? 'me' : ''}"><span>${esc(p.name)}</span><span>${p.ac.short}</span><b>${p.kills}</b><i>${p.deaths}</i></p>`).join('')}</div>`).join('');
  }
}
function feed(html) {
  const el = ui.querySelector('.feed'); if (!el) return;
  const d = document.createElement('div'); d.innerHTML = html; el.prepend(d);
  setTimeout(() => d.remove(), 7000);
  while (el.children.length > 6) el.lastChild.remove();
}
function banner(text, color, secs = 2.4) {
  const el = ui.querySelector('.banner'); if (!el) return;
  el.textContent = text; el.style.color = color; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(banner.t); banner.t = setTimeout(() => el.classList.remove('show'), secs * 1000);
}

// ---------------------------------------------------------------- screens
function flyHud() {
  ui.innerHTML = `<div class="scorebar"></div><div class="feed"></div><div class="banner"></div><div class="inst"></div><div class="weps"></div>
    <div class="mini"><canvas width="200" height="200"></canvas></div><div class="board"></div>
    <div class="keys">${controlsHTML(S.me?.ac)}<i>H: bigger / smaller</i></div>
    <div class="clickme">${S.easy ? 'Steer with <b>WASD</b> or arrows · click to steer with the mouse / trackpad too' : 'Click to take control'}</div><div class="net" id="net">${S.online ? (S.host ? 'Hosting the world' : 'Connected to the world') : 'Connecting…'}</div>`;
}
// the control list, shown in the hangar and in flight (H toggles the big version)
function controlsHTML(ac) {
  const k = (keys2, what) => `<p><span>${keys2.map(x => `<kbd>${x}</kbd>`).join('')}</span>${what}</p>`;
  if (S.easy) return k(['W', 'A', 'S', 'D'], 'steer (or arrows / move the mouse)') + k(['Space'], 'guns (or click)') + k(['E'], 'missile, once it says LOCK (or right-click)') + k(['F'], 'flares when a missile is coming')
    + k(['Shift'], 'boost') + k(['Ctrl'], 'slow down') + (ac?.bombs ? k(['B'], 'hold to open the bay and drop bombs') : '') + k(['X'], 'zoom') + k(['V'], 'cockpit / chase view') + k(['C'], 'hold to look around') + k(['Tab'], 'scores');
  return k(['Mouse'], 'aim') + k(['Click'], 'guns') + k(['Right-click', 'Space'], 'missile') + k(['F'], 'flares') + k(['W', 'S'], 'throttle') + k(['Q', 'E'], 'roll') + k(['A', 'D'], 'rudder')
    + (ac?.bombs ? k(['G'], 'bay') + k(['B'], 'bomb') : '') + k(['C'], 'look') + k(['V'], 'view') + k(['Wheel', 'X'], 'zoom') + k(['Tab'], 'scores');
}
function showHangar() {
  S.mode = 'hangar'; document.exitPointerLock?.();
  header.style.display = ''; resize();
  const d = sd();
  ui.innerHTML = `<div class="hangar">
    <div class="hl"><h1>SKY<span>FRONT</span></h1>
      <p class="sub">One shared sky. Everyone who opens Skyfront flies in the same world, and bots fill the empty seats. Shoot down enemy jets, bomb their bases, first team to ${ROUND_SCORE} points takes the round.</p>
      <div class="stats"><div><b>${d.kills}</b><span>Kills</span></div><div><b>${d.deaths}</b><span>Deaths</span></div><div><b>${d.bases}</b><span>Bases</span></div><div><b>${d.wins}</b><span>Round wins</span></div></div>
      <div class="acs">${ORDER.map(id => { const a = AIRCRAFT[id]; return `<button class="ac ${id === S.pick ? 'on' : ''}" data-ac="${id}"><b>${a.short}</b><span>${a.role}</span></button>`; }).join('')}</div>
      <div class="acinfo" id="acinfo"></div>
      <div class="row"><button class="btn go" id="takeoff">TAKE OFF</button><span class="net" id="net">${S.online ? (S.host ? 'You are hosting the shared world' : 'Connected to the shared world') : 'Connecting to the shared world…'}</span></div>
      <div class="row small"><span class="lbl">Graphics</span><span class="seg">${['auto', 'low', 'medium', 'high'].map(q => `<button data-q="${q}" class="${getQualityName() === q ? 'on' : ''}">${q}</button>`).join('')}</span>
        <span class="lbl">Mouse</span><input type="range" min="0.4" max="2" step="0.05" value="${+localStorage.getItem('sky_sens') || 1}" id="sens"></div>
    </div>
    <div class="hr"><h3>HOW TO FLY</h3>      <div class="ctrlbox"><div class="row small"><span class="lbl">Controls</span><span class="seg" id="ctrlseg"><button data-ctrl="easy" class="${S.easy ? 'on' : ''}">Easy</button><button data-ctrl="pro" class="${S.easy ? '' : 'on'}">Pro (mouse aim)</button></span>
        <label class="chk"><input type="checkbox" id="inv" ${S.invert ? 'checked' : ''}> Invert up/down</label></div>
        <div class="row small"><span class="lbl">Using</span>${inputPickerHTML()}</div>
        <div class="ctrls" id="ctrls">${controlsHTML(AIRCRAFT[S.pick])}</div></div>
    </div></div>`;
  const info = () => {
    const a = AIRCRAFT[S.pick];
    const bar = (v, m) => `<i style="width:${Math.min(100, v / m * 100)}%"></i>`;
    ui.querySelector('#acinfo').innerHTML = `<h2>${a.name}</h2><p>${a.blurb}</p>
      <div class="bars"><span>Thrust/weight</span><div>${bar(a.thrustAB / (a.mass * G), 1.3)}</div><span>Turn</span><div>${bar(a.gMax * a.S / a.mass * 1000, 35)}</div><span>Roll</span><div>${bar(a.roll, 300)}</div><span>Armour</span><div>${bar(a.hp, 650)}</div></div>
      <p class="arms">${a.gun ? a.gun.name + ' · ' : ''}${a.missiles.n ? a.missiles.n + ' × ' + a.missiles.name + ' · ' : ''}${a.bombs ? a.bombs + ' × ' + a.bomb.name + ' · ' : ''}${a.flares} flares</p>`;
    // swap the preview jet
    if (S.preview) removePlane(S.preview);
    S.preview = createPlane({ id: 'preview', name: '', acId: S.pick, team: 'a', kind: 'preview' });
    S.preview.fl.pos.set(-6000, 2600, 2000); S.preview.fl.q.setFromEuler(new THREE.Euler(0.08, 0.6, -0.25)); S.preview.fl.throttle = 1.05;
  };
  info();
  ui.querySelectorAll('[data-ac]').forEach(b => b.onclick = () => { S.pick = b.dataset.ac; localStorage.setItem('sky_pick', S.pick); ui.querySelectorAll('[data-ac]').forEach(x => x.classList.toggle('on', x === b)); info(); });
  ui.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { setQuality(b.dataset.q); location.reload(); });
  ui.querySelector('#sens').oninput = e => localStorage.setItem('sky_sens', e.target.value);
  ui.querySelectorAll('[data-ctrl]').forEach(b => b.onclick = () => { S.easy = b.dataset.ctrl === 'easy'; localStorage.setItem('sky_ctrl', b.dataset.ctrl); ui.querySelectorAll('[data-ctrl]').forEach(x => x.classList.toggle('on', x === b)); ui.querySelector('#ctrls').innerHTML = controlsHTML(AIRCRAFT[S.pick]); });
  ui.querySelector('#inv').onchange = e => { S.invert = e.target.checked; localStorage.setItem('sky_inv', S.invert ? '1' : '0'); };
  bindInputPicker(ui);
  ui.querySelector('#takeoff').onclick = takeOff;
}
function takeOff() {
  audio.start();
  if (S.preview) { removePlane(S.preview); S.preview = null; }
  if (S.me) removePlane(S.me);
  const c = teamCounts();
  const team = S.me?.team || (c.a <= c.b ? 'a' : 'b');
  S.me = createPlane({ id: S.myId, name: Account.user?.name || 'Pilot', acId: S.pick, team, kind: 'me' });
  spawn(S.me);
  camPos.set(0, 6, 25);
  S.mode = 'fly'; S.sortieKills = 0; S.bayToggle = false;
  header.style.display = 'none'; resize();
  Account.update(d => { d.skyfront.sorties++; d.skyfront.plane = S.pick; });
  S.me.fl.assist = S.easy;
  flyHud(); if (!S.easy || !isTrackpad()) lockMouse();
  if (S.easy && !(+localStorage.getItem('sky_tips') >= 3)) { localStorage.setItem('sky_tips', (+localStorage.getItem('sky_tips') || 0) + 1); setTimeout(() => banner('WASD to steer · Space to shoot · E to fire a missile', '#ffffff', 5), 600); }
  manageBots();
}
function showPause() {
  document.exitPointerLock?.();
  const p = document.createElement('div'); p.className = 'pause';
  p.innerHTML = `<div class="pbox"><h2>PAUSED</h2><p class="sub">The war goes on without you, so be quick.</p><button class="btn go" id="res">Resume</button><button class="btn" id="hang">Back to hangar (counts as a bail out)</button></div>`;
  ui.appendChild(p);
  p.querySelector('#res').onclick = () => { p.remove(); lockMouse(); };
  p.querySelector('#hang').onclick = () => { p.remove(); if (S.me && !S.me.dead) applyDamage(null, S.me, 9999, 'crash'); showHangar(); };
}
function deadScreen() {
  let el = ui.querySelector('.deadscr');
  if (!el) { el = document.createElement('div'); el.className = 'deadscr'; ui.appendChild(el); }
  el.innerHTML = `<h2>SHOT DOWN</h2><p>${S.killer ? `by <b style="color:${TEAM[S.killer.team].color}">${esc(S.killer.name)}</b> in a ${S.killer.ac.short}` : 'You hit the ground.'}</p><p class="sub">${S.sortieKills} kill${S.sortieKills === 1 ? '' : 's'} this sortie</p>${S.deadT > 2 ? '<button class="btn go" id="again">Back to the hangar (Enter)</button>' : ''}`;
  el.querySelector('#again')?.addEventListener('click', showHangar);
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
const watch = fpsWatch(Q, () => { dropQuality(); toast('Graphics switched to Low for smoother flying'); });
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.mode === 'loading') { renderer.render(scene, camera); return; }
  watch();
  tick(dt);
  if (S.mode === 'dead') { S.deadT += dt; if (Math.floor(S.deadT * 4) !== Math.floor((S.deadT - dt) * 4)) deadScreen(); }
  updateCamera(dt); window.__sky.camHook?.(camera, dt); crash?.jitter(camera);
  world.update(dt, S.t, camera.position);
  drawHUD(dt);
  if (Math.floor(now / 100) !== Math.floor((now - dt * 1000) / 100)) updateDomHud();
  const cm = ui.querySelector('.clickme'); if (cm) cm.style.display = S.mode === 'fly' && document.pointerLockElement !== canvas ? 'block' : 'none';
  if (NORENDER) return;
  if (composer) composer.render(); else renderer.render(scene, camera);
}
// everything except drawing: also used by the headless tests to fast-forward the war
function tick(dt) {
  simulate(dt);   // the world keeps fighting while you're in the hangar
  if (S.host) {
    manageBots();
    S.scoreT -= dt;
    if (S.scoreT <= 0 && S.room) { S.scoreT = 1; S.room.send({ t: 'score', s: S.score, r: S.round, b: world.bases.map(b => [Math.round(b.hp), b.dead ? 1 : 0]) }); }
  }
  if (S.roundOver > 0) {
    S.roundOver -= dt;
    if (S.roundOver <= 0 && S.host) { S.score = { a: 0, b: 0 }; S.round++; for (const b of world.bases) if (b.dead) rebuildBase(b); }
  }
  updateAA(dt);
  wpn.update(dt, S.planes, world.bases);
  fx.update(dt); crash.update(dt);
  // respawn dead bots
  if (S.host) for (const p of S.planes) if (p.kind === 'bot' && p.dead) { if (p.deadT > 9) { p.brain = new Brain(p, p.brain.skill); spawn(p); } }
  // drop remote planes that went quiet
  for (const p of [...S.planes]) if (p.kind === 'remote' && performance.now() - p.seen > 6000) removePlane(p);
  updateVisuals(dt);
  // network: send my state (and the bots if hosting) ~12 times a second
  if (S.room) {
    S.netT -= dt;
    if (S.netT <= 0) {
      S.netT = 1 / 12;
      if (S.me && S.mode !== 'hangar') S.room.send({ t: 'st', s: pack(S.me) });
      if (S.host) S.room.send({ t: 'bots', l: S.planes.filter(p => p.kind === 'bot').map(pack) });
    }
  }
}

// ---------------------------------------------------------------- boot
ui.innerHTML = '<div class="loading">Rolling the jets out…</div>';
Promise.all([Account.ready, loadJets()]).then(() => {
  world = buildWorld(scene, renderer, Q);
  fx = new Particles(scene, Q.level === 'low' ? 4000 : 10000);
  crash = new Crash(scene, fx, world, camera);
  crash.onBoom = p => audio.boom(camera.position.distanceTo(p), 0.6);
  wpn = new Weapons(scene, fx, world.height);
  wpn.onHitPlane = (by, pl, dmg, kind) => applyDamage(by, pl, dmg, kind);
  wpn.onHitBase = (by, base, dmg) => damageBase(by, base, dmg);
  wpn.onBomb = b => { audio.boom(camera.position.distanceTo(b.p), 3); crash.addShake(b.p, 1.2); };
  buildMinimap();
  S.mode = 'hangar';
  showHangar();
  if (!new URLSearchParams(location.search).has('offline')) connect().then(() => { const n = ui.querySelector('#net'); if (n) n.textContent = S.online ? (S.host ? 'You are hosting the shared world' : 'Connected to the shared world') : 'Offline: just you and the bots'; });
  manageBots();
  requestAnimationFrame(frame);
});
window.__sky = { S, keys, takeOff, camera, get crash() { return crash; }, get fx() { return fx; }, showHangar, impact: () => predictImpact(S.me.fl.pos, S.me.fl.vel, world.height), steer(pl, turn) { const d = pl.fl.vel.clone().normalize(); const r = new THREE.Vector3(-d.z, 0, d.x); return steerTo(pl.fl, d.addScaledVector(r, turn).normalize(), {}); }, ff(secs) { for (let i = 0; i < secs * 30; i++) tick(1 / 30); }, get world() { return world; }, get wpn() { return wpn; }, aimDir, applyDamage };
