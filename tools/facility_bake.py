# Bakes the FACILITY lightmap (diffuse direct + indirect, no albedo) and exports the GLB.
import bpy, os, time, json
import numpy as np
NAME = os.environ.get('FAC_NAME', 'facility')
P = os.path.join(r"C:\Users\aadam\Desktop\physics-revision-hub\_to_delete", NAME)
LM_SIZE = int(os.environ.get('FAC_LM', '2048'))
SAMPLES = int(os.environ.get('FAC_SPP', '512'))
sc = bpy.context.scene
static = bpy.data.objects['Static']; me = static.data
img = bpy.data.images.get('LM')
if img and (img.size[0] != LM_SIZE): bpy.data.images.remove(img); img = None
if not img: img = bpy.data.images.new('LM', LM_SIZE, LM_SIZE, float_buffer=True, alpha=False)
for m in me.materials:
    nt = m.node_tree
    n = nt.nodes.get('LMTex') or nt.nodes.new('ShaderNodeTexImage')
    n.name = 'LMTex'; n.image = img
    nt.nodes.active = n
sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'
sc.cycles.samples = SAMPLES; sc.cycles.use_adaptive_sampling = False
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 5
sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'
bpy.ops.object.select_all(action='DESELECT'); static.select_set(True); bpy.context.view_layer.objects.active = static
t0 = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='LM', use_clear=True, margin=6)
print('bake', round(time.time() - t0, 1), 's')

px = np.array(img.pixels[:], dtype=np.float32).reshape(LM_SIZE, LM_SIZE, 4)[..., :3]
lum = px.mean(axis=2)
nz = lum[lum > 1e-4]
S = float(np.percentile(nz, 99.7)) if nz.size else 1.0
enc = np.clip(px / S, 0, 1)
a = 0.055
srgb = np.where(enc <= 0.0031308, enc * 12.92, (1 + a) * np.power(enc, 1 / 2.4) - a)
out = bpy.data.images.get('LM8') or bpy.data.images.new('LM8', LM_SIZE, LM_SIZE, alpha=False)
if out.size[0] != LM_SIZE: out.scale(LM_SIZE, LM_SIZE)
out.colorspace_settings.name = 'Non-Color'
rgba = np.concatenate([srgb, np.ones((LM_SIZE, LM_SIZE, 1), np.float32)], axis=2)
out.pixels[:] = rgba.ravel()
out.filepath_raw = os.path.join(P, NAME + '_lm.png'); out.file_format = 'PNG'; out.save()
img.filepath_raw = os.path.join(P, NAME + '_lm.exr'); img.file_format = 'OPEN_EXR'; img.save()
json.dump({'scale': S, 'size': LM_SIZE, 'spp': SAMPLES}, open(os.path.join(P, NAME + '_lm.json'), 'w'))
print('lightmap scale', S, 'median', float(np.median(nz)))

# export
for m in me.materials:
    n = m.node_tree.nodes.get('LMTex')
    if n: m.node_tree.nodes.remove(n)
bpy.ops.object.select_all(action='DESELECT')
for n in ('Static', 'Emit'): bpy.data.objects[n].select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(P, NAME + '.glb'), export_format='GLB', use_selection=True, export_texcoords=True, export_normals=True,
                          export_materials='EXPORT', export_lights=False, export_cameras=False, export_yup=True, export_apply=True)
bpy.ops.wm.save_mainfile()
print('exported', os.path.getsize(os.path.join(P, NAME + '.glb')))
