// SKYFRONT world: a 36 km archipelago. The land was eroded, painted and sun-lit offline
// (art/world/terrain.c) and ships as one lit colour map plus a height map; here it's drawn as nested
// grids that follow the camera, with sea, shallows, foam, haze and cloud shadows decided per pixel.
// Whole world = 5 draw calls: sky, two terrain grids, clouds, bases.
import * as THREE from 'three';
import { WORLD } from './data.js';
const TEX = new URL('../tex/w/', location.href).href;
const S = WORLD.size, half = S / 2, HN = 1024;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const BASES = [
  { id: 0, team: 'a', x: -12200, z: 2600, rot: 0 }, { id: 1, team: 'a', x: -9300, z: -6300, rot: 0.6 }, { id: 2, team: 'a', x: -10600, z: -1200, rot: 1.2 },
  { id: 3, team: 'b', x: 12200, z: -2600, rot: 0 }, { id: 4, team: 'b', x: 9300, z: 6300, rot: 0.6 }, { id: 5, team: 'b', x: 10600, z: 1200, rot: 1.2 },
];
const SUN = new THREE.Vector3(-0.75, 0.44, -0.5).normalize();
// one sky everywhere: the dome, the sea's reflection and the haze all use this
const SKY = `
  const vec3 SUN = vec3(${SUN.x.toFixed(5)}, ${SUN.y.toFixed(5)}, ${SUN.z.toFixed(5)});
  vec3 skyCol(vec3 d){
    float y = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
    vec3 c = mix(vec3(0.56, 0.75, 0.94), vec3(0.12, 0.33, 0.78), 1.0 - exp(-y * 5.0)); c = mix(c, vec3(0.035, 0.12, 0.42), smoothstep(0.25, 1.0, y));
    c += vec3(1.0, 0.66, 0.36) * pow(s, 7.0) * 0.16 * exp(-y * 1.6) + vec3(1.0, 0.86, 0.66) * (pow(s, 60.0) * 0.28 + pow(s, 500.0) * 1.2 + smoothstep(0.99955, 0.9998, s) * 9.0);
    return c * 1.25; }
  vec3 haze(vec3 c, vec3 d, float dist, float camY){
    float k = 1.0 - exp(-pow(dist / 24000.0, 1.25) * mix(1.0, 0.55, clamp(camY / 6000.0, 0.0, 1.0))); vec3 h = skyCol(normalize(vec3(d.x, max(d.y, 0.0) + 0.02, d.z)));
    return mix(c, h, k); }`;

const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function buildWorld(scene, renderer, Q) {
  const low = Q.level === 'low';
  const group = new THREE.Group(); scene.add(group);
  const tl = new THREE.TextureLoader();
  const [hImg, map, detail, cloudTex] = await Promise.all([loadImg(TEX + 'h.png'), tl.loadAsync(TEX + (low ? 's.webp' : 'm.webp')), tl.loadAsync(TEX + 'd.png'), tl.loadAsync(TEX + 'c.webp')]);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = low ? 4 : 8; detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.anisotropy = 4; cloudTex.premultiplyAlpha = false; cloudTex.anisotropy = 4;

  // ---- heights: kept as the PNG's raw bytes and decoded per lookup, so loading costs nothing
  const hc = document.createElement('canvas'); hc.width = hc.height = HN; const hx = hc.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); hx.drawImage(hImg, 0, 0);
  const px = hx.getImageData(0, 0, HN, HN).data, at = (i, j) => { const k = (j * HN + i) * 4; return (px[k] * 256 + px[k + 1]) / 20 - 160; };
  function height(x, z) {
    const fx = (x + half) / S * HN - 0.5, fz = (z + half) / S * HN - 0.5; if (fx < 0 || fz < 0 || fx >= HN - 1 || fz >= HN - 1) return -120;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const hTex = new THREE.DataTexture(px, HN, HN, THREE.RGBAFormat); hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.needsUpdate = true;

  // ---- sky dome
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { det: { value: detail }, t: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D det; uniform float t; ${SKY}
      void main(){ vec3 v = normalize(d); vec3 c = skyCol(v); if (v.y < 0.0) c = haze(c, v, 60000.0, 0.0);
        if (v.y > 0.03) { vec2 q = v.xz / (v.y + 0.16); float n = texture2D(det, q * 0.10 + t * 0.0006).r * 0.6 + texture2D(det, q * vec2(0.21, 0.5) + 0.3).r * 0.4; float ci = smoothstep(0.52, 0.8, n) * smoothstep(0.03, 0.3, v.y) * 0.34; c = mix(c, vec3(1.15, 1.12, 1.08) + pow(max(dot(v, SUN), 0.0), 8.0) * 0.5, ci); }
        gl_FragColor = vec4(c, 1.0); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; group.add(sky);
  // reflections on the jets
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), em = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; ${SKY} void main(){ vec3 v = normalize(d); gl_FragColor = vec4(v.y > 0.0 ? min(skyCol(v), vec3(2.0)) : mix(vec3(0.5, 0.62, 0.72), vec3(0.07, 0.14, 0.18), min(1.0, -v.y * 5.0)), 1.0); }` }));
  es.add(em); scene.environment = pm.fromScene(es, 0, 0.1, 100).texture; scene.environmentIntensity = 0.95; pm.dispose();
  const sun = new THREE.DirectionalLight(0xffe9cc, 7.4); sun.position.copy(SUN).multiplyScalar(1000); group.add(sun, sun.target);
  if (Q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -26; c.right = c.top = 26; c.near = 1; c.far = 2400; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; }

  // ---- terrain + sea: grid 0 is a full square of 12 m cells, the rest are rings twice as coarse each time
  const M = low ? 96 : 128, CELL = low ? 18 : 12, LV = 8;
  const gridGeo = (hole, levels) => {
    const pos = [], idx = [], n = M + 1; for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) pos.push(i - M / 2, 0, j - M / 2);
    const a = M / 4 + 1, b = M - M / 4 - 1; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { if (hole && i >= a && i < b && j >= a && j < b) continue; const k = j * n + i; (i + j) & 1 ? idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1) : idx.push(k, k + n, k + n + 1, k, k + n + 1, k + 1); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('lv', new THREE.InstancedBufferAttribute(new Float32Array(levels), 1)); g.instanceCount = levels.length; return g;
  };
  const U = { map: { value: map }, ht: { value: hTex }, det: { value: detail }, t: { value: 0 }, cam: { value: new THREE.Vector3() } };
  const land = new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: `attribute float lv; uniform sampler2D ht; uniform vec3 cam; varying vec3 W;
      float H(ivec2 p){ vec4 c = texelFetch(ht, clamp(p, ivec2(0), ivec2(${HN - 1})), 0); return (c.r * 65280.0 + c.g * 255.0) / 20.0 - 160.0; }
      // smooth (B-spline) height so slopes don't show the 35 m texels
      float hgt(vec2 xz){ vec2 f = (xz + ${half.toFixed(1)}) / ${S.toFixed(1)} * ${HN.toFixed(1)} - 0.5; if (f.x < 1.0 || f.y < 1.0 || f.x > ${(HN - 3).toFixed(1)} || f.y > ${(HN - 3).toFixed(1)}) return -120.0; ivec2 i = ivec2(floor(f)); vec2 u = fract(f), v = 1.0 - u;
        vec4 wx = vec4(v.x * v.x * v.x, 4.0 - 6.0 * u.x * u.x + 3.0 * u.x * u.x * u.x, 4.0 - 6.0 * v.x * v.x + 3.0 * v.x * v.x * v.x, u.x * u.x * u.x) / 6.0, wy = vec4(v.y * v.y * v.y, 4.0 - 6.0 * u.y * u.y + 3.0 * u.y * u.y * u.y, 4.0 - 6.0 * v.y * v.y + 3.0 * v.y * v.y * v.y, u.y * u.y * u.y) / 6.0;
        float s = 0.0; for (int y = 0; y < 4; y++) { vec4 r = vec4(H(i + ivec2(-1, y - 1)), H(i + ivec2(0, y - 1)), H(i + ivec2(1, y - 1)), H(i + ivec2(2, y - 1))); s += dot(r, wx) * wy[y]; } return s; }
      void main(){
        float c = ${CELL.toFixed(1)} * exp2(lv); vec2 o = floor(cam.xz / (2.0 * c)) * 2.0 * c, g = position.xz;
        // near a ring's outer edge vertices slide onto the next ring's coarser grid, so there are no cracks
        vec2 w = o + g * c, e = abs(w - cam.xz) / (c * ${(M / 2).toFixed(1)}); float k = smoothstep(0.72, 0.94, max(e.x, e.y)); g -= mod(g, 2.0) * k; w = o + g * c;
        float h = hgt(w); W = vec3(w.x, h, w.y); float y = max(h, 0.0);
        // where a finer ring overlaps, tuck this one underneath
        if (lv > 0.5) { float fc = c * 0.5; vec2 fo = floor(cam.xz / (2.0 * fc)) * 2.0 * fc, q = abs(w - fo) / (fc * ${(M / 2).toFixed(1)}); if (max(q.x, q.y) < 0.99) y -= 3.0 + c * 0.6; }
        gl_Position = projectionMatrix * viewMatrix * vec4(w.x, y, w.y, 1.0); }`,
    fragmentShader: `uniform sampler2D map, det; uniform float t; uniform vec3 cam; varying vec3 W; ${SKY}
      void main(){
        vec3 P = vec3(W.x, max(W.y, 0.0), W.z), V = P - cam; float dist = length(V); vec3 d = V / dist; vec2 uv = (W.xz + ${half.toFixed(1)}) / ${S.toFixed(1)};
        vec3 base = texture2D(map, vec2(uv.x, 1.0 - uv.y)).rgb * 1.61; vec3 c; float cs = smoothstep(0.50, 0.72, texture2D(det, W.xz * 0.000052 + t * 0.00022).r) * 0.42; // drifting cloud shadow
        vec3 n1 = texture2D(det, W.xz * 0.0125).rgb; float near = exp(-dist / 1500.0);
        if (W.y > 0.0 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
          vec3 n2 = texture2D(det, W.xz * 0.055).rgb, n0 = texture2D(det, W.xz * 0.0031).rgb;
          float bump = dot((n1.gb - 0.5) * 0.7 + (n2.gb - 0.5) * near, SUN.xz) * 2.2; // small-scale relief lit by the same sun
          c = base * (0.80 + n0.r * 0.4) * (1.0 + bump * exp(-dist / 5200.0)) * (1.0 + (n2.r - 0.5) * 0.7 * near);
          c *= 1.0 - cs; c = mix(c * vec3(0.62, 0.6, 0.58), c, smoothstep(0.2, 2.2, W.y)); // wet sand
        } else {
          float dep = max(-W.y, 0.0); if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) dep = 120.0;
          vec2 a = texture2D(det, W.xz * 0.011 + vec2(t * 0.011, t * 0.006)).gb - 0.5, b = texture2D(det, W.xz * 0.0031 - vec2(t * 0.004, -t * 0.003)).gb - 0.5, e = texture2D(det, W.xz * 0.045 + t * 0.03).gb - 0.5;
          vec2 s = a * 0.42 * exp(-dist / 6000.0) + b * 0.42 + e * 0.4 * near; vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
          float f = 0.02 + 0.98 * pow(1.0 - max(dot(N, -d), 0.0), 5.0); f = min(f, 0.8); vec3 R = reflect(d, N); R.y = abs(R.y);
          vec3 deep = vec3(0.010, 0.052, 0.088), sh = vec3(0.045, 0.30, 0.30); vec3 wat = mix(sh, deep, 1.0 - exp(-dep * 0.075)); wat = mix(base * vec3(0.55, 0.85, 0.8), wat, 1.0 - exp(-dep * 0.32));
          vec3 rc = skyCol(R); c = mix(wat * (1.0 - cs * 0.6), min(rc, vec3(1.4)), f);
          vec3 Hh = normalize(SUN - d); float sp = pow(max(dot(N, Hh), 0.0), 520.0) * mix(1.0, 9.0, exp(-dist / 2600.0)) + pow(max(dot(N, Hh), 0.0), 70.0) * 0.22; c += vec3(1.0, 0.86, 0.66) * sp * (1.0 - cs);
          float wv = sin(dep * 1.5 - t * 1.1 + n1.r * 7.0) * 0.5 + 0.5; float foam = smoothstep(4.5, 0.0, dep) * smoothstep(0.42, 0.75, n1.r * 0.55 + wv * 0.55) + smoothstep(0.9, 0.0, dep) * 0.7; c = mix(c, vec3(1.1, 1.12, 1.1), clamp(foam, 0.0, 1.0) * 0.75 * exp(-dist / 9000.0));
        }
        gl_FragColor = vec4(haze(c, d, dist, cam.y), 1.0); }` });
  const g0 = new THREE.Mesh(gridGeo(false, [0]), land), g1 = new THREE.Mesh(gridGeo(true, Array.from({ length: LV - 1 }, (_, i) => i + 1)), land);
  for (const m of [g0, g1]) { m.frustumCulled = false; m.renderOrder = -5; group.add(m); }

  // ---- clouds: pre-rendered cumulus lit from whichever side the sun is on, sorted back to front
  const rnd = mulberry(1337), nC = low ? 90 : 170, cl = [];
  for (let c = 0; c < nC; c++) { const big = rnd(), s = 420 + big * big * 1300; cl.push({ x: (rnd() - 0.5) * S * 1.5, y: 2300 + rnd() * 700 + s * 0.28 + (rnd() < 0.2 ? 1300 : 0), z: (rnd() - 0.5) * S * 1.5, s, k: (rnd() * 8) | 0, f: rnd() < 0.5 ? -1 : 1 }); }
  const cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3)); cg.setIndex([0, 1, 2, 0, 2, 3]); cg.instanceCount = nC;
  const ca = new THREE.InstancedBufferAttribute(new Float32Array(nC * 4), 4).setUsage(THREE.DynamicDrawUsage), cb = new THREE.InstancedBufferAttribute(new Float32Array(nC * 2), 2).setUsage(THREE.DynamicDrawUsage); cg.setAttribute('A', ca); cg.setAttribute('B', cb);
  const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { m: { value: cloudTex }, cam: U.cam },
    vertexShader: `attribute vec4 A; attribute vec2 B; uniform vec3 cam; varying vec2 vU; varying vec3 P; varying vec3 L; varying float nr;
      void main(){ vec3 f = normalize(cam - A.xyz), r = normalize(vec3(f.z, 0.0, -f.x) + 1e-5), u = normalize(cross(f, r)); u = normalize(mix(u, vec3(0.0, 1.0, 0.0), 0.35));
        P = A.xyz + (r * position.x + u * position.y) * A.w; vU = vec2((mod(B.x, 4.0) + (position.x * B.y * 0.5 + 0.5) * 0.992 + 0.004) / 4.0, (1.0 - floor(B.x / 4.0) + (position.y + 0.5) * 0.992 + 0.004) / 2.0);
        vec3 S = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}); float sx = dot(S, r) * B.y; L = vec3(max(sx, 0.0), 0.55 + 0.45 * S.y, max(-sx, 0.0)); L /= (L.x + L.y + L.z); nr = smoothstep(A.w * 0.12, A.w * 0.75, distance(cam, P)); nr *= 1.0 - smoothstep(30000.0, 44000.0, distance(cam, P));
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0); }`,
    fragmentShader: `uniform sampler2D m; uniform vec3 cam; varying vec2 vU; varying vec3 P, L; varying float nr; ${SKY}
      void main(){ vec4 s = texture2D(m, vU); float a = s.a * nr; if (a < 0.006) discard; float l = dot(s.rgb, L); vec3 V = P - cam; float ds = length(V); vec3 d = V / ds;
        float back = pow(max(dot(d, SUN), 0.0), 5.0) * (1.0 - s.a * 0.75); vec3 c = vec3(1.0, 0.88, 0.72) * (l * l * 1.5 + l * 0.35) * 1.25 + vec3(0.30, 0.40, 0.56) * (0.42 + s.g * 0.6) + vec3(1.0, 0.8, 0.55) * back * 1.3;
        gl_FragColor = vec4(haze(c, d, ds * 0.8, cam.y), a); }` });
  const clouds = new THREE.Mesh(cg, cm); clouds.frustumCulled = false; clouds.renderOrder = 5; group.add(clouds);
  let sortT = 0; const order = cl.map((_, i) => i), cd = new Float32Array(nC);
  function sortClouds(p) { for (let i = 0; i < nC; i++) { const c = cl[i]; cd[i] = (c.x - p.x) ** 2 + (c.y - p.y) ** 2 + (c.z - p.z) ** 2; } order.sort((a, b) => cd[b] - cd[a]); for (let i = 0; i < nC; i++) { const c = cl[order[i]]; ca.array.set([c.x, c.y, c.z, c.s], i * 4); cb.array[i * 2] = c.k; cb.array[i * 2 + 1] = c.f; } ca.needsUpdate = cb.needsUpdate = true; }

  // ---- airfields: hangars, tanks and towers merged into one mesh (runways are painted on the land)
  {
    const P = [], N = [], C = [], I = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const add = (g, b, x, y, z, ry, sx, sy, sz, col) => { const ca2 = Math.cos(b.rot), sa = Math.sin(b.rot), wx = b.x + x * ca2 + z * sa, wz = b.z - x * sa + z * ca2; mx.compose(v.set(wx, 40 + y, wz), q.setFromEuler(e.set(0, b.rot + ry, 0)), new THREE.Vector3(sx, sy, sz)); nm.getNormalMatrix(mx); const n0 = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(...col); } const ix = g.index; for (let i = 0; i < ix.count; i++) I.push(n0 + ix.getX(i)); };
    const hang = new THREE.CylinderGeometry(1, 1, 2, 14, 1, false, 0, Math.PI); hang.rotateZ(Math.PI / 2); const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0); const cyl = new THREE.CylinderGeometry(1, 1, 1, 16); cyl.translate(0, 0.5, 0);
    for (const b of BASES) { const r = mulberry(500 + b.id), tc = b.team === 'a' ? [0.05, 0.3, 0.9] : [0.9, 0.06, 0.08];
      for (let i = 0; i < 7; i++) { add(hang, b, -240 + i * 78, 0, 330 + r() * 16, Math.PI / 2, 26, 15, 21, i % 3 === 1 ? tc.map(c => c * 0.5 + 0.06) : [0.34, 0.36, 0.38]); }
      for (let i = 0; i < 6; i++) add(cyl, b, -420 - (i % 2) * 34, 0, 180 + (i >> 1) * 36, 0, 13, 13, 13, [0.72, 0.72, 0.68]);
      add(box, b, 330, 0, 170, 0, 16, 44, 16, [0.6, 0.6, 0.58]); add(box, b, 330, 44, 170, 0, 26, 9, 26, tc); for (let i = 0; i < 10; i++) add(box, b, -300 + i * 62, 0, 400 + r() * 60, r() * 0.4, 18 + r() * 20, 8 + r() * 14, 16 + r() * 16, [0.42 + r() * 0.15, 0.38, 0.34]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 })); m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m);
  }
  return {
    group, height, sunDir: SUN, sun, clouds, HAZE: SKY,
    update(dt, t, camPos) { U.t.value = t; skyMat.uniforms.t.value = t; U.cam.value.copy(camPos); sortT -= dt; if (sortT <= 0) { sortT = 0.4; sortClouds(camPos); } },
    follow(p) { if (sun.castShadow) { sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN, 1000); } },
  };
}
