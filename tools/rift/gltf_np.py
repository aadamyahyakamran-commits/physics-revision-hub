# Small glTF reader: meshes, skins, node transforms and animations as numpy arrays.
import json, struct, os, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
class G:
    def __init__(s, path):
        b = open(path, 'rb').read(); s.dir = os.path.dirname(path)
        if b[:4] == b'glTF': n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); o = 20 + n; bl = struct.unpack('<I', b[o:o + 4])[0]; s.bin = [b[o + 8:o + 8 + bl]]
        else: s.j = json.loads(b); s.bin = [open(os.path.join(s.dir, x['uri']), 'rb').read() for x in s.j['buffers']]
        s.names = [n.get('name', '') for n in s.j['nodes']]; s.parent = {c: i for i, n in enumerate(s.j['nodes']) for c in n.get('children', [])}
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0); sz = np.dtype(t).itemsize * c; buf = s.bin[v['buffer']]
        if st and st != sz: x = np.stack([np.frombuffer(buf, t, c, o + k * st) for k in range(a['count'])])
        else: x = np.frombuffer(buf, t, c * a['count'], o).reshape(-1, c)
        x = x.astype(np.float64) if t == np.float32 else x
        if a.get('normalized'): x = x / np.iinfo(t).max
        return x
    def trs(s, i):
        n = s.j['nodes'][i]; return np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float)
    def glob(s, over=None):      # name -> 4x4 world matrix. over: name -> replacement local quaternion
        M = {}
        def go(i):
            if i in M: return M[i]
            t, q, sc = s.trs(i); q = (over or {}).get(s.names[i], q); L = np.eye(4); L[:3, :3] = qm(q) * sc; L[:3, 3] = t; M[i] = go(s.parent[i]) @ L if i in s.parent else L; return M[i]
        return {s.names[i]: go(i) for i in range(len(s.names))}
    def skin(s): k = s.j['skins'][0]; return [s.names[i] for i in k['joints']], s.acc(k['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    def mesh(s, name):
        P = [m for m in s.j['meshes'] if m['name'] == name][0]['primitives'][0]; A = P['attributes']; return dict(p=s.acc(A['POSITION']), n=s.acc(A['NORMAL']), uv=s.acc(A['TEXCOORD_0']), j=s.acc(A['JOINTS_0']).astype(int), w=s.acc(A['WEIGHTS_0']), i=s.acc(P['indices']).reshape(-1, 3).astype(int))
    def anim(s, name):      # node name -> {path: (times, values)}
        a = [x for x in s.j['animations'] if x['name'] == name][0]; o = {}
        for c in a['channels']: sm = a['samplers'][c['sampler']]; o.setdefault(s.names[c['target']['node']], {})[c['target']['path']] = (s.acc(sm['input'])[:, 0], s.acc(sm['output']))
        return o
def qm(q): x, y, z, w = q / np.linalg.norm(q); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
def bone_of(n):      # fingers and tips fold into the hand / ball / head they hang off
    if n in BONES: return BONES.index(n)
    s = n[-1]
    if n.startswith(('index', 'middle', 'ring', 'pinky', 'thumb')): return BONES.index('hand_' + s)
    if n.startswith('ball'): return BONES.index('ball_' + s)
    return 0
