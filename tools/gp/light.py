# Skies and light maps. "prep" makes the clamped skies Blender lights the circuit with; "pack" turns its
# bakes into small images the game can load.
#   python light.py prep|pack <workdir> <outdir>
import sys, os, json, math
import numpy as np, cv2
from PIL import Image
MODE, W, OUT = sys.argv[1:4]
SETS = dict(dusk=dict(hdr='kloppenheim_06_puresky', sky=.22, lamp=1.5, face=.371, clamp=14), night=dict(hdr='qwantani_night_puresky', sky=.030, lamp=1.45, face=.371, clamp=6), day=dict(hdr='wasteland_clouds_puresky', sky=.62, lamp=0, face=2.835, clamp=9, sun=dict(e=5.2, el=19, col=[1, .80, .56])))
def load(n): return cv2.imread(f'{W}/hdr_{n}.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32)
def info(k, a):
    s = SETS[k]; h, w = a.shape[:2]; l = cv2.GaussianBlur(np.minimum(a.mean(2), 50), (0, 0), 6)[:h // 2]; i, j = np.unravel_index(l.argmax(), l.shape); ph = (j / w - .5) * 2 * math.pi; th = math.atan2(math.sin(ph), -math.cos(ph)); return th - s['face']
enc = lambda a, S, g=2.2: (np.clip(a / S, 0, 1) ** (1 / g) * 255 + .5).astype(np.uint8)
if MODE == 'prep':
    L = {}
    for k, s in SETS.items():
        a = load(s['hdr']); rot = info(k, a); b = cv2.resize(np.minimum(a, s['clamp']), (2048, 1024), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{W}/sky_{k}.hdr', b[..., ::-1]); L[k] = dict(sky=s['sky'], rot=rot, lamp=s['lamp'], sun=[s['sun']['e'], s['sun']['el'], s['face'], *s['sun']['col']] if 'sun' in s else None); print(k, 'rot', round(rot, 3))
    json.dump(L, open(f'{W}/light.json', 'w'))
else:
    res = {}; L = json.load(open(f'{W}/light.json'))
    for k, s in SETS.items():
        if not os.path.exists(f'{W}/lm_{k}_ribbon.npy'): continue
        a = np.minimum(load(s['hdr']), s['clamp']); h, w = a.shape[:2]; a = a[:int(h * .53)]; S = float(np.percentile(a, 99.97)); S = min(S, s['clamp'])
        for tag, ww in (('', 4096), ('_s', 2048)): im = a if ww == w else cv2.resize(a, (ww, int(a.shape[0] * ww / w)), interpolation=cv2.INTER_AREA); Image.fromarray(enc(im, S)).save(f'{OUT}/sky_{k}{tag}.webp', quality=88 if ww > 3000 else 95, method=6)
        hz = a[int(h * .485):int(h * .5)].mean(0); blur = cv2.GaussianBlur(np.concatenate([hz, hz, hz])[None], (401, 1), 90)[0][w:2 * w]; r = dict(S=S, k=s['sky'], rot=L[k]['rot'], v=a.shape[0] / h, lamp=s['lamp'], up=[float(x) for x in a[:h // 3].mean((0, 1)) * s['sky']], hz=[[round(float(x) * s['sky'], 4) for x in blur[int(q * w / 16)]] for q in range(16)])
        if 'sun' in s: e, f = math.radians(s['sun']['el']), s['face']; r['sun'] = dict(d=[math.cos(f) * math.cos(e), math.sin(e), -math.sin(f) * math.cos(e)], c=[c * s['sun']['e'] for c in s['sun']['col']])
        for n in ('ribbon', 'solid', 'ground'):
            b = np.load(f'{W}/lm_{k}_{n}.npy').astype(np.float32)[::-1]
            if n == 'solid': used = json.load(open(f'{W}/solidrows.json'))['rows']; b = b[-int(math.ceil(used / 64) * 64):]; r['solidV'] = b.shape[0] / 2048
            if n == 'ribbon':   # each strip on its own, so neighbours don't bleed into each other
                H = b.shape[0] // 6
                for q in range(6): t = b[q * H:(q + 1) * H].copy(); t = cv2.bilateralFilter(t, 9, .16 if k == 'day' else .45, 3.0); b[q * H:(q + 1) * H] = t if k == 'day' else cv2.GaussianBlur(t, (0, 0), 1.5)
            if n == 'ground': b = cv2.GaussianBlur(b, (0, 0), .8)
            sc = float(np.percentile(b, 99.8)); r[n] = sc; Image.fromarray(enc(b, sc, 2.0)).save(f'{OUT}/lm_{k}_{n}.webp', quality=88, method=6)
            if n != 'ground': Image.fromarray(enc(cv2.resize(b, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), sc, 2.0)).save(f'{OUT}/lm_{k}_{n}_s.webp', quality=86, method=6)
        res[k] = r; print(k, {f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT)) if k in f})
    json.dump(res, open(f'{OUT}/light.json', 'w'), separators=(',', ':'))
