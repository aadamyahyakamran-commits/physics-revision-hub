# Rift Protocol weapon kit, modelled procedurally in Blender (hard-surface parts with bevels).
# Convention (matches the game): +Y forward, +Z up, origin at the right-hand grip, bore at z~0.05,
# one mesh object per weapon named gun_<id>, child empties muzzle_<id> (barrel tip) and sight_<id>
# (where the eye lines up when aiming). Materials: GunBody (skinnable), GunMetal, GunGrip, GunAccent
# (glow), GunGlass, GunShell, GunBrass.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

OUT = r"C:\Users\aadam\Desktop\physics-revision-hub\_to_delete\weapons"
os.makedirs(OUT, exist_ok=True)
BLEND = r"C:\Users\aadam\Desktop\physics-revision-hub\art\rift_weapons.blend"

if not bpy.data.filepath.endswith('rift_weapons.blend'):
    bpy.ops.wm.read_homefile(use_empty=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

# ---------------------------------------------------------------- materials
def material(name, col, metal=0.0, rough=0.5, emit=None, alpha=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 3
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    return m
M = {
    'body': material('GunBody', (0.16, 0.17, 0.19), 0.35, 0.45),
    'metal': material('GunMetal', (0.045, 0.048, 0.055), 0.9, 0.32),
    'grip': material('GunGrip', (0.03, 0.032, 0.035), 0.0, 0.8),
    'accent': material('GunAccent', (0.45, 0.95, 1.0), 0.0, 0.3, emit=(0.45, 0.95, 1.0)),
    'glass': material('GunGlass', (0.35, 0.95, 0.7), 0.0, 0.05, alpha=0.15),
    'shell': material('GunShell', (0.55, 0.05, 0.04), 0.0, 0.45),
    'brass': material('GunBrass', (0.75, 0.55, 0.22), 1.0, 0.3),
}

# ---------------------------------------------------------------- part builders (each returns an object)
PARTS = []
MAGP = []
MODE = [0]   # 1 while building the magazine (exported as its own mesh so reloads can pull it)
def finish(o, mat, bevel=0.0025, segs=2, smooth=True):
    o.data.materials.clear(); o.data.materials.append(M[mat])
    if bevel > 0:
        md = o.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(35)
        md.harden_normals = False
    (MAGP if MODE[0] else PARTS).append(o)
    return o
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def box(size, loc, mat, bevel=0.0025, rot=(0, 0, 0), segs=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    o = new_obj('box', bm); o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    return finish(o, mat, min(bevel, min(size) * 0.45), segs)
def cyl(r, length, loc, mat, axis='Y', verts=24, bevel=0.0015, r2=None, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=length)
    o = new_obj('cyl', bm); o.location = loc
    if rot: o.rotation_euler = [math.radians(a) for a in rot]
    elif axis == 'Y': o.rotation_euler = (math.radians(90), 0, 0)
    elif axis == 'X': o.rotation_euler = (0, math.radians(90), 0)
    return finish(o, mat, min(bevel, r * 0.4))
def profile(pts, width, mat, x=0.0, bevel=0.003, segs=2):
    """side profile in (y, z), extruded along X, centred at x"""
    bm = bmesh.new()
    vs = [bm.verts.new((x - width / 2, y, z)) for y, z in pts]
    f = bm.faces.new(vs)
    if f.normal.x > 0: f.normal_flip()
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(width, 0, 0), verts=nv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj('prof', bm)
    return finish(o, mat, bevel, segs)
def rail(y0, y1, z, mat='metal', w=0.022):
    """picatinny rail: base + teeth"""
    box((w, y1 - y0, 0.008), (0, (y0 + y1) / 2, z + 0.004), mat, 0.0012)
    n = int((y1 - y0) / 0.0105)
    for i in range(n):
        y = y0 + 0.004 + i * 0.0105
        box((w + 0.002, 0.0055, 0.006), (0, y, z + 0.011), mat, 0.0008)
def mlok(y0, y1, z, side_x, h=0.012, n=None):
    """slots along a handguard side"""
    n = n or int((y1 - y0) / 0.035)
    for i in range(n):
        y = y0 + (i + 0.5) * (y1 - y0) / n
        box((0.004, 0.022, h), (side_x, y, z), 'grip', 0.001)
def holo(y, z, scale=1.0):
    """open holographic sight; returns the aim point (glass centre)"""
    s = scale
    box((0.034 * s, 0.07 * s, 0.012 * s), (0, y, z + 0.006 * s), 'metal', 0.002)                      # base
    box((0.032 * s, 0.05 * s, 0.014 * s), (0, y - 0.005 * s, z + 0.018 * s), 'body', 0.002)            # battery housing
    for sx in (-1, 1): box((0.004 * s, 0.05 * s, 0.04 * s), (sx * 0.019 * s, y - 0.004 * s, z + 0.045 * s), 'metal', 0.0012)   # side walls
    box((0.042 * s, 0.05 * s, 0.004 * s), (0, y - 0.004 * s, z + 0.067 * s), 'metal', 0.0012)                                   # hood
    box((0.03 * s, 0.002, 0.036 * s), (0, y + 0.015 * s, z + 0.046 * s), 'glass', 0)                  # front window
    box((0.006 * s, 0.006 * s, 0.006 * s), (0.02 * s, y - 0.02 * s, z + 0.018 * s), 'accent', 0.001)   # brightness button
    return (0, y + 0.015 * s, z + 0.046 * s)
def scope(y, z, length=0.26, r=0.022, mount=True):
    cyl(r, length, (0, y, z + 0.045), 'metal', verts=32)
    cyl(r * 1.35, 0.05, (0, y + length / 2 - 0.02, z + 0.045), 'metal', verts=32, r2=r * 1.1)
    cyl(r * 1.25, 0.05, (0, y - length / 2 + 0.02, z + 0.045), 'metal', verts=32, r2=r * 1.05)
    cyl(r * 0.62, 0.03, (0, y, z + 0.045 + r + 0.01), 'metal', axis='Z', verts=20)          # turret
    cyl(r * 0.62, 0.03, (r + 0.01, y, z + 0.045), 'metal', axis='X', verts=20)
    cyl(r * 1.25, 0.003, (0, y + length / 2 + 0.006, z + 0.045), 'glass', verts=32, bevel=0)
    if mount:
        for dy in (-length / 4, length / 4):
            box((0.03, 0.02, 0.03), (0, y + dy, z + 0.012), 'metal', 0.002)
    return (0, y - length / 2, z + 0.045)
def muzzle_brake(y, z, r=0.014, length=0.05):
    cyl(r, length, (0, y + length / 2, z), 'metal', verts=20)
    for i in range(3):
        box((r * 2.3, 0.006, 0.006), (0, y + 0.01 + i * 0.012, z + r * 0.6), 'grip', 0.0008)
def trigger_group(y=0.035, z=-0.01):
    # trigger guard + trigger
    box((0.008, 0.06, 0.006), (0, y + 0.005, z - 0.035), 'metal', 0.002)
    box((0.008, 0.006, 0.035), (0, y + 0.034, z - 0.018), 'metal', 0.002)
    box((0.005, 0.006, 0.022), (0, y + 0.006, z - 0.016), 'metal', 0.0015, rot=(15, 0, 0))
def pistol_grip(y=-0.005, z=-0.065, h=0.11, ang=17, w=0.032):
    pts = [(-0.022, 0.03), (0.022, 0.03), (0.02, -h * 0.55), (0.012, -h), (-0.03, -h), (-0.034, -h * 0.5)]
    o = profile(pts, w, 'grip', 0, 0.004)
    o.location = (0, y, z + 0.035); o.rotation_euler = (math.radians(-ang), 0, 0)
    ta = math.tan(math.radians(ang))
    for i in range(4):   # texture bands down the front strap
        dz = 0.012 + i * 0.022
        box((w + 0.002, 0.004, 0.012), (0, y + 0.02 - (dz + 0.035) * ta * 0.9, z + 0.035 - dz - 0.02), 'grip', 0.001, rot=(-ang, 0, 0))
    return o
def curved_mag(y, z, w=0.026, d=0.06, h=0.16, curve=0.6, segs=8, mat='metal'):
    """banana magazine: front and back edges follow an arc that sweeps forward toward the bottom"""
    front, back = [], []
    for i in range(segs + 1):
        t = i / segs
        off = curve * 0.12 * t * t           # forward sweep
        zz = z - h * t
        front.append((y + d / 2 + off, zz)); back.append((y - d / 2 + off * 0.85, zz))
    pts = front + back[::-1]
    profile(pts, w, mat, 0, 0.003)
    for k in (0.3, 0.55, 0.8):              # ribs
        i = int(k * segs); t = i / segs; off = curve * 0.12 * t * t
        box((w + 0.003, d * 0.9, 0.004), (0, y + off * 0.92, z - h * t), mat, 0.001)
    t = 1.0; off = curve * 0.12
    box((w + 0.006, d + 0.01, 0.012), (0, y + off * 0.92, z - h - 0.004), 'grip', 0.002)   # base plate
def stock(y_end, z, length=0.22, h=0.11, mat='body'):
    # buffer tube + skeleton stock
    cyl(0.014, length, (0, y_end + length / 2, z + 0.03), 'metal', verts=20)
    pts = [(y_end, z + 0.065), (y_end + 0.16, z + 0.06), (y_end + 0.17, z + 0.02), (y_end + 0.05, z - h + 0.035), (y_end, z - h + 0.035), (y_end - 0.012, z - h + 0.05), (y_end - 0.012, z + 0.06)]
    profile(pts, 0.032, mat, 0, 0.004)
    box((0.036, 0.016, h + 0.01), (0, y_end - 0.006, z + 0.06 - h / 2), 'grip', 0.003)   # butt pad
    box((0.034, 0.07, 0.01), (0, y_end + 0.1, z - 0.012), 'metal', 0.002)              # cut-out bar
def accent_strip(y0, y1, z, x):
    box((0.002, y1 - y0, 0.004), (x, (y0 + y1) / 2, z), 'accent', 0.0005)

# ---------------------------------------------------------------- weapons
def build_rifle():   # Arc Rifle: modern AR with holo
    profile([(-0.07, 0.035), (0.12, 0.035), (0.13, 0.025), (0.13, -0.02), (0.06, -0.03), (0.02, -0.045), (-0.04, -0.045), (-0.075, -0.02)], 0.046, 'body', 0, 0.004)       # lower
    profile([(-0.08, 0.09), (0.16, 0.09), (0.165, 0.035), (-0.085, 0.035)], 0.044, 'body', 0, 0.004)    # upper
    box((0.002, 0.06, 0.018), (0.023, 0.02, 0.062), 'metal', 0.001)                                     # ejection port
    box((0.01, 0.03, 0.008), (0.026, -0.05, 0.07), 'metal', 0.002)                                     # charging handle
    profile([(0.16, 0.088), (0.47, 0.084), (0.475, 0.012), (0.16, 0.012)], 0.05, 'body', 0, 0.004)      # handguard
    for sx in (-0.026, 0.026): mlok(0.19, 0.45, 0.045, sx)
    rail(-0.07, 0.46, 0.09)
    cyl(0.011, 0.36, (0, 0.62, 0.05), 'metal', verts=20)                                                 # barrel
    box((0.026, 0.03, 0.03), (0, 0.5, 0.05), 'metal', 0.003)                                            # gas block
    muzzle_brake(0.79, 0.05, 0.015, 0.055)
    MODE[0] = 1
    curved_mag(0.075, -0.02, 0.026, 0.06, 0.15, 0.5)
    MODE[0] = 0
    box((0.03, 0.03, 0.015), (0, 0.075, -0.03), 'body', 0.002)                                           # mag well
    pistol_grip(); trigger_group()
    stock(-0.32, 0.0)
    box((0.022, 0.02, 0.02), (0, -0.09, 0.06), 'metal', 0.002)
    accent_strip(0.2, 0.44, 0.07, 0.0262); accent_strip(0.2, 0.44, 0.07, -0.0262)
    box((0.03, 0.09, 0.045), (0, 0.3, -0.008), 'grip', 0.004)                                           # angled foregrip block
    return dict(muzzle=(0, 0.85, 0.05), sight=holo(0.03, 0.1))

def build_smg():     # Viper SMG: compact, folding stock
    profile([(-0.06, 0.09), (0.2, 0.09), (0.21, 0.0), (0.12, -0.03), (-0.06, -0.03)], 0.05, 'body', 0, 0.004)
    profile([(0.2, 0.075), (0.3, 0.07), (0.3, 0.02), (0.2, 0.0)], 0.044, 'body', 0, 0.004)
    rail(-0.05, 0.28, 0.09)
    cyl(0.012, 0.1, (0, 0.34, 0.048), 'metal', verts=20)
    cyl(0.02, 0.07, (0, 0.33, 0.048), 'metal', verts=24)                                                # shroud
    MODE[0] = 1
    box((0.022, 0.035, 0.15), (0, 0.09, -0.09), 'metal', 0.003, rot=(8, 0, 0))                          # straight mag
    box((0.026, 0.04, 0.012), (0, 0.098, -0.17), 'grip', 0.002, rot=(8, 0, 0))
    MODE[0] = 0
    pistol_grip(y=-0.02); trigger_group(y=0.02)
    for sx in (-1, 1): box((0.004, 0.2, 0.012), (sx * 0.018, -0.16, 0.04), 'metal', 0.0015)              # folding stock rods
    box((0.04, 0.012, 0.09), (0, -0.265, 0.0), 'grip', 0.003)
    accent_strip(0.0, 0.18, 0.06, 0.0252); accent_strip(0.0, 0.18, 0.06, -0.0252)
    box((0.02, 0.03, 0.06), (0, 0.24, -0.03), 'grip', 0.003)                                            # finger stop
    return dict(muzzle=(0, 0.39, 0.048), sight=holo(0.03, 0.1, 0.9))

def build_sniper():  # Longshot: bolt action, big scope, bipod
    profile([(-0.12, 0.08), (0.2, 0.08), (0.21, 0.0), (0.1, -0.035), (-0.12, -0.035)], 0.05, 'body', 0, 0.004)
    profile([(0.2, 0.07), (0.6, 0.065), (0.6, 0.01), (0.2, 0.0)], 0.052, 'body', 0, 0.005)
    cyl(0.014, 0.52, (0, 0.82, 0.045), 'metal', verts=24)
    muzzle_brake(1.06, 0.045, 0.02, 0.07)
    cyl(0.008, 0.05, (0.03, -0.02, 0.06), 'metal', axis='X', verts=12)                                  # bolt handle
    cyl(0.012, 0.012, (0.055, -0.02, 0.06), 'metal', axis='X', verts=16)
    MODE[0] = 1
    box((0.03, 0.05, 0.08), (0, 0.06, -0.06), 'metal', 0.003)                                           # mag
    MODE[0] = 0
    pistol_grip(y=-0.02, ang=22); trigger_group(y=0.02)
    pts = [(-0.14, 0.075), (-0.45, 0.07), (-0.46, -0.08), (-0.4, -0.09), (-0.24, -0.02), (-0.14, -0.03)]
    profile(pts, 0.044, 'body', 0, 0.006)
    box((0.046, 0.02, 0.16), (0, -0.465, 0.0), 'grip', 0.004)
    box((0.036, 0.12, 0.022), (0, -0.33, 0.085), 'grip', 0.004)                                         # cheek rest
    for sx in (-1, 1): cyl(0.006, 0.2, (sx * 0.012, 0.48, -0.005), 'metal', rot=(80, 0, sx * 8))      # folded bipod
    accent_strip(0.25, 0.55, 0.045, 0.0262); accent_strip(0.25, 0.55, 0.045, -0.0262)
    sp = scope(0.1, 0.08, 0.34, 0.024)
    return dict(muzzle=(0, 1.13, 0.045), sight=sp)

def build_shotgun():  # Breacher: pump shotgun with tube mag and shell carrier
    profile([(-0.08, 0.08), (0.18, 0.08), (0.19, 0.0), (0.08, -0.035), (-0.08, -0.035)], 0.052, 'body', 0, 0.004)
    cyl(0.016, 0.5, (0, 0.43, 0.058), 'metal', verts=24)                                               # barrel
    cyl(0.014, 0.42, (0, 0.39, 0.022), 'metal', verts=20)                                              # tube mag
    box((0.046, 0.16, 0.05), (0, 0.33, 0.028), 'grip', 0.006)                                          # pump
    for i in range(7): box((0.048, 0.006, 0.052), (0, 0.27 + i * 0.02, 0.028), 'grip', 0.001)
    box((0.03, 0.025, 0.025), (0, 0.66, 0.045), 'metal', 0.003)                                        # barrel clamp
    cyl(0.004, 0.012, (0, 0.67, 0.078), 'accent', axis='Z', verts=10)                                  # front bead
    for i in range(6):                                                                                 # side-saddle shells
        cyl(0.0095, 0.045, (0.032, -0.03 + i * 0.022, 0.035), 'shell', axis='Z', verts=12)
        cyl(0.0098, 0.012, (0.032, -0.03 + i * 0.022, 0.006), 'brass', axis='Z', verts=12)
    box((0.004, 0.14, 0.05), (0.028, 0.025, 0.035), 'metal', 0.001)
    pistol_grip(y=-0.02, ang=20); trigger_group(y=0.02)
    stock(-0.33, 0.0, 0.26, 0.12, 'body')
    box((0.012, 0.03, 0.018), (0, -0.03, 0.09), 'metal', 0.002)                                        # ghost ring
    accent_strip(0.0, 0.16, 0.06, 0.0262)
    return dict(muzzle=(0, 0.68, 0.058), sight=(0, -0.03, 0.105), port=(0, 0.1, -0.03))

def build_lmg():     # Torrent: belt-fed LMG with box mag and heat shroud
    profile([(-0.1, 0.11), (0.24, 0.11), (0.25, 0.0), (0.12, -0.04), (-0.1, -0.04)], 0.064, 'body', 0, 0.005)
    profile([(-0.06, 0.135), (0.2, 0.135), (0.22, 0.11), (-0.06, 0.11)], 0.06, 'metal', 0, 0.003)      # feed cover
    cyl(0.03, 0.34, (0, 0.42, 0.055), 'body', verts=8)                                                   # heat shroud
    for i in range(8): box((0.064, 0.014, 0.01), (0, 0.27 + i * 0.04, 0.085), 'metal', 0.001)
    cyl(0.013, 0.56, (0, 0.55, 0.055), 'metal', verts=20)
    muzzle_brake(0.83, 0.055, 0.02, 0.06)
    MODE[0] = 1
    box((0.1, 0.11, 0.12), (0.03, 0.07, -0.085), 'body', 0.008)                                         # box mag
    for i in range(3): box((0.102, 0.004, 0.11), (0.03, 0.03 + i * 0.04, -0.085), 'metal', 0.001)
    for i in range(6): box((0.012, 0.01, 0.02), (0.045, 0.02 + i * 0.012, 0.04 + i * 0.006), 'brass', 0.002, rot=(0, 0, 90))   # belt
    MODE[0] = 0
    box((0.024, 0.08, 0.03), (0, 0.15, 0.16), 'metal', 0.004)                                           # carry handle
    for sy in (0.12, 0.18): box((0.012, 0.012, 0.03), (0, sy, 0.14), 'metal', 0.002)
    pistol_grip(y=-0.02, ang=18, w=0.036); trigger_group(y=0.02)
    stock(-0.36, 0.0, 0.27, 0.13, 'body')
    for sx in (-1, 1): cyl(0.007, 0.26, (sx * 0.014, 0.6, -0.01), 'metal', rot=(82, 0, sx * 6))
    accent_strip(0.27, 0.57, 0.055, 0.0305); accent_strip(0.27, 0.57, 0.055, -0.0305)
    return dict(muzzle=(0, 0.89, 0.055), sight=holo(0.02, 0.135, 1.0))

def build_dmr():     # Lancer: marksman rifle with long rail and compact sight
    profile([(-0.08, 0.035), (0.14, 0.035), (0.15, -0.02), (0.06, -0.035), (-0.08, -0.035)], 0.046, 'body', 0, 0.004)
    profile([(-0.09, 0.09), (0.18, 0.09), (0.18, 0.035), (-0.09, 0.035)], 0.044, 'body', 0, 0.004)
    profile([(0.18, 0.088), (0.58, 0.084), (0.58, 0.015), (0.18, 0.015)], 0.048, 'body', 0, 0.004)
    for sx in (-0.025, 0.025): mlok(0.21, 0.56, 0.05, sx)
    rail(-0.08, 0.57, 0.09)
    cyl(0.012, 0.32, (0, 0.74, 0.05), 'metal', verts=20)
    cyl(0.02, 0.09, (0, 0.92, 0.05), 'metal', verts=24)                                                  # suppressor-ish brake
    for i in range(4): cyl(0.021, 0.004, (0, 0.89 + i * 0.018, 0.05), 'grip', verts=24, bevel=0)
    MODE[0] = 1
    box((0.026, 0.05, 0.11), (0, 0.08, -0.07), 'metal', 0.003, rot=(4, 0, 0))                           # straight 20 rd mag
    MODE[0] = 0
    pistol_grip(); trigger_group()
    pts = [(-0.09, 0.07), (-0.36, 0.07), (-0.37, -0.08), (-0.3, -0.08), (-0.18, -0.01), (-0.09, -0.02)]
    profile(pts, 0.04, 'body', 0, 0.005)
    box((0.044, 0.018, 0.155), (0, -0.375, -0.005), 'grip', 0.004)
    accent_strip(0.2, 0.55, 0.075, 0.0252); accent_strip(0.2, 0.55, 0.075, -0.0252)
    return dict(muzzle=(0, 0.97, 0.05), sight=holo(0.02, 0.1, 1.05))

def build_burst():   # Triad: bullpup burst rifle, mag behind the grip
    profile([(-0.3, 0.1), (0.22, 0.1), (0.26, 0.06), (0.26, 0.0), (0.1, -0.03), (-0.3, -0.04), (-0.34, 0.0), (-0.34, 0.08)], 0.056, 'body', 0, 0.006)
    box((0.06, 0.12, 0.012), (0, 0.02, 0.105), 'metal', 0.003)
    rail(-0.1, 0.2, 0.105)
    cyl(0.012, 0.18, (0, 0.34, 0.05), 'metal', verts=20)
    muzzle_brake(0.42, 0.05, 0.014, 0.05)
    MODE[0] = 1
    curved_mag(-0.13, -0.035, 0.026, 0.055, 0.12, 0.35)
    MODE[0] = 0
    pistol_grip(y=0.03); trigger_group(y=0.07)
    box((0.06, 0.03, 0.12), (0, -0.34, 0.03), 'grip', 0.006)                                           # butt
    box((0.04, 0.05, 0.05), (0, 0.18, -0.02), 'grip', 0.004)                                           # forward grip
    for i in range(3): box((0.003, 0.03, 0.01), (0.029, -0.18 + i * 0.05, 0.06), 'accent', 0.001)
    accent_strip(-0.25, 0.2, 0.02, 0.0285)
    return dict(muzzle=(0, 0.47, 0.05), sight=holo(-0.02, 0.117, 0.95))

def build_pistol():  # Flicker: modern striker pistol
    profile([(-0.075, 0.07), (0.115, 0.07), (0.12, 0.03), (-0.075, 0.03)], 0.03, 'metal', 0, 0.003)   # slide
    for i in range(6): box((0.031, 0.003, 0.03), (0, -0.065 + i * 0.006, 0.05), 'grip', 0.0006)
    profile([(-0.06, 0.03), (0.1, 0.03), (0.1, 0.012), (0.03, 0.005), (-0.06, 0.005)], 0.028, 'body', 0, 0.003)
    pistol_grip(y=-0.035, z=-0.04, h=0.1, ang=18, w=0.03); trigger_group(y=0.0, z=0.01)
    MODE[0] = 1
    box((0.02, 0.026, 0.09), (0, -0.056, -0.05), 'metal', 0.002, rot=(-18, 0, 0))
    box((0.03, 0.04, 0.01), (0, -0.072, -0.098), 'grip', 0.002, rot=(-18, 0, 0))
    MODE[0] = 0
    box((0.008, 0.008, 0.008), (0, 0.105, 0.077), 'accent', 0.001)
    box((0.016, 0.008, 0.008), (0, -0.068, 0.077), 'metal', 0.001)
    accent_strip(0.0, 0.09, 0.02, 0.0142)
    cyl(0.006, 0.01, (0, 0.122, 0.054), 'metal', verts=12)
    return dict(muzzle=(0, 0.13, 0.054), sight=(0, -0.068, 0.084))

def build_revolver():  # Judge: heavy revolver
    profile([(-0.04, 0.065), (0.06, 0.065), (0.06, 0.005), (-0.04, 0.005)], 0.034, 'metal', 0, 0.003)  # frame
    cyl(0.026, 0.05, (0, 0.03, 0.035), 'metal', verts=6)                                               # cylinder
    for i in range(6):
        a = i / 6 * math.tau
        box((0.004, 0.044, 0.008), (math.sin(a) * 0.027, 0.03, 0.035 + math.cos(a) * 0.027), 'grip', 0.001, rot=(0, -math.degrees(a), 0))
    cyl(0.011, 0.17, (0, 0.145, 0.05), 'metal', verts=20)
    box((0.012, 0.17, 0.014), (0, 0.145, 0.066), 'metal', 0.002)                                       # top rib
    box((0.02, 0.14, 0.012), (0, 0.13, 0.034), 'metal', 0.002)                                         # ejector shroud
    box((0.006, 0.012, 0.016), (0, 0.225, 0.078), 'accent', 0.001)
    box((0.008, 0.02, 0.02), (0, -0.045, 0.07), 'metal', 0.002, rot=(-30, 0, 0))                     # hammer
    pistol_grip(y=-0.03, z=-0.035, h=0.1, ang=25, w=0.03); trigger_group(y=0.0, z=0.015)
    accent_strip(-0.035, 0.055, 0.02, 0.0172)
    return dict(muzzle=(0, 0.23, 0.05), sight=(0, -0.035, 0.083), port=(-0.03, 0.03, 0.035))

def build_hornet():  # Hornet: machine pistol with extended mag and foregrip
    profile([(-0.07, 0.07), (0.13, 0.07), (0.135, 0.03), (-0.07, 0.03)], 0.032, 'body', 0, 0.003)
    profile([(-0.06, 0.03), (0.12, 0.03), (0.12, 0.01), (-0.06, 0.01)], 0.03, 'metal', 0, 0.003)
    cyl(0.012, 0.05, (0, 0.16, 0.052), 'metal', verts=20)
    for i in range(3): cyl(0.0125, 0.004, (0, 0.145 + i * 0.012, 0.052), 'grip', verts=20, bevel=0)
    pistol_grip(y=-0.035, z=-0.04, h=0.1, ang=18, w=0.032); trigger_group(y=0.0, z=0.01)
    MODE[0] = 1
    box((0.024, 0.03, 0.12), (0, -0.04, -0.15), 'metal', 0.002, rot=(18, 0, 0))                       # extended mag
    MODE[0] = 0
    box((0.022, 0.026, 0.06), (0, 0.09, -0.02), 'grip', 0.003)                                         # foregrip
    box((0.008, 0.008, 0.008), (0, 0.12, 0.077), 'accent', 0.001)
    accent_strip(-0.05, 0.12, 0.05, 0.0162); accent_strip(-0.05, 0.12, 0.05, -0.0162)
    return dict(muzzle=(0, 0.19, 0.052), sight=(0, -0.06, 0.082))

def build_knife():   # Fang: tanto combat knife, glowing edge
    box((0.022, 0.11, 0.028), (0, -0.045, 0), 'grip', 0.006)                                           # handle
    for i in range(5): box((0.024, 0.006, 0.03), (0, -0.09 + i * 0.02, 0), 'grip', 0.0015)
    box((0.026, 0.015, 0.012), (0, -0.104, 0), 'metal', 0.003)                                         # pommel
    box((0.04, 0.008, 0.014), (0, 0.014, 0), 'metal', 0.002)                                            # guard
    pts = [(0.018, 0.012), (0.17, 0.012), (0.205, 0.0), (0.185, -0.012), (0.018, -0.012)]
    profile(pts, 0.005, 'metal', 0, 0.0008)                                                             # blade (flat in X)
    pts = [(0.04, -0.011), (0.183, -0.011), (0.2, 0.0), (0.195, 0.002), (0.18, -0.008), (0.04, -0.008)]
    profile(pts, 0.0055, 'accent', 0, 0.0004)                                                           # edge glow
    return dict(muzzle=(0, 0.2, 0), sight=(0, 0, 0.05), melee=True)

def build_katana():  # Arc Blade: curved blade, glowing hamon
    box((0.026, 0.24, 0.03), (0, -0.09, 0), 'grip', 0.008)                                             # tsuka
    for i in range(9): box((0.029, 0.008, 0.033), (0, -0.2 + i * 0.026, 0), 'body', 0.002, rot=(0, 0, 0))
    cyl(0.017, 0.022, (0, -0.215, 0), 'metal', verts=16)                                               # kashira
    cyl(0.045, 0.008, (0, 0.035, 0), 'metal', verts=8)                                                 # tsuba
    cyl(0.018, 0.03, (0, 0.055, 0), 'metal', verts=16)                                                 # habaki
    segs = 10; L = 0.72
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        y0, y1 = 0.07 + t0 * L, 0.07 + t1 * L
        c0, c1 = 0.04 * t0 * t0, 0.04 * t1 * t1
        w0 = 0.032 * (1 - 0.35 * t0); w1 = 0.032 * (1 - 0.35 * t1) if i < segs - 1 else 0.004
        pts = [(y0, c0 + w0 / 2), (y1, c1 + w1 / 2), (y1, c1 - w1 / 2), (y0, c0 - w0 / 2)]
        profile(pts, 0.006, 'metal', 0, 0.0006)
        pts = [(y0, c0 - w0 / 2 + 0.003), (y1, c1 - w1 / 2 + 0.003), (y1, c1 - w1 / 2), (y0, c0 - w0 / 2)]
        profile(pts, 0.0066, 'accent', 0, 0.0002)
    return dict(muzzle=(0, 0.79, 0.04), sight=(0, 0, 0.06), melee=True)

def build_hammer():  # Breaker: sledgehammer
    cyl(0.016, 0.62, (0, 0.16, 0), 'grip', verts=16)
    for i in range(6): cyl(0.018, 0.012, (0, -0.1 + i * 0.022, 0), 'body', verts=16)
    box((0.09, 0.11, 0.24), (0, 0.48, 0.0), 'metal', 0.012)                                           # head
    for sz in (-1, 1): box((0.095, 0.09, 0.02), (0, 0.48, sz * 0.125), 'body', 0.004)
    box((0.096, 0.02, 0.18), (0, 0.48, 0.0), 'accent', 0.002)
    return dict(muzzle=(0, 0.55, 0.0), sight=(0, 0, 0.06), melee=True)

WEAPONS = {'rifle': build_rifle, 'smg': build_smg, 'sniper': build_sniper, 'shotgun': build_shotgun, 'lmg': build_lmg, 'dmr': build_dmr,
           'burst': build_burst, 'pistol': build_pistol, 'revolver': build_revolver, 'hornet': build_hornet,
           'knife': build_knife, 'katana': build_katana, 'hammer': build_hammer}

def join(parts, name):
    dg = bpy.context.evaluated_depsgraph_get()
    bmj = bmesh.new(); mats = []
    for o in parts:
        oe = o.evaluated_get(dg); tm = oe.to_mesh()
        tm.transform(o.matrix_world)
        mat = o.data.materials[0]
        if mat not in mats: mats.append(mat)
        n0 = len(bmj.faces)
        bmj.from_mesh(tm)
        bmj.faces.ensure_lookup_table()
        for f in bmj.faces[n0:]: f.material_index = mats.index(mat)
        oe.to_mesh_clear()
    for o in parts: bpy.data.objects.remove(o, do_unlink=True)
    me = bpy.data.meshes.new(name); bmj.to_mesh(me); bmj.free()
    for mt in mats: me.materials.append(mt)
    for poly in me.polygons: poly.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(35))
    except Exception as e: print('sharp', e)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    return o

roots = []
for i, (wid, fn) in enumerate(WEAPONS.items()):
    PARTS.clear(); MAGP.clear(); MODE[0] = 0
    info = fn()
    g = join(PARTS, 'gun_' + wid)
    for nm, key in (('muzzle_', 'muzzle'), ('sight_', 'sight'), ('port_', 'port')):
        if key not in info: continue
        e = bpy.data.objects.new(nm + wid, None); sc.collection.objects.link(e); e.parent = g; e.location = info[key]; e.empty_display_size = 0.02
    if MAGP:
        mg = join(MAGP, 'mag_' + wid)
        # origin at the top centre of the magazine, so the game can slide it out along its own axis
        xs = [v.co for v in mg.data.vertices]
        top = Vector(((min(v.x for v in xs) + max(v.x for v in xs)) / 2, (min(v.y for v in xs) + max(v.y for v in xs)) / 2, max(v.z for v in xs)))
        mg.data.transform(Matrix.Translation(-top)); mg.location = top; mg.parent = g
    g['melee'] = bool(info.get('melee'))
    roots.append(g)
# lay them out in a grid for viewing (export resets to origin per object anyway since each is a root)
for i, g in enumerate(roots): g.location = ((i % 5) * 0.0, 0, 0)
bpy.ops.wm.save_mainfile()
stats = {g.name: (len(g.data.polygons), tuple(round(v, 3) for v in g.dimensions)) for g in roots}
print(stats)

def export():
    for g in roots: g.location = (0, 0, 0)
    bpy.ops.object.select_all(action='DESELECT')
    for g in roots:
        g.select_set(True)
        for c in g.children: c.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'guns.glb'), export_format='GLB', use_selection=True, export_materials='EXPORT',
                              export_lights=False, export_cameras=False, export_yup=True, export_apply=True, export_extras=True)
    print('exported', os.path.getsize(os.path.join(OUT, 'guns.glb')))
if os.environ.get('WPN_EXPORT'): export()
