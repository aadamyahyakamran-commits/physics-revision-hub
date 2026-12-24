// VELOCITY LINE: street racing through an invented megacity. Race five rivals, run a five-track Grand Prix,
// chase medals and world records in Time Trial, or race friends with a room code.
import { guardZoom } from '../../core/input.js';
import * as THREE from 'three';
import { esc, toast, coinToast, fmt } from '../../core/ui.js';
import { mountShell, Pad, Music, xpLine } from '../../core/shell.js';
import { addXP, track as daily, hasUnlock, levelFor } from '../../core/progress.js';
import { draft, icon, best, saveBest, versus, scoreTable, closeDraft } from '../../core/run.js';
import { Rush, RUSH, UPS } from './rush.js';
import { ctx as actx, render, play, volume, blip, setRoom } from '../../core/audio.js';
import { Post } from '../../core/post.js';
import { Account, submitRecord, topRecords } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality } from '../../core/quality.js';
import { TRACKS, buildTrack, MEDALS, medalTime, medalFor, nextMedal } from './tracks.js';
import { buildWorld } from './world.js';
import { makeCarModel, CarPhysics, CAR_COLORS, loadCar } from './car.js';
import { CarFX } from './carfx.js';
import { Rival, DRIVERS, LEVELS, racingLine } from './rivals.js';
import './style.css';
guardZoom();

const shell = mountShell({ topic: 'Motion', accent: '#ffb02e' });
document.title = 'Motion · Physics Revision Hub';
const stage = document.createElement('div'); stage.id = 'stage'; document.body.appendChild(stage);
const Q = getQuality(), low = Q.level === 'low';
const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.level === 'high' ? 1.5 : 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
const post = new Post(renderer, { level: Q.level, bloom: 0.62, threshold: 1.0, exposure: 1, sat: 1.12, contrast: 0.22, vignette: 0.34, grain: 0.02, ca: 0.6, shadows: [0.95, 0.99, 1.06], lights: [1.03, 1, 0.97] });
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.3, 4000);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); const d = renderer.getPixelRatio(); post.setSize(Math.round(w * d), Math.round(h * d)); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const hud = document.createElement('div'); hud.className = 'hud'; stage.appendChild(hud);
const ov = document.createElement('div'); ov.className = 'ov'; stage.appendChild(ov);
const fmtT = ms => { if (ms == null) return '--:--.---'; const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, x = Math.floor(ms % 1000); return `${m}:${String(s).padStart(2, '0')}.${String(x).padStart(3, '0')}`; };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// ---------------- state
const st = {
  trackIdx: Math.min(TRACKS.length - 1, +(localStorage.getItem('vel_track') || 0)), color: localStorage.getItem('vel_color') || 'gold', kind: localStorage.getItem('vel_mode') || 'rush', rush: null, rushQ: 0, diff: localStorage.getItem('vel_diff') || 'easy',
  mode: 'menu', // menu | intro | countdown | race | done | lobby | paused
  track: null, world: null, carModel: null, phys: null, raceMs: 0, cpNext: 0, splits: [], lastCp: 6, cpSpeed: 0, countdown: 0,
  ghost: null, ghostModel: null, rec: [], recT: 0, room: null, players: new Map(), multi: false, finishers: [], rivals: [], gp: null,
  nitro: 0, nitroOn: false, drift: 0, driftT: 0, driftTotal: 0, pos: 1, slow: 0, me: null,
};
const recCache = {}, pilot = { s: 0, x: 0, v: 0, name: 'You' };

// ---------------- input
const keys = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (!e.repeat) onKey(e.code); keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
function onKey(c) {
  const m = st.mode;
  if (m === 'intro') { st.introT = 0; return; }
  if (c === 'KeyR' && m === 'race') respawn();
  if ((c === 'Backspace' || (c === 'Enter' && st.kind === 'trial')) && ['race', 'countdown'].includes(m) && !st.multi && !st.gp) startRace(true);
  if (m === 'rushend' && ['Enter', 'Space', 'KeyR'].includes(c)) { if (st.endT < performance.now()) startRush(); return; }
  if (m === 'rush' && c === 'KeyR') return startRush();
  if (c === 'Enter' && m === 'done') ov.querySelector('.go')?.click();
  if (c === 'Enter' && m === 'menu') ov.querySelector('#go')?.click();
  if (m === 'menu' && st.kind !== 'rush' && (c === 'ArrowLeft' || c === 'ArrowRight')) pickTrack((st.trackIdx + (c === 'ArrowRight' ? 1 : -1) + TRACKS.length) % TRACKS.length);
  if (c === 'Escape' || c === 'KeyP') { if (m === 'race' || m === 'countdown' || m === 'rush') pause(); else if (m === 'rushend') showMenu(); else if (m === 'paused') resume(); else if (m === 'done' && !st.multi) showMenu(); }
}
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const touch = { l: 0, r: 0, g: 0, b: 0, n: 0, d: 0 }, inp = { steer: 0, throttle: 0, brake: 0, drift: 0, nitro: 0 };
function input() {
  const P = Pad, kx = ((keys.KeyD || keys.ArrowRight || touch.r) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft || touch.l) ? 1 : 0);
  inp.steer = kx || Math.sign(P.lx) * Math.pow(Math.abs(P.lx), 1.35); inp.throttle = (keys.KeyW || keys.ArrowUp || touch.g) ? 1 : P.rt; inp.brake = (keys.KeyS || keys.ArrowDown || touch.b) ? 1 : P.lt; inp.drift = keys.Space || touch.d || P.b[1] || P.b[2] ? 1 : 0; inp.nitro = keys.ShiftLeft || keys.ShiftRight || touch.n || P.b[0] ? 1 : 0; return inp;
}

// ---------------- sound: a geared engine, tyres, wind and nitro, plus rendered one-shots
const audio = {
  start() {
    const c = actx(); if (!c || this.ok) return; this.ok = true; setRoom(1.6, 3, 0.4);
    const out = this.out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    const sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6); } sh.curve = cv;
    const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 1.2; this.eg = c.createGain(); this.eg.gain.value = 0.2; this.o = [];
    for (const [ty, m, g] of [['sawtooth', 1, 0.42], ['sawtooth', 1.007, 0.42], ['square', 0.5, 0.35], ['triangle', 2.01, 0.18]]) { const o = c.createOscillator(), a = c.createGain(); o.type = ty; a.gain.value = g; o.connect(a).connect(sh); o.start(); this.o.push([o, m]); }
    sh.connect(lp).connect(this.eg).connect(out);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; };
    this.wind = loop('bandpass', 700, 0.6); this.tyre = loop('bandpass', 1750, 5); this.nos = loop('highpass', 2400, 0.7);
    render('v-shift', 0.35, (oc, k) => { k.noise({ dur: 0.09, f: 1400, f2: 200, vol: 0.7, drive: 3 }); k.osc({ dur: 0.12, f: 120, f2: 50, vol: 0.6 }); k.noise({ t: 0.07, dur: 0.2, f: 900, type: 'bandpass', vol: 0.18 }); });
    render('v-hit', 0.6, (oc, k) => { k.noise({ dur: 0.05, f: 5200, vol: 0.8 }); k.noise({ dur: 0.3, f: 1500, f2: 180, vol: 0.9, drive: 4 }); k.osc({ dur: 0.25, f: 130, f2: 42, vol: 0.9, drive: 2 }); k.osc({ dur: 0.4, f: 1180, type: 'square', vol: 0.05 }); });
    render('v-boost', 1.1, (oc, k) => { k.noise({ dur: 0.9, a: 0.05, f: 500, f2: 5200, type: 'bandpass', vol: 0.7 }); k.osc({ dur: 0.8, f: 110, f2: 520, type: 'sawtooth', cut: 1800, vol: 0.25, drive: 2 }); });
    render('v-pass', 0.7, (oc, k) => { k.noise({ dur: 0.35, a: 0.16, f: 1500, f2: 420, type: 'bandpass', q: 0.8, vol: 0.9 }); k.osc({ dur: 0.35, a: 0.14, f: 260, f2: 150, type: 'sawtooth', cut: 1400, vol: 0.3 }); });
    render('v-cp', 0.7, (oc, k) => { k.osc({ dur: 0.18, f: 784, type: 'triangle', vol: 0.35 }); k.osc({ t: 0.08, dur: 0.5, f: 1175, type: 'triangle', vol: 0.4 }); });
    render('v-win', 2.4, (oc, k) => { [523, 659, 784, 1047, 1319].forEach((f, i) => { k.osc({ t: i * 0.1, dur: 1.4, f, type: 'sawtooth', cut: 3200, cut2: 500, vol: 0.14 }); k.osc({ t: i * 0.1, dur: 1.2, f: f / 2, type: 'triangle', vol: 0.12 }); }); k.noise({ t: 0.4, dur: 1.5, f: 6000, type: 'highpass', vol: 0.08 }); });
    render('v-thunder', 3.2, (oc, k) => { k.noise({ dur: 0.3, f: 1800, f2: 200, vol: 0.7, drive: 3 }); k.noise({ t: 0.1, dur: 2.8, f: 220, f2: 60, vol: 1, drive: 2 }); });
  },
  gear: 0, rpm: 0.2, dip: 0,
  set(sp, thr, on, slip, nitro, dt) {
    if (!this.ok) return; const c = actx(), t = c.currentTime, G = [0, 24, 44, 66, 90, 114, 150]; let g = this.gear; if (sp > G[g + 1] && g < 5) g++; else if (g && sp < G[g] - 5) g--; if (g !== this.gear) { if (g > this.gear && on) { play('v-shift', { vol: 0.35, rate: 0.9 + Math.random() * 0.2 }); this.dip = 0.09; } this.gear = g; }
    const want = 0.26 + 0.74 * Math.min(1.05, Math.max(0, sp - G[g] * 0.72) / (G[g + 1] - G[g] * 0.72)); this.rpm += (want - this.rpm) * Math.min(1, dt * 14); this.dip = Math.max(0, this.dip - dt); const f = 42 + this.rpm * 128 + (nitro ? 8 : 0);
    for (const [o, m] of this.o) o.frequency.setTargetAtTime(f * m, t, 0.02); this.lp.frequency.setTargetAtTime(420 + this.rpm * 1700 + thr * 1500, t, 0.04); this.eg.gain.setTargetAtTime(this.dip ? 0.04 : 0.085 + thr * 0.075, t, 0.03);
    this.wind.g.gain.setTargetAtTime(Math.min(0.22, sp * sp / 70000), t, 0.1); this.wind.b.frequency.setTargetAtTime(400 + sp * 9, t, 0.1); this.tyre.g.gain.setTargetAtTime(slip * 0.16, t, 0.05); this.nos.g.gain.setTargetAtTime(nitro ? 0.16 : 0, t, 0.06); this.out.gain.setTargetAtTime(on ? volume.sfx : 0, t, 0.08);
  },
};

// ---------------- track preview svg
function previewSVG(def) {
  const t = buildTrackCached(def);
  const pts = t.pos.filter((_, i) => i % 12 === 0);
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const s = Math.max(b - a, d - c) || 1;
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${((p.x - a) / s * 100 + (100 - (b - a) / s * 100) / 2).toFixed(1)},${((p.z - c) / s * 60 + (60 - (d - c) / s * 60) / 2).toFixed(1)}`).join('');
  return `<svg viewBox="-4 -4 108 68" preserveAspectRatio="xMidYMid meet"><path d="${path}" fill="none" stroke="#0007" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><path d="${path}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
const trackCache = {};
function buildTrackCached(def) { return trackCache[def.id] ||= buildTrack(def); }

// ---------------- menu
const DIFF = { Easy: '#7fdc6a', Medium: '#ffc531', Hard: '#ff5a6a' };
const medalIcon = (m, size = 16) => m ? `<svg class="medal" width="${size}" height="${size}" viewBox="0 0 20 20"><path d="M6 1h8l-2 6H8z" fill="${m.color}" opacity=".55"/><circle cx="10" cy="12.5" r="6.5" fill="${m.color}" stroke="#0006" stroke-width="1.5"/><path d="m10 9 1.1 2.3 2.4.3-1.8 1.6.5 2.4-2.2-1.2-2.2 1.2.5-2.4-1.8-1.6 2.4-.3z" fill="#0005"/></svg>` : '';
const KINDS = [['rush', 'Rush', 'Weave through traffic'], ['race', 'Race', 'Six cars on the grid'], ['gp', 'Grand Prix', 'Five tracks, points for every finish'], ['trial', 'Time Trial', 'Just you, the clock and your ghost'], ['friends', 'Friends', 'Same track, one room code']];
function pickTrack(i) { st.trackIdx = i; localStorage.setItem('vel_track', i); loadTrack(); showMenu(); }
function showMenu() {
  leaveRoomIfAny(false); closeDraft(); st.gp = null; if (st.track?.def !== wantDef()) loadTrack(); clearRace(); document.body.classList.remove('racing'); shell.hide(false); Music.play('velocity', 0.12);
  st.mode = 'menu'; hud.innerHTML = ''; ov.className = 'ov vmenu'; st.phys.place(24); st.carModel.visible = true; st.ghostModel.visible = false;
  const pbs = Account.data.racer.pbs, t = TRACKS[st.trackIdx], pb = pbs[t.id]?.ms, nm = nextMedal(t, pb), R = Account.data.racer;
  const rush = st.kind === 'rush'; ov.innerHTML = `<div class="mt"><h1>VELOCITY LINE</h1></div>
    ${rush ? `<div class="tinfo rinfo"><div class="rbest"><b>${fmt(best('velocity_rush'))}</b><span>best run</span></div><p>Skim past cars to build a combo and fill the nitro. With nitro on, drive straight through them. Three crashes and you're out.</p><h4>Top runs</h4><div class="rl"></div></div>` : `<div class="tinfo"><h2>${esc(t.name)}</h2><p><span class="d${t.diff[0]}">${t.diff}</span> · ${(buildTrackCached(t).length / 1000).toFixed(1)} km</p>
      <dl><dt>Your best</dt><dd>${medalIcon(medalFor(t, pb), 15)} ${fmtT(pb)}</dd><dt>${nm ? `${nm.name} medal` : 'All medals won'}</dt><dd>${nm ? fmtT(medalTime(t, nm)) : ''}</dd><dt>World record</dt><dd id="wr">${recCache[t.id]?.[0] ? fmtT(recCache[t.id][0].ms) : '…'}</dd></dl></div>`}
    <div class="tracks" ${rush ? 'hidden' : ''}>${TRACKS.map((k, i) => `<button class="trk ${i === st.trackIdx ? 'on' : ''}" data-i="${i}">${previewSVG(k)}<b>${esc(k.name)}</b><i>${medalIcon(medalFor(k, pbs[k.id]?.ms), 15)}</i></button>`).join('')}</div>
    <div class="modes">${KINDS.map(([id, n, d]) => `<button class="md0 ${st.kind === id ? 'on' : ''}" data-k="${id}"><b>${n}</b><span>${d}</span></button>`).join('')}</div>
    <div class="dock"><div class="cars"><span>Paint</span>${CAR_COLORS.map(c => `<button class="sw ${c.id === st.color ? 'on' : ''} ${c.lock && !hasUnlock('velocity', c.id) ? 'lk' : ''}" data-c="${c.id}" title="${c.name}${c.lock && !hasUnlock('velocity', c.id) ? ', level ' + levelFor('velocity', c.id) : ''}" style="background:#${c.hex.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
      ${st.kind === 'race' || st.kind === 'gp' ? `<div class="lvl"><span>Rivals</span>${LEVELS.map(l => `<button data-d="${l.id}" class="${st.diff === l.id ? 'on' : ''}">${l.name}</button>`).join('')}</div>` : ''}
      ${st.kind === 'friends' ? `<form id="jf"><input id="code" maxlength="5" placeholder="Room code" autocomplete="off"><button>Join</button></form>` : ''}
      <div class="career"><span><b>${R.wins || 0}</b> wins</span><span><b>${R.gps || 0}</b> cups</span><span><b>${fmt(R.races)}</b> races</span></div>
      <button class="go" id="go">${{ rush: 'RUSH', race: 'RACE', gp: 'START CUP', trial: 'DRIVE', friends: 'HOST' }[st.kind]}</button></div>
    <div class="side"><button class="lnk" id="ctl">Controls</button><label class="lnk">Graphics <select id="q">${['auto', 'low', 'medium', 'high'].map(q => `<option ${getQualityName() === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label><div class="hpop">${CONTROLS}</div></div>`;
  ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pickTrack(+b.dataset.i));
  ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; localStorage.setItem('vel_mode', st.kind); showMenu(); });
  ov.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { st.diff = b.dataset.d; localStorage.setItem('vel_diff', st.diff); showMenu(); });
  ov.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const cc = CAR_COLORS.find(c => c.id === b.dataset.c); if (cc.lock && !hasUnlock('velocity', cc.id)) { toast(`${cc.name} unlocks at level ${levelFor('velocity', cc.id)}`); return; } st.color = b.dataset.c; localStorage.setItem('vel_color', st.color); loadTrack(); showMenu(); });
  ov.querySelector('#q').onchange = e => { setQuality(e.target.value); location.reload(); }; ov.querySelector('#ctl').onclick = () => ov.querySelector('.hpop').classList.toggle('on');
  ov.querySelector('#jf')?.addEventListener('submit', e => { e.preventDefault(); joinRoom(ov.querySelector('#code').value); });
  ov.querySelector('#go').onclick = () => { audio.start(); if (st.kind === 'rush') return startRush(); if (st.kind === 'friends') return hostRoom(); if (st.kind === 'gp') { st.gp = { round: 0, pts: {}, start: st.trackIdx }; st.trackIdx = 0; } startRace(); };
  if (rush) scoreTable(ov.querySelector('.rl'), 'velocity_rush', 0, 5);
  if (!rush && !recCache[t.id]) topRecords('velocity_' + t.id, 1).then(r => { recCache[t.id] = r; const el = ov.querySelector('#wr'); if (el && TRACKS[st.trackIdx].id === t.id) el.textContent = r[0] ? fmtT(r[0].ms) : 'none yet'; });
}
const CONTROLS = `<div class="ctl"><div><b>Rush:</b> <kbd>A</kbd><kbd>D</kbd> change lanes, <kbd>Shift</kbd> or <kbd>Space</kbd> nitro, <kbd>S</kbd> brake, <kbd>R</kbd> restart</div><div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to drive</div><div><kbd>Space</kbd> slide the back out</div><div><kbd>Shift</kbd> nitro (races). Drifting and slipstreaming fill it</div><div><kbd>R</kbd> back to the last checkpoint</div><div><kbd>Enter</kbd> restart a time trial · <kbd>Esc</kbd> pause</div><div>Controller: left stick, triggers, <kbd>A</kbd> nitro, <kbd>B</kbd> drift</div></div>`;

// ---------------- loading a track
const wantDef = () => st.kind === 'rush' && !st.multi ? RUSH : TRACKS[st.trackIdx];
function loadTrack() {
  const def = wantDef(), hex = CAR_COLORS.find(c => c.id === st.color)?.hex ?? 0xffc531;
  if (st.track?.def.id !== def.id) {
    st.rush?.dispose(); st.rush = null; st.world?.dispose(); st.fx?.dispose(); st.fx = null; st.track = buildTrackCached(def); st.world = buildWorld(st.track, scene, Q, renderer); post.u.uExp.value = st.world.mood.exp; st.world.onThunder = () => { if (st.mode !== 'menu') play('v-thunder', { vol: 0.5, at: 0.4 + Math.random() }); };
    const ph = st.phys = new CarPhysics(st.track); st.fx = new CarFX(scene, low, st.world.mood.wet); st.carColor = null;
    ph.onBoost = () => { play('v-boost', { vol: 0.5 }); st.kick = 1; }; ph.onLand = v => { if (v > 5) { blip(80, 0.22, { type: 'sine', vol: Math.min(0.5, v * 0.03) }); st.bounce = Math.min(0.35, v * 0.02); } };
    ph.onWall = (v, side) => { if (v > 2) { play('v-hit', { vol: Math.min(0.6, v * 0.03), rate: 1.1 + Math.random() * 0.2 }); hitSparks(side); st.shake = Math.min(1, v * 0.05); dropDrift(); } };
  }
  if (st.carColor !== st.color) {
    if (st.carModel) scene.remove(st.carModel, st.ghostModel); st.carColor = st.color; st.carModel = makeCarModel(hex); st.ghostModel = makeCarModel(0x9fd8ff, { ghost: true }); st.ghostModel.visible = false; scene.add(st.carModel, st.ghostModel);
  }
  clearRace(); syncCarModel(0); placeCamera(true);
}
function clearRace() {
  for (const r of st.rivals) scene.remove(r.model); st.rivals = []; for (const pl of st.players.values()) if (pl.model) { scene.remove(pl.model); pl.model = null; }
  st.fx.clear(); if (st.rush) { st.rush.cars.length = st.rush.coins.length = 0; st.rush.draw(0); } const ph = st.phys, up = new THREE.Vector3(0, 1, 0); st.me = st.fx.add({ main: true, model: st.carModel, get up() { return ph.n; }, vel: o => o.copy(ph.v), get speed() { return ph.speed(); }, get ground() { return ph.grounded; }, slide: 0, nitro: false, brake: false });
}
const _hs = new THREE.Vector3();
function hitSparks(side) { const ph = st.phys; _hs.crossVectors(ph.f, ph.n).multiplyScalar(side * 1.05).add(ph.p).addScaledVector(ph.n, 0.5); st.fx.sparks(_hs, ph.v, low ? 10 : 24); }

function ghostKey() { return `vel_ghost_${Account.user?.uid}_${st.track.def.id}`; }
function loadGhost() {
  try { const g = JSON.parse(localStorage.getItem(ghostKey()) || 'null'); st.ghost = g; } catch { st.ghost = null; }
}

// ---------------- race flow
const racing = () => st.kind !== 'trial' || st.multi;
function startRace(quick = false) {
  audio.start(); loadTrack(); ov.className = 'ov'; ov.innerHTML = ''; document.body.classList.add('racing'); shell.hide(true);
  const ph = st.phys, t = st.track, grid = racing() && !st.multi, L = LEVELS.find(l => l.id === st.diff) || LEVELS[0];
  ph.place(grid ? 8 : 6); if (grid) ph.p.addScaledVector(t.right[8], 3.1);
  if (st.multi) { const order = [st.room.id, ...st.players.keys()].sort(), k = order.indexOf(st.room.id); ph.place(8 + (k >> 1) * 13); ph.p.addScaledVector(t.right[8], k % 2 ? 3.1 : -3.1); }
  if (grid) {
    st.gp ||= null; const who = st.gp?.who || DRIVERS.filter(d => d.color !== CAR_COLORS.find(c => c.id === st.color)?.hex).sort(() => Math.random() - 0.5).slice(0, 5); if (st.gp) st.gp.who = who;
    const T = t.def.author, order = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    who.forEach((d, k) => { const m = makeCarModel(d.color); scene.add(m); const f = L.f[0] + (L.f[1] - L.f[0]) * (k / 4) + (Math.random() - 0.5) * 0.03; const r = new Rival(t, m, d, T * f, { i: 8 + (order[k] + 1) * 14, x: order[k] % 2 ? 3.1 : -3.1 }); st.rivals.push(r); r.fxc = st.fx.add({ model: m, up: r.up, vel: o => o.copy(r.fwd).multiplyScalar(r.v), get speed() { return r.v; }, get slide() { return Math.max(0, Math.abs(r.slip) * 3 - 0.35); }, get nitro() { return r.burn > 0; }, brake: false }); });
  }
  Object.assign(st, { raceMs: 0, cpNext: 0, splits: [], lastCp: 6, cpSpeed: 0, rec: [], recT: 0, nitro: racing() ? 0.35 : 0, nitroOn: false, drift: 0, driftT: 0, driftTotal: 0, pos: grid ? 6 : 1, slow: 0, tow: 0, shake: 0, kick: 0, early: false, resultsAt: 0, startDist: 0, kicked: false });
  st.introT = quick || st.multi ? 0 : 3.4; st.mode = st.introT ? 'intro' : 'countdown'; st.countdown = 3; st.lastShownCount = null; acc = 0;
  loadGhost(); st.ghostModel.visible = !racing() && !!st.ghost; Music.play('velocity', 0.35);
  const tb = 'ontouchstart' in window ? `<div class="touch l"><button data-t="l">◀</button><button data-t="r">▶</button></div><div class="touch r"><button data-t="b">BRK</button><button data-t="d">DRIFT</button>${racing() ? '<button data-t="n">N₂O</button>' : ''}<button data-t="g">GO</button></div>` : '';
  hud.innerHTML = `<div class="place">${racing() ? `<b>${st.pos}</b><span>/${st.rivals.length + st.players.size + 1}</span>` : ''}</div><div class="timer">0:00.000</div><div class="target"></div><div class="split"></div>
    <div class="map">${mapSVG(t)}</div><div class="driftc"></div><div class="call"></div>
    <div class="speedo"><svg viewBox="0 0 200 120"><path class="bg" d="M20 110A80 80 0 0 1 180 110" pathLength="100"/><path class="rp" d="M20 110A80 80 0 0 1 180 110" pathLength="100"/></svg><b>0</b><span>km/h</span><i class="gr">1</i>${racing() ? '<div class="nos"><i></i></div>' : ''}</div>
    <div class="count"></div><div class="intro"><b>${esc(t.def.name)}</b><span>${st.gp ? `Grand Prix · Race ${st.gp.round + 1} of ${TRACKS.length}` : st.multi ? 'Friends race' : racing() ? `${L.name} rivals` : 'Time trial'}</span></div>${tb}`;
  hud.querySelectorAll('[data-t]').forEach(b => { const k = b.dataset.t; b.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = 1; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { touch[k] = 0; })); });
  E = { place: hud.querySelector('.place b'), tm: hud.querySelector('.timer'), split: hud.querySelector('.split'), spd: hud.querySelector('.speedo b'), rp: hud.querySelector('.rp'), gr: hud.querySelector('.gr'), nos: hud.querySelector('.nos i'), drift: hud.querySelector('.driftc'), call: hud.querySelector('.call'), cd: hud.querySelector('.count'), intro: hud.querySelector('.intro'), dots: [...hud.querySelectorAll('.map circle')] }; hud.classList.toggle('prep', !!st.introT);
  if (!racing()) { const nm = nextMedal(t.def, Account.data.racer.pbs[t.def.id]?.ms) || MEDALS[0]; hud.querySelector('.target').innerHTML = `${medalIcon(nm, 15)} ${nm.name} ${fmtT(medalTime(t.def, nm))}`; }
  syncCarModel(0); placeCamera(true); st.fx.cars.forEach(c => c.fresh = true);
}
let E = null, mapB = null;
function mapSVG(t) {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const pts = t.pos.filter((_, i) => i % 14 === 0 && i <= t.finish); for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  const s = 100 / Math.max(b - a, d - c), ox = (100 - (b - a) * s) / 2, oy = (100 - (d - c) * s) / 2; mapB = p => [(100 - ((p.x - a) * s + ox)).toFixed(1), (100 - ((p.z - c) * s + oy)).toFixed(1)];
  const D = pts.map((p, i) => (i ? 'L' : 'M') + mapB(p).join(',')).join(''), f = mapB(t.pos[t.finish]);
  return `<svg viewBox="-6 -6 112 112"><path d="${D}" class="o"/><path d="${D}" class="n"/><rect x="${f[0] - 3}" y="${f[1] - 3}" width="6" height="6" fill="#fff"/>${[...st.rivals.map(r => '#' + r.color.toString(16).padStart(6, '0')), ...[...st.players.values()].map(p => '#' + (CAR_COLORS.find(c => c.id === p.color)?.hex || 0xffffff).toString(16).padStart(6, '0')), 'me'].map(c => `<circle r="${c === 'me' ? 5 : 3.6}" cx="-50" cy="0" fill="${c === 'me' ? '#fff' : c}" ${c === 'me' ? 'stroke="#ffb02e" stroke-width="3"' : ''}/>`).join('')}</svg>`;
}
let callT = 0;
function call(text, sub = '', big = false) { if (!E) return; E.call.innerHTML = `<b class="${big ? 'big' : ''}">${text}</b>${sub ? `<span>${sub}</span>` : ''}`; E.call.classList.remove('on'); void E.call.offsetWidth; E.call.classList.add('on'); clearTimeout(callT); callT = setTimeout(() => E?.call.classList.remove('on'), 1500); }
function respawn() { st.phys.place(st.lastCp, st.cpSpeed); st.me.fresh = true; dropDrift(); placeCamera(true); post.u.uFlash.value = 0.35; blip(300, 0.15, { vol: 0.1 }); }
function showSplit(ms, prev) {
  const el = E.split; if (prev == null) { el.textContent = fmtT(ms); el.style.color = '#fff'; } else { const d = ms - prev; el.textContent = (d <= 0 ? '−' : '+') + (Math.abs(d) / 1000).toFixed(3); el.style.color = d <= 0 ? '#7dff8a' : '#ff7d7d'; }
  el.classList.add('show'); clearTimeout(showSplit.t); showSplit.t = setTimeout(() => el.classList.remove('show'), 1700);
}
function dropDrift() { st.drift = 0; st.driftT = 0; if (E) E.drift.classList.remove('on'); }
function bankDrift() { const p = Math.round(st.drift / 10) * 10; if (p >= 100) { st.driftTotal += p; daily('velocity', 'drift', p); call(p >= 1500 ? 'INSANE DRIFT' : p >= 700 ? 'GREAT DRIFT' : 'DRIFT', '+' + fmt(p)); if (p >= 700) blip(990, 0.2, { vol: 0.12, wet: 0.3 }); } dropDrift(); }
// ---------------- rush
const _c1 = new THREE.Vector3();
const RCB = {
  say: (a, b, big) => call(a, b, big), coin: () => { st.coinN = (st.coinT || 0) > st.raceMs ? Math.min(12, (st.coinN || 0) + 1) : 0; st.coinT = st.raceMs + 900; blip(880 * 2 ** (st.coinN / 12), 0.09, { vol: 0.07 }); },
  lost: () => { st.cm10 = 0; },
  nitro: () => { play('v-boost', { vol: 0.5, rate: 1.15 }); st.kick = 1; Pad.rumble(0.5, 200); },
  near: (c, pts, side, skim) => { const R = st.rush, n = R.combo; play('v-pass', { vol: skim ? 0.9 : 0.4, pan: Math.max(-0.9, Math.min(0.9, side * 0.7)), rate: 0.95 + Math.min(0.5, n * 0.02) }); if (skim) { blip(440 * 2 ** (Math.min(24, n / 2) / 12), 0.12, { vol: 0.1 }); pop2(`SKIM +${fmt(pts)}`, side); st.shake = Math.max(st.shake || 0, 0.25); } const m = Math.floor(n / 10); if (m > (st.cm10 || 0)) call(n >= 50 ? 'UNTOUCHABLE' : n >= 30 ? 'INSANE' : n >= 20 ? 'ON FIRE' : 'NICE', `×${n}`); st.cm10 = m; if (n >= 20 && !R.did) { R.did = 1; daily('velocity', 'drift', 1500); } },
  smash: (c, pts) => { play('v-hit', { vol: 0.8, rate: 0.75 + Math.random() * 0.3 }); st.shake = 0.7; st.kick = Math.max(st.kick || 0, 0.5); st.fx.sparks(st.rush.spot(c, _c1), st.phys.v, low ? 16 : 40); pop2(`SMASH +${fmt(pts)}`, Math.sign(c.x - st.rush.x), 'sm'); Pad.rumble(0.9, 120); },
  scrape: (sd, v) => { play('v-hit', { vol: Math.min(0.45, v * 0.03), rate: 1.3 }); hitSparks(sd); st.shake = Math.max(st.shake || 0, 0.4); },
  crash: (over, c) => { st.cm10 = 0; play('v-hit', { vol: 1, rate: 0.6 }); blip(70, 0.4, { vol: 0.4 }); st.shake = 1.5; st.fx.sparks(st.rush.spot(c, _c1), st.phys.v, low ? 30 : 80); post.u.uFlash.value = 0.5; Pad.rumble(1, 350); st.slow = over ? 2.4 : 0.35; if (over) { Music.intensity(0.1); call('WRECKED', '', true); setTimeout(() => { if (st.mode === 'rush' && st.rush.wreck) rushEnd(); }, 1700); } else call(st.rush.hull === 1 ? 'LAST ONE' : 'CRASH', st.rush.hull === 1 ? 'One more and you\'re out' : '', st.rush.hull === 1); },
  gate: n => { play('v-cp', { vol: 0.5, wet: 0.2 }); st.rush.gain(250); if (n % 2) rushDraft(); else call('CHECKPOINT', '+' + fmt(Math.round(250 * st.rush.mult()))); },
};
let popN = 0; function pop2(t, side, cls = '') { const L = E?.pops; if (!L) return; const e = L.children[popN = (popN + 1) % L.children.length]; e.textContent = t; e.className = ''; e.style.left = 50 + side * 9 + (Math.random() - 0.5) * 3 + '%'; void e.offsetWidth; e.className = 'on ' + cls; }
async function rushDraft() {
  const R = st.rush, was = st.rushQ; st.mode = 'draft'; Music.intensity(0.3); const c = await draft({ pool: UPS, have: R.have, title: `Checkpoint ${R.gates}`, sub: `${fmt(R.score)} points so far`, rerolls: 1 }); if (st.mode !== 'draft' || st.rush !== R || st.rushQ !== was) return; if (c?.id === 'hull') R.hull++; st.mode = 'rush'; st.slow = 0.7; R.safe = Math.max(R.safe, 0.8); last = performance.now(); Music.intensity(0.8);
}
function startRush() {
  audio.start(); closeDraft(); st.kind = 'rush'; st.gp = null; loadTrack(); st.rush ||= new Rush(scene, st.track, low, RCB); const R = st.rush; R.reset(); st.rushQ++; ov.className = 'ov'; ov.innerHTML = ''; document.body.classList.add('racing'); shell.hide(true); Music.play('velocity', 0.8);
  Object.assign(st, { mode: 'rush', raceMs: 0, slow: 0, shake: 0, kick: 0.6, nitroOn: false, tow: 0, drift: 0, finalMs: 0, passed: false, cm10: 0 }); st.ghostModel.visible = false; R.apply(st.phys); st.carModel.visible = true;
  const tb = 'ontouchstart' in window ? `<div class="touch l"><button data-t="l">◀</button><button data-t="r">▶</button></div><div class="touch r"><button data-t="n">N₂O</button></div>` : '';
  hud.innerHTML = `<div class="rsc"><b>0</b><span></span></div><div class="cmbo"><b></b><i><u></u></i></div><div class="hul"></div><div class="rpops">${'<span></span>'.repeat(8)}</div><div class="call"></div><div class="ups"></div>
    <div class="speedo"><svg viewBox="0 0 200 120"><path class="bg" d="M20 110A80 80 0 0 1 180 110" pathLength="100"/><path class="rp" d="M20 110A80 80 0 0 1 180 110" pathLength="100"/></svg><b>0</b><span>km/h</span><i class="gr">1</i></div><div class="bnos"><span>NITRO <kbd>Shift</kbd></span><i><u></u></i></div>${tb}`; hud.className = 'hud';
  hud.querySelectorAll('[data-t]').forEach(b => { const k = b.dataset.t; b.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = 1; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { touch[k] = 0; })); });
  E = { rush: true, sc: hud.querySelector('.rsc b'), sb: hud.querySelector('.rsc span'), cm: hud.querySelector('.cmbo'), cb: hud.querySelector('.cmbo b'), cu: hud.querySelector('.cmbo u'), hul: hud.querySelector('.hul'), pops: hud.querySelector('.rpops'), call: hud.querySelector('.call'), ups: hud.querySelector('.ups'), spd: hud.querySelector('.speedo b'), rp: hud.querySelector('.rp'), gr: hud.querySelector('.gr'), bn: hud.querySelector('.bnos'), bu: hud.querySelector('.bnos u') };
  syncCarModel(0); placeCamera(true); st.fx.cars.forEach(c => c.fresh = true); const b = best('velocity_rush'); call(b ? `BEAT ${fmt(b)}` : 'SKIM PAST THEM', b ? '' : 'The closer you pass, the more you score', false);
}
function rushFrame(dt) {
  const R = st.rush; st.raceMs += dt * 1000; const n = Math.max(1, Math.ceil(dt / 0.012)), I = { steer: inp.steer, brake: inp.brake, nitro: inp.nitroKey || keys.Space || touch.n }; for (let i = 0; i < n && st.mode === 'rush'; i++) R.step(dt / n, I); R.apply(st.phys); st.nitroOn = R.on; pilot.s = R.s; if (!E?.rush) return;
  hudT -= dt; if (hudT > 0) return; hudT = 0.05; const T = (k, v, f) => { if (E['_' + k] !== v) { E['_' + k] = v; f(v); } }, b = best('velocity_rush'), sc = Math.floor(R.score); T('sc', sc, v => E.sc.textContent = fmt(v)); T('sb', b && sc < b ? `best ${fmt(b)}` : b ? 'new best' : `${(R.dist / 1000).toFixed(1)} km`, v => E.sb.textContent = v); if (b && sc > b && !st.passed) { st.passed = true; call('NEW BEST', fmt(sc), true); [784, 988, 1175, 1568].forEach((f, i) => blip(f, 0.25, { at: i * 0.07, vol: 0.1, wet: 0.3 })); }
  T('cb', R.combo, v => { E.cb.textContent = '×' + v; E.cm.classList.toggle('on', v > 1); E.cm.style.setProperty('--h', Math.min(1, v / 40)); E.cb.classList.remove('b'); void E.cb.offsetWidth; E.cb.classList.add('b'); }); E.cu.style.transform = `scaleX(${Math.max(0, R.comboT / R.keepT).toFixed(2)})`;
  T('hu', R.hull + '/' + R.max, () => E.hul.innerHTML = Array.from({ length: Math.max(R.max, R.hull) }, (_, i) => `<i class="${i < R.hull ? '' : 'x'}"></i>`).join('')); E.bu.style.transform = `scaleX(${R.nitro.toFixed(3)})`; T('bn', (R.on ? 2 : R.nitro > 0.98 ? 1 : 0), v => { E.bn.classList.toggle('on', v === 2); E.bn.classList.toggle('full', v === 1); }); T('up', JSON.stringify(R.have), () => E.ups.innerHTML = UPS.filter(u => R.have[u.id]).map(u => `<span style="color:${u.color}">${icon(u.icon)}${R.have[u.id] > 1 ? `<b>${R.have[u.id]}</b>` : ''}</span>`).join(''));
}
function rushEnd() {
  const R = st.rush, sc = Math.floor(R.score), before = Account.data.lvlxp || 0, res = saveBest('velocity_rush', sc), xp = Math.round(40 + Math.sqrt(sc) * 2.2 + (res.fresh ? 80 : 0)), coins = 8 + R.got + R.smashed * 2 + (res.fresh ? 20 : 0); st.mode = 'rushend'; st.endT = performance.now() + 450; addXP(xp); Account.addCoins(coins); daily('velocity', 'laps'); Account.update(d => { d.racer.races++; }); document.body.classList.remove('racing'); shell.hide(false); hud.innerHTML = ''; E = null; if (res.fresh) play('v-win', { vol: 0.7, wet: 0.3 });
  ov.className = 'ov res'; ov.innerHTML = `<div class="rbox"><h2 class="big">${fmt(sc)}</h2><p>${esc(versus(res, sc))}</p><div class="rst"><span><b>${(R.dist / 1000).toFixed(1)} km</b>driven</span><span><b>${R.skims}</b>skims</span><span><b>×${R.topCombo}</b>best combo</span><span><b>${R.smashed}</b>smashed</span></div>${xpLine(before, xp)}<p>+${coins} coins</p><h4>Top runs</h4><div class="rl"></div><div class="row"><button class="go" id="again">AGAIN</button><button class="lnk" id="menu">Menu</button><span class="kh">Space to go again</span></div></div>`; ov.querySelector('#again').onclick = startRush; ov.querySelector('#menu').onclick = showMenu; scoreTable(ov.querySelector('.rl'), 'velocity_rush', sc, 6);
}

function pause() { if (st.multi) return; st.was = st.mode; st.mode = 'paused'; ov.className = 'ov pause'; shell.hide(false); ov.innerHTML = `<div class="pbox"><h2>Paused</h2><button class="go" id="r">RESUME</button><div class="row">${st.gp ? '' : '<button class="lnk" id="a">Restart</button>'}<button class="lnk" id="m">${st.gp ? 'Leave the cup' : 'Back to menu'}</button></div>${CONTROLS}</div>`; ov.querySelector('#r').onclick = resume; ov.querySelector('#a')?.addEventListener('click', () => st.kind === 'rush' ? startRush() : startRace(true)); ov.querySelector('#m').onclick = showMenu; }
function resume() { st.mode = st.was; ov.className = 'ov'; ov.innerHTML = ''; shell.hide(true); }

function finish() {
  st.mode = 'done'; st.slow = 0.9; bankDrift(); const ms = Math.round(st.raceMs), r = st.rivals; st.doneS = st.phys.i * st.track.SP; st.doneV = st.phys.speed(); const L0 = st.phys.local(st.phys.i); st.doneX = L0.d;
  st.pos = racing() ? rank() : 1; st.finalMs = ms; Music.intensity(1); play(st.pos === 1 ? 'v-win' : 'v-cp', { vol: 0.8, wet: 0.3 }); if (racing()) call(st.pos === 1 ? 'YOU WIN' : ORD[st.pos].toUpperCase(), '', true); else call('FINISH', fmtT(ms), true);
  if (st.multi) { st.room?.send({ t: 'fin', name: Account.user?.name, ms }); addFinisher(Account.user?.name, ms, true); }
  setTimeout(() => { if (st.mode === 'done') results(ms); }, 2300);
}
function rank() { let p = 1; const s = pilot.s; for (const r of st.rivals) if (r.done != null ? (st.mode !== 'done' || r.done < st.raceMs) : r.s > s) p++; for (const q of st.players.values()) if ((q.s || 0) > s) p++; return p; }
const PTS = [10, 8, 6, 5, 4, 3], XP = [420, 300, 220, 160, 120, 90], CO = [60, 42, 32, 24, 18, 14];
async function results(ms) {
  const id = st.track.def.id, old = Account.data.racer.pbs[id], L = LEVELS.find(l => l.id === st.diff) || LEVELS[0], before = Account.data.lvlxp || 0; let coins, xp, html = '', title = '', sub = '', btns = '';
  document.body.classList.remove('racing'); shell.hide(false); hud.innerHTML = ''; E = null; daily('velocity', 'laps');
  if (!racing()) {
    const isPB = !old || ms < old.ms, medal = medalFor(st.track.def, ms), oldMedal = medalFor(st.track.def, old?.ms), fresh = medal && (!oldMedal || MEDALS.indexOf(medal) < MEDALS.indexOf(oldMedal));
    coins = 15 + Math.round(st.track.length / 60) + (isPB ? 20 : 0) + (medal ? { author: 60, gold: 35, silver: 20, bronze: 10 }[medal.id] * (fresh ? 2 : 1) : 0); xp = 80 + (isPB ? 80 : 0) + (medal ? { author: 260, gold: 180, silver: 120, bronze: 70 }[medal.id] : 0);
    if (medal) daily('velocity', 'medals'); Account.update(d => { d.racer.races++; if (isPB) d.racer.pbs[id] = { ms, splits: st.splits.slice(), at: Date.now() }; });
    if (isPB) { try { localStorage.setItem(ghostKey(), JSON.stringify(st.rec)); } catch {} }
    title = fmtT(ms); sub = isPB ? (old ? `New best, ${((old.ms - ms) / 1000).toFixed(3)} s quicker` : 'Your first time here') : `${((ms - old.ms) / 1000).toFixed(3)} s off your best`;
    html = `<div class="medals">${MEDALS.map(m => `<div class="md ${medal && MEDALS.indexOf(medal) <= MEDALS.indexOf(m) ? 'got' : ''} ${fresh && m === medal ? 'new' : ''}">${medalIcon(m, 30)}<b>${m.name}</b><span>${fmtT(medalTime(st.track.def, m))}</span></div>`).join('')}</div><h4>Leaderboard</h4><div class="lb" id="lb"><span></span><span>Loading…</span><span></span></div>`;
    btns = `<button class="go" id="again">AGAIN</button><button class="lnk" id="next">Next track</button><button class="lnk" id="menu">Menu</button>`;
    submitRecord('velocity_' + id, ms).then(() => topRecords('velocity_' + id, 8)).then(rs => { recCache[id] = rs; const el = ov.querySelector('#lb'); if (el) el.innerHTML = rs.map((r, i) => `<span>${i + 1}</span><span class="${r.uid === Account.user?.uid ? 'me' : ''}">${esc(r.name)}</span><span>${fmtT(r.ms)}</span>`).join('') || '<span></span><span>No times yet</span><span></span>'; }).catch(() => {});
  } else {
    const p = st.multi ? 1 + st.finishers.filter(f => !f.me && f.ms < ms).length : st.pos, won = p === 1; coins = CO[Math.min(5, p - 1)]; xp = Math.round(XP[Math.min(5, p - 1)] * (st.multi ? 1 : L.xp) + st.driftTotal / 25); if (won && !st.multi) daily('velocity', 'racewins');
    Account.update(d => { d.racer.races++; if (won) d.racer.wins = (d.racer.wins || 0) + 1; });
    const V = racingLine(st.track), rows = [{ name: Account.user?.name || 'You', ms, me: true }, ...st.rivals.map(r => ({ name: r.name, ms: r.done ?? ms + Math.max(120, (st.track.finish * st.track.SP - r.s) / Math.max(40, V.v[r.i | 0] * r.k) * 1000) }))].sort((a, b) => a.ms - b.ms);
    title = won ? 'You win' : `${ORD[p]} place`; sub = `${esc(st.track.def.name)} · ${fmtT(ms)}${st.driftTotal ? ` · ${fmt(st.driftTotal)} drift points` : ''}`;
    if (st.gp) {
      const G = st.gp; rows.forEach((r, i) => { G.pts[r.name] = (G.pts[r.name] || 0) + PTS[i]; }); G.me = rows.find(r => r.me).name; const last = G.round === TRACKS.length - 1, tot = rows.map(r => ({ ...r, p: G.pts[r.name] })).sort((a, b) => b.p - a.p), my = tot.findIndex(r => r.me) + 1;
      html = `<div class="two"><div><h4>Race ${G.round + 1}</h4><div class="lb">${rows.map((r, i) => `<span>${i + 1}</span><span class="${r.me ? 'me' : ''}">${esc(r.name)}</span><span>+${PTS[i]}</span>`).join('')}</div></div><div><h4>Standings</h4><div class="lb">${tot.map((r, i) => `<span>${i + 1}</span><span class="${r.me ? 'me' : ''}">${esc(r.name)}</span><span>${r.p}</span>`).join('')}</div></div></div>`;
      if (last) { title = my === 1 ? 'Grand Prix won' : `${ORD[my]} in the Grand Prix`; coins += [250, 140, 90, 40, 30, 20][my - 1]; xp += [900, 500, 320, 180, 120, 100][my - 1]; if (my === 1) { Account.update(d => { d.racer.gps = (d.racer.gps || 0) + 1; }); play('v-win', { vol: 0.8, wet: 0.4 }); } btns = `<button class="go" id="menu">DONE</button>`; }
      else { G.round++; btns = `<button class="go" id="gpn">NEXT RACE</button><button class="lnk" id="menu">Leave the cup</button>`; }
    } else if (st.multi) { html = `<h4>This race</h4><div class="lb" id="raceRes"></div>`; btns = st.room?.isHost ? '<button class="go" id="lobby">LOBBY</button>' : '<span class="wait">Waiting for the host to start the next one</span>'; }
    else { html = `<div class="lb big">${rows.map((r, i) => `<span>${i + 1}</span><span class="${r.me ? 'me' : ''}">${esc(r.name)}</span><span>${i ? '+' + ((r.ms - rows[0].ms) / 1000).toFixed(2) : fmtT(r.ms)}</span>`).join('')}</div>`; btns = `<button class="go" id="again">AGAIN</button><button class="lnk" id="next">Next track</button><button class="lnk" id="menu">Menu</button>`; }
  }
  Account.addCoins(coins); coinToast(coins, 'race'); addXP(xp);
  ov.className = 'ov res'; ov.innerHTML = `<div class="rbox"><h2>${title}</h2><p>${sub}</p>${html}${xpLine(before, xp)}<div class="row">${btns}</div></div>`; renderRaceResults();
  const on = (q, f) => ov.querySelector(q)?.addEventListener('click', f);
  on('#again', () => startRace(true)); on('#next', () => { st.trackIdx = (st.trackIdx + 1) % TRACKS.length; localStorage.setItem('vel_track', st.trackIdx); startRace(); }); on('#gpn', () => { st.trackIdx = st.gp.round; startRace(); }); on('#menu', () => { if (st.gp) st.trackIdx = st.gp.start; loadTrack(); showMenu(); }); on('#lobby', () => { st.room.send({ t: 'lobby' }); showLobby(); });
}

// ---------------- multiplayer
function meInfo() { return { name: Account.user?.name || 'Guest', color: st.color }; }
function leaveRoomIfAny(toastIt = true) {
  if (!st.room) return; st.room.close(); st.room = null; st.multi = false;
  for (const pl of st.players.values()) if (pl.model) scene.remove(pl.model); st.players.clear(); if (toastIt) toast('Left room');
}
function setupRoom(room) {
  room.on('msg', (m, from) => {
    if (m.t === 'hello') { const pl = st.players.get(m.from) || {}; Object.assign(pl, { name: m.name, color: m.color }); st.players.set(m.from, pl); if (st.mode === 'lobby') showLobby(); if (room.isHost && !m.reply) room.send({ t: 'hello', ...meInfo(), reply: true }); }
    else if (m.t === 'start') { st.trackIdx = m.track; st.finishers = []; st.multi = true; st.gp = null; startRace(); }
    else if (m.t === 'pos') { const pl = st.players.get(m.from) || { name: m.name, color: m.color }; pl.p = m.p; pl.q = m.q; pl.s = m.s || 0; pl.lastSeen = performance.now(); st.players.set(m.from, pl); }
    else if (m.t === 'fin') addFinisher(m.name, m.ms, false);
    else if (m.t === 'lobby') showLobby();
  });
  room.on('leave', id => { const pl = st.players.get(id); if (pl?.model) scene.remove(pl.model); st.players.delete(id); if (st.mode === 'lobby') showLobby(); });
  room.on('hostleft', () => { toast('Host left the room'); leaveRoomIfAny(false); showMenu(); });
}
async function hostRoom() {
  leaveRoomIfAny(false);
  const room = st.room = new Room('velocity');
  setupRoom(room);
  room.on('join', () => {});
  try { await room.host(8); } catch (e) { toast('Could not create room'); st.room = null; return; }
  st.multi = true;
  showLobby();
}
async function joinRoom(code) {
  if (!code || code.trim().length < 4) return toast('Enter the room code');
  leaveRoomIfAny(false);
  const room = st.room = new Room('velocity');
  setupRoom(room);
  toast('Connecting…');
  try { await room.join(code, meInfo()); } catch (e) { toast(e.message || 'Could not join'); st.room = null; return; }
  st.multi = true;
  room.send({ t: 'hello', ...meInfo() });
  showLobby();
}
function showLobby() {
  st.mode = 'lobby'; clearRace(); document.body.classList.remove('racing'); shell.hide(false); hud.innerHTML = ''; st.phys.place(24); const host = st.room?.isHost, t = TRACKS[st.trackIdx]; ov.className = 'ov res';
  ov.innerHTML = `<div class="rbox"><p>${host ? 'Give your friends this code' : 'Waiting for the host to start'}</p><div class="code">${esc(st.room?.code || '')}</div>
    <h4>On the grid</h4><div class="lb"><span>1</span><span class="me">${esc(Account.user?.name || 'You')}</span><span></span>${[...st.players.values()].map((p, i) => `<span>${i + 2}</span><span>${esc(p.name)}</span><span></span>`).join('')}</div>
    <h4>Track</h4>${host ? `<div class="pick">${TRACKS.map((k, i) => `<button data-i="${i}" class="${i === st.trackIdx ? 'on' : ''}">${esc(k.name)}</button>`).join('')}</div>` : `<p>${esc(t.name)}</p>`}
    <div class="row">${host ? '<button class="go" id="start">START</button>' : ''}<button class="lnk" id="leave">Leave</button></div></div>`;
  ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { st.trackIdx = +b.dataset.i; loadTrack(); showLobby(); });
  ov.querySelector('#start')?.addEventListener('click', () => { st.finishers = []; st.room.send({ t: 'start', track: st.trackIdx }); st.gp = null; startRace(); });
  ov.querySelector('#leave').onclick = () => { leaveRoomIfAny(); showMenu(); };
}
function addFinisher(name, ms, me) { if (st.finishers.some(f => f.name === name && f.ms === ms)) return; st.finishers.push({ name, ms, me }); st.finishers.sort((a, b) => a.ms - b.ms); renderRaceResults(); }
function renderRaceResults() { const el = ov.querySelector('#raceRes'); if (!el) return; const mine = st.finishers.findIndex(f => f.me) + 1; if (mine) ov.querySelector('h2').textContent = mine === 1 ? 'You win' : `${ORD[mine] || mine + 'th'} place`; el.innerHTML = st.finishers.map((f, i) => `<span>${i + 1}</span><span class="${f.me ? 'me' : ''}">${esc(f.name)}</span><span>${fmtT(f.ms)}</span>`).join(''); }
function updateRemoteCars(dt) {
  for (const pl of st.players.values()) {
    if (!pl.p) continue;
    if (!pl.model) {
      const c = CAR_COLORS.find(c => c.id === pl.color) || CAR_COLORS[0], m = pl.model = makeCarModel(c.hex); const tag = makeTag(pl.name); tag.position.y = 2.6; m.add(tag); scene.add(m); m.position.fromArray(pl.p); pl.up = new THREE.Vector3(0, 1, 0); pl.v = new THREE.Vector3(); pl.last = m.position.clone();
      st.fx.add({ model: m, up: pl.up, vel: o => o.copy(pl.v), get speed() { return pl.v.length(); }, slide: 0, nitro: false, brake: false });
    }
    pl.model.visible = st.mode !== 'lobby'; const k = 1 - Math.exp(-dt * 14); pl.model.position.lerp(tmpV.fromArray(pl.p), k); pl.model.quaternion.slerp(tmpQ.fromArray(pl.q), k); if (dt) { pl.v.lerp(tmpV.copy(pl.model.position).sub(pl.last).divideScalar(dt), 0.2); pl.last.copy(pl.model.position); } pl.up.set(0, 1, 0).applyQuaternion(pl.model.quaternion); for (const w of pl.model.userData.wheels) w.spin.rotation.x += pl.v.length() * dt / 0.4;
  }
}
function makeTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000a'; g.fillRect(0, 10, 256, 44); g.fillStyle = '#fff'; g.font = '700 30px "Chakra Petch", sans-serif'; g.textAlign = 'center'; g.fillText(text.slice(0, 14), 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(3.4, 0.85, 1); return s;
}

// ---------------- camera & model sync
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), camOff = new THREE.Vector3(0, 3, -7), lookOff = new THREE.Vector3(0, 1, 6), camUp = new THREE.Vector3(0, 1, 0), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _M = new THREE.Matrix4(), want = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function syncCarModel(dt) {
  const ph = st.phys, m = st.carModel; m.position.copy(ph.p); _R.crossVectors(ph.f, ph.n).normalize(); _U.crossVectors(_R, ph.f).normalize(); tmpQ.setFromRotationMatrix(_M.makeBasis(_R.negate(), _U, ph.f)); m.quaternion.slerp(tmpQ, dt ? Math.min(1, dt * 18) : 1);
  const sp = ph.speed(), H = m.userData.hull; ph.wheelSpin += sp * dt / 0.4; for (const w of m.userData.wheels) { w.spin.rotation.x = ph.wheelSpin; if (w.front) w.pivot.rotation.y = -ph.steerVis * 0.42; }
  // body leans in corners, squats under power and dips on landing
  st.bounce = (st.bounce || 0) * Math.exp(-dt * 7); const a = ((sp - (st.pv ?? sp)) / Math.max(dt, 0.004)); st.pv = sp; st.squat = (st.squat || 0) + (Math.max(-0.03, Math.min(0.028, a * 0.0006)) - (st.squat || 0)) * Math.min(1, dt * 5); H.rotation.z += (ph.steerVis * Math.min(1, sp / 60) * 0.05 - H.rotation.z) * Math.min(1, dt * 7); H.rotation.x = -st.squat; H.position.y = -Math.abs(st.bounce) * 0.4;
}
function placeCamera(snap, dt = 0.016) {
  const ph = st.phys, sp = ph.speed(), back = 5.2 + sp * 0.008 + (st.kick || 0) * 0.8, upO = 1.75 + sp * 0.0032; if (ph.grounded || sp < 5) dir.copy(ph.f); else dir.copy(ph.v).normalize().lerp(ph.f, 0.5).normalize();
  want.copy(dir).multiplyScalar(-back).addScaledVector(ph.n, upO); look.copy(dir).multiplyScalar(6).addScaledVector(ph.n, 1.15);
  if (snap) { camOff.copy(want); lookOff.copy(look); camUp.copy(ph.n); } else { camOff.lerp(want, 1 - Math.exp(-dt * 7)); lookOff.lerp(look, 1 - Math.exp(-dt * 12)); camUp.lerp(ph.grounded ? (ph.n.y > 0.6 ? tmpV.copy(ph.n).lerp(UP, 0.55).normalize() : ph.n) : UP, 1 - Math.exp(-dt * 4)).normalize(); }
  camera.position.copy(ph.p).add(camOff); camera.up.copy(camUp); camera.lookAt(tmpV.copy(ph.p).add(lookOff)); camera.rotateZ(-ph.steerVis * Math.min(1, sp / 70) * 0.028);
  st.shake = Math.max(0, (st.shake || 0) - dt * 2.4); st.kick = Math.max(0, (st.kick || 0) - dt * 1.4); const sh = Math.max(0, sp - 85) * 0.0007 + st.shake * st.shake * 0.25; if (sh > 0) { camera.position.x += (Math.random() - 0.5) * sh; camera.position.y += (Math.random() - 0.5) * sh; }
  setFov(66 + Math.min(26, sp * 0.2) + (st.nitroOn ? 8 : 0) + (st.kick || 0) * 5, snap ? 1 : Math.min(1, dt * 5));
}
function setFov(f, k) { const n = camera.fov + (f - camera.fov) * k; if (Math.abs(n - camera.fov) > 0.02) { camera.fov = n; camera.updateProjectionMatrix(); } }
function orbit(p, n, a, d, h, side = 0) { camera.position.copy(p).addScaledVector(UP, h).add(tmpV.set(Math.sin(a) * d, 0, Math.cos(a) * d)); camera.up.copy(UP); look.copy(p).addScaledVector(UP, 0.55); if (side) { _R.subVectors(p, camera.position).normalize().cross(UP).normalize(); look.addScaledVector(_R, -side); } camera.lookAt(look); }

// ---------------- one step of driving
const STEP = 1 / 90;
function stepRace() {
  const ph = st.phys, t = st.track; inp.nitro = st.nitroOn ? 1 : 0; ph.tow = st.tow; ph.step(STEP, inp); st.raceMs += STEP * 1000;
  if (st.cpNext < t.cps.length && ph.i >= t.cps[st.cpNext] && ph.i < t.cps[st.cpNext] + 60) { st.splits.push(Math.round(st.raceMs)); st.lastCp = t.cps[st.cpNext]; st.cpSpeed = Math.max(0, ph.v.dot(t.tan[st.lastCp])); st.cpNext++; play('v-cp', { vol: 0.35, wet: 0.2 }); if (!racing()) showSplit(st.raceMs, Account.data.racer.pbs[t.def.id]?.splits?.[st.cpNext - 1]); }
  if (st.cpNext >= t.cps.length && ph.i >= t.finish) { finish(); return false; }
  if (ph.p.y < st.world.groundY + 0.6 || ph.p.y < t.minY - 25 || (!ph.grounded && (ph.airTime > 4 || ph.fallDepth > 12))) respawn(); return true;
}
const _d = new THREE.Vector3(), _s2 = new THREE.Vector3();
function raceLogic(dt) {
  const ph = st.phys, sp = ph.speed(), sl = Math.abs(ph.slipAngle || 0); pilot.s = ph.i * st.track.SP; pilot.v = sp; pilot.x = ph.local(ph.i).d;
  // drifting pays points and fills the nitro
  if (ph.grounded && sl > 0.13 && sp > 22) { st.drift += sl * sp * dt * 26; st.driftT = 0.45; if (racing()) st.nitro = Math.min(1, st.nitro + dt * (0.10 + sl * 0.55)); if (st.drift > 90 && E) { const v = Math.round(st.drift / 10) * 10; if (v !== st.dv) { st.dv = v; E.drift.textContent = fmt(v); } E.drift.classList.add('on'); } } else if (st.drift > 0 && (st.driftT -= dt) < 0) bankDrift();
  if (!racing()) return;
  const can = inp.nitroKey && st.nitro > (st.nitroOn ? 0 : 0.06) && inp.throttle > 0; if (can && !st.nitroOn) { play('v-boost', { vol: 0.35, rate: 1.2 }); st.kick = 0.6; Pad.rumble(0.4, 160); } st.nitroOn = can; if (can) st.nitro = Math.max(0, st.nitro - dt * 0.30);
  const side = _s2.crossVectors(ph.n, ph.f).normalize(); let tow = 0; const sideOf = r => { _d.copy(r.pos).sub(ph.p); return [_d.dot(ph.f), _d.dot(side), _d.dot(ph.n)]; };
  for (const r of st.rivals) {
    const g = r.s - pilot.s; if (Math.abs(g) > 60) { r.near = g; continue; } const [a, l, h] = sideOf(r);
    if (Math.abs(a) < 4.3 && Math.abs(l) < 1.95 && Math.abs(h) < 1.8) {
      const pen = 1.95 - Math.abs(l), s = Math.sign(l) || 1, rx = -s; if (Math.abs(a) < 3.4 || pen < 0.5) { ph.p.addScaledVector(side, -s * pen * 0.6); ph.v.addScaledVector(side, -s * 2.2); r.push += -rx * -1 * 0; r.push += (r.x > pilot.x ? 1 : -1) * 1.5; r.x += (r.x > pilot.x ? 1 : -1) * pen * 0.4; } else if (a > 0) { const dv = sp - r.v; if (dv > 0) { ph.v.addScaledVector(ph.f, -dv * 0.7); r.bump = Math.min(14, dv * 0.6); } } else { ph.v.addScaledVector(ph.f, 3); r.v = Math.min(r.v, sp - 1); }
      if (!(r.hitT > 0)) { r.hitT = 0.35; play('v-hit', { vol: 0.4, rate: 0.9 + Math.random() * 0.3 }); _d.copy(r.pos).add(ph.p).multiplyScalar(0.5).addScaledVector(ph.n, 0.5); st.fx.sparks(_d, ph.v, low ? 8 : 18); st.shake = Math.max(st.shake, 0.6); Pad.rumble(0.7, 120); }
    }
    r.hitT = (r.hitT || 0) - dt; if (a > 5 && a < 30 && Math.abs(l) < 2.1 && sp > 40) tow = 1; if (r.near != null && Math.sign(r.near) !== Math.sign(g) && Math.abs(l) < 7 && !(r.passT > st.raceMs)) { r.passT = st.raceMs + 1500; play('v-pass', { vol: 0.5, pan: Math.max(-0.9, Math.min(0.9, l / 4)), rate: 0.9 + Math.random() * 0.2 }); } r.near = g;
  }
  st.tow += (tow - st.tow) * Math.min(1, dt * 3); if (tow) { st.nitro = Math.min(1, st.nitro + dt * 0.12); st.towT = (st.towT || 0) + dt; if (st.towT > 0.8 && !st.towed) { st.towed = true; call('SLIPSTREAM'); } } else { st.towT = 0; if (st.tow < 0.1) st.towed = false; }
  const p = rank(); if (p !== st.pos) { if (st.raceMs > 1500 && p < st.pos) { blip(700 + (6 - p) * 90, 0.14, { vol: 0.12 }); if (p === 1) call('INTO THE LEAD'); } st.pos = p; if (E?.place) { E.place.textContent = p; E.place.parentNode.classList.remove('bump'); void E.place.offsetWidth; E.place.parentNode.classList.add('bump'); } }
}

// ---------------- main loop
let last = performance.now(), acc = 0, netT = 0, hudT = 0, lastRaf = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = now - lastRaf; lastRaf = now; const t0 = performance.now(); let dt = Math.min(0.05, (now - last) / 1000); last = now;
  const P = Pad.poll(); if (P.on) { if (P.hit[9]) onKey('Escape'); if (P.hit[0] && ['menu', 'done', 'intro'].includes(st.mode)) onKey('Enter'); if (P.hit[3]) onKey('KeyR'); if (st.mode === 'menu') { if (P.hit[14]) onKey('ArrowLeft'); if (P.hit[15]) onKey('ArrowRight'); } }
  const ph = st.phys, world = st.world, t = now / 1000, mode = st.mode; input(); inp.nitroKey = inp.nitro;
  if (st.slow > 0) { st.slow -= dt; dt *= 0.35; } const paused = mode === 'paused'; if (paused) dt = 0;
  if (mode === 'intro') { st.introT -= dt; if (st.introT <= 0) { st.mode = 'countdown'; hud.classList.remove('prep'); placeCamera(true); } }
  if (st.mode === 'countdown') {
    const w = st.countdown; st.countdown -= dt; const n = Math.ceil(st.countdown); if (w > 0.4 && st.countdown <= 0.4) st.early = inp.throttle > 0.5;   // on the throttle just before GO, not long before
    if (n !== st.lastShownCount) { st.lastShownCount = n; E.cd.textContent = n > 0 ? n : 'GO'; E.cd.classList.remove('pop'); void E.cd.offsetWidth; E.cd.classList.add('pop'); blip(n > 0 ? 440 : 880, n > 0 ? 0.18 : 0.5, { type: 'square', vol: 0.09, wet: 0.3 }); }
    if (st.countdown <= 0) { st.mode = 'race'; Music.intensity(0.75); setTimeout(() => { if (E) E.cd.textContent = ''; }, 550); if (racing() && !st.early && inp.throttle > 0.5) { st.phys.v.addScaledVector(ph.f, 14); st.kick = 1; call('PERFECT START'); play('v-boost', { vol: 0.5 }); } }
  }
  if (st.mode === 'rush') rushFrame(dt); else if (st.mode === 'rushend' && st.rush) { const R = st.rush; R.v *= Math.exp(-dt * 0.8); R.step(Math.min(dt, 0.03), { steer: 0 }); R.apply(ph); }
  if (st.mode === 'race') {
    acc += dt; let ok = true, n = 0; while (acc >= STEP && ok && n++ < 8) { acc -= STEP; ok = stepRace(); } if (n >= 8) acc = 0; if (st.mode === 'race') raceLogic(dt);
    if (!racing()) { st.recT += dt; if (st.recT >= 1 / 30) { st.recT = 0; const m = st.carModel; st.rec.push([+st.raceMs.toFixed(0), ...m.position.toArray().map(v => +v.toFixed(2)), ...m.quaternion.toArray().map(v => +v.toFixed(3))]); }
      if (st.ghost && st.ghostModel.visible) { const g = st.ghost; let k = Math.min(st.gk || 0, g.length - 1); if (g[k][0] > st.raceMs) k = 0; while (k < g.length - 1 && g[k + 1][0] < st.raceMs) k++; st.gk = k; const a = g[k], b = g[Math.min(g.length - 1, k + 1)], f = b[0] > a[0] ? Math.min(1, (st.raceMs - a[0]) / (b[0] - a[0])) : 0; st.ghostModel.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f); st.ghostModel.quaternion.set(a[4], a[5], a[6], a[7]).slerp(tmpQ.set(b[4], b[5], b[6], b[7]), f); } }
  } else if (st.mode === 'done') {   // coast down the run-off
    const T = st.track; st.doneV = Math.max(0, st.doneV - dt * (12 + st.doneV * 0.28)); st.doneS = Math.min((T.N - 20) * T.SP, st.doneS + st.doneV * dt); const i = Math.min(T.N - 1, st.doneS / T.SP | 0), k = st.doneS / T.SP - i; ph.i = i; ph.p.lerpVectors(T.pos[i], T.pos[i + 1], k).addScaledVector(T.right[i], st.doneX *= Math.exp(-dt * 0.4)); ph.n.copy(T.up[i]); ph.f.lerp(T.tan[i], Math.min(1, dt * 5)).normalize(); ph.v.copy(T.tan[i]).multiplyScalar(st.doneV); ph.steerVis *= 0.9; ph.grounded = true;
    st.raceMs += dt * 1000;
  }
  if ((st.mode === 'race' || st.mode === 'done') && dt) { pilot.s = st.mode === 'done' ? 1e6 : pilot.s; const all = st.mode === 'race' ? [pilot, ...st.rivals] : st.rivals; for (const r of st.rivals) { r.step(dt, st.mode === 'race' ? pilot : null, all, st.raceMs); if (r.done == null && r.s >= st.track.finish * st.track.SP) r.done = st.raceMs; } }
  syncCarModel(dt); if (st.multi) updateRemoteCars(dt);
  const sp = ph.speed(), rushing = st.mode === 'rush' || st.mode === 'draft', live = st.mode === 'race' || st.mode === 'done' || rushing; if (st.rush && st.kind === 'rush') { st.rush.show(st.mode !== 'menu'); st.rush.draw(t); }
  if (st.kind === 'rush' && st.rush) st.carModel.visible = !(st.rush.safe > 0 && !st.nitroOn && rushing && (t * 14 | 0) % 2); Object.assign(st.me, { slide: rushing ? Math.max(0, st.rush.slide - 0.45) : live ? Math.max(0, Math.abs(ph.slipAngle || 0) * 3.2 - 0.3) * (ph.grounded ? 1 : 0) : 0, nitro: st.nitroOn && (st.mode === 'race' || st.mode === 'rush'), brake: inp.brake > 0 && st.mode === 'race' });
  audio.set(sp, rushing ? 1 : inp.throttle, (live && st.mode !== 'draft') || st.mode === 'countdown', ph.grounded && live ? Math.min(1, Math.max(0, Math.abs(ph.slipAngle || 0) * 3 - 0.25)) : 0, st.nitroOn, dt || 0.016);
  // camera
  if (st.mode === 'menu' || st.mode === 'lobby') { orbit(ph.p, ph.n, 2.55 + Math.atan2(ph.f.x, ph.f.z) + Math.sin(t * 0.1) * 0.35, 6.0, 1.15, 0); setFov(46, 1); }
  else if (st.mode === 'intro') { const k = 1 - st.introT / 3.4, i = 8 + Math.round((1 - k) * 90), T = st.track; camera.position.copy(T.pos[i]).addScaledVector(T.right[i], -6.4).addScaledVector(T.up[i], 1.0 + k * 0.5); camera.up.copy(UP); camera.lookAt(tmpV.copy(T.pos[Math.max(0, i - 24)]).addScaledVector(T.up[i], 0.8)); setFov(50, 1); }
  else if (st.mode === 'done' || st.mode === 'rushend') { st.doneA = (st.doneA ?? 0) + dt * 0.5; const a = Math.atan2(ph.f.x, ph.f.z) + 2.5 + Math.min(1.2, st.doneA); orbit(ph.p, ph.n, a, 7, 1.5, ov.classList.contains('res') && innerWidth > 900 ? 2.2 : 0); setFov(52, Math.min(1, dt * 3)); }
  else if (!paused) { placeCamera(false, dt || 0.016); st.doneA = 0; }
  camera.updateMatrixWorld(); world.update(dt, t, camera, ph.v); st.fx.update(dt, t, camera, post.vh / (2 * Math.tan(camera.fov * Math.PI / 360)));
  // road shader: headlights and soft shadows under each car
  const RU = world.road; RU.carP.value.copy(ph.p); RU.carF.value.copy(ph.f); let k = 0; const sh = (m, f) => { if (k < 7) RU.sh.value[k++].set(m.position.x, m.position.y, m.position.z, Math.atan2(f.x, f.z)); }; sh(st.carModel, ph.f); for (const r of st.rivals) sh(r.model, r.fwd); if (rushing && st.rush) st.rush.shadows((p, f) => sh({ position: p }, f)); for (const pl of st.players.values()) if (pl.model) sh(pl.model, _d.set(0, 0, 1).applyQuaternion(pl.model.quaternion)); while (k < 7) RU.sh.value[k++].set(0, -999, 0, 0);
  const U = post.u; U.uSpeed.value += (((live ? Math.max(0, (sp - 66) / 120) : 0) + (st.nitroOn ? 0.3 : 0) + (st.kick || 0) * 0.35) - U.uSpeed.value) * Math.min(1, dt * 5); U.uFlash.value = Math.max(0, U.uFlash.value - dt * 1.6);
  if (st.multi && st.room && (st.mode === 'race' || st.mode === 'countdown')) { netT += dt; if (netT > 1 / 15) { netT = 0; const m = st.carModel; st.room.send({ t: 'pos', name: Account.user?.name, color: st.color, s: Math.round(pilot.s), p: m.position.toArray().map(v => +v.toFixed(2)), q: m.quaternion.toArray().map(v => +v.toFixed(3)) }); } }
  if (E?.rush && rushing) { const kmh = Math.round(sp * 3.6); if (kmh !== st.kmh) { st.kmh = kmh; E.spd.textContent = kmh; } E.rp.style.strokeDasharray = `${Math.min(100, audio.rpm * 100).toFixed(0)} 200`; const g = audio.gear + 1; if (g !== st.gs) { st.gs = g; E.gr.textContent = g; } }
  if (E && !E.rush && live) {
    const kmh = Math.round(sp * 3.6); E.tm.textContent = fmtT(st.finalMs && st.mode === 'done' ? st.finalMs : st.raceMs); if (kmh !== st.kmh) { st.kmh = kmh; E.spd.textContent = kmh; } hudT -= dt;
    if (hudT <= 0) { hudT = 0.06; E.rp.style.strokeDasharray = `${Math.min(100, audio.rpm * 100).toFixed(0)} 200`; if (E.nos) { E.nos.style.transform = `scaleX(${st.nitro.toFixed(3)})`; E.nos.parentNode.classList.toggle('on', st.nitroOn); } const g = audio.gear + 1; if (g !== st.gs) { st.gs = g; E.gr.textContent = g; } let i = 0; const D = E.dots, dotAt = p => { const q = mapB(p), c = D[i++]; if (c) { c.setAttribute('cx', q[0]); c.setAttribute('cy', q[1]); } }; for (const r of st.rivals) dotAt(r.pos); for (const pl of st.players.values()) dotAt(pl.model?.position || ph.p); i = D.length - 1; dotAt(ph.p); }
  }
  world.mirror(renderer, camera, ph.p, ph.n, post.vw, post.vh); post.render(scene, camera); post.adapt(raw, performance.now() - t0);
}

// ---------------- boot
loadCar().then(() => { loadTrack(); showMenu(); requestAnimationFrame(frame); });
window.__vel = { startRush, rushEnd, UPS, st, post, renderer, camera, scene, inp, startRace: t => { if (t) { st.trackIdx = TRACKS.indexOf(t); } startRace(true); }, keys, TRACKS, finish, respawn, showMenu, pickTrack };
