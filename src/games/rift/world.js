// Collision, ray casts and bot navigation over the map's boxes.
const GROUND = { min: [0, -99, 0], max: [0, -99, 0], mat: 'ground' };
export class World {
  constructor(boxes, def) {
    this.def = def; this.hf = def.hf || null; this.waterY = def.waterY;
    this.static = boxes;
    this.dynamic = []; // barrier walls etc: {min,max,until,team}
    this.smokes = [];  // {p:[x,y,z], r, until}
    // Flat arrays + an integer grid: no strings, Sets or closures per query. This runs thousands of
    // times a second and has to stay cheap on devices where Chrome's JIT is switched off.
    const n = boxes.length, bb = this.bb = new Float64Array(n * 6);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    boxes.forEach((b, i) => { bb.set(b.min, i * 6); bb.set(b.max, i * 6 + 3); x0 = Math.min(x0, b.min[0]); z0 = Math.min(z0, b.min[2]); x1 = Math.max(x1, b.max[0]); z1 = Math.max(z1, b.max[2]); });
    const c = this.cell = 3;
    this.gx = Math.floor(x0 / c); this.gz = Math.floor(z0 / c);
    this.gw = Math.floor(x1 / c) - this.gx + 1; this.gh = Math.floor(z1 / c) - this.gz + 1;
    const lists = Array.from({ length: this.gw * this.gh }, () => []);
    for (let i = 0; i < n; i++) {
      const o = i * 6;
      for (let x = Math.floor(bb[o] / c) - this.gx; x <= Math.floor(bb[o + 3] / c) - this.gx; x++)
        for (let z = Math.floor(bb[o + 2] / c) - this.gz; z <= Math.floor(bb[o + 5] / c) - this.gz; z++) lists[z * this.gw + x].push(i);
    }
    this.start = new Int32Array(lists.length + 1); this.items = new Int32Array(lists.reduce((k, l) => k + l.length, 0));
    let k = 0; lists.forEach((l, i) => { this.start[i] = k; for (const v of l) this.items[k++] = v; }); this.start[lists.length] = k;
    this.glass = new Uint8Array(n); boxes.forEach((b, i) => { if (b.mat === 'glass') this.glass[i] = 1; });
    this.off = new Uint8Array(n); this.panel = []; boxes.forEach((b, i) => { if (b.panel !== undefined) this.panel[b.panel] = i; });      // panels can be switched off when they break
    this.stamp = new Uint32Array(n); this.q = 0;
  }
  overlaps(min, max) { return this.overlap6(min[0], min[1], min[2], max[0], max[1], max[2]); }
  overlap6(x0, y0, z0, x1, y1, z1) {
    const c = this.cell, bb = this.bb, gw = this.gw, start = this.start, items = this.items;
    let cx0 = Math.floor(x0 / c) - this.gx, cx1 = Math.floor(x1 / c) - this.gx, cz0 = Math.floor(z0 / c) - this.gz, cz1 = Math.floor(z1 / c) - this.gz;
    if (cx0 < 0) cx0 = 0; if (cz0 < 0) cz0 = 0; if (cx1 >= gw) cx1 = gw - 1; if (cz1 >= this.gh) cz1 = this.gh - 1;
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const g = cz * gw + cx;
      for (let k = start[g], e = start[g + 1]; k < e; k++) {
        const o = items[k] * 6;
        if (y0 < bb[o + 4] && y1 > bb[o + 1] && x0 < bb[o + 3] && x1 > bb[o] && z0 < bb[o + 5] && z1 > bb[o + 2] && !this.off[items[k]]) return this.static[items[k]];
      }
    }
    for (const b of this.dynamic) if (x0 < b.max[0] && x1 > b.min[0] && y0 < b.max[1] && y1 > b.min[1] && z0 < b.max[2] && z1 > b.min[2]) return b;
    return null;
  }
  // ray vs boxes: walks the grid cells along the ray and stops at the first cell that holds the hit.
  // returns {t, n:[...], box} or null
  ray(o, d, maxT = 500, ignoreGlass = false) {
    const c = this.cell, bb = this.bb, gw = this.gw, gh = this.gh, stamp = this.stamp, start = this.start, items = this.items;
    const q = ++this.q, ox = o[0], oy = o[1], oz = o[2], dx = d[0], dy = d[1], dz = d[2];
    const ix = Math.abs(dx) < 1e-9 ? 0 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 0 : 1 / dy, iz = Math.abs(dz) < 1e-9 ? 0 : 1 / dz;
    let bt = maxT, bi = -1, bax = -1;
    // clip the ray to the grid
    const X0 = this.gx * c, X1 = (this.gx + gw) * c, Z0 = this.gz * c, Z1 = (this.gz + gh) * c;
    let t0 = 0, t1 = maxT;
    if (ix) { const a = (X0 - ox) * ix, b = (X1 - ox) * ix; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (ox < X0 || ox > X1) t1 = -1;
    if (iz) { const a = (Z0 - oz) * iz, b = (Z1 - oz) * iz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } else if (oz < Z0 || oz > Z1) t1 = -1;
    if (t0 <= t1) {
      const e = t0 + 1e-6;
      let cx = Math.floor((ox + dx * e) / c) - this.gx, cz = Math.floor((oz + dz * e) / c) - this.gz;
      cx = cx < 0 ? 0 : cx >= gw ? gw - 1 : cx; cz = cz < 0 ? 0 : cz >= gh ? gh - 1 : cz;
      const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
      let nx = ix ? ((cx + this.gx + (sx > 0 ? 1 : 0)) * c - ox) * ix : 1e18, nz = iz ? ((cz + this.gz + (sz > 0 ? 1 : 0)) * c - oz) * iz : 1e18;
      const ddx = ix ? Math.abs(c * ix) : 1e18, ddz = iz ? Math.abs(c * iz) : 1e18;
      for (;;) {
        const g = cz * gw + cx;
        for (let k = start[g], en = start[g + 1]; k < en; k++) {
          const i = items[k]; if (stamp[i] === q) continue; stamp[i] = q;
          if (ignoreGlass && this.glass[i]) continue;
          const b = i * 6; let a0 = 0, a1 = bt, ax = -1, u, v;
          if (ix) { u = (bb[b] - ox) * ix; v = (bb[b + 3] - ox) * ix; if (u > v) { const w = u; u = v; v = w; } if (u > a0) { a0 = u; ax = 0; } if (v < a1) a1 = v; if (a0 > a1) continue; } else if (ox < bb[b] || ox > bb[b + 3]) continue;
          if (iz) { u = (bb[b + 2] - oz) * iz; v = (bb[b + 5] - oz) * iz; if (u > v) { const w = u; u = v; v = w; } if (u > a0) { a0 = u; ax = 2; } if (v < a1) a1 = v; if (a0 > a1) continue; } else if (oz < bb[b + 2] || oz > bb[b + 5]) continue;
          if (iy) { u = (bb[b + 1] - oy) * iy; v = (bb[b + 4] - oy) * iy; if (u > v) { const w = u; u = v; v = w; } if (u > a0) { a0 = u; ax = 1; } if (v < a1) a1 = v; if (a0 > a1) continue; } else if (oy < bb[b + 1] || oy > bb[b + 4]) continue;
          if (ax >= 0 && a0 < bt && !this.off[i]) { bt = a0; bi = i; bax = ax; }
        }
        const tn = nx < nz ? nx : nz;
        if (tn > t1 || bt <= tn) break;
        if (nx < nz) { cx += sx; nx += ddx; if (cx < 0 || cx >= gw) break; } else { cz += sz; nz += ddz; if (cz < 0 || cz >= gh) break; }
      }
    }
    let best = null;
    if (bi >= 0) { const n = [0, 0, 0]; n[bax] = (bax === 0 ? dx : bax === 1 ? dy : dz) > 0 ? -1 : 1; best = { t: bt, n, box: this.static[bi] }; }
    if (this.hf) { const t = this.hf.ray(o, d, best ? best.t : maxT); if (t !== null && (!best || t < best.t)) { const n = this.hf.normal(o[0] + d[0] * t, o[2] + d[2] * t); best = { t, n: [n[0], n[1], n[2]], box: GROUND }; } }
    for (const b of this.dynamic) {
      let tmin = 0, tmax = best ? best.t : maxT, nAxis = -1, nSign = 0, hit = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < b.min[a] || o[a] > b.max[a]) { hit = false; break; } continue; }
        let u = (b.min[a] - o[a]) / d[a], v = (b.max[a] - o[a]) / d[a], sg = -1;
        if (u > v) { const w = u; u = v; v = w; sg = 1; }
        if (u > tmin) { tmin = u; nAxis = a; nSign = sg; }
        if (v < tmax) tmax = v;
        if (tmin > tmax) { hit = false; break; }
      }
      if (hit && nAxis >= 0) { const n = [0, 0, 0]; n[nAxis] = nSign; best = { t: tmin, n, box: b }; }
    }
    return best;
  }
  smokeBlocks(o, p) {
    const now = performance.now() / 1000;
    for (const s of this.smokes) {
      if (s.until < now) continue;
      // segment-sphere test
      const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
      const L = Math.hypot(...d);
      const u = d.map(v => v / L);
      const oc = [s.p[0] - o[0], s.p[1] - o[1], s.p[2] - o[2]];
      const t = Math.max(0, Math.min(L, oc[0] * u[0] + oc[1] * u[1] + oc[2] * u[2]));
      const q = [o[0] + u[0] * t - s.p[0], o[1] + u[1] * t - s.p[1], o[2] + u[2] * t - s.p[2]];
      if (Math.hypot(...q) < s.r) return true;
    }
    return false;
  }
  los(a, b) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], L = Math.sqrt(x * x + y * y + z * z) || 1e-6;
    if (this.ray(a, [x / L, y / L, z / L], L - 0.1)) return false;
    return !this.smokes.length || !this.smokeBlocks(a, b);
  }

  // ---------- navigation graph
  // the island ships with its walking map: a grid of cells with the neighbours you can reach, plus door and stair points
  ground(x, z) { const h = this.hf.at(x, z), w = this.waterY - 0.95; return h > w ? h : w; }      // deep water is waded, never swum
  loadNav(m) {
    if (this.def.navCache) { Object.assign(this, this.def.navCache); return this.nodes; } const { n, g: G, x, l } = m, b = Uint8Array.from(atob(m.m), c => c.charCodeAt(0)), half = m.half ?? this.hf.half, at = (X, Z) => this.hf ? this.hf.at(X, Z) : 0, id = new Int32Array(n * n).fill(-1), nodes = [], D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], g = new Map();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (b[j * n + i]) { const X = -half + (i + 0.5) * G, Z = -half + (j + 0.5) * G; id[j * n + i] = nodes.length; nodes.push({ p: [X, at(X, Z), Z], n: [] }); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = b[j * n + i], a = id[j * n + i]; if (a < 0) continue; for (let k = 0; k < 8; k++) if (v >> k & 1) { const q = id[(j + D[k][1]) * n + i + D[k][0]]; if (q >= 0) nodes[a].n.push({ j: q, c: (k & 1 ? 1.4142 : 1) * G, jump: false }); } }
    const base = nodes.length, dist = (a, c) => Math.hypot(a[0] - c[0], (a[1] - c[1]) * 2, a[2] - c[2]), join = (a, c) => { const w = dist(nodes[a].p, nodes[c].p); nodes[a].n.push({ j: c, c: w }); nodes[c].n.push({ j: a, c: w }); }; const T = this.hf ? 0 : 0.5; for (const p of x) nodes.push({ p, n: [], r: T, walk: true }); for (const [a, c] of l) join(base + a, base + c);
    const kf = p => `${Math.round(p[0] / G)},${Math.round(p[2] / G)}`; nodes.forEach((q, i) => { const k = kf(q.p); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
    const flagged = x.some(p => p[3]); for (let i = base; i < nodes.length; i++) { if (flagged && !x[i - base][3]) continue; const p = nodes[i].p, near = []; if (Math.abs(p[1] - at(p[0], p[2])) > 0.7) continue; const cx = Math.round(p[0] / G), cz = Math.round(p[2] / G); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (const q of g.get(`${cx + a},${cz + c}`) || []) if (q < base && this.clearWalk(p, nodes[q].p)) near.push(q); near.sort((a, c) => dist(nodes[a].p, p) - dist(nodes[c].p, p)); for (const q of near.slice(0, 4)) join(i, q); }
    this.navBase = base; this.nodes = nodes; this.navGrid = g; this.navS = G; this.def.navCache = { nodes, navGrid: g, navS: G, navBase: base }; return nodes;
  }
  clearWalk(a, b) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(L / 0.5); for (let i = 1; i < n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = Math.max(a[1] + (b[1] - a[1]) * t, this.hf ? this.hf.at(x, z) : -99); if (this.overlap6(x - 0.4, y + 0.66, z - 0.4, x + 0.4, y + 1.7, z + 0.4)) return false; } return true; }
  buildNav() {
    if (this.def.nav) return this.loadNav(this.def.nav);
    const nodes = [];
    const S = this.def?.navStep || 2.2, R = 0.42, H = 1.8;
    const tops = this.static.filter(b => b.max[1] < 40 && !b.nonav);
    const seen = new Set();
    for (const b of tops) {
      const y = b.max[1];
      for (let x = Math.ceil(b.min[0] / S) * S; x <= b.max[0]; x += S)
        for (let z = Math.ceil(b.min[2] / S) * S; z <= b.max[2]; z += S) {
          const key = `${x.toFixed(1)},${z.toFixed(1)},${y.toFixed(1)}`;
          if (seen.has(key)) continue;
          if (this.overlaps([x - R, y + 0.05, z - R], [x + R, y + H, z + R])) continue;
          seen.add(key);
          nodes.push({ p: [x, y, z], n: [] });
        }
    }
    // stair steps get a node at their centre: grid points tend to straddle two steps and get rejected
    for (const b of tops) {
      if (!b.stair) continue;
      const x = (b.min[0] + b.max[0]) / 2, z = (b.min[2] + b.max[2]) / 2, y = b.max[1];
      if (this.overlaps([x - R, y + 0.05, z - R], [x + R, y + H, z + R])) continue;
      nodes.push({ p: [x, y, z], n: [] });
    }
    // grid by xz for neighbours
    const g = new Map();
    const kf = (x, z) => `${Math.round(x / S)},${Math.round(z / S)}`;
    nodes.forEach((n, i) => { const k = kf(n.p[0], n.p[2]); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
    nodes.forEach((n, i) => {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const l = g.get(`${Math.round(n.p[0] / S) + dx},${Math.round(n.p[2] / S) + dz}`);
        if (!l) continue;
        for (const j of l) {
          const m = nodes[j];
          const dy = m.p[1] - n.p[1];
          if (dy > 1.25 || dy < -4.5) continue;
          // clear path between (sample midpoint at the higher height)
          const my = Math.max(n.p[1], m.p[1]);
          const mx = (n.p[0] + m.p[0]) / 2, mz = (n.p[2] + m.p[2]) / 2;
          if (this.overlaps([mx - R, my + 0.6, mz - R], [mx + R, my + H, mz + R])) continue;
          n.n.push({ j, c: Math.hypot(m.p[0] - n.p[0], dy * 2, m.p[2] - n.p[2]), jump: dy > 0.6 });
        }
      }
    });
    // jump pads
    for (const pad of this.def.pads) {
      const a = this.nearestNode(nodes, pad.p), b = pad.to ? this.nearestNode(nodes, pad.to) : -1;
      if (a >= 0 && b >= 0) nodes[a].n.push({ j: b, c: 6, pad: true });
    }
    this.nodes = nodes;
    this.navGrid = g; this.navS = S;
    return nodes;
  }
  nearestNode(nodes, p, maxD = 6) {
    let best = -1, bd = maxD * maxD;
    if (this.navGrid) {
      const S = this.navS, cx = Math.round(p[0] / S), cz = Math.round(p[2] / S), R = Math.ceil(maxD / S);
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
        const l = this.navGrid.get(`${cx + dx},${cz + dz}`); if (!l) continue;
        for (const i of l) { const q = nodes[i].p; const d = (q[0] - p[0]) ** 2 + ((q[1] - p[1]) * 1.6) ** 2 + (q[2] - p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      return best;
    }
    for (let i = 0; i < nodes.length; i++) {
      const q = nodes[i].p;
      const d = (q[0] - p[0]) ** 2 + ((q[1] - p[1]) * 1.6) ** 2 + (q[2] - p[2]) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  // indoors the closest point can be behind a wall: take the closest one you can walk straight to
  nearClear(p) {
    const S = this.navS, cx = Math.round(p[0] / S), cz = Math.round(p[2] / S), l = []; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) for (const i of this.navGrid.get(`${cx + x},${cz + z}`) || []) { const q = this.nodes[i].p, d = (q[0] - p[0]) ** 2 + ((q[1] - p[1]) * 1.6) ** 2 + (q[2] - p[2]) ** 2; if (d < 14 && this.nodes[i].n.length) l.push([d, i]); }
    l.sort((a, b) => a[0] - b[0]); for (let k = 0; k < l.length && k < 14; k++) { const q = this.nodes[l[k][1]].p, h = [q[0] - p[0], 0, q[2] - p[2]], L = Math.hypot(h[0], h[2]); if (L < 0.3 || !this.ray([p[0], p[1] + 0.9, p[2]], [h[0] / L, 0, h[2] / L], L)) return l[k][1]; } for (let k = 0; k < l.length && k < 14; k++) { const q = this.nodes[l[k][1]].p, h = [q[0] - p[0], 0, q[2] - p[2]], L = Math.hypot(h[0], h[2]) || 1; if (!this.ray([p[0], p[1] + 1.5, p[2]], [h[0] / L, 0, h[2] / L], L)) return l[k][1]; } return l.length ? l[0][1] : this.nearestNode(this.nodes, p, 12);
  }
  path(from, to) {
    const nodes = this.nodes;
    const near = this.def.indoor ? p => this.nearClear(p) : null, a = near ? near(from) : this.nearestNode(nodes, from), b = near ? near(to) : this.nearestNode(nodes, to, 12);
    if (a < 0 || b < 0) return null;
    const N = nodes.length;
    const g = this._g ||= new Float32Array(N), came = this._came ||= new Int32Array(N), stamp = this._stamp ||= new Uint32Array(N);
    const run = (this._run = (this._run || 0) + 1);
    const bp = nodes[b].p;
    const h = i => { const p = nodes[i].p; const x = p[0] - bp[0], y = p[1] - bp[1], z = p[2] - bp[2]; return Math.sqrt(x * x + y * y + z * z); };
    // binary heap in two flat arrays
    const HF = this._hf ||= new Float32Array(16384), HI = this._hi ||= new Int32Array(16384); let hn = 0;
    const push = (f, i) => { if (hn >= 16383) return; let k = hn++; while (k > 0) { const q = (k - 1) >> 1; if (HF[q] <= f) break; HF[k] = HF[q]; HI[k] = HI[q]; k = q; } HF[k] = f; HI[k] = i; };
    stamp[a] = run; g[a] = 0; came[a] = -1; push(h(a), a);
    let iter = 0;
    while (hn && iter++ < 5000) {
      const f = HF[0], cur = HI[0], lf = HF[--hn], li = HI[hn];
      if (hn) { let k = 0; for (;;) { let l = 2 * k + 1; if (l >= hn) break; if (l + 1 < hn && HF[l + 1] < HF[l]) l++; if (HF[l] >= lf) break; HF[k] = HF[l]; HI[k] = HI[l]; k = l; } HF[k] = lf; HI[k] = li; }
      if (f - h(cur) > g[cur] + 1e-3) continue;
      if (cur === b) {
        const out = []; let c = b;
        while (c !== -1) { out.push(nodes[c]); c = came[c]; }
        return out.reverse();
      }
      for (const e of nodes[cur].n) {
        const ng = g[cur] + e.c;
        if (stamp[e.j] !== run || ng < g[e.j]) { stamp[e.j] = run; g[e.j] = ng; came[e.j] = cur; push(ng + h(e.j), e.j); }
      }
    }
    return null;
  }
  randomNode(filter) {
    const n = this.nodes;
    for (let k = 0; k < 30; k++) { const c = n[(Math.random() * n.length) | 0]; if (!filter || filter(c)) return c; }
    return n[(Math.random() * n.length) | 0];
  }
}
