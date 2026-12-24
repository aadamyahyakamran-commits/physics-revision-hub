// Velocity Line world: an invented megacity, one district and one kind of weather per track.
// Towers are one instanced draw with facades (windows, rooms, balconies, glass) worked out in the
// shader; the road is wet and mirrors the city; rain and street traffic live entirely on the GPU.
import * as THREE from 'three';
const TEX = new URL('../tex/', location.href).href;
const tl = new THREE.TextureLoader();
const C = v => new THREE.Color(v);
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- weather per track
// zen/hor/low: sky colours; sun: direction, colour, size; fog; wet: road shine; rain; lit: share of lit windows
export const MOODS = {
  ringroad: { zen: [0.030, 0.040, 0.130], hor: [0.62, 0.20, 0.34], glow: [1.25, 0.42, 0.40], sun: [-0.55, 0.07, 0.80], sunC: [1.0, 0.42, 0.40], sunK: 3.4, amb: [0.090, 0.075, 0.140], street: [1.0, 0.46, 0.50], fog: 0.00078, wet: 0.7, rain: 0, lit: 0.34, cloud: 0.7, exp: 1.0 },
  neonmile: { zen: [0.010, 0.012, 0.040], hor: [0.115, 0.055, 0.150], glow: [0.55, 0.20, 0.34], sun: [-0.4, 0.42, 0.8], sunC: [0.34, 0.40, 0.62], sunK: 0.5, amb: [0.040, 0.044, 0.085], street: [1.0, 0.42, 0.62], fog: 0.00105, wet: 1, rain: 0.55, lit: 0.36, cloud: 0.7, exp: 1.12 },
  loopdist: { zen: [0.012, 0.042, 0.125], hor: [0.19, 0.34, 0.46], glow: [1.0, 0.56, 0.24], sun: [0.75, 0.12, 0.6], sunC: [0.55, 0.62, 0.85], sunK: 0.9, amb: [0.075, 0.115, 0.190], street: [1.0, 0.62, 0.28], fog: 0.00080, wet: 0.55, rain: 0, lit: 0.42, cloud: 0.45, exp: 1.05 },
  skydrop: { zen: [0.060, 0.110, 0.260], hor: [1.05, 0.46, 0.20], glow: [1.3, 0.55, 0.18], sun: [-0.62, 0.115, 0.70], sunC: [1.0, 0.50, 0.22], sunK: 5.2, amb: [0.155, 0.120, 0.170], street: [1.0, 0.52, 0.26], fog: 0.00062, wet: 0.35, rain: 0, lit: 0.15, cloud: 0.8, exp: 0.86 },
  arcology: { zen: [0.050, 0.060, 0.170], hor: [0.62, 0.40, 0.62], glow: [0.9, 0.45, 0.62], sun: [0.55, 0.20, -0.72], sunC: [1.0, 0.72, 0.70], sunK: 2.4, amb: [0.150, 0.130, 0.215], street: [0.85, 0.45, 1.0], fog: 0.00125, wet: 0.45, rain: 0, lit: 0.24, cloud: 0.6, exp: 0.95 },
  razorpass: { zen: [0.014, 0.024, 0.032], hor: [0.075, 0.130, 0.130], glow: [0.20, 0.62, 0.46], sun: [0.3, 0.6, 0.5], sunC: [0.42, 0.62, 0.62], sunK: 0.7, amb: [0.045, 0.070, 0.074], street: [0.35, 1.0, 0.70], fog: 0.00150, wet: 1, rain: 1, lit: 0.32, cloud: 1, storm: true, exp: 1.12 },
};
const v3 = a => `vec3(${a.map(v => v.toFixed(5)).join(', ')})`;
function skyGLSL(M) {
  const s = new THREE.Vector3(...M.sun).normalize();
  return `const vec3 SUN = ${v3(s.toArray())}; const vec3 SUNC = ${v3(M.sunC.map(c => c * M.sunK))};
  vec3 skyCol(vec3 d){ float y = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = mix(${v3(M.hor)}, ${v3(M.zen)}, 1.0 - exp(-y * 4.6)); c += ${v3(M.glow)} * exp(-y * 11.0) * 0.22;
    c += SUNC * (pow(s, 8.0) * 0.10 + pow(s, 64.0) * 0.28); return c; }
  vec3 fogCol(vec3 d){ return skyCol(normalize(vec3(d.x, abs(d.y) * 0.35 + 0.015, d.z))); }
  float fogK(vec3 P, vec3 cam, float dist){ float k = 1.0 - exp(-pow(dist * ${M.fog.toFixed(5)}, 1.35)); return k; }`;
}

// ---------------------------------------------------------------- drawn textures
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const F = '"Chakra Petch", "Segoe UI", system-ui, sans-serif';
// one atlas for everything printed or lit: 32 shop signs (top half), 8 big adverts, then road furniture
const WORDS = ['NOODLE', 'ラーメン', 'HOTEL', 'OVERDRIVE', 'バー', 'CLINIC 24', 'VOLTA', 'サイバー', 'AXIOM', 'NOVA', 'OMNI', 'SYNTH', 'MOTEL', '電脳', 'ZERO-G', 'HELIX', 'PHARMACY', 'カラオケ', 'CHROME', 'PULSE', 'KIOSK', '夜', 'DATA', 'RAMEN', 'NEXUS', 'ガレージ', 'LIVE', 'BIOMOD', 'SKYLINE', '24/7', 'LAUNDRY', '寿司'];
let atlas = null;
function getAtlas() {
  return atlas ||= canvasTex(2048, 2048, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 32; i++) {
      const jp = /[^\x00-\x7f]/.test(WORDS[i]), plate = i % 4 === 1; g.save(); g.translate((i % 8) * 256 + 128, Math.floor(i / 8) * 128 + 64);
      const size = Math.min(jp ? 78 : 66, 400 / (WORDS[i].length * (jp ? 1.9 : 1.12))); g.font = `700 ${size}px ${F}`;
      if (plate) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-122, -52, 244, 104, 12); g.fill(); g.fillStyle = '#000'; g.fillText(WORDS[i], 0, 4); }
      else { if (i % 4 === 2) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.roundRect(-118, -50, 236, 100, 24); g.stroke(); } g.fillStyle = '#fff'; g.fillText(WORDS[i], 0, 4); }
      g.restore();
    }
    const ads = [['#ff3d6e', '#2a0a3c', 'DRIFT', 'WATER'], ['#19c6ff', '#04263f', 'KESTREL', 'AIR'], ['#ffb52e', '#3a1204', 'SUNDAY', 'COFFEE'], ['#7bff9e', '#052a1e', 'GROW', 'TOWER'], ['#f4f4ff', '#20243a', 'ORBITAL', 'SAVINGS'], ['#ff6a3d', '#1b0630', 'NIGHT', 'MARKET'], ['#b58cff', '#12062e', 'LUMEN', 'OPTICS'], ['#ffe14d', '#30240a', 'VOLT', 'TAXI']];
    ads.forEach(([a, b, t1, t2], i) => { const x = (i % 4) * 512, y = 512 + Math.floor(i / 4) * 256; g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); const gr = g.createLinearGradient(x, y, x + 512, y + 256); gr.addColorStop(0, b); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(x, y, 512, 256);
      g.fillStyle = a; g.globalAlpha = 0.9; const X = x + 400, Y = y + 128; g.beginPath(); if (i % 4 === 0) g.arc(X, Y, 74, 0, 7); else if (i % 4 === 1) { g.moveTo(X - 110, Y + 50); g.lineTo(X + 90, Y - 70); g.lineTo(X + 10, Y + 80); } else if (i % 4 === 2) { for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283, r = k % 2 ? 40 : 84; g.lineTo(X + Math.cos(q) * r, Y + Math.sin(q) * r); } } else for (let k = 0; k < 5; k++) g.rect(X - 70 + k * 32, Y + 70 - k * 30, 20, 30 + k * 30); g.fill(); g.globalAlpha = 1;
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `700 78px ${F}`; g.fillText(t1, x + 26, y + 98); g.font = `700 44px ${F}`; g.fillText(t2, x + 28, y + 170); g.restore(); });
    // road furniture row at y 1024: chevron, CHECKPOINT, FINISH, START, boost arrow
    g.textAlign = 'center'; const cell = (i, f) => { g.save(); g.translate((i % 4) * 512, 1024 + Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); f(); g.restore(); };
    cell(0, () => { g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { const x = 20 + k * 128; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 52, 20); g.lineTo(x + 108, 128); g.lineTo(x + 52, 236); g.lineTo(x, 236); g.lineTo(x + 56, 128); g.fill(); } });
    cell(1, () => { g.fillStyle = '#fff'; g.font = `italic 700 74px ${F}`; g.fillText('CHECKPOINT', 256, 132); });
    cell(2, () => { for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 32, y * 32, 32, 32); } g.fillStyle = '#111'; g.fillRect(70, 62, 372, 132); g.fillStyle = '#fff'; g.font = `italic 700 104px ${F}`; g.fillText('FINISH', 252, 136); });
    cell(3, () => { g.fillStyle = '#fff'; g.font = `italic 700 92px ${F}`; g.fillText('VELOCITY', 256, 132); });
    cell(4, () => { g.fillStyle = '#fff'; for (let k = 0; k < 2; k++) { const y = 20 + k * 118; g.beginPath(); g.moveTo(60, y + 96); g.lineTo(256, y); g.lineTo(452, y + 96); g.lineTo(380, y + 96); g.lineTo(256, y + 40); g.lineTo(132, y + 96); g.fill(); } });
  }, false);
}
const cellUV = (x, y, w, h) => [x / 2048, 1 - (y + h) / 2048, (x + w) / 2048, 1 - y / 2048];
const dot = canvasTex(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.18, 'rgba(255,255,255,.55)'); q.addColorStop(0.5, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, false);

// ---------------------------------------------------------------- build
export function buildWorld(track, scene, quality, renderer) {
  const def = track.def, M = MOODS[def.id] || MOODS.neonmile, lvl = quality.level, low = lvl === 'low', R = mulberry(def.author);
  const NA = C(def.neon[0]), NB = C(def.neon[1]), SKY = skyGLSL(M), sunV = new THREE.Vector3(...M.sun).normalize();
  const group = new THREE.Group(); scene.add(group); const own = [], keep = t => (own.push(t), t);
  const U = { t: { value: 0 }, cam: { value: new THREE.Vector3() }, flash: { value: 0 } };
  const { pos, right, up, tan, width, flags, dist } = track, N = track.loopN || track.N, ring = !!track.loopN;
  let groundY = track.minY - 34;
  const refl = o => { o.layers.enable(1); return o; };           // layer 1 = shows up in the road's reflection
  const add = (o, r) => { o.frustumCulled = false; group.add(o); if (r) refl(o); return o; };

  // ---------- sky
  const detail = keep(tl.load(TEX + 'w/d.png')); detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { det: { value: detail }, t: U.t, flash: U.flash },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D det; uniform float t, flash; ${SKY}
      void main(){ vec3 v = normalize(d), c = skyCol(v); float s = max(dot(v, SUN), 0.0); c += SUNC * smoothstep(${M.sunK > 2 ? '0.9990, 0.9996' : '0.9996, 0.99985'}, s) * ${M.sunK > 2 ? '4.0' : '3.0'};
        if (v.y > 0.015) { vec2 q = v.xz / (v.y + 0.12); float n = texture2D(det, q * 0.045 + t * 0.0012).r * 0.62 + texture2D(det, q * vec2(0.13, 0.17) - t * 0.0008).r * 0.38, k = smoothstep(${(0.62 - M.cloud * 0.22).toFixed(2)}, 0.78, n) * smoothstep(0.015, 0.2, v.y) * ${(0.55 + M.cloud * 0.4).toFixed(2)};
          vec3 cc = ${v3(M.hor)} * 0.62 + ${v3(M.zen)} * 0.6 + SUNC * (0.10 + pow(s, 5.0) * 0.45) * (1.0 - n * 0.8) + ${v3(M.glow)} * 0.06 * exp(-v.y * 3.0); c = mix(c, cc * (0.72 + n * 0.5) + flash * vec3(0.5, 0.6, 0.7) * n, k); }
        gl_FragColor = vec4(c + flash * 0.12, 1.0); }` });
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat), true); sky.renderOrder = -10;

  // ---------- light for the cars
  const envS = new THREE.Scene(); envS.add(new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; ${SKY} void main(){ vec3 v = normalize(d); vec3 c = v.y > 0.0 ? skyCol(v) * 1.7 : ${v3(M.amb)} * 0.5; gl_FragColor = vec4(min(c, vec3(6.0)), 1.0); }` })));
  const strip = (c, k, a, y, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(Math.cos(a) * 30, y, Math.sin(a) * 30); m.lookAt(0, 0, 0); envS.add(m); };
  for (let i = 0; i < 14; i++) strip(i % 3 === 0 ? NA : i % 3 === 1 ? NB : C('#ffd2a0'), (M.sunK > 2 ? 0.8 : 2.2) * (0.5 + R()), i / 14 * 6.283, 2 + R() * 14, 1.5 + R() * 3, 6 + R() * 14);
  strip(C('#fff2dd'), 6, 0.4, 26, 26, 3); strip(C('#dfe8ff'), 5, 3.4, 24, 30, 2.5);
  const pm = new THREE.PMREMGenerator(renderer), env = keep(pm.fromScene(envS, 0.02).texture); pm.dispose(); scene.environment = env; scene.environmentIntensity = 0.6; scene.background = null; scene.fog = null;
  const hemi = refl(new THREE.HemisphereLight(new THREE.Color(...M.amb).multiplyScalar(9), new THREE.Color(...M.street).multiplyScalar(0.22), 1.0)); group.add(hemi);
  const sun = refl(new THREE.DirectionalLight(new THREE.Color(...M.sunC), Math.max(1.3, M.sunK * 1.15))); group.add(sun, sun.target); sun.userData.dir = sunV.y < 0.35 ? sunV.clone().setY(0.42).normalize() : sunV;

  // ---------- where things may stand
  const coarse = []; for (let i = 0; i <= N; i += 8) coarse.push({ x: pos[i].x, z: pos[i].z, y: pos[i].y, w: width[i], i });
  const CELL = 48, hash = new Map(), K = (a, b) => a * 4096 + b; for (const c of coarse) { const k = K(Math.floor(c.x / CELL), Math.floor(c.z / CELL)); (hash.get(k) || hash.set(k, []).get(k)).push(c); }
  const near = (x, z, r) => { let b = null, bd = 1e9, lowY = 1e9; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), sp = Math.ceil((r + 50) / CELL); for (let i = -sp; i <= sp; i++) for (let j = -sp; j <= sp; j++) { const L = hash.get(K(cx + i, cz + j)); if (L) for (const c of L) { const d = Math.hypot(c.x - x, c.z - z) - c.w / 2; if (d < bd) { bd = d; b = c; } if (d < r + 5) lowY = Math.min(lowY, c.y); } } return { d: bd - r, c: b, lowY }; };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of coarse) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }

  // ---------- towers: city blocks on a street grid, each block split into plots, each building in 1-3 tiers
  const BL = 84, ST = 20, box = [], faces = [], pad = low ? 420 : 620;
  const put = (x, z, y, w, h, d, seed, style, top) => box.push(x, y + h / 2, z, w, h, d, seed, style, top);
  for (let bx = Math.floor((x0 - pad) / BL); bx <= (x1 + pad) / BL; bx++) for (let bz = Math.floor((z0 - pad) / BL); bz <= (z1 + pad) / BL; bz++) {
    const X = bx * BL + BL / 2, Z = bz * BL + BL / 2, S = BL - ST, split = near(X, Z, S * 0.6).d < 90 ? 2 : R() < 0.45 ? 1 : 2, ps = S / split;
    for (let a = 0; a < split; a++) for (let b = 0; b < split; b++) {
      const w = ps - 2 - R() * 7, d = ps - 2 - R() * 7, x = X + (a - (split - 1) / 2) * ps, z = Z + (b - (split - 1) / 2) * ps, q = near(x, z, Math.max(w, d) * 0.62), seed = R(), style = Math.floor(R() * 4);
      let h = 34 + Math.pow(R(), 1.9) * 210; if (R() < 0.05) h += 160 + R() * 180; if (q.d < 60 && q.c) h = Math.max(h, q.c.y - groundY + 8 + R() * 90);
      if (q.d < 2.5) { h = Math.min(h, q.lowY - groundY - 9); if (h < 9) continue; }                  // the road passes over: keep the roof below it
      const tiers = h > 90 && R() < 0.6 ? (h > 170 ? 3 : 2) : 1; let y = groundY, cw = w, cd = d, left = h;
      for (let k = 0; k < tiers; k++) { const th = k === tiers - 1 ? left : left * (0.42 + R() * 0.2); put(x, z, y, cw, th, cd, seed, style, k === tiers - 1 ? 1 : 0.4); y += th; left -= th; cw *= 0.72 + R() * 0.12; cd *= 0.72 + R() * 0.12; }
      const tw = cw / 0.8, td = cd / 0.8; for (let k = 0; k < (low ? 1 : 3); k++) put(x + (R() - 0.5) * tw * 0.5, z + (R() - 0.5) * td * 0.5, y, 3 + R() * tw * 0.2, 2 + R() * 4, 3 + R() * td * 0.2, seed, 9, 0);
      if (h > 120 && R() < 0.5) put(x, z, y, 0.7, 14 + R() * 26, 0.7, seed, 8, 0);
      if (q.c && q.d > 2 && q.d < 75) faces.push({ x, z, w, d, h: tiers > 1 ? (h - left) * 0.5 : h, dist: q.d, c: q.c });
    }
  }
  const nB = box.length / 9, tg = new THREE.InstancedBufferGeometry(), bg = new THREE.BoxGeometry(1, 1, 1); tg.index = bg.index; tg.attributes.position = bg.attributes.position; tg.attributes.normal = bg.attributes.normal;
  { const A = new Float32Array(nB * 3), B = new Float32Array(nB * 3), D = new Float32Array(nB * 3); for (let i = 0; i < nB; i++) for (let k = 0; k < 3; k++) { A[i * 3 + k] = box[i * 9 + k]; B[i * 3 + k] = box[i * 9 + 3 + k]; D[i * 3 + k] = box[i * 9 + 6 + k]; } tg.setAttribute('iP', new THREE.InstancedBufferAttribute(A, 3)); tg.setAttribute('iS', new THREE.InstancedBufferAttribute(B, 3)); tg.setAttribute('iD', new THREE.InstancedBufferAttribute(D, 3)); tg.instanceCount = nB; }
  const towerMat = new THREE.ShaderMaterial({ uniforms: { ...U, nA: { value: NA }, nB: { value: NB } }, defines: { GY: groundY.toFixed(2), LIT: M.lit.toFixed(3), ROOMS: low ? 0 : 1 },
    vertexShader: `attribute vec3 iP, iS, iD; varying vec3 W, N, L, S; varying vec3 D; void main(){ W = iP + position * iS; N = normal; L = (position + 0.5) * iS; S = iS; D = iD; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0); }`,
    fragmentShader: `uniform vec3 cam, nA, nB; uniform float t, flash; varying vec3 W, N, L, S, D; ${SKY}
      float h1(float p){ return fract(sin(p * 91.345) * 47453.545); } float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + D.x * 71.7) * 43758.545); }
      void main(){
        vec3 V = W - cam; float dist = length(V); vec3 d = V / dist; float sd = D.x; int st = int(D.y + 0.5); vec3 c, base; float glass = 0.0, ndl = max(dot(N, SUN), 0.0);
        float hgt = W.y - GY; vec3 amb = ${v3(M.amb)} * (0.75 + 0.5 * N.y) + skyCol(vec3(N.x, 0.35, N.z)) * 0.22;
        vec3 spill = ${v3(M.street)} * 0.62 * exp(-hgt / 17.0);                                  // light climbing up from the streets
        if (st == 8) { base = vec3(0.05); c = base * amb; c += vec3(2.6, 0.12, 0.08) * step(0.93, L.y / S.y) * step(0.5, fract(t * 0.6 + sd)); }
        else if (st == 9 || N.y > 0.5) { base = mix(vec3(0.10), vec3(0.17), h1(sd)); c = base * (amb + SUNC * ndl * 0.5) * 1.1; }
        else {
          vec2 u = abs(N.x) > 0.5 ? L.zy : L.xy; float full = abs(N.x) > 0.5 ? S.z : S.x;
          vec2 cs = st == 0 ? vec2(3.0, 3.5) : st == 1 ? vec2(1.55, 3.9) : st == 2 ? vec2(7.2, 3.8) : vec2(2.35, 3.3); cs.x = full / max(1.0, floor(full / cs.x + 0.5));
          vec2 g = u / cs, id = floor(g), f = fract(g); vec2 fw = fwidth(g); float lod = smoothstep(0.35, 0.95, max(fw.x, fw.y));
          vec4 wn = st == 0 ? vec4(0.20, 0.80, 0.26, 0.80) : st == 1 ? vec4(0.05, 0.95, 0.10, 0.96) : st == 2 ? vec4(0.02, 0.98, 0.36, 0.86) : vec4(0.14, 0.86, 0.20, 0.88);
          vec2 e0 = smoothstep(wn.xz - fw, wn.xz + fw, f), e1 = 1.0 - smoothstep(wn.yw - fw, wn.yw + fw, f); float win = e0.x * e0.y * e1.x * e1.y, area = (wn.y - wn.x) * (wn.w - wn.z); win = mix(win, area, lod);
          base = st == 1 ? vec3(0.035, 0.045, 0.06) : st == 2 ? mix(vec3(0.30, 0.29, 0.28), vec3(0.20, 0.22, 0.25), h1(sd * 3.0)) : st == 3 ? mix(vec3(0.34, 0.25, 0.20), vec3(0.24, 0.25, 0.27), step(0.4, h1(sd * 5.0))) : mix(vec3(0.24, 0.23, 0.25), vec3(0.38, 0.36, 0.33), h1(sd * 7.0));
          base *= 0.9 + 0.2 * h1(id.y * 3.1 + sd) * (1.0 - lod); if (st == 3) base *= 1.0 - 0.45 * smoothstep(0.90, 0.98, f.y) * (1.0 - lod);   // balcony lines
          float rib = st == 0 ? smoothstep(0.42, 0.5, abs(fract(g.x * 0.25) - 0.5)) * 0.35 : 0.0; base *= 1.0 - rib;
          float ao = mix(0.55, 1.0, smoothstep(0.0, 26.0, hgt)); c = base * (amb * 1.5 * ao + SUNC * ndl + spill * 1.7);
          // windows: lit rooms or dark glass with the sky in it
          float floorOn = step(0.80, h1(id.y * 7.3 + sd * 13.0)), on = step(1.0 - LIT * (st == 1 ? 0.75 : 1.0), h2(id)); on = max(on, floorOn * step(0.25, h2(id + 3.7)) * step(1.0, float(st)));
          float hue = h2(id + 11.3); vec3 wc = hue < 0.62 ? vec3(1.0, 0.70, 0.40) : hue < 0.90 ? vec3(0.95, 0.90, 0.80) : hue < 0.955 ? vec3(0.50, 0.75, 1.0) : mix(nA, nB, step(0.5, h2(id + 5.0)));
          float br = 0.35 + 0.9 * h2(id + 21.0); vec3 room = wc * br;
          #if ROOMS
          if (lod < 0.9 && dist < 320.0) { // look into the room: hit the walls, floor, ceiling and back wall of a box behind the pane
            vec3 rd = abs(N.x) > 0.5 ? vec3(d.z, d.y, -d.x * N.x) : vec3(d.x, d.y, -d.z * N.z); rd.z = max(rd.z, 0.02); vec3 p0 = vec3(f * cs, 0.0), sz = vec3(cs, 4.2);
            vec3 tt = (step(0.0, rd) * sz - p0) / rd; float tm = min(tt.x, min(tt.y, tt.z)); vec3 hp = (p0 + rd * tm) / sz;
            float sh = tm == tt.z ? 0.62 + 0.3 * step(0.55, h2(floor(hp.xy * vec2(3.0, 2.0)) + id * 7.0)) * step(hp.y, 0.6) - 0.4 * step(0.74, h2(id + 31.0)) * step(abs(hp.x - 0.5), 0.12) * step(hp.y, 0.55) : tm == tt.y ? (rd.y > 0.0 ? 1.45 : 0.34) : 0.55; sh *= 1.15 - hp.z * 0.55; sh += step(0.965, hp.y) * step(abs(hp.x - 0.5), 0.3) * 1.6;
            float cur = step(0.66, h2(id + 41.0)); vec2 cf = f; sh = mix(sh, 0.55 + 0.12 * sin(cf.x * 50.0), cur * step(0.32, abs(cf.x - 0.5))); room = mix(wc * br * sh, room, lod); }
          #else
          room *= 0.72 + 0.5 * smoothstep(wn.z, wn.w, f.y);
          #endif
          float litAv = LIT * 0.55; vec3 rmix = mix(room * on, vec3(1.0, 0.76, 0.50) * litAv, lod);
          vec3 Rr = reflect(d, N); float fr = 0.045 + 0.955 * pow(1.0 - max(dot(N, -d), 0.0), 5.0); fr = max(fr, st == 1 ? 0.20 : 0.07); Rr.xz += (vec2(h2(id), h2(id + 1.7)) - 0.5) * 0.035 * (1.0 - lod); vec3 sk = skyCol(normalize(vec3(Rr.x, abs(Rr.y) + 0.02, Rr.z))) * mix(0.35, 1.0, smoothstep(-0.05, 0.15, Rr.y + hgt / 300.0));
          vec3 wcol = rmix * ${(M.sunK > 2 ? 0.8 : 1.15).toFixed(2)} + sk * min(fr, 0.85) + base * 0.02; c = mix(c, wcol, win);
          // shopfronts at street level, a lit crown on some, light strips down the edges of others
          if (hgt < 6.0 && L.y < 6.0) { float sh = step(0.12, f.x) * step(L.y, 4.4) * step(0.5, L.y); c = mix(c, mix(${v3(M.street)}, mix(nA, nB, h1(floor(u.x / 9.0) + sd)), 0.5) * (0.7 + h1(floor(u.x / 9.0) + 3.0 * sd)) * 1.3, sh * (1.0 - lod * 0.5)); }
          float top = S.y - L.y; vec3 acc = fract(sd * 9.7) < 0.5 ? nA : nB; if (D.z > 0.9 && fract(sd * 3.3) > 0.62) c += acc * (smoothstep(1.1, 0.5, top) * 1.9 + exp(-top * 0.22) * 0.12); if (fract(sd * 5.9) > 0.86) c += acc * smoothstep(0.55, 0.2, min(u.x, full - u.x)) * 1.6;
        }
        c += flash * vec3(0.10, 0.13, 0.16) * (0.3 + max(N.y, 0.0)); float k = fogK(W, cam, dist), hk = 1.0 - exp(-max(0.0, 46.0 - hgt) * 0.0011 * min(dist, 500.0) * 0.06); c = mix(c, mix(fogCol(d), ${v3(M.street)} * 0.20 + fogCol(d) * 0.6, 0.5), hk); gl_FragColor = vec4(mix(c, fogCol(d), k), 1.0); }` });
  add(new THREE.Mesh(tg, towerMat), true);

  // ---------- the ground: street grid with traffic flowing along it
  const gm = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 W; void main(){ W = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0); }',
    fragmentShader: `uniform vec3 cam; uniform float t; varying vec3 W; ${SKY} float h(float p){ return fract(sin(p * 91.345) * 47453.545); }
      vec3 lane(float a, float b, float s){ float r = floor(a / ${BL}.0 + 0.5), x = a - r * ${BL}.0; vec3 c = vec3(0.0); if (abs(x) > 9.0) return c; float sd = sign(x), q = b * sd - t * (13.0 + h(r + s) * 5.0) + r * 37.0, id = floor(q / 13.0), f = fract(q / 13.0) * 13.0 + h(id + r * 7.0 + s) * 5.0 - 5.0; float w = 0.35 + fwidth(b) * 0.7, wx = 0.4 + fwidth(a) * 0.7;
        float on = step(0.30, h(id * 1.7 + r)) * exp(-pow((abs(x) - 4.2) / (wx + 0.8), 2.0)); return on * (vec3(1.5, 1.35, 1.05) * exp(-pow((f - 4.0) / (w + 0.9), 2.0)) + vec3(1.6, 0.10, 0.06) * exp(-pow(f / (w + 0.5), 2.0))) / (1.0 + fwidth(b) * 0.25); }
      void main(){ vec3 V = W - cam; float dist = length(V); vec3 d = V / dist; vec2 g = abs(fract(W.xz / ${BL}.0 + 0.5) - 0.5) * ${BL}.0; float st = 1.0 - smoothstep(9.0, 10.5, min(g.x, g.y)); vec3 c = mix(vec3(0.050, 0.048, 0.055), vec3(0.020, 0.020, 0.026), st) * (${v3(M.amb)} * 8.0 + ${v3(M.street)} * 0.9);
        float lampA = exp(-pow(length(vec2(min(g.x, g.y) - 9.5, mod(g.x > g.y ? W.x : W.z, 28.0) - 14.0)) / 5.5, 2.0)); c += ${v3(M.street)} * lampA * 0.55 * smoothstep(1400.0, 200.0, dist); c += (lane(W.x, W.z, 0.0) + lane(W.z, W.x, 5.0)) * 1.4;
        float f = 0.03 + 0.97 * pow(1.0 - max(-d.y, 0.0), 5.0); c += skyCol(reflect(d, vec3(0.0, 1.0, 0.0))) * f * 0.35 * st; gl_FragColor = vec4(mix(c, fogCol(d), fogK(W, cam, dist)), 1.0); }` });
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), gm)); ground.rotation.x = -Math.PI / 2; ground.position.y = groundY;

  // ---------- road
  const road = { p: [], a: [], i: [], n: [], tn: [] }, vc = { p: [], c: [], i: [] }, TH = 1.5;
  const kh = track.kh, wallAt = i => flags[i].wall;
  const V = new THREE.Vector3(), at = (i, x, y) => V.copy(pos[i]).addScaledVector(right[i], x).addScaledVector(up[i], y).toArray();
  const RS = ring ? 4 : 1, NR = Math.floor(N / RS), ri = k => k === NR ? N : k * RS;
  for (let k = 0; k <= NR; k++) { const i = ri(k), hw = width[i] / 2; for (const s of [-1, 1]) { road.p.push(...at(i, s * hw, 0)); road.a.push(s * hw, dist[i], hw); road.n.push(...up[i].toArray()); road.tn.push(...tan[i].toArray()); } if (k < NR && !flags[i].gap && !flags[i + 1].gap) { const a = k * 2; road.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  // structure (deck edge, underside, kerb light, guard rail) as one vertex-coloured mesh: rgb = colour, a = glow
  const quad = (a, b, c, d2, col, k) => { const n = vc.p.length / 3; vc.p.push(...a, ...b, ...c, ...d2); for (let q = 0; q < 4; q++) vc.c.push(col.r, col.g, col.b, k); vc.i.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const deck = C('#23232b'), kerb = C('#7a7a84'), railC = C('#8d93a1'), ST2 = ring ? (low ? 12 : 6) : low ? 4 : 2;
  for (let i = 0; i < N - (ring ? 1 : ST2 - 1); i += ST2) {
    const j = Math.min(N, i + ST2); if (flags[i].gap || flags[j].gap) continue; const a = width[i] / 2, b = width[j] / 2, wl = wallAt(i) && wallAt(j);
    for (const s of [-1, 1]) { const nc = s < 0 ? NA : NB, q = (x, y, x2, y2, col, k) => s < 0 ? quad(at(i, s * (a + x), y), at(j, s * (b + x), y), at(j, s * (b + x2), y2), at(i, s * (a + x2), y2), col, k) : quad(at(i, s * (a + x2), y2), at(j, s * (b + x2), y2), at(j, s * (b + x), y), at(i, s * (a + x), y), col, k);
      q(0, 0, 0.12, 0.22, nc, 1.7); q(0.12, 0.22, 0.5, 0.22, kerb, 0); q(0.5, 0.22, 0.5, -TH, deck, 0);
      if (wl) { q(0.3, 0.22, 0.3, 0.55, railC, 0); q(0.3, 0.55, 0.3, 0.63, nc, 1.1); q(0.3, 0.63, 0.3, 1.05, railC, 0); q(0.5, 1.05, 0.5, 0.22, deck, 0); q(0.3, 1.05, 0.5, 1.05, railC, 0); }
    }
    quad(at(i, a + 0.5, -TH), at(j, b + 0.5, -TH), at(j, -b - 0.5, -TH), at(i, -a - 0.5, -TH), deck, 0);
  }
  // pillars, gantries and lamp posts join the same mesh
  const bx = (c, X, Y, Z, w, h, d2, col, k) => { const P = (a, b, e) => c.clone().addScaledVector(X, a * w / 2).addScaledVector(Y, b * h / 2).addScaledVector(Z, e * d2 / 2).toArray(); for (const [a, b, e, f] of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]) quad(P(...a), P(...b), P(...e), P(...f), col, k); };
  const WX = new THREE.Vector3(1, 0, 0), WY = new THREE.Vector3(0, 1, 0), WZ = new THREE.Vector3(0, 0, 1);
  for (let i = 30; i < N; i += 84) { if (flags[i].gap || flags[i].loop || up[i].y < 0.8) continue; const T = pos[i].clone().addScaledVector(up[i], -TH), h = T.y - groundY; const q = near(T.x, T.z, 0); if (h < 4) continue; let clash = false; for (const c of coarse) if (Math.abs(c.i - i) > 120 && c.y < T.y - 2 && Math.hypot(c.x - T.x, c.z - T.z) < c.w / 2 + 3) { clash = true; break; } if (clash) continue; bx(new THREE.Vector3(T.x, groundY + h / 2 - 1, T.z), WX, WY, WZ, 2.6, h, 2.6, deck, 0); bx(T.clone().add(new THREE.Vector3(0, -0.8, 0)), right[i], up[i], tan[i], width[i] * 0.8, 1.4, 2.8, deck, 0); }
  // lit things that use the atlas (additive on black): signs, adverts, gantry panels, chevrons
  const lit = { p: [], u: [], c: [], i: [] }, panel = (ctr, X, Y, w, h, uv, col, k, flip) => { const n = lit.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = ctr.clone().addScaledVector(X, a * w / 2).addScaledVector(Y, b * h / 2); lit.p.push(p.x, p.y, p.z); const uu = flip ? -a : a; lit.u.push(uu < 0 ? uv[0] : uv[2], b < 0 ? uv[1] : uv[3]); lit.c.push(col.r * k, col.g * k, col.b * k); } lit.i.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const white = C('#ffffff'), lamps = [];
  const gantry = (i, uv, col, k) => { const R0 = right[i], U0 = up[i], T0 = tan[i], hw = width[i] / 2 + 1.1; for (const s of [-1, 1]) { bx(pos[i].clone().addScaledVector(R0, s * hw).addScaledVector(U0, 3.6), R0, U0, T0, 0.5, 8.2, 0.7, deck, 0); bx(pos[i].clone().addScaledVector(R0, s * (hw - 0.3)).addScaledVector(U0, 3.6), R0, U0, T0, 0.09, 7.4, 0.2, s < 0 ? NA : NB, 1.6); }
    bx(pos[i].clone().addScaledVector(U0, 8.1), R0, U0, T0, hw * 2 + 0.6, 2.5, 0.7, deck, 0); panel(pos[i].clone().addScaledVector(U0, 8.1).addScaledVector(T0, -0.4), R0, U0, 4.8 * 1.02, 2.4, uv, col, k); };
  const UVC = i => cellUV((i % 4) * 512, 1024 + Math.floor(i / 4) * 256, 512, 256);
  track.cps.forEach((c, k) => gantry(c, UVC(1), k % 2 ? NB : NA, 1.8)); if (!ring) { gantry(track.finish, UVC(2), white, 1.3); gantry(Math.min(150, track.cps[0] - 40), UVC(3), white, 1.6); }
  for (let i = 12, k = 0; i < N; i += ring ? 120 : 72, k++) { if (flags[i].gap || flags[i].loop || up[i].y < 0.85) continue; const s = k % 2 ? 1 : -1, b = pos[i].clone().addScaledVector(right[i], s * (width[i] / 2 + 0.7)); bx(b.clone().addScaledVector(up[i], 4), right[i], up[i], tan[i], 0.16, 8, 0.16, deck, 0); bx(b.clone().addScaledVector(up[i], 7.95).addScaledVector(right[i], -s * 1.3), right[i], up[i], tan[i], 2.8, 0.12, 0.34, deck, 0); const hp = b.clone().addScaledVector(up[i], 7.86).addScaledVector(right[i], -s * 2.1); bx(hp, right[i], up[i], tan[i], 1.2, 0.05, 0.28, C('#ffe2b4'), 3.2); lamps.push(hp); }
  // chevrons on the outside of corners, pointing the way round
  for (let i = 20; i < N - 20; i += 26) { if (Math.abs(kh[i]) < 0.0085 || flags[i].gap || flags[i].loop) continue; const s = -Math.sign(kh[i]), c = pos[i].clone().addScaledVector(right[i], s * (width[i] / 2 + 0.9)).addScaledVector(up[i], 1.75), X = tan[i].clone().multiplyScalar(-s); panel(c, X.negate(), up[i], 4.4, 1.5, UVC(0), C('#ffb02e'), 1.5, s > 0 ? true : false); }
  // shop signs + adverts on the faces that look at the road
  const cols = [NA, NB, C('#ffb36b'), C('#fff1dc'), C('#ff5f5f'), C('#7ff0d0')]; faces.sort((a, b) => a.dist - b.dist);
  const nS = Math.min(faces.length, low ? 90 : 220);
  for (let q = 0; q < nS; q++) { const b = faces[q], dx = (b.c.x - b.x) / b.w, dz = (b.c.z - b.z) / b.d, n = Math.abs(dx) > Math.abs(dz) ? new THREE.Vector3(Math.sign(dx), 0, 0) : new THREE.Vector3(0, 0, Math.sign(dz)), fw = n.x ? b.d : b.w, X = new THREE.Vector3(n.z, 0, -n.x), fc = new THREE.Vector3(b.x, 0, b.z).addScaledVector(n, (n.x ? b.w : b.d) / 2 + 0.35), ry = b.c.y, k = M.sunK > 2 ? 1.1 : 1.6;
    const y = Math.min(groundY + b.h - 8, ry + 5 + R() * 22); if (y < groundY + 10) continue; const t2 = R();
    if (t2 < 0.26 && fw > 16) { const w = Math.min(fw * 0.86, 26), a = (R() * 8) | 0; panel(fc.clone().setY(y + 4), X, WY, w, w / 2, cellUV((a % 4) * 512, 512 + (a >> 2) * 256, 512, 256), white, k * 0.62); }
    else if (t2 < 0.62) { const w = Math.min(fw * 0.8, 8 + R() * 9), a = (R() * 32) | 0; panel(fc.clone().setY(y).addScaledVector(X, (R() - 0.5) * (fw - w) * 0.7), X, WY, w, w / 2, cellUV((a % 8) * 256, (a >> 3) * 128, 256, 128), cols[(R() * 6) | 0], k); }
    else { const h = 9 + R() * 9, w = h / 2, a = (R() * 32) | 0, uv = cellUV((a % 8) * 256, (a >> 3) * 128, 256, 128), c = cols[(R() * 6) | 0], at0 = fc.clone().setY(y).addScaledVector(X, (R() < 0.5 ? -1 : 1) * (fw / 2 - 1.4)).addScaledVector(n, 0.3), n0 = lit.p.length / 3; for (const [u, v, uu, vv] of [[-1, -1, 2, 1], [1, -1, 2, 3], [1, 1, 0, 3], [-1, 1, 0, 1]]) { const p = at0.clone().addScaledVector(X, u * w / 2).addScaledVector(WY, v * h / 2); lit.p.push(p.x, p.y, p.z); lit.u.push(uv[uu], uv[vv]); lit.c.push(c.r * k, c.g * k, c.b * k); } lit.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); }
  }
  const G = (o, sets) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of sets) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(o.i); return g; };
  const vcMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'attribute vec4 col; varying vec4 c; varying vec3 W; void main(){ c = col; W = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 cam; uniform float flash; varying vec4 c; varying vec3 W; ${SKY} void main(){ vec3 V = W - cam; float dist = length(V); vec3 d = V / dist, N = normalize(cross(dFdx(W), dFdy(W))); if (dot(N, d) > 0.0) N = -N; vec3 l = c.a > 0.0 ? c.rgb * c.a : c.rgb * (${v3(M.amb)} * (1.8 + N.y) + skyCol(vec3(N.x, abs(N.y), N.z)) * 0.5 + SUNC * max(dot(N, SUN), 0.0) * 0.8 + ${v3(M.street)} * (0.16 + 0.35 * max(-N.y, 0.0)) + flash * 0.2); if (c.a <= 0.0) { float f = pow(1.0 - max(dot(N, -d), 0.0), 4.0); l += skyCol(reflect(d, N)) * f * 0.35; } gl_FragColor = vec4(mix(l, fogCol(d), fogK(W, cam, dist)), 1.0); }` });
  const vm = add(new THREE.Mesh(G(vc, [['position', vc.p, 3], ['col', vc.c, 4]]), vcMat), true); vm.name = 'deck';
  const litMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, m: { value: getAtlas() } }, vertexShader: 'attribute vec3 col; varying vec3 c, W; varying vec2 u; void main(){ c = col; u = uv; W = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D m; uniform vec3 cam; uniform float t; varying vec3 c, W; varying vec2 u; ${SKY} void main(){ vec3 s = texture2D(m, u).rgb; float a = max(s.r, max(s.g, s.b)); vec3 V = W - cam; float dist = length(V), k = fogK(W, cam, dist); float fl = fract(sin(dot(floor(W.xz * 0.1), vec2(12.98, 78.23))) * 43758.5), on = fl > 0.94 ? step(0.12, fract(sin(floor(t * 11.0) * 3.7 + fl * 9.0) * 91.7)) : 1.0; vec3 o = s * c * on; float al = a * 0.9; gl_FragColor = vec4(o * (1.0 - k) + fogCol(V / dist) * k * al, al); }` });
  const lm = add(new THREE.Mesh(G(lit, [['position', lit.p, 3], ['uv', lit.u, 2], ['col', lit.c, 3]]), litMat), true); lm.renderOrder = 3;
  // halos round the lamps
  { const g = new THREE.BufferGeometry().setFromPoints(lamps); const m = new THREE.PointsMaterial({ map: dot, size: 5.2, color: new THREE.Color(...M.street).lerp(C('#ffe2b4'), 0.6).multiplyScalar(M.sunK > 2 ? 0.5 : 0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); add(new THREE.Points(g, m), true).renderOrder = 4; }

  // ---------- wet road with the city mirrored in it
  const MS = low ? 0.34 : 0.5, mrt = keep(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })), mcam = new THREE.PerspectiveCamera(); mcam.layers.set(1); mcam.matrixAutoUpdate = false;
  const asph = keep(tl.load(TEX + 'asphalt_01_diff.jpg')), asn = keep(tl.load(TEX + 'asphalt_01_nor.jpg')); for (const t of [asph, asn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } asph.colorSpace = THREE.SRGBColorSpace;
  const RU = { ...U, asph: { value: asph }, nor: { value: asn }, det: { value: detail }, mir: { value: mrt.texture }, mk: { value: 1 }, pl: { value: new THREE.Vector4(0, 1, 0, 0) }, res: { value: new THREE.Vector2(1, 1) }, nA: { value: NA }, nB: { value: NB }, carP: { value: new THREE.Vector3() }, carF: { value: new THREE.Vector3(0, 0, 1) }, sh: { value: Array.from({ length: 7 }, () => new THREE.Vector4(0, -999, 0, 0)) }, fin: { value: ring ? -9999 : dist[track.finish] }, boosts: { value: 0 } };
  const roadMat = new THREE.ShaderMaterial({ uniforms: RU, side: THREE.DoubleSide, defines: { WET: M.wet.toFixed(2) },
    vertexShader: 'attribute vec3 a, T, bst; varying vec3 A, W, N, Tn; varying float B; void main(){ A = a; W = position; N = normal; Tn = T; B = bst.x; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D asph, nor, det, mir; uniform vec3 cam, nA, nB, carP, carF; uniform vec2 res; uniform float t, mk, fin, flash; uniform vec4 pl; uniform vec4 sh[7]; varying vec3 A, W, N, Tn; varying float B; ${SKY}
      void main(){ vec3 V = W - cam; float dist = length(V); vec3 d = V / dist, n = normalize(N), T = normalize(Tn), X = cross(T, n); if (dot(n, d) > 0.0) n = -n;
        vec2 uv = A.xy / 3.4; float far = smoothstep(8.0, 60.0, dist); vec3 al = mix(texture2D(asph, uv).rgb, texture2D(asph, uv * 0.23).rgb, 0.35 + 0.4 * far) * 0.42; vec2 nm = (texture2D(nor, uv).rg - 0.5) * (1.0 - far * 0.75);
        float pud = smoothstep(0.44, 0.60, texture2D(det, A.xy * vec2(0.045, 0.016)).r) * WET; float hw = A.z, ax = abs(A.x);
        al *= mix(1.0, 0.45, WET * 0.6 + pud * 0.4); float wear = smoothstep(1.1, 0.2, abs(ax - hw * 0.42)); al *= 1.0 - wear * 0.22;
        // markings: edge lines and dashes
        float fx = fwidth(A.x), ln = smoothstep(0.10 + fx, 0.10 - fx, abs(ax - (hw - 0.75))) + smoothstep(0.09 + fx, 0.09 - fx, ${ring ? 'min(abs(ax - 2.25), abs(ax - 6.75))' : 'abs(ax - hw * 0.333)'}) * step(fract(A.y / 9.0), 0.42); al = mix(al, vec3(0.62, 0.62, 0.58), clamp(ln, 0.0, 1.0) * (0.75 - pud * 0.3));
        if (A.y > fin - 2.0 && A.y < fin + 2.0) al = mix(vec3(0.02), vec3(0.75), mod(floor(A.x) + floor(A.y), 2.0));
        // light: sky, sun, a pool under every lamp, spill off the kerb strips, your headlights
        float lp = 0.0, side = 0.0; { float q = A.y / 36.0 - 0.1667, k = floor(q + 0.5); side = mod(k, 2.0) > 0.5 ? 1.0 : -1.0; float dy = (q - k) * 36.0; lp = exp(-dy * dy / 74.0 - pow(A.x - side * (hw - 1.6), 2.0) / 62.0); }
        vec3 L = ${v3(M.amb)} * 2.4 + skyCol(n) * 0.35 + SUNC * max(dot(n, SUN), 0.0) * 0.9 + mix(${v3(M.street)}, vec3(1.0, 0.86, 0.66), 0.7) * lp * ${(M.sunK > 2 ? 0.5 : 2.1).toFixed(1)}; float kd = hw - ax; L += (A.x < 0.0 ? nA : nB) * exp(-kd * 1.15) * 0.95; L += flash * 0.5;
        vec3 hv = W - carP - carF * 1.6; float hz = dot(hv, carF), hx = dot(hv, X); float cone = smoothstep(0.0, 5.0, hz) * exp(-hz / 26.0) * (exp(-pow((hx - 1.2) / (1.3 + hz * 0.13), 2.0)) + exp(-pow((hx + 1.2) / (1.3 + hz * 0.13), 2.0))); L += vec3(0.95, 0.97, 1.0) * cone * ${(M.sunK > 2 ? 0.7 : 2.6).toFixed(1)};
        float ao = 1.0; for (int i = 0; i < 7; i++) { vec3 q = W - sh[i].xyz; float r = dot(q, q); if (r < 16.0) { float z = q.x * sin(sh[i].w) + q.z * cos(sh[i].w), x = q.x * cos(sh[i].w) - q.z * sin(sh[i].w); ao *= 1.0 - 0.85 * smoothstep(1.35, 0.35, length(vec2(x / 1.05, z / 2.15))); } }
        vec3 c = al * L * ao;
        // reflection: mirrored city, smeared downwards the way wet tarmac does it
        vec3 rn = normalize(n + (X * nm.x + T * nm.y) * (0.55 - pud * 0.45)); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(rn, -d), 0.0), 5.0); vec2 su = gl_FragCoord.xy * res; su.x = 1.0 - su.x; vec2 o = vec2(nm.x * 0.05, nm.y * 0.10) * (1.0 - pud * 0.7); float bl = mix(0.055, 0.008, pud) * (1.0 - far * 0.4);
        vec3 rc = (texture2D(mir, su + o).rgb * 0.34 + texture2D(mir, su + o + vec2(0.004, bl)).rgb * 0.26 + texture2D(mir, su + o - vec2(0.003, bl * 0.8)).rgb * 0.22 + texture2D(mir, su + o + vec2(-0.004, bl * 2.1)).rgb * 0.18); vec3 rr = reflect(d, rn); float off = abs(dot(W, pl.xyz) + pl.w), ok = mk * exp(-off * off * 0.12) * smoothstep(0.93, 0.995, dot(n, pl.xyz)); rc = mix(skyCol(vec3(rr.x, abs(rr.y), rr.z)) * 0.55 + ${v3(M.street)} * 0.05, rc, ok);
        float gl = mix(0.30 * WET + 0.10, 0.98, pud) + 0.12 * WET; c = mix(c, min(rc, vec3(5.0)) * mix(0.75, 1.0, ao), clamp((fr * 1.5 + 0.05 * WET) * gl, 0.0, 0.92)); vec3 H = normalize(SUN - d); c += SUNC * pow(max(dot(rn, H), 0.0), 180.0) * (0.35 + WET);
        if (B > 0.01) { float s = fract(A.y / 4.2 - t * 2.4), w = abs(A.x) / (hw * 0.72); float ch = smoothstep(0.0, 0.06, s - w * 0.42) * smoothstep(0.42, 0.34, s - w * 0.42) * step(w, 1.0); c = mix(c, nA * 0.10, step(w, 1.0) * 0.5) + mix(nA, vec3(1.0, 0.85, 0.5), 0.35) * ch * 3.0 * step(0.5, B); }
        gl_FragColor = vec4(mix(c, fogCol(d), fogK(W, cam, dist)), 1.0); }` });
  const bst = []; for (let k = 0; k <= NR; k++) { const b = flags[ri(k)].boost ? 1 : 0; bst.push(b, 0, 0, b, 0, 0); }
  const rg = G(road, [['position', road.p, 3], ['a', road.a, 3], ['normal', road.n, 3], ['T', road.tn, 3], ['bst', bst, 3]]);
  const roadMesh = add(new THREE.Mesh(rg, roadMat)); roadMesh.renderOrder = 1;

  // ---------- rain: streaks that wrap round the camera, all in the vertex shader
  let rain = null;
  if (M.rain > 0) {
    const n = Math.round((low ? 900 : 2600) * M.rain), p = new Float32Array(n * 6 * 3); const q = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]; const s = new Float32Array(n * 6 * 2);
    for (let i = 0; i < n; i++) { const a = R(), b = R(), c = R(); for (let k = 0; k < 6; k++) { p.set([a, b, c], (i * 6 + k) * 3); s.set(q[k], (i * 6 + k) * 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 2));
    rain = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, vel: { value: new THREE.Vector3() } }, vertexShader: `attribute vec2 s; uniform vec3 cam, vel; uniform float t; varying float a; void main(){ vec3 B = vec3(44.0, 26.0, 44.0), fall = vec3(3.0, -30.0, 1.0); vec3 p = mod(position * B + fall * t * (0.85 + position.x * 0.3) - cam, B) - B * 0.5; vec3 rel = fall - vel, dir = normalize(rel); vec3 q = p + dir * s.y * (0.35 + length(rel) * 0.011); vec3 sd = normalize(cross(dir, normalize(q))); q += sd * s.x * 0.010; float r = length(p); a = smoothstep(1.2, 4.0, r) * (1.0 - smoothstep(12.0, 22.0, r)) * 0.32; gl_Position = projectionMatrix * viewMatrix * vec4(cam + q, 1.0); }`, fragmentShader: `varying float a; void main(){ gl_FragColor = vec4(mix(vec3(0.7, 0.8, 1.0), ${v3(M.street)}, 0.25) * a, 1.0); }` }))); rain.renderOrder = 7;
  }

  // ---------- per frame
  let storm = 4; const mp = new THREE.Vector3(), mn = new THREE.Vector3(), refM = new THREE.Matrix4(), clip = new THREE.Vector4(), plane = new THREE.Plane(), qv = new THREE.Vector4();
  return {
    group, sun, groundY, mood: M, road: RU, rain,
    update(dt, t, camera, vel) {
      U.t.value = t % 3600; U.cam.value.copy(camera.position); if (rain && vel) rain.material.uniforms.vel.value.copy(vel);
      if (M.storm) { storm -= dt; if (storm < 0) { storm = 5 + Math.random() * 9; this.onThunder?.(); U.flash.value = 1; } U.flash.value *= Math.exp(-dt * (Math.random() < 0.12 ? -3 : 7)); if (U.flash.value > 1.2) U.flash.value = 1.2; }
    },
    // renders the city upside down through the plane of the road at p (normal n) into the reflection texture
    mirror(renderer, camera, p, n, w, h) {
      const good = n.y > 0.72; RU.mk.value += ((good ? 1 : 0) - RU.mk.value) * 0.15; RU.res.value.set(1 / w, 1 / h); if (!good) return;
      const W = Math.max(8, Math.round(w * MS)), H = Math.max(8, Math.round(h * MS)); if (Math.abs(mrt.width - W) > 40) mrt.setSize(W, H);
      mn.copy(n); const d = -mn.dot(p); RU.pl.value.set(mn.x, mn.y, mn.z, d); refM.set(1 - 2 * mn.x * mn.x, -2 * mn.x * mn.y, -2 * mn.x * mn.z, -2 * mn.x * d, -2 * mn.y * mn.x, 1 - 2 * mn.y * mn.y, -2 * mn.y * mn.z, -2 * mn.y * d, -2 * mn.z * mn.x, -2 * mn.z * mn.y, 1 - 2 * mn.z * mn.z, -2 * mn.z * d, 0, 0, 0, 1);
      // mirrored view; flipping x keeps triangles facing the right way (the road shader flips it back)
      mcam.matrixWorld.multiplyMatrices(refM, camera.matrixWorld).multiply(FLIP); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert(); mcam.projectionMatrix.copy(camera.projectionMatrix);
      plane.setFromNormalAndCoplanarPoint(mn, mp.copy(p).addScaledVector(mn, 0.25)).applyMatrix4(mcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const P = mcam.projectionMatrix, e = P.elements; qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; mcam.projectionMatrixInverse.copy(P).invert();
      const ca = U.cam.value; mp.copy(ca); ca.setFromMatrixPosition(mcam.matrixWorld); const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const wa = mcam.matrixWorldAutoUpdate; mcam.matrixWorldAutoUpdate = false; renderer.setRenderTarget(mrt); renderer.render(scene, mcam); renderer.setRenderTarget(null); mcam.matrixWorldAutoUpdate = wa; renderer.shadowMap.autoUpdate = sm; ca.copy(mp);
    },
    dispose() { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); for (const o of own) o.dispose(); },
  };
}
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
