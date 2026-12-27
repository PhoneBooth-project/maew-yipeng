"""What the city has to know of the airport before anybody goes there -> game/airport-site.json (small, part of the game's program).

  uv run --no-project --with shapely python -I city/tools/make-airport-site.py

Reads city/airport.json (from our own repository laris-co/chiang-mai-traffic-wasm, tools/make-airport.py; ODbL, see NOTICE.md) and
city/buildings.bin. Writes:
  outline  the airport's ground. No plain house, tree or pole of the city map may stand there
  houses   outlines beyond it: buildings that the airport draws itself, so that the plain ones of the city map go away
  roads    the way to the terminal and past its doors, with the points of the city's own streets where they meet
  trees    [x, z, radius of the crown], placed by eye after an aerial picture (from plugins/airport/buildings.js of that repository)
All numbers are metres, x east and z south of the middle of the old city. The land ends in the dream sea: nothing beyond END."""
import json, os, struct
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__)); CITY = os.path.dirname(HERE); WORLD = os.path.dirname(CITY)
END = 4186
airport = json.load(open(CITY + "/airport.json")); city = json.load(open(CITY + "/city.json"))
r1 = lambda p: [round(p[0], 1), round(p[1], 1)]
ring = lambda g: [r1(p) for p in g.exterior.coords[:-1]]

outline = Polygon(airport["outline"]).buffer(0).intersection(box(-3000, 0, -1000, END)).simplify(0.6)

# ---------- the plain houses that have to go
b = open(CITY + "/buildings.bin", "rb").read(); n, _ = struct.unpack("<II", b[4:12]); at = 12
def whole():
    global at
    v = s = 0
    while True:
        c = b[at]; at += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v
def signed():
    v = whole(); return -(v + 1) // 2 if v & 1 else v // 2
plain, fx, fz = [], 0, 0
for _ in range(n):
    fx += signed(); fz += signed(); x, z = fx, fz; m = whole(); whole(); p = []
    for k in range(m):
        if k: x += signed(); z += signed()
        p.append((x / 10, z / 10))
    if -2800 < p[0][0] < -1500 and 100 < p[0][1] < 4300: plain.append(Polygon(p).buffer(0))
own = [Polygon(h["p"]).buffer(0) for h in airport["buildings"]] + [box(t["at"][0] - t["r"] - 1, t["at"][1] - t["r"] - 1, t["at"][0] + t["r"] + 1, t["at"][1] + t["r"] + 1) for t in airport["tanks"]]
own += [box(-1658.9, 1828.1, -1647.9, 1839.1), box(-1757.5, 2145.5, -1750.5, 2152.5), box(-1878, 1730, -1874, 1734)]   # a tank and two water towers that are drawn by hand
beyond = [g for g in own if not outline.contains(g.centroid)]
tree, houses, gone = STRtree(own), [g.buffer(1.5, join_style=2).simplify(0.5) for g in beyond], 0
for h in plain:
    middle = Point((h.bounds[0] + h.bounds[2]) / 2, (h.bounds[1] + h.bounds[3]) / 2)
    touching = [own[i] for i in tree.query(h) if own[i].intersection(h).area > min(4, 0.15 * h.area)]
    inside = outline.contains(middle) or any(g.contains(middle) for g in houses)
    if touching and not inside: houses.append(h.buffer(0.3, join_style=2).simplify(0.4)); inside = True
    gone += inside

# ---------- the way to the terminal. The numbers are those of the list in airport.json
by = {tuple(r["p"][0]) + tuple(r["p"][-1]): r["p"] for r in airport["roads"]}
def road(*ends): return by[ends]
main = road(-1779.1, 1804.0, -1777.9, 2420.7)
loop = []
for ends in [(-1777.9, 2420.7, -1833.5, 2392.6), (-1833.5, 2392.6, -1834.1, 2305.5), (-1834.1, 2305.5, -1834.9, 1991.0), (-1834.9, 1991.0, -1834.8, 1966.7), (-1834.8, 1966.7, -1834.7, 1931.3), (-1834.7, 1931.3, -1835.1, 1847.9), (-1835.1, 1847.9, -1780.3, 1887.0)]:
    loop += road(*ends)[1 if loop else 0:]
top = max((i for i in range(len(loop)) if loop[i][1] < 1836), key=lambda i: loop[i][0] if loop[i][0] < -1797 else -9e9)
nodes = {tuple(p) for r in city["roads"] for p in r["p"]}
assert tuple(main[0]) in nodes and (-1777.4, 2099.0) in map(tuple, main) and (-1778.2, 2401.9) in map(tuple, main), "the airport road does not meet the city's streets"
roads = [{"k": "unclassified", "n": "ทางเข้าสนามบิน", "one": False, "lanes": 2, "p": main},
         {"k": "unclassified", "n": "หน้าอาคารผู้โดยสาร", "one": True, "lanes": 2, "p": loop},
         {"k": "unclassified", "n": "", "one": True, "lanes": 1, "p": [loop[top], [-1790.5, 1830.2], [-1784.2, 1824.0], [-1778.9, 1816.1]]}]   # out again to the city: drawn by eye

# ---------- the border is a rough line on the map: where a street of the city lies on it, it stays open. [x, z, half the opening]
WIDTH = dict(motorway=13, trunk=12, primary=10, secondary=8, tertiary=7, residential=5.8, unclassified=5.8, service=4)
wide = lambda r: max(3.2, (r["lanes"] or (1 if r["one"] else 2)) * 3, WIDTH.get(r["k"].replace("_link", ""), 5))
fences, openings = [LineString([p for p in f["p"] if p[1] < END]) for f in airport["fence"] if sum(p[1] < END for p in f["p"]) > 1], []
for r in city["roads"]:
    lane = LineString(r["p"]).buffer(wide(r) / 2 + 0.6)
    for f in fences:
        if not f.intersects(lane): continue
        part = f.intersection(lane)
        for g in getattr(part, "geoms", [part]):
            if g.geom_type != "LineString": continue
            for k in range(max(1, round(g.length / 5))): q = g.interpolate((k + 0.5) / max(1, round(g.length / 5)), normalized=True); openings.append([round(q.x, 1), round(q.y, 1), round(min(g.length, 5) / 2 + 0.8, 1)])

# ---------- the trees
trees = json.load(open(HERE + "/airport-trees.json"))
site = {"credit": airport["credit"], "end": END, "outline": ring(outline), "houses": [ring(g) for g in houses if g.geom_type == "Polygon"], "roads": roads, "openings": openings, "trees": trees}
text = json.dumps(site, ensure_ascii=False, separators=(",", ":"))
open(WORLD + "/game/airport-site.json", "w").write(text)
print("outline", len(site["outline"]), "corners,", len(site["houses"]), "outlines beyond it,", gone, "of", len(plain), "plain houses go,", len(openings), "openings in the fence,", len(trees), "trees,", len(text), "bytes; loop", len(loop), "points, out at", loop[top])
