"""The land around the town: the real roads and houses between the edge of city.json's first box and the shore of the game, the mountain with its
villages and the road up to Doi Suthep, Phuphing and Doi Pui among them.

  U="uv run --no-project --with shapely --with numpy --with pillow --with rasterio python -I"
  $U city/tools/region.py CITY_FOLDER RAW OUT_FOLDER

CITY_FOLDER  city.json, buildings.bin, roofs.bin, coast.json, satellite.jpg, satellite-west.jpg as they are in the game; world.json lies beside it.
RAW          ways.json, grounds.json and lakes.json (Overpass, the questions are in README.md), overture.geojsonl (overturemaps download -t building),
             and one folder for every piece of land with heights.npy and heights.json (tools/heights.py of laris-co/chiang-mai-traffic-wasm)
Writes city.json, buildings.bin and roofs.bin again. What was in them keeps its place and its number; the new roads and houses come after it. Run it on
files that have been through clear-streets.py and houses.py, once: a second run stops.

The rules are those of the public tools: outlines of 20 m2 and more that the source is sure of (0.7), height = the one given, else floors x 3.2 m, else the
middle value of Google's raster inside the outline, else 4.5 m, marked as assumed. Streets get their width and houses are kept off them by
clear-streets.py, as in the town. Data (c) OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings, ODbL 1.0; Copernicus Sentinel data."""
import collections, glob, json, math, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import transform
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.prepared import prep
from shapely.strtree import STRtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from citydata import flat, read_houses, usual, write_city, write_houses

folder, raw, out = sys.argv[1:4]
SMALLEST, SURE, FLOOR, LOW, HIGH, NONE = 20, 0.7, 3.2, 2.5, 120, 4.5
city = json.load(open(os.path.join(folder, 'city.json'))); town = read_houses(os.path.join(folder, 'buildings.bin'))
if 'region' in city: sys.exit('this city.json already has the land around the town')
FRAME = city['box']; frame = box(*FRAME); land = Polygon(json.load(open(os.path.join(folder, 'coast.json')))['land']).buffer(0)
dry, yard = land.buffer(-9).difference(frame), prep(land.buffer(-7))
load = lambda name: json.load(open(os.path.join(raw, name)))['elements']
cuts = [box(p['at'][0] + p['cut'][0], p['at'][1] - p['cut'][3], p['at'][0] + p['cut'][2], p['at'][1] - p['cut'][1]) for p in json.load(open(os.path.join(folder, '..', 'world.json'))).values()]

# ---------- roads. Where one was cut at the edge of the first box, the new piece begins at the very point where the old one ends.
KINDS = {k + s for k in ('trunk', 'primary', 'secondary', 'tertiary') for s in ('', '_link')} | {'unclassified', 'residential', 'living_street'}
edge = lambda x, z: min(abs(x - FRAME[0]), abs(x - FRAME[2]), abs(z - FRAME[1]), abs(z - FRAME[3])) < .3
ends = [tuple(p) for r in city['roads'] for p in (r['p'][0], r['p'][-1]) if edge(*p)]; joined, far = set(), []
def tidy(p):
    p = (round(p[0], 1), round(p[1], 1))
    if not edge(*p): return p
    q = min(ends, key=lambda e: math.dist(e, p), default=None)
    if q and math.dist(p, q) < 3: joined.add(q); return q
    far.append(p); return p
def number(t):
    try: return int(float(t.get('lanes', '0').split(';')[0]))
    except ValueError: return 0
roads = []
for w in load('ways.json'):
    t = w['tags']; k = t['highway']
    if k not in KINDS and not (k == 'service' and t.get('name') and not t.get('service')): continue
    line = [flat(g['lon'], g['lat']) for g in w['geometry']]
    if t.get('oneway') == '-1': line.reverse()
    rest = LineString(line).intersection(dry)
    for part in getattr(rest, 'geoms', [rest]):
        if part.geom_type != 'LineString' or part.length < 12: continue
        p = list(part.coords)
        # shapely may turn a piece round: put it back into the direction one drives.
        a, b = LineString(line).project(Point(p[0])), LineString(line).project(Point(p[-1]))
        if a > b and math.dist(line[0], line[-1]) > .5: p.reverse()
        p = [tidy(q) for q in p]; p = [q for i, q in enumerate(p) if not i or q != p[i - 1]]
        if len(p) > 1: roads.append(dict(k='residential' if k == 'living_street' else k, n=t.get('name', ''), one=t.get('oneway') in ('yes', '1', 'true', '-1') or t.get('junction') == 'roundabout', lanes=number(t), p=[list(q) for q in p]))
# Only what hangs together with the town: nobody could drive to the other pieces, and no car comes from there.
at = collections.defaultdict(list)
for i, r in enumerate(roads):
    for q in r['p']: at[tuple(q)].append(i)
reach, todo = set(), [i for q in {*joined, *ends} for i in at.get(q, [])]
while todo:
    i = todo.pop()
    if i in reach: continue
    reach.add(i); todo += [j for q in roads[i]['p'] for j in at[tuple(q)]]
lost = sum(LineString(r['p']).length for i, r in enumerate(roads) if i not in reach); roads = [r for i, r in enumerate(roads) if i in reach]
print('roads', len(roads), 'km %.1f' % (sum(LineString(r['p']).length for r in roads) / 1000), 'joined at the edge', len(joined), 'of', len(set(ends)), 'open there', len(far), '| not connected, left out: km %.1f' % (lost / 1000))

# ---------- lakes and ponds
from shapely.ops import polygonize, unary_union
ring = lambda e: [flat(q['lon'], q['lat']) for q in e['geometry']]
pools = [Polygon(ring(e)) for e in load('grounds.json') + load('lakes.json') if e['type'] == 'way' and e['tags'].get('natural') == 'water' and len(e['geometry']) > 3]
for e in load('lakes.json'):
    if e['type'] == 'relation': pools += polygonize(unary_union([LineString(ring(m)) for m in e['members'] if m.get('role') == 'outer' and len(m.get('geometry') or []) > 1]))
water, had = [], unary_union([Polygon(p).buffer(0) for p in city['water']])
for g in pools:
    g = g.buffer(0).intersection(land.buffer(-25)).simplify(.5)
    for k in getattr(g, 'geoms', [g]):
        # Not what the town has already. A river may run under a street, there is a bridge; a pond may not.
        k = k.difference(had.buffer(.5)) if k.geom_type == 'Polygon' else k
        for k in getattr(k, 'geoms', [k]):
            if k.geom_type != 'Polygon' or k.area < 400: continue
            over = sum(k.intersection(LineString(r['p'])).length for r in roads + city['roads'])
            if over and (k.area < 6000 or over > .004 * k.area): print('  under a street, left out: m2', round(k.area), 'at', [round(v) for v in k.centroid.coords[0]]); continue
            water.append([[round(x, 1), round(z, 1)] for x, z in k.exterior.coords[:-1]]); had = had.union(k)
print('lakes and ponds', len(water), 'the largest, m2', sorted((round(Polygon(p).area) for p in water), reverse=True)[:6])

# ---------- houses
grounds = [g for g in (Polygon([flat(q['lon'], q['lat']) for q in e['geometry']]).buffer(0) for e in load('grounds.json') if len(e['geometry']) > 3 and 'natural' not in e['tags']) if not g.is_empty]
lakes = [Polygon(p).buffer(1) for p in water]
holy_at, lake_at, why, rows = STRtree(grounds), STRtree(lakes), collections.Counter(), []
for line in open(os.path.join(raw, 'overture.geojsonl')):
    f = json.loads(line); p, g = f['properties'], shape(f['geometry']); source = p['sources'][0]
    if frame.contains(Point(*flat(*g.centroid.coords[0]))): continue
    if p.get('is_underground'): why['underground'] += 1; continue
    if (source.get('confidence') or 1) < SURE: why['not sure'] += 1; continue
    for part in [g] if g.geom_type == 'Polygon' else g.geoms:
        q = Polygon([flat(*c[:2]) for c in part.exterior.coords]).buffer(0)
        if q.geom_type != 'Polygon' or q.area < SMALLEST: why['too small'] += 1; continue
        q = q.simplify(.4)
        if not yard.contains(q): why['in the sea'] += 1; continue
        if any(c.intersects(q) for c in cuts): why['in a modelled place'] += 1; continue
        if any(lakes[i].intersects(q) for i in lake_at.query(q)): why['on a lake'] += 1; continue
        holy = p.get('subtype') == 'religious' or p.get('class') in ('temple', 'church', 'chapel', 'mosque', 'shrine', 'pagoda') or any(grounds[i].contains(q.centroid) for i in holy_at.query(q.centroid))
        rows.append(dict(poly=q, lonlat=[c[:2] for c in part.exterior.coords], holy=holy, h=p.get('height') or (p.get('num_floors') or 0) * FLOOR, source=source['dataset']))
known = collections.Counter()
for info in sorted(glob.glob(os.path.join(raw, '*', 'heights.json'))):
    i = json.load(open(info)); height, sure = np.load(info.replace('.json', '.npy')); todo = [k for k, r in enumerate(rows) if not r['h']]
    if not todo: continue
    pts = [c for k in todo for c in rows[k]['lonlat']]; X, Y = transform('EPSG:4326', i['crs'], [c[0] for c in pts], [c[1] for c in pts]); n, shapes = 0, []
    for k in todo: m = len(rows[k]['lonlat']); shapes.append(({'type': 'Polygon', 'coordinates': [list(zip(X[n:n + m], Y[n:n + m]))]}, k + 1)); n += m
    paint = rasterize(shapes, out_shape=height.shape, transform=from_origin(i['left'], i['top'], i['step'], i['step']), fill=0, dtype='int32')
    use = (paint > 0) & (sure > .4) & (height > 0); order = np.argsort(paint[use], kind='stable'); who, val = paint[use][order], height[use][order]
    if not len(who): continue
    first = np.flatnonzero(np.r_[True, who[1:] != who[:-1]])
    for s, v in zip(first, np.split(val, first[1:])): rows[int(who[s]) - 1]['h'] = float(np.median(v)); known['measured'] += 1
known['given or floors'] = sum(bool(r['h']) for r in rows) - known['measured']
new = [[list(r['poly'].exterior.coords)[:-1], min(max(r['h'] or NONE, LOW), HIGH), (1 if r['holy'] else 0) + (0 if r['h'] else 2)] for r in rows]; known['assumed'] = sum(not r['h'] for r in rows)
new.sort(key=lambda h: (math.floor(h[0][0][1] / 250), h[0][0][0] * (-1 if math.floor(h[0][0][1] / 250) % 2 else 1)))
print('houses', len(new), dict(collections.Counter(r['source'] for r in rows)), 'height', dict(known), 'left out', dict(why))

# ---------- the width of the streets, and no house on them: the same tool as for the town, on the new things alone. The joints stay where they are.
with tempfile.TemporaryDirectory() as t:
    # The one road into a village must stay wide enough for two cars: the tool takes it for a bigger one and moves the houses, not the road.
    for r in roads:
        if r['k'] == 'unclassified': r['k'] = 'tertiary'; r['only'] = True
    write_houses(os.path.join(t, 'buildings.bin'), new); write_city(os.path.join(t, 'city.json'), dict(roads=roads))
    json.dump(dict(joints=[[*q, *q] for q in {*joined, *ends, *far}]), open(os.path.join(t, 'fixed.json'), 'w'))
    print(subprocess.run([sys.executable, '-I', os.path.join(HERE, 'clear-streets.py'), t, os.path.join(t, 'new'), os.path.join(t, 'fixed.json')], check=True, capture_output=True, text=True).stdout.strip())
    roads, new = json.load(open(os.path.join(t, 'new', 'city.json')))['roads'], read_houses(os.path.join(t, 'new', 'buildings.bin'))
for r in roads:
    if r.pop('only', False): r['k'] = 'unclassified'
# Along the old edge a new house may still stand on a street or a house of the town.
rim = [r for r in city['roads'] if any(min(abs(x - FRAME[0]), abs(x - FRAME[2]), abs(z - FRAME[1]), abs(z - FRAME[3])) < 60 for x, z in r['p'])]
taken = [LineString(r['p']).buffer((r.get('w') or usual(r)) / 2 + .4) for r in rim] + [Polygon(p).buffer(0) for p, _, _ in town if min(abs(p[0][0] - FRAME[0]), abs(p[0][0] - FRAME[2]), abs(p[0][1] - FRAME[1]), abs(p[0][1] - FRAME[3])) < 40]
tree = STRtree(taken); before = len(new); new = [h for h in new if not any(taken[i].intersection(Polygon(h[0]).buffer(0)).area > .5 for i in tree.query(Polygon(h[0])))]; print('on the seam, left out', before - len(new))

# ---------- the colour of the roofs, by the measure of the town: which colour a roof of the town has whose spot in the picture looks most like this one
views = []
for name, b in (('satellite.jpg', (-9000, -9000, 9000, 9000)), ('satellite-west.jpg', (-16000, -9800, -7000, 6400))):
    lin = (np.asarray(Image.open(os.path.join(folder, name)).convert('RGB')).astype('f4') / 255) ** 2.2; soft = sum(np.roll(np.roll(lin, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9; views.append((np.clip(lin + .9 * (lin - soft), .002, 1), b))
def look(h):
    m = np.array([(sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)) for p, _, _ in h]); c = np.zeros((len(h), 3), 'f4')
    for img, (x0, z0, x1, z1) in reversed(views):
        i, j = ((m[:, 0] - x0) / (x1 - x0) * img.shape[1]).astype(int), ((m[:, 1] - z0) / (z1 - z0) * img.shape[0]).astype(int); ok = (i > 0) & (j > 0) & (i < img.shape[1] - 1) & (j < img.shape[0] - 1); c[ok] = img[j[ok], i[ok]]
    s = c.sum(1) + 1e-6; return np.stack([(c[:, 0] - c[:, 2]) / s * 3, (2 * c[:, 1] - c[:, 0] - c[:, 2]) / s * 3, s / 3 * 2], 1)
roofs = np.frombuffer(open(os.path.join(folder, 'roofs.bin'), 'rb').read(), 'u1')
if len(roofs) != len(town): sys.exit('roofs.bin does not belong to this buildings.bin')
some = np.random.default_rng(7).permutation(len(town))[:24000]; seen, mine = look([town[i] for i in some]), look(new); pick = np.zeros(len(new), 'u1')
for a in range(0, len(new), 500): pick[a:a + 500] = roofs[some[((mine[a:a + 500, None] - seen[None]) ** 2).sum(2).argmin(1)]]

os.makedirs(out, exist_ok=True)
n, corners = write_houses(os.path.join(out, 'buildings.bin'), [[p, h, f] for p, h, f in town] + new); open(os.path.join(out, 'roofs.bin'), 'wb').write(roofs.tobytes() + pick.tobytes())
city['region'] = dict(roads=len(city['roads']), houses=len(town), water=len(city['water']), extract=json.load(open(os.path.join(raw, 'ways.json')))['osm3s']['timestamp_osm_base'], note='from these numbers on, roads and houses lie outside the first box')
city['roads'] += roads; city['water'] += water; city['box'] = [round(v, 1) for v in land.bounds]; write_city(os.path.join(out, 'city.json'), city)
print('now', n, 'houses,', len(city['roads']), 'roads;', {f: os.path.getsize(os.path.join(out, f)) for f in ('city.json', 'buildings.bin', 'roofs.bin')})
