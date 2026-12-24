"""Surface set for the indoor maps: 16 layers, colour (mid grey = no change) and normal.xy + roughness, as 4x4 sheets.
Built from the project's Poly Haven textures (CC0) plus drawn structure: panel seams, floor tiles, racks, ceiling grids."""
import numpy as np, math, os, sys
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter as gf
SRC = '/home/claude/prh/public/tex/fac/'; OUT = '/home/claude/prh/public/rift'; N = 1024
def L(n, k, s=N): return np.asarray(Image.open(f'{SRC}{n}_{k}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
def grey(a, amt=1.0, sat=.35): g = a.mean(2, keepdims=True); a = g + (a - g) * sat; m = a.mean((0, 1), keepdims=True); return .5 + (a - m) * amt
yy, xx = np.mgrid[0:N, 0:N] / N; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); rg = np.random.RandomState(3)
blur = lambda a, s: gf(a, s, mode='wrap')
def nz(f, seed, oc=4):
    o = 0; a = 1; t = 0
    for k in range(oc): n = f << k; g = np.random.RandomState(seed * 31 + k).rand(n, n); x, y = xx * n, yy * n; i, j = x.astype(int), y.astype(int); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); G = lambda b, c: g[(j + b) % n, (i + c) % n]; o = o + a * ((G(0, 0) * (1 - u) + G(0, 1) * u) * (1 - v) + (G(1, 0) * (1 - u) + G(1, 1) * u) * v); t += a; a *= .5
    return o / t
def norm(h, k): return np.stack([-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k], -1)      # height -> tilt, y up
def nm(n, k=1.0): a = L(n, 'nor'); return (a[..., :2] * 2 - 1) * k
T = {}
def put(n, c, t, r): c = np.repeat(c[..., None], 3, 2) if c.ndim == 2 else c; T[n] = (np.clip(c, .02, .98), np.clip(t, -1, 1), np.clip(r, .04, 1))
bc, hc, cw, mp = grey(L('brushed_concrete', 'diff')), grey(L('hangar_concrete_floor', 'diff'), 2.2), grey(L('concrete_wall_008', 'diff'), 1.5), grey(L('metal_plate_02', 'diff'), .7)
g1, g2, g3, g4 = nz(5, 1, 5), nz(3, 2, 6), nz(18, 3, 4), nz(60, 4, 3); scr = np.zeros((N, N), np.float32)      # fine scratches
for _ in range(520): x, y, a, l = rg.rand() * N, rg.rand() * N, rg.randn() * .5 + (rg.rand() < .3) * 1.5, rg.rand() * 90 + 15; t = np.arange(int(l)); scr[(y + np.sin(a) * t).astype(int) % N, (x + np.cos(a) * t).astype(int) % N] += rg.rand() * .7 + .2
scr = np.clip(blur(scr, .6) * 1.6, 0, 1); smud = ss(.42, .70, g1) * .6 + ss(.5, .8, g2) * .5
put('paint', .5 + (g3 - .5) * .05 + (g4 - .5) * .05 - scr * .05 - smud * .035, norm(blur(g4, 1.2) * .5 - scr * .3, 1.0), .42 + smud * .22 + scr * .15)
put('concrete', cw * .8 + bc * .2 - (ss(.55, .8, g2) * .07)[..., None], nm('concrete_wall_008', 1.6) + nm('brushed_concrete', .8), .80 - ss(.55, .8, g2) * .2)
pud = ss(.50, .62, g2); put('floor', bc * .55 + hc * .45 - (pud * .07)[..., None], (nm('brushed_concrete', .9) + nm('hangar_concrete_floor', .6)) * (1 - pud * .85)[..., None], .46 - pud * .36 + (g3 - .5) * .24 + scr * .2)
def seams(cols, rows, w, off=0, bev=1.6):
    r = yy * rows; ri = np.floor(r); c = xx * cols + (ri % 2) * off; ci = np.floor(c); dx = np.minimum(c - ci, 1 - c + ci) / cols; dy = np.minimum(r - ri, 1 - r + ri) / rows; d = np.minimum(dx, dy); h = ss(w * .4, w * bev, d); v = np.random.RandomState(int(cols * 7 + rows)).rand(rows + 1, cols + 1)[ri.astype(int) % rows, ci.astype(int) % cols]; return h, d, v, c - ci, r - ri
h, d, v, fx, fy = seams(2, 2, .0035); bolts = np.zeros((N, N))
for bx in (.05, .95):
    for by in (.05, .35, .65, .95): bolts += ss(.017, .012, np.hypot(fx - bx, (fy - by)))
ht = blur(h + bolts * .5, 1.1); brush = blur(np.random.RandomState(4).rand(N, N), (0.4, 22)) - .5; put('panel', .5 + (v - .5) * .07 + brush * .5 - (1 - h) * .28 - (1 - ss(0, .05, d)) * .05 - smud * .06 - scr * .05 + bolts * .03, norm(ht, 5) + norm(blur(g4, 1), .5), .36 + smud * .24 + brush * .8 + (1 - h) * .3)
h, d, v, fx, fy = seams(3, 3, .0030); sp = (np.random.RandomState(6).rand(N, N) > .985) * 1.; put('tilefloor', .5 + (v - .5) * .05 + (blur(sp, .8) - .02) * .5 - (1 - h) * .30 - smud * .05 - scr * .04, norm(blur(h, .9), 4) + norm(blur(g4, 1.5), .35), .24 + smud * .30 + scr * .25 + (1 - h) * .5)
u, w_ = (xx * 48) % 1 - .5, (yy * 48) % 1 - .5; hole = ss(.33, .25, np.hypot(u, w_)); h, d, v, _, _ = seams(3, 3, .0035); hole = hole * ss(.012, .02, d); put('perf', .5 - hole * .42 - (1 - h) * .3 - smud * .04, norm(blur(h - hole * .8, .9), 4), .35 + hole * .6 + smud * .2)
# rack front: 12 units tall, 1 rack wide, drive bays, handles, small lights (lit in the shader from the red channel of the normal sheet's spare use)
U = 12; r = yy * U; ri = np.floor(r).astype(int); fy = r - ri; kind = np.array([0, 1, 0, 2, 0, 0, 1, 2, 0, 1, 0, 2])[ri % U]; edge = ss(.0, .05, np.minimum(fy, 1 - fy)); side = ss(.045, .06, np.minimum(xx, 1 - xx)); fr = side; mesh = ss(.34, .24, np.hypot((xx * 96) % 1 - .5, (yy * 96) % 1 - .5)); bays = xx * 12; bf = bays - np.floor(bays); bay = ss(.02, .08, np.minimum(bf, 1 - bf)) * (xx > .08) * (xx < .92)
c = np.where(kind == 0, .30 - mesh * .20, np.where(kind == 1, .36 - (1 - bay) * .22 + ((fy > .2) & (fy < .32) & (bf > .3) & (bf < .7)) * .14, .24 + ((fy > .62) & (xx > .1) & (xx < .55)) * -.1)); c = np.where(fr < .5, .34 + (ss(.010, .006, np.hypot(xx * 1 - np.where(xx < .5, .022, .978), (fy - .5) / U)) * -.24), c * (.45 + .55 * edge)); ht = np.where(kind == 1, bay * .8, .6 - mesh * .5) * edge * fr + (1 - fr) * 1.1; put('rack', c + (g4 - .5) * .04, norm(blur(ht, 1.0), 3.5), .42 + mesh * .3 * (kind == 0) + smud * .12)
lv = (yy * 40) % 1; louv = ss(.0, .5, lv) * ((xx > .14) & (xx < .86) & ((yy % .5) > .1) & ((yy % .5) < .4)); h, d, *_ = seams(1, 1, .004); put('vent', .42 - louv * .2 * (lv > .45) - (1 - h) * .2 - scr * .06, norm(blur(louv + h, 1.2), 4), .45 + smud * .2)
h, d, v, fx, fy = seams(3, 3, .0055); pin = blur((np.random.RandomState(8).rand(N, N) > .982) * 1., .9); fis = ss(.62, .70, nz(40, 9, 3)); put('ceiling', .55 - pin * .55 - fis * .06 - (1 - h) * .12 + (v - .5) * .03, norm(blur(h * .7 - pin * 1.2 - fis * .2, .8), 3.2), np.full((N, N), .92))
cp = np.random.RandomState(10).rand(N, N); cp = blur(cp, .8); cp = (cp - cp.mean()) / cp.std(); q = ((np.floor(xx * 4) + np.floor(yy * 4)) % 2); ln = np.where(q > 0, np.sin(xx * 220 * math.pi), np.sin(yy * 220 * math.pi)); h, *_ = seams(4, 4, .0018); put('carpet', .5 + cp * .055 + ln * .025 + (q - .5) * .035 - (1 - h) * .1 - smud * .03, norm(blur(cp * .12 + ln * .06, .5), 3), np.full((N, N), .95))
gr = nz(3, 11, 3); wv = np.sin((yy * 34 + nz(2, 11, 2) * 5 + (g4 - .5) * .5) * 2 * math.pi) * .5 + .5; fine = blur(np.random.RandomState(12).rand(N, N), (.5, 26)); fine = (fine - fine.mean()) / fine.std(); h, d, v, _, _ = seams(1, 4, .0016); put('wood', np.stack([.5 + (wv - .5) * .13 + fine * .035 + (v - .5) * .08 - (1 - h) * .3] * 3, -1) * np.array([1.03, 1.0, .95]), norm(blur(h + fine * .03, .7), 2.5), .38 + (wv - .5) * .12 + smud * .16)
fr = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); rib = ((xx > .3) & (xx < .36)) | ((xx > .64) & (xx < .70)); cs = ss(.045, .04, fr); lat = ss(.05, .045, np.abs(yy - .5)) * (ss(.06, .055, np.abs(xx - .2)) + ss(.06, .055, np.abs(xx - .8))); put('case', .38 + cs * .22 + rib * .05 + lat * .26 - ss(.004, .0, np.abs(fr - .043)) * .2 - scr * .12 - smud * .05, norm(blur(cs * 1. + rib * .5 + lat * .9, 1.2), 4), .40 + smud * .2 - cs * .08)
h, d, v, fx, fy = seams(1, 1, .0022); scw = np.zeros((N, N))
for bx in (.03, .5, .97):
    for by in np.linspace(.06, .94, 7): scw += ss(.0075, .005, np.hypot(xx - bx, yy - by))
put('plaster', .52 + (g3 - .5) * .035 + (g4 - .5) * .02 - (1 - h) * .16 - scw * .10 - smud * .03, norm(blur(h * .8 - scw * .5, 1.1), 2.2) + norm(g4, .35), .80 - smud * .1)
put('corrugated', grey(L('corrugated_iron_02', 'diff'), .9), nm('corrugated_iron_02', 1.1), .50 + smud * .2)
bd = yy * 5; bi = np.floor(bd).astype(int); bf = bd - bi; bv = np.random.RandomState(14).rand(5)[bi % 5]; g_ = np.sin((yy * 60 + nz(3, 15, 3) * 9 + bv * 7) * 2 * math.pi); kn = ss(.75, .8, nz(9, 16, 2)); put('boards', (.5 + (bv - .5) * .22 + g_ * .05 + fine * .05 - kn * .16 - (1 - ss(0, .045, np.minimum(bf, 1 - bf))) * .36)[..., None] * np.array([1.05, 1, .92]), norm(blur(ss(0, .05, np.minimum(bf, 1 - bf)) + fine * .05, .9), 3.5), .82 + fine * .03)
vein = np.abs(nz(4, 17, 5) - .5); vein = ss(.035, .0, vein) * ss(.3, .7, nz(3, 18, 2)); h, *_ = seams(1, 1, .0016); put('marble', .52 + (nz(4, 19, 5) - .5) * .13 - vein * .17 - (1 - h) * .2, norm(blur(h, .8), 2), .10 + smud * .10 + vein * .04)
ORDER = ['paint', 'concrete', 'floor', 'panel', 'tilefloor', 'perf', 'rack', 'vent', 'ceiling', 'carpet', 'wood', 'case', 'plaster', 'corrugated', 'boards', 'marble']
if __name__ == '__main__':
    A = np.zeros((4 * N, 4 * N, 3), np.uint8); B = A.copy()
    for i, n in enumerate(ORDER): c, t, r = T[n]; y, x = (i // 4) * N, (i % 4) * N; A[y:y + N, x:x + N] = (c * 255 + .5).astype(np.uint8); B[y:y + N, x:x + N] = np.clip(np.concatenate([t * .5 + .5, r[..., None]], -1) * 255 + .5, 0, 255).astype(np.uint8)
    for a, n, q in ((A, 'real_c', 82), (B, 'real_n', 86)): im = Image.fromarray(a); im.save(f'{OUT}/{n}.webp', quality=q, method=4); im.resize((2 * N, 2 * N), Image.LANCZOS).save(f'{OUT}/{n}_lo.webp', quality=q, method=4); print(n, os.path.getsize(f'{OUT}/{n}.webp') // 1024, os.path.getsize(f'{OUT}/{n}_lo.webp') // 1024, 'KB')
    o = Image.new('RGB', (1600, 800)); o.paste(Image.fromarray(A).resize((800, 800)), (0, 0)); o.paste(Image.fromarray(B).resize((800, 800)), (800, 0)); o.save('/tmp/c.jpg', quality=88)
