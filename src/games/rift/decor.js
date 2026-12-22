// Set dressing added on top of the baked maps: lit door frames colour-coded by wing, worn wall
// stencils, light shafts under the ceiling lights and drifting dust. Four draw calls in total.
import * as THREE from 'three';

const WING = [[0.16, 0.75, 1.0], [1.0, 0.62, 0.16], [1.0, 0.22, 0.5]];     // west / centre / east
const wing = x => WING[x < -9.5 ? 0 : x > 9.5 ? 2 : 1];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function atlas(words) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 16; i++) {
    const x = (i % 2) * 512, y = (i >> 1) * 128, w = words[i % words.length];
    g.save(); g.beginPath(); g.rect(x + 4, y + 4, 504, 120); g.clip();
    if (w === '>>>') for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x + 40 + k * 76, y + 20); g.lineTo(x + 84 + k * 76, y + 64); g.lineTo(x + 40 + k * 76, y + 108); g.lineTo(x + 66 + k * 76, y + 108); g.lineTo(x + 110 + k * 76, y + 64); g.lineTo(x + 66 + k * 76, y + 20); g.fill(); }
    else if (w === '///') for (let k = -2; k < 12; k++) { g.beginPath(); g.moveTo(x + k * 56, y + 110); g.lineTo(x + k * 56 + 90, y + 18); g.lineTo(x + k * 56 + 118, y + 18); g.lineTo(x + k * 56 + 28, y + 110); g.fill(); }
    else { const [a, b] = w.split('|'); g.font = `700 ${b ? 84 : 100}px "Chakra Petch", sans-serif`; g.fillText(a, x + 256, y + (b ? 50 : 66), 480); if (b) { g.font = '600 26px "Chakra Petch", sans-serif'; g.fillText(b, x + 256, y + 104, 480); } }
    g.restore();
  }
  // wear: knock flecks and scratches out of the paint
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5200; i++) { g.globalAlpha = 0.25 + rnd() * 0.75; const s = rnd() * rnd() * 7; g.fillRect(rnd() * 1024, rnd() * 1024, s * (1 + rnd() * 3), s * 0.7); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

class Quads {
  constructor() { this.p = []; this.c = []; this.u = []; this.i = []; }
  add(a, b, c, d, cols, uv = [0, 0, 1, 1]) { const n = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (const k of cols) this.c.push(...k); this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  mesh(m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); const o = new THREE.Mesh(g, m); o.userData.noProbe = true; o.matrixAutoUpdate = false; return o; }
}
const strip = (q, a, b, w, n, col) => {   // a flat strip from a to b, `w` wide along the third axis, facing n
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], s = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], L = Math.hypot(...s) || 1, h = s.map(v => v / L * w / 2);
  q.add([a[0] - h[0], a[1] - h[1], a[2] - h[2]], [b[0] - h[0], b[1] - h[1], b[2] - h[2]], [b[0] + h[0], b[1] + h[1], b[2] + h[2]], [a[0] + h[0], a[1] + h[1], a[2] + h[2]], [col, col, col, col]);
};
const WORDS = { facility: ['A1', 'B2', 'LAB 01|CLEAN SUITS ONLY', 'SERVERS', '>>>', '///', 'C3', 'STORAGE', 'SEC-07|AUTHORISED ONLY', 'D4', 'ATRIUM', '>>>', 'E5', 'LAB 02|SAMPLE COLD CHAIN', '///', 'F6'], reactor: ['R1', 'COOLANT', '///', 'CORE|RADIATION AREA', '>>>', 'R2', 'TURBINE', '400 kV|KEEP CLEAR', 'R3', '///', 'VALVE 9', '>>>', 'R4', 'CTRL', 'PUMP 02', 'R5'], metro: ['LINE 3', 'PLATFORM 1', '>>>', 'EXIT', '///', 'P2', 'MIND THE GAP', 'LINE 5', '>>>', 'DEPOT', 'P1', 'TRACK 2|NO ENTRY', '///', 'TICKETS', 'EXIT', 'P3'] };

export function decorate(def, group, baked, quality) {
  seed = 7; const low = quality.level === 'low', boxes = def.boxes;
  const inside = (x, y, z, r = 0.1) => boxes.some(b => x > b.min[0] - r && x < b.max[0] + r && y > b.min[1] - r && y < b.max[1] + r && z > b.min[2] - r && z < b.max[2] + r);
  const leds = new Quads(), glow = new Quads(), paint = new Quads(), shafts = new Quads();
  // ---- door frames
  for (const b of boxes) {
    if (!b.lintel) continue;
    const sx = b.max[0] - b.min[0], sz = b.max[2] - b.min[2], alongX = sx > sz, cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, y = b.min[1], col = wing(cx).map(v => v * 2.6), dim = wing(cx).map(v => v * 0.2);
    for (const s of [-1, 1]) {
      const off = (alongX ? sz : sx) / 2 + 0.012;
      const P = (u, v) => alongX ? [cx + u, v, cz + s * off] : [cx + s * off, v, cz + u], n = alongX ? [0, 0, s] : [s, 0, 0], h = (alongX ? sx : sz) / 2;
      strip(leds, P(-h, y + 0.05), P(h, y + 0.05), 0.05, n, col); strip(leds, P(-h - 0.05, 0.9), P(-h - 0.05, y + 0.05), 0.05, n, col); strip(leds, P(h + 0.05, 0.9), P(h + 0.05, y + 0.05), 0.05, n, col);
      // soft light spilling onto the wall above and the floor in front (radial falloff from a texture)
      glow.add(P(-h - 1.1, y - 0.75), P(h + 1.1, y - 0.75), P(h + 1.1, y + 0.95), P(-h - 1.1, y + 0.95), [dim, dim, dim, dim]);
      const F = (u, d) => alongX ? [cx + u, 0.015, cz + s * (off + d)] : [cx + s * (off + d), 0.015, cz + u];
      glow.add(F(-h - 0.6, -1.5), F(h + 0.6, -1.5), F(h + 0.6, 1.9), F(-h - 0.6, 1.9), [dim, dim, dim, dim]);
    }
  }
  // ---- wall stencils: long clear stretches of wall with room to stand in front
  let k = 0;
  for (const b of boxes) {
    if (b.lintel || !/wall|brick|clad|tile/.test(b.mat) || b.max[1] - b.min[1] < 3 || b.min[1] > 0.5) continue;
    const sx = b.max[0] - b.min[0], sz = b.max[2] - b.min[2], alongX = sx > sz, len = alongX ? sx : sz; if (len < 3.4) continue;
    for (const s of [-1, 1]) for (let q = 0, m = Math.max(1, Math.floor(len / 9)); q < m; q++) {
      const u = (alongX ? b.min[0] : b.min[2]) + len * (q + 0.5) / m, f = alongX ? (s > 0 ? b.max[2] : b.min[2]) : (s > 0 ? b.max[0] : b.min[0]);
      const at = (d, y, du = 0) => alongX ? [u + du, y, f + s * d] : [f + s * d, y, u + du];
      if ([0.4, 1.2, 2.2].some(d => inside(...at(d, 1.9))) || inside(...at(0.3, 1.9, 1.1)) || inside(...at(0.3, 1.9, -1.1))) continue;
      if (rnd() < 0.18) continue; const i = k++ % 16, w = 1.15 + rnd() * 0.5, y = 1.95 + rnd() * 0.35, hh = w * 0.25, d = 0.014, uv = [(i % 2) * 0.5, 1 - ((i >> 1) + 1) / 8, (i % 2) * 0.5 + 0.5, 1 - (i >> 1) / 8];
      // left/right as read by someone facing the wall
      const r = (alongX ? s : -s) * w, c = i % 5 === 1 ? wing(b.min[0]).map(v => v * 0.75 + 0.12) : [0.74, 0.76, 0.76];
      paint.add(at(d, y - hh, -r), at(d, y - hh, r), at(d, y + hh, r), at(d, y + hh, -r), [c, c, c, c], uv);
    }
  }
  // ---- light shafts
  for (const d of def.deco || []) {
    if (d.type !== 'light' || (d.kind !== 'panel' && d.kind !== 'strip') || d.p[1] < 3) continue; if (low && d.kind !== 'strip') continue;
    const [x, y, z] = d.p, hx = d.size[0] / 2, hz = d.size[2] / 2, drop = d.kind === 'strip' ? 5.5 : 2.6, sp = d.kind === 'strip' ? 1.1 : 0.55, a = (d.color || [1, 1, 1]).map(v => v * (d.kind === 'strip' ? 0.036 : 0.03)), o = [0, 0, 0];
    const T = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]; for (let i = 0; i < 4; i++) { const p = T[i], q = T[(i + 1) % 4], e = v => [x + v[0] + Math.sign(v[0]) * sp, y - drop, z + v[1] + Math.sign(v[1]) * sp]; shafts.add([x + p[0], y, z + p[1]], [x + q[0], y, z + q[1]], e(q), e(p), [a, a, o, o]); }
  }
  const gt = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#777'); r.addColorStop(0.7, '#1c1c1c'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const add = o => ({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...o });
  group.add(leds.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  group.add(glow.mesh(new THREE.MeshBasicMaterial(add({ map: gt, polygonOffset: true, polygonOffsetFactor: -2 }))));
  if (shafts.p.length) group.add(shafts.mesh(new THREE.MeshBasicMaterial(add({}))));
  if (paint.p.length) group.add(paint.mesh(new THREE.MeshBasicMaterial({ map: atlas(WORDS[def.baked] || WORDS.facility), vertexColors: true, color: 0x8a8a8a, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide })));
  // ---- dust
  const n = low ? 160 : 420, pos = new Float32Array(n * 3), ph = new Float32Array(n), S = (def.size || 70) / 2;
  for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * Math.min(48, S * 1.6); pos[i * 3 + 1] = 0.3 + rnd() * 4.5; pos[i * 3 + 2] = (rnd() - .5) * S * 1.9; ph[i] = rnd() * 6.28; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 } }, vertexShader: 'attribute float ph; uniform float t, px; varying float a; void main(){ vec3 p = position + vec3(sin(t * 0.13 + ph) * 0.7, sin(t * 0.21 + ph * 2.0) * 0.35, cos(t * 0.11 + ph * 1.7) * 0.7); vec4 m = modelViewMatrix * vec4(p, 1.0); float d = -m.z; a = smoothstep(14.0, 5.0, d) * smoothstep(0.4, 1.4, d) * (0.6 + 0.4 * sin(t * 0.7 + ph * 3.0)); gl_PointSize = px * 16.0 / max(d, 0.6); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.75, 0.8, 0.85), smoothstep(0.5, 0.0, r) * a * 0.35); }' });
  const dust = new THREE.Points(g, dm); dust.frustumCulled = false; dust.userData.noProbe = true; dust.onBeforeRender = () => { dm.uniforms.t.value = performance.now() / 1000; }; group.add(dust);
}
