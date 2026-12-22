import { guardZoom } from '../../core/input.js';
import * as THREE from 'three';
import { mountHeader, esc, toast, coinToast, fmt } from '../../core/ui.js';
import { Account, submitRecord, topRecords } from '../../core/account.js';
import { Room } from '../../core/net.js';
import { getQuality, getQualityName, setQuality, dropQuality, fpsWatch } from '../../core/quality.js';
import { TRACKS, buildTrack, MEDALS, medalTime, medalFor, nextMedal } from './tracks.js';
import { buildWorld } from './world.js';
import { makeCarModel, CarPhysics, CAR_COLORS, loadCar } from './car.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createCarFX } from './carfx.js';
import { recordBotLap } from './autopilot.js';
import './style.css';
guardZoom();

mountHeader({ crumb: 'Motion', home: '../index.html' });
document.title = 'Motion · Physics Revision Hub';

const stage = document.createElement('div');
stage.id = 'stage';
document.body.appendChild(stage);

// No WebGL (GPU blocked by policy, old driver): say so instead of hanging on "Loading…" forever.
{
  let ok = false;
  try { const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch {}
  if (!ok) {
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#0b0c11;color:#c9cdd9;font:16px/1.6 system-ui;text-align:center;padding:24px"><div><b style="font-size:20px;color:#fff">3D graphics are turned off in this browser</b><br>This model needs WebGL. Try turning on hardware acceleration in the browser settings, or open <a style="color:#36dcff" href="../check.html">the device check</a> to see what is blocked.</div></div>');
    throw new Error('WebGL not available');
  }
}
let Q = getQuality();
const renderer = new THREE.WebGLRenderer({ antialias: Q.antialias, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio * Q.pixelRatio, Q.maxPR));
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.3, 3500);
let composer = null;
// speed blur: radial zoom blur + chromatic split + vignette that ramp up with speed
const SpeedShader = {
  uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.46) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uAmt; uniform vec2 uC; varying vec2 vUv;
    void main(){
      vec2 d = vUv - uC; float r = length(d);
      float k = uAmt * smoothstep(0.12, 0.75, r);
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 10; i++) { float s = 1.0 - float(i) * 0.0085 * k * 4.0; vec2 uv = uC + d * s;
        acc.r += texture2D(tDiffuse, uv + d * k * 0.012).r; acc.g += texture2D(tDiffuse, uv).g; acc.b += texture2D(tDiffuse, uv - d * k * 0.012).b; }
      vec3 c = acc / 10.0;
      c *= 1.0 - uAmt * 0.55 * smoothstep(0.35, 0.95, r);
      gl_FragColor = vec4(c, 1.0);
    }`,
};
let speedPass = null;
if (Q.level !== 'low') {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.6, 0.45, 0.82));
  speedPass = new ShaderPass(SpeedShader); composer.addPass(speedPass);
  composer.addPass(new OutputPass());
}
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); composer?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const hud = document.createElement('div'); hud.className = 'hud'; stage.appendChild(hud);
const ov = document.createElement('div'); ov.className = 'ov dim'; stage.appendChild(ov);

const fmtT = ms => { if (ms == null) return '--:--.---'; const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, x = Math.floor(ms % 1000); return `${m}:${String(s).padStart(2, '0')}.${String(x).padStart(3, '0')}`; };

const DRIFT_COL = ['#ffffff', '#36dcff', '#ff9a2b', '#ff2bd6'];
function flash(color, strength = 1) {
  const b = hud.querySelector('.boostflash'); if (!b) return;
  b.style.boxShadow = `inset 0 0 160px 40px ${color}`; b.style.opacity = strength;
  b.classList.add('on'); setTimeout(() => { b.classList.remove('on'); b.style.opacity = ''; }, 60);
}

// ---------------- state
const st = {
  trackIdx: Math.min(TRACKS.length - 1, Math.max(0, +(localStorage.getItem('vel_track') || 0) || 0)),
  color: localStorage.getItem('vel_color') || 'lime',
  mode: 'menu', // menu | countdown | race | done
  track: null, world: null, car: null, carModel: null, phys: null,
  t: 0, raceMs: 0, cpNext: 0, splits: [], lastCp: 6, cpSpeed: 0, countdown: 0,
  ghost: null, ghostModel: null, rec: [], recT: 0,
  room: null, players: new Map(), multi: false, finishers: [],
};
const recCache = {};

// ---------------- input
const keys = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR' && st.mode === 'race') respawn();
  if (e.code === 'Enter' && (st.mode === 'race' || st.mode === 'done' || st.mode === 'countdown') && !st.multi) startRace();
  if (e.code === 'Escape' && st.mode !== 'menu' && !st.multi) showMenu();
  if (e.code === 'KeyM') { audio.muted = !audio.muted; toast(audio.muted ? 'Sound off' : 'Sound on'); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
const touch = { l: 0, r: 0, g: 0, b: 0 };
function input() {
  const steer = ((keys.KeyD || keys.ArrowRight || touch.r) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft || touch.l) ? 1 : 0);
  return {
    steer,
    throttle: (keys.KeyW || keys.ArrowUp || touch.g) ? 1 : 0,
    brake: (keys.KeyS || keys.ArrowDown || touch.b) ? 1 : 0,
    drift: keys.Space || keys.ShiftLeft ? 1 : 0,
  };
}

// ---------------- audio (engine hum)
const audio = { ctx: null, osc: null, gain: null, muted: localStorage.getItem('vel_mute') === '1',
  start() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      // two detuned oscillators an octave apart through a filter that opens with the throttle
      this.osc = this.ctx.createOscillator(); this.osc.type = 'sawtooth';
      this.osc2 = this.ctx.createOscillator(); this.osc2.type = 'square';
      this.filt = this.ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 900; this.filt.Q.value = 3;
      this.gain = this.ctx.createGain(); this.gain.gain.value = 0;
      const g2 = this.ctx.createGain(); g2.gain.value = 0.5;
      this.osc.connect(this.filt); this.osc2.connect(g2).connect(this.filt);
      this.filt.connect(this.gain).connect(this.ctx.destination); this.osc.start(); this.osc2.start();
      // wind rush that grows with speed
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      this.windF = this.ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.7;
      this.wind = this.ctx.createGain(); this.wind.gain.value = 0;
      src.connect(this.windF).connect(this.wind).connect(this.ctx.destination); src.start();
    } catch {}
  },
  set(speed, on, throttle = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // fake gearbox: revs climb through each gear then drop at the shift
    const span = 26, gear = Math.min(6, Math.floor(speed / span)), frac = Math.min(1, (speed - gear * span) / span);
    const f = 55 + gear * 9 + frac * 115 + (speed > 6 * span ? (speed - 6 * span) * 1.2 : 0);
    if (gear !== this.gear) { this.gear = gear; this.gain.gain.setValueAtTime(this.muted || !on ? 0 : 0.02, t); }
    this.osc.frequency.setTargetAtTime(f, t, 0.03); this.osc2.frequency.setTargetAtTime(f * 0.501, t, 0.03);
    this.filt.frequency.setTargetAtTime(500 + throttle * 1400 + speed * 4, t, 0.08);
    this.gain.gain.setTargetAtTime(this.muted || !on ? 0 : 0.032 + throttle * 0.02, t, 0.08);
    this.windF.frequency.setTargetAtTime(300 + speed * 9, t, 0.1);
    this.wind.gain.setTargetAtTime(this.muted || !on ? 0 : Math.min(0.09, Math.max(0, speed - 30) * 0.0009), t, 0.15);
  },
  whoosh(vol = 0.25, dur = 0.7) {
    if (!this.ctx || this.muted || !this.noise) return;
    const t = this.ctx.currentTime, src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + dur * 0.6);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.ctx.destination); src.start(t); src.stop(t + dur);
  },
  squeal(level) {
    if (!this.ctx) return;
    if (!this.sq) {
      const len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, len), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 7;
      this.sq = this.ctx.createGain(); this.sq.gain.value = 0;
      src.connect(bp).connect(this.sq).connect(this.ctx.destination); src.start();
    }
    this.sq.gain.setTargetAtTime(this.muted ? 0 : level * 0.07, this.ctx.currentTime, 0.05);
  },
  blip(freq, dur = 0.15, vol = 0.12, type = 'triangle') {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g).connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + dur);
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
async function showMenu() {
  leaveRoomIfAny(false);
  st.mode = 'menu';
  hud.innerHTML = '';
  ov.style.display = 'flex';
  const pbs = Account.data.racer.pbs;
  ov.innerHTML = `<div class="panel">
    <h1>VELOCITY <span>LINE</span></h1>
    <p class="sub">Seven districts of a neon megacity, 400+ km/h, no walls. Hold Space through corners to charge a drift boost, and if you fall you're back at the last checkpoint at the speed you had there. Chase bronze, silver, gold and the author time.</p>
    <div class="tracks">${TRACKS.map((t, i) => `
      <button class="trk ${i === st.trackIdx ? 'on' : ''}" data-i="${i}">
        <div class="pv" style="background:linear-gradient(160deg, ${t.sky[0]}, ${t.sky[1]})">${previewSVG(t)}</div>
        <div class="tx"><b>${esc(t.name)}</b><span class="df" style="color:${DIFF[t.diff]}">${t.diff}</span>
          <span class="tm">Your PB <i>${medalIcon(medalFor(t, pbs[t.id]?.ms), 13)} ${fmtT(pbs[t.id]?.ms)}</i></span>
          <span class="tm">${(() => { const nm = nextMedal(t, pbs[t.id]?.ms); return nm ? `Next: ${nm.name} <i>${fmtT(medalTime(t, nm))}</i>` : 'All medals <i style="color:#36dcff">done</i>'; })()}</span>
          <span class="tm">World record <i data-wr="${t.id}">…</i></span></div>
      </button>`).join('')}</div>
    <div class="row"><span class="lbl">Car</span>${CAR_COLORS.map(c => `<button class="swatch ${c.id === st.color ? 'on' : ''}" data-c="${c.id}" title="${c.name}" style="background:#${c.hex.toString(16).padStart(6, '0')}"></button>`).join('')}
      <span class="grow"></span>
      <span class="lbl">Graphics</span><span class="seg" id="qseg">${['auto', 'low', 'medium', 'high'].map(q => `<button data-q="${q}" class="${getQualityName() === q ? 'on' : ''}">${q}</button>`).join('')}</span></div>
    <div class="row"><button class="btn primary" id="solo" style="min-width:180px">Race solo</button><button class="btn" id="host">Race friends</button>
      <form id="jf" style="display:flex;gap:8px"><input class="input" id="code" maxlength="5" placeholder="Room code" style="width:140px;text-transform:uppercase"><button class="btn">Join</button></form></div>
  </div>`;
  ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { st.trackIdx = +b.dataset.i; localStorage.setItem('vel_track', st.trackIdx); showMenu(); loadTrack(); });
  ov.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.color = b.dataset.c; localStorage.setItem('vel_color', st.color); showMenu(); loadTrack(); });
  ov.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { setQuality(b.dataset.q); location.reload(); });
  ov.querySelector('#solo').onclick = () => { st.multi = false; startRace(); };
  ov.querySelector('#host').onclick = hostRoom;
  ov.querySelector('#jf').onsubmit = e => { e.preventDefault(); joinRoom(ov.querySelector('#code').value); };
  for (const t of TRACKS) {
    topRecords('velocity_' + t.id, 1).then(r => { recCache[t.id] = r; const el = ov.querySelector(`[data-wr="${t.id}"]`); if (el) el.textContent = r[0] ? `${fmtT(r[0].ms)}` : '—'; });
  }
}

// ---------------- loading a track
function loadTrack() {
  const def = TRACKS[st.trackIdx];
  if (st.track?.def.id === def.id && st.carColor === st.color) return;
  st.world?.dispose();
  if (st.carModel) scene.remove(st.carModel);
  if (st.ghostModel) scene.remove(st.ghostModel);
  st.track = buildTrackCached(def);
  st.world = buildWorld(st.track, scene, Q, renderer);
  st.carColor = st.color;
  st.carModel = makeCarModel(CAR_COLORS.find(c => c.id === st.color).hex);
  scene.add(st.carModel);
  st.carFX?.dispose();
  st.carFX = createCarFX(scene, st.carModel, CAR_COLORS.find(c => c.id === st.color).hex, Q);
  st.ghostModel = makeCarModel(0xffffff, { ghost: true });
  st.ghostModel.visible = false;
  scene.add(st.ghostModel);
  st.phys = new CarPhysics(st.track);
  st.phys.onBoost = () => { audio.blip(520, 0.25, 0.1, 'sawtooth'); audio.whoosh(0.2, 0.6); flash('#ff9a00aa'); st.fovKick = 8; };
  st.phys.onDriftBoost = lvl => {
    audio.whoosh(0.12 + lvl * 0.08, 0.5 + lvl * 0.2); audio.blip([0, 520, 660, 880][lvl], 0.18, 0.1, 'square');
    flash(DRIFT_COL[lvl] + 'aa', 0.5 + lvl * 0.2); st.fovKick = 4 + lvl * 3;
    const el = hud.querySelector('#dpop'); if (el) { el.textContent = ['', 'BOOST', 'SUPER BOOST', 'ULTRA BOOST'][lvl]; el.style.color = DRIFT_COL[lvl]; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  };
  st.phys.onLand = v => { if (v > 6) { audio.blip(90, 0.2, 0.25, 'sine'); st.hitShake = Math.max(st.hitShake || 0, Math.min(0.22, v * 0.012)); st.fovKick = Math.min(st.fovKick + v * 0.25, 6); } };
  st.phys.onWall = v => { if (v > 4) { audio.blip(140, 0.12, 0.12, 'square'); st.hitShake = Math.max(st.hitShake || 0, Math.min(0.3, v * 0.02)); if (v > 10) flash('#ff2b4d88', 0.3); } };
  // remote players
  for (const pl of st.players.values()) if (pl.model) { scene.remove(pl.model); pl.model = null; }
  syncCarModel(0);
  placeCamera(true);
}

const rivalCache = {};
function ghostKey() { return `vel_ghost_${Account.user?.uid}_${st.track.def.id}`; }
function loadGhost() {
  try { const g = JSON.parse(localStorage.getItem(ghostKey()) || 'null'); st.ghost = Array.isArray(g) && g.length > 2 ? g : null; } catch { st.ghost = null; }
  st.ghostProg = null; st.ghostIsRival = false;
  // no PB yet: race the autopilot's lap instead, so the first run on a track has someone to chase
  if (!st.ghost) {
    const id = st.track.def.id;
    if (!(id in rivalCache)) { try { rivalCache[id] = recordBotLap(st.track, { drift: false })?.rec || null; } catch { rivalCache[id] = null; } }
    st.ghost = rivalCache[id]; st.ghostIsRival = !!st.ghost;
  }
  if (!st.ghost) return;
  // where along the track the PB ghost was at each sample (monotonic, so respawns don't go backwards)
  const t = st.track, idx = [], ms = [];
  let k = 6, best = 0;
  for (const s of st.ghost) {
    let bi = k, bd = Infinity;
    for (let j = Math.max(0, k - 40); j <= Math.min(t.N, k + 600); j += 2) {
      const p = t.pos[j], d = (p.x - s[1]) ** 2 + (p.y - s[2]) ** 2 + (p.z - s[3]) ** 2;
      if (d < bd) { bd = d; bi = j; }
    }
    if (bd < 400) k = bi;
    best = Math.max(best, k);
    idx.push(best); ms.push(s[0]);
  }
  st.ghostProg = { idx, ms };
}
function ghostMsAt(i) {
  const g = st.ghostProg; if (!g) return null;
  const { idx, ms } = g;
  if (i <= idx[0]) return ms[0];
  if (i >= idx[idx.length - 1]) return null;
  let lo = 0, hi = idx.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (idx[m] < i) lo = m; else hi = m; }
  const f = idx[hi] > idx[lo] ? (i - idx[lo]) / (idx[hi] - idx[lo]) : 0;
  return ms[lo] + (ms[hi] - ms[lo]) * f;
}

// ---------------- race flow
function startRace() {
  audio.start();
  loadTrack();
  ov.style.display = 'none';
  st.phys.place(6);
  st.mode = 'countdown'; st.countdown = 3.0; st.raceMs = 0; st.cpNext = 0; st.splits = []; st.lastCp = 6; st.cpSpeed = 0;
  st.rec = []; st.recT = 0;
  loadGhost();
  st.ghostModel.visible = !!st.ghost && !st.multi;
  const touchUI = ('ontouchstart' in window) ? `<div class="touch" style="left:18px"><button data-t="l">◀</button><button data-t="r">▶</button></div><div class="touch" style="right:18px;bottom:110px"><button data-t="b">▼</button><button data-t="g">▲</button></div>` : '';
  hud.innerHTML = `<div class="speedlines"></div><div class="boostflash"></div><div class="timer" id="tm">0:00.000</div><div class="delta" id="dl"></div><div class="dpop" id="dpop"></div><div class="target" id="tgt"></div><div class="cpinfo" id="cp"></div><div class="split" id="split"></div>
    <div class="speedo"><div class="dmeter" id="dm"><i></i><i></i><i></i></div><b id="spd">0</b><span>km/h</span></div><div class="count" id="cd"></div>
    <div class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive ·  <kbd>Space</kbd> hold to drift, let go to boost · <kbd>R</kbd> checkpoint${st.multi ? '' : ' · <kbd>Enter</kbd> restart · <kbd>Esc</kbd> menu'}</div>
    ${st.multi ? '<div class="standings" id="stnd"></div>' : ''}${touchUI}`;
  hud.querySelectorAll('[data-t]').forEach(b => {
    const k = b.dataset.t;
    b.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = 1; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { touch[k] = 0; }));
  });
  st.lastShownCount = null;
  updateCpInfo();
  const nm = nextMedal(st.track.def, Account.data.racer.pbs[st.track.def.id]?.ms) || MEDALS[0];
  const tg = hud.querySelector('#tgt'); if (tg) tg.innerHTML = `${medalIcon(nm, 15)} ${nm.name} ${fmtT(medalTime(st.track.def, nm))}`;
}

function updateCpInfo() {
  const el = hud.querySelector('#cp');
  if (el) el.textContent = `Checkpoint ${st.cpNext} / ${st.track.cps.length}`;
}

function respawn() {
  const idx = st.lastCp;
  st.phys.place(idx, st.cpSpeed);
  st.carFX?.reset();
  syncCarModel(0); placeCamera(true);
  flash('#ffffff', 0.35); st.hitShake = 0;
  audio.blip(300, 0.15, 0.1);
  const el = hud.querySelector('#dpop'); if (el) { el.textContent = 'CHECKPOINT'; el.style.color = '#ffffff'; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
}

function showSplit(ms, prev) {
  const el = hud.querySelector('#split');
  if (!el) return;
  if (prev == null) { el.textContent = fmtT(ms); el.style.color = '#fff'; }
  else { const d = ms - prev; el.textContent = (d <= 0 ? '−' : '+') + (Math.abs(d) / 1000).toFixed(3); el.style.color = d <= 0 ? '#7dff8a' : '#ff6b6b'; }
  el.classList.add('show');
  clearTimeout(showSplit.t); showSplit.t = setTimeout(() => el.classList.remove('show'), 1800);
}

async function finish() {
  st.mode = 'done';
  const ms = Math.round(st.raceMs);
  const id = st.track.def.id;
  const old = Account.data.racer.pbs[id];
  const isPB = !old || ms < old.ms;
  audio.blip(660, 0.2, 0.15); setTimeout(() => audio.blip(990, 0.35, 0.15), 140);
  const medal = medalFor(st.track.def, ms), oldMedal = medalFor(st.track.def, old?.ms);
  const newMedal = medal && (!oldMedal || MEDALS.indexOf(medal) < MEDALS.indexOf(oldMedal));
  let coins = 15 + Math.round(st.track.length / 60);
  if (isPB) coins += 20;
  if (medal) coins += { author: 60, gold: 35, silver: 20, bronze: 10 }[medal.id] * (newMedal ? 2 : 1);
  Account.update(d => { d.racer.races++; if (isPB) d.racer.pbs[id] = { ms, splits: st.splits.slice(), at: Date.now() }; });
  Account.addCoins(coins); coinToast(coins, 'race');
  if (isPB) { try { localStorage.setItem(ghostKey(), JSON.stringify(st.rec)); } catch {} }
  await submitRecord('velocity_' + id, ms);
  if (st.multi) { st.room?.send({ t: 'fin', name: Account.user?.name, ms }); addFinisher(Account.user?.name, ms, true); }
  const recs = await topRecords('velocity_' + id, 10);
  const wr = recs[0];
  ov.style.display = 'flex';
  ov.innerHTML = `<div class="panel" style="width:min(560px,100%)">
    <div class="sub" style="margin:0">${esc(st.track.def.name)}</div>
    <div class="big">${fmtT(ms)}${isPB ? '<span class="pb">NEW PB</span>' : ''}</div>
    <div class="medals">${MEDALS.map(m => `<div class="md ${medal && MEDALS.indexOf(medal) <= MEDALS.indexOf(m) ? 'got' : ''} ${newMedal && m === medal ? 'new' : ''}">${medalIcon(m, 26)}<b>${m.name}</b><span>${fmtT(medalTime(st.track.def, m))}</span></div>`).join('')}</div>
    <p class="sub">Your best ${fmtT(isPB ? ms : old?.ms)} · World record ${wr ? `${fmtT(wr.ms)} by ${esc(wr.name)}` : '—'}${newMedal ? ` · <b style="color:${medal.color}">${medal.name} medal unlocked!</b>` : ''}</p>
    <div class="lbl">Leaderboard</div>
    <div class="lb">${recs.map((r, i) => `<span>${i + 1}.</span><span class="${r.uid === Account.user?.uid ? 'me' : ''}">${esc(r.name)}</span><span class="${r.uid === Account.user?.uid ? 'me' : ''}">${fmtT(r.ms)}</span>`).join('') || '<span></span><span>No times yet</span><span></span>'}</div>
    ${st.multi ? `<div class="lbl" style="margin-top:14px">This race</div><div class="lb" id="raceRes"></div>` : ''}
    <div class="row">${st.multi ? (st.room?.isHost ? '<button class="btn primary" id="lobby">Back to lobby</button>' : '<span class="sub" style="margin:0">Waiting for the host…</span>') : '<button class="btn primary" id="again">Retry (Enter)</button><button class="btn" id="next">Next track</button><button class="btn ghost" id="menu">Menu</button>'}</div>
  </div>`;
  renderRaceResults();
  ov.querySelector('#again')?.addEventListener('click', startRace);
  ov.querySelector('#next')?.addEventListener('click', () => { st.trackIdx = (st.trackIdx + 1) % TRACKS.length; localStorage.setItem('vel_track', st.trackIdx); startRace(); });
  ov.querySelector('#menu')?.addEventListener('click', showMenu);
  ov.querySelector('#lobby')?.addEventListener('click', () => { st.room.send({ t: 'lobby' }); showLobby(); });
}

// ---------------- multiplayer
function meInfo() { return { name: Account.user?.name || 'Guest', color: st.color }; }
function leaveRoomIfAny(toastIt = true) {
  if (!st.room) return;
  st.room.close(); st.room = null; st.multi = false;
  for (const pl of st.players.values()) if (pl.model) scene.remove(pl.model);
  st.players.clear();
  if (toastIt) toast('Left room');
}
function setupRoom(room) {
  room.on('msg', (m, from) => {
    if (m.t === 'hello') { const pl = st.players.get(m.from) || {}; Object.assign(pl, { name: m.name, color: m.color }); st.players.set(m.from, pl); if (st.mode === 'lobby') showLobby(); if (room.isHost && !m.reply) room.send({ t: 'hello', ...meInfo(), reply: true }); }
    else if (m.t === 'start') { st.trackIdx = m.track; st.finishers = []; st.multi = true; startRace(); }
    else if (m.t === 'pos') { const pl = st.players.get(m.from) || { name: m.name, color: m.color }; pl.p = m.p; pl.q = m.q; pl.lastSeen = performance.now(); st.players.set(m.from, pl); }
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
  st.mode = 'lobby';
  hud.innerHTML = '';
  ov.style.display = 'flex';
  const host = st.room?.isHost;
  ov.innerHTML = `<div class="panel" style="width:min(640px,100%)">
    <h1>RACE <span>LOBBY</span></h1>
    <p class="sub">${host ? 'Share this code. Everyone races the same track at the same time.' : 'Waiting for the host to start.'}</p>
    <div class="code">${esc(st.room?.code || '')}</div>
    <div class="lbl" style="margin-top:14px">Racers</div>
    <div class="lb"><span>•</span><span class="me">${esc(Account.user?.name)} (you)</span><span></span>${[...st.players.values()].map(p => `<span>•</span><span>${esc(p.name)}</span><span></span>`).join('')}</div>
    ${host ? `<div class="lbl" style="margin-top:14px">Track</div><div class="seg">${TRACKS.map((t, i) => `<button data-i="${i}" class="${i === st.trackIdx ? 'on' : ''}">${esc(t.name)}</button>`).join('')}</div>` : `<p class="sub">Track: ${esc(TRACKS[st.trackIdx].name)}</p>`}
    <div class="row">${host ? '<button class="btn primary" id="go">Start race</button>' : ''}<button class="btn ghost" id="leave">Leave</button></div>
  </div>`;
  ov.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { st.trackIdx = +b.dataset.i; showLobby(); });
  ov.querySelector('#go')?.addEventListener('click', () => { st.finishers = []; st.room.send({ t: 'start', track: st.trackIdx }); startRace(); });
  ov.querySelector('#leave').onclick = () => { leaveRoomIfAny(); showMenu(); };
}
function addFinisher(name, ms, me) {
  if (st.finishers.some(f => f.name === name && f.ms === ms)) return;
  st.finishers.push({ name, ms, me }); st.finishers.sort((a, b) => a.ms - b.ms);
  renderRaceResults();
}
function renderRaceResults() {
  const el = ov.querySelector('#raceRes');
  if (el) el.innerHTML = st.finishers.map((f, i) => `<span>${i + 1}.</span><span class="${f.me ? 'me' : ''}">${esc(f.name)}</span><span>${fmtT(f.ms)}</span>`).join('');
}
function updateRemoteCars() {
  for (const [id, pl] of st.players) {
    if (!pl.p) continue;
    if (!pl.model) {
      const c = CAR_COLORS.find(c => c.id === pl.color) || CAR_COLORS[0];
      pl.model = makeCarModel(c.hex, { ghost: true });
      const tag = makeTag(pl.name); tag.position.y = 3; pl.model.add(tag);
      scene.add(pl.model);
    }
    pl.model.visible = st.mode === 'race' || st.mode === 'countdown' || st.mode === 'done';
    tmpV.fromArray(pl.p); pl.model.position.lerp(tmpV, 0.35);
    tmpQ.fromArray(pl.q); pl.model.quaternion.slerp(tmpQ, 0.35);
  }
}
function makeTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#000a'; g.roundRect(0, 8, 256, 48, 14); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(text.slice(0, 14), 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(4, 1, 1); return s;
}

// ---------------- camera & model sync
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0), camOff = new THREE.Vector3(0, 3, -7), lookOff = new THREE.Vector3(0, 1, 6);
function syncCarModel(dt) {
  const ph = st.phys, m = st.carModel;
  m.position.copy(ph.p);
  const R = new THREE.Vector3().crossVectors(ph.f, ph.n).normalize();
  const U = new THREE.Vector3().crossVectors(R, ph.f).normalize();
  const mat = new THREE.Matrix4().makeBasis(R.clone().negate(), U, ph.f);
  tmpQ.setFromRotationMatrix(mat);
  m.quaternion.slerp(tmpQ, dt ? Math.min(1, dt * 18) : 1);
  // drift yaw visual
  const sp = ph.speed();
  ph.wheelSpin += sp * dt / 0.42;
  for (const w of m.userData.wheels) { w.spin.rotation.x = ph.wheelSpin; if (w.front) w.pivot.rotation.y = -ph.steerVis * 0.45; }
}
function placeCamera(snap, dt = 0.016) {
  const ph = st.phys;
  const sp = ph.speed();
  const back = 5.9 + sp * 0.009, upOff = 2.0 + sp * 0.004;
  const dir = ph.grounded ? ph.f : tmpV.copy(ph.v).setLength(1).lerp(ph.f, 0.5).normalize();
  const want = ph.p.clone().addScaledVector(dir, -back).addScaledVector(ph.n, upOff);
  const look = ph.p.clone().addScaledVector(dir, 6).addScaledVector(ph.n, 1.4);
  // follow in the car's own frame so the camera never falls behind at 400+ km/h; only the angle eases
  want.sub(ph.p); look.sub(ph.p);
  if (snap) { camOff.copy(want); lookOff.copy(look); camUp.copy(ph.n); }
  else {
    camOff.lerp(want, 1 - Math.exp(-dt * 7)); lookOff.lerp(look, 1 - Math.exp(-dt * 12));
    camUp.lerp(ph.grounded ? ph.n : new THREE.Vector3(0, 1, 0), 1 - Math.exp(-dt * 4)).normalize();
  }
  camPos.copy(ph.p).add(camOff); camLook.copy(ph.p).add(lookOff);
  camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(camLook);
  // above ~300 km/h the camera starts to shake
  // high-speed rumble: smooth layered sines instead of per-frame random jitter (which looked like a glitch)
  st.hitShake = Math.max(0, (st.hitShake || 0) - dt * 0.9);
  const shake = (Math.max(0, sp - 90) * 0.0011 + (ph.boostT > 0 ? 0.03 : 0)) * (ph.grounded ? 1 : 0.3) + st.hitShake;
  if (shake > 0 && st.mode === 'race') {
    const t = performance.now() / 1000;
    camera.position.addScaledVector(camUp, (Math.sin(t * 31) + Math.sin(t * 47.3) * 0.6) * shake);
    camera.rotateZ((Math.sin(t * 23.7) + Math.sin(t * 41.1) * 0.5) * shake * 0.04);
  }
  st.fovKick = Math.max(0, (st.fovKick || 0) - dt * 18);
  const fov = 70 + Math.min(32, sp * 0.24) + (ph.boostT > 0 ? 6 : 0) + st.fovKick;
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix(); }
  // shadow follows car
  const sun = st.world?.sun;
  if (sun) { sun.position.copy(ph.p).add(new THREE.Vector3(60, 120, 30)); sun.target.position.copy(ph.p); }
}

// ---------------- main loop
let last = performance.now(), acc = 0, netT = 0;
const STEP = 1 / 120;
const watch = fpsWatch(Q, () => { dropQuality(); toast('Switched graphics to Low for smoother play'); Q = getQuality(); renderer.setPixelRatio(Math.min(devicePixelRatio * Q.pixelRatio, Q.maxPR)); composer = null; speedPass = null; renderer.shadowMap.enabled = false; });
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  watch();
  if (!st.phys) { renderer.render(scene, camera); return; }
  const inp = input();
  if (st.mode === 'countdown') {
    st.countdown -= dt;
    const n = Math.ceil(st.countdown);
    const cd = hud.querySelector('#cd');
    if (cd && n !== st.lastShownCount) {
      st.lastShownCount = n;
      cd.textContent = n > 0 ? n : 'GO!';
      cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop');
      audio.blip(n > 0 ? 440 : 880, 0.25, 0.15);
    }
    if (st.countdown <= 0) { st.mode = 'race'; setTimeout(() => { const c = hud.querySelector('#cd'); if (c) c.textContent = ''; }, 600); }
  }
  if (st.mode === 'race' || st.mode === 'done') {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      st.phys.step(STEP, st.mode === 'race' ? inp : { steer: 0, throttle: 0, brake: 0, drift: 0 });
      if (st.mode === 'done') st.phys.v.multiplyScalar(0.985);
      if (st.mode === 'race') {
        st.raceMs += STEP * 1000;
        // checkpoints
        const ph = st.phys, t = st.track;
        if (st.cpNext < t.cps.length && ph.i >= t.cps[st.cpNext] && ph.i < t.cps[st.cpNext] + 60) {
          st.splits.push(Math.round(st.raceMs)); st.lastCp = t.cps[st.cpNext]; st.cpSpeed = Math.max(0, ph.v.dot(t.tan[st.lastCp])); st.cpNext++;
          const pb = Account.data.racer.pbs[t.def.id];
          showSplit(st.raceMs, pb?.splits?.[st.cpNext - 1]); updateCpInfo(); audio.blip(740, 0.15, 0.12);
        }
        if (st.cpNext >= t.cps.length && ph.i >= t.finish) { finish(); break; }
        // fell off
        if (ph.p.y < st.world.groundY + 0.6 || ph.p.y < t.minY - 25 || (!ph.grounded && (ph.airTime > 4 || ph.fallDepth > 12))) respawn();
      }
    }
    // ghost record + playback
    if (st.mode === 'race') {
      st.recT += dt;
      if (st.recT >= 1 / 30) {
        st.recT = 0;
        const m = st.carModel;
        st.rec.push([+st.raceMs.toFixed(0), ...m.position.toArray().map(v => +v.toFixed(2)), ...m.quaternion.toArray().map(v => +v.toFixed(3))]);
      }
      if (st.ghost && st.ghostModel.visible) {
        const g = st.ghost; let k = 0;
        while (k < g.length - 1 && g[k + 1][0] < st.raceMs) k++;
        const a = g[k], b = g[Math.min(g.length - 1, k + 1)];
        const f = b[0] > a[0] ? Math.min(1, (st.raceMs - a[0]) / (b[0] - a[0])) : 0;
        st.ghostModel.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
        st.ghostModel.quaternion.set(a[4], a[5], a[6], a[7]).slerp(tmpQ.set(b[4], b[5], b[6], b[7]), f);
      }
    }
    const tm = hud.querySelector('#tm'); if (tm) tm.textContent = fmtT(st.raceMs);
    const spd = hud.querySelector('#spd'); if (spd) spd.textContent = Math.round(st.phys.speed() * 3.6);
    const dm = hud.querySelector('#dm');
    if (dm) {
      const c = st.phys.charge, lvl = st.phys.chargeLevel();
      dm.classList.toggle('on', c > 0.05);
      dm.querySelectorAll('i').forEach((el, n) => { const f = Math.max(0, Math.min(1, c - n)); el.style.setProperty('--f', f); el.style.setProperty('--c', DRIFT_COL[Math.max(1, lvl)]); });
    }
    const dl = hud.querySelector('#dl');
    if (dl && st.mode === 'race' && st.ghostProg) {
      const gm = ghostMsAt(st.phys.i);
      if (gm != null && st.raceMs > 1500) { const d = st.raceMs - gm; dl.textContent = `${st.ghostIsRival ? 'RIVAL' : 'PB'} ${d <= 0 ? '−' : '+'}${(Math.abs(d) / 1000).toFixed(2)}`; dl.style.color = d <= 0 ? '#7dff8a' : '#ff6b6b'; }
    } else if (dl && st.mode !== 'race') dl.textContent = '';
    audio.set(st.phys.speed(), st.mode === 'race', st.mode === 'race' ? inp.throttle : 0);
    audio.squeal(st.mode === 'race' && st.phys.grounded ? Math.max(st.phys.understeer || 0, Math.min(1, ((st.phys.slip || 0) - 3) / 8), st.phys.drift > 0.5 ? 0.6 : 0) : 0);
  } else audio.set(0, false);
  syncCarModel(dt);
  st.world?.update?.(dt, now / 1000, camera, st.phys.v);
  st.carFX?.update(st.phys, dt, st.mode === 'race');
  if (speedPass) speedPass.uniforms.uAmt.value += ((st.mode === 'race' ? Math.min(1.25, Math.max(0, Math.min(1, (st.phys.speed() - 50) / 80)) + (st.phys.boostT > 0 ? 0.25 : 0)) : 0) - speedPass.uniforms.uAmt.value) * Math.min(1, dt * 4);
  if (st.mode === 'menu' || st.mode === 'lobby') {
    // slow orbit around the car on the start line
    const a = now / 6000, ph = st.phys;
    camera.position.set(ph.p.x + Math.sin(a) * 16, ph.p.y + 6, ph.p.z + Math.cos(a) * 16);
    camera.up.set(0, 1, 0); camera.lookAt(ph.p.x, ph.p.y + 1, ph.p.z);
  } else placeCamera(false, dt);
  // multiplayer broadcast
  if (st.multi && st.room && (st.mode === 'race' || st.mode === 'countdown')) {
    netT += dt;
    if (netT > 1 / 15) { netT = 0; st.room.send({ t: 'pos', name: Account.user?.name, color: st.color, p: st.carModel.position.toArray().map(v => +v.toFixed(2)), q: st.carModel.quaternion.toArray().map(v => +v.toFixed(3)) }); }
    const sd = hud.querySelector('#stnd');
    if (sd) sd.innerHTML = `<b>Racers</b>${[{ name: 'You', fin: st.finishers.find(f => f.me) }, ...[...st.players.values()].map(p => ({ name: p.name, fin: st.finishers.find(f => f.name === p.name) }))].map(r => `<div><span>${esc(r.name)}</span><span>${r.fin ? fmtT(r.fin.ms) : '…'}</span></div>`).join('')}`;
  }
  updateRemoteCars();
  if (composer) composer.render(); else renderer.render(scene, camera);
  const sl = hud.querySelector('.speedlines'); if (sl) sl.style.opacity = st.mode === 'race' ? Math.min(1, Math.max(0, Math.min(0.8, (st.phys.speed() - 60) / 60)) + (st.phys.boostT > 0 ? 0.3 : 0)) : 0;
}

// ---------------- boot
loadCar().then(() => { loadTrack(); showMenu(); requestAnimationFrame(frame); });
window.__vel = { st, startRace, keys, TRACKS, finish, respawn };
