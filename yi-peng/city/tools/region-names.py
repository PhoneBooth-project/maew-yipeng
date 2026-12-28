"""The names of the land around the town for the maps: villages, mountain tops, waterfalls, views and lakes outside the first box -> city/maplabels.json.

  uv run --no-project --with shapely python -I city/tools/region-names.py names.json lakes.json city/maplabels.json

names.json and lakes.json: answers of the Overpass API, the questions are in README.md. Run it once after maplabels.py; what it added before is
taken out first. Names of shops, farms and private houses of prayer stay out. (c) OpenStreetMap contributors, ODbL."""
import json, os, sys
from shapely.geometry import Point, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from citydata import flat

names, lakes, out = sys.argv[1:4]
m = json.load(open(out)); land = Polygon(json.load(open(os.path.join(os.path.dirname(out), 'coast.json')))['land']).buffer(-30)
FRAME = (-5258.9, -6826.5, 5385.3, 4237.5); m['names'] = [n for n in m['names'] if len(n) < 7]; had = {(n[1], round(n[3] / 300), round(n[4] / 300)) for n in m['names']}; rows = []
def add(kind, th, en, x, z, size):
    if not th or not land.contains(Point(x, z)) or FRAME[0] < x < FRAME[2] and FRAME[1] < z < FRAME[3]: return
    if any(th == r[1] and abs(x - r[3]) < 900 and abs(z - r[4]) < 900 for r in rows + m['names']): return
    rows.append([kind, th, en or '', round(x), round(z), size, 1])   # the seventh number says: from here
OUT = ('Farm', 'Bees', 'สำนักสงฆ์', 'Festival', 'เถาวัลย์', 'ลานกางเต', 'Brother', 'Shelter', 'มหกรรม')
for e in json.load(open(names))['elements']:
    t = e['tags']; lon = e.get('lon') or e['center']['lon']; lat = e.get('lat') or e['center']['lat']; x, z = flat(lon, lat); th, en = t.get('name:th') or t.get('name'), t.get('name:en') or ''
    if not th or any(w in th + en for w in OUT): continue
    thai = any('\u0e00' <= c <= '\u0e7f' for c in th)
    if t.get('place') in ('village', 'hamlet', 'town'): add('village', th if th.startswith('บ้าน') or t['place'] == 'town' else th, en, x, z, 60000 if t['place'] != 'hamlet' else 25000)
    elif t.get('natural') == 'peak' and thai: add('mountain', th, en, x, z, 200000)
    elif (t.get('waterway') == 'waterfall' or t.get('natural') == 'waterfall') and thai: add('water', th, en, x, z, 12000)
    elif t.get('tourism') == 'viewpoint' and thai: add('mountain', th, en, x, z, 8000)
    elif t.get('amenity') == 'place_of_worship' and th.startswith('วัด'): add('temple', th, en, x, z, 9000)
for e in json.load(open(lakes))['elements']:
    t = e['tags']; g = e.get('geometry') or [q for w in e.get('members', []) if w.get('role') == 'outer' for q in w.get('geometry') or []]
    if t.get('name') and g and t.get('water') != 'river':
        p = [flat(q['lon'], q['lat']) for q in g]; add('water', t['name'], t.get('name:en'), sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p), 300000)
m['names'] += rows; json.dump(m, open(out, 'w'), ensure_ascii=False, separators=(',', ':')); print(len(rows), [(r[0], r[1]) for r in rows])
