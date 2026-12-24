// 2D board looks. Each is drawn once into a picture: every square gets its own bit of grain or stone.
export const THEMES = {
  classic: { name: 'Classic', l: [235, 236, 208], d: [115, 149, 82], co: ['#ebecd0', '#739552'], kind: 'plain' }, walnut: { name: 'Walnut', l: [222, 184, 135], d: [126, 78, 46], co: ['#e3bd8b', '#7e4e2e'], kind: 'wood' },
  marble: { name: 'Marble', l: [226, 226, 228], d: [92, 104, 124], co: ['#e2e2e4', '#5c687c'], kind: 'stone' }, night: { name: 'Midnight', l: [138, 152, 186], d: [52, 60, 92], co: ['#8a98ba', '#343c5c'], kind: 'flat' },
  ocean: { name: 'Ocean', l: [214, 234, 240], d: [62, 128, 158], co: ['#d6eaf0', '#3e809e'], kind: 'plain', lock: 1 }, rosewood: { name: 'Rosewood', l: [232, 196, 164], d: [132, 52, 46], co: ['#e8c4a4', '#84342e'], kind: 'wood', lock: 1 }, frost: { name: 'Frost', l: [240, 246, 252], d: [128, 158, 196], co: ['#f0f6fc', '#809ec4'], kind: 'stone', lock: 1 },
};
const cache = {};
export function boardImage(id) {
  if (cache[id]) return cache[id]; const T = THEMES[id] || THEMES.classic, S = 128, c = document.createElement('canvas'); c.width = c.height = S * 8; const g = c.getContext('2d'); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, col = (a, k, al = 1) => `rgba(${a.map(v => Math.max(0, Math.min(255, v * k)) | 0)},${al})`;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const b = (x + y) % 2 ? T.d : T.l, k = T.kind === 'flat' || T.kind === 'plain' ? 1 : 0.95 + R() * 0.1; g.save(); g.beginPath(); g.rect(x * S, y * S, S, S); g.clip(); g.translate(x * S, y * S); g.fillStyle = col(b, k); g.fillRect(0, 0, S, S);
    if (T.kind === 'wood') { const c0 = R() * 200 - 40, bend = (R() - 0.5) * 26; for (let i = 0; i < 26; i++) { const p = i * 5.4 + R() * 4 - 4, w = 0.6 + R() * 2.2; g.strokeStyle = col(b, R() < 0.75 ? 0.80 : 1.12, 0.16 + R() * 0.26); g.lineWidth = w; g.beginPath(); g.moveTo(p, -2); g.bezierCurveTo(p + bend * Math.exp(-(((p - c0) / 40) ** 2)), S * 0.33, p - bend * 0.5, S * 0.66, p + (R() - 0.5) * 6, S + 2); g.stroke(); } }
    if (T.kind === 'stone') for (let i = 0; i < 5; i++) { g.strokeStyle = (x + y) % 2 ? `rgba(200,215,240,${0.05 + R() * 0.12})` : `rgba(90,96,112,${0.05 + R() * 0.13})`; g.lineWidth = 0.6 + R() * 2.4; g.beginPath(); let X = R() * S, Y = -4; g.moveTo(X, Y); for (let q = 0; q < 7; q++) { X += (R() - 0.5) * 60; Y += S / 6; g.lineTo(X, Y); } g.stroke(); }
    if (T.kind === 'plain') { g.restore(); continue; }
    const h = g.createLinearGradient(0, 0, S, S); h.addColorStop(0, 'rgba(255,255,255,.07)'); h.addColorStop(1, 'rgba(0,0,0,.09)'); g.fillStyle = h; g.fillRect(0, 0, S, S); if (T.kind !== 'flat') { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.5; g.strokeRect(0, 0, S, S); } g.restore();
  }
  return cache[id] = c.toDataURL('image/jpeg', 0.88);
}
