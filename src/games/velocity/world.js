// Velocity Line world: an invented neon megacity at night.
// Towers with lit windows (one instanced shader), neon signs and holo billboards facing the track,
// a wet reflective road with glowing edge strips, street lights, flying traffic and rain.
import * as THREE from 'three';
const TEX = new URL('../tex/', location.href).href;
const tl = new THREE.TextureLoader();

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function wetRoad(mat, neon) {
  // Poly Haven asphalt, darkened and wet, with glowing lane dashes painted in
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d');
    for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) g.drawImage(img, x * 128, y * 128, 128, 128);
    g.fillStyle = 'rgba(6,4,14,0.72)'; g.fillRect(0, 0, 512, 1024);
    // puddle sheen
    for (let i = 0; i < 26; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60); gr.addColorStop(0, 'rgba(120,110,160,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(Math.random() * 512, Math.random() * 1024); g.scale(1, 2.5); g.fillStyle = gr; g.fillRect(-60, -60, 120, 120); g.restore(); }
    g.fillStyle = neon[1]; for (const x of [168, 336]) for (let y = 0; y < 1024; y += 256) g.fillRect(x - 3, y, 6, 130);
    g.fillStyle = '#ffffff'; g.globalAlpha = 0.5; g.fillRect(18, 0, 6, 1024); g.fillRect(488, 0, 6, 1024); g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    mat.map = t; mat.needsUpdate = true;
  };
  img.src = TEX + 'asphalt_01_diff.jpg';
  const n = tl.load(TEX + 'asphalt_01_nor.jpg'); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(4, 8);
  mat.normalMap = n; mat.normalScale = new THREE.Vector2(0.5, 0.5);
}
function boostTexture(neon) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#12051f'; g.fillRect(0, 0, w, h);
    g.fillStyle = neon[0];
    for (let k = 0; k < 2; k++) {
      const y = k * h / 2;
      g.beginPath(); g.moveTo(20, y + 110); g.lineTo(w / 2, y + 20); g.lineTo(w - 20, y + 110); g.lineTo(w - 70, y + 110); g.lineTo(w / 2, y + 62); g.lineTo(70, y + 110); g.closePath(); g.fill();
    }
  });
}
function streetGround(haze) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#06050b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#100d1c';
    for (let i = 0; i < w; i += 128) { g.fillRect(i, 0, 18, h); g.fillRect(0, i, w, 18); }
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,190,110,0.55)' : 'rgba(120,220,255,0.45)'; const x = Math.floor(Math.random() * 4) * 128 + (Math.random() < 0.5 ? 2 : 14), y = Math.random() * h; g.fillRect(x, y, 2, 2); g.fillRect(y, x, 2, 2); }
  });
}

// invented neon signage, drawn into one atlas (8 x 4 cells)
const SIGN_WORDS = ['NOODLE', 'ラーメン', 'HOTEL', 'OVERDRIVE', 'バー', 'CLINIC 24', 'VOLTA', 'サイバー', 'AXIOM', 'NOVA', 'OMNI', 'SYNTH', 'MOTEL', '電脳', 'ZERO-G', 'HELIX', 'ARCADE', 'カラオケ', 'CHROME', 'PULSE', 'KIOSK', '夜', 'DATA', 'RAMEN', 'NEXUS', 'ガレージ', 'LIVE', 'BIOMOD', 'SKYLINE', '24/7', 'NEON', 'ゲーム'];
const SIGN_COLS = ['#ff2bd6', '#22e8ff', '#f8ff3a', '#ff4d3d', '#2bff88', '#b15cff', '#ff9a2b', '#ffffff'];
let signAtlas = null;
function getSignAtlas() {
  if (signAtlas) return signAtlas;
  signAtlas = canvasTex(2048, 1024, (g) => {
    g.clearRect(0, 0, 2048, 1024);
    for (let i = 0; i < 32; i++) {
      const cx = (i % 8) * 256, cy = Math.floor(i / 8) * 256, col = SIGN_COLS[i % SIGN_COLS.length];
      const word = SIGN_WORDS[i];
      g.save(); g.translate(cx + 128, cy + 128);
      // frame
      g.strokeStyle = col; g.lineWidth = 7; g.shadowColor = col; g.shadowBlur = 18;
      const jp = /[^\x00-\x7f]/.test(word);
      if (i % 3 === 0) { g.strokeRect(-118, -60, 236, 120); } else if (i % 3 === 1) { g.beginPath(); g.roundRect(-116, -70, 232, 140, 30); g.stroke(); }
      g.fillStyle = col;
      const size = jp ? 84 : Math.min(74, 1800 / (word.length * 12 + 20));
      g.font = `900 ${size}px "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(word, 0, 2); g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.6; g.fillText(word, 0, 2);
      g.restore();
    }
  }, false);
  signAtlas.anisotropy = 4;
  return signAtlas;
}
function billboardTex(neon, k) {
  return canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, neon[k % 2]); gr.addColorStop(1, '#100820'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.25; g.fillStyle = '#fff'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.font = '900 86px "Segoe UI", system-ui, sans-serif'; g.textBaseline = 'middle';
    const words = [['HYPER', 'DRIVE'], ['NEURAL', 'LINK'], ['MIDNIGHT', 'RUN'], ['SYNTH', 'SODA'], ['CHROME', 'LIFE'], ['NEON', 'DREAMS']][k % 6];
    g.fillText(words[0], 28, 80); g.fillStyle = neon[(k + 1) % 2]; g.fillText(words[1], 28, 172);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(w - 90, h / 2, 60, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(w - 130, h / 2); g.lineTo(w - 50, h / 2); g.moveTo(w - 90, h / 2 - 40); g.lineTo(w - 90, h / 2 + 40); g.stroke();
  }, false);
}

// ---------------------------------------------------------------- tower shader
function towerMaterial(neon, haze) {
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNeonA: { value: new THREE.Color(neon[0]) }, uNeonB: { value: new THREE.Color(neon[1]) }, uTime: { value: 0 } }]),
    vertexShader: `
      attribute vec3 aTint; attribute float aSeed;
      varying vec3 vW; varying vec3 vN; varying vec3 vTint; varying float vSeed; varying vec3 vLocal;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vTint = aTint; vSeed = aSeed; vLocal = position;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uNeonA; uniform vec3 uNeonB; uniform float uTime;
      varying vec3 vW; varying vec3 vN; varying vec3 vTint; varying float vSeed; varying vec3 vLocal;
      #include <fog_pars_fragment>
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 17.3) * 43758.5453); }
      void main() {
        vec3 n = normalize(vN);
        vec3 base = vec3(0.018, 0.016, 0.03) + vTint * 0.012;
        vec3 col = base;
        if (abs(n.y) < 0.5) {
          vec2 uv = vec2(abs(n.x) > 0.5 ? vW.z : vW.x, vW.y);
          vec2 cell = floor(uv / vec2(2.6, 3.4)); vec2 f = fract(uv / vec2(2.6, 3.4));
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.78);
          float lit = step(0.62, h21(cell));
          vec3 wc = mix(vec3(1.0, 0.72, 0.42), vec3(0.55, 0.85, 1.0), step(0.5, h21(cell + 7.7)));
          wc = mix(wc, vTint, 0.35);
          col += win * lit * wc * (0.35 + 0.45 * h21(cell + 3.1));
          // horizontal floor bands and a neon crown line near the top
          col += vTint * 0.05 * step(0.96, fract(vW.y / 13.6));
          float topD = 1.0 - smoothstep(0.0, 0.006, 0.5 - vLocal.y);
          col += mix(uNeonA, uNeonB, step(0.5, fract(vSeed * 3.7))) * topD * 2.2 * step(0.55, vSeed);
          // vertical neon edge strip on some towers
          float across = abs(n.x) > 0.5 ? abs(vLocal.z) : abs(vLocal.x);
          float edge = step(0.488, across);
          col += vTint * edge * 1.6 * step(0.78, fract(vSeed * 9.1));
        } else if (n.y > 0.5) {
          col = vec3(0.03, 0.025, 0.05) + vTint * 0.08 * step(0.7, fract(vSeed * 5.3)) * step(0.4, h21(floor(vW.xz / 3.0)));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`,
  });
  return m;
}

// ---------------------------------------------------------------- build
export function buildWorld(track, scene, quality, renderer) {
  const def = track.def;
  const neon = def.neon || ['#ff2bd6', '#22e8ff'];
  const NA = new THREE.Color(neon[0]), NB = new THREE.Color(neon[1]);
  const haze = new THREE.Color(def.haze || '#2a0f45');
  const lvl = quality.level;
  const group = new THREE.Group();
  scene.add(group);
  const updaters = [];

  // ---------- sky + fog
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(def.sky[0]) }, bot: { value: new THREE.Color(def.sky[1]) }, glow: { value: NA.clone().lerp(haze, 0.5) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform vec3 glow; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ float y = clamp(vP.y, 0., 1.); vec3 c = mix(bot, top, pow(smoothstep(0.0, 0.55, y), 0.6));
        c += glow * 0.45 * exp(-y * 9.0);
        // smog clouds lit from below
        float cl = smoothstep(0.55, 0.95, sin(vP.x * 7.0 + sin(vP.z * 5.0) * 2.0) * 0.5 + 0.5) * smoothstep(0.05, 0.25, y) * (1.0 - smoothstep(0.3, 0.6, y));
        c += glow * cl * 0.18;
        gl_FragColor = vec4(c, 1.); }`,
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(3200, 32, 16), skyMat));
  scene.fog = new THREE.FogExp2(haze.clone().multiplyScalar(0.55), lvl === 'low' ? 0.0013 : 0.0011);
  scene.background = new THREE.Color(def.sky[1]);

  // ---------- reflections: a small neon "environment" so the wet road and car paint pick up coloured light
  if (renderer) {
    const envScene = new THREE.Scene();
    envScene.background = haze.clone().multiplyScalar(0.25);
    const panel = (c, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); };
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; panel(new THREE.Color(i % 3 === 0 ? neon[0] : i % 3 === 1 ? neon[1] : '#ffb36b').multiplyScalar(i % 3 === 2 ? 0.5 : 0.9), Math.cos(a) * 30, 2 + (i % 4) * 5, Math.sin(a) * 30, 4 + (i % 5) * 2, 10 + (i % 3) * 6); }
    panel(haze.clone().multiplyScalar(0.5), 0, 40, 0, 80, 80);
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(envScene, 0.03).texture; pm.dispose();
    scene.environment = env; scene.environmentIntensity = 0.7;
    group.userData.env = env;
  }

  // ---------- lights
  const hemi = new THREE.HemisphereLight(NB.clone().lerp(new THREE.Color(0x8a7dff), 0.5), 0x120818, 0.55);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xb9b0ff, 0.6); // moonlight + city glow, casts the car shadow
  sun.position.set(120, 200, 60);
  if (quality.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 10; sc.far = 400;
    sun.shadow.bias = -0.0008;
  }
  group.add(sun, sun.target);

  // ---------- ground (street level)
  const groundY = track.minY - 10;
  const gtex = streetGround(haze); gtex.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.38, metalness: 0.4, color: 0x9a96b0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = groundY; ground.receiveShadow = false;
  group.add(ground);

  // ---------- road
  const { pos, right, up, width, flags, dist, N } = track;
  const road = [], roadUV = [], roadIdx = [];
  const side = [], sideIdx = [];
  const strip = [], stripCol = [], stripIdx = [];
  const rail = [], railIdx = [];
  const TH = 1.6;
  const push = (arr, p) => arr.push(p.x, p.y, p.z);
  for (let i = 0; i <= N; i++) {
    const hw = width[i] / 2, p = pos[i], R = right[i], U = up[i];
    const L = p.clone().addScaledVector(R, -hw), Rt = p.clone().addScaledVector(R, hw);
    push(road, L); push(road, Rt);
    roadUV.push(0, dist[i] / 16, 1, dist[i] / 16);
    push(side, L); push(side, L.clone().addScaledVector(U, -TH)); push(side, Rt); push(side, Rt.clone().addScaledVector(U, -TH));
    // glowing edge strips (a little raised lip on each side)
    for (const s of [-1, 1]) {
      const c = s < 0 ? NA : NB;
      const a = p.clone().addScaledVector(R, s * (hw - 0.05)).addScaledVector(U, 0.02), b = p.clone().addScaledVector(R, s * (hw + 0.45)).addScaledVector(U, 0.22);
      push(strip, a); push(strip, b);
      stripCol.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    const wall = flags[i].wall;
    for (const s of [-1, 1]) { const base = p.clone().addScaledVector(R, s * (hw + 0.45)); push(rail, base); push(rail, base.clone().addScaledVector(U, wall ? 1.4 : 0)); }
    if (i < N && !flags[i].gap && !flags[i + 1].gap) {
      const a = i * 2;
      roadIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      const sb = i * 4;
      sideIdx.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5, sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6, sb + 1, sb + 5, sb + 3, sb + 3, sb + 5, sb + 7);
      const cb = i * 4;
      stripIdx.push(cb, cb + 4, cb + 1, cb + 1, cb + 4, cb + 5, cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6);
      if (wall && flags[i + 1].wall) { const rb = i * 4; railIdx.push(rb, rb + 4, rb + 1, rb + 1, rb + 4, rb + 5, rb + 2, rb + 3, rb + 6, rb + 3, rb + 7, rb + 6); }
    }
  }
  const mk = (arr, idx, extra = {}) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    for (const [k, val] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(val[0], val[1]));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const roadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  wetRoad(roadMat, neon);
  const roadMesh = new THREE.Mesh(mk(road, roadIdx, { uv: [roadUV, 2] }), roadMat);
  roadMesh.receiveShadow = quality.shadows;
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x0d0b16, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
  const stripMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  stripMat.color.setScalar(1.5);
  const railMat = new THREE.MeshBasicMaterial({ color: NB.clone().multiplyScalar(1.4), transparent: true, opacity: 0.35, side: THREE.DoubleSide, toneMapped: false, depthWrite: false });
  group.add(roadMesh, new THREE.Mesh(mk(side, sideIdx), sideMat), new THREE.Mesh(mk(strip, stripIdx, { color: [stripCol, 3] }), stripMat), new THREE.Mesh(mk(rail, railIdx), railMat));
  // underside neon band so the elevated roads read from far away
  {
    const band = [], bIdx = [];
    for (let i = 0; i <= N; i++) { const hw = width[i] / 2 + 0.1, p = pos[i].clone().addScaledVector(up[i], -TH + 0.25); push(band, p.clone().addScaledVector(right[i], -hw)); push(band, p.clone().addScaledVector(right[i], hw)); if (i < N && !flags[i].gap && !flags[i + 1].gap) { const a = i * 2; bIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const bm = new THREE.MeshBasicMaterial({ color: NA.clone().multiplyScalar(0.6), side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.55 });
    group.add(new THREE.Mesh(mk(band, bIdx), bm));
  }

  // ---------- boost pads
  const bTex = boostTexture(neon);
  const boostMat = new THREE.MeshBasicMaterial({ map: bTex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
  boostMat.color.setScalar(2.4);
  const bPos = [], bUV = [], bIdx = []; let bc = 0;
  for (let i = 0; i < N; i++) {
    if (!flags[i].boost || !flags[i + 1].boost) continue;
    for (const k of [i, i + 1]) { const hw = width[k] * 0.36, p = pos[k].clone().addScaledVector(up[k], 0.06); push(bPos, p.clone().addScaledVector(right[k], -hw)); push(bPos, p.clone().addScaledVector(right[k], hw)); bUV.push(0, dist[k] / 7, 1, dist[k] / 7); }
    bIdx.push(bc, bc + 2, bc + 1, bc + 1, bc + 2, bc + 3); bc += 4;
  }
  if (bIdx.length) { group.add(new THREE.Mesh(mk(bPos, bIdx, { uv: [bUV, 2] }), boostMat)); updaters.push((dt, t) => { bTex.offset.y = -t * 2.5; }); }

  // ---------- gates: neon arches
  const finishTex = canvasTex(256, 64, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } }, false);
  const archMatA = new THREE.MeshBasicMaterial({ color: NA.clone().multiplyScalar(2.2), toneMapped: false });
  const archMatB = new THREE.MeshBasicMaterial({ color: NB.clone().multiplyScalar(2.2), toneMapped: false });
  const gate = (i, finish, matA) => {
    const p = pos[i], R = right[i], U = up[i], T = track.tan[i];
    const hw = width[i] / 2 + 1.4, h = 8.5;
    const grp = new THREE.Group();
    grp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, T.clone().negate())); grp.position.copy(p);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(hw, 0.35, 6, 40, Math.PI), matA);
    arc.scale.set(1, h / hw, 1); grp.add(arc);
    if (finish) { const bar = new THREE.Mesh(new THREE.PlaneGeometry(hw * 1.6, 2), new THREE.MeshBasicMaterial({ map: finishTex, side: THREE.DoubleSide })); bar.position.y = h - 1.2; grp.add(bar); }
    group.add(grp);
  };
  track.cps.forEach((c, k) => gate(c, false, k % 2 ? archMatB : archMatA));
  gate(track.finish, true, archMatA);
  gate(6, false, archMatB);

  // ---------- pillars under elevated road
  const pillarGeo = new THREE.BoxGeometry(2.2, 1, 2.2); pillarGeo.translate(0, -0.5, 0);
  const pillars = new THREE.InstancedMesh(pillarGeo, new THREE.MeshStandardMaterial({ color: 0x15121f, roughness: 0.6, metalness: 0.4 }), Math.ceil(N / 50) + 4);
  let pc = 0;
  const mtx = new THREE.Matrix4(), q0 = new THREE.Quaternion();
  for (let i = 0; i < N; i += 50) {
    if (flags[i].gap || flags[i].loop || up[i].y < 0.8) continue;
    const top = pos[i].y - TH;
    if (top - groundY < 2) continue;
    mtx.compose(new THREE.Vector3(pos[i].x, top, pos[i].z), q0, new THREE.Vector3(1, top - groundY, 1));
    pillars.setMatrixAt(pc++, mtx);
  }
  pillars.count = pc; group.add(pillars);

  // ---------- street lights along the track
  {
    const every = 70;
    const n = Math.ceil(N / every) * 2;
    const poleGeo = new THREE.BoxGeometry(0.25, 7, 0.25); poleGeo.translate(0, 3.5, 0);
    const headGeo = new THREE.BoxGeometry(2.4, 0.18, 0.5);
    const poles = new THREE.InstancedMesh(poleGeo, sideMat, n);
    const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b0).multiplyScalar(2.5), toneMapped: false }), n);
    let k = 0;
    for (let i = 10; i < N; i += every) {
      if (flags[i].gap || flags[i].loop || up[i].y < 0.85) continue;
      for (const s of [-1, 1]) {
        const p = pos[i].clone().addScaledVector(right[i], s * (width[i] / 2 + 0.9));
        const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up[i]);
        mtx.compose(p, qq, new THREE.Vector3(1, 1, 1)); poles.setMatrixAt(k, mtx);
        const hp = p.clone().addScaledVector(up[i], 7).addScaledVector(right[i], -s * 1.0);
        const yaw = Math.atan2(right[i].x, right[i].z);
        mtx.compose(hp, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1)); heads.setMatrixAt(k, mtx);
        k++;
      }
    }
    poles.count = heads.count = k; group.add(poles, heads);
  }

  // ---------- the city: towers placed around (never on) the track
  const coarse = []; for (let i = 0; i <= N; i += 8) coarse.push({ x: pos[i].x, z: pos[i].z, y: pos[i].y, w: width[i] });
  const CELL = 40, hash = new Map();
  for (const c of coarse) { const key = Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL); if (!hash.has(key)) hash.set(key, []); hash.get(key).push(c); }
  const clearance = (x, z, r) => { // distance from a footprint of radius r to the nearest road edge
    let best = Infinity;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), span = Math.ceil((r + 60) / CELL);
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) { const L = hash.get((cx + a) + ',' + (cz + b)); if (L) for (const c of L) best = Math.min(best, Math.hypot(c.x - x, c.z - z) - r - c.w / 2); }
    return best;
  };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of coarse) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const nTowers = lvl === 'low' ? 650 : lvl === 'medium' ? 1300 : 1900;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towers = new THREE.InstancedMesh(towerGeo, towerMaterial(neon, haze), nTowers);
  const tint = new Float32Array(nTowers * 3), seed = new Float32Array(nTowers);
  const palette = [NA, NB, new THREE.Color('#ffb36b'), new THREE.Color('#8fa8ff'), new THREE.Color('#ff5f7a')];
  const placed = [];
  let ti = 0, guard = 0;
  const pad = 700;
  while (ti < nTowers && guard++ < nTowers * 12) {
    // near the track first (lines the route like a canyon), then fill the city outwards
    const near = ti < nTowers * 0.45;
    let x, z;
    if (near) { const c = coarse[Math.floor(Math.random() * coarse.length)]; const a = Math.random() * Math.PI * 2, d = c.w / 2 + 14 + Math.random() * 90; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
    else { x = minX - pad + Math.random() * (maxX - minX + pad * 2); z = minZ - pad + Math.random() * (maxZ - minZ + pad * 2); }
    // snap to a street grid so it reads as city blocks
    x = Math.round(x / 6) * 6; z = Math.round(z / 6) * 6;
    const fw = 14 + Math.random() * (near ? 26 : 40), fd = 14 + Math.random() * (near ? 26 : 40);
    const r = Math.hypot(fw, fd) / 2;
    const cl = clearance(x, z, r);
    if (cl < 6) continue;
    if (placed.some(p => Math.abs(p.x - x) < (p.w + fw) / 2 + 3 && Math.abs(p.z - z) < (p.d + fd) / 2 + 3)) continue;
    const farFromCentre = Math.hypot(x - cx, z - cz);
    let h = 30 + Math.pow(Math.random(), 1.6) * (near ? 170 : 260);
    if (Math.random() < 0.05) h += 200 + Math.random() * 250; // megatowers
    if (cl < 40) h = Math.max(h, (coarse.reduce((m, c) => Math.max(m, c.y), 0) - groundY) * 0.4 + Math.random() * 60);
    h *= 1 - Math.min(0.4, farFromCentre / 6000);
    mtx.compose(new THREE.Vector3(x, groundY + h / 2, z), q0, new THREE.Vector3(fw, h, fd));
    towers.setMatrixAt(ti, mtx);
    const c = palette[Math.floor(Math.random() * palette.length)];
    tint.set([c.r, c.g, c.b], ti * 3); seed[ti] = Math.random();
    placed.push({ x, z, w: fw, d: fd, h, cl });
    ti++;
  }
  towers.count = ti;
  towerGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  towerGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  towers.frustumCulled = false;
  group.add(towers);

  // ---------- neon signs on the faces that look at the track
  {
    const atlas = getSignAtlas();
    const verts = [], uvs = [], idx = []; let vi = 0;
    const nSigns = lvl === 'low' ? 70 : 180;
    const cands = placed.filter(p => p.cl < 130).sort(() => Math.random() - 0.5);
    for (let s = 0; s < Math.min(nSigns, cands.length * 2); s++) {
      const b = cands[s % cands.length];
      // nearest track sample decides which face
      let best = null, bd = Infinity; for (const c of coarse) { const d = (c.x - b.x) ** 2 + (c.z - b.z) ** 2; if (d < bd) { bd = d; best = c; } }
      const dx = best.x - b.x, dz = best.z - b.z;
      let nrm, ctr, faceW;
      if (Math.abs(dx) / b.w > Math.abs(dz) / b.d) { nrm = new THREE.Vector3(Math.sign(dx), 0, 0); ctr = new THREE.Vector3(b.x + Math.sign(dx) * (b.w / 2 + 0.3), 0, b.z); faceW = b.d; }
      else { nrm = new THREE.Vector3(0, 0, Math.sign(dz)); ctr = new THREE.Vector3(b.x, 0, b.z + Math.sign(dz) * (b.d / 2 + 0.3)); faceW = b.w; }
      const vertical = Math.random() < 0.35;
      const sw = vertical ? 5 + Math.random() * 3 : Math.min(faceW * 0.8, 10 + Math.random() * 14), sh = vertical ? sw * 3.2 : sw * 0.5;
      const along = new THREE.Vector3(-nrm.z, 0, nrm.x);
      const y = groundY + Math.max(sh, Math.min(b.h - sh / 2 - 2, best.y - groundY + (Math.random() - 0.3) * 40));
      ctr.y = y; ctr.addScaledVector(along, (Math.random() - 0.5) * Math.max(0, faceW - sw) * 0.8);
      const cell = Math.floor(Math.random() * 32), u0 = (cell % 8) / 8, v0 = 1 - (Math.floor(cell / 8) + 1) / 4;
      const corners = vertical
        ? [[-1, -1, u0, v0 + 0.25], [1, -1, u0, v0], [1, 1, u0 + 0.125, v0], [-1, 1, u0 + 0.125, v0 + 0.25]] // rotated 90° so text runs down
        : [[-1, -1, u0, v0], [1, -1, u0 + 0.125, v0], [1, 1, u0 + 0.125, v0 + 0.25], [-1, 1, u0, v0 + 0.25]];
      for (const [a, c, u, v] of corners) { const p = ctr.clone().addScaledVector(along, a * sw / 2).add(new THREE.Vector3(0, c * sh / 2, 0)); verts.push(p.x, p.y, p.z); uvs.push(u, v); }
      idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
    const sm = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
    sm.color.setScalar(2.0);
    const signs = new THREE.Mesh(g, sm); signs.frustumCulled = false; group.add(signs);
    updaters.push((dt, t) => { sm.color.setScalar(1.85 + Math.sin(t * 37) * Math.sin(t * 11) * 0.12); });
  }

  // ---------- holographic billboards on the tallest towers near the track
  {
    const tall = placed.filter(p => p.cl > 30 && p.cl < 220 && p.h > 90).sort((a, b) => b.h - a.h).slice(0, lvl === 'low' ? 5 : 12);
    tall.forEach((b, k) => {
      const tex = billboardTex(neon, k);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, side: THREE.DoubleSide, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });
      mat.color.setScalar(0.75);
      const w = Math.min(46, Math.max(b.w, b.d) * 1.2), h = w / 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      let best = null, bd = Infinity; for (const c of coarse) { const d = (c.x - b.x) ** 2 + (c.z - b.z) ** 2; if (d < bd) { bd = d; best = c; } }
      m.position.set(b.x, groundY + b.h * (0.65 + Math.random() * 0.25), b.z);
      m.lookAt(best.x, m.position.y, best.z);
      m.position.addScaledVector(new THREE.Vector3(best.x - b.x, 0, best.z - b.z).normalize(), Math.max(b.w, b.d) / 2 + 4);
      group.add(m);
      const ph = Math.random() * 10;
      updaters.push((dt, t) => { mat.opacity = 0.45 + Math.sin(t * 3 + ph) * 0.04 + (Math.sin(t * 23 + ph * 3) > 0.97 ? -0.3 : 0); });
    });
  }

  // ---------- flying traffic
  if (lvl !== 'low') {
    const n = 140;
    const carGeo = new THREE.BoxGeometry(2.2, 0.8, 5);
    const lightsGeo = new THREE.BoxGeometry(2.0, 0.3, 0.2); lightsGeo.translate(0, 0, -2.6);
    const fc = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ color: 0x1a1726, roughness: 0.3, metalness: 0.8 }), n);
    const fl = new THREE.InstancedMesh(lightsGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.15, 0.2).multiplyScalar(3), toneMapped: false }), n);
    const lanes = [];
    for (let i = 0; i < n; i++) {
      const lane = Math.floor(i / 14), a = lane * 0.7 + 0.3;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      lanes.push({ dir, o: new THREE.Vector3(cx + (Math.random() - 0.5) * 300, groundY + 90 + lane * 22 + Math.random() * 6, cz + (Math.random() - 0.5) * 300), off: Math.random() * 2400, sp: (40 + Math.random() * 40) * (i % 2 ? 1 : -1) });
    }
    group.add(fc, fl);
    const qv = new THREE.Quaternion(), sc1 = new THREE.Vector3(1, 1, 1), tp = new THREE.Vector3();
    updaters.push((dt, t) => {
      for (let i = 0; i < n; i++) {
        const L = lanes[i];
        const s = ((L.off + t * L.sp) % 2400 + 2400) % 2400 - 1200;
        tp.copy(L.o).addScaledVector(L.dir, s);
        qv.setFromUnitVectors(new THREE.Vector3(0, 0, 1), L.dir.clone().multiplyScalar(Math.sign(L.sp)));
        mtx.compose(tp, qv, sc1); fc.setMatrixAt(i, mtx); fl.setMatrixAt(i, mtx);
      }
      fc.instanceMatrix.needsUpdate = fl.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- rain around the camera
  let rain = null;
  if (lvl !== 'low') {
    const n = lvl === 'high' ? 4000 : 2200, box = 70;
    const rp = new Float32Array(n * 6), drops = [];
    for (let i = 0; i < n; i++) drops.push([(Math.random() - 0.5) * box, Math.random() * box, (Math.random() - 0.5) * box]);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.35, fog: true }));
    rain.frustumCulled = false; group.add(rain);
    rain.userData = { drops, box, n, rp };
  }

  function update(dt, t, camera, carVel) {
    for (const f of updaters) f(dt, t);
    group.children.forEach(() => {});
    if (rain && camera) {
      const { drops, box, n, rp } = rain.userData;
      const vx = carVel ? -carVel.x * 0.03 : 0, vz = carVel ? -carVel.z * 0.03 : 0;
      for (let i = 0; i < n; i++) {
        const d = drops[i];
        d[1] -= 55 * dt; if (d[1] < 0) { d[1] += box; d[0] = (Math.random() - 0.5) * box; d[2] = (Math.random() - 0.5) * box; }
        const x = camera.position.x + d[0], y = camera.position.y - box / 2 + d[1], z = camera.position.z + d[2];
        rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z;
        rp[i * 6 + 3] = x + vx; rp[i * 6 + 4] = y + 1.6; rp[i * 6 + 5] = z + vz;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
  }

  return {
    group, sun, groundY, update,
    dispose() {
      scene.remove(group);
      group.userData.env?.dispose();
      group.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && m.map !== signAtlas) m.map.dispose(); m.dispose(); }); });
    },
  };
}
