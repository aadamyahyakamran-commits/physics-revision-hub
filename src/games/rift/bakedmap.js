// Baked-lighting maps: geometry and a lightmap made in Blender (art/facility.blend), PBR textures
// from Poly Haven, reflection probes captured in-engine. Static surfaces get all their diffuse light
// from the lightmap; reflections come from the probes (dimmed in dark corners using the lightmap),
// and the main hall floor also gets a real-time planar reflection.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const MODELS = new URL('../models/', location.href).href;
const TEX = new URL('../tex/fac/', location.href).href;
const cache = {};

export function preloadBaked(name) {
  if (cache[name]) return cache[name];
  cache[name] = Promise.all([
    new GLTFLoader().loadAsync(MODELS + name + '.glb'),
    new THREE.TextureLoader().loadAsync(TEX + name + '_lm.webp'),
    fetch(TEX + name + '_lm.json').then(r => r.json()),
  ]).then(([gltf, lm, meta]) => ({ gltf, lm, meta }));
  return cache[name];
}

// diffuse light comes only from the lightmap; specular IBL is dimmed where the lightmap is dark
function lightmapChunk(occRef) {
  return THREE.ShaderChunk.lights_fragment_maps
    .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
    .replace('radiance += iblRadiance;', `
      #ifdef USE_LIGHTMAP
        float lmLum = dot( lightMapIrradiance, vec3( 0.3333 ) );
        radiance += iblRadiance * clamp( lmLum / ${occRef.toFixed(4)}, 0.08, 1.2 );
      #else
        radiance += iblRadiance;
      #endif`);
}

const tl = new THREE.TextureLoader();
const texCache = {};
function tex(file, srgb, aniso = 8) {
  if (!texCache[file]) {
    const t = tl.load(TEX + file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache[file] = t;
  }
  return texCache[file];
}
function legacyTex(file, srgb) {
  const k = 'legacy/' + file;
  if (!texCache[k]) { const t = tl.load(new URL('../tex/', location.href).href + file); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; texCache[k] = t; }
  return texCache[k];
}
function pbr(set, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex(set + '_diff.jpg', true), roughnessMap: tex(set + '_rough.jpg'), normalMap: o.low ? null : tex(set + '_nor.jpg'),
    color: o.color ?? 0xffffff, roughness: o.rough ?? 1, metalness: o.metal ?? 0,
  });
  if (o.metalMap) m.metalnessMap = tex(set + '_metal.jpg');
  if (o.normalScale && m.normalMap) m.normalScale.set(o.normalScale, o.normalScale);
  if (o.sat != null) m.userData.sat = o.sat;
  if (o.rot) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }
  return m;
}
function rackLeds() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  for (let y = 6; y < 256; y += 9) for (let x = 8; x < 248; x += 7) {
    if (Math.random() < 0.55) continue;
    g.fillStyle = Math.random() < 0.7 ? '#36ff9a' : Math.random() < 0.5 ? '#36c8ff' : '#ffb636';
    g.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const std = o => () => new THREE.MeshStandardMaterial(o);
const MAT = {
  // facility
  floor: low => { const m = pbr('hangar_concrete_floor', { low, rough: 0.3, color: 0xb8b8b4, sat: 0.5 }); m.roughnessMap = null; return m; },
  floor2: low => pbr('brushed_concrete', { low, rough: 0.85, color: 0xa4a4a0, sat: 0.4 }),
  wall: low => pbr('concrete_slab_wall_02', { low, color: 0xc4c4c0, sat: 0.25 }),
  wall2: low => pbr('concrete_wall_008', { low, color: 0xb8b8b4, sat: 0.3 }),
  ceil: low => { const m = pbr('corrugated_iron_02', { low, rough: 0.7, metal: 0.4, color: 0xb0b4ba }); m.userData.env = 0.35; return m; },
  ceil2: low => pbr('concrete_slab_wall', { low, color: 0xa0a09e, sat: 0.3 }),
  grate: low => pbr('metal_plate_02', { low, metalMap: true, rough: 0.8, color: 0x9a9ca2, sat: 0.3 }),
  metal: low => pbr('metal_plate_02', { low, metalMap: true, rough: 0.75, color: 0xa0a2a8, sat: 0.3 }),
  rail: std({ color: 0xd8b21a, roughness: 0.45, metalness: 0.2 }),
  trim: std({ color: 0x2a2c30, roughness: 0.5, metalness: 0.8 }),
  pipe: std({ color: 0x8b9096, roughness: 0.35, metalness: 0.9 }),
  paint: std({ color: 0xd8a414, roughness: 0.6 }),
  hazard: std({ color: 0xc8a018, roughness: 0.55 }),
  crate: low => new THREE.MeshStandardMaterial({ map: legacyTex('painted_metal_shutter_diff.jpg', true), normalMap: low ? null : legacyTex('painted_metal_shutter_nor.jpg'), roughnessMap: legacyTex('painted_metal_shutter_rough.jpg'), color: 0x9a6a4a, metalness: 0.3 }),
  container: low => pbr('corrugated_iron_02', { low, metalMap: true, rough: 0.55, color: 0x8fd0a4 }),
  barrier: low => pbr('concrete_wall_008', { low, color: 0xe6e4dc, sat: 0.4 }),
  shelf: low => pbr('metal_plate_02', { low, metalMap: true, rough: 0.6, color: 0x5a6070 }),
  rack: () => new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.7, emissive: 0xffffff, emissiveIntensity: 2.5, emissiveMap: rackLeds() }),
  machine: low => pbr('metal_plate_02', { low, metalMap: true, rough: 0.5, color: 0x6a7684 }),
  desk: low => pbr('metal_plate_02', { low, metalMap: true, rough: 0.55, color: 0x4c525e, sat: 0.4 }),
  locker: low => new THREE.MeshStandardMaterial({ map: legacyTex('painted_metal_shutter_diff.jpg', true), normalMap: low ? null : legacyTex('painted_metal_shutter_nor.jpg'), roughnessMap: legacyTex('painted_metal_shutter_rough.jpg'), color: 0x7f9bbd, metalness: 0.45 }),
  labbench: std({ color: 0xd2d6da, roughness: 0.32, metalness: 0.05 }),
  cubicle: std({ color: 0x5b6676, roughness: 0.95 }),
  pillar: low => pbr('concrete_slab_wall_02', { low, color: 0xb4b4b0, sat: 0.25 }),
  planter: low => pbr('concrete_wall_008', { low, color: 0x8f8d86, sat: 0.4 }),
  plant: std({ color: 0x2f6a35, roughness: 0.8 }),
  dark: std({ color: 0x0d0e10, roughness: 0.4, metalness: 0.3 }),
  // reactor
  brick: low => pbr('factory_brick', { low, color: 0xa29a94, sat: 0.3 }),
  clad: low => pbr('box_profile_metal_sheet', { low, metalMap: true, rough: 0.55, color: 0x9aa2aa, sat: 0.06 }),
  pfloor: low => pbr('concrete_floor_painted', { low, rough: 0.55, color: 0xb0aca4, sat: 0.5 }),
  rgrate: low => pbr('metal_grate_rusty', { low, metalMap: true, rough: 0.7, color: 0xa09890, sat: 0.45 }),
  rust: low => pbr('rusty_painted_metal', { low, rough: 0.6, metal: 0.35, color: 0x9aa0a4, sat: 0.22 }),
  turbine: std({ color: 0x5d6873, roughness: 0.32, metalness: 0.85 }),
  core: std({ color: 0x9aa6b0, roughness: 0.22, metalness: 0.9 }),
  // metro
  tile: low => pbr('long_white_tiles', { low, rough: 0.4, color: 0x7c7e7a, sat: 0.35, rot: true }),
  gtile: low => { const m = pbr('large_grey_tiles', { low, rough: 0.4, color: 0xb2b0aa, sat: 0.35 }); return m; },
  terrazzo: low => pbr('terrazzo_tiles', { low, rough: 0.34, color: 0x8a8680, sat: 0.3 }),
  ballast: low => pbr('concrete_wall_008', { low, color: 0x6a6660, sat: 0.3 }),
  steelrail: std({ color: 0x9a9ea4, roughness: 0.25, metalness: 1 }),
  train: std({ color: 0x8e949c, roughness: 0.3, metalness: 0.75 }),
  trainstripe: std({ color: 0x1f6fd8, roughness: 0.4, metalness: 0.3 }),
  glass: std({ color: 0x1a222a, roughness: 0.08, metalness: 0.6 }),
  seat: std({ color: 0x8a2c30, roughness: 0.7 }),
};

// build only the materials a map uses (each one starts its texture downloads)
export function makeMaterials(low, names = Object.keys(MAT)) {
  const out = {};
  for (const n of names) if (MAT[n] && !out[n]) out[n] = MAT[n](low);
  if (!out.wall) out.wall = MAT.wall(low);
  return out;
}
function matNames(gltf) { const s = new Set(); gltf.scene.traverse(o => { if (o.isMesh && o.material?.name) s.add(o.material.name); }); return [...s]; }

// start downloading a baked map's files (called from the menu so they're ready by DEPLOY)
export function warmBaked(name, low = false) { preloadBaked(name).then(({ gltf }) => makeMaterials(low, matNames(gltf))).catch(() => {}); }
export function bakedProgress() {
  const t = Object.values(texCache); if (!t.length) return 0;
  return t.filter(x => x.image && (x.image.complete ?? true) && (x.image.naturalWidth ?? 1) > 0).length / t.length;
}

const EMIT = { emit_white: [1, 0.97, 0.92, 7], emit_cool: [0.85, 0.95, 1, 2.6], emit_warm: [1, 0.86, 0.68, 3], emit_blue: [0.2, 0.55, 1, 9], emit_red: [1, 0.25, 0.3, 9], emit_screen: [0.35, 0.8, 1, 2.2], emit_green: [0.25, 1, 0.5, 4], emit_amber: [1, 0.65, 0.15, 4], emit_orange: [1, 0.62, 0.3, 6], emit_cyan: [0.3, 0.9, 1, 5] };

export function buildBaked(name, def, scene, renderer, group, quality) {
  const low = quality.level === 'low';
  const state = { probes: [], ready: false, floorMats: [], scene };
  preloadBaked(name).then(({ gltf, lm, meta }) => {
    lm.flipY = false; lm.colorSpace = THREE.SRGBColorSpace; lm.channel = 1;
    lm.generateMipmaps = true; lm.minFilter = THREE.LinearMipmapLinearFilter; lm.magFilter = THREE.LinearFilter;
    const occRef = Math.PI * meta.scale * 0.035;
    const chunk = lightmapChunk(occRef);
    const mats = makeMaterials(low, matNames(gltf));
    const RM = def.mirrorMat || 'floor';
    if (!mats[RM]) mats[RM] = MAT[RM](low);
    // real-time planar reflection for the main hall floor (medium/high quality)
    if (!low && def.mirrorFloor) {
      const [x0, z0, x1, z1] = def.mirrorFloor;
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);   // Reflector wants its plane in local XY (normal +Z)
      const scale = quality.level === 'high' ? 0.6 : 0.4;
      const reflector = new Reflector(g, { textureWidth: Math.round(innerWidth * scale), textureHeight: Math.round(innerHeight * scale), clipBias: 0.003, multisample: 0 });
      reflector.material.colorWrite = false; reflector.material.depthWrite = false;
      reflector.rotation.x = -Math.PI / 2; reflector.position.set((x0 + x1) / 2, 0.002, (z0 + z1) / 2); reflector.updateMatrixWorld(true);
      reflector.renderOrder = -10; reflector.userData.noProbe = true;
      const invW = reflector.matrixWorld.clone().invert();
      const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dummy.needsUpdate = true;
      const refl = { tex: { value: reflector.getRenderTarget().texture }, mat: { value: new THREE.Matrix4() }, k: { value: 1.0 } };
      const orig = reflector.onBeforeRender;
      reflector.onBeforeRender = (r, s, c, ...rest) => {
        if (c.isCubeCamera || c.parent?.isCubeCamera) return;
        refl.tex.value = dummy; orig.call(reflector, r, s, c, ...rest); refl.tex.value = reflector.getRenderTarget().texture;
        refl.mat.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(invW);
      };
      group.add(reflector);
      mats[RM].userData.refl = refl; mats[RM].envMapIntensity = 0.35;
      state.reflector = reflector;
    }
    for (const m of Object.values(mats)) {
      m.lightMap = lm; m.lightMapIntensity = Math.PI * meta.scale;
      const sat = m.userData.sat ?? 1, refl = m.userData.refl;
      m.onBeforeCompile = sh => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', chunk);
        if (sat !== 1) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) ), diffuseColor.rgb, ${sat.toFixed(2)} );`);
        if (refl) {
          sh.uniforms.tReflect = refl.tex; sh.uniforms.uReflMat = refl.mat; sh.uniforms.uReflK = refl.k;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uReflMat; varying vec4 vReflUv;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvReflUv = uReflMat * ( modelMatrix * vec4( transformed, 1.0 ) );');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReflect; uniform float uReflK; varying vec4 vReflUv;')
            .replace('#include <opaque_fragment>', `
              {
                vec3 rv = normalize( vViewPosition );
                float ndv = clamp( dot( normal, -rv ), 0.0, 1.0 );
                float fres = 0.12 + 0.88 * pow( 1.0 - ndv, 4.0 );
                vec2 dist = ( normal.xz - nonPerturbedNormal.xz ) * 0.06;
                vec3 rc = texture2D( tReflect, vReflUv.xy / vReflUv.w + dist ).rgb;
                float gloss = clamp( 1.0 - roughnessFactor * 1.15, 0.0, 1.0 );
                float occ = clamp( dot( lightMapIrradiance, vec3( 0.3333 ) ) / ${occRef.toFixed(4)}, 0.15, 1.0 );
                outgoingLight += rc * fres * gloss * uReflK * occ;
              }
              #include <opaque_fragment>`);
        }
      };
      m.customProgramCacheKey = () => 'baked-lm-' + sat + (refl ? '-refl' : '');
    }
    // glowing parts become one mesh, plain-coloured parts another; only textured surfaces stay separate
    const root = gltf.scene.clone(true), loose = [], emit = [], solid = [];
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh) return;
      const mn = o.material?.name || '';
      if (EMIT[mn]) { const [r, g, b, k] = EMIT[mn]; emit.push([o, { color: new THREE.Color(r * k, g * k, b * k), rough: 1, metal: 0 }]); return; }
      const m = mats[mn] || mats.wall;
      if (!m.map && !m.emissiveMap && !m.userData.refl && m.envMapIntensity === 1) { solid.push([o, { color: m.color, rough: m.roughness, metal: m.metalness }]); return; }
      o.material = m; loose.push(o);
      if (!o.geometry.attributes.uv1) console.warn('baked mesh without uv1', mn);
    });
    const join = (list, material, lit) => {
      if (!list.length) return; let nv = 0, ni = 0; for (const [o] of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), S = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let v0 = 0, i0 = 0; const v = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const [o, sf] of list) {
        const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv1; nm.getNormalMatrix(o.matrixWorld);
        for (let i = 0; i < p.count; i++) { const k = (v0 + i) * 3; v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); P[k] = v.x; P[k + 1] = v.y; P[k + 2] = v.z; if (n) { v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N[k] = v.x; N[k + 1] = v.y; N[k + 2] = v.z; } C[k] = sf.color.r; C[k + 1] = sf.color.g; C[k + 2] = sf.color.b; S[k] = sf.rough; S[k + 1] = sf.metal; if (u) { U[(v0 + i) * 2] = u.getX(i); U[(v0 + i) * 2 + 1] = u.getY(i); } }
        const ix = g.index, c = ix ? ix.count : p.count; for (let i = 0; i < c; i++) I[i0 + i] = v0 + (ix ? ix.getX(i) : i); v0 += p.count; i0 += c; o.removeFromParent();
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); if (lit) { g.setAttribute('aSurf', new THREE.BufferAttribute(S, 3)); g.setAttribute('uv1', new THREE.BufferAttribute(U, 2)); } g.setIndex(new THREE.BufferAttribute(I, 1)); root.add(new THREE.Mesh(g, material));
    };
    join(emit, new THREE.MeshBasicMaterial({ vertexColors: true }), false);
    const sm = new THREE.MeshStandardMaterial({ vertexColors: true }); sm.lightMap = lm; sm.lightMapIntensity = Math.PI * meta.scale; sm.name = 'solid';
    sm.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;').replace('#include <lights_fragment_maps>', chunk);
    };
    sm.customProgramCacheKey = () => 'baked-solid'; mats.solid = sm;
    join(solid, sm, true);
    root.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
    group.add(root);
    state.mats = mats;
    // reflection probes, once textures have loaded
    const waitTex = () => Object.values(texCache).every(t => t.image && (t.image.complete ?? true));
    const capture = () => {
      if (!waitTex()) { setTimeout(capture, 120); return; }
      const pm = new THREE.PMREMGenerator(renderer);
      const probe = pos => {
        const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
        const cam = new THREE.CubeCamera(0.1, 300, rt);
        cam.position.set(...pos); state.scene.add(cam);
        const vis = []; state.scene.traverse(o => { if (o.userData.noProbe && o.visible) { vis.push(o); o.visible = false; } });
        const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; cam.update(renderer, state.scene); renderer.toneMapping = tm;
        vis.forEach(o => o.visible = true);
        state.scene.remove(cam);
        const env = pm.fromCubemap(rt.texture).texture; rt.dispose();
        return env;
      };
      const pr = def.probes || { main: [0, 2.6, -8], side: [-22, 2.2, 0], sideMats: ['floor2', 'wall2', 'ceil2', 'shelf', 'rack'] };
      const hall = probe(pr.main), wing = probe(pr.side);
      pm.dispose();
      for (const [k, m] of Object.entries(mats)) { m.envMap = pr.sideMats.includes(k) ? wing : hall; if (!m.userData.refl) m.envMapIntensity = m.userData.env ?? 1; m.needsUpdate = true; }
      state.scene.environment = hall; state.scene.environmentIntensity = 0.9;
      state.probes = [hall, wing]; state.ready = true;
      state.onReady?.();
    };
    capture();
  });
  return state;
}
