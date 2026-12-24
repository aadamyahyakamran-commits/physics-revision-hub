# The circuit: centre line, widths, racing line, target speeds, run-off, barriers and where everything stands.
# Everything downstream (the game and the Blender world build) reads the files this writes.
#   python track.py <outdir> [plot]
import sys, json, math
import numpy as np
from scipy.ndimage import gaussian_filter1d, minimum_filter1d, maximum_filter1d
from scipy.optimize import lsq_linear
from scipy.sparse import diags, lil_matrix, csr_matrix, vstack
from scipy.spatial import cKDTree
OUT = sys.argv[1]; DS = 2.0
# corners as a polygon with a radius at each point, driven clockwise. Metres, x east, y north
V = [(545, 0, 27), (522, -165, 95), (655, -300, 105), (668, -468, 22), (612, -482, 22), (520, -318, 62), (300, -262, 95), (150, -560, 52), (-470, -640, 34), (-505, -520, 34), (-660, -505, 58), (-745, -300, 120), (-640, -165, 40), (-735, 0, 48)]
def fillet(V):
    P = []; n = len(V)
    for i in range(n):
        a, b, c = np.array(V[i - 1][:2], float), np.array(V[i][:2], float), np.array(V[(i + 1) % n][:2], float); r = V[i][2]; u = (a - b) / np.linalg.norm(a - b); w = (c - b) / np.linalg.norm(c - b)
        ang = math.acos(np.clip(u @ w, -1, 1)); t = r / math.tan(ang / 2); lim = min(np.linalg.norm(a - b), np.linalg.norm(c - b)) * .98
        if t > lim: print('corner', i, 'too tight for its radius', round(t), round(lim))
        s, e = b + u * t, b + w * t; m = b + (u + w) / np.linalg.norm(u + w) * (r / math.sin(ang / 2)); a0, a1 = math.atan2(*(s - m)[::-1]), math.atan2(*(e - m)[::-1]); d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        P += [m + r * np.array([math.cos(a0 + d * k), math.sin(a0 + d * k)]) for k in np.linspace(0, 1, max(4, int(abs(d) * r / 1.0)))]
    return np.array(P)
def resample(P, ds, n=None):
    Q = np.vstack([P, P[:1]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; n = n or int(round(L[-1] / ds)); s = np.arange(n) * L[-1] / n; return np.stack([np.interp(s, L, Q[:, k]) for k in range(Q.shape[1])], 1), L[-1]
g = lambda a, sig: gaussian_filter1d(a, sig, axis=0, mode='wrap')
C, _ = resample(fillet(V), .5); C = g(C, 9 / .5); C, LEN = resample(C, DS); N = len(C); DS = LEN / N
i0 = np.argmin(np.hypot(C[:, 0] - 130, C[:, 1])); C = np.roll(C, -i0, axis=0); S = np.arange(N) * DS      # start line
D = (np.roll(C, -1, 0) - np.roll(C, 1, 0)); D /= np.linalg.norm(D, axis=1)[:, None]; H = np.unwrap(np.arctan2(D[:, 1], D[:, 0])); K = g((np.roll(H, -1) - np.roll(H, 1) + math.pi) % (2 * math.pi) - math.pi, 1.5) / (2 * DS)   # + is a left turn
NL = np.stack([-D[:, 1], D[:, 0]], 1)                                                                           # points to the driver's left
print('length', round(LEN), 'm', N, 'stations; tightest radius', round(1 / np.abs(K).max(), 1))
idx = lambda x, y: int(np.argmin(np.hypot(C[:, 0] - x, C[:, 1] - y)))
# height: a climb to the hairpin, down to the back straight, a rise through the marina corners
hp = [(130, 0, 0), (500, 0, .6), (560, -165, 3.5), (690, -380, 9.5), (640, -470, 10.5), (520, -330, 8.5), (300, -290, 5.5), (170, -540, 1.2), (-150, -600, .4), (-440, -630, .8), (-520, -540, 2.0), (-690, -480, 4.5), (-735, -300, 5.2), (-660, -170, 3.6), (-700, -20, 1.6), (-500, 0, .4)]
ii = [idx(a, b) for a, b, _ in hp]; o = np.argsort(ii); xs = S[np.array(ii)[o]]; ys = np.array([h for *_, h in hp])[o]; E = np.interp(S, np.r_[xs - LEN, xs, xs + LEN], np.r_[ys, ys, ys]); E = g(E, 45 / DS)
BANK = np.clip(g(K, 10) * 55, -.075, .075)                                                                     # radians, + drops to the left on left turns
W = 6.8 + .9 * np.exp(-((S - 0) / 260) ** 2) + .9 * np.exp(-((S - LEN) / 420) ** 2); W += 1.0 * np.clip(g((np.abs(K) > 1 / 60).astype(float), 12) * 1.6, 0, 1); W = g(W, 14)
# ---- racing line: smallest bends that fit between the kerbs
m = W - 1.15; d2 = lambda a: np.roll(a, -1, 0) - 2 * a + np.roll(a, 1, 0); r = np.arange(N); rows = []
for c in (0, 1): rows.append(csr_matrix((np.r_[np.roll(NL[:, c], -1), -2 * NL[:, c], np.roll(NL[:, c], 1)], (np.r_[r, r, r], np.r_[(r + 1) % N, r, (r - 1) % N])), shape=(N, N)))
reg = csr_matrix((np.r_[np.full(N, .004), np.full(N, -.004)], (np.r_[r, r], np.r_[(r + 1) % N, r])), shape=(N, N)); A = vstack(rows + [reg]); b = np.r_[-d2(C)[:, 0], -d2(C)[:, 1], np.zeros(N)]
sol = lsq_linear(A, b, bounds=(-m, m), max_iter=400, lsmr_tol='auto'); e = g(sol.x, 2.0); RL = C + NL * e[:, None]
dl = np.linalg.norm(np.roll(RL, -1, 0) - RL, axis=1); T = np.roll(RL, -1, 0) - RL; hr = np.unwrap(np.arctan2(T[:, 1], T[:, 0])); KR = g((hr - np.roll(hr, 1) + math.pi) % (2 * math.pi) - math.pi, 1.5) / dl
# ---- speeds the car can hold there (same numbers as the game's physics)
PH = dict(m=800., mu=1.72, cl=4.7, cd=1.18, P=735e3, rho=1.2, brake=1.0); ga = 9.81
grip = lambda v: PH['mu'] * (ga + .5 * PH['rho'] * PH['cl'] * v * v / PH['m'])
v = np.full(N, 96.)
for i in range(N):
    k = abs(KR[i]); den = k - PH['mu'] * .5 * PH['rho'] * PH['cl'] / PH['m']
    if den > 1e-5: v[i] = min(96., math.sqrt(PH['mu'] * ga / den))
for _ in range(3):
    for i in range(2 * N - 1, -1, -1):
        i %= N; j = (i + 1) % N; gm = grip(v[j]); lat = v[j]**2 * abs(KR[j]); a = math.sqrt(max(0, gm * gm - lat * lat)) * .92 + .5 * PH['rho'] * PH['cd'] * v[j]**2 / PH['m']; v[i] = min(v[i], math.sqrt(v[j]**2 + 2 * a * dl[i]))
    for i in range(2 * N):
        i %= N; j = (i + 1) % N; gm = grip(v[i]); lat = v[i]**2 * abs(KR[i]); tr = math.sqrt(max(0, gm * gm - lat * lat)) * .56; a = min(tr, PH['P'] / max(v[i], 12) / PH['m']) - .5 * PH['rho'] * PH['cd'] * v[i]**2 / PH['m']; v[j] = min(v[j], math.sqrt(max(1, v[i]**2 + 2 * a * dl[i])))
LAP = float(np.sum(dl / v)); print('lap', round(LAP, 2), 's top', round(v.max() * 3.6), 'slowest', round(v.min() * 3.6))
# ---- corners: name them by where the curvature peaks
ak = np.abs(g(K, 6)); on = ak > 1 / 260; corners = []; i = 0
st = np.where(~on)[0][0]
j = 0
while j < N:
    a = (st + j) % N
    if on[a]:
        n = 0
        while on[(a + n) % N] and n < N: n += 1
        seg = [(a + q) % N for q in range(n)]; sg = np.sign(K[seg]); cut = [0] + [q for q in range(1, n) if sg[q] != sg[q - 1]] + [n]
        for p, q in zip(cut, cut[1:]):
            if (q - p) * DS > 18: s2 = seg[p:q]; ap = s2[int(np.argmax(ak[s2]))]; corners.append((s2[0], ap, s2[-1], int(np.sign(K[ap]))))
        j += n
    else: j += 1
corners.sort(key=lambda c: c[1]); print('corners', [(k + 1, 'L' if c[3] > 0 else 'R', round(S[c[1]]), 'r%d' % (1 / abs(K[c[1]])), '%dkm/h' % (v[c[1]] * 3.6)) for k, c in enumerate(corners)])
# ---- run-off: how far the wall stands from the track edge on each side
def others(side):    # room before another bit of track gets in the way
    t = cKDTree(C); out = np.full(N, 200.)
    for i in range(N):
        for off in (8, 16, 24, 32, 40, 50, 60, 72):
            p = C[i] + NL[i] * side * (W[i] + off); near = [q for q in t.query_ball_point(p, 16) if min((q - i) % N, (i - q) % N) * DS > 60]
            if near: out[i] = max(4, off - 11); break
    return out
RO = {}
for side in (1, -1):
    w = np.full(N, 7.5)
    for a, ap, c, sg in corners:
        sp = v[(a - int(30 / DS)) % N]; hard = np.clip((sp - 30) / 55, 0, 1); outside = -sg
        for q in range(-int(40 / DS), int(((c - a) % N) + 70 / DS)):
            k = (a + q) % N; u = q * DS / max(1, ((c - a) % N) * DS)
            if side == outside: w[k] = max(w[k], 9 + hard * 30 * math.exp(-((u - .55) / .75) ** 2))
            else: w[k] = max(w[k], 8.5)
    w = np.minimum(w, others(side)); inner = np.where(K * side > 0, np.abs(K), 0); lim = np.where(inner > 1e-4, .80 / np.maximum(inner, 1e-4) - W, 200); w = np.minimum(w, minimum_filter1d(np.maximum(lim, 3.5), 9, mode='wrap')); w = minimum_filter1d(w, 9, mode='wrap'); w = g(w, 9); RO[side] = np.maximum(w, 3.5)
L_, R_ = RO[1], RO[-1]
pit = (S > LEN - 640) | (S < 330)                # pit lane side (driver's right): the pit wall sits close
pm = g(pit.astype(float), 6); R_ = R_ * (1 - pm) + 5.0 * pm; L_ = np.where((S > LEN - 560) | (S < 300), np.minimum(L_, 7), L_); L_ = g(L_, 6)
# ---- kerbs: inside at the apex, outside on the way in and out
KB = {1: np.zeros(N), -1: np.zeros(N)}
for a, ap, c, sg in corners:
    if 1 / abs(K[ap]) > 210: continue
    n = (c - a) % N
    for q in range(-int(8 / DS), n + int(8 / DS)): KB[sg][(a + q) % N] = 1
    for q in range(int(-26 / DS), int(6 / DS)): KB[-sg][(a + q) % N] = 1
    for q in range(int(-12 / DS), int(46 / DS)): KB[-sg][(c + q) % N] = 1
KB = {k: np.clip(g(x, 1.2) * 1.0, 0, 1) for k, x in KB.items()}
# ---- DRS: the two longest flat-out stretches
flat = v > 62; drs = [(int(LEN - 560), int(250)), (0, 0)]
bs = idx(110, -575); be = idx(-330, -622); drs = [[round(LEN - 600), 270], [round(S[bs]), round(S[be])]]; det = [round(LEN - 760), round(S[idx(190, -470)])]
sect = [round(S[idx(470, -300)]), round(S[idx(-300, -618)])]
if 'plot' in sys.argv:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    f, ax = plt.subplots(figsize=(15, 9)); ax.set_aspect('equal'); ax.set_facecolor('#222')
    for sd, w, r in ((1, W, L_), (-1, W, R_)): q = C + NL * (sd * (w + r))[:, None]; ax.plot(*np.vstack([q, q[:1]]).T, color='#c66', lw=.8); q = C + NL * (sd * w)[:, None]; ax.plot(*np.vstack([q, q[:1]]).T, color='w', lw=1)
    sc = ax.scatter(RL[:, 0], RL[:, 1], c=v * 3.6, s=5, cmap='turbo'); plt.colorbar(sc)
    for k, c in enumerate(corners): ax.text(*(C[c[1]] - NL[c[1]] * c[3] * 45), str(k + 1), color='yellow', fontsize=14)
    for s in range(0, int(LEN), 250): ax.text(*C[int(s / DS)], str(s), color='cyan', fontsize=7)
    plt.savefig('/tmp/track.png', dpi=80, bbox_inches='tight')
R3 = lambda a, n=3: [round(float(x), n) for x in a]
json.dump(dict(len=LEN, n=N, ds=DS, x=R3(C[:, 0]), y=R3(C[:, 1]), z=R3(E), k=R3(K, 6), w=R3(W, 2), rl=R3(L_, 2), rr=R3(R_, 2), kl=R3(KB[1], 2), kr=R3(KB[-1], 2), bank=R3(BANK, 4), e=R3(e, 2), v=R3(v, 2), kr_=R3(KR, 6), corners=[[int(a), int(b), int(c), int(d)] for a, b, c, d in corners], drs=drs, det=det, sect=sect, lap=LAP, ph=PH), open(OUT + '/track.json', 'w'))
