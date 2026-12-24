# What each agent wears. Original designs.
def zipz(c, inner, w=.030, z0=0, z1=9): i = hexc(inner); return lambda p, n: (i if abs(p.x) < w and n.y < -.1 and z0 < p.z < z1 else None)
def band(z, h, c): return lambda p, n: hexc(c) if abs(p.z - z) < h else None
def both(*fs):
    def g(p, n):
        for f in fs:
            r = f(p, n)
            if r: return r
    return g
fr = lambda b, z, x=0: min(v[1] for v in b.V if abs(v[2] - z) < .02 and abs(v[0] - x) < .03)
bk = lambda b, z, x=0: max(v[1] for v in b.V if abs(v[2] - z) < .02 and abs(v[0] - x) < .03)

def volt(K):      # duelist: cropped lime bomber, teal space buns, goggles
    b = K.b; head(K, K.spec); hair(K, 'Hair_Buns', '#17c3c9', 1100, '#0a6f8f')
    pants(K, '#23262f', '#2e323d', .024, .15, stripe='#c9f227', folds=.012); hz = b.J['spine_02'][2] - .015
    tummy(K, b.J['spine_01'][2] - .03, hz + .05, '#15171d'); nz = b.J['neck_01'][2]
    top(K, '#c9f227', 1.0, .030, hz, both(zipz(None, '#15171d', .040), lambda p, n: hexc('#15171d') if abs(p.x) > arm_x(b) + .02 and abs(p.x) < arm_x(b) + .055 else None), .014, cuff='#23262f', slices=[((s * .040, 0, 0), (1, 0, 0)) for s in (1, -1)] + [((s * (arm_x(b) + q), 0, 0), (1, 0, 0)) for s in (1, -1) for q in (.02, .055)], sthick=.026)
    K.add(ring((0, b.J['neck_01'][1] - .012, nz - .012), .078, .021, (.30, 0, 0), (1.0, 1.02, 1.5)), one('spine_03'), surf(hexc('#23262f'), .2), 'collar')
    glove(K, '#23262f', .02, fingerless=True); boots(K, '#f4f5f7', '#c9f227', '#23262f', .17, '#23262f', 1.08, '#17c3c9'); belt(K, '#15171d', '#c9f227', pouches=[(1.35, 1, '#23262f')])
    H = b.J['Head']; y = fr(b, H[2] + .13); g = both; K.add(ring((0, H[1] + .008, H[2] + .150), .093, .010, (-.18, 0, 0), (.93, 1.10, 1.9), 26, 6), one('Head'), surf(hexc('#23262f'), .2), 'strap')
    for s in (1, -1): K.add(ball((s * .040, y - .012, H[2] + .142), .031, (1.12, .55, .92), (.25, 0, s * .22)), one('Head'), surf(hexc('#c9f227'), .5), 'rim'); K.add(ball((s * .040, y - .022, H[2] + .141), .026, (1.10, .52, .88), (.25, 0, s * .22)), one('Head'), surf(hexc('#ff8a1f'), 1, .10), 'lens')
def wraith(K):      # controller: hooded violet coat, half mask, lit eyes
    b = K.b; head(K, K.spec); H = b.J['Head']; nz = b.J['neck_01'][2]; hip = b.J['thigh_l'][2]
    pants(K, '#1d1830', '#2a2344', .012, .25, stripe=None, folds=.009, pocket=False)
    top(K, '#4a2f9e', 1.0, .024, hip - .02, both(zipz(None, '#17122a', .055), lambda p, n: hexc('#8d6bff') if abs(abs(p.x) - .062) < .008 and n.y < -.1 and p.z < nz else None), .014, cuff='#8d6bff', slices=[((s * q, 0, 0), (1, 0, 0)) for s in (1, -1) for q in (.054, .070)], smooth=12)
    # coat tails: a flared skirt with folds, open at the front
    zt = b.J['spine_01'][2] - .005; bm = bmesh.new(); nA, nZ = 30, 7; J0 = b.J['pelvis']; L = []
    for k in range(nZ):
        t = k / (nZ - 1); z = zt - .34 * t; ro = []
        for a in range(nA + 1): th = -math.pi / 2 + .42 + (2 * math.pi - .84) * a / nA; f = 1 + (.10 * t * math.sin(a * 1.9 + .6)); ro.append(bm.verts.new((math.cos(th) * (.190 + .110 * t) * f, J0[1] - .010 + math.sin(th) * (.150 + .120 * t) * f, z)))
        L.append(ro)
    for k in range(nZ - 1):
        for a in range(nA): bm.faces.new((L[k][a], L[k][a + 1], L[k + 1][a + 1], L[k + 1][a]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.normal_update()
    if sum(f.normal.dot(Vector((f.calc_center_median().x, f.calc_center_median().y - J0[1], 0))) for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update(); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.014)
    K.add(bm, lambda V, bm: np.stack([np.eye(NB)[BI['pelvis']] * (1 - .65 * sm(hip, hip - .3, v[2])) + (np.eye(NB)[BI['thigh_l']] * sm(-.10, .10, v[0]) + np.eye(NB)[BI['thigh_r']] * (1 - sm(-.10, .10, v[0]))) * .65 * sm(hip, hip - .3, v[2]) for v in V]), lambda f: surf(hexc('#8d6bff') if f.calc_center_median().z < zt - .30 else tuple(x * (.70 + .5 * sm(zt - .34, zt, f.calc_center_median().z)) for x in hexc('#4a2f9e')), .2), 'skirt')
    # hood: a shell over the skull, open at the face, sitting on a thick cowl
    c = Vector((0, H[1] + .020, H[2] + .085)); bm = ball(c, .135, (.98, 1.12, 1.18), (0, 0, 0), 26, 18)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < c.y - .055 and abs(v.co.x) < .092 - .25 * max(0, v.co.z - c.z - .04) and v.co.z < c.z + .115], context='VERTS')
    for v in bm.verts:
        if v.co.y > c.y + .03: v.co.y += .035 * sm(c.z + .15, c.z - .05, v.co.z)
        if v.co.z < c.z - .06: v.co.x *= 1.12
        if v.co.y < c.y - .03 and v.co.z > c.z: v.co.y -= .018
    bm.normal_update(); be = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=be); [setattr(v, 'co', v.co + (c - v.co) * .10) for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]
    K.add(bm, one('Head'), lambda f: surf(hexc('#0d0a18') if (f.calc_center_median() - c).length < .118 else hexc('#4a2f9e'), .2), 'hood')
    K.add(ring((0, b.J['neck_01'][1] - .005, nz - .004), .100, .034, (.18, 0, 0), (1.10, 1.05, 1.1)), one('spine_03'), surf(hexc('#3a2482'), .2), 'cowl')
    y = fr(b, H[2] + .03); K.add(ball((0, y + .062, H[2] + .030), .082, (.90, 1.0, .72), (.10, 0, 0), 18, 12), one('Head'), surf(hexc('#1b1530'), .5), 'mask')
    for s in (1, -1): K.add(rbox((s * .030, y - .010, H[2] + .030), (.028, .012, .010), .004, (0, s * .35, 0)), one('Head'), surf(hexc('#b59bff'), .8, .55), 'vent'); K.add(ball((s * .0335, fr(b, H[2] + .085) + .021, H[2] + .083), .0165, (1, .6, .55)), one('Head'), surf(hexc('#d9c8ff'), .9, .8), 'glow')
    glove(K, '#17122a', .10); boots(K, '#231c3d', '#8d6bff', None, .30, '#8d6bff'); belt(K, '#17122a', '#b59bff', b.J['spine_01'][2] + .01, [(-1.2, 1, '#2a2344'), (1.2, .8, '#2a2344')])
def bastion(K):      # sentinel: heavy armour, beard, big pads
    b = K.b; head(K, K.spec); H = b.J['Head']; nz = b.J['neck_01'][2]; hair(K, 'Hair_Buzzed', '#1c1310', 420); hair(K, 'Hair_Beard', '#1c1310', 480)
    pants(K, '#27364d', '#31445f', .016, .22, folds=.010); ux = arm_x(b); hz = b.J['spine_01'][2] - .03
    top(K, '#1b2434', .52, .012, hz, None, .008, sthick=.014, cuff='#27364d', name='shirt'); bare(K, ux + (abs(b.J['hand_l'][0]) - ux) * .48, abs(b.J['hand_l'][0]) - .015)
    # plate carrier: the torso again, thicker and blockier
    bm = region(b, lambda i, v: b.J['spine_01'][2] - .02 < v[2] < nz and abs(v[0]) < ux and headw(b, i) < .2, [((0, 0, b.J['spine_01'][2] + .015), (0, 0, -1)), ((0, 0, nz - .055), (0, 0, 1)), ((ux - .040, 0, b.J['upperarm_l'][2]), (1, 0, .35)), ((-ux + .040, 0, b.J['upperarm_l'][2]), (-1, 0, .35))], 16, .042, 700, .030); slice_(bm, [((0, 0, b.J['spine_02'][2] + .03), (0, 0, 1)), ((0, 0, b.J['spine_02'][2] + .055), (0, 0, 1))]); zz = b.J['spine_02'][2]
    K.add(bm, near(b), lambda f: surf(hexc('#19b8e6') if zz + .03 < f.calc_center_median().z < zz + .055 else hexc('#e9eef5') if f.calc_center_median().z > zz + .055 else hexc('#3a4a63'), .45), 'vest')
    yf = fr(b, b.J['spine_03'][2] + .02) - .060; K.add(rbox((0, yf - .002, b.J['spine_03'][2] + .045), (.085, .022, .070), .014), one('spine_03'), surf(hexc('#19b8e6'), .8, .35), 'core')
    for s in (1, -1):
        n = 'l' if s > 0 else 'r'; A = b.J['upperarm_' + n]; K.add(ball((A[0] + s * .045, A[1], A[2] + .030), .105, (1.05, 1.05, .86), (0, s * .18, 0), 18, 12), one('upperarm_' + n), lambda f, z=A[2]: surf(hexc('#e9eef5') if f.calc_center_median().z > z + .005 else hexc('#3a4a63'), .5), 'pad'); K.add(ring((A[0] + s * .050, A[1], A[2] + .012), .112, .011, (0, s * .18, 0), (1.04, 1.04, 1)), one('upperarm_' + n), surf(hexc('#19b8e6'), .6), 'padrim')
        k = b.J['calf_' + n]; K.add(rbox((k[0], k[1] - .080, k[2] + .005), (.115, .050, .150), .026, (.06, 0, 0), 3), one('calf_' + n), surf(hexc('#e9eef5'), .45), 'knee'); K.add(rbox((k[0], k[1] - .104, k[2] + .005), (.055, .016, .080), .008, (.06, 0, 0)), one('calf_' + n), surf(hexc('#19b8e6'), .6), 'kneemark')
        L = b.J['lowerarm_' + n]; hx = b.J['hand_' + n]; m = L * .42 + hx * .58; K.add(loft([[(m[0] + s * t, m[1] + math.cos(q / 14 * 6.283) * r * 1.08, m[2] + math.sin(q / 14 * 6.283) * r) for q in range(14)] for t, r in ((-.085, .058), (-.075, .066), (.05, .056), (.075, .050), (.078, .040))]), one('lowerarm_' + n), lambda f: surf(hexc('#3a4a63') if abs(f.normal.x) > .5 else hexc('#e9eef5'), .45), 'bracer')
    glove(K, '#1b2434', .0); boots(K, '#1b2434', '#3a4a63', '#e9eef5', .27, '#19b8e6', 1.14); belt(K, '#151b27', '#19b8e6', pouches=[(1.0, 1.1, '#31445f'), (-1.0, 1.1, '#31445f'), (2.2, 1, '#31445f')])
    K.add(rbox((0, bk(b, b.J['spine_02'][2] + .04) + .100, b.J['spine_02'][2] + .070), (.27, .115, .31), .035, (0, 0, 0), 3), one('spine_02'), surf(hexc('#3a4a63'), .35), 'pack'); [K.add(rbox((s * .075, bk(b, b.J['spine_02'][2] + .04) + .160, b.J['spine_02'][2] + .070), (.045, .030, .22), .013), one('spine_02'), surf(hexc('#19b8e6'), .8, .30), 'cell') for s in (1, -1)]
def hawk(K):      # initiator: orange flight jacket, shearling collar, scarf
    b = K.b; head(K, K.spec); H = b.J['Head']; nz = b.J['neck_01'][2]; hair(K, 'Hair_SimpleParted', '#5a3417', 760, '#3a2010'); hz = b.J['spine_01'][2] - .055
    pants(K, '#8a7350', '#9b845e', .018, .21, folds=.012)
    top(K, '#f07a1c', 1.0, .028, hz, both(zipz(None, '#f3e6cf', .046), lambda p, n: hexc('#b4540f') if abs(p.x) > arm_x(b) + .10 and abs(p.x) < arm_x(b) + .16 else None), .013, cuff='#5b3a22', slices=[((s * .046, 0, 0), (1, 0, 0)) for s in (1, -1)] + [((s * (arm_x(b) + q), 0, 0), (1, 0, 0)) for s in (1, -1) for q in (.10, .16)], sthick=.022)
    bm = ring((0, b.J['neck_01'][1] - .010, nz + .004), .094, .036, (.26, 0, 0), (1.14, 1.10, 1.15), 34, 12); bm.normal_update()      # wool collar
    for v in bm.verts: v.co += v.normal * .013 * noise.noise(v.co * 46)
    K.add(bm, one('spine_03'), lambda f: surf(tuple(x * (.86 + .22 * noise.noise(f.calc_center_median() * 46)) for x in hexc('#f6ead4')), .1), 'wool')
    K.add(ring((0, b.J['neck_01'][1] - .012, nz + .028), .066, .021, (.15, 0, 0), (1.05, 1.1, 1.2)), one('neck_01'), surf(hexc('#1f8a8a'), .15), 'scarf')
    glove(K, '#5b3a22', .03); boots(K, '#5b3a22', '#2a1c12', None, .26, '#f3e6cf', 1.05); belt(K, '#3a2616', '#ffc64a', hz + .03, [(1.15, 1.1, '#5b3a22'), (-1.15, 1, '#5b3a22')])
    # goggles pushed up on the hair, headset
    K.add(ring((0, H[1] + .008, H[2] + .150), .098, .011, (-.10, 0, 0), (.92, 1.08, 1.7), 26, 6), one('Head'), surf(hexc('#3a2616'), .2), 'strap'); y = fr(b, H[2] + .13)
    for s in (1, -1): K.add(ball((s * .040, y - .020, H[2] + .150), .031, (1.1, .6, .9), (.35, 0, s * .2)), one('Head'), surf(hexc('#ffc64a'), .7), 'rim'); K.add(ball((s * .040, y - .031, H[2] + .150), .026, (1.08, .55, .86), (.35, 0, s * .2)), one('Head'), surf(hexc('#2bd0d6'), 1, .08), 'lens')
    z = b.J['spine_02'][2] + .06; yb = bk(b, z) + .085; K.add(rbox((0, yb, z), (.24, .10, .27), .04, (0, 0, 0), 3), one('spine_02'), surf(hexc('#6e5a3a'), .2), 'pack'); K.add(rbox((0, yb + .045, z - .045), (.17, .05, .11), .018), one('spine_02'), surf(hexc('#8a7350'), .2), 'packp'); K.add(loft([[(x, yb + math.cos(q / 12 * 6.283) * .047, z + .175 + math.sin(q / 12 * 6.283) * .047) for q in range(12)] for x in (-.15, .15)]), one('spine_02'), lambda f: surf(hexc('#f07a1c') if abs(f.normal.x) < .5 else hexc('#b4540f'), .15), 'roll')
def pulse(K):      # support: white and mint medic hoodie, headphones, pink hair
    b = K.b; head(K, K.spec); H = b.J['Head']; nz = b.J['neck_01'][2]; hair(K, 'Hair_Long', '#ff8fc0', 1100, '#d94c92'); ux = arm_x(b); hz = b.J['spine_01'][2] - .10
    pants(K, '#17403a', '#1d5148', .007, .15, folds=.004, pocket=False, stripe='#4ff0b0', tight=.7)
    top(K, '#f3f6f7', 1.0, .028, hz, lambda p, n: hexc('#35d79a') if p.z > nz - .115 - .25 * max(0, abs(p.x) - .08) and abs(p.x) < ux + .10 else None, .012, cuff='#35d79a', slices=[((0, 0, nz - .115), (.0, 0, 1)), ((ux + .10, 0, 0), (1, 0, 0)), ((-ux - .10, 0, 0), (1, 0, 0))], sthick=.030)
    y = fr(b, b.J['spine_03'][2] + .01) - .040; [K.add(rbox((.062, y + .008, b.J['spine_03'][2] - .055), s, .004), one('spine_03'), surf(hexc('#35d79a'), .3, .2), 'cross') for s in ((.046, .012, .016), (.016, .012, .046))]
    yb = bk(b, nz - .06); K.add(ball((0, yb + .035, nz - .045), .085, (1.25, .62, .72), (.4, 0, 0), 16, 10), one('spine_03'), surf(hexc('#e3e9ea'), .15), 'hoodback'); K.add(ring((0, b.J['neck_01'][1] - .006, nz - .010), .084, .024, (.34, 0, 0), (1.05, 1.05, 1.2)), one('spine_03'), surf(hexc('#f3f6f7'), .15), 'collar')
    K.add(ring((0, H[1] + .012, H[2] + .100), .112, .012, (math.pi / 2, 0, 0), (.96, 1.12, 1.6), 22, 6, .5), one('Head'), surf(hexc('#17403a'), .5), 'band')
    for s in (1, -1): K.add(rbox((s * .106, H[1] + .012, H[2] + .078), (.036, .072, .082), .017, (0, 0, 0), 3), one('Head'), surf(hexc('#f3f6f7'), .6), 'can'); K.add(rbox((s * .125, H[1] + .012, H[2] + .078), (.010, .042, .050), .005), one('Head'), surf(hexc('#4ff0b0'), .8, .5), 'canlight')
    glove(K, '#17403a', .0, fingerless=True); boots(K, '#f3f6f7', '#35d79a', None, .16, '#17403a', 1.08, '#ff8fc0')
    [K.add(rbox((s * (abs(b.J['thigh_l'][0]) + .092), b.J['thigh_l'][1], b.J['thigh_l'][2] - .19), (.042, .10, .13), .014, (0, s * .1, 0)), one('thigh_l' if s > 0 else 'thigh_r'), surf(hexc('#f3f6f7'), .3), 'kit') for s in (1,)]; K.add(ring((b.J['thigh_l'][0] + .012, b.J['thigh_l'][1], b.J['thigh_l'][2] - .19), .096, .010, (0, .08, 0), (1, 1.05, 2.0)), one('thigh_l'), surf(hexc('#35d79a'), .3), 'thighstrap')
def blaze(K):      # duelist: red sleeveless combat top, flame trousers, orange crop
    b = K.b; head(K, K.spec); H = b.J['Head']; nz = b.J['neck_01'][2]; hair(K, 'Hair_BuzzedFemale', '#ff7a1a', 460, '#ffb52e'); hz = b.J['spine_02'][2] - .02; ux = arm_x(b)
    for a, (dy, h, l) in enumerate([(-.075, .055, .050), (-.045, .078, .052), (-.010, .086, .054), (.028, .080, .052), (.062, .062, .048)]):      # swept spikes down the middle
        for s in (-1, 0, 1): c = Vector((s * .026, H[1] + dy + .012, H[2] + .165 - abs(dy) * .30 - abs(s) * .012)); K.add(loft([[(c.x + s * .016 * t + math.cos(q / 7 * 6.283) * l * .52 * w, c.y + .055 * t * t + math.sin(q / 7 * 6.283) * l * .8 * w, c.z + h * t) for q in range(7)] for t, w in ((0, 1), (.4, .85), (.75, .5), (1, .08))]), one('Head'), lambda f, z=c.z, h=h: surf(mixc(hexc('#e8420f'), hexc('#ffc23a'), sm(z, z + h, f.calc_center_median().z)), .3), 'spike')
    def fl(p, c): t = p.z - .33 - .14 * (abs(math.sin(math.atan2(p.y - .03, abs(p.x) - abs(b.J['thigh_l'][0])) * 3.0)) + .3 * math.sin(p.z * 40)); return hexc('#ffb52e') if t < 0 else hexc('#ff5a1a') if t < .055 else c
    pants(K, '#1f1a20', '#2a222b', .018, .262, folds=.012, pattern=fl, tris=1700, pocket=False)
    tummy(K, b.J['spine_01'][2] - .03, hz + .05, K.skin); K.P[-1]['C'][:, :3] *= 1.0
    top(K, '#d9252f', 0, .016, hz, lambda p, n: hexc('#1f1a20') if abs(p.x) > ux - .05 or abs(p.z - (nz - .10)) < .014 and n.y < 0 else None, .004, slices=[((s * (ux - .05), 0, 0), (1, 0, 0)) for s in (1, -1)] + [((0, 0, nz - .10 + q), (0, 0, 1)) for q in (.014, -.014)], neck=.25); bare(K, ux - .05, abs(b.J['hand_l'][0]) - .10, 700)
    K.add(ring((0, b.J['neck_01'][1] - .008, nz + .000), .064, .022, (.28, 0, 0), (1.04, 1.08, 1.5)), one('neck_01'), surf(hexc('#d9252f'), .2), 'collar')
    for s in (1, -1):
        n = 'l' if s > 0 else 'r'; A = b.J['upperarm_' + n]; L = b.J['lowerarm_' + n]; m = A * .45 + L * .55; K.add(loft([[(m[0] + t, m[1] + math.cos(q / 12 * 6.283) * .054, m[2] + math.sin(q / 12 * 6.283) * .054) for q in range(12)] for t in (-.018, .018)]), one('upperarm_' + n), surf(hexc('#ffb52e'), .5), 'armband')
        A2 = A + np.array([s * .035, 0, .025]); 
        if s > 0: K.add(ball(A2, .088, (1.05, 1.08, .8), (0, .2, 0), 16, 10), one('upperarm_' + n), lambda f, z=A2[2]: surf(hexc('#1f1a20') if f.calc_center_median().z < z + .01 else hexc('#ff5a1a'), .5), 'pad')
    glove(K, '#1f1a20', .10); boots(K, '#1f1a20', '#ff5a1a', '#d9252f', .28, '#ffb52e', 1.06); belt(K, '#2a222b', '#ffb52e', pouches=[(1.2, 1, '#d9252f')])
SPECS = [
    dict(id='volt', sex='Female', skin='#c98d63', hair='#0a6f8f', brow='#0a5f7a', iris='#1fa86a', f=volt), dict(id='wraith', sex='Male', skin='#b98a6e', hair='#1a1426', iris='#a78bff', headtris=900, f=wraith), dict(id='bastion', sex='Male', skin='#7a4a30', hair='#1c1310', iris='#4a2c18', f=bastion),
    dict(id='hawk', sex='Male', skin='#e2ab84', hair='#4a2a12', iris='#2f7fae', f=hawk), dict(id='pulse', sex='Female', skin='#f0c4a4', hair='#d94c92', brow='#c4407f', iris='#2ba884', f=pulse), dict(id='blaze', sex='Female', skin='#8a5638', hair='#e8420f', brow='#c23a10', iris='#d9862a', f=blaze)]
os.makedirs(OUT, exist_ok=True); shots = []
for sp in SPECS:
    if ONLY and sp['id'] not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); K = Kit(body(sp['sex'])); K.spec = sp; K.skin = sp['skin']; sp['f'](K); shots.append(finish(K, sp, OUT))
if VIEW: view(shots, OUT + '/front.png'); view(shots, OUT + '/back.png', math.pi)
