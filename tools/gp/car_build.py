# Builds the open-wheel car for the Forces page: an original design, not a copy of any team's car.
# Blender axes: +X right, +Y forward, +Z up. Origin on the ground, halfway between the axles.
#   blender -b -P car_build.py -- <outdir> [preview]
import bpy, bmesh, sys, os, math, random
import numpy as np
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; PREVIEW = 'preview' in A; LOD = 1 if 'lod1' in A else 0; Q = .42 if LOD else 1.0   # lod1: the same car with far fewer pieces
def qn(n, lo=4): return max(lo, int(round(n * Q)))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; col = sc.collection
FA, RA = 1.70, -1.70                     # axles
R_F, R_R = 0.355, 0.355                  # tyre radius
WF, WR = 0.300, 0.385                    # tyre width
XF, XR = 0.800, 0.755                    # wheel centre

def link(o): col.objects.link(o); return o
def mesh(name, V, F, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.update(); o = link(bpy.data.objects.new(name, me))
    if smooth: me.shade_smooth()
    return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply(o, m): active(o); bpy.ops.object.modifier_apply(modifier=m.name)
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; return o
def cr(xs, ys, x):                       # smooth interpolation through stations (monotone-ish cubic)
    xs = np.asarray(xs, float); ys = np.asarray(ys, float)
    if xs[0] > xs[-1]: xs, ys = xs[::-1], ys[::-1]
    from numpy import clip
    i = int(clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)); h = xs[i + 1] - xs[i]; t = clip((x - xs[i]) / h, 0, 1)
    def sl(k):
        if k <= 0: return (ys[1] - ys[0]) / (xs[1] - xs[0])
        if k >= len(xs) - 1: return (ys[-1] - ys[-2]) / (xs[-1] - xs[-2])
        a = (ys[k] - ys[k - 1]) / (xs[k] - xs[k - 1]); b = (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k])
        return 0.0 if np.all(a * b <= 0) and np.ndim(a) == 0 else (a + b) / 2
    m0, m1 = sl(i), sl(i + 1)
    return (2 * t**3 - 3 * t**2 + 1) * ys[i] + (t**3 - 2 * t**2 + t) * h * m0 + (-2 * t**3 + 3 * t**2) * ys[i + 1] + (t**3 - t**2) * h * m1
def loft(name, rings, cap=True, closed=True):
    n = len(rings[0]); V = [p for r in rings for p in r]; F = []
    for i in range(len(rings) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    if cap: F.append(tuple(range(n))[::-1]); F.append(tuple((len(rings) - 1) * n + j for j in range(n)))
    o = mesh(name, V, F); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def sup(t, e): c = math.cos(t); return math.copysign(abs(c) ** (2 / e), c)
def body_loft(name, st, n=56, steps=70, full=False):
    # st: (y, halfwidth, zbottom, ztop, exponent, taper at the top, taper at the bottom)
    if not full: n, steps = qn(n, 8), qn(steps, 2)
    st = sorted(st); ys = [s[0] for s in st]; rings = []
    for y in np.linspace(ys[0], ys[-1], steps):
        w, zb, zt, e, tt, tb = [float(cr(ys, [s[k] for s in st], y)) for k in range(1, 7)]
        h = (zt - zb) / 2; zc = (zt + zb) / 2; ring = []
        for j in range(n):
            t = 2 * math.pi * j / n; x = sup(t, e); z = sup(t - math.pi / 2, e); f = 1 - (tt * max(z, 0) ** 1.4 + tb * max(-z, 0) ** 1.4)
            ring.append((x * w * f, y, zc + z * h))
        rings.append(ring)
    return loft(name, rings)

# ---------------------------------------------------------------- bodywork: overlapping closed lofts, fused into one skin
def bodywork():
    mono = body_loft('mono', [
        (2.90, .070, .150, .215, 2.6, 0, 0), (2.80, .098, .135, .265, 2.6, .05, 0), (2.55, .122, .145, .335, 2.8, .12, 0), (2.20, .146, .175, .430, 3.0, .18, .05), (1.80, .178, .200, .520, 3.2, .24, .10),
        (1.40, .215, .180, .592, 3.4, .28, .14), (1.00, .262, .110, .640, 3.6, .30, .12), (.60, .312, .062, .668, 3.8, .26, .06), (.20, .352, .050, .672, 4.0, .16, 0), (-.30, .372, .050, .690, 4.0, .18, 0), (-.80, .350, .050, .640, 3.4, .30, 0), (-1.30, .280, .060, .500, 3.0, .30, 0), (-1.70, .200, .070, .380, 3.0, .20, 0)], full=True)
    cover = body_loft('cover', [
        (-.42, .112, .600, .962, 3.0, .12, 0), (-.60, .134, .420, .985, 2.8, .22, -.42), (-.85, .144, .260, .975, 2.6, .38, -.62), (-1.15, .150, .180, .930, 2.4, .50, -.72), (-1.50, .142, .140, .845, 2.3, .58, -.66), (-1.85, .115, .140, .715, 2.3, .58, -.50), (-2.15, .092, .160, .560, 2.3, .50, -.25), (-2.42, .052, .200, .430, 2.4, .30, 0), (-2.50, .030, .235, .370, 2.4, 0, 0)], n=48, full=True)
    parts = [mono, cover]
    # sidepods: a rounded box with a deep undercut that pinches in towards the rear
    st = [  # y, inner x, outer x, top z, shoulder z, belly z, undercut x
        (.20, .30, .655, .615, .56, .385, .60), (.12, .30, .715, .632, .56, .345, .60), (-.10, .30, .768, .640, .55, .310, .57), (-.45, .28, .790, .628, .52, .285, .52), (-.85, .25, .765, .588, .47, .245, .47), (-1.20, .22, .680, .525, .405, .200, .42), (-1.55, .18, .540, .445, .335, .155, .36), (-1.90, .12, .370, .368, .275, .120, .27), (-2.20, .07, .225, .310, .235, .110, .17), (-2.38, .03, .120, .275, .22, .13, .10)]
    st = sorted(st); ys = [s[0] for s in st]
    for sx in (1, -1):
        rings = []
        for y in np.linspace(ys[0], ys[-1], 60):
            xi, xo, zt, zs, zb, xu = [float(cr(ys, [s[k] for s in st], y)) for k in range(1, 7)]
            P = [(xi, zt + .012), ((xi + xo) * .52, zt), (xo - .075, zt - .028), (xo - .012, zs + .01), (xo, zs - .05), (xo - .03, zb + .03), (xu + .05, zb - .045), (xu, zb * .55), (xu - .01, .085), (xu * .8, .06), (xi, .06), (xi * .5, .25), (xi * .5, zt - .1)]
            P = np.array(P); n = len(P); ring = []
            for j in range(64):   # closed Catmull-Rom through the outline
                u = j / 64 * n; i = int(u); t = u - i; p0, p1, p2, p3 = P[(i - 1) % n], P[i % n], P[(i + 1) % n], P[(i + 2) % n]
                q = .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t**3); ring.append((sx * q[0], y, q[1]))
            rings.append(ring)
        parts.append(loft('pod', rings))
    b = join(parts, 'Body')
    m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .010; apply(b, m)
    m = b.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 14; apply(b, m)
    # openings: cockpit, pod inlets, airbox
    cut = []
    rings = []
    for z in np.linspace(.20, 1.02, 10):
        ring = []; g = 1 + max(0, z - .62) * .25
        for j in range(56):
            t = 2 * math.pi * j / 56; y = .10 + sup(t, 2.7) * .565; x = sup(t - math.pi / 2, 2.7) * (.248 - max(0, y - .1) * .085) * g; ring.append((x, y, z))
        rings.append(ring)
    ck = loft('ck', rings); cut.append(ck)
    for sx in (1, -1):
        rings = []
        for y in np.linspace(.45, -.32, 12):
            k = max(0, (.2 - y)) * .12; ring = []
            for j in range(40):
                t = 2 * math.pi * j / 40; ring.append((sx * (.530 + sup(t, 3.4) * (.152 - k)), y, .490 + sup(t - math.pi / 2, 3.4) * (.092 - k * .5)))
            rings.append(ring)
        cut.append(loft('in', rings))
    rings = []
    for y in np.linspace(-.25, -.85, 10):
        ring = []; k = max(0, (-.45 - y)) * .1
        for j in range(40):
            t = 2 * math.pi * j / 40; ring.append((sup(t, 2.6) * (.090 - k), y, .872 + sup(t - math.pi / 2, 2.6) * (.066 - k)))
        rings.append(ring)
    cut.append(loft('ab', rings))
    for c in cut:
        m = b.modifiers.new('d', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; apply(b, m); bpy.data.objects.remove(c)
    m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0052; apply(b, m)
    m = b.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 11; apply(b, m)
    b.data.shade_smooth(); return b

# ---------------------------------------------------------------- wings
def foil(chord, thick=.11, camber=.07, n=15):
    # closed section, leading edge at (0,0), trailing edge at -chord along Y. Upside down (it pushes down)
    up, lo = [], []
    for i in range(n + 1):
        x = .5 * (1 - math.cos(math.pi * i / n)); yt = 5 * thick * (.2969 * math.sqrt(x) - .126 * x - .3516 * x**2 + .2843 * x**3 - .1036 * x**4); yc = -4 * camber * x * (1 - x)
        up.append((-x * chord, (yc + yt) * chord)); lo.append((-x * chord, (yc - yt) * chord))
    return up + lo[-2:0:-1]
def wing(name, st, sub=7, thick=.11, camber=.07):
    # st: (x, y of the leading edge, z of the leading edge, chord, angle in degrees)
    st = sorted(st); xs = [s[0] for s in st]; rings = []
    N = max(2, (len(st) - 1) * qn(sub, 2)); fn = 11 if not LOD else 3
    for x in np.linspace(xs[0], xs[-1], N + 1):
        y, z, c, a = [float(cr(xs, [s[k] for s in st], x)) for k in range(1, 5)]; a = math.radians(a); ring = []
        for (py, pz) in foil(c, thick, camber, fn): ring.append((x, y + py * math.cos(a) - pz * math.sin(a) * 0 + pz * math.sin(a), z - py * math.sin(a) + pz * math.cos(a)))
        rings.append(ring)
    return loft(name, rings)
def sym(st): return st + [(-s[0],) + tuple(s[1:]) for s in st if s[0] != 0]
def plate(name, outline, x, t=.008, bend=None):
    # a flat outline in the YZ plane, given thickness, optionally bent sideways
    bm = bmesh.new(); vs = [bm.verts.new((x, y, z)) for y, z in outline]; f = bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=[f]); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me))
    if bend:
        m = o.modifiers.new('r', 'REMESH'); bpy.context.view_layer.objects.active = o; o.modifiers.remove(m)
        bm = bmesh.new(); bm.from_mesh(me)
        for _ in range(1 if LOD else 2): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .05], cuts=1, use_grid_fill=True)
        for v in bm.verts: v.co.x += bend(v.co.y, v.co.z)
        bm.to_mesh(me); bm.free()
    m = o.modifiers.new('t', 'SOLIDIFY'); m.thickness = t; m.offset = 0; apply(o, m)
    m = o.modifiers.new('b', 'BEVEL'); m.width = t * .3; m.segments = 1 if LOD else 2; m.limit_method = 'ANGLE'; apply(o, m); o.data.shade_smooth(); return o
def rounded(pts, r=.03, n=5):
    n = qn(n, 2)
    out = []; N = len(pts)
    for i in range(N):
        p0, p, p1 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % N]); a = (p0 - p); b = (p1 - p); q = min(r, a.length * .45, b.length * .45); s, e = p + a.normalized() * q, p + b.normalized() * q
        for k in range(n + 1): t = k / n; v = s * (1 - t)**2 + p * 2 * t * (1 - t) + e * t * t; out.append((v.x, v.y))
    return out
def front_wing():
    P = []
    P.append(wing('fw1', sym([(0, 2.945, .118, .300, 1), (.12, 2.940, .118, .300, 1), (.30, 2.905, .098, .285, 3), (.60, 2.840, .086, .265, 5), (.925, 2.730, .092, .240, 5)]), thick=.085, camber=.05))
    P.append(wing('fw2', sym([(.10, 2.690, .150, .170, 10), (.12, 2.690, .150, .170, 10), (.35, 2.655, .135, .185, 14), (.65, 2.605, .125, .180, 15), (.925, 2.520, .118, .150, 11)])[0:0] or [(.105, 2.690, .150, .170, 10), (.35, 2.655, .138, .185, 14), (.65, 2.605, .128, .180, 15), (.925, 2.520, .118, .150, 11)], thick=.075, camber=.075))
    P.append(wing('fw3', [(.110, 2.555, .205, .140, 20), (.35, 2.500, .200, .165, 26), (.65, 2.450, .185, .160, 27), (.925, 2.392, .150, .125, 18)], thick=.07, camber=.085))
    P.append(wing('fw4', [(.125, 2.440, .275, .095, 30), (.35, 2.365, .288, .140, 38), (.65, 2.322, .270, .140, 39), (.925, 2.285, .195, .110, 26)], thick=.07, camber=.09))
    for o in P[1:]:
        m = o.modifiers.new('m', 'MIRROR'); m.use_axis = (True, False, False); m.use_clip = False; apply(o, m)
    for sx in (1, -1):
        pts = rounded([(2.735, .058), (2.700, .165), (2.420, .275), (2.165, .300), (2.140, .150), (2.180, .055)], .05)
        P.append(plate('fep', pts, sx * .928, .010, bend=lambda y, z, s=sx: s * (max(0, 2.45 - y) ** 1.5 * .28 + max(0, .16 - z) * .18)))
        P.append(plate('dive', rounded([(2.62, .148), (2.36, .196), (2.36, .206), (2.62, .160)], .004), sx * .94, .075))
        for x in (.36, .62): P.append(plate('strk', rounded([(2.72, .060), (2.72, .094), (2.36, .150), (2.36, .060)], .02), sx * x, .004))
    return join(P, 'FrontWing')
def rear_wing():
    P = [wing('rw1', sym([(0, -2.175, .795, .330, 12), (.25, -2.175, .800, .325, 12), (.43, -2.180, .815, .300, 10), (.485, -2.190, .822, .285, 10)]), thick=.10, camber=.10)]
    P.append(wing('beam', sym([(0, -2.265, .395, .150, 12), (.30, -2.265, .395, .150, 12), (.47, -2.285, .420, .130, 12)]), thick=.09, camber=.08)); P.append(wing('beam2', sym([(0, -2.390, .445, .110, 28), (.47, -2.400, .470, .100, 28)]), thick=.08, camber=.08))
    for sx in (1, -1):
        pts = rounded([(-2.045, .925), (-2.565, .955), (-2.640, .890), (-2.600, .640), (-2.420, .440), (-2.330, .180), (-2.200, .180), (-2.215, .420), (-2.080, .620)], .07, 8)
        P.append(plate('rep', pts, sx * .492, .012, bend=lambda y, z, s=sx: -s * (max(0, .62 - z) ** 1.3 * .22)))
        P.append(plate('swan', rounded([(-2.120, .420), (-2.180, .420), (-2.250, .700), (-2.300, .850), (-2.330, .870), (-2.330, .885), (-2.245, .885), (-2.185, .720)], .02), sx * .085, .012))
    w = join(P, 'RearWing')
    f = wing('Flap', sym([(0, 0, 0, .185, 34), (.25, 0, .002, .182, 34), (.485, -.006, .010, .160, 30)]), thick=.09, camber=.09); f.location = (0, -2.478, .905)
    act = body_loft('act', [(-2.36, .018, .905, .935, 3, 0, 0), (-2.30, .026, .895, .945, 3, 0, 0), (-2.22, .012, .905, .930, 3, 0, 0)], n=20, steps=12)
    return w, f, act

# ---------------------------------------------------------------- floor, diffuser, plank
def floor():
    def edge(y):   # half width of the floor
        return float(cr([1.02, .85, .55, .1, -.6, -1.05, -1.32, -1.36, -1.75, -2.10, -2.30], [.14, .30, .52, .735, .790, .770, .640, .560, .525, .520, .500], y))
    ys = np.concatenate([np.linspace(1.02, -1.70, 46), np.linspace(-1.74, -2.30, 14)]); rings = []
    for y in ys:
        w = edge(y); rise = max(0, -1.70 - y); d = rise ** 1.25 * .62; lip = .028 + max(0, y - .25) * .16; ring = []
        for s, x in [(k / 24, (k / 24 * 2 - 1) * w) for k in range(25)]:
            u = abs(x) / w; z = .036 + d * (1 if u < .985 else .96) + (lip * max(0, (u - .72) / .28) ** 2 if y > -1.3 else 0) + max(0, y - .3) * .085 * u; ring.append((x, y, z))
        rings.append(ring + [(x, yy, z + .012) for x, yy, z in ring[::-1]])
    P = [loft('floor', rings)]
    for sx in (1, -1):
        for x in (.18, .34, .50): P.append(plate('df', rounded([(-1.80, .04), (-1.80, .075), (-2.305, .355), (-2.305, .09)], .01), sx * x * .98, .006))
        for k, x in enumerate((.42, .53, .64)): P.append(plate('fence', rounded([(.98 - k * .15, .06), (.95 - k * .15, .17 - k * .012), (.45 - k * .1, .13), (.40 - k * .1, .045)], .03), sx * x, .006, bend=lambda y, z, s=sx: s * max(0, .75 - y) * .22))
        P.append(plate('edgew', rounded([(-.15, .075), (-1.18, .058), (-1.18, .085), (-.15, .105)], .01), sx * .80, .006))
    f = join(P, 'Floor')
    pl = body_loft('Plank', [(.95, .13, .018, .036, 8, 0, 0), (.80, .15, .018, .036, 8, 0, 0), (-1.6, .15, .018, .036, 8, 0, 0), (-1.75, .12, .02, .036, 8, 0, 0)], n=24, steps=20)
    return f, pl

# ---------------------------------------------------------------- tubes: halo, suspension, mirrors
def tube(name, path, r, n=14, flat=1.0, steps=None, up=Vector((0, 0, 1))):
    n = qn(n, 5); steps = qn(steps, 6) if steps else None
    P = [Vector(p) for p in path]
    if steps:
        Q = []; N = len(P) - 1
        for k in range(steps + 1):
            u = k / steps * N; i = min(int(u), N - 1); t = u - i; a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, N)]
            Q.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
        P = Q
    rings = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); s = d.cross(up)
        s = Vector((1, 0, 0)) if s.length < 1e-4 else s.normalized(); u = s.cross(d).normalized(); rr = r(i / (len(P) - 1)) if callable(r) else r
        rings.append([tuple(p + s * math.cos(a) * rr + u * math.sin(a) * rr * flat) for a in [2 * math.pi * j / n for j in range(n)]])
    return loft(name, rings)
def halo():
    P = [tube('ring', [(-.262, -.50, .735), (-.275, -.30, .800), (-.268, 0, .832), (-.225, .30, .842), (-.125, .52, .838), (0, .585, .835), (.125, .52, .838), (.225, .30, .842), (.268, 0, .832), (.275, -.30, .800), (.262, -.50, .735)], .0265, n=18, flat=.85, steps=80)]
    P.append(body_loft('pil', [(.545, .008, .60, .838, 2.2, 0, 0), (.575, .0155, .60, .846, 2.2, 0, 0), (.615, .016, .60, .842, 2.2, 0, 0), (.655, .010, .60, .775, 2.2, 0, 0), (.700, .004, .60, .665, 2.2, 0, 0)], n=24, steps=24))
    return join(P, 'Halo')
def rod(a, b, w=.030, t=.35): return tube('rod', [a, b], w, n=12, flat=t, up=Vector((0, 0, 1)))
def suspension():
    P = []
    for s in (1, -1):
        hx = s * (XF - .16)
        for a, b in (((s * .19, FA + .30, .475), (hx, FA + .02, .505)), ((s * .20, FA - .28, .490), (hx, FA - .02, .505)), ((s * .17, FA + .28, .245), (hx, FA + .02, .205)), ((s * .19, FA - .30, .225), (hx, FA - .02, .205)), ((s * .20, FA - .06, .530), (hx - s * .02, FA, .230)), ((s * .19, FA + .19, .330), (hx, FA + .12, .330))): P.append(rod(a, b, .025, .33))
        hx = s * (XR - .19)
        for a, b in (((s * .11, RA + .34, .400), (hx, RA + .02, .500)), ((s * .09, RA - .22, .395), (hx, RA - .02, .500)), ((s * .14, RA + .34, .170), (hx, RA + .02, .200)), ((s * .10, RA - .22, .165), (hx, RA - .02, .200)), ((s * .12, RA + .10, .180), (hx - s * .02, RA + .02, .480)), ((s * .08, RA, .300), (hx, RA, .345))): P.append(rod(a, b, .026, .33 if a[2] != .300 else 1.0))
    return join(P, 'Suspension')
def ducts():
    P = []
    for s in (1, -1):
        for x, y, r, w in ((XF, FA, .205, WF), (XR, RA, .205, WR)):
            rings = []
            for k, (dx, rr) in enumerate(((-.02, r), (-w / 2 - .02, r), (-w / 2 - .045, r * .92), (-w / 2 - .05, r * .4))): rings.append([(s * (x + dx), y + math.cos(a) * rr, .355 + math.sin(a) * rr) for a in [2 * math.pi * j / 40 for j in range(40)]])
            P.append(loft('drum', rings))
            P.append(body_loft('scoop', [(y + .02, .03, .27, .44, 3, 0, 0), (y + .15, .042, .26, .45, 3.4, 0, 0), (y + .23, .046, .255, .455, 4, 0, 0)], n=24, steps=10)); P[-1].location.x = s * (x - w / 2 - .055); active(P[-1]); bpy.ops.object.transform_apply(location=True)
    return join(P, 'Ducts')
def mirrors():
    P, G = [], []
    for s in (1, -1):
        P.append(body_loft('mir', [(.265, .072, .706, .752, 4, 0, 0), (.285, .084, .700, .758, 4, 0, 0), (.33, .078, .704, .754, 3.5, 0, 0), (.375, .03, .718, .742, 3, 0, 0)], n=32, steps=16)); P[-1].location.x = s * .560
        G.append(body_loft('mg', [(.2615, .066, .710, .748, 5, 0, 0), (.2665, .066, .710, .748, 5, 0, 0)], n=32, steps=2)); G[-1].location.x = s * .560
        for o in (P[-1], G[-1]): active(o); bpy.ops.object.transform_apply(location=True)
        P.append(rod((s * .52, .31, .705), (s * .345, .20, .645), .014, .35)); P.append(rod((s * .600, .31, .702), (s * .620, .18, .600), .012, .35))
    return join(P, 'Mirrors'), join(G, 'MirrorGlass')

# ---------------------------------------------------------------- wheels: tyre, rim, cover
def lathe(name, prof, n=72, closed=False):
    n = qn(n, 10)
    # prof: (x, r) spun round the X axis
    rings = [[(x, math.cos(a) * r, math.sin(a) * r) for a in [2 * math.pi * j / n for j in range(n)]] for x, r in prof]
    if closed: rings.append(rings[0])
    o = loft(name, rings, cap=False); return o
def wheel(name, w, r, front):
    h = w / 2; rim = .232
    prof = [(-h * .84, rim), (-h * .955, rim + .018), (-h, rim + .055), (-h * .985, r - .045), (-h * .93, r - .018), (-h * .82, r - .006), (-h * .5, r - .0015), (0, r), (h * .5, r - .0015), (h * .82, r - .006), (h * .93, r - .018), (h * .985, r - .045), (h, rim + .055), (h * .955, rim + .018), (h * .84, rim)]
    t = lathe('Tyre', prof, 80); bm = bmesh.new(); bm.from_mesh(t.data)
    uv = bm.loops.layers.uv.new('UVMap'); L = [0]
    for a, b in zip(prof, prof[1:]): L.append(L[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
    n = qn(80, 10); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    for f in bm.faces:
        js = [v.index % n for v in f.verts]; wrap = max(js) - min(js) > n / 2
        for l in f.loops: j = l.vert.index % n; i = l.vert.index // n; l[uv].uv = ((j + (n if wrap and j < n / 2 else 0)) / n, L[i] / L[-1])
    bm.to_mesh(t.data); bm.free()
    face = h * .86   # outer face at +X
    rp = [(-h * .84, rim), (-h * .84, rim - .012), (-h * .3, rim - .022), (h * .55, rim - .022), (face, rim - .010), (face + .004, rim - .002), (face, rim)]
    R = [lathe('barrel', rp, 72)]
    # cover: shallow dish with ten raised blades and a wheel nut
    disc = lathe('Cover', [(face - .010, rim - .012), (face - .004, rim - .030), (face - .020, .170), (face - .034, .100), (face - .036, .055), (face - .012, .050), (face - .010, .001)], 90)
    bl = []
    for k in range(10):
        a = 2 * math.pi * k / 10; V = []
        for rr, wd, x in ((.058, .010, -.024), (.110, .014, -.022), (.170, .018, -.010), (.206, .022, .0005)):
            for s in (-1, 1): da = s * wd / rr / 1.4 + (rr - .058) * 1.6; V.append((face + x, math.cos(a + da) * rr, math.sin(a + da) * rr)); V.append((face + x - .016, math.cos(a + da * 1.0) * rr, math.sin(a + da) * rr))
        F = []
        for i in range(3): q = i * 4; F += [(q, q + 2, q + 6, q + 4), (q + 1, q + 0, q + 4, q + 5), (q + 2, q + 3, q + 7, q + 6)]
        o = mesh('bl', V, F, False); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bl.append(o)
    nut = lathe('Nut', [(face - .012, .034), (face + .010, .032), (face + .016, .026), (face + .016, .014), (face + .004, .012), (face + .004, .001)], 12)
    return t, join(R, 'Rim'), join([disc] + bl, 'Cover'), nut

# ---------------------------------------------------------------- driver and cockpit
def sphere(name, c, r, s=(1, 1, 1), seg=40, ring=24):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=qn(seg, 10), v_segments=qn(ring, 7), radius=r); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.scale = s; o.location = c; active(o); bpy.ops.object.transform_apply(location=True, scale=True); me.shade_smooth(); return o
def driver():
    hel = sphere('Helmet', (0, -.115, .712), .130, (.94, 1.10, 1.02))
    for v in hel.data.vertices:
        c = v.co
        if c.z < .64: c.z = .64 + (c.z - .64) * .35
        if c.y > -.02 and c.z < .685: c.y += (c.y + .02) * .35 * (.685 - c.z) / .06 * .5     # chin bar
    vis = sphere('Visor', (0, -.111, .712), .1325, (.945, 1.105, 1.02), 40 if not LOD else 90, 24 if not LOD else 40); bm = bmesh.new(); bm.from_mesh(vis.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (v.co.y > -.085 and .694 < v.co.z < .772)], context='VERTS'); bm.to_mesh(vis.data); bm.free()
    sh = body_loft('Suit', [(-.36, .20, .30, .60, 3, 0, 0), (-.20, .225, .28, .625, 3, .1, 0), (-.05, .200, .28, .590, 3, .15, 0), (.10, .15, .26, .47, 3, 0, 0)], n=32, steps=16)
    arm = [tube('arm', [(s * .185, -.12, .55), (s * .215, .10, .475), (s * .150, .255, .520), (s * .128, .335, .555)], lambda t: .046 - .014 * t, n=14, steps=16) for s in (1, -1)]
    glove = [sphere('gl', (s * .128, .345, .560), .036, (.8, 1.1, 1.15), 18, 12) for s in (1, -1)]
    suit = join([sh] + arm, 'Suit'); gl = join(glove, 'Gloves')
    rest = body_loft('Headrest', [(-.44, .19, .60, .735, 4, .1, 0), (-.36, .235, .60, .745, 4, .1, 0), (-.28, .235, .60, .738, 4, .1, 0)], n=36, steps=10)
    pads = [body_loft('pad', [(-.34, .030, .60, .738, 4, 0, 0), (-.05, .030, .60, .722, 4, 0, 0), (.16, .018, .60, .690, 4, 0, 0)], n=20, steps=14) for _ in (0, 1)]
    for p, s in zip(pads, (1, -1)): p.location.x = s * .205; active(p); bpy.ops.object.transform_apply(location=True)
    rest = join([rest] + pads, 'Headrest')
    # steering wheel, its own origin so it can turn
    P = []
    P.append(body_loft('sw', [(-.012, .098, -.052, .050, 5, 0, 0), (0, .104, -.056, .054, 5, 0, 0), (.014, .098, -.052, .050, 5, 0, 0)], n=40, steps=6))
    for s in (1, -1): P.append(tube('grip', [(s * .100, 0, .062), (s * .134, -.004, .036), (s * .140, -.006, -.010), (s * .126, -.004, -.060), (s * .092, 0, -.072)], .0165, n=12, steps=14))
    sw = join(P, 'SteeringWheel'); lcd = body_loft('Screen', [(-.0135, .050, -.012, .036, 9, 0, 0), (-.0125, .050, -.012, .036, 9, 0, 0)], n=36, steps=2)
    for o in (sw, lcd): o.location = (0, .372, .565); o.rotation_euler = (math.radians(-22), 0, 0)
    col_ = tube('Column', [(0, .38, .56), (0, .62, .50)], .02, n=12)
    dash = body_loft('Dash', [(.44, .215, .40, .640, 4, .15, 0), (.60, .245, .40, .640, 4, .15, 0)], n=36, steps=4)
    tub = body_loft('Tub', [(.64, .20, .10, .60, 4, 0, 0), (-.46, .24, .10, .60, 4, 0, 0)], n=24, steps=3)
    bm = bmesh.new(); bm.from_mesh(tub.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > .595 or len(f.verts) > 4 and False], context='FACES'); bm.to_mesh(tub.data); bm.free()
    return dict(Helmet=hel, Visor=vis, Suit=suit, Gloves=gl, Headrest=rest, SteeringWheel=sw, Screen=lcd, Column=col_, Dash=dash, Tub=tub)

def extras():
    P = [body_loft('tcam', [(-.505, .010, .985, 1.010, 3, 0, 0), (-.47, .055, .985, 1.022, 3.4, 0, 0), (-.40, .062, .987, 1.024, 3.4, 0, 0), (-.375, .05, .990, 1.018, 3.4, 0, 0)], n=28, steps=14), tube('ped', [(0, -.45, .955), (0, -.44, .995)], .02, n=10), tube('ant', [(0, 1.18, .62), (0, 1.17, .70)], .004, n=8), tube('ant2', [(.05, 1.35, .59), (.05, 1.42, .665), (.05, 1.47, .665)], .004, n=8)]
    x = join(P, 'Details')
    rl = body_loft('RainLight', [(-2.335, .026, .235, .330, 6, 0, 0), (-2.325, .032, .228, .336, 6, 0, 0), (-2.30, .032, .228, .336, 6, 0, 0)], n=24, steps=5)
    ex = lathe('Exhaust', [(0, .030), (0, .036), (.10, .040), (.10, .034), (.02, .030)], 24); ex.rotation_euler = (0, 0, math.radians(-90)); ex.location = (0, -2.42, .455); active(ex); bpy.ops.object.transform_apply(location=True, rotation=True)
    fin = plate('Fin', rounded([(-1.05, .90), (-2.42, .845), (-2.47, .80), (-2.42, .50), (-2.10, .50), (-1.40, .70)], .05), 0, .007)
    return x, rl, ex, fin

body = bodywork(); print('body faces', len(body.data.polygons))
fw = front_wing(); rw, flap, act = rear_wing(); fl, plank = floor(); ha = halo(); su = suspension(); du = ducts(); mi, mg = mirrors(); dr = driver(); de, rl, ex, fin = extras()
wh = {}
for nm, x, y, w, r, s in (('FR', XF, FA, WF, R_F, 1), ('FL', -XF, FA, WF, R_F, -1), ('RR', XR, RA, WR, R_R, 1), ('RL', -XR, RA, WR, R_R, -1)):
    parts = wheel(nm, w, r, nm[0] == 'F'); e = link(bpy.data.objects.new('Wheel' + nm, None)); e.location = (x, y, r)
    for p, k in zip(parts, ('Tyre', 'Rim', 'Cover', 'Nut')):
        p.name = k + nm
        if s < 0: p.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); p.data.flip_normals()
        p.parent = e
    wh[nm] = parts
for o in bpy.data.objects:
    if o.type == 'MESH': print(o.name, len(o.data.polygons))
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'car_look.py' if PREVIEW else 'car_finish.py')).read())
