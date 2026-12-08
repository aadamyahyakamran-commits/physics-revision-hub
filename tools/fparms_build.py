# Rift Protocol first-person gauntlets, modelled procedurally in Blender.
# Exports fparms.glb with two meshes:
#   hand_R    origin at the centre of the gripped handle, handle axis along +Z, fingers wrap the front (+Y),
#             palm on the +X side, wrist at WRIST (below). Mirror in X for the left hand.
#   forearm_R origin at the wrist, runs back along -Y (in three.js: +Z, so lookAt(elbow) aims it).
# Materials: Glove, GlovePlate (tinted per agent), Sleeve, ArmGlow (team glow), GunMetal-like ArmMetal.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix, Quaternion

OUT = r"C:\Users\aadam\Desktop\physics-revision-hub\_to_delete\weapons"
BLEND = r"C:\Users\aadam\Desktop\physics-revision-hub\art\rift_fparms.blend"
WRIST = Vector((0.036, -0.074, -0.004))

bpy.ops.wm.read_homefile(use_empty=True)
sc = bpy.context.scene

def material(name, col, metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 3
    return m
M = {
    'glove': material('Glove', (0.035, 0.037, 0.04), 0.0, 0.72),
    'plate': material('GlovePlate', (0.2, 0.21, 0.24), 0.45, 0.38),
    'sleeve': material('Sleeve', (0.07, 0.075, 0.085), 0.0, 0.9),
    'glow': material('ArmGlow', (0.45, 0.95, 1.0), 0.0, 0.3, emit=(0.45, 0.95, 1.0)),
    'metal': material('ArmMetal', (0.05, 0.052, 0.058), 0.9, 0.3),
}
PARTS = []
def finish(o, mat, bevel, segs=2):
    o.data.materials.append(M[mat])
    if bevel > 0:
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(30)
    PARTS.append(o); return o
def new_obj(bm):
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); return o
def box(size, loc, mat, bevel=0.002, segs=2, quat=None, rot=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    o = new_obj(bm); o.location = loc
    if quat is not None: o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = quat
    elif rot: o.rotation_euler = [math.radians(a) for a in rot]
    return finish(o, mat, min(bevel, min(size) * 0.48), segs)
def seg(p0, p1, w, h, mat, bevel=None, segs=3, extend=0.0):
    """rounded box spanning p0 -> p1 (width w along local X, height h along local Z)"""
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; L = d.length + extend
    q = d.normalized().to_track_quat('Y', 'Z')
    return box((w, L, h), (p0 + p1) / 2, mat, bevel if bevel is not None else min(w, h) * 0.45, segs, quat=q)
def tube(p0, p1, r0, r1, mat, verts=24, bevel=0.0015):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r0, radius2=r1, depth=d.length)
    o = new_obj(bm); o.location = (p0 + p1) / 2
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.normalized().to_track_quat('Z', 'Y')
    return finish(o, mat, min(bevel, min(r0, r1) * 0.3))

def arc_pts(z, a0, lens, r0, r1, rise=0.0):
    """points along a spiral round the handle (angles in radians from +X towards +Y)"""
    pts = [Vector((r0 * math.cos(a0), r0 * math.sin(a0), z))]
    a = a0; total = sum(lens); acc = 0.0
    for L in lens:
        acc += L; r = r0 + (r1 - r0) * acc / total
        a += L / r
        pts.append(Vector((r * math.cos(a), r * math.sin(a), z + rise * acc / total)))
    return pts

# ------------------------------------------------------------------ hand (right)
def build_hand():
    rg = 0.021
    # palm: thick pad on the +X side of the handle, heel lower and further back
    box((0.026, 0.07, 0.082), (0.037, -0.03, 0.0), 'glove', 0.009, 3, rot=(0, 0, 4))
    box((0.024, 0.04, 0.05), (0.033, -0.058, -0.022), 'glove', 0.009, 3)                      # heel of the hand
    # back-of-hand armour + vents
    box((0.009, 0.058, 0.066), (0.053, -0.026, 0.002), 'plate', 0.003, 2, rot=(0, 0, 4))
    for i in range(3): box((0.004, 0.034, 0.004), (0.058, -0.03, -0.016 + i * 0.016), 'metal', 0.0012, 2, rot=(0, 0, 4))
    box((0.003, 0.012, 0.012), (0.059, -0.052, 0.022), 'glow', 0.001, 1)
    # four fingers, curled round the handle; knuckle guards on the proximal segments
    for z, s in ((0.031, 1.0), (0.010, 1.06), (-0.011, 0.98), (-0.031, 0.82)):
        pts = arc_pts(z, math.radians(8), [0.046 * s, 0.027 * s, 0.021 * s], 0.037, 0.0305, rise=-0.002)
        w = 0.0175 * (0.92 + 0.08 * s)
        for k in range(3):
            seg(pts[k], pts[k + 1], w * (1 - 0.07 * k), w * 0.95 * (1 - 0.07 * k), 'glove', extend=0.006 if k < 2 else 0.004)
        a = pts[0] + (pts[1] - pts[0]) * 0.45
        outward = Vector((a.x, a.y, 0)).normalized()
        seg(a + outward * 0.009 - (pts[1] - pts[0]) * 0.22, a + outward * 0.009 + (pts[1] - pts[0]) * 0.22, w * 0.95, 0.005, 'plate', bevel=0.0018, segs=2)
    # thumb: from the base of the palm, over the back of the handle to the far side
    t0, t1, t2, t3 = Vector((0.03, -0.05, 0.026)), Vector((0.012, -0.045, 0.043)), Vector((-0.014, -0.033, 0.046)), Vector((-0.03, -0.012, 0.041))
    seg(t0, t1, 0.022, 0.02, 'glove', extend=0.008)
    seg(t1, t2, 0.019, 0.018, 'glove', extend=0.006)
    seg(t2, t3, 0.017, 0.016, 'glove', extend=0.004)
    seg(t1 + Vector((0, -0.003, 0.009)), t2 + Vector((0, -0.003, 0.009)), 0.014, 0.004, 'plate', bevel=0.0015)
    # glove cuff
    tube(WRIST + Vector((0, 0.02, 0)), WRIST + Vector((0, -0.02, 0)), 0.026, 0.03, 'glove', 24)
    tube(WRIST + Vector((0, -0.008, 0)), WRIST + Vector((0, -0.016, 0)), 0.031, 0.031, 'metal', 24)

# ------------------------------------------------------------------ forearm (right), origin at the wrist
def build_forearm():
    L = 0.42
    tube((0, 0.0, 0), (0, -L, 0), 0.03, 0.044, 'sleeve', 28)
    for i, y in enumerate((-0.07, -0.13, -0.3, -0.36)):                                       # fabric folds
        r = 0.031 + 0.014 * (-y / L)
        tube((0, y + 0.006, 0.001), (0, y - 0.006, -0.001), r + 0.0015, r + 0.0025, 'sleeve', 28)
    # segmented bracer shell over the top and outside of the forearm
    for ang in (-62, -22, 18, 58):
        a = math.radians(ang)
        for y0, y1, rr in ((-0.03, -0.12, 0.036), (-0.125, -0.215, 0.041)):
            r = rr + 0.004
            c = Vector((math.sin(a) * r, (y0 + y1) / 2, math.cos(a) * r))
            q = Quaternion((0, 1, 0), a)
            box((0.026, abs(y1 - y0), 0.007), c, 'plate', 0.0025, 2, quat=q)
    # glow line and wrist display on top
    box((0.004, 0.17, 0.003), (0, -0.12, 0.046), 'glow', 0.001, 1)
    box((0.034, 0.05, 0.012), (0.004, -0.05, 0.043), 'metal', 0.003, 2)
    box((0.026, 0.038, 0.002), (0.004, -0.05, 0.0495), 'glow', 0.0006, 1)
    # straps
    for y in (-0.025, -0.225):
        tube((0, y + 0.007, 0), (0, y - 0.007, 0), 0.04 + 0.012 * (-y / L), 0.04 + 0.012 * (-y / L), 'metal', 28)
    # elbow cap (barely on screen, but it sells the silhouette when swinging)
    tube((0, -L + 0.01, 0), (0, -L - 0.03, 0.005), 0.046, 0.04, 'plate', 20)

def join(name):
    dg = bpy.context.evaluated_depsgraph_get()
    bmj = bmesh.new(); mats = []
    for o in PARTS:
        oe = o.evaluated_get(dg); tm = oe.to_mesh(); tm.transform(o.matrix_world)
        mat = o.data.materials[0]
        if mat not in mats: mats.append(mat)
        n0 = len(bmj.faces); bmj.from_mesh(tm); bmj.faces.ensure_lookup_table()
        for f in bmj.faces[n0:]: f.material_index = mats.index(mat)
        oe.to_mesh_clear()
    for o in PARTS: bpy.data.objects.remove(o, do_unlink=True)
    PARTS.clear()
    me = bpy.data.meshes.new(name); bmj.to_mesh(me); bmj.free()
    for mt in mats: me.materials.append(mt)
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(40))
    except Exception: pass
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o

build_hand(); hand = join('hand_R')
build_forearm(); fore = join('forearm_R')
e = bpy.data.objects.new('wrist_R', None); sc.collection.objects.link(e); e.parent = hand; e.location = WRIST
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
print({o.name: len(o.data.polygons) for o in (hand, fore)})
if os.environ.get('WPN_EXPORT', '1') == '1':
    for o in bpy.data.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'fparms.glb'), export_format='GLB', use_selection=True, export_materials='EXPORT',
                              export_lights=False, export_cameras=False, export_yup=True, export_apply=True)
    print('exported', os.path.getsize(os.path.join(OUT, 'fparms.glb')))
