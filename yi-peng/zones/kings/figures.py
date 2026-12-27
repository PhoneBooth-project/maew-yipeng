"""The three founders in bronze: Phaya Ngam Mueang, Phaya Mangrai, Phaya Ruang (Pho Khun Ram Khamhaeng), from south to north.
After the monument by Khaimuk Chuto (1983). Joints and outlines were measured in photographs (REFERENCES.md): y = metres to the north, z = metres above the
bronze ground plate, x = towards the square, estimated. Bodies, heads and hands are volumes (signed distances) melted together and turned into meshes;
crowns, chains, bands and the edges of the robes are plain geometry laid on that skin. Everything ends in one mesh with one material."""
import hashlib, math
from math import cos, pi, radians, sin, tau
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import kit

HERE = Path(__file__).resolve().parent
V = lambda *a: np.array(a, 'f4')


def turn(yaw, pitch=0.):
    """columns: forward, left, up; pitch > 0 looks up"""
    c, s = cos(yaw), sin(yaw); Z = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); c, s = cos(pitch), sin(pitch); return (Z@np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])).astype('f4')


def smooth(z, xs, ys):
    """soft curve through the stations"""
    m = np.gradient(ys, xs); i = np.clip(np.searchsorted(xs, z, 'right')-1, 0, len(xs)-2); h = xs[i+1]-xs[i]; t = (z-xs[i])/h
    return ((1+2*t)*(1-t)**2*ys[i]+t*(1-t)**2*h*m[i]+t*t*(3-2*t)*ys[i+1]+t*t*(t-1)*h*m[i+1]).astype('f4')


class Field:
    """distance to the surface on a grid; every form is written only into its own box, melted in with a soft edge of k metres"""
    def __init__(self, lo, hi, vox):
        self.lo, self.vox = np.asarray(lo, 'f8'), vox; self.n = np.ceil((np.asarray(hi)-self.lo)/vox).astype(int)+1; self.d = np.full(self.n, .2, 'f4'); self.ax = [(self.lo[i]+np.arange(self.n[i])*vox).astype('f4') for i in range(3)]

    def box(self, lo, hi, pad):
        a = np.clip(np.floor((np.asarray(lo)-pad-self.lo)/self.vox).astype(int), 0, self.n-1); b = np.clip(np.ceil((np.asarray(hi)+pad-self.lo)/self.vox).astype(int)+1, 1, self.n); s = tuple(slice(p, max(q, p+1)) for p, q in zip(a, b))
        return s, np.meshgrid(*(self.ax[i][s[i]] for i in range(3)), indexing='ij', sparse=True)

    def join(self, s, e, k):
        d = self.d[s]
        if k <= 0: self.d[s] = np.minimum(d, e); return
        h = np.clip(.5+.5*(d-e)/k, 0, 1); self.d[s] = d*(1-h)+e*h-k*h*(1-h)

    def limb(self, a, b, ra, rb, k=.03, flat=None):
        """rounded cone from a to b; flat = (direction, factor): thinner in that direction"""
        a, b = np.asarray(a, 'f4'), np.asarray(b, 'f4'); R = max(ra, rb); s, (X, Y, Z) = self.box(np.minimum(a, b)-R, np.maximum(a, b)+R, k+.02); ba = b-a; L2 = float(ba@ba) or 1e-9
        px, py, pz = X-a[0], Y-a[1], Z-a[2]; t = np.clip((px*ba[0]+py*ba[1]+pz*ba[2])/L2, 0, 1); qx, qy, qz = px-ba[0]*t, py-ba[1]*t, pz-ba[2]*t; r = ra+(rb-ra)*t
        if flat is None: e = np.sqrt(qx*qx+qy*qy+qz*qz)-r
        else: w = np.asarray(flat[0], 'f4'); w = w/np.linalg.norm(w); f = flat[1]; u = qx*w[0]+qy*w[1]+qz*w[2]; e = (np.sqrt(np.maximum(qx*qx+qy*qy+qz*qz-u*u, 0)+(u/f)**2)-r)*min(1, f*1.4)
        self.join(s, e, k)

    def chain(self, pts, r, k=.012, flat=None, tip=None):
        r = r if isinstance(r, (list, tuple)) else [r+((tip if tip is not None else r)-r)*i/(len(pts)-1) for i in range(len(pts))]
        for i in range(len(pts)-1): self.limb(pts[i], pts[i+1], r[i], r[i+1], k, flat)

    def egg(self, c, rad, k=.03, yaw=0., pitch=0., cut=False):
        """ellipsoid; its own axes: 0 forward, 1 to the side (its left), 2 up"""
        c, rad = np.asarray(c, 'f4'), np.asarray(rad, 'f4'); M = turn(yaw, pitch); R = float(rad.max()); s, (X, Y, Z) = self.box(c-R, c+R, k+.02); p = [X-c[0], Y-c[1], Z-c[2]]
        q = [sum(p[j]*M[j, i] for j in range(3))/rad[i] for i in range(3)]; m = np.sqrt(q[0]**2+q[1]**2+q[2]**2); g = np.sqrt((q[0]/rad[0])**2+(q[1]/rad[1])**2+(q[2]/rad[2])**2)+1e-6; e = m*(m-1)/g
        if cut: d = self.d[s]; h = np.clip(.5-.5*(d+e)/k, 0, 1); self.d[s] = d*(1-h)-e*h+k*h*(1-h)
        else: self.join(s, e, k)

    def loft(self, S, k=.03, yaw=0., fold=None, n=2.):
        """a body part as a stack of soft-cornered ellipses S = [(z, x, y, half depth, half width)...]; fold(angle, z) -> metres on the radius; n > 2: squarer"""
        S = np.array(sorted(S), 'f4'); z0, z1 = S[0, 0], S[-1, 0]; R = float(max(S[:, 3].max(), S[:, 4].max()))*1.25+.03; s, (X, Y, Z) = self.box((S[:, 1].min()-R, S[:, 2].min()-R, z0), (S[:, 1].max()+R, S[:, 2].max()+R, z1), k+.03)
        z = np.clip(Z, z0, z1); cx, cy, a, b = (smooth(z, S[:, 0], S[:, i]) for i in (1, 2, 3, 4)); c, w = cos(yaw), sin(yaw); dx, dy = X-cx, Y-cy; u, v = np.abs(dx*c+dy*w)/a, np.abs(-dx*w+dy*c)/b
        m = (u**n+v**n)**(1/n)+1e-6; e = (m-1)*np.minimum(np.sqrt(dx*dx+dy*dy)/m+1e-4, np.maximum(a, b))*.92
        if fold is not None: e = e-fold(np.arctan2((-dx*w+dy*c)/b, (dx*c+dy*w)/a), z)
        self.join(s, np.maximum(e, np.maximum(z0-Z, Z-z1)), k)

    def mesh(self, faces):
        """-> points, triangles; thinned to about `faces` triangles, most of them kept where the form is lively"""
        import openvdb as vdb
        g = vdb.FloatGrid(.2); g.copyFromArray(self.d); v, t, q = g.convertToPolygons(isovalue=0., adaptivity=0.); v = v*self.vox+self.lo.astype('f4'); me = bpy.data.meshes.new('fine'); nq, nt = len(q), len(t); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f4').ravel())
        me.loops.add(nq*4+nt*3); me.loops.foreach_set('vertex_index', np.r_[q.ravel(), t.ravel()].astype('i4')); n = np.r_[np.full(nq, 4), np.full(nt, 3)].astype('i4'); me.polygons.add(len(n)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(n)[:-1]].astype('i4')); me.update(calc_edges=True)
        o = bpy.data.objects.new('fine', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces/(nq*2+nt)); m.use_collapse_triangulate = True; bpy.context.view_layer.update()
        r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); v = np.empty(len(r.vertices)*3, 'f4'); r.vertices.foreach_get('co', v); r.calc_loop_triangles(); t = np.empty(len(r.loop_triangles)*3, 'i4'); r.loop_triangles.foreach_get('vertices', t)
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.meshes.remove(r); return v.reshape(-1, 3), t.reshape(-1, 3)


# ---------------------------------------------------------------- the skin and what lies on it
class Metal:
    """everything of one figure, triangle by triangle; `tone` tells polished edges (1) from the plain surface (0)"""
    def __init__(self): self.v, self.f, self.tone, self.n = [], [], [], 0
    def add(self, v, f, tone=0.): v = np.asarray(v, 'f4'); self.v.append(v); self.f += [tuple(int(self.n+i) for i in q) for q in f]; self.tone += [tone]*len(v); self.n += len(v)
    def skin(self, field): v, t = field.mesh(9000); self.tree = BVHTree.FromPolygons([tuple(p) for p in v.tolist()], t.tolist())

    def hit(self, a, d):
        p, n, _, _ = self.tree.ray_cast(Vector(a), Vector(d), 3.); return (None, None) if p is None else (np.array(p, 'f4'), np.array(n, 'f4')*(1 if n.dot(Vector(d)) < 0 else -1))

    def front(self, c, yaw, u, z, out=0.):
        """the skin seen from the front of a body: u metres to its left, at height z"""
        f, l = V(cos(yaw), sin(yaw), 0), V(-sin(yaw), cos(yaw), 0); a = V(c[0], c[1], z)+l*u+f*.8; p, n = self.hit(a, -f); return (None, None) if p is None else (p+n*out, n)

    def round(self, c, a, z, out=0., r=.9):
        """the skin seen from outside at angle a round a vertical axis"""
        d = V(cos(a), sin(a), 0); p, n = self.hit(V(c[0], c[1], z)+d*r, -d); return (None, None) if p is None else (p+n*out, n)

    def ribbon(self, P, w, h, tone=1., beads=0, closed=False):
        """a raised band along points (p, normal); beads = k: every k-th joint swells like a pearl"""
        P = [(p, n) for p, n in P if p is not None]; m = len(P)
        if m < 2: return
        vs, fs = [], []
        for i, (p, n) in enumerate(P):
            q, r = (P[(i+1) % m][0], P[i-1][0]) if closed else (P[min(i+1, m-1)][0], P[max(i-1, 0)][0]); t = q-r; t = t/(np.linalg.norm(t)+1e-9); s = np.cross(n, t); s = s/(np.linalg.norm(s)+1e-9); k = (1. if i % beads == 0 else .62) if beads else 1.
            ww = (w[i] if isinstance(w, (list, tuple, np.ndarray)) else w)*k; hh = h*k; vs += [p-s*ww-n*.004, p-s*ww*.55+n*hh, p+s*ww*.55+n*hh, p+s*ww-n*.004]
        for i in range(m if closed else m-1): j = (i+1) % m; fs += [(4*i+q, 4*i+q+1, 4*j+q+1, 4*j+q) for q in range(3)]
        if not closed: fs += [(0, 3, 2, 1), (4*m-4, 4*m-3, 4*m-2, 4*m-1)]
        self.add(vs, fs, tone)

    def tube(self, pts, r, sides=6, tone=0., flat=None, caps=True):
        """a bent rod; r one radius or one for each point; flat = (direction, factor)"""
        P = [V(*p) for p in pts]; m = len(P); r = r if isinstance(r, (list, tuple)) else [r]*m; u0 = None; vs = []
        for i, p in enumerate(P):
            w = P[min(i+1, m-1)]-P[max(i-1, 0)]; w = w/(np.linalg.norm(w)+1e-9); u = u0-w*(u0@w) if u0 is not None else np.cross(w, V(.31, .22, .92)); u = u/(np.linalg.norm(u)+1e-9); u0 = u; v = np.cross(w, u)
            for k in range(sides):
                o = (u*cos(tau*k/sides)+v*sin(tau*k/sides))*r[i]
                if flat is not None: g = V(*flat[0])/np.linalg.norm(flat[0]); o = o-g*(o@g)*(1-flat[1])
                vs.append(p+o)
        f = [(i*sides+k, i*sides+(k+1) % sides, (i+1)*sides+(k+1) % sides, (i+1)*sides+k) for i in range(m-1) for k in range(sides)]
        if caps: f += [tuple(range(sides))[::-1], tuple(range((m-1)*sides, m*sides))]
        self.add(vs, f, tone)

    def ring(self, c, axis, r, prof, sides=12, tone=1.):
        """a turned band round a limb: prof = [(along the axis, out from r)...]"""
        c, w = V(*c), V(*axis); w = w/np.linalg.norm(w); u = np.cross(w, V(.31, .22, .92)); u = u/np.linalg.norm(u); v = np.cross(w, u); m = len(prof)
        self.add([c+w*a+(u*cos(tau*k/sides)+v*sin(tau*k/sides))*(r+o) for a, o in prof for k in range(sides)], [(i*sides+k, i*sides+(k+1) % sides, (i+1)*sides+(k+1) % sides, (i+1)*sides+k) for i in range(m-1) for k in range(sides)], tone)

    def stud(self, p, n, r, h=None, up=None, sides=6, tone=1.):
        """a small flower: a low cone with its foot in the skin"""
        n = V(*n); u = np.cross(n, V(0, 0, 1)); u = u/(np.linalg.norm(u)+1e-9); v = np.cross(n, u); h = h or r*.6; self.add([p+(u*cos(tau*k/sides)+v*sin(tau*k/sides))*r-n*.003 for k in range(sides)]+[p+(u*cos(tau*k/sides)+v*sin(tau*k/sides))*r*.55+n*h for k in range(sides)], [(k, (k+1) % sides, sides+(k+1) % sides, sides+k) for k in range(sides)]+[tuple(range(sides, 2*sides))], tone)

    def leaf(self, a, b, w, n, t=.010, tone=1.):
        """an upright pointed leaf from a to b, w wide, looking to n"""
        a, b, n = V(*a), V(*b), V(*n); s = np.cross(b-a, n); s = s/(np.linalg.norm(s)+1e-9); m = a+(b-a)*.34; self.add([a-s*w*.4, a+s*w*.4, m+s*w*.5, b, m-s*w*.5, a+(b-a)*.4+n*t], [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5), (3, 2, 1, 0, 4)], tone)

    def flame(self, base, out, w, h, thick, tone=0.):
        """one curled corner of a stiff robe: hangs from the edge of the cloth, its tip turns up. out = direction, w = reach, h = height of its root"""
        base, out = V(*base), V(*out); out = out/np.linalg.norm(out); d = np.cross(out, V(0, 0, 1)); T = [(-.03, h*.80), (.10*w, h*.46), (.27*w, h*.21), (.54*w, h*.06), (.80*w, h*.05), (1.08*w, h*.20)]; B = [(-.03, -h*.24), (.10*w, -h*.25), (.34*w, -h*.24), (.62*w, -h*.18), (.86*w, -h*.06)]
        P = lambda a, b, s: base+out*a+V(0, 0, b)+d*s*thick*(1-.80*max(0, a)/w); v = [P(*q, s) for s in (-1, 1) for q in T+B]; k = len(T)+len(B); m = len(T); f = []
        for i in range(m-2): f += [(i, m+i, m+i+1, i+1), (k+i+1, k+m+i+1, k+m+i, k+i)]
        i = m-2; f += [(i, m+i, i+1), (k+i+1, k+m+i, k+i)]; f += [(j, j+1, k+j+1, k+j) for j in range(m-1)]+[(k+m+j, k+m+j+1, m+j+1, m+j) for j in range(m-2)]+[(k+m+m-2, k+m-1, m-1, m+m-2)]; self.add(v, f, tone)


# ---------------------------------------------------------------- heads
def head(M, c, yaw, pitch, s, moustache=False, faces=2050):
    """a calm young face, half closed eyes; c = middle of the skull. The neck goes down into the collar"""
    R = turn(yaw, pitch); P = lambda f, l, u: c+s*(R@V(f, l, u)); F = Field(c-V(.24, .24, .33)*s, c+V(.24, .24, .24)*s, .0042); E = lambda p, r, k, cut=False: F.egg(P(*p), V(*r)*s, k*s, yaw, pitch, cut)
    E((-.012, 0, .045), (.136, .108, .122), .01); E((.030, 0, -.040), (.088, .087, .118), .04); E((.072, 0, -.143), (.036, .037, .027), .035)
    for l in (-1, 1):
        E((.016, l*.054, -.088), (.042, .024, .040), .035); E((.070, l*.055, -.032), (.032, .029, .024), .028)
        F.chain([P(.116, l*.012, .022), P(.112, l*.044, .033), P(.086, l*.077, .020)], [.0085*s, .0085*s, .006*s], .013*s); E((.125, l*.041, -.002), (.016, .029, .0145), .014, True); E((.0950, l*.041, -.004), (.0225, .0270, .0145), .003)
        F.chain([P(.114, l*.016, -.005), P(.1195, l*.041, .0075), P(.100, l*.071, -.004)], .0042*s, .003*s); E((-.012, l*.101, -.012), (.027, .010, .044), .006); E((-.004, l*.105, -.072), (.012, .009, .030), .006)
        E((.122, l*.0160, -.0500), (.0145, .0110, .0095), .008)
    F.chain([P(.110, 0, .020), P(.125, 0, -.018), P(.1375, 0, -.0455)], [.0095*s, .0115*s, .0145*s], .013*s)
    F.chain([P(.101, -.037, -.0940), P(.1195, -.012, -.0870), P(.1180, 0, -.0885), P(.1195, .012, -.0870), P(.101, .037, -.0940)], .0064*s, .005*s); F.chain([P(.101, -.029, -.1010), P(.1180, 0, -.1045), P(.101, .029, -.1010)], .0080*s, .005*s)
    if moustache:
        for l in (-1, 1): F.chain([P(.1255, l*.004, -.0725), P(.119, l*.024, -.0745), P(.098, l*.046, -.0845)], [.0052*s, .0050*s, .002*s], .003*s)
    F.limb(P(-.012, 0, -.09), P(-.020, 0, -.17), .064*s, .066*s, .03*s); F.limb(P(-.020, 0, -.17), V(*(c+V(-.035*cos(yaw)*s, -.02*sin(yaw)*s, -.30*s))), .066*s, .080*s, .02*s)
    v, t = F.mesh(faces); M.add(v, t); return P, (lambda f, l, u: R@V(f, l, u))


def crown(M, P, D, s, kind):
    """a jewelled band, a diadem that dips to the brow, two wreaths of upright leaves, and a spire: bell, cone or vase"""
    up = D(0, 0, 1); rx, ry = .150, .122; cx = -.012; Q = lambda a, z, g=0.: P(cx+(rx+g)*cos(a), (ry+g)*sin(a), z); N = lambda a: D(cos(a)*ry, sin(a)*rx, 0)/np.hypot(ry, rx)*1.4; n = 22
    prof = [(.048, -.012), (.053, .008), (.064, .011), (.070, .003), (.086, .005), (.092, .015), (.105, .017), (.111, .006), (.124, .004), (.130, -.020)]; k = len(prof)
    M.add([Q(tau*i/n, z, g) for z, g in prof for i in range(n)], [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(k-1) for i in range(n)], .35)
    for i in range(16): a = tau*(i+.5)/16; M.stud(Q(a, .078, .005), N(a), .012*s, .010*s, sides=5)
    M.ribbon([(P(*p), D(*q)) for p, q in (((.020, -.125, .036), (.2, -1, .1)), ((.085, -.088, .044), (.7, -.7, .1)), ((.121, -.045, .056), (1, -.3, .1)), ((.134, 0, .044), (1, 0, .2)), ((.121, .045, .056), (1, .3, .1)), ((.085, .088, .044), (.7, .7, .1)), ((.020, .125, .036), (.2, 1, .1)))], .011*s, .012*s, 1.)
    M.stud(P(.146, 0, .098), D(1, 0, .1), .022*s, .012*s)
    for i in range(14): a = tau*i/14; h = .052+.040*max(0, cos(a))**6+.012*(i % 2); M.leaf(Q(a, .120, .006), Q(a, .120+h, .004), .050*s, N(a), .012*s)
    for i in range(10): a = tau*(i+.5)/10; M.leaf(P(cx+.098*cos(a), .086*sin(a), .128), P(cx+.090*cos(a), .080*sin(a), .195), .046*s, N(a), .011*s, .8)
    S = dict(bell=[(.110, .118), (.140, .104), (.150, .086), (.178, .083), (.212, .076), (.240, .062), (.262, .044), (.272, .030), (.280, .038), (.292, .038), (.300, .024), (.312, .027), (.326, .018), (.350, .012), (.385, .002)],
             cone=[(.110, .118), (.136, .108), (.142, .092), (.160, .094), (.168, .078), (.186, .080), (.194, .064), (.211, .066), (.219, .050), (.235, .052), (.243, .037), (.258, .039), (.266, .025), (.290, .019), (.330, .002)],
             vase=[(.110, .116), (.136, .100), (.146, .082), (.160, .066), (.185, .054), (.205, .052), (.228, .062), (.248, .071), (.262, .068), (.272, .046), (.290, .032), (.302, .038), (.314, .036), (.322, .022), (.345, .015), (.390, .002)])[kind]; m = 14
    M.add([P(cx-.05*z+r*cos(tau*i/m), r*.95*sin(tau*i/m), z) for z, r in S for i in range(m)], [(j*m+i, j*m+(i+1) % m, (j+1)*m+(i+1) % m, (j+1)*m+i) for j in range(len(S)-1) for i in range(m)], .45)
    for l in (-1, 1): M.tube([P(-.040, l*.118, .030), P(-.050, l*.128, -.030), P(-.072, l*.124, -.080), P(-.112, l*.132, -.098), P(-.135, l*.146, -.082)], [.013*s, .010*s, .013*s, .009*s, .002*s], 5, .7, (D(0, 1, 0), .6))      # the ornament behind the ear
    for l in (-1, 1): M.tube([P(-.004, l*.106, -.095), P(-.004, l*.107, -.112), P(-.004, l*.107, -.135), P(-.004, l*.107, -.160)], [.004*s, .013*s, .011*s, .002*s], 5, .8)     # ear drop


# ---------------------------------------------------------------- arms, hands, feet
def arm(F, sh, el, wr, neck, up=.088):
    """shoulder, elbow, wrist: round strong arms; the shoulder runs softly up to the neck"""
    sh, el, wr, neck = V(*sh), V(*el), V(*wr), V(*neck); m = sh+(el-sh)*.45; q = el+(wr-el)*.32
    F.egg(sh, (up*1.10, up*1.10, up*1.12), .06); F.limb(sh, m, up*1.02, up*.98, .05); F.limb(m, el, up*.98, up*.68, .04); F.limb(el, q, up*.68, up*.74, .02); F.limb(q, wr, up*.74, up*.50, .02); F.limb(sh+(neck-sh)*.12+V(0, 0, .010), neck, up*.66, .050, .06)


def bands(M, sh, el, wr, up=.088):
    """one broad armlet with a leaf, three bracelets"""
    sh, el, wr = V(*sh), V(*el), V(*wr); d, e = (el-sh)/np.linalg.norm(el-sh), (wr-el)/np.linalg.norm(wr-el); c = sh+(el-sh)*.46
    M.ring(c, d, up*.96, [(-.045, 0), (-.040, .014), (-.026, .015), (-.020, .008), (.020, .008), (.026, .015), (.040, .014), (.045, 0)]); f = np.cross(d, V(0, 0, 1)); f = f/np.linalg.norm(f); f = f if f[0] > 0 else -f; M.leaf(c+f*up*.98-d*.02, c+f*up*1.05-d*.115, .075, f, .012)
    for t, r in ((.62, .70), (.76, .625), (.90, .545)): M.ring(el+(wr-el)*t, e, up*r, [(-.018, 0), (-.013, .013), (.013, .013), (.018, 0)], 11)


def hand(M, wr, d, palm, spread=1., curl=0., s=1., faces=420, back=.09):
    """d = direction of the fingers, palm = where the palm looks; starts a little way up the arm, under the last bracelet"""
    wr, d, n = V(*wr), V(*d), V(*palm); d = d/np.linalg.norm(d); n = n-d*(n@d); n = n/np.linalg.norm(n); u = np.cross(n, d); c = wr+d*.075*s; F = Field(np.minimum(wr, wr+d*.26*s)-.10, np.maximum(wr, wr+d*.26*s)+.10, .0048)
    F.limb(wr-d*.012, c+d*.025*s, .043*s, .046*s, .02, (n, .58)); F.limb(c, c+d*.035*s, .048*s, .046*s, .015, (n, .5))
    for o, L in ((-.034, .078), (-.012, .092), (.011, .088), (.033, .070)):
        a = c+d*.050*s+u*o*s; b = a+(d*cos(curl*.6)+n*sin(curl*.6)+u*o*2.2*spread)*L*.55*s; e = b+(d*cos(curl*1.5)+n*sin(curl*1.5)+u*o*1.0*spread)*L*.55*s; F.chain([a, b, e], [.0150*s, .0135*s, .0100*s], .005)
    a = c-u*.040*s-d*.02*s; F.chain([a, a-u*.030*s+d*.036*s+n*.012*s, a-u*.034*s+d*.078*s+n*.020*s], [.019*s, .0160*s, .0115*s], .008); M.add(*F.mesh(faces))


def foot(F, an, d, L=.29):
    """bare foot on the plate: heel, arch, toes"""
    an, d = V(*an), V(*d); d = d/np.linalg.norm(d); u = V(-d[1], d[0], 0); h = V(an[0], an[1], 0); g = .030
    F.egg(h-d*.035+V(0, 0, .050+g), (.060, .050, .052), .03, math.atan2(d[1], d[0])); F.chain([V(*an), h+d*.045+V(0, 0, .095+g), h+d*.125+V(0, 0, .058+g), h+d*(L-.075)+V(0, 0, .036+g)], [.050, .054, .050, .036], .025)
    F.limb(h+d*(L-.10)+u*.022+V(0, 0, .030+g), h+d*(L-.10)-u*.024+V(0, 0, .028+g), .036, .033, .02)
    for i, o in enumerate((.036, .014, -.006, -.024, -.040)): q = h+d*(L-.055-.010*i)+u*o+V(0, 0, .022+g); F.limb(q, q+d*.040+u*o*.12, .019-.0022*i, .014-.0015*i, .006)


def legs(F, M, L, r=.060):
    for (ax, ay), d, top in L:
        F.limb((ax, ay, .12), (ax-.012, ay, top+.10), r*.90, r*1.12, .02); foot(F, (ax, ay, .13), (*d, 0))
        for z, w in ((.175, .016), (.225, .016)): z < top-.03 and M.append(((ax-.003, ay, z), r*.95, w))


def body(L, x, yaw, n=2.):
    """stations of a body as they are seen from the front: (z, left edge, right edge, half depth) -> stations of a loft turned by yaw"""
    out = []
    for z, l, r, a, *dx in L: h = (r-l)/2; b = math.sqrt(max(h*h-(a*sin(yaw))**2, (h*.5)**2))/cos(yaw); out.append((z, x+(dx[0] if dx else 0), (l+r)/2, a, b))
    return out


def chest(F, S, yaw, z, w):
    """soft muscles under the skin: breast, shoulder blades, collar bones"""
    S = np.array(sorted(S), 'f4'); cx, cy, a = (float(np.interp(z, S[:, 0], S[:, i])) for i in (1, 2, 3)); f, l = V(cos(yaw), sin(yaw), 0), V(-sin(yaw), cos(yaw), 0); c = V(cx, cy, z)
    for s in (-1, 1): F.egg(c+f*(a-.042)+l*s*w*.42, (.050, w*.40, .072), .055, yaw); F.egg(c-f*(a-.040)+l*s*w*.40+V(0, 0, .08), (.045, w*.36, .10), .06, yaw)
    F.egg(c+f*(a+.004)-V(0, 0, .37), (.016, .012, .016), .008, yaw, cut=True)


def jewels(M, c, yaw, z, w, side):
    """collar with a pendant and the crossed strings on the chest; z = height of the pit of the neck, w = half the width of the chest"""
    H = lambda u, h, o=.002: M.front(c, yaw, u, h, o); f = V(cos(yaw), sin(yaw), 0)
    for r, dz, k, ww in ((.135, .015, 2, .014), (.165, -.040, 2, .012)): M.ribbon([H(r*sin(t), z+dz+.055-r*.75*cos(t)) for t in np.linspace(-1.45, 1.45, 23)], ww, .013, 1., k)
    p, n = H(0, z-.135);
    if p is not None: M.stud(p, n, .040, .016, sides=8); M.stud(p+n*.012, n, .018, .014); M.leaf(p-V(0, 0, .03), p-V(0, 0, .11), .045, n, .012); [M.stud(q, m, .017, .010, sides=5) for q, m in (H(.050*cos(a), z-.135+.045*sin(a)) for a in (radians(k) for k in (20, 160, 200, 340)))]
    if side:                                                                     # two strings from one shoulder, one round the ribs
        M.ribbon([H(side*w*(-.80+1.62*t), z-.02-.42*t-.02*sin(pi*t)) for t in np.linspace(0, 1, 24)], .0125, .012, 1., 2); M.ribbon([H(side*w*(.02+.80*t), z-.17-.20*t-.035*sin(pi*t)) for t in np.linspace(0, 1, 14)], .0110, .010, 1., 2); M.ribbon([H(side*w*(-.86+1.72*t), z-.47-.035*sin(pi*t)) for t in np.linspace(0, 1, 20)], .0110, .010, .9, 2)
    else:
        for i in range(13):
            t = -1.25+2.5*i/12; q, m = H(.165*sin(t)*1.08, z-.055-.165*.80*cos(t));
            if q is not None: M.leaf(q+V(0, 0, .02), q+V(.0, .035*sin(t), -.040*cos(t)), .026, m, .008)
        M.ribbon([H(w*(.80-1.55*t), z-.10-.30*t) for t in np.linspace(0, 1, 20)], .0110, .011, 1., 2); M.ribbon([H(w*(-.88+1.76*t), z-.395-.02*sin(pi*t)) for t in np.linspace(0, 1, 18)], .0110, .010, .9, 2); p, n = H(0, z-.40); p is not None and (M.stud(p, n, .036, .015, sides=8), M.stud(p+n*.01, n, .016, .012))
    for s in (-1, 1):
        q, m = H(s*w*.47, z-.215, 0); q is not None and M.stud(q, m, .011, .006, sides=5, tone=0)


def belt(M, c, yaw, z, tilt=0., n=30, buckle=0.):
    """three bands round the hips and a flower in front"""
    for dz, w, h, b in ((.030, .010, .011, 0), (0, .020, .014, 0), (-.034, .011, .012, 2)): M.ribbon([M.round(c, tau*i/n, z+dz+tilt*sin(tau*i/n-yaw), .002) for i in range(n)], w, h, .9, b, True)
    p, q = M.front(c, yaw, buckle, z-.005);
    if p is not None: M.stud(p, q, .058, .024, sides=9); M.stud(p+q*.02, q, .030, .020, sides=7); [M.stud(p+V(-sin(yaw)*cos(a), cos(yaw)*cos(a), sin(a))*.062, q, .020, .016, sides=5) for a in (tau*k/8 for k in range(8))]


def hem(M, c, zs, n=34):
    for z, w, h, b in zs: M.ribbon([M.round(c, tau*i/n, z, .002) for i in range(n)], w, h, .7, b, True)


# ---------------------------------------------------------------- the three
def ngam_mueang(F):
    """south: hand on the hip, the other held out, palm up; face to the north"""
    y = radians(33); x = .06; M = Metal(); A = []; m = body([(1.36, -1.11, -.595, .165), (1.46, -1.085, -.605, .152), (1.60, -1.04, -.620, .138), (1.70, -1.055, -.615, .146), (1.80, -1.095, -.600, .164), (1.90, -1.125, -.590, .172), (2.00, -1.13, -.600, .150), (2.08, -1.04, -.665, .112), (2.15, -.945, -.735, .080)], x, y)
    F.loft(m, .03, y); chest(F, m, y, 1.90, .28); r1, r2 = ((x-.080, -1.185, 2.010), (x-.250, -1.462, 1.765), (x-.115, -1.165, 1.590)), ((x+.085, -.570, 1.960), (x+.165, -.512, 1.665), (x+.325, -.318, 1.372)); nk = (x-.025, -.850, 2.150)
    y2 = radians(16); fold = lambda a, z: .024*(np.abs(np.sin(4.5*a+1.1*np.sin(2.6*z)-.8*z))**.8-.62)*np.clip((1.36-z)/.5, 0, 1)*np.clip((z-.38)/.2, .25, 1)
    F.loft(body([(.345, -1.110, -.520, .150), (.42, -1.095, -.505, .150), (.55, -1.082, -.488, .150), (.70, -1.066, -.470, .158), (.85, -1.058, -.464, .168), (1.00, -1.058, -.500, .172), (1.15, -1.066, -.545, .174), (1.30, -1.088, -.585, .172), (1.42, -1.115, -.598, .165), (1.50, -1.075, -.612, .145)], x, y2), .025, y2, fold, 2.5)
    F.egg((x+.115, -.600, .84), (.105, .125, .26), .07, y2); F.egg((x+.045, -.955, .92), (.120, .115, .30), .07, y2)        # the knee that comes forward, the thigh that carries
    F.egg((x+.10, -.800, .30), (.34, .050, .20), .05, y2, cut=True)
    legs(F, A, [((x-.045, -.955), (.60, .80), .36), ((x+.075, -.640), (.42, .91), .36)])
    M.skin(F); arm(F, *r1, nk); arm(F, *r2, (x+.0, -.815, 2.150))
    def dress(M):
        c = (x, -.85); P, D = head(M, V(x+.028, -.818, 2.430), radians(56), radians(1), 1.23, True); crown(M, P, D, 1.20, 'bell'); q = (x, -.79)
        jewels(M, c, y, 2.075, .265, 1); belt(M, c, y, 1.470, .012, buckle=.045); hem(M, q, ((.365, .013, .012, 0), (.400, .008, .008, 0), (.500, .010, .010, 0), (.525, .006, .007, 2))); bands(M, *r1); bands(M, *r2)
        H = lambda u, z, o=.004: M.front(q, y2, u, z, o)
        M.ribbon([H(.045-.02*sin(pi*t), 1.40-.95*t, .012) for t in np.linspace(0, 1, 16)], [.045+.018*sin(3*pi*t)+.030*t for t in np.linspace(0, 1, 16)], .030, .25)                 # the pleated end that falls in front
        for o in (-.022, .022): M.ribbon([H(.045-.02*sin(pi*t)+o*(1+t), 1.38-.90*t, .038) for t in np.linspace(0, 1, 14)], .009, .012, .7)
        M.ribbon([H(-.110+.27*t, .515-.105*sin(pi*t), .010) for t in np.linspace(0, 1, 15)], .024, .022, .6); M.ribbon([H(-.075+.20*t, .500-.055*sin(pi*t), .022) for t in np.linspace(0, 1, 11)], .013, .015, .8)
        for d, w in ((0, .020), (.045, .016)): M.ribbon([H(-.175-d*1.1-.055*t*t, 1.42-(.60+d)*t, .010) for t in np.linspace(0, 1, 14)], [w*(1-.75*t**3) for t in np.linspace(0, 1, 14)], .020, .4)        # loose scarf at his right
        M.ribbon([H(.125+.035*sin(2.5*t), 1.38-.62*t, .006) for t in np.linspace(0, 1, 12)], .012, .012, .4)
        hand(M, (x-.108, -1.150, 1.580), (.20, .84, -.42), (.9, -.15, .2), .5, .5, 1.05); hand(M, (x+.337, -.300, 1.355), (.26, .93, -.22), (-.10, .15, 1), 1., .32, 1.10, 640)
        for c, r, w in A: M.ring(c, (0, 0, 1), r, [(-w, 0), (-w*.7, .012), (w*.7, .012), (w, 0)], 12)
    return M, dress


def mangrai(F):
    """middle: he stands straight and looks over the city, an arm behind each friend"""
    y = radians(5); x = -.17; M = Metal(); A = []; m = body([(1.30, -.220, .225, .152), (1.42, -.205, .220, .140), (1.54, -.200, .225, .134), (1.65, -.206, .236, .144), (1.76, -.218, .252, .160), (1.85, -.230, .268, .160), (1.93, -.215, .255, .130), (1.99, -.130, .165, .096), (2.05, -.075, .110, .074)], x, y)
    F.loft(m, .03, y); chest(F, m, y, 1.815, .25); r1, r2 = ((x-.040, -.290, 1.895), (x-.120, -.478, 1.655), (x-.170, -.705, 1.560)), ((x-.040, .330, 1.895), (x-.100, .428, 1.655), (x-.120, .645, 1.470))
    F.loft(body([(.205, -.335, .305, .205), (.26, -.318, .288, .192), (.36, -.292, .262, .178), (.50, -.274, .242, .168), (.70, -.262, .230, .164), (.95, -.248, .226, .164), (1.15, -.238, .226, .166), (1.30, -.222, .226, .160), (1.38, -.208, .218, .140)], x, y), .02, y, lambda a, z: .0075*np.cos(18*a)*np.clip((np.abs(a)-.42)*4, 0, 1)*np.clip((pi-.3-np.abs(a))*4, 0, 1), 2.7)
    legs(F, A, [((x+.015, -.190), (.96, -.22), .22), ((x+.015, .120), (.96, .22), .22)])
    M.skin(F); arm(F, *r1, (x-.015, -.045, 2.045), .080); arm(F, *r2, (x-.015, .080, 2.045), .080)
    def dress(M):
        c = (x, .010); P, D = head(M, V(x+.020, .034, 2.300), radians(13), 0., 1.14); crown(M, P, D, 1.12, 'cone'); H = lambda u, z, o=.004: M.front(c, y, u, z, o)
        jewels(M, c, y, 1.990, .235, 0); belt(M, c, y, 1.375, buckle=0); bands(M, *r1, .080); bands(M, *r2, .080); hem(M, c, ((.232, .014, .012, 0), (.272, .008, .008, 0), (.315, .011, .010, 0), (.345, .006, .008, 2)))
        for l in (-1, 1):                                                        # the stiff curled edges of his robe, on both sides, like flames
            for z, w, h, e in ((1.300, .095, .110, .200), (1.225, .105, .115, .205), (1.150, .110, .120, .212), (1.075, .120, .125, .220), (.655, .105, .200, .232), (.515, .115, .200, .240), (.385, .120, .195, .252), (.235, .095, .200, .285)):
                for dx, k in ((.045, 1.), (-.050, .82)): M.flame((x+dx, l*(e-.030)-.006, z+(0 if dx > 0 else .02)), (-.16 if dx < 0 else .16, l, 0), w*k+.030, h, .013, .2 if dx > 0 else 0)
        for i in range(11): a = -1.25+2.5*i/10; p, n = M.round(c, a+y, 1.315, .004); q, _ = M.round(c, a+y, 1.205, .010); p is not None and q is not None and M.leaf(p, q, .052, n, .013)      # apron of leaves under the belt
        T = np.linspace(0, 1, 9); M.ribbon([H(-.002, 1.30-.42*t, .012) for t in T], [.058, .066, .062, .052, .060, .052, .040, .026, .008], .024, .8); M.ribbon([H(-.002, 1.27-.34*t, .034) for t in T], [.026, .032, .028, .022, .026, .022, .016, .010, .003], .014, 1.)
        T = np.linspace(0, 1, 11); M.ribbon([H(-.004, .93-.555*t, .008) for t in T], [.040+.052*t**2.2 for t in T], .026, .35); M.ribbon([H(-.105+.20*t, .400-.050*sin(pi*t), .022) for t in T], .017, .018, .8)
        M.ribbon([H(-.080+.155*t, 1.110-.085*sin(pi*t), .018) for t in T], .015, .016, .9)
        for l in (-1, 1):
            for u, z1 in ((.115, .36), (.150, .40), (.182, .46)): M.ribbon([H(l*(u-.02*(1-t)+.012*t*t), 1.30-(1.30-z1)*t, .003) for t in np.linspace(0, 1, 12)], .0085, .011, .4)
        hand(M, (x-.170, -.720, 1.555), (.1, -1, -.15), (1, 0, 0), .8, .2, 1., 200); hand(M, (x-.120, .662, 1.462), (.1, 1, -.2), (1, 0, 0), .8, .2, 1., 300)
        for c, r, w in A: M.ring(c, (0, 0, 1), r, [(-w, 0), (-w*.7, .012), (w*.7, .012), (w, 0)], 12)
    return M, dress


def ruang(F):
    """north: one hand over the hand of his friend, the other on the hip; he looks down at the pact"""
    y = radians(-35); x = .06; M = Metal(); A = []; m = body([(1.33, .660, 1.145, .165), (1.44, .666, 1.118, .152), (1.56, .672, 1.092, .138), (1.66, .676, 1.102, .146), (1.76, .682, 1.135, .164), (1.86, .690, 1.172, .172), (1.96, .690, 1.180, .150), (2.04, .765, 1.095, .112), (2.11, .830, 1.030, .080)], x, y)
    F.loft(m, .03, y); chest(F, m, y, 1.855, .265); r1, r2 = ((x+.085, .705, 1.935), (x+.190, .552, 1.715), (x+.330, .335, 1.592)), ((x-.080, 1.255, 1.985), (x-.115, 1.478, 1.722), (x+.105, 1.212, 1.552))
    y2 = radians(-14); fold = lambda a, z: .024*(np.abs(np.sin(4.5*a-1.3*np.sin(2.4*z)+1.4*z))**.8-.62)*np.clip((1.36-z)/.5, 0, 1)*np.clip((z-.38)/.2, .25, 1)
    F.loft(body([(.310, .425, 1.150, .175), (.38, .450, 1.158, .172), (.50, .492, 1.146, .166), (.65, .512, 1.112, .166), (.82, .530, 1.092, .170), (1.00, .572, 1.104, .174), (1.15, .616, 1.122, .176), (1.28, .650, 1.142, .172), (1.40, .664, 1.128, .160), (1.48, .672, 1.106, .142)], x, y2), .025, y2, fold, 2.7)
    F.limb((x+.060, .760, 1.12), (x+.085, .530, .42), .130, .100, .07); F.limb((x-.0, 1.00, 1.12), (x-.03, 1.035, .45), .125, .100, .06)        # the leg that steps forward, the leg that carries
    legs(F, A, [((x+.085, .492), (.36, -.93), .33), ((x-.040, 1.035), (.78, -.62), .33)])
    M.skin(F); arm(F, *r1, (x+.0, .905, 2.105)); arm(F, *r2, (x-.025, .950, 2.105))
    def dress(M):
        c = (x, .900); P, D = head(M, V(x+.034, .868, 2.372), radians(-46), radians(-7), 1.22); crown(M, P, D, 1.19, 'vase'); q = (x, .82); H = lambda u, z, o=.004: M.front(q, y2, u, z, o)
        jewels(M, c, y, 2.030, .265, -1); belt(M, c, y, 1.455, -.012, buckle=-.035); bands(M, *r1); bands(M, *r2); hem(M, q, ((.335, .013, .012, 0), (.372, .008, .008, 0), (.460, .010, .010, 0), (.488, .006, .007, 2)))
        for z, d in ((1.375, .016), (1.315, .020)): M.ribbon([M.round(c, y+a, z-.02*cos(a), .004) for a in np.linspace(-.5, 2.6, 18)], d, .013, .8, 2)
        M.ribbon([H(-.040+.030*sin(2.8*t), 1.38-.98*t, .012) for t in np.linspace(0, 1, 16)], [.042+.020*sin(3*pi*t)+.022*t for t in np.linspace(0, 1, 16)], .028, .25)
        for o, ph, a in ((-.075, 0, .026), (.050, 1.7, .030)): M.ribbon([H(-.040+o*(1+.6*t)+a*sin(11*t+ph), 1.20-.80*t, .010) for t in np.linspace(0, 1, 26)], .0125, .018, .6)      # the two rippling edges where the cloth crosses
        for s, u0, u1, z1 in ((1, .06, .215, .92), (-1, -.09, -.245, .88)): M.ribbon([H(u0+(u1-u0)*t**1.6, 1.36-(1.36-z1)*(t-.10*sin(pi*t)), .010) for t in np.linspace(0, 1, 14)], [.020*(1-.8*t**3) for t in np.linspace(0, 1, 14)], .020, .45)
        for k in range(3): M.ribbon([H(-.20+.10*k+.05*sin(3*t+k), .98-.50*t, .003) for t in np.linspace(0, 1, 9)], .010, .012, .2)
        M.flame((x+.02, 1.125, .355), (0, 1, 0), .085, .13, .020, .3)
        hand(M, (x+.342, .318, 1.580), (.10, -.86, -.44), (.15, -.35, -.95), 1., .50, 1.10, 640); hand(M, (x+.118, 1.192, 1.545), (.34, -.93, .06), (-.7, -.2, -.6), 1.2, .15, 1.08, 560)
        for c, r, w in A: M.ring(c, (0, 0, 1), r, [(-w, 0), (-w*.7, .012), (w*.7, .012), (w, 0)], 12)
    return M, dress


# ---------------------------------------------------------------- one mesh
BASE, HIGH, EDGE, LOW = '#5b5249', '#878173', '#85745c', '#6a5742'                # bronze in the open air: dark, pale where rain and light fall, brown at the hems, bright at the edges


def build(material, bodies=10200, cache=True):
    """-> the object; the underside of the ground plate is z = 0. Kept in scratch/ until this file changes."""
    key = hashlib.md5(Path(__file__).read_bytes()+str(bodies).encode()).hexdigest()[:12]; f = HERE/'scratch'/f'kings-{key}.npz'
    if cache and f.exists(): D = np.load(f); v, F3, tone = D['v'], D['f'], D['tone']
    else:
        import time; t = time.time(); VV, FF, TT, n = [], [], [], 0
        for who, lo, hi, share in ((ngam_mueang, (-.55, -1.64, -.02), (.62, -.10, 2.32), .36), (mangrai, (-.62, -.98, -.02), (.40, .98, 2.20), .28), (ruang, (-.55, .12, -.02), (.62, 1.66, 2.28), .36)):
            B = Field(lo, hi, .0075); M, dress = who(B); M.add(*B.mesh(int(bodies*share))); dress(M); VV += M.v; FF += [tuple(i+n for i in q) for q in M.f]; TT += M.tone; n += M.n; print('KINGS', who.__name__, len(M.f), 'faces', round(time.time()-t, 1), 's', flush=True)
        G = Field((-.6, -1.5, -.1), (.6, 1.5, .1), .012)
        for c, r in (((.06, -.80, -.010), (.33, .47, .062)), ((.07, .74, -.010), (.33, .49, .060)), ((-.10, .0, -.012), (.32, .52, .052))): G.egg(c, r, .03)
        a, b = G.mesh(700); VV.append(a); FF += [tuple(int(i)+n for i in q) for q in b]; TT += [0.]*len(a); v = np.concatenate(VV); F3 = np.array([(q[0], q[i], q[i+1]) for q in FF for i in range(1, len(q)-1)], 'i4'); tone = np.array(TT, 'f4'); f.parent.mkdir(exist_ok=True); np.savez_compressed(f, v=v, f=F3, tone=tone)
    o = kit.obj('The three founders', v.tolist(), F3.tolist(), material, smooth=True); me = o.data; me.validate(); nv = len(me.vertices); no = np.empty(nv*3, 'f4'); me.vertices.foreach_get('normal', no); up = np.clip(no.reshape(-1, 3)[:, 2], -1, 1); L = [np.array(kit.lin(c)) for c in (BASE, HIGH, EDGE, LOW)]
    w = np.sin(v[:, 0]*31+v[:, 1]*23)*np.sin(v[:, 1]*37-v[:, 2]*5)*.5+.5; c = L[0]+(L[1]-L[0])*(np.clip(up*1.2, 0, 1)*.75+.20*w*(up > -.2))[:, None]; q = np.clip((1.15-v[:, 2])/.9, 0, 1)*.55; c = c*(1-q[:, None])+L[3]*q[:, None]; k = (tone*.62)[:, None]; c = c*(1-k)+L[2]*k; c *= (1-.35*np.clip(-up, 0, 1))[:, None]
    me.set_sharp_from_angle(angle=radians(48)); a = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); a.data.foreach_set('color', np.c_[c[lv], np.ones(len(lv))].astype('f4').ravel()); me.color_attributes.active_color = a; me['painted'] = True; me['smooth_colour'] = True
    print('KINGS', len(F3), 'triangles', nv, 'points', flush=True); return o
