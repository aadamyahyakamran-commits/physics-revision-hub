# Everything around the circuit, as plain quads: walls, fences, stands, pit building, gantries, floodlights,
# a marina, a hotel and the skyline. Coordinates are the game's: x east, y up, z south.
#   python world.py <workdir> <outdir>
import sys, json, math
import numpy as np
from scipy.spatial import cKDTree
W_, OUT = sys.argv[1:3]; T = json.load(open(W_ + '/track.json')); N, LEN, DS = T['n'], T['len'], T['ds']
A = {k: np.array(T[k], float) for k in ('x', 'y', 'z', 'k', 'w', 'rl', 'rr', 'kl', 'kr', 'bank', 'e', 'v')}
C = np.stack([A['x'], A['z'], -A['y']], 1); D = np.roll(C, -1, 0) - np.roll(C, 1, 0); D[:, 1] = 0; D /= np.linalg.norm(D, axis=1)[:, None]; LF = np.stack([D[:, 2], np.zeros(N), -D[:, 0]], 1)   # driver's left
rng = np.random.default_rng(11); W, RL, RR, BK = A['w'], A['rl'], A['rr'], A['bank']; tree = cKDTree(C[:, [0, 2]])
def at(s, lat=0, up=0):      # a point by distance round the lap and distance left of centre
    f = (s / DS) % N; i = int(f); t = f - i; j = (i + 1) % N; c = C[i] * (1 - t) + C[j] * t; l = LF[i] * (1 - t) + LF[j] * t; b = BK[i] * (1 - t) + BK[j] * t; w = W[i]
    p = c + l * lat; p[1] += -b * np.clip(lat, -w - 3, w + 3) + up; return p
def lerp(a, s): f = (s / DS) % N; i = int(f); t = f - i; return a[i] * (1 - t) + a[(i + 1) % N] * t
wall = lambda s, side: side * (lerp(W, s) + lerp(RL if side > 0 else RR, s))

# ---------------------------------------------------------------- the road and run-off, one ribbon
cols = [-1.0, -.62, -.30, 'k2', 'k1', 'e', -.55, 0.0, .55, 'E', 'K1', 'K2', .30, .62, 1.0]; M = len(cols); pos = np.zeros((N + 1, M, 3)); lat = np.zeros((N + 1, M))
for i in range(N + 1):
    q = i % N; w, l, r = W[q], RL[q], RR[q]
    for j, c in enumerate(cols):
        kerb = 0
        if c in ('e', 'E'): a = w * (1 if c == 'E' else -1)
        elif c in ('k1', 'K1'): s = 1 if c == 'K1' else -1; a = s * (w + 1.05); kerb = (A['kl'] if s > 0 else A['kr'])[q] * .055
        elif c in ('k2', 'K2'): s = 1 if c == 'K2' else -1; a = s * (w + 1.75); kerb = (A['kl'] if s > 0 else A['kr'])[q] * .01
        elif abs(c) == 1 or (abs(c) in (.62, .30) and j not in (6, 7, 8)): s = np.sign(c); R = l if s > 0 else r; a = s * (w + 1.75 + (R - 1.75) * abs(c))
        else: a = c * w
        lat[i, j] = a; p = C[q] + LF[q] * a; p[1] += -BK[q] * np.clip(a, -w - 3, w + 3) + kerb + (-.035 * (1 - math.cos(min(1, abs(a) / w) * math.pi)) / 2 if abs(a) <= w else -.035 - .005 * (abs(a) - w)); pos[i, j] = p
sv = np.arange(N + 1) * DS; ROWS = 6; rl = math.ceil((N) / ROWS)     # the light map folds the lap into six strips
np.concatenate([pos.reshape(-1, 3), lat.reshape(-1, 1)], 1).astype(np.float32).tofile(W_ + '/ribbon.f32')
json.dump(dict(rows=N + 1, cols=M, strips=ROWS, strip=rl), open(W_ + '/ribbon.json', 'w'))

# ---------------------------------------------------------------- quads by kind
KIND = {k: dict(p=[], c=[], uv=[]) for k in ('solid', 'ads', 'crowd', 'fence', 'glass', 'led')}
def quad(kind, a, b, c, d, col=(1, 1, 1), e=0.0, uv=((0, 0), (1, 0), (1, 1), (0, 1))):   # a,b bottom; c,d top; counter-clockwise from outside
    K = KIND[kind]; K['p'].append([a, b, c, d]); K['c'].append((*col, e)); K['uv'].append(uv)
def frame(yaw): c, s = math.cos(yaw), math.sin(yaw); return np.array([c, 0, -s]), np.array([s, 0, c])   # right, back
def box(kind, o, size, yaw=0, col=(.5, .5, .5), e=0.0, faces='nsewtb', uvm=None, taper=1.0):
    o = np.asarray(o, float); w, h, d = size; r, b = frame(yaw); up = np.array([0, 1, 0]); P = lambda x, y, z: o + r * x * (taper if y else 1) * w / 2 + up * y * h + b * z * (taper if y else 1) * d / 2; m = uvm or 1
    F = dict(s=((-1, 0, 1), (1, 0, 1), (1, 1, 1), (-1, 1, 1), w), n=((1, 0, -1), (-1, 0, -1), (-1, 1, -1), (1, 1, -1), w), e=((1, 0, 1), (1, 0, -1), (1, 1, -1), (1, 1, 1), d), w=((-1, 0, -1), (-1, 0, 1), (-1, 1, 1), (-1, 1, -1), d), t=((-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1), w), b=((-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1), w))
    for f in faces:
        a = F[f]; ww, hh = a[4], (h if f in 'nsew' else d); quad(kind, *[P(*q) for q in a[:4]], col, e, ((0, 0), (ww / m, 0), (ww / m, hh / m), (0, hh / m)) if uvm else ((0, 0), (1, 0), (1, 1), (0, 1)))
CONC, WHITE, DARK, STEEL, LIME, VIOLET = (.42, .42, .43), (.72, .73, .75), (.035, .037, .042), (.20, .21, .23), (.36, .74, .02), (.12, .04, .40)
inr = lambda s, a, b: (a <= s <= b) if a < b else (s >= a or s <= b)
# ---- walls all the way round, boards and fences
STANDS = [(LEN - 470, LEN - 330, 1, 26, 1), (LEN - 300, LEN - 60, 1, 30, 1), (LEN - 30, 190, 1, 30, 1), (225, 330, 1, 22, 1), (395, 470, 1, 20, 0), (880, 975, 1, 20, 0), (1290, 1440, 1, 18, 0), (1660, 1745, 1, 16, 0), (2215, 2330, 1, 18, 0), (2520, 2610, 1, 14, 0), (3040, 3150, 1, 18, 0)]
hard = {1: np.zeros(N), -1: np.zeros(N)}
for a, ap, c, sg in T['corners']:
    if A['v'][(a - 15) % N] > 52 and A['v'][ap] < 58:
        for q in range(-4, int((c - a) % N * .8) + 6): hard[-sg][(a + q) % N] = 1
step = 2; ad = 0
for side in (1, -1):
    for i in range(0, N, step):
        s0, s1 = i * DS, min((i + step) * DS, LEN); a, b = at(s0, wall(s0, side)), at(s1, wall(s1, side)); a[1] -= .10; b[1] -= .10; o0, o1 = at(s0, wall(s0, side) + side * .38), at(s1, wall(s1, side) + side * .38); up = np.array([0, 1.12, 0])
        P = (b, a, a + up, b + up) if side > 0 else (a, b, b + up, a + up); quad('solid', *P, CONC); Q = (b + up, a + up, o0 + [0, a[1] + 1.12 - o0[1], 0], o1 + [0, b[1] + 1.12 - o1[1], 0]) if side > 0 else (a + up, b + up, o1 + [0, b[1] + 1.12 - o1[1], 0], o0 + [0, a[1] + 1.12 - o0[1], 0]); quad('solid', *Q, tuple(x * 1.15 for x in CONC))
        pitside = side < 0 and inr(s0, LEN - 640, 330)
        # advertising boards in runs, with gaps
        run = int(s0 // 48); u = (s0 % 48) / 48; show = (run * 7 + (3 if side > 0 else 0)) % 5 not in (1,) and not pitside
        if show and i % (step * 6) == 0 and i + step * 6 < N:
            cell = (run * 5 + side) % 12
            for q in range(6):
                t0, t1 = s0 + q * step * DS, s0 + (q + 1) * step * DS; k = side * -.07; a2, b2 = at(t0, wall(t0, side) + k, -.02), at(t1, wall(t1, side) + k, -.02); u0, u1 = q / 6, (q + 1) / 6; up2 = np.array([0, .98, 0])
                if side > 0: quad('ads', b2, a2, a2 + up2, b2 + up2, (1, 1, 1), 1, ((u1, cell), (u0, cell), (u0, cell + 1), (u1, cell + 1)))
                else: quad('ads', a2, b2, b2 + up2, a2 + up2, (1, 1, 1), 1, ((1 - u0, cell), (1 - u1, cell), (1 - u1, cell + 1), (1 - u0, cell + 1)))
        # catch fence
        near_stand = side > 0 and any(inr(s0, (x[0] - 30) % LEN, (x[1] + 30) % LEN) for x in STANDS); fen = near_stand or A['v'][i] > 60 or hard[side][i] or (run % 3 == 0)
        if fen and not pitside:
            f0, f1 = at(s0, wall(s0, side) + side * .2, 1.0), at(s1, wall(s1, side) + side * .2, 1.0); h1 = np.array([0, 2.9, 0]); lean = -LF[i] * side * .55
            quad('fence', f0, f1, f1 + h1, f0 + h1, (1, 1, 1), 0, ((0, 0), (1, 0), (1, .8), (0, .8))); quad('fence', f0 + h1, f1 + h1, f1 + h1 + lean + [0, .5, 0], f0 + h1 + lean + [0, .5, 0], (1, 1, 1), 0, ((0, .8), (1, .8), (1, 1), (0, 1)))
        # impact blocks where cars go straight on
        if hard[side][i]:
            for q in (0, 1):
                s = s0 + q * step * DS / 2 + 1; o = at(s, wall(s, side) - side * .62, -.12); yaw = math.atan2(-D[i][2], D[i][0]); box('solid', o, (1.9, 1.08, .95), yaw, [LIME, WHITE, VIOLET][int(s // 6) % 3], 0, 'nsewt')
# ---- grandstands
def stand(s0, s1, side, rows, roof):
    L = (s1 - s0) % LEN; n = max(2, int(L / 8)); dep = rows * .82; ris = rows * .46; base = 2.6; F = lambda s, back, up: at(s, wall(s, side) + side * (5.5 + back), up); cy = .4
    for q in range(n):
        a, b = s0 + L * q / n, s0 + L * (q + 1) / n
        o = lambda *P: P if side < 0 else (P[1], P[0], P[3], P[2]); y0 = min(at(a, wall(a, side))[1], at(b, wall(b, side))[1]); Y = lambda p, y: np.array([p[0], y0 + y, p[2]])
        f0, f1, b0, b1 = F(a, 0, 0), F(b, 0, 0), F(a, dep, 0), F(b, dep, 0)
        quad('solid', *o(Y(f0, -1), Y(f1, -1), Y(f1, base), Y(f0, base)), (.16, .17, .19)); quad('crowd', *o(Y(f0, base), Y(f1, base), Y(b1, base + ris), Y(b0, base + ris)), tuple(np.array([*(-(b0 - f0 + b1 - f1)[[0, 1, 2]] / np.linalg.norm((b0 - f0 + b1 - f1)[[0, 2]]))]) * [.5, 0, .5] + .5), 0, ((q * 1.0, 0), (q + 1.0, 0), (q + 1.0, rows / 11), (q * 1.0, rows / 11)) if side < 0 else ((q + 1.0, 0), (q * 1.0, 0), (q * 1.0, rows / 11), (q + 1.0, rows / 11)))
        quad('ads', *o(Y(f0, base - 1.25), Y(f1, base - 1.25), Y(f1, base - .1), Y(f0, base - .1)), (1, 1, 1), .8, tuple(((4 - (q % 4) - u if side < 0 else (q % 4) + 1 - u) / 4, 11 * 0 + (int(s0) // 40) % 12 + v) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))) if q // 4 * 4 + 4 <= n else None
        quad('solid', *o(Y(b1, -1), Y(b0, -1), Y(b0, base + ris + (6.5 if roof else 1.2)), Y(b1, base + ris + (6.5 if roof else 1.2)))[::1], (.30, .31, .33)); quad('solid', *o(Y(b0, base + ris), Y(b1, base + ris), Y(b1, base + ris + (6.5 if roof else 1.2)), Y(b0, base + ris + (6.5 if roof else 1.2))), (.42, .43, .46))
        if roof:
            r0, r1 = F(a, 1.5, 0), F(b, 1.5, 0); yb, yf = base + ris + 6.5, base + ris + 7.9; quad('solid', *o(Y(r0, yf), Y(r1, yf), Y(b1, yb), Y(b0, yb))[::-1], (.55, .56, .58)); quad('solid', *o(Y(r0, yf + .5), Y(r1, yf + .5), Y(b1, yb + .5), Y(b0, yb + .5)), WHITE); quad('led', *o(Y(r0, yf), Y(r1, yf), Y(r1, yf + .5), Y(r0, yf + .5)), (1, 1, 1), 2.2, tuple((q / n + u / n, .3) for u in (0, 1, 1, 0)))
            m0, m1 = F(a, dep * .45, 0), F(b, dep * .45, 0); k0, k1 = F(a, dep * .45 + .5, 0), F(b, dep * .45 + .5, 0); ym = yf - (yf - yb) * .45 - .06; quad('solid', *o(Y(m0, ym), Y(m1, ym), Y(k1, ym), Y(k0, ym))[::-1], (1, .93, .80), 7)
            if q % 2 == 0: p = F(a, dep - .4, 0); box('solid', Y(p, base + ris), (.35, 6.5, .35), 0, STEEL, 0, 'nsew'); 
    for s, sg in ((s0, -1), (s1, 1)):   # end walls
        a, b = F(s, 0, 0), F(s, dep, 0); y0 = at(s, wall(s, side))[1]; P = (np.array([a[0], y0 - 1, a[2]]), np.array([b[0], y0 - 1, b[2]]), np.array([b[0], y0 + base + ris + .8, b[2]]), np.array([a[0], y0 + base + .8, a[2]])); quad('solid', *(P if sg * side < 0 else (P[1], P[0], P[3], P[2])), (.24, .25, .27))
for x in STANDS: stand(x[0] % LEN, x[1] % LEN, x[2], x[3], x[4])
# ---- pit lane, pit wall, garages with a glass floor above, and a control tower
PIT = dict(s0=LEN - 560, s1=300, lat=-(7.7 + 5 + 7.0)); py = at(0)[1]; bx0, bx1, bz = -250, 215, 7.7 + 5 + 14.5    # building face, metres south of the line
def B(x, y, z): return np.array([x, y, z], float)
quad('solid', B(-520, .02, 13.2), B(430, .02, 13.2), B(430, .02, 26.2), B(-520, .02, 26.2), (.085, .086, .09)) if False else None
for q in range(40): x0 = -300 + q * 15; quad('solid', B(x0, .1, 15.6), B(x0 + 15, .1, 15.6), B(x0 + 15, 1.15, 15.6), B(x0, 1.15, 15.6), WHITE); quad('solid', B(x0 + 15, .1, 15.0), B(x0, .1, 15.0), B(x0, 1.15, 15.0), B(x0 + 15, 1.15, 15.0), WHITE); quad('solid', B(x0, 1.15, 15.6), B(x0 + 15, 1.15, 15.6), B(x0 + 15, 1.15, 15.0), B(x0, 1.15, 15.0), WHITE)
NG = 24; gw = (bx1 - bx0) / NG
for q in range(NG):
    x0 = bx0 + q * gw; x1 = x0 + gw; z0, z1 = bz, bz + 15; team = q // 2
    quad('solid', B(x0, 0, z0), B(x0 + .5, 0, z0), B(x0 + .5, 4.2, z0), B(x0, 4.2, z0), (.10, .10, .11)); quad('solid', B(x1 - .5, 0, z0), B(x1, 0, z0), B(x1, 4.2, z0), B(x1 - .5, 4.2, z0), (.10, .10, .11))
    quad('solid', B(x0 + .5, 0, z0 + 7), B(x1 - .5, 0, z0 + 7), B(x1 - .5, 4.2, z0 + 7), B(x0 + .5, 4.2, z0 + 7), (.55, .56, .6), .55); quad('solid', B(x0 + .5, 0, z0), B(x0 + .5, 0, z0 + 7), B(x0 + .5, 4.2, z0 + 7), B(x0 + .5, 4.2, z0), (.5, .5, .54), .3); quad('solid', B(x1 - .5, 0, z0 + 7), B(x1 - .5, 0, z0), B(x1 - .5, 4.2, z0), B(x1 - .5, 4.2, z0 + 7), (.5, .5, .54), .3)
    quad('solid', B(x0, .02, z0 + 7), B(x0, .02, z0), B(x1, .02, z0), B(x1, .02, z0 + 7), (.36, .37, .4))
    for t in (.3, .7): zz = z0 + 7 * t; quad('solid', B(x0 + 1, 4.12, zz - .2), B(x1 - 1, 4.12, zz - .2), B(x1 - 1, 4.12, zz + .2), B(x0 + 1, 4.12, zz + .2), (1, .98, .95), 12)
    quad('solid', B(x0 + .5, 4.2, z0), B(x1 - .5, 4.2, z0), B(x1 - .5, 4.2, z0 + 7), B(x0 + .5, 4.2, z0 + 7), (.3, .3, .32)); quad('ads', B(x0, 4.2, z0 - .06), B(x1, 4.2, z0 - .06), B(x1, 5.5, z0 - .06), B(x0, 5.5, z0 - .06), (1, 1, 1), .9, ((1, team), (0, team), (0, team + 1), (1, team + 1)))
    box('solid', B((x0 + x1) / 2 - 3, .02, z0 + 5.4), (2.6, 1.5, 1.0), 0, (.05, .05, .055), 0, 'newt'); box('solid', B((x0 + x1) / 2 + 3.4, .02, z0 + 5.6), (1.6, 1.0, .8), 0, (.4, .05, .04) if q % 3 else (.06, .1, .3), 0, 'newt')
    for lv, (ya, yb, zz) in enumerate(((5.5, 9.4, bz + 1.2), (9.9, 13.6, bz + 3.0))): quad('glass', B(x0, ya, zz), B(x1, ya, zz), B(x1, yb, zz), B(x0, yb, zz), (.7, .8, 1), .9, ((q * 12, lv + 100), (q * 12 + 12, lv + 100), (q * 12 + 12, lv + 101), (q * 12, lv + 101)))
box('solid', B((bx0 + bx1) / 2, 5.42, bz + 8.0), (bx1 - bx0, .12, 16), 0, CONC, 0, 'nt'); box('solid', B((bx0 + bx1) / 2, 9.4, bz + 9.0), (bx1 - bx0 + 2, .5, 17), 0, WHITE, 0, 'nsewtb'); box('solid', B((bx0 + bx1) / 2, 13.6, bz + 8.0), (bx1 - bx0 + 8, .55, 22), 0, WHITE, 0, 'nsewtb'); box('led', B((bx0 + bx1) / 2, 13.75, bz - 3.02), (bx1 - bx0 + 8, .22, .05), 0, (1, 1, 1), 2.4, 'n'); quad('solid', B(bx1, 0, bz + 17), B(bx0, 0, bz + 17), B(bx0, 13.6, bz + 17), B(bx1, 13.6, bz + 17), (.3, .31, .33)); 
for x, f in ((bx0, 'w'), (bx1, 'e')): box('solid', B(x + (-.2 if f == 'w' else .2), 0, bz + 8.5), (.4, 13.6, 17), 0, (.45, .46, .48), 0, 'nsew')
tx = bx1 + 16
for lv in range(7): box('solid', B(tx, lv * 4.2, bz + 7), (13, .5, 13), 0, WHITE, 0, 'nsewtb'); box('glass', B(tx, lv * 4.2 + .5, bz + 7), (12, 3.7, 12), 0, (.75, .85, 1), .8, 'nsew', 2.4)
box('solid', B(tx, 29.4, bz + 7), (14, .6, 14), 0, WHITE, 0, 'nsewtb'); box('ads', B(tx, 22, bz + .4), (11, 5.4, .3), 0, (1, 1, 1), 1.1, 'n')
KIND['ads']['uv'][-1] = ((0, 0), (1, 0), (1, 1), (0, 1))
# paddock: motorhomes and trucks
for q in range(24): x = bx0 + 12 + q * 18.6; cc = [(.12, .04, .40), (.5, .06, .05), (.75, .76, .78), (.05, .22, .5), (.04, .3, .24), (.6, .32, .03), (.07, .07, .08), (.3, .03, .2)][q % 8]; box('solid', B(x, .1, bz + 44), (14, 7.5, 11), 0, cc, 0, 'nsewt'); box('glass', B(x, 1.0, bz + 38.4), (12, 5.2, .12), 0, (.9, .85, .75), 1.1, 'n', 2.4); box('solid', B(x - 4, .1, bz + 64), (3.0, 4.1, 15), 0, (.7, .71, .73), 0, 'nsewt'); box('solid', B(x + 2, .1, bz + 64), (3.0, 4.1, 15), 0, cc, 0, 'nsewt')
# ---- gantries and bridges
def span(s, h, dep, col, kind, cell=0, posts=True):
    lw, rw = wall(s, 1) + 1.2, wall(s, -1) - 1.2; a, b = at(s, lw), at(s, rw); y = at(s)[1]; mid = (a + b) / 2; mid[1] = y + h; L = np.hypot(a[0] - b[0], a[2] - b[2]); i = int(s / DS) % N; yaw = math.atan2(-LF[i][2], LF[i][0]) + math.pi
    box('solid', mid, (L + 2, kind, dep), yaw, col, 0, 'nsewtb')
    for p in (a, b): box('solid', B(p[0], y - .6, p[2]), (.9, h + .7, dep * .8), yaw, col, 0, 'nsew')
    for f, sg in (('n', -1), ('s', 1)):
        r, bk = frame(yaw); o = mid + bk * sg * (dep / 2 + .06) + [0, .15, 0]; ww, hh = L * .82, kind - .3; e1, e2 = r * ww / 2, np.array([0, hh, 0]); u = max(1, round(ww / (hh * 7)))
        P = (o - e1, o + e1, o + e1 + e2, o - e1 + e2) if sg > 0 else (o + e1, o - e1, o - e1 + e2, o + e1 + e2); quad('ads', *P, (1, 1, 1), 1.1, ((0, cell), (u, cell), (u, cell + 1), (0, cell + 1)))
span(LEN - 230, 7.6, 3.4, DARK, 2.7, 0); span(2075, 7.4, 3.2, DARK, 2.6, 4); span(1470, 7.2, 3.0, DARK, 2.5, 7); span(700, 7.2, 3.0, DARK, 2.5, 2)
s = 4.0; lw, rw = wall(s, 1) + .8, wall(s, -1) - .8; a, b = at(s, lw), at(s, rw); mid = (a + b) / 2; box('solid', B(mid[0], 6.3, mid[2]), (.5, .5, abs(a[2] - b[2])), 0, DARK, 0, 'nsewtb'); box('solid', B(mid[0] + 1.4, 6.3, mid[2]), (.5, .5, abs(a[2] - b[2])), 0, DARK, 0, 'nsewtb'); [box('solid', B(p[0] + .7, -.5, p[2]), (2, 7.6, .7), 0, DARK, 0, 'nsew') for p in (a, b)]; box('solid', B(mid[0] - .2, 5.5, mid[2]), (.35, 1.5, 7.4), 0, (.012, .012, .014), 0, 'nsewtb'); LIGHTS = [float(mid[0] - .42), 6.25, float(mid[2])]
# ---- floodlight masts: positions for the game (instanced) and for the bake (real lamps)
MAST = []; s = 20.; side = 1
while s < LEN - 15:
    i = int(s / DS) % N; side = -1 if A['k'][i] > .004 else 1 if A['k'][i] < -.004 else side
    if side < 0 and inr(s, LEN - 620, 330): side = 1
    under = any(inr(s, (x[0] - 4) % LEN, (x[1] + 4) % LEN) for x in STANDS) and side > 0; o = at(s, wall(s, side) + side * (3.2 if not under else 3.0)); tgt = at(s, -side * 1.5); MAST.append([round(float(v), 2) for v in (*o, 25 if not under else 27, *tgt)]); s += 46 if abs(A['k'][i]) < .004 else 40
# ---- braking boards, marshal posts, screens
for a, ap, c, sg in T['corners']:
    if A['v'][(a - 20) % N] < 58 or A['v'][ap] > 62: continue
    bp = min(range(0, 160), key=lambda q: A['v'][(ap - q) % N] - A['v'][ap] - 1e3 * (A['v'][(ap - q) % N] > A['v'][(ap - q - 1) % N] + .01)); top = max(range(5, 130), key=lambda q: A['v'][(ap - q) % N])
    for k, m in enumerate((150, 100, 50)):
        s = (a * DS - m) % LEN; sd = -sg; o = at(s, sd * (lerp(W, s) + min(5.5, lerp(RL if sd > 0 else RR, s) - 1.0)), .35); i = int(s / DS); yaw = math.atan2(-LF[i][2], LF[i][0]) + math.pi; box('solid', o, (1.35, 1.15, .1), yaw, (.75, .75, .76), .25, 'nsewt')
        r, bk = frame(yaw)
        for t in range(3 - k): c0 = o + r * (-.35 + t * .35) + bk * .06 * (1) + [0, .12, 0]; quad('solid', c0 - r * .1, c0 + r * .1, c0 + r * .1 + [0, .9, 0], c0 - r * .1 + [0, .9, 0], (.03, .03, .03))
        for t in range(3 - k): c0 = o + r * (-.35 + t * .35) - bk * .06 + [0, .12, 0]; quad('solid', c0 + r * .1, c0 - r * .1, c0 - r * .1 + [0, .9, 0], c0 + r * .1 + [0, .9, 0], (.03, .03, .03))
for s in np.arange(300, LEN - 650, 310): sd = 1 if int(s) % 620 < 310 else -1; o = at(s, wall(s, sd) + sd * 1.8, -.2); box('solid', o, (2.4, 3.2, 2.0), rng.random(), (.55, .28, .03), 0, 'nsewt'); box('glass', o + [0, 1.6, 0], (2.45, 1.0, 2.05), 0, (.9, .9, .8), .6, 'nsew', 3)
SCR = []
for s, sd in ((360, 1), (1000, 1), (1560, -1), (2360, 1), (3090, 1), (LEN - 500, 1)): o = at(s, wall(s, sd) + sd * 16); g = at(s - 40, 0); yaw = math.atan2(g[0] - o[0], g[2] - o[2]); r, bk = frame(yaw); box('solid', o, (1.2, 6, 1.2), yaw, DARK, 0, 'nsew'); box('solid', o + [0, 6, 0], (13.4, 7.8, .7), yaw, DARK, 0, 'nsewtb'); c0 = o + bk * .4 + [0, 6.3, 0]; quad('ads', c0 - r * 6.4, c0 + r * 6.4, c0 + r * 6.4 + [0, 7.2, 0], c0 - r * 6.4 + [0, 7.2, 0], (1, 1, 1), 1.3, ((0, 12), (1, 12), (1, 14), (0, 14)))
# ---- the hotel: a stack of twisting oval floors with a light strip on every edge
hx, hz = 395, 150
for f in range(17):
    k = f / 16; ang = f * .085; ra, rb = 52 - 14 * k + 6 * math.sin(k * 3.1), 21 - 4 * k; nn = 36; y0 = 3 + f * 4.3; P = []
    for j in range(nn): a = 2 * math.pi * j / nn; x, z = math.cos(a) * ra, math.sin(a) * rb; P.append((x * math.cos(ang) - z * math.sin(ang), x * math.sin(ang) + z * math.cos(ang)))
    for j in range(nn):
        (x0, z0), (x1, z1) = P[j], P[(j + 1) % nn]; q = lambda x, z, y, g=1.0: B(hx + x * g, y, hz + z * g)
        quad('glass', q(x1, z1, y0), q(x0, z0, y0), q(x0, z0, y0 + 3.5), q(x1, z1, y0 + 3.5), (.8, .85, 1), .75, ((j * 3 + 3, f), (j * 3, f), (j * 3, f + 1), (j * 3 + 3, f + 1))); g = 1.05; quad('led', q(x1, z1, y0 + 3.5, g), q(x0, z0, y0 + 3.5, g), q(x0, z0, y0 + 4.1, g), q(x1, z1, y0 + 4.1, g), (1, 1, 1), 1.9, ((j / nn + 1 / nn, k), (j / nn, k), (j / nn, k), (j / nn + 1 / nn, k)))
        quad('solid', q(x0, z0, y0 + 3.5, g), q(x1, z1, y0 + 3.5, g), q(0, 0, y0 + 3.5), q(0, 0, y0 + 3.5), WHITE) if f % 1 == 0 else None; quad('solid', q(x1, z1, y0 + 4.1, g), q(x0, z0, y0 + 4.1, g), q(0, 0, y0 + 4.1), q(0, 0, y0 + 4.1), WHITE) if f in (16,) or f % 4 == 0 else None
# ---- marina: quay, pontoons, yachts. The water itself is drawn by the game
MAR = dict(x0=-430, x1=150, z0=235, z1=430)
for (x0, z0, x1, z1, col) in ((MAR['x0'] - 9, MAR['z0'] - 9, MAR['x1'] + 9, MAR['z0'], CONC), (MAR['x0'] - 9, MAR['z1'], MAR['x1'] + 9, MAR['z1'] + 9, CONC), (MAR['x0'] - 9, MAR['z0'], MAR['x0'], MAR['z1'], CONC), (MAR['x1'], MAR['z0'], MAR['x1'] + 9, MAR['z1'], CONC)): box('solid', B((x0 + x1) / 2, -1.6, (z0 + z1) / 2), (x1 - x0, 2.2, z1 - z0), 0, col, 0, 'nsewt')
def yacht(x, z, yaw, L, tall):
    r, b = frame(yaw); w = L * .22; o = B(x, -.75, z); secs = [(-.5, .82, .0), (-.2, 1, .0), (.15, 1, .02), (.36, .66, .10), (.5, .04, .22)]; h = L * .085
    for (a, wa, ua), (c, wc, uc) in zip(secs, secs[1:]):
        p = lambda t, s, y: o + r * t * L + b * s * w / 2 + [0, y, 0]
        for s in (1, -1): Q = (p(a, s * wa * .7, 0), p(c, s * wc * .5, 0), p(c, s * wc, h * (1 + uc)), p(a, s * wa, h * (1 + ua))); quad('solid', *(Q if s > 0 else (Q[1], Q[0], Q[3], Q[2])), (.8, .81, .83))
        quad('solid', p(a, wa, h * (1 + ua)), p(c, wc, h * (1 + uc)), p(c, -wc, h * (1 + uc)), p(a, -wa, h * (1 + ua)), (.45, .33, .20))
    q0, q1 = o + b * w * .41 - r * L * .5, o - b * w * .41 - r * L * .5; quad('solid', q1, q0, q0 + [0, h, 0], q1 + [0, h, 0], (.75, .76, .78))
    for lv in range(tall): k = 1 - lv * .26; cc = o - r * L * (.12 + lv * .05) + [0, h + lv * 2.1, 0]; box('glass', cc, (L * .50 * k, 1.5, w * .74 * k), yaw, (1, .9, .72), 1.2, 'nsew', 1.6); box('solid', cc + [0, 1.5, 0], (L * .55 * k, .6, w * .82 * k), yaw, (.82, .83, .85), 0, 'nsewtb')
for q in range(19): x = MAR['x0'] + 26 + q * 28.5 + rng.uniform(-3, 3); L = rng.uniform(16, 34); yacht(x, MAR['z1'] - 5 - L * .5, math.pi / 2, L, 1 + int(L > 21) + int(L > 29))
for q in range(9): x = MAR['x0'] + 60 + q * 56 + rng.uniform(-6, 6); L = rng.uniform(24, 46); yacht(x, MAR['z0'] + 6 + L * .5, -math.pi / 2, L, 2 + int(L > 34))
# ---- skyline: towers with setbacks, thickest to the north
def tower(x, z, w, d, h, yaw):
    lv = 1 + int(rng.random() * 3); y = 0
    for k in range(lv): hh = h * ([1], [.68, .32], [.5, .3, .2])[lv - 1][k]; g = 1 - k * .2; box('glass', B(x, y, z), (w * g, hh, d * g), yaw, tuple(rng.uniform(.75, 1) * c for c in ((1, .93, .8) if rng.random() < .6 else (.8, .9, 1))), rng.uniform(.35, .8), 'nsew', 3.4); box('solid', B(x, y + hh, z), (w * g, .8, d * g), yaw, (.12, .12, .14), 0, 't'); y += hh
    if rng.random() < .4: box('solid', B(x, y, z), (w * .08, h * .16, w * .08), yaw, STEEL, 0, 'nsew', None, .2)
    if h > 170: box('led', B(x, y - .5, z), (w * g * 1.02, 1.6, d * g * 1.02), yaw, (1, 1, 1), 1.6, 'nsew')
for q in range(120):
    a = rng.uniform(-2.6, -.5) if q < 84 else rng.uniform(-3.6, .5); R = rng.uniform(900, 1900); x, z = math.cos(a) * R * 1.25 - 30, math.sin(a) * R * .95 + 200
    if tree.query([x, z])[0] < 260: continue
    h = (40 + 210 * rng.random() ** 2.2) * (1.25 if q < 40 else .8); w = rng.uniform(18, 44); tower(x, z, w, w * rng.uniform(.7, 1.3), h, rng.uniform(0, 1.5))
# ---- palms: along the walls, the quay and the paddock road
PALM = []
def palm(x, z, y, s): PALM.append([round(float(v), 2) for v in (x, y, z, s, rng.uniform(0, 6.28))])
for s in np.arange(330, LEN - 640, 15.5):
    for sd in (1, -1):
        if rng.random() < .42: continue
        if sd > 0 and any(inr(s, (x[0] - 12) % LEN, (x[1] + 12) % LEN) for x in STANDS): continue
        off = rng.uniform(6, 17); p = at(s, wall(s, sd) + sd * off)
        i = int(s / DS) % N; dd, jj = tree.query(p[[0, 2]], k=1); 
        if dd < W[jj] + max(RL[jj], RR[jj]) * .5 + 6 and min((jj - i) % N, (i - jj) % N) * DS > 40: continue
        if MAR['x0'] - 4 < p[0] < MAR['x1'] + 4 and MAR['z0'] - 4 < p[2] < MAR['z1'] + 4: continue
        palm(p[0], p[2], p[1] - .5, rng.uniform(.8, 1.25))
for x in np.arange(MAR['x0'], MAR['x1'], 21): palm(x, MAR['z0'] - 6, .5, rng.uniform(.8, 1.1))
for q in range(26): a = 2 * math.pi * q / 26; palm(hx + math.cos(a) * 66, hz + math.sin(a) * 34, 3.0, rng.uniform(.8, 1.15))
print('masts', len(MAST), 'palms', len(PALM), {k: len(v['p']) for k, v in KIND.items()})
# ---------------------------------------------------------------- ground beyond the walls
gx = np.arange(-1500, 1501, 25.); gz = np.arange(-900, 1501, 25.); H = np.zeros((len(gz), len(gx)))
far = np.array([[tree.query([x, z])[0] for x in gx] for z in gz]); ni = np.array([[tree.query([x, z])[1] for x in gx] for z in gz]); lo = np.array([C[np.arange(i - 14, i + 15) % N, 1].min() for i in range(N)])
from scipy.ndimage import gaussian_filter
near = lo[ni]; H = gaussian_filter(near, 2.0); dune = sum(np.sin(gx[None, :] / a + p) * np.cos(gz[:, None] / b + q) * c for a, b, c, p, q in ((95, 130, 2.2, .3, 1.1), (47, 61, 1.0, 2, .4), (210, 160, 4.5, 1, 2.2))); H += np.clip((far - 160) / 500, 0, 1) * (dune + 3); H = np.minimum(H, np.where(far < 95, near, 1e3)) - .55
flat_ = lambda x0, x1, z0, z1, y: H.__setitem__(np.ix_((gz >= z0) & (gz <= z1), (gx >= x0) & (gx <= x1)), y)
flat_(-330, 330, 12, 130, -.02); flat_(MAR['x0'] - 30, MAR['x1'] + 30, MAR['z0'] - 30, MAR['z1'] + 25, .35); flat_(MAR['x0'], MAR['x1'], MAR['z0'], MAR['z1'], -4)
ok = far < 74; H = np.where(ok, np.minimum(H, near - 1.7), H); flat_(-275, 300, 25, 125, -.02)
np.concatenate([np.array([len(gx), len(gz), gx[0], gz[0], 25.], np.float32), H.astype(np.float32).ravel()]).tofile(W_ + '/ground.f32')

# ---------------------------------------------------------------- pack: light-map rectangles for the solid quads, then everything into one file
S = KIND['solid']; P = np.array(S['p']); e1 = np.linalg.norm(P[:, 1] - P[:, 0], axis=1); e1 = np.maximum(e1, np.linalg.norm(P[:, 2] - P[:, 3], axis=1)); e2 = np.maximum(np.linalg.norm(P[:, 3] - P[:, 0], axis=1), np.linalg.norm(P[:, 2] - P[:, 1], axis=1)); dst = tree.query(P.mean(1)[:, [0, 2]])[0]; dens = np.where(dst < 60, 2.9, np.where(dst < 160, 1.4, .5))
for LM in (2048,):
    k = 1.0
    while True:
        w = np.clip(np.ceil(e1 * dens * k), 2, 330).astype(int); h = np.clip(np.ceil(e2 * dens * k), 2, 330).astype(int); o = np.lexsort((-w, -h)); x = y = row = 0; R = np.zeros((len(P), 4), int); fit = True
        for i in o:
            if x + w[i] + 2 > LM: x = 0; y += row; row = 0
            R[i] = (x + 1, y + 1, w[i], h[i]); x += w[i] + 2; row = max(row, h[i] + 2)
        if y + row <= LM: break
        k *= .93
print('lightmap fill', round(k, 2), y + row); json.dump(dict(rows=int(y + row)), open(W_ + '/solidrows.json', 'w')); r = R.astype(float); uv = np.stack([np.stack([r[:, 0] + .5, r[:, 1] + .5], 1), np.stack([r[:, 0] + r[:, 2] - .5, r[:, 1] + .5], 1), np.stack([r[:, 0] + r[:, 2] - .5, r[:, 1] + r[:, 3] - .5], 1), np.stack([r[:, 0] + .5, r[:, 1] + r[:, 3] - .5], 1)], 1) / LM
S['uv'] = uv.tolist(); np.savez(W_ + '/solid.npz', p=P.astype(np.float32), c=np.array(S['c'], np.float32), uv=uv.astype(np.float32)); G = KIND['glass']; np.savez(W_ + '/other.npz', **{k + s_: np.array(v[s_[1]], np.float32) for k, v in KIND.items() if k != 'solid' for s_ in ('_p', '_c')})
# game file: per kind, sorted into sectors by where they are, positions as 1/50 m integers
blob, meta = [], {}; off = 0; SEC = 14
def put(a):
    global off
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); o = off; off += len(b); return o
for k, v in KIND.items():
    p = np.array(v['p'], np.float32); c = np.array(v['c'], np.float32); u = np.array(v['uv'], np.float32); dd, ii = tree.query(p.mean(1)[:, [0, 2]]); sec = np.where(dd < 210, (ii * DS / LEN * SEC).astype(int) % SEC, SEC); od = np.argsort(sec, kind='stable'); p, c, u, sec = p[od], c[od], u[od], sec[od]; cnt = [int((sec == q).sum()) for q in range(SEC + 1)]
    col = np.concatenate([np.sqrt(np.clip(c[:, :3], 0, 1)) * 255, np.clip(c[:, 3:4] * 16, 0, 255)], 1).round().astype(np.uint8); us = 65535 if k == 'solid' else 256
    meta[k] = dict(n=len(p), sec=cnt, p=put(p.reshape(-1, 3).astype(np.float32)), c=put(col), u=put((u * us).round().astype(np.uint16 if k == 'solid' else np.int32).reshape(-1, 2)), us=us)
rb = np.fromfile(W_ + '/ribbon.f32', np.float32).reshape(-1, 4); meta['ribbon'] = dict(rows=N + 1, cols=M, strips=ROWS, strip=rl, p=put(rb.astype(np.float32))); gr = np.fromfile(W_ + '/ground.f32', np.float32); meta['ground'] = dict(nx=len(gx), nz=len(gz), x=float(gx[0]), z=float(gz[0]), d=25., p=put(gr[5:])); meta['mast'] = MAST; meta['palm'] = PALM; meta['marina'] = MAR; meta['lights'] = LIGHTS; meta['pit'] = dict(x0=bx0, x1=bx1, z=bz, n=NG)
open(OUT + '/world.bin', 'wb').write(b''.join(blob)); json.dump(meta, open(OUT + '/world.json', 'w'), separators=(',', ':'))
keep = {k: T[k] for k in ('len', 'n', 'ds', 'x', 'y', 'z', 'k', 'w', 'rl', 'rr', 'kl', 'kr', 'bank', 'e', 'v', 'corners', 'drs', 'det', 'sect', 'lap', 'ph')}; json.dump(keep, open(OUT + '/track.json', 'w'), separators=(',', ':')); json.dump(dict(mast=MAST, mar=MAR), open(W_ + '/bake.json', 'w')); print('bytes', off)
