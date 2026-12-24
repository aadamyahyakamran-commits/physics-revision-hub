# Flat art for the circuit: boards, crowd, fence, palm fronds. Every brand on the boards is made up.
#   python textures.py <fontdir> <outdir>
import sys, os, math
import numpy as np, cv2, cairocffi as cairo
from PIL import Image, ImageDraw, ImageFont, ImageFilter
F, OUT = sys.argv[1:3]; rng = np.random.default_rng(4)
def font(n, s, var=None):
    f = ImageFont.truetype(f'{F}/{n}.ttf', s)
    if var: f.set_variation_by_axes(var)
    return f
def save(im, n, q=86, **k): im.save(f'{OUT}/{n}', quality=q, method=6, **k); print(n, os.path.getsize(f'{OUT}/{n}'), im.size)
# ---- boards: 12 rows of 1024x128, then a big screen
W, H = 1024, 128; AT = Image.new('RGB', (W, H * 14))
B = [('DEZMOS', 'Michroma-Regular', None, 74, '#16063e', '#c6ff2e', .25), ('NEWTON', 'KronaOne-Regular', None, 72, '#f4f5f7', '#d4121f', 0), ('KELVIN', 'Orbitron', [800], 84, '#00363d', '#5ff0ff', 0), ('PASCAL', 'RussoOne-Regular', None, 92, '#ffcf1c', '#141414', .2), ('joule', 'Righteous-Regular', None, 104, '#ff5a1f', '#ffffff', 0), ('QUANTA', 'Audiowide-Regular', None, 88, '#0b0d12', '#ffffff', 0),
     ('OHM+', 'Exo2-Italic', [900], 108, '#0a56d6', '#ffffff', 0), ('PHOTON AIR', 'Saira-Italic', [800, 110], 90, '#ffffff', '#0b2a6b', 0), ('HOOKE & SONS', 'Teko', [700], 118, '#0c3b24', '#f3e6c0', 0), ('MOMENTUM', 'Saira', [900, 125], 88, '#d4121f', '#ffffff', .2), ('coulomb', 'Righteous-Regular', None, 98, '#5a19c9', '#ffd6f2', 0), ('GULF OF PHYSICS', 'Saira', [700, 100], 72, '#0e7d86', '#ffffff', 0)]
for i, (t, fn, var, sz, bg, fg, sl) in enumerate(B):
    im = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(im); f = font(fn, sz, var); L = Image.new('L', (W * 2, H), 0); ld = ImageDraw.Draw(L); b = f.getbbox(t); w = b[2] - b[0]
    for cx in ((512,) if w > 420 else (256, 768)): ld.text((cx - w / 2 - b[0] + 60, H / 2 - (b[1] + b[3]) / 2), t, font=f, fill=255)
    if sl: L = L.transform(L.size, Image.AFFINE, (1, sl, -sl * H / 2, 0, 1, 0), Image.BICUBIC)
    im.paste(Image.new('RGB', (W, H), fg), (0, 0), L.crop((60, 0, 60 + W, H)))
    if i in (0, 9): d = ImageDraw.Draw(im); [d.polygon([(x, H), (x + 26, H), (x + 26 + 40, 0), (x + 40, 0)], fill=fg) for x in ((10, 60, W - 150, W - 100) if w > 420 else (-20, 485))]
    d = ImageDraw.Draw(im); d.rectangle((0, 0, W, 5), fill=bg); AT.paste(im, (0, H * (13 - i)))
sc = Image.new('RGB', (W, H * 2), '#0b0620'); d = ImageDraw.Draw(sc); f = font('Michroma-Regular', 58); d.rectangle((0, 0, W, 16), fill='#c6ff2e'); d.text((44, 44), 'DEZMOS GRAND PRIX', font=f, fill='#ffffff'); f = font('Saira', 60, [700, 100]); 
for k, (n, t) in enumerate((('1  ORYX', 'LEADER'), ('2  NIMBUS', '+0.412'))): d.text((48, 118 + k * 62), n, font=f, fill='#c6ff2e' if not k else '#ffffff'); d.text((640, 118 + k * 62), t, font=f, fill='#ffffff')
AT.paste(sc, (0, 0)); save(AT, 'ads.webp', 88)
# ---- crowd: 96 people from the waist up, then the same people packed into 8 m of stand by eleven rows for the distance
pw, ph, K = 64, 80, 5; pal = [(.80, .80, .82)] * 5 + [(.05, .05, .06)] * 4 + [(.07, .10, .22)] * 3 + [(.33, .34, .37)] * 3 + [(.16, .07, .42)] * 4 + [(.50, .66, .10)] * 2 + [(.62, .07, .08)] * 3 + [(.05, .30, .20)] * 2 + [(.80, .34, .06)] * 2 + [(.62, .55, .43)] * 3 + [(.16, .36, .58), (.70, .56, .12), (.55, .20, .34)]
skin = [(.80, .60, .46), (.70, .50, .36), (.56, .38, .26), (.44, .29, .20), (.30, .20, .14)]; hair = [(.035, .03, .03)] * 5 + [(.12, .075, .045)] * 3 + [(.30, .20, .10), (.42, .41, .40)]
def person(k):
    S = cairo.ImageSurface(cairo.FORMAT_ARGB32, pw * K, ph * K); c = cairo.Context(S); c.scale(K, K); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); U = rng.uniform; X = 32 + U(-1, 1); sk = np.array(skin[rng.integers(5)]); arab = k % 5 == 0; hij = k % 11 == 3; col = np.array((.84, .84, .83) if arab else (.05, .05, .06) if hij and U() < .6 else pal[rng.integers(len(pal))]) * U(.85, 1.05); w = U(14.5, 17.5); hy = 25 + U(-1.5, 1.5)
    def grad(x0, y0, x1, y1, cs):
        g = cairo.LinearGradient(x0, y0, x1, y1)
        for t, v in cs: g.add_color_stop_rgb(t, *np.clip(v, 0, 1))
        return g
    def limb(pts, wd, cc):
        c.set_source_rgb(*np.clip(cc * .62, 0, 1)); c.set_line_width(wd + .8); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.stroke(); c.set_source_rgb(*np.clip(cc, 0, 1)); c.set_line_width(wd * .72); c.move_to(pts[0][0] - .8, pts[0][1] - .6); [c.line_to(x - .8, y - .6) for x, y in pts[1:]]; c.stroke()
    pose = rng.choice(['rest', 'rest', 'rest', 'up', 'clap', 'phone', 'one', 'flag'], p=[.26, .16, .10, .14, .12, .08, .08, .06])
    if pose == 'flag': fc = [(.50, .72, .06), (.17, .07, .48), (.66, .05, .06), (.9, .9, .9)][rng.integers(4)]; c.set_source(grad(X + 4, 0, X + 30, 0, [(0, np.array(fc)), (.4, np.array(fc) * .6), (.7, np.array(fc) * 1.1), (1, np.array(fc) * .7)])); c.move_to(X + 12, 3); c.curve_to(X + 18, 0, X + 24, 6, X + 31, 3); c.line_to(X + 31, 17); c.curve_to(X + 24, 20, X + 18, 14, X + 12, 17); c.close_path(); c.fill()
    # body, lit from above, folds down the front
    c.set_source(grad(0, hy + 10, 0, 80, [(0, col * 1.12), (.25, col), (1, col * .42)])); c.move_to(X - w - 1, 81); c.curve_to(X - w - 2, 60, X - w, 46, X - w + 3, 42); c.curve_to(X - 9, 38.5, X - 6, 38, X - 4, 35); c.line_to(X + 4, 35); c.curve_to(X + 6, 38, X + 9, 38.5, X + w - 3, 42); c.curve_to(X + w, 46, X + w + 2, 60, X + w + 1, 81); c.close_path(); c.fill()
    c.set_source_rgba(0, 0, 0, .22); c.set_line_width(1.1)
    for q in range(4): x = X + U(-10, 10); c.move_to(x, 48 + U(0, 6)); c.curve_to(x + U(-3, 3), 58, x + U(-3, 3), 66, x + U(-5, 5), 78); c.stroke()
    if not arab and not hij and U() < .4: t2 = np.array(pal[rng.integers(len(pal))]); c.set_source_rgba(*t2, .9); c.rectangle(X - 6, 50, 12, U(3, 9)); c.fill()
    # neck, head
    c.set_source_rgb(*sk * .55); c.rectangle(X - 3.6, hy + 5, 7.2, 8); c.fill(); g = cairo.RadialGradient(X - 2, hy - 4, 1, X, hy, 12); [g.add_color_stop_rgb(t, *np.clip(sk * m, 0, 1)) for t, m in ((0, 1.18), (.55, 1.0), (1, .55))]; c.save(); c.translate(X, hy); c.scale(7.0, 9.0); c.arc(0, 0, 1, 0, 7); c.restore(); c.set_source(g); c.fill()
    c.set_source_rgba(.03, .02, .02, .55); [(c.arc(X + d, hy - .6, 1.0, 0, 7), c.fill()) for d in (-2.7, 2.7)]; c.set_source_rgba(*sk * .45, .7); c.set_line_width(.9); c.move_to(X - 2, hy + 4.6); c.line_to(X + 2, hy + 4.6); c.stroke()
    H = np.array(hair[rng.integers(len(hair))]); r = U()
    if arab: c.set_source(grad(X - 10, 0, X + 10, 0, [(0, np.array([.62] * 3)), (.35, np.array([.92] * 3)), (1, np.array([.58] * 3))]) if k % 10 else grad(X - 10, 0, X + 10, 0, [(0, np.array((.55, .22, .2))), (.35, np.array((.85, .55, .52))), (1, np.array((.5, .2, .18)))])); c.move_to(X - 10.5, 44); c.curve_to(X - 11, 30, X - 9.5, 14.5, X, 14.2); c.curve_to(X + 9.5, 14.5, X + 11, 30, X + 10.5, 44); c.line_to(X + 6, 39); c.curve_to(X + 7.6, 30, X + 7, 22, X, 20.8); c.curve_to(X - 7, 22, X - 7.6, 30, X - 6, 39); c.close_path(); c.fill(); c.set_source_rgb(.03, .03, .03); c.set_line_width(1.9); c.move_to(X - 8, 19.6); c.curve_to(X - 4, 16.6, X + 4, 16.6, X + 8, 19.6); c.stroke()
    elif hij: hc = np.array([(.05, .05, .06), (.35, .16, .3), (.2, .3, .42), (.6, .52, .42)][rng.integers(4)]); c.set_source(grad(0, 14, 0, 46, [(0, hc * 1.4), (1, hc * .7)])); c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD); c.move_to(X - 12, 47); c.curve_to(X - 12, 30, X - 11, 14, X, 14); c.curve_to(X + 11, 14, X + 12, 30, X + 12, 47); c.close_path(); c.save(); c.translate(X, hy + 1); c.scale(5.4, 7.2); c.new_sub_path(); c.arc(0, 0, 1, 0, 7); c.restore(); c.fill(); c.set_fill_rule(cairo.FILL_RULE_WINDING)
    elif r < .36:
        cc = np.array(pal[rng.integers(len(pal))]); c.set_source(grad(0, 14, 0, 23, [(0, cc * 1.25), (1, cc * .7)])); c.move_to(X - 7.8, hy - 2.2); c.curve_to(X - 8.4, hy - 13, X + 8.4, hy - 13, X + 7.8, hy - 2.2); c.close_path(); c.fill(); c.set_source_rgb(*np.clip(cc * .5, 0, 1)); c.save(); c.translate(X, hy - 2.2); c.scale(8.6, 1.9); c.arc(0, 0, 1, 0, 7); c.restore(); c.fill()
    else:
        c.set_source_rgb(*H); c.move_to(X - 7.4, hy + (6 if r > .74 else -.5)); c.curve_to(X - 9.5, hy - 13.5, X + 9.5, hy - 13.5, X + 7.4, hy + (6 if r > .74 else -.5)); c.curve_to(X + 6.4, hy - 6, X + 2, hy - 6.4, X - 1, hy - 5.6); c.curve_to(X - 4, hy - 5.4, X - 6.4, hy - 4, X - 7.4, hy + (6 if r > .74 else -.5)); c.fill()
        if r > .74: c.set_line_width(3.4); [(c.move_to(X + d * 7.2, hy - 3), c.curve_to(X + d * 9, hy + 5, X + d * 8.4, hy + 11, X + d * 7.4, hy + 15), c.stroke()) for d in (-1, 1)]
    if U() < .34: c.set_source_rgb(.02, .02, .025); c.set_line_width(2.6); c.move_to(X - 4.6, hy - .8); c.line_to(X + 4.6, hy - .8); c.stroke()
    slv = col * .92; bare = not arab and not hij and U() < .7
    def arm(d, el, hd):
        sh = (X + d * (w - 2.5), 45.5); limb([sh, el], 6.4, slv); limb([el, hd], 4.6, sk if bare else slv); c.set_source_rgb(*np.clip(sk * 1.05, 0, 1)); c.arc(*hd, 2.7, 0, 7); c.fill()
    if pose == 'rest': [arm(d, (X + d * (w + 1.5), 62), (X + d * U(3, 9), 73)) for d in (-1, 1)]
    elif pose == 'up': [arm(d, (X + d * (w + 5.5), 31), (X + d * (w + U(-1, 4)), 11 + U(-3, 3))) for d in (-1, 1)]
    elif pose == 'clap': [arm(d, (X + d * (w + 3), 58), (X + d * 1.8, 46 + U(-1, 1))) for d in (-1, 1)]
    elif pose == 'phone': [arm(d, (X + d * (w + 2), 55), (X + d * 3.4, 36)) for d in (-1, 1)]; c.set_source_rgb(.02, .02, .03); c.rectangle(X - 5.5, 31, 11, 6.4); c.fill()
    elif pose == 'one': arm(-1, (X - w - 1.5, 62), (X - 6, 73)); arm(1, (X + w + 5, 31), (X + w + 2, 9))
    else: arm(-1, (X - w - 1.5, 62), (X - 6, 73)); arm(1, (X + w + 2, 36), (X + 13, 22)); c.set_source_rgb(.8, .8, .8); c.set_line_width(1); c.move_to(X + 13, 26); c.line_to(X + 12, 2); c.stroke()
    a = np.frombuffer(S.get_data(), np.uint8).reshape(ph * K, pw * K, 4)[..., [2, 1, 0, 3]].astype(np.float32); return cv2.resize(a, (pw, ph), interpolation=cv2.INTER_AREA)     # premultiplied
PP = [person(k) for k in range(96)]; at_ = np.zeros((ph * 6, pw * 16, 4), np.float32)
for k, a in enumerate(PP):
    al = a[..., 3:] / 255; m = (al > .5).astype(np.float32); bl = a[..., :3].copy(); wt = al.copy()
    for s_ in (1.5, 4, 12): t_ = wt < .5; g_ = cv2.GaussianBlur(a[..., :3], (0, 0), s_); h_ = cv2.GaussianBlur(al[..., 0], (0, 0), s_)[..., None]; bl = np.where(t_ & (h_ > .02), g_ / np.maximum(h_, .02), bl); wt = np.where(t_ & (h_ > .02), 1, wt)
    rgb = np.where(al > .5, a[..., :3] / np.maximum(al, .5), bl); at_[k // 16 * ph:(k // 16 + 1) * ph, k % 16 * pw:(k % 16 + 1) * pw] = np.concatenate([rgb.clip(0, 255), a[..., 3:]], -1)
save(Image.fromarray(at_.astype(np.uint8), 'RGBA'), 'people.webp', 86, exact=True)
C = np.zeros((704, 1024, 3), np.float32); C[:] = (15, 11, 26); sx = 1024 / 19; w2, h2 = 109, 149
for r in range(11, -3, -1):
    for k in rng.permutation(19):
        if rng.random() < .07: continue
        a = cv2.resize(PP[rng.integers(96)], (w2, h2), interpolation=cv2.INTER_AREA) * (rng.uniform(.88, 1.06), ) * 1.0; a[..., 3] = np.minimum(a[..., 3], 255); top = int(704 - 64 * (r + 1) - 14 + rng.uniform(-4, 4)); x = int((k + .5) * sx - w2 / 2 + rng.uniform(-4, 4)); sh_ = np.interp(np.arange(h2), [0, 60, 110], [1, 1, .3])[:, None, None]
        for ox in (0, 1024, -1024):
            x0, x1, y0, y1 = max(0, x + ox), min(1024, x + ox + w2), max(0, top), min(704, top + h2)
            if x1 > x0 and y1 > y0: q = a[y0 - top:y1 - top, x0 - x - ox:x1 - x - ox]; al = np.clip(q[..., 3:] / 255, 0, 1); C[y0:y1, x0:x1] = C[y0:y1, x0:x1] * (1 - al) + q[..., :3].clip(0, 255) * sh_[y0 - top:y1 - top]
save(Image.fromarray(C.clip(0, 255).astype(np.uint8)), 'crowd.webp', 82)
# ---- catch fence, 4 m by 3.4 m: post, wires, mesh. Alpha only
srf = cairo.ImageSurface(cairo.FORMAT_A8, 512, 512); c = cairo.Context(srf); c.set_operator(cairo.OPERATOR_OVER); c.set_source_rgba(0, 0, 0, .55); c.set_line_width(2.1)
for k in range(-32, 34): c.move_to(k * 16, 0); c.line_to(k * 16 + 512, 512); c.move_to(k * 16 + 512, 0); c.line_to(k * 16, 512)
c.stroke(); c.set_source_rgba(0, 0, 0, .95); c.set_line_width(3.4)
for y in range(40, 512, 78): c.move_to(0, y); c.line_to(512, y)
c.stroke(); c.rectangle(0, 0, 13, 512); c.rectangle(499, 0, 13, 512); c.fill(); a = np.frombuffer(srf.get_data(), np.uint8).reshape(512, -1)[:, :512]; save(Image.fromarray(a.copy()).convert('L'), 'fence.webp', 80)
# ---- palm frond (alpha in A)
srf = cairo.ImageSurface(cairo.FORMAT_ARGB32, 512, 128); c = cairo.Context(srf)
for sd in (1, -1):
    for k in range(74):
        t = k / 73; x = 12 + t * 470; L = 58 * math.sin(math.pi * min(1, .16 + t * .80)) ** .7 * rng.uniform(.88, 1.05); g = rng.uniform(.75, 1.1); c.set_source_rgb(.15 * g, .19 * g, .075 * g); c.set_line_width(3.6); c.move_to(x, 64); c.curve_to(x + 14, 64 - sd * L * .4, x + 26, 64 - sd * L * .8, x + 30 + 10 * t, 64 - sd * L); c.stroke()
c.set_source_rgb(.30, .30, .13); c.set_line_width(5); c.move_to(0, 64); c.line_to(496, 64); c.stroke(); a = np.frombuffer(srf.get_data(), np.uint8).reshape(128, 512, 4).copy(); al = a[..., 3:4] / 255.; rgb = np.where(al > .02, a[..., 2::-1] / np.maximum(al, .02), 0); m = (al[..., 0] > .3).astype(np.uint8); bl = cv2.GaussianBlur(rgb * (al > .3), (0, 0), 6) / np.maximum(cv2.GaussianBlur((al > .3).astype(np.float32)[..., 0], (0, 0), 6), .02)[..., None]; rgb = np.where(al > .3, rgb, bl).clip(0, 255); save(Image.fromarray(np.concatenate([rgb, al * 255], -1).astype(np.uint8), 'RGBA'), 'frond.webp', 88, exact=True)
