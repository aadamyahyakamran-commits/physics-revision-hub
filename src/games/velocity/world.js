import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeGeometries as mergeGeo } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const TEX = new URL('../tex/', location.href).href;
const tl = new THREE.TextureLoader();
const hdrCache = {};
function envFor(file, renderer, scene, intensity) {
  const apply = t => { if (!t.userData.pm) { const pm = new THREE.PMREMGenerator(renderer); t.userData.pm = pm.fromEquirectangular(t).texture; pm.dispose(); } scene.environment = t.userData.pm; scene.environmentIntensity = intensity; };
  if (hdrCache[file]) return apply(hdrCache[file]);
  new HDRLoader().load(TEX + file, t => { t.mapping = THREE.EquirectangularReflectionMapping; hdrCache[file] = t; apply(t); });
}
function asphaltRoad(night, mat) {
  // tile the Poly Haven asphalt into a canvas, then paint the lane markings over it
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d');
    for (let x = 0; x < 8; x++) for (let y = 0; y < 5; y++) g.drawImage(img, x * 128, y * 128, 128, 128);
    if (night) { g.fillStyle = 'rgba(20,10,60,0.55)'; g.fillRect(0, 0, 1024, 640); }
    g.fillStyle = night ? '#ff3df2' : '#f2f2f2'; g.fillRect(30, 0, 14, 640); g.fillRect(1024 - 44, 0, 14, 640);
    g.fillStyle = night ? '#47e6ff' : '#f4d03f'; g.fillRect(505, 0, 14, 280);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    mat.map = t; mat.needsUpdate = true;
  };
  img.src = TEX + 'asphalt_01_diff.jpg';
  const n = tl.load(TEX + 'asphalt_01_nor.jpg'); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(8, 5);
  const r = tl.load(TEX + 'asphalt_01_rough.jpg'); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.repeat.set(8, 5);
  mat.normalMap = n; mat.roughnessMap = r; mat.normalScale = new THREE.Vector2(0.8, 0.8);
}

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function roadTexture(night) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = night ? '#24283d' : '#4a505e'; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - .5) * 22; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
    g.putImageData(img, 0, 0);
    g.fillStyle = night ? '#ff3df2' : '#ffffff';
    g.fillRect(10, 0, 6, h); g.fillRect(w - 16, 0, 6, h);
    g.fillStyle = night ? '#47e6ff' : '#f4d03f';
    g.fillRect(w / 2 - 4, 0, 8, h * 0.45);
  });
}
function boostTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ff7a00'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe14d';
    for (let k = 0; k < 2; k++) {
      const y = k * h / 2;
      g.beginPath(); g.moveTo(20, y + 110); g.lineTo(w / 2, y + 20); g.lineTo(w - 20, y + 110); g.lineTo(w - 70, y + 110); g.lineTo(w / 2, y + 62); g.lineTo(70, y + 110); g.closePath(); g.fill();
    }
  });
}
function groundTexture(color, night) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    if (night) {
      g.strokeStyle = '#3d2a7a'; g.lineWidth = 3;
      for (let i = 0; i <= w; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
      return;
    }
    for (let i = 0; i < 2600; i++) {
      const s = Math.random() * 18 + 4;
      g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, s, 0, Math.PI * 2); g.fill();
    }
  });
}

export function buildWorld(track, scene, quality, renderer) {
  const def = track.def;
  const night = !!def.night;
  const group = new THREE.Group();
  scene.add(group);

  // ---------- sky + fog
  const skyGeo = new THREE.SphereGeometry(3000, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(def.sky[0]) }, bot: { value: new THREE.Color(def.sky[1]) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.08,0.,1.); gl_FragColor = vec4(mix(bot, top, pow(h,0.7)),1.); }',
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);
  scene.fog = new THREE.Fog(new THREE.Color(def.sky[1]), 250, 1400);
  scene.background = new THREE.Color(def.sky[1]);

  // ---------- lights
  if (renderer) envFor(night ? 'sky_night.hdr' : 'sky_day.hdr', renderer, scene, night ? 0.8 : 0.7);
  const hemi = new THREE.HemisphereLight(night ? 0x8a7dff : 0xdcefff, night ? 0x221133 : 0x6b8a4a, night ? 1.1 : 1.6);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xb9a8ff : 0xfff1dd, night ? 1.2 : 2.6);
  sun.position.set(120, 200, 60);
  if (quality.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 10; sc.far = 400;
    sun.shadow.bias = -0.0008;
  }
  group.add(sun, sun.target);

  // ---------- ground
  const groundY = track.minY - 8;
  let groundMat;
  if (night) { const gtex = groundTexture(def.ground, night); gtex.repeat.set(60, 60); groundMat = new THREE.MeshLambertMaterial({ map: gtex }); }
  else {
    const lt = (f, srgb) => { const t = tl.load(TEX + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1400, 1400); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    groundMat = new THREE.MeshStandardMaterial({ map: lt('leafy_grass_diff.jpg', true), roughness: 1, color: new THREE.Color(def.ground).lerp(new THREE.Color(0xffffff), 0.35) });
    if (quality.level !== 'low') groundMat.normalMap = lt('leafy_grass_nor.jpg');
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = groundY; ground.receiveShadow = quality.shadows;
  group.add(ground);

  // ---------- road
  const { pos, right, up, width, flags, dist, N } = track;
  const road = [], roadUV = [], roadIdx = [];
  const side = [], sideIdx = [];
  const curb = [], curbCol = [], curbIdx = [];
  const rail = [], railIdx = [];
  const TH = 1.4;
  const v = new THREE.Vector3();
  const push = (arr, p) => arr.push(p.x, p.y, p.z);
  for (let i = 0; i <= N; i++) {
    const hw = width[i] / 2, p = pos[i], R = right[i], U = up[i];
    const L = p.clone().addScaledVector(R, -hw), Rt = p.clone().addScaledVector(R, hw);
    push(road, L); push(road, Rt);
    roadUV.push(0, dist[i] / 10, 1, dist[i] / 10);
    // under-skirt
    push(side, L); push(side, L.clone().addScaledVector(U, -TH)); push(side, Rt); push(side, Rt.clone().addScaledVector(U, -TH));
    // curbs
    const stripe = Math.floor(dist[i] / 3) % 2 ? [1, 1, 1] : (night ? [1, .24, .95] : [.9, .15, .2]);
    for (const s of [-1, 1]) {
      const a = p.clone().addScaledVector(R, s * hw), b = p.clone().addScaledVector(R, s * (hw + 1.1)).addScaledVector(U, 0.12);
      push(curb, a.addScaledVector(U, 0.04)); push(curb, b);
      curbCol.push(...stripe, ...stripe);
    }
    // rails
    const wall = flags[i].wall;
    for (const s of [-1, 1]) {
      const base = p.clone().addScaledVector(R, s * (hw + 1.1));
      push(rail, base); push(rail, base.clone().addScaledVector(U, wall ? 1.1 : 0.0));
    }
    if (i < N && !flags[i].gap && !flags[i + 1].gap) {
      const a = i * 2;
      roadIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      const sb = i * 4;
      sideIdx.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5, sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6, sb + 1, sb + 5, sb + 3, sb + 3, sb + 5, sb + 7);
      const cb = i * 4;
      curbIdx.push(cb, cb + 4, cb + 1, cb + 1, cb + 4, cb + 5, cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6);
      if (wall && flags[i + 1].wall) {
        const rb = i * 4;
        railIdx.push(rb, rb + 4, rb + 1, rb + 1, rb + 4, rb + 5, rb + 2, rb + 3, rb + 6, rb + 3, rb + 7, rb + 6);
      }
    }
  }
  const mk = (arr, idx, extra = {}) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    for (const [k, val] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(val[0], val[1]));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const roadTex = roadTexture(night);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide });
  asphaltRoad(night, roadMat);
  const roadMesh = new THREE.Mesh(mk(road, roadIdx, { uv: [roadUV, 2] }), roadMat);
  roadMesh.receiveShadow = quality.shadows;
  const sideMesh = new THREE.Mesh(mk(side, sideIdx), new THREE.MeshStandardMaterial({ color: night ? 0x2b1d55 : 0xdfe6ee, roughness: 0.7, side: THREE.DoubleSide }));
  const curbMesh = new THREE.Mesh(mk(curb, curbIdx, { color: [curbCol, 3] }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
  const railMesh = new THREE.Mesh(mk(rail, railIdx), new THREE.MeshStandardMaterial({ color: night ? 0x47e6ff : 0x8fd6ff, emissive: night ? 0x1aa6c4 : 0x1d4a66, emissiveIntensity: night ? 1.2 : 0.4, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  group.add(roadMesh, sideMesh, curbMesh, railMesh);

  // ---------- boost pads
  const bTex = boostTexture();
  const boostMat = new THREE.MeshBasicMaterial({ map: bTex, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
  const bPos = [], bUV = [], bIdx = [];
  let bc = 0;
  for (let i = 0; i < N; i++) {
    if (!flags[i].boost || !flags[i + 1].boost) continue;
    for (const k of [i, i + 1]) {
      const hw = width[k] * 0.32, p = pos[k].clone().addScaledVector(up[k], 0.06);
      push(bPos, p.clone().addScaledVector(right[k], -hw)); push(bPos, p.clone().addScaledVector(right[k], hw));
      bUV.push(0, dist[k] / 6, 1, dist[k] / 6);
    }
    bIdx.push(bc, bc + 2, bc + 1, bc + 1, bc + 2, bc + 3); bc += 4;
  }
  if (bIdx.length) { const bm = new THREE.Mesh(mk(bPos, bIdx, { uv: [bUV, 2] }), boostMat); group.add(bm); bTex.repeat.set(1, 1); }

  // ---------- gates
  const gateMat = new THREE.MeshStandardMaterial({ color: night ? 0xff3df2 : 0x36dcff, emissive: night ? 0xff3df2 : 0x36dcff, emissiveIntensity: 0.7 });
  const finishTex = canvasTex(256, 64, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } }, false);
  const gate = (i, finish) => {
    const p = pos[i], R = right[i], U = up[i], T = track.tan[i];
    const hw = width[i] / 2 + 1.6, h = 7.5;
    const m = new THREE.Matrix4().makeBasis(R, U, T.clone().negate());
    const grp = new THREE.Group();
    grp.quaternion.setFromRotationMatrix(m); grp.position.copy(p);
    const postGeo = new THREE.BoxGeometry(0.8, h, 0.8);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(postGeo, gateMat); post.position.set(s * hw, h / 2, 0); grp.add(post); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.8, finish ? 2 : 0.8, 0.8), finish ? new THREE.MeshBasicMaterial({ map: finishTex }) : gateMat);
    bar.position.y = h; grp.add(bar);
    group.add(grp);
  };
  for (const c of track.cps) gate(c, false);
  gate(track.finish, true);
  gate(6, false);

  // ---------- pillars under elevated road
  const pillarGeo = new THREE.CylinderGeometry(0.9, 1.2, 1, 8);
  pillarGeo.translate(0, -0.5, 0);
  const pillars = new THREE.InstancedMesh(pillarGeo, new THREE.MeshStandardMaterial({ color: night ? 0x3b2a72 : 0xc9d3de, roughness: 0.8 }), Math.ceil(N / 40) * 2 + 4);
  let pc = 0;
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < N; i += 40) {
    if (flags[i].gap || flags[i].loop || up[i].y < 0.8) continue;
    const top = pos[i].y - TH;
    if (top - groundY < 2) continue;
    for (const s of [-0.3, 0.3]) {
      const p = pos[i].clone().addScaledVector(right[i], s * width[i]);
      mtx.compose(new THREE.Vector3(p.x, top, p.z), new THREE.Quaternion(), new THREE.Vector3(1, top - groundY, 1));
      pillars.setMatrixAt(pc++, mtx);
    }
  }
  pillars.count = pc;
  group.add(pillars);

  // ---------- scenery (instanced)
  const coarse = pos.filter((_, i) => i % 20 === 0);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of coarse) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 260;
  const farEnough = (x, z, d) => coarse.every(p => (p.x - x) ** 2 + (p.z - z) ** 2 > d * d);
  const nTrees = quality.level === 'low' ? 140 : 380;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.6, 3, 6), new THREE.MeshLambertMaterial({ color: night ? 0x2a1d4a : 0x7a5235 }), nTrees);
  let crownGeo;
  if (night) crownGeo = new THREE.OctahedronGeometry(2.4, 0);
  else {
    const tiers = [new THREE.ConeGeometry(3.2, 4.2, 9).translate(0, -1.6, 0), new THREE.ConeGeometry(2.5, 3.6, 9).translate(0, 0.4, 0), new THREE.ConeGeometry(1.6, 3, 9).translate(0, 2.3, 0)];
    crownGeo = mergeGeo(tiers);
  }
  const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: night ? 0x47e6ff : 0x2f6e3a, emissive: night ? 0x1b5a7a : 0x000000, roughness: 0.9, flatShading: true }), nTrees);
  const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.2, 0), new THREE.MeshLambertMaterial({ color: night ? 0x50407a : 0xb7a48a }), 80);
  let ti = 0, ri = 0, guard = 0;
  const q = new THREE.Quaternion();
  while ((ti < nTrees || ri < 80) && guard++ < 6000) {
    const x = minX - pad + Math.random() * (maxX - minX + pad * 2), z = minZ - pad + Math.random() * (maxZ - minZ + pad * 2);
    if (!farEnough(x, z, 22)) continue;
    const s = 0.7 + Math.random() * 1.1;
    if (ti < nTrees && Math.random() < 0.8) {
      mtx.compose(new THREE.Vector3(x, groundY + 1.5 * s, z), q, new THREE.Vector3(s, s, s)); trunk.setMatrixAt(ti, mtx);
      mtx.compose(new THREE.Vector3(x, groundY + (night ? 6 : 6.2) * s, z), q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), new THREE.Vector3(s, s, s)); crown.setMatrixAt(ti, mtx);
      q.identity(); ti++;
    } else if (ri < 80) {
      mtx.compose(new THREE.Vector3(x, groundY + 0.8 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random(), Math.random() * 6, Math.random())), new THREE.Vector3(s * 1.4, s, s * 1.2)); rock.setMatrixAt(ri++, mtx);
    }
  }
  trunk.count = crown.count = ti; rock.count = ri;
  group.add(trunk, crown, rock);

  // distant mountains
  const mtnGeo = new THREE.ConeGeometry(1, 1, 14, 6);
  { const pos = mtnGeo.attributes.position, col = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const k = 0.5 - y; // 0 at top .. 1 at base
      const n = Math.sin(x * 9.1 + z * 4.3) * 0.08 + Math.sin(z * 13.7 - x * 6.1) * 0.06;
      if (y < 0.49) { pos.setX(i, x * (1 + n * 2)); pos.setZ(i, z * (1 + n * 2)); pos.setY(i, y + n * 0.25 * (1 - k)); }
      const snow = !night && y > 0.18 + n;
      const c = snow ? [0.95, 0.96, 1] : night ? [0.2, 0.14, 0.42] : [0.42 + n, 0.47 + n, 0.55 + n];
      col.push(...c);
    }
    mtnGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mtnGeo.computeVertexNormals(); }
  const mtn = new THREE.InstancedMesh(mtnGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, color: night ? 0xffffff : new THREE.Color(0xffffff).lerp(new THREE.Color(def.sky[1]), 0.25) }), 40);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2 + Math.random() * 0.1, r = 1300 + Math.random() * 300;
    const h = 120 + Math.random() * 220, w = 160 + Math.random() * 160;
    mtx.compose(new THREE.Vector3(cx + Math.cos(a) * r, groundY + h / 2, cz + Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
    mtn.setMatrixAt(i, mtx);
  }
  group.add(mtn);

  if (night) {
    const stars = new THREE.BufferGeometry();
    const sp = []; for (let i = 0; i < 1500; i++) { const v3 = new THREE.Vector3().randomDirection(); if (v3.y < 0.05) v3.y = -v3.y + 0.05; v3.multiplyScalar(2800); sp.push(v3.x, v3.y, v3.z); }
    stars.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    group.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, fog: false })));
  }

  return { group, sun, groundY, dispose() { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose(); m.dispose(); }); }); } };
}
