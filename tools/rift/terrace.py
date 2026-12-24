"""Terrace: the 5v5 map. Attackers start in the south (+z), defenders in the north (-z). Site A west, B east."""
from props import *
OUT = '/home/claude/prh/public/rift'; w = World(.006); X0, X1, Z0, Z1 = -36, 36, -32, 31
SUN = (.52, .74, .43); blocks = []; W_ = ['#f6f0e6', '#f3e2cf', '#eec7a8', '#e59a7b', '#f1d9a6', '#cfe3df']; ACC = ['#2f8f95', '#d9603f', '#3d6fa8', '#5b8f55']
def mass(x0, z0, x1, z1, h, c, acc='#2f8f95', roof='flat', base='#b9a893', layer='plaster'):      # a solid building
    blocks.append((x0, z0, x1, z1, h, c, acc, roof, base)); w.solid((x0, 0, z0), (x1, h, z1), 'stone', nonav=1 if h > 2.4 else 0)
    w.box((x0, 0, z0), (x1, h, z1), c, layer, solid=False, skip='-y +y', d=.8)
    if roof == 'tile':
        ax = (x1 - x0) > (z1 - z0); o = .45; rh = min(x1 - x0, z1 - z0) * .22; a, b, c_, d = x0 - o, z0 - o, x1 + o, z1 + o; tc = '#c8653f'
        if ax: m = (b + d) / 2; w.quad([(a, h, d), (c_, h, d), (c_, h + rh, m), (a, h + rh, m)], tc, 'rooftile', .35); w.quad([(c_, h, b), (a, h, b), (a, h + rh, m), (c_, h + rh, m)], tc, 'rooftile', .35); w.mesh([(x0, h, z1), (x0, h, z0), (x0, h + rh * .92, m)], [(0, 2, 1)], c, layer); w.mesh([(x1, h, z1), (x1, h, z0), (x1, h + rh * .92, m)], [(0, 1, 2)], c, layer); w.mesh([(a, h, b), (c_, h, b), (c_, h, d), (a, h, d)], [(0, 1, 2, 3)], '#8a6a50', 'planks')
        else: m = (a + c_) / 2; w.quad([(c_, h, d), (c_, h, b), (m, h + rh, b), (m, h + rh, d)], tc, 'rooftile', .35); w.quad([(a, h, b), (a, h, d), (m, h + rh, d), (m, h + rh, b)], tc, 'rooftile', .35); w.mesh([(x0, h, z1), (x1, h, z1), (m, h + rh * .92, z1)], [(0, 1, 2)], c, layer); w.mesh([(x0, h, z0), (x1, h, z0), (m, h + rh * .92, z0)], [(0, 2, 1)], c, layer); w.mesh([(a, h, b), (c_, h, b), (c_, h, d), (a, h, d)], [(0, 1, 2, 3)], '#8a6a50', 'planks')
    else:
        w.quad([(x0, h, z1), (x1, h, z1), (x1, h, z0), (x0, h, z0)], '#d8ccb8', 'concrete', .25)
        if h > 2.4:
            p, t = .45, .28
            for a, b in (((x0 - .1, z0 - .1), (x1 + .1, z0 + t)), ((x0 - .1, z1 - t), (x1 + .1, z1 + .1)), ((x0 - .1, z0 + t), (x0 + t, z1 - t)), ((x1 - t, z0 + t), (x1 + .1, z1 - t))): w.box((a[0], h - .12, a[1]), (b[0], h + p, b[1]), '#fbf7ee', 'plaster', solid=False, d=.5)
def inside(x, z, y=1.0): return any(b[0] < x < b[2] and b[1] < z < b[3] and b[4] > y for b in blocks) or x < X0 or x > X1 or z < Z0 or z > Z1
def facades():
    r = np.random.RandomState(4)
    for x0, z0, x1, z1, h, c, acc, roof, base in blocks:
        if h < 3: continue
        for ax, s, f, a, b in (('x', 1, x1, z0, z1), ('x', -1, x0, z0, z1), ('z', 1, z1, x0, x1), ('z', -1, z0, x0, x1)):
            pt = lambda u, o, y: (f + s * o, y, u) if ax == 'x' else (u, y, f + s * o)
            op = lambda u, y=1.0: not inside(*((f + s * .5, u) if ax == 'x' else (u, f + s * .5)), y)
            bx = lambda u0, u1, y0, y1, out, c, layer='plain', **k: w.box(tuple(min(p, q) for p, q in zip(pt(u0, 0, y0), pt(u1, out, y1))), tuple(max(p, q) for p, q in zip(pt(u0, 0, y0), pt(u1, out, y1))), c, layer, solid=False, skip={('x', 1): '-x', ('x', -1): '+x', ('z', 1): '-z', ('z', -1): '+z'}[(ax, s)], **k)
            n = int((b - a) / .5); run = None      # plinth along open stretches
            for i in range(n + 1):
                o = i < n and op(a + (i + .5) * (b - a) / n)
                if o and run is None: run = i
                if not o and run is not None: bx(a + run * (b - a) / n, a + i * (b - a) / n, 0, .5, .07, base, 'stone', d=.6); run = None
            N = max(1, int((b - a) / 3.1))
            for fl, y in enumerate([1.25, 4.2] if h > 5.4 else [1.25] if h < 4.6 else [1.6]):
                for i in range(N):
                    u = a + (i + .5) * (b - a) / N
                    if not (op(u, y + .8) and op(u - .8, y + .8) and op(u + .8, y + .8)) or r.rand() < .16: continue
                    if fl == 0 and r.rand() < .3:      # door
                        bx(u - .62, u + .62, 0, 2.35, .10, '#fbf7ee', 'plaster'); bx(u - .48, u + .48, 0, 2.2, .14, acc, 'planks'); w.obox(pt(u + .34, .17, 1.05), (.07, .07, .07), 0, '#ffd35c', gloss=.8); continue
                    hh = 1.35 if h > 3.6 else 1.1; bx(u - .56, u + .56, y - .08, y + hh + .08, .07, '#fbf7ee', 'plaster', d=.7); bx(u - .44, u + .44, y + .04, y + hh - .04, .09, '#4f7f9a', 'plain', gloss=.9, d=.6); bx(u - .02, u + .02, y + .04, y + hh - .04, .12, '#fbf7ee', d=.3); bx(u - .44, u + .44, y + hh * .5 - .02, y + hh * .5 + .02, .12, '#fbf7ee', d=.3); bx(u - .66, u + .66, y - .18, y - .08, .18, '#fbf7ee', 'plaster', d=.6)
                    if r.rand() < .72: [bx(u + q * .56 + min(0, q * .46), u + q * .56 + max(0, q * .46), y - .05, y + hh + .05, .10, acc, 'planks', d=.7) for q in (1, -1)]
                    if r.rand() < .25: bx(u - .5, u + .5, y - .36, y - .12, .34, '#b86a44', 'plaster', d=.6); [w.blob(pt(u + q, .2, y - .02), .2, ['#ff6f91', '#ffd35c', '#ff8a5c'][r.randint(3)], .3, 7, 4, seed=r.randint(999)) for q in (-.32, 0, .32)]
def stairs(x0, z0, x1, z1, h, dirn, c='#d9cbb4'):      # rises towards dirn
    n = max(2, round(h / .26)); L = (z1 - z0) if dirn[1] == 'z' else (x1 - x0)
    for i in range(n):
        y = h * (i + 1) / n; k = i if dirn[0] == '+' else n - 1 - i; a, b = L * k / n, L * (k + 1) / n; lo, hi = ((x0, 0, z0 + a), (x1, y, z0 + b)) if dirn[1] == 'z' else ((x0 + a, 0, z0), (x0 + b, y, z1)); w.box(lo, hi, c, 'concrete', skip='-y', d=.7, stair=1)
def wall(x0, z0, x1, z1, h, c='#efe6d6', cap='#d9603f'): w.box((x0, 0, z0), (x1, h, z1), c, 'plaster', skip='-y'); w.box((x0 - .06, h, z0 - .06), (x1 + .06, h + .1, z1 + .06), cap, 'plaster', solid=False)
# ---- the town
mass(-28, 6, -7, 20, 6.2, W_[0], ACC[0], 'tile'); mass(-28, -4, -16, 1, 4.2, W_[2], ACC[2]); mass(-36, -32, -16, -25, 6.4, W_[4], ACC[1], 'tile'); mass(-12, -20, -6, -4, 5.6, W_[1], ACC[1])
mass(7, 6, 28, 20, 5.8, W_[3], ACC[2]); mass(6, -20, 12, -4, 6.4, W_[5], ACC[0], 'tile'); mass(16, -4, 28, 1, 3.6, W_[4], ACC[3]); mass(16, -32, 36, -25, 5.4, W_[0], ACC[3])
mass(-36, 24, -20, 31, 5.2, W_[5], ACC[1]); mass(20, 24, 36, 31, 6.0, W_[1], ACC[0], 'tile'); mass(-16, -32, -6, -28.5, 4.6, W_[3], ACC[0]); mass(6, -32, 16, -28.5, 4.6, W_[2], ACC[2])
# outer walls where there is no building: low enough to see the sea over
for a, b in (((X0 - .6, -25), (X0, 24)), ((X1, -25), (X1 + .6, 24)), ((-20, Z1), (20, Z1 + .6)), ((-6, Z0 - .6), (6, Z0))): w.box((a[0], 0, a[1]), (b[0], 3.0, b[1]), '#efe6d6', 'stone', skip='-y'); w.box((a[0] - .08, 3.0, a[1] - .08), (b[0] + .08, 3.14, b[1] + .08), '#c8653f', 'plaster', solid=False); w.solid((a[0], 3, a[1]), (b[0], 14, b[1]), 'glass', nonav=1, noclimb=1)
# A site: a raised gallery along the west wall with stairs at both ends
w.box((-36, 0, -21), (-31.5, 2.6, -10), '#e9dcc6', 'stone', top='#d8ccb8', toplayer='pavers', skip='-y'); stairs(-36, -10, -33.4, -5.2, 2.6, '-z'); stairs(-36, -25, -33, -21, 2.6, '+z')
for z in (-20.6, -17, -13.4, -10.3): w.box((-31.75, 2.6, z - .15), (-31.45, 3.5, z + .15), '#fbf7ee', 'plaster', solid=False)
w.box((-31.72, 3.4, -21), (-31.48, 3.52, -10), '#2f8f95', 'planks', solid=False); w.solid((-31.72, 2.6, -21), (-31.48, 3.52, -16.4), 'wood', nonav=1); w.solid((-31.72, 2.6, -14.2), (-31.48, 3.52, -10), 'wood', nonav=1)
crate(w, -25, 0, -14, 1.5); crate(w, -23.5, 0, -14.3, 1.2, '#c08a52'); crate(w, -24.9, 1.5, -14, 1.0, '#b98050'); crate(w, -18, 0, -19, 1.5); crate(w, -29, 0, -8.6, 1.4); w.box((-21, 0, -10.4), (-17.6, 1.1, -9.4), '#efe6d6', 'plaster', skip='-y'); [w.blob((x, 1.25, -9.9), .42, '#5fa63e', .25, seed=int(x * 9)) for x in (-20.4, -19.5, -18.6, -18)]; barrel(w, -14.2, 0, -14.6); barrel(w, -14, 0, -15.5, '#d9603f'); sandbags(w, -27.6, 0, -20.5, 2.5)
# B site: fountain court with planters and market stalls
w.lathe((24, 0, -14), [(2.1, 0), (2.1, .62), (2.25, .66), (2.25, .8), (1.85, .8), (1.85, .5)], '#efe6d6', 20, 'stone', cap=False); w.lathe((24, .55, -14), [(1.86, 0), (.01, 0)], '#3fb2c9', 20, gloss=1, cap=False); w.lathe((24, .5, -14), [(.42, 0), (.3, .5), (.26, 1.2), (.85, 1.5), (.9, 1.62), (.72, 1.6), (.2, 1.62), (.16, 2.1), (.02, 2.3)], '#fbf7ee', 14, 'plaster'); w.solid((22, 0, -15.5), (26, .8, -12.5), 'stone', nonav=1); w.solid((22.6, 0, -16.1), (25.4, .8, -11.9), 'stone', nonav=1); w.solid((23.6, .8, -14.4), (24.4, 2.3, -13.6), 'stone', nonav=1)
crate(w, 17.5, 0, -18, 1.5); crate(w, 18.9, 0, -18.5, 1.1, '#c08a52'); crate(w, 31, 0, -8, 1.5); crate(w, 31, 0, -9.5, 1.3, '#b98050'); crate(w, 14.2, 0, -8, 1.4); w.box((27.4, 0, -21.4), (31, 1.15, -20.4), '#efe6d6', 'plaster', skip='-y'); [w.blob((x, 1.3, -20.9), .42, '#ff8a5c' if i % 2 else '#5fa63e', .25, seed=i + 40) for i, x in enumerate((28, 28.9, 29.8, 30.5))]; barrel(w, 34.9, 0, -23.6); barrel(w, 34, 0, -24.1, '#ffd35c'); sandbags(w, 19, 0, -8.6, 2.5, True)
def stall(x, z, c, ax='z', o=1):
    a, b = (1.5, .55) if ax == 'z' else (.55, 1.5); w.box((x - a, 0, z - b), (x + a, 1.0, z + b), WOOD, 'planks', top='#d9b98c', skip='-y', mat='wood'); [w.box((x + sx * (a - .06) - .05, 1.0, z + sz * (b - .06) - .05), (x + sx * (a - .06) + .05, 2.5, z + sz * (b - .06) + .05), DWOOD, solid=False, skip='-y') for sx in (1, -1) for sz in (1, -1)]; awning(w, (x if ax == 'z' else z) - 1.6, (x if ax == 'z' else z) + 1.6, 2.75, (z if ax == 'z' else x) - o * .7, o, c, '#fbf7ee', ax, .35, 1.5)
    r = np.random.RandomState(int(x * 3 + z)); [w.blob((x + (r.rand() - .5) * a * 1.6, 1.08, z + (r.rand() - .5) * b * 1.4), .12 + r.rand() * .05, ['#ff8a2c', '#e6413c', '#8fc24a', '#ffd35c'][r.randint(4)], .05, 7, 5, layer='plain', seed=i, dark=.7) for i in range(14)]
stall(33.6, -14, '#d9603f', 'x', -1); stall(-2.6, 17.2, '#2f8f95', 'z', -1)
# covered passage on B long, connector arch and mid
for z0, z1 in ((7, 8), (17, 18)): w.box((28, 0, z0), (29.3, 3.2, z1), W_[3], 'plaster', skip='-y +y'); w.box((34.7, 0, z0), (36, 3.2, z1), W_[3], 'plaster', skip='-y +y')
w.box((28, 3.2, 7), (36, 3.7, 18), '#e0b090', 'plaster', top='#d8ccb8', d=.8, mat='stone', nonav=1); [w.box((28, 2.95, z - .12), (36, 3.2, z + .12), DWOOD, 'planks', solid=False) for z in (9.5, 12.5, 15.5)]; crate(w, 34.9, 0, 10.4, 1.4); crate(w, 29, 0, 14.6, 1.2)
w.box((-6, 2.9, 1), (-7, 4.2, 6), W_[0], 'plaster', solid=False) if 0 else None
wall(-6, -13.6, -2.2, -13, 3.4); wall(2.2, -13.6, 6, -13, 3.4); w.box((-2.2, 2.6, -13.6), (2.2, 3.4, -13), '#efe6d6', 'plaster', mat='stone', nonav=1); w.box((-2.35, 3.4, -13.7), (2.35, 3.52, -12.9), '#d9603f', 'plaster', solid=False)
w.lathe((0, 0, 3.4), [(1.5, 0), (1.5, .3), (1.2, .3), (1.2, .6), (.9, .62), (.62, .7), (.5, 1.1), (.42, 2.6), (.5, 2.7), (.62, 2.75), (.62, 2.95), (.3, 3)], '#fbf7ee', 8, 'plaster', rot=.39); w.lathe((0, 2.95, 3.4), [(.3, 0), (.62, .45), (.66, .75), (.5, 1.1), (.18, 1.3), (.01, 1.34)], '#ffd35c', 10, gloss=.7); w.solid((-1.35, 0, 2.05), (1.35, .6, 4.75), 'stone'); w.solid((-.6, .6, 2.8), (.6, 3, 4), 'stone', nonav=1, noclimb=1)
crate(w, 4.9, 0, -2.6, 1.4); crate(w, 5.2, 0, -1.2, 1.0, '#c08a52'); crate(w, -5, 0, 9.5, 1.4); w.box((1.6, 0, 11), (4.4, 1.1, 12), '#efe6d6', 'plaster', skip='-y'); [w.blob((x, 1.25, 11.5), .42, '#5fa63e', .25, seed=int(x * 9)) for x in (2.1, 3, 3.9)]; barrel(w, -5.4, 0, -8); wall(-7, 2.0, -6.6, 2.6, 1.0)
# connectors
crate(w, -19.6, 0, 4.9, 1.3); barrel(w, -24, 0, 1.6); pot(w, -8, 0, 5.4, 1.1, seed=3); crate(w, 20, 0, 5, 1.3); pot(w, 27, 0, 1.6, 1.1, '#2f8f95', seed=4); w.box((12.4, 0, 1.9), (13.4, 1.15, 4), '#efe6d6', 'plaster', skip='-y'); bench(w, -14.6, 0, .4)
# spawns and long lanes
crate(w, -31, 0, 10.4, 1.5); crate(w, -34.8, 0, 2.6, 1.4); sandbags(w, -30.2, 0, 18.6, 2.5); pot(w, -35, 0, 15, 1.2, seed=5); bench(w, -10, 0, 30.4); bench(w, 8, 0, 30.4); crate(w, 16.6, 0, 22.2, 1.4); crate(w, -12.6, 0, 21.4, 1.3); crate(w, 0, 0, -26, 1.4); pot(w, -13, 0, -21.5, 1.1, seed=6); pot(w, 13, 0, -21.5, 1.1, seed=7); crate(w, 34.8, 0, 2.4, 1.4); sandbags(w, 32, 0, -1.6, 2.5)
for i, (x, z, h) in enumerate(((-34.6, 21, 7), (34.4, 21.6, 6.5), (-5, 28.6, 7.2), (12.6, 28.4, 6.6), (-29.5, 3.6, 6), (30.4, 4.6, 6.8), (-14.6, -7, 6.4), (15, -23.4, 7), (4.6, -17, 6.2), (-4.8, -17.6, 6.8))): palm(w, x, 0, z, h, .4, i)
for x, z in ((-7.6, 21.4), (7.6, 21.4), (-13.4, -3.4), (13.2, -3.2), (-28.8, 21), (28.8, 21.4), (-15.2, -24.2), (15.6, -20.4)): lamp(w, x, 0, z)
awning(w, -2, 2, 3.2, 20, 1, '#d9603f', '#fbf7ee') if 0 else None
awning(w, -26, -22, 3.1, 20, 1, '#d9603f', '#fbf7ee'); awning(w, 11, 15, 3.1, 20, 1, '#2f8f95', '#fbf7ee'); awning(w, 9, 13, 3.0, 6, -1, '#ffd35c', '#fbf7ee'); awning(w, -14, -10, 3.0, 6, -1, '#3d6fa8', '#fbf7ee'); awning(w, -15, -11, 3.0, -12, -1, '#5b8f55', '#fbf7ee', 'x'); awning(w, -14, -9, 3.0, 12, 1, '#d9603f', '#fbf7ee', 'x')
flags(w, (-6, 5.2, 8), (7, 5.0, 8)); flags(w, (-6, 5.0, -5), (6, 5.2, -6)); flags(w, (-16, 4.4, -24.9), (-12, 5, -20)); flags(w, (-28, 5.4, 12), (-36, 3.3, 14)); flags(w, (12, 5, -10), (16, 3.8, -4), 6); flags(w, (-7, 5.4, 20), (7, 5.2, 20), 11)
# rooftop bits, sea walls and the harbour outside
for x, z, y in ((-22, -2, 4.2), (22, -2, 3.6), (-30, 28, 5.2), (26, -29, 5.4), (15, 12, 5.8)): w.box((x - 1, y, z - .8), (x + 1, y + 1.1, z + .8), '#e6dfd2', 'plaster', solid=False, skip='-y', d=.5); w.lathe((x + 2, y, z), [(.5, 0), (.5, 1.1), (.05, 1.4)], '#8aa0ae', 10, 'metal')
w.lathe((-9, 5.6, -12), [(2.2, 0), (2.3, .3), (2.1, 1.1), (1.5, 1.9), (.7, 2.4), (.01, 2.55)], '#2f8f95', 16, 'plain', .5); w.obox((-9 + 1.2, 7.2, -12), (2.6, .55, .55), .3, '#fbf7ee', roll=.7)
facades()
# site letters painted on the ground and walls
def letter(ch, x, z, s, y=.012, c='#fbf7ee'):
    S = {'A': [((-.5, 1), (0, -1)), ((.5, 1), (0, -1)), ((-.27, .25), (.27, .25))], 'B': [((-.42, -1), (-.42, 1)), ((-.42, -.92), (.3, -.92)), ((-.42, 0), (.36, 0)), ((-.42, .92), (.36, .92)), ((.3, -.92), (.4, -.46)), ((.4, -.46), (.3, 0)), ((.36, 0), (.48, .46)), ((.48, .46), (.36, .92))]}[ch]; t = .10
    for (a, b), (d, e) in S: L = math.hypot(d - a, e - b); nx, nz = -(e - b) / L * t, (d - a) / L * t; ex, ez = (d - a) / L * t * .7, (e - b) / L * t * .7; w.mesh([(x + p * s, y, z + q * s) for p, q in ((a + nx - ex, b + nz - ez), (d + nx + ex, e + nz + ez), (d - nx + ex, e - nz + ez), (a - nx - ex, b - nz - ez))], [(3, 2, 1, 0)] if True else 0, c, 'concrete', n=1); w.M[-1]['F'] = [np.array((0, 1, 2, 3))] if np.cross(np.subtract(w.M[-1]['V'][1], w.M[-1]['V'][0]), np.subtract(w.M[-1]['V'][2], w.M[-1]['V'][0]))[1] > 0 else [np.array((3, 2, 1, 0))]
SITE = dict(a=[-27, -19.5, -15.5, -6.5], b=[16.5, -20, 31, -6.5])
for k, (x, z) in (('A', (-20.6, -13.4)), ('B', (18.6, -13.6))): letter(k, x, z, 1.5)
for k in 'ab':
    a, b, c_, d = SITE[k]; t = .07
    for p in ((a, b, c_, b + t), (a, d - t, c_, d), (a, b, a + t, d), (c_ - t, b, c_, d)): w.mesh([(p[0], .01, p[3]), (p[2], .01, p[3]), (p[2], .01, p[1]), (p[0], .01, p[1])], [(0, 1, 2, 3)], '#ffd35c', 'concrete')
# floor: greedy rectangles over everything not under a building
def floor():
    S = 1.0; nx, nz = int((X1 - X0) / S), int((Z1 - Z0) / S); g = np.zeros((nz, nx), int); zone = lambda x, z: 2 if (SITE['a'][0] < x < SITE['a'][2] and SITE['a'][1] < z < SITE['a'][3]) or (SITE['b'][0] < x < SITE['b'][2] and SITE['b'][1] < z < SITE['b'][3]) else 3 if abs(x) < 6 and -13 < z < 20 else 1
    for j in range(nz):
        for i in range(nx): x, z = X0 + (i + .5) * S, Z0 + (j + .5) * S; g[j, i] = 0 if inside(x, z, .3) else zone(x, z)
    C = {1: ('#d9c6a6', 'pavers'), 2: ('#e8d9bd', 'stone'), 3: ('#cdb694', 'pavers')}
    for j in range(nz):
        for i in range(nx):
            v = g[j, i]
            if not v: continue
            a = i
            while a < nx and g[j, a] == v: a += 1
            b = j
            while b < nz and (g[b, i:a] == v).all(): b += 1
            g[j:b, i:a] = 0; x0, x1, z0, z1 = X0 + i * S, X0 + a * S, Z0 + j * S, Z0 + b * S; c, l = C[v]; w.quad([(x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)], c, l, 1.15)
floor(); w.solid((X0 - 1, -1, Z0 - 1), (X1 + 1, 0, Z1 + 1), 'stone')
# outside: cliff, boats, islands
for a in range(26): t = a / 26 * 6.283; R = 1.0; x, z = math.cos(t) * 46, math.sin(t) * 42; w.blob((x, -3.5, z), 5 + (a * 7 % 5), '#b7a284', .2, 8, 5, (1, .62, 1), 'rock', seed=a, dark=.5)
for i, (x, z, s) in enumerate(((-90, -70, 26), (-120, 20, 34), (100, -60, 30), (120, 40, 26), (30, -130, 38), (-40, 130, 30), (60, 120, 24))): w.blob((x, -4, z), s, '#8fae7a' if i % 2 else '#a9b28a', .16, 11, 6, (1, .42, 1), 'rock', seed=i + 60, dark=.7)
for i, (x, z, a) in enumerate(((-52, -4, .4), (-50, 10, 1.2), (54, 0, 2), (52, -18, 2.6), (8, 46, .1), (-14, 48, .5))): boat(w, x, -4.7, z, a, '#fbf7ee', ACC[i % 4], 1.5)
if __name__ == '__main__':
    spawns = dict(a=[[x, 0, z] for x in (-8, -4, 0, 4, 8) for z in (26, 23.5)], b=[[x, 0, z] for x in (-9, -5, 3, 7, 10.5) for z in (-24, -26.8)][:10]); free = [[-33, 0, -7], [-14, 0, -22], [14.6, 0, -22], [33, 0, -21], [-32, 0, 14], [32, 0, 19.5], [0, 0, -9], [0, 0, 15], [-12, 0, 3], [15, 0, 3.4], [-33.6, 2.6, -16], [33, 0, 0]]
    w.finish(OUT, 'terrace', SUN, (2.7, 2.35, 1.85), (.42, .62, 1.0), (.86, .95, 1.05), lm=(2048, 1536), chunk=24, meta=dict(sun=list(np.array(SUN) / np.linalg.norm(SUN)), water=-5, spawns=spawns, free=free, sites=SITE, bounds=[X0, Z0, X1, Z1])); sky(OUT, 'terrace', '#2f86e4', '#74bdf4', '#d6eaf4', 3, .47, SUN)
