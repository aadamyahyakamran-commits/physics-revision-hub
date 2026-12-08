# Builds the FACILITY map in Blender from facility_layout.json (exported from facility.js),
# lights it, bakes a lightmap and exports facility.glb + the lightmap.
# Run inside Blender: exec(open(r"...\facility_build.py").read())
import bpy, bmesh, json, math, os, time
import numpy as np
from mathutils import Vector

P = r"C:\Users\aadam\Desktop\physics-revision-hub\_to_delete\facility"
ART = r"C:\Users\aadam\Desktop\physics-revision-hub\art"
LM_SIZE = int(os.environ.get('FAC_LM', '2048'))
SAMPLES = int(os.environ.get('FAC_SPP', '512'))
STAGE = os.environ.get('FAC_STAGE', 'all')
d = json.load(open(os.path.join(P, "facility_layout.json")))

def b3(x, y, z):  # three.js (y up) -> blender (z up)
    return (x, -z, y)

# ---------------------------------------------------------------- scene
if not bpy.data.filepath.endswith('facility.blend'):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ART, 'facility.blend'))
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
}
TILE = {'floor': 5, 'floor2': 4, 'wall': 4.5, 'wall2': 4, 'ceil': 2.5, 'ceil2': 4, 'grate': 1.5, 'rail': 1, 'metal': 1.5, 'crate': 1.6, 'container': 2.5, 'barrier': 2, 'shelf': 1.5, 'rack': 2, 'machine': 2, 'pipe': 1, 'trim': 1, 'hazard': 0.6, 'paint': 1}
mats = {}
def mat(name):
    if name in mats: return mats[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if name.startswith('emit_'):
        col = {'emit_white': (1, 0.97, 0.92), 'emit_cool': (0.85, 0.95, 1), 'emit_blue': (0.2, 0.55, 1), 'emit_red': (1, 0.25, 0.3)}.get(name, (1, 1, 1))
        bsdf.inputs['Base Color'].default_value = (*col, 1)
        bsdf.inputs['Emission Color'].default_value = (*col, 1); bsdf.inputs['Emission Strength'].default_value = 8
    else:
        bsdf.inputs['Base Color'].default_value = (*ALB.get(name, (0.3, 0.3, 0.3)), 1)
        bsdf.inputs['Roughness'].default_value = 0.6
    mats[name] = m
    return m

# ---------------------------------------------------------------- visibility
boxes = d['boxes']
AIR = [((-14, 0, -30), (14, 13, 30)), ((-29, 0, -45), (-15, 5, 45)), ((15, 0, -45), (29, 5, 45)), ((-14, 0, -45), (14, 5.5, -31)), ((-14, 0, 31), (14, 5.5, 45))]
for b in boxes:
    if b.get('lintel'): AIR.append(((b['min'][0], 0, b['min'][2]), (b['max'][0], b['min'][1], b['max'][2])))
def inside(p, mn, mx, e=1e-4):
    return all(mn[i] + e < p[i] < mx[i] - e for i in range(3))
def in_air(p): return any(inside(p, a, b, -1e-4) for a, b in AIR)
def in_solid(p, skip):
    for b in boxes:
        if b is skip: continue
        if inside(p, b['min'], b['max'], 1e-4): return True
    return False

# split boxes at the room heights so partially hidden faces can be culled
CUTS = [5.0, 5.5, 6.0]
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
FACES = [  # axis, sign, corner order (three coords)
    (0, -1), (0, 1), (1, -1), (1, 1), (2, -1), (2, 1)]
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
def add_box(mn, mx, mname, cull=True, src=None):
    added = 0
    for axis, sign in FACES:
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
    if p['mat'] == 'rail': continue
    nf += add_box(p['min'], p['max'], p['mat'], True, None)
print('box faces', nf)

# ---- detail (not colliders): pipes, trays, trusses, light housings, trims
def cyl(a, b, r, mname, seg=12):
    a = Vector(b3(*a)); b = Vector(b3(*b)); axis = (b - a); L = axis.length; axis.normalize()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    u = axis.cross(ref).normalized(); v = axis.cross(u)
    ringA, ringB = [], []
    for i in range(seg):
        t = i / seg * math.tau; off = (u * math.cos(t) + v * math.sin(t)) * r
        ringA.append(bm.verts.new(a + off)); ringB.append(bm.verts.new(b + off))
    for i in range(seg):
        j = (i + 1) % seg
        f = bm.faces.new([ringA[i], ringA[j], ringB[j], ringB[i]]); f.material_index = mi(mname)
        f.normal_update()
        mid = (ringA[i].co + ringB[j].co) / 2; ctr = a + axis * axis.dot(mid - a)
        if f.normal.dot(mid - ctr) < 0: f.normal_flip()
        for k, loop in enumerate(f.loops):
            loop[uv0].uv = ((i + (1 if loop.vert in (ringA[j], ringB[j]) else 0)) / seg * 2 * math.pi * r, (0 if loop.vert in ringA else L))
def box(mn, mx, mname): add_box(mn, mx, mname, False)

for dd in d['deco']:
    t = dd['type']
    if t == 'pipe':
        a, b, r = dd['a'], dd['b'], dd['r']
        if dd.get('skipDoors'):
            zs = [-30, -12.2, -7.8, 7.8, 12.2, 30]
            for k in range(0, len(zs), 2): cyl((a[0], a[1], zs[k]), (b[0], b[1], zs[k + 1]), r, 'pipe')
        else: cyl(a, b, r, 'pipe')
        # brackets
        for z in range(-28, 29, 4):
            s = 1 if a[0] > 0 else -1
            box((min(a[0], s * 14) - 0.03 if s > 0 else -14, a[1] - 0.04, z - 0.05), (14 if s > 0 else max(a[0], -14) + 0.03, a[1] + 0.04, z + 0.05), 'trim')
    elif t == 'tray':
        x, y = dd['a'][0], dd['a'][1]
        box((x - 0.35, y - 0.02, -30), (x + 0.35, y + 0.02, 30), 'metal')
        box((x - 0.36, y, -30), (x - 0.33, y + 0.12, 30), 'metal'); box((x + 0.33, y, -30), (x + 0.36, y + 0.12, 30), 'metal')
        for z in range(-28, 29, 3): box((x - 0.02, y + 0.02, z - 0.02), (x + 0.02, 13, z + 0.02), 'trim')
    elif t == 'truss':
        z, y = dd['z'], dd['y']
        box((dd['x0'], y, z - 0.12), (dd['x1'], y + 0.06, z + 0.12), 'trim')
        box((dd['x0'], y + 0.54, z - 0.12), (dd['x1'], y + 0.6, z + 0.12), 'trim')
        box((dd['x0'], y + 0.06, z - 0.025), (dd['x1'], y + 0.54, z + 0.025), 'trim')
    elif t == 'floorline':
        a, b = dd['a'], dd['b']
        box((a[0] - 0.06, 0.0, a[2]), (a[0] + 0.06, 0.004, b[2]), 'paint')
    elif t == 'light':
        p, s = dd['p'], dd['size']
        if dd['kind'] in ('strip', 'panel'):   # housing above the emitter
            box((p[0] - s[0] / 2 - 0.05, p[1] + s[1] / 2, p[2] - s[2] / 2 - 0.05), (p[0] + s[0] / 2 + 0.05, p[1] + s[1] / 2 + 0.12, p[2] + s[2] / 2 + 0.05), 'trim')
            if dd['kind'] == 'strip':   # hanging wires
                for zz in (p[2] - s[2] / 2 + 0.3, p[2] + s[2] / 2 - 0.3): box((p[0] - 0.01, p[1] + 0.2, zz - 0.01), (p[0] + 0.01, 13, zz + 0.01), 'trim')
# railings: posts, top rail, mid rail, kick plate (the collider stays a solid box in-game)
for r in boxes:
    if r['mat'] != 'rail': continue
    mn, mx = r['min'], r['max']; y0, y1 = mn[1], mx[1]
    alongX = (mx[0] - mn[0]) > (mx[2] - mn[2])
    L = (mx[0] - mn[0]) if alongX else (mx[2] - mn[2])
    c = ((mn[2] + mx[2]) / 2) if alongX else ((mn[0] + mx[0]) / 2)
    def seg(a0, a1, ya, yb, t):
        if alongX: box((a0, ya, c - t), (a1, yb, c + t), 'rail')
        else: box((c - t, ya, a0), (c + t, yb, a1), 'rail')
    a0 = mn[0] if alongX else mn[2]; a1 = mx[0] if alongX else mx[2]
    seg(a0, a1, y1 - 0.06, y1, 0.035)              # top rail
    seg(a0, a1, y0 + 0.5, y0 + 0.54, 0.02)          # mid rail
    if not r.get('stairRail'): seg(a0, a1, y0, y0 + 0.1, 0.01)   # kick plate
    n = max(1, int(L / 1.4))
    for i in range(n + 1):
        t = a0 + (a1 - a0) * i / n
        seg(t - 0.025, t + 0.025, y0, y1, 0.025)
# metal door frames around every opening
for l in boxes:
    if not l.get('lintel'): continue
    mn, mx = l['min'], l['max']; h = mn[1]
    thinX = (mx[0] - mn[0]) < (mx[2] - mn[2])
    if thinX:   # wall runs along z, opening spans z
        for zz in (mn[2], mx[2]): box((mn[0] - 0.05, 0, zz - 0.08), (mx[0] + 0.05, h, zz + 0.08), 'trim')
        box((mn[0] - 0.05, h - 0.08, mn[2] - 0.08), (mx[0] + 0.05, h + 0.08, mx[2] + 0.08), 'trim')
    else:
        for xx in (mn[0], mx[0]): box((xx - 0.08, 0, mn[2] - 0.05), (xx + 0.08, h, mx[2] + 0.05), 'trim')
        box((mn[0] - 0.08, h - 0.08, mn[2] - 0.05), (mx[0] + 0.08, h + 0.08, mx[2] + 0.05), 'trim')
# a band at catwalk height along the hall walls
for s_ in (-1, 1):
    x = s_ * 14
    box((x - 0.12, 4.95, -30) if s_ > 0 else (x, 4.95, -30), (x, 5.15, 30) if s_ > 0 else (x + 0.12, 5.15, 30), 'trim')

# wall base trims + column-like ribs on the hall walls
for s in (-1, 1):
    x = s * 14
    for z in range(-30, 31, 6):
        if any(a < z < b for a, b in ((-12.5, -7.5), (7.5, 12.5))): continue
        box((x - (0.25 if s > 0 else 0), 0, z - 0.3) if s > 0 else (x, 0, z - 0.3), (x if s > 0 else x + 0.25, 13, z + 0.3), 'wall')
    for z0, z1 in ((-30, -12), (-8, 8), (12, 30)):
        box((x - 0.06, 0, z0) if s > 0 else (x, 0, z0), (x, 0.3, z1) if s > 0 else (x + 0.06, 0.3, z1), 'trim')
# hazard stripes on the first stair and the catwalk edges
for b in boxes:
    if b.get('catwalk'):
        mn, mx = b['min'], b['max']
        box((mn[0], mn[1] - 0.02, mn[2]), (mx[0], mn[1], mx[2]), 'metal')

bm.normal_update()
me = bpy.data.meshes.new('Static'); bm.to_mesh(me); bm.free()
static = bpy.data.objects.new('Static', me); sc.collection.objects.link(static)
for name, idx in sorted(mat_index.items(), key=lambda kv: kv[1]): me.materials.append(mat(name))
print('static faces', len(me.polygons), 'materials', list(mat_index))

# ---------------------------------------------------------------- emitters (exported, not baked) + area lights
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
light_count = 0
for dd in d['deco']:
    if dd['type'] != 'light': continue
    p, s, col = dd['p'], dd['size'], dd['color']
    kind = dd['kind']
    n = 'emit_white' if kind == 'strip' else 'emit_cool' if kind == 'panel' else ('emit_blue' if col[2] > col[0] else 'emit_red')
    ebox((p[0] - s[0] / 2, p[1] - s[1] / 2, p[2] - s[2] / 2), (p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2), n)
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
        o.rotation_euler = (math.radians(120), 0, 0) if abs(p[2]) > 40 and p[2] < 0 else (math.radians(-120), 0, 0) if abs(p[2]) > 40 else (0, math.radians(120 if p[0] < 0 else -120), 0)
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
cam.data.lens = 18; cam.location = (4, 27, 1.8); cam.rotation_euler = (math.radians(92), 0, math.radians(180))
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
bpy.ops.wm.save_mainfile()
print('built')
