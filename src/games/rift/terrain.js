// Terrain heights (2 m grid, two triangles a cell) shared by drawing, walking, bullets and bots.
export class HeightField {
  constructor(m) { this.n = m.n; this.s = m.s; this.half = m.half; const b = Uint8Array.from(atob(m.h), c => c.charCodeAt(0)), i = new Int16Array(b.buffer); this.h = new Float32Array(i.length); let mx = -1e9; for (let k = 0; k < i.length; k++) { const v = i[k] / 100; this.h[k] = v; if (v > mx) mx = v; } this.max = mx; this._n = [0, 1, 0]; }
  at(x, z) {
    const n = this.n; let u = (x + this.half) / this.s, v = (z + this.half) / this.s; if (u < 0) u = 0; else if (u > n - 1.001) u = n - 1.001; if (v < 0) v = 0; else if (v > n - 1.001) v = n - 1.001;
    const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * n + i, h = this.h, a = h[k], d = h[k + n + 1]; if (f > g) { const b = h[k + 1]; return a + (b - a) * f + (d - b) * g; } const c = h[k + n]; return a + (c - a) * g + (d - c) * f;
  }
  normal(x, z) { const e = 0.6, a = (this.at(x + e, z) - this.at(x - e, z)) / (2 * e), b = (this.at(x, z + e) - this.at(x, z - e)) / (2 * e), l = 1 / Math.sqrt(a * a + b * b + 1), n = this._n; n[0] = -a * l; n[1] = l; n[2] = -b * l; return n; }
  // march: the ground never climbs steeper than about 60 degrees, so the clearance gives a safe step
  ray(o, d, max) {
    if (o[1] > this.max && d[1] >= 0) return null; let t = o[1] > this.max && d[1] < 0 ? (this.max - o[1]) / d[1] : 0, pt = t; const ho = Math.sqrt(d[0] * d[0] + d[2] * d[2]) * 1.3 - d[1]; if (ho <= 1e-4) return null;
    for (let k = 0; k < 90 && t < max; k++) {
      const y = o[1] + d[1] * t; if (y > this.max && d[1] >= 0) return null; const c = y - this.at(o[0] + d[0] * t, o[2] + d[2] * t);
      if (c <= 0.004) { if (t === 0) return null; let a = pt, b = t; for (let q = 0; q < 6; q++) { const m = (a + b) / 2; if (o[1] + d[1] * m > this.at(o[0] + d[0] * m, o[2] + d[2] * m)) a = m; else b = m; } return b; }
      pt = t; t += Math.max(0.12, c / ho * 0.92);
    }
    return null;
  }
}
