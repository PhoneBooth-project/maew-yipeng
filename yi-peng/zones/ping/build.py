"""Khua Lek, Loi Kroh Road. Run with blender -b --factory-startup --python build.py.

Default builds, bakes and exports. Add -- review walk hero cat night for small
previews. After the build use -- verify for the six walking cameras, then
-- cards hero, -- cards cat or -- cards night for an individual final postcard.
"""
from pathlib import Path
import math
import random
import sys

import bpy
import numpy as np
from mathutils import Vector as V
from math import sin, cos, pi, atan2, hypot, tau

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent.parent / 'lib')]
import kit
import props

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode = args[0] if args else 'build'
S = kit.fresh('ping')
W = S['water_level']
rng = random.Random(1047)
U = rng.uniform
C = rng.choice
A = atan2(6.6, 92.1)
H = 1.58
L = 16
half = 3.58


def bridge(x, y=0, z=0):
    return (1 + x*cos(A) - y*sin(A), -.447 + x*sin(A) + y*cos(A), z)


def material(name, col, **kwargs):
    return kit.mat('M_ping_'+name, col, **kwargs)


iron = material('iron', '#34424a', metal=.58, rough=.41)
edge = material('steel', '#657378', metal=.56, rough=.34)
dark = material('iron_black', '#232830', metal=.48, rough=.5)
rust = material('iron_oxide', '#994325', rough=.87)
stone = material('stone', '#a29279')
wet = material('stone_wet', '#544f47', rough=.32)
chalk = material('plaster', '#eacda5')
road = material('paving', 'paving')
concrete = material('stone_deck', '#8d8076', rough=.64)
wood = material('teak', '#8a5336')
timber = material('teak_dark', '#462929')
gold = material('brass', '#be8246', detail='metal', metal=.56, rough=.3)
tile = material('roof', '#894534')
soot = material('roof_old', '#432f30')
moss = material('grass', '#546031')
sand = material('soil', '#886944')
glass = material('glass', '#354659', rough=.19, metal=.48, detail='none')
window = kit.mat('GLOW_ping_window', '#ffbb76', glow=1.8)
lamp = kit.mat('GLOW_ping_lamp', '#ffb555', glow=21)
flame = kit.mat('GLOW_ping_flame', '#ffb42a', glow=50)
leaf = kit.mat('LEAF_ping_fold', '#41722b')
lime = kit.mat('LEAF_ping_banana', '#8baf3d')
pink = material('lotus', '#f04876')
saffron = material('marigold', '#ffae13')


class Mesh:
    """Assemble pieces with a common origin without Blender operators."""
    def __init__(self):
        self.v, self.f, self.m, self.idx = [], [], [], []

    def add(self, verts, faces, mat):
        if mat not in self.m:
            self.m.append(mat)
        start = len(self.v)
        self.v.extend(verts)
        for poly in faces:
            self.f.append(tuple(start+i for i in poly))
            self.idx.append(self.m.index(mat))

    def face(self, mat, *v):
        self.add(v, [range(len(v))], mat)

    def loft(self, mat, rings, ends=True):
        n = len(rings[0])
        f = [(k+i, k+(i+1)%n, k+n+(i+1)%n, k+n+i)
             for k in range(0, n*(len(rings)-1), n) for i in range(n)]
        if ends:
            f.extend([range(n-1,-1,-1), range(n*(len(rings)-1),n*len(rings))])
        self.add([p for r in rings for p in r], f, mat)

    def box(self, mat, p, size, angle=0):
        x,y,z = p
        a,b,c = (i*.5 for i in size)
        self.loft(mat, [[(x+i*cos(angle)-j*sin(angle), y+j*cos(angle)+i*sin(angle), z+k)
                         for i,j in ((-a,-b),(a,-b),(a,b),(-a,b))] for k in (-c,c)])

    def beam(self, mat, p, q, w, d=None, n=0, tip=1.):
        p,q = V(p), V(q)
        axis = (q-p).normalized()
        u = axis.cross(V((0,0,1)) if abs(axis.z)<.999 else V((0,1,0))).normalized()
        v = axis.cross(u)
        shape = [(cos(tau*i/n),sin(tau*i/n)) for i in range(n)] if n else [(-1,-1),(1,-1),(1,1),(-1,1)]
        ring = [u*(a*w/2) + v*(b*(d or w)/2) for a,b in shape]
        self.loft(mat, [[p+r for r in ring], [q+r*tip for r in ring]])

    def object(self, name, loc=(0,0,0), angle=0, collection='Scene'):
        o = kit.obj(name, self.v, (self.f,self.idx), self.m, collection)
        o.location = loc
        o.rotation_euler.z = angle
        return o


def light(p, watts, radius=.45, col='#ff9b45'):
    data = bpy.data.lights.new('Amber', 'POINT')
    data.energy, data.shadow_soft_size, data.color = watts, radius, kit.lin(col)
    o = bpy.data.objects.new('Amber', data)
    kit.coll('Beauty').objects.link(o)
    o.location = p
    return o


def wall(a,b,z=.9,h=2.4,w=.25):
    dx,dy = b[0]-a[0], b[1]-a[1]
    kit.collide('WALL',(hypot(dx,dy)+.1,w,h),((a[0]+b[0])/2,(a[1]+b[1])/2,z),(0,0,atan2(dy,dx)))


# Keep the two polylines of the mapped river, including their exact cut intersections.
channel = S['water'][1]
west = sorted((y,x) for x,y in channel if x<0 and -170<y<140)
east = sorted((y,x) for x,y in channel if x>0 and -170<y<140)


def bank(side, y):
    if side<0 and 7.5<=y<=12.5:
        return -36.87
    if side>0 and -17.5<=y<=-14.1:
        return 39.91
    return float(np.interp(y, *(zip(*(east if side==1 else west)))))


def terrain():
    land = Mesh()
    ys = sorted({-100,100,-31,-17.5,-14.1,-12,-6.74,-1.18,.33,5.8,7,7.5,10,12.5,13,24} | {y for y,x in west+east if abs(y)<100})
    water = Mesh()
    for a,b in zip(ys,ys[1:]):
        water.face(kit.mat('WATER_ping', '#135760'),
                   (bank(-1,a),a,W),(bank(1,a),a,W),(bank(1,b),b,W),(bank(-1,b),b,W))
    water.object('Mae Ping')
    for side in (-1,1):
        floor = Mesh()
        for a,b in zip(ys,ys[1:]):
            x,t = bank(side,a), bank(side,b)
            pts = [(x,a,0),(side*100,a,0),(side*100,b,0),(t,b,0)][::side]
            floor.face(moss,*pts)
            for i,j,ma in [(0,-.21,stone),(-.21,-1.06,sand),(-1.06,-1.8,wet)]:
                land.face(ma,(x,a,i),(t,b,i),(t,b,j),(x,a,j))
            for i,j,ma in [(0,1.1,stone),(1.1,4.6,road)]:
                land.face(ma,(x+side*i,a,.016),(x+side*j,a,.016),(t+side*j,b,.016),(t+side*i,b,.016))
            mid = (a+b)/2
            if -6.74 < mid < .33 and side<0 or -1.18 < mid < 5.8 and side>0:
                continue
            if side==1 and -17.5 < mid < -14.1: continue
            if side==-1 and 7.5<mid<12.5: continue
            wall((x,a),(t,b))
        floor.object('Floodplain')
        kit.collide_mesh(floor.v, floor.f)
    land.object('Embankments')


def weather(m,xs,zs):
    # Torn islands of paint and trails fan out from each bolt's lower edge.
    for s in (-1,1):
        for x,z in zip(xs,zs):
            for face in (-1,1):
                y = 2.13*s+face*.165
                for h in ([.22,z] if z>.4 else [.22]):
                    for dx in (-.127,0,.127):
                        for dz in (-.12,.122):
                            u = x+dx
                            r = U(.021,.053)
                            a = h+dz
                            m.face(rust,(u-r,y,a),(u,y,a+r),(u+r,y,a),
                                   (u+.012,y,a-U(.033,.078)),(u-r*.61,y,a-.047))
                    if h>.4:
                        for j in range(5):
                            u = x+U(-.055,.055)
                            v = 2.13*s+face*.101
                            a = h-.17
                            m.face(rust,(u-.008,v,a),(u+.019,v,a),(u+.007,v,a-U(.22,.89)))
                for j in range(7):
                    height = U(.32,z) if z>.5 else .23
                    v = s*2.13+face*.1159
                    u = x+C([-.065,.065])
                    m.face(edge if j%2 else rust,(u-.011,v,height),(u+.009,v,height-.012),
                           (u+.004,v,height-U(.04,.127)),(u-.009,v,height-.039))
            for j in range(5):
                u = x+U(-.08,.08)
                v = 3.591*s
                m.face(rust,(u-.021,v,-.011),(u+.027,v,-.011),(u+.009,v,U(-.17,-.065)))
        m.beam(dark,(0,3.34*s,-.54),(16,3.34*s,-.54),.136,n=9)
        for j in range(10):
            x=j*1.6
            m.box(edge,(x,3.43*s,-.479),(.078,.092,.29))
            m.box(edge,(x,3.34*s,-.619),(.078,.248,.04))
        for i in range(62):
            x = U(0,15.9)
            m.box(rust if i%3 else edge,(x,3.533*s,1.17),(U(.017,.118),.002,U(.006,.029)))
        for j in range(4):
            x = j*4+.5
            m.beam(iron,(x,s*2.14,.21),(x,s*2.14,1.01),.062,n=6)
        m.beam(iron,(0,s*2.14,1.01),(16,s*2.14,1.01),.052,n=6)


def ornaments():
    m = Mesh()
    for x,s in [(37.62,1),(-37.62,-1)]:
        p = bridge(x,0,H+4.11)
        m.box(timber,p,(.149,2.36,.68),A)
        for dz in (-.334,.334):
            m.box(gold,bridge(x,0,H+4.11+dz),(.16,2.41,.041),A)
        kit.sign('ขัวเหล็ก',.477,chalk,bridge(x+.086*s,0,H+3.94),(pi/2,0,A+s*pi/2),.017)
        for j in (-1,1):
            props.place('lantern_octagon',bridge(x,1.54*j,H+4),A,.8)
    for s in (-1,1):
        for i in range(5):
            x = -32+16*i
            y = s*2.128
            m.beam(iron,bridge(x,y,H+.16),bridge(x,y,H+2.79),.097,n=8)
            m.beam(gold,bridge(x,y,H+2.73),bridge(x,s*2.87,H+2.73),.066,n=7)
            m.beam(iron,bridge(x,y,H+2.29),bridge(x,s*2.6,H+2.7),.038,n=6)
            props.place('lantern_round',bridge(x,s*2.75,H+2.72),A,.82)
            light(bridge(x,s*2.75,H+2.15),47)
    for j,(x,y,z) in enumerate([(36.7,-16.5,.74),(43.1,-19.9,2.),(-35.61,10,1.36),(-40.8,31,1.96),
                                  (32.34,-15,1.01),(-45,-18,2.6),(44.9,-7,2.7),(51,4,3.56),
                                  (-56,-4,3.63),(-38,4,2.3),(-.14,-3.13,3.8)]):
        kit.mark('LAMP_'+str(6+j),(x,y,z),color='#ff9c4e',reach=6.4)
    for i,(x,y,z,kind) in enumerate([(45.5,-18.2,1.67,'incense'),(43,-22,1.6,'fireflies'),
                                     (-39,19,1.4,'fireflies'),(33,-23,W,'fish'),(-32,8,W,'petals')]):
        kit.mark('FX_'+str(6+i),(x,y,z),kind=kind)
    for y in (7.59,12.42):
        m.beam(timber,(-36.92,y,-.15),(-36.92,y,2.73),.11,n=8)
        m.beam(wood,(-37,y,2.63),(-36.13,y,2.63),.095)
        props.place('lantern_octagon',(-36.29,y,2.62))
        light((-36.32,y,1.96),90)
    m.beam(wood,(43.6,-22.4,3.73),(43.39,-19.93,2.73),.07,n=7)
    props.place('lantern_round',(43.39,-19.93,2.73))
    light((43.35,-19.93,1.97),86)
    m.object('Brass trim and lantern hooks')


def girder():
    m = Mesh()
    m.box(concrete,(L/2,0,-.186),(L,half*2,.37))
    m.box(stone,(L/2,0,-.43),(L,6.85,.14))
    xs = [.13+i*(L-.26)/7 for i in range(8)]
    zs = [.22,4.27,4.52,4.67,4.67,4.52,4.27,.22]
    for side in (-1,1):
        y = side*2.13
        m.box(dark,(8,y,-.47),(16,.44,.26))
        m.box(iron,(8,side*3.54,-.24),(16,.09,.19))
        m.box(edge,(8,side*3.54,-.44),(16,.12,.08))
        m.box(iron,(8,y,.16),(16,.25,.22))
        m.box(iron,(8,side*3.49,.30),(16,.05,.065))
        m.box(edge,(8,side*3.49,1.17),(16,.08,.085))
        m.box(iron,(8,side*3.49,1.06),(16,.04,.04))
        for i in range(80):
            m.box(iron,(i*.2,side*3.49,.67),(.065 if i%8==0 else .026,.05,.99 if i%8==0 else .8))
        for i in range(16):
            m.box(chalk if i%2 else dark,(i+.5,side*1.945,.075),(.997,.25,.15))
        for i in range(8):
            x,z = xs[i],zs[i]
            if i<7:
                xx,zz = xs[i+1],zs[i+1]
                m.beam(iron,(x,y,z),(xx,y,zz),.255,.17)
                m.beam(edge,(x,y,z+.087),(xx,y,zz+.087),.29,.03)
            if 0<i<7:
                m.box(iron,(x,y,z/2),(.13,.2,z))
                for j in (-1,1):
                    m.box(edge,(x+j*.065,y,z/2),(.025,.23,z))
                if i<6:
                    for j in (-1,1):
                        u,v = (x,xx) if j==1 else (xx,x)
                        yy = y+.074*j
                        m.beam(iron,(u,yy,.17),(v,yy,zz if j==1 else z),.092,.128)
            for h in ([.22,z] if i not in (0,7) else [.22]):
                for f in (-1,1):
                    yy = y+f*.145
                    m.box(iron,(x,yy,h),(.4,.038,.39))
                    for j in (-.127,0,.127):
                        for k in (-.122,.122):
                            m.beam(edge,(x+j,yy,h+k),(x+j,yy+f*.047,h+k),.05,n=5,tip=.74)
            m.box(iron,(x,side*3.52,-.26),(.08,.2,.52))
        m.box(wet,(8,side*2.8,.032),(16,1.38,.065))
        for i in range(32):
            m.box(stone,(i*.5+.25,side*2.8,.066),(.495,1.37,.025))
    for i in range(1,7):
        x,z = xs[i],zs[i]
        m.box(iron,(x,0,z-.04),(.14,4.37,.155))
        m.box(iron,(x,0,z-.34),(.075,4.26,.06))
        for j in range(12):
            m.beam(edge,(x,j*.35-2.1,z-.33+.22*(j%2)),(x,(j+1)*.35-2.1,z-.33+.22*((j+1)%2)),.035)
        if i<6:
            for s in (-1,1):
                m.beam(iron,(x,s*2.13,z),(xs[i+1],-s*2.13,zs[i+1]),.07)
    for x in [xs[1],xs[6]]:
        m.box(dark,(x,0,3.92),(.32,.52,.14))
        m.box(lamp,(x,0,3.835),(.29,.44,.05))
    weather(m,xs,zs)
    return m.object('Khua Lek • seven panels', bridge(-40,0,H), A)


def piers():
    m = Mesh()
    def ring(r, z, length):
        return [(r*cos(tau*i/16), length*(1 if i<8 else -1)+r*sin(tau*i/16),z)
                for i in range(16)]
    for a,b,ma in [((1.37,-1.72,3.73),(1.37,-1.05,3.73),wet),
                   ((1.39,-1.05,3.73),(1.31,-.96,3.73),stone),
                   ((1.23,-.96,3.72),(1.17,-.76,3.68),wet),
                   ((1.17,-.76,3.68),(.58,.97,3.23),stone)]:
        m.loft(ma,[ring(*a),ring(*b)])
    for s in (-1,1):
        for j in range(8):
            y = -2.97+j*.84
            m.box(wet,(s*.746,y,.532),(.075,.257,.213))
            m.face(wet,(.76*s,y-.12,.51),(.76*s,y+.11,.51),(1.031*s,y+.055,-.35))
        for j in range(31):
            y = U(-3.34,3.34)
            m.face(moss if j%3 else wet,(1.187*s,y,-.79),(1.187*s,y+.224,-.79),
                   (1.119*s,y+.089,-.56))
    m.box(dark,(0,0,1.01),(1.08,6.7,.11))
    for s in (-1,1):
        m.box(iron,(0,s*3.64,.99),(.4,.43,.22))
        m.box(lamp,(0,s*3.85,1.01),(.26,.1,.14))
    return m.object('Cutwater',bridge(-40),A)


def crossing():
    span,pier = girder(),piers()
    for i in range(6):
        x = -40+L*i
        if i: kit.copy(pier,bridge(x),A)
        if 0<i<5: kit.copy(span,bridge(x,0,H),A)
        for s in (-1,1):
            light(bridge(x,s*4.1,.72),155,.45)
        if i<5:
            for s in (-1,1):
                light(bridge(x+8,s*3.24,.73),76,.69,'#ff9740')
            for j in (2.45,13.55):
                light(bridge(x+j,0,H+3.52),215,.6)
            kit.mark('LAMP_'+str(i+1),bridge(x+2.45,0,H+3.45),color='#ffab55',reach=8.)
    kit.collide('FLOOR',(80,half*2,.24),bridge(0,0,H-.12),(0,0,A))
    for s in (-1,1):
        kit.collide('FLOOR',(80,1.38,.103),bridge(0,2.8*s,H+.027),(0,0,A))
        wall(bridge(-40,s*3.5),bridge(40,s*3.5),H+1)
        d = 10.
        phi = atan2(H,d)
        center = bridge(s*(40+d*.5),0,H*.5-.126)
        deck = kit.box('Slope',(hypot(d,H),half*2,.25),center,road)
        deck.rotation_euler = (0,s*phi,A)
        kit.collide('RAMP',deck.dimensions,center,(0,s*phi,A))
        m = Mesh()
        for side in (-1,1):
            y = side*3.47
            m.beam(edge,(0,y,H+1.15),(s*d,y,1.15),.065)
            m.beam(iron,(0,y,H+.35),(s*d,y,.35),.055)
            for i in range(40):
                m.box(iron,(s*d*i/40,y,H*(1-i/40)+.57),(.055,.055,1.14))
            wall(bridge(s*40,y),bridge(s*50,y),1.55,3.35)
        m.object('Ramp rails',bridge(s*40),A)


def offering():
    m = Mesh()
    m.beam(sand,(0,0,-.027),(0,0,.044),.34,n=12)
    for i in range(14):
        a=tau*i/14
        def at(r,z,d=0):
            return (r*cos(a+d),r*sin(a+d),z)
        m.add([at(.17,-.012,-.26),at(.185,.015),at(.17,-.012,.26),at(.202,.132),at(.133,.057)],
              [(0,1,3),(1,2,3),(0,3,4),(3,2,4)],leaf if i%2 else lime)
        m.add([at(.055,.046),at(.116,.05,-.22),at(.149,.07),at(.116,.05,.22),at(.117,.108)],
              [(0,1,4),(1,2,4),(2,3,4),(3,0,4)], pink if i%2 else saffron)
    for i in (-1,0,1):
        m.beam(timber,(.048,i*.012,.034),(.062,i*.022,.28),.006,n=3)
    m.beam(chalk,(0,0,.043),(0,0,.21),.032,n=6)
    m.beam(flame,(0,0,.203),(0,0,.234),.031,n=5,tip=1.82)
    m.beam(flame,(0,0,.234),(.013,0,.301),.056,n=5,tip=.04)
    return m.object('กระทง • banana, lotus, incense and wax')


def float_lights():
    o = offering()
    placed = []
    for i in range(340):
        for attempt in range(100):
            y = U(-42,42) if i<260 else U(-90,92)
            x = C([-31,-17,-6,12,23,30,34])+sin(y*.21)*3+rng.gauss(0,2.2)
            if (x+33.2)**2+(y-8.66)**2<11:
                continue
            if 29 < x < 40.1 and -21.4 < y < -6: continue
            if not bank(-1,y)+1 < x < bank(1,y)-1: continue
            if abs(y-.072*x+.45)<5.45 and min(abs(x-j) for j in [-39,-23,-7,9,25,41])<1.95: continue
            if all((x-u)**2+(y-v)**2>.44 for u,v in placed): break
        placed.append((x,y))
        k = U(.82,1.31)
        if i: kit.copy(o,(x,y,W),U(0,tau),k)
        else: o.location = (x,y,W)
    for x,y,k in [(-30.15,7.21,1.22),(-29.21,6.77,.98),(-29.95,8.18,.94),
                  (-28.37,8.35,.88),(-27.2,7.2,1.15),(-22.3,6.5,1.13)]:
        if all((x-u)**2+(y-v)**2>.36 for u,v in placed):
            kit.copy(o,(x,y,W),.673,k)
            light((x,y,W+.29*k),3.4,.14)
    for i,x in enumerate((-29,-16,2,18,32)):
        kit.mark('FX_'+str(i+1),(x,12-i*4,W),kind='krathong')


BOAT = (33.2,-13.9,W)
YAW = -.26


def on_boat(x,y,z):
    return (BOAT[0]+x*cos(YAW)-y*sin(YAW),BOAT[1]+x*sin(YAW)+y*cos(YAW),W+z)


def steps(x, y, side, count, drop, width):
    m = Mesh()
    run = count*.4
    for i in range(count):
        z = -(i+.5)*drop/count
        m.box(concrete if i%2==0 else stone,(side*(i+.5)*.4,0,z-.19),(.405,width,.38))
        m.box(chalk,(side*(i+.96)*.4,0,z-.031),(.046,width,.06))
    for s in (-1,1):
        for t in (0,.5,1.):
            m.box(iron,(side*run*t,s*(width/2-.12),.46-drop*t),(.066,.066,1.08))
        m.beam(edge,(0,s*(width/2-.12),.96),(side*run,s*(width/2-.12),.96-drop),.075,n=8)
        wall((x,y+s*width/2),(x+run*side,y+s*width/2))
    m.object('Stone stair', (x,y,0))
    kit.collide('RAMP',(hypot(run,drop)+.04,width,.16),(x+side*run/2,y,-drop/2-.083),
                (0,side*atan2(drop,run),0))


def landing():
    import boat
    trader = boat.build(kit)
    trader.location, trader.rotation_euler.z = BOAT,YAW
    m = Mesh()
    steps(39.91,-15.8,-1,5,.72,3.4)
    # Short bridge to a floating pontoon, open to the stairs on its east side.
    for j in range(40):
        m.box(wood if j%4 else timber,(36.53,-19.82+j*.244,-.783),
              (2.98,.237,.128),U(-.004,.004))
    kit.collide('FLOOR',(2.98,9.76,.2),(36.53,-15.06,-.82))
    for x in (35.22,37.83):
        m.box(timber,(x,-15.06,-.97),(.22,9.8,.32))
        for y in [-19.76,-17.8,-13.84,-10.38]:
            m.beam(timber,(x,y,-1.7),(x,y,-.17),.21,n=9)
            for j in range(3):
                m.beam(gold,(x,y,-.4+.048*j),(x,y,-.358+.048*j),.226,n=9)
    for a,b in [((35,-20),(35,-10.2)),((35,-20),(38,-20)),((35,-10.2),(38,-10.2)),
                ((38,-20),(38,-17.5)),((38,-14.1),(38,-10.2))]:
        wall(a,b)
    for y,by in [(-17.8,-4.85),(-10.38,3.9)]:
        a,b = V((35.22,y,-.34)),V(on_boat(1.13,by,.98))
        def rope(t):
            return a.lerp(b,t)-V((0,0,t*(1-t)*.73))
        for i in range(10):
            m.beam(wood,rope(i/10),rope((i+1)/10),.048,n=6)
    for y in (-19.76,-10.38):
        m.beam(timber,(37.83,y,-.47),(37.83,y,2.53),.122,n=9)
        m.beam(wood,(37.93,y,2.44),(36.93,y,2.44),.11)
        props.place('lantern_octagon',(37.12,y,2.42))
        light((37.12,y,1.66),95)
    for y in [-2.9,1.72,-6.58]:
        light(on_boat(-1.08 if y>-6 else -.15,y,1.89 if y>-6 else 3.25),65,.41)
    boat_trim(m)
    m.object('Pontoon and moorings')


def festoon():
    m = Mesh()
    for side in (-1,1):
        nodes = [(.13+i*(L-.26)/7,side*2.28,h+.16)
                 for i,h in enumerate([.22,4.27,4.52,4.67,4.67,4.52,4.27,.22])]
        for pts in (nodes,[(x*4,side*3.56,1.15) for x in range(5)]):
            for a,b in zip(pts,pts[1:]):
                n = round((V(b)-V(a)).length/.47)
                prev = V(a)
                for j in range(1,n+1):
                    t = j/n
                    p = V(a).lerp(V(b),t)
                    p.z -= .52*t*(1-t)
                    m.beam(dark,prev,p,.017)
                    m.beam(lamp,p,(p.x,p.y,p.z-.088),.086,n=5,tip=.66)
                    prev = p
    line = m.object('Strings of lights',bridge(-40,0,H),A)
    for i in range(1,5):
        kit.copy(line,bridge(-40+i*16,0,H),A)
    for i in range(20):
        light(bridge(-38+i*4,-3.57,H+.91),22,.49)
    # A figure in a woven skirt leaning on the rail, only seen in the postcard.
    m = Mesh()
    for j in (-1,1):
        m.box(dark,(j*.084,0,.055),(.14,.25,.112))
    m.beam(dark,(0,0,.05),(0,0,.87),.51,n=10,tip=.65)
    m.beam(wood,(0,0,.82),(0,-.075,1.37),.3,n=9,tip=1.36)
    for s in [-1,1]:
        m.beam(wood,(s*.153,-.04,1.31),(s*.22,-.25,1.13),.137,n=8)
        m.beam(wood,(s*.22,-.25,1.13),(s*.13,-.48,1.19),.1,n=8)
    m.beam(timber,(0,-.118,1.37),(0,-.13,1.64),.239,n=9,tip=.9)
    m.beam(dark,(0,-.11,1.54),(0,-.118,1.685),.26,n=9,tip=.61)
    m.beam(dark,(0,-.043,1.62),(0,-.043,1.758),.115,n=8,tip=.56)
    m.object('Watching the candles',bridge(4.63,-3.01,H+.08),A,'Beauty')


def boat_trim(m):
    # Rubbing strakes hug the chines, gold leaf remains on the tail.
    stations = [(-7.25,.10,.62),(-6.75,.72,.85),(-5.5,1.12,.88),(-3.5,1.36,.84),
                (0,1.44,.82),(3.5,1.35,.86),(5.5,1.06,.95),(6.7,.58,1.12),(7.25,.08,1.42)]
    for s in (-1,1):
        for a,b in zip(stations,stations[1:]):
            for dz,ma,width in [(.04,wood,.112),(-.11,gold,.039),(-.29,timber,.034),(-.5,timber,.047),(-.71,wet,.035)]:
                def side(t):
                    y,x,z = t
                    return on_boat((x*(1+min(0,dz)*.176)+.018)*s,y,z+dz)
                m.beam(ma,side(a),side(b),width,n=6)
        for y in [-3.95,-2.94,-1.96,-.94,.06,1.05,2.06,3.04,3.73]:
            pts = [(1.38,2.17),(.927,2.646),(0,2.94)]
            for (x,z),(u,h) in zip(pts,pts[1:]):
                m.beam(timber,on_boat(x*s,y,z),on_boat(u*s,y,h),.044,n=6)
        for y in [-4.7,-1.85,2.91]:
            x = 1.4 if y>-4 else 1.25
            p = on_boat(x*s,y,1.02)
            q = on_boat((x+.07)*s,y,.34)
            m.beam(wood,p,q,.057,n=6)
            for j in range(9):
                m.beam(gold if j in (1,7) else wood,on_boat((x+.07)*s,y,.32+j*.063),
                       on_boat((x+.07)*s,y,.38+j*.063),.17+.05*sin(j*pi/8),n=8)
    # A split, gilded crest follows the outer edge of the rising timber.
    profile = [(-6.4,.81,.58),(-6.98,1.42,.44),(-7.15,2.35,.29),(-6.85,3.5,.24),
               (-6.23,4.12,.26),(-5.76,3.82,.34)]
    for a,b in zip(profile,profile[1:]):
        for s in (-1,1):
            m.face(wood,on_boat(0,a[0],a[1]),on_boat(s*a[2],a[0],a[1]),
                   on_boat(s*b[2],b[0],b[1]),on_boat(0,b[0],b[1]))
            m.beam(gold,on_boat(a[2]*s,a[0],a[1]),on_boat(b[2]*s,b[0],b[1]),.061,n=6)
        m.beam(gold,on_boat(-a[2],a[0],a[1]),on_boat(a[2],a[0],a[1]),.047,n=6)
    for s in (-1,1):
        m.beam(gold,on_boat(.29*s,-5.76,3.82),on_boat(.42*s,-5.57,4.14),.122,n=6,tip=.15)
    for i,(x,y,z) in enumerate([(-1.32,-3.7,2.21),(-1.3,-1.6,2.21),(-1.3,.5,2.21),
                                (-1.3,2.6,2.21),(1.32,-3.7,2.21),(0,-5.84,3.95)]):
        props.place('lantern_round' if i%2 else 'lantern_octagon',on_boat(x,y,z),YAW,1 if i<5 else 1.39)
    for i in range(21):
        y = -3.98+i*.387
        for s in (-1,1):
            m.beam(gold,on_boat(s*1.368,y,2.15),on_boat(s*1.368,y+.38,2.15),.048,n=5)
    m.beam(timber,on_boat(-1.29,-3.7,2.19),on_boat(-1.29,3.7,2.19),.083,n=7)


def overhang():
    # Half-length leaflets on the terminal sprays, folded across the vein
    # with a small roll at the tip. Keep this dense foreground in Beauty.
    m = Mesh()
    r = random.Random(117)
    sun_ray = V((-.948,.314,.185)).normalized()
    eye = V((38.9,-28.4,.09))
    lit = kit.mat('LEAF_ping_sunlit','#bad64b')
    amber = kit.mat('LEAF_ping_transmitted','#debe57')
    for ma in (lit,amber):
        nodes = ma.node_tree.nodes
        next(n for n in nodes if n.type=='MIX_SHADER').inputs[0].default_value = .78
        p = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        p.inputs['Emission Color'].default_value = (*kit.lin(ma['col']),1)
        p.inputs['Emission Strength'].default_value = .57
    def leaves(a,b):
        for i in range(39):
            p = a.lerp(b,(i+1)/39)
            ang = i*2.4+r.uniform(-.3,.3)
            size = r.uniform(.0725,.165)
            dr = V((cos(ang),sin(ang),r.uniform(-1.1,.03)))*size
            side = V((-sin(ang),cos(ang),r.uniform(-.44,.44)))*size
            ma = r.choice([leaf,leaf,lime])
            if (p-eye).normalized().dot(sun_ray)>.984 and r.random()<.78:
                ma = r.choice([lit,lit,amber])
            curl = r.uniform(.09,.24)
            pts = [p]
            for t in (.18,.42,.68,.87):
                mid = p+dr*t+V((0,0,size*(curl*sin(pi*t)-.09*t*t)))
                u = side*(.235*sin(pi*t)**.77)
                rim = V((0,0,-.048*size*sin(pi*t)))
                pts.extend([mid-u+rim,mid,mid+u+rim])
            pts.append(p+dr-V((0,0,size*.09)))
            f = [(0,2,1),(0,3,2),(10,11,13),(11,12,13)]
            for j in (1,4,7):
                f.extend([(j,j+1,j+4,j+3),(j+1,j+2,j+5,j+4)])
            m.add(pts,f,ma)
    start = V((43.6,-22.4,4.53))
    for branch in [[(39,-26,3.7),(36,-27,3.19),(34.9,-27.3,2.39),(33.6,-27.41,1.93)],
                   [(38.4,-23.2,4.1),(35.65,-24.02,3.06),(34.31,-24.54,2.13),(33.08,-23.53,2.02)],
                   [(39,-23,3.74),(37.65,-22.9,3.52),(36.29,-22.11,3.22),(35.5,-21.6,2.44)]]:
        a = start
        for j,pt in enumerate(branch):
            b = V(pt)
            m.beam(timber,a,b,.27*.62**j,n=7,tip=.64)
            for i in range(11):
                p = a.lerp(b,r.uniform(.05,1))
                q = p+V((r.uniform(-.7,.25),r.uniform(-.93,.95),r.uniform(-.55,.18)))
                m.beam(timber,p,q,.019,n=5,tip=.28)
                leaves(p,q)
                for k in range(3):
                    end = q+V((r.uniform(-.25,.25),r.uniform(-.28,.28),r.uniform(-.29,.04)))
                    m.beam(timber,q,end,.009,n=4,tip=.28)
                    leaves(q,end)
            a = b
    m.object('Low branches',collection='Beauty')


def evening(mood='dusk'):
    kit.stage(mood)
    scene = bpy.context.scene
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    for o in kit.coll('Beauty').objects:
        if o.name.startswith('sky_lantern'): o.hide_render = mood != 'night'
    for ma in bpy.data.materials:
        if ma.name.startswith(('M_ping_tower_', 'GLOW_ping_hotel_')):
            tower_haze(ma, .065 if mood=='night' else .49)
    if mood=='night':
        # Broad, dim bounced light just above the water along each cutwater.
        for x in (-24,-8,8,24):
            for u,v,power,col in [(-2.85,1.85,64,'#ffbf8e'),(-2.5,-1.85,36,'#8aaebe')]:
                bounce = light(bridge(x+u,v,W+.37),power,1.22,col)
                bounce.visible_glossy = False
                bounce.data.specular_factor = 0
        return
    sky = scene.world.node_tree
    sun = bpy.data.objects['Sun']
    az,al = math.radians(288.3),math.radians(10.5)
    d = V((sin(az)*cos(al),cos(az)*cos(al),sin(al)))
    sun.rotation_euler = d.to_track_quat('Z','Y').to_euler()
    sun.data.energy = 1.85
    for n in sky.nodes:
        if n.type=='VECT_MATH' and n.operation=='DOT_PRODUCT':
            n.inputs[1].default_value = d


def grove():
    import trees
    a,b = trees.build(kit)
    sites = [(-43,-16,1.17),(-48,-27,1.24),(-53,-40,.91),(-57,-55,1.23),
             (-43,6,.98),(-41,18,1.15),(-36,42,.88),(-38,51,1.25),(-34,64,1.12),
             (-47,79,1.44),(-58,-12,.87),(-68,-22,1.54),(-78,-14,1.22),
             (-59,19,1.21),(-58,44,1.19),(-56,65,1.52),(-65,53,1.16),
             (43.6,-22.4,1.25),(44.7,-9.6,.91),(44,13.6,1.17)]
    sites += [(x,y,U(.61,.96)) for x,y in S['trees'] if max(abs(x),abs(y))<91 and abs(y+21)>2]
    for i,(x,y,k) in enumerate(sites):
        k = min(k, (99.9-max(abs(x),abs(y)))/10.8)
        rz = U(0,tau)
        for o,c in ((a,'Scene'),(b,'Beauty')):
            if i==0:
                o.location, o.rotation_euler.z, o.scale = (x,y,-.045),rz,(k,)*3
            else:
                kit.copy(o,(x,y,-.045),rz,k,c)
        kit.collide('WALL',(.87*k,.87*k,3),(x,y,1.5))


def tower_haze(ma, strength):
    # Apply only for the camera, after export. The game adds its own fog and
    # glTF would read the veil as the emission of every room.
    tree = ma.node_tree
    mist = tree.nodes.get('Evening veil')
    if mist is None:
        out = next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
        original = out.inputs['Surface'].links[0].from_socket
        mist = tree.nodes.new('ShaderNodeEmission')
        mist.name = 'Evening veil'
        mist.inputs[0].default_value = (*kit.lin('#9ba6bb'),1)
        mix = tree.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = .5
        tree.links.new(original,mix.inputs[1])
        tree.links.new(mist.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],out.inputs['Surface'])
    mist.inputs[1].default_value = strength


def tower(m):
    pane = material('tower_glass','#657684',rough=.43,metal=.17,detail='none')
    frame = material('tower_stone','#aaa598')
    linen = material('tower_linen','#bd9880',detail='cloth')
    rooms = [kit.mat('GLOW_ping_hotel_'+str(i),'#ffb977',glow=g)
             for i,g in enumerate((.19,.28,.39,.55,.73))]
    decor = random.Random(541)
    def bay(x,y,z,angle):
        # The lit slit between unequal drapes varies separately from lamp power.
        illum = rng.random()<.225
        m.box(decor.choice(rooms) if illum else pane,(x,y,z),(2.68,.32,2.35),angle)
        if not illum: return
        ux,uy = cos(angle),sin(angle)
        for side in (-1,1):
            width = decor.uniform(.21,.88)
            offset = side*(1.34-width/2)
            m.box(linen,(x+offset*ux+.193*uy,y+offset*uy-.193*ux,z),(width,.053,2.28),angle)
        m.box(frame,(x+.211*uy,y-.211*ux,z),(.058,.042,2.33),angle)

    m.box(pane,(-81.36,78.12,26.6),(15.8,43.2,53.2),.037)
    for k in range(17):
        z = 2.1+k*3.05
        for j in range(14):
            x, y = -72.39-j*.113,58.45+j*3.04
            bay(x,y,z,pi/2+.037)
            m.box(frame,(x+.1,y,z-1.18),(1.43,3.05,.33),.037)
            m.box(frame,(x+.63,y,z-.45),(.09,2.97,.08),.037)
        for j in range(5):
            x,y = -87.22+j*3.12,55.94+j*.115
            bay(x,y,z,.037)
            m.box(frame,(x,y,z-1.18),(3.14,.86,.38),.037)
    for j in range(15):
        m.box(frame,(-72.7-.113*j,56.88+3.04*j,26.72),(.62,.47,53.44),.037)
    for j in range(6):
        m.box(frame,(-88.76+3.12*j,56.13+.115*j,26.7),(.61,.8,53.4),.037)
    m.box(frame,(-81.36,78.1,53.15),(16.4,43.1,.7),.037)
    kit.collide('WALL',(16,43,53),(-81.36,78.12,26.5),(0,0,.037))


def clip_polygon(points):
    for axis in (0,1):
        for s in (-1,1):
            clipped = []
            for a,b in zip(points,points[1:]+points[:1]):
                inside = s*a[axis]<=100
                if inside:
                    clipped.append(a)
                if inside != (s*b[axis]<=100):
                    t = (s*100-a[axis])/(b[axis]-a[axis])
                    clipped.append(tuple(v+t*(w-v) for v,w in zip(a,b)))
            points = clipped
    return points


def streets():
    m = Mesh()
    for i,r in enumerate(S['roads']):
        if i==1: continue  # replaced by the bridge
        w = r['width']/2
        for a,b in zip(r['line'],r['line'][1:]):
            a,b = V(a),V(b)
            u = (b-a).normalized()
            v = V((-u.y,u.x))
            z = .019+.0008*i
            def ribbon(l,h,ma,z):
                p = clip_polygon([a-u*.39+v*l,b+u*.39+v*l,b+u*.39+v*h,a-u*.39+v*h])
                if len(p)>=3: m.face(ma,*[(x,y,z) for x,y in p])
            ribbon(-w,w,road,z)
            for side in (-1,1):
                ribbon(side*w-.17,side*w+.17,stone,z+.004)
                ribbon(side*w-.024,side*w+.024,chalk,z+.006)
    m.object('Loi Kroh and Chiang Mai–Lamphun')
    # Traffic constructs the playable vehicle at RIDE_1.
    truck = props.place('red_truck',(-59,-5,.034),pi/2+A)
    kit.coll('Scene').objects.unlink(truck)
    kit.coll('Beauty').objects.link(truck)
    kit.collide('WALL',(2.05,4.4,2.15),(-59,-5,1.08),(0,0,A+pi/2))
    for x,y in [(46.9,-11),(42.4,16),(-43.8,-10),(-41.8,5),(-38.3,20),(-42.2,40),(-52.8,-32)]:
        props.place('street_lamp',(x,y,.012))
        light((x,y,3.7),116)
    for side,y in [(1,-24),(1,23),(-1,16),(-1,-16),(-1,41)]:
        x = bank(side,y)+3.95*side
        props.place('bench',(x,y,.017),-side*pi/2)
        kit.collide('WALL',(.56,1.9,.9),(x,y,.45))
        props.place('pot_plant',(x,y+1.64,.017),U(0,tau),.64)


def house(m,x,y,scale=1):
    # Teak shop house, east-facing veranda opening south and north.
    def pt(i,j,k):
        return (x+i*scale,y+j*scale,k*scale)
    def box(ma,p,dims):
        m.box(ma,pt(*p),tuple(a*scale for a in dims))
    def tie(ma,p,q,w,h=None):
        m.beam(ma,pt(*p),pt(*q),w*scale,(h or w)*scale)
    box(timber,(-1.05,0,1.42),(6,9.2,2.84))
    kit.collide('WALL',(6*scale,9.2*scale,3*scale),pt(-1.05,0,1.5))
    box(timber,(3.21,0,.125),(2.64,9.63,.25))
    kit.collide('FLOOR',(2.64*scale,9.63*scale,.26*scale),pt(3.21,0,.16))
    for i in range(48):
        box(wood,(3.2,i*.2-4.7,.27),(2.62,.194,.062))
    for s in [-1,1]:
        box(stone,(3.2,s*5.05,.076),(2.68,.56,.152))
        kit.collide('RAMP',(scale*.82,scale*2.63,.1),pt(3.2,s*5.05,.103),(0,s*.357,pi/2))
        for j in range(29):
            box(wood,(-3.93+j*.202,s*4.61,1.46),(.188,.09,2.56))
        m.face(timber,pt(-4.07,s*4.64,2.78),pt(-1.2,s*4.64,4.23),pt(2.03,s*4.64,2.78))
        for j in range(3):
            box(window,(-3+j*1.95,s*4.68,1.62),(1.24,.045,1.29))
            box(wood,(-3+j*1.95,s*4.71,1.65),(.07,.11,1.49))
        tie(wood,(-1.2,s*5.05,4.28),(2.6,s*5.05,2.74),.18)
    for j in range(6):
        t = -3.85+j*1.54
        box(window,(1.97,t,1.62),(.064,1.34,1.88))
        for k in range(6):
            box(timber,(2.02,t-.66+k*.264,1.62),(.095,.037,1.93))
        for k in range(3):
            box(wood,(2.05,t,.73+k*.72),(.14,1.39,.063))
        box(wood,(4.38,t-.74,1.37),(.135,.135,2.44))
        tie(wood,(4.38,t-.74,1.88),(4.38,t-.14,2.43),.09)
        props.place('lantern_round' if j%2==0 else 'lantern_octagon',pt(4.55,t,2.45),0,.76*scale)
        if j%2: light(pt(3.83,t,1.89),68*scale)
    box(wood,(4.38,4.59,1.36),(.14,.14,2.55))
    for k in range(61):
        box(timber,(4.39,-4.54+k*.151,.69),(.05,.038,.77))
    box(wood,(4.39,0,1.1),(.13,9.33,.15))
    wall(pt(4.43,-4.67,0),pt(4.43,4.67,0))
    for xa,xb,za,zb in [(-4.84,-1.2,2.67,4.36),(-1.2,2.42,4.36,2.78),(1.37,4.94,3.26,2.49)]:
        m.face(soot,pt(xa,-5.23,za),pt(xb,-5.23,zb),pt(xb,5.23,zb),pt(xa,5.23,za))
        for j in range(12):
            t = j/12
            a,h = xa+(xb-xa)*t,za+(zb-za)*t
            tie(tile if j%3 else soot,(a,-5.24,h),(a,5.24,h),.34,.087)
        for j in range(59):
            t = j*.18-5.22
            tie(tile,(xa,t,za+.042),(xb,t,zb+.042),.066,.065)
        for s in (-1,1):
            tie(wood,(xa,s*5.28,za),(xb,s*5.28,zb),.12,.2)
    for s in (-1,1):
        for d in (-1,1):
            tie(wood,(-1.2-d*.43,s*5.22,4.07),(-1.2+d*.45,s*5.22,4.81),.115)
    box(wood,(4.39,0,2.39),(.17,9.82,.18))


def promenade():
    m = Mesh()
    house(m,-44.6,30.96)
    house(m,-52.5,-20.3,1.33)
    steps(-36.87,10,1,6,.9,5)
    m.box(stone,(-33.78,10,-1.26),(1.52,5.06,.72))
    kit.collide('FLOOR',(1.52,5.06,.18),(-33.78,10,-.99))
    wall((-33,7.44),(-33,12.56))
    for y in [7.5,12.5]:
        wall((-34.58,y),(-33,y))
    # An offering table and miniature spirit house beneath the rain tree.
    x,y=46.15,-18.2
    for z,w,h,ma in [(.1,1.43,.2,stone),(.72,.4,1.09,wood),(1.32,1.53,.139,timber),
                     (1.42,1.35,.1,gold),(1.83,.92,.74,wood),(2.2,1.51,.119,timber)]:
        m.box(ma,(x,y,z),(w,w,h))
    for z,w in [(2.24,.87),(2.73,.58),(3.13,.27)]:
        m.loft(tile, [[(x+i*r,y+j*r,h) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                      for r,h in [(w,z),(w*.19,z+.51)]])
        for i in (-1,1):
            for j in (-1,1):
                m.beam(gold,(x+i*w,y+j*w,z),(x+i*w*.19,y+j*w*.19,z+.51),.057,n=6)
    m.box(window,(x-.47,y,1.77),(.03,.54,.59))
    for s in [-1,1]:
        props.place('pot_plant',(x,y+s*1.12,.017),0,.53)
        props.place('candle',(x-.61,y+s*.33,1.48),0,.92)
    light((x-.94,y,1.61),55)
    kit.collide('WALL',(1.42,1.42,2.5),(x,y,1.25))
    last = None
    for j in range(8):
        t = -11.4-j*2.14
        x = bank(-1,t)-1.32
        m.beam(wood,(x,t,0),(x,t,3.86),.105,n=7)
        if last is not None:
            m.beam(timber,(x,t,3.77),(last,t+2.14,3.77),.041)
            props.place('lantern_octagon',((x+last)/2,t+1.07,3.77))
            light((x,t,3.05),58)
        last=x
    m.object('Riverside • teak and terracotta')


def shoreline():
    for s in (-1,1):
        for i in range(119):
            y = U(-98,98)
            if abs(y)<6 or (s==1 and -21<y<-9) or (s==-1 and 6<y<14): continue
            x = bank(s,y)
            k = U(.23,.78)
            props.place('rock',(x-s*U(.11,.54),y,W-.18),U(0,tau),(k*.88,k*1.46,k))
            if i%2:
                props.place('reeds',(x-s*U(.08,.51),y,W-.08),U(0,tau),U(.49,1.22))
    for x,y in [(-48,-13),(-56,-24),(-39,5),(-42,22),(-45,41),(-46,58),
                (45.3,-25.5),(44.6,-7.2),(42.4,10.8),(47.8,-14.1),(47.8,14.8)]:
        props.place('bamboo',(x,y,-.025),U(0,tau),U(.87,1.3))


def buildings():
    m = Mesh()
    for i,b in enumerate(S['buildings']):
        if not b['inside']: continue
        if i==36: continue
        if i==23:
            tower(m)
            continue
        p = clip_polygon(b['outline'])
        h = b['height']
        m.loft(chalk,[[(x,y,z) for x,y in p] for z in (-.05,h-.25)])
        m.loft(tile,[[(x,y,z) for x,y in p] for z in (h-.25,h)])
        for (x,y),(u,v) in zip(p,p[1:]+p[:1]):
            d = hypot(u-x,v-y)
            wall((x,y),(u,v),h/2,h)
            n = int(d/3)
            angle = atan2(v-y,u-x)
            if max(abs(x),abs(u),abs(y),abs(v))>=100: continue
            for j in range(n):
                t=(j+.5)/n
                for k in range(max(1,int(h/3))):
                    m.box(window if rng.random()<.23 else glass,(x+(u-x)*t,y+(v-y)*t,1.35+3*k),(2,.12,1.5),angle)
    m.object('Wat Ket and Loi Kroh')


def finishing_touches():
    m = Mesh()
    for i in range(5):
        for s in (-1,1):
            for j in range(10):
                x = -40+i*16+j*1.6
                m.box(iron,bridge(x,3.49*s,H+.16),(.082,.081,.21),A)
                m.box(edge,bridge(x,3.49*s,H+.088),(.17,.157,.042),A)
                for dd in (-.056,.056):
                    m.beam(dark,bridge(x+dd,3.48*s,H+.1),bridge(x+dd,3.48*s,H+.126),.028,n=6)
    for x,y,sx,sy in [(-.62,-2.55,.72,.86),(.34,-2.45,.82,.78),(-.36,-.45,.92,1.05),
                      (.52,.68,.68,.82),(-.55,2.35,.76,.82)]:
        for sign in [-1,1]:
            for d in [-.3,.3]:
                u = x+sign*sx*.505
                v = y+sy*d
                m.beam(gold,on_boat(u,v,.86),on_boat(u,v,1.41),.024,n=6)
                m.beam(gold,on_boat(u,v,1.41),on_boat(x,v,1.41),.024,n=6)
    # An unfinished basket of folded leaves at the veranda. Several offerings
    # already lit, waiting for their owners on the water steps.
    for x,y,z in [(-42.3,28.65,.302),(-42.3,29.36,.302),(37.61,-18.96,-.71)]:
        props.place('basket',(x,y,z),U(0,tau),.79)
        for j in range(18):
            a = U(0,tau)
            u,v = cos(a),sin(a)
            m.face(leaf if j%2 else lime,(x-.08*v,y+.08*u,z+.186),
                   (x+.17*u,y+.17*v,z+.34),(x+.31*u,y+.31*v,z+U(.42,.62)),
                   (x+.09*v,y-.09*u,z+.21))
    for x,y,z in [(45.52,-18.12,1.48),(45.52,-18.31,1.48),(-41.93,28.05,.302),
                  (-34.11,8.41,-.9),(-33.88,8.86,-.9),(37.2,-19.36,-.72)]:
        k = .49 if x>44 else .97
        kit.copy(bpy.data.objects['กระทง • banana, lotus, incense and wax'],(x,y,z+.027*k),U(0,tau),k)
        light((x,y,z+.29*k),6,.15)
    for x,y,z,rad,n in [(0,-2.85,H+.081,.49,160),(23,.12,H+.003,1.62,208),
                         (-41.49,28.9,.303,.9,55),(45.05,-17.9,.017,.89,76),(36.51,-17,-.717,1.18,61),
                         (-33.83,8.89,-.896,.64,83)]:
        for j in range(n):
            d,a = U(.02,rad),U(0,tau)
            u,v = x+d*cos(a),y+d*sin(a)
            if z>=H:
                u,v,_ = bridge(u+U(-5,5),v)
            size = U(.021,.076)
            angle = U(0,tau)
            ma = C([saffron,pink,wood,lime,rust,leaf])
            def tip(i,j,h):
                return (u+size*(i*cos(angle)-j*sin(angle)),v+size*(j*cos(angle)+i*sin(angle)),z+size*h)
            m.face(ma,tip(-1,0,.1),tip(0,-.45,0),tip(1,0,.25),tip(.22,.45,.05))
    # Awning shades and recessed shutters catch the side light across the east road.
    for i in [44,47,49,50]:
        poly = S['buildings'][i]['outline']
        x,y = min(poly,key=lambda p:p[0])
        a,b = min((p for p in poly if p[1]<y-3),default=(x,y),key=lambda p:p[0])
        if abs(b-y)<3: continue
        for j in range(int((y-b)/3.25)):
            v = y-1.78-j*3.25
            u = x+(a-x)*(y-v)/(y-b)-.3
            m.box(wood,(u,v,1.29),(.22,2.98,2.58),.19)
            m.box(window,(u-.125,v,1.5),(.079,2.12,1.53),.19)
            for k in range(4):
                m.box(timber,(u-.25,v+k*.48-.71,1.38),(.06,.048,2.32),.19)
            for k in range(8):
                t = v-1.61+k*.403
                m.beam(tile if k%2 else chalk,(u+.32,t,2.95),(u-1.74,t,2.4),.408,.086)
            props.place('lantern_round',(u-1.35,v,2.49),0,.76)
    m.object('Offerings, shopfronts and weathered parapet feet')


def rising_lights():
    # Picture-only first releases in the distance. The game supplies the sky event.
    for j in range(97):
        x,y = C([(-70,23),(-80,-7),(-38,63),(58,43),(76,4),(60,49)])
        z = U(8,54)
        o = props.place('sky_lantern',(x+U(-18,18),y+U(-22,22),z),U(0,tau),U(.61,1.5),dense=True)
        o.rotation_euler.y = U(-.21,.08)
        o.hide_render = True


def marks():
    kit.mark('SPAWN',bridge(51),A-pi/2)
    for i,p in enumerate([bridge(0,-2.8,H+.08), (36.65,-17,-.72), (44.15,-19.44,.016),(-35.65,10,-.45),(-41.38,31,.3)]):
        kit.mark('LANTERN_'+str(i+1),p)
    kit.mark('RIDE_1',(-59,-5,0),A-pi/2)


def walk_checks():
    # Every camera is 60 cm over the local walk surface. These also exercise
    # both stair runs and the ramp at the edge of Loi Kroh Road.
    paths = [[bridge(t) for t in range(-51,52)],
             [(x,-15.8,0) for x in np.arange(36.6,42.1,.15)],
             [(x,10,0) for x in np.arange(-38.,-33.26,.15)],
             [(-41.39,y,0) for y in np.arange(24.,31.1,.12)]]
    for path in paths:
        heights = [kit.floor_at(x,y) for x,y,_ in path]
        assert None not in heights, [(p,h) for p,h in zip(path,heights) if h is None]
        assert max(abs(a-b) for a,b in zip(heights,heights[1:]))<.235, heights
    for x,y in [(-15,25),(1,-30),(14,-15),(-25,-1),(-34,65)]:
        if abs(y)<5 or x<bank(-1,y): continue
        assert kit.floor_at(x,y) is None, (x,y)
    print('PING traversable bridge, stair flights, house and no river floor',flush=True)


def views(names,final=False):
    evening()
    # Warm bounce from the pontoon lantern, close to the cargo and hull.
    light((35.44,-16.6,.73),46,.82,'#ffb668')
    def shoot(n,loc,aim,lens=29,mood='dusk',dof=None):
        if final:
            bpy.context.scene.cycles.adaptive_threshold = .058
            bpy.context.scene.cycles.adaptive_min_samples = 10
            bpy.context.scene.cycles.time_limit = 81
        kit.shot(n if final else 'scratch/'+n,loc,aim,lens,
                 size=(1920,1080) if final else (960,540),
                 samples=160 if final else 12,mood=mood,dof=dof)
    targets = [bridge(27,0,3.52),bridge(-13,-2.62,2.79),(32.6,-14,.19),
               (36.6,-16.2,1.03),(-14,5.44,1.25),(-40.03,26,1.03)]
    markers = ['SPAWN']+['LANTERN_'+str(i) for i in range(1,6)]
    if 'walk' in names or 'bank' in names:
        walk_checks()
        for key,aim in zip(markers,targets):
            if 'bank' in names and key not in ('LANTERN_2','LANTERN_3'):
                continue
            x,y,z = bpy.data.objects[key].location
            floor = kit.floor_at(x,y)
            print('PING foot',key,round(floor,3),round(z-floor,3),flush=True)
            shoot(key,(x,y,floor+.6),aim,23)
    if 'hero' in names:
        shoot('card-1' if final else mode,(38.9,-28.4,.09),(4,-8,2.39),23.5)
    if 'cat' in names:
        key = light(bridge(25.78,-1.36,H+1.38),118,.86,'#ffd89e')
        fill = light(bridge(25.46,1.54,H+1.45),57,.94,'#ffd8c6')
        kitten = kit.kitten(bridge(24,.51,H+.006),1.36)
        shoot('card-2' if final else mode+'-kitten',bridge(28.09,.04,H+.6),
              bridge(24,.06,H+.73),38,dof=2.7)
        for o in (kitten,key,fill):
            bpy.data.objects.remove(o,do_unlink=True)
    if 'night' in names:
        evening('night')
        shoot('card-3' if final else mode+'-night',(-33.2,8.66,-.51),(-11,.86,2.14),24,'night')


if mode not in ('cards','verify'):
    terrain()
    crossing()
    buildings()
    landing()
    festoon()
    float_lights()
    marks()
    grove()
    overhang()
    streets()
    promenade()
    shoreline()
    ornaments()
    finishing_touches()
    rising_lights()
if mode in ('cards','verify'):
    kit.reopen('ping')
    if mode=='verify':
        views(args[1:] or ['walk'])
    else:
        views(args[1:] or ['hero','cat','night'],True)
elif mode=='build':
    walk_checks()
    result = kit.finish()
    assert not result['broken'], result['broken']
    if len(args)>1: views(args[1:])
else:
    kit.paint()
    kit.check()
    views(args[1:] or ['hero','cat','night'])
