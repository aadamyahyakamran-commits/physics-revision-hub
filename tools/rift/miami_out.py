# ---------------------------------------------------------------- walking maps: the ground, then every floor of every building
BX = np.array([[*b['min'], *b['max']] for b in w.B]); CELL = {}
for i, b in enumerate(BX):
    for a in range(int(b[0] // 4), int(b[3] // 4) + 1):
        for e in range(int(b[2] // 4), int(b[5] // 4) + 1): CELL.setdefault((a, e), []).append(i)
CELL = {k: BX[v] for k, v in CELL.items()}; NONE = np.zeros((0, 6))
def hit(x, z, y, r=.40, lo=.62, hi=1.75): q = CELL.get((int(x // 4), int(z // 4)), NONE); return bool(((q[:, 0] < x + r) & (q[:, 3] > x - r) & (q[:, 2] < z + r) & (q[:, 5] > z - r) & (q[:, 1] < y + hi) & (q[:, 4] > y + lo)).any()) if len(q) else False
def floor_at(x, z, y): q = CELL.get((int(x // 4), int(z // 4)), NONE); return bool(((q[:, 0] < x) & (q[:, 3] > x) & (q[:, 2] < z) & (q[:, 5] > z) & (abs(q[:, 4] - y) < .12)).any()) if len(q) else False
way = lambda a, b, r=.38: all(not hit(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, a[1] + (b[1] - a[1]) * t, r) for t in np.linspace(0, 1, max(3, int(math.hypot(a[0] - b[0], a[2] - b[2]) / .35))))
G = 2.6; nc = int(2 * HALF / G); cc = lambda i: -HALF + (i + .5) * G; ok = np.zeros((nc, nc), bool); inside = lambda x, z: any(b.R[0] - .3 < x < b.R[2] + .3 and b.R[1] - .3 < z < b.R[3] + .3 for b in w.BLD) or any(q[0] < x < q[2] and q[1] < z < q[3] for q in POOLS)
for j in range(nc):
    for i in range(nc): x, z = cc(i), cc(j); y = at(x, z); ok[j, i] = y > .1 and not inside(x, z) and not hit(x, z, y)
DIR = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]; nav = np.zeros((nc, nc), np.uint8)
for j in range(nc):
    for i in range(nc):
        if ok[j, i]:
            for k, (dx, dz) in enumerate(DIR):
                a, b = i + dx, j + dz
                if 0 <= a < nc and 0 <= b < nc and ok[b, a] and way((cc(i), at(cc(i), cc(j)), cc(j)), (cc(a), at(cc(a), cc(b)), cc(b))): nav[j, i] |= 1 << k
lab = np.zeros((nc, nc), int); best = (0, 0); L_ = 0
for j in range(nc):
    for i in range(nc):
        if nav[j, i] and not lab[j, i]:
            L_ += 1; st = [(i, j)]; lab[j, i] = L_; c = 0
            while st: a, b = st.pop(); c += 1; [(lab.__setitem__((b + dz, a + dx), L_), st.append((a + dx, b + dz))) for k, (dx, dz) in enumerate(DIR) if nav[b, a] >> k & 1 and not lab[b + dz, a + dx]]
            best = max(best, (c, L_))
nav[lab != best[1]] = 0; rl = np.random.RandomState(12); g_ = 2.0
def floors(rects, keep, loot_per=78, name=''):      # a grid of points on each floor, joined where you can walk
    out = []
    for y in sorted({round(r[4], 3) for r in rects}):
        R = [r for r in rects if abs(r[4] - y) < .01]; x0, z0, x1, z1 = min(r[0] for r in R), min(r[1] for r in R), max(r[2] for r in R), max(r[3] for r in R); nx, nz_ = int((x1 - x0) / g_), int((z1 - z0) / g_); sx, sz = (x1 - x0) / nx, (z1 - z0) / nz_; ID = {}
        for a in range(nx):
            for e in range(nz_):
                x, z = x0 + (a + .5) * sx, z0 + (e + .5) * sz
                if any(r[0] - .01 <= x <= r[2] + .01 and r[1] - .01 <= z <= r[3] + .01 for r in R) and floor_at(x, z, y) and not hit(x, z, y, .36): ID[a, e] = w.node(x, y, z)
        for (a, e), i in ID.items():
            for dx, dz in ((1, 0), (0, 1), (1, 1), (1, -1)):
                j = ID.get((a + dx, e + dz))
                if j is not None and way(w.NAV[i], w.NAV[j], .34): w.LINK.append([i, j])
        ks = [k for k in keep if abs(w.NAV[k][1] - y) < .3]
        for k in ks:
            l = sorted((math.hypot(w.NAV[i][0] - w.NAV[k][0], w.NAV[i][2] - w.NAV[k][2]), i) for i in [*ID.values(), *ks] if i != k); m = 0
            for d, i in l[:14]:
                if d < 3.4 and m < 4 and way(w.NAV[k], w.NAV[i], .33): w.LINK.append([k, i]); m += 1
        ar = sum((r[2] - r[0]) * (r[3] - r[1]) for r in R); v = list(ID.values()); out += v
        if v: [w.LOOT.append(w.NAV[v[q]][:3]) for q in rl.choice(len(v), min(len(v), max(1, int(ar / loot_per + rl.rand()))), replace=False)]
    return out
stat = []
for b in w.BLD:
    n0 = len(w.LOOT); ids = floors(b.walk, b.keep); adj = {i: 0 for i in ids}; [adj.__setitem__(p, adj.get(p, 0) + 1) for q in w.LINK[-6000:] for p in q if p in adj]; cand = sorted(ids, key=lambda i: adj[i] + rl.rand() * 3)[:12]; nch = 1 + (b.fl > 2) + (b.fl > 4); py = set()
    for i in cand:
        x, y, z = w.NAV[i][:3]
        if nch and adj[i] >= 1 and y not in py: w.CHEST.append([x, y, z, round(math.atan2((b.R[0] + b.R[2]) / 2 - x, (b.R[1] + b.R[3]) / 2 - z), 2)]); py.add(y); nch -= 1
    stat.append((b.name, len(ids), len(w.LOOT) - n0))
floors(GAR['walk'][1:], [k for k in w.NAVK[:4]], 110); floors(SITE[:-1], w.NAVK[4:], 80)
def joinup(ks):      # points at street level by ramps and scaffolds
    for k in ks:
        x, y, z = w.NAV[k][:3]
        if abs(y - at(x, z)) < .4: w.NAV[k] = [x, round(float(at(x, z)), 2), z, 1]
joinup(w.NAVK); w.LOOT = [q for q in w.LOOT if not hit(q[0], q[2], q[1], .1, .2)]
print('cells', best[0], 'points', len(w.NAV), 'links', len(w.LINK), 'loot', len(w.LOOT), 'chests', len(w.CHEST), 'boxes', len(w.B), 'lamps', len(w.L), 'inst', len(INST), flush=True); print(stat)
# can you get everywhere? walk the whole graph from the street
adjl = {}; [(adjl.setdefault(a, []).append(b), adjl.setdefault(b, []).append(a)) for a, b in w.LINK]; seen = {i for i, q in enumerate(w.NAV) if len(q) > 3 and q[3]}; st = list(seen)
while st: [(seen.add(j), st.append(j)) for j in adjl.get(st.pop(), []) if j not in seen]
RS = {tuple(w.NAV[i][:3]) for i in seen}; ALLN = {tuple(q[:3]) for q in w.NAV}; keepit = lambda q: tuple(q[:3]) not in ALLN or tuple(q[:3]) in RS; w.LOOT = [q for q in w.LOOT if keepit(q)]; w.CHEST = [q for q in w.CHEST if keepit(q)]; print('loot', len(w.LOOT), 'chests', len(w.CHEST)); print('reachable %d of %d' % (len(seen), len(w.NAV))); un = {}
for i, q in enumerate(w.NAV):
    if i not in seen: b_n = next((b.name for b in w.BLD if b.R[0] - 2 < q[0] < b.R[2] + 2 and b.R[1] - 2 < q[2] < b.R[3] + 2), 'other'); un[b_n, q[1]] = un.get((b_n, q[1]), 0) + 1
print('cut off', un)
if 'nav' in sys.argv: f = f'{META}/miami.json'; J = json.load(open(f)); J.update(nav=dict(n=nc, g=G, m=base64.b64encode(nav.tobytes()).decode(), x=w.NAV, l=w.LINK), loot=w.LOOT, chests=w.CHEST); json.dump(J, open(f, 'w'), separators=(',', ':')); sys.exit()
if 'plan' in sys.argv: sys.exit()
exec(open('miami_bake.py').read())
