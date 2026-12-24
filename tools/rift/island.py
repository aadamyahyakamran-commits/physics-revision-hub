"""The Royale island: terrain, places, houses you can walk into, loot spots and a walking map for bots."""
from props import *
import base64
OUT = '/home/claude/prh/public/rift'; w = World(.006); w.density = 7; N, S = 129, 2.0; HALF = 128.; SUN = (.50, .72, .48); WATER = 0.0; rg = np.random.RandomState(11)
def nz(x, z, f, seed, oc=4):      # smooth value noise over the map, 0..1
    o = 0; a = 1; t = 0
    for k in range(oc):
        n = int(f * 2 ** k) + 3; g = np.random.RandomState(seed * 17 + k).rand(n + 1, n + 1); u = np.clip((x / HALF + 1) / 2, 0, .9999) * (n - 1); v = np.clip((z / HALF + 1) / 2, 0, .9999) * (n - 1); i, j = u.astype(int), v.astype(int); fu, fv = u - i, v - j; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv); o = o + a * ((g[j, i] * (1 - fu) + g[j, i + 1] * fu) * (1 - fv) + (g[j + 1, i] * (1 - fu) + g[j + 1, i + 1] * fu) * fv); t += a; a *= .5
    return o / t
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
PL = dict(town=(-8, 8, 40, 3.2, 'Marble Square'), docks=(24, 88, 27, 1.5, 'Rustwater Docks'), farm=(-78, 24, 27, 4.2, 'Windmill Farm'), peak=(62, -56, 15, 21., 'Signal Peak'), camp=(-48, -66, 20, 7.5, 'Pine Camp'), shacks=(92, 30, 22, 1.7, 'Sunny Shacks'), fort=(10, -90, 19, 8.5, 'Old Fort'), h1=(-38, 74, 11, 3.6, ''), h2=(50, -6, 11, 5.4, ''), h3=(-92, -26, 11, 5.6, ''), h4=(56, 58, 11, 3.0, ''))
ROADS = [('town', 'docks'), ('town', 'farm'), ('town', 'h2'), ('h2', 'peak'), ('town', 'camp'), ('camp', 'fort'), ('h2', 'shacks'), ('town', 'fort'), ('farm', 'h3'), ('town', 'h1'), ('docks', 'h4'), ('h4', 'shacks'), ('camp', 'h3')]
gx = np.linspace(-HALF, HALF, N); X, Z = np.meshgrid(gx, gx)
def roadd(x, z):
    d = np.full(np.shape(x), 1e9)
    for a, b in ROADS: ax, az = PL[a][:2]; bx, bz = PL[b][:2]; L = math.hypot(bx - ax, bz - az); ux, uz = (bx - ax) / L, (bz - az) / L; t = np.clip((x - ax) * ux + (z - az) * uz, 0, L); wob = np.sin(t / L * math.pi) * np.sin(t * .045 + ax) * 7; d = np.minimum(d, np.hypot(x - ax - ux * t + uz * wob, z - az - uz * t - ux * wob))
    return d
def height(x, z):
    r = np.hypot(x, z) + (nz(x, z, 5, 1, 3) - .5) * 44; edge = 1 - ss(88, 121, r); h = -5 + 9 * edge + (nz(x, z, 6, 2) - .5) * 6.5 * edge; d = np.hypot(x - 62, z + 56); h = h + 19 * (1 - ss(6, 46, d)) * (.86 + .3 * nz(x, z, 9, 3, 3)); h = h + 6 * (1 - ss(10, 48, np.hypot(x + 50, z + 72))) + 5.5 * (1 - ss(8, 40, np.hypot(x - 8, z + 92)))
    for k, (px, pz, pr, ph, _) in PL.items(): m = 1 - ss(pr * .82, pr * 1.55, np.hypot(x - px, z - pz)); h = h * (1 - m) + ph * m
    return h
H = height(X, Z); rd = roadd(X, Z)
for _ in range(3):      # roads cut a smoother line
    B = H.copy(); B[1:-1, 1:-1] = (H[:-2, 1:-1] + H[2:, 1:-1] + H[1:-1, :-2] + H[1:-1, 2:] + H[1:-1, 1:-1] * 2) / 6; m = (1 - ss(1.5, 6, rd)) * .9; H = H * (1 - m) + B * m
H = np.round(H, 2); H[H < -5] = -5
def at(x, z):
    u, v = (x + HALF) / S, (z + HALF) / S; i, j = min(N - 2, max(0, int(u))), min(N - 2, max(0, int(v))); f, g = u - i, v - j; a, b, c, d = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]; return a + (b - a) * f + (d - b) * g if f > g else a + (c - a) * g + (d - c) * f
def slope(x, z): return math.hypot(at(x + 1.5, z) - at(x - 1.5, z), at(x, z + 1.5) - at(x, z - 1.5)) / 3
ROOFS = []; used = []; LOOT = []; CHEST = []; NAV = []; LINK = []; INST = []; clear = lambda x, z, r: all(math.hypot(x - a, z - b) > r + c for a, b, c in used)
def node(x, y, z): NAV.append([round(x, 2), round(y, 2), round(z, 2)]); return len(NAV) - 1
def link(*a): LINK.extend([p, q] for p, q in zip(a, a[1:]))
def loot(x, y, z): LOOT.append([round(x, 2), round(y, 2), round(z, 2)])
def chest(x, y, z, yaw=0): CHEST.append([round(x, 2), round(y, 2), round(z, 2), yaw])
# ---------------------------------------------------------------- houses
def wallrun(ax, f, a, b, y0, y1, holes, c, ci, out, layer, t=.2, base=None):      # one wall with openings. ax 'x': wall runs along x at z=f. out: which way is outside (+1/-1)
    cuts = sorted(set([a, b] + [q for h in holes for q in h[:2]])); lo, hi = (f - t / 2, f + t / 2)
    def piece(u0, u1, v0, v1):
        if u1 - u0 < .02 or v1 - v0 < .02: return
        A, B = ((u0, v0, lo), (u1, v1, hi)) if ax == 'x' else ((lo, v0, u0), (hi, v1, u1)); w.solid(A, B, 'wood' if layer == 'planks' else 'stone', nonav=1); x0, yy0, z0 = A; x1, yy1, z1 = B
        F = {'+x': [(x1, yy0, z1), (x1, yy0, z0), (x1, yy1, z0), (x1, yy1, z1)], '-x': [(x0, yy0, z0), (x0, yy0, z1), (x0, yy1, z1), (x0, yy1, z0)], '+z': [(x0, yy0, z1), (x1, yy0, z1), (x1, yy1, z1), (x0, yy1, z1)], '-z': [(x1, yy0, z0), (x0, yy0, z0), (x0, yy1, z0), (x1, yy1, z0)], '+y': [(x0, yy1, z1), (x1, yy1, z1), (x1, yy1, z0), (x0, yy1, z0)], '-y': [(x0, yy0, z0), (x1, yy0, z0), (x1, yy0, z1), (x0, yy0, z1)]}
        o = ('+' if out > 0 else '-') + ('z' if ax == 'x' else 'x'); n = ('-' if out > 0 else '+') + ('z' if ax == 'x' else 'x'); w.quad(F[o], c, layer); w.quad(F[n], ci, 'plaster', .8)
        for k in F:
            if k in (o, n): continue
            e = {'+x': u1, '-x': u0, '+z': u1, '-z': u0}.get(k)
            if k[1] == 'y' and ((k == '+y' and v1 >= y1 - .01) or (k == '-y' and v0 <= y0 + .01)): continue
            if k[1] != 'y' and (abs(e - a) < .01 or abs(e - b) < .01): pass
            elif k[1] != 'y' and not any(abs(e - q) < .01 for h in holes for q in h[:2]): continue
            w.quad(F[k], '#fbf7ee', 'plaster', .5)
    for u0, u1 in zip(cuts, cuts[1:]):
        hs = [h for h in holes if h[0] <= u0 + .01 and h[1] >= u1 - .01]
        if not hs: piece(u0, u1, y0, y1)
        else: h = hs[0]; piece(u0, u1, y0, h[2]); piece(u0, u1, h[3], y1)
def frame(ax, f, h, out, door=False, shut=None):      # trim round an opening
    u0, u1, v0, v1 = h; t = .09; d = .16; P = lambda u, y, o: (u, y, f + o) if ax == 'x' else (f + o, y, u)
    def bar(a, b, c, e): p, q = P(a, c, out * .06), P(b, e, out * (.06 + d * .5 + .06)); w.box(tuple(min(m, n) for m, n in zip(p, q)), tuple(max(m, n) for m, n in zip(p, q)), '#fbf7ee', 'plain', solid=False, d=.4)
    bar(u0 - t, u0, v0 - (0 if door else t), v1 + t); bar(u1, u1 + t, v0 - (0 if door else t), v1 + t); bar(u0, u1, v1, v1 + t)
    if not door: bar(u0 - t * 1.6, u1 + t * 1.6, v0 - t * 1.4, v0)
    if shut:
        for a, b in ((u0 - .55, u0 - .1), (u1 + .1, u1 + .55)): p, q = P(a, v0 - .05, out * .1), P(b, v1 + .05, out * .16); w.box(tuple(min(m, n) for m, n in zip(p, q)), tuple(max(m, n) for m, n in zip(p, q)), shut, 'planks', solid=False, d=.5)
def house(cx, cz, W, D, floors=1, c='#f3e2cf', roof='#c8653f', acc='#2f8f95', door='+z', layer='plaster', hf=2.9, y=None, inside='#efe6d6', flat=False, furn=True, wide=1.3, back=True, chests=1, roofl='rooftile'):
    y = at(cx, cz) if y is None else y; x0, x1, z0, z1 = cx - W / 2, cx + W / 2, cz - D / 2, cz + D / 2; fy = y + .22; used.append((cx, cz, math.hypot(W, D) / 2 + 1.2)); ROOFS.append((x0, z0, x1, z1, '#d8ccb8' if flat else roof)); r = np.random.RandomState(int(abs(cx * 7 + cz * 13)) + 3)
    w.box((x0 - .15, y - 1.6, z0 - .15), (x1 + .15, fy, z1 + .15), '#b9a893', 'stone', top='#b98a5c', toplayer='planks', skip='-y', d=.8, dt=1.0); sides = {'+z': ('x', z1 - .1, x0, x1, 1), '-z': ('x', z0 + .1, x0, x1, -1), '+x': ('z', x1 - .1, z0, z1, 1), '-x': ('z', x0 + .1, z0, z1, -1)}; opp = {'+z': '-z', '-z': '+z', '+x': '-x', '-x': '+x'}; doors = {door: .0}
    if back: doors[opp[door]] = .0
    outn = {}
    stair = floors > 1; sx0, sx1, sz0, sz1 = x0 + .25, x0 + 1.45, z0 + .5, z0 + .5 + 3.5      # stairs run along the -x wall, up towards +z
    for fl in range(floors):
        b, t = fy + fl * hf, fy + (fl + 1) * hf - (.0 if fl == floors - 1 else .0)
        for k, (ax, f, a, e, o) in sides.items():
            hs = []; L = e - a; mid = (a + e) / 2
            if fl == 0 and k in doors: dw = wide; hs.append((mid - dw / 2, mid + dw / 2, b - .01, b + 2.25, 'd'))
            n = max(1, int(L / 3.0))
            for i in range(n):
                u = a + (i + .5) * L / n
                if any(abs(u - (h[0] + h[1]) / 2) < 1.75 for h in hs) or (stair and k == '-x' and u < sz1 + .8 and fl == 0) or r.rand() < .12: continue
                hs.append((u - .55, u + .55, b + .95, b + 2.15, 'w'))
            hs.sort(); wallrun(ax, f, a, e, b, t, hs, c, inside, o, layer)
            for h in hs: frame(ax, f, h[:4], o, h[4] == 'd', acc if h[4] == 'w' and r.rand() < .75 else None)
        if fl < floors - 1:      # upper floor with a stairwell
            ty = t; th = .18
            for q in ((sx1 + .1, z0 + .2, x1 - .2, z1 - .2), (x0 + .2, sz1 + .0, sx1 + .1, z1 - .2)): w.box((q[0], ty - th, q[1]), (q[2], ty, q[3]), '#e6dccb', 'plaster', top='#b98a5c', toplayer='planks', d=.8, mat='wood', nonav=1)
            n = 11
            for i in range(n): sy = b + (ty - b) * (i + 1) / n; w.box((sx0, sy - .28, sz0 + (sz1 - sz0) * i / n), (sx1, sy, sz0 + (sz1 - sz0) * (i + 1) / n), '#c79a6a', 'planks', d=.6, mat='wood', stair=1)
            w.box((sx1 + .1, ty, sz0 + .2), (sx1 + .16, ty + .85, sz1 - 0), '#fbf7ee', 'planks', d=.4, mat='wood', nonav=1)
    ry = fy + floors * hf
    if flat:
        w.box((x0 - .1, ry - .05, z0 - .1), (x1 + .1, ry + .15, z1 + .1), '#efe6d6', 'plaster', top='#d8ccb8', toplayer='concrete', d=.6, nonav=1)
        for q in ((x0 - .1, z0 - .1, x1 + .1, z0 + .15), (x0 - .1, z1 - .15, x1 + .1, z1 + .1), (x0 - .1, z0 + .15, x0 + .15, z1 - .15), (x1 - .15, z0 + .15, x1 + .1, z1 - .15)): w.box((q[0], ry + .15, q[1]), (q[2], ry + .6, q[3]), '#fbf7ee', 'plaster', d=.5, nonav=1)
    else:
        al = W >= D; rh = min(W, D) * .30; o = .5; a, b, e, d = x0 - o, z0 - o, x1 + o, z1 + o; lo = ry - .12; st = 5
        if al: m = cz; Q = [[(a, lo, d), (e, lo, d), (e, ry + rh, m), (a, ry + rh, m)], [(e, lo, b), (a, lo, b), (a, ry + rh, m), (e, ry + rh, m)]]; [w.mesh([(x, ry, z0), (x, ry, z1), (x, ry + rh * .93, m)], [(0, 1, 2) if s > 0 else (0, 2, 1), (0, 2, 1) if s > 0 else (0, 1, 2)][:1], c, layer) for x, s in ((x1, -1), (x0, 1))]; [w.mesh([(x, ry, z0), (x, ry, z1), (x, ry + rh * .93, m)], [(0, 2, 1) if s < 0 else (0, 1, 2)], c, layer) for x, s in ((x1, -1), (x0, 1))]
        else: m = cx; Q = [[(e, lo, d), (e, lo, b), (m, ry + rh, b), (m, ry + rh, d)], [(a, lo, b), (a, lo, d), (m, ry + rh, d), (m, ry + rh, b)]]; [w.mesh([(x0, ry, z), (x1, ry, z), (m, ry + rh * .93, z)], [(0, 1, 2) if s > 0 else (0, 2, 1)], c, layer) for z, s in ((z1, 1), (z0, -1))]
        for q in Q: w.quad(q, roof, roofl, .55); w.quad([np.array(p) - [0, .1, 0] for p in q[::-1]], '#d8bf9c', 'planks', .4)
        for i in range(st):      # the roof you can stand on is a few steps
            f0 = i / st; h0 = ry + rh * f0; h1 = ry + rh * (i + 1) / st - .05
            if al: k0 = (d - m) * (1 - f0); w.solid((a, h0 - .1, m - k0), (e, h1, m + k0), 'stone', nonav=1)
            else: k0 = (e - m) * (1 - f0); w.solid((m - k0, h0 - .1, b), (m + k0, h1, d), 'stone', nonav=1)
        px, pz = (x1 - 1.4, cz - D * .2) if al else (cx + W * .2, z0 + 1.4); w.box((px - .35, ry, pz - .35), (px + .35, ry + rh + .75, pz + .35), '#b86a50', 'brick', d=.5, solid=False)
    # inside: something to hide behind, loot, and the way in for bots
    if furn:
        w.box((x1 - 1.3, fy, z0 + .3), (x1 - .3, fy + .95, z0 + 2.2), '#a9764a', 'planks', top='#efe6d6', toplayer='plain', d=.6, mat='wood', nonav=1); tx, tz = cx + W * .16, cz + D * .1; w.box((tx - .7, fy + .66, tz - .45), (tx + .7, fy + .76, tz + .45), '#c08a52', 'planks', d=.6, mat='wood', nonav=1); [w.box((tx + a * .6 - .05, fy, tz + b * .35 - .05), (tx + a * .6 + .05, fy + .66, tz + b * .35 + .05), '#7a5236', solid=False, d=.4, skip='+y -y') for a in (1, -1) for b in (1, -1)]; w.obox((cx, fy + .012, cz), (2.6, .02, 1.8), 0, acc, 'fabric')
        if floors > 1: b2 = fy + hf; w.box((x1 - 1.6, b2, z1 - 2.5), (x1 - .3, b2 + .5, z1 - .4), '#fbf7ee', 'fabric', d=.7, mat='fabric', nonav=1); w.box((x1 - 1.6, b2 + .5, z1 - .9), (x1 - .3, b2 + .62, z1 - .4), acc, 'fabric', solid=False, d=.5); w.box((x1 - 1.65, b2, z1 - .4), (x1 - .25, b2 + 1.0, z1 - .3), '#a9764a', 'planks', d=.5, solid=False)
    ctr = node(cx, fy, cz); dn = {}
    for k in doors:
        ax, f, a, e, o = sides[k]; mid = (a + e) / 2; I = (mid, f - o * .9) if ax == 'x' else (f - o * .9, mid); O = (mid, f + o * 1.3) if ax == 'x' else (f + o * 1.3, mid); i_ = node(I[0], fy, I[1]); o_ = node(O[0], at(*O) if y - at(*O) < 1.2 else y, O[1]); link(o_, i_, ctr); dn[k] = o_
        s0, s1 = (min(y - .02, at(*O)), fy); 
        if fy - at(*O) > .5: q = (mid, f + o * .45) if ax == 'x' else (f + o * .45, mid); w.box((q[0] - .7, y - 1.6, q[1] - .3) if ax == 'x' else (q[0] - .3, y - 1.6, q[1] - .7), (q[0] + .7, fy - .22, q[1] + .3) if ax == 'x' else (q[0] + .3, fy - .22, q[1] + .7), '#cbbda6', 'stone', d=.5, stair=1)
    if floors > 1: b0 = node(sx1 + .7, fy, sz0 - .0 + .1) if 0 else node((sx0 + sx1) / 2, fy, sz0 - .15); mids = [node((sx0 + sx1) / 2, fy + hf * t, sz0 + (sz1 - sz0) * t) for t in (.3, .65)]; top = node((sx0 + sx1) / 2, fy + hf, sz1 + .6); up = node(cx + .6, fy + hf, cz + .4); br = node(sx1 + .8, fy, sz0 + .1); link(ctr, br, b0, *mids, top, up)
    pts = [(x1 - 2.0, z1 - .7), (x0 + 1.9, z1 - .8), (cx + .2, cz - D * .25)]; r.shuffle(pts); [loot(p[0], fy, p[1]) for p in pts[:2]]
    if floors > 1: loot(cx, fy + hf, cz + .2); chest(x1 - .8, fy + hf, z0 + .7, 0)
    if chests and (floors == 1 or r.rand() < .4): chest(x1 - .75, fy, z1 - .75 if floors == 1 else z1 - .7, math.pi)
    return fy
PAL = [('#f6f0e6', '#c8653f', '#2f8f95'), ('#f3e2cf', '#b5523a', '#3d6fa8'), ('#eec7a8', '#c8653f', '#5b8f55'), ('#e59a7b', '#8f4a3a', '#f3e6cf'), ('#f1d9a6', '#c8653f', '#d9603f'), ('#cfe3df', '#5a7486', '#2f8f95'), ('#d9e4f0', '#4f6f94', '#d9603f')]
def ph(i, *a, **k): c, r_, ac = PAL[i % 7]; return house(*a, c=c, roof=r_, acc=ac, **k)
# ---- Marble Square
ph(0, -32, -8, 10, 9, 2, door='+x'); ph(1, -33, 12, 9, 8, 1, door='+x'); ph(2, -30, 31, 10, 8, 2, door='+x'); ph(5, -8, -20, 13, 9, 2, door='+z'); ph(4, 15, -14, 9, 9, 2, door='-x'); ph(3, 17, 7, 10, 9, 1, door='-x', flat=True); ph(6, 15, 28, 10, 9, 2, door='-x'); ph(3, -8, 37, 10, 8, 1, door='-z')
y = 3.2; w.lathe((-8, y - .1, 8), [(2.6, 0), (2.6, .72), (2.75, .76), (2.75, .92), (2.3, .92), (2.3, .6)], '#efe6d6', 20, 'stone', cap=False); w.lathe((-8, y + .55, 8), [(2.32, 0), (.01, 0)], '#3fb2c9', 20, gloss=1, cap=False); w.lathe((-8, y + .4, 8), [(.5, 0), (.36, .6), (.3, 1.5), (1.05, 1.85), (1.1, 2.0), (.85, 1.96), (.2, 2.0), (.16, 2.7), (.32, 2.8), (.02, 3.3)], '#fbf7ee', 14, 'plaster'); w.solid((-10.2, y - .2, 6.2), (-5.8, y + .82, 9.8), 'stone', nonav=1); w.solid((-9.4, y - .2, 5.4), (-6.6, y + .82, 10.6), 'stone', nonav=1); w.solid((-8.5, y, 7.5), (-7.5, y + 3, 8.5), 'stone', nonav=1); used.append((-8, 8, 3.4))
def stall(x, z, c, ax='z', o=1):
    y = at(x, z); a, b = (1.5, .55) if ax == 'z' else (.55, 1.5); w.box((x - a, y - .2, z - b), (x + a, y + 1.0, z + b), WOOD, 'planks', top='#d9b98c', skip='-y', mat='wood', nonav=1, d=.7); [w.box((x + sx * (a - .06) - .05, y + 1.0, z + sz * (b - .06) - .05), (x + sx * (a - .06) + .05, y + 2.5, z + sz * (b - .06) + .05), DWOOD, solid=False, skip='-y +y', d=.4) for sx in (1, -1) for sz in (1, -1)]; awning(w, (x if ax == 'z' else z) - 1.6, (x if ax == 'z' else z) + 1.6, y + 2.75, (z if ax == 'z' else x) - o * .7, o, c, '#fbf7ee', ax, .35, 1.5); used.append((x, z, 2)); r = np.random.RandomState(int(abs(x * 3 + z)))
    [w.blob((x + (r.rand() - .5) * a * 1.6, y + 1.08, z + (r.rand() - .5) * b * 1.4), .14, ['#ff8a2c', '#e6413c', '#8fc24a', '#ffd35c'][r.randint(4)], .05, 6, 4, layer='plain', seed=i, dark=.7) for i in range(9)]; loot(x + (0 if ax == 'z' else o * 1.4), y, z + (o * 1.4 if ax == 'z' else 0))
stall(-16, 2, '#d9603f', 'x', 1); stall(-16, 14, '#2f8f95', 'x', 1); stall(-1, 18, '#ffd35c', 'z', -1); stall(1, -2, '#3d6fa8', 'z', 1)
def cr(x, z, s=1.3, c=WOOD, up=0): crate(w, x, at(x, z) - .05 + up, z, s, c); used.append((x, z, s * .8))
for q in ((-20, -10), (6, -8), (7, 20), (-22, 26), (-1, 30), (-24, 3)): cr(*q, 1.3)
for q in ((-13, -9.6), (2.4, -10), (-20, 20), (5, 26)): lamp(w, q[0], at(*q), q[1])
for q in ((-12, 3.2), (-3.6, 12.6)): bench(w, q[0], at(*q), q[1])
flags(w, (-26.5, 8, -5), (-14.6, 8, -16)); flags(w, (-26.6, 6, 12), (10.5, 8, -11), 16, .9); flags(w, (-25, 8, 30), (10, 8.2, 26), 14, .9); barrel(w, 9.6, at(9.6, -9.6), -9.6); barrel(w, 11.4, at(11.4, 2), 2, '#d9603f')
# ---- Rustwater Docks
y = 1.5
def shed(cx, cz, W, D, h, c, acc):
    y = at(cx, cz); used.append((cx, cz, math.hypot(W, D) / 2 + 1)); x0, x1, z0, z1 = cx - W / 2, cx + W / 2, cz - D / 2, cz + D / 2; ROOFS.append((x0, z0, x1, z1, acc)); w.box((x0 - .1, y - 1.5, z0 - .1), (x1 + .1, y + .1, z1 + .1), '#b9b4a8', 'concrete', skip='-y', d=.8); fy = y + .1; dw = 3.2
    for ax, f, a, b, o, ds in (('x', z1 - .1, x0, x1, 1, [cx]), ('x', z0 + .1, x0, x1, -1, [cx]), ('z', x1 - .1, z0, z1, 1, [cz]), ('z', x0 + .1, z0, z1, -1, [])): hs = [(u - dw / 2, u + dw / 2, fy - .01, fy + 3.2) for u in ds] + ([(u - 1, u + 1, fy + h - 1.7, fy + h - .8) for u in np.linspace(a + 2.4, b - 2.4, 4)] if ax == 'x' else []); hs = [q for q in hs if q[3] <= fy + h]; hs = sorted(hs); hs = [q for i, q in enumerate(hs) if not (q[2] > fy + 1 and any(p[2] < fy + 1 and p[0] < q[1] + .1 and q[0] < p[1] + .1 for p in hs))]; wallrun(ax, f, a, b, fy, fy + h, hs, c, '#c9c4b8', o, 'metal'); [frame(ax, f, q, o, q[2] < fy + .5) for q in hs]
    rh = 1.5; ry = fy + h; e = .5; w.quad([(x0 - e, ry - .1, z1 + e), (x1 + e, ry - .1, z1 + e), (x1 + e, ry + rh, cz), (x0 - e, ry + rh, cz)], acc, 'metal', .5); w.quad([(x1 + e, ry - .1, z0 - e), (x0 - e, ry - .1, z0 - e), (x0 - e, ry + rh, cz), (x1 + e, ry + rh, cz)], acc, 'metal', .5); w.quad([(x0 - e, ry - .2, z0 - e), (x1 + e, ry - .2, z0 - e), (x1 + e, ry + rh - .1, cz), (x0 - e, ry + rh - .1, cz)], '#a8a296', 'metal', .35); w.quad([(x1 + e, ry - .2, z1 + e), (x0 - e, ry - .2, z1 + e), (x0 - e, ry + rh - .1, cz), (x1 + e, ry + rh - .1, cz)], '#a8a296', 'metal', .35)
    for x, s in ((x1, 1), (x0, -1)): w.mesh([(x, ry, z0), (x, ry, z1), (x, ry + rh * .95, cz)], [(0, 2, 1) if s > 0 else (0, 1, 2)], c, 'metal')
    for i in range(3): k = (D / 2 + e) * (1 - i / 3); w.solid((x0 - e, ry + rh * i / 3 - .1, cz - k), (x1 + e, ry + rh * (i + 1) / 3 - .05, cz + k), 'metal', nonav=1)
    for q in ((-.3, -.25), (.32, .2), (-.32, .28)): crate(w, cx + W * q[0], fy, cz + D * q[1], 1.4)
    crate(w, cx + W * .32, fy + 1.4, cz + D * .2, 1.0, '#c08a52'); c0 = node(cx, fy, cz); a = node(cx, y, z1 + 1.4); b = node(cx, y, z0 - 1.4); d = node(x1 + 1.4, y, cz); link(a, c0, b); link(c0, d); [loot(cx + W * q, fy, cz + D * p) for q, p in ((0, .3), (.18, -.3), (-.15, -.32))]; chest(cx - W * .42, fy, cz, math.pi / 2)
shed(14, 80, 17, 11, 4.8, '#7fa3a8', '#d9603f'); shed(38, 82, 13, 10, 4.4, '#e0b56a', '#4f6f94')
def cont(x, z, c, up=0, turn=False): a, b = (3.0, 1.2) if not turn else (1.2, 3.0); y = at(x, z) + up - .05; w.box((x - a, y, z - b), (x + a, y + 2.5, z + b), c, 'metal', skip='-y', mat='metal', d=.7, nonav=1); used.append((x, z, 3))
for q in ((2, 92, '#d9603f'), (2, 95, '#3d6fa8'), (30, 95, '#ffb52e'), (44, 93, '#5b8f55', 0, True), (26, 76, '#d9603f', 0, True)): cont(*q)
cont(2, 92, '#2f8f95', 2.5); loot(2, at(2, 92) + 4.95, 92); chest(30, at(30, 95) + 2.45, 95)
for a, b in (((8, 96), (12, 122)), ((12, 114), (26, 118)), ((36, 98), (40, 116))): plank_dock(w, a, b, 1.55); used.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 5))
nd = [node(10, 1.55, z) for z in (97, 102, 107, 112, 117)]; link(*nd); e_ = [node(x, 1.55, 116) for x in (15, 20, 24)]; link(nd[3], *e_); loot(24, 1.55, 116); chest(10, 1.55, 120.6); nd = [node(38, 1.55, z) for z in (99, 104, 109, 114)]; link(*nd); loot(38, 1.55, 113); boat(w, 6, -.35, 110, 1.5, '#fbf7ee', '#d9603f', 1.3); boat(w, 32.6, -.35, 108, 1.7, '#fbf7ee', '#2f8f95', 1.3); [barrel(w, x, at(x, z), z, c) for x, z, c in ((22.6, 87, '#d9603f'), (23.4, 87.6, '#2f8f95'), (31, 88, '#ffd35c'))]; cr(20, 90, 1.4); cr(33, 90.4, 1.3)
# ---- Windmill Farm
ph(1, -68, 10, 10, 8, 2, door='+z'); house(-90, 24, 11, 14, 1, c='#b5402f', roof='#5a5f68', acc='#f4efe4', door='+z', layer='planks', hf=4.4, inside='#c79a6a', furn=False, wide=3.0, chests=1); y = at(-74, 36); w.lathe((-74, y, 36), [(2.5, 0), (2.4, 3), (1.9, 7.5), (1.8, 7.7)], '#f6f0e6', 14, 'plaster'); w.lathe((-74, y + 7.6, 36), [(2.15, 0), (.05, 2.2)], '#c8653f', 14, 'rooftile'); used.append((-74, 36, 4)); w.solid((-76.1, y, 33.9), (-71.9, y + 8, 38.1), 'stone', nonav=1, noclimb=1)
for i in range(4): a = i * math.pi / 2 + .4; w.obox((-74 + math.cos(a) * 2.9, y + 7.4 + math.sin(a) * 2.9, 38.9), (5.4, .9, .06), 0, '#fbf7ee', 'planks', roll=a); w.obox((-74 + math.cos(a) * 2.6, y + 7.4 + math.sin(a) * 2.6, 38.95), (5.2, .12, .14), 0, DWOOD, 'planks', roll=a)
w.lathe((-98, at(-98, 12), 12), [(2.1, 0), (2.1, 6.4), (1.7, 7.4), (.6, 8.1), (.02, 8.2)], '#aab6bf', 16, 'metal', .4); w.solid((-99.8, 0, 10.2), (-96.2, 12, 13.8), 'metal', nonav=1, noclimb=1); used.append((-98, 12, 3))
for i, q in enumerate(((-80, 14), (-79, 16.4), (-82, 34), (-66, 30), (-84, 8))): y = at(*q); w.lathe((q[0], y + .6, q[1]), [(.02, -.62), (.62, -.62), (.68, 0), (.62, .62), (.02, .62)], '#e8c25a', 12, 'planks') if 0 else w.box((q[0] - .8, y - .1, q[1] - .55), (q[0] + .8, y + .95, q[1] + .55), '#e8c25a', 'planks', skip='-y', mat='fabric', nonav=1); used.append((*q, 1.4))
for r_ in range(6):
    for i in range(9): x, z = -60 + i * 1.5, 18 + r_ * 2.0; w.blob((x, at(x, z) + .22, z), .42, '#7fb53a' if r_ % 2 else '#e0a63a', .3, 6, 4, (1, 1.1, 1), seed=i + r_ * 9)
used.append((-54, 23, 7)); loot(-62, at(-62, 16), 16); chest(-74, at(-74, 32.6), 32.6, 0); cr(-84, 17, 1.4)
def fence(x0, z0, x1, z1, c='#f4efe4'):
    L = math.hypot(x1 - x0, z1 - z0); n = max(1, int(L / 2)); P = [(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n) for i in range(n + 1)]; yw = math.atan2(-(z1 - z0), x1 - x0)
    for i, (x, z) in enumerate(P):
        y = at(x, z); w.obox((x, y + .4, z), (.12, 1.1, .12), yw, c, 'planks')
        if i < n: a, b = P[i + 1]; y2 = at(a, b); [w.obox(((x + a) / 2, (y + y2) / 2 + hh, (z + b) / 2), (L / n, .11, .05), yw, c, 'planks', roll=math.atan2(y2 - y, L / n)) for hh in (.42, .8)]
fence(-62, 15.6, -46, 15.6); fence(-46, 15.6, -46, 30.4); fence(-46, 30.4, -62, 30.4); fence(-100, 36, -84, 38); fence(-100, 36, -102, 20)
# ---- Signal Peak
y = at(62, -56); ph(6, 58, -60, 9, 7, 1, door='+z', flat=True); [w.lathe((68 + a * 1.3, y, -52 + b * 1.3), [(.11, 0), (.07, 11)], '#c8ced6', 6, 'metal', .3) for a in (1, -1) for b in (1, -1)]; [w.obox((68, y + h, -52), (2.7 - h * .06, .09, 2.7 - h * .06), 0, '#d9603f' if i % 2 else '#fbf7ee', 'metal') for i, h in enumerate((2, 4, 6, 8, 10, 11))]; w.lathe((68, y + 11, -52), [(.12, 0), (.05, 5)], '#d9603f', 6); w.blob((68, y + 16.1, -52), .22, '#ff5a4a', 0, 8, 6, layer='plain'); w.M[-1]['e'] = .9; w.solid((66.6, y, -53.4), (69.4, y + 11, -50.6), 'metal', nonav=1, noclimb=1); used.append((68, -52, 3))
w.lathe((55, y, -49), [(.5, 0), (.3, 1.6)], '#8d99a6', 8, 'metal'); D_ = [(2.2 * math.sin(t), 1.1 * (1 - math.cos(t))) for t in np.linspace(0, 1.25, 7)]
for flip in (0, 1): w.lathe((55, y + 1.7, -49), [(.02 + a, b) for a, b in D_], '#fbf7ee', 16, 'plain', .3, cap=False); w.M[-1]['F'] = [f[::-1] if flip else f for f in w.M[-1]['F']]
w.solid((54.4, y, -49.6), (55.6, y + 1.8, -48.4), 'metal', nonav=1); used.append((55, -49, 3)); sandbags(w, 62, at(62, -46.8), -46.8, 3); sandbags(w, 70.6, at(70.6, -58), -58, 3, True); cr(65.4, -62, 1.3); loot(62, y, -50); loot(66, y, -57); chest(71, at(71, -54), -54, -1.57)
# ---- Pine Camp
for i, q in enumerate(((-58, -72, '+x'), (-38, -74, '-x'), (-56, -56, '+x'))): house(q[0], q[1], 8, 7, 1, c='#b07a4a', roof='#3f6b52', acc='#d9603f', door=q[2], layer='planks', inside='#c79a6a', hf=2.7)
y = at(-48, -65); [w.obox((-48 + math.cos(a) * .35, y + .22, -65 + math.sin(a) * .35), (.95, .15, .15), a, DWOOD, 'planks', roll=.5) for a in np.linspace(0, 5.2, 6)]; w.blob((-48, y + .5, -65), .34, '#ffb03a', .35, 7, 5, (1, 1.5, 1), layer='plain'); w.M[-1]['e'] = .9; [rock(w, -48 + math.cos(a) * .95, y - .1, -65 + math.sin(a) * .95, .24, i, solid=False) for i, a in enumerate(np.linspace(0, 5.6, 8))]; used.append((-48, -65, 2.2)); [bench(w, -48 + q, y, -62.6 if q else -62.4) for q in (0,)]
def tent(x, z, c, turn=False):
    y = at(x, z); a, b = 1.5, 1.7; P = lambda u, h, v: (x + (v if turn else u), y + h, z + (u if turn else v)); V = [P(-a, 0, -b), P(a, 0, -b), P(0, 1.9, -b), P(-a, 0, b), P(a, 0, b), P(0, 1.9, b)]; F = [(0, 3, 5, 2), (1, 2, 5, 4), (0, 2, 1)]; w.mesh(V, F, c, 'fabric', smooth=.9); w.mesh(V, [f[::-1] for f in F], c, 'fabric', smooth=.9); m = (a, b) if not turn else (b, a); [w.solid(tuple(np.minimum(P(s * a, 0, -b), P(s * a * .35, 1.2, b))), tuple(np.maximum(P(s * a, 0, -b), P(s * a * .35, 1.2, b))), 'fabric', nonav=1) for s in (1, -1)]; used.append((x, z, 2.3)); loot(x, y, z)
tent(-43, -58, '#ff8a3c'); tent(-49, -78, '#2f8f95', True); tent(-62, -64, '#ffd35c'); cr(-45, -70, 1.3); chest(-47, at(-47, -80.6), -80.6, math.pi)
# ---- Sunny Shacks
for i, q in enumerate(((84, 18, '+x', '#7fc8c8'), (86, 32, '+x', '#ffb0a0'), (84, 45, '+x', '#ffe08a'), (98, 40, '-x', '#a8d8a0'))): house(q[0], q[1], 7.4, 6.4, 1, c=q[3], roof='#e8d3a0', acc='#fbf7ee', door=q[2], layer='planks', inside='#f3e6cf', hf=2.6, chests=i % 2, roofl='planks')
for i, q in enumerate(((104, 26), (107, 36), (100, 20), (96, 50))):
    y = at(*q); w.lathe((q[0], y, q[1]), [(.05, 0), (.045, 2.3)], '#fbf7ee', 6); n = 10; V = [(q[0], y + 2.6, q[1])] + [(q[0] + math.cos(k / n * 6.283) * 1.5, y + 2.15, q[1] - math.sin(k / n * 6.283) * 1.5) for k in range(n)]; F = [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]; cc = ['#ff7a59', '#33b6b0', '#ffd35c', '#5b8fd9'][i]; w.mesh(V, F, lambda p, k, cc=cc: col(cc if k % 2 else '#fbf7ee'), 'fabric', smooth=.99); w.mesh(V, [f[::-1] for f in F], lambda p, k, cc=cc: col(cc if k % 2 else '#fbf7ee'), 'fabric', smooth=.99); w.obox((q[0] + 1, y + .25, q[1] + .5), (.7, .09, 1.8), .3, cc, 'planks'); used.append((*q, 1.6))
loot(92, at(92, 25), 25); loot(92, at(92, 38), 38); chest(103, at(103, 31), 31, 1.57); sandbags(w, 94, at(94, 30), 30, 2.5, True)
# ---- Old Fort
y = at(10, -90); FC = '#c9c0ae'
for a, b, h in (((-2, -102), (8, -101.2), 3.2), ((12, -102), (22, -101.2), 4.2), ((-2.8, -102), (-2, -92), 3.6), ((-2.8, -88), (-2, -79), 2.4), ((22, -102), (22.8, -90), 4.2), ((22, -86), (22.8, -79), 1.6), ((-2, -79.8), (6, -79), 3.0), ((14, -79.8), (22, -79), 3.6)):
    w.box((a[0], y - 2.5, a[1]), (b[0], y + h, b[1]), FC, 'stone', skip='-y', nonav=1, d=.8); L = max(b[0] - a[0], b[1] - a[1]); al = b[0] - a[0] > b[1] - a[1]; [w.box((a[0] + i, y + h, a[1]) if al else (a[0], y + h, a[1] + i), (a[0] + i + .8, y + h + .6, b[1]) if al else (b[0], y + h + .6, a[1] + i + .8), FC, 'stone', skip='-y', nonav=1, d=.5) for i in np.arange(0, L - .7, 1.7)]
w.box((14, y - 2, -98), (20, y + 5.2, -92), FC, 'stone', top='#b8ae9a', toplayer='pavers', skip='-y', nonav=1); n = 20
for i in range(n): h = 5.2 * (i + 1) / n; w.box((2.4 + i * .58, y - 1, -98), (2.4 + (i + 1) * .58, y + h, -96.4), FC, 'stone', skip='-y', d=.6, stair=1)
nd = [node(1.6, y, -97.2)] + [node(2.4 + 11.6 * t, y + 5.2 * t, -97.2) for t in (.25, .5, .75)] + [node(15, y + 5.2, -96.6), node(17, y + 5.2, -95)]; link(*nd); chest(18.6, y + 5.2, -93.2, 3.14); loot(16, y + 5.2, -94); loot(8, y, -88); loot(17, y, -86); cr(4, -85, 1.3); cr(12, -88, 1.4); w.box((8.2, y - .3, -92.6), (11.4, y + 1.2, -91.8), FC, 'stone', skip='-y', nonav=1); used += [(10, -90, 13), (17, -95, 6), (8, -97, 8)]; chest(-.6, y, -100.6, .8); flags(w, (22, y + 4.4, -90), (14, y + 5.4, -92), 6)
# ---- lone houses
ph(4, -38, 74, 9, 8, 2, door='-z'); ph(6, 50, -6, 10, 8, 2, door='-x'); ph(2, -92, -26, 9, 8, 1, door='+x'); ph(0, 56, 58, 9, 8, 2, door='-x')
for q in ((-30, 66), (43, 2), (-84, -20), (48, 52), (36, -30), (-20, -44), (30, 44), (-60, 50), (70, 10), (-16, 62), (-70, -48), (34, -64)): cr(*q, 1.35); loot(q[0] + 1.6, at(q[0] + 1.6, q[1]), q[1])
for q in ((36, -28), (-22, -46), (-62, 52), (72, 12), (-70, -46)): x, z = q[0] - 1.6, q[1] - 1.4; chest(x, at(x, z), z, 0); used.append((x, z, 1)); sandbags(w, x + 3, at(x + 3, z + 4), z + 4, 2.5)
# ---------------------------------------------------------------- trees, rocks, bushes: shared shapes, scattered
T = {}
def tmpl(name, fn): q = World(.006); fn(q); T[name] = q
for i in range(3): tmpl(f'oak{i}', lambda q, i=i: tree(q, 0, 0, 0, 5.6 + i * .4, 0, i + 3, False)); tmpl(f'pine{i}', lambda q, i=i: tree(q, 0, 0, 0, 7.2 + i * .7, 1, i + 9, False))
def tlo(q, kind, i):
    if kind == 'oak': q.lathe((0, 0, 0), [(.3, 0), (.16, 3)], '#7d5c40', 4, 'planks', cap=False); c = ['#5fa63e', '#74b544', '#4e9a46'][np.random.RandomState(i + 3).randint(3)]; q.blob((0, 4.3, 0), 2.1, c, .14, 7, 4, (1, .82, 1), seed=i, dark=.5)
    else: q.lathe((0, 0, 0), [(.3, 0), (.16, 2)], '#7d5c40', 4, 'planks', cap=False); h = 7.2 + i * .7; c = col('#45864b'); [q.lathe((0, h * b, 0), [(r_, 0), (.02, h * .42)], lambda p, k, b=b: c * (.6 + .65 * min(1, (p[1] - h * b) / (h * .4))), 6, 'leaves', smooth=.2, cap=False) for r_, b in ((1.9, .22), (1.3, .52))]
for i in range(3): tmpl(f'oak{i}l', lambda q, i=i: tlo(q, 'oak', i)); tmpl(f'pine{i}l', lambda q, i=i: tlo(q, 'pine', i))
for i in range(2): tmpl(f'palm{i}', lambda q, i=i: palm(q, 0, 0, 0, 6.2 + i, .45, i + 2))
for i in range(3): tmpl(f'rock{i}', lambda q, i=i: rock(q, 0, 0, 0, 1.2, i + 4, '#a8a69c', False, (1.2, .8, 1))); tmpl(f'bush{i}', lambda q, i=i: [q.blob((a, .35, b), s, ['#5fa63e', '#74b544', '#4e9a46'][i], .2, 7, 4, (1, .8, 1), seed=i * 5 + k) for k, (a, b, s) in enumerate(((0, 0, .62), (.55, .2, .42), (-.4, .4, .45)))])
def tuft(q, i): r = np.random.RandomState(i); [q.mesh([(x, 0, z), (x + dx * .06, 0, z + dz * .06), (x + dz * .25 * h, .5 * h, z - dx * .25 * h)], [(0, 1, 2), (2, 1, 0)], lambda p, k: col('#4f8f33') * .8 if p[1] < .1 else (col('#ffd35c') if i == 2 and h > .9 else col('#a8d65a')), smooth=.99) for x, z, a, h in [(r.randn() * .3, r.randn() * .3, r.rand() * 6.28, .6 + r.rand() * .55) for _ in range(9)] for dx, dz in [(math.cos(a), math.sin(a))]]
for i in range(3): tmpl(f'tuft{i}', lambda q, i=i: tuft(q, i))
def put(name, x, z, s, sink=.08, solid=None): y = at(x, z) - sink; INST.append([name, x, y, z, s]); solid and w.solid((x - solid, y - .3, z - solid), (x + solid, y + (3.2 if solid < .5 else .95) * s, z + solid), 'wood' if solid < .5 else 'rock', nonav=1, **({'noclimb': 1} if solid < .5 else {}))
def scatter(n, fn, r, names, smin, smax, test, solid=None, pad=.6):
    k = 0
    for _ in range(n * 30):
        x, z = rg.uniform(-118, 118, 2)
        if k >= n: break
        if not test(x, z) or not clear(x, z, r) or math.hypot(x + 8, z - 8) < 18 or (-3 < x < 51 and 74 < z < 100) or roadd(np.array(x), np.array(z)) < r + 1.6: continue
        s = rg.uniform(smin, smax); put(names[rg.randint(len(names))], x, z, s, .12, solid * s if solid and solid > .5 else solid); used.append((x, z, r + pad)); k += 1
forest = lambda x, z: nz(np.array([x]), np.array([z]), 7, 21, 2)[0]
scatter(95, 0, 1.6, ['pine0', 'pine1', 'pine2'], .85, 1.3, lambda x, z: at(x, z) > 3 and slope(x, z) < .6 and (z < -30 or x < -60) and forest(x, z) > .42, .28); scatter(70, 0, 2.2, ['oak0', 'oak1', 'oak2'], .85, 1.25, lambda x, z: at(x, z) > 2.2 and slope(x, z) < .5 and z > -50 and forest(x, z) > .40, .28)
scatter(26, 0, 1.6, ['palm0', 'palm1'], .85, 1.15, lambda x, z: .6 < at(x, z) < 1.9 and slope(x, z) < .4, .25); scatter(60, 0, 1.6, ['rock0', 'rock1', 'rock2'], .6, 1.7, lambda x, z: at(x, z) > .4 and (slope(x, z) > .45 or forest(x, z) > .52), .8); scatter(110, 0, .8, ['bush0', 'bush1', 'bush2'], .8, 1.3, lambda x, z: at(x, z) > 1.6 and slope(x, z) < .6, None, .2)
tufts = []; 
for _ in range(9000):
    x, z = rg.uniform(-112, 112, 2)
    if len(tufts) >= 1500: break
    if at(x, z) > 2.0 and slope(x, z) < .55 and clear(x, z, -.4) and math.hypot(x + 8, z - 8) > 17 and roadd(np.array(x), np.array(z)) > 2.4: tufts.append(['tuft' + str(rg.choice([0, 1, 0, 1, 2])), x, at(x, z) - .03, z, rg.uniform(.8, 1.4)])
INST += tufts
# ---------------------------------------------------------------- walking map for bots: 3 m cells, which of 8 neighbours you can reach
G = 3.0; nc = int(2 * HALF / G); BX = np.array([[*b['min'], *b['max']] for b in w.B]); STAIR = np.array([bool(b.get('stair')) for b in w.B])
def hit(x, z, y, r=.42): q = (BX[:, 0] < x + r) & (BX[:, 3] > x - r) & (BX[:, 2] < z + r) & (BX[:, 5] > z - r) & (BX[:, 1] < y + 1.75) & (BX[:, 4] > y + .62); return bool(q.any())
ok = np.zeros((nc, nc), bool); cc = lambda i: -HALF + (i + .5) * G
for j in range(nc):
    for i in range(nc): x, z = cc(i), cc(j); y = at(x, z); ok[j, i] = y > .15 and slope(x, z) < 1.0 and not hit(x, z, y)
DIR = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]; nav = np.zeros((nc, nc), np.uint8)
for j in range(nc):
    for i in range(nc):
        if not ok[j, i]: continue
        for k, (dx, dz) in enumerate(DIR):
            a, b = i + dx, j + dz
            if not (0 <= a < nc and 0 <= b < nc and ok[b, a]): continue
            x0, z0, x1, z1 = cc(i), cc(j), cc(a), cc(b)
            if all(not hit(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, at(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) for t in (.2, .4, .6, .8)) and abs(at(x1, z1) - at(x0, z0)) < 3.3: nav[j, i] |= 1 << k
# keep only the biggest connected area, so nobody plans a walk from an unreachable pocket
lab = np.zeros((nc, nc), int); best = (0, 0); L_ = 0
for j in range(nc):
    for i in range(nc):
        if nav[j, i] and not lab[j, i]:
            L_ += 1; st = [(i, j)]; lab[j, i] = L_; c = 0
            while st: a, b = st.pop(); c += 1; [(lab.__setitem__((b + dz, a + dx), L_), st.append((a + dx, b + dz))) for k, (dx, dz) in enumerate(DIR) if nav[b, a] >> k & 1 and not lab[b + dz, a + dx]]
            best = max(best, (c, L_))
nav[lab != best[1]] = 0; print('walk cells', best[0], 'nodes', len(NAV), 'loot', len(LOOT), 'chests', len(CHEST), 'instances', len(INST), 'tufts', len(tufts))
if __name__ == '__main__':
    SC, ST_, SH = (2.7, 2.35, 1.85), (.42, .62, 1.0), (.86, .95, 1.05)
    # templates first, each lit on its own under the open sky
    names = list(T); tv = []; ti = []; tm = {}; vo = io = 0; ttri = {}
    sun = np.array(SUN) / np.linalg.norm(SUN); F_ = lambda a: np.asarray(a, np.float32)
    for n in names:
        q = T[n]; P, Nn, C, La, G_ = [], [], [], [], []
        for m in q.M:
            V = m['V']; tr = np.array([(f[0], f[i], f[i + 1]) for f in m['F'] for i in range(1, len(f) - 1)]); fi = np.array([k for k, f in enumerate(m['F']) for i in range(1, len(f) - 1)]); a = V[tr]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); ar = np.linalg.norm(fn, axis=1); k = ar > 1e-9; tr, fn, ar, fi = tr[k], fn[k] / ar[k][:, None], ar[k], fi[k]; vn = np.zeros_like(V); [np.add.at(vn, tr[:, j], fn * ar[:, None]) for j in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); cn = vn[tr]; bad = np.einsum('ijk,ik->ij', cn, fn) < m['s']; cn = np.where(bad[..., None], fn[:, None], cn); c = m['c']; p = V[tr]; P.append(p.reshape(-1, 3)); Nn.append(cn.reshape(-1, 3)); C.append((np.array([[c(v, k) for v in t] for t, k in zip(p, fi)]) if callable(c) else np.broadcast_to(col(c), p.shape)).reshape(-1, 3)); La.append(np.full(len(p) * 3, m['l'])); G_.append(np.zeros(len(p) * 3))
        P, Nn, C, La = map(np.concatenate, (P, Nn, C, La)); ttri[n] = (P.reshape(-1, 3, 3), C.reshape(-1, 3, 3).mean(1)); g = np.array([[[-9, 0, -9], [-9, 0, 9], [9, 0, 9]], [[-9, 0, -9], [9, 0, 9], [9, 0, -9]]], float); tr = np.concatenate([ttri[n][0], g]); al = np.concatenate([ttri[n][1], np.tile(col('#7fae52'), (2, 1))]); LIB.setup(np.ascontiguousarray(tr.reshape(-1, 9), np.float32), np.ascontiguousarray(al, np.float32), len(tr))
        o = np.zeros((len(P), 3), np.float32); NB = Nn.copy()
        if n.startswith('tuft'): NB[:] = (0, 1, 0)
        LIB.bake(np.ascontiguousarray(P, np.float32), np.ascontiguousarray(NB, np.float32), len(P), F_(sun), F_(SC), F_(ST_), F_(SH), 24, 144, 60, .05, o); enc = np.clip(np.sqrt(np.clip(o, 0, 4) / 4) * 255 + .5, 0, 255).astype(int)
        rec = np.c_[np.round(P / .006), La, np.round(NB * 127), np.zeros(len(P)), np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255), np.full(len(P), 255), np.zeros((len(P), 2)), enc, np.zeros(len(P))].astype(int); u, inv = np.unique(rec, axis=0, return_inverse=True); inv = inv.ravel(); tm[n] = [vo, len(u), io, len(inv)]; vo += len(u); io += len(inv); tv.append(u); ti.append(inv)
    V = np.concatenate(tv); I = np.concatenate(ti); open(f'{OUT}/island_t.bin', 'wb').write(b''.join([V[:, 0:4].astype('<i2').tobytes(), np.c_[V[:, 4:7].astype(np.int8).view(np.uint8).reshape(-1, 3) if 0 else V[:, 4:7].astype(np.int8).astype(np.uint8), V[:, 7].astype(np.uint8)].astype(np.uint8).tobytes(), V[:, 8:12].astype(np.uint8).tobytes(), V[:, 12:14].astype('<u2').tobytes(), V[:, 14:18].astype(np.uint8).tobytes(), I.astype('<u2').tobytes()])); print('templates', len(V), 'verts', {n: tm[n][3] // 3 for n in names})
    # terrain
    Vt = np.stack([X, H, Z], -1).reshape(-1, 3); q = np.arange((N - 1) * N).reshape(N - 1, N)[:, :-1].ravel(); a, b, c, d = q, q + 1, q + N, q + N + 1; tt = np.concatenate([np.stack([a, d, b], 1), np.stack([a, c, d], 1)]); terr = Vt[tt]
    K = 1536; tx = (np.arange(K) + .5) / K * 2 * HALF - HALF; TX, TZ = np.meshgrid(tx, tx); u, v = (TX + HALF) / S, (TZ + HALF) / S; i, j = np.clip(u.astype(int), 0, N - 2), np.clip(v.astype(int), 0, N - 2); f, g = u - i, v - j; A, B, C_, D = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]; hy = np.where(f > g, A + (B - A) * f + (D - B) * g, A + (C_ - A) * g + (D - C_) * f)
    gy, gx_ = np.gradient(H, S); bil = lambda M: (M[j, i] * (1 - f) + M[j, i + 1] * f) * (1 - g) + (M[j + 1, i] * (1 - f) + M[j + 1, i + 1] * f) * g; nx, nz_ = -bil(gx_), -bil(gy); nl = np.sqrt(nx * nx + nz_ * nz_ + 1); NT = np.stack([nx / nl, 1 / nl, nz_ / nl], -1); slp = np.hypot(nx, nz_)
    n1, n2, n3 = nz(TX, TZ, 26, 31, 4), nz(TX, TZ, 9, 32, 3), nz(TX, TZ, 90, 33, 2); lerp = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]; gr = lerp(col('#6fae3c') * np.ones((K, K, 1)), col('#8fc450'), ss(.35, .7, n1)); gr = lerp(gr, col('#5b9a38'), ss(.55, .72, n2) * .7); gr = lerp(gr, col('#b9c85a'), ss(.66, .78, nz(TX, TZ, 14, 35, 3)) * .5); sand = lerp(col('#ecd6a0') * np.ones((K, K, 1)), col('#dcc08a'), ss(.4, .7, n1)); alb = lerp(sand, gr, ss(1.35, 2.3, hy + (n1 - .5) * 1.4)); rk = lerp(col('#a59c8c') * np.ones((K, K, 1)), col('#857d70'), ss(.4, .65, n1)); alb = lerp(alb, rk, ss(.62, .86, slp + (n1 - .5) * .25)); R_ = roadd(TX, TZ); alb = lerp(alb, lerp(col('#d2b283') * np.ones((K, K, 1)), col('#bb9768'), ss(.4, .65, n1)), (1 - ss(1.5, 2.6, R_ + (n3 - .5) * 1.6)) * .95)
    dt = np.hypot(TX + 8, TZ - 8) + (n3 - .5) * 3; alb = lerp(alb, col('#d8c7a6') * (.94 + .12 * ((np.floor(TX / 1.2) + np.floor(TZ / 1.2)) % 2))[..., None], (1 - ss(14.5, 16, dt)) * .96); dd = np.maximum(np.abs(TX - 24) - 25, np.abs(TZ - 87) - 10.5) + (n3 - .5) * 1.5; alb = lerp(alb, col('#c4beb2') * (.93 + .14 * n3)[..., None], (1 - ss(0, 1.2, dd)) * .95); alb = lerp(alb, col('#c9b184'), (1 - ss(-.4, .4, np.abs(hy - .1) * 3 - .2)) * .5); fd = np.maximum(np.abs(TX + 54) - 7.5, np.abs(TZ - 23) - 7); alb = lerp(alb, col('#8a6440') * (.8 + .3 * (np.sin(TZ * math.pi) > 0))[..., None], (1 - ss(-.3, .3, fd)) * .9)
    # everything that throws shade on the ground
    I_ = [r for r in INST if not r[0].startswith('tuft')]; et = [terr] + [ttri[r[0]][0] * r[4] + np.array(r[1:4]) for r in I_]; k = (np.clip((terr.mean(1)[:, [2, 0]] + HALF) / (2 * HALF) * K, 0, K - 1)).astype(int); ea = [alb[k[:, 0], k[:, 1]]] + [ttri[r[0]][1] for r in I_]; w.enc = lambda a: np.clip(np.sqrt(np.clip(a, 0, 4) / 4) * 255 + .5, 0, 255).astype(np.uint8)
    meta = dict(sun=[round(float(v), 4) for v in sun], water=WATER, fogD=.0027, fogC=[.60, .78, .92], hf=dict(n=N, s=S, half=HALF, h=base64.b64encode(np.round(H * 100).astype('<i2').tobytes()).decode()), nav=dict(n=nc, g=G, m=base64.b64encode(nav.tobytes()).decode(), x=NAV, l=LINK), loot=LOOT, chests=CHEST, inst=dict(t=tm, names=names, d=[[names.index(r[0]), round(r[1], 2), round(r[2], 2), round(r[3], 2), round(r[4], 2)] for r in INST]), places=[[p[0], p[1], p[4]] for p in PL.values() if p[4]], tn=len(V), terrain=True)
    w.finish(OUT, 'island', SUN, SC, ST_, SH, lm=(2048, 1024), chunk=32, extra_tris=(np.concatenate(et), np.concatenate(ea)), meta=meta); P = np.stack([TX, hy, TZ], -1); m = hy > -3; L = np.zeros((K, K, 3), np.float32) + .8; L[m] = w.light(P[m], NT[m], 12, 49, .05); Image.fromarray(np.clip(np.sqrt(np.clip(alb * L, 0, 4) / 4) * 255 + .5, 0, 255).astype(np.uint8)).save(f'{OUT}/island_g.webp', quality=86, method=6)
    sh = np.clip(1 - (-hy) / 3.4, 0, 1); sh = np.where(hy > 0, 1, sh); from scipy.ndimage import gaussian_filter as gf; Image.fromarray((np.clip(gf(sh, 3), 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/island_shore.webp', quality=80); mp = np.clip(np.where((hy > 0)[..., None], np.sqrt(np.clip(alb * L * .42, 0, 1)), np.array([.28, .62, .76]) * (.72 + .5 * sh[..., None])), 0, 1)
    for a, b, c, d, cl in ROOFS:
        i0, j0, i1, j1 = [int((v + HALF) / (2 * HALF) * K) for v in (a, b, c, d)]; rc = col(cl) ** (1 / 2.2); mp[j0 - 3:j1 + 4, i0 - 3:i1 + 4] = rc * .55; mp[j0:j1, i0:i1] = rc
        if c - a >= d - b: mp[(j0 + j1) // 2:j1, i0:i1] *= .84
        else: mp[j0:j1, i0:(i0 + i1) // 2] *= .84
    Image.fromarray((mp * 255).astype(np.uint8)).resize((768, 768), Image.LANCZOS).save(f'{OUT}/island_map.webp', quality=84); sky(OUT, 'island', '#2a80e2', '#6cb8f2', '#d3e9f5', 8, .44, SUN)
