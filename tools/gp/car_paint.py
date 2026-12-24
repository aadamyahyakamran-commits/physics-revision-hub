# Paints the car's textures from the baked position / normal / part maps. The livery is worked out in 3D, so
# stripes run across panel edges without seams. Colours aren't fixed here: the textures say which paint goes
# where and the game mixes in each team's own colours.
#   python car_paint.py <bakedir> <fontdir> <outdir>
import sys, json, os, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
SRC, FONTS, OUT = sys.argv[1:4]
def font(n, s, var=None):
    f = ImageFont.truetype(os.path.join(FONTS, n + '.ttf'), s)
    if var:
        try: f.set_variation_by_axes(var)
        except Exception as e: print(e)
    return f
def text(t, n, var=None, h=256, slant=0, track=0):
    f = font(n, h, var); x = 0; W = sum(f.getbbox(c)[2] + track for c in t) + h; im = Image.new('L', (W, int(h * 1.6)), 0); d = ImageDraw.Draw(im)
    for c in t: d.text((x + 20, 0), c, font=f, fill=255); x += f.getlength(c) + track
    a = np.asarray(im).astype(np.float32) / 255; ys, xs = np.where(a > .1); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    if slant: a = cv2.warpAffine(a, np.float32([[1, -slant, slant * a.shape[0]], [0, 1, 0]]), (int(a.shape[1] + slant * a.shape[0]), a.shape[0]))
    return np.pad(a, 6)
def ip(y, pts): p = sorted(pts); return np.interp(y, [a for a, b in p], [b for a, b in p])
def dilate(img, hit, n=10):   # bleed colours past the edge of each island so mipmaps stay clean
    img = img.copy(); h = hit.astype(np.uint8); k = np.ones((3, 3), np.uint8)
    for _ in range(n):
        g = cv2.dilate(h, k); new = (g > 0) & (h == 0); w = cv2.blur(h.astype(np.float32), (3, 3)); b = cv2.blur(img * h[..., None], (3, 3)) / np.maximum(w, 1e-4)[..., None]; img[new] = b[new]; h = g
    return img
def save(a, path, q=90): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[::-1]).save(path, quality=q, method=6); print(path, os.path.getsize(path))

DEZ = text('DEZMOS', 'Michroma-Regular', slant=.22, track=10); NEW = text('NEWTON', 'KronaOne-Regular', track=6); KEL = text('KELVIN', 'Orbitron', [800], track=16); PAS = text('PASCAL', 'RussoOne-Regular', slant=.2); JOU = text('joule', 'Righteous-Regular'); QUA = text('QUANTA', 'Audiowide-Regular'); OHM = text('OHM+', 'Exo2-Italic', [900])

def car(tag, size):
    z = np.load(f'{SRC}/{tag}_Car.npz'); P = z['pos'].astype(np.float32); N = z['nrm'].astype(np.float32); hit = z['hit']; ao = np.clip(z['ao'].astype(np.float32), 0, 1); pid = np.rint(z['pid'].astype(np.float32)).astype(int); parts = json.load(open(f'{SRC}/{tag}.json'))['parts']
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(X); px = .0042 if size < 2000 else .0023
    aa = lambda d: np.clip(d / (1.6 * px) + .5, 0, 1); IS = lambda *n: np.isin(pid, [parts[k] for k in n if k in parts])
    ao = cv2.GaussianBlur(ao, (0, 0), .8)
    body, fin, mir, rw, flap, fw, halo, hel = IS('Body'), IS('Fin'), IS('Mirrors'), IS('RearWing'), IS('Flap'), IS('FrontWing'), IS('Halo'), IS('Helmet')
    R = np.zeros_like(X); G = R.copy(); B = R.copy(); paint = R.copy(); rough = np.full_like(X, .42); base = np.full_like(X, math.sqrt(.024))
    # ---- which bits are painted
    ep = rw & (ax > .470) & (Y < -2.0); fep = fw & (ax > .905); flapf = fw & (Y < 2.475) & ~fep & (Z > .155)
    paint[body | fin | mir | flap | ep | fep | flapf | hel] = 1
    inlet = body & (ao < .34) & (((ax < .11) & (Z > .78) & (Y > -.95)) | ((ax > .36) & (ax < .70) & (Y > -.36) & (Y < .30) & (Z > .37) & (Z < .62) & (np.abs(N[..., 1]) < .75))); paint[inlet] = 0; base[inlet] = math.sqrt(.012); rough[inlet] = .8
    under = body & (N[..., 2] < -.6); paint[under] = 0
    gear = body & (Y < -2.12) & (Z < .36); paint[gear] = 0
    # ---- body colours
    low = ip(Y, [(2.95, .02), (2.55, .150), (2.0, .245), (1.4, .300), (.75, .300), (.25, .335), (-.4, .315), (-1.0, .250), (-1.6, .215), (-2.1, .225), (-2.5, .30)]); w1 = ip(Y, [(2.9, .010), (1.6, .022), (.3, .040), (-.8, .032), (-1.7, .012), (-2.4, .008)])
    side = body & (np.abs(N[..., 2]) < .97)
    G = np.where(body, np.maximum(G, aa(low - Z)), G); s1 = aa(Z - low) * aa(low + w1 - Z); R = np.where(body, s1, R)
    s2 = aa(Z - low - w1 * 1.9) * aa(low + w1 * 2.25 - Z); R = np.where(body, np.maximum(R, s2), R)
    d = Y + .85 * (Z - .5)                                            # the tail: breaks up into triangles, then goes solid
    tail = (body & (Z > low + w1 * 2.4)) | fin
    c = .070; u, v = Y / c, Z / (c * .866); row = np.floor(v); fv = v - row; uu = u - .5 * (row % 2); cu = np.floor(uu); fu = uu - cu; upt = (fv < 1 - np.abs(2 * fu - 1)); tid = np.where(upt, cu * 2, cu * 2 + np.where(fu > .5, 1, -1)) + row * 57.0
    hsh = np.modf(np.abs(np.sin(tid * 12.9898 + 4.1)) * 43758.5453)[0]; grad = np.clip((-1.02 - d) / .62, 0, 1); T = np.where(tail, (hsh < grad ** 1.15).astype(np.float32), 0); T = np.where(tail, np.maximum(T, aa(-1.66 - d)), T); G = np.where(tail, np.maximum(G, T), G)
    pop = np.where(tail & (hsh > .90) & (grad > .12) & (grad < .85), 1., 0.); R = np.where(tail, np.maximum(R, pop), R)
    R = np.where(body, np.maximum(R, aa(Y - 2.785)), R); G = np.where(body, np.maximum(G, aa(Y - 2.745) * aa(2.772 - Y)), G)
    lip = body & (Z > .77) & (Y > -.62) & (ax < .2); R = np.where(lip, np.maximum(R, aa(Y + .545)), R)
    R = np.where(mir, aa(.045 - np.abs(Y - .33)) * 0 + aa(ax - .60), R); R = np.where(ep, aa(-2.52 - Y - (Z - .7) * .3), R); G = np.where(ep, aa(.60 - Z - (Y + 2.3) * .5), G); R = np.where(fep, aa(2.30 - Y + (Z - .15) * .5), R); R = np.where(flapf, aa(ax - .72), R); R = np.where(flap, aa(ax - .43), R)
    # helmet: base shell, accent band, dark chin
    hz = Z - .712; R = np.where(hel, aa(.018 - np.abs(hz - .062 + .25 * (Y + .11))) + aa(hz - .105), R); G = np.where(hel, aa(-.030 - hz), G)
    # ---- decals: straight projections onto the sides, the right way round on both
    def side_decal(img, cy, cz, h, mask, tilt=0, chan='B'):
        nonlocal R, G, B
        W = h * img.shape[1] / img.shape[0]
        for s in (1, -1):
            m = mask & (N[..., 0] * s > .25); dy = (Y - cy) * (1 if s > 0 else -1); dz = Z - cz - (Y - cy) * tilt; a = (dy / W + .5) * img.shape[1]; b = (.5 - dz / h) * img.shape[0]
            smp = cv2.remap(cv2.GaussianBlur(img, (0, 0), max(.4, img.shape[0] * px / h * .45)), a.astype(np.float32), b.astype(np.float32), cv2.INTER_LINEAR, borderValue=0) * m
            B = np.maximum(B, smp)
    side_decal(DEZ, -.47, .455, .104, body, tilt=.02); side_decal(NEW, .72, .520, .052, body, tilt=-.045); side_decal(KEL, 1.62, .425, .042, body, tilt=-.10); side_decal(QUA, -1.42, .335, .040, body, tilt=.10)
    side_decal(DEZ, -2.31, .800, .050, ep); side_decal(JOU, 2.47, .165, .050, fep); side_decal(NEW, -.12, .815, .026, halo, tilt=.10); side_decal(KEL, -.06, .640, .020, hel)
    def flat(img, cy, cx, h, mask, up, ax_=None):   # text lying on a wing: reads from behind if up, from the front if not
        nonlocal B
        W = h * img.shape[1] / img.shape[0]; s = 1 if up else -1; m = mask & (N[..., 2] * s > .1); a = (-(X - cx) * s / W + .5) * img.shape[1]; b = (.5 + (Y - cy) / h) * img.shape[0]
        smp = cv2.remap(cv2.GaussianBlur(img, (0, 0), max(.4, img.shape[0] * px / h * .45)), a.astype(np.float32), b.astype(np.float32), cv2.INTER_LINEAR, borderValue=0) * m; B = np.maximum(B, smp)
    flat(DEZ, -2.555, 0, .086, flap, True); flat(DEZ, -2.555, 0, .086, flap, False)
    dk = (body | flap | ep | fep | halo | hel); R = np.where(dk, R * (1 - B), R); G = np.where(dk, G * (1 - B), G)
    # ---- unpainted parts: how bright and how rough
    for n, c, r in (('Suit', .035, .9), ('Gloves', .30, .85), ('Headrest', .020, .92), ('Exhaust', .28, .35), ('Plank', .10, .9), ('MirrorGlass', .35, .05), ('Visor', .01, .05), ('Dash', .012, .6), ('Tub', .010, .8), ('SteeringWheel', .020, .5), ('Halo', .020, .38), ('Details', .02, .4), ('Suspension', .024, .36), ('Ducts', .016, .5), ('RainLight', .3, .4)):
        k = IS(n); base[k] = math.sqrt(c); rough[k] = r
    grime = cv2.resize(np.random.default_rng(3).random((size // 16, size // 16)).astype(np.float32), (size, size), interpolation=cv2.INTER_CUBIC)
    rough = np.where(paint > .5, .30, rough + (grime - .5) * .08)
    A = np.stack([R, G, B], -1); np_ = paint < .5; A[np_] = base[np_][:, None]; k = np_ & halo; A[k] = np.maximum(A[k], (B[k] * .85)[:, None])
    E = np.stack([ao, rough, paint], -1); A = dilate(np.clip(A, 0, 1).astype(np.float32), hit); E = dilate(E.astype(np.float32), hit)
    save(A, f'{OUT}/{tag}_a.webp', 90); save(E, f'{OUT}/{tag}_m.webp', 86)

def wheels(tag, size):
    z = np.load(f'{SRC}/{tag}_Wheels.npz'); P = z['pos'].astype(np.float32); hit = z['hit']; ao = np.clip(z['ao'].astype(np.float32), 0, 1); pid = np.rint(z['pid'].astype(np.float32)).astype(int); J = json.load(open(f'{SRC}/{tag}.json')); parts = J['parts']
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; front = Z > 0; Zc = np.where(front, Z - 1, Z + 1); r = np.hypot(Y, Zc); th = np.arctan2(Zc, Y); h = np.where(front, J['WF'], J['WR']) / 2; IS = lambda n: pid == parts[n]; px = .0022 if size > 900 else .005; aa = lambda d: np.clip(d / (1.5 * px) + .5, 0, 1)
    ty = IS('Tyre'); C = np.zeros_like(X); W = C.copy(); g = np.full_like(X, math.sqrt(.03)); rough = np.full_like(X, .8); met = C.copy()
    rng = np.random.default_rng(5); n1 = cv2.resize(rng.random((size // 4, size // 4)).astype(np.float32), (size, size)); tread = ty & (np.abs(X) < h * .9)
    g = np.where(ty, np.sqrt(.022 + .012 * n1 * tread + .010 * tread), g); rough = np.where(ty, np.where(tread, .92, .62), rough)
    wall = ty & (np.abs(X) > h * .93) & (r > .245)
    phi = np.modf((th / (2 * math.pi) + 1) * 2)[0] - .5                 # the lettering repeats twice round the wall
    arc = np.abs(phi) * math.pi * r; C = np.where(wall, aa(.0065 - np.abs(r - .3155)) * aa(arc - .175) * aa(.60 - arc), C)
    for img, hh, rr in ((DEZ, .034, .3115),):
        w = hh * img.shape[1] / img.shape[0]; s = np.sign(X); a = (-phi * s * math.pi * rr / w + .5) * img.shape[1]; b = (.5 - (r - rr) / hh) * img.shape[0]; W = np.where(wall, cv2.remap(cv2.GaussianBlur(img, (0, 0), 2.0), a.astype(np.float32), b.astype(np.float32), cv2.INTER_LINEAR, borderValue=0), W)
    k = IS('Rim'); g[k] = math.sqrt(.05); rough[k] = .35; met[k] = .8; k = IS('Cover'); g[k] = math.sqrt(.055); rough[k] = .38; met[k] = .6; C = np.where(k, aa(.0035 - np.abs(r - .200)), C); k = IS('Nut'); g[k] = math.sqrt(.5); rough[k] = .3; met[k] = 1
    A = dilate(np.stack([C, g, W], -1).astype(np.float32), hit); E = dilate(np.stack([ao, rough, met], -1).astype(np.float32), hit); save(A, f'{OUT}/{tag}_wa.webp', 88); save(E, f'{OUT}/{tag}_wm.webp', 84)
car('lod0', 2048); wheels('lod0', 1024); car('lod1', 1024); wheels('lod1', 512)
s = np.load(f'{SRC}/shadow.npy'); s = 1 - np.clip(s, 0, 1); s = cv2.GaussianBlur(s, (0, 0), 2.2); ex = np.linspace(0, 1, 256); ey = np.linspace(0, 1, 512); edge = np.clip(np.minimum(ex, 1 - ex) * 8, 0, 1)[None, :] * np.clip(np.minimum(ey, 1 - ey) * 16, 0, 1)[:, None]; save(np.repeat((s * edge)[..., None], 3, -1), f'{OUT}/shadow.webp', 88)
# digits 0-9 for car numbers, one row, equal cells
D = np.zeros((128, 1280), np.float32); f = font('Saira-Italic', 150, [900, 90]) 
for i in range(10):
    im = Image.new('L', (128, 128), 0); d = ImageDraw.Draw(im); b = f.getbbox(str(i)); d.text((64 - (b[0] + b[2]) / 2, 64 - (b[1] + b[3]) / 2), str(i), font=f, fill=255); D[:, i * 128:(i + 1) * 128] = np.asarray(im, np.float32) / 255
save(np.repeat(D[..., None], 3, -1)[::-1][::1][::-1], f'{OUT}/digits.webp', 90)
