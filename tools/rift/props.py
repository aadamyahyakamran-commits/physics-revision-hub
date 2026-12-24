"""Props shared by both maps."""
from kit import *
WOOD, DWOOD, WHITE, CREAM = '#a9764a', '#7a5236', '#f4efe4', '#eadfc8'
def palm(w, x, y, z, h=6.5, lean=.5, seed=0):
    r = np.random.RandomState(seed); a = r.rand() * 6.28; V = []; F = []; n = 7; K = 8
    for k in range(K + 1): t = k / K; cx, cz = x + math.cos(a) * lean * t * t * 2, z + math.sin(a) * lean * t * t * 2; R = (.20 - .09 * t) * (1.12 if k % 2 else 1); V += [(cx + math.cos(i / n * 6.283) * R, y + h * t, cz - math.sin(i / n * 6.283) * R) for i in range(n)]
    F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(K) for i in range(n)]; w.mesh(V, F, '#a8845c', 'planks', smooth=.3); tx, tz = x + math.cos(a) * lean * 2, z + math.sin(a) * lean * 2; ty = y + h
    for i in range(11):
        q = i / 11 * 6.283 + r.rand() * .3; L = 2.5 + r.rand() * .7; dr = .9 + r.rand() * 1.1; S = 6; V = []; dx, dz = math.cos(q), math.sin(q)
        for s in range(S + 1): t = s / S; R = L * t; yy = ty + .55 * math.sin(t * 2.2) - dr * t * t * 1.15; wd = .46 * math.sin(math.pi * min(1, .12 + t * .92)) ** .8; V += [(tx + dx * R - dz * wd, yy - wd * .45, tz + dz * R + dx * wd), (tx + dx * R, yy + .05, tz + dz * R), (tx + dx * R + dz * wd, yy - wd * .45, tz + dz * R - dx * wd)]
        F = [(s * 3 + j, s * 3 + j + 1, s * 3 + j + 4, s * 3 + j + 3) for s in range(S) for j in range(2)]; F2 = [f[::-1] for f in F]; c0, c1 = col('#3f8a34'), col('#8fc24a'); f = lambda p, k, tx=tx, tz=tz: c0 + (c1 - c0) * min(1, math.hypot(p[0] - tx, p[2] - tz) / 2.8); w.mesh(V, F, f, 'leaves', smooth=.2); w.mesh(np.array(V) - [0, .03, 0], F2, f, 'leaves', smooth=.2)
    for i in range(4): w.blob((tx + math.cos(i * 1.6) * .17, ty - .16, tz + math.sin(i * 1.6) * .17), .14, '#7a5230', .05, 6, 4, layer='plain')
    w.solid((x - .2, y, z - .2), (x + .2, y + h, z + .2), 'wood', noclimb=1, nonav=1)
def pot(w, x, y, z, s=1.0, c='#c8643c', plant='#4f9a44', solid=True, seed=1):
    w.lathe((x, y, z), [(.26 * s, 0), (.36 * s, .42 * s), (.42 * s, .46 * s), (.42 * s, .56 * s), (.35 * s, .56 * s), (.34 * s, .5 * s)], c, 12, 'plaster'); w.blob((x, y + .86 * s, z), .52 * s, plant, .25, 9, 6, (1, .85, 1), seed=seed)
    if solid: w.solid((x - .36 * s, y, z - .36 * s), (x + .36 * s, y + 1.1 * s, z + .36 * s), 'stone', nonav=1)
def crate(w, x, y, z, s=1.2, c=WOOD, h=None): h = h or s; w.box((x - s / 2, y, z - s / 2), (x + s / 2, y + h, z + s / 2), c, 'crate', skip='-y', d=1.2, mat='wood', uvbox=1)
def barrel(w, x, y, z, c='#2f8f9c', h=1.05): w.lathe((x, y, z), [(.34, 0), (.37, .06), (.35, .1), (.35, h * .47), (.38, h * .5), (.35, h * .53), (.35, h - .1), (.37, h - .06), (.35, h), (.31, h), (.31, h - .04)], c, 14, 'plain', .45); w.solid((x - .33, y, z - .33), (x + .33, y + h, z + .33), 'metal', nonav=1)
def lamp(w, x, y, z, h=3.4, c='#2f3a48', solid=True): w.lathe((x, y, z), [(.18, 0), (.18, .12), (.08, .2), (.055, .3), (.05, h)], c, 8); w.lathe((x, y + h, z), [(.05, 0), (.2, .1), (.2, .5), (.12, .56)], '#ffe9b0', 8, glow=.8); w.lathe((x, y + h + .5, z), [(.27, 0), (.05, .22)], c, 8); solid and w.solid((x - .1, y, z - .1), (x + .1, y + h, z + .1), 'metal', nonav=1, noclimb=1)
def bench(w, x, y, z, turn=False, c=WOOD): a, b = (.95, .24) if not turn else (.24, .95); w.box((x - a, y + .38, z - b), (x + a, y + .48, z + b), c, 'planks', solid=False); [w.box((x + sx * (a - .12) - .08, y, z + sz * (b - .08) - .08), (x + sx * (a - .12) + .08, y + .38, z + sz * (b - .08) + .08), '#59636e', solid=False, skip='-y +y') for sx in (1, -1) for sz in (1, -1)]; w.solid((x - a, y, z - b), (x + a, y + .48, z + b), 'wood', nonav=1)
def sandbags(w, x, y, z, L=2.0, turn=False, rows=4, c='#cdb98a'):
    r = np.random.RandomState(int(abs(x * 13 + z * 7)) + 1)
    for k in range(rows):
        n = int(L / .5); 
        for i in range(n - (k % 2)): u = (i + .5 + .5 * (k % 2)) * .5 - n * .25; j = (r.rand(3) - .5) * .04; p = (x + (0 if turn else u) + j[0], y + .11 + k * .19, z + (u if turn else 0) + j[1]); w.blob(p, .27, tuple(col(c) * (.9 + r.rand() * .2)), .05, 8, 4, (.52, .42, 1) if turn else (1, .42, .52), 'fabric', seed=k * 9 + i, dark=.75)
    a, b = (.2, L / 2) if turn else (L / 2, .2); w.solid((x - a, y, z - b), (x + a, y + rows * .19 + .02, z + b), 'fabric', nonav=1)
def awning(w, x0, x1, y, z, out, c1, c2, axis='z', drop=.55, depth=1.5):      # striped cloth over a door or stall. out = +1/-1 side it sticks out
    n = max(3, int(abs(x1 - x0) / .4)); P = lambda u, d, h: (u, h, z + out * d) if axis == 'z' else (z + out * d, h, u)
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; c = c1 if i % 2 else c2; V = [P(a, 0, y), P(b, 0, y), P(b, depth, y - drop), P(a, depth, y - drop), P(b, depth, y - drop - .22), P(a, depth, y - drop - .22)]; F = [(0, 1, 2, 3), (3, 2, 4, 5)]; w.mesh(V, F, c, 'fabric', smooth=.99); w.mesh(V, [f[::-1] for f in F], c, 'fabric', smooth=.99)
def flags(w, a, b, n=9, sag=.7, cs=('#ff7a59', '#ffd35c', '#33b6b0', '#f4efe4')):
    a, b = np.array(a, float), np.array(b, float); P = [a + (b - a) * t - np.array([0, sag * 4 * t * (1 - t), 0]) for t in np.linspace(0, 1, n + 1)]; d = (b - a) / np.linalg.norm(b - a)
    for i in range(n): p, q = P[i], P[i + 1]; m = p * .75 + q * .25, p * .25 + q * .75; V = [m[0], m[1], (m[0] + m[1]) / 2 - [0, .42, 0]]; w.mesh(V, [(0, 1, 2), (2, 1, 0)], cs[i % len(cs)], 'fabric', smooth=.99); s = np.array([d[2], 0, -d[0]]) * .008; w.mesh([p + s, q + s, q - s, p - s, p - s, q - s, q + s, p + s], [(0, 1, 2, 3), (4, 5, 6, 7)], '#3a4450', smooth=.99)
def rock(w, x, y, z, s=1.0, seed=0, c='#9a9a94', solid=True, sq=(1, .75, 1)):
    w.blob((x, y + s * .35 * sq[1], z), s, c, .22, 8, 5, sq, 'rock', seed=seed, dark=.62)
    if solid: w.solid((x - s * .68 * sq[0], y - .4, z - s * .68 * sq[2]), (x + s * .68 * sq[0], y + s * .95 * sq[1], z + s * .68 * sq[2]), 'rock', nonav=1)
def tree(w, x, y, z, h=5.5, kind=0, seed=0, solid=True):
    r = np.random.RandomState(seed); V = []; n = 7; R = [.34, .22, .19, .15, .08]; Y = [0, .5, h * .35, h * .55, h * .8]
    for a, b in zip(R, Y): V += [(x + math.cos(i / n * 6.283) * a, y + b, z - math.sin(i / n * 6.283) * a) for i in range(n)]
    w.mesh(V, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(4) for i in range(n)], '#7d5c40', 'planks', smooth=.3)
    if kind == 0:      # round leafy tree
        c = ['#5fa63e', '#74b544', '#4e9a46'][r.randint(3)]
        for i, (dx, dy, dz, s) in enumerate([(0, h * .82, 0, 1.55), (1.0, h * .62, .4, 1.05), (-.9, h * .66, -.5, 1.1), (.1, h * .6, -1.0, .95), (-.3, h * .58, 1.0, .95)]): a = r.rand() * .8; w.blob((x + dx * math.cos(a) - dz * math.sin(a), y + dy, z + dx * math.sin(a) + dz * math.cos(a)), s * h / 5.5, c, .16, 9, 6, (1, .86, 1), seed=seed * 7 + i, dark=.5)
    else:              # pine
        c = ['#3f7f49', '#4a8c4c'][r.randint(2)]
        for i in range(4): t = i / 4; q = (1.75 - 1.25 * t) * h / 6.5; yb = y + h * (.22 + .21 * i); w.lathe((x, yb, z), [(q, 0), (q * .62, h * .13), (q * .16, h * .30), (.001, h * .33)], lambda p, k, yb=yb, C=col(c): C * (.6 + .65 * min(1, (p[1] - yb) / (h * .28))), 9, 'leaves', smooth=.2, rot=r.rand(), cap=False); w.lathe((x, yb, z), [(.05, .12), (q, 0)], tuple(col(c) * .45), 9, 'leaves', smooth=.2, cap=False)
    if solid: w.solid((x - .3, y - .3, z - .3), (x + .3, y + h * .55, z + .3), 'wood', noclimb=1, nonav=1)
def boat(w, x, y, z, yaw=0, c='#f4efe4', c2='#33a3b0', s=1.0):
    P = []; S = [(-2.6, .75, .5), (-1.2, 1.05, .32), (.6, 1.05, .30), (1.9, .7, .45), (2.8, .05, .8)]; cy, sy = math.cos(yaw), math.sin(yaw); T = lambda a, b, h: (x + (a * cy + b * sy) * s, y + h * s, z + (-a * sy + b * cy) * s); V = []
    for a, b, h in S: V += [T(a, -b, h + .5), T(a, -b * .75, 0), T(a, b * .75, 0), T(a, b, h + .5), T(a, b * .86, h + .5), T(a, b * .6, .25), T(a, -b * .6, .25), T(a, -b * .86, h + .5)]
    F = [(k * 8 + i, k * 8 + (i + 1) % 8, k * 8 + 8 + (i + 1) % 8, k * 8 + 8 + i) for k in range(4) for i in range(8)] + [(0, 7, 6, 5, 4, 3, 2, 1)]; w.mesh(V, F, lambda p, k: col(c2) if k % 8 in (3, 7) else col(c), 'planks', smooth=.8); w.mesh([T(-.6, -.85, .55), T(-.6, .85, .55), T(-.2, .85, .55), T(-.2, -.85, .55)], [(0, 1, 2, 3)], WOOD, 'planks')
def plank_dock(w, a, b, y, pile=True, c='#b08a5e'):
    w.box((a[0], y - .14, a[1]), (b[0], y, b[1]), c, 'planks', mat='wood'); 
    if pile:
        nx, nz = max(1, int((b[0] - a[0]) / 4)), max(1, int((b[1] - a[1]) / 4)); [w.lathe((a[0] + .25 + (b[0] - a[0] - .5) * i / nx, y - 3, a[1] + .25 + (b[1] - a[1] - .5) * j / nz), [(.16, 0), (.16, 3.45 if i in (0, nx) or j in (0, nz) else 2.85)], '#7d5c40', 7, 'planks') for i in range(nx + 1) for j in range(nz + 1) if i in (0, nx) or j in (0, nz)]
