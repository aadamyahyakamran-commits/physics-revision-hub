// SKYFRONT world: a 36 km archipelago. Deterministic heightfield (same for every player),
// physically-based sky with a real sun, reflective ocean, volumetric-looking cumulus, forests,
// and two teams' ground bases with AA guns.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { WORLD } from './data.js';
const TEX = new URL('../tex/', location.href).href;

// ---------------------------------------------------------------- deterministic noise
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash2 = (x, z) => { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, oct = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
function ridged(x, z, oct = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(vnoise(x * f + 17.1 * i, z * f - 9.3 * i)); s += a * n * n; f *= 2.1; a *= 0.5; } return s; }

// islands: [x, z, radius, peak]. Blue owns the west, Red the east, the big contested island sits between.
export const ISLANDS = [
  [-11500, 1500, 5200, 900], [-9000, -7000, 3000, 500], [-13500, 9500, 2600, 380],
  [11500, -1500, 5200, 900], [9000, 7000, 3000, 500], [13500, -9500, 2600, 380],
  [0, 0, 6200, 2300], [-2500, 10500, 2400, 700], [2500, -10500, 2400, 700], [6000, 13500, 1400, 250], [-6000, -13500, 1400, 250],
];
export const BASES = [
  { id: 0, team: 'a', x: -12200, z: 2600, name: 'Blue Harbour' }, { id: 1, team: 'a', x: -9300, z: -6300, name: 'Blue Radar' }, { id: 2, team: 'a', x: -10600, z: -1200, name: 'Blue Airfield' },
  { id: 3, team: 'b', x: 12200, z: -2600, name: 'Red Harbour' }, { id: 4, team: 'b', x: 9300, z: 6300, name: 'Red Radar' }, { id: 5, team: 'b', x: 10600, z: 1200, name: 'Red Airfield' },
];
const BASE_H = 40;

function rawHeight(x, z) {
  let m = 0, peak = 0;
  for (const [ix, iz, r, pk] of ISLANDS) {
    const d = Math.hypot(x - ix, z - iz) / r;
    const w = Math.exp(-d * d * 2.2);
    if (w > m) { m = w; peak = pk; }
  }
  const warp = fbm(x * 0.00021 + 3.1, z * 0.00021 - 7.7, 3) * 0.35;
  const coast = m + warp * 0.35 - 0.18;
  if (coast <= 0) return Math.max(-80, coast * 320);   // continuous shelf: no 60 m cliff at the waterline, so coasts are smooth
  const land = Math.min(1, coast * 2.2);
  const hills = fbm(x * 0.0007, z * 0.0007, 5) * 0.5 + 0.5;
  const rid = ridged(x * 0.00042 + 5.5, z * 0.00042 + 1.2, 5);
  let h = land * (25 + hills * 160 + Math.pow(rid, 1.6) * peak * Math.min(1, coast * 1.4)) * Math.min(1, coast * 6);
  // flatten the bases
  for (const b of BASES) { const d = Math.hypot(x - b.x, z - b.z); if (d < 900) { const k = THREE.MathUtils.smoothstep(d, 450, 900); h = BASE_H * (1 - k) + h * k; } }
  return h;
}

// ---------------------------------------------------------------- build
export function buildWorld(scene, renderer, Q) {
  const lvl = Q.level;
  const group = new THREE.Group(); scene.add(group);
  const S = WORLD.size, half = S / 2;
  const SEG = lvl === 'low' ? 224 : lvl === 'medium' ? 320 : 400;
  const step = S / SEG;
  const heights = new Float32Array((SEG + 1) * (SEG + 1));
  for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) heights[j * (SEG + 1) + i] = rawHeight(-half + i * step, -half + j * step);
  // bilinear sample of the exact grid the mesh uses, so collisions match what you see
  function height(x, z) {
    const fx = (x + half) / step, fz = (z + half) / step;
    if (fx < 0 || fz < 0 || fx >= SEG || fz >= SEG) return -60;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const k = j * (SEG + 1) + i;
    const a = heights[k], b = heights[k + 1], c = heights[k + SEG + 1], d = heights[k + SEG + 2];
    // match the triangle split PlaneGeometry uses
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  // ---------- sky + sun
  const sky = new Sky(); sky.scale.setScalar(450000);
  const su = sky.material.uniforms;
  su.turbidity.value = 1.7; su.rayleigh.value = 1.35; su.mieCoefficient.value = 0.0014; su.mieDirectionalG.value = 0.86;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 32), THREE.MathUtils.degToRad(205));
  su.sunPosition.value.copy(sunDir);
  group.add(sky);
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const sky2 = sky.clone(); envScene.add(sky2);
  const env = pm.fromScene(envScene, 0, 1, 500000).texture; pm.dispose();
  scene.environment = env; scene.environmentIntensity = 0.32;
  const fogCol = new THREE.Color(0x8fb2d6);
  scene.fog = new THREE.FogExp2(fogCol, 0.00003);

  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.position.copy(sunDir).multiplyScalar(1000);
  group.add(sun, sun.target);
  if (Q.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const c = sun.shadow.camera; c.left = c.bottom = -60; c.right = c.top = 60; c.near = 1; c.far = 2400; sun.shadow.bias = -0.0005;
  }
  group.add(new THREE.HemisphereLight(0xbfd8ff, 0x3a4a2a, 0.75));

  // ---------- terrain
  const tg = new THREE.PlaneGeometry(S, S, SEG, SEG); tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position;
  const col = new Float32Array(tp.count * 3);
  const C = { sand: [0.78, 0.71, 0.53], grass: [0.29, 0.42, 0.19], forest: [0.13, 0.25, 0.11], dry: [0.47, 0.46, 0.27], rock: [0.42, 0.39, 0.36], rock2: [0.3, 0.29, 0.28], snow: [0.93, 0.95, 0.98], seabed: [0.55, 0.52, 0.4] };
  for (let k = 0; k < tp.count; k++) {
    const i = k % (SEG + 1), j = Math.floor(k / (SEG + 1));
    const h = heights[k]; tp.setY(k, h);
    const hx = heights[j * (SEG + 1) + Math.min(SEG, i + 1)] - heights[j * (SEG + 1) + Math.max(0, i - 1)];
    const hz = heights[Math.min(SEG, j + 1) * (SEG + 1) + i] - heights[Math.max(0, j - 1) * (SEG + 1) + i];
    const slope = Math.hypot(hx, hz) / (2 * step);
    const x = tp.getX(k), z = tp.getZ(k);
    const n = fbm(x * 0.0012, z * 0.0012, 3), n2 = fbm(x * 0.004 + 9, z * 0.004 - 3, 2);
    let c;
    const mix = (a, b, t) => a.map((v, q) => v + (b[q] - v) * Math.max(0, Math.min(1, t)));
    if (h < 0) c = mix(C.seabed, C.sand, (h + 40) / 40);
    else {
      c = mix(C.grass, C.dry, n * 0.8 + 0.25);
      c = mix(c, C.forest, (n2 + 0.1) * 2.2 * (h < 650 ? 1 : 0.2));
      c = mix(c, mix(C.rock, C.rock2, n2 + 0.5), (slope - 0.38) * 5 + (h - 900) / 500);
      c = mix(c, C.snow, (h - 1500 - n * 250) / 160 - Math.max(0, slope - 0.9) * 4);
    }
    col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.computeVertexNormals();
  const tl = new THREE.TextureLoader();
  const nrm = tl.load(TEX + 'leafy_grass_nor.jpg'); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.repeat.set(S / 24, S / 24);
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.4, normalMap: lvl === 'low' ? null : nrm, normalScale: new THREE.Vector2(0.6, 0.6) });
  // per-pixel variation so the ground doesn't look like a blurry vertex painting when you're low
  terrainMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float d1 = vn(vWP.xz * 0.05) * 0.5 + vn(vWP.xz * 0.21) * 0.3 + vn(vWP.xz * 0.9) * 0.2;
      diffuseColor.rgb *= 0.78 + d1 * 0.42;
      // fields: faint patchwork on low, flat grass only
      float fld = step(0.5, vn(floor(vWP.xz / 160.0) * 1.7));
      float beach = 1.0 - smoothstep(3.0 + d1 * 3.0, 7.0 + d1 * 5.0, vWP.y);
      diffuseColor.rgb *= mix(1.0, mix(0.9, 1.1, fld), smoothstep(14.0, 30.0, vWP.y) * (1.0 - smoothstep(250.0, 400.0, vWP.y)));
      // beaches decided per pixel so coastlines are smooth instead of following the 100 m grid
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.73, 0.55) * (0.85 + d1 * 0.3), beach);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.42, 0.45), smoothstep(1.0, -2.0, vWP.y) * 0.8);`);
  };
  const terrain = new THREE.Mesh(tg, terrainMat);
  terrain.receiveShadow = false;
  group.add(terrain);

  // ---------- ocean (reflects the sky through the environment map, animated normals)
  const waterNormal = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    const hgt = (x, y) => { let s = 0; for (let o = 0; o < 4; o++) { const f = 4 << o; s += Math.sin((x * f + Math.sin(y * f * 0.013 + o) * 30) * Math.PI * 2 / 256 + o * 1.7) * Math.cos((y * f * 0.9 + o * 31) * Math.PI * 2 / 256) / (o + 1); } return s; };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
      const n = new THREE.Vector3(-dx * 0.6, -dy * 0.6, 1).normalize();
      const k = (y * 256 + x) * 4; img.data[k] = (n.x * 0.5 + 0.5) * 255; img.data[k + 1] = (n.y * 0.5 + 0.5) * 255; img.data[k + 2] = (n.z * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1600, 1600); return t;
  })();
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(240000, 240000), new THREE.MeshPhysicalMaterial({ color: 0x07324a, roughness: 0.12, metalness: 0.0, normalMap: waterNormal, normalScale: new THREE.Vector2(0.3, 0.3), clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.8 }));
  ocean.rotation.x = -Math.PI / 2; ocean.position.y = 0;
  group.add(ocean);

  // ---------- clouds: soft billboard puffs grouped into cumulus clusters
  const cloudTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    for (let i = 0; i < 18; i++) { const x = 30 + Math.random() * 68, y = 34 + Math.random() * 60, r = 18 + Math.random() * 28; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    return new THREE.CanvasTexture(c);
  })();
  const rnd = mulberry(1337);
  const nClusters = lvl === 'low' ? 35 : lvl === 'medium' ? 70 : 100;
  const puffs = [];
  for (let c = 0; c < nClusters; c++) {
    const cx = (rnd() - 0.5) * S * 1.4, cz = (rnd() - 0.5) * S * 1.4, cy = 3400 + rnd() * 1200, sz = 140 + rnd() * 220;
    const n = 6 + Math.floor(rnd() * 9);
    for (let p = 0; p < n; p++) puffs.push([cx + (rnd() - 0.5) * sz * 3.2, cy + rnd() * sz * 0.7 * (1 - Math.abs(p / n - 0.5)), cz + (rnd() - 0.5) * sz * 2.2, sz * (0.5 + rnd() * 0.6), rnd()]);
  }
  const cg = new THREE.InstancedBufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  cg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  cg.setIndex([0, 1, 2, 0, 2, 3]);
  cg.instanceCount = puffs.length;
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: cloudTex }, sunDir: { value: sunDir }, sunCol: { value: new THREE.Color(1.0, 0.96, 0.9) }, shade: { value: new THREE.Color(0.55, 0.62, 0.74) } }]),
    vertexShader: '', fragmentShader: '',
  });
  cloudMat.vertexShader = `
    attribute vec4 aPuffA; attribute float aPuffB;
    varying vec2 vUv; varying float vH; varying float vSeed; varying float vNear;
    #include <common>
    #include <fog_pars_vertex>
    #include <logdepthbuf_pars_vertex>
    void main(){
      vec3 c = aPuffA.xyz; float s = aPuffA.w;
      vec4 mv = viewMatrix * vec4(c, 1.0);
      float rot = aPuffB * 6.283;
      vec2 p = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * position.xy;
      mv.xy += p * s;
      vUv = uv; vH = position.y; vSeed = aPuffB; vNear = smoothstep(s * 0.3, s * 1.6, -mv.z);
      vec4 mvPosition = mv;
      gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      #include <fog_vertex>
    }`;
  cloudMat.fragmentShader = `
    uniform sampler2D map; uniform vec3 sunCol; uniform vec3 shade;
    varying vec2 vUv; varying float vH; varying float vSeed; varying float vNear;
    #include <common>
    #include <fog_pars_fragment>
    #include <logdepthbuf_pars_fragment>
    void main(){
      #include <logdepthbuf_fragment>
      float a = texture2D(map, vUv).a;
      if (a < 0.01) discard;
      vec3 col = mix(shade, sunCol, smoothstep(-0.6, 0.8, vH));
      gl_FragColor = vec4(col, a * 0.85 * vNear);
      #include <fog_fragment>
    }`;
  const pa = new Float32Array(puffs.length * 4), pb = new Float32Array(puffs.length);
  puffs.forEach((p, i) => { pa.set([p[0], p[1], p[2], p[3]], i * 4); pb[i] = p[4]; });
  cg.setAttribute('aPuffA', new THREE.InstancedBufferAttribute(pa, 4));
  cg.setAttribute('aPuffB', new THREE.InstancedBufferAttribute(pb, 1));
  const clouds = new THREE.Mesh(cg, cloudMat); clouds.frustumCulled = false; clouds.renderOrder = 5;
  group.add(clouds);

  // ---------- forests (instanced conifers on low grassy slopes)
  {
    const nT = lvl === 'low' ? 2500 : lvl === 'medium' ? 7000 : 12000;
    const geo = new THREE.ConeGeometry(4, 14, 6); geo.translate(0, 7, 0);
    const trees = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x23401f, roughness: 1, flatShading: true }), nT);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), r2 = mulberry(99);
    let k = 0, guard = 0;
    while (k < nT && guard++ < nT * 20) {
      const x = (r2() - 0.5) * S, z = (r2() - 0.5) * S;
      const h = height(x, z);
      if (h < 25 || h > 700) continue;
      if (fbm(x * 0.004 + 9, z * 0.004 - 3, 2) < 0.05) continue;     // same mask as the dark-green forest colour
      if (BASES.some(b => Math.hypot(x - b.x, z - b.z) < 700)) continue;
      const sc = 0.7 + r2() * 0.9;
      m.compose(new THREE.Vector3(x, h - 1, z), q, new THREE.Vector3(sc, sc * (0.8 + r2() * 0.5), sc));
      trees.setMatrixAt(k++, m);
    }
    trees.count = k; group.add(trees);
  }

  // ---------- bases
  const bases = BASES.map(b => {
    const g = new THREE.Group(); g.position.set(b.x, BASE_H, b.z); group.add(g);
    const tc = new THREE.Color(b.team === 'a' ? 0x3a8dff : 0xff4d5a);
    const concrete = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.9 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x5b6168, roughness: 0.6, metalness: 0.4 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(700, 2, 140), concrete); pad.position.y = -0.8; pad.rotation.y = (b.id % 3) * 0.6; g.add(pad);
    const parts = [];
    const r3 = mulberry(500 + b.id);
    for (let i = 0; i < 7; i++) {
      const w = 30 + r3() * 30, d = 22 + r3() * 20, h = 10 + r3() * 10;
      const hangar = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, w, 12, 1, false, 0, Math.PI), roofM);
      hangar.rotation.z = Math.PI / 2; hangar.position.set((r3() - 0.5) * 420, 0, (r3() - 0.5) * 300 + 150);
      g.add(hangar); parts.push(hangar);
    }
    for (let i = 0; i < 5; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 12, 16), new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.5, metalness: 0.3 }));
      tank.position.set(-200 + i * 24, 6, -170); g.add(tank); parts.push(tank);
    }
    // tower with a team flag-coloured top
    const tw = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 10), concrete); tw.position.set(220, 13, -100); g.add(tw); parts.push(tw);
    const top = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 14), new THREE.MeshStandardMaterial({ color: tc, emissive: tc, emissiveIntensity: 0.6 })); top.position.set(220, 28, -100); g.add(top); parts.push(top);
    // AA guns
    const aa = [];
    for (const [ax, az] of [[-260, 120], [240, 160], [0, -220]]) {
      const gun = new THREE.Group(); gun.position.set(ax, 0, az);
      const baseM = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 3, 10), roofM); baseM.position.y = 1.5; gun.add(baseM);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 9, 6), roofM); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0, -4.5);
      const head = new THREE.Group(); head.position.y = 4; head.add(barrel); gun.add(head);
      g.add(gun); aa.push({ obj: gun, head, cd: 0 });
    }
    return { ...b, group: g, parts, aa, hp: 1500, maxHp: 1500, dead: false, deadT: 0, pos: new THREE.Vector3(b.x, BASE_H, b.z) };
  });

  return {
    group, height, sunDir, sun, bases, clouds,
    update(dt, t, camPos) {
      waterNormal.offset.x = t * 0.004; waterNormal.offset.y = t * 0.0025;
      if (sun.castShadow && camPos) { sun.target.position.copy(camPos); sun.position.copy(camPos).addScaledVector(sunDir, 1000); }
    },
  };
}
