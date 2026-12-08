// Collision, ray casts and bot navigation over the map's boxes.
export class World {
  constructor(boxes, def) {
    this.def = def;
    this.static = boxes;
    this.dynamic = []; // barrier walls etc: {min,max,until,team}
    this.smokes = [];  // {p:[x,y,z], r, until}
    // spatial grid for faster queries
    this.cell = 8;
    this.grid = new Map();
    boxes.forEach((b, i) => this.forCells(b.min, b.max, k => { if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(b); }));
  }
  forCells(min, max, fn) {
    const c = this.cell;
    for (let x = Math.floor(min[0] / c); x <= Math.floor(max[0] / c); x++)
      for (let z = Math.floor(min[2] / c); z <= Math.floor(max[2] / c); z++) fn(x + ',' + z);
  }
  near(min, max) {
    const set = new Set();
    this.forCells(min, max, k => { const l = this.grid.get(k); if (l) for (const b of l) set.add(b); });
    for (const d of this.dynamic) set.add(d);
    return set;
  }
  overlaps(min, max) {
    for (const b of this.near(min, max)) {
      if (min[0] < b.max[0] && max[0] > b.min[0] && min[1] < b.max[1] && max[1] > b.min[1] && min[2] < b.max[2] && max[2] > b.min[2]) return b;
    }
    return null;
  }
  // ray vs boxes (slab test). returns {t, n:[...], box} or null
  ray(o, d, maxT = 500, ignoreGlass = false) {
    let best = null;
    const end = [o[0] + d[0] * maxT, o[1] + d[1] * maxT, o[2] + d[2] * maxT];
    const cand = maxT < 200 ? this.near([Math.min(o[0], end[0]), 0, Math.min(o[2], end[2])], [Math.max(o[0], end[0]), 0, Math.max(o[2], end[2])]) : [...this.static, ...this.dynamic];
    for (const b of cand) {
      if (ignoreGlass && b.mat === 'glass') continue;
      let tmin = 0, tmax = maxT, nAxis = -1, nSign = 0;
      let hit = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) { if (o[a] < b.min[a] || o[a] > b.max[a]) { hit = false; break; } continue; }
        let t1 = (b.min[a] - o[a]) / d[a], t2 = (b.max[a] - o[a]) / d[a], s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; nAxis = a; nSign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { hit = false; break; }
      }
      if (hit && nAxis >= 0 && (!best || tmin < best.t)) { const n = [0, 0, 0]; n[nAxis] = nSign; best = { t: tmin, n, box: b }; }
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
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(...d);
    const hit = this.ray(a, d.map(v => v / L), L - 0.1);
    if (hit) return false;
    return !this.smokeBlocks(a, b);
  }

  // ---------- navigation graph
  buildNav() {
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
  path(from, to) {
    const nodes = this.nodes;
    const a = this.nearestNode(nodes, from), b = this.nearestNode(nodes, to, 12);
    if (a < 0 || b < 0) return null;
    const N = nodes.length;
    const g = this._g ||= new Float32Array(N), came = this._came ||= new Int32Array(N), stamp = this._stamp ||= new Uint32Array(N);
    const run = (this._run = (this._run || 0) + 1);
    const bp = nodes[b].p;
    const h = i => { const p = nodes[i].p; return Math.hypot(p[0] - bp[0], p[1] - bp[1], p[2] - bp[2]); };
    // binary heap of [f, i]
    const heap = [];
    const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const pk = (k - 1) >> 1; if (heap[pk][0] <= heap[k][0]) break; [heap[pk], heap[k]] = [heap[k], heap[pk]]; k = pk; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    stamp[a] = run; g[a] = 0; came[a] = -1; push(h(a), a);
    let iter = 0;
    while (heap.length && iter++ < 3000) {
      const [f, cur] = pop();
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
