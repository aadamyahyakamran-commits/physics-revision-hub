// The lap as numbers. Stations sit about 2 m apart; s is distance round the lap, lat is metres to the
// left of the centre line. Built by tools/gp/track.py.
export class Track {
  constructor(j) {
    Object.assign(this, { L: j.len, n: j.n, ds: j.ds, corners: j.corners, drs: j.drs, det: j.det, sect: j.sect, ideal: j.lap });
    const f = k => Float32Array.from(j[k]); this.x = f('x'); this.z = f('y').map(v => -v); this.y = f('z'); this.w = f('w'); this.rl = f('rl'); this.rr = f('rr'); this.kl = f('kl'); this.kr = f('kr'); this.bank = f('bank'); this.e = f('e'); this.v = f('v'); this.k = f('k');
    const n = this.n; this.tx = new Float32Array(n); this.tz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i + n - 1) % n, dx = this.x[a] - this.x[b], dz = this.z[a] - this.z[b], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
    // the racing line in world space, its direction and its bend
    this.lx = new Float32Array(n); this.lz = new Float32Array(n); this.lk = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.lx[i] = this.x[i] + this.tz[i] * this.e[i]; this.lz[i] = this.z[i] - this.tx[i] * this.e[i]; }
    for (let i = 0; i < n; i++) { const a = (i + n - 2) % n, b = (i + 2) % n, h0 = Math.atan2(this.lx[i] - this.lx[a], this.lz[i] - this.lz[a]), h1 = Math.atan2(this.lx[b] - this.lx[i], this.lz[b] - this.lz[i]); let d = h1 - h0; d -= Math.round(d / 6.283185) * 6.283185; this.lk[i] = d / (2 * this.ds); }
  }
  wrap(s) { return ((s % this.L) + this.L) % this.L; }
  // signed way round from a to b, the short way
  gap(a, b) { let d = b - a; d -= Math.round(d / this.L) * this.L; return d; }
  get(arr, s) { const f = this.wrap(s) / this.ds, i = Math.floor(f) % this.n, t = f - Math.floor(f); return arr[i] + (arr[(i + 1) % this.n] - arr[i]) * t; }
  // where (x, z) is on the lap, starting from a guess
  locate(x, z, hint, out) {
    const n = this.n; let i = hint | 0, bd = 1e12, bi = i;
    if (hint == null || hint < 0) { for (let k = 0; k < n; k++) { const d = (x - this.x[k]) ** 2 + (z - this.z[k]) ** 2; if (d < bd) { bd = d; bi = k; } } }
    else for (let k = -12; k <= 12; k++) { const q = (i + k + n) % n, d = (x - this.x[q]) ** 2 + (z - this.z[q]) ** 2; if (d < bd) { bd = d; bi = q; } }
    const tx = this.tx[bi], tz = this.tz[bi], dx = x - this.x[bi], dz = z - this.z[bi], al = dx * tx + dz * tz;
    out.i = bi; out.s = this.wrap(bi * this.ds + al); out.lat = dx * tz - dz * tx; return out;
  }
  pos(s, lat, out = {}) { const tx = this.get(this.tx, s), tz = this.get(this.tz, s); out.x = this.get(this.x, s) + tz * lat; out.z = this.get(this.z, s) - tx * lat; out.y = this.height(s, lat); out.h = Math.atan2(tx, tz); return out; }
  height(s, lat) {
    const w = this.get(this.w, s), b = this.get(this.bank, s), a = Math.abs(lat); let y = this.get(this.y, s) - b * Math.max(-w - 3, Math.min(w + 3, lat));
    if (a <= w) y -= 0.0175 * (1 - Math.cos(a / w * Math.PI)); else { y -= 0.035; const k = this.get(lat > 0 ? this.kl : this.kr, s), d = a - w; if (d < 1.05) y += k * 0.055 * d / 1.05; else if (d < 1.75) y += k * (0.055 - 0.045 * (d - 1.05) / 0.7); y -= 0.005 * d; }
    return y;
  }
  wall(s, side) { return this.get(this.w, s) + this.get(side > 0 ? this.rl : this.rr, s); }
}
