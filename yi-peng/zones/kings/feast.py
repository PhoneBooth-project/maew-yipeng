"""Offerings at the foot of the kings, sashes and garlands, the letters, and the paper lanterns of Yi Peng that hang on both sides of the way, never over the monument."""
import json, math
from math import cos, pi, radians, sin, tau
from pathlib import Path
import bpy, numpy as np
import kit
from forms import Batch

HERE = Path(__file__).resolve().parent; YC = -.6
WORDS = json.loads((HERE/'signs.json').read_text())


def mats():
    return dict(satin=kit.mat('M_satin', '#e3ab25', rough=.38, detail='cloth'), flag=kit.mat('CLOTH_flag', '#f4f5f8', rough=.6), wood=kit.mat('M_altar_wood', '#33241d', rough=.45), wax=kit.mat('M_marble', '#dcd8cf', rough=.35, detail='metal'), flame=kit.mat('GLOW_flame', '#ffb548', glow=8.5), gold=kit.mat('GOLD_script', '#c9962c', rough=.4),
                paper=kit.mat('GLOW_khom_kings', '#fff0cf', glow=2.45), trim=kit.mat('CLOTH_khom_trim', '#d6a23a', rough=.7), cord=kit.mat('M_khom_wood', '#4a3524', rough=.75, detail='wood'), stone=kit.mat('M_granite_stone', '#9a918a', rough=.42, detail='cloth'))


def letters(text, h, mat, o, u, v, n, col, center=True):
    """flat letters on a plane: origin o, u to the right, v up, n out of the plane"""
    d = WORDS[text]; cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'FRONT'
    for c in d['contours']: s = cu.splines.new('POLY'); s.points.add(len(c)-1); s.use_cyclic_u = True; s.points.foreach_set('co', [k for x, y in c for k in ((x-d['width']/2*center)*h, y*h, 0, 1)])
    t = bpy.data.objects.new('w', cu); bpy.context.scene.collection.objects.link(t); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); V = [tuple(o[i]+u[i]*p.co.x+v[i]*p.co.y+n[i]*.006 for i in range(3)) for p in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; bpy.data.objects.remove(t)
    N = np.cross(np.subtract(V[F[0][1]], V[F[0][0]]), np.subtract(V[F[0][2]], V[F[0][0]])); F = F if N@np.array(n) > 0 else [f[::-1] for f in F]; return V, F


def inscription(b, M, face, up):
    """gold on marble: the names under the feet, the title, and the lines of the text as fine strokes (what they say is in REFERENCES.md)"""
    u, n = (0, 1, 0), (cos(up), 0, sin(up)); v = (-sin(up), 0, cos(up)); put = lambda t, h, y, z, d: b.mesh(*letters(t, h, None, (face(z)+d, YC+y, z), u, v, n, None), M['gold'], '#c4901f', .04)
    for y, a, c in ((-.93, 'พญางำเมือง', None), (0, 'พญามังราย', '(เม็งราย)'), (.93, 'พญาร่วง', '(พ่อขุนรามคำแหงมหาราช)')): put(a, .085, y, 2.815 if c else 2.79, .036); c and put(c, .046, y, 2.752, .036)
    put('พระบรมราชานุสาวรีย์สามกษัตริย์', .092, 0, 2.475, .051); R = b.rng
    for i in range(19):
        z = 2.385-.048*i; y = -1.16+(.16 if i in (0, 5, 11, 16) else 0); end = .35 if i in (4, 10, 15, 18) else 1.14
        while y < end:
            w = min(R.uniform(.05, .26), 1.16-y); q = z-.0065-.003*R.random(); b.face([(face(z)+.053, YC+y, z), (face(z)+.053, YC+y+w, z), (face(q)+.053, YC+y+w, q), (face(q)+.053, YC+y, q)][::-1], M['gold'], '#a27a34', .10); y += w+R.uniform(.012, .035)


def sash(b, M, tree, c, yaw, z, tone, side=.0, tail=.62):
    """a satin sash tied by those who come to pay respect: round the hips, a knot, two falling ends"""
    from mathutils import Vector as Vec
    def skin(a, h):
        d = Vec((cos(a), sin(a), 0)); p, n, _, _ = tree.ray_cast(Vec((c[0], c[1], h))+d*.5, -d, .5); return (p+d*.012) if p else Vec((c[0], c[1], h))+d*.2
    n = 26; hh = .062; P = []
    for i in range(n+1): a = yaw+side+tau*i/n; k = .012*sin(5*a); P += [tuple(skin(a, z+hh+k)), tuple(skin(a, z+k*2)+Vec((cos(a), sin(a), 0))*.012), tuple(skin(a, z-hh+k))]
    b.mesh(P, [(3*i+k, 3*i+3+k, 3*i+4+k, 3*i+1+k) for i in range(n) for k in (0, 1)], M['satin'], tone, .07, True, True); d = Vec((cos(yaw+side), sin(yaw+side), 0)); s = Vec((-d.y, d.x, 0)); q = skin(yaw+side, z)+d*.035
    for l in (-1, 1):                                                            # loops of the bow
        m = q+s*l*.13+Vec((0, 0, .03)); V = [tuple(q), tuple(m+Vec((0, 0, .075))+d*.02), tuple(q+s*l*.21+Vec((0, 0, .01))+d*.03), tuple(m-Vec((0, 0, .055))+d*.02)]; b.mesh(V, [(0, 3, 2, 1) if l > 0 else (0, 1, 2, 3)], M['satin'], tone, .10, True)
    b.mesh([tuple(q+s*x*.045+Vec((0, 0, y*.055))+d*e) for x, y, e in ((-1, 0, .01), (0, -1, .03), (1, 0, .01), (0, 1, .03), (0, 0, .06))], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['satin'], tone, .08, True)
    for l, L in ((-1, tail), (1, tail*.78)):                                     # the two ends, folded like a fan
        m = 7; V = []
        for i in range(m+1): t = i/m; w = .050+.050*t; o = q+s*(l*(.035+.055*t))+Vec((0, 0, -.03-L*t)); g = skin(yaw+side+l*.12, max(.9, z-.03-L*t)); e = max(.030, (g-Vec((c[0], c[1], g.z))).length-(o-Vec((c[0], c[1], o.z))).length+.030); V += [tuple(o+s*w*x+d*(e+y)) for x, y in ((-1, 0), (-.33, .030), (.33, .0), (1, .030))]
        b.mesh(V, [(4*i+k, 4*i+4+k, 4*i+5+k, 4*i+1+k) for i in range(m) for k in range(3)], M['satin'], tone, .09, True, True)


def blossoms(b, M, spots, n, seed=9):
    """fallen frangipani flowers, five white petals with a yellow heart, thick under the trees and thin farther off"""
    import random
    R = random.Random(seed)
    for i in range(n):
        x, y, r, z = R.choice(spots); a, d = R.random()*tau, r*R.random()**.7; x, y = x+d*cos(a), y+d*sin(a); o = R.random()*tau; e = R.uniform(.05, .075); z += .018
        b.mesh([(x, y, z+.012)]+[(x+e*cos(o+tau*k/10)*(1 if k % 2 else .42), y+e*sin(o+tau*k/10)*(1 if k % 2 else .42), z+(.016 if k % 2 else 0)) for k in range(10)], [(0, 1+(2*k) % 10, 1+(2*k+1) % 10, 1+(2*k+2) % 10) for k in range(5)], M['satin'], R.choice(('#fbf6e6', '#f7eecb', '#fdf9ee', '#f3dc9a')), .04)


def swag(b, M, p, q, drop, w, tone, out, n=8):
    """a length of cloth between two knots"""
    V = []
    for i in range(n+1):
        t = i/n; c = [p[k]+(q[k]-p[k])*t for k in range(3)]; c[2] -= drop*4*t*(1-t); h = w*(.55+.45*sin(pi*t)); V += [(c[0]+out[0]*e, c[1]+out[1]*e, c[2]+y*h) for y, e in ((.5, .0), (.18, .05), (-.15, .02), (-.5, .05))]
    b.mesh(V, [(4*i+k, 4*i+4+k, 4*i+5+k, 4*i+1+k) for i in range(n) for k in range(3)], M['satin'], tone, .08, True, True)


def rosette(b, M, p, out, r, tone, tail=0.):
    s = (-out[1], out[0]); n = 9; V = [(p[0]+out[0]*.09, p[1]+out[1]*.09, p[2])]
    for i in range(2*n): a = pi*i/n; k = r if i % 2 else r*.68; V.append((p[0]+out[0]*.03+s[0]*k*cos(a), p[1]+out[1]*.03+s[1]*k*cos(a), p[2]+k*sin(a)))
    b.mesh(V, [(0, 1+i, 1+(i+1) % (2*n)) for i in range(2*n)], M['satin'], tone, .10, False, True)
    if tail:
        for l in (-1, 1): x = l*r*.45; b.mesh([(p[0]+out[0]*e+s[0]*(x+y), p[1]+out[1]*e+s[1]*(x+y), p[2]-z) for y, z, e in ((-.05, .05, .03), (.05, .05, .05), (.10*l+.08, tail, .06), (.10*l-.03, tail*.9, .03))], [(0, 1, 2, 3)], M['satin'], tone, .10)


def offerings(b, c, M, S):
    """b = things of stone, wood, wax; c = cloth and flowers. On the platform (z = .75) in front of the marble"""
    z = .75; W, X = M['wood'], M['wax']; T = lambda x, y: (x, YC+y)
    c_ = '#352620'; b.box((*T(1.86, 0), z+.66), (.62, 3.9, .09), W, c_, .03); b.box((*T(1.86, 0), z+.58), (.50, 3.8, .08), W, '#2a1d18', .03)
    for y in (-1.75, -.6, .6, 1.75): b.box((*T(1.86, y), z+.28), (.42, .14, .54), W, c_, .04, skip='b')
    b.box((*T(1.98, 0), z+.72), (.34, 1.30, .04), W, '#3f2c22', .03)
    # incense bowl of stone in the middle, two smaller ones beside it
    for y, x, k in ((0, 2.95, 1.), (-1.45, 2.75, .74), (1.45, 2.75, .74)): b.turn([(.20*k, 0), (.22*k, .05*k), (.15*k, .12*k), (.17*k, .20*k), (.30*k, .40*k), (.36*k, .52*k), (.37*k, .58*k), (.32*k, .58*k), (.30*k, .50*k)], M['stone'], '#8f8678', (*T(x, y), z), 14, smooth=False); b.turn([(.31*k, .52*k), (.02, .54*k)], M['stone'], '#b9ab93', (*T(x, y), z), 12, caps=False)
    R = b.rng
    for y, x, n in ((0, 2.95, 13), (-1.45, 2.75, 6), (1.45, 2.75, 6)):
        for i in range(n): a = R.random()*tau; r = R.uniform(.02, .20); h = z+(.54 if n > 9 else .40); p = (x+r*cos(a), YC+y+r*sin(a), h); q = (p[0]+R.uniform(-.03, .03), p[1]+R.uniform(-.03, .03), h+R.uniform(.22, .34)); b.rod(p, q, .006, W, '#7b2f22', 3, caps=False); b.mesh([(q[0]-.007, q[1], q[2]), (q[0]+.007, q[1], q[2]), (q[0], q[1], q[2]+.03)], [(0, 1, 2)], M['flame'], '#ff7a35', .1)
    lights = []
    for y0, y1, n in ((-1.75, -.80, 9), (.80, 1.75, 9)):                         # two rows of candles on the altar
        for i in range(n): y = y0+(y1-y0)*(i+.5)/n; h = R.uniform(.09, .21); p = (1.98, YC+y, z+.705); b.turn([(.018, 0), (.016, h)], X, ('#f1d9a0', '#e8c98a', '#f6e6be')[i % 3], p, 6, smooth=True); lights.append((p[0], p[1], p[2]+h))
    for i in range(16): a = -1.15+2.3*i/15; p = (4.02-.16*cos(a*1.2), YC+3.1*sin(a)/sin(1.15), z); b.turn([(.030, 0), (.055, .022), (.062, .040), (.050, .040), (.032, .022)], M['stone'], '#a4633f', p, 7); lights.append((p[0], p[1], p[2]+.03))        # clay lamps along the edge, as at Yi Peng
    for p in lights: b.turn([(.003, 0), (.012, .020), (.008, .042), (.001, .068)], M['flame'], '#ffc05a', p, 5, caps=False, smooth=True, vary=.12)
    # vases with flowers, garlands of marigold on a rail, trays
    for y, x in ((-2.15, 1.75), (2.15, 1.75), (-.42, 1.80), (.42, 1.80)):
        g = z if abs(y) > 2 else z+.70; k = 1.0 if abs(y) > 2 else .55; b.turn([(.10*k, 0), (.13*k, .06*k), (.10*k, .20*k), (.16*k, .42*k), (.13*k, .50*k), (.17*k, .56*k)], M['stone'], '#d9d3c6', (*T(x, y), g), 10, smooth=True)
        for i in range(15): a = R.random()*tau; r = R.uniform(.03, .22)*k; p = (x+r*cos(a), YC+y+r*sin(a), g+(.62+.30*(1-r/(.22*k))+R.uniform(-.05, .08))*k); e = .055*k; col = R.choice(('#f2b21c', '#f5c63a', '#fbf4e4', '#ec9a1a', '#fbf4e4')); c.mesh([(p[0]+e*cos(t), p[1]+e*sin(t), p[2]) for t in (0, 1.57, 3.14, 4.71)]+[(p[0], p[1], p[2]+e*.8), (p[0], p[1], p[2]-e*.7)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], M['satin'], col, .08, True)
        for i in range(6): a = tau*i/6+.3; c.mesh([(x, YC+y, g+.52*k), (x+.16*k*cos(a-.3), YC+y+.16*k*sin(a-.3), g+.72*k), (x+.30*k*cos(a), YC+y+.30*k*sin(a), g+.78*k), (x+.16*k*cos(a+.3), YC+y+.16*k*sin(a+.3), g+.70*k)], [(0, 1, 2, 3)], M['satin'], '#4c7a35', .10)
    for s in (-1, 1):
        x = 1.62; b.rod((x, YC+s*.98, z), (x, YC+s*.98, z+1.42), .016, W, '#222022', 5); b.rod((x, YC+s*1.72, z), (x, YC+s*1.72, z+1.42), .016, W, '#222022', 5); b.rod((x, YC+s*.90, z+1.40), (x, YC+s*1.80, z+1.40), .016, W, '#222022', 5)
        for i in range(5):
            y = s*(1.02+.165*i); L = .30+.05*(i % 2); 
            for k in range(11):                                                  # a loop of marigolds, blossom beside blossom, and a white tail
                t = -pi/2+pi*k/10; q = (x+.014*(k % 2), YC+y+.052*sin(t), z+1.40-L*max(0, cos(t))**.55); r = .047; c.mesh([(q[0]+r*cos(a), q[1]+r*sin(a), q[2]) for a in (0, 1.571, 3.142, 4.712)]+[(q[0], q[1], q[2]+r*.9), (q[0], q[1], q[2]-r*.9)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], M['satin'], ('#f0a51c', '#f7c53a', '#ee8d14')[(k+i) % 3], .06)
            c.mesh([(x+.02, YC+y-.018, z+1.38-L), (x+.02, YC+y+.018, z+1.38-L), (x+.03, YC+y+.030, z+1.24-L), (x+.03, YC+y-.030, z+1.24-L)], [(0, 1, 2, 3)], M['satin'], '#fbf4e4')
    c.box((*T(3.55, 0), z+.008), (.70, 1.7, .016), M['satin'], '#a02a22', .02, skip='b')              # the red mat where people kneel
    # two dark boards with the words of homage
    for s in (-1, 1):
        x, y = 3.2, s*2.55; b.box((*T(x-.05, y), z+.62), (.05, .82, .62), W, '#5a4030', .02, -s*.18); b.box((*T(x-.02, y), z+.62), (.012, .74, .54), W, '#2f3a36', .02, -s*.18)
        for i in range(8): b.box((*T(x+.0, y+s*.0), z+.82-.056*i), (.006, .56-.10*(i % 3), .010), X, '#c9b98a', .05, -s*.18, skip='bw')
        for e in (-.36, .36): b.rod((x-.02, YC+y+e, z), (x-.10, YC+y+e, z+.98), .014, W, '#c8c4ba', 4)


# ---------------------------------------------------------------- lanterns
def khom(M, kind=0):
    """a paper lantern of the north, 1.15 m with its tails, hangs from the point 0. kind 0: eight sides, cream; 1: slim, warm gold; 2: small and rose"""
    b = Batch(20+kind); P, T = M['paper'], M['trim']; tone, tr = (('#fff1d2', '#d9a53c'), ('#ffd27a', '#c9552f'), ('#ff9d7c', '#e2b04a'))[kind]; n = (8, 6, 8)[kind]
    S = ([(.10, -.66), (.255, -.50), (.255, -.30), (.10, -.14)], [(.085, -.74), (.205, -.44), (.085, -.14)], [(.09, -.56), (.20, -.45), (.215, -.33), (.17, -.22), (.09, -.15)])[kind]; b.turn(S, P, tone, n=n, vary=.03, smooth=False, caps=False)
    for r, z in ((S[0][0], S[0][1]), (S[-1][0], S[-1][1])): b.turn([(r*1.16, z-.022), (r*1.16, z+.022)], T, tr, n=n, vary=.03, smooth=False, caps=False)
    k = max(range(len(S)), key=lambda i: S[i][0]); r, z = S[k]
    for i in range(n): a = tau*i/n; c, s = cos(a), sin(a); q = tau*(i+.5)/n; h = r*cos(pi/n)+.004; m = (cos(q)*h, sin(q)*h); t = (-sin(q), cos(q)); g = .055; b.mesh([(m[0]-t[0]*g, m[1]-t[1]*g, z+.10), (m[0], m[1], z+.03), (m[0]+t[0]*g, m[1]+t[1]*g, z+.10), (m[0], m[1], z+.17)] if kind != 1 else [(m[0]*.80-t[0]*g*.8, m[1]*.80-t[1]*g*.8, z+.10), (m[0], m[1], z+.0), (m[0]*.80+t[0]*g*.8, m[1]*.80+t[1]*g*.8, z+.10)], [(0, 1, 2, 3)] if kind != 1 else [(0, 1, 2)], T, tr, .04)       # a cut paper flower on each side
    for i in range(4 if kind != 2 else 3): a = tau*i/(4 if kind != 2 else 3)+.4; r = S[0][0]*.9; c, s = cos(a), sin(a); z = S[0][1]; L = .42; w = .042; b.mesh([(c*r-s*w, s*r+c*w, z), (c*r+s*w, s*r-c*w, z), (c*r*1.12+s*w*.7, s*r*1.12-c*w*.7, z-L*.55), (c*r*1.05, s*r*1.05, z-L), (c*r*1.12-s*w*.7, s*r*1.12+c*w*.7, z-L*.55)], [(0, 1, 2, 4), (4, 2, 3)], T, tone if i % 2 else tr, .05)
    b.rod((0, 0, S[-1][1]), (0, 0, 0), .007, T, '#6b4a2c', 3, caps=False); return b


def lanterns(M, rows, x0, x1, gap, height=5.6, sag=.95):
    """strings that run towards the kings on both sides of the way; -> batch with poles and cords, points for the colliders"""
    K = [khom(M, k).emit(('Khom of eight sides', 'Khom of gold paper', 'Khom of rose paper')[k]) for k in range(3)]; first = [True]*3; b = Batch(31); posts = []; n = 0; W = M['cord']
    for j, y in enumerate(rows):
        h = height+.35*(abs(y) > 9); L = x1-x0; z = lambda t: h-4*sag*t*(1-t); pts = [(x0+L*i/14, YC+y, z(i/14)) for i in range(15)]; b.path(pts, .012, W, '#3b2b1f', 3)
        m = int(L/gap)
        for i in range(m):
            t = (i+.5)/m; k = 0 if (i+j) % 3 else (1 if (i+j) % 2 else 2); o = K[k]; loc = (x0+L*t, YC+y, z(t)); rot = (i*2.4+j) % tau; q = .92+.16*((i*7+j*3) % 5)/4
            if first[k]: o.location, o.rotation_euler.z, o.scale = loc, rot, (q,)*3; first[k] = False
            else: kit.copy(o, loc, rot, q)
            n += 1
        for x in (x0, x1):
            posts.append((x, YC+y)); b.rod((x, YC+y, 0), (x, YC+y, h+.5), .055, W, '#6b4a2c', 6, tip=.038, caps=False); b.turn([(.02, 0), (.075, .06), (.03, .14), (.045, .18), (.004, .34)], M['trim'], '#d9a53c', (x, YC+y, h+.48), 6); b.box((x, YC+y, .06), (.36, .36, .12), W, '#6e6660', .03, skip='b')
    return b, posts, n


def stall(b, c, M, S, at, rot, kind=0):
    """a small stall of bamboo with a cloth roof, as on fair evenings: 0 flowers and garlands, 1 paper lanterns and lamps of clay"""
    B, K = Batch(50+kind), Batch(60+kind); W = M['cord']; R = B.rng
    for x, y in ((-1.15, -.75), (1.15, -.75), (-1.15, .75), (1.15, .75)): B.rod((x, y, 0), (x, y, 2.25 if y < 0 else 2.55), .032, W, '#a4884f', 5, caps=False)
    for y, z in ((-.75, 2.22), (.75, 2.52)): B.rod((-1.35, y, z), (1.35, y, z), .026, W, '#a4884f', 5)
    B.box((0, -.35, .80), (2.2, .72, .05), W, '#8a6a45', .05); B.box((0, .60, .42), (1.5, .30, .05), W, '#8a6a45', .05)
    for x in (-1.0, 1.0): B.box((x, -.35, .39), (.06, .62, .78), W, '#7a5c3c', .05, skip='tb')
    tone = ('#f4ead2', '#d9483a')[kind]; n = 6                                   # roof of cotton, hanging a little between the poles
    P = [(-1.45+2.9*i/n, y, z-.10*sin(pi*i/n)-(.05 if j in (0, 3) else 0)) for j, (y, z) in enumerate(((-1.10, 2.02), (-.95, 2.20), (0, 2.42), (1.05, 2.66))) for i in range(n+1)]; K.mesh(P, [(j*(n+1)+i, j*(n+1)+i+1, (j+1)*(n+1)+i+1, (j+1)*(n+1)+i) for j in range(3) for i in range(n)], M['satin'], tone, .07, True, True)
    K.mesh([(-1.12+2.24*i/8, -.72-.015*(i % 2), z) for z in (.10, .82) for i in range(9)], [(i, i+1, 10+i, 9+i) for i in range(8)], M['satin'], ('#a83a30', '#f1e4c4')[kind], .10, False, True); K.face([(-1.12, -.72, .832), (1.12, -.72, .832), (1.12, .02, .832), (-1.12, .02, .832)], M['satin'], ('#f1e4c4', '#e9c766')[kind], .03)
    for i in range(5):                                                           # baskets on the table
        x = -.88+.44*i; B.turn([(.12, 0), (.17, .13)], W, '#b58a50', (x, -.36, .835), 7, caps=False); a = ('#f2b21c', '#fbf4e4', '#e8553c', '#f5c63a', '#f3a7b4') if not kind else ('#c4693f',)*5
        for k in range(7): t = tau*k/6; r = .09 if k < 6 else 0; q = (x+r*cos(t), -.36+r*sin(t), .97+(.05 if k == 6 else R.uniform(0, .03))); e = .060; K.mesh([(q[0]+e*cos(j), q[1]+e*sin(j), q[2]) for j in (0, 1.571, 3.142, 4.712)]+[(q[0], q[1], q[2]+e*.8)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['satin'], a[i], .12)
    b.add(B, at, rot); c.add(K, at, rot)


def thai_flag(b, M, p, L=1.55, H=1.03):
    """the national flag on the old hall, a light wind from the south"""
    n = 9; band = ((1, '#a51931'), (1, '#f4f5f8'), (2, '#2d2a4a'), (1, '#f4f5f8'), (1, '#a51931')); z = p[2]
    for h, col in band:
        q = H*h/6; V = []
        for i in range(n+1): t = i/n; y = p[1]+L*t*.93; x = p[0]+.13*sin(t*7+.5)*t**.6; d = -.16*t*t; V += [(x, y, z+d-q), (x, y, z+d)]
        b.mesh(V, [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(n)], M['flag'], col, .02, True, True); z -= q
