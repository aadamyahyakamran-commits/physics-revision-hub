# Builds the Velocity car (public/models/car.glb): blender -b -P tools/car_build.py -- <out.glb> [preview.png]
# The body is lofted from cross-sections, smoothed, then the arches, vents and lights are cut in.
import bpy, bmesh, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
def mat(name, col, metal=0, rough=0.5, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    return m
M = {n: mat(n, *a) for n, a in {
    'CarPaint': ((0.9, 0.35, 0.02), 0.4, 0.28), 'CarGlass': ((0.012, 0.015, 0.02), 0.6, 0.06), 'CarDark': ((0.018, 0.018, 0.021), 0.1, 0.55), 'CarAccent': ((0.10, 0.10, 0.115), 0.7, 0.32),
    'CarHead': ((1, 0.97, 0.88), 0, 0.2, 6), 'CarTail': ((1, 0.045, 0.06), 0, 0.3, 6), 'Tyre': ((0.016, 0.016, 0.018), 0, 0.88), 'Rim': ((0.52, 0.53, 0.56), 0.9, 0.28), 'Caliper': ((0.8, 0.06, 0.03), 0.2, 0.4)}.items()}
B = lambda x, y, z: Vector((x, -z, y))          # game space (y up, +z forward) -> blender
def obj(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([B(*v) for v in verts], [], faces); me.materials.append(M[m]); o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    return o
def apply(o):
    bpy.context.view_layer.objects.active = o; [x.select_set(False) for x in bpy.data.objects]; o.select_set(True)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
def boolean(o, cutter, op='DIFFERENCE'):
    md = o.modifiers.new('b', 'BOOLEAN'); md.object = cutter; md.operation = op; md.solver = 'EXACT'; apply(o); bpy.data.objects.remove(cutter)
def loft(name, sections, m, sub=2):
    n = len(sections[0]); v = [p for s in sections for p in s]; f = []
    for i in range(len(sections) - 1):
        for k in range(n - 1): f.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k))
        f.append((i * n + n - 1, i * n, (i + 1) * n, (i + 1) * n + n - 1))
    f.append(tuple(range(n))); f.append(tuple(range((len(sections) - 1) * n, len(sections) * n)))
    o = obj(name, v, f, m); md = o.modifiers.new('s', 'SUBSURF'); md.levels = sub; md.render_levels = sub; apply(o); return o
def full(half): return half + [(-x, y, z) for x, y, z in reversed(half)]
#      z      w     wl    hs    fx    ht    yb      (w widest, wl sill, hs shoulder/fender top, fx fender crest x, ht centre top, yb floor)
ST = [(-2.26, 0.80, 0.70, 0.79, 0.60, 0.80, 0.50), (-2.20, 0.93, 0.80, 0.84, 0.70, 0.85, 0.40), (-1.95, 0.99, 0.88, 0.90, 0.78, 0.885, 0.26), (-1.65, 1.02, 0.94, 0.945, 0.80, 0.89, 0.17), (-1.38, 1.03, 0.95, 0.955, 0.81, 0.89, 0.15),
      (-1.05, 1.01, 0.93, 0.915, 0.80, 0.90, 0.14), (-0.70, 0.95, 0.91, 0.84, 0.78, 0.90, 0.13), (-0.25, 0.915, 0.90, 0.765, 0.78, 0.86, 0.13), (0.25, 0.915, 0.90, 0.735, 0.78, 0.80, 0.13), (0.70, 0.945, 0.91, 0.755, 0.77, 0.745, 0.13),
      (1.02, 0.995, 0.92, 0.885, 0.79, 0.70, 0.14), (1.38, 1.02, 0.93, 0.945, 0.80, 0.665, 0.15), (1.70, 1.00, 0.92, 0.865, 0.79, 0.61, 0.15), (1.96, 0.95, 0.89, 0.70, 0.74, 0.53, 0.16), (2.16, 0.85, 0.82, 0.53, 0.64, 0.455, 0.17), (2.29, 0.66, 0.66, 0.41, 0.50, 0.38, 0.20)]
sec = []
for z, w, wl, hs, fx, ht, yb in ST:
    mid = yb + (hs - yb) * 0.50
    sec.append(full([(0.0001, yb, z), (wl * 0.6, yb, z), (wl, yb + 0.01, z), (wl + 0.012, yb + 0.07, z), (w, mid, z), (w - 0.008, mid + (hs - mid) * 0.55, z), (fx + 0.09, hs - 0.012, z), (fx, hs, z), (fx - 0.14, hs - 0.035 if hs > ht else (hs + ht) / 2, z), (fx * 0.42, ht, z), (0.0001, ht + 0.006, z)]))
body = loft('body', sec, 'CarPaint', 2)
# cabin: low bubble, glass all round with a painted roof
CA = [(-1.62, 0.44, 0.30, 0.86, 0.905), (-1.30, 0.62, 0.38, 0.86, 0.985), (-0.90, 0.72, 0.46, 0.84, 1.085), (-0.45, 0.755, 0.50, 0.80, 1.150), (-0.05, 0.755, 0.50, 0.77, 1.150), (0.30, 0.735, 0.49, 0.74, 1.075), (0.65, 0.70, 0.49, 0.70, 0.930), (0.98, 0.62, 0.47, 0.66, 0.765), (1.14, 0.50, 0.40, 0.62, 0.68)]
cab = loft('cabin', [full([(0.0001, yb - 0.05, z), (wb, yb - 0.05, z), (wb, yb + 0.02, z), (wt + (wb - wt) * 0.42, yb + (yt - yb) * 0.62, z), (wt, yt - 0.015, z), (wt * 0.5, yt + 0.004, z), (0.0001, yt + 0.008, z)]) for z, wb, wt, yb, yt in CA], 'CarGlass', 2)
cab.data.materials.append(M['CarPaint']); cab.data.materials.append(M['CarDark'])
for p in cab.data.polygons:
    c = p.center; z, x, y = -c.y, abs(c.x), c.z; nz = p.normal.z
    if nz > 0.86 and -0.62 < z < 0.16 and x < 0.50: p.material_index = 1           # roof
    if z < -1.02 and x < 0.42 and int((z + 3) / 0.085) % 2: p.material_index = 2     # louvres over the engine
    if 0.44 < x and abs(z + 0.52 - (y - 0.8) * 0.5) < 0.055: p.material_index = 1    # B-pillar
# wheel arches
def cyl(r, x0, x1, y, z, seg=40, m='CarDark', r2=None):
    v, f = [], []; r2 = r2 or r
    for k in range(seg):
        a = k / seg * math.tau; v += [(x0, y + math.sin(a) * r, z + math.cos(a) * r), (x1, y + math.sin(a) * r2, z + math.cos(a) * r2)]
    for k in range(seg): j = (k + 1) % seg; f.append((k * 2, j * 2, j * 2 + 1, k * 2 + 1))
    f.append(tuple(range(0, seg * 2, 2))); f.append(tuple(range(1, seg * 2, 2))); return obj('c', v, f, m)
WH = [('FL', 0.86, 1.38), ('FR', -0.86, 1.38), ('RL', 0.86, -1.42), ('RR', -0.86, -1.42)]
for n, x, z in WH:
    s = 1 if x > 0 else -1; boolean(body, cyl(0.462, s * 0.60, s * 1.3, 0.385, z))
def box(x0, x1, y0, y1, z0, z1, m, sk=None, bev=0.0):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    if sk: v = [sk(*p) for p in v]
    o = obj('b', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, False)
    if bev: md = o.modifiers.new('v', 'BEVEL'); md.width = bev; md.segments = 2; apply(o)
    return o
both = lambda f: [f(1), f(-1)]
# side intakes behind the doors, bonnet vents, front mouth, rear recess: cut, then lined dark
both(lambda s: boolean(body, box(s * 0.80, s * 1.10, 0.34, 0.66, -0.92, -0.50, 'CarDark', lambda x, y, z: (x, y, z + (y - 0.5) * 0.9))))
both(lambda s: boolean(body, box(s * 0.18, s * 0.50, 0.40, 0.95, 1.10, 1.32, 'CarDark', lambda x, y, z: (x, y, z - abs(x) * 0.35))))
boolean(body, box(-0.52, 0.52, 0.21, 0.335, 2.02, 2.6, 'CarDark')); both(lambda s: boolean(body, box(s * 0.58, s * 0.86, 0.22, 0.40, 1.92, 2.6, 'CarDark', lambda x, y, z: (x, y + (0.03 if y > 0.3 else 0), z))))
both(lambda s: boolean(body, box(s * 0.47, s * 0.90, 0.455, 0.560, 2.00, 2.6, 'CarDark', lambda x, y, z: (x, y + (abs(x) - 0.47) * 0.26, z - (abs(x) - 0.47) * 0.45))))
boolean(body, box(-0.80, 0.80, 0.58, 0.765, -2.6, -2.16, 'CarDark')); boolean(body, box(-0.60, 0.60, 0.30, 0.50, -2.6, -2.02, 'CarDark'))
bm = bmesh.new(); bm.from_mesh(body.data); body.data.materials.append(M['CarDark']) if 'CarDark' not in [m.name for m in body.data.materials] else None; bm.free()
di = [m.name for m in body.data.materials].index('CarDark')
for p in body.data.polygons:                                                             # floor + sills go dark
    if p.center.z < 0.185: p.material_index = di
P = [body, cab]
# wheel wells
for n, x, z in WH: s = 1 if x > 0 else -1; P.append(cyl(0.47, s * 0.585, s * 0.60, 0.385, z, 28))
# light signatures: thin bars set into the recesses
P.append(box(-0.775, 0.775, 0.668, 0.692, -2.235, -2.19, 'CarTail')); both(lambda s: P.append(box(s * 0.70, s * 0.775, 0.600, 0.692, -2.235, -2.19, 'CarTail')))
both(lambda s: P.append(box(s * 0.545, s * 0.565, 0.33, 0.47, -2.11, -2.06, 'CarTail')))
def hl(s, x0, x1, y, h, z, m): return box(s * x0, s * x1, y, y + h, z - 0.05, z, m, lambda x, yy, zz: (x, yy + (abs(x) - 0.47) * 0.26, zz - (abs(x) - 0.47) * 0.50))
both(lambda s: P.append(hl(s, 0.50, 0.86, 0.520, 0.018, 2.165, 'CarHead'))); both(lambda s: P.append(hl(s, 0.52, 0.62, 0.470, 0.032, 2.155, 'CarHead'))); both(lambda s: P.append(hl(s, 0.66, 0.76, 0.470, 0.032, 2.155, 'CarHead')))
# splitter, canards, skirts, diffuser with fins, exhausts
P.append(box(-0.90, 0.90, 0.125, 0.155, 1.75, 2.36, 'CarAccent', lambda x, y, z: (x * (0.86 if z > 2 else 1.05), y, z), 0.008)); both(lambda s: P.append(box(s * 0.90, s * 1.02, 0.30, 0.32, 1.86, 2.10, 'CarAccent', lambda x, y, z: (x - (0.09 * s if z > 2 else 0), y + (0.0 if z > 2 else 0.07), z))))
both(lambda s: P.append(box(s * 0.86, s * 1.00, 0.115, 0.165, -0.90, 0.90, 'CarAccent', None, 0.012)))
P.append(box(-0.78, 0.78, 0.17, 0.20, -2.34, -1.80, 'CarAccent', lambda x, y, z: (x, y + (0.12 if z < -2 else -0.02), z))); [P.append(box(x - 0.009, x + 0.009, 0.16, 0.36, -2.36, -1.95, 'CarAccent')) for x in (-0.55, -0.33, -0.11, 0.11, 0.33, 0.55)]
def pipe(x):
    P.append(cyl(0.070, 0, 0.0, 0, 0, 3)) if False else None
    v, f, seg = [], [], 18
    for r, z in ((0.074, -2.08), (0.074, -2.29), (0.056, -2.29), (0.052, -2.12)):
        for k in range(seg): a = k / seg * math.tau; v.append((x + math.cos(a) * r, 0.435 + math.sin(a) * r, z))
    for q in range(3):
        for k in range(seg): j = (k + 1) % seg; f.append((q * seg + k, q * seg + j, (q + 1) * seg + j, (q + 1) * seg + k))
    f.append(tuple(3 * seg + k for k in range(seg))); return obj('p', v, f, 'CarAccent')
P += [pipe(0.30), pipe(-0.30), pipe(0.14), pipe(-0.14)]
# rear wing: curved blade on swan necks with end plates
sg = []
for i in range(11):
    x = -0.96 + i * 0.192; arch = 1.235 - 0.05 * (abs(x) / 0.96) ** 2
    sg.append([(x, arch, -1.94), (x, arch + 0.026, -2.03), (x, arch + 0.050, -2.18), (x, arch + 0.090, -2.32), (x, arch + 0.078, -2.33), (x, arch + 0.024, -2.18), (x, arch - 0.006, -2.05)])
v = [p for s in sg for p in s]; f = [(i * 7 + k, i * 7 + (k + 1) % 7, (i + 1) * 7 + (k + 1) % 7, (i + 1) * 7 + k) for i in range(10) for k in range(7)] + [tuple(range(7)), tuple(range(70, 77))]; P.append(obj('wing', v, f, 'CarAccent'))
both(lambda s: P.append(box(s * 0.955, s * 0.985, 1.15, 1.315, -2.36, -1.95, 'CarPaint', lambda x, y, z: (x, y + (0.03 if z < -2.1 and y > 1.2 else 0), z), 0.006)))
both(lambda s: P.append(box(s * 0.40, s * 0.43, 0.86, 1.27, -2.16, -1.92, 'CarDark', lambda x, y, z: (x, y, z + (0.10 if y < 1 else 0)))))
# mirrors, door seam + handle line, shark fin
both(lambda s: P.append(box(s * 0.86, s * 1.00, 0.885, 0.955, 0.38, 0.50, 'CarPaint', lambda x, y, z: (x, y, z - abs(abs(x) - 0.9) * 0.4), 0.02))); both(lambda s: P.append(box(s * 0.70, s * 0.90, 0.875, 0.892, 0.42, 0.46, 'CarDark')))
P.append(box(-0.006, 0.006, 0.88, 1.13, -1.72, -0.80, 'CarDark', lambda x, y, z: (x, (0.985 if z < -1 else 1.13) if y > 1 else (0.88 if z < -1 else 1.05), z)))
def join(objs, name):
    for x in bpy.data.objects: x.select_set(False)
    for x in objs: x.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; return o
car = join([p for p in P if p], 'CAR_body')
md = car.modifiers.new('d', 'DECIMATE'); md.ratio = 0.5; md.use_collapse_triangulate = True; apply(car)
bpy.context.view_layer.objects.active = car; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34)); 
# wheels: rounded tyre, ten thin spokes, dish, disc and caliper
def wheel(n, x, z):
    s = 1 if x > 0 else -1; W = 0.155; objs = []; seg = 40
    prof = [(0.285, -W), (0.35, -W - 0.004), (0.378, -W + 0.02), (0.392, -W + 0.055), (0.392, W - 0.055), (0.378, W - 0.02), (0.35, W + 0.004), (0.285, W), (0.272, W - 0.02), (0.262, W - 0.10), (0.262, -W)]
    v, f = [], []; m = len(prof)
    for k in range(seg):
        a = k / seg * math.tau
        for r, u in prof: v.append((s * u, math.sin(a) * r, math.cos(a) * r))
    for k in range(seg):
        for q in range(m - 1): f.append((k * m + q, k * m + q + 1, ((k + 1) % seg) * m + q + 1, ((k + 1) % seg) * m + q))
    t = obj('t', v, f, 'Tyre'); t.data.materials.append(M['Rim'])
    for p in t.data.polygons:
        if p.index % (m - 1) >= 7: p.material_index = 1
    objs.append(t)
    for k in range(10):
        a = k / 10 * math.tau + (0.09 if k % 2 else -0.09); ca, sa = math.cos(a), math.sin(a)
        def sp(px, py, pz): r = py; return (px, sa * r + ca * pz, ca * r - sa * pz)
        o = box(s * (W - 0.055), s * (W - 0.018), 0.03, 0.275, -0.017, 0.017, 'Rim', lambda x0, y0, z0: sp(x0 + (s * 0.022 if y0 > 0.1 else 0), y0, z0)); objs.append(o)
    objs.append(cyl(0.055, s * (W - 0.07), s * (W - 0.008), 0, 0, 14, 'CarDark')); objs.append(cyl(0.205, s * 0.035, s * 0.055, 0, 0, 28, 'CarAccent')); objs.append(cyl(0.262, s * -0.02, s * -0.01, 0, 0, 24, 'CarDark'))
    o = join(objs, 'CAR_wheel' + n); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); o.location = B(x, 0.385, z); return o
wheels = [wheel(*w) for w in WH]
print('TRIS', sum(len(p.vertices) - 2 for o in [car, *wheels] for p in o.data.polygons), 'body', sum(len(p.vertices) - 2 for p in car.data.polygons))
bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_yup=True, export_apply=True)
if len(argv) > 1:
    S.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    S.render.resolution_x, S.render.resolution_y = 960, 540; w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.32, 0.36, 0.45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    for loc, e, sz in (((4, -4, 6), 700, 4), ((-5, 5, 4), 500, 5), ((0, 0, 7), 350, 6)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; lo = bpy.data.objects.new('l', l); lo.location = loc; lo.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(lo)
    g = bpy.data.meshes.new('g'); g.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); g.materials.append(mat('g', (0.12, 0.12, 0.13), 0, 0.35)); S.collection.objects.link(go)
    cd = bpy.data.cameras.new('c'); cd.lens = 42; co = bpy.data.objects.new('c', cd); S.collection.objects.link(co); S.camera = co
    for i, (loc, t) in enumerate([((3.9, 5.2, 1.7), (0, 0.2, 0.5)), ((-3.7, -5.4, 1.6), (0, -0.1, 0.5)), ((0, 6.6, 2.0), (0, 0, 0.6)), ((7, 0, 1.0), (0, 0, 0.55))]):
        co.location = loc; co.rotation_euler = (Vector(t) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = argv[1] % i; bpy.ops.render.render(write_still=True)
