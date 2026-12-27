"""What the houses are today: the colour of every roof, read from a satellite picture, and the shops, stays, schools and temples of the old town.

  uv run --no-project --with shapely --with numpy --with pillow python -I city/tools/houses.py CITY_FOLDER SATELLITE.jpg OSM.json OUT_FOLDER

CITY_FOLDER    buildings.bin as clear-streets.py leaves it: the numbers of the houses are their places in that file
SATELLITE.jpg  Sentinel-2 of 11 December 2026, 10 m a dot, -9000..9000 m in both directions (near.jpg of laris-co/chiang-mai-traffic-wasm)
OSM.json       see README.md
Writes
  roofs.bin   one byte a house: class (0 to 15, ROOFS below) + 16 * how light it is within its class (0 to 15)
  green.bin   how green a dot of 20 m is, 0 to 15, two dots a byte, 384 x 384 dots round the middle of the old town: where the game may plant what the
              map does not name
  shops.json  {words: [...], shops: [[house, word, x, z] ...], kinds: [[house, kind, floors] ...]} for the old town
A dot of ten metres holds more than one small roof. Big roofs are right, small ones show the colour of their neighbourhood. No name of a shop is written
down, only what it is (coffee, noodles, laundry)."""
import collections, json, math, os, sys
import numpy as np
from PIL import Image
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from citydata import flat, read_houses

folder, picture, osm_file, out = sys.argv[1:5]
houses = read_houses(os.path.join(folder, 'buildings.bin'))
ROOFS = ['orange tiles', 'red tiles', 'brown tiles', 'old dark tiles', 'white', 'light grey', 'grey', 'dark grey', 'beige', 'blue', 'green', 'under trees']

# ---------- the picture, in even light, with some of the blur of its dots undone: what a dot has more than its neighbours, once again
lin = (np.asarray(Image.open(picture).convert('RGB')).astype('f4') / 255) ** 2.2
soft = sum(np.roll(np.roll(lin, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9
sharp = np.clip(lin + .9 * (lin - soft), .002, 1)
def look(img, x, z):
    u, v = (x + 9000) / 10 - .5, (z + 9000) / 10 - .5; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = (u - i)[:, None], (v - j)[:, None]
    return (img[j, i] * (1 - a) + img[j, i + 1] * a) * (1 - b) + (img[j + 1, i] * (1 - a) + img[j + 1, i + 1] * a) * b

# Four spots of every house: between its middle and its corners.
xs, zs, own = [], [], []
for n, (p, h, f) in enumerate(houses):
    cx, cz = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)
    for q in [(cx, cz)] + [(cx + (a - cx) * .55, cz + (b - cz) * .55) for a, b in p[::max(1, len(p) // 4)][:4]]: xs.append(q[0]); zs.append(q[1]); own.append(n)
own = np.array(own); seen = look(sharp, np.array(xs), np.array(zs)); count = np.bincount(own, minlength=len(houses))[:, None]
c = np.stack([np.bincount(own, seen[:, k], minlength=len(houses)) for k in range(3)], 1) / count
total = c.sum(1); red, green, light = (c[:, 0] - c[:, 2]) / total, (2 * c[:, 1] - c[:, 0] - c[:, 2]) / total, total / 3
kind = np.full(len(houses), 6)
kind[light > .30] = 5; kind[light > .44] = 4; kind[light < .215] = 7
kind[(red > .085) & (light > .27)] = 8
kind[(red > .105)] = 2; kind[(red > .105) & (light < .22)] = 3
kind[(red > .145) & (green < .05)] = 1; kind[(red > .165) & (green < .05) & (light > .24)] = 0
kind[(red < -.012)] = 9
kind[(green > .085) & (red < .12)] = 11; kind[(green > .06) & (red < .02) & (light > .30)] = 10
rank = np.zeros(len(houses))
for k in range(12):
    w = np.flatnonzero(kind == k)
    if len(w): rank[w[np.argsort(light[w])]] = np.linspace(0, 15.99, len(w))
open(os.path.join(out, 'roofs.bin'), 'wb').write((kind + 16 * rank.astype(int)).astype('u1').tobytes())
print('roofs:', {ROOFS[k]: int((kind == k).sum()) for k in range(12)})

s = lin.sum(2); leafy = np.clip(((2 * lin[..., 1] - lin[..., 0] - lin[..., 2]) / s - .035) / .15, 0, 1) * np.clip((.40 - s / 3) / .15, 0, 1)
leafy = (leafy[0::2, 0::2] + leafy[1::2, 0::2] + leafy[0::2, 1::2] + leafy[1::2, 1::2]) / 4; g = np.round(leafy * 15).astype('u1')[258:642, 258:642]
open(os.path.join(out, 'green.bin'), 'wb').write((g[:, 0::2] | g[:, 1::2] << 4).tobytes())
print('green dots', g.shape, 'share above a third', round(float((g > 5).mean()), 3))

# ---------- the old town: what is where, by kind only
E = json.load(open(osm_file))['elements']; tags = lambda e: e.get('tags') or {}
AREA = (-985, -985, 1000, 965); inside = lambda x, z: AREA[0] < x < AREA[2] and AREA[1] < z < AREA[3]
number = [n for n, (p, _, _) in enumerate(houses) if inside(*p[0])]; walls = [Polygon(houses[n][0]).buffer(0) for n in number]; tree = STRtree(walls)
def word(t):
    """a word for the sign over the door; None for what needs none"""
    a, s, v, c = t.get('amenity', ''), t.get('shop', ''), t.get('tourism', ''), t.get('cuisine', '')
    if a in ('restaurant', 'fast_food', 'food_court', 'biergarten', 'bar', 'pub', 'nightclub'):
        for k, w in (('noodle', 'noodles'), ('khao_soi', 'khaosoi'), ('coffee', 'coffee'), ('vegan', 'vegan'), ('vegetarian', 'vegan'), ('pizza', 'pizza'), ('italian', 'pizza'), ('japanese', 'sushi'), ('sushi', 'sushi'), ('burger', 'burger'), ('indian', 'indian'), ('breakfast', 'breakfast'), ('ice_cream', 'icecream'), ('chicken', 'chickenrice'), ('seafood', 'seafood'), ('barbecue', 'grill'), ('steak', 'grill')):
            if k in c: return w
        if t.get('diet:vegan') == 'only' or t.get('diet:vegetarian') == 'only': return 'vegan'
        return 'thaifood' if 'thai' in c or not c else 'restaurant'
    simple = dict(cafe='coffee', ice_cream='icecream', pharmacy='pharmacy', dentist='dentist', doctors='clinic', clinic='clinic', bank='bank', bureau_de_change='exchange', bicycle_rental='bicycles', motorcycle_rental='motorbikes', scooter_rental='motorbikes', car_rental='cars',
                  language_school='language', training='cooking', veterinary='vet', library='library', arts_centre='gallery', post_office='post', kindergarten='kindergarten', laundry='laundry', spa='spa', marketplace='market', coworking_space='cowork', internet_cafe='internet', dojo='muaythai', music_school='music', police='police')
    if a in simple: return simple[a]
    shops = dict(massage='massage', convenience='minimart', laundry='laundry', hairdresser='haircut', travel_agency='tours', clothes='clothes', tattoo='tattoo', beauty='beauty', motorcycle='motorbikes', bakery='bakery', gift='gifts', jewelry='silver', cosmetics='beauty', tailor='tailor', supermarket='grocery',
                 art='gallery', books='books', optician='glasses', coffee='coffee', beverages='juice', bicycle='bicycles', computer='computer', photo='photo', hardware='hardware', copyshop='copies', outdoor='clothes', chemist='pharmacy', greengrocer='fruit', ticket='tours', mobile_phone='phones', electronics='phones',
                 car_repair='garage', motorcycle_repair='garage', furniture='furniture', florist='flowers', pottery='pottery', antiques='gifts', craft='gifts', music='music', stationery='copies', kiosk='minimart', general='grocery', interior_decoration='furniture', toys='gifts', pet='vet', butcher='grocery', internet='internet', rental='motorbikes', tyres='garage')
    if s in shops: return shops[s]
    if t.get('craft') in ('tailor', 'handicraft', 'bakery', 'basket_maker'): return {'tailor': 'tailor', 'bakery': 'bakery'}.get(t['craft'], 'gifts')
    if v in ('guest_house', 'apartment', 'chalet'): return 'guesthouse'
    if v == 'hostel': return 'hostel'
    if v in ('hotel', 'motel'): return 'hotel'
    if v in ('museum', 'gallery'): return 'museum'
    if t.get('leisure') == 'fitness_centre': return 'fitness'
    if t.get('office') in ('travel_agent', 'guide'): return 'tours'
    return None
shops, stays = [], {}
for e in E:
    t = tags(e); w = word(t)
    if not w: continue
    if e['type'] == 'node': x, z = flat(e['lon'], e['lat'])
    elif 'bounds' in e and e['type'] == 'way':
        b = e['bounds']; x, z = flat((b['minlon'] + b['maxlon']) / 2, (b['minlat'] + b['maxlat']) / 2)
    else: continue
    if not inside(x, z): continue
    p = Point(x, z); i = int(tree.nearest(p)); d = walls[i].distance(p)
    # A big area (a market hall, a school) is not one shop door.
    if d > 9: continue
    shops.append([number[i], w, round(x, 1), round(z, 1)])
    if w in ('hotel', 'guesthouse', 'hostel'): stays[number[i]] = 'stay'
kinds = {}
grounds = [(Polygon([flat(g['lon'], g['lat']) for g in e['geometry']]).buffer(0), 'temple' if tags(e).get('amenity') == 'place_of_worship' and tags(e).get('religion', 'buddhist') == 'buddhist' or tags(e).get('amenity') == 'monastery' else 'school' if tags(e).get('amenity') in ('school', 'college', 'kindergarten', 'university') else 'office')
           for e in E if e['type'] == 'way' and len(e.get('geometry', [])) > 3 and e['geometry'][0] == e['geometry'][-1] and (tags(e).get('amenity') in ('place_of_worship', 'monastery', 'school', 'college', 'kindergarten', 'university', 'hospital', 'public_building', 'police') or tags(e).get('office') == 'government')]
for n, g in zip(number, walls):
    m = g.representative_point()
    for q, k in grounds:
        if q.contains(m): kinds[n] = k
for n, k in stays.items(): kinds.setdefault(n, k)
floors, named = {}, dict(house='house', detached='house', residential='house', hut='house', apartments='stay', hotel='stay', hostel='stay', terrace='row', retail='row', commercial='row', school='school', college='school', hospital='office', office='office', public='office')
for e in E:
    t = tags(e)
    if e['type'] != 'way' or 'building' not in t or len(e.get('geometry', [])) < 4: continue
    g = Polygon([flat(q['lon'], q['lat']) for q in e['geometry']]).buffer(0)
    if g.is_empty or not inside(g.centroid.x, g.centroid.y): continue
    k = named.get(t['building'])
    try: f = int(float(t.get('building:levels', '0')))
    except ValueError: f = 0
    if not k and not f: continue
    for i in tree.query(g):
        if walls[i].intersection(g).area > .5 * walls[i].area:
            if f: floors[number[i]] = min(f, 20)
            if k: kinds.setdefault(number[i], k)
# Houses that everybody knows get the look they have: markets open on all sides, a teak mansion, an old court of law. Which one it is
# follows from where the place lies (city/places.json), so that it also holds for houses outside the old town.
KNOWN = dict(gatemarket='market', somphet='market', phueakmarket='market', warorot='market', burirat='teak', folklife='colonial'); spots = {p['id']: p['at'] for p in json.load(open(os.path.join(folder, 'places.json')))['places']}
halls = [Polygon([flat(q['lon'], q['lat']) for q in e['geometry']]).buffer(0) for e in E if tags(e).get('amenity') == 'marketplace' and tags(e).get('building') not in (None, 'no') and len(e.get('geometry', [])) > 3]
for n, g in zip(number, walls):
    if any(h.intersection(g).area > .5 * g.area for h in halls): kinds[n] = 'market'
for key, k in KNOWN.items():
    p = Point(spots[key]); near = sorted((Polygon(q).distance(p), -Polygon(q).area, n) for n, (q, _, _) in enumerate(houses) if abs(q[0][0] - p.x) < 120 and abs(q[0][1] - p.y) < 120)
    for d, a, n in near:
        if d < .5 or k == 'market' and d < 14 and a < -400: kinds[n] = k; floors[n] = max(floors.get(n, 0), 1 if k == 'market' and houses[n][1] < 9 else 2)
shops.sort(); words = sorted({w for _, w, _, _ in shops})
rows = [[n, kinds.get(n, ''), floors.get(n, 0)] for n in sorted({*kinds, *floors})]
json.dump(dict(credit='© OpenStreetMap contributors (ODbL)', words=words, shops=[[n, words.index(w), x, z] for n, w, x, z in shops], kinds=rows), open(os.path.join(out, 'shops.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('shops', len(shops), collections.Counter(w for _, w, _, _ in shops).most_common(60)); print('houses of a known kind', collections.Counter(k for _, k, _ in rows), 'with floors', len(floors))
print({f: os.path.getsize(os.path.join(out, f)) for f in ('roofs.bin', 'green.bin', 'shops.json')})
