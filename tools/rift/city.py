"""City kit for Royale: buildings you can walk through from street to roof, neon lettering, sunset light with real lamps."""
from props import *
import base64, time
L2 = ctypes.CDLL('/home/claude/rw/bake2.so'); i4 = np.ctypeslib.ndpointer(np.int32, flags='C'); CI, CF = ctypes.c_int, ctypes.c_float
L2.setup.argtypes = [f4, f4, CI]; L2.setup2.argtypes = [i4, f4, CI, f4, i4, CI, f4, CI]; L2.setlm.argtypes = [f4, CI, CI, f4, CI]; L2.direct.argtypes = [f4, f4, CI, f4, f4, CI, CI, CF, f4]; L2.gather.argtypes = [f4, f4, CI, f4, f4, CI, CF, CF, f4]
F32 = lambda a: np.ascontiguousarray(a, np.float32); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); enc = lambda a: np.clip(np.sqrt(np.clip(a, 0, 4) / 4) * 255 + .5, 0, 255).astype(np.uint8)
FONT = dict(A='02 14 34 42|1444', B='00 04 34 43 33 32 02|32 41 30 00', C='43 34 14 03 01 10 30 41', D='00 04 24 43 41 20 00', E='40 00 04 44|0232', F='00 04 44|0232', G='43 34 14 03 01 10 40 42 22', H='00 04|40 44|0242', I='20 24', K='00 04|44 02 40', L='04 00 40', M='00 04 22 44 40', N='00 04 40 44', O='10 01 03 14 34 43 41 30 10', P='00 04 34 43 32 02', Q='10 01 03 14 34 43 41 30 10|2240', R='00 04 34 43 32 02|2240', S='44 14 03 12 32 41 30 00', T='04 44|2024', U='04 01 10 30 41 44', V='04 20 44', W='04 10 22 30 44', X='0044|0440', Y='04 22 44|2220', Z='04 44 00 40', J='34 31 20 10 01')
FONT['A'] = '00 24 40|1232'; FONT[' '] = ''; FONT['-'] = '1232'; FONT['4'] = '30 34 01 41'; FONT['2'] = '03 14 34 43 00 40'
def strokes(ch):
    out = []
    for seg in FONT.get(ch, '').split('|'):
        p = seg.replace(' ', ''); q = [(int(p[i]) / 4, int(p[i + 1]) / 4) for i in range(0, len(p) - 1, 2)]; out += list(zip(q, q[1:]))
    return out
class City(World):
    def __init__(s, scale=.006):
        super().__init__(scale); s.tag = 'o'; s.QT = []; s.MT = []; s.L = []; s.BLD = []; s.NAV = []; s.LINK = []; s.FL = []; s.P = []; s.JOIN = set(); s.LOOT = []; s.CHEST = []; s.ROOFS = []; s.used = []
    def quad(s, *a, **k): super().quad(*a, **k); s.QT.append(s.tag)
    def mesh(s, *a, **k): super().mesh(*a, **k); s.MT.append(s.tag)
    def node(s, x, y, z, join=False): s.NAV.append([round(float(x), 2), round(float(y), 2), round(float(z), 2)] + ([1] if join else [])); return len(s.NAV) - 1
    def link(s, *a): s.LINK.extend([p, q] for p, q in zip(a, a[1:]))
    def lamp_(s, c, u, v, n, colr, k): s.L.append([*c, *u, *v, *(col(colr) * k), *n])
    # neon words. o: lower left corner, ax: the way the text runs ('x','-x','z','-z'), face: outward normal
    def neon(s, text, o, h, ax, face, colr, k=1.0, t=None, gap=.32, vertical=False, light=True):
        t = t or h * .075; W = h * .62; d = dict(x=(1, 0, 0), z=(0, 0, 1))[ax[-1]]; d = np.array(d, float) * (-1 if ax[0] == '-' else 1); n = np.array(face, float); up = np.array([0, 1., 0]); o = np.array(o, float); yaw = 0 if ax[-1] == 'x' else math.pi / 2; L = len(text)
        for i, ch in enumerate(text):
            p = o - up * i * h * 1.28 if vertical else o + d * i * (W + h * gap)
            for (a, b), (e, f) in strokes(ch): A, B = p + d * a * W + up * b * h, p + d * e * W + up * f * h; s.stick(A + n * .10, B + n * .10, t, colr, n, .95 * k if k <= 1 else 1.0)
        if light: w_ = (L - 1) * (W + h * gap) + W if not vertical else W; hh = h if not vertical else h * 1.28 * L; c = (o + d * w_ / 2 + up * h / 2 if not vertical else o + d * W / 2 + up * (h - hh / 2)) + n * .35; s.lamp_(c, d * w_ / 2, up * hh / 2, n, colr, 2.6 * k); s.lamp_(c + n * .05 - n * .3, d * w_ / 2, up * hh / 2, -n, colr, 2.0 * k) if 0 else None
    def stick(s, A, B, t, c, n, glow):      # one tube of light, a thin box with 5 lit faces
        A, B = np.array(A, float), np.array(B, float); d = B - A; L = np.linalg.norm(d); d /= max(L, 1e-6); q = np.cross(d, n); r = t / 2; A = A - d * r; B = B + d * r; V = [A - q * r - n * r, B - q * r - n * r, B + q * r - n * r, A + q * r - n * r, A - q * r + n * r, B - q * r + n * r, B + q * r + n * r, A + q * r + n * r]; F = [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)]; V = np.array(V); nrm = np.cross(V[5] - V[4], V[6] - V[4]); F = F if nrm @ n > 0 else [f[::-1] for f in F]; s.mesh(V, F, c, 'plain', 0, glow, .99)
    def tubebar(s, a, b, colr, k=.9, t=.07, n=(1, 0, 0), light=1.4):      # straight neon line
        s.stick(a, b, t, colr, np.array(n, float), k); a, b = np.array(a, float), np.array(b, float); c = (a + b) / 2 + np.array(n) * .12; u = (b - a) / 2; v = np.cross(u / max(1e-6, np.linalg.norm(u)), n) * .12; light and s.lamp_(c, u, v, n, colr, light * 6)
class Bld:
    """A building in its own frame: u runs from the back wall to the street front, v along the front."""
    def __init__(b, w, name, x0, z0, x1, z1, front, y=2.0, hf=3.3, fl=2, c='#f6d9c8', trim='#ffffff', inn='#f3ece0', acc='#2f9fa8', layer='plaster', floor='#b98a5c', fln='planks', base=.18):
        b.w, b.name, b.R, b.front, b.y, b.hf, b.fl, b.c, b.trim, b.inn, b.acc, b.layer, b.floor, b.fln = w, name, (x0, z0, x1, z1), front, y + base, hf, fl, c, trim, inn, acc, layer, floor, fln; b.gy = y; b.id = len(w.BLD); b.U, b.V = (x1 - x0, z1 - z0) if front[1] == 'x' else (z1 - z0, x1 - x0); w.BLD.append(b); b.walk = []; b.keep = []; b.r = np.random.RandomState(b.id * 7 + 3); w.used.append(((x0 + x1) / 2, (z0 + z1) / 2, math.hypot(x1 - x0, z1 - z0) / 2 + .5)); b.doors = []; b.top = b.y + hf * fl
    def P(b, u, v): x0, z0, x1, z1 = b.R; return {'+x': (x0 + u, z0 + v), '-x': (x1 - u, z0 + v), '+z': (x0 + v, z0 + u), '-z': (x0 + v, z1 - u)}[b.front]
    def n(b, k): return {'f': b.front, 'b': ('-' if b.front[0] == '+' else '+') + b.front[1], 'r': '+z' if b.front[1] == 'x' else '+x', 'l': '-z' if b.front[1] == 'x' else '-x'}[k]      # front, back, +v, -v as world directions
    def nv(b, k): q = b.n(k); s = 1 if q[0] == '+' else -1; return np.array([s, 0, 0]) if q[1] == 'x' else np.array([0, 0, s])
    def T(b, t): b.w.tag = t
    def bx(b, u0, v0, y0, u1, v1, y1, c, layer='plain', solid=True, tag='i', **k):
        a, e = b.P(u0, v0), b.P(u1, v1); b.w.tag = f'i{b.id}' if tag == 'i' else tag; b.w.box((min(a[0], e[0]), y0, min(a[1], e[1])), (max(a[0], e[0]), y1, max(a[1], e[1])), c, layer, solid=solid, **{'nonav': 1, **k} if solid else k); b.w.tag = 'o'
    def solid(b, u0, v0, y0, u1, v1, y1, mat='wood', **k): a, e = b.P(u0, v0), b.P(u1, v1); b.w.solid((min(a[0], e[0]), y0, min(a[1], e[1])), (max(a[0], e[0]), y1, max(a[1], e[1])), mat, nonav=1, **k)
    def face(b, u0, v0, u1, v1, y0, y1, n, c, layer, tag, d=1, glow=0, gloss=0):      # upright rectangle between two plan points, facing world direction n
        a, e = b.P(u0, v0), b.P(u1, v1); x0, z0, x1, z1 = min(a[0], e[0]), min(a[1], e[1]), max(a[0], e[0]), max(a[1], e[1]); q = {'+x': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], '-x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], '+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], '-z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)]}[n]; b.w.tag = tag; b.w.quad(q, c, layer, d, gloss, glow); b.w.tag = 'o'
    # ---- one wall with holes [(from, to, y0, y1, kind)]. side: f b l r for the outside walls, or None for a partition at u or v = at
    def wall(b, side, a, e, y0, y1, holes, c=None, at=None, ax=None, t=.2, both=None):
        ext = side is not None; U, V = b.U, b.V
        if ext: ax, f = {'f': ('v', U - t), 'b': ('v', 0), 'l': ('u', 0), 'r': ('u', V - t)}[side]; out = b.n(side)
        else: f = at - t / 2; out = None
        TI = getattr(b, 'tint', None); ci = both or b.inn; flr = int(round((y0 - b.y) / b.hf)); ci = TI[(flr * 3 + (0 if ext else 1) + (1 if ax == 'v' else 0)) % len(TI)] if TI and both in (None, b.inn) else ci; G = (lambda p, q: (f, p, f + t, q)) if ax == 'v' else (lambda p, q: (p, f, q, f + t)); I = f'i{b.id}'; ends = ('r', 'l') if ax == 'v' else ('f', 'b'); sides = ('f', 'b') if ax == 'v' else ('r', 'l'); cuts = sorted({a, e, *[q for h in holes for q in h[:2]]}); b.w.tag = 'o'
        def piece(p, q, v0, v1):
            if q - p < .02 or v1 - v0 < .02: return
            g = G(p, q); b.solid(g[0], g[1], v0, g[2], g[3], v1, 'stone' if ext else 'plaster')
            for k in sides: o = b.n(k) == out if ext else False; b.face(*g, v0, v1, b.n(k), (c or b.c) if o else ci, b.layer if o else 'plain', 'o' if o else I, 1.0 if o else .85)
            for k, x in ((ends[0], q), (ends[1], p)):
                if any(abs(x - h[i]) < .01 for h in holes for i in (0, 1)) or (not ext and v1 > y0 + 2.3 and abs(x - (e if k == ends[0] else a)) > .01 and 0): b.face(*g, v0, v1, b.n(k), b.trim, 'plain', 'o' if ext else I, .4)
            for yy, up in ((v1, 1), (v0, 0)):
                if any(abs(yy - h[3 if not up else 2]) < .01 and h[0] <= p + .01 and h[1] >= q - .01 for h in holes): A, B = b.P(g[0], g[1]), b.P(g[2], g[3]); x0, z0, x1, z1 = min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1]); b.w.tag = 'o' if ext else I; b.w.quad([(x0, yy, z1), (x1, yy, z1), (x1, yy, z0), (x0, yy, z0)] if up else [(x0, yy, z0), (x1, yy, z0), (x1, yy, z1), (x0, yy, z1)], b.trim, 'plain', .4); b.w.tag = 'o'
        for p, q in zip(cuts, cuts[1:]):
            hs = [h for h in holes if h[0] <= p + .01 and h[1] >= q - .01]
            if not hs: piece(p, q, y0, y1)
            else: h = hs[0]; piece(p, q, y0, h[2]); piece(p, q, h[3], y1)
        for h in holes:
            if ext and h[4] in 'wgs':      # a pane for when the room behind isn't drawn, and a thin frame
                g = G(h[0], h[1]); m = (g[0] + g[2]) / 2, (g[1] + g[3]) / 2; q = (m[0], g[1], m[0], g[3]) if ax == 'v' else (g[0], m[1], g[2], m[1]); A, B = b.P(q[0], q[1]), b.P(q[2], q[3]); n = b.nv(side); x0, z0, x1, z1 = min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1]); Q = {'+x': [(x1, h[2], z1), (x1, h[2], z0), (x1, h[3], z0), (x1, h[3], z1)], '-x': [(x0, h[2], z0), (x0, h[2], z1), (x0, h[3], z1), (x0, h[3], z0)], '+z': [(x0, h[2], z1), (x1, h[2], z1), (x1, h[3], z1), (x0, h[3], z1)], '-z': [(x1, h[2], z0), (x0, h[2], z0), (x0, h[3], z0), (x1, h[3], z0)]}[out]; b.w.P.append((b.id, Q, b.r.rand()))
                if h[1] - h[0] > 1.9: k = max(2, round((h[1] - h[0]) / 1.6)); [b.w_bar(ax, f + t / 2, h[0] + (h[1] - h[0]) * i / k, h[2], h[3]) for i in range(1, k)]
    def w_bar(b, ax, f, p, y0, y1): g = (f - .03, p - .03, f + .03, p + .03) if ax == 'v' else (p - .03, f - .03, p + .03, f + .03); b.bx(g[0], g[1], y0, g[2], g[3], y1, b.trim, 'plain', False, 'o', d=.4, skip='+y -y')
    # ---- shell of the whole building. win(side, floor) -> kind; door: [(side, centre, width)]
    def shell(b, win, doors, stair='b', roof=True, balcony=None, parapet=.7, skip=()):
        U, V, hf, t = b.U, b.V, b.hf, .2; b.doors = doors; b.sv = 1.45; hs0 = round(1.25 + (hf - 2.1) / hf * 3.9 - 1.08, 2)      # where the ceiling has to open so nobody hits their head
        w = b.w; y = b.y; b.bx(-.1, -.1, b.gy - .6, U + .1, V + .1, y, '#c9bfb2', 'concrete', True, 'o', skip='-y +y', d=.7)
        for fl in range(b.fl):
            y0, y1 = y + fl * hf, y + (fl + 1) * hf
            for sd in 'fblr':
                L = V if sd in 'fb' else U; hs = []
                for (k, c, wd, *q) in doors:
                    if k == sd and fl == (q[0] if q else 0): hs.append((c - wd / 2, c + wd / 2, y0 - .01, y0 + 2.4, 'd'))
                kind = win(sd, fl)
                if kind and (sd, fl) not in skip:
                    pitch, ww, s0, h1 = dict(punch=(3.1, 1.25, .95, 2.3), band=(3.4, 2.5, .95, 2.35), shop=(3.6, 2.7, .5, 2.65), glass=(2.9, 2.55, .12, 2.85), small=(4.2, .9, 1.4, 2.3), bal=(3.3, 1.5, 0, 2.4))[kind]; n = max(1, int((L - .8) / pitch)); 
                    for i in range(n):
                        c = L * (i + .5) / n
                        if any(c - ww / 2 < h[1] + .35 and c + ww / 2 > h[0] - .35 for h in hs): continue
                        if stair == 'b' and sd == 'l' and c < 5.4: continue      # stairs run up this wall
                        hs.append((c - ww / 2, c + ww / 2, y0 + (s0 if kind != 'bal' else -.01), min(y1 - .25, y0 + h1), 'w' if s0 > .3 else 'g'))
                hs.sort(); b.wall(sd, .0 if sd in 'fb' else t, L if sd in 'fb' else L - t, y0, y1, hs)
        # floors with a hole over the stairs, and the stairs
        for fl in range(b.fl + 1):
            yy = y + fl * hf; top = fl == b.fl; hole = 0 < fl <= b.fl and stair and (not top or roof)
            R = [(t, t, U - t, V - t)] if not hole else [(t, t + b.sv, U - t, V - t), (t, t, hs0, t + b.sv), (5.15, t, U - t, t + b.sv)]
            for (a, e, g, h) in R:
                b.T('o' if top else f'i{b.id}'); A, B = b.P(a, e), b.P(g, h); x0, z0, x1, z1 = min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1]); w.quad([(x0, yy, z1), (x1, yy, z1), (x1, yy, z0), (x0, yy, z0)], '#cfc6ba' if top else b.floor, 'concrete' if top else b.fln, .7)
                if fl: b.T(f'i{b.id}'); w.quad([(x0, yy - .2, z0), (x1, yy - .2, z0), (x1, yy - .2, z1), (x0, yy - .2, z1)], '#f4efe6', 'plain', .6); w.solid((x0, yy - .2, z0), (x1, yy, z1), 'wood', nonav=1)
                else: w.solid((x0, yy - .5, z0), (x1, yy, z1), 'stone', nonav=1)
                b.T('o'); b.walk.append((x0, z0, x1, z1, yy))
            if hole:
                for q in ((hs0, t, hs0, t + b.sv, 'f'), (5.15, t, 5.15, t + b.sv, 'b'), (hs0, t + b.sv, 5.15, t + b.sv, 'l')): b.face(*q[:4], yy - .2, yy, b.n(q[4]), '#d9d2c6', 'plain', f'i{b.id}', .4)
                n = 13; st = []; ya = yy - hf
                for i in range(n): u0 = 1.25 + 3.9 * i / n; h = ya + hf * (i + 1) / n; b.bx(u0, t, h - .30, u0 + 3.9 / n, t + b.sv - .05, h, '#c79a6a' if b.fln == 'planks' else '#c9c4ba', b.fln, d=.5, stair=1, mat='wood')
                if not top or True: b.bx(hs0 - .1, t + b.sv - .06, yy, 5.15, t + b.sv + .04, yy + .92, b.trim, 'plaster', d=.5)
                p = [b.P(.72, t + b.sv / 2), b.P(2.3, t + b.sv / 2), b.P(3.6, t + b.sv / 2), b.P(5.65, t + b.sv / 2), b.P(.72, t + b.sv + .85), b.P(5.65, t + b.sv + .95)]; N = [w.node(p[4][0], ya, p[4][1]), w.node(p[0][0], ya, p[0][1]), w.node(p[1][0], ya + hf * .30, p[1][1]), w.node(p[2][0], ya + hf * .64, p[2][1]), w.node(p[3][0], yy, p[3][1]), w.node(p[5][0], yy, p[5][1])]; w.link(*N); b.keep += [N[0], N[-1]]
        if roof:      # hut over the stairs
            h = 2.5; yy = b.top; b.T('o'); wl = lambda u0, v0, u1, v1, y0_, y1_: b.bx(u0, v0, y0_, u1, v1, y1_, b.c, b.layer, True, 'o', d=.7, skip='-y'); h0 = hs0 - .25; wl(h0, 0, 6.3, .2, yy, yy + h); wl(h0, .2, h0 + .2, t + b.sv + .2, yy, yy + h); wl(h0 + .2, t + b.sv, 5.2, t + b.sv + .2, yy, yy + h); wl(5.2, t + b.sv, 6.3, t + b.sv + .2, yy + 2.15, yy + h); wl(6.1, .2, 6.3, t + b.sv, yy, yy + h); b.bx(h0 - .15, -.15, yy + h, 6.45, t + b.sv + .35, yy + h + .16, b.trim, 'plain', True, 'o', d=.6)
        p = parapet; yy = b.top; b.w.ROOFS.append((*b.R, b.c))
        for q in ((0, 0, t, V), (U - t, 0, U, V), (t, 0, U - t, t), (t, V - t, U - t, V)): b.bx(q[0], q[1], yy, q[2], q[3], yy + p, b.c, b.layer, True, 'o', d=.6, skip='-y', top=b.trim, toplayer='plain')
        for (k, c, wd, *q) in doors:      # a step and a point on both sides of every door
            fy = y + (q[0] if q else 0) * hf; o, i = ({'f': (U + 1.2, c), 'b': (-1.2, c), 'l': (c, -1.2), 'r': (c, V + 1.2)}[k], {'f': (U - .9, c), 'b': (.9, c), 'l': (c, .9), 'r': (c, V - .9)}[k]); m = {'f': (U - .1, c), 'b': (.1, c), 'l': (c, .1), 'r': (c, V - .1)}[k]; a, e, g = b.P(*o), b.P(*i), b.P(*m); A = w.node(a[0], b.gy if not q or not q[0] else fy, a[1], True); M_ = w.node(g[0], fy, g[1]); B = w.node(e[0], fy, e[1]); w.link(A, M_, B); b.keep.append(B)
    def part(b, ax, at, a, e, fl, holes=(), c=None, h=None): y0 = b.y + fl * b.hf; b.wall(None, a, e, y0, y0 + (h or b.hf - .2), [(p - q / 2, p + q / 2, y0 - .01, y0 + 2.25, 'd') for p, q in holes], at=at, ax=ax, t=.14, both=c); [b.dn(*((at, p) if ax == 'v' else (p, at)), y0, ax) for p, q in holes]
    def dn(b, u, v, y, ax): N = [b.w.node(*(lambda q: (q[0], y, q[1]))(b.P(u + (k if ax == 'v' else 0), v + (0 if ax == 'v' else k)))) for k in (-.75, 0, .75)]; b.w.link(*N); b.keep += [N[0], N[2]]
    # ---- front dressing
    def eyebrows(b, sides='f', c=None, out=.45):
        for fl in range(b.fl):
            for sd in sides: y = b.y + fl * b.hf + 2.62; q = {'f': (b.U, .3, b.U + out, b.V - .3), 'b': (-out, .3, 0, b.V - .3), 'l': (.3, -out, b.U - .3, 0), 'r': (.3, b.V, b.U - .3, b.V + out)}[sd]; b.bx(q[0], q[1], y, q[2], q[3], y + .12, c or b.trim, 'plain', False, 'o', d=.5)
    def balconies(b, sd='f', floors=None, out=1.4, a=.4, e=None):
        L = b.V if sd in 'fb' else b.U; e = e or L - .4
        for fl in floors or range(1, b.fl):
            y = b.y + fl * b.hf; Q = lambda p0, q0, p1, q1: {'f': (b.U + p0, q0, b.U + p1, q1), 'b': (-p1, q0, -p0, q1), 'l': (q0, -p1, q1, -p0), 'r': (q0, b.V + p0, q1, b.V + p1)}[sd]; q = Q(0, a, out, e); b.bx(q[0], q[1], y - .2, q[2], q[3], y, b.trim, 'plain', True, 'o', d=.6, top='#d9cfc2', toplayer='concrete'); A, B = b.P(q[0], q[1]), b.P(q[2], q[3]); b.walk.append((min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1]), y))
            for k in (Q(out - .08, a, out, e), Q(0, a, out - .08, a + .08), Q(0, e - .08, out - .08, e)): b.bx(k[0], k[1], y, k[2], k[3], y + .25, b.trim, 'plain', False, 'o', d=.4, skip='-y'); b.bx(k[0], k[1], y + .86, k[2], k[3], y + .94, b.acc, 'plain', False, 'o', d=.4); b.solid(*k[:2], y, *k[2:], y + .94, 'metal')
    def pylon(b, text, c, colr, wd=1.6, up=3.2, at=None, h=None, dep=1.68):      # tall fin, out in front of the balconies with the name running down it
        v = at or b.V / 2; y1 = b.top + up; b.bx(b.U + dep - .24, v - wd / 2, b.y + b.hf - .3, b.U + dep, v + wd / 2, y1, c, 'plaster', True, 'o', d=.7); b.bx(b.U - .3, v - .12, b.top + .5, b.U + dep - .24, v + .12, b.top + .9, c, 'plaster', True, 'o', d=.4); h = h or min(1.05, (y1 - b.y - b.hf - .6) / len(text) / 1.28); d = b.n('r'); A = b.P(b.U + dep, v - h * .31 if b.front in ('+x',) else v - h * .31); n = b.nv('f'); ax = {'+x': '-z', '-x': 'z', '+z': 'x', '-z': '-x'}[b.front]; o = np.array([A[0], y1 - .4 - h, A[1]]); o = o + (n * 0); C = b.P(b.U + dep, v); dd = dict(x=np.array([1, 0, 0]), z=np.array([0, 0, 1]))[ax[-1]] * (-1 if ax[0] == '-' else 1); o = np.array([C[0], y1 - .4 - h, C[1]]) - dd * h * .31; b.w.neon(text, o, h, ax, n, colr, vertical=True)
        [b.w.tubebar((*b3(b, b.U + dep + .03, v + q * (wd / 2 - .08), b.y + b.hf + .1),), (*b3(b, b.U + dep + .03, v + q * (wd / 2 - .08), y1 - .1),), colr, .8, .06, n, 0) for q in (-1, 1)]
    def sign(b, text, y, h, colr, sd='f', at=None, back=None):      # flat lettering above a front
        n = b.nv(sd); L = b.V if sd in 'fb' else b.U; W = h * .62; tw = (len(text) - 1) * (W + h * .32) + W; c = at or L / 2; p = {'f': (b.U, c), 'b': (0, c), 'l': (c, 0), 'r': (c, b.V)}[sd]; C = b.P(*p); f = b.n(sd); ax = {'+x': '-z', '-x': 'z', '+z': 'x', '-z': '-x'}[f]; dd = dict(x=np.array([1, 0, 0]), z=np.array([0, 0, 1]))[ax[-1]] * (-1 if ax[0] == '-' else 1)
        if back: q = {'f': (b.U, c - tw / 2 - .4, b.U + .14, c + tw / 2 + .4), 'b': (-.14, c - tw / 2 - .4, 0, c + tw / 2 + .4), 'l': (c - tw / 2 - .4, -.14, c + tw / 2 + .4, 0), 'r': (c - tw / 2 - .4, b.V, c + tw / 2 + .4, b.V + .14)}[sd]; b.bx(q[0], q[1], y - .3, q[2], q[3], y + h + .3, back, 'plain', False, 'o', d=.6)
        b.w.neon(text, np.array([C[0], y, C[1]]) - dd * tw / 2 + n * (.14 if back else 0), h, ax, n, colr)
    def line(b, y, colr, sides='f', light=1.0):
        for sd in sides: q = {'f': (b.U + .04, .2, b.U + .04, b.V - .2), 'b': (-.04, .2, -.04, b.V - .2), 'l': (.2, -.04, b.U - .2, -.04), 'r': (.2, b.V + .04, b.U - .2, b.V + .04)}[sd]; A, B = b.P(*q[:2]), b.P(*q[2:]); b.w.tubebar((A[0], y, A[1]), (B[0], y, B[1]), colr, .8, .07, b.nv(sd), light)
    def awn(b, sd, a, e, y, c1, c2='#fbf7ee', out=1.5): L = b.nv(sd); q = {'f': (b.U, a, b.U, e), 'b': (0, a, 0, e), 'l': (a, 0, e, 0), 'r': (a, b.V, e, b.V)}[sd]; A, B = b.P(*q[:2]), b.P(*q[2:]); f = b.n(sd); b.w.tag = 'o'; awning(b.w, min(A[0], B[0]) if f[1] == 'z' else min(A[1], B[1]), max(A[0], B[0]) if f[1] == 'z' else max(A[1], B[1]), y, A[1] if f[1] == 'z' else A[0], 1 if f[0] == '+' else -1, c1, c2, f[1], .45, out)
    def light(b, u, v, fl, colr='#ffe2b8', k=1.0, s=.9, h=None): y = b.y + fl * b.hf + (h or b.hf - .2) - .02; b.bx(u - s / 2, v - s / 2, y - .05, u + s / 2, v + s / 2, y, colr, 'plain', False, glow=.62, d=.3, skip='+y'); x, z = b.P(u, v); b.w.lamp_((x, y - .08, z), (s / 2, 0, 0), (0, 0, s / 2), (0, -1, 0), colr, 34.0 * k)
def b3(b, u, v, y): x, z = b.P(u, v); return (x, y, z)
# ---------------------------------------------------------------- furniture, all in building coordinates. d: the way it faces (+u, -u, +v, -v)
def rot(d, a, e): return {'+u': (a, e), '-u': (-a, -e), '+v': (-e, a), '-v': (e, -a)}[d]
class Furn:
    def __init__(f, b, u, v, fl, d='+u'): f.b, f.u, f.v, f.y, f.d = b, u, v, b.y + fl * b.hf, d
    def b_(f, a0, e0, y0, a1, e1, y1, c, layer='plain', solid=False, **k): p, q = rot(f.d, a0, e0), rot(f.d, a1, e1); f.b.bx(f.u + min(p[0], q[0]), f.v + min(p[1], q[1]), f.y + y0, f.u + max(p[0], q[0]), f.v + max(p[1], q[1]), f.y + y1, c, layer, solid, **{'d': .5, 'skip': '-y', **k})
    def s_(f, a0, e0, a1, e1, h, mat='wood', y0=0): p, q = rot(f.d, a0, e0), rot(f.d, a1, e1); f.b.solid(f.u + min(p[0], q[0]), f.v + min(p[1], q[1]), f.y + y0, f.u + max(p[0], q[0]), f.v + max(p[1], q[1]), f.y + h, mat)
def bed(b, u, v, fl, d='+u', c='#f4efe8', c2='#2f9fa8', W=1.6): f = Furn(b, u, v, fl, d); f.b_(0, -W / 2, .12, 2.1, W / 2, .34, '#8a6242', 'planks'); f.b_(.05, -W / 2 + .04, .34, 2.06, W / 2 - .04, .56, c, 'fabric'); f.b_(.75, -W / 2 + .02, .56, 2.08, W / 2 - .02, .62, c2, 'fabric'); [f.b_(.12, e - .34, .56, .55, e + .34, .70, '#ffffff', 'fabric') for e in ((-.38, .38) if W > 1.2 else (0,))]; f.b_(-.08, -W / 2 - .1, .0, 0, W / 2 + .1, 1.05, '#8a6242', 'planks'); f.s_(-.08, -W / 2, 2.1, W / 2, .58, 'fabric')
def night(b, u, v, fl, d='+u'): f = Furn(b, u, v, fl, d); f.b_(0, -.24, 0, .42, .24, .5, '#a9764a', 'planks'); f.b_(.13, -.08, .5, .29, .08, .62, '#d9cfc2'); f.b_(.09, -.12, .62, .33, .12, .84, '#ffdca0', glow=.45); f.s_(0, -.24, .42, .24, .5)
def sofa_(b, u, v, fl, d='+u', L=2.0, c='#e07a5f'): f = Furn(b, u, v, fl, d); f.b_(-.42, -L / 2, .1, .42, L / 2, .42, c, 'fabric'); f.b_(-.42, -L / 2, .42, -.18, L / 2, .86, c, 'fabric'); [f.b_(-.18, e, .42, .42, e + .16, .62, c, 'fabric') for e in (-L / 2, L / 2 - .16)]; f.s_(-.42, -L / 2, .42, L / 2, .6, 'fabric')
def ctab(b, u, v, fl, c='#c79a6a', s=.45): f = Furn(b, u, v, fl); f.b_(-s, -s, .34, s, s, .40, c, 'planks'); f.b_(-s * .3, -s * .3, 0, s * .3, s * .3, .34, '#5a4632'); f.s_(-s, -s, s, s, .4)
def rug(b, u, v, fl, a, e, c='#2f9fa8'): f = Furn(b, u, v, fl); f.b_(-a, -e, 0, a, e, .015, c, 'fabric', d=.7); f.b_(-a + .15, -e + .15, .015, a - .15, e - .15, .02, '#f4ead8', 'fabric', d=.7)
def tv(b, u, v, fl, d='+u', c='#7fd4ff'): f = Furn(b, u, v, fl, d); f.b_(0, -.8, .0, .4, .8, .45, '#8a6242', 'planks'); f.b_(.08, -.62, .55, .13, .62, 1.3, '#16191d'); f.b_(.131, -.58, .59, .135, .58, 1.26, c, glow=.22); f.b_(.05, -.1, .45, .2, .1, .56, '#16191d'); f.s_(0, -.8, .4, .8, .5)
def chr(b, u, v, fl, d='+u', c='#f4efe8'): f = Furn(b, u, v, fl, d); f.b_(-.21, -.21, .40, .21, .21, .46, c, 'plain'); f.b_(-.23, -.21, .46, -.18, .21, .92, c, 'plain'); [f.b_(a, e, 0, a + .04, e + .04, .40, '#6b7379') for a in (-.2, .16) for e in (-.2, .16)]
def tabl(b, u, v, fl, a=.5, e=.5, c='#f4efe8', n=4, cc='#ff8a6a'):
    f = Furn(b, u, v, fl); f.b_(-a, -e, .70, a, e, .76, c, 'plain'); f.b_(-.05, -.05, 0, .05, .05, .7, '#6b7379'); f.b_(-.28, -.28, 0, .28, .28, .04, '#6b7379'); f.s_(-a, -e, a, e, .76); [chr(b, u + p, v + q, fl, d, cc) for p, q, d in ((-a - .38, 0, '+u'), (a + .38, 0, '-u'), (0, -e - .38, '+v'), (0, e + .38, '-v'))[:n]]
def desk_(b, u, v, fl, d='+u', L=1.5, scr=True): f = Furn(b, u, v, fl, d); f.b_(-.38, -L / 2, .70, .38, L / 2, .75, '#d9cfc2', 'plain'); [f.b_(-.34, e, 0, .34, e + .05, .7, '#8c949a') for e in (-L / 2 + .02, L / 2 - .07)]; f.s_(-.38, -L / 2, .38, L / 2, .75); scr and (f.b_(-.22, -.3, .86, -.17, .3, 1.24, '#16191d'), f.b_(-.169, -.27, .89, -.165, .27, 1.21, '#8fd8ff', glow=.2), f.b_(-.24, -.06, .75, -.16, .06, .88, '#16191d')); chr(b, *[p + q for p, q in zip((u, v), rot(d, .72, 0))], fl, {'+u': '-u', '-u': '+u', '+v': '-v', '-v': '+v'}[d], '#2f3a48')
def rack(b, u, v, fl, d='+u', L=2.0, H=1.7, D=.5, two=True, cs=('#ff7a59', '#ffd35c', '#33b6b0', '#f4efe4', '#8f6ad0', '#5b8fd9')):
    f = Furn(b, u, v, fl, d); r = b.r; f.b_(-D / 2, -L / 2, 0, D / 2, L / 2, .14, '#d9d2c6'); f.b_(-.02 if two else -D / 2, -L / 2, .14, .02 if two else -D / 2 + .04, L / 2, H, '#eee8de'); n = max(2, int((H - .1) / .46))
    for i in range(n):
        y = .14 + i * (H - .14) / n; i and f.b_(-D / 2, -L / 2, y - .03, D / 2, L / 2, y, '#eee8de')
        for s in ((-1, 1) if two else (1,)):
            e = -L / 2 + .05
            while e < L / 2 - .2: wd = .22 + r.rand() * .4; r.rand() < .88 and f.b_(*( (.05, e, y, D / 2 - .03, min(e + wd, L / 2 - .03), y + .16 + r.rand() * .16) if s > 0 else (-D / 2 + .03, e, y, -.05, min(e + wd, L / 2 - .03), y + .16 + r.rand() * .16)), cs[r.randint(len(cs))], d=.3); e += wd + .03
    f.s_(-D / 2, -L / 2, D / 2, L / 2, H, 'metal')
def counter_(b, u, v, fl, d='+u', L=2.6, c='#2f9fa8', top='#f4efe8', till=True): f = Furn(b, u, v, fl, d); f.b_(-.32, -L / 2, 0, .32, L / 2, 1.0, c, 'planks'); f.b_(-.36, -L / 2 - .04, 1.0, .38, L / 2 + .04, 1.07, top); till and f.b_(-.2, -.2, 1.07, .12, .16, 1.32, '#2a3038'); f.s_(-.32, -L / 2, .32, L / 2, 1.07)
def kitchen(b, u, v, fl, d='+u', L=2.6, c='#dfe8ea'): f = Furn(b, u, v, fl, d); f.b_(0, -L / 2, 0, .6, L / 2, .88, c, 'plain'); f.b_(0, -L / 2, .88, .63, L / 2, .93, '#4a5058'); f.b_(0, -L / 2, 1.5, .34, L / 2, 2.15, c, 'plain', skip=''); f.b_(.1, -.3, .93, .5, .3, .95, '#16191d'); f.b_(0, L / 2, 0, .68, L / 2 + .72, 1.85, '#eef2f4', 'plain'); f.s_(0, -L / 2, .6, L / 2, .93); f.s_(0, L / 2, .68, L / 2 + .72, 1.85)
def bath(b, u, v, fl, d='+u'): f = Furn(b, u, v, fl, d); f.b_(0, -.9, 0, .8, .8, .52, '#ffffff'); f.b_(.09, -.8, .52, .71, .7, .525, '#9fdcea'); f.b_(0, 1.15, 0, .45, 1.75, .8, '#d9cfc2', 'planks'); f.b_(.05, 1.2, .8, .4, 1.7, .86, '#ffffff'); f.b_(.0, 1.2, 1.2, .03, 1.7, 1.9, '#cfe4ee', gloss=.9); f.s_(0, -.9, .8, .8, .52, 'stone'); f.s_(0, 1.15, .45, 1.75, .86)
def art(b, u, v, fl, d='+u', W=1.0, H=.7, k=0, y=1.35): f = Furn(b, u, v, fl, d); P_ = [('#ffd35c', '#e07a5f', '#2f9fa8'), ('#2f4f8f', '#ff8fb0', '#ffd9a0'), ('#f4efe8', '#2fa86a', '#ffb347'), ('#ff7a59', '#8f6ad0', '#5fd8ff')][k % 4]; f.b_(0, -W / 2 - .05, y, .03, W / 2 + .05, y + H + .1, '#fbf7ee', skip=''); f.b_(.03, -W / 2, y + .05, .035, W / 2, y + H + .05, P_[0]); f.b_(.035, -W / 2 + .1, y + .05, .04, W * .1, y + H * .6, P_[1]); f.b_(.035, W * .12, y + H * .35, .04, W * .42, y + H * .85, P_[2])
def plnt(b, u, v, fl, s=1.0, k=1): x, z = b.P(u, v); b.w.tag = f'i{b.id}'; pot(b.w, x, b.y + fl * b.hf, z, s, ['#f4efe8', '#e07a5f', '#2f9fa8'][k % 3], '#4f9a44', True, k); b.w.tag = 'o'
def cab(b, u, v, fl, d='+u', c='#ff4fa0', c2='#5fd8ff'): f = Furn(b, u, v, fl, d); f.b_(-.4, -.34, 0, .4, .34, 1.0, '#1f2430'); f.b_(-.4, -.34, 1.0, .1, .34, 1.85, '#1f2430'); f.b_(.101, -.28, 1.05, .105, .28, 1.5, c2, glow=.35); f.b_(-.4, -.34, 1.62, .32, .34, 1.85, c, glow=.4); f.b_(.1, -.3, 1.0, .4, .3, 1.04, c, glow=.1); f.s_(-.4, -.34, .4, .34, 1.85, 'metal')
def bar(b, u, v, fl, d='+u', L=5, c='#3a2450', lit='#ff4fa0'):
    f = Furn(b, u, v, fl, d); f.b_(-.3, -L / 2, 0, .3, L / 2, 1.05, c, 'planks'); f.b_(-.36, -L / 2, 1.05, .42, L / 2, 1.12, '#f4efe8'); f.b_(.301, -L / 2 + .1, .92, .32, L / 2 - .1, .97, lit, glow=.7); f.s_(-.3, -L / 2, .3, L / 2, 1.12); n = int(L / .9); [(f.b_(.68, e - .17, .68, 1.02, e + .17, .74, '#e8e2d6'), f.b_(.83, e - .02, 0, .87, e + .02, .68, '#8c949a')) for e in [-L / 2 + (i + .5) * L / n for i in range(n)]]; f.b_(-1.6, -L / 2, 0, -1.25, L / 2, 2.1, '#5a4632', 'planks'); r = b.r; [[f.b_(-1.25, -L / 2 + .15 + i * .16, y, -1.16, -L / 2 + .22 + i * .16, y + .2 + r.rand() * .1, ['#4fbf7a', '#ffb347', '#5b8fd9', '#e0567a', '#f4efe8'][r.randint(5)], d=.2) for i in range(int((L - .3) / .16)) if r.rand() < .8] for y in (1.1, 1.55)]; [f.b_(-1.25, -L / 2, y - .04, -1.1, L / 2, y, '#c79a6a', 'planks') for y in (1.1, 1.55)]; f.s_(-1.6, -L / 2, -1.2, L / 2, 2.1)
def bags(b, u, v, fl, k=0): f = Furn(b, u, v, fl); f.b_(-.35, -.2, 0, .35, .2, .55, ['#e07a5f', '#2f9fa8', '#ffd35c', '#8f6ad0'][k % 4], 'fabric'); f.s_(-.35, -.2, .35, .2, .55)
def boxs(b, u, v, fl, n=3, s=.7): r = b.r; [Furn(b, u + p * s, v + q * s, fl).b_(-s / 2, -s / 2, y * s, s / 2 - .02, s / 2 - .02, y * s + s - .02, ['#c79a6a', '#b98a5c'][r.randint(2)], 'crate', True, mat='wood', skip='-y') for p, q, y in ((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, 1, 0))[:n]]
def weights(b, u, v, fl, d='+u'): f = Furn(b, u, v, fl, d); f.b_(-.6, -.2, .4, .6, .2, .48, '#2a3038', 'fabric'); f.b_(-.5, -.1, 0, .5, .1, .4, '#6b7379'); f.b_(-.7, -.62, 1.0, -.64, .62, 1.04, '#c9ced2'); [f.b_(-.82, e, .8, -.52, e + .1, 1.24, '#2a3038') for e in (-.66, .56)]; [f.b_(-.7, e, 0, -.62, e + .06, 1.05, '#ff7a59') for e in (-.42, .36)]; f.s_(-.8, -.6, .6, .6, .6, 'metal')
