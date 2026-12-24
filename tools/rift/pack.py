"""Pack the agents (agents.py output) and the animation clips for the web.
   python pack.py <pack dir with anim/> <agents dir> <public/rift>"""
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gltf_np import *
SRC, AG, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
IDS = ['volt', 'wraith', 'bastion', 'hawk', 'pulse', 'blaze']
def weld(rec, idx):      # corners that differ only by a slightly different baked shade become one vertex
    key = rec[:, [0, 1, 2, 3, 4, 5, 9, 11, 12, 13, 14] if rec.shape[1] > 14 else [0, 1, 2, 3, 4, 5, 9, 11, 12, 13]]; key = key.copy(); key[:, 3:6] = np.round(key[:, 3:6] / 12); _, g = np.unique(key, axis=0, return_inverse=True); g = g.ravel(); o = np.argsort(g, kind='stable'); new = np.zeros(len(rec), int); out = []
    i = 0
    while i < len(o):
        j = i
        while j < len(o) and g[o[j]] == g[o[i]]: j += 1
        cl = []
        for k in o[i:j]:
            c = rec[k, 6:9]
            for q in cl:
                if np.abs(q[0] / q[1] - c).max() < 26: q[0] = q[0] + c; q[1] += 1; q[2] += rec[k, 3:6]; break
            else: q = [c.astype(float), 1, rec[k, 3:6].astype(float), k, len(out)]; cl.append(q); out.append(q)
            new[k] = q[4]
        i = j
    R = np.stack([np.r_[rec[q[3], :3], np.round(q[2] / max(1e-6, np.linalg.norm(q[2])) * 127), np.round(q[0] / q[1]), rec[q[3], 9:]] for q in out]).astype(int); return R, new[idx]
meta = {'bones': BONES, 'agents': {}, 'clips': {}}
for a in IDS:
    m = {}
    for lod in ('', '_lo'):
        d = np.load(f'{AG}/{a}{lod}.npz'); rec, idx = weld(d['rec'], d['idx']); t = idx.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        _, first = np.unique(t.ravel(), return_index=True); order = t.ravel()[np.sort(first)]; inv = np.zeros(len(rec), int); inv[order] = np.arange(len(order)); rec = rec[order]; t = inv[t]; n = len(rec)      # vertices in the order they are drawn
        gl = np.where(rec[:, 10] > 0, 128 + rec[:, 10] // 2, rec[:, 9] // 2)
        P = np.c_[rec[:, :3], rec[:, 11] + rec[:, 12] * 32].astype('<i2'); N = np.c_[rec[:, 3:6], np.round(rec[:, 13] / 255 * 127)].astype(np.int8); C = np.c_[rec[:, 6:9], np.clip(gl, 0, 255)].astype(np.uint8)
        open(f'{OUT}/{a}{lod}.bin', 'wb').write(P.tobytes() + N.tobytes() + C.tobytes() + t.ravel().astype('<u2').tobytes()); m['lo' if lod else 'hi'] = [n, len(t) * 3]; print(a + lod, n, len(t), os.path.getsize(f'{OUT}/{a}{lod}.bin') // 1024, 'KB')
        m['J'] = np.round(d['J'], 4).tolist()
    meta['agents'][a] = m
CL = {'UAL1_Standard': dict(idle='Idle_Loop', walk='Walk_Loop', jog='Jog_Fwd_Loop', sprint='Sprint_Loop', cidle='Crouch_Idle_Loop', cwalk='Crouch_Fwd_Loop', jump='Jump_Start', air='Jump_Loop', land='Jump_Land', roll='Roll', death='Death01', hit='Hit_Chest', use='Interact', dance='Dance_Loop'),
      'UAL2_Standard': dict(slidein='Slide_Start', slide='Slide_Loop', slideout='Slide_Exit', mantle='ClimbUp_1m', drink='Consume', open='Chest_Open', throw='OverhandThrow', fold='Idle_FoldArms_Loop', swing='Sword_Regular_A', punch='Melee_Hook')}
FPS = 24; buf = b''
S = np.diag([-1, 1, -1.])
def mq(R):
    K = np.array([[R[0, 0] - R[1, 1] - R[2, 2], 0, 0, 0], [R[0, 1] + R[1, 0], R[1, 1] - R[0, 0] - R[2, 2], 0, 0], [R[0, 2] + R[2, 0], R[1, 2] + R[2, 1], R[2, 2] - R[0, 0] - R[1, 1], 0], [R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1], R[0, 0] + R[1, 1] + R[2, 2]]]) / 3; w, v = np.linalg.eigh(K); return v[:, -1]
for f, cs in CL.items():
    g = G(f'{SRC}/anim/{f}.glb'); nm, ib = g.skin(); rest = {n: np.linalg.inv(m) for n, m in zip(nm, ib)}; av = [x['name'] for x in g.j['animations']]
    ortho = lambda M: M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0)
    gn = lambda b: next(n for n in nm if n == b or n.lower() == b.lower())
    N = {b: gn(b) for b in BONES}; R0 = {b: ortho(rest[N[b]]) for b in BONES}; p0 = rest[N['pelvis']][:3, 3]; ph = p0[1]
    top = np.eye(4)
    for c, n in cs.items():
        if n not in av: print('no clip', n, av); continue
        A = g.anim(n); T = max(t[-1] for x in A.values() for t, _ in x.values()); K = max(2, int(round(T * FPS)) + 1); Q = np.zeros((K, 22, 4)); O = np.zeros((K, 3)); base = [dict(x) for x in g.j['nodes']]
        for k in range(K):
            tt = T * k / (K - 1)
            for i, nd in enumerate(g.j['nodes']):
                x = A.get(g.names[i])
                if not x: continue
                for path, (tm, v) in x.items():
                    j = min(max(np.searchsorted(tm, tt) - 1, 0), len(tm) - 1); j2 = min(j + 1, len(tm) - 1); u = 0 if j2 == j else min(1, max(0, (tt - tm[j]) / (tm[j2] - tm[j]))); a, b = v[j], v[j2]
                    if path == 'rotation' and a @ b < 0: b = -b
                    nd[path] = list(a * (1 - u) + b * u)
            M = g.glob()
            for i, b in enumerate(BONES): Q[k, i] = mq(S @ ortho(M[N[b]]) @ R0[b].T @ S)
            O[k] = S @ (M[N['pelvis']][:3, 3] - p0) / ph
        g.j['nodes'][:] = base
        for k in range(1, K): s = np.sign((Q[k] * Q[k - 1]).sum(1)); Q[k] *= np.where(s == 0, 1, s)[:, None]
        foot = O[:, 1].min(); meta['clips'][c] = [len(buf), K, round(float(T), 3)]; buf += np.round(Q * 32767).astype('<i2').tobytes() + np.round(np.clip(O, -3.9, 3.9) * 8000).astype('<i2').tobytes(); print(c, K, round(T, 2), 'pelvis', O.min(0).round(2), O.max(0).round(2))
open(f'{OUT}/clips.bin', 'wb').write(buf); json.dump(meta, open(f'{OUT}/chars.json', 'w'), separators=(',', ':')); print('clips', len(buf) // 1024, 'KB')
