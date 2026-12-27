"""The walking street and Tha Phae were first modelled whole: with the box houses of their time, bare earth and roads of their own.
Since the old town has the houses and streets of today, only what the map cannot know stays in the two models: the market with its lanterns,
Granny Sai's lantern shop, the gate, the wall, the square, the trees.

  uv run --no-project --with numpy --with scipy --with shapely python -I zones/today.py FULL.glb OUT.glb street|thaphae

FULL.glb: the whole model, as commit 89c6b69 has it. Every piece (corners that touch) stays or goes as one, by where its middle lies.
Places are in metres of the model: x to the east, z to the south."""
import json, os, re, struct, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import Point, Polygon
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'city', 'tools'))
from citydata import read_houses

full, out, zone = sys.argv[1:4]
TYPE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4', 5120: 'i1', 5122: '<i2'}; PARTS = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
raw = open(full, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); blob = raw[28 + n:28 + n + struct.unpack('<I', raw[20 + n:24 + n])[0]]


def read(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; t, k = np.dtype(TYPE[a['componentType']]), PARTS[a['type']]
    at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or t.itemsize * k
    if step == t.itemsize * k: return np.frombuffer(blob, t, a['count'] * k, at).reshape(-1, k)
    b = np.frombuffer(blob, 'u1', step * (a['count'] - 1) + t.itemsize * k, at)
    return b[np.arange(a['count'])[:, None] * step + np.arange(t.itemsize * k)].copy().view(t).reshape(-1, k)


def matrix(x):
    a, b, c, d = x.get('rotation', [0, 0, 0, 1]); m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (b * b + c * c), 2 * (a * b - c * d), 2 * (a * c + b * d)], [2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d)], [2 * (a * c - b * d), 2 * (b * c + a * d), 1 - 2 * (a * a + b * b)]]) * np.array(x.get('scale', [1, 1, 1]))
    m[:3, 3] = x.get('translation', [0, 0, 0]); return m


def pieces(points, faces):
    """which piece every face belongs to: corners at the same place belong together"""
    _, at = np.unique(np.round(points * 500).astype('i8'), axis=0, return_inverse=True); at = at.ravel(); f = at[faces]; size = at.max() + 1
    a, b = np.concatenate([f[:, 0], f[:, 1]]), np.concatenate([f[:, 1], f[:, 2]])
    return connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(size, size)), directed=False)[1][f[:, 0]]


world = json.load(open(os.path.join(HERE, '..', 'world.json')))[zone]; X, Z = world['at']
around = [Polygon([(a - X, c - Z) for a, c in p]).buffer(.35) for p, _, _ in read_houses(os.path.join(HERE, '..', 'city', 'buildings.bin')) if abs(p[0][0] - X) < 190 and abs(p[0][1] - Z) < 190]
own = [(l, -t, r, -b) for l, b, r, t in world['own']]; inside = lambda x, z, rects: any(l <= x <= r and a <= z <= b for l, a, r, b in rects)
built = lambda x, z: not inside(x, z, own) and any(h.contains(Point(x, z)) for h in around)   # a house of the map will stand here
LANE = [(-133.7, -12.6), (-122.5, -12.5), (-109.5, -11.3), (69.7, 8.1), (111.6, 11.3), (119.8, 11.9), (153.8, 14.5)]
beside = lambda x, z: abs(z - np.interp(x, *zip(*LANE)))   # how far from the middle of the walking street

if zone == 'street':
    def stays(name, x, z, low, high, wide):
        if name in ('Ratchadamnoen_soil', 'Ratchadamnoen_road') or wide > 200 or built(x, z): return False
        if name == 'Ratchadamnoen_stone' and high < .2 or name == 'Ratchadamnoen_metal' and high < .06: return False   # kerbs, paint and drains: the town has its own
        if name.startswith('Ratchadamnoen'): return inside(x, z, own) or beside(x, z) < 4.3 and -118 < x < 117
        return -119 < x < 118 and (beside(x, z) < 9 or inside(x, z, own))
else:
    PORCH = [(-50.4, -1.4, -41.8, 2.75)]   # the way up to the lantern: boxes, an awning, the balcony with the ferns
    SQUARE = [(-24, -74, 21, 60), (21, -10, 31, 50), (-32, 57, 12, 118), (-14, -108, -6, -100), (-72, -9, -10, 2)]
    def stays(name, x, z, low, high, wide):
        if re.match('DryGround|Roads|SlopingBrickBanks|MoatWater|MoatLowWall|COL_GROUND', name): return False
        if re.match('Shophouse_Kit|Sign', name): return inside(x, z, PORCH) and .1 < high < 4.6
        if name.startswith('COL'): return inside(x, z, SQUARE + PORCH) and not (built(x, z) and not inside(x, z, PORCH))
        return not (built(x, z) and high < 2.4)

kids = {c for x in doc['nodes'] for c in x.get('children', [])}; todo = [(i, np.eye(4)) for i in range(len(doc['nodes'])) if i not in kids]; place = {}
while todo:
    i, m = todo.pop(); place[i] = m @ matrix(doc['nodes'][i]); todo += [(c, place[i]) for c in doc['nodes'][i].get('children', [])]
new, chunks, size, views, count = dict(doc), [], 0, [], dict(before=0, after=0); accessors, meshes, kept_mesh = [], [], {}


def store(data, target, kind, like=None):
    global size
    b = data.tobytes(); pad = -size % 4; chunks.append(b'\0' * pad + b); views.append(dict(buffer=0, byteOffset=size + pad, byteLength=len(b), target=target)); size += pad + len(b)
    a = dict(bufferView=len(views) - 1, componentType={'u1': 5121, '<u2': 5123, '<u4': 5125, '<f4': 5126, 'i1': 5120, '<i2': 5122}[data.dtype.str.replace('|', '')], count=len(data), type=kind)
    if like and like.get('normalized'): a['normalized'] = True
    if like and 'min' in like: a.update(min=[float(v) for v in data.min(0)], max=[float(v) for v in data.max(0)])
    accessors.append(a); return len(accessors) - 1


def shrink(node, mesh):
    """the primitives of a mesh without the pieces that go"""
    x, m, prims = doc['nodes'][node], place[node], []
    for p in doc['meshes'][mesh]['primitives']:
        v, f = read(p['attributes']['POSITION']), read(p['indices']).reshape(-1, 3).astype('i8'); w = v.astype('f8') @ m[:3, :3].T + m[:3, 3]; count['before'] += len(f); q = pieces(w, f); keep = np.zeros(q.max() + 1, bool)
        one = not x['name'].startswith(('Ratchadamnoen', 'Shophouse_Kit'))   # a thing of its own stays or goes whole
        lo, hi = np.full((q.max() + 1, 3), 9e9), np.full((q.max() + 1, 3), -9e9)
        for c in range(3): np.minimum.at(lo, q, w[f[:, c]]); np.maximum.at(hi, q, w[f[:, c]])
        if one: lo[:], hi[:] = lo.min(0), hi.max(0)
        for k in range(len(keep)): keep[k] = stays(x['name'], *((lo[k] + hi[k]) / 2)[[0, 2]], lo[k][1], hi[k][1], max(hi[k] - lo[k])) if not (one and k) else keep[0]
        f = f[keep[q]]; count['after'] += len(f)
        if not len(f): continue
        used, g = np.unique(f, return_inverse=True); g = g.reshape(-1, 3)
        prims.append(dict({k: v for k, v in p.items() if k not in ('attributes', 'indices')}, attributes={k: store(read(a)[used], 34962, doc['accessors'][a]['type'], doc['accessors'][a]) for k, a in p['attributes'].items()},
                          indices=store(g.astype('<u4' if len(used) > 65535 else '<u2').reshape(-1, 1), 34963, 'SCALAR')))
    return prims


# Meshes that several nodes share are written once and stay whole.
shared = {}; nodes = []; number = {}; dropped = []
for i, x in enumerate(doc['nodes']):
    x = dict(x)
    if 'mesh' in x:
        users = [k for k, y in enumerate(doc['nodes']) if y.get('mesh') == x['mesh']]
        if len(users) > 1:
            v = np.concatenate([read(p['attributes']['POSITION']) for p in doc['meshes'][x['mesh']]['primitives']]).astype('f8') @ place[i][:3, :3].T + place[i][:3, 3]; lo, hi = v.min(0), v.max(0); c = (lo + hi) / 2
            t = sum(doc['accessors'][p['indices']]['count'] // 3 for p in doc['meshes'][x['mesh']]['primitives']); count['before'] += t
            if not stays(x['name'], c[0], c[2], lo[1], hi[1], max(hi - lo)): dropped.append(x['name']); continue
            count['after'] += t
            if x['mesh'] not in shared:
                shared[x['mesh']] = len(meshes)
                meshes.append(dict(doc['meshes'][x['mesh']], primitives=[dict({k: v for k, v in p.items() if k not in ('attributes', 'indices')}, attributes={k: store(read(a), 34962, doc['accessors'][a]['type'], doc['accessors'][a]) for k, a in p['attributes'].items()}, indices=store(read(p['indices']), 34963, 'SCALAR')) for p in doc['meshes'][x['mesh']]['primitives']]))
            x['mesh'] = shared[x['mesh']]
        else:
            prims = shrink(i, x['mesh'])
            if not prims: dropped.append(x['name']); continue
            meshes.append(dict(doc['meshes'][x['mesh']], primitives=prims)); x['mesh'] = len(meshes) - 1
    number[i] = len(nodes); nodes.append(x)
for x in nodes:
    if 'children' in x:
        x['children'] = [number[c] for c in x['children'] if c in number]
        if not x['children']: del x['children']
new.update(nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, scenes=[dict(s, nodes=[number[i] for i in s['nodes'] if i in number]) for s in doc['scenes']]); body = b''.join(chunks); body += b'\0' * (-len(body) % 4); new['buffers'] = [dict(byteLength=len(body))]
head = json.dumps(new, ensure_ascii=False, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(head) + len(body)) + struct.pack('<II', len(head), 0x4E4F534A) + head + struct.pack('<II', len(body), 0x004E4942) + body)
names = {}
for d in dropped: k = re.sub(r'[._]?\d+$', '', re.sub(r'\.\d+$', '', d)); names[k] = names.get(k, 0) + 1
print(zone, count, 'megabytes', round(len(raw) / 1e6, 1), '->', round(os.path.getsize(out) / 1e6, 1), '\nleft out:', names)
