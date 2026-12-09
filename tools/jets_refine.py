# Skyfront jets, second pass: turns the first-pass blocky jets in art/skyfront_jets.blend into
# sharper, more realistic ones.
#  - every flat slab surface (wings, fins, stabilisers, control surfaces, LERX, ventrals) is rebuilt
#    as a real airfoil: rounded leading edge, knife-sharp trailing edge (NACA 00xx thickness)
#  - team colour bands are rebuilt to hug the airfoil of the fin they sit on
#  - lofted bodies get one level of subdivision so the fuselage, radome and nacelles read smooth
#  - new detail: pitot tube, blade antennas, nozzle petals, intake lips, formation lights
# Run inside Blender with art/skyfront_jets.blend open. Saves a backup first.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

ART = r"C:\Users\aadam\Desktop\physics-revision-hub\art"
src = os.path.join(ART, 'skyfront_jets.blend')
bak = os.path.join(ART, 'skyfront_jets_v1.blend')
if not os.path.exists(bak): bpy.ops.wm.save_as_mainfile(filepath=bak, copy=True)

JETS = ['f16', 'mig29', 'su27', 'm2000', 'b2']
def root_of(o):
    while o.parent: o = o.parent
    return o
def jet_objs(j): return [o for o in bpy.data.objects if o.type == 'MESH' and root_of(o).name == j]
def mat(name, col, rough=0.5, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = strength
    return m
M_METAL = bpy.data.materials['Metal']
M_FORM = mat('Formation', (0.6, 1.0, 0.55), 0.4, 0.0, (0.55, 1.0, 0.5), 3.0)
M_DARK = mat('Burnt', (0.06, 0.06, 0.065), 0.45, 0.9)

def naca(u):
    # symmetric thickness distribution normalised to 1 at max (u ~ 0.3), closed trailing edge
    y = 0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4
    return max(0.0, y / 0.15 * (1 - u ** 8))

def slab_info(o):
    """planform points + thickness in local space from a slab (top verts first, then bottom)"""
    vs = [v.co.copy() for v in o.data.vertices]
    top, bot = vs[0::2], vs[1::2]                 # slab() creates each top vertex followed by its bottom twin
    if len(top) != len(bot) or any((t - b).xy.length > 1e-4 for t, b in zip(top, bot)):
        n = len(vs) // 2; top, bot = vs[:n], vs[n:]
        if any((t - b).xy.length > 1e-4 for t, b in zip(top, bot)): return None
    plan = [Vector(((t.x + b.x) / 2, (t.y + b.y) / 2, (t.z + b.z) / 2)) for t, b in zip(top, bot)]
    thick = [abs(t.z - b.z) for t, b in zip(top, bot)]
    return plan, thick

def frame(o):
    """chord axis (towards the trailing edge) and span axis in the slab's local XY plane"""
    Mi = o.matrix_local.to_3x3().inverted()
    c = (Mi @ Vector((0, -1, 0))); c.z = 0
    if c.length < 0.2:                       # surface edge-on to the flow (shouldn't happen): use local -Y
        c = Vector((0, -1, 0))
    c.normalize()
    s = Vector((0, 0, 1)).cross(c).normalized()
    return c, s

def chord_at(plan, c, s, sv):
    """intersect the line {span = sv} with the planform polygon -> (u_LE, u_TE) along chord axis"""
    hits = []
    n = len(plan)
    for i in range(n):
        a, b = plan[i], plan[(i + 1) % n]
        sa, sb = a.dot(s), b.dot(s)
        if (sa - sv) * (sb - sv) <= 0 and abs(sb - sa) > 1e-9:
            t = (sv - sa) / (sb - sa)
            hits.append((a + (b - a) * t).dot(c))
    if len(hits) < 2: return None
    return min(hits), max(hits)

def thick_at(plan, thick, s, sv):
    # thickness interpolated along the span from the slab's own vertex thicknesses
    pts = sorted(((p.dot(s), t) for p, t in zip(plan, thick)))
    if sv <= pts[0][0]: return pts[0][1]
    for (a, ta), (b, tb) in zip(pts, pts[1:]):
        if a <= sv <= b: return ta + (tb - ta) * ((sv - a) / max(1e-9, b - a))
    return pts[-1][1]

def build_airfoil(o, host=None, extra=0.0, NS=7, NC=18):
    info = slab_info(o)
    if not info: return False
    plan, thick = info
    c, s = frame(o)
    sv = [p.dot(s) for p in plan]
    s0, s1 = min(sv), max(sv)
    if s1 - s0 < 1e-3: return False
    z0 = sum(p.z for p in plan) / len(plan)
    hinfo = None
    if host is not None:
        # the band sits on its host fin: thickness comes from the host's airfoil at the same point
        hplan, hthick = slab_info(host)
        Hm = o.matrix_local.inverted() @ host.matrix_local
        hplan_l = [Hm @ p for p in hplan]
        hinfo = (hplan_l, hthick)
    bm = bmesh.new()
    grid_t, grid_b = [], []
    for i in range(NS):
        f = i / (NS - 1)
        svv = s0 + (s1 - s0) * (0.002 + 0.996 * f)
        ch = chord_at(plan, c, s, svv)
        if not ch: continue
        rt, rb = [], []
        for k in range(NC):
            u = 0.5 - 0.5 * math.cos(math.pi * k / (NC - 1))           # cosine spacing: dense at both edges
            cu = ch[0] + (ch[1] - ch[0]) * u
            P = c * cu + s * svv
            if hinfo:
                hc = chord_at(hinfo[0], c, s, svv)
                if hc:
                    uh = min(1, max(0, (cu - hc[0]) / max(1e-6, hc[1] - hc[0])))
                    tt = thick_at(hinfo[0], hinfo[1], s, svv) * naca(uh) + extra
                else: tt = extra
            else:
                tt = thick_at(plan, thick, s, svv) * naca(u)
            rt.append(bm.verts.new(Vector((P.x, P.y, z0 + tt / 2))))
            rb.append(bm.verts.new(Vector((P.x, P.y, z0 - tt / 2))))
        grid_t.append(rt); grid_b.append(rb)
    if len(grid_t) < 2: bm.free(); return False
    for G, flip in ((grid_t, False), (grid_b, True)):
        for A, B in zip(G, G[1:]):
            for k in range(len(A) - 1):
                q = (A[k], A[k + 1], B[k + 1], B[k])
                bm.faces.new(q[::-1] if flip else q)
    for R in (0, len(grid_t) - 1):   # caps at root and tip
        ring = grid_t[R] + list(reversed(grid_b[R]))
        try: bm.faces.new(ring if R else ring[::-1])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mats = list(o.data.materials)
    me = o.data
    bm.to_mesh(me); bm.free()
    me.materials.clear()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(40))
    except Exception: pass
    return True

def add_obj(name, bm, mats, parent, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.parent = parent
    return ob
def cyl(bm, a, b, r0, r1, n=10, cap=True):
    a, b = Vector(a), Vector(b); ax = (b - a).normalized()
    ref = Vector((0, 0, 1)) if abs(ax.z) < 0.9 else Vector((1, 0, 0))
    u = ax.cross(ref).normalized(); v = ax.cross(u)
    A = [bm.verts.new(a + (u * math.cos(t) + v * math.sin(t)) * r0) for t in [2 * math.pi * i / n for i in range(n)]]
    B = [bm.verts.new(b + (u * math.cos(t) + v * math.sin(t)) * r1) for t in [2 * math.pi * i / n for i in range(n)]]
    for i in range(n):
        j = (i + 1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
    if cap: bm.faces.new(B)
def ray(o, origin, d):
    """ray cast in jet space against an object; returns the hit point in jet space or None"""
    Mi = o.matrix_local.inverted()
    ok, loc, nrm, idx = o.ray_cast(Mi @ Vector(origin), (Mi.to_3x3() @ Vector(d)).normalized())
    return (o.matrix_local @ loc) if ok else None

report = {}
for j in JETS:
    root = bpy.data.objects[j]
    objs = jet_objs(j)
    flat = [o for o in objs if not any(p.use_smooth for p in o.data.polygons) and len(o.data.vertices) >= 8 and len(o.data.polygons) > 1]
    bands = [o for o in flat if 'band' in o.name]
    done = 0
    for o in flat:
        if o in bands: continue
        if build_airfoil(o): done += 1
    for b in bands:
        bc = sum((b.matrix_local @ v.co for v in b.data.vertices), Vector()) / len(b.data.vertices)
        host = None
        for o in flat:
            if o in bands or ('fin' not in o.name and 'wing' not in o.name): continue
            bb = [o.matrix_local @ Vector(c) for c in o.bound_box]
            mn = Vector([min(p[i] for p in bb) for i in range(3)]); mx = Vector([max(p[i] for p in bb) for i in range(3)])
            if all(mn[i] - 0.05 <= bc[i] <= mx[i] + 0.05 for i in range(3)): host = o; break
        if host and build_airfoil(b, host=host, extra=0.012): done += 1
    # lofted bodies: one level of subdivision (applied at export)
    for o in objs:
        if any(p.use_smooth for p in o.data.polygons) and len(o.data.polygons) > 40 and not o.modifiers.get('Sub') and '_msl_' not in o.name:
            m = o.modifiers.new('Sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1
    report[j] = done

    # ---- detail parts
    names = {o.name: o for o in objs}
    body = names.get(j + '_body'); radome = names.get(j + '_radome')
    allv = [o.matrix_local @ v.co for o in objs for v in o.data.vertices]
    ymax = max(v.y for v in allv); ymin = min(v.y for v in allv)
    if radome:
        tip = max((radome.matrix_local @ v.co for v in radome.data.vertices), key=lambda p: p.y)
        bm = bmesh.new(); cyl(bm, tip - Vector((0, 0.05, 0)), tip + Vector((0, 0.95, 0)), 0.03, 0.012, 8)
        cyl(bm, tip + Vector((0, 0.95, 0)), tip + Vector((0, 1.15, 0)), 0.012, 0.004, 6)
        add_obj(j + '_pitot', bm, [M_METAL], root)
    if body and j != 'b2':
        L = ymax - ymin
        for (fy, up, h, ln) in ((0.36, 1, 0.32, 0.38), (0.55, -1, 0.26, 0.3), (0.62, 1, 0.22, 0.26)):
            y = ymax - L * fy
            hit = ray(body, (0, y, up * 8), (0, 0, -up))
            if not hit: continue
            bm = bmesh.new()
            pts = [Vector((-0.012, y + ln / 2, 0)), Vector((0.012, y + ln / 2, 0)), Vector((0.012, y - ln / 2, 0)), Vector((-0.012, y - ln / 2, 0))]
            # swept blade: base on the skin, top raked back
            base = [p + Vector((0, 0, hit.z - up * 0.02)) for p in pts]
            topv = [p + Vector((0, -ln * 0.45, hit.z + up * h)) for p in pts]
            topv = [Vector((t.x, t.y if k < 2 else t.y + ln * 0.35, t.z)) for k, t in enumerate(topv)]
            B = [bm.verts.new(p) for p in base]; T = [bm.verts.new(p) for p in topv]
            for i in range(4):
                k2 = (i + 1) % 4; bm.faces.new((B[i], B[k2], T[k2], T[i]))
            bm.faces.new(T); bm.faces.new(B[::-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            add_obj(j + '_ant%d' % int(fy * 100), bm, [M_METAL], root, smooth=False)
        # formation light strips on both sides of the fuselage behind the cockpit
        y = ymax - L * 0.42
        for side in (-1, 1):
            hit = ray(body, (side * 6, y, 0.25), (-side, 0, 0))
            if not hit: continue
            bm = bmesh.new(); x = hit.x + side * 0.012
            vs = [bm.verts.new(Vector(p)) for p in ((x, y + 0.5, hit.z + 0.05), (x, y - 0.5, hit.z + 0.05), (x, y - 0.5, hit.z), (x, y + 0.5, hit.z))]
            bm.faces.new(vs if side > 0 else vs[::-1])
            add_obj(j + '_form%s' % ('R' if side > 0 else 'L'), bm, [M_FORM], root, smooth=False)
    # nozzle petals: a ring of thin flaps on each exhaust rim
    for o in objs:
        if not ('_nozzle' in o.name): continue
        vs = [o.matrix_local @ v.co for v in o.data.vertices]
        yr = min(v.y for v in vs)
        rim = [v for v in vs if v.y < yr + 0.06]
        cx = sum(v.x for v in rim) / len(rim); cz = sum(v.z for v in rim) / len(rim)
        r = max(math.hypot(v.x - cx, v.z - cz) for v in rim)
        bm = bmesh.new(); n = 16
        for i in range(n):
            a0 = 2 * math.pi * (i + 0.06) / n; a1 = 2 * math.pi * (i + 0.94) / n
            p = [Vector((cx + math.cos(a) * rr, yy, cz + math.sin(a) * rr)) for (a, rr, yy) in ((a0, r * 1.01, yr + 0.02), (a1, r * 1.01, yr + 0.02), (a1, r * 0.93, yr - 0.32), (a0, r * 0.93, yr - 0.32))]
            V = [bm.verts.new(q) for q in p]; bm.faces.new(V)
        add_obj(o.name.replace('_nozzle', '_petals'), bm, [M_DARK], root, smooth=False)
    # intake lips: a thin rounded ring around each intake opening
    for o in objs:
        if not (o.name.endswith('_intake') or o.name.endswith('_intakeL') or o.name.endswith('_intakeR') or o.name.endswith('_nacL') or o.name.endswith('_nacR')): continue
        vs = [o.matrix_local @ v.co for v in o.data.vertices]
        yf = max(v.y for v in vs)
        rim = [v for v in vs if v.y > yf - 0.05]
        if len(rim) < 6: continue
        cx = sum(v.x for v in rim) / len(rim); cz = sum(v.z for v in rim) / len(rim)
        bm = bmesh.new(); n = len(rim)
        rim.sort(key=lambda v: math.atan2(v.z - cz, v.x - cx))
        for i in range(n):
            a, b = rim[i], rim[(i + 1) % n]
            cyl(bm, a, b, 0.035, 0.035, 6, cap=False)
        add_obj(o.name + '_lip', bm, [M_METAL], root)

bpy.ops.wm.save_as_mainfile(filepath=src)
print('airfoils rebuilt', report)
