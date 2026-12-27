"""The real plan of a place: roads, water, houses, trees and gates of the Chiang Mai map, cut to one site.

  uv run --quiet --with pillow --with shapely python lib/plan.py look <x> <z> <half width> <half depth> <out.png>     look at any place of the city
  uv run --quiet --with pillow --with shapely python lib/plan.py sites                                               write site.json and site.png of all five zones

City coordinates: metres from the middle of the old city (18.7883 N, 98.9859 E), x to the east, z to the SOUTH.
Site coordinates (site.json, Blender): metres from the site's middle, X to the east, Y to the NORTH, Z up.
Map (c) OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings; ODbL 1.0 (city/NOTICE.md)."""
import json, math, struct, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, Polygon, box
ROOT = Path(__file__).resolve().parents[1]
FONT = str(ROOT / 'lib/fonts/Kanit-SemiBold.ttf')
WIDTH = dict(trunk=3.4, primary=3.4, secondary=3.2, tertiary=3.1, residential=2.9, unclassified=2.9)   # metres a lane


def city(): return json.load(open(ROOT / 'city/city.json'))


def buildings():
    b = (ROOT / 'city/buildings.bin').read_bytes(); n, corners = struct.unpack_from('<II', b, 4); at = 12; out = []
    def whole():
        nonlocal at; v = s = 0
        while True:
            c = b[at]; at += 1; v |= (c & 127) << s; s += 7
            if c < 128: return v
    def signed(): v = whole(); return -((v + 1) // 2) if v & 1 else v // 2
    fx = fz = 0
    for _ in range(n):
        fx += signed(); fz += signed(); x, z = fx, fz; m, h = whole(), whole(); p = []
        for k in range(m):
            if k: x += signed(); z += signed()
            p.append((x / 10, z / 10))
        out.append(dict(p=p, h=(h >> 2) / 10, temple=bool(h & 1), guess=bool(h & 2)))
    return out


def road_width(r): return max(2, r['lanes'] or (1 if r['one'] else 2)) * WIDTH.get(r['k'].replace('_link', ''), 3)


def cut(cx, cz, hx, hz, D=[]):
    if not D: D += [city(), buildings()]
    c, B = D; f = box(cx - hx, cz - hz, cx + hx, cz + hz); L = lambda pts: [[round(x - cx, 2), round(cz - z, 2)] for x, z in pts]; R = dict(roads=[], water=[], parks=[], trees=[], gates=[], buildings=[])
    def polys(g): return [k for k in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])) if k.geom_type == 'Polygon']
    for r in c['roads']:
        g = LineString(r['p']).intersection(f)
        for k in ([g] if g.geom_type == 'LineString' else getattr(g, 'geoms', [])):
            if k.geom_type == 'LineString' and k.length > 1: R['roads'].append(dict(name=r['n'], kind=r['k'], width=round(road_width(r), 1), oneway=r['one'], line=L(k.coords)))
    for key in ('water', 'parks'):
        for w in c[key]:
            if len(w) > 2:
                g = Polygon(w).buffer(0).intersection(f)
                R[key] += [L(k.exterior.coords[:-1]) for k in polys(g) if k.area > 2]
    R['trees'] = [L([t])[0] for t in c['trees'] if abs(t[0] - cx) < hx and abs(t[1] - cz) < hz]
    R['gates'] = [dict(name=g['n'], en=g['en'], at=L([g['at']])[0]) for g in c['gates'] if abs(g['at'][0] - cx) < hx and abs(g['at'][1] - cz) < hz]
    for b in B:
        x, z = b['p'][0]
        if abs(x - cx) < hx + 60 and abs(z - cz) < hz + 60 and len(b['p']) > 2:
            g = Polygon(b['p']).buffer(0)
            if g.intersects(f): R['buildings'].append(dict(outline=L(b['p']), height=b['h'] or 4.5, temple=b['temple'], height_is_a_guess=b['guess']))
    return R


def draw(R, hx, hz, out, title='', size=1500, rect=None):
    s = size / (2 * max(hx, hz)); W, H = int(2 * hx * s), int(2 * hz * s); im = Image.new('RGB', (W, H + 34), '#efe9dc'); d = ImageDraw.Draw(im); P = lambda p: ((p[0] + hx) * s, (hz - p[1]) * s + 34); f = lambda n: ImageFont.truetype(FONT, n)
    for w in R['parks']: d.polygon([P(p) for p in w], fill='#cfe0b8')
    for w in R['water']: d.polygon([P(p) for p in w], fill='#8fc1dd')
    for r in R['roads']: d.line([P(p) for p in r['line']], fill='#ffffff', width=max(2, int(r['width'] * s)), joint='curve')
    for b in R['buildings']: d.polygon([P(p) for p in b['outline']], fill='#e3a93c' if b['temple'] else '#b9ab97', outline='#6f6250')
    for t in R['trees']: x, y = P(t); d.ellipse([x - 4, y - 4, x + 4, y + 4], fill='#5d8a3c')
    step = 50 if max(hx, hz) > 120 else 20
    for k in range(-int(hx // step), int(hx // step) + 1): x, _ = P((k * step, 0)); d.line([x, 34, x, H + 34], fill='#00000022' if k else '#d0402a', width=1); d.text((x + 2, 36), str(k * step), font=f(13), fill='#8a2a1a')
    for k in range(-int(hz // step), int(hz // step) + 1): _, y = P((0, k * step)); d.line([0, y, W, y], fill='#c9c0b0' if k else '#d0402a', width=1); d.text((2, y + 1), str(k * step), font=f(13), fill='#8a2a1a')
    seen = set()
    for r in sorted(R['roads'], key=lambda r: -LineString(r['line']).length):
        if r['name'] and r['name'] not in seen: seen.add(r['name']); m = LineString(r['line']).interpolate(.5, normalized=True); d.text(P((m.x, m.y)), r['name'], font=f(16), fill='#1f3f6e')
    for g in R['gates']: x, y = P(g['at']); d.ellipse([x - 7, y - 7, x + 7, y + 7], fill='#c23b2a'); d.text((x + 10, y - 10), g['name'], font=f(18), fill='#c23b2a')
    if rect: d.rectangle([*P((-rect[0], rect[1])), *P((rect[0], -rect[1]))], outline='#c23b2a', width=3)
    d.rectangle([0, 0, W, 33], fill='#2b2a33'); d.text((8, 5), title + '   north is up, metres', font=f(18), fill='#ffffff'); im.save(out); print('PLAN', out, im.size, {k: len(v) for k, v in R.items()})



# ---------------------------------------------------------------- the five sites
SITES = dict(   # at = the site's middle in city metres (x, z); cut = the rectangle the scene replaces, in site metres (x0, y0, x1, y1)
    ping=dict(at=(1969, 473), cut=(-100, -100, 100, 100), name='ขัวเหล็ก · แม่น้ำปิง', en='Iron Bridge, River Ping'),
    thaphae=dict(at=(790, 60), cut=(-75, -130, 75, 130), name='ประตูท่าแพ', en='Tha Phae Gate'),
    street=dict(at=(343, 24), cut=(-128, -48, 128, 48), name='ถนนคนเดินราชดำเนิน', en='Ratchadamnoen walking street'),
    chediluang=dict(at=(70, 147), cut=(-110, -112, 150, 112), name='วัดเจดีย์หลวง', en='Wat Chedi Luang'),
    sea=dict(at=(-2360, 4400), cut=(-150, -140, 150, 160), name='ทะเลเชียงใหม่ (ฝัน)', en='The dream shore, where the map ends'),
    doisuthep=dict(at=(-6780, -1840), cut=(-210, -120, 120, 80), name='วัดพระธาตุดอยสุเทพ', en='Wat Phra That Doi Suthep'))
WATER_Z = -1.4


def hill():
    import numpy as np
    m = json.load(open(ROOT / 'city/hill.json')); a = np.frombuffer((ROOT / 'city/hill.bin').read_bytes(), '<i2').reshape(m['nz'], m['nx']) * m['unit']
    def ground(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); u, v = (x - m['x0']) / m['step'], (z - m['z0']) / m['step']; i, j = np.clip(np.floor(u).astype(int), 0, m['nx'] - 2), np.clip(np.floor(v).astype(int), 0, m['nz'] - 2); s, t = np.clip(u - i, 0, 1), np.clip(v - j, 0, 1)
        return a[j, i] * (1 - s) * (1 - t) + a[j, i + 1] * s * (1 - t) + a[j + 1, i] * (1 - s) * t + a[j + 1, i + 1] * s * t
    return ground


def suthep(at):
    """the temple on the mountain lies outside the city map: its outlines and the mountain road come from raw/suthep.json (OpenStreetMap, 26 December 2026)."""
    d = json.load(open(ROOT.parent / 'raw/suthep.json')); kx, kz = 111320 * math.cos(math.radians(18.7883)), 110640; f = lambda g: ((g['lon'] - 98.9859) * kx, (18.7883 - g['lat']) * kz)
    L = lambda g: [[round(x - at[0], 2), round(at[1] - z, 2)] for x, z in map(f, g)]; R = dict(roads=[], water=[], parks=[], trees=[], gates=[], buildings=[], stairs=[], walls=[], names=[])
    for e in d['elements']:
        t = e.get('tags', {}); g = e.get('geometry') or [p for m in e.get('members', []) if m.get('role') == 'outer' for p in m.get('geometry', [])]
        if e['type'] == 'node': R['names'].append(dict(name=t.get('name'), at=L([e])[0]))
        elif t.get('building') or t.get('man_made') == 'tower':
            if len(g) > 3: R['buildings'].append(dict(outline=L(g)[:-1], height=0, temple=True, height_is_a_guess=True, name=t.get('name', ''), kind=t.get('building', '')))
        elif t.get('highway') == 'steps': R['stairs'].append(dict(line=L(g), steps=t.get('step_count'), up=t.get('incline') == 'up'))
        elif t.get('barrier') == 'wall': R['walls'].append(L(g))
        elif t.get('highway'): R['roads'].append(dict(name=t.get('name', ''), kind=t['highway'], width=7.0 if t['highway'] in ('secondary', 'primary') else 2.5, oneway=False, line=L(g)))
        elif t.get('amenity') == 'place_of_worship': R['parks'].append(L(g)[:-1])
    return R


def coast():
    """the made-up sea begins where the map ends: one outline round the city and the mountains -> city/coast.json (city metres x, z)"""
    from shapely.ops import unary_union
    b = city()['box']; m = json.load(open(ROOT / 'city/hill.json')); land = unary_union([box(*b), box(m['x0'] + 200, m['z0'] + 200, b[0] + 2000, b[3]), box(m['x0'] + 200, 0, b[0] - 700, m['z0'] + m['step'] * (m['nz'] - 1) - 200)]).buffer(900).buffer(-1300).buffer(700, quad_segs=24)
    L = land.exterior; n = int(L.length // 60); out = []
    for i in range(n):
        a, c = L.interpolate(i * L.length / n), L.interpolate((i + .5) * L.length / n); dx, dz = c.x - a.x, c.y - a.y; l = math.hypot(dx, dz) or 1; t = i / n * 2 * math.pi
        w = 90 * math.sin(9 * t + 1) + 70 * math.sin(23 * t + 2.2) + 34 * math.sin(61 * t) + 16 * math.sin(140 * t + .7); s = 1 if L.is_ccw else -1; out.append([round(a.x + s * dz / l * w, 1), round(a.y - s * dx / l * w, 1)])
    g = Polygon(out).buffer(0); json.dump(dict(land=[[round(x, 1), round(z, 1)] for x, z in g.exterior.coords[:-1]], sea_level=-2.0, note='the sea is made up: Chiang Mai has none'), open(ROOT / 'city/coast.json', 'w')); return g


def tri(g):
    import shapely
    out = []
    for k in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
        if k.geom_type == 'Polygon' and k.area > .05: out += [list(t.exterior.coords)[:3] for t in shapely.constrained_delaunay_triangles(k).geoms]
    return out


def house(outline, h, seed, roofs=True):
    """walls and a pitched roof over one outline -> (vertices, faces, material index 0 wall 1 roof)"""
    p = Polygon(outline); p = p if p.is_valid else p.buffer(0)
    if p.is_empty or p.geom_type != 'Polygon': return [], [], []
    c = list(p.exterior.coords)[:-1]; c = c if p.exterior.is_ccw else c[::-1]; n = len(c); v = [(x, y, 0) for x, y in c] + [(x, y, h) for x, y in c]; f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; m = [0] * n
    r = p.minimum_rotated_rectangle; q = list(r.exterior.coords)[:4]
    if roofs and r.area > 0 and p.area / r.area > .72 and p.area < 900:
        a, b, d, e = q; L = math.dist(a, b), math.dist(b, d)
        if L[0] < L[1]: a, b, d, e = b, d, e, a; L = L[::-1]
        ux, uy = (b[0] - a[0]) / L[0], (b[1] - a[1]) / L[0]; vx, vy = (e[0] - a[0]) / L[1], (e[1] - a[1]) / L[1]; o = .6; k = len(v); rise = min(L[1] * .36, 5); hip = min(L[0] * .5, L[1] * .5) * (.0 if seed % 3 else 1)
        P = lambda s, t, z: (a[0] + ux * s + vx * t, a[1] + uy * s + vy * t, z); v += [P(-o, -o, h - .25), P(L[0] + o, -o, h - .25), P(L[0] + o, L[1] + o, h - .25), P(-o, L[1] + o, h - .25), P(-o + hip, L[1] / 2, h + rise), P(L[0] + o - hip, L[1] / 2, h + rise)]
        f += [(k, k + 1, k + 5, k + 4), (k + 2, k + 3, k + 4, k + 5), (k + 1, k + 2, k + 5), (k + 3, k, k + 4), (k + 3, k + 2, k + 1, k)]; m += [1, 1, 1 if hip else 0, 1 if hip else 0, 1]
    else:
        f.append(tuple(range(n, 2 * n))); m.append(1)
    return v, f, m


def sites(only=None):
    import numpy as np
    from shapely.ops import unary_union
    D = [city(), buildings()]; G = hill(); all_sites = {}
    for zone, S in SITES.items():
        (cx, cz), (x0, y0, x1, y1) = S['at'], S['cut']; M = 420; g0 = float(G(cx, cz)); C = box(x0, y0, x1, y1); hill_site = zone == 'doisuthep'; all_sites[zone] = dict(S, ground=round(g0, 1), glb=f'zones/{zone}/{zone}.glb')
        if only and zone != only: continue
        R = suthep(S['at']) if hill_site else cut(cx + (x0 + x1) / 2, cz - (y0 + y1) / 2, (x1 - x0) / 2 + M, (y1 - y0) / 2 + M, D)
        if not hill_site:   # cut() measures from the middle of the rectangle: move to the site's own middle
            dx, dy = (x0 + x1) / 2, (y0 + y1) / 2; mv = lambda p: [round(p[0] + dx, 2), round(p[1] + dy, 2)]
            for r in R['roads']: r['line'] = [mv(p) for p in r['line']]
            for k in ('water', 'parks'): R[k] = [[mv(p) for p in w] for w in R[k]]
            R['trees'] = [mv(t) for t in R['trees']]
            for g in R['gates']: g['at'] = mv(g['at'])
            for b in R['buildings']: b['outline'] = [mv(p) for p in b['outline']]
        for b in R['buildings']: b['inside'] = bool(C.contains(Polygon(b['outline']).centroid))
        coast_line = None
        if zone == 'sea':
            land = coast(); near_c = land.exterior.intersection(box(cx + x0 - 400, cz - y1 - 400, cx + x1 + 400, cz - y0 + 400)); from shapely.ops import linemerge
            k = near_c if near_c.geom_type == 'LineString' else linemerge(near_c); k = max(getattr(k, 'geoms', [k]), key=lambda g: g.length); coast_line = [[round(x - cx, 1), round(cz - z, 1)] for x, z in k.coords]
            for r in R['roads']:   # the big road runs on from the edge of the map into the scene
                if 'หางดง' in r['name']:
                    a, q = (r['line'][1], r['line'][0]) if r['line'][0][1] < r['line'][-1][1] else (r['line'][-2], r['line'][-1]); t = (y1 - 4 - q[1]) / ((q[1] - a[1]) or -1); e = [round(q[0] + (q[0] - a[0]) * t, 1), round(y1 - 4, 1)]
                    r['line'] = [e] + r['line'] if q == r['line'][0] else r['line'] + [e]
        joins = []
        for r in R['roads']:
            if hill_site and r['kind'] not in ('secondary', 'tertiary', 'service', 'residential'): continue
            x = LineString(r['line']).intersection(C.exterior)
            for q in ([x] if x.geom_type == 'Point' else [k for k in getattr(x, 'geoms', []) if k.geom_type == 'Point']): joins.append(dict(at=[round(q.x, 1), round(q.y, 1)], width=r['width'], name=r['name'], kind=r['kind']))
        near = box(x0 - 60, y0 - 60, x1 + 60, y1 + 60); keep = lambda pts: LineString(pts).intersects(near) if len(pts) > 1 else True
        J = dict(zone=zone, name=S['name'], en=S['en'], at_city=S['at'], ground=round(g0, 1), cut=S['cut'], water_level=WATER_Z, joins=joins, roads=[r for r in R['roads'] if keep(r['line'])], water=R['water'], parks=[w for w in R['parks'] if keep(w + w[:1])], trees=[t for t in R['trees'] if near.buffer(1).contains(LineString([t, [t[0] + .1, t[1]]]))], gates=R['gates'],
                 buildings=[b for b in R['buildings'] if keep(b['outline'] + b['outline'][:1])], stairs=R.get('stairs', []), walls=R.get('walls', []), names=R.get('names', []), coast=coast_line, sea_level=-2.0 if zone == 'sea' else None, credit='© OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings (ODbL 1.0)')
        d = ROOT / 'zones' / zone; d.mkdir(parents=True, exist_ok=True); json.dump(J, open(d / 'site.json', 'w'), ensure_ascii=False, indent=0)
        E = 70; k = box(x0 - E, y0 - E, x1 + E, y1 + E); clip = lambda pts: pts
        moved = json.loads(json.dumps(J)); ox, oy = (x0 + x1) / 2, (y0 + y1) / 2; hx, hy = (x1 - x0) / 2 + E, (y1 - y0) / 2 + E; plan(moved, (x0 - E, y0 - E, x1 + E, y1 + E), d / 'site.png', f"{S['name']}  {S['en']}   red = the scene's rectangle")
        # what stands around the scene, for the pictures
        O = box(x0 - M, y0 - M, x1 + M, y1 + M); W = unary_union([Polygon(w).buffer(0) for w in R['water']]) if R['water'] else Polygon(); A = {}
        flat = lambda t, z: np.array([[(x, y, z) for x, y in q] for q in t], 'f4').reshape(-1, 3)
        if not hill_site:
            if zone == 'sea': from shapely.affinity import scale as sc, translate; O = O.intersection(translate(sc(coast(), 1, -1, origin=(0, 0)), -cx, cz))
            A['ground'] = flat(tri(O.difference(C).difference(W)), 0); A['water'] = flat(tri(W.intersection(O).difference(C)), WATER_Z) if not W.is_empty else np.zeros((0, 3), 'f4')
            road = unary_union([LineString(r['line']).buffer(r['width'] / 2, cap_style='flat') for r in R['roads']]).intersection(O).difference(C); A['road'] = flat(tri(road), .03); bank = []
            for w in ([W] if W.geom_type == 'Polygon' else getattr(W, 'geoms', [])):
                if w.is_empty: continue
                for ring in [w.exterior, *w.interiors]:
                    for a, b in zip(ring.coords, ring.coords[1:]):
                        if not C.contains(LineString([a, b]).centroid): bank += [(*a, WATER_Z - .5), (*b, WATER_Z - .5), (*b, 0), (*a, WATER_Z - .5), (*b, 0), (*a, 0)]
            A['bank'] = np.array(bank, 'f4').reshape(-1, 3)
        V, F, MI, ID = [], [], [], []; far = D[1] if hill_site else None
        if hill_site:
            for i, b in enumerate(far):   # the whole city, seen from the mountain: plain boxes
                v, f, m = house([(x - cx, cz - z) for x, z in b['p']], max(b['h'] or 4.5, 3), i, roofs=False); o = len(V); gz = float(G(*b['p'][0])) - g0; V += [(x, y, z + gz) for x, y, z in v]; F += [tuple(o + q for q in t) for t in f]; MI += m; ID += [i % 997] * len(f)
            glow = []
            for r in D[0]['roads']:
                if r['k'] in ('residential', 'unclassified'): continue
                for a, b in zip(r['p'], r['p'][1:]):
                    ax, ay, bx, by = a[0] - cx, cz - a[1], b[0] - cx, cz - b[1]; l = math.hypot(bx - ax, by - ay) or 1; nx, ny = -(by - ay) / l * 5, (bx - ax) / l * 5; za, zb = float(G(*a)) - g0 + .6, float(G(*b)) - g0 + .6
                    glow += [(ax - nx, ay - ny, za), (bx - nx, by - ny, zb), (bx + nx, by + ny, zb), (ax - nx, ay - ny, za), (bx + nx, by + ny, zb), (ax + nx, ay + ny, za)]
            A['streetlight'] = np.array(glow, 'f4'); A['land'] = np.array([[(x - cx, cz - z, -g0 - .05) for x, z in q][::-1] for q in tri(coast())], 'f4').reshape(-1, 3)
        else:
            for i, b in enumerate(R['buildings']):
                if b['inside']: continue
                v, f, m = house(b['outline'], max(b['height'], 3), i); o = len(V); V += v; F += [tuple(o + q for q in t) for t in f]; MI += m; ID += [i % 997] * len(f)
        if not hill_site: O2 = box(x0 - M, y0 - M, x1 + M, y1 + M); A['land'] = np.array([[(x - cx, cz - z, -.12) for x, z in q][::-1] for q in tri(coast().difference(box(cx + x0 - M, cz - y1 - M, cx + x1 + M, cz - y0 + M)))], 'f4').reshape(-1, 3)
        A.update(house_v=np.array(V, 'f4').reshape(-1, 3), house_loops=np.array([q for t in F for q in t], 'i4'), house_n=np.array([len(t) for t in F], 'i4'), house_mat=np.array(MI, 'i1'), house_id=np.array(ID, 'i2')); np.savez_compressed(d / 'context.npz', **A)
        print('SITE', zone, 'ground', round(g0, 1), 'joins', len(joins), 'inside', sum(b['inside'] for b in R['buildings']), 'houses around', len(set(ID)) and len(ID), {k: len(v) for k, v in A.items()}, flush=True)
    json.dump(all_sites, open(ROOT / 'world.json', 'w'), ensure_ascii=False, indent=1)


def plan(J, view, out, title, size=1500):
    """picture of a site.json: the plan a worker draws on. view = (x0, y0, x1, y1) in site metres"""
    x0, y0, x1, y1 = view; s = size / max(x1 - x0, y1 - y0); W, H = int((x1 - x0) * s), int((y1 - y0) * s); im = Image.new('RGB', (W, H + 34), '#efe9dc'); d = ImageDraw.Draw(im); P = lambda p: ((p[0] - x0) * s, (y1 - p[1]) * s + 34); f = lambda n: ImageFont.truetype(FONT, n)
    for w in J['parks']: d.polygon([P(p) for p in w], fill='#cfe0b8')
    for w in J['water']: d.polygon([P(p) for p in w], fill='#8fc1dd')
    for r in J['roads']: d.line([P(p) for p in r['line']], fill='#ffffff', width=max(2, int(r['width'] * s)), joint='curve')
    for b in J['buildings']: d.polygon([P(p) for p in b['outline']], fill=('#e3a93c' if b['temple'] else '#b9ab97') if b['inside'] else '#d9d0c0', outline='#6f6250')
    for t in J['stairs']: d.line([P(p) for p in t['line']], fill='#7d3b26', width=max(3, int(3 * s))); x, y = P(t['line'][len(t['line']) // 2]); d.text((x, y + 6), f"steps {t['steps'] or ''}", font=f(14), fill='#7d3b26')
    for w in J['walls']: d.line([P(p) for p in w], fill='#2f7d5a', width=4)
    for t in J['trees']: x, y = P(t); d.ellipse([x - 4, y - 4, x + 4, y + 4], fill='#5d8a3c')
    step = 20
    for k in range(math.ceil(x0 / step), int(x1 // step) + 1): x, _ = P((k * step, 0)); d.line([x, 34, x, H + 34], fill='#d0402a' if not k else '#d8cfbf', width=1); d.text((x + 2, 36), str(k * step), font=f(13), fill='#8a2a1a')
    for k in range(math.ceil(y0 / step), int(y1 // step) + 1): _, y = P((0, k * step)); d.line([0, y, W, y], fill='#d0402a' if not k else '#d8cfbf', width=1); d.text((2, y + 1), str(k * step), font=f(13), fill='#8a2a1a')
    seen = set()
    for r in sorted(J['roads'], key=lambda r: -LineString(r['line']).length):
        g = LineString(r['line']).intersection(box(*view))
        if r['name'] and r['name'] not in seen and g.length > 15: seen.add(r['name']); m = g.interpolate(.5, normalized=True) if g.geom_type == 'LineString' else g.centroid; d.text(P((m.x, m.y)), r['name'], font=f(16), fill='#1f3f6e')
    for b in J['buildings']:
        c = Polygon(b['outline']).centroid
        if b['inside']: x, y = P((c.x, c.y)); d.text((x - 9, y - 7), b.get('name') or (f"{b['height']:g}" if b['height'] else ''), font=f(12), fill='#3a2a12')
    for g in J['gates'] + [n for n in J['names'] if n['name']]: x, y = P(g['at']); d.ellipse([x - 6, y - 6, x + 6, y + 6], fill='#c23b2a'); d.text((x + 9, y - 10), g['name'], font=f(16), fill='#c23b2a')
    if J.get('coast'): d.line([P(p) for p in J['coast']], fill='#2f7fb0', width=4)
    c = J['cut']; d.rectangle([*P((c[0], c[3])), *P((c[2], c[1]))], outline='#c23b2a', width=3)
    for q in J['joins']: x, y = P(q['at']); d.ellipse([x - 8, y - 8, x + 8, y + 8], outline='#c23b2a', width=3)
    d.rectangle([0, 0, W, 33], fill='#2b2a33'); d.text((8, 5), title + '   north is up, metres; numbers on houses = height; rings = roads that must meet', font=f(16), fill='#ffffff'); im.save(out)


if __name__ == '__main__':
    if sys.argv[1] == 'look': x, z, hx, hz = map(float, sys.argv[2:6]); draw(cut(x, z, hx, hz), hx, hz, sys.argv[6], f'city x {x:g} z {z:g}')
    if sys.argv[1] == 'sites': sites(sys.argv[2] if len(sys.argv) > 2 else None)
