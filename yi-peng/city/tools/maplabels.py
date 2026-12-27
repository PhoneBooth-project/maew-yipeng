"""What the city map shows beside streets, houses and water: temple grounds, schools, parks, woods, the alleys and footways of the
old town, the airport, and the names of all of it -> city/maplabels.json.

  uv run --no-project --with shapely python -I city/tools/maplabels.py RAW_OLD_TOWN RAW_CITY AIRPORT.json city/maplabels.json

RAW_OLD_TOWN  osm-all.json: an Overpass answer with everything inside 18.7795..18.7975 N, 98.9765..98.9955 E
RAW_CITY      names.json, green.json, holy.json, bridges.json, tambon.json, refs.json, streets.csv: seven small Overpass answers for 18.745..18.855 N, 98.930..99.040 E;
              the questions are in QUERIES below, so that anybody can ask again
AIRPORT.json  runway, taxiways, aprons and terminal, from the public repository laris-co/chiang-mai-traffic-wasm, plugins/airport

The file: lengths in decimetres, x east and z south of 18.7883 N, 98.9859 E, as in city.json. An outline or a line is one row of
numbers: x, z of the first point, then the step to every next one. A name is [kind, Thai, English, x, z, square metres of its ground].
Data (c) OpenStreetMap contributors, ODbL. Commercial names stay out: a private hospital is only a hospital here."""
import collections, csv, json, math, os, re, sys
from shapely.geometry import LineString, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

QUERIES = {
    "names": 'node["place"~"^(city|town|suburb|quarter|neighbourhood|village|hamlet|locality)$"]; nwr["aeroway"]; nwr["railway"~"^(station|halt)$"]; way["railway"="rail"]; '
             'nwr["amenity"~"^(university|college|hospital|marketplace|police|post_office|townhall|library|theatre)$"]; nwr["tourism"~"^(museum|zoo|attraction|theme_park|viewpoint)$"]["name"]',
    "green": 'nwr["leisure"~"^(park|golf_course|stadium|nature_reserve|garden|sports_centre)$"]; nwr["natural"="water"]["name"]; way["waterway"~"^(river|canal|stream)$"]["name"]; '
             'way["landuse"~"^(forest|recreation_ground|cemetery|military)$"]; nwr["natural"="wood"]; nwr["boundary"~"^(national_park|protected_area)$"]',
    "holy": 'nwr["amenity"="place_of_worship"]; nwr["amenity"="monastery"]; nwr["landuse"="religious"]; nwr["amenity"="school"]',
    "bridges": 'way["highway"]["bridge:name"]; way["man_made"="bridge"]; way["highway"]["bridge"]["name"~"สะพาน|ขัว|Bridge"]; node["natural"="peak"]; nwr["historic"]["name"]',
    "tambon": 'relation["boundary"="administrative"]["admin_level"="8"], geometry cut at the frame',
    "refs": 'way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"]["ref"]; node["highway"="traffic_signals"]',
    "streets": 'way["highway"]["name"]["name:en"], as name|name:en',
}
old_town, city, airport_file, out = sys.argv[1:5]
LAT, LON = 18.7883, 98.9859
KX, KZ = 111320 * math.cos(math.radians(LAT)), 110640
WORLD = box(-8800, -8100, 6900, 6600)
flat = lambda g: ((g["lon"] - LON) * KX, (LAT - g["lat"]) * KZ)
load = lambda folder, name: json.load(open(os.path.join(folder, name + ".json")))
old = load(old_town, "osm-all")
names, green, holy, bridges, tambon, refs = (load(city, k)["elements"] for k in ("names", "green", "holy", "bridges", "tambon", "refs"))

areas, lines, labels = collections.defaultdict(list), collections.defaultdict(list), []
THAI = re.compile("[ก-๙]")
clean = lambda s: re.sub(r"\s+", " ", re.sub("[\u200b\u200c\u200d\u2060\ufeff]", "", s or "")).strip()
def called(t):
    """The Thai name and the English one. The map has names in the wrong field, so the letters decide."""
    every = [clean(t.get(k)) for k in ("bridge:name", "name:th", "name", "alt_name")]
    th = next((n for n in every if THAI.search(n)), "")
    en = clean(t.get("bridge:name:en") or t.get("name:en")) or next((n for n in every if n and not THAI.search(n)), "")
    return th, en.split(";")[0]
def rings(e):
    """The outline or outlines of a way or a relation, holes left out."""
    if e["type"] == "way":
        g = [flat(p) for p in e.get("geometry") or []]
        return [Polygon(g).buffer(0)] if len(g) > 3 and g[0] == g[-1] else []
    parts = [LineString([flat(p) for p in m["geometry"]]) for m in e.get("members", []) if m.get("role") in ("outer", "") and len(m.get("geometry") or []) > 1]
    return list(polygonize(linemerge(parts))) if parts else []
def numbers(points):
    row, px, pz = [], 0, 0
    for x, z in points:
        x, z = round(x * 10), round(z * 10)
        if row and x == px and z == pz: continue
        row += [x - px, z - pz]; px, pz = x, z
    return row
def ground(kind, e, least=60, fine=.6):
    """An area for the map; its size in square metres comes back."""
    size = 0
    for p in rings(e):
        p = p.intersection(WORLD)
        for q in [p] if p.geom_type == "Polygon" else getattr(p, "geoms", []):
            if q.geom_type != "Polygon" or q.area < least: continue
            size += q.area
            q = q.simplify(fine if q.area < 4e5 else 6)
            if q.geom_type == "Polygon" and len(q.exterior.coords) > 3: areas[kind].append(numbers(q.exterior.coords[:-1]))
    return size
def middle(e):
    if e["type"] == "node": return flat(e)
    p = unary_union(rings(e)) if rings(e) else None
    if p is None or p.is_empty:
        b = e["bounds"]; return flat({"lon": (b["minlon"] + b["maxlon"]) / 2, "lat": (b["minlat"] + b["maxlat"]) / 2})
    c = p.centroid
    c = c if p.contains(c) else p.representative_point()
    return c.x, c.y
def name(kind, e, size=0, th=None, en=None):
    a, b = called(e.get("tags") or {})
    a, b = th if th is not None else a, en if en is not None else b
    x, z = middle(e)
    if (a or b) and WORLD.contains(LineString([(x, z), (x + .1, z)])): labels.append([kind, a, b, round(x), round(z), round(size)])
line = lambda e: [flat(p) for p in e["geometry"]]

# ---------- towns and villages. Housing estates carry the names of firms: they stay out.
ESTATES = re.compile("^หมู่บ้าน|กาญจน์กนก|สิรารมย์|ฟ้ามุ่ย|คัทลียา|มรกต|วรุณนิเวศน์|ธนาวัลย์|Serene")
towns = {}
for e in tambon:
    th = called(e["tags"])[0].replace("ตำบล", "").replace("แม่เฮียะ", "แม่เหียะ")
    parts = [LineString([flat(p) for p in m["geometry"] if p]) for m in e["members"] if m.get("geometry") and sum(p is not None for p in m["geometry"]) > 1]
    whole = [p for p in polygonize(unary_union(parts + [LineString(WORLD.exterior.coords)]))]
    b = e["bounds"]; frame = box(*flat({"lon": b["minlon"], "lat": b["maxlat"]}), *flat({"lon": b["maxlon"], "lat": b["minlat"]}))
    # The piece that fills the frame of this subdistrict best is the subdistrict; the rest is what lies around it.
    fits = [p for p in whole if p.intersection(frame).area > .97 * p.area]
    c = max(fits, key=lambda p: p.area).representative_point() if fits else frame.intersection(WORLD).centroid
    towns[th] = (c.x, c.y, called(e["tags"])[1].replace(" Subdistrict", ""))
for e in names:
    t = e.get("tags") or {}
    if t.get("place") == "town": towns.setdefault(called(t)[0], (*middle(e), called(t)[1]))
    elif t.get("place") == "city": name("city", e)
    elif "place" in t and not ESTATES.search(" ".join(called(t))): name("village", e)
ENGLISH = {"ช้างม่อย": "Chang Moi", "ป่าแดด": "Pa Daet", "พระสิงห์": "Phra Sing", "ศรีภูมิ": "Si Phum", "หายยา": "Hai Ya"}
for th, (x, z, en) in towns.items():
    if not th.startswith("แขวง"): labels.append(["town", th, en or ENGLISH.get(th, ""), round(x), round(z), 0])

# ---------- green and water
for e in green:
    t = e.get("tags") or {}
    if t.get("boundary") == "national_park":
        ground("reserve", e, fine=14)
        # Its name stands on the slope above the town.
        c = unary_union(rings(e)).intersection(box(-8700, -8000, -4800, 0)).centroid
        labels.append(["park", "อุทยานแห่งชาติดอยสุเทพ-ปุย", "Doi Suthep-Pui National Park", round(c.x), round(c.y), 10 ** 7]); continue
    kind = {"park": "park", "garden": "park", "nature_reserve": "park", "golf_course": "golf", "stadium": "sport", "sports_centre": "sport"}.get(t.get("leisure"))
    kind = kind or {"forest": "wood", "cemetery": "cemetery", "recreation_ground": "park"}.get(t.get("landuse")) or ("wood" if t.get("natural") == "wood" else None)
    if kind and "building" not in t:
        size = ground(kind, e)
        # A park with a name of its own. The bigger the ground, the sooner the name.
        th = called(t)[0]
        if kind == "park" and THAI.search(th) and size > 2500 and not re.match("วัด|ประตู|ลานกิจกรรม|สนามยิงปืน", th): name("park", e, size)
    elif t.get("natural") == "water" and re.match("อ่าง|สระ|หนอง", called(t)[0]): name("water", e, 4e4)
    elif t.get("waterway") == "stream": lines["stream"].append((called(t), line(e)))
    elif t.get("waterway") == "canal": lines["canal"].append((called(t), line(e)))
    elif t.get("waterway") == "river": lines["river"].append((called(t), line(e)))

# ---------- temples, churches, mosques, schools
FAITH = {"buddhist": "temple", "buddhism": "temple", "christian": "church", "muslim": "mosque"}
seen = set()
for e in holy:
    t = e.get("tags") or {}
    if t.get("amenity") == "school" or t.get("building") == "school":
        size = 0 if "building" in t else ground("school", e)
        if THAI.search(called(t)[0]): name("school", e, size)
        continue
    kind = FAITH.get(t.get("religion")) or ("temple" if called(t)[0].startswith("วัด") else "shrine" if called(t)[0].startswith("ศาลเจ้า") else None)
    if kind is None: continue
    size = 0 if "building" in t else ground("temple" if kind == "temple" else "church", e)
    th, en = called(t)
    if kind == "temple" and not th.startswith("วัด"): continue
    if (kind, th) in seen and th: continue
    seen.add((kind, th))
    if th or kind != "temple" and en: name(kind, e, size)

# ---------- what else has a name. Shops, malls, hotels and private hospitals are left out by hand.
PUBLIC = re.compile("มหาราช|ประสาทเชียงใหม่|นครพิงค์|สวนปรุง|เทศบาล|ค่ายกาวิละ|กองบิน|ส่งเสริมสุขภาพ|แมคคอมิก|ผู้สูงอายุ|พัฒนาการเด็ก")
MARKETS = {"ตลาดวโรรส": ("ตลาดวโรรส (กาดหลวง)", "Warorot Market"), "ตลาดต้นลำไย": None, "ตลาดประตูเชียงใหม่": None, "ตลาดช้างเผือก": None, "ตลาดเมืองใหม่": None, "ตลาดธานินท์": ("ตลาดธานินทร์", "Thanin Market"),
           "ตลาดคำเที่ยง": None, "ตลาดสุเทพ": None, "ตลาดสดหนองหอย": None, "ตลาดสดแม่เหียะ": None, "ตลาดอ้อมเมือง": None, "ตลาดสามแยก": None, "กาดแม่หยวก": None, "ตลาดทองคำ": None, "ตลาดเมืองสมุทร": None,
           "Sompet Market": ("ตลาดสมเพชร", "Somphet Market"), "San Pa Khoi Market": ("ตลาดสันป่าข่อย", "San Pa Khoi Market"), "Chiang Mai Night Bazaar": ("เชียงใหม่ไนท์บาซาร์", "Chiang Mai Night Bazaar"),
           "ถนนคนเดินวัวลาย": ("ถนนคนเดินวัวลาย", "Wua Lai Walking Street")}
SIGHTS = {"พิพิธภัณฑ์แห่งชาติ จังหวัดเชียงใหม่": ("พิพิธภัณฑสถานแห่งชาติ เชียงใหม่", "Chiang Mai National Museum"), "พิพิธภัณฑ์พื้นถิ่นล้านนา": None, "หอศิลปวัฒนธรรมเมืองเชียงใหม่": None,
          "พิพิธภัณฑ์วัดเกตการาม": None, "พิพิธภัณฑ์เรือนโบราณล้านนา มช.": None, "หอนิทรรศการศิลปวัฒนธรรม มหาวิทยาลัยเชียงใหม่": None, "พิพิธภัณฑ์เรียนรู้ราษฎรบนพื้นที่สูง": None,
          "พิพิธภัณฑ์ ธนาคารแห่งประเทศไทย": None, "พิพิธภัณฑ์ตราไปรษณียากร เชียงใหม่": None, "หอสมุดแห่งชาติรัชมังคลาภิเษก": None}
done = set()
for e in names:
    t = e.get("tags") or {}
    if "place" in t: continue
    th, en = called(t); key = th or en; plain = "building" not in t
    if t.get("aeroway") == "aerodrome": name("airport", e, 1e6, "ท่าอากาศยานเชียงใหม่", "Chiang Mai International Airport")
    elif t.get("railway") == "station": name("station", e, 2e4, "สถานีรถไฟเชียงใหม่", "Chiang Mai Railway Station")
    elif t.get("railway") == "rail": lines["rail"].append((("", ""), line(e)))
    elif t.get("tourism") == "zoo": ground("zoo", e); name("park", e, 5e5)
    elif t.get("amenity") == "university":
        size = ground("campus", e, 15000)
        if size > 15000 and th.startswith("มหาวิทยาลัย") and key not in done: done.add(key); name("university", e, size)
    elif t.get("amenity") == "hospital":
        size = ground("hospital", e) if plain else 0
        if "ร้าน" in key or "Clinic" in key or "คลินิก" in key: continue
        if PUBLIC.search(th):
            if th not in done: done.add(th); name("hospital", e, size)
        elif size > 1500: name("hospital", e, size, "โรงพยาบาล", "Hospital")
    elif key in MARKETS and key not in done:
        done.add(key); name("market", e, ground("market", e) if plain else 900, *(MARKETS[key] or ()))
    elif t.get("amenity") == "marketplace" and plain: ground("market", e)
    elif key in SIGHTS and key not in done: done.add(key); name("museum", e, 3000, *(SIGHTS[key] or ()))
    elif th.startswith("ศาลากลางจังหวัด"): name("civic", e, 9000)
    elif t.get("amenity") == "college" and plain:
        size = ground("school", e)
        if th: name("school", e, size)

# ---------- bridges, gates, corners of the wall
for e in bridges:
    t = e.get("tags") or {}; th, en = called(t); h = t.get("historic")
    if h == "city_gate": name("gate", e, 5000)
    elif th.startswith("แจ่ง"): name("corner", e, 2500, th.replace("ก๊ะต๊ำ", "กะต๊ำ"))
    elif h in ("ruins", "archaeological_site") and th.startswith("วัด"): name("ruin", e)
    elif th.startswith("อนุสาวรีย์ครูบาศรีวิชัย") or th == "เวียงกุมกาม": name("monument", e, 3000)
    elif not h and (th.startswith("สะพาน") or th.startswith("ขัว")) and abs(middle(e)[0] - 1900) < 520:
        th = {"สะพานเม็งราย": "สะพานเม็งรายอนุสรณ์", "สะพานขัวสรีเวียงพิงค์": "ขัวสรีเวียงพิงค์", "สะพานเหล็ก": "ขัวเหล็ก"}.get(th, th)
        if th not in done: done.add(th); name("bridge", e, 1200, th)
for e in old["elements"]:
    t = e.get("tags") or {}
    if t.get("name:en") == "Three Kings Monument": name("monument", e, 6000)

# Two quarters everybody speaks of, which are in no list: the town inside the moat, and the street of Nimmanhaemin with its lanes.
labels.append(["town", "เมืองเก่า", "Old City", 0, -90, 0])
nimman = [p for r in json.load(open(os.path.join(os.path.dirname(out), "city.json")))["roads"] if r["n"] == "ถนนนิมมานเหมินท์" for p in r["p"]]
# The two subdistricts on the east bank that the list has no outline of stand beside the temple they are called after.
for th, en, wat, dx in (("วัดเกต", "Wat Ket", "วัดเกตการาม", 420), ("ฟ้าฮ่าม", "Fa Ham", "วัดฟ้าฮ่าม", 260)):
    n = next((n for n in labels if n[1] == wat), None)
    if n: labels.append(["town", th, en, n[3] + dx, n[4], 0])
if nimman: labels.append(["town", "นิมมานเหมินท์", "Nimmanhaemin", round(sum(p[0] for p in nimman) / len(nimman)), round(sum(p[1] for p in nimman) / len(nimman)), 0])
# A ruin that is a living temple by the same name is no second place.
living = {(n[1][:12]): n for n in labels if n[0] == "temple"}
labels = [n for n in labels if not (n[0] == "ruin" and n[1][:12] in living and math.hypot(n[3] - living[n[1][:12]][3], n[4] - living[n[1][:12]][4]) < 200)]

# ---------- the old town from close up: alleys, footways, squares, lawns, the old wall
for e in old["elements"]:
    t = e.get("tags") or {}
    if e["type"] != "way": continue
    h, closed = t.get("highway"), e["geometry"][0] == e["geometry"][-1]
    if h == "pedestrian" and closed or h == "footway" and t.get("area") == "yes": ground("square", e)
    elif h == "service" and t.get("service") != "parking_aisle" and t.get("tunnel") != "building_passage": lines["alley"].append((("", ""), line(e)))
    elif h in ("footway", "path", "pedestrian", "track") and t.get("footway") not in ("crossing", "sidewalk"): lines["foot"].append((("", ""), line(e)))
    elif h == "steps": lines["foot"].append((("", ""), line(e)))
    elif t.get("barrier") == "city_wall" and closed: ground("wall", e, 4, .2)
    elif t.get("landuse") == "grass" or t.get("natural") in ("grassland", "scrub"): ground("grass", e)
    elif t.get("leisure") == "pitch": ground("sport", e)

# ---------- the airport
a = json.load(open(airport_file)); r = a["runway"]
ends = sorted((tuple(v["at"]) if isinstance(v, dict) and "at" in v else tuple(v) for v in r["ends"].values()), key=lambda p: p[1])
airport = {"outline": numbers(a["outline"]), "runway": {"w": r["width"], "name": r["name"], "p": numbers(ends)},
           "taxiways": [[t["width"], *numbers(LineString(t["p"]).simplify(.5).coords)] for t in a["taxiways"]],
           "aprons": [numbers(Polygon(p["p"]).simplify(.5).exterior.coords[:-1]) for p in a["aprons"]],
           "terminal": [numbers(Polygon(b["p"]).simplify(.4).exterior.coords[:-1]) for b in a["buildings"] if b["kind"] == "terminal"]}

# ---------- road numbers, one every 700 metres of a road, and the junctions with traffic lights
numbered = collections.defaultdict(list)
for e in refs:
    if e["type"] == "way": numbered[e["tags"]["ref"].split(";")[0]].append(LineString(line(e)))
shields = {}
for ref, parts in sorted(numbered.items()):
    g, spots = linemerge(parts), []
    for l in sorted([g] if g.geom_type == "LineString" else g.geoms, key=lambda l: -l.length):
        for k in range(int(l.length // 700) + 1):
            c = l.interpolate((k + .5) * 700) if l.length > 700 else l.interpolate(.5, normalized=True)
            # The two sides of a divided road carry one number.
            if l.length > 250 and WORLD.contains(c) and all(math.hypot(c.x - x, c.y - z) > 500 for x, z in spots): spots.append((c.x, c.y))
    if spots: shields[ref] = [round(v) for q in spots for v in q]
lights = []
for e in refs:
    if e["type"] != "node": continue
    x, z = flat(e); near = next((g for g in lights if math.hypot(g[0] / g[2] - x, g[1] / g[2] - z) < 38), None)
    if near: near[0] += x; near[1] += z; near[2] += 1
    else: lights.append([x, z, 1])

# ---------- lines: pieces with one name become one line, so that a name can run along it
def joined(rows, fine):
    by, res = collections.defaultdict(list), []
    for called_, p in rows:
        if len(p) > 1: by[called_].append(LineString(p))
    for called_, parts in sorted(by.items()):
        g = linemerge(parts) if len(parts) > 1 else parts[0]
        for q in [g] if g.geom_type == "LineString" else g.geoms:
            q = q.intersection(WORLD)
            for s in [q] if q.geom_type == "LineString" else getattr(q, "geoms", []):
                if s.geom_type == "LineString" and s.length > 3: res.append((called_, numbers(s.simplify(fine).coords)))
    return res
drawn = {k: [row for _, row in joined(lines[k], f)] for k, f in (("alley", .4), ("foot", .4), ("rail", 1.5))}
water = [[*c, row] for k, f in (("river", 5), ("canal", 3), ("stream", 2.5)) for c, row in joined(lines[k], f) if c[0]]

# The moat has no name in the map data. Its middle, side by side, only for the word to run along: the last number says that no line is drawn.
moat = unary_union([Polygon(w).buffer(0) for w in json.load(open(os.path.join(os.path.dirname(out), "city.json")))["water"] if all(abs(c) < 900 for q in w for c in q)])
def middles(line_at):
    """Where there is water: a new piece begins behind every bridge."""
    pieces = [[]]
    for t in range(-740, 741, 10):
        cut = line_at(t).intersection(moat)
        parts = [g for g in ([cut] if cut.geom_type == "LineString" else getattr(cut, "geoms", [])) if g.length > 6]
        if parts: c = max(parts, key=lambda g: g.length).centroid; pieces[-1].append((c.x, c.y))
        elif pieces[-1]: pieces.append([])
    return [p for p in pieces if len(p) > 6]
for at in (lambda t: LineString([(t, -900), (t, -660)]), lambda t: LineString([(660, t), (900, t)]), lambda t: LineString([(t, 660), (t, 900)]), lambda t: LineString([(-900, t), (-660, t)])):
    for p in middles(at): water.append(["คูเมือง", "Old City moat", numbers(LineString(p).simplify(2).coords), 0])

# ---------- English names of streets, for the search
known = {road["n"] for road in json.load(open(os.path.join(os.path.dirname(out), "city.json")))["roads"]}
english = {}
for row in csv.reader(open(os.path.join(city, "streets.csv")), delimiter="|"):
    if len(row) == 2 and row[0] in known and not THAI.search(row[1]): english.setdefault(row[0], clean(row[1]))
data = {"credit": "© OpenStreetMap contributors (ODbL)", "extract": old["osm3s"]["timestamp_osm_base"], "areas": dict(sorted(areas.items())), "lines": drawn, "water": water, "airport": airport,
        "refs": shields, "lights": [round(v / n, 1) for x, z, n in lights for v in (x, z)], "names": sorted(labels, key=lambda n: (-n[5], n[0], n[1])), "streets": dict(sorted(english.items()))}
with open(out, "w") as f: json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print(os.path.getsize(out), "bytes; areas", {k: len(v) for k, v in areas.items()}, "lines", {k: len(v) for k, v in drawn.items()}, "waters", len(water), "streets in English", len(english), "road numbers", {k: len(v) // 2 for k, v in shields.items()}, "traffic lights", len(lights))
print("names", dict(collections.Counter(n[0] for n in labels)))
