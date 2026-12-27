"""Reads and writes the two files of the city: city.json (streets, water, trees) and buildings.bin (outlines with heights).
The format of buildings.bin is described in tools/make-buildings.py of the public repo laris-co/chiang-mai-traffic-wasm, which made both files.
City coordinates: metres from 18.7883 N, 98.9859 E; x to the east, z to the SOUTH."""
import json, math, struct

LAT, LON = 18.7883, 98.9859
KX, KZ = 111320 * math.cos(math.radians(LAT)), 110640
flat = lambda lon, lat: ((lon - LON) * KX, (LAT - lat) * KZ)

# As in game/geography.js: how wide a street is taken to be when nobody measured it.
WIDTH = dict(motorway=13, trunk=12, primary=10, secondary=8, tertiary=7, residential=5.8, unclassified=5.8, service=4)


def usual(road):
    return max(3.2, (road.get('lanes') or (1 if road['one'] else 2)) * 3, WIDTH.get(road['k'].replace('_link', ''), 5))


def read_houses(path):
    b = open(path, 'rb').read(); n, corners = struct.unpack_from('<II', b, 4); at = 12; out = []
    if b[:4] != b'CMB1': raise ValueError('not a building file')
    def whole():
        nonlocal at
        v = s = 0
        while True:
            c = b[at]; at += 1; v |= (c & 127) << s; s += 7
            if c < 128: return v
    def signed():
        v = whole(); return -((v + 1) // 2) if v & 1 else v // 2
    fx = fz = 0
    for _ in range(n):
        fx += signed(); fz += signed(); x, z = fx, fz; m, h = whole(), whole(); p = [(x / 10, z / 10)]
        for _ in range(m - 1):
            x += signed(); z += signed(); p.append((x / 10, z / 10))
        out.append([p, (h >> 2) / 10, h & 3])
    return out


def write_houses(path, houses):
    """houses: [outline, height, flags]; keeps the order, so that lists beside this file stay in step."""
    def put(v):
        while v > 127: data.append(v & 127 | 128); v >>= 7
        data.append(v)
    fold = lambda v: v * 2 if v >= 0 else -v * 2 - 1
    data, px, pz, corners, n = bytearray(), 0, 0, 0, 0
    for p, h, flags in houses:
        q = []
        for a, b in p:
            c = (round(a * 10), round(b * 10))
            if not q or c != q[-1]: q.append(c)
        if len(q) > 1 and q[0] == q[-1]: q.pop()
        if len(q) < 3: raise ValueError('an outline with fewer than three corners')
        put(fold(q[0][0] - px)); put(fold(q[0][1] - pz)); put(len(q)); put(round(h * 10) * 4 + flags)
        for (a, b), (c, d) in zip(q, q[1:]): put(fold(c - a)); put(fold(d - b))
        (px, pz), corners, n = q[0], corners + len(q), n + 1
    open(path, 'wb').write(b'CMB1' + n.to_bytes(4, 'little') + corners.to_bytes(4, 'little') + data)
    return n, corners


def write_city(path, city):
    json.dump(city, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
