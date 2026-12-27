"""The true plan of the square: site.json, site.png and context.npz, made by lib/plan.py, plus what OpenStreetMap knows of the place today.

  uv run --quiet --no-project --with pillow --with shapely --with numpy python zones/kings/make_site.py

lib/plan.py writes world.json and city/coast.json when it makes a site. Both belong to the lead, so writing them is caught here."""
import builtins, io, json, math, os, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]/'lib')); sys.dont_write_bytecode = True
import plan
RAW = os.environ.get('OSM', 'osm-all.json')   # Overpass answer of 28 December 2026 (query in city/tools/README.md), ODbL
AT, CUT = (153, -214), (-91, -42.5, 46.5, 44)                                  # the monument's own point; the block from the wall behind the hall to the kerb of Phra Pok Klao Road
plan.open = lambda p, *a, **k: io.StringIO() if a[:1] == ('w',) and Path(p).name in ('world.json', 'coast.json') else builtins.open(p, *a, **k)
plan.SITES = dict(kings=dict(at=AT, cut=CUT, name='ลานสามกษัตริย์', en='Three Kings Monument Square'))
plan.sites()

# today's square, straight from the map: outlines, lawns, walls, ways. Metres in the site's own frame, Y north.
E = {(e['type'][0], e['id']): e for e in json.load(open(RAW))['elements']}; KX, KZ = 111320*math.cos(math.radians(18.7883)), 110640
P = lambda g: [round((g['lon']-98.9859)*KX-AT[0], 2), round(AT[1]-(18.7883-g['lat'])*KZ, 2)]
way = lambda i: [P(g) for g in E['w', i]['geometry']]; ring = lambda i: way(i)[:-1]
S = json.loads((HERE/'site.json').read_text())
S['today'] = dict(square=ring(134870338), lawns=[ring(i) for i in (1561706318, 1561706319, 1561706320, 1561706321)],
                  hall=dict(outer=ring(301483970), courts=[ring(i) for i in (1312827835, 301483965, 301483968)]),
                  wall=way(1312827840), wall_behind=way(1312827836), drive=[way(i) for i in (195097416, 134870347, 1312827834, 254011802, 254011803)],
                  crossing=way(1531309286), monument=P(E['n', 1619287904]), gates=[P(E['n', i]) for i in (2598509601, 11939084544, 11939084545)],
                  museum=ring(261338789), museum_square=ring(1312827833),
                  source='OpenStreetMap, 28 December 2026: relations 21431358 and 17998804, ways 1312827840, 195097416, 261338789, 1312827833, node 1619287904')
(HERE/'site.json').write_text(json.dumps(S, ensure_ascii=False, indent=0))
for k, v in S['today'].items(): print(k, v if k in ('monument', 'gates', 'crossing') else '')
print('joins', S['joins']); print([(b['height'], b['height_is_a_guess'], [round(sum(p[i] for p in b['outline'])/len(b['outline'])) for i in (0, 1)]) for b in S['buildings'] if b['inside']])
