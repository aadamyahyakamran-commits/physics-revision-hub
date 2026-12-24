# preview materials and renders (run from car_build.py)
def mat(name, col, rough=.4, metal=0, coat=0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .04
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 6
    return m
M = dict(paint=mat('Paint', (.045, .012, .20), .32, .55, 1), accent=mat('Accent', (.50, 1, .02), .35, 0, 1), carbon=mat('Carbon', (.016, .017, .019), .38, .2, .4), rubber=mat('Rubber', (.018, .018, .019), .82), rim=mat('RimM', (.03, .03, .034), .3, .8), cover=mat('CoverM', (.05, .05, .055), .35, .7), nut=mat('NutM', (.9, .25, .02), .3, 1), glass=mat('Glass', (.02, .02, .03), .03, 1, 1), suit=mat('SuitM', (.05, .03, .12), .85), glove=mat('GloveM', (.4, .9, .03), .8), helmet=mat('HelmetM', (.6, 1, .05), .25, 0, 1), pad=mat('Pad', (.03, .03, .035), .9), light=mat('Light', (.8, .02, .02), .4, 0, 0, (1, .02, .02)), metal=mat('Metal', (.5, .42, .36), .35, 1), screen=mat('ScreenM', (.02, .05, .06), .2, 0, 0, (.1, .6, .7)))
W = dict(Body='paint', FrontWing='carbon', RearWing='carbon', Flap='paint', act='carbon', Floor='carbon', Plank='pad', Halo='carbon', Suspension='carbon', Ducts='carbon', Mirrors='paint', MirrorGlass='glass', Helmet='helmet', Visor='glass', Suit='suit', Gloves='glove', Headrest='pad', SteeringWheel='carbon', Screen='screen', Column='carbon', Dash='carbon', Tub='carbon', Details='carbon', RainLight='light', Exhaust='metal', Fin='paint')
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    k = W.get(o.name) or next((v for p, v in (('Tyre', 'rubber'), ('Rim', 'rim'), ('Cover', 'cover'), ('Nut', 'nut')) if o.name.startswith(p)), 'carbon'); o.data.materials.clear(); o.data.materials.append(M[k])
if PREVIEW:
    sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = True
    sc.cycles.device = 'GPU'; sc.cycles.samples = 96; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(OUT, 'sky.hdr')); nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = 1.1
    g = mesh('Ground', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], False); g.data.materials.append(mat('G', (.07, .07, .075), .55))
    for loc, en, sz in (((4, 3, 5), 500, 2.5), ((-5, -2, 5), 420, 2.5), ((0, -7, 4), 260, 2)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = en; l.size = sz; l.color = (1, .95, .88); o = link(bpy.data.objects.new('a', l)); o.location = loc; o.rotation_euler = (Vector((0, 0, .4)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam = link(bpy.data.objects.new('c', bpy.data.cameras.new('c'))); sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = 1280, 640
    V = dict(f34=((3.6, 5.6, 1.45), (0, .35, .42), 46), side=((7.6, 0, .75), (0, 0, .45), 50), r34=((-3.4, -5.4, 1.7), (0, -.4, .42), 46), top=((.01, .1, 9), (0, .1, 0), 50), cockpit=((1.5, 2.5, 1.55), (0, 0, .68), 60), front=((0, 7, .9), (0, 0, .45), 70))
    want = [v for v in A if v in V] or list(V)
    for k in want:
        a, b, l = V[k]; cam.location = a; cam.data.lens = l; cam.rotation_euler = (Vector(b) - Vector(a)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(OUT, 'pv_%s.png' % k); bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'car.blend'))
