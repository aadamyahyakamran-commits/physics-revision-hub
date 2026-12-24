# UVs, bakes and the exported model (run from car_build.py)
import time
S0 = time.time(); TAG = 'lod1' if LOD else 'lod0'
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
# the skin: keep a dense copy, reduce the working one, then borrow the dense one's normals so it still looks smooth
hi = body.copy(); hi.data = body.data.copy(); hi.name = 'BodyHi'; link(hi)
goal = 2600 if LOD else 30000
m = body.modifiers.new('d', 'DECIMATE'); m.ratio = goal / tris(body); apply(body, m); body.data.shade_smooth()
m = body.modifiers.new('n', 'DATA_TRANSFER'); m.object = hi; m.use_loop_data = True; m.data_types_loops = {'CUSTOM_NORMAL'}; m.loop_mapping = 'POLYINTERP_NEAREST'; apply(body, m)
hi.hide_render = True; hi.hide_set(True)
# part ids, so the painter knows what it's painting
PART = {}
def pid(o, name):
    i = PART.setdefault(name, len(PART) + 1); a = o.data.attributes.get('pid') or o.data.attributes.new('pid', 'FLOAT', 'FACE'); a.data.foreach_set('value', [float(i)] * len(o.data.polygons))
O = bpy.data.objects
if LOD:   # far version: no cockpit insides, and everything else cut down hard
    for n in ('Tub', 'Column', 'Dash', 'Gloves', 'Screen', 'SteeringWheel', 'Visor', 'Plank', 'MirrorGlass', 'act'):
        if n in O: O.remove(O[n])
    KEEP = dict(FrontWing=1000, RearWing=700, Floor=700, Halo=260, Suspension=200, Ducts=200, Mirrors=140, Helmet=130, Headrest=90, Suit=110, Details=70, Exhaust=30, RainLight=20, Fin=20, Flap=60)
    for n, g in KEEP.items():
        o = O.get(n)
        if o and tris(o) > g: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = g / tris(o); apply(o, m)
    for o in list(O):
        if o.type == 'MESH' and o.name[:-2] in ('Rim', 'Cover', 'Nut') and tris(o) > 90: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 90 / tris(o); apply(o, m)
for o in list(O):
    if o.type == 'MESH' and o.name != 'BodyHi':
        k = o.name[:-2] if o.name[:-2] in ('Tyre', 'Rim', 'Cover', 'Nut') else o.name; pid(o, k)
        for p in o.data.polygons: pass
def sharp(o, deg=35):
    o.data.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(deg))
    except Exception as e: print('sharp', e)
for o in O:
    if o.type == 'MESH' and o.name not in ('Body', 'BodyHi') and not o.name.startswith('Tyre'): sharp(o, 38)
# ---- bake setup
sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = True
sc.cycles.device = 'GPU'; sc.cycles.use_denoising = False
bmat = bpy.data.materials.new('bake'); bmat.use_nodes = True; nt = bmat.node_tree; nt.nodes.clear()
out_ = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(em.outputs[0], out_.inputs[0]); geo = nt.nodes.new('ShaderNodeNewGeometry'); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'pid'; tx = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tx
def bake_group(name, objs, size, margin=.0035, seps=()):
    for o in objs: o.data.materials.clear(); o.data.materials.append(bmat)
    for o in objs:
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UVMap')
    J = join(objs, name); active(J); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=margin, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=margin, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    res = {}
    for k, src in (('pos', geo.outputs['Position']), ('nrm', geo.outputs['Normal']), ('pid', at.outputs['Fac']), ('ao', None)):
        im = bpy.data.images.new(name + k, size, size, float_buffer=True, alpha=True); im.generated_color = (0, 0, 0, 0); tx.image = im
        for l in list(em.inputs[0].links): nt.links.remove(l)
        if src: nt.links.new(src, em.inputs[0])
        active(J); sc.cycles.samples = 1 if src else 160
        if src: bpy.ops.object.bake(type='EMIT', margin=0, use_clear=True)
        else:
            w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = .55; bpy.ops.object.bake(type='AO', margin=0, use_clear=True)
        a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4); res[k] = a[..., :3].astype(np.float16) if src and k != 'pid' else a[..., 0].astype(np.float16)
        if k == 'pos': res['hit'] = a[..., 3] > .5
        bpy.data.images.remove(im)
    np.savez_compressed(os.path.join(OUT, f'{TAG}_{name}.npz'), **res); print('baked', name, round(time.time() - S0, 1), 's', tris(J), 'tris')
    return J
for o in O:
    if o.type == 'MESH' and o.name[-2:] not in ('FL', 'RL', 'RR'): print('part', o.name, tris(o))
def split(J, names):   # pull parts back out of the joined mesh by part id
    out = {}
    for n in names:
        active(J); bpy.ops.object.mode_set(mode='EDIT'); bm = bmesh.from_edit_mesh(J.data); la = bm.faces.layers.float['pid']; i = PART[n]
        for f in bm.faces: f.select_set(abs(f[la] - i) < .1)
        bmesh.update_edit_mesh(J.data); before = set(O); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT'); o = (set(O) - before).pop(); o.name = n; o.data.name = n; out[n] = o
    return out
# ---- a soft contact shadow under the car
def blob():
    p = mesh('ShadowPlane', [(-1.6, -3.4, .001), (1.6, -3.4, .001), (1.6, 3.6, .001), (-1.6, 3.6, .001)], [(0, 1, 2, 3)], False); p.data.materials.append(bmat); u = p.data.uv_layers.new(name='UVMap')
    for l, c in zip(u.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = c
    im = bpy.data.images.new('sh', 256, 512, float_buffer=True); tx.image = im; active(p); sc.cycles.samples = 400
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 1.6; bpy.ops.object.bake(type='AO', margin=0, use_clear=True); a = np.empty(256 * 512 * 4, np.float32); im.pixels.foreach_get(a); np.save(os.path.join(OUT, 'shadow.npy'), a.reshape(512, 256, 4)[..., 0]); O.remove(p)
# steering wheel and flap: note where they pivot, then work in place
piv = {n: O[n].matrix_world.copy() for n in ('Flap', 'SteeringWheel', 'Screen') if n in O}
for n in piv: active(O[n]); bpy.ops.object.transform_apply(location=True, rotation=True)
if not LOD: blob()
wheels = {n: O['Wheel' + n] for n in ('FR', 'RR')}
drop = [o for o in O if o.type == 'MESH' and o.name[-2:] in ('FL', 'RL')]
stat = [o for o in O if o.type == 'MESH' and o.name not in ('BodyHi',) and o.parent is None]
car = bake_group('Car', stat, 1024 if LOD else 2048, .0025)
sp = split(car, ['Flap', 'SteeringWheel', 'Screen', 'RainLight', 'Visor'] if not LOD else ['RainLight'])
for n, o in sp.items():
    if n in piv:
        M_ = piv[n]; o.data.transform(M_.inverted()); o.matrix_world = M_
for o in drop: O.remove(o)
# both wheels share one texture. They're moved apart so the painter can tell front (z+) from rear
ws = []
for n in ('FR', 'RR'):
    for k in ('Tyre', 'Rim', 'Cover', 'Nut'):
        o = O[k + n]; o.parent = None; o.matrix_world = Matrix.Translation((0, 0, 1 if n == 'FR' else -1)); active(o); bpy.ops.object.transform_apply(location=True); ws.append(o)
W_ = bake_group('Wheels', ws, 512 if LOD else 1024, .004)
active(W_); bpy.ops.object.mode_set(mode='EDIT'); bm = bmesh.from_edit_mesh(W_.data)
for f in bm.faces: f.select_set(f.calc_center_median().z < 0)
bmesh.update_edit_mesh(W_.data); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT'); rear = [o for o in O if o.type == 'MESH' and o.name.startswith('Wheels') and o != W_][0]
W_.name = 'WheelF'; rear.name = 'WheelR'; W_.data.transform(Matrix.Translation((0, 0, -1))); rear.data.transform(Matrix.Translation((0, 0, 1)))
for o in list(O):
    if o.name == 'BodyHi' or o.type == 'EMPTY': O.remove(o)
for o in O:
    if o.type == 'MESH':
        a = o.data.attributes.get('pid')
        if a: o.data.attributes.remove(a)
        o.data.materials.clear(); o.data.name = o.name; print('out', o.name, tris(o))
import json
json.dump(dict(parts=PART, FA=FA, RA=RA, XF=XF, XR=XR, R=R_F, WF=WF, WR=WR, steer=list(piv['SteeringWheel'].translation) if not LOD else 0, flap=list(piv['Flap'].translation)), open(os.path.join(OUT, f'{TAG}.json'), 'w'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{TAG}.glb'), export_format='GLB', export_yup=True, export_materials='NONE', export_normals=True, export_tangents=False, export_apply=False, export_animations=False)
print('done', round(time.time() - S0, 1), 's', os.path.getsize(os.path.join(OUT, f'{TAG}.glb')))
