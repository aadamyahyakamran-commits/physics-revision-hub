# Builds the 3D chess set (public/models/chess.glb): blender -b -P tools/chess_build.py -- out.glb [preview.png]
# Turned pieces are lathed from Staunton-style profiles; the knight is a carved head on a turned base.
import bpy, bmesh, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def link(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def act(o): [x.select_set(False) for x in bpy.data.objects]; o.select_set(True); bpy.context.view_layer.objects.active = o
def apply(o): act(o); [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
def norm(o): bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
def curve(p, n=3):   # smooth the profile between points unless a point is marked sharp (third value)
    out = []
    for i in range(len(p) - 1):
        a, b = p[i], p[i + 1]; p0 = p[i - 1] if i and len(a) < 3 else a; p3 = p[i + 2] if i + 2 < len(p) and len(b) < 3 else b
        for k in range(n):
            t = k / n; out.append(tuple(0.5 * ((2 * a[j]) + (-p0[j] + b[j]) * t + (2 * p0[j] - 5 * a[j] + 4 * b[j] - p3[j]) * t * t + (-p0[j] + 3 * a[j] - 3 * b[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(p[-1][:2]); return [(max(0, r), y) for r, y in out]
def lathe(name, prof, seg=28):
    v, f, m = [], [], len(prof)
    for k in range(seg):
        a = k / seg * math.tau; v += [(math.cos(a) * r, math.sin(a) * r, y) for r, y in prof]
    for k in range(seg):
        j = (k + 1) % seg
        for q in range(m - 1): f.append((k * m + q, j * m + q, j * m + q + 1, k * m + q + 1))
    o = link(name, v, f); norm(o); return o
def cut(o, c, op='DIFFERENCE'):
    m = o.modifiers.new('b', 'BOOLEAN'); m.object = c; m.operation = op; m.solver = 'EXACT'; apply(o); bpy.data.objects.remove(c)
def box(sx, sy, sz, loc, rot=(0, 0, 0)):
    o = link('c', [(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o.rotation_euler = rot; o.location = loc; act(o); bpy.ops.object.transform_apply(); return o
def ball(r, loc, s=(1, 1, 1)): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=14); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(); return o
def join(l, name):
    act(l[0]); [x.select_set(True) for x in l]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name; return o
# sizes in squares (1 = one square); r = base radius
def foot(R): return [(0, 0, 1), (R * 0.97, 0, 1), (R, 0.022), (R, 0.062), (R * 0.93, 0.082, 1), (R * 0.90, 0.092, 1), (R * 0.93, 0.115), (R * 0.88, 0.150), (R * 0.70, 0.180), (R * 0.60, 0.200, 1), (R * 0.62, 0.215), (R * 0.58, 0.232, 1)]
P = {}
P['p'] = join([lathe('p', curve([*foot(0.285), (0.120, 0.33), (0.088, 0.47), (0.092, 0.54, 1), (0.168, 0.560), (0.172, 0.580), (0.100, 0.600, 1), (0.085, 0.612, 1), (0, 0.612, 1)])), ball(0.138, (0, 0, 0.715))], 'P')
r = lathe('r', curve([*foot(0.325), (0.190, 0.34), (0.165, 0.52), (0.175, 0.62, 1), (0.225, 0.645), (0.232, 0.665, 1), (0.225, 0.68, 1), (0.232, 0.70, 1), (0.232, 0.85), (0.225, 0.865, 1), (0.165, 0.865, 1), (0.160, 0.79, 1), (0, 0.79, 1)]))
for k in range(3): cut(r, box(0.6, 0.075, 0.16, (0, 0, 0.88), (0, 0, k * math.pi / 3)))
r.name = 'R'; P['r'] = r
b = lathe('b', curve([*foot(0.315), (0.130, 0.36), (0.092, 0.56), (0.096, 0.66, 1), (0.182, 0.685), (0.185, 0.705), (0.115, 0.722, 1), (0.128, 0.742), (0.108, 0.762, 1), (0.150, 0.83), (0.152, 0.90), (0.110, 1.005), (0.045, 1.065), (0, 1.075, 1)]))
cut(b, box(0.30, 0.6, 0.026, (0.135, 0, 0.985), (0, math.radians(-52), 0))); P['b'] = join([b, ball(0.040, (0, 0, 1.098))], 'B')
q = lathe('q', curve([*foot(0.345), (0.150, 0.40), (0.108, 0.68), (0.112, 0.82, 1), (0.200, 0.850), (0.204, 0.872), (0.130, 0.892, 1), (0.150, 0.915), (0.122, 0.938, 1), (0.150, 1.03), (0.205, 1.165), (0.200, 1.180, 1), (0.160, 1.165, 1), (0.120, 1.175), (0, 1.215, 1)]))
for k in range(9): a = k / 9 * math.tau; cut(q, ball(0.040, (math.cos(a) * 0.215, math.sin(a) * 0.215, 1.190)))
P['q'] = join([q, ball(0.046, (0, 0, 1.245))], 'Q')
k = lathe('k', curve([*foot(0.355), (0.160, 0.42), (0.120, 0.72), (0.124, 0.90, 1), (0.212, 0.930), (0.216, 0.952), (0.140, 0.972, 1), (0.160, 0.995), (0.132, 1.018, 1), (0.158, 1.10), (0.198, 1.225), (0.190, 1.245, 1), (0.150, 1.262), (0.060, 1.300), (0, 1.308, 1)]))
cr = [box(0.052, 0.046, 0.17, (0, 0, 1.375)), box(0.140, 0.046, 0.050, (0, 0, 1.392))]; cut(cr[0], cr[1], 'UNION'); m = cr[0].modifiers.new('v', 'BEVEL'); m.width = 0.008; m.segments = 2; apply(cr[0]); P['k'] = join([k, cr[0]], 'K')
# knight: side outline (x forward, z up) given thickness by rings, then remeshed smooth and carved
OUT = [(-0.175, 0.215), (-0.205, 0.30), (-0.200, 0.42), (-0.170, 0.55), (-0.120, 0.68), (-0.075, 0.78), (-0.060, 0.86), (-0.045, 0.955), (0.000, 0.905), (0.045, 0.880), (0.095, 0.835), (0.150, 0.760), (0.215, 0.690), (0.262, 0.640), (0.268, 0.585), (0.235, 0.548), (0.190, 0.555), (0.160, 0.575), (0.110, 0.560), (0.070, 0.545), (0.085, 0.480), (0.135, 0.390), (0.170, 0.300), (0.180, 0.215)]
v, f, n = [], [], len(OUT); cx = sum(p[0] for p in OUT) / n; cz = sum(p[1] for p in OUT) / n
RI = [(-0.120, 0.70), (-0.100, 0.90), (-0.060, 0.985), (0, 1.0), (0.060, 0.985), (0.100, 0.90), (0.120, 0.70)]
def th(x, z): return 1.18 - max(0, z - 0.30) * 0.62 - max(0, x - 0.10) * 1.1
for y, s in RI:
    for x, z in OUT:
        i = OUT.index((x, z)); pv, nx = OUT[i - 1], OUT[(i + 1) % n]; tx, tz = nx[0] - pv[0], nx[1] - pv[1]; l = math.hypot(tx, tz); ix, iz = tz / l, -tx / l       # inward normal of the outline
        d = (1 - s) * 0.13; v.append((x + ix * d, y * th(x, z), z + iz * d))
for a in range(len(RI) - 1):
    for i in range(n): j = (i + 1) % n; f.append((a * n + i, a * n + j, (a + 1) * n + j, (a + 1) * n + i))
f.append(tuple(range(n))); f.append(tuple(range((len(RI) - 1) * n, len(RI) * n))); h = link('h', v, f); norm(h)
for y in (-1, 1): e = ball(0.034, (-0.032, y * 0.050, 0.925), (0.8, 0.8, 2.3)); cut(h, e, 'UNION')
m = h.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0085; m = h.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = 9; apply(h)
cut(h, box(0.17, 0.5, 0.016, (0.225, 0, 0.592), (0, math.radians(12), 0)))                                                        # mouth
for y in (-1, 1): cut(h, ball(0.022, (0.236, y * 0.070, 0.652))); cut(h, ball(0.027, (0.072, y * 0.101, 0.775), (1.35, 0.9, 0.8))); e = ball(0.016, (0.074, y * 0.082, 0.776)); cut(h, e, 'UNION')
for t in range(7): z = 0.36 + t * 0.075; x = -0.235 + max(0, z - 0.42) * 0.36; cut(h, box(0.14, 0.5, 0.014, (x + 0.028, 0, z), (0, math.radians(38 - t * 6), 0)))   # mane
m = h.modifiers.new('d', 'DECIMATE'); m.ratio = 0.13; apply(h)
P['n'] = join([lathe('nb', curve([*foot(0.315), (0.215, 0.245), (0, 0.250, 1)])), h], 'N')
for o in P.values(): act(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)); print('TRIS', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_yup=True, export_apply=True, export_materials='NONE')
if len(argv) > 1:
    ids = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]; S.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in ids else 'BLENDER_EEVEE_NEXT'; S.render.resolution_x, S.render.resolution_y = 1400, 620
    m = bpy.data.materials.new('w'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.62, 0.42, 0.22, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.3
    for i, t in enumerate('prnbqk'): o = P[t]; o.data.materials.append(m); o.location.x = (i - 2.5) * 0.8; o.rotation_euler.z = -0.5
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.27, 0.32, 1)
    for loc, e in (((2, -3, 4), 220), ((-3, -2, 2), 90), ((0, 3, 3), 160)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = 1.5; lo = bpy.data.objects.new('l', l); lo.location = loc; lo.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(lo)
    c = bpy.data.cameras.new('c'); c.lens = 62; co = bpy.data.objects.new('c', c); co.location = (0, -8.0, 2.0); co.rotation_euler = (Vector((0, 0, 0.62)) - co.location).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(co); S.camera = co; S.render.filepath = argv[1]; bpy.ops.render.render(write_still=True)
