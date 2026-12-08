# Builds the FACILITY map in Blender from facility_layout.json (exported from facility.js),
# lights it, bakes a lightmap and exports facility.glb + the lightmap.
# Run inside Blender: exec(open(r"...\facility_build.py").read())
import bpy, bmesh, json, math, os, time
import numpy as np
from mathutils import Vector

NAME = os.environ.get('FAC_NAME', 'facility')
P = os.path.join(r"C:\Users\aadam\Desktop\physics-revision-hub\_to_delete", NAME)
ART = r"C:\Users\aadam\Desktop\physics-revision-hub\art"
LM_SIZE = int(os.environ.get('FAC_LM', '2048'))
SAMPLES = int(os.environ.get('FAC_SPP', '512'))
STAGE = os.environ.get('FAC_STAGE', 'all')
d = json.load(open(os.path.join(P, NAME + "_layout.json")))

def b3(x, y, z):  # three.js (y up) -> blender (z up)
    return (x, -z, y)

# ---------------------------------------------------------------- scene
if not bpy.data.filepath.endswith(NAME + '.blend'):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ART, NAME + '.blend'))
sc = bpy.data.scenes.get('facility') or bpy.data.scenes.new('facility')
bpy.context.window.scene = sc
for s in list(bpy.data.scenes):
    if s != sc: bpy.data.scenes.remove(s)
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
for l in list(bpy.data.lights): bpy.data.lights.remove(l)
bpy.ops.outliner.orphans_purge(do_recursive=True) if hasattr(bpy.ops.outliner, 'orphans_purge') else None
world = bpy.data.worlds.get('fac_world') or bpy.data.worlds.new('fac_world')
sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.004, 0.005, 0.006, 1); bg.inputs[1].default_value = 1

# ---------------------------------------------------------------- materials
ALB = {  # rough albedo per material for the bake (texture averages)
    'floor': (0.30, 0.30, 0.29), 'floor2': (0.28, 0.28, 0.27), 'wall': (0.42, 0.42, 0.41), 'wall2': (0.38, 0.38, 0.37),
    'ceil': (0.22, 0.23, 0.24), 'ceil2': (0.33, 0.33, 0.33), 'grate': (0.28, 0.28, 0.29), 'rail': (0.2, 0.2, 0.21), 'metal': (0.28, 0.28, 0.3),
    'crate': (0.45, 0.24, 0.1), 'container': (0.12, 0.26, 0.18), 'barrier': (0.5, 0.5, 0.48), 'shelf': (0.2, 0.21, 0.22), 'rack': (0.04, 0.04, 0.045),
    'machine': (0.25, 0.27, 0.3), 'pipe': (0.32, 0.33, 0.34), 'trim': (0.12, 0.12, 0.13), 'hazard': (0.55, 0.42, 0.05), 'paint': (0.6, 0.48, 0.08),
    'desk': (0.18, 0.19, 0.21), 'locker': (0.3, 0.36, 0.45), 'labbench': (0.62, 0.64, 0.66), 'cubicle': (0.24, 0.27, 0.31), 'pillar': (0.42, 0.42, 0.41),
    'planter': (0.35, 0.35, 0.33), 'plant': (0.08, 0.2, 0.09), 'dark': (0.02, 0.02, 0.025),
    'brick': (0.32, 0.28, 0.25), 'clad': (0.24, 0.25, 0.26), 'pfloor': (0.28, 0.27, 0.25), 'rgrate': (0.34, 0.25, 0.19), 'rust': (0.32, 0.22, 0.18),
    'turbine': (0.25, 0.28, 0.3), 'core': (0.5, 0.55, 0.6), 'tile': (0.55, 0.55, 0.54), 'gtile': (0.42, 0.41, 0.39), 'terrazzo': (0.45, 0.41, 0.37),
    'ballast': (0.2, 0.19, 0.18), 'steelrail': (0.4, 0.4, 0.42), 'train': (0.55, 0.57, 0.6), 'trainstripe': (0.1, 0.3, 0.6), 'glass': (0.05, 0.06, 0.07), 'seat': (0.35, 0.1, 0.1),
}
TILE = {'floor': 5, 'floor2': 4, 'wall': 4.5, 'wall2': 4, 'ceil': 2.5, 'ceil2': 4, 'grate': 1.5, 'rail': 1, 'metal': 1.5, 'crate': 1.6, 'container': 2.5, 'barrier': 2,
        'shelf': 1.5, 'rack': 2, 'machine': 2, 'pipe': 1, 'trim': 1, 'hazard': 0.6, 'paint': 1, 'desk': 1.5, 'locker': 1.2, 'labbench': 2, 'cubicle': 2, 'pillar': 3, 'planter': 1.5,
        'brick': 2.5, 'clad': 2, 'pfloor': 4, 'rgrate': 1.5, 'rust': 2, 'tile': 1.2, 'gtile': 2.4, 'terrazzo': 3, 'ballast': 2, 'turbine': 3, 'core': 3, 'train': 3}
EMITC = {'emit_white': (1, 0.97, 0.92), 'emit_cool': (0.85, 0.95, 1), 'emit_warm': (1, 0.86, 0.68), 'emit_blue': (0.2, 0.55, 1), 'emit_red': (1, 0.25, 0.3),
         'emit_screen': (0.35, 0.8, 1), 'emit_green': (0.25, 1, 0.5), 'emit_amber': (1, 0.65, 0.15), 'emit_orange': (1, 0.62, 0.3), 'emit_cyan': (0.3, 0.9, 1)}
mats = {}
def mat(name):
    if name in mats: return mats[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if name.startswith('emit_'):
        col = EMITC.get(name, (1, 1, 1))
        bsdf.inputs['Base Color'].default_value = (*col, 1)
        bsdf.inputs['Emission Color'].default_value = (*col, 1); bsdf.inputs['Emission Strength'].default_value = 8
    else:
        bsdf.inputs['Base Color'].default_value = (*ALB.get(name, (0.3, 0.3, 0.3)), 1)
        bsdf.inputs['Roughness'].default_value = 0.6
    mats[name] = m
    return m

# ---------------------------------------------------------------- visibility
boxes = d['boxes']
AIR = [(tuple(a), tuple(b)) for a, b in d['air']]
for b in boxes:
    if b.get('lintel'): AIR.append(((b['min'][0], 0, b['min'][2]), (b['max'][0], b['min'][1], b['max'][2])))
def inside(p, mn, mx, e=1e-4):
    return all(mn[i] + e < p[i] < mx[i] - e for i in range(3))
def in_air(p): return any(inside(p, a, b, -1e-4) for a, b in AIR)
def in_solid(p, skip):
    for b in boxes:
        if b is skip: continue
        if b['mat'] == 'rail': continue
        if inside(p, b['min'], b['max'], 1e-4): return True
    return False

# split boxes at the room heights so partially hidden faces can be culled
CUTS = [3.0, 4.0, 4.5, 5.0, 5.5]
def split(b):
    out, y0 = [], b['min'][1]
    for c in CUTS:
        if b['min'][1] + 0.01 < c < b['max'][1] - 0.01 and b['max'][1] - b['min'][1] > 3:
            out.append({**b, 'min': [b['min'][0], y0, b['min'][2]], 'max': [b['max'][0], c, b['max'][2]]}); y0 = c
    out.append({**b, 'min': [b['min'][0], y0, b['min'][2]], 'max': b['max']})
    return out
parts = [p for b in boxes for p in split(b)]

# ---------------------------------------------------------------- static geometry
bm = bmesh.new()
uv0 = bm.loops.layers.uv.new('UVMap')
mat_index = {}
def mi(name):
    if name not in mat_index: mat_index[name] = len(mat_index)
    return mat_index[name]
FACES = [(0, -1), (0, 1), (1, -1), (1, 1), (2, -1), (2, 1)]
def face_quad(mn, mx, axis, sign):
    x0, y0, z0 = mn; x1, y1, z1 = mx
    if axis == 0:
        x = x1 if sign > 0 else x0
        q = [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)]
    elif axis == 1:
        y = y1 if sign > 0 else y0
        q = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    else:
        z = z1 if sign > 0 else z0
        q = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    return q
def uv_of(p, axis, tile):
    x, y, z = p
    if axis == 0: return (z / tile, y / tile)
    if axis == 1: return (x / tile, z / tile)
    return (x / tile, y / tile)
def add_box(mn, mx, mname, cull=True, src=None, skip_bottom=False):
    added = 0
    for axis, sign in FACES:
        if skip_bottom and axis == 1 and sign < 0: continue
        q = face_quad(mn, mx, axis, sign)
        if cull:
            vis = False
            for fu in (0.08, 0.3, 0.5, 0.7, 0.92):
                for fv in (0.08, 0.3, 0.5, 0.7, 0.92):
                    c = [q[0][i] + (q[1][i] - q[0][i]) * fu + (q[3][i] - q[0][i]) * fv for i in range(3)]; c[axis] += sign * 0.02
                    if in_air(c) and not in_solid(c, src): vis = True; break
                if vis: break
            if not vis: continue
        verts = [bm.verts.new(b3(*v)) for v in q]
        f = bm.faces.new(verts)
        f.normal_update()
        n = [0, 0, 0]; n[axis] = sign; want = Vector(b3(*n))
        if f.normal.dot(want) < 0: f.normal_flip()
        f.material_index = mi(mname)
        for loop in f.loops:
            co = loop.vert.co; tp = (co.x, co.z, -co.y)
            loop[uv0].uv = uv_of(tp, axis, TILE.get(mname, 2))
        added += 1
    return added
nf = 0
for p in parts:
    if p['mat'] == 'rail' or p.get('invisible'): continue
    nf += add_box(p['min'], p['max'], p['mat'], True, None)
print('box faces', nf)

# ---- detail (not colliders)
def cyl(a, b, r, mname, seg=12, caps=False, r2=None):
    r2 = r if r2 is None else r2
    a = Vector(b3(*a)); b = Vector(b3(*b)); axis = (b - a); L = axis.length; axis.normalize()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    u = axis.cross(ref).normalized(); v = axis.cross(u)
    ringA, ringB = [], []
    for i in range(seg):
        t = i / seg * math.tau; d = (u * math.cos(t) + v * math.sin(t))
        ringA.append(bm.verts.new(a + d * r)); ringB.append(bm.verts.new(b + d * r2))
    for i in range(seg):
        j = (i + 1) % seg
        f = bm.faces.new([ringA[i], ringA[j], ringB[j], ringB[i]]); f.material_index = mi(mname)
        f.normal_update()
        mid = (ringA[i].co + ringB[j].co) / 2; ctr = a + axis * axis.dot(mid - a)
        if f.normal.dot(mid - ctr) < 0: f.normal_flip()
        for k, loop in enumerate(f.loops):
            loop[uv0].uv = ((i + (1 if loop.vert in (ringA[j], ringB[j]) else 0)) / seg * 2 * math.pi * max(r, r2), (0 if loop.vert in ringA else L))
    if caps:
        for ring, c, sgn in ((ringA, a, -1), (ringB, b, 1)):
            f = bm.faces.new(ring); f.material_index = mi(mname); f.normal_update()
            if f.normal.dot(axis * sgn) < 0: f.normal_flip()
            for loop in f.loops:
                p = loop.vert.co - c; loop[uv0].uv = (p.dot(u), p.dot(v))
def box(mn, mx, mname, skip_bottom=True): add_box(mn, mx, mname, False, None, skip_bottom)
ebm = bmesh.new(); emi = {}
def eidx(n):
    if n not in emi: emi[n] = len(emi)
    return emi[n]
def ebox(mn, mx, n):
    for axis, sign in FACES:
        q = face_quad(mn, mx, axis, sign)
        f = ebm.faces.new([ebm.verts.new(b3(*v)) for v in q]); f.normal_update()
        nn = [0, 0, 0]; nn[axis] = sign
        if f.normal.dot(Vector(b3(*nn))) < 0: f.normal_flip()
        f.material_index = eidx(n)

def along(mn, mx):  # long horizontal axis of a box
    return 0 if (mx[0] - mn[0]) >= (mx[2] - mn[2]) else 2
def fbox(b, face, depth, u0, u1, y0, y1, mname, out=0.0, emit=False):
    """a box on a prop's face: u runs along the face (0..1), depth sticks out of the face"""
    mn, mx = b['min'], b['max']
    ax = 0 if face[0] else 2; s = face[0] or face[2]
    ua = 2 if ax == 0 else 0
    lo, hi = mn[ua] + (mx[ua] - mn[ua]) * u0, mn[ua] + (mx[ua] - mn[ua]) * u1
    base = mx[ax] if s > 0 else mn[ax]
    p0 = base + s * out; p1 = base + s * (out + depth)
    a0, a1 = min(p0, p1), max(p0, p1)
    pmn = [0, y0, 0]; pmx = [0, y1, 0]
    pmn[ax], pmx[ax] = a0, a1; pmn[ua], pmx[ua] = lo, hi
    (ebox if emit else box)(tuple(pmn), tuple(pmx), mname)

for b in boxes:
    m, mn, mx = b['mat'], b['min'], b['max']
    face = b.get('face') or ([0, 0, 1] if along(mn, mx) == 0 else [1, 0, 0])
    w = mx[1] - mn[1]
    if m == 'locker':
        n = max(1, round(((mx[0] - mn[0]) if face[2] else (mx[2] - mn[2])) / 0.55))
        for i in range(1, n): fbox(b, face, 0.006, i / n - 0.004, i / n + 0.004, mn[1] + 0.12, mx[1] - 0.04, 'dark')
        for i in range(n):
            u = (i + 0.5) / n
            for k in range(4): fbox(b, face, 0.004, u - 0.06, u + 0.06, mx[1] - 0.25 - k * 0.035, mx[1] - 0.235 - k * 0.035, 'dark')
            fbox(b, face, 0.025, u + 0.12 / n, u + 0.16 / n, mn[1] + 1.0, mn[1] + 1.14, 'trim')
            for k in range(3): fbox(b, face, 0.004, u - 0.06, u + 0.06, mn[1] + 0.3 + k * 0.035, mn[1] + 0.315 + k * 0.035, 'dark')
        fbox(b, face, 0.01, 0, 1, mn[1], mn[1] + 0.1, 'trim', -0.01)
        box((mn[0] - 0.01, mx[1], mn[2] - 0.01), (mx[0] + 0.01, mx[1] + 0.03, mx[2] + 0.01), 'trim')
    elif m == 'desk':
        top = mx[1]
        box((mn[0] - 0.04, top, mn[2] - 0.04), (mx[0] + 0.04, top + 0.035, mx[2] + 0.04), 'labbench' if b.get('counter') else 'trim')
        L = (mx[0] - mn[0]) if face[2] else (mx[2] - mn[2])
        nmon = max(1, int(L / 1.4))
        for i in range(nmon):
            u = (i + 0.5) / nmon
            # monitor faces the user side (opposite the face direction = where the worker sits)
            back = [-face[0], 0, -face[2]]
            c = [(mn[0] + mx[0]) / 2, 0, (mn[2] + mx[2]) / 2]
            ua = 0 if face[2] else 2; ax = 2 if face[2] else 0
            cu = mn[ua] + (mx[ua] - mn[ua]) * u
            ca = c[ax] - (face[0] or face[2]) * ((mx[ax] - mn[ax]) / 2 - 0.18)
            pmn = [0, top + 0.035, 0]; pmx = [0, top + 0.06, 0]
            pmn[ua], pmx[ua] = cu - 0.12, cu + 0.12; pmn[ax], pmx[ax] = ca - 0.08, ca + 0.08; box(tuple(pmn), tuple(pmx), 'trim')
            pmn = [0, top + 0.06, 0]; pmx = [0, top + 0.22, 0]
            pmn[ua], pmx[ua] = cu - 0.025, cu + 0.025; pmn[ax], pmx[ax] = ca - 0.02, ca + 0.02; box(tuple(pmn), tuple(pmx), 'trim')
            pmn = [0, top + 0.17, 0]; pmx = [0, top + 0.5, 0]
            pmn[ua], pmx[ua] = cu - 0.28, cu + 0.28; pmn[ax], pmx[ax] = ca - 0.025, ca + 0.025; box(tuple(pmn), tuple(pmx), 'dark')
            s = -(face[0] or face[2])     # screen faces away from the back edge
            pmn = [0, top + 0.19, 0]; pmx = [0, top + 0.48, 0]
            pmn[ua], pmx[ua] = cu - 0.26, cu + 0.26
            f0 = ca + s * 0.026; pmn[ax], pmx[ax] = min(f0, f0 + s * 0.004), max(f0, f0 + s * 0.004)
            ebox(tuple(pmn), tuple(pmx), 'emit_screen')
            # keyboard
            ka = ca + s * 0.3
            pmn = [0, top + 0.035, 0]; pmx = [0, top + 0.055, 0]
            pmn[ua], pmx[ua] = cu - 0.22, cu + 0.22; pmn[ax], pmx[ax] = ka - 0.07, ka + 0.07; box(tuple(pmn), tuple(pmx), 'dark')
        if b.get('counter'): fbox(b, face, 0.02, 0.02, 0.98, mn[1] + 0.1, mx[1] - 0.15, 'barrier')
        fbox(b, face, 0.01, 0, 1, mn[1], mn[1] + 0.1, 'trim', -0.01)
    elif m == 'labbench':
        top = mx[1]
        box((mn[0] - 0.03, top, mn[2] - 0.03), (mx[0] + 0.03, top + 0.04, mx[2] + 0.03), 'dark')
        L = (mx[0] - mn[0]) if face[2] else (mx[2] - mn[2]); n = max(2, int(L / 0.6))
        for fs in (face, [-face[0], 0, -face[2]]):
            for i in range(1, n): fbox(b, fs, 0.006, i / n - 0.003, i / n + 0.003, mn[1] + 0.12, top - 0.06, 'trim')
            for i in range(n): fbox(b, fs, 0.02, (i + 0.4) / n, (i + 0.6) / n, top - 0.2, top - 0.17, 'trim')
            fbox(b, fs, 0.01, 0, 1, mn[1], mn[1] + 0.1, 'dark', -0.01)
        # equipment on top: an analyser with a screen and a rack of sample tubes
        c = [(mn[0] + mx[0]) / 2, top + 0.04, (mn[2] + mx[2]) / 2]
        box((c[0] - 0.25, c[1], c[2] - 0.2), (c[0] + 0.25, c[1] + 0.35, c[2] + 0.2), 'machine')
        ebox((c[0] - 0.15, c[1] + 0.12, c[2] - 0.205), (c[0] + 0.15, c[1] + 0.28, c[2] - 0.2), 'emit_green')
        ebox((c[0] - 0.15, c[1] + 0.12, c[2] + 0.2), (c[0] + 0.15, c[1] + 0.28, c[2] + 0.205), 'emit_green')
        for k in range(5):
            off = 0.7 + k * 0.08
            if along(mn, mx) == 0: cyl((c[0] + off, c[1], c[2]), (c[0] + off, c[1] + 0.18, c[2]), 0.022, 'labbench', 8)
            else: cyl((c[0], c[1], c[2] + off), (c[0], c[1] + 0.18, c[2] + off), 0.022, 'labbench', 8)
    elif m == 'cubicle':
        box((mn[0] - 0.02, mx[1], mn[2] - 0.02), (mx[0] + 0.02, mx[1] + 0.04, mx[2] + 0.02), 'trim')
        if along(mn, mx) == 0:
            for x in (mn[0], mx[0]): box((x - 0.03, 0, mn[2] - 0.03), (x + 0.03, mx[1] + 0.04, mx[2] + 0.03), 'trim')
        else:
            for z in (mn[2], mx[2]): box((mn[0] - 0.03, 0, z - 0.03), (mx[0] + 0.03, mx[1] + 0.04, z + 0.03), 'trim')
    elif m == 'pillar':
        box((mn[0] - 0.08, 0, mn[2] - 0.08), (mx[0] + 0.08, 0.35, mx[2] + 0.08), 'trim')
        box((mn[0] - 0.06, mx[1] - 0.4, mn[2] - 0.06), (mx[0] + 0.06, mx[1], mx[2] + 0.06), 'pillar')
        box((mn[0] - 0.02, 1.6, mn[2] - 0.02), (mx[0] + 0.02, 1.68, mx[2] + 0.02), 'trim')
    elif m == 'planter':
        box((mn[0] + 0.08, mx[1] - 0.05, mn[2] + 0.08), (mx[0] - 0.08, mx[1] - 0.02, mx[2] - 0.08), 'dark')
        c = [(mn[0] + mx[0]) / 2, mx[1], (mn[2] + mx[2]) / 2]
        for k in range(7):
            a = k / 7 * math.tau; r = 0.25 + 0.1 * (k % 2); h = 0.7 + 0.25 * ((k * 3) % 4) / 3
            cyl((c[0], c[1], c[2]), (c[0] + math.cos(a) * r, c[1] + h, c[2] + math.sin(a) * r), 0.06, 'plant', 6)
    elif m == 'rack':
        ax = along(mn, mx)
        for s in (-1, 1):
            fc = [s, 0, 0] if ax == 2 else [0, 0, s]
            n = max(1, int(((mx[2] - mn[2]) if ax == 2 else (mx[0] - mn[0])) / 0.62))
            for i in range(n + 1): fbox(b, fc, 0.03, i / n - 0.006, i / n + 0.006, 0, mx[1], 'trim')
            fbox(b, fc, 0.03, 0, 1, mx[1] - 0.1, mx[1], 'trim'); fbox(b, fc, 0.03, 0, 1, 0, 0.1, 'trim')
            for i in range(n):
                fbox(b, fc, 0.004, (i + 0.2) / n, (i + 0.3) / n, 2.05, 2.08, 'emit_green', 0.03, emit=True)
        box((mn[0], mx[1], mn[2]), (mx[0], mx[1] + 0.06, mx[2]), 'trim')
    elif m == 'shelf' and mx[1] < 3.5:
        ax = along(mn, mx)
        for y in (0.08, 0.75, 1.45, 2.15):
            if y > mx[1]: break
            box((mn[0] - 0.03, y, mn[2] - 0.03), (mx[0] + 0.03, y + 0.05, mx[2] + 0.03), 'trim')
        # boxes on the shelves
        L = (mx[2] - mn[2]) if ax == 2 else (mx[0] - mn[0]); n = int(L / 0.7)
        for i in range(n):
            for k, y in enumerate((0.13, 0.8, 1.5)):
                if (i * 7 + k * 3) % 5 == 0 or y + 0.45 > mx[1]: continue
                u = mn[2 if ax == 2 else 0] + (i + 0.5) * L / n; hw = 0.22 + 0.06 * ((i + k) % 3); hh = 0.3 + 0.1 * ((i * k) % 3)
                if ax == 2: box((mn[0] - 0.02, y, u - hw), (mx[0] + 0.02, y + hh, u + hw), 'crate')
                else: box((u - hw, y, mn[2] - 0.02), (u + hw, y + hh, mx[2] + 0.02), 'crate')
    elif m == 'crate' and (mx[0] - mn[0]) > 0.7:
        e = 0.05
        for x in (mn[0], mx[0]):
            for z in (mn[2], mx[2]): box((x - e, mn[1], z - e), (x + e, mx[1], z + e), 'trim', False)
        for y in (mn[1], mx[1]):
            box((mn[0] - e, y - e, mn[2] - e), (mx[0] + e, y + e, mn[2] + e), 'trim', False); box((mn[0] - e, y - e, mx[2] - e), (mx[0] + e, y + e, mx[2] + e), 'trim', False)
            box((mn[0] - e, y - e, mn[2] - e), (mn[0] + e, y + e, mx[2] + e), 'trim', False); box((mx[0] - e, y - e, mn[2] - e), (mx[0] + e, y + e, mx[2] + e), 'trim', False)
    elif m == 'machine':
        c = [(mn[0] + mx[0]) / 2, mx[1], (mn[2] + mx[2]) / 2]
        if b.get('prop') == 'core':
            for k in range(4):
                a = k / 4 * math.tau + math.pi / 4
                cyl((c[0] + math.cos(a) * 1.2, mx[1], c[2] + math.sin(a) * 1.2), (c[0] + math.cos(a) * 1.2, 8.5, c[2] + math.sin(a) * 1.2), 0.18, 'pipe', 14)
            cyl((c[0], mx[1], c[2]), (c[0], mx[1] + 0.6, c[2]), 1.1, 'machine', 24)
            ebox((c[0] - 1.62, 1.2, c[2] - 1.0), (c[0] - 1.6, 2.4, c[2] + 1.0), 'emit_screen'); ebox((c[0] + 1.6, 1.2, c[2] - 1.0), (c[0] + 1.62, 2.4, c[2] + 1.0), 'emit_screen')
            ebox((c[0] - 1.0, 1.2, c[2] - 1.62), (c[0] + 1.0, 2.4, c[2] - 1.6), 'emit_screen'); ebox((c[0] - 1.0, 1.2, c[2] + 1.6), (c[0] + 1.0, 2.4, c[2] + 1.62), 'emit_screen')
            box((mn[0] - 0.1, 0, mn[2] - 0.1), (mx[0] + 0.1, 0.25, mx[2] + 0.1), 'trim')
        elif b.get('prop') == 'tank':
            cyl((c[0], 0, c[2]), (c[0], mx[1] + 0.1, c[2]), (mx[0] - mn[0]) * 0.47, 'pipe', 20)
            cyl((c[0], mx[1] + 0.1, c[2]), (c[0], 4.0, c[2]), 0.08, 'pipe', 10)
            ebox((c[0] - 0.12, 1.2, mn[2] - 0.02), (c[0] + 0.12, 1.32, mn[2]), 'emit_amber')
        else:
            for fs in ([0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]):
                fbox(b, fs, 0.01, 0.1, 0.9, 0.3, mx[1] - 0.3, 'trim')
                fbox(b, fs, 0.012, 0.15, 0.35, mx[1] - 0.6, mx[1] - 0.45, 'emit_amber', emit=True)
    if m in ('wall', 'wall2') and not b.get('lintel') and mn[1] < 0.5 and min(mx[0] - mn[0], mx[2] - mn[2]) < 0.6:
        ax = 0 if (mx[0] - mn[0]) < (mx[2] - mn[2]) else 2   # thin axis
        if ax == 0:
            box((mn[0] - 0.02, 0, mn[2]), (mx[0] + 0.02, 0.14, mx[2]), 'trim')
        else:
            box((mn[0], 0, mn[2] - 0.02), (mx[0], 0.14, mx[2] + 0.02), 'trim')

for dd in d['deco']:
    t = dd['type']
    if t == 'pipe':
        a, b, r = dd['a'], dd['b'], dd['r']
        cyl(a, b, r, 'pipe')
        L = math.dist(a, b); n = max(1, int(L / 2.5))
        for i in range(n + 1):
            p = [a[k] + (b[k] - a[k]) * i / n for k in range(3)]
            box((p[0] - 0.03, p[1] - r - 0.02, p[2] - 0.03), (p[0] + 0.03, dd['ceil'], p[2] + 0.03), 'trim', False)
            cyl((p[0] - (0 if abs(b[0] - a[0]) < 0.1 else 0.03), p[1], p[2] - (0.03 if abs(b[0] - a[0]) < 0.1 else 0)), (p[0] + (0 if abs(b[0] - a[0]) < 0.1 else 0.03), p[1], p[2] + (0.03 if abs(b[0] - a[0]) < 0.1 else 0)), r + 0.015, 'trim', 12)
    elif t == 'tray':
        a, b = dd['a'], dd['b']; y = a[1]
        if abs(b[2] - a[2]) > abs(b[0] - a[0]):
            x = a[0]; z0, z1 = sorted((a[2], b[2]))
            box((x - 0.3, y - 0.02, z0), (x + 0.3, y + 0.02, z1), 'metal')
            box((x - 0.31, y, z0), (x - 0.28, y + 0.1, z1), 'metal'); box((x + 0.28, y, z0), (x + 0.31, y + 0.1, z1), 'metal')
            for k in range(3): cyl((x - 0.15 + k * 0.1, y + 0.05, z0), (x - 0.15 + k * 0.1, y + 0.05, z1), 0.03, 'dark', 6)
            z = z0 + 1
            while z < z1: box((x - 0.015, y + 0.02, z - 0.015), (x + 0.015, dd['ceil'], z + 0.015), 'trim', False); z += 2.5
        else:
            z = a[2]; x0, x1 = sorted((a[0], b[0]))
            box((x0, y - 0.02, z - 0.3), (x1, y + 0.02, z + 0.3), 'metal')
            x = x0 + 1
            while x < x1: box((x - 0.015, y + 0.02, z - 0.015), (x + 0.015, dd['ceil'], z + 0.015), 'trim', False); x += 2.5
    elif t == 'vent':
        p, s = dd['p'], dd['size']
        box((p[0] - s[0] / 2 - 0.04, p[1] - 0.04, p[2] - s[1] / 2 - 0.04), (p[0] + s[0] / 2 + 0.04, p[1], p[2] + s[1] / 2 + 0.04), 'trim', False)
        for k in range(8):
            z = p[2] - s[1] / 2 + (k + 0.5) * s[1] / 8
            box((p[0] - s[0] / 2, p[1] - 0.06, z - 0.012), (p[0] + s[0] / 2, p[1] - 0.04, z + 0.012), 'dark', False)
    elif t == 'floorline':
        a, b = dd['a'], dd['b']
        x0, x1 = sorted((a[0], b[0])); z0, z1 = sorted((a[2], b[2]))
        box((x0 - 0.06, 0.0, z0 - 0.06), (x1 + 0.06, 0.004, z1 + 0.06), 'paint')
    elif t == 'light':
        p, s = dd['p'], dd['size']
        if dd['kind'] in ('strip', 'panel') and not dd.get('hidden'):   # housing above the emitter
            box((p[0] - s[0] / 2 - 0.05, p[1] + s[1] / 2, p[2] - s[2] / 2 - 0.05), (p[0] + s[0] / 2 + 0.05, p[1] + s[1] / 2 + 0.08, p[2] + s[2] / 2 + 0.05), 'trim', False)
            if dd['kind'] == 'strip' and dd.get('ceil'):   # hanging wires
                for zz in (p[2] - s[2] / 2 + 0.3, p[2] + s[2] / 2 - 0.3): box((p[0] - 0.01, p[1] + 0.1, zz - 0.01), (p[0] + 0.01, dd['ceil'], zz + 0.01), 'trim', False)
    elif t == 'cyl':
        cyl(dd['a'], dd['b'], dd['r'], dd['mat'], dd.get('seg', 16), dd.get('caps', False), dd.get('r2'))
    elif t == 'box':
        box(tuple(dd['min']), tuple(dd['max']), dd['mat'], dd.get('skipBottom', True))
    elif t == 'ebox':
        ebox(tuple(dd['min']), tuple(dd['max']), dd['emit'])
    elif t == 'ecyl':
        a = Vector(b3(*dd['a'])); bb = Vector(b3(*dd['b'])); axis = (bb - a).normalized(); r = dd['r']; seg = 40
        ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
        u = axis.cross(ref).normalized(); v = axis.cross(u)
        ra = [ebm.verts.new(a + (u * math.cos(i / seg * math.tau) + v * math.sin(i / seg * math.tau)) * r) for i in range(seg)]
        rb = [ebm.verts.new(bb + (u * math.cos(i / seg * math.tau) + v * math.sin(i / seg * math.tau)) * r) for i in range(seg)]
        for i in range(seg):
            j = (i + 1) % seg; f = ebm.faces.new([ra[i], ra[j], rb[j], rb[i]]); f.material_index = eidx(dd['emit']); f.normal_update()
            mid = (ra[i].co + rb[j].co) / 2; ctr = a + axis * axis.dot(mid - a)
            if f.normal.dot(mid - ctr) < 0: f.normal_flip()
    elif t == 'sign':
        p, f = dd['p'], dd['face']
        ebox((p[0] - 0.6, p[1] - 0.12, p[2] - (0.01 if f > 0 else 0.0)), (p[0] + 0.6, p[1] + 0.12, p[2] + (0.0 if f > 0 else 0.01)), 'emit_blue' if dd['color'][2] > dd['color'][0] else 'emit_red')
# railings: posts, top rail, mid rail, kick plate (the collider stays a solid box in-game)
for r in boxes:
    if r['mat'] != 'rail': continue
    mn, mx = r['min'], r['max']; y0, y1 = mn[1], mx[1]
    alongX = (mx[0] - mn[0]) > (mx[2] - mn[2])
    L = (mx[0] - mn[0]) if alongX else (mx[2] - mn[2])
    c = ((mn[2] + mx[2]) / 2) if alongX else ((mn[0] + mx[0]) / 2)
    def seg(a0, a1, ya, yb, t):
        if alongX: box((a0, ya, c - t), (a1, yb, c + t), 'rail', False)
        else: box((c - t, ya, a0), (c + t, yb, a1), 'rail', False)
    a0 = mn[0] if alongX else mn[2]; a1 = mx[0] if alongX else mx[2]
    seg(a0, a1, y1 - 0.06, y1, 0.035)
    seg(a0, a1, y0 + 0.5, y0 + 0.54, 0.02)
    if not r.get('stairRail'): seg(a0, a1, y0, y0 + 0.1, 0.01)
    n = max(1, int(L / 1.4))
    for i in range(n + 1):
        t = a0 + (a1 - a0) * i / n
        seg(t - 0.025, t + 0.025, y0, y1, 0.025)
# metal door frames around every opening
for l in boxes:
    if not l.get('lintel'): continue
    mn, mx = l['min'], l['max']; h = mn[1]
    thinX = (mx[0] - mn[0]) < (mx[2] - mn[2])
    if thinX:
        for zz in (mn[2], mx[2]): box((mn[0] - 0.05, 0, zz - 0.08), (mx[0] + 0.05, h, zz + 0.08), 'trim')
        box((mn[0] - 0.05, h - 0.08, mn[2] - 0.08), (mx[0] + 0.05, h + 0.08, mx[2] + 0.08), 'trim')
        box((mn[0] - 0.01, 0, mn[2]), (mx[0] + 0.01, 0.012, mx[2]), 'hazard')
    else:
        for xx in (mn[0], mx[0]): box((xx - 0.08, 0, mn[2] - 0.05), (xx + 0.08, h, mx[2] + 0.05), 'trim')
        box((mn[0] - 0.08, h - 0.08, mn[2] - 0.05), (mx[0] + 0.08, h + 0.08, mx[2] + 0.05), 'trim')
        box((mn[0], 0, mn[2] - 0.01), (mx[0], 0.012, mx[2] + 0.01), 'hazard')
# catwalk underside + stair nosings
for b in boxes:
    if b.get('catwalk'):
        mn, mx = b['min'], b['max']
        box((mn[0], mn[1] - 0.02, mn[2]), (mx[0], mn[1], mx[2]), 'metal', False)
        for z in range(int(mn[2]) + 1, int(mx[2]), 2): box((mn[0], mn[1] - 0.25, z - 0.05), (mx[0], mn[1] - 0.02, z + 0.05), 'trim', False)
    if b.get('stair'):
        mn, mx = b['min'], b['max']
        box((mn[0], mx[1] - 0.004, mn[2]), (mx[0], mx[1] + 0.004, mn[2] + 0.06), 'hazard', False)
        box((mn[0], mx[1] - 0.004, mx[2] - 0.06), (mx[0], mx[1] + 0.004, mx[2]), 'hazard', False)

bm.normal_update()
me = bpy.data.meshes.new('Static'); bm.to_mesh(me); bm.free()
static = bpy.data.objects.new('Static', me); sc.collection.objects.link(static)
for name, idx in sorted(mat_index.items(), key=lambda kv: kv[1]): me.materials.append(mat(name))
print('static faces', len(me.polygons), 'materials', list(mat_index))

# ---------------------------------------------------------------- emitters (exported, not baked) + area lights
light_count = 0
for dd in d['deco']:
    if dd['type'] != 'light': continue
    p, s, col = dd['p'], dd['size'], dd['color']
    kind = dd['kind']
    n = dd.get('emit') or ('emit_white' if kind == 'strip' else ('emit_warm' if col[2] < 0.75 else 'emit_cool') if kind == 'panel' else ('emit_blue' if col[2] > col[0] else 'emit_red'))
    if not dd.get('hidden'): ebox((p[0] - s[0] / 2, p[1] - s[1] / 2, p[2] - s[2] / 2), (p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2), n)
    L = bpy.data.lights.new(f'L{light_count}', 'AREA'); L.color = col
    if kind == 'neon':
        L.shape = 'RECTANGLE'; L.size = max(s[0], s[2]); L.size_y = 0.3; L.energy = 60 * dd['power'] * max(s[0], s[2]) / 10
    else:
        L.shape = 'RECTANGLE'; L.size = s[0]; L.size_y = s[2]
        L.energy = (1600 if kind == 'strip' else 380) * dd['power']
    o = bpy.data.objects.new(f'L{light_count}', L); sc.collection.objects.link(o)
    if kind == 'neon':
        o.location = b3(p[0], p[1] - 0.15, p[2])
        # face away from the wall, slightly down
        if s[0] > s[2]: o.rotation_euler = (math.radians(120), 0, 0) if p[2] < 0 else (math.radians(-120), 0, 0)
        else: o.rotation_euler = (0, math.radians(120 if p[0] < 0 else -120), 0)
    else:
        o.location = b3(p[0], p[1] - s[1] / 2 - 0.01, p[2])   # area lights point down (-Z) by default
    light_count += 1
emesh = bpy.data.meshes.new('Emit'); ebm.to_mesh(emesh); ebm.free()
emit = bpy.data.objects.new('Emit', emesh); sc.collection.objects.link(emit)
for n, i in sorted(emi.items(), key=lambda kv: kv[1]): emesh.materials.append(mat(n))
emit.visible_diffuse = emit.visible_glossy = emit.visible_shadow = emit.visible_transmission = False
print('lights', light_count)

# ---------------------------------------------------------------- lightmap UVs
bpy.ops.object.select_all(action='DESELECT')
static.select_set(True); bpy.context.view_layer.objects.active = static
lm = me.uv_layers.new(name='LM'); me.uv_layers.active = lm
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
t0 = time.time()
bpy.ops.uv.smart_project(angle_limit=math.radians(30), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=float(os.environ.get('FAC_MARGIN', '0.0016')), shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers.active = me.uv_layers['UVMap']; me.uv_layers['UVMap'].active_render = True
print('lightmap pack', round(time.time() - t0, 1), 's')
cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 16; cam.location = (0, 18, 1.8); cam.rotation_euler = (math.radians(92), 0, math.radians(180))
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
bpy.ops.wm.save_mainfile()
print('built')
