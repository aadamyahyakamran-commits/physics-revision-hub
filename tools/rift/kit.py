"""Shared world builder: boxes and props with colours and painted surface layers, a lightmap for flat faces,
per-vertex light for props, collision boxes, and a packed file for the game."""
import numpy as np, ctypes, json, math, os
from PIL import Image
LIB = ctypes.CDLL('/home/claude/rw/bake.so'); f4 = np.ctypeslib.ndpointer(np.float32, flags='C')
LIB.setup.argtypes = [f4, f4, ctypes.c_int]; LIB.bake.argtypes = [f4, f4, ctypes.c_int, f4, f4, f4, f4, ctypes.c_int, ctypes.c_int, ctypes.c_float, ctypes.c_float, f4]
META = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/games/rift/world')
LAYERS = ['plain', 'plaster', 'brick', 'planks', 'pavers', 'grass', 'sand', 'rock', 'rooftile', 'metal', 'concrete', 'crate', 'dirt', 'stone', 'fabric', 'leaves']; LI = {n: i for i, n in enumerate(LAYERS)}
def hx(h): h = h.lstrip('#'); return (np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255) ** 2.2
def col(c): return hx(c) if isinstance(c, str) else np.asarray(c, float)
class World:
    def __init__(s, scale=.005): s.Q = []; s.M = []; s.B = []; s.scale = scale; s.rng = np.random.RandomState(7); s.density = 10
    # ---- collision
    def solid(s, a, b, mat='stone', **k): s.B.append(dict(min=[round(float(x), 3) for x in a], max=[round(float(x), 3) for x in b], mat=mat, **k))
    # ---- flat faces with a lightmap. p: 4 corners counter-clockwise seen from outside
    def quad(s, p, c, layer='plain', d=1.0, gloss=0, glow=0, two=False): s.Q.append((np.asarray(p, float), col(c), LI[layer], d, gloss, glow))
    def box(s, a, b, c, layer='plain', top=None, toplayer=None, skip='', d=1.0, dt=None, solid=True, gloss=0, mat='stone', glow=0, **k):
        x0, y0, z0 = a; x1, y1, z1 = b; F = {'+x': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], '-x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], '+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], '-z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], '+y': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], '-y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]}
        for n, p in F.items():
            if n in skip.split(): continue
            t = n == '+y'; s.quad(p, top if t and top is not None else c, (toplayer or layer) if t else layer, (dt if dt is not None else d) if t else d, gloss, glow)
        if solid: k.pop('uvbox', 0); s.solid(a, b, mat, **k)
    # ---- props: any mesh, lit at its corners
    def mesh(s, V, F, c, layer='plain', gloss=0, glow=0, smooth=.6, n=None, ambient=0, layercol=None): s.M.append(dict(V=np.asarray(V, float), F=[np.asarray(f, int) for f in F], c=c, l=LI[layer], g=gloss, e=glow, s=smooth, N=n, amb=ambient))
    def lathe(s, c, prof, col_, n=10, layer='plain', gloss=0, glow=0, smooth=.6, sx=1, sz=1, rot=0, cap=True):
        x, y, z = c; V = []; F = []
        for r, h in prof:
            for i in range(n): t = i / n * 2 * math.pi + rot; V.append((x + math.cos(t) * r * sx, y + h, z - math.sin(t) * r * sz))
        for k in range(len(prof) - 1):
            for i in range(n): a = k * n + i; b = k * n + (i + 1) % n; F.append((a, b, b + n, a + n))
        if cap and prof[-1][0] > .001: F.append(tuple((len(prof) - 1) * n + i for i in range(n)))
        s.mesh(V, F, col_, layer, gloss, glow, smooth)
    def slab(s, V8, c, layer='plain', gloss=0, glow=0): V = np.asarray(V8, float); s.mesh(V, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], c, layer, gloss, glow, .95)
    def obox(s, c, size, yaw=0, colr='#fff', layer='plain', gloss=0, glow=0, pitch=0, roll=0):      # turned box, no collision
        h = np.array(size) / 2; P = np.array([(-1, -1, 1), (1, -1, 1), (1, -1, -1), (-1, -1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)]) * h; cy, sy = math.cos(yaw), math.sin(yaw); cp, sp = math.cos(pitch), math.sin(pitch); cr, sr = math.cos(roll), math.sin(roll)
        R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]]); s.slab(P @ R.T + np.array(c), colr, layer, gloss, glow)
    def blob(s, c, r, colr, jit=.18, n=9, m=6, sq=(1, 1, 1), layer='leaves', lo=-1.0, seed=None, dark=.55):      # lumpy ball for bushes and tree tops, darker underneath
        rg = np.random.RandomState(s.rng.randint(1 << 30) if seed is None else abs(int(seed))); V = []; F = []
        for j in range(m + 1):
            v = lo + (1 - lo) * j / m if lo > -.99 else -math.cos(math.pi * j / m); w = math.sqrt(max(0, 1 - v * v)); q = 1 if w < 1e-4 else n
            for i in range(n): t = (i + .5 * (j % 2)) / n * 2 * math.pi; k = 1 + (rg.rand() - .5) * 2 * jit * (w > 1e-4); V.append((c[0] + math.cos(t) * w * r * sq[0] * k, c[1] + v * r * sq[1] * k, c[2] - math.sin(t) * w * r * sq[2] * k))
        for j in range(m):
            for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [(a, b, b + n), (a, b + n, a + n)] if j % 2 else [(a, b, a + n), (b, b + n, a + n)]
        C = col(colr); y0, y1 = c[1] - r * sq[1], c[1] + r * sq[1]; s.mesh(V, F, lambda p, k_: C * (dark + (1.25 - dark) * max(0, min(1, (p[1] - y0) / (y1 - y0)))), layer, 0, 0, .1)
    # ---------------------------------------------------------------- output
    def finish(s, out, name, sun, sunc, skyt, skyh, lm=(2048, 1024), ns=16, nh=100, maxd=60, chunk=None, extra_tris=None, vscale=1, meta=None, quality=88):
        sun = np.asarray(sun, float); sun = sun / np.linalg.norm(sun); W, H = lm; Q = s.Q
        # props to flat triangles
        PV, PN, PC, PL, PG, PT = [], [], [], [], [], []
        for m in s.M:
            V = m['V']; tr = []; fi = []
            for k, f in enumerate(m['F']):
                for i in range(1, len(f) - 1): tr.append((f[0], f[i], f[i + 1])); fi.append(k)
            tr = np.array(tr); a = V[tr]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-9; tr, fn, ar, fi = tr[ok], fn[ok] / ar[ok][:, None], ar[ok], np.array(fi)[ok]
            vn = np.zeros_like(V); [np.add.at(vn, tr[:, j], fn * ar[:, None]) for j in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); cn = vn[tr]; bad = np.einsum('ijk,ik->ij', cn, fn) < m['s']; cn = np.where(bad[..., None], fn[:, None], cn); P = V[tr]
            c = m['c']; Cc = np.array([[c(p, k) for p in t] for t, k in zip(P, fi)]) if callable(c) else np.broadcast_to(col(c), P.shape); PV.append(P.reshape(-1, 3)); PN.append(cn.reshape(-1, 3)); PC.append(Cc.reshape(-1, 3)); PL.append(np.full(len(P) * 3, m['l'])); PG.append(np.full(len(P) * 3, (128 + m['e'] * 127) if m['e'] else m['g'] * 127)); PT.append(P)
        # ray scene
        qt = np.concatenate([np.stack([p[[0, 1, 2]], p[[0, 2, 3]]]) for p, *_ in Q]); qa = np.repeat(np.array([q[1] for q in Q]), 2, 0); TT = [qt]; AA = [qa]
        if PT: TT.append(np.concatenate(PT)); AA.append(np.concatenate([c.reshape(-1, 3, 3).mean(1) for c in PC]))
        if extra_tris is not None: TT.append(extra_tris[0]); AA.append(extra_tris[1])
        tri = np.concatenate(TT).astype(np.float32); alb = np.concatenate(AA).astype(np.float32); LIB.setup(np.ascontiguousarray(tri.reshape(-1, 9)), np.ascontiguousarray(alb), len(tri))
        def light(P, N, ns=ns, nh=nh, eps=.012):
            o = np.zeros((len(P), 3), np.float32); LIB.bake(np.ascontiguousarray(P, np.float32), np.ascontiguousarray(N, np.float32), len(P), np.asarray(sun, np.float32), np.asarray(sunc, np.float32), np.asarray(skyt, np.float32), np.asarray(skyh, np.float32), ns, nh, maxd, eps, o); return o
        s.light = light
        # pack the charts, shrinking the density until they fit
        E = [(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[3] - p[0])) for p, *_ in Q]; dens = s.density
        while True:
            sz = [(max(2, int(math.ceil(e[0] * dens * q[3])) + 1), max(2, int(math.ceil(e[1] * dens * q[3])) + 1)) for e, q in zip(E, Q)]; order = sorted(range(len(Q)), key=lambda i: -min(sz[i])); x = y = hgt = 0; pos = [None] * len(Q); ok = True
            for i in order:
                w, h = sz[i]; r = h > w; w, h = (h, w) if r else (w, h)
                if w + 2 > W: ok = False; break
                if x + w + 2 > W: x = 0; y += hgt; hgt = 0
                if y + h + 2 > H: ok = False; break
                pos[i] = (x + 1, y + 1, r); x += w + 2; hgt = max(hgt, h + 2)
            if ok: break
            dens *= .96
        print(name, 'quads', len(Q), 'density %.1f/m' % dens, 'prop tris', sum(len(t) for t in PT), 'boxes', len(s.B))
        SP, SN, SI = [], [], []; UV = np.zeros((len(Q), 4, 2))
        for i, (p, *_ ) in enumerate(Q):
            w, h = sz[i]; x, y, r = pos[i]; n = np.cross(p[1] - p[0], p[3] - p[0]); n /= np.linalg.norm(n); u = (np.arange(w) + .5) / w; v = (np.arange(h) + .5) / h; u = np.clip((np.arange(w)) / (w - 1), .004, .996); v = np.clip(np.arange(h) / (h - 1), .004, .996); U, Vv = np.meshgrid(u, v)
            P = p[0] + (p[1] - p[0]) * U[..., None] + (p[3] - p[0]) * Vv[..., None]; X, Y = np.meshgrid(np.arange(w), np.arange(h)); ix, iy = (x + Y, y + X) if r else (x + X, y + Y); SP.append(P.reshape(-1, 3)); SN.append(np.broadcast_to(n, (w * h, 3))); SI.append((iy * W + ix).ravel()); c = [(0, 0), (w - 1, 0), (w - 1, h - 1), (0, h - 1)]; UV[i] = [((x + (b if r else a) + .5) / W, (y + (a if r else b) + .5) / H) for a, b in c]
        SP, SN, SI = map(np.concatenate, (SP, SN, SI)); L = light(SP, SN); img = np.zeros((H * W, 3), np.float32); own = np.zeros(H * W, bool); img[SI] = L; own[SI] = True; img = img.reshape(H, W, 3); own = own.reshape(H, W)
        for _ in range(3):      # bleed into the gutters
            acc = np.zeros_like(img); cnt = np.zeros((H, W, 1), np.float32)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): o2 = np.roll(own, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * o2[..., None]; cnt += o2[..., None]
            m = ~own & (cnt[..., 0] > 0); img[m] = (acc / np.maximum(cnt, 1))[m]; own |= m
        s.enc = lambda a: np.clip(np.sqrt(np.clip(a, 0, 4) / 4) * 255 + .5, 0, 255).astype(np.uint8); Image.fromarray(s.enc(img)).save(f'{out}/{name}_lm.webp', quality=quality, method=6)
        # vertices: quads then props
        qn = np.array([np.cross(p[1] - p[0], p[3] - p[0]) for p, *_ in Q]); qn /= np.linalg.norm(qn, axis=1, keepdims=True); P = np.concatenate([q[0] for q in Q]); Nn = np.repeat(qn, 4, 0); Cc = np.repeat(np.array([q[1] for q in Q]), 4, 0); La = np.repeat([q[2] for q in Q], 4); Gl = np.repeat([(128 + q[5] * 127) if q[5] else q[4] * 127 for q in Q], 4); LL = UV.reshape(-1, 2); LV = np.tile([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)], (len(Q), 1)).astype(float); f = np.arange(len(Q))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3]); idx = f.reshape(-1, 3)
        if PV:
            v = np.concatenate(PV); n = np.concatenate(PN); lv = light(v, n, 24, 144, .03); b = len(P); P = np.r_[P, v]; Nn = np.r_[Nn, n]; Cc = np.r_[Cc, np.concatenate(PC)]; La = np.r_[La, np.concatenate(PL)]; Gl = np.r_[Gl, np.concatenate(PG)]; LL = np.r_[LL, np.full((len(v), 2), -1.)]; LV = np.r_[LV, lv]; idx = np.r_[idx, b + np.arange(len(v)).reshape(-1, 3)]
        s.write(out, name, P, Nn, Cc, La, Gl, LL, LV, idx, chunk, meta or {})
    def write(s, out, name, P, N, C, La, G, LL, LV, idx, chunk, meta):
        vl = LL[:, 0] < 0; lu = np.where(vl[:, None], 0, np.round(LL * 65535)).astype(int); e = np.where(vl[:, None], s.enc(LV), LV * 255).astype(int); rec = np.c_[np.round(P / s.scale), La, np.round(N * 127), np.clip(G, 0, 255).round(), np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255), np.where(vl, 255, 0), lu, e, np.zeros(len(P))].astype(np.int64); cen = P[idx].mean(1); chunks = []
        key = np.zeros(len(idx), int) if not chunk else (np.floor(cen[:, 0] / chunk).astype(int) + 100) * 1000 + np.floor(cen[:, 2] / chunk).astype(int) + 100; VB = []; IB = []; vo = io = 0
        for k in np.unique(key):
            t = idx[key == k]; u, inv = np.unique(rec[t.ravel()], axis=0, return_inverse=True); inv = inv.ravel(); ptr = 0
            _, first = np.unique(inv, return_index=True); order = inv[np.sort(first)]; m = np.zeros(len(u), int); m[order] = np.arange(len(order)); u = u[order]; inv = m[inv]; bb = np.r_[P[t].reshape(-1, 3).min(0), P[t].reshape(-1, 3).max(0)]; VB.append(u); IB.append(inv); chunks.append([vo, len(u), io, len(inv), *np.round(bb, 2).tolist()]); vo += len(u); io += len(inv)
        V = np.concatenate(VB); I = np.concatenate(IB); big = max(c[1] for c in chunks) > 65535
        buf = V[:, 0:4].astype('<i2').tobytes() + V[:, 4:7].astype(np.int8).view(np.uint8).reshape(-1, 3).tobytes() if False else b''.join([V[:, 0:4].astype('<i2').tobytes(), np.c_[V[:, 4:7].astype(np.int8).view(np.uint8), V[:, 7].astype(np.uint8)].astype(np.uint8).tobytes(), V[:, 8:12].astype(np.uint8).tobytes(), V[:, 12:14].astype('<u2').tobytes(), V[:, 14:18].astype(np.uint8).tobytes()]); buf += I.astype('<u4' if big else '<u2').tobytes()
        open(f'{out}/{name}.bin', 'wb').write(buf); json.dump(dict(verts=len(V), index=len(I), wide=bool(big), scale=s.scale, chunks=chunks, boxes=[[*b['min'], *b['max'], ['stone', 'wood', 'metal', 'glass', 'fabric', 'rock'].index(b['mat']) if b['mat'] in ('stone', 'wood', 'metal', 'glass', 'fabric', 'rock') else 0, (1 if b.get('nonav') else 0) | (2 if b.get('stair') else 0) | (4 if b.get('noclimb') else 0)] for b in s.B], **meta), open(f'{META}/{name}.json', 'w'), separators=(',', ':')); print(name, 'verts', len(V), 'tris', len(I) // 3, 'chunks', len(chunks), 'file', len(buf) // 1024, 'KB')
# ---------------------------------------------------------------- painted surface layers, tileable, mid grey = no change
def paint(out):
    n = 256; rg = np.random.RandomState(5); yy, xx = np.mgrid[0:n, 0:n] / n
    def noise(f, seed=0, oc=4, sx=1, sy=1):
        o = np.zeros((n, n)); a = 1; t = 0
        for k in range(oc):
            fx, fy = max(1, int(f * sx)) << k, max(1, int(f * sy)) << k; g = np.random.RandomState(seed * 31 + k).rand(fy, fx); x = xx * fx; y = yy * fy; xi, yi = x.astype(int), y.astype(int); u, v = x - xi, y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); G = lambda b, c: g[(yi + b) % fy, (xi + c) % fx]; o += a * ((G(0, 0) * (1 - u) + G(0, 1) * u) * (1 - v) + (G(1, 0) * (1 - u) + G(1, 1) * u) * v); t += a; a *= .5
        return o / t
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); T = {}; g3 = lambda a: np.repeat(a[..., None], 3, 2)
    T['plain'] = g3(np.full((n, n), .5)); T['plaster'] = g3(.5 + (noise(4, 1) - .5) * .075 + (noise(24, 2, 2) - .5) * .04 - .018 * ss(.62, .72, noise(3, 9)) )
    def cells(rows, cols, off, gap, seed, var=.10, bev=.035):
        r = yy * rows; ri = r.astype(int); c = xx * cols + (ri % 2) * off; ci = c.astype(int) % cols; fy = r - ri; fx = c - np.floor(c); d = np.minimum(np.minimum(fx, 1 - fx) / cols, np.minimum(fy, 1 - fy) / rows); v = np.random.RandomState(seed).rand(rows, cols)[ri % rows, ci]; e = ss(gap * .4, gap, d); hi = (ss(gap, gap + bev * .3, np.minimum(fy / rows, 1)) ) * 0; edge = np.where((fy / rows < gap + .012) & (d > gap * .6), .07, 0) - np.where((1 - fy) / rows < gap + .012, .05, 0) * (d > gap * .6); return .5 + (v - .5) * 2 * var - (1 - e) * .17 + edge, v
    b, _ = cells(8, 4, .5, .010, 3); T['brick'] = g3(b + (noise(16, 4) - .5) * .10); p, _ = cells(4, 4, 0, .007, 5, .045); T['pavers'] = g3(p + (noise(10, 6) - .5) * .05); st, _ = cells(4, 2, .5, .009, 8, .05); T['stone'] = g3(st + (noise(9, 7) - .5) * .06)
    r = yy * 6; ri = r.astype(int); fy = r - ri; v = np.random.RandomState(9).rand(6)[ri]; T['planks'] = g3(.5 + (v - .5) * .2 + (noise(3, 10, 4, 1, 14) - .5) * .18 - .2 * (1 - ss(.0, .06, np.minimum(fy, 1 - fy))) + .05 * (fy < .16))
    gr = noise(26, 11, 3, 1, .45); T['grass'] = np.stack([.46 + (gr - .5) * .32, .5 + (gr - .5) * .36, .42 + (gr - .5) * .2], -1) + (noise(3, 12, 2)[..., None] - .5) * .12; T['sand'] = g3(.5 + (noise(5, 13) - .5) * .10 + np.sin((yy * 9 + noise(3, 14, 2) * 1.2) * 2 * math.pi) * .025)
    rk = noise(5, 15, 5); T['rock'] = g3(.5 + (np.abs(rk - .5) * 2 - .22) * .30 + (noise(3, 16, 2) - .5) * .10); T['rooftile'] = None; r = yy * 6; ri = r.astype(int); fy = r - ri; c = xx * 8 + (ri % 2) * .5; fx = c - np.floor(c); v = np.random.RandomState(17).rand(6, 8)[ri, np.floor(c).astype(int) % 8]; T['rooftile'] = g3(.5 + (v - .5) * .16 + .12 * np.sin(fx * math.pi) - .08 - .24 * (1 - ss(0, .16, 1 - fy)) + .06 * fy)
    T['metal'] = g3(.5 + .11 * np.sign(np.sin(xx * 16 * math.pi)) * ss(0, .4, np.abs(np.sin(xx * 16 * math.pi))) + (noise(5, 18) - .5) * .07); T['concrete'] = g3(.5 + (noise(5, 19, 5) - .5) * .14 - .10 * ((yy < .008) | (xx < .008)))
    fr_ = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); r = yy * 5; ri = r.astype(int); fy = r - ri; dg = np.abs((xx - yy)); inn = .47 + (np.random.RandomState(20).rand(5)[ri] - .5) * .12 - .17 * (1 - ss(0, .07, np.minimum(fy, 1 - fy))); T['crate'] = g3(np.where(fr_ < .12, .60 - .22 * (fr_ > .108) - .1 * (fr_ < .008), np.where(dg < .075, .58 - .2 * (dg > .063), inn)) + (noise(3, 21, 4, 1, 10) - .5) * .10)
    T['dirt'] = g3(.5 + (noise(7, 22, 5) - .5) * .26 + .12 * ss(.72, .8, noise(20, 23, 1))); T['fabric'] = g3(.5 + .03 * np.sin(xx * 128 * math.pi) * np.sin(yy * 128 * math.pi) + (noise(4, 24) - .5) * .08); lf = noise(12, 25, 3); T['leaves'] = np.stack([.5 + (lf - .5) * .28, .5 + (lf - .5) * .30, .5 + (lf - .5) * .15], -1)
    im = np.concatenate([np.clip(T[k], 0, 1) for k in LAYERS]); Image.fromarray((im * 255).astype(np.uint8)).save(f'{out}/surf.webp', quality=86, method=6); print('surf', os.path.getsize(f'{out}/surf.webp') // 1024, 'KB')
def sky(out, name, top, mid, hor, seed=2, cloud=.55, sun=None, tint=([.62, .70, .84], [1.12, 1.08, 1.02])):      # painted sky dome
    W, H = 1536, 512; rg = np.random.RandomState(seed); yy, xx = np.mgrid[0:H, 0:W]; el = (1 - yy / (H - 1)) * (math.pi / 2 + .12) - .12; az = xx / W * 2 * math.pi; t = np.clip(el / (math.pi / 2), 0, 1); a = np.clip(t / .32, 0, 1)[..., None]; b = np.clip((t - .32) / .68, 0, 1)[..., None]; a = a * a * (3 - 2 * a); im = (col(hor) * (1 - a) + col(mid) * a) * (1 - b) + col(top) * b
    def nz(fx, fy, s, oc=5):
        o = 0; am = 1; tt = 0
        for k in range(oc):
            X, Y = fx << k, fy << k; g = np.random.RandomState(s + k).rand(Y + 2, X); x = xx / W * X; y = yy / H * Y; xi, yi = x.astype(int), y.astype(int); u, v = x - xi, y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); o = o + am * ((g[yi, xi % X] * (1 - u) + g[yi, (xi + 1) % X] * u) * (1 - v) + (g[yi + 1, xi % X] * (1 - u) + g[yi + 1, (xi + 1) % X] * u) * v); tt += am; am *= .52
        return o / tt
    d = nz(9, 9, seed * 100); d2 = np.roll(d, 7, 0); band = np.exp(-((t - .26) / .17) ** 2) * .16 + np.exp(-((t - .62) / .25) ** 2) * .04; k = np.clip((d + band - (1 - cloud * .82)) / .075, 0, 1); k = k * k * (3 - 2 * k); sh = np.clip((d - d2) * 9 + .55, 0, 1)[..., None]; cc = np.array(tint[0]) * (1 - sh) + np.array(tint[1]) * sh; k = (k * np.clip((t - .015) / .07, 0, 1) * .93)[..., None]; im = im * (1 - k) + cc * k
    if sun is not None: s_ = np.asarray(sun, float); s_ /= np.linalg.norm(s_); D = np.cos(el) * np.cos(az) * s_[0] + np.sin(el) * s_[1] + np.cos(el) * np.sin(az) * s_[2]; im = im + (np.clip((D - .9988) / .0004, 0, 1)[..., None] * 1.5 + (np.exp((D - 1) * 60) * .35 + np.exp((D - 1) * 9) * .16)[..., None] * np.array([1, .9, .7]))
    Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{out}/{name}_sky.webp', quality=88, method=6)
