# Lights the circuit once in Cycles and saves the result as light maps.
#   blender -b -P bake.py -- <workdir> <sky.hdr> <name> [spp]
import bpy, sys, os, json, math, time
import numpy as np
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; W, SKY, NAME = A[0], A[1], A[2]; SPP = int(A[3]) if len(A) > 3 else 256; t0 = time.time()
CFG = json.load(open(W + '/light.json'))[NAME]; SKY = f'{W}/sky_{NAME}.hdr'
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)          # game axes to Blender axes
def mat(name, c, img=None, emit=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = 0
    if c is None:
        a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; nt.links.new(a.outputs['Color'], b.inputs['Base Color']); nt.links.new(a.outputs['Color'], b.inputs['Emission Color']); e = nt.nodes.new('ShaderNodeAttribute'); e.attribute_name = 'emi'; nt.links.new(e.outputs['Fac'], b.inputs['Emission Strength'])
    else: b.inputs['Base Color'].default_value = (*c, 1)
    if img: t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t
    return m
def grid(name, V, F, uv=None, m=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); n = len(F); me.loops.add(n * 4); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32) * 4); me.update(calc_edges=True)
    if uv is not None: u = me.uv_layers.new(name='LM'); u.data.foreach_set('uv', uv.astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    if m: me.materials.append(m)
    me.validate(); return o
def quads(name, P, C, m, uv=None, eps=1.0):
    n = len(P); o = grid(name, B(P).reshape(-1, 3), np.arange(n * 4).reshape(-1, 4), uv, m); me = o.data
    if C is not None and len(me.polygons) == n: a = me.attributes.new('Col', 'FLOAT_COLOR', 'FACE'); a.data.foreach_set('color', np.concatenate([C[:, :3], np.ones((n, 1))], 1).astype(np.float32).ravel()); e = me.attributes.new('emi', 'FLOAT', 'FACE'); e.data.foreach_set('value', (C[:, 3] * eps).astype(np.float32))
    elif C is not None: print('!! faces dropped in', name, n, len(me.polygons))
    return o
img = lambda n, w, h: bpy.data.images.new(n, w, h, float_buffer=True, alpha=False)
R = json.load(open(W + '/ribbon.json')); rb = np.fromfile(W + '/ribbon.f32', np.float32).reshape(R['rows'], R['cols'], 4); V = B(rb[..., :3]).reshape(-1, 3); n, m_ = R['rows'], R['cols']; lat = rb[..., 3]; v01 = (lat - lat[:, :1]) / (lat[:, -1:] - lat[:, :1])
I_R, I_S, I_G = img('ribbon', 4096, 1536), img('solid', 2048, 2048), img('ground', 1024, 1024); F, U = [], []; ST, SL = R['strips'], R['strip']; PADV = .012
for i in range(n - 1):
    s = i // SL; a = (i - s * SL) / SL; b = (i + 1 - s * SL) / SL
    for j in range(m_ - 1): F.append((i * m_ + j, (i + 1) * m_ + j, (i + 1) * m_ + j + 1, i * m_ + j + 1)); f = lambda q, jj: (s + PADV + (1 - 2 * PADV) * v01[q, jj]) / ST; U += [(a, f(i, j)), (b, f(i + 1, j)), (b, f(i + 1, j + 1)), (a, f(i, j + 1))]
rib = grid('ribbon', V, np.array(F), np.array(U), mat('rib', (.075, .075, .078), I_R)); 
z = np.load(W + '/solid.npz'); sol = quads('solid', z['p'], z['c'], mat('sol', None, I_S), z['uv'], 1.6)
g = np.fromfile(W + '/ground.f32', np.float32); nx, nz = int(g[0]), int(g[1]); H = g[5:].reshape(nz, nx); X, Z = np.meshgrid(g[2] + np.arange(nx) * g[4], g[3] + np.arange(nz) * g[4]); V = B(np.stack([X, H, Z], -1)).reshape(-1, 3); q = np.arange((nx - 1) * (nz - 1)); r, c = q // (nx - 1), q % (nx - 1); k = r * nx + c; F = np.stack([k + nx, k + nx + 1, k + 1, k], 1); uu = np.stack([(X - X.min()) / (X.max() - X.min()), 1 - (Z - Z.min()) / (Z.max() - Z.min())], -1).reshape(-1, 2); gnd = grid('ground', V, F, uu[F].reshape(-1, 2), mat('gnd', (.20, .165, .125), I_G))
o = np.load(W + '/other.npz')
for k, cc, e in (('crowd', (.16, .14, .13), 0), ('glass', None, 1.1), ('led', None, 3.0), ('ads', None, 1.5)):
    P, C = o[k + '_p'], o[k + '_c'].copy(); C[:, :3] *= (.25 if k == 'glass' else .45 if k == 'ads' else 1); quads(k, P, C, mat(k, cc), None, e)
J = json.load(open(W + '/bake.json')); mr = J['mar']; wat = grid('water', np.array([(mr['x0'], -mr['z0'], -.75), (mr['x1'], -mr['z0'], -.75), (mr['x1'], -mr['z1'], -.75), (mr['x0'], -mr['z1'], -.75)], np.float32), np.array([[3, 2, 1, 0]]), None, mat('w', (.01, .02, .03)))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(SKY); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0]); mp.inputs['Rotation'].default_value[2] = CFG['rot']; nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = CFG['sky']
if CFG['lamp']:
    for i, (x, y, zz, h, tx, ty, tz) in enumerate(J['mast']):
        l = bpy.data.lights.new('m', 'SPOT'); l.energy = 34000 * CFG['lamp']; l.spot_size = math.radians(118); l.spot_blend = .75; l.shadow_soft_size = .9; l.color = (1, .955, .89); ob = bpy.data.objects.new('m', l); col.objects.link(ob); p = Vector((x, -zz, y + h)); ob.location = p; ob.rotation_euler = (Vector((tx, -tz, ty)) - p).to_track_quat('-Z', 'Y').to_euler()
if CFG['sun']: e_, el, th, *cc = CFG['sun']; l = bpy.data.lights.new('s', 'SUN'); l.energy = e_; l.angle = .014; l.color = cc; ob = bpy.data.objects.new('s', l); col.objects.link(ob); E_ = math.radians(el); ob.rotation_euler = Vector((math.cos(th) * math.cos(E_), math.sin(th) * math.cos(E_), math.sin(E_))).to_track_quat('Z', 'Y').to_euler()
sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = True
sc.cycles.device = 'GPU'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3; sc.cycles.sample_clamp_indirect = 6; sc.render.bake.margin = 3
for ob, im in ((rib, I_R), (sol, I_S), (gnd, I_G)):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=3); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[..., :3]; np.save(f'{W}/lm_{NAME}_{im.name}.npy', a.astype(np.float16)); print('baked', im.name, round(time.time() - t, 1), 's  median', np.round(np.median(a.reshape(-1, 3), 0), 3), 'p99', np.round(np.percentile(a, 99), 2), flush=True)
print('total', round(time.time() - t0, 1), 's')
if 'look' in A:
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); col.objects.link(cam); sc.camera = cam; cam.data.lens = 26; cam.data.clip_end = 5000; sc.render.resolution_x, sc.render.resolution_y = 1280, 640; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = .4
    for i, (a, b) in enumerate((((-140, 3, 4), (200, 2, 0)), ((60, 60, 160), (-120, 0, -10)), ((560, 24, 60), (300, 10, 120)), ((700, 60, 620), (200, 0, 250)))):
        f = lambda q: Vector((q[0], -q[2], q[1])); cam.location = f(a); cam.rotation_euler = (f(b) - f(a)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{W}/look{i}.png'; bpy.ops.render.render(write_still=True)
