// Arenas are built from axis-aligned boxes: the same boxes drive rendering, collision,
// bullets and bot navigation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surf } from './textures.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { facilityLayout } from './facility.js';
import { buildBaked } from './bakedmap.js';

const TEX = new URL('../tex/', location.href).href;
const tl = new THREE.TextureLoader();
const texCache = {};
function pbr(name, { metal = false, color = 0xffffff, rough = 1, normalScale = 1, metalness = 0, low = false } = {}) {
  const get = (suffix, srgb) => {
    const k = name + suffix;
    if (!texCache[k]) {
      const t = tl.load(TEX + name + '_' + suffix + '.jpg');
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      texCache[k] = t;
    }
    return texCache[k];
  };
  const m = new THREE.MeshStandardMaterial({ map: get('diff', true), roughnessMap: get('rough'), roughness: rough, color, metalness });
  if (!low) { m.normalMap = get('nor'); m.normalScale = new THREE.Vector2(normalScale, normalScale); }
  if (metal) { m.metalnessMap = get('metal'); m.metalness = 1; }
  return m;
}
let hdrCache = {};
function loadSky(file, renderer, scene, intensity) {
  const apply = tex => {
    scene.background = tex; scene.backgroundIntensity = intensity; scene.environmentIntensity = intensity * 0.9;
    if (!tex.userData.pmrem) { const pm = new THREE.PMREMGenerator(renderer); tex.userData.pmrem = pm.fromEquirectangular(tex).texture; pm.dispose(); }
    scene.environment = tex.userData.pmrem;
  };
  if (hdrCache[file]) { apply(hdrCache[file]); return; }
  new HDRLoader().load(TEX + file, tex => { tex.mapping = THREE.EquirectangularReflectionMapping; hdrCache[file] = tex; apply(tex); });
}

function B(x0, y0, z0, x1, y1, z1, mat = 'wall', extra = {}) {
  return { min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], mat, ...extra };
}
// centre/size helper
const C = (cx, y0, cz, sx, sy, sz, mat, extra) => B(cx - sx / 2, y0, cz - sz / 2, cx + sx / 2, y0 + sy, cz + sz / 2, mat, extra);
function stairs(x, z, dir, steps, width, startY = 0, mat = 'metal') {
  const out = [];
  const [dx, dz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
  for (let i = 0; i < steps; i++) {
    const h = startY + (i + 1) * 0.5;
    const cx = x + dx * (i * 0.9 + 0.45), cz = z + dz * (i * 0.9 + 0.45);
    out.push(C(cx, startY, cz, dx ? 0.9 : width, h - startY, dz ? 0.9 : width, mat));
  }
  return out;
}

const GRAV = 22;
function padTo(p, t, h = 5) {
  const up = Math.max(t[1] - p[1], 0) + h;
  const vy = Math.sqrt(2 * GRAV * up), t1 = vy / GRAV, t2 = Math.sqrt(2 * (up - (t[1] - p[1])) / GRAV);
  const dx = t[0] - p[0], dz = t[2] - p[2], T = t1 + t2;
  return { p, v: [dx / T, vy, dz / T], to: t };
}

function yard() {
  const b = [];
  b.push(B(-52, -1, -52, 52, 0, 52, 'floor'));
  // outer walls
  b.push(B(-52, 0, -52, 52, 12, -50), B(-52, 0, 50, 52, 12, 52), B(-52, 0, -52, -50, 12, 52), B(50, 0, -52, 52, 12, 52));
  // spawn rooms (A south z-, B north z+)
  for (const s of [-1, 1]) {
    const z = s * 40;
    b.push(C(-11, 0, z, 2, 6, 10, 'wall'), C(11, 0, z, 2, 6, 10, 'wall'));
    b.push(C(0, 5, z + s * 3, 24, 1, 6, 'metal'));
    b.push(C(-6, 0, z - s * 4, 3, 2.2, 3, 'crate'), C(6, 0, z - s * 4, 3, 2.2, 3, 'crate'));
  }
  // central tower: ground floor walls with doorways, upper deck at y=5
  const T = 8;
  b.push(C(-T, 0, -T, 2, 10, 2, 'metal'), C(T, 0, -T, 2, 10, 2, 'metal'), C(-T, 0, T, 2, 10, 2, 'metal'), C(T, 0, T, 2, 10, 2, 'metal'));
  b.push(C(-4.5, 0, -T, 5, 4.5, 1, 'wall'), C(4.5, 0, T, 5, 4.5, 1, 'wall'), C(-T, 0, 4.5, 1, 4.5, 5, 'wall'), C(T, 0, -4.5, 1, 4.5, 5, 'wall'));
  b.push(C(0, 4.5, 0, 18, 0.6, 18, 'floor'));
  b.push(C(0, 5.1, -9, 14, 1.1, 0.3, 'glass'), C(0, 5.1, 9, 14, 1.1, 0.3, 'glass'));
  b.push(C(0, 0, 0, 3, 2.2, 3, 'crate'));
  b.push(...stairs(-10.5, 3, 'n', 10, 3, 0), ...stairs(10.5, -3, 's', 10, 3, 0));
  // wall-run lanes
  for (const s of [-1, 1]) {
    b.push(C(s * 24, 0, 0, 1.2, 7, 40, 'wall', { trim: s < 0 ? 'a' : 'b' }));
    b.push(C(s * 30, 0, 0, 1.2, 4, 26, 'wall'));
  }
  // side buildings with upper platforms + catwalk
  for (const s of [-1, 1]) {
    b.push(C(s * 42, 0, -22, 14, 4, 10, 'wall'), C(s * 42, 0, 22, 14, 4, 10, 'wall'));
    b.push(C(s * 42, 4, 0, 4, 0.5, 34, 'metal'));
    b.push(...stairs(s * 42, -35, 's', 8, 3, 0), ...stairs(s * 42, 35, 'n', 8, 3, 0));
  }
  // crate clusters
  const crates = [[-16, -20], [16, 20], [-17, 16], [17, -16], [0, -24], [0, 24], [-34, -38], [34, 38], [-36, 34], [36, -34], [-28, -12], [28, 12]];
  for (const [x, z] of crates) { b.push(C(x, 0, z, 3, 2.2, 3, 'crate')); if ((x + z) % 3 === 0) b.push(C(x + 2.2, 0, z + 0.5, 1.6, 1.4, 1.6, 'crate')); }
  b.push(C(-16, 2.2, -20, 2, 1.4, 2, 'crate'), C(16, 2.2, 20, 2, 1.4, 2, 'crate'));
  const pads = [padTo([-16, 0, -30], [-42, 4.5, -8]), padTo([16, 0, 30], [42, 4.5, 8]), padTo([-30, 0, 30], [-2, 5.1, 4]), padTo([30, 0, -30], [2, 5.1, -4])];
  return { boxes: b, pads, spawns: { a: [[-6, 0, -44], [0, 0, -45], [6, 0, -44], [-3, 0, -38], [3, 0, -38]], b: [[-6, 0, 44], [0, 0, 45], [6, 0, 44], [-3, 0, 38], [3, 0, 38]] }, night: false, killY: -30, size: 104 };
}

function skyline() {
  const b = [];
  const roofs = [[0, -44, 26, 16, 10], [0, 44, 26, 16, 10], [0, 0, 22, 22, 14], [-34, 0, 14, 30, 10], [34, 0, 14, 30, 10], [-30, -30, 16, 16, 10], [30, 30, 16, 16, 10], [30, -30, 16, 16, 7], [-30, 30, 16, 16, 7]];
  for (const [x, z, sx, sz, top] of roofs) {
    b.push(C(x, -40, z, sx, top + 39.9, sz, 'wall'), C(x, top - 0.1, z, sx, 0.1, sz, 'floor'));
    b.push(C(x + sx / 4, top, z + sz / 4, 2.6, 2.2, 2.6, 'crate'), C(x - sx / 4, top, z - sz / 5, 2, 2.6, 3.4, 'metal'));
  }
  const brX = (x0, x1, z, y, w = 3.2) => b.push(B(x0, y - 0.6, z - w / 2, x1, y, z + w / 2, 'metal'));
  const brZ = (z0, z1, x, y, w = 3.2) => b.push(B(x - w / 2, y - 0.6, z0, x + w / 2, y, z1, 'metal'));
  // spawns to centre (bridge + stairs up to the roof at 14)
  brZ(-36, -18, 0, 10); b.push(...stairs(0, -18, 's', 7, 3.2, 10));
  brZ(18, 36, 0, 10); b.push(...stairs(0, 18, 'n', 7, 3.2, 10));
  // side roofs to centre
  brX(-27, -18, 0, 10); b.push(...stairs(-18, 0, 'e', 7, 3.2, 10));
  brX(18, 27, 0, 10); b.push(...stairs(18, 0, 'w', 7, 3.2, 10));
  // spawns to corner roofs, corner roofs to side roofs
  brX(-22, -13, -38, 10); brX(13, 22, 38, 10);
  brZ(-22, -15, -32, 10); brZ(15, 22, 32, 10);
  // centre cover
  b.push(C(0, 14, 0, 6, 2.2, 1, 'wall'), C(-6, 14, 6, 1, 2.2, 5, 'wall'), C(6, 14, -6, 1, 2.2, 5, 'wall'));
  const pads = [
    padTo([30, 7, -30], [34, 10, -8]), padTo([-30, 7, 30], [-34, 10, 8]),
    padTo([-34, 10, -12], [-8, 14, -6], 4), padTo([34, 10, 12], [8, 14, 6], 4),
    padTo([-8, 10, -40], [-30, 7, 30 - 60], 3),
  ];
  pads.pop();
  return { boxes: b, pads, spawns: { a: [[-6, 10, -46], [0, 10, -48], [6, 10, -46], [-3, 10, -41], [3, 10, -41]], b: [[-6, 10, 46], [0, 10, 48], [6, 10, 46], [-3, 10, 41], [3, 10, 41]] }, night: true, killY: 0, size: 120 };
}

export const MAP_DEFS = { facility: facilityLayout, yard, skyline };

// ---- geometry with world-space UVs
function boxGeo(bx, texScale = 4, tint = null) {
  const [x0, y0, z0] = bx.min, [x1, y1, z1] = bx.max;
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, x / texScale, z / texScale);
    else if (nx > 0.5) uv.setXY(i, z / texScale, y / texScale);
    else uv.setXY(i, x / texScale, y / texScale);
  }
  if (tint) {
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) col.set(tint, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  return g;
}

function buildBakedMap(def, scene, quality, renderer) {
  const group = new THREE.Group();
  const baked = buildBaked(def.baked, def, scene, renderer, group, quality);
  scene.background = new THREE.Color(0x07080a);
  scene.fog = new THREE.FogExp2(0x0d1014, 0.0025);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x2a2622, 0.25);
  group.add(hemi);
  def.padMeshes = [];
  scene.add(group);
  return { def, group, boxes: def.boxes, baked, dispose() { scene.remove(group); scene.environment = null; } };
}

export function buildMap(id, scene, quality, renderer) {
  const def = MAP_DEFS[id]();
  if (def.baked) return buildBakedMap(def, scene, quality, renderer);
  const night = def.night;
  const group = new THREE.Group();
  const low = quality.level === 'low';
  const mats = {
    floor: night ? pbr('metal_plate', { metal: true, low, color: 0x8a8fb0 }) : pbr('concrete_tiles_02', { low, color: 0xd8d4cc }),
    wall: night ? new THREE.MeshStandardMaterial({ map: surf.windows(), emissiveMap: surf.windows(), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.8 }) : pbr('concrete', { low, color: 0xe6e2da, normalScale: 1.4 }),
    metal: night ? pbr('blue_metal_plate', { low, color: 0x9aa0c8, metalness: 0.5, rough: 0.8 }) : pbr('blue_metal_plate', { low, metalness: 0.4, rough: 0.9 }),
    crate: pbr('painted_metal_shutter', { low, color: 0xffffff, normalScale: 1.5 }),
    glass: new THREE.MeshStandardMaterial({ color: night ? 0xc9a8ff : 0x9fdcff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.6 }),
  };
  const SCALE = { floor: night ? 1.2 : 1.825, wall: night ? 12 : 4, metal: 2.5, crate: 2.2, glass: 4 };
  const byMat = {};
  const tintOf = bx => {
    const cz = (bx.min[2] + bx.max[2]) / 2, cx = (bx.min[0] + bx.max[0]) / 2;
    if (night) { if (bx.mat !== 'floor' && bx.mat !== 'metal') return [1, 1, 1]; const h = Math.abs(Math.round(cx * 7 + cz * 3)) % 3; return [[0.95, 0.9, 1.2], [0.85, 1.1, 1.15], [1.2, 0.9, 1.1]][h]; }
    if (bx.mat === 'glass') return [1, 1, 1];
    if (bx.mat === 'crate') { const h = Math.abs(Math.round(cx * 13 + cz * 7)) % 4; return [[1, 0.52, 0.22], [0.55, 0.62, 0.38], [0.35, 0.5, 0.75], [0.85, 0.2, 0.2]][h]; }
    if (cz < -26) return [0.78, 0.9, 1.12];
    if (cz > 26) return [1.12, 0.84, 0.84];
    return bx.mat === 'floor' ? [1.02, 1.0, 0.94] : [1.08, 1.02, 0.9];
  };
  for (const bx of def.boxes) (byMat[bx.mat] ||= []).push(boxGeo(bx, SCALE[bx.mat] || 4, tintOf(bx)));
  for (const m of Object.values(mats)) m.vertexColors = true;
  for (const [m, geos] of Object.entries(byMat)) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mats[m]);
    mesh.receiveShadow = quality.shadows; mesh.castShadow = quality.shadows && m !== 'glass';
    group.add(mesh);
  }
  // neon trims on tall walls
  const trimGeos = { a: [], b: [], n: [] };
  for (const bx of def.boxes) {
    const h = bx.max[1] - bx.min[1];
    if (bx.mat !== 'wall' || h < 3.5 || bx.max[1] > 30) continue;
    const t = bx.trim || 'n';
    const tb = { min: [bx.min[0] - 0.03, bx.max[1] - 0.35, bx.min[2] - 0.03], max: [bx.max[0] + 0.03, bx.max[1] - 0.15, bx.max[2] + 0.03] };
    trimGeos[t].push(boxGeo(tb));
  }
  const trimCol = { a: 0x36a8ff, b: 0xff4d5e, n: night ? 0xff3df2 : 0xc6ff2e };
  for (const [k, gs] of Object.entries(trimGeos)) if (gs.length) group.add(new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ color: trimCol[k] })));
  // jump pads
  const padGeo = new THREE.CylinderGeometry(1.3, 1.5, 0.25, 20);
  const padMat = new THREE.MeshBasicMaterial({ color: night ? 0x36dcff : 0xc6ff2e });
  const ringGeo = new THREE.TorusGeometry(1.1, 0.08, 6, 24); ringGeo.rotateX(Math.PI / 2);
  def.padMeshes = [];
  for (const p of def.pads) {
    const m = new THREE.Mesh(padGeo, padMat); m.position.set(p.p[0], p.p[1] + 0.12, p.p[2]); group.add(m);
    const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); r.position.copy(m.position); group.add(r); def.padMeshes.push(r);
  }
  // big team signs above the spawns
  const sign = (txt, col, p, rotY) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#0b0c12'; g.fillRect(0, 0, 512, 256); g.strokeStyle = col; g.lineWidth = 14; g.strokeRect(10, 10, 492, 236);
    g.fillStyle = col; g.font = 'italic 700 150px Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 136);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(...p); m.rotation.y = rotY; group.add(m);
  };
  const sa = def.spawns.a[1], sb = def.spawns.b[1];
  sign('A', '#36a8ff', [0, sa[1] + 9, sa[2] - 4.5], 0);
  sign('B', '#ff4d5e', [0, sb[1] + 9, sb[2] + 4.5], Math.PI);
  sign('A', '#36a8ff', [0, sa[1] + 9, sa[2] - 4.45], Math.PI);
  sign('B', '#ff4d5e', [0, sb[1] + 9, sb[2] + 4.45], 0);
  // sky (Poly Haven HDRI) + lights + fog
  scene.background = new THREE.Color(night ? 0x2a1840 : 0xbfd8ef);
  loadSky(night ? 'sky_night.hdr' : 'sky_day.hdr', renderer, scene, night ? 0.9 : 0.85);
  if (night) {
    const g = new THREE.BufferGeometry(), pts = [];
    for (let i = 0; i < 900; i++) { const a = Math.random() * 6.28, r = 90 + Math.random() * 250; pts.push(Math.cos(a) * r, -30 + Math.random() * 60, Math.sin(a) * r); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffd38a, size: 2, sizeAttenuation: false })));
    const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: surf.windows(), emissiveMap: surf.windows(), emissive: 0xffffff, emissiveIntensity: 0.6, color: 0x555a7a }), 60);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 60; i++) { const a = i / 60 * 6.28, r = 120 + Math.random() * 140, h = 40 + Math.random() * 120; m4.compose(new THREE.Vector3(Math.cos(a) * r, -40 + h / 2, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(14 + Math.random() * 14, h, 14 + Math.random() * 14)); towers.setMatrixAt(i, m4); }
    group.add(towers);
  }
  scene.fog = new THREE.Fog(night ? 0x3a2550 : 0xc8dcee, night ? 70 : 110, night ? 300 : 380);
  const hemi = new THREE.HemisphereLight(night ? 0x9c8cff : 0xe6f2ff, night ? 0x2a1d4a : 0x6d6456, night ? 0.9 : 0.55);
  const sun = new THREE.DirectionalLight(night ? 0xd6c2ff : 0xfff0d8, night ? 1.2 : 2.8);
  sun.position.set(night ? -30 : 45, 70, night ? 40 : 20);
  if (quality.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = c.bottom = -70; c.right = c.top = 70; c.near = 10; c.far = 200; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  }
  group.add(hemi, sun);
  // neon strip lights along trims (night) and lamps
  if (night && quality.level !== 'low') for (const [x, z, c] of [[0, 0, 0xff3df2], [-34, 0, 0x36dcff], [34, 0, 0x36dcff], [0, -44, 0x36a8ff], [0, 44, 0xff4d5e]]) { const l = new THREE.PointLight(c, 40, 30, 1.6); l.position.set(x, 18, z); group.add(l); }
  scene.add(group);
  return { def, group, boxes: def.boxes, dispose() { scene.remove(group); } };
}
