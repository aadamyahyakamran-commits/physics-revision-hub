import * as THREE from 'three';

const cache = {};
function make(key, w, h, draw, repeat = true) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.canvas = c;
  return (cache[key] = t);
}
const rnd = (a, b) => a + Math.random() * (b - a);
function noise(g, w, h, amt) {
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - .5) * amt; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
}

// ---- map surfaces
export const surf = {
  floor: (night) => make('floor' + night, 256, 256, (g, w, h) => {
    g.fillStyle = night ? '#2c3150' : '#8d939e'; g.fillRect(0, 0, w, h); noise(g, w, h, 18);
    g.strokeStyle = night ? '#2b3147' : '#7a808b'; g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, h - 3); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }),
  wall: (night) => make('wall' + night, 256, 256, (g, w, h) => {
    g.fillStyle = night ? '#262b3f' : '#c9ccd2'; g.fillRect(0, 0, w, h); noise(g, w, h, 14);
    g.fillStyle = night ? '#1d2132' : '#b3b7bf';
    for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 4);
    for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 4, h);
    g.fillStyle = night ? '#ff3df255' : '#00000014'; g.fillRect(0, h - 18, w, 6);
  }),
  metal: (night) => make('metal' + night, 128, 128, (g, w, h) => {
    g.fillStyle = night ? '#363c55' : '#5d6675'; g.fillRect(0, 0, w, h); noise(g, w, h, 22);
    g.fillStyle = '#00000030'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16, w, 2);
    g.fillStyle = '#ffffff22'; for (let x = 8; x < w; x += 40) for (let y = 8; y < h; y += 40) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }),
  crate: (night) => make('crate' + night, 128, 128, (g, w, h) => {
    g.fillStyle = night ? '#3f2f66' : '#d18b3a'; g.fillRect(0, 0, w, h); noise(g, w, h, 20);
    g.strokeStyle = night ? '#6a4fb0' : '#8e5a1f'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.lineWidth = 7; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke();
  }),
  windows: () => make('windows', 256, 256, (g, w, h) => {
    g.fillStyle = '#1a1c33'; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 32) for (let x = 8; x < w; x += 24) {
      const lit = Math.random() < 0.45;
      g.fillStyle = lit ? ['#ffd38a', '#8fe3ff', '#ff9bf0', '#fff1c9'][(Math.random() * 4) | 0] : '#262a48';
      g.fillRect(x, y, 14, 20);
    }
  }),
  stripe: () => make('stripe', 128, 32, (g, w, h) => {
    g.fillStyle = '#ffd400'; g.fillRect(0, 0, w, h); g.fillStyle = '#111';
    for (let x = -h; x < w; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.closePath(); g.fill(); }
  }),
};

// ---- weapon skins (each returns a canvas texture)
export function skinTexture(look) {
  return make('skin_' + look, 256, 256, (g, w, h) => {
    const L = {
      urban() { g.fillStyle = '#6f747c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = ['#4a4e55', '#9ea3ab', '#2f3237'][i % 3]; g.fillRect(rnd(0, w), rnd(0, h), rnd(20, 60), rnd(14, 40)); } },
      sand() { g.fillStyle = '#c8a873'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = ['#a7865a', '#e2c898'][i % 2]; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(14, 40), rnd(8, 22), rnd(0, 3), 0, 7); g.fill(); } },
      forest() { g.fillStyle = '#4c5d36'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = ['#2f3a22', '#6b7a45', '#3d2f1f'][i % 3]; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(12, 34), rnd(8, 24), rnd(0, 3), 0, 7); g.fill(); } },
      slate() { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3b4252'); gr.addColorStop(1, '#232733'); g.fillStyle = gr; g.fillRect(0, 0, w, h); noise(g, w, h, 10); },
      carbon() { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? '#1b1d22' : '#2c2f36'; g.fillRect(x, y, 8, 8); } g.fillStyle = '#ff3d5a'; g.fillRect(0, h * 0.45, w, 10); },
      tiger() { g.fillStyle = '#f08a24'; g.fillRect(0, 0, w, h); g.fillStyle = '#16110c'; for (let i = 0; i < 14; i++) { const x = i * 20 + rnd(-6, 6); g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + rnd(-30, 30), h / 2, x + rnd(-10, 10), h); g.lineTo(x + 8, h); g.quadraticCurveTo(x + rnd(-20, 20), h / 2, x + 10, 0); g.fill(); } },
      ice() { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e9fbff'); gr.addColorStop(1, '#6cc8ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; for (let i = 0; i < 18; i++) { g.beginPath(); let x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-40, 40); y += rnd(-40, 40); g.lineTo(x, y); } g.stroke(); } },
      circuit() { g.fillStyle = '#0d2b22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#38ffb0'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { let x = Math.round(rnd(0, w) / 16) * 16, y = Math.round(rnd(0, h) / 16) * 16; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { Math.random() < .5 ? x += rnd(-1, 1) > 0 ? 32 : -32 : y += rnd(-1, 1) > 0 ? 32 : -32; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#38ffb0'; g.fillRect(x - 3, y - 3, 6, 6); } },
      neongrid() { g.fillStyle = '#12002b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff3df2'; g.lineWidth = 3; for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } g.strokeStyle = '#36dcff'; for (let i = 0; i <= h; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } },
      lava() { g.fillStyle = '#1a0a07'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(10, 36); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.4, '#ff6a00'); gr.addColorStop(1, '#ff000000'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } },
      sakura() { g.fillStyle = '#fbe3ee'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.save(); g.translate(rnd(0, w), rnd(0, h)); g.rotate(rnd(0, 6)); g.fillStyle = ['#ff8fb8', '#ff5d95', '#ffd0e1'][i % 3]; for (let p = 0; p < 5; p++) { g.rotate(Math.PI * 2 / 5); g.beginPath(); g.ellipse(0, 7, 4, 8, 0, 0, 7); g.fill(); } g.restore(); } },
      galaxy() { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#120a3a'); gr.addColorStop(0.5, '#5a1a8c'); gr.addColorStop(1, '#0a2a5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(30, 80); const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, ['#ff6ad5aa', '#36dcffaa', '#c6ff2e66'][i % 3]); rg.addColorStop(1, '#0000'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); } g.fillStyle = '#fff'; for (let i = 0; i < 160; i++) g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2.5), rnd(1, 2.5)); },
      gold() { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.35, '#ffc531'); gr.addColorStop(0.7, '#b57d00'); gr.addColorStop(1, '#ffe48a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a5d0088'; g.lineWidth = 2; for (let i = 0; i < w; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 40, h); g.stroke(); } },
      prism() { for (let x = 0; x < w; x++) { g.fillStyle = `hsl(${x / w * 360},95%,60%)`; g.fillRect(x, 0, 1, h); } g.fillStyle = '#ffffff33'; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(rnd(0, w), 0); g.lineTo(rnd(0, w), h); g.lineTo(rnd(0, w), h); g.fill(); } },
      void() { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let r = 120; r > 4; r -= 6) { g.strokeStyle = `hsla(${270 + r},90%,${30 + (120 - r) / 3}%,0.8)`; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); } },
    };
    (L[look] || L.slate)();
  });
}
