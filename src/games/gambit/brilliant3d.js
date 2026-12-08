// BRILLIANT !! - full 3D cutscene (~14 s, click to skip).
// A meteor tears across a starfield and craters into a glowing chessboard arena. The piece that
// played the move rises out of the crater as a hero: teal aura, orbiting energy rings, glowing eyes.
// It delivers two lines (subtitles + a deep synthesized voice), lightning strikes, it leaps into the
// sky and slams back down, BRILLIANT !! slams onto the screen, stat card, confetti.
let THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
export async function preloadBrilliant() {
  if (THREE) return;
  [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
    import('three'), import('three/examples/jsm/postprocessing/EffectComposer.js'), import('three/examples/jsm/postprocessing/RenderPass.js'),
    import('three/examples/jsm/postprocessing/UnrealBloomPass.js'), import('three/examples/jsm/postprocessing/OutputPass.js'),
  ]);
}

const NAMES = { p: 'PAWN', n: 'KNIGHT', b: 'BISHOP', r: 'ROOK', q: 'QUEEN', k: 'KING' };
const DIALOGUE = {
  p: { a: ['They told me I was just a pawn.', 'Nobody was watching the little guy. Big mistake.'], sac: 'I gave myself up so the others could finish you.', b: 'Little piece. Big plans. Your king is next.' },
  n: { a: ['Nobody ever sees the knight coming.', 'Two forward, one across, straight through your plans.'], sac: 'Take me. It changes nothing. It was over the moment I landed.', b: 'Every square you thought was safe? Mine now.' },
  b: { a: ['I only move on diagonals.', 'From the far corner of the board, I saw everything.'], sac: 'You took the bait, and the long diagonal is wide open.', b: 'Your whole position is sitting on my line.' },
  r: { a: ['Open file. Open season.', 'They kept me locked in the corner all game.'], sac: 'I would trade myself for your king any day.', b: 'Every square on this file belongs to me now.' },
  q: { a: ['Did you really think I would play it safe?', 'Kneel.'], sac: 'I gave you a queen, and you gave me the whole game.', b: 'This board was never big enough for both of us.' },
  k: { a: ['A king who fights is a king who wins.', 'I do not hide in the corner.'], sac: 'Crowns are earned on the front line.', b: 'Bow.' },
};

// ------------------------------------------------------------------ sound
let ac;
function A() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
let master = null;
function out(a) { if (!master) { master = a.createGain(); master.gain.value = 0.9; const comp = a.createDynamicsCompressor(); master.connect(comp).connect(a.destination); } return master; }
function o(t, f, d, v, type = 'sine', sl = 1, det = 0) { const a = A(); if (!a) return; const x = a.createOscillator(), g = a.createGain(); x.type = type; x.detune.value = det; x.frequency.setValueAtTime(f, t); if (sl !== 1) x.frequency.exponentialRampToValueAtTime(Math.max(18, f * sl), t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.05, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); x.connect(g).connect(out(a)); x.start(t); x.stop(t + d + 0.05); }
function nz(t, d, v, f0, f1, type = 'bandpass', q = 1.5) { const a = A(); if (!a) return; const len = Math.max(1, a.sampleRate * d), b = a.createBuffer(1, len, a.sampleRate), dd = b.getChannelData(0); for (let i = 0; i < len; i++) dd[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(out(a)); s.start(t); }
function score() {
  const a = A(); if (!a) return () => {};
  const t = a.currentTime;
  for (const k of [0, 0.3, 0.75, 1.02]) o(t + k, 60, 0.25, 0.75, 'sine', 0.6);               // heartbeat
  nz(t + 0.9, 1.6, 0.25, 300, 4000); o(t + 1.1, 1400, 1.4, 0.05, 'sawtooth', 0.12);              // meteor scream
  const I = t + 2.5;                                                                             // impact
  o(I, 55, 2.2, 1.0, 'sine', 0.4); nz(I, 1.4, 0.9, 2500, 120, 'lowpass', 0.7); nz(I + 0.1, 3.5, 0.18, 200, 60, 'lowpass', 0.7);
  o(I + 1.5, 220, 0.4, 0.07, 'triangle', 2); o(I + 1.55, 330, 0.5, 0.06, 'triangle', 2);         // eyes ignite
  for (const lt of [7.2, 8.6]) { nz(t + lt, 0.5, 0.7, 6000, 400, 'highpass', 0.5); o(t + lt, 90, 0.8, 0.5, 'sawtooth', 0.4); }   // lightning
  nz(t + 9.8, 0.7, 0.4, 400, 5000);                                                              // leap
  const S = t + 10.6;                                                                            // slam + title
  o(S, 45, 2.6, 1.0, 'sine', 0.4); nz(S, 1.6, 1.0, 3000, 90, 'lowpass', 0.7);
  const chord = [130.8, 196, 261.6, 329.6, 392, 523.3, 659.3, 784];
  for (const f of chord) for (const d of [-8, 0, 9]) { const x = a.createOscillator(), lp = a.createBiquadFilter(), g = a.createGain(); x.type = 'sawtooth'; x.frequency.value = f; x.detune.value = d; lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, S); lp.frequency.linearRampToValueAtTime(3200, S + 1.5); g.gain.setValueAtTime(0.0001, S); g.gain.exponentialRampToValueAtTime(0.016, S + 0.2); g.gain.setValueAtTime(0.016, S + 2.6); g.gain.exponentialRampToValueAtTime(0.0001, S + 3.4); x.connect(lp).connect(g).connect(out(a)); x.start(S); x.stop(S + 3.5); }
  [1047, 1319, 1568, 2093, 2637, 3136, 4186].forEach((f, i) => o(S + 0.2 + i * 0.06, f, 0.7, 0.05, 'triangle'));
  return () => { try { master.gain.setTargetAtTime(0, a.currentTime, 0.05); setTimeout(() => { master.disconnect(); master = null; }, 400); } catch {} };
}
function say(text) {
  try {
    const s = window.speechSynthesis; if (!s) return;
    const u = new SpeechSynthesisUtterance(text);
    const vs = s.getVoices();
    u.voice = vs.find(v => /Google UK English Male|Daniel|Microsoft (Guy|Ryan|David)/.test(v.name)) || vs.find(v => /^en/.test(v.lang)) || null;
    u.pitch = 0.45; u.rate = 0.9; u.volume = 1;
    s.cancel(); s.speak(u);
  } catch {}
}

// ------------------------------------------------------------------ the hero piece
function pieceGeometry(type) {
  const V = (r, y) => new THREE.Vector2(r, y);
  const base = [V(0, 0), V(1.5, 0), V(1.5, 0.22), V(1.38, 0.32), V(1.42, 0.42), V(1.2, 0.56), V(1.0, 0.7)];
  const parts = [];
  const lathe = (pts, y = 0) => { const g = new THREE.LatheGeometry(pts, 48); g.translate(0, y, 0); parts.push(g); };
  let head = 3;
  if (type === 'p') { lathe([...base, V(0.62, 1.2), V(0.48, 1.9), V(0.78, 2.05), V(0.78, 2.15), V(0.4, 2.25), V(0, 2.25)]); const s = new THREE.SphereGeometry(0.72, 32, 24); s.translate(0, 2.8, 0); parts.push(s); head = 2.85; }
  if (type === 'r') {
    lathe([...base, V(0.95, 1.0), V(0.85, 2.6), V(1.12, 2.75), V(1.12, 3.5), V(0, 3.5)]);
    for (let i = 0; i < 5; i++) { const m = new THREE.BoxGeometry(0.5, 0.5, 0.42); m.translate(0, 3.75, 0.92); m.rotateY(i / 5 * Math.PI * 2); parts.push(m); }
    head = 3.0;
  }
  if (type === 'b') {
    lathe([...base, V(0.62, 1.2), V(0.42, 2.2), V(0.82, 2.32), V(0.82, 2.42), V(0.45, 2.52), V(0.68, 2.9), V(0.62, 3.4), V(0.34, 3.85), V(0, 4.0)]);
    const s = new THREE.SphereGeometry(0.2, 16, 12); s.translate(0, 4.15, 0); parts.push(s); head = 3.15;
  }
  if (type === 'q' || type === 'k') {
    lathe([...base, V(0.66, 1.3), V(0.46, 2.6), V(0.98, 2.75), V(0.98, 2.88), V(0.55, 3.0), V(0.9, 3.75), V(0.75, 3.85), V(0, 3.9)]);
    if (type === 'q') { for (let i = 0; i < 8; i++) { const s = new THREE.SphereGeometry(0.17, 12, 10); s.translate(0.86, 3.88, 0); s.rotateY(i / 8 * Math.PI * 2); parts.push(s); } const t = new THREE.SphereGeometry(0.26, 16, 12); t.translate(0, 4.15, 0); parts.push(t); }
    else { const v = new THREE.BoxGeometry(0.22, 0.9, 0.22); v.translate(0, 4.35, 0); const h = new THREE.BoxGeometry(0.7, 0.22, 0.22); h.translate(0, 4.45, 0); parts.push(v, h); }
    head = 3.35;
  }
  if (type === 'n') {
    lathe([...base, V(0.95, 1.0), V(0, 1.0)]);
    const sh = new THREE.Shape();
    const P = [[-0.85, 0], [0.85, 0], [0.75, 0.35], [0.55, 0.9], [0.65, 1.35], [1.1, 1.65], [1.45, 1.82], [1.6, 2.1], [1.45, 2.35], [0.95, 2.6], [0.7, 2.85], [0.55, 3.3], [0.3, 3.02], [0.08, 3.22], [-0.18, 2.85], [-0.55, 2.4], [-0.82, 1.8], [-0.97, 1.1], [-1.0, 0.4]];
    sh.moveTo(...P[0]); for (const p of P.slice(1)) sh.lineTo(...p);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 6 });
    g.translate(0, 0, -0.4); g.rotateY(-Math.PI / 2); g.translate(0, 0.95, 0);
    parts.push(g); head = 3.38;
  }
  // merge the parts into one geometry
  const merged = new THREE.BufferGeometry();
  const pos = [], nor = [];
  for (const p of parts) { const q = p.index ? p.toNonIndexed() : p; q.computeVertexNormals(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return { geo: merged, head, eyeZ: type === 'n' ? 0 : null };
}
function auraMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uT: { value: 0 }, uI: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uT; uniform float uI; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.2);
        float flick = 0.75 + 0.25 * sin(vP.y * 7.0 - uT * 9.0) * sin(vP.x * 5.0 + uT * 4.0);
        gl_FragColor = vec4(uC * f * flick * uI * 0.9, 1.0); }`,
  });
}

// ------------------------------------------------------------------ main
export async function playBrilliant3D({ piece = 'q', color = 'w', san = '', moveNo = 1, detail = '', coins = 0, mine = true, sac = false, onDone }) {
  await preloadBrilliant();
  const TEAL = 0x3ff3e3;
  const root = document.createElement('div'); root.className = 'b3';
  if (!document.getElementById('b3-css')) { const s = document.createElement('style'); s.id = 'b3-css'; s.textContent = CSS; document.head.appendChild(s); }
  const lines = DIALOGUE[piece] || DIALOGUE.q;
  const line1 = lines.a[Math.floor(Math.random() * lines.a.length)];
  const line2 = sac ? lines.sac : lines.b;
  root.innerHTML = `<canvas></canvas>
    <div class="intro"><small>${mine ? 'YOUR MOVE' : 'THEIR MOVE'} · MOVE ${moveNo}</small><b>${san}</b></div>
    <div class="sub"><div class="np"><span>THE ${NAMES[piece] || 'PIECE'}</span><i>${color === 'w' ? 'WHITE' : 'BLACK'}</i></div><p></p></div>
    <div class="ttl"><b>BRILLIANT</b><em>!!</em></div>
    <div class="card"><div><span>MOVE</span><b>${san}</b></div><div><span>RATING</span><b class="tq">!!</b></div><div><span>WHY</span><b>${detail || 'only winning idea'}</b></div>${coins ? `<div><span>REWARD</span><b class="gold">+${coins}</b></div>` : ''}</div>
    <div class="flash"></div><div class="skip">CLICK TO SKIP</div><div class="bars"><i></i><i></i></div>`;
  document.body.appendChild(root);
  const canvas = root.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { root.remove(); throw new Error('no webgl'); }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020509);
  scene.fog = new THREE.FogExp2(0x03161a, 0.028);
  const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.8, 0.45, 1.0);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // ---- arena
  const floorMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uCr: { value: 0 }, uCrC: { value: new THREE.Color(1.0, 0.45, 0.1) } }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform float uCr; uniform vec3 uCrC; varying vec3 vW;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 c = floor(vW.xz / 3.0); float chk = mod(c.x + c.y, 2.0);
        vec3 col = mix(vec3(0.035,0.05,0.055), vec3(0.075,0.1,0.11), chk);
        vec2 f = abs(fract(vW.xz / 3.0) - 0.5);
        float grid = smoothstep(0.47, 0.5, max(f.x, f.y));
        float r = length(vW.xz);
        col += vec3(0.1,0.85,0.8) * grid * (0.25 + 0.6 * exp(-r * 0.08)) * (0.7 + 0.3 * sin(uT * 2.0 - r * 0.5));
        // crater: glowing cracks radiating out
        float ang = atan(vW.z, vW.x);
        float cr = smoothstep(0.92, 1.0, sin(ang * 13.0 + sin(r * 0.9) * 1.4) * 0.5 + 0.5) * smoothstep(9.0, 1.5, r) * uCr;
        float pit = smoothstep(3.2, 0.0, r) * uCr;
        col = mix(col, vec3(0.01), pit * 0.85);
        col += uCrC * (cr * 2.6 + pit * 0.4 * (0.6 + 0.4 * sin(uT * 6.0)));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240, 1, 1), floorMat); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // stars
  { const g = new THREE.BufferGeometry(); const p = []; for (let i = 0; i < 2500; i++) { const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.05; v.multiplyScalar(250); p.push(v.x, v.y, v.z); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfefff, size: 0.9, fog: false }))); }
  // pillars of light around the arena
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(Math.cos(a) * 30, 30, Math.sin(a) * 30); scene.add(m); }
  scene.add(new THREE.HemisphereLight(0x5fd8ff, 0x080404, 0.18));
  const key = new THREE.SpotLight(0xe8fffd, 55, 60, 0.5, 0.6, 1.2); key.position.set(4, 16, 8); scene.add(key, key.target);
  const rim = new THREE.PointLight(TEAL, 70, 30, 1.6); rim.position.set(-4, 5, -5); scene.add(rim);
  const crLight = new THREE.PointLight(0xff6a1a, 0, 30, 1.6); crLight.position.set(0, 1.5, 0); scene.add(crLight);

  // ---- hero
  const { geo, head } = pieceGeometry(piece);
  const heroMat = new THREE.MeshPhysicalMaterial({ color: color === 'w' ? 0xd9d2c4 : 0x16161d, roughness: color === 'w' ? 0.34 : 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08, emissive: new THREE.Color(TEAL), emissiveIntensity: 0 });
  const hero = new THREE.Group(); scene.add(hero);
  const body = new THREE.Mesh(geo, heroMat); hero.add(body);
  const aura = new THREE.Mesh(geo, auraMaterial(TEAL)); aura.scale.setScalar(1.08); hero.add(aura);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3.2, 3.0), toneMapped: false });
  const eyes = new THREE.Group(); hero.add(eyes);
  const eyeZ = piece === 'n' ? 0 : 0.0;
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), eyeMat);
    e.position.set(s * 0.26, head, 0);
    e.scale.set(1.6, 0.6, 0.5);
    eyes.add(e);
  }
  // put the eyes on the surface facing the camera side (+z)
  if (piece !== 'n') { const ray = new THREE.Raycaster(new THREE.Vector3(0, head, 5), new THREE.Vector3(0, 0, -1)); const hit = ray.intersectObject(body)[0]; const z = hit ? hit.point.z + 0.04 : 0.7; eyes.children.forEach(e => e.position.z = z); }
  else eyes.children.forEach((e, i) => { e.position.set(i ? 0.57 : -0.57, head, 0.82); e.scale.set(0.45, 0.6, 1.5); e.userData.k = 1; });
  eyes.visible = false;
  const rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(2.0 + i * 0.55, 0.022, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(TEAL).multiplyScalar(1.3), toneMapped: false, transparent: true, opacity: 0 })); m.position.y = 1.6 + i * 0.9; m.rotation.x = Math.PI / 2 + (i - 1) * 0.35; hero.add(m); return m; });
  hero.position.y = -6;

  // ---- particles: one additive points system for fire, embers, debris sparks, confetti
  const PN = 3000;
  const pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3), ps = new Float32Array(PN), pv = new Float32Array(PN * 3), pl = new Float32Array(PN), pg = new Float32Array(PN), pcol = new Float32Array(PN * 3);
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3)); pgeo.setAttribute('aS', new THREE.BufferAttribute(ps, 1));
  const ptex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const pmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { map: { value: ptex } },
    vertexShader: 'attribute float aS; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = min(aS * 300.0 / -mv.z, 48.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC * a, a); }' });
  const pts = new THREE.Points(pgeo, pmat); pts.frustumCulled = false; scene.add(pts);
  let pi = 0;
  const emit = (x, y, z, vx, vy, vz, life, size, r, g, b, grav = 0) => { const i = pi; pi = (pi + 1) % PN; pp.set([x, y, z], i * 3); pv.set([vx, vy, vz], i * 3); pl[i] = life; pg[i] = grav; ps[i] = size; pcol.set([r, g, b], i * 3); };
  // smoke is a second, normal-blended system
  const SN = 400; const sp = new Float32Array(SN * 3), sv = new Float32Array(SN * 3), sl = new Float32Array(SN), ss = new Float32Array(SN), sa = new Float32Array(SN);
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sgeo.setAttribute('aS', new THREE.BufferAttribute(ss, 1)); sgeo.setAttribute('aA', new THREE.BufferAttribute(sa, 1));
  const smat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: ptex } }, vertexShader: 'attribute float aS; attribute float aA; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = aS * 300.0 / -mv.z; gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform sampler2D map; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; gl_FragColor = vec4(vec3(0.09,0.12,0.13), a); }' });
  const smoke = new THREE.Points(sgeo, smat); smoke.frustumCulled = false; scene.add(smoke);
  let si = 0;
  const puff = (x, y, z, vx, vy, vz, size) => { const i = si; si = (si + 1) % SN; sp.set([x, y, z], i * 3); sv.set([vx, vy, vz], i * 3); sl[i] = 1; ss[i] = size; };

  // ---- meteor
  const meteor = new THREE.Group(); scene.add(meteor);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.8, 0.6), toneMapped: false })); meteor.add(core);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.4, 0.05), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); meteor.add(shell);
  const mStart = new THREE.Vector3(55, 70, -95), mEnd = new THREE.Vector3(0, 0, 0);
  meteor.position.copy(mStart); meteor.visible = false;
  // shockwave rings
  const waves = [];
  const wave = (y, size, col) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 96), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); waves.push({ m, t: 0, size }); };
  // debris rocks
  const rockGeo = new THREE.DodecahedronGeometry(0.35, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x252b2e, roughness: 0.85, flatShading: true, emissive: 0xff4a00, emissiveIntensity: 0.28 }), 90);
  const rockState = []; rocks.count = 0; scene.add(rocks);
  // lightning
  const bolts = [];
  const bolt = (to) => {
    const pts = []; let p = new THREE.Vector3(to.x + (Math.random() - .5) * 10, 60, to.z + (Math.random() - .5) * 10);
    const n = 18; for (let i = 0; i <= n; i++) { const t = i / n; const q = p.clone().lerp(to, t); if (i && i < n) { q.x += (Math.random() - .5) * 3; q.z += (Math.random() - .5) * 3; } pts.push(q); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(2.5, 4, 4), toneMapped: false, transparent: true }));
    scene.add(l); bolts.push({ l, t: 0 });
  };

  // ---- DOM helpers
  const $ = s => root.querySelector(s);
  const flash = (o = 1) => { const f = $('.flash'); f.style.transition = 'none'; f.style.opacity = o; requestAnimationFrame(() => { f.style.transition = 'opacity .5s ease-out'; f.style.opacity = 0; }); };
  const subtitle = text => { const p = $('.sub p'); $('.sub').classList.add('on'); p.textContent = ''; let i = 0; clearInterval(subtitle.iv); subtitle.iv = setInterval(() => { p.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(subtitle.iv); }, 34); say(text); };
  const stopSound = score();

  // ---- timeline
  let shake = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const ev = new Set();
  const once = (k, t, now, fn) => { if (now >= t && !ev.has(k)) { ev.add(k); fn(); } };
  const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const t0 = performance.now(); let last = t0, done = false;
  $('.intro').classList.add('on');
  function frame(now) {
    if (done) return;
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    floorMat.uniforms.uT.value = t; aura.material.uniforms.uT.value = t;
    // ---------------- events
    once('meteor', 1.1, t, () => { meteor.visible = true; $('.intro').classList.remove('on'); });
    once('impact', 2.5, t, () => {
      meteor.visible = false; flash(1); shake = 1.6;
      floorMat.uniforms.uCr.value = 1; crLight.intensity = 260;
      wave(0.05, 26, new THREE.Color(3, 1.3, 0.4)); wave(0.1, 18, new THREE.Color(0.6, 3, 2.8));
      for (let i = 0; i < 600; i++) { const a = Math.random() * Math.PI * 2, s = 6 + Math.random() * 26; emit(0, 0.5, 0, Math.cos(a) * s, 4 + Math.random() * 18, Math.sin(a) * s, 1 + Math.random() * 1.4, 0.25 + Math.random() * 0.4, 1.6, 0.6 + Math.random() * 0.5, 0.15, 18); }
      for (let i = 0; i < 160; i++) { const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 8; puff(Math.cos(a) * 1.5, 0.5, Math.sin(a) * 1.5, Math.cos(a) * s, 1 + Math.random() * 4, Math.sin(a) * s, 3 + Math.random() * 4); }
      rocks.count = 90;
      for (let i = 0; i < 90; i++) { const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 12; rockState.push({ p: new THREE.Vector3(Math.cos(a), 0.5, Math.sin(a)), v: new THREE.Vector3(Math.cos(a) * s, 6 + Math.random() * 14, Math.sin(a) * s), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), s: 0.4 + Math.random() * 0.9 }); }
    });
    once('eyes', 4.05, t, () => { eyes.visible = true; flash(0.25); });
    once('line1', 4.4, t, () => subtitle(line1));
    once('line2', 7.0, t, () => subtitle(line2));
    once('bolt1', 7.2, t, () => { bolt(new THREE.Vector3(3, 0, -2)); bolt(new THREE.Vector3(-2.5, 0, 1)); flash(0.55); shake = 0.6; });
    once('bolt2', 8.6, t, () => { bolt(new THREE.Vector3(0, head + 0.5, 0)); flash(0.6); shake = 0.7; heroMat.emissiveIntensity = 1.2; });
    once('leap', 9.8, t, () => { $('.sub').classList.remove('on'); window.speechSynthesis?.cancel(); });
    once('slam', 10.6, t, () => {
      flash(1); shake = 2.0; wave(0.05, 40, new THREE.Color(0.6, 3.2, 3)); wave(0.1, 30, new THREE.Color(3, 3, 3)); wave(2.2, 22, new THREE.Color(0.6, 3.2, 3));
      for (let i = 0; i < 4; i++) bolt(new THREE.Vector3((Math.random() - .5) * 14, 0, (Math.random() - .5) * 14));
      for (let i = 0; i < 700; i++) { const a = Math.random() * Math.PI * 2, s = 8 + Math.random() * 30; emit(0, 0.4, 0, Math.cos(a) * s, 2 + Math.random() * 10, Math.sin(a) * s, 1 + Math.random(), 0.3 + Math.random() * 0.35, 0.2, 1.4, 1.3, 10); }
      root.classList.add('quake');
      $('.ttl').classList.add('on');
      floorMat.uniforms.uCrC.value.set(0.25, 1.6, 1.5); crLight.color.set(TEAL); crLight.intensity = 300;
    });
    once('card', 11.4, t, () => $('.card').classList.add('on'));
    once('confetti', 11.0, t, () => { for (let i = 0; i < 500; i++) { const a = Math.random() * Math.PI * 2; const c = Math.random(); emit((Math.random() - .5) * 20, 16 + Math.random() * 10, (Math.random() - .5) * 20, Math.cos(a) * 2, -3 - Math.random() * 3, Math.sin(a) * 2, 4 + Math.random() * 2, 0.2, c < 0.5 ? 0.2 : 1.2, c < 0.5 ? 1.3 : 1.0, c < 0.5 ? 1.2 : 0.4, 0.6); } });
    if (t > 13.8) return finish();
    // ---------------- meteor flight
    if (meteor.visible) {
      const k = Math.pow(Math.min(1, (t - 1.1) / 1.4), 2.2);
      meteor.position.lerpVectors(mStart, mEnd, k);
      meteor.rotation.x += dt * 6; meteor.rotation.y += dt * 4;
      shell.scale.setScalar(1 + Math.sin(t * 40) * 0.08);
      for (let i = 0; i < 22; i++) emit(meteor.position.x + (Math.random() - .5) * 1.6, meteor.position.y + (Math.random() - .5) * 1.6, meteor.position.z + (Math.random() - .5) * 1.6, (Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, 0.5 + Math.random() * 0.6, 0.8 + Math.random() * 1.2, 3, 0.9 + Math.random() * 0.8, 0.2, 0);
      shake = Math.max(shake, k * 0.35);
    }
    // ---------------- hero
    const rise = ease((t - 2.9) / 1.3);
    let hy = -6 + rise * 6;
    let spin = 0;
    if (t > 9.8 && t < 10.6) { const k = (t - 9.8) / 0.55; hy = k < 1 ? ease(k) * 7 : 7 - Math.pow((t - 10.35) / 0.25, 2) * 7; spin = Math.min(1, k) * Math.PI * 2; }
    hero.position.y = Math.max(-6, hy);
    hero.rotation.y = spin + Math.sin(t * 0.7) * 0.12 + (piece === 'n' ? Math.PI / 2 - 0.2 : 0);
    const auraI = Math.min(1, Math.max(0, (t - 3.5) * 1.5)) * (t > 10.6 ? 1.6 : 1) * (0.85 + 0.15 * Math.sin(t * 12));
    aura.material.uniforms.uI.value = auraI;
    heroMat.emissiveIntensity = Math.max(heroMat.emissiveIntensity * 0.96, auraI * 0.05);
    rings.forEach((r, i) => { r.material.opacity = Math.min(1, Math.max(0, (t - 3.8 - i * 0.2) * 2)); r.rotation.z += dt * (1.5 + i * 0.7) * (i % 2 ? -1 : 1); r.position.y = 1.6 + i * 0.9 + Math.sin(t * 2 + i) * 0.15; });
    if (eyes.visible) { const blink = (t % 3.1) < 0.08 ? 0.1 : 1; eyes.children.forEach(e => e.scale.y = (e.userData.k ? 0.6 : 0.55) * blink); }
    if (t > 3.4) for (let i = 0; i < 4; i++) { const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random(); emit(Math.cos(a) * r, hero.position.y + Math.random() * 3, Math.sin(a) * r, 0, 1.5 + Math.random() * 2, 0, 1.2 + Math.random(), 0.1 + Math.random() * 0.12, 0.12, 0.8, 0.75, -0.5); }
    // crater embers
    if (t > 2.5) { crLight.intensity *= 0.995; for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 6; emit(Math.cos(a) * r, 0.1, Math.sin(a) * r, 0, 1 + Math.random() * 2, 0, 0.8 + Math.random(), 0.12, 1.4, 0.5, 0.1, -0.3); } }
    // ---------------- camera shots
    if (t < 2.5) { camPos.set(16, 3.5, 20); camLook.lerpVectors(new THREE.Vector3(30, 40, -60), meteor.position, Math.min(1, Math.max(0, (t - 1.1) * 1.5))); }
    else if (t < 4.4) { const k = ease((t - 2.5) / 1.9); camPos.set(0, 1.0 + k * 1.2, 15 - k * 6); camLook.set(0, 1.2 + k * 1.4, 0); }
    else if (t < 7.0) { const a = 0.35 + (t - 4.4) * 0.09; camPos.set(Math.sin(a) * 6.4, head + 0.2, Math.cos(a) * 6.4); camLook.set(0, head - 0.4, 0); }
    else if (t < 9.8) { const a = -0.55 - (t - 7) * 0.06; camPos.set(Math.sin(a) * 5.2, 0.7, Math.cos(a) * 5.2); camLook.set(0, head + 0.3, 0); }
    else if (t < 10.6) { camPos.set(0, 2, 11); camLook.set(0, hero.position.y + 2, 0); }
    else { const a = (t - 10.6) * 0.25; camPos.set(Math.sin(a) * 11, 3.2, Math.cos(a) * 11); camLook.set(0, 2.4, 0); }
    cam.position.copy(camPos);
    if (shake > 0) { cam.position.x += (Math.random() - .5) * shake * 0.6; cam.position.y += (Math.random() - .5) * shake * 0.6; shake *= 0.92; }
    cam.lookAt(camLook);
    if (t > 7 && t < 9.8) cam.rotateZ(0.18);   // dutch angle for line two
    cam.fov = t > 10.6 && t < 10.8 ? 64 : 50; cam.updateProjectionMatrix();
    // ---------------- sims
    for (let i = 0; i < PN; i++) {
      if (pl[i] <= 0) { if (ps[i]) { ps[i] = 0; pc.set([0, 0, 0], i * 3); } continue; }
      pl[i] -= dt; const k = i * 3;
      pv[k + 1] -= pg[i] * dt;
      pp[k] += pv[k] * dt; pp[k + 1] += pv[k + 1] * dt; pp[k + 2] += pv[k + 2] * dt;
      if (pp[k + 1] < 0.05 && pg[i] > 1) { pp[k + 1] = 0.05; pv[k + 1] *= -0.3; pv[k] *= 0.6; pv[k + 2] *= 0.6; }
      const f = Math.min(1, pl[i]); pc[k] = pcol[k] * f; pc[k + 1] = pcol[k + 1] * f; pc[k + 2] = pcol[k + 2] * f;
    }
    pgeo.attributes.position.needsUpdate = pgeo.attributes.color.needsUpdate = pgeo.attributes.aS.needsUpdate = true;
    for (let i = 0; i < SN; i++) { if (sl[i] <= 0) { sa[i] = 0; continue; } sl[i] -= dt * 0.22; const k = i * 3; sp[k] += sv[k] * dt; sp[k + 1] += sv[k + 1] * dt; sp[k + 2] += sv[k + 2] * dt; sv[k] *= 0.97; sv[k + 1] *= 0.97; sv[k + 2] *= 0.97; ss[i] += dt * 2; sa[i] = Math.max(0, sl[i]) * 0.75; }
    sgeo.attributes.position.needsUpdate = sgeo.attributes.aS.needsUpdate = sgeo.attributes.aA.needsUpdate = true;
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion();
    rockState.forEach((r, i) => { r.v.y -= 22 * dt; r.p.addScaledVector(r.v, dt); if (r.p.y < 0.2) { r.p.y = 0.2; r.v.multiplyScalar(0.4); r.v.y = Math.abs(r.v.y) * 0.3; } r.r.x += dt * 3; m4.compose(r.p, qq.setFromEuler(r.r), new THREE.Vector3(r.s, r.s, r.s)); rocks.setMatrixAt(i, m4); });
    rocks.instanceMatrix.needsUpdate = true;
    for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.t += dt; const k = w.t / 1.1; w.m.scale.setScalar(1 + k * w.size); w.m.material.opacity = Math.max(0, 1 - k); if (k >= 1) { scene.remove(w.m); waves.splice(i, 1); } }
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t += dt; b.l.material.opacity = Math.max(0, 1 - b.t * 3) * (Math.random() < 0.7 ? 1 : 0.2); if (b.t > 0.35) { scene.remove(b.l); bolts.splice(i, 1); } }
    bloom.strength = 0.75 + (t > 10.6 && t < 11.2 ? 0.8 : 0) + (t > 2.5 && t < 2.9 ? 1.0 : 0);
    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const onResize = () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
  addEventListener('resize', onResize);
  function finish() {
    if (done) return; done = true;
    clearInterval(subtitle.iv);
    window.speechSynthesis?.cancel();
    stopSound();
    root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350 }).finished.then(() => {
      removeEventListener('resize', onResize);
      renderer.dispose(); composer.dispose?.();
      scene.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose(); m.dispose(); }); });
      root.remove(); onDone?.();
    });
  }
  root.addEventListener('click', finish);
  return { finish };
}

const CSS = `
.b3 { position: fixed; inset: 0; z-index: 9999; background: #000; cursor: pointer; overflow: hidden; font-family: 'Chakra Petch', 'Arial Black', sans-serif; color: #fff; animation: b3In .3s ease-out; }
@keyframes b3In { from { opacity: 0; } }
.b3 canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.b3.quake { animation: b3Q .5s ease-out; }
@keyframes b3Q { 10% { transform: translate(14px,-10px) scale(1.02); } 30% { transform: translate(-12px,8px); } 50% { transform: translate(8px,6px); } 70% { transform: translate(-4px,-4px); } }
.b3 .bars i { position: absolute; left: 0; right: 0; height: 9vh; background: #000; z-index: 3; }
.b3 .bars i:first-child { top: 0; } .b3 .bars i:last-child { bottom: 0; }
.b3 .intro { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 4; opacity: 0; transition: opacity .5s; text-align: center; }
.b3 .intro.on { opacity: 1; }
.b3 .intro small { font-size: clamp(14px, 2vw, 20px); letter-spacing: 6px; color: #8ff7ee; }
.b3 .intro b { font: 700 clamp(54px, 10vw, 130px) 'Chakra Petch', sans-serif; letter-spacing: 4px; text-shadow: 0 0 40px #3ff3e3; }
.b3 .sub { position: absolute; left: 50%; bottom: 12vh; transform: translate(-50%, 20px); width: min(860px, 92vw); z-index: 5; opacity: 0; transition: opacity .3s, transform .3s; }
.b3 .sub.on { opacity: 1; transform: translate(-50%, 0); }
.b3 .np { display: inline-flex; gap: 10px; align-items: center; background: #3ff3e3; color: #021b1a; font: 900 15px 'Chakra Petch', sans-serif; letter-spacing: 3px; padding: 5px 14px; clip-path: polygon(0 0, 100% 0, 92% 100%, 0 100%); }
.b3 .np i { font-style: normal; font-size: 11px; opacity: .7; }
.b3 .sub p { margin: 0; background: linear-gradient(90deg, #001412ee, #00141299); border-left: 4px solid #3ff3e3; padding: 16px 22px; font: 600 clamp(18px, 2.4vw, 28px) 'Chakra Petch', sans-serif; min-height: 1.4em; text-shadow: 0 2px 0 #000; }
.b3 .ttl { position: absolute; left: 50%; top: 10vh; transform: translateX(-50%) scale(3); opacity: 0; z-index: 6; white-space: nowrap; display: flex; align-items: baseline; gap: .15em; }
.b3 .ttl.on { animation: b3T .45s cubic-bezier(.2,1.7,.4,1) forwards, b3G 2.2s ease-in-out .5s infinite; }
@keyframes b3T { 0% { opacity: 0; transform: translateX(-50%) scale(3); filter: blur(14px); } 100% { opacity: 1; transform: translateX(-50%) scale(1); filter: blur(0); } }
@keyframes b3G { 50% { filter: drop-shadow(0 0 40px #3ff3e3) brightness(1.15); } }
.b3 .ttl b, .b3 .ttl em { font: italic 900 clamp(64px, 13vw, 190px)/0.9 'Chakra Petch', 'Arial Black', sans-serif; letter-spacing: 6px; background: linear-gradient(180deg, #fff 0%, #d6fffb 30%, #3ff3e3 62%, #0b8f88 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 0 28px #3ff3e3) drop-shadow(0 8px 0 #032e2b); }
.b3 .ttl em { font-style: normal; }
.b3 .card { position: absolute; left: 50%; bottom: 12vh; transform: translate(-50%, 30px); display: flex; gap: 6px; z-index: 6; opacity: 0; transition: all .4s cubic-bezier(.2,1.4,.4,1); }
.b3 .card.on { opacity: 1; transform: translate(-50%, 0); }
.b3 .card div { background: #001412dd; border: 1px solid #3ff3e366; padding: 10px 18px; text-align: center; min-width: 110px; }
.b3 .card span { display: block; font-size: 11px; letter-spacing: 3px; color: #8ff7ee; } .b3 .card b { font-size: 22px; } .b3 .card .tq { color: #3ff3e3; } .b3 .card .gold { color: #ffcf3a; }
.b3 .flash { position: absolute; inset: 0; background: #fff; opacity: 0; z-index: 7; pointer-events: none; }
.b3 .skip { position: absolute; right: 20px; top: 11vh; z-index: 8; font-size: 11px; letter-spacing: 3px; color: #8ff7ee99; }
`;
