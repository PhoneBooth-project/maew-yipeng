"""check.py: reads lanna.glb as a game would and says whether every rule of the brief is kept.   uv run --no-project --with numpy python check.py [file.glb]

names, triangles, sizes against the brief, materials, attributes, file size; the far model against the near one: height, width, length and the filled outline from the front, the side and
above (the difference of the two shapes in pixels of .13 m, as a 1080p screen shows them at 150 m, divided by the area of the near one), and the mean colour of each view.
"""
import json, struct, sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
#            footprint with eaves, height, triangles
WANT = dict(VIHARN_L=(14, 28, 15, 9000), VIHARN_M=(11, 20, 12, 7000), UBOSOT=(8, 14, 10, 6000), TEAK_HALL=(11, 18, 11, 6500), HO_TRAI=(7, 10, 11, 4500), SALA=(9, 12, 6, 2500), KUTI_L=(12, 18, 8, 1800), KUTI_S=(8, 10, 5, 1800), BELL_TOWER=(5, 5, 9, 2500),
            CHEDI_BELL=(10, 10, 20, 5000), CHEDI_GOLD=(7, 7, 16, 4000), CHEDI_NICHES=(9, 9, 17, 5500), CHEDI_BURMESE=(9, 9, 15, 5000), CHEDI_RUIN=(8, 8, 9, 3000), GATE_KHONG=(7, 2.5, 9, 4000), WALL=(4, .5, 1.7, 200))
TYPE = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; WIDE = dict(SCALAR=1, VEC3=3, VEC4=4)
bad = []


def read(path):
    b = path.read_bytes(); assert b[:4] == b'glTF'; n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20+n]); B = b[28+n:]; out = {}
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(TYPE[a['componentType']]); w = WIDE[a['type']]; step = v.get('byteStride') or t.itemsize*w; o = v['byteOffset']+a.get('byteOffset', 0)
        r = np.ndarray((a['count'], w), t, B, o, (step, t.itemsize)).astype('f8'); return r/{'i1': 127, 'u1': 255}[t.str[1:]] if a.get('normalized') else r
    for q in g['nodes']:
        assert not any(k in q for k in ('scale', 'translation', 'rotation', 'matrix')), q['name']; P = []
        for p in g['meshes'][q['mesh']]['primitives']: P.append((g['materials'][p['material']]['name'], acc(p['attributes']['POSITION']), acc(p['attributes']['NORMAL']), acc(p['attributes']['COLOR_0'])[:, :3], acc(p['indices']).astype(int).reshape(-1, 3)))
        out[q['name']] = P
    return g, out


METAL = .65                                                                # so much of its colour shows gilding beside matt paint, seen as one surface
PIXEL = .13                                                                # metres that one pixel of a 1080p screen covers at 150 m; a model is drawn n times finer and the shapes are then averaged over such pixels


def view(P, axis, lo, size, n):
    """the model as a flat picture along one axis: covered or not, and the colour of what is nearest (three.js axes: x, y up, z)"""
    FINE = n/PIXEL; w, h = size; Z = np.full((h, w), -1e9); C = np.zeros((h, w, 3)); u, v, d = dict(front=(0, 1, 2), side=(2, 1, 0), top=(0, 2, 1))[axis]
    for mat, pos, _, col, tri in P:
        col = col*METAL if mat == 'GOLD' else col; X, Y, D = (pos[:, u]-lo[0])*FINE, (pos[:, v]-lo[1])*FINE, pos[:, d]
        for t in tri:
            x, y, z = X[t], Y[t], D[t]; x0, x1, y0, y1 = max(0, int(x.min())), min(w-1, int(x.max())+1), max(0, int(y.min())), min(h-1, int(y.max())+1); q = (x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
            if abs(q) < 1e-9 or x1 < x0 or y1 < y0: continue
            gx, gy = np.arange(x0, x1+1)[None, :]+.5, np.arange(y0, y1+1)[:, None]+.5; b = ((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/q; c = ((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/q; a = 1-b-c; m = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6)
            if not m.any(): continue
            zz = a*z[0]+b*z[1]+c*z[2]; Q = Z[y0:y1+1, x0:x1+1]; m &= zz > Q; Q[m] = zz[m]; C[y0:y1+1, x0:x1+1][m] = (a[..., None]*col[t[0]]+b[..., None]*col[t[1]]+c[..., None]*col[t[2]])[m]
    M = Z > -1e8; grey = M[:h//n*n, :w//n*n].reshape(h//n, n, w//n, n).mean((1, 3)); return M, C, grey


def frame(N, A, axis):
    """corner and size of one drawing sheet for both models, and how many times finer than the screen it is"""
    i, j = dict(front=(0, 1), side=(2, 1), top=(0, 2))[axis]; P = np.concatenate([p[1] for q in (N, A) for p in q]); o = P.min(0)[[i, j]]-.3; e = P.max(0)[[i, j]]+.3-o; k = 3 if max(e) > 12 else 5 if max(e) > 5 else 12; return o, (int(e[0]/PIXEL+1)*k, int(e[1]/PIXEL+1)*k), k


def tones(N, A):
    """mean colour of what is seen of both models from the front, the side and above"""
    out = []
    for ax in ('front', 'side', 'top'):
        o, size, k = frame(N, A, ax); (a, ca, _), (b, cb, _) = view(N, ax, o, size, k), view(A, ax, o, size, k); out.append((ca[a].mean(0), cb[b].mean(0)))
    return out


def main():
    F = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE/'lanna.glb'; g, M = read(F); mb = F.stat().st_size/1e6; print(f'{F}  {mb:.3f} MB, {len(M)} models'); mats = [m['name'] for m in g['materials']]
    if mb >= 3.5: bad.append(f'{mb:.2f} MB, at most 3.5')
    if mats != ['BODY', 'GOLD']: bad.append(f'materials {mats}')
    m = g['materials'][1]['pbrMetallicRoughness']
    if (m['metallicFactor'], m['roughnessFactor']) != (.9, .35): bad.append(f'GOLD is {m}')
    if set(g.get('extensionsUsed', [])) - {'KHR_mesh_quantization'}: bad.append(f"needs {g['extensionsUsed']}")
    print(f"{'':14s} {'tris':>6s} {'far':>4s}   width  length  height   (brief)                far against near: height width length | outline front side top | colour front side top")
    for n, (w, l, h, t) in WANT.items():
        if n not in M or n+'_FAR' not in M: bad.append(f'{n}: missing'); continue
        N, A = M[n], M[n+'_FAR']; tri = [sum(len(p[4]) for p in q) for q in (N, A)]; lo, hi = (f(np.array([f(p[1], 0) for p in N]), 0) for f in (np.min, np.max)); Lo, Hi = (f(np.array([f(p[1], 0) for p in A]), 0) for f in (np.min, np.max)); S, T = hi-lo, Hi-Lo
        if tri[0] > t: bad.append(f'{n}: {tri[0]} triangles, at most {t}')
        if tri[1] > (24 if n == 'WALL' else 320): bad.append(f'{n}_FAR: {tri[1]} triangles')
        for q in (N, A):
            if len(q) > 2: bad.append(f'{n}: {len(q)} materials')
            for p in q:
                if not np.isfinite(p[1]).all() or not .98 < np.linalg.norm(p[2], axis=1).min() <= np.linalg.norm(p[2], axis=1).max() < 1.02: bad.append(f'{n}: broken corners or normals')
        for a, b, c in zip((S[0], S[2], S[1]), (w, l, h), ('wide', 'long', 'high')):
            if abs(a-b) > max(.08*b, .25): bad.append(f'{n}: {a:.2f} m {c}, the brief says {b}')
        if abs(lo[1]) > .02: bad.append(f'{n}: stands at {lo[1]:.2f}')
        far = [T[1]/S[1]-1, T[0]/S[0]-1, T[2]/S[2]-1]; out, dc = [], []
        for ax, (i, j) in dict(front=(0, 1), side=(2, 1), top=(0, 2)).items():
            o, size, k = frame(N, A, ax); (a, ca, ga), (b, cb, gb) = view(N, ax, o, size, k), view(A, ax, o, size, k); out.append(abs(ga-gb).sum()/ga.sum()); dc.append(np.linalg.norm(cb[b].mean(0)-ca[a].mean(0))/np.linalg.norm(ca[a].mean(0)))
        print(f"{n:14s} {tri[0]:6d} {tri[1]:4d}   {S[0]:5.2f}   {S[2]:5.2f}   {S[1]:5.2f}   ({w} x {l} x {h}, {t})".ljust(76), '|', ' '.join(f'{100*q:+5.1f}%' for q in far), '|', ' '.join(f'{100*q:4.1f}%' for q in out), '|', ' '.join(f'{100*q:4.0f}%' for q in dc))
        for q, c in zip(far, ('height', 'width', 'length')):
            if abs(q) > .08: bad.append(f'{n}_FAR: {c} {100*q:+.0f} % off')
        for q, c in zip(out, ('front', 'side', 'top')):
            if q > .08: bad.append(f'{n}_FAR: outline from the {c} differs by {100*q:.0f} %')
    for n in ('GATE_KHONG', 'GATE_KHONG_FAR'):                              # the way through: 3.4 m wide and high, nothing may stand in it
        for name, pos, _, _, tri in M.get(n, []):
            for s in range(9):
                w = np.random.default_rng(s).dirichlet((1, 1, 1), len(tri)); P = (pos[tri]*w[..., None]).sum(1); q = (abs(P[:, 0]) < 1.695) & (P[:, 1] < 3.395) & (P[:, 1] > .02)
                if q.any(): bad.append(f'{n}: {name} stands in the way through at {P[q][0].round(2)}'); break
    x = set(M)-{a+b for a in WANT for b in ('', '_FAR')}
    if x: bad.append(f'unknown names {x}')
    print('ALL RULES KEPT' if not bad else 'BROKEN:\n  '+'\n  '.join(bad)); return bool(bad)


if __name__ == '__main__': sys.exit(main())
