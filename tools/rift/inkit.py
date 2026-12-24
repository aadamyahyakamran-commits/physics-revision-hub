"""Kit for the indoor maps. Rooms, openings, breakable panels and props go in; out come lightmap, reflections, light for
characters, which rooms see each other, collision and a walking map."""
import numpy as np, ctypes, json, math, os, base64, time
from PIL import Image, ImageDraw, ImageFont
import kit
from kit import World, col, hx
LIB = ctypes.CDLL('/home/claude/rw/bake2.so'); f4 = np.ctypeslib.ndpointer(np.float32, flags='C'); i4 = np.ctypeslib.ndpointer(np.int32, flags='C'); CI, CF = ctypes.c_int, ctypes.c_float
LIB.setup.argtypes = [f4, f4, CI]; LIB.setup2.argtypes = [i4, f4, CI, f4, i4, CI, f4, CI]; LIB.setlm.argtypes = [f4, CI, CI, f4, CI]; LIB.direct.argtypes = [f4, f4, CI, f4, f4, CI, CI, CF, f4]; LIB.gather.argtypes = [f4, f4, CI, f4, f4, CI, CF, CF, f4]; LIB.look.argtypes = [f4, f4, CI, f4, f4, f4]
REAL = ['paint', 'concrete', 'floor', 'panel', 'tilefloor', 'perf', 'rack', 'vent', 'ceiling', 'carpet', 'wood', 'case', 'plaster', 'corrugated', 'boards', 'marble']
BOOST = 11.0
F32 = lambda a: np.ascontiguousarray(a, np.float32); GLOW = 9.0; WT = .12      # GLOW: light given off by a fully lit face. WT: half a wall
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
class Indoor(World):
    def __init__(s, scale=.004):
        super().__init__(scale); s.LI = {n: i for i, n in enumerate(REAL)}; s.rooms = []; s.ops = []; s.lights = []; s.tag = ''; s.QT = []; s.MT = []; s.dec = []; s.signs = []; s.panels = []; s.NAV = []; s.LINK = []; s.R = {}
    def quad(s, p, c, layer='paint', d=1.0, gloss=.35, glow=0, two=False): s.Q.append((np.asarray(p, float), col(c), s.LI.get(layer, 0), d, gloss, glow)); s.QT.append(s.tag)
    def box(s, a, b, c, layer='paint', gloss=.35, **k): super().box(a, b, c, layer, gloss=gloss, **k)
    def mesh(s, V, F, c, layer='paint', gloss=.35, glow=0, smooth=.6, **k): super().mesh(V, F, c, 'plain', gloss, glow, smooth); s.M[-1]['l'] = s.LI.get(layer, 0); s.MT.append(s.tag)
    def ob(s, c, size, colr='#fff', layer='paint', yaw=0, gloss=.35, glow=0, pitch=0, roll=0): s.obox(c, size, yaw, colr, layer, gloss, glow, pitch, roll)
    def lite(s, a, b, colr, layer='paint', gloss=.35, glow=0): s.ob([(p + q) / 2 for p, q in zip(a, b)], [abs(q - p) for p, q in zip(a, b)], colr, layer, 0, gloss, glow)      # small box, lit at its corners
    # ---------------------------------------------------------------- lights
    def strip(s, c, L, ax='x', colr='#eaf4ff', k=1.0, w=.10, face='-y', house=True, depth=.06):      # a light bar. face: the way it shines
        i = 'xyz'.index(ax); f = 'xyz'.index(face[1]); sg = 1 if face[0] == '+' else -1; o = 3 - i - f; size = [0, 0, 0]; size[i] = L; size[o] = w; size[f] = depth; c = np.array(c, float); s.ob(c, size, colr, 'paint', 0, .3, min(1, k * .8))
        if house: h = list(size); h[o] = w + .07; h[f] = .05; q = c.copy(); q[f] -= sg * (depth / 2 + .02); s.ob(q, h, '#5b6168', 'paint', 0, .5)
        u, v, n = np.zeros(3), np.zeros(3), np.zeros(3); u[i] = L / 2; v[o] = w / 2; n[f] = sg; s.lights.append([*(c + n * (depth / 2 + .012)), *u, *v, *(col(colr) * GLOW * k * BOOST), *n]); house and face == '-y' and s.lights.append([*(c - n * (depth / 2 + .06)), *u, *(v * 2), *(col(colr) * GLOW * k * BOOST * .07), *(-n)])
    def area(s, c, u, v, colr, k, n): s.lights.append([*c, *u, *v, *(col(colr) * k), *n])
    # ---------------------------------------------------------------- rooms
    def room(s, name, x0, z0, x1, z1, h, floor=('#6b6f73', 'floor', .8), wall=('#8b9094', 'concrete', .25), ceil=('#4a4e52', 'concrete', .15), y=0, d=1.0, **k): r = dict(name=name, b=[x0, z0, x1, z1], h=h, y=y, f=floor, w=wall, c=ceil, d=d, **k); s.rooms.append(r); s.R[name] = r; return r
    def door(s, x, z, ax, w=1.3, h=2.25, kind='open', y=0, y0=0, **k): s.ops.append(dict(x=x, z=z, ax=ax, w=w, h=h, kind=kind, y=y, y0=y0, **k))      # ax: the way the wall runs. y0: sill
    def openings(s, ax, line, a, b): return [o for o in s.ops if o['ax'] == ax and abs((o['z'] if ax == 'x' else o['x']) - line) < .02 and a - .01 < (o['x'] if ax == 'x' else o['z']) < b + .01]
    def shell(s):
        for r in s.rooms:
            s.tag = r['name']; x0, z0, x1, z1 = r['b']; y, h = r['y'], r['h']; fc, fl, fg = r['f']; wc, wl, wg = r['w']; cc, cl, cg = r['c']
            if not r.get('nofloor'): s.quad([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], fc, fl, r['d'] * 1.1, fg)
            if not r.get('noceil'): s.quad([(x0, y + h, z0), (x1, y + h, z0), (x1, y + h, z1), (x0, y + h, z1)], cc, cl, r['d'] * .6, cg); s.solid((x0, y + h, z0), (x1, y + h + .4, z1), 'stone', nonav=1)
            for ax, line, a, b, sg in (('x', z0, x0, x1, 1), ('x', z1, x0, x1, -1), ('z', x0, z0, z1, 1), ('z', x1, z0, z1, -1)):
                hs = [((o['x'] if ax == 'x' else o['z']) - o['w'] / 2, (o['x'] if ax == 'x' else o['z']) + o['w'] / 2, o['y'] + o['y0'], o['y'] + o['y0'] + o['h']) for o in s.openings(ax, line, a, b)]; hs = [q for q in hs if q[2] < y + h and q[3] > y]; f = line + sg * WT; cuts = sorted({a, b, *[v for q in hs for v in q[:2]]})
                def piece(u0, u1, v0, v1):
                    if u1 - u0 < .01 or v1 - v0 < .01: return
                    lo, hi = min(line, f), max(line, f); A, B = ((u0, v0, lo), (u1, v1, hi)) if ax == 'x' else ((lo, v0, u0), (hi, v1, u1)); s.solid(A, B, 'stone', nonav=1); P = (lambda u, v: (u, v, f)) if ax == 'x' else (lambda u, v: (f, v, u)); q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]; s.quad(q if (ax == 'x') == (sg > 0) else q[::-1] if 0 else [q[1], q[0], q[3], q[2]], wc, wl, r['d'], wg)
                for u0, u1 in zip(cuts, cuts[1:]):
                    q = [t for t in hs if t[0] <= u0 + .01 and t[1] >= u1 - .01]
                    if not q: piece(u0, u1, y, y + h)
                    else: t = q[0]; piece(u0, u1, y, t[2]); piece(u0, u1, t[3], y + h)
        for o in s.ops: s.frame(o)
        s.tag = ''
    def at(s, x, z, y=.5):
        for r in s.rooms:
            b = r['b']
            if b[0] <= x <= b[2] and b[1] <= z <= b[3] and r['y'] - .3 <= y <= r['y'] + r['h'] + .3: return r['name']
        return min(s.rooms, key=lambda r: max(r['b'][0] - x, x - r['b'][2], 0) + max(r['b'][1] - z, z - r['b'][3], 0) + abs(y - r['y'] - 1) * .2)['name']
    def frame(s, o):
        ax, u, ln = o['ax'], (o['x'] if o['ax'] == 'x' else o['z']), (o['z'] if o['ax'] == 'x' else o['x']); w, h, y0 = o['w'], o['h'], o['y'] + o['y0']; P = lambda a, b, c: (a, b, ln + c) if ax == 'x' else (ln + c, b, a); s.tag = s.at(*((u, ln + .3) if ax == 'x' else (ln + .3, u)), y0 + .5); k = o['kind']; T = WT + .035; c = o.get('fc', '#3b4148'); t = .07
        def bx(u0, u1, v0, v1, dd=T, cc=c, layer='paint', **q): s.lite(P(u0, v0, -dd), P(u1, v1, dd), cc, layer, .5, **q)
        if k in ('open', 'boards', 'glass', 'gdoor'):
            bx(u - w / 2 - .02, u - w / 2 + t, y0, y0 + h); bx(u + w / 2 - t, u + w / 2 + .02, y0, y0 + h); bx(u - w / 2 + t, u + w / 2 - t, y0 + h - t, y0 + h + .02)
            for q in (-1, 1): A, B = P(u + q * (w / 2 - t / 2) - t / 2, y0, -T), P(u + q * (w / 2 - t / 2) + t / 2, y0 + h, T); s.solid(np.minimum(A, B), np.maximum(A, B), 'metal', nonav=1)
            if o['y0'] > .1: bx(u - w / 2, u + w / 2, y0 - .02, y0 + .05, T + .03)
        if k == 'glass':
            n = max(1, round(w / 1.5)); [bx(u - w / 2 + w * i / n - .025, u - w / 2 + w * i / n + .025, y0, y0 + h, .05) for i in range(1, n)]; A, B = P(u - w / 2, y0, -.02), P(u + w / 2, y0 + h, .02); s.solid(np.minimum(A, B), np.maximum(A, B), 'glass', nonav=1, noclimb=1); s.dec.append(dict(q=[P(u - w / 2 + t, y0 + .04, 0), P(u + w / 2 - t, y0 + .04, 0), P(u + w / 2 - t, y0 + h - t, 0), P(u - w / 2 + t, y0 + h - t, 0)], kind='glass', c=(.55, .7, .78), tag=s.tag))
        if k in ('soft', 'boards'): s.panels.append(dict(o=o, k=k, u=u, ln=ln, ax=ax, w=w, h=h, y=y0))
        s.tag = ''
    def makepanels(s):      # each breakable panel comes in up to three looks: whole, broken, reinforced
        for i, p in enumerate(s.panels):
            u, ln, ax, w, h, y = p['u'], p['ln'], p['ax'], p['w'], p['h'], p['y']; P = lambda a, b, c: (a, b, ln + c) if ax == 'x' else (ln + c, b, a); T = WT + .004; r = np.random.RandomState(i + 5)
            def slab(u0, u1, v0, v1, d0, d1, c, layer, gloss=.2, uv=True): A, B = P(u0, v0, d0), P(u1, v1, d1); a, b = np.minimum(A, B), np.maximum(A, B); s.box(tuple(a), tuple(b), c, layer, solid=False, gloss=gloss, d=.7)
            A, B = P(u - w / 2, y, -T), P(u + w / 2, y + h, T); p['box'] = [*np.round(np.minimum(A, B), 3).tolist(), *np.round(np.maximum(A, B), 3).tolist()]; p['room'] = [s.at(*((u, ln + q) if ax == 'x' else (ln + q, u)), y + 1) for q in (-.6, .6)]
            if p['k'] == 'soft':
                n = max(1, round(w / 1.2)); s.tag = f'p{i}a'
                for j in range(n): a, b = u - w / 2 + w * j / n, u - w / 2 + w * (j + 1) / n; [slab(a + .004, b - .004, y, y + h, q * T - q * .03, q * T, '#d9d3c4', 'plaster', .12) for q in (-1, 1)]
                [s.lite(P(u - w / 2, y + h - .10, -T - .012), P(u + w / 2, y + h - .02, T + .012), '#c77a2e'), s.lite(P(u - w / 2, y, -T - .012), P(u + w / 2, y + .10, T + .012), '#3b4148')]
                s.tag = f'p{i}b'; stud = lambda a, v0, v1: s.lite(P(a - .022, v0, -.05), P(a + .022, v1, .05), '#8d949a', 'paint', .6)
                for j in range(n * 2 + 1): a = u - w / 2 + w * j / (n * 2); full = j in (0, n * 2); stud(a, y, y + h) if full else (stud(a, y, y + .18 + r.rand() * .35), stud(a, y + h - .15 - r.rand() * .3, y + h))
                s.lite(P(u - w / 2, y, -.05), P(u + w / 2, y + .05, .05), '#8d949a'); s.lite(P(u - w / 2, y + h - .05, -.05), P(u + w / 2, y + h, .05), '#8d949a')
                for q in (-1, 1):      # torn edges of board
                    for base, sg in ((y, 1), (y + h, -1)):
                        m = n * 5; e = [.10 + r.rand() * .34 for _ in range(m + 1)]; V = []; F = []
                        for j in range(m + 1): a = u - w / 2 + w * j / m; V += [P(a, base, q * T), P(a, base + sg * e[j], q * T), P(a, base, q * (T - .03)), P(a, base + sg * e[j], q * (T - .03))]
                        for j in range(m): a = j * 4; F += [(a, a + 4, a + 5, a + 1), (a + 1, a + 5, a + 4, a), (a + 1, a + 5, a + 7, a + 3), (a + 3, a + 7, a + 5, a + 1), (a + 2, a + 3, a + 7, a + 6), (a + 6, a + 7, a + 3, a + 2)]
                        s.mesh(V, F, '#cfc8b8', 'plaster', .1, smooth=.95)
                for _ in range(n * 7): a = u + (r.rand() - .5) * w * 1.1; d = (r.rand() - .5) * 1.7; sz = .05 + r.rand() * .16; s.ob(P(a, y + .02, d), (sz, .025, sz * (.6 + r.rand())), '#cfc8b8', 'plaster', r.rand() * 3, .1)
                s.tag = f'p{i}c'
                for q in (-1, 1): slab(u - w / 2, u + w / 2, y, y + h, q * T, q * (T + .035), '#7f8890', 'panel', .9); [s.lite(P(u - w / 2 + .05, y + v, q * (T + .035)), P(u + w / 2 - .05, y + v + .11, q * (T + .075)), '#d9a21f', 'paint', .5) for v in (.45, h - .6)]; [s.lite(P(u + e * (w / 2 - .09) - .05, y + .05, q * (T + .035)), P(u + e * (w / 2 - .09) + .05, y + h - .05, q * (T + .07)), '#4a5158', 'paint', .6) for e in (-1, 1)]
            else:
                s.tag = f'p{i}a'; n = 5
                for q in (-1, 1):
                    for j in range(n): v = y + h * (j + .5) / n; L = w / 2 + .06 + r.rand() * .05; a = P(u, v, q * (WT + .055)); s.ob(a, (L * 2, h / n * .86, .035) if ax == 'x' else (.035, h / n * .86, L * 2), '#b48a5a', 'boards', 0, .1, 0, *( (0, (r.rand() - .5) * .05) if ax == 'x' else ((r.rand() - .5) * .05, 0)))
                s.tag = f'p{i}b'
                for q in (-1, 1):
                    for e in (-1, 1):
                        for j in range(n):
                            if r.rand() < .4: continue
                            v = y + h * (j + .5) / n; L = .10 + r.rand() * .18; s.ob(P(u + e * (w / 2 + .04 - L / 2), v, q * (WT + .055)), (L, h / n * .8, .035) if ax == 'x' else (.035, h / n * .8, L), '#a57c4e', 'boards', 0, .1)
                for _ in range(6): s.ob(P(u + (r.rand() - .5) * w, y + .025, (r.rand() - .5) * 1.5), (.1 + r.rand() * .4, .03, .12), '#a57c4e', 'boards', r.rand() * 3, .1)
        s.tag = ''
    # ---------------------------------------------------------------- dressing
    def tube(s, pts, r, c, n=8, layer='paint', gloss=.5):      # a pipe or cable through points
        P = [np.array(p, float) for p in pts]; V = []; F = []; up = np.array([0, 1., 0])
        for i, p in enumerate(P):
            d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); a = np.cross(d, up if abs(d[1]) < .9 else np.array([1., 0, 0])); a /= np.linalg.norm(a); b = np.cross(d, a); m = 1.0
            if 0 < i < len(P) - 1: e = P[i] - P[i - 1]; e /= np.linalg.norm(e); m = 1 / max(.5, float(e @ d))
            V += [p + (a * math.cos(t) + b * math.sin(t)) * r * m for t in np.arange(n) / n * 2 * math.pi]
        F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(len(P) - 1) for i in range(n)]; F += [tuple(range(n)), tuple(range((len(P) - 1) * n, len(P) * n))[::-1]]; s.mesh(V, F, c, layer, gloss, 0, .5)
    def pipe(s, a, b, r, c='#8c949a', flange=2.4, n=10):
        a, b = np.array(a, float), np.array(b, float); s.tube([a, b], r, c, n); L = np.linalg.norm(b - a); d = (b - a) / L
        if flange: [s.tube([a + d * (t - .035), a + d * (t + .035)], r * 1.28, '#5d656b', n) for t in np.arange(flange / 2, L, flange)]
    def tray(s, a, b, w=.45, cables=6, c='#7d858b', seed=0):      # ladder tray full of cables, hung from the ceiling
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; n = np.cross(d, [0, 1, 0]); r = np.random.RandomState(seed + int(L * 10)); ax = abs(d[0]) > .5; sz = lambda l, h, t: (l, h, t) if ax else (t, h, l); m = (a + b) / 2
        for q in (-1, 1): s.ob(m + n * q * w / 2, sz(L, .09, .02), c, 'paint', 0, .6)
        for t in np.arange(.2, L, .55): s.ob(a + d * t - [0, .03, 0], sz(.035, .02, w), c, 'paint', 0, .6)
        cs = ['#15181b', '#1d2226', '#2a5a78', '#20262b', '#8a4a1c', '#14171a', '#2d6b74']
        for i in range(cables): o = (i + .5) / cables * w * .86 - w * .43; K = max(2, int(L / 1.6)); s.tube([a + d * L * k / K + n * (o + (r.rand() - .5) * .05) + [0, .012 + r.rand() * .035 + (i % 2) * .03, 0] for k in range(K + 1)], .017 + r.rand() * .012, cs[r.randint(len(cs))], 5, gloss=.25)
    def hang(s, x, z, y0, y1): s.lite((x - .01, y0, z - .01), (x + .01, y1, z + .01), '#6b7278')
    def duct(s, a, b, w, h, c='#9aa1a6', seg=1.2):
        a, b = np.array(a, float), np.array(b, float); ax = abs(b[0] - a[0]) > .1; L = abs((b - a)[0 if ax else 2]); m = (a + b) / 2; s.box(*[tuple(m + q * np.array([L / 2, h / 2, w / 2] if ax else [w / 2, h / 2, L / 2])) for q in (-1, 1)], c, 'paint', solid=False, gloss=.6, d=.5)
        for t in np.arange(0, L + .01, seg): p = m.copy(); p[0 if ax else 2] += t - L / 2; s.ob(p, (.05, h + .06, w + .06) if ax else (w + .06, h + .06, .05), '#7f878d', 'paint', 0, .6)
    def faceq(s, a, b, n, c, layer, gloss=.35, glow=0, d=1):      # one face of a box between corners a and b, mapped 0..1
        x0, y0, z0 = a; x1, y1, z1 = b; q = {'+x': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], '-x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], '+z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], '-z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)]}[n]; s.quad(q, c, layer, d, gloss, glow)
    def racks(s, x, z, n, ax='x', face=1, w=.8, dep=1.1, h=2.25, back='rack', c='#ffffff', body='#262b30', gap=()):      # a row of cabinets starting at x,z
        for i in range(n):
            if i in gap: continue
            a, b = ((x + i * w, 0, z - dep / 2), (x + (i + 1) * w, h, z + dep / 2)) if ax == 'x' else ((x - dep / 2, 0, z + i * w), (x + dep / 2, h, z + (i + 1) * w)); f, k = ('z', 'x') if ax == 'x' else ('x', 'z'); s.faceq(a, b, ('+' if face > 0 else '-') + f, c, 'rack', .55, d=.8); s.faceq(a, b, ('-' if face > 0 else '+') + f, c if back == 'rack' else '#50575d', back, .5, d=.6); s.quad([(a[0], h, b[2]), (b[0], h, b[2]), (b[0], h, a[2]), (a[0], h, a[2])], body, 'paint', .3)
            if i == 0 or i - 1 in gap: s.faceq(a, b, '-' + k, '#50575d', 'vent', .5, d=.6)
            if i == n - 1 or i + 1 in gap: s.faceq(a, b, '+' + k, '#50575d', 'vent', .5, d=.6)
        run = [i for i in range(n) if i not in gap]; st = 0
        while st < len(run):
            e = st
            while e + 1 < len(run) and run[e + 1] == run[e] + 1: e += 1
            p, q = run[st] * w, (run[e] + 1) * w; s.solid((x + p, 0, z - dep / 2) if ax == 'x' else (x - dep / 2, 0, z + p), (x + q, h, z + dep / 2) if ax == 'x' else (x + dep / 2, h, z + q), 'metal', nonav=1, noclimb=1); st = e + 1
    def case(s, x, y, z, w, h, d, c='#5a6268', solid=True, yaw=0):
        a, b = (x - w / 2, y, z - d / 2), (x + w / 2, y + h, z + d / 2); [s.faceq(a, b, n, c, 'case', .4, d=.8) for n in ('+x', '-x', '+z', '-z')]; s.quad([(a[0], b[1], b[2]), (b[0], b[1], b[2]), (b[0], b[1], a[2]), (a[0], b[1], a[2])], c, 'case', .8, .4); solid and s.solid(a, b, 'metal')
    def cab(s, a, b, front, c='#6d757b', layer='vent', side='paint', solid=True, gloss=.45, noclimb=0):      # a cabinet: detailed front, plain sides
        n = {'+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z'}; [s.faceq(a, b, k, c, layer if k == front else side, gloss, d=.8) for k in n]; s.quad([(a[0], b[1], b[2]), (b[0], b[1], b[2]), (b[0], b[1], a[2]), (a[0], b[1], a[2])], c, 'paint', .4, gloss); solid and s.solid(a, b, 'metal', nonav=1 if b[1] - a[1] > 1.2 else 0, **({'noclimb': 1} if noclimb else {}))
    def screen(s, c, w, h, ax, sg, img, k=.55, body=True):      # a lit display. ax/sg: the way it faces
        c = np.array(c, float); u = np.array([sg, 0, 0]) if ax == 'z' else np.array([0, 0, -sg]); n = np.array([0, 0, sg]) if ax == 'z' else np.array([sg, 0, 0]); q = [c - u * w / 2 - [0, h / 2, 0], c + u * w / 2 - [0, h / 2, 0], c + u * w / 2 + [0, h / 2, 0], c - u * w / 2 + [0, h / 2, 0]]
        if body: s.ob(c - n * .025, (w + .05, h + .05, .04) if ax == 'z' else (.04, h + .05, w + .05), '#15181b', 'paint', 0, .6)
        s.dec.append(dict(q=[p + n * .004 for p in q], kind='sign', img=img, glow=k, c=(1, 1, 1), tag=s.tag or s.at(c[0], c[2], c[1])))
        if w * h > .8: s.area(c + n * .03, u * w / 2, np.array([0, h / 2, 0]), s.signcol(img), 1.6 * k, n)
    def signcol(s, img): return '#9fc4d8'
    def sign(s, c, w, h, ax, sg, img, colr='#ffffff', glow=0, floor=False, yaw=0):      # painted lettering on a wall or the floor
        c = np.array(c, float)
        if floor: a = np.array([math.cos(yaw), 0, -math.sin(yaw)]); b = np.array([-math.sin(yaw), 0, -math.cos(yaw)]); q = [c - a * w / 2 - b * h / 2, c + a * w / 2 - b * h / 2, c + a * w / 2 + b * h / 2, c - a * w / 2 + b * h / 2]
        else: u = np.array([sg, 0, 0]) if ax == 'z' else np.array([0, 0, -sg]); q = [c - u * w / 2 - [0, h / 2, 0], c + u * w / 2 - [0, h / 2, 0], c + u * w / 2 + [0, h / 2, 0], c - u * w / 2 + [0, h / 2, 0]]
        s.dec.append(dict(q=q, kind='sign', img=img, glow=glow, c=col(colr), tag=s.tag or s.at(c[0], c[2], c[1])))
    def trim(s, name, base='#30363b', rail=None, pil=0, pc=None, pd=.14, top=None, seed=0):      # skirting, bumper rails, columns and conduits along a room's walls
        r = s.R[name]; s.tag = name; x0, z0, x1, z1 = r['b']; y, h = r['y'], r['h']; rg = np.random.RandomState(seed + len(name))
        for ax, line, a, b, sg in (('x', z0, x0, x1, 1), ('x', z1, x0, x1, -1), ('z', x0, z0, z1, 1), ('z', x1, z0, z1, -1)):
            f = line + sg * WT; a, b = a + WT, b - WT; hs = sorted(((o['x'] if ax == 'x' else o['z']) - o['w'] / 2 - .05, (o['x'] if ax == 'x' else o['z']) + o['w'] / 2 + .05, o['y0']) for o in s.openings(ax, line, a, b)); P = lambda u, v, o: (u, v, f + sg * o) if ax == 'x' else (f + sg * o, v, u)
            def runs(lo):
                c = a; out = []
                for q in hs:
                    if q[2] > lo: continue
                    if q[0] > c: out.append((c, q[0]))
                    c = max(c, q[1])
                if b > c: out.append((c, b))
                return out
            for u0, u1 in runs(.2): s.lite(P(u0, y, 0), P(u1, y + .13, .03), base, 'paint', .4)
            if rail: [s.lite(P(u0 + .05, y + .92, .0), P(u1 - .05, y + 1.06, .05), rail, 'paint', .4) for u0, u1 in runs(1.0) if u1 - u0 > .4]
            if pil:
                n = max(1, round((b - a) / pil))
                for i in range(n + 1):
                    u = a + (b - a) * i / n
                    if any(q[0] - .25 < u < q[1] + .25 for q in hs): continue
                    A, B = P(max(a, u - .16), y, 0), P(min(b, u + .16), y + h, pd); s.box(tuple(np.minimum(A, B)), tuple(np.maximum(A, B)), pc or r['w'][0], r['w'][1], solid=pd > .2, d=.6, nonav=1, skip='-y +y')
            if top: [s.tube([P(a + .02, y + h - .32 - i * .11, .06 + (i % 2) * .015), P(b - .02, y + h - .32 - i * .11, .06 + (i % 2) * .015)], .022 + .012 * (i % 2), top, 6) for i in range(3)]
        s.tag = ''
    def node(s, x, y, z): s.NAV.append([round(x, 2), round(y, 2), round(z, 2)]); return len(s.NAV) - 1
    def link(s, *a): s.LINK.extend([p, q] for p, q in zip(a, a[1:]))
    def stairs(s, x0, z0, x1, z1, y0, y1, dirn, c='#7a8187', layer='perf', nodes=True):
        n = max(2, round((y1 - y0) / .235)); L = (z1 - z0) if dirn[1] == 'z' else (x1 - x0); pts = []
        for i in range(n):
            y = y0 + (y1 - y0) * (i + 1) / n; k = i if dirn[0] == '+' else n - 1 - i; a, b = L * k / n, L * (k + 1) / n; lo, hi = ((x0, y - .07, z0 + a), (x1, y, z0 + b)) if dirn[1] == 'z' else ((x0 + a, y - .07, z0), (x0 + b, y, z1)); s.box(lo, hi, c, layer, solid=False, gloss=.5, d=.7); s.solid((lo[0], y - .3, lo[2]), hi, 'metal', stair=1, nonav=1); pts.append(((lo[0] + hi[0]) / 2, y, (lo[2] + hi[2]) / 2))
        for q in ((x0 - .05, x0), (x1, x1 + .05)) if dirn[1] == 'z' else ((z0 - .05, z0), (z1, z1 + .05)):
            a, b = pts[0], pts[-1]; m = (q[0] + q[1]) / 2; A, B = ((m, a[1] - .12, a[2]), (m, b[1] - .12, b[2])) if dirn[1] == 'z' else ((a[0], a[1] - .12, m), (b[0], b[1] - .12, m)); s.tube([A, B], .07, '#d9a21f', 4); s.tube([np.array(A) + [0, 1.05, 0], np.array(B) + [0, 1.05, 0]], .022, '#c9ced2', 6)
            for t in (0, .5, 1): p = np.array(A) * (1 - t) + np.array(B) * t; s.tube([p, p + [0, 1.05, 0]], .018, '#c9ced2', 5)
        if nodes: v = (0, 1) if dirn == '+z' else (0, -1) if dirn == '-z' else (1, 0) if dirn == '+x' else (-1, 0); a, b = pts[0], pts[-1]; N = [s.node(a[0] - v[0] * .8, y0, a[2] - v[1] * .8), s.node(*pts[n // 3]), s.node(*pts[2 * n // 3]), s.node(b[0] + v[0] * .7, y1, b[2] + v[1] * .7)]; s.link(*N); return N
    def railing(s, a, b, y, c='#c9ced2', solid=True):
        a, b = np.array([a[0], y, a[1]], float), np.array([b[0], y, b[1]], float); L = np.linalg.norm(b - a); [s.tube([a + [0, h, 0], b + [0, h, 0]], .022, c, 6) for h in (.55, 1.05)]; n = max(1, round(L / 1.5)); [s.tube([a + (b - a) * i / n, a + (b - a) * i / n + [0, 1.05, 0]], .02, c, 6) for i in range(n + 1)]; m, M_ = np.minimum(a, b), np.maximum(a, b); s.lite((m[0] - .015, y, m[2] - .015), (M_[0] + .015, y + .1, M_[2] + .015), '#d9a21f'); solid and s.solid((m[0] - .04, y, m[2] - .04), (M_[0] + .04, y + 1.05, M_[2] + .04), 'metal', nonav=1)
    # ---------------------------------------------------------------- bake and write
    def finish2(s, out, name, lm=(2048, 2048), dens=15, q=(9, 100), sun=None, sunc=(0, 0, 0), skyt=(0, 0, 0), skyh=(0, 0, 0), meta=None, grid=1.2, spawns=None, fast=False, pack_only=False):
        t0 = time.time(); s.makepanels(); W, H = lm;
        if 'nav' in __import__('sys').argv:
            f = f'{kit.META}/{name}.json'; J = json.load(open(f)); xs = [r['b'] for r in s.rooms]; J['nav'], pn = s.navmap(grid, min(b[0] for b in xs), min(b[1] for b in xs), max(b[2] for b in xs), max(b[3] for b in xs)); J.update(meta or {}); [q.update(n=pn[i]) for i, q in enumerate(J['panels'])]; json.dump(J, open(f, 'w'), separators=(',', ':')); print('nav only', J['nav']['n'], len(s.NAV)); return
        sun = np.asarray(sun or (0, 1, 0), float); sun /= np.linalg.norm(sun); Q = s.Q; S = [F32(sun), F32(sunc)]; K = [F32(skyt), F32(skyh)]
        PV, PN, PC, PL, PG, PT, PI, PR, PE = [], [], [], [], [], [], [], [], []
        for mi, m in enumerate(s.M):
            V = m['V']; tr = np.array([(f[0], f[i], f[i + 1]) for f in m['F'] for i in range(1, len(f) - 1)]); fi = np.array([k for k, f in enumerate(m['F']) for i in range(1, len(f) - 1)]); a = V[tr]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-10; tr, fn, ar, fi = tr[ok], fn[ok] / ar[ok][:, None], ar[ok], fi[ok]
            vn = np.zeros_like(V); [np.add.at(vn, tr[:, j], fn * ar[:, None]) for j in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); cn = vn[tr]; bad = np.einsum('ijk,ik->ij', cn, fn) < m['s']; cn = np.where(bad[..., None], fn[:, None], cn); P = V[tr]; c = m['c']; C = np.array([[c(p, k) for p in t] for t, k in zip(P, fi)]) if callable(c) else np.broadcast_to(col(c), P.shape); n = len(P)
            PV.append(P.reshape(-1, 3)); PN.append(cn.reshape(-1, 3)); PC.append(C.reshape(-1, 3)); PL.append(np.full(n * 3, m['l'])); PG.append(np.full(n * 3, (128 + m['e'] * 127) if m['e'] else m['g'] * 127)); PT.append(P); PI += [s.MT[mi] or s.at(P[..., 0].mean(), P[..., 2].mean(), P[..., 1].mean())] * n; PE.append(C.mean(1) * (GLOW * m['e'])); PR.append(np.broadcast_to(C.mean(1), (n, 3)))
        QT = [t or s.at(q[0][:, 0].mean(), q[0][:, 2].mean(), q[0][:, 1].mean()) for q, t in zip(Q, s.QT)]; qt = np.concatenate([np.stack([p[[0, 1, 2]], p[[0, 2, 3]]]) for p, *_ in Q]); qa = np.repeat(np.array([x[1] for x in Q]), 2, 0); qe = np.repeat(np.array([x[1] * GLOW * x[5] for x in Q]), 2, 0); qi = np.repeat(np.arange(len(Q)), 2); ptag = np.array(PI, object); qtag = np.array(QT, object)
        tri = np.concatenate([qt, *PT]); alb = np.concatenate([qa, *PR]); em = np.concatenate([qe, *PE]); tq = np.r_[qi, np.full(len(tri) - len(qi), -1)]; tt = np.r_[np.repeat(qtag, 2), ptag]; live = np.array([not (len(t) > 1 and t[0] == 'p' and t[1:-1].isdigit() and t[-1] in 'bc') for t in tt])      # broken and reinforced looks don't block light
        E = [(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[3] - p[0])) for p, *_ in Q]
        while True:
            sz = [(max(2, int(math.ceil(e[0] * dens * x[3])) + 1), max(2, int(math.ceil(e[1] * dens * x[3])) + 1)) for e, x in zip(E, Q)]; order = sorted(range(len(Q)), key=lambda i: -min(sz[i])); x = y = hg = 0; pos = [None] * len(Q); ok = True
            for i in order:
                w, h = sz[i]; r = h > w; w, h = (h, w) if r else (w, h)
                if w + 2 > W: ok = False; break
                if x + w + 2 > W: x = 0; y += hg; hg = 0
                if y + h + 2 > H: ok = False; break
                pos[i] = (x + 1, y + 1, int(r)); x += w + 2; hg = max(hg, h + 2)
            if ok: break
            dens *= .96
        print(name, 'quads', len(Q), 'texels/m %.1f' % dens, 'tris', len(tri), 'lights', len(s.lights), 'boxes', len(s.B), 'panels', len(s.panels), flush=True)
        LIB.setup(F32(tri[live].reshape(-1, 9)), F32(alb[live]), int(live.sum())); qp = np.array([np.concatenate([p[0], p[1], p[3]]) for p, *_ in Q]); qc = np.array([(*pos[i], *sz[i]) for i in range(len(Q))])[:, [0, 1, 3, 4, 2]]; LIB.setup2(np.ascontiguousarray(tq[live], np.int32), F32(em[live]), int(live.sum()), F32(qp), np.ascontiguousarray(qc, np.int32), len(Q), F32(np.array(s.lights).reshape(-1, 15)), len(s.lights))
        SP, SN, SI = [], [], []; UV = np.zeros((len(Q), 4, 2)); qn = np.array([np.cross(p[1] - p[0], p[3] - p[0]) for p, *_ in Q]); qn /= np.linalg.norm(qn, axis=1, keepdims=True)
        for i, (p, *_ ) in enumerate(Q):
            w, h = sz[i]; x, y, r = pos[i]; e0, e1 = min(.25, .012 / max(.02, E[i][0])), min(.25, .012 / max(.02, E[i][1])); U, V_ = np.meshgrid(np.clip(np.arange(w) / (w - 1), e0, 1 - e0), np.clip(np.arange(h) / (h - 1), e1, 1 - e1)); P = p[0] + (p[1] - p[0]) * U[..., None] + (p[3] - p[0]) * V_[..., None]; X, Y = np.meshgrid(np.arange(w), np.arange(h)); ix, iy = (x + Y, y + X) if r else (x + X, y + Y); SP.append(P.reshape(-1, 3)); SN.append(np.broadcast_to(qn[i], (w * h, 3))); SI.append((iy * W + ix).ravel()); UV[i] = [((x + (b if r else a) + .5) / W, (y + (a if r else b) + .5) / H) for a, b in ((0, 0), (w - 1, 0), (w - 1, h - 1), (0, h - 1))]
        SP, SN, SI = F32(np.concatenate(SP)), F32(np.concatenate(SN)), np.concatenate(SI); VP, VN = F32(np.concatenate(PV)), F32(np.concatenate(PN)); nq_, nv = len(SP), len(VP); buf = np.zeros((H * W, 3), np.float32); full = np.zeros((len(tri), 3), np.float32)
        def D(P, N, k=q[0]): o = np.zeros((len(P), 3), np.float32); LIB.direct(P, N, len(P), *S, 16, k, .012, o); return o
        def G(P, N, k=q[1]): o = np.zeros((len(P), 3), np.float32); LIB.gather(P, N, len(P), *K, k, 80, .012, o); return o
        def store(a, v): buf[SI] = a; full[len(qi):] = v.reshape(-1, 3, 3).mean(1); LIB.setlm(buf, W, H, F32(full[live]), int(live.sum()))
        dq, dv = D(SP, SN), D(VP, VN); print('direct %.0fs' % (time.time() - t0), nq_, 'texels', nv, 'corners', flush=True); store(dq, dv); gq = gv = 0
        for b in range(2): gq, gv = G(SP, SN, q[1] if b else 36), G(VP, VN, q[1] if b else 36); print('bounce %.0fs' % (time.time() - t0), flush=True); store(dq + gq, dv + gv)
        # smooth the bounce light inside each chart, keep direct light crisp
        from scipy.ndimage import uniform_filter; o = 0; gs = np.empty_like(gq); ds = np.empty_like(dq)
        for i in range(len(Q)): w, h = sz[i]; a = gq[o:o + w * h].reshape(h, w, 3); k = (min(5, h | 1) if h > 2 else 1, min(5, w | 1) if w > 2 else 1, 1); gs[o:o + w * h] = uniform_filter(uniform_filter(a, k, mode='nearest'), k, mode='nearest').reshape(-1, 3); ds[o:o + w * h] = uniform_filter(dq[o:o + w * h].reshape(h, w, 3), (3 if h > 5 else 1, 3 if w > 5 else 1, 1), mode='nearest').reshape(-1, 3); o += w * h
        Lq = ds + gs; Lv = dv + gv; store(Lq, Lv); img = np.zeros((H * W, 3), np.float32); own = np.zeros(H * W, bool); img[SI] = Lq; own[SI] = True; img = img.reshape(H, W, 3); own = own.reshape(H, W)
        for _ in range(2):
            acc = np.zeros_like(img); cnt = np.zeros((H, W, 1), np.float32)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): o2 = np.roll(own, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * o2[..., None]; cnt += o2[..., None]
            m = ~own & (cnt[..., 0] > 0); img[m] = (acc / np.maximum(cnt, 1))[m]; own |= m
        s.enc = lambda a: np.clip(np.sqrt(np.clip(a, 0, 4) / 4) * 255 + .5, 0, 255).astype(np.uint8); Image.fromarray(s.enc(img)).save(f'{out}/{name}_lm.webp', quality=90, method=6)
        # reflections: one map per room, folded into a square, sharp and rough
        look = lambda O, d: (lambda o: (LIB.look(F32(O), F32(d), len(O), *K, o), o)[1])(np.zeros((len(O), 3), np.float32)); nr = len(s.rooms); cols = 8; A = 256; atlas = np.zeros((2048, 2048, 3), np.float32); pc = []
        def octd(n): u, v = np.meshgrid((np.arange(n) + .5) / n * 2 - 1, (np.arange(n) + .5) / n * 2 - 1); u, v = u * n / (n - 4), v * n / (n - 4); y = 1 - abs(u) - abs(v); t = np.maximum(-y, 0); d = np.stack([u - np.sign(u) * t, y, v - np.sign(v) * t], -1); return d / np.linalg.norm(d, axis=-1, keepdims=True)
        for i, r in enumerate(s.rooms):
            b = r['b']; c = np.array(r.get('probe') or [(b[0] + b[2]) / 2, r['y'] + min(1.9, r['h'] * .5), (b[1] + b[3]) / 2], float); pc.append(np.round(c, 2).tolist()); y, x = (i // cols) * A, (i % cols) * A; d = octd(A).reshape(-1, 3); j = np.random.RandomState(1); atlas[y:y + A, x:x + A] = np.mean([look(np.broadcast_to(c, d.shape), (lambda e: e / np.linalg.norm(e, axis=1, keepdims=True))(d + j.randn(*d.shape) * .004)) for _ in range(4)], 0).reshape(A, A, 3); a = 64; d = octd(a).reshape(-1, 3); acc = 0
            for _ in range(90): acc = acc + look(np.broadcast_to(c, d.shape), (lambda e: e / np.linalg.norm(e, axis=1, keepdims=True))(d + j.randn(*d.shape) * .22))
            atlas[1536 + (i // 32) * a:1536 + (i // 32) * a + a, (i % 32) * a:(i % 32) * a + a] = (acc / 90).reshape(a, a, 3)
        Image.fromarray(np.clip(np.sqrt(np.clip(atlas, 0, 16) / 16) * 255 + .5, 0, 255).astype(np.uint8)).save(f'{out}/{name}_rf.webp', quality=88, method=6); print('reflections %.0fs' % (time.time() - t0), flush=True)
        # light on characters: six directions at points through the rooms
        xs = [r['b'] for r in s.rooms]; X0, Z0, X1, Z1 = min(b[0] for b in xs), min(b[1] for b in xs), max(b[2] for b in xs), max(b[3] for b in xs); g = 1.5; gw, gh = int((X1 - X0) / g) + 1, int((Z1 - Z0) / g) + 1; ys = [1.0, 3.6]; gp = np.array([(X0 + (i + .5) * g, y, Z0 + (j + .5) * g) for y in ys for j in range(gh) for i in range(gw)]); dd = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float); P = np.repeat(gp, 6, 0); Nn = np.tile(dd, (len(gp), 1)); gl = D(F32(P), F32(Nn), 8) + G(F32(P), F32(Nn), 64); grid_b = base64.b64encode(s.enc(gl).tobytes()).decode()
        for q in s.dec: P = np.array(q['q'], float); n_ = np.cross(P[1] - P[0], P[3] - P[0]); n_ /= np.linalg.norm(n_); q['n'] = n_; Pn = np.repeat((n_ if q['kind'] == 'sign' else n_)[None], 4, 0); q['L'] = D(F32(P * .96 + P.mean(0) * .04 + Pn * .02), F32(Pn), 9) + G(F32(P * .96 + P.mean(0) * .04 + Pn * .02), F32(Pn), 64)
        # which rooms can see each other, through every opening
        idx = {r['name']: i for i, r in enumerate(s.rooms)}; vis = np.eye(nr, dtype=bool); st = live & np.array([not (t[0] == 'p' and t[1:-1].isdigit()) for t in tt]); LIB.setup(F32(tri[st].reshape(-1, 9)), F32(alb[st]), int(st.sum())); LIB.setup2(np.ascontiguousarray(tq[st], np.int32), F32(np.zeros((int(st.sum()), 3))), int(st.sum()), F32(qp), np.ascontiguousarray(qc, np.int32), len(Q), F32(np.zeros((1, 15))), 0); rr = np.random.RandomState(9)
        LIB.hitd = None; dist = np.zeros
        def clearray(a, b): d = b - a; L = np.linalg.norm(d, axis=1, keepdims=True); d = d / L; o = np.zeros((len(a), 3), np.float32); LIB.gap(F32(a), F32(d), F32(L[:, 0] - .02), len(a), o[:, 0].copy()) if 0 else None; return LIB_vis(a, d, L[:, 0] - .02)
        for i in range(nr):
            for j in range(i):
                A_, B_ = s.rooms[i], s.rooms[j]; pt = lambda r, n: np.c_[rr.uniform(r['b'][0] + .15, r['b'][2] - .15, n), rr.uniform(r['y'] + .1, r['y'] + r['h'] - .1, n), rr.uniform(r['b'][1] + .15, r['b'][3] - .15, n)]; vis[i, j] = vis[j, i] = bool(clearray(pt(A_, 30000), pt(B_, 30000)).any())
        for o in s.ops:      # rooms joined by an opening always count
            a, b = [s.at(*((o['x'], o['z'] + k) if o['ax'] == 'x' else (o['x'] + k, o['z'])), o['y'] + o['y0'] + .4) for k in (-.4, .4)]; vis[idx[a], idx[b]] = vis[idx[b], idx[a]] = True
        for k in s.R:      # platforms etc. share a room by name prefix
            pass
        print('rooms seen on average %.1f of %d' % (vis.sum(1).mean(), nr), '%.0fs' % (time.time() - t0), flush=True)
        nv_, pn = s.navmap(grid, X0, Z0, X1, Z1)
        s.write2(out, name, dict(P=np.concatenate([np.concatenate([x[0] for x in Q]), VP]), N=np.concatenate([np.repeat(qn, 4, 0), VN]), C=np.concatenate([np.repeat(np.array([x[1] for x in Q]), 4, 0), np.concatenate(PC)]), L=np.r_[np.repeat([x[2] for x in Q], 4), np.concatenate(PL)], G=np.r_[np.repeat([(128 + x[5] * 127) if x[5] else x[4] * 127 for x in Q], 4), np.concatenate(PG)], uv=np.concatenate([UV.reshape(-1, 2), np.zeros((nv, 2))]), lv=np.concatenate([np.zeros((len(Q) * 4, 3)), Lv]), quad=len(Q), I=np.concatenate([np.arange(len(Q))[:, None] * 4 + np.array([[0, 1, 2, 0, 2, 3]]).repeat(len(Q), 0)]).reshape(-1, 3), T=np.r_[qtag, ptag]), D, G, idx, dict(rooms=[dict(n=r['name'], b=r['b'], y=r['y'], h=r['h'], p=pc[i], v=[int(k) for k in np.nonzero(vis[i])[0]]) for i, r in enumerate(s.rooms)], grid=dict(x=X0, z=Z0, g=g, w=gw, h=gh, y=ys, d=grid_b), nav=nv_, panels=[dict(b=p['box'], k=p['k'], r=[idx[a] for a in p['room']], n=pn[i], a=p['ax']) for i, p in enumerate(s.panels)], bounds=[X0, Z0, X1, Z1], indoor=True, **(meta or {}))); print('done %.0fs' % (time.time() - t0))
    def navmap(s, grid, X0, Z0, X1, Z1):
        # ---- walking map
        n = int(max(X1 - X0, Z1 - Z0) / grid) + 2; half = n * grid / 2; ox, oz = (X0 + X1) / 2, (Z0 + Z1) / 2; BX = np.array([[*b['min'], *b['max']] for b in s.B] + [p['box'] for p in s.panels if p['k'] == 'soft']); gx = lambda i: -half + (i + .5) * grid
        def hit(x, z, y, r=.40): return bool(((BX[:, 0] < x + r) & (BX[:, 3] > x - r) & (BX[:, 2] < z + r) & (BX[:, 5] > z - r) & (BX[:, 1] < y + 1.75) & (BX[:, 4] > y + .62)).any())
        okc = np.zeros((n, n), bool)
        for j in range(n):
            for i in range(n): okc[j, i] = any(r['b'][0] < gx(i) < r['b'][2] and r['b'][1] < gx(j) < r['b'][3] and r['y'] == 0 and not r.get('nofloor') for r in s.rooms) and not hit(gx(i), gx(j), 0)
        DIR = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]; nav = np.zeros((n, n), np.uint8)
        for j in range(n):
            for i in range(n):
                if okc[j, i]:
                    for k, (dx, dz) in enumerate(DIR):
                        a, b = i + dx, j + dz
                        if 0 <= a < n and 0 <= b < n and okc[b, a] and all(not hit(gx(i) + dx * grid * t, gx(j) + dz * grid * t, 0, .36) for t in (.25, .5, .75)): nav[j, i] |= 1 << k
        for o in s.ops:      # a point in every doorway, so narrow doors always connect
            if o['kind'] in ('open', 'boards') and o['y0'] < .3 and o['y'] == 0: v = (0, 1) if o['ax'] == 'x' else (1, 0); s.link(*[s.node(o['x'] + v[0] * k, 0, o['z'] + v[1] * k) for k in (-.8, 0, .8)])
        pn = [[s.node(p['u'] if p['ax'] == 'x' else p['ln'] + k, p['y'], p['ln'] + k if p['ax'] == 'x' else p['u']) for k in (-.8, .8)] if p['k'] == 'soft' else None for p in s.panels]
        return dict(n=n, g=grid, half=half, m=base64.b64encode(nav.tobytes()).decode(), x=s.NAV, l=s.LINK), pn
    def write2(s, out, name, d, D, G, idx, meta):
        nq = d['quad'] * 4; P, N = d['P'], d['N']; vl = np.arange(len(P)) >= nq; corner = np.tile([(0, 0, 0), (255, 0, 0), (255, 255, 0), (0, 255, 0)], (d['quad'], 1)); nv = len(P) - nq; I = np.r_[d['I'], nq + np.arange(nv).reshape(-1, 3)]; tag = np.r_[np.repeat(d['T'][:d['quad']], 2), d['T'][d['quad']:]]; room = lambda t: idx[t] if t in idx else meta['panels'][int(t[1:-1])]['r'][0]; vt = np.zeros(len(P), int); tr = np.array([room(t) for t in tag]); vt[I.ravel()] = np.repeat(tr, 3); lay = d['L']
        # panels are seen from two rooms: pick the reflection of the side each face looks into
        e = np.zeros((len(P), 3), int); e[:nq] = corner; e[nq:] = s.enc(d['lv'][nq:]); rec = np.c_[np.round(P / s.scale), lay, np.round(N * 127), np.clip(d['G'], 0, 255).round(), np.round(np.clip(d['C'], 0, 1) ** (1 / 2.2) * 255), np.where(vl, 255, 0), np.round(d['uv'] * 65535), e, vt].astype(np.int64); VB, IB, chunks = [], [], []; vo = io = 0; names = [r['n'] for r in meta['rooms']] + sorted({t for t in tag if t not in idx}, key=lambda t: (int(t[1:-1]), t[-1]))
        def add(rc, ii, nm, extra=None):
            nonlocal vo, io
            u, inv = np.unique(rc, axis=0, return_inverse=True); inv = inv.ravel()[ii.ravel()]; _, first = np.unique(inv, return_index=True); order = inv[np.sort(first)]; m = np.zeros(len(u), int); m[order] = np.arange(len(order)); u = u[order]; inv = m[inv]; p = u[:, :3] * s.scale; VB.append(u); IB.append(inv); chunks.append([vo, len(u), io, len(inv), *np.round(np.r_[p.min(0), p.max(0)], 2).tolist(), nm]); vo += len(u); io += len(inv)
        for nm in names:
            k = tag == nm
            if k.any(): t = I[k]; u, inv = np.unique(t, return_inverse=True); add(rec[u], inv.reshape(-1, 3), nm)
        # lettering, screens and glass: corner-lit quads on their own sheet
        sheet, where = signsheet(sorted({q['img'] for q in s.dec if q['kind'] == 'sign'})); sheet.save(f'{out}/{name}_sg.webp', quality=88, method=6)
        for kind, nm in (('sign', '#sign'), ('glass', '#glass')):
            for ri, r in enumerate(meta['rooms']):
                l = [q for q in s.dec if q['kind'] == kind and q['tag'] == r['n']]
                if not l: continue
                P = np.concatenate([np.array(q['q'], float) for q in l]); Nn = np.repeat(np.array([np.cross(np.subtract(q['q'][1], q['q'][0]), np.subtract(q['q'][3], q['q'][0])) for q in l]), 4, 0); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); L = np.concatenate([q['L'] for q in l]); uv = np.concatenate([[(where[q['img']][0], where[q['img']][3]), (where[q['img']][2], where[q['img']][3]), (where[q['img']][2], where[q['img']][1]), (where[q['img']][0], where[q['img']][1])] if kind == 'sign' else [(0, 1), (1, 1), (1, 0), (0, 0)] for q in l]); C = np.repeat(np.array([q['c'] for q in l]), 4, 0); g = np.repeat([(128 + q.get('glow', 0) * 127) if q.get('glow') else 0 for q in l], 4)
                rc = np.c_[np.round((P + (Nn * .004 if kind == 'sign' else 0)) / s.scale), np.zeros(len(P)), np.round(Nn * 127), g, np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255), np.full(len(P), 255), np.round(uv * 65535), s.enc(L), np.full(len(P), ri)].astype(np.int64); add(rc, np.arange(len(l))[:, None] * 4 + np.array([0, 1, 2, 0, 2, 3]), nm + r['n'])
        V = np.concatenate(VB); I2 = np.concatenate(IB); big = max(c[1] for c in chunks) > 65535; sb = lambda a: a.astype(np.int8).view(np.uint8)
        b = b''.join([V[:, 0:4].astype('<i2').tobytes(), np.c_[sb(V[:, 4:7].copy()).reshape(-1, 3), V[:, 7].astype(np.uint8)].astype(np.uint8).tobytes(), V[:, 8:12].astype(np.uint8).tobytes(), V[:, 12:14].astype('<u2').tobytes(), V[:, 14:18].astype(np.uint8).tobytes(), I2.astype('<u4' if big else '<u2').tobytes()]); open(f'{out}/{name}.bin', 'wb').write(b)
        json.dump(dict(verts=len(V), index=len(I2), wide=bool(big), scale=s.scale, chunks=chunks, boxes=[[*b_['min'], *b_['max'], ['stone', 'wood', 'metal', 'glass', 'fabric', 'rock'].index(b_['mat']) if b_['mat'] in ('stone', 'wood', 'metal', 'glass', 'fabric', 'rock') else 0, (1 if b_.get('nonav') else 0) | (2 if b_.get('stair') else 0) | (4 if b_.get('noclimb') else 0)] for b_ in s.B], **meta), open(f'{kit.META}/{name}.json', 'w'), separators=(',', ':')); print(name, 'verts', len(V), 'tris', len(I2) // 3, 'chunks', len(chunks), len(b) // 1024, 'KB')
LIB.seen = None
def LIB_vis(a, d, L): o = np.zeros(len(a), np.int32); LIB.clearway(F32(a), F32(d), F32(L), len(a), o); return o > 0
try: LIB.clearway.argtypes = [f4, f4, f4, CI, i4]
except AttributeError: pass
# ---------------------------------------------------------------- lettering
FONTS = ['/home/claude/prh/tools/rift/fonts/SairaCondensed-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']
def font(px):
    for f in FONTS:
        if os.path.exists(f): return ImageFont.truetype(f, px)
    return ImageFont.load_default()
def signsheet(names):      # 'text:WORDS', 'mono:...' or a drawn picture 'pic:name'
    W = 2048; H = 1024; im = Image.new('RGBA', (W, H), (255, 255, 255, 0)); x = y = hg = 0; where = {}
    for n in sorted(names, key=lambda q: q[:4]):
        k, v = n.split(':', 1); t = PICS[v]() if k == 'pic' else words(v); 
        if x + t.width + 4 > W: x = 0; y += hg + 4; hg = 0
        im.paste(t, (x + 2, y + 2)); where[n] = ((x + 2) / W, (y + 2) / H, (x + 2 + t.width) / W, (y + 2 + t.height) / H); x += t.width + 4; hg = max(hg, t.height)
    assert y + hg < H, ('sign sheet full', y + hg); return im, where
def words(v):
    f = font(76); L = v.split('|'); b = [f.getbbox(l) for l in L]; w = max(q[2] for q in b) + 8; t = Image.new('RGBA', (w, 84 * len(L)), (255, 255, 255, 0)); d = ImageDraw.Draw(t); [d.text((4, 84 * i - 6), l, font=f, fill=(255, 255, 255, 255)) for i, l in enumerate(L)]; a = np.array(t); r = np.random.RandomState(len(v)); g = np.asarray(Image.fromarray((r.rand(max(2, a.shape[0] // 5), max(2, a.shape[1] // 5)) * 255).astype(np.uint8)).resize((a.shape[1], a.shape[0]), Image.BICUBIC), float) / 255; a[..., 3] = (a[..., 3] * np.clip(1.25 - ss(.62, .9, g) * .9, 0, 1)).astype(np.uint8); return Image.fromarray(a)
PICS = {}
def pic(n, w, h):
    def deco(fn): PICS[n] = lambda: (lambda im: (fn(ImageDraw.Draw(im), w, h, np.random.RandomState(len(n) * 7)), im)[1])(Image.new('RGBA', (w, h), (6, 14, 20, 255))); return fn
    return deco
@pic('hazard', 512, 48)
def _(d, w, h, r): d.rectangle((0, 0, w, h), fill=(214, 160, 30, 255)); [d.polygon([(x, h), (x + 24, h), (x + 24 + h, 0), (x + h, 0)], fill=(24, 24, 26, 255)) for x in range(-96, w, 48)]
@pic('graph', 256, 160)
def _(d, w, h, r):
    for i in range(1, 6): d.line((0, h * i / 6, w, h * i / 6), fill=(24, 60, 74, 255))
    for c, o in (((70, 220, 255), 60), ((255, 180, 60), 105), ((90, 255, 160), 130)): p = np.cumsum(r.randn(64)) * 5 + o; d.line([(w * i / 63, float(np.clip(v, 6, h - 6))) for i, v in enumerate(p)], fill=(*c, 255), width=3)
    d.rectangle((0, 0, w - 1, 16), fill=(16, 60, 78, 255)); d.text((6, 3), 'THROUGHPUT  TB/s', fill=(200, 240, 255, 255))
@pic('term', 256, 160)
def _(d, w, h, r): [d.text((8, 6 + i * 12), ''.join(r.choice(list('0123456789abcdef .:-/')) for _ in range(r.randint(12, 38))), fill=(90, 230, 150, 255) if r.rand() > .15 else (255, 190, 80, 255)) for i in range(12)]
@pic('map', 512, 256)
def _(d, w, h, r):
    for i in range(0, w, 16): d.line((i, 0, i, h), fill=(12, 34, 46, 255))
    for i in range(0, h, 16): d.line((0, i, w, i), fill=(12, 34, 46, 255))
    P = [(r.randint(30, w - 30), r.randint(26, h - 26)) for _ in range(22)]
    for i, p in enumerate(P):
        for q in sorted(P, key=lambda z: (z[0] - p[0]) ** 2 + (z[1] - p[1]) ** 2)[1:4]: d.line((*p, *q), fill=(40, 150, 190, 255), width=2)
    for i, p in enumerate(P): c = (255, 90, 80, 255) if i % 9 == 4 else (150, 240, 255, 255); d.ellipse((p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6), fill=c)
    d.text((10, 8), 'NETWORK STATUS   412 / 414 LINKS UP', fill=(220, 245, 255, 255), font=font(18))
@pic('bars', 256, 160)
def _(d, w, h, r): [d.rectangle((10 + i * 20, h - 14 - v, 24 + i * 20, h - 14), fill=(60, 190, 235, 255) if v < 96 else (255, 110, 80, 255)) for i, v in enumerate(r.randint(20, 118, 12))]; d.text((8, 6), 'RACK LOAD kW', fill=(200, 240, 255, 255), font=font(15))
@pic('exit', 192, 80)
def _(d, w, h, r): d.rectangle((0, 0, w, h), fill=(20, 150, 80, 255)); d.text((22, 4), 'EXIT', fill=(255, 255, 255, 255), font=font(62))
