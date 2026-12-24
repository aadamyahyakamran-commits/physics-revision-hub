# Builds the six agents for Rift Protocol. Bodies and hair are Quaternius' Universal Base Characters (CC0);
# clothes are cut from the body, smoothed and pushed out; boots, armour and kit are modelled here.
# Colour is per face, no textures. Usage: python agents.py <source dir> <out dir> [agent ids] [--view]
import bpy, bmesh, sys, os, math, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltf_np import *
from mathutils import Vector, Matrix, noise, Euler
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
SRC, OUT = sys.argv[1], sys.argv[2]; ONLY = [a for a in sys.argv[3:] if not a.startswith('--')]; VIEW = '--view' in sys.argv
B2 = lambda a: np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)          # glTF -> Blender axes
NB = len(BONES); BI = {b: i for i, b in enumerate(BONES)}
def hexc(h): h = h.lstrip('#'); return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
def mixc(a, b, t): return tuple(x + (y - x) * t for x, y in zip(a, b))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a)))) if a != b else float(x > a)
UAL = G(SRC + '/anim/UAL1_Standard.glb')

class Body:
    def __init__(s, sex):
        g = G(f'{SRC}/base/Superhero_{sex}_FullBody.gltf'); m = g.mesh({'Male': 'Sphere.005_Retopology.004', 'Female': 'Superhero_Female'}[sex]); s.sex = sex; J, I = g.skin(); M = g.glob()
        # close the hands round a grip, using the pistol pose's fingers
        an = UAL.anim('Pistol_Idle_Loop'); ov = {n: an[n]['rotation'][1][0] for n in J if n.startswith(('index', 'middle', 'ring', 'pinky', 'thumb')) and n in an}; P = g.glob(ov)
        def pose(mm):
            S = np.stack([P[n] @ I[k] for k, n in enumerate(J)]); v = np.c_[mm['p'], np.ones(len(mm['p']))]; return np.einsum('ni,nijk,nk->nj', mm['w'], S[mm['j']], v)[:, :3]
        s.V = B2(pose(m)); s.F = m['i']; s.uv = m['uv']; s.J = {b: B2(M[b][:3, 3]) for b in BONES}
        W = np.zeros((len(s.V), NB)); mp = np.array([bone_of(n) for n in J]); np.add.at(W, (np.arange(len(s.V))[:, None], mp[m['j']]), m['w']); s.W = W / W.sum(1, keepdims=True)
        im = bpy.data.images.load(os.path.join(SRC, 'base', {'Male': 'T_Superhero_Male_Dark.png', 'Female': 'T_Superhero_Female_Dark_BaseColor.png'}[sex]), check_existing=True); w, h = im.size; s.tex = np.array(im.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
        s.eyes = g.mesh({'Male': 'Face.001', 'Female': 'Eyes'}[sex]); s.brow = g.mesh({'Male': 'Face', 'Female': 'Eyebrows'}[sex]); e = bpy.data.images.load(SRC + '/base/T_Eye_Brown.png', check_existing=True); s.etex = np.array(e.pixels[:], np.float32).reshape(e.size[1], e.size[0], 4)[..., :3]
        # weld the seams so smoothing and cutting treat it as one skin
        k = np.round(s.V * 2e4).astype(int); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); s.fuv = s.uv[s.F]; s.V = s.V[first]; s.W = s.W[first]; s.F = inv[s.F]; ok = (s.F[:, 0] != s.F[:, 1]) & (s.F[:, 1] != s.F[:, 2]) & (s.F[:, 0] != s.F[:, 2]); s.F = s.F[ok]; s.fuv = s.fuv[ok]
BODY = {}
def body(sex): return BODY.setdefault(sex, Body(sex)) if sex in BODY else BODY.setdefault(sex, Body(sex))
def samp(tex, uv): h, w, _ = tex.shape; x = np.clip((uv[..., 0] % 1) * w, 0, w - 1).astype(int); y = np.clip((1 - uv[..., 1] % 1) * h, 0, h - 1).astype(int); return tex[y, x]

class Kit:      # collects finished pieces: verts, tris, weights, face colour + surface code, smooth normals per piece
    def __init__(s, b): s.b = b; s.P = []
    def add(s, bm, W, colour, name=''):
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update(); bm.verts.ensure_lookup_table(); V = np.array([v.co[:] for v in bm.verts]); F = np.array([[l.vert.index for l in f.loops] for f in bm.faces]); C = np.array([colour(f) if callable(colour) else colour for f in bm.faces], float); s.P.append(dict(V=V, F=F, W=W(V, bm) if callable(W) else np.tile(W, (len(V), 1)), C=C, name=name, sharp=[tuple(sorted((e.verts[0].index, e.verts[1].index))) for e in bm.edges if not e.smooth])); bm.free()
def one(b): w = np.zeros(NB); w[BI[b]] = 1; return w
def two(a, b, f):      # weight fades from bone a to bone b as f(v) goes 0 -> 1
    def W(V, bm): t = np.array([min(1, max(0, f(v))) for v in V]); w = np.zeros((len(V), NB)); w[:, BI[a]] = 1 - t; w[:, BI[b]] += t; return w
    return W
def near(b, k=4):      # skin weights of the closest body points
    from mathutils.kdtree import KDTree
    if not hasattr(b, 'kd'): b.kd = KDTree(len(b.V)); [b.kd.insert(v, i) for i, v in enumerate(b.V)]; b.kd.balance()
    def W(V, bm):
        o = np.zeros((len(V), NB))
        for n, v in enumerate(V):
            for co, i, d in b.kd.find_n(v, k): o[n] += b.W[i] / (d + 1e-3)
        return o / o.sum(1, keepdims=True)
    return W
def surf(c, g=.25, e=0): return (*c[:3], g, e)       # colour, gloss 0..1, glow 0..1

def region(b, keep, cuts=(), smooth=0, thick=.01, tris=1500, rim=.012, folds=0, relax=.5, seed=1, post=None):
    """A piece of clothing: copy the skin where keep(v) holds, trim it with planes, smooth, push out, turn the hems in."""
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in b.V]; mask = np.array([keep(i, b.V[i]) for i in range(len(b.V))])
    for f in b.F:
        if mask[f].any():
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
    [bm.verts.remove(v) for v in list(bm.verts) if not v.link_faces]
    for co, no in cuts: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bm.normal_update()
    for _ in range(3): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    inn = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth): bmesh.ops.smooth_vert(bm, verts=inn, factor=relax, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update(); N = [v.normal.copy() for v in bm.verts]
    for v, n in zip(bm.verts, N):
        t = thick(v.co) if callable(thick) else thick
        if folds: p = v.co * 1; q = noise.noise(Vector((p.x * 7, p.y * 7, p.z * 22 + seed * 9))) if abs(p.x) < .2 + 0 * p.z or p.z < 1 else noise.noise(Vector((p.x * 22 + seed * 5, p.y * 8, p.z * 8))); t += folds * q
        v.co += n * t
    for v in bm.verts:      # hems go back onto the line they were cut along
        if v.is_boundary:
            q = [((v.co - Vector(co)).dot(Vector(no).normalized()), Vector(no).normalized()) for co, no in cuts]
            if q:
                d, n = min(q, key=lambda t: abs(t[0]))
                if abs(d) < .035: v.co -= n * d
    if post: post(bm)
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob); n0 = sum(len(p.vertices) - 2 for p in me.polygons)
    if n0 > tris: d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n0; d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    else: me2 = me.copy()
    bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me2)
    if rim:      # hems fold back towards the body so no edge looks paper thin
        bm.normal_update(); be = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=be); nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
        nn = {v: v.normal.copy() for v in bm.verts}; src = {}
        for e in bm.edges:
            a, c = e.verts
            if a in nv and c not in nv: src.setdefault(a, c)
            if c in nv and a not in nv: src.setdefault(c, a)
        for v in nv: v.co -= nn.get(src.get(v, v), v.normal) * rim
        bm.normal_update()
    return bm
def slice_(bm, planes):      # extra edges where the colour changes, so colour borders are clean
    for co, no in planes: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
    return bm
def rbox(c, s, r=.01, rot=(0, 0, 0), seg=2, taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, 'co', Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))) for v in bm.verts]
    if taper: 
        for v in bm.verts:
            if v.co.z > 0: v.co.x *= taper; v.co.y *= taper
    if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(s) * .45), segments=seg, profile=.6, affect='EDGES')
    M = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:]); return bm
def ring(c, R, r, rot=(0, 0, 0), sc=(1, 1, 1), n=22, m=8, arc=1.0):
    bm = bmesh.new(); full = arc >= 1; k = n if full else n + 1; L = [[bm.verts.new(((R + r * math.cos(b / m * 6.28318)) * math.cos(a / n * 6.28318 * arc) * sc[0], (R + r * math.cos(b / m * 6.28318)) * math.sin(a / n * 6.28318 * arc) * sc[1], r * math.sin(b / m * 6.28318) * sc[2])) for b in range(m)] for a in range(k)]
    for a in range(n): [bm.faces.new((L[a][b], L[(a + 1) % k][b], L[(a + 1) % k][(b + 1) % m], L[a][(b + 1) % m])) for b in range(m)]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4(), verts=bm.verts[:]); return bm
def ball(c, r, s=(1, 1, 1), rot=(0, 0, 0), u=14, v=9):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r); bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1)), verts=bm.verts[:]); return bm
def loft(secs, n=16):       # secs: list of (centre, half width x, half height z, squareness) swept along y or any axis given as full points
    bm = bmesh.new(); R = []
    for pts in secs: R.append([bm.verts.new(p) for p in pts])
    for a, b in zip(R, R[1:]): [bm.faces.new((a[i], a[(i + 1) % len(a)], b[(i + 1) % len(b)], b[i])) for i in range(len(a))]
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm
def sup(cx, cy, cz, a, b, e=2.6, n=18, axis='z', lo=1.0):      # super-ellipse ring round an axis
    P = []
    for i in range(n):
        t = i / n * 2 * math.pi; c, s = math.cos(t), math.sin(t); u = a * math.copysign(abs(c) ** (2 / e), c); w = b * math.copysign(abs(s) ** (2 / e), s)
        P.append((cx + u, cy + w, cz) if axis == 'z' else (cx + u, cy, cz + (w * lo if w < 0 else w)))
    return P

def arm_x(b): return abs(b.J['upperarm_l'][0])
def is_arm(b, i): return b.W[i][[BI[x] for x in ('upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r')]].sum()
def headw(b, i): return b.W[i][[BI['Head'], BI['neck_01']]].sum()

def head(K, spec):
    b = K.b; skin = hexc(spec['skin']); hz = b.J['neck_01'][2]
    keep = np.array([headw(b, i) > .34 or (v[2] > hz - .025 and abs(v[0]) < .085) for i, v in enumerate(b.V)]); bm = bmesh.new(); ul = bm.loops.layers.uv.new('u'); vs = [bm.verts.new(v) for v in b.V]
    for f, u in zip(b.F, b.fuv):
        if keep[f].all():
            try: fc = bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            for l, q in zip(fc.loops, u): l[ul].uv = q
    [bm.verts.remove(v) for v in list(bm.verts) if not v.link_faces]; me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, spec.get('headtris', 1150) / len(me.polygons)); d.delimit = {'UV'}; me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me2); ul = bm.loops.layers.uv.active; base = np.array([.62, .40, .27])
    # the painted skin, re-tinted: keep its light and dark, lips and blush
    def col(f):
        q = [samp(b.tex, np.array([l[ul].uv.x, 1 - l[ul].uv.y]))[None] if 0 else samp(b.tex, np.array([[l[ul].uv.x, l[ul].uv.y]])) for l in f.loops]; c = np.mean(np.concatenate(q), 0); c = np.maximum(c, 1e-3) ** 2.2; r = c / (np.array([.55, .30, .175])); return surf(tuple(np.clip(np.array(skin) * np.clip(r, .25, 1.7) ** .85, 0, 1)), .28)
    K.add(bm, near(b), col, 'head')
    # eyes: the iris straight from the painted eye, bigger glint; brows
    for part, tris in ((b.eyes, 420), (b.brow, 260)):
        V = B2(part['p']); bm = bmesh.new(); ul = bm.loops.layers.uv.new('u'); vs = [bm.verts.new(v) for v in V]
        for f in part['i']:
            try: fc = bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            for l, i in zip(fc.loops, f): l[ul].uv = part['uv'][i]
        if part is b.eyes:
            ic = np.array(hexc(spec.get('iris', '#5a3a20')))
            def ec(f):
                c = np.mean([samp(b.etex, np.array([[l[ul].uv.x, l[ul].uv.y]]))[0] for l in f.loops], 0); l = c.mean()
                if c.min() > .55: return surf((.80, .80, .80), .8)
                return surf(tuple(ic * (l / .22) ** 1.2), .9) if l > .09 else surf((.012, .012, .016), .9)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > .25], context='FACES'); K.add(bm, one('Head'), ec, 'eyes')
        else:
            me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = tris / max(tris, len(me.polygons)); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me2); K.add(bm, one('Head'), surf(hexc(spec['brow'] if 'brow' in spec else spec['hair']), .2), 'brow')

def hair(K, style, colour, tris=900, tip=None, scale=1.0, off=(0, 0, 0), cut=None):
    g = G(f'{SRC}/hair/{style}.gltf'); m = g.mesh(g.j['meshes'][0]['name']); V = B2(m['p']); b = K.b
    male = style in ('Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Beard'); d = np.zeros(3)
    if male != (b.sex == 'Male'): o = body('Male' if male else 'Female'); d = b.J['Head'] - o.J['Head']
    c0 = b.J['Head'] + np.array([0, 0, .09]); V = (V + d - c0) * scale + c0 + np.array(off); bm = bmesh.new(); vs = [bm.verts.new(v) for v in V]
    for f in m['i']:
        try: bm.faces.new([vs[i] for i in f])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-4)
    if cut: [bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True) for co, no in cut]
    me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(ob); dm = ob.modifiers.new('d', 'DECIMATE'); dm.ratio = min(1, tris / len(me.polygons)); me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); bm = bmesh.new(); bm.from_mesh(me2); c1 = hexc(colour); c2 = hexc(tip) if tip else c1; z0, z1 = V[:, 2].min(), V[:, 2].max()
    def col(f): p = f.calc_center_median(); t = (p.z - z0) / (z1 - z0); k = .80 + .30 * noise.noise(Vector((p.x * 60, p.y * 60, p.z * 9))) + .25 * t; return surf(tuple(x * k for x in mixc(c2, c1, sm(.05, .65, t))), .34)
    def W(V, bm): w = np.zeros((len(V), NB)); t = np.clip((b.J['neck_01'][2] + .03 - V[:, 2]) / .12, 0, .5); w[:, BI['Head']] = 1 - t; w[:, BI['neck_01']] = t; return w
    K.add(bm, W, col, 'hair')

def boots(K, c, sole='#e8e8ea', toe=None, high=.24, lace='#ffffff', bulk=1.0, stripe=None):
    b = K.b; c1 = hexc(c); cs = hexc(sole); ct = hexc(toe) if toe else c1; cl = hexc(lace)
    for s in (1, -1):
        A = b.J['foot_l' if s > 0 else 'foot_r']; x = A[0]; y0 = A[1]; k = bulk; side = 'l' if s > 0 else 'r'
        S = [(.062, .030, .050, .3), (.055, .043, .062, .6), (.030, .050, .075, 1), (-.02, .052, .082, 1), (-.07, .053, .070, 1), (-.12, .056, .055, 1), (-.165, .056, .046, 1), (-.205, .050, .038, 1), (-.232, .034, .026, 1)]
        secs = [sup(x + s * .004, y0 + dy, .030 + h * .5, w * k, h * .62 * k, 3.0, 12, 'y', .62) for dy, w, h, _ in S]
        bm = loft(secs); slice_(bm, [((0, y0 - .155, 0), (0, 1, 0)), ((0, 0, .05), (0, 0, 1))]); K.add(bm, two('foot_' + side, 'ball_' + side, lambda v, y0=y0: (y0 - .10 - v[1]) / .05), lambda f, y0=y0: surf(ct if f.calc_center_median().y < y0 - .155 and toe else c1, .35), 'shoe')
        so = [sup(x + s * .004, y0 + dy, .012, (w + .008) * k, .020, 5, 10, 'y') for dy, w, h, _ in [(.074, .030, 0, 0)] + S[1:] + [(-.246, .026, 0, 0)]]; K.add(loft(so), two('foot_' + side, 'ball_' + side, lambda v, y0=y0: (y0 - .10 - v[1]) / .05), surf(cs, .2), 'sole')
        # ankle shaft
        calf = b.J['calf_l' if s > 0 else 'calf_r']; T = []
        for z, r in ((.055, .058), (.10, .056), (.15, .058), (high, .066 + .012 * (high > .2)), (high + .012, .070 + .012 * (high > .2)), (high + .02, .064 + .008 * (high > .2))): t = (z - A[2]) / (calf[2] - A[2]); cx = A[0] + (calf[0] - A[0]) * t; cy = A[1] + (calf[1] - A[1]) * t; T.append(sup(cx, cy + .004 - (.012 if z < .12 else 0), z, r * k, r * 1.12 * k, 2.3, 16, 'z'))
        bm = loft(T); K.add(bm, two('foot_' + side, 'calf_' + side, lambda v: (v[2] - .09) / .06), lambda f, h=high: surf(mixc(c1, (0, 0, 0), .25) if f.calc_center_median().z > h - .004 else c1, .3), 'shaft')
        for q in range(4): z = .088 + q * .012; y = y0 - .045 - .018 * (3 - q); K.add(rbox((x + s * .004, y, z + .006), (.058 * k, .012, .009), .003, (-.55, 0, 0), 1), one('foot_' + side), surf(cl, .2), 'lace')
        if stripe: [K.add(rbox((x + s * .004 + e * .0515 * k, y0 - .055, .060), (.006, .075, .016), .002, (-.25, 0, 0), 1), one('foot_' + side), surf(hexc(stripe), .3, .0), 'stripe') for e in (1, -1)]

def pants(K, c, c2=None, bag=.016, end=.13, waist=None, folds=.010, tris=950, stripe=None, tight=.45, pocket=True, pattern=None):
    b = K.b; wz = waist or b.J['spine_01'][2] - .015; hip = b.J['thigh_l'][2]; c1 = hexc(c); cc = hexc(c2) if c2 else c1; kz = b.J['calf_l'][2]
    def th(p): u = sm(end, kz, p.z); v = sm(hip + .02, wz, p.z); return bag * (tight + (1 - tight) * math.sin(math.pi * min(1, max(0, (p.z - end) / (hip - end)))) ** .7) * (1 - .45 * v) + .004
    bm = region(b, lambda i, v: v[2] < wz + .03 and is_arm(b, i) < .5 and v[2] > end - .05, [((0, 0, wz), (0, 0, 1)), ((0, 0, end), (0, 0, -1))], 8, th, tris, .014, folds)
    ax = abs(b.J['thigh_l'][0]); A0, A1 = b.J['thigh_l'], b.J['foot_l']; sy = lambda z: A0[1] + (A1[1] - A0[1]) * (A0[2] - z) / (A0[2] - A1[2]); P = [((0, A0[1] + q, A0[2]), (0, A0[2] - A1[2], A1[1] - A0[1])) for q in (-.024, .024)] if stripe else []
    if stripe: slice_(bm, P)
    st = hexc(stripe) if stripe else None
    def col(f):
        p = f.calc_center_median(); n = f.normal; k = .86 + .22 * sm(end, wz, p.z); c = c1
        if stripe and abs(n.x) > .4 and abs(p.y - sy(p.z)) < .0245 and p.x * n.x > 0: c = st
        if pattern: c = pattern(p, c)
        return surf(tuple(min(1, x * k) for x in c), .16)
    K.add(bm, near(b), col, 'pants')
    if pocket:
        for s in (1, -1): K.add(rbox((s * (ax + .092 + bag), b.J['thigh_l'][1] + .005, (hip + kz) / 2 - .02), (.030, .105, .125), .012, (0, s * .10, 0)), one('thigh_l' if s > 0 else 'thigh_r'), surf(tuple(x * .85 for x in cc), .16), 'pocket'); K.add(rbox((s * (ax + .098 + bag), b.J['thigh_l'][1] + .005, (hip + kz) / 2 + .035), (.032, .112, .034), .008, (0, s * .10, 0)), one('thigh_l' if s > 0 else 'thigh_r'), surf(cc, .2), 'flap')

def top(K, c, sleeve=1.0, thick=.014, hem=None, zone=None, folds=.008, tris=820, smooth=10, neck=.45, name='top', cuff=None, sthick=None, slices=(), shcap=False, tone=.2):
    """Torso plus sleeves. sleeve: 0 none, .5 elbow, 1 wrist. zone(p, n) -> colour lets the front panel, yoke and so on differ"""
    b = K.b; ux = arm_x(b); wx = abs(b.J['hand_l'][0]); ex = abs(b.J['lowerarm_l'][0]); xc = ux - .015 if sleeve <= 0 else ux + (wx - ux) * sleeve; hz = hem or b.J['spine_01'][2] - .03; c1 = hexc(c); st = sthick or thick; nz = b.J['neck_01'][2]
    def th(p):
        a = sm(ux - .02, ux + .06, abs(p.x)); t = thick * (1 - a) + st * a; return t * (1 + .35 * sm(hz + .12, hz, p.z)) + (.012 * math.sin(math.pi * min(1, max(0, (abs(p.x) - ux) / (xc - ux + 1e-6)))) if sleeve > .3 and a > .5 else 0)
    bm = region(b, lambda i, v: v[2] > hz - .05 and headw(b, i) < neck and abs(v[0]) < xc + .05, [((0, 0, hz), (0, 0, -1)), ((xc, 0, 0), (1, 0, 0)), ((-xc, 0, 0), (-1, 0, 0))] if sleeve > 0 else [((0, 0, hz), (0, 0, -1)), ((xc, 0, b.J['upperarm_l'][2]), (1, 0, .25)), ((-xc, 0, b.J['upperarm_l'][2]), (-1, 0, .25))], smooth, th, tris, .014, folds)
    slice_(bm, slices); cu = hexc(cuff) if cuff else None
    if cu: slice_(bm, [((s * (xc - .035), 0, 0), (1, 0, 0)) for s in (1, -1)] + [((0, 0, hz + .035), (0, 0, 1))])
    def col(f):
        p = f.calc_center_median(); n = f.normal; q = c1
        if cu and (abs(p.x) > xc - .036 and sleeve > 0 or p.z < hz + .035 and abs(p.x) < ux): q = cu
        elif zone: q = zone(p, n) or c1
        k = .84 + .26 * sm(hz, nz, p.z); return surf(tuple(min(1, x * k) for x in q), tone)
    K.add(bm, near(b), col, name)
def glove(K, c, to=.02, thick=.004, tris=760, fingerless=False):
    b = K.b; wx = abs(b.J['hand_l'][0]); skin = hexc(K.skin); c1 = hexc(c); bm = region(b, lambda i, v: abs(v[0]) > wx - to - .06, [], 0, thick, tris, .008); [bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(s * (wx - to), 0, 0), plane_no=(-s, 0, 0), clear_outer=False) for s in (1, -1)]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) < wx - to], context='FACES')
    K.add(bm, near(b), lambda f: surf(skin, .28) if fingerless and abs(f.calc_center_median().x) > wx + .088 else surf(tuple(x * (.9 if f.normal.z > 0 else .7) for x in c1), .3), 'glove')
def bare(K, x0, x1, tris=500):      # skin of the arms between two distances out
    b = K.b; skin = hexc(K.skin); bm = region(b, lambda i, v: x0 - .05 < abs(v[0]) < x1 + .05 and is_arm(b, i) > .3, [], 0, 0, tris, 0); K.add(bm, near(b), lambda f: surf(tuple(x * (.95 + .1 * f.normal.z) for x in skin), .28), 'arm')
def tummy(K, z0, z1, c, tris=300): b = K.b; bm = region(b, lambda i, v: z0 - .05 < v[2] < z1 + .05 and is_arm(b, i) < .2, [((0, 0, z1), (0, 0, 1)), ((0, 0, z0), (0, 0, -1))], 1, .002, tris, 0); K.add(bm, near(b), surf(hexc(c), .25), 'tummy')
def belt(K, c, buckle, z=None, pouches=(), r=.012, w=.042):
    b = K.b; z = z or b.J['spine_01'][2] - .03; P = np.concatenate([p['V'] for p in K.P if p['name'] in ('pants', 'top', 'shirt', 'vest', 'tummy')] + [b.V[[i for i in range(len(b.V)) if is_arm(b, i) < .2]]]); P = P[(abs(P[:, 2] - z) < .035) & (abs(P[:, 0]) < .26)]; cy = b.J['pelvis'][1]; th = np.arange(26) / 26 * 2 * math.pi; ang = np.arctan2(P[:, 1] - cy, P[:, 0]); rad = np.hypot(P[:, 0], P[:, 1] - cy); R = np.array([rad[abs((ang - t + math.pi) % (2 * math.pi) - math.pi) < .17].max(initial=0) for t in th]); R = np.where(R > 0, R, R.max()); R = (R + np.roll(R, 1) + np.roll(R, -1)) / 3 + r; RR = lambda a: float(np.interp(a % (2 * math.pi), np.r_[th, 2 * math.pi], np.r_[R, R[0]]))
    bm = loft([[((R[i] + o) * math.cos(t), cy + (R[i] + o) * math.sin(t), z + h) for i, t in enumerate(th)] for h, o in ((-w / 2, -.03), (-w / 2, 0), (w / 2, 0), (w / 2, -.03))]); K.add(bm, one('pelvis'), surf(hexc(c), .35), 'belt'); y = cy - RR(1.5 * math.pi) - .004; K.add(rbox((0, y, z), (.055, .016, .046), .006), one('pelvis'), surf(hexc(buckle), .8), 'buckle')
    for a, s, col in pouches: q = RR(a - math.pi / 2); K.add(rbox((math.sin(a) * (q + .014), cy - math.cos(a) * (q + .014), z - .022), (.07 * s, .036, .085 * s), .012, (0, 0, a)), one('pelvis'), surf(hexc(col), .25), 'pouch')

def lod(p, ratio):      # a cheaper copy of a piece: decimated, colour and weights looked up from the original
    if len(p['F']) < 60: return None if p['name'] in ('lace', 'stripe', 'vent', 'cross', 'kneemark', 'cell', 'packp', 'canlight', 'buckle') else p
    me = bpy.data.meshes.new('l'); me.from_pydata([tuple(v) for v in p['V']], [], [tuple(int(i) for i in f) for f in p['F']]); ob = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True; m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); m2.calc_loop_triangles()
    V = np.array([v.co[:] for v in m2.vertices]); F = np.array([t.vertices[:] for t in m2.loop_triangles]); T = BVHTree.FromPolygons([tuple(v) for v in p['V']], [tuple(int(i) for i in f) for f in p['F']]); kd = KDTree(len(p['V'])); [kd.insert(v, i) for i, v in enumerate(p['V'])]; kd.balance()
    if not len(F): return None
    return dict(V=V, F=F, W=np.stack([p['W'][kd.find(v)[1]] for v in V]), C=np.stack([p['C'][T.find_nearest(Vector(V[f].mean(0)))[2]] for f in F]), name=p['name'])
def finish(K, spec, out):
    K.P = [p for p in K.P if len(p['F'])]; full = K.P; K.P = [q for q in (lod(p, .26) for p in full) if q]; join(K, {**spec, 'id': spec['id'] + '_lo'}, out); K.P = full; return join(K, spec, out)
def join(K, spec, out):
    """Join the pieces, bake soft occlusion and a hand-painted style gradient into the colour, and save"""
    V, F, W, C, N = [], [], [], [], []; o = 0
    K.P = [p for p in K.P if len(p['F'])]
    for p in K.P:
        f = p['F']; v = p['V']; a = v[f[:, 1]] - v[f[:, 0]]; c = v[f[:, 2]] - v[f[:, 0]]; fn = np.cross(a, c); ar = np.linalg.norm(fn, axis=1, keepdims=True); ok = ar[:, 0] > 1e-10; f = f[ok]; fn = (fn / np.maximum(ar, 1e-12))[ok]; col = p['C'][ok]; ar = ar[ok]
        # smooth normals, but not across edges sharper than 50 degrees
        vn = np.zeros_like(v); [np.add.at(vn, f[:, k], fn * ar) for k in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12); cn = vn[f]; bad = np.einsum('ijk,ik->ij', cn, fn) < .55; cn = np.where(bad[..., None], fn[:, None], cn); V.append(v[f].reshape(-1, 3)); N.append(cn.reshape(-1, 3)); W.append(p['W'][f].reshape(-1, NB)); C.append(np.repeat(col, 3, 0))
    V, N, W, C = map(np.concatenate, (V, N, W, C)); T = BVHTree.FromPolygons([tuple(v) for v in V], [(i, i + 1, i + 2) for i in range(0, len(V), 3)])
    rs = np.random.RandomState(3); D = rs.normal(size=(40, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); key = np.unique(np.round(np.c_[V * 2000, N * 8]).astype(int), axis=0, return_index=True, return_inverse=True); inv = key[2].ravel(); ao = np.zeros(len(key[1]))
    for q, i in enumerate(key[1]):
        p, n = V[i], N[i]; h = 0; t = 0
        for d in D:
            c = d @ n; dd = d if c > 0 else -d; c = abs(c); t += c; r = T.ray_cast(Vector(p + n * .004), Vector(dd), .30)
            if r[0] is not None: h += c * (1 - r[3] / .30) ** .5
        ao[q] = 1 - h / t
    A = np.clip(ao[inv], 0, 1) ** 1.35; glow = C[:, 4]; C[:, :3] *= np.where(glow > 0, 1, .30 + .70 * A)[:, None]; H = V[:, 2].max(); z = V[:, 2] / H; C[:, :3] *= (.86 + .20 * z)[:, None]
    e = np.stack([-V[:, 0], V[:, 2], V[:, 1]], -1); en = np.stack([-N[:, 0], N[:, 2], N[:, 1]], -1)       # Blender -> engine axes (y up, faces -z)
    k = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, k, 1); w /= w.sum(1, keepdims=True)
    rec = np.c_[np.round(e * 8000), np.round(en * 127), np.round(np.clip(C[:, :3], 0, 1) ** (1 / 2.2) * 255), np.round(C[:, 3:5] * 255), k, np.round(w[:, 0] * 255)].astype(np.int32); u, idx = np.unique(rec, axis=0, return_inverse=True); idx = idx.ravel()
    np.savez(f"{out}/{spec['id']}.npz", rec=u, idx=idx, J=np.stack([np.array([-K.b.J[b][0], K.b.J[b][2], K.b.J[b][1]]) for b in BONES])); from collections import Counter; cc = Counter(); [cc.update({p['name']: len(p['F'])}) for p in K.P]; print(spec['id'], 'tris', len(idx) // 3, 'verts', len(u), dict(cc.most_common(9)))
    for sg, n in ((1, 'l'), (-1, 'r')):      # arms down for the preview
        t = W[:, [BI[x + n] for x in ('upperarm_', 'lowerarm_', 'hand_')]].sum(1); j = K.b.J['upperarm_' + n]; an = sg * 1.12; d = V - j; R = np.stack([d[:, 0] * math.cos(an) + d[:, 2] * math.sin(an), d[:, 1], -d[:, 0] * math.sin(an) + d[:, 2] * math.cos(an)], -1) + j; V = V * (1 - t)[:, None] + R * t[:, None]; d = N; RN = np.stack([d[:, 0] * math.cos(an) + d[:, 2] * math.sin(an), d[:, 1], -d[:, 0] * math.sin(an) + d[:, 2] * math.cos(an)], -1); N = N * (1 - t)[:, None] + RN * t[:, None]
    return V, C, N

def view(items, path, ang=0, res=(2400, 800), scale=2.12):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = res; s.view_settings.view_transform = 'Standard'
    for o in list(s.collection.objects): bpy.data.objects.remove(o)
    m = bpy.data.materials.get('vc') or bpy.data.materials.new('vc'); m.use_nodes = True; nt = m.node_tree
    if not any(n.type == 'ATTRIBUTE' for n in nt.nodes): a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'C'; p = nt.nodes['Principled BSDF']; nt.links.new(a.outputs['Color'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .6
    for k, (V, C, N) in enumerate(items):
        me = bpy.data.meshes.new('v'); me.from_pydata([tuple(v) for v in V], [], [(i, i + 1, i + 2) for i in range(0, len(V), 3)]); at = me.color_attributes.new('C', 'FLOAT_COLOR', 'CORNER'); at.data.foreach_set('color', np.c_[C[:, :3], np.ones(len(C))].ravel().astype(np.float32)); me.polygons.foreach_set('use_smooth', np.ones(len(V) // 3, bool)); me.normals_split_custom_set([tuple(n) for n in N]); me.materials.append(m); ob = bpy.data.objects.new('v', me); ob.location = ((k - (len(items) - 1) / 2) * 1.05, 0, 0); ob.rotation_euler = (0, 0, ang); s.collection.objects.link(ob)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.angle = .1; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.75, .15, .5); s.collection.objects.link(lo); w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .85, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = scale * res[0] / res[1]; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = (0, -8, scale * .5 - .12 + .15); o.rotation_euler = (math.pi / 2, 0, 0); s.render.filepath = path; bpy.ops.render.render(write_still=True)
if __name__ == '__main__': exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'agent_specs.py')).read())
