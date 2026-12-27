"""Streets as wide as they really are, and no house on a street.

  uv run --no-project --with shapely --with numpy python -I city/tools/clear-streets.py FROM_FOLDER TO_FOLDER game/shut-streets.json

FROM_FOLDER holds city.json and buildings.bin as the public tools make them. The points named in shut-streets.json stay where they are, because that file
names pieces of street by their ends. The outlines of the houses come from other pictures than the lines of the
streets, a few metres apart, and the map does not say how wide a lane is: 4,500 of 8,700 small streets had a house in them. This tool
 1. measures along every street how much room there is between the houses on both sides, and writes the width of the street into city.json as `w`
    (metres; only where it is narrower than its kind usually is),
 2. moves the line of a small street into the middle of that room where it lies to one side (at most 1.6 m),
 3. cuts back what still reaches into the street.
Prints what it changed. Houses keep their order; those that vanish leave no hole in lists because the lists are made afterwards."""
import collections, json, math, os, sys
import numpy as np
from shapely.geometry import LineString, Polygon, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from citydata import read_houses, usual, write_city, write_houses

src, out, shut = sys.argv[1:4]
FIXED = {tuple(q) for l in json.load(open(shut)).values() for a, b, c, d in l for q in ((a, b), (c, d))}
NARROW, KERB, STEP, LOOK, SHIFT = 3.3, .35, 3., 9., 1.6   # metres: narrowest street a car gets; between street and wall; between two measurements; how far to look; furthest move of a line
city, houses = json.load(open(os.path.join(src, 'city.json'))), read_houses(os.path.join(src, 'buildings.bin'))
polys = [Polygon(p).buffer(0) for p, _, _ in houses]
tree = STRtree(polys)
small = lambda r: r['k'] in ('residential', 'unclassified', 'service')
count = collections.Counter()


def room(x, z, nx, nz):
    """free metres from a point of the line to the first house on either side of it (LOOK if there is none)"""
    free = []
    for s in (1, -1):
        ray = LineString([(x, z), (x + nx * s * LOOK, z + nz * s * LOOK)]); best = LOOK
        for i in tree.query(ray):
            g = polys[i].intersection(ray)
            if not g.is_empty: best = min(best, Point(x, z).distance(g))
        free.append(best)
    return free


def along(p):
    """points in the middle of every three metres of a line: which piece, how far along it (0 to 1), where, and the direction across it"""
    for i, ((ax, az), (bx, bz)) in enumerate(zip(p, p[1:])):
        d = math.hypot(bx - ax, bz - az)
        if d < .5: continue
        n = max(1, round(d / STEP))
        for k in range(n):
            t = (k + .5) / n; yield i, t, ax + (bx - ax) * t, az + (bz - az) * t, -(bz - az) / d, (bx - ax) / d


# ---------- 1: into the middle. Points that several streets share must stay together, so a point moves by the mean of what they ask.
ask = collections.defaultdict(list)
for r in filter(small, city['roads']):
    for i, t, x, z, nx, nz in along(r['p']):
        a, b = room(x, z, nx, nz)
        # A house over the line itself says nothing about where the middle is, and neither does an open side.
        shift = max(-SHIFT, min(SHIFT, (a - b) / 2)) if min(a, b) > .05 and a + b < 11 else 0
        for q, share in ((tuple(r['p'][i]), 1 - t), (tuple(r['p'][i + 1]), t)): ask[q].append((nx * shift, nz * shift, share))
moved = {}
for q, l in ask.items():
    k = sum(v[2] for v in l) or 1; dx, dz = sum(v[0] * v[2] for v in l) / k, sum(v[1] * v[2] for v in l) / k
    if math.hypot(dx, dz) > .15: moved[q] = (dx, dz)
# Not the points that lie on a bigger street: there the small one ends.
for q in FIXED: moved.pop(q, None)
for r in city['roads']:
    if not small(r):
        for q in r['p']: moved.pop(tuple(q), None)
for r in city['roads']:
    if small(r): r['p'] = [[round(x + moved.get((x, z), (0, 0))[0], 1), round(z + moved.get((x, z), (0, 0))[1], 1)] for x, z in r['p']]
    keep = [r['p'][0]]
    for q in r['p'][1:]:
        if q != keep[-1]: keep.append(q)
    r['p'] = keep
city['roads'] = [r for r in city['roads'] if len(r['p']) > 1]
print('points of small streets moved', len(moved), 'by', round(float(np.mean([math.hypot(*v) for v in moved.values()])), 2), 'm on average')

# ---------- 2: how wide. Four of five measurements have at least this much room: one porch that stands out does not make a lane narrow.
for r in filter(small, city['roads']):
    half = sorted(v for v in (min(room(x, z, nx, nz)) for _, _, x, z, nx, nz in along(r['p'])) if v > .05)
    if half: 
        w = max(NARROW, 2 * (half[int(len(half) * .2)] - KERB))
        if w < usual(r) - .05: r['w'] = round(w, 1); count['narrower streets'] += 1

# ---------- 3: no house on a street
lines = [LineString(r['p']) for r in city['roads']]
lanes = [l.buffer((r.get('w') or usual(r)) / 2 + (KERB if small(r) else .6), cap_style=2 if len(r['p']) > 1 else 1, join_style=1) for l, r in zip(lines, city['roads'])]
on = STRtree(lanes); result = []
for (p, h, f), g in zip(houses, polys):
    near = [lanes[i] for i in on.query(g) if lanes[i].intersects(g)]
    if not near: result.append([p, h, f]); continue
    lane = unary_union(near); left = g.difference(lane)
    if g.area - left.area < .4: result.append([p, h, f]); continue
    parts = sorted((k for k in (left.geoms if hasattr(left, 'geoms') else [left]) if k.geom_type == 'Polygon'), key=lambda k: -k.area)
    parts = [k for k in parts[:3] if k.area > 14 and k.area > .12 * g.area]
    count['houses cut back'] += 1
    if not parts: count['houses gone'] += 1; continue
    for k in parts:
        # No splinters: thin tongues go, and what is left gets few corners.
        t = k.buffer(-.7, join_style=2).buffer(.7, join_style=2).intersection(k); t = max(t.geoms, key=lambda v: v.area) if hasattr(t, 'geoms') and len(t.geoms) else t
        t = (t if t.geom_type == 'Polygon' and t.area > .7 * k.area else k).simplify(.25)
        c = list(t.exterior.coords)[:-1]
        if len(c) >= 3 and t.area > 12: result.append([c, h, f]); count['pieces'] += 1
os.makedirs(out, exist_ok=True)
n, corners = write_houses(os.path.join(out, 'buildings.bin'), result); write_city(os.path.join(out, 'city.json'), city)
w = sorted(r['w'] for r in city['roads'] if 'w' in r)
print(dict(count), 'houses', len(houses), '->', n, 'corners', corners, 'bytes', os.path.getsize(os.path.join(out, 'buildings.bin')))
print('widths of the narrower streets: 10 %% %.1f, half %.1f, 90 %% %.1f m' % (w[len(w) // 10], w[len(w) // 2], w[len(w) * 9 // 10]))
