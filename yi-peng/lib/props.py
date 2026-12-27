"""Shared props in metres. place(name, (x,y,z), rot=0, scale=1, dense=False) -> linked mesh.
lantern_round, lantern_octagon, lantern_diamond, lantern_star, lantern_cylinder,
lantern_lotus, sky_lantern, flag, street_lamp, wire_pole, bench, umbrella,
bell, krathong, candle, oil_lamp, crate, basket, jar, pot, pot_plant,
rain_tree, dipterocarp, frangipani, banana, bamboo, coconut_palm, jackfruit,
shrub, reeds, grass, rock, longboat, red_truck, tuk_tuk.
lantern_string(a,b,n) -> list of n lanterns and their cord. rot in radians.
Hanging lanterns & flag hang DOWN from anchor (approx 1 m and 2 m).
Sky lantern starts at flame. Bell hangs down. Lamp glass z=3.88.
Boats & krathong start at waterline. Vehicles face +Y. Other bases on z=0.
dense=True sends the entire copy to Beauty. Never join an instance into a batch
unless you copy its mesh first. Prototypes are unlinked, so first copy is safe to move.
"""
import math
import random
from math import sin, cos, tau
import bpy
from mathutils import Vector
import kit as k

LANTERNS = ('lantern_round','lantern_octagon','lantern_diamond','lantern_star','lantern_cylinder','lantern_lotus')
FLORA = ('rain_tree','dipterocarp','frangipani','banana','bamboo','coconut_palm','jackfruit','shrub','reeds','grass','rock','pot_plant')
VEHICLES = ('longboat','red_truck','tuk_tuk')
SMALL = ('sky_lantern','flag','street_lamp','wire_pole','bench','umbrella','bell','krathong','candle','oil_lamp','crate','basket','jar','pot')
NAMES = LANTERNS + SMALL + FLORA + VEHICLES


class Mesh:
    """Accumulate a compound prop directly, keeping the material list local."""
    def __init__(self):
        self.v, self.f, self.mi, self.m = [], [], [], []

    def face(self, points, m, indexed=False):
        if m not in self.m: self.m.append(m)
        if not indexed:
            j = len(self.v)
            self.v.extend(points)
            points = range(j,len(self.v))
        self.f.append(tuple(points))
        self.mi.append(self.m.index(m))

    def rings(self, rings, mat, caps=False):
        n = len(rings[0])
        j = len(self.v)
        for ring in rings: self.v.extend(ring)
        if caps: self.face(range(j+n-1,j-1,-1), mat, True)
        for _ in rings[1:]:
            for i in range(n):
                a,b = j+i,j+(i+1)%n
                self.face((a,b,b+n,a+n),mat,True)
            j += n
        if caps: self.face(range(j,j+n),mat,True)

    def turn(self, profile, m, n=12, at=(0,0,0), caps=True):
        x,y,z = at
        self.rings([[(x+r*cos(tau*i/n),y+r*sin(tau*i/n),z+h) for i in range(n)] for r,h in profile],m,caps)

    def rod(self, a, b, r, m, n=6, tip=None, caps=True):
        a,b = Vector(a),Vector(b)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        loop = [cos(tau*i/n)*u+sin(tau*i/n)*v for i in range(n)]
        self.rings([[p+t*d for d in loop] for p,t in ((a,r),(b,r if tip is None else tip))],m,caps)

    def block(self, loc, dims, m, angle=0):
        x,y,z = loc
        a,b,h = (s/2 for s in dims)
        self.rings([[(x+i*cos(angle)-j*sin(angle),y+i*sin(angle)+j*cos(angle),z+t)
                     for i,j in ((-a,-b),(a,-b),(a,b),(-a,b))] for t in (-h,h)],m,True)

    def build(self,name,collection='Scene'):
        return k.obj(name,self.v,(self.f,self.mi),self.m,collection=collection)


def _light(b,name,dense):
    cane = k.mat('M_frame_bamboo','#713721')
    tassel = k.mat('CLOTH_tassel','#df4227')
    brass = k.mat('GOLD_cut_paper','#f7c753')
    if name == 'sky_lantern':
        paper = k.mat('GLOW_khom_loi','#ff9e44',glow=2.9)
        b.turn([(.265,.04),(.34,.32),(.35,.86),(.28,.94)],paper,10,caps=False)
        b.turn([(.265,.02),(.265,.045)],cane,10,caps=False)
        b.turn([(.09,0),(.07,.08),(.008,.23)],k.mat('GLOW_wick','#ffdf86',glow=12),6)
        b.face([(.28*cos(tau*i/10),.28*sin(tau*i/10),.94) for i in range(10)],paper)
        return
    # Radii from the bottom collar up to the hanging cap.
    n,profile,col = {
        'lantern_round':(12,[(.095,-.59),(.19,-.54),(.245,-.44),(.25,-.33),(.214,-.23),(.12,-.15)],'#ff682c'),
        'lantern_octagon':(8,[(.115,-.63),(.247,-.5),(.247,-.28),(.115,-.15)],'#ffc668'),
        'lantern_diamond':(6,[(.066,-.69),(.27,-.396),(.075,-.15)],'#ff5980'),
        'lantern_cylinder':(12,[(.138,-.68),(.17,-.65),(.17,-.18),(.138,-.15)],'#ffebaf'),
        'lantern_star':(10,[(.112,-.64),(.31,-.4),(.112,-.15)],'#ff9934'),
        'lantern_lotus':(8,[(.085,-.6),(.23,-.45),(.205,-.31),(.082,-.15)],'#ff91a1'),
    }[name]
    paper = k.mat('GLOW_'+name,col,glow=2.45)
    r0,z0 = profile[0]
    rt,zt = profile[-1]
    def pt(i,r,z):
        a = tau*i/n
        if name=='lantern_star' and i%2: r *= .52
        return Vector((r*cos(a),r*sin(a),z))
    rings = [[pt(i,r,z) for i in range(n)] for r,z in profile]
    b.rings(rings,paper,True)
    b.rod((0,0,zt),(0,0,0),.006,cane,5)
    for r,z in ((r0,z0),(rt,zt)):
        b.turn([(r*1.1,z-.016),(r*1.1,z+.016)],brass,n)
    for i in range(n):
        points = [pt(i,r+.003,z) for r,z in profile]
        for a,c in zip(points,points[1:]):
            b.rod(a,c,.0055,cane,5 if dense else 3,caps=False)
        # Cut-paper spear and counterpoint on each facet.
        for j in range(len(profile)-1):
            a,d = points[j:j+2]
            u,v = [pt((i+1)%n,r+.004,z) for r,z in profile[j:j+2]]
            lo,hi = (a+u)*.5,(d+v)*.5
            b.face([lo,lo.lerp(u,.31).lerp(hi,.16),lo.lerp(hi,.48),lo.lerp(a,.31).lerp(hi,.16)],brass)
        if name=='lantern_lotus':
            b.face([points[0],pt(i-.5,.25,-.39),pt(i,.274,-.225),pt(i+.5,.25,-.39)],tassel)
        if n>8 and i%2: continue
        radial = pt(i,1,0)
        side = Vector((-radial.y,radial.x,0))
        base = pt(i,r0,z0)
        h = .32 + .085*(i%3)
        for j in range(3 if dense else 1):
            p = base + side*(j-1)*.014 if dense else base
            last = None
            for f,w in ((0,.009),(.15,.029),(.35,.012),(.65,.022),(1,.001)):
                mid = p+Vector((.044*f*f,.028*f,-h*f))+.027*radial*sin(f*4)
                pair = (mid-w*side,mid+w*side)
                if last: b.face([*last,*pair[::-1]],tassel if f!=.35 else brass)
                last = pair
    if n<9:
        b.turn([(.018,z0-.39),(.03,z0-.23),(.009,z0-.18),(.008,z0)],tassel,8)
        b.turn([(.039,z0-.23),(.039,z0-.21)],brass,8)


def _craft(name,dense):
    b = Mesh()
    timber = k.mat('M_market_teak','#814e2f')
    reed = k.mat('M_basket_bamboo','#d8a05b')
    metal = k.mat('M_lamp_iron','#20323b',.38,.64)
    gold = k.mat('GOLD_lamp_collar','#e2a33e')
    ember = k.mat('GLOW_flame','#ffb548',glow=8.5)
    red = k.mat('CLOTH_vermilion','#cb3321')
    seg = 32 if dense else 14
    if name in LANTERNS or name=='sky_lantern':
        _light(b,name,dense)
    elif name=='street_lamp':
        b.turn([(.27,0),(.27,.09),(.218,.13),(.21,.25),(.165,.31),(.146,.83),(.107,.92),(.083,1.1),
                (.057,3.31),(.11,3.4),(.12,3.46),(.23,3.58),(.23,3.64)],metal,seg)
        for h,r in ((.23,.226),(.84,.153),(1.05,.105),(3.31,.085),(3.45,.144),(3.61,.245),(4.15,.332)):
            b.turn([(r,h-.024),(r,h+.024)],gold,seg,caps=False)
        b.turn([(.203,3.63),(.303,4.14)],ember,6)
        for i in range(6):
            a = tau*i/6
            b.rod((.21*cos(a),.21*sin(a),3.63),(.313*cos(a),.313*sin(a),4.15),.022,metal,5)
        b.turn([(.38,4.13),(.39,4.18),(.24,4.22),(.11,4.36),(.065,4.38)],metal,6)
        b.turn([(.04,4.37),(.094,4.42),(.04,4.53),(.009,4.68)],gold,8)
    elif name=='wire_pole':
        b.rod((0,0,0),(0,0,9.6),.213,k.mat('M_pole_stone','#918577'),8,.117)
        for h in (6.4,8.2,9.15):
            b.block((0,0,h),(2.54,.17,.12),metal)
            for x in (-1.09,-.69,.69,1.09):
                b.turn([(.06,0),(.075,.16),(.097,.19),(.05,.22),(.077,.26)],timber,8,(x,0,h))
        for x in (-1,1): b.rod((0,0,7.3),(x,0,8.2),.04,metal)
    elif name=='bench':
        for x in (-.74,.74):
            for y in (-.226,.226): b.block((x,y,.215),(.085,.09,.43),metal)
            b.block((x,0,.404),(.086,.62,.071),metal)
            b.rod((x,.234,.4),(x,.35,.967),.043,metal,6)
        for j in range(5): b.block((0,(j-2)*.123,.461),(1.9,.112,.058),timber)
        for j in range(3): b.block((0,.241+j*.026,.614+j*.134),(1.9,.048,.118),timber)
    elif name=='flag':
        b.rod((-.19,0,0),(.19,0,0),.014,reed)
        def banner(x,t): return (x+.08*t*t,.08*sin(t*8+x*4),-t)
        for i in range(12):
            t = i*.14
            b.face([banner(x,h) for x,h in ((-.16,t),(.16,t),(.16,t+.14),(-.16,t+.14))],red if i%5 else gold)
            if i%5:
                b.face([(x,y-.009,z) for x,y,z in [banner(0,t),banner(.083,t+.07),banner(0,t+.14),banner(-.083,t+.07)]],gold)
        for j in range(5):
            x = j*.064-.16
            b.face([banner(x,1.68),banner(x+.06,1.68),banner(x+.03,1.92+.08*(j%2))],red)
    elif name=='umbrella':
        b.turn([(.042,0),(.036,2.48),(.077,2.49),(.012,2.62)],timber,12)
        n = 32 if dense else 20
        for j in range(n):
            a,c = tau*j/n,tau*(j+1)/n
            def p(t,r,h): return (r*cos(t),r*sin(t),h)
            for (r,h),(s,z) in zip(((.02,2.49),(.63,2.34),(1.24,2.08)),((.63,2.34),(1.24,2.08),(1.27,2.03))):
                b.face([p(a,r,h),p(a,s,z),p(c,s,z),p(c,r,h)],gold if r>1 else red)
            b.rod((0,0,2.47),p(a,1.28,2.047),.013,reed,4)
            b.rod((0,0,1.76),p(a,.636,2.253),.011,reed,4)
            b.face([p(a,1.24,2.08),p((a+c)*.5,1.25,1.94),p(c,1.24,2.08)],red)
    elif name=='bell':
        b.turn([(.305,-.75),(.321,-.715),(.27,-.65),(.246,-.57),(.219,-.245),(.18,-.17),(.08,-.12),(.045,-.04)],gold,seg,caps=False)
        for h,r in ((-.7,.312),(-.56,.255),(-.28,.235),(-.21,.226)):
            b.turn([(r,h-.011),(r,h+.011)],metal,seg,caps=False)
        b.turn([(.062,-.85),(.081,-.79),(.024,-.75),(.022,0)],metal,10)
        for i in range(12):
            a = tau*i/12
            b.turn([(.013,0),(.033,.03),(.007,.06)],gold,6,(.234*cos(a),.234*sin(a),-.433))
    elif name in ('krathong','oil_lamp','candle'):
        z = .09 if name=='krathong' else 0
        if name=='krathong':
            leaf = k.mat('LEAF_folded','#377640')
            b.turn([(.125,-.037),(.175,.044),(.155,.09)],leaf,18)
            for i in range(18):
                a = tau*i/18
                for r,h,m in ((.195,.17,leaf),(.123,.149,red),(.08,.128,gold)):
                    b.face([(s*cos(a+t),s*sin(a+t),v) for t,s,v in ((-.35,r*.65,.046),(0,r,h),(.35,r*.65,.046),(0,r*.55,.09))],m)
            for i in (-1,0,1): b.rod((i*.011,.034,.082),(i*.026,.046,.38),.004,timber,4)
        if name=='oil_lamp':
            b.turn([(.056,0),(.093,.04),(.109,.069),(.091,.078),(.056,.043)],k.mat('M_oil_clay','brick'),seg)
            z = .071
        else:
            b.turn([(.021,z),(.019,z+.133),(.01,z+.126)],k.mat('M_beeswax','#f8cd74'),10)
            z += .13
        b.turn([(.004,z),(.014,z+.027),(.002,z+.082)],ember,7)
    elif name=='crate':
        for i in range(4):
            b.block((0,(i-1.5)*.117,.032),(.68,.11,.055),timber)
            for s in (-1,1):
                b.block((0,s*.23,.102+.097*i),(.686,.031,.083),reed)
                b.block((s*.327,0,.102+.097*i),(.03,.426,.083),timber)
        for x in (-.29,.29):
            for y in (-.19,.19): b.block((x,y,.22),(.055,.051,.44),timber)
    elif name=='basket':
        b.turn([(.18,0),(.287,.345),(.269,.345),(.163,.024)],reed,seg)
        for j in range(9):
            r=.19+.013*j
            b.turn([(r,j*.042),(r,j*.042+.012)],timber,seg,caps=False)
        for j in range(20):
            a = j*tau/20
            b.rod((.19*cos(a),.19*sin(a),0),(.29*cos(a+.24),.29*sin(a+.24),.34),.009,reed,4)
    else:
        clay = k.mat('M_pottery','#ad5b39',.41)
        if name=='jar':
            b.turn([(.186,0),(.315,.16),(.367,.445),(.342,.57),(.208,.717),(.211,.76),(.226,.772),(.178,.79),(.155,.72),(.203,.41)],clay,seg)
            for h,r in ((.393,.365),(.441,.372),(.74,.219)):
                b.turn([(r,h-.007),(r,h+.007)],metal,seg,caps=False)
        else: b.turn([(.152,0),(.25,.312),(.275,.315),(.275,.369),(.228,.369),(.147,.042)],clay,seg)
    return b.build(name)


def place(name,loc,rot=0,scale=1,dense=False):
    """Linked instancing. A fresh() resets Blender datablocks, including the template cache."""
    tag = '_source_'+name+('_fine' if dense else '')
    src = bpy.data.objects.get(tag)
    if src is None:
        if name in FLORA: src = flora(name,dense)
        elif name in VEHICLES: src = vehicle(name,dense)
        elif name in LANTERNS+SMALL: src = _craft(name,dense)
        else: raise KeyError(name)
        for c in list(src.users_collection): c.objects.unlink(src)
        src.name = tag
    o = k.copy(src,loc,rot,scale,collection='Beauty' if dense else 'Scene')
    o.name = name
    return o


def lantern_string(a,b,n,dense=False):
    a,b = Vector(a),Vector(b)
    sag = min((a-b).length*.056,1.3)
    def p(t): return a.lerp(b,t)-Vector((0,0,4*sag*t*(1-t)))
    lights = []
    cord = Mesh()
    twine = k.mat('M_hemp','#52341c')
    for i in range(n+1):
        s,t = i/(n+1),(i+1)/(n+1)
        cord.rod(p(s),p(t),.009,twine,4,caps=False)
        if i<n: lights.append(place(LANTERNS[i%len(LANTERNS)],p(t),rot=i*2.4,dense=dense))
    return lights+[cord.build('Festoon','Beauty' if dense else 'Scene')]





_F_SEEDS = {
    'rain_tree': 31, 'dipterocarp': 43, 'frangipani': 59, 'banana': 61,
    'bamboo': 71, 'coconut_palm': 79, 'jackfruit': 83, 'shrub': 89,
    'reeds': 97, 'grass': 101, 'rock': 103, 'pot_plant': 107,
}


def _f_materials(name):
    bark = '#55402d' if name != 'bamboo' else '#76834a'
    return [
        k.mat('M_flora_bamboo' if name=='bamboo' else 'M_flora_bark', bark, rough=.9, detail='wood'),
        k.mat('LEAF_flora_dark', '#28472d', rough=.84, detail='leaf'),
        k.mat('LEAF_flora_sun', '#668143', rough=.8, detail='leaf'),
        k.mat('M_flora_earth', '#7a543b', rough=.94, detail='soil'),
        k.mat('M_frangipani_petals', '#f3ead5', rough=.72, detail='leaf'),
        k.mat('M_granite_fracture', '#625f59', rough=.93, detail='stone'),
    ]


def _f_basis(a, b):
    d = tuple(b[i] - a[i] for i in range(3))
    length = math.sqrt(sum(q*q for q in d)) or 1
    w = tuple(q/length for q in d)
    ref = (0, 0, 1) if abs(w[2]) < .86 else (1, 0, 0)
    u = (w[1]*ref[2]-w[2]*ref[1], w[2]*ref[0]-w[0]*ref[2], w[0]*ref[1]-w[1]*ref[0])
    ul = math.sqrt(sum(q*q for q in u)) or 1
    u = tuple(q/ul for q in u)
    v = (w[1]*u[2]-w[2]*u[1], w[2]*u[0]-w[0]*u[2], w[0]*u[1]-w[1]*u[0])
    return u, v


def _f_cylinder(vs, fs, mi, a, b, r0, r1, mat=0, sides=7):
    u, v = _f_basis(a, b); base = len(vs)
    for p, radius in ((a, r0), (b, r1)):
        for j in range(sides):
            ang = 2*math.pi*j/sides
            vs.append(tuple(p[i] + radius*(u[i]*math.cos(ang)+v[i]*math.sin(ang)) for i in range(3)))
    for j in range(sides):
        fs.append((base+j, base+(j+1)%sides, base+sides+(j+1)%sides, base+sides+j)); mi.append(mat)
    fs.extend((tuple(base+j for j in reversed(range(sides))), tuple(base+sides+j for j in range(sides))))
    mi.extend((mat, mat))


def _f_leaf(vs, fs, mi, p, length, width, yaw, tilt=0, mat=1):
    """A folded leaf card with a pointed silhouette (materials render both sides)."""
    base = len(vs); dx, dy = math.cos(yaw), math.sin(yaw)
    sx, sy = -dy, dx; rise = math.sin(tilt)*length; run = math.cos(tilt)*length
    pts = [
        p,
        (p[0]+dx*run*.46+sx*width, p[1]+dy*run*.46+sy*width, p[2]+rise*.46+.035),
        (p[0]+dx*run, p[1]+dy*run, p[2]+rise),
        (p[0]+dx*run*.46-sx*width, p[1]+dy*run*.46-sy*width, p[2]+rise*.46-.035),
    ]
    vs.extend(pts)
    fs.extend(((base, base+1, base+2), (base, base+2, base+3)))
    mi.extend((mat, mat))


def _f_ribbon_leaf(vs, fs, mi, p, length, width, yaw, droop, mat=1, segments=7):
    """A tapered, folded leaf following a rising then drooping arc."""
    base=len(vs); dx,dy=math.cos(yaw),math.sin(yaw); sx,sy=-dy,dx
    for q in range(segments+1):
        t=q/segments; run=length*t; z=length*(.20*t-droop*t*t)
        half=width*math.sin(math.pi*t)*(.76+.24*math.cos(t*math.pi*2))
        crease=.05*math.sin(math.pi*t)
        vs.extend(((p[0]+dx*run+sx*half,p[1]+dy*run+sy*half,p[2]+z+crease),
                   (p[0]+dx*run-sx*half,p[1]+dy*run-sy*half,p[2]+z-crease)))
    for q in range(segments):
        a=base+q*2; fs.extend(((a,a+1,a+3),(a,a+3,a+2))); mi.extend((mat,mat))


def _f_flower(vs, fs, mi, p, yaw):
    for j in range(5):
        a=yaw+j*2*math.pi/5
        _f_leaf(vs,fs,mi,p,.22,.085,a,.12,4)


def _f_tree(vs, fs, mi, rng, name, dense):
    spec = {
        'rain_tree': (11.5, .62, 6.8, 1.25, 18),
        'dipterocarp': (17.0, .58, 4.4, .85, 15),
        'frangipani': (5.0, .32, 3.4, .72, 11),
        'jackfruit': (8.0, .48, 4.1, .72, 14),
    }
    h, radius, crown, leaf_len, branches = spec[name]
    lean = (rng.uniform(-.22, .22), rng.uniform(-.18, .18))
    trunk_top = (lean[0], lean[1], h*.60)
    _f_cylinder(vs, fs, mi, (0, 0, 0), trunk_top, radius, radius*.48, sides=9)
    tips = []
    for j in range(branches):
        ring = j % 4; ang = j*2.399 + rng.uniform(-.18, .18)
        start_z = h*(.35 + .075*ring)
        start = (lean[0]*start_z/(h*.60), lean[1]*start_z/(h*.60), start_z)
        reach = crown*rng.uniform(.54, 1.0) * (1.25 if name == 'rain_tree' else 1)
        tip = (start[0]+math.cos(ang)*reach, start[1]+math.sin(ang)*reach,
               h*rng.uniform(.72, 1.03) + (reach*.08 if name == 'dipterocarp' else 0))
        elbow = ((start[0]+tip[0])*.52, (start[1]+tip[1])*.52,
                 max(start[2], tip[2]-.6)+rng.uniform(.1, .7))
        br = radius*rng.uniform(.12, .24)
        _f_cylinder(vs, fs, mi, start, elbow, br, br*.7, sides=6)
        _f_cylinder(vs, fs, mi, elbow, tip, br*.7, br*.18, sides=5)
        for side in (-1,1):
            sa=ang+side*rng.uniform(.55,.95)
            st=(elbow[0]+math.cos(sa)*reach*.28,elbow[1]+math.sin(sa)*reach*.28,elbow[2]+rng.uniform(.05,.45))
            _f_cylinder(vs,fs,mi,elbow,st,br*.34,br*.07,0,5)
        tips.append((tip, ang))
    # Each branch ends in a woody fan.  Leaves originate along those twigs,
    # rather than hovering in an abstract crown volume.
    twig_count = 10 if dense else 5
    leaves_per = (17 if dense else 8) if name != 'frangipani' else (13 if dense else 7)
    for tip, heading in tips:
        for tw in range(twig_count):
            a=heading+rng.uniform(-2.35,2.35); reach=crown*rng.uniform(.20,.44)
            end=(tip[0]+math.cos(a)*reach,tip[1]+math.sin(a)*reach,tip[2]+rng.uniform(-.55,.85))
            mid=((tip[0]+end[0])*.5,(tip[1]+end[1])*.5,max(tip[2],end[2])+.12)
            _f_cylinder(vs,fs,mi,tip,mid,.045,.023,0,5)
            _f_cylinder(vs,fs,mi,mid,end,.023,.007,0,5)
            for q in range(leaves_per):
                t=(q+.35)/leaves_per
                p=(mid[0]+(end[0]-mid[0])*t,mid[1]+(end[1]-mid[1])*t,mid[2]+(end[2]-mid[2])*t)
                aa=a+(-1 if q%2 else 1)*rng.uniform(.35,1.05)
                ln=leaf_len*rng.uniform(.55,1.03); wd=ln*(.19 if name=='frangipani' else .26)
                _f_leaf(vs,fs,mi,p,ln,wd,aa,rng.uniform(-.24,.28),2 if q%6==0 else 1)
            if name=='frangipani' and tw%2==0: _f_flower(vs,fs,mi,end,a)
    if name == 'jackfruit':
        # Small, unmistakable fruit directly on trunk and main boughs.
        for j in range(5):
            z = h*(.24+j*.07); a = j*2.1
            _f_ellipsoid(vs, fs, mi, (math.cos(a)*radius*.72, math.sin(a)*radius*.72, z), (.22, .18, .36), 2, 7, 4)


def _f_ellipsoid(vs, fs, mi, p, scale, mat, seg=8, rings=5):
    base = len(vs)
    for r in range(rings+1):
        phi = math.pi*r/rings
        for j in range(seg):
            a = 2*math.pi*j/seg
            vs.append((p[0]+scale[0]*math.sin(phi)*math.cos(a), p[1]+scale[1]*math.sin(phi)*math.sin(a), p[2]+scale[2]*math.cos(phi)))
    for r in range(rings):
        for j in range(seg):
            fs.append((base+r*seg+j, base+r*seg+(j+1)%seg, base+(r+1)*seg+(j+1)%seg, base+(r+1)*seg+j)); mi.append(mat)


def _f_banana(vs, fs, mi, rng, dense):
    for stem in range(4 if dense else 3):
        x, y = rng.uniform(-.65, .65), rng.uniform(-.65, .65); h = rng.uniform(3.8, 5.6)
        _f_cylinder(vs, fs, mi, (x, y, 0), (x+rng.uniform(-.15,.15), y+rng.uniform(-.15,.15), h), .22, .11, 2, 8)
        for j in range(9):
            a = j*2.399; p = (x, y, h-rng.uniform(0,.22))
            _f_ribbon_leaf(vs,fs,mi,p,rng.uniform(2.0,3.2),rng.uniform(.42,.65),a,rng.uniform(.12,.28),2 if j%4==0 else 1,8)


def _f_bamboo(vs, fs, mi, rng, dense):
    for stem in range(12 if dense else 8):
        a = rng.random()*2*math.pi; rad = rng.uniform(.08, .75); h = rng.uniform(5.5, 9.5)
        x, y = math.cos(a)*rad, math.sin(a)*rad; tx, ty = x+rng.uniform(-.5,.5), y+rng.uniform(-.5,.5)
        sections = 7
        for q in range(sections):
            p0=(x+(tx-x)*q/sections,y+(ty-y)*q/sections,h*q/sections)
            p1=(x+(tx-x)*(q+1)/sections,y+(ty-y)*(q+1)/sections,h*(q+1)/sections)
            _f_cylinder(vs, fs, mi, p0,p1,.07,.064,0,6)
        for q in range(3, 7):
            z=h*q/7; heading=a + (-1 if q%2 else 1)*1.3
            for j in range(3): _f_leaf(vs, fs, mi, (x+(tx-x)*q/7,y+(ty-y)*q/7,z), .65,.10,heading+j*.45,rng.uniform(-.2,.25), 1+j%2)


def _f_palm(vs, fs, mi, rng, dense):
    h=10.5; last=(0,0,0)
    for q in range(7):
        nxt=(math.sin(q*.5)*.16, math.cos(q*.43)*.12, h*(q+1)/7)
        _f_cylinder(vs,fs,mi,last,nxt,.34-q*.022,.31-q*.025,0,8); last=nxt
    fronds=14 if dense else 11
    for j in range(fronds):
        a=2*math.pi*j/fronds; ln=rng.uniform(3.3,4.6)
        # Narrow rachis and 26 distinct pinnae create the coconut's lacy edge.
        end=(last[0]+math.cos(a)*ln,last[1]+math.sin(a)*ln,last[2]-ln*.28)
        _f_cylinder(vs,fs,mi,last,end,.035,.008,0,5)
        for q in range(1,14):
            t=q/14; p=(last[0]+(end[0]-last[0])*t,last[1]+(end[1]-last[1])*t,last[2]+(end[2]-last[2])*t)
            for side in (-1,1):
                aa=a+side*1.18
                _f_leaf(vs,fs,mi,p,.66*(1-.35*t),.055,aa,-.18,2 if (q+j)%7==0 else 1)
    for j in range(5):
        a=j*2.399; _f_ellipsoid(vs,fs,mi,(last[0]+math.cos(a)*.38,last[1]+math.sin(a)*.38,last[2]-.35),(.18,.18,.22),3,7,3)


def _f_rock(vs, fs, mi, rng, dense):
    """Low fractured granite with irregular rings and intentionally hard facets."""
    seg=13; tiers=((0,.78),(.16,1.04),(.48,.92),(.78,.58))
    base=len(vs)
    for tier,(z,rad) in enumerate(tiers):
        cx=(tier-1)*.035; cy=math.sin(tier*1.7)*.045
        for j in range(seg):
            a=2*math.pi*j/seg
            # Alternating fractures interrupt the otherwise rounded silhouette.
            chip=.74 if (j+tier*3)%11==0 else 1
            rr=rad*chip*rng.uniform(.88,1.12)
            vs.append((cx+math.cos(a)*rr,cy+math.sin(a)*rr*.72,z+rng.uniform(-.035,.035)))
    top=len(vs); vs.append((-.08,.05,.95))
    bottom=len(vs); vs.append((.02,-.01,-.03))
    for tier in range(len(tiers)-1):
        for j in range(seg):
            a=base+tier*seg+j; b=base+tier*seg+(j+1)%seg
            c=base+(tier+1)*seg+(j+1)%seg; d=base+(tier+1)*seg+j
            # Split quads on alternating diagonals for a fractured surface.
            if (j+tier)%2: fs.extend(((a,b,d),(b,c,d)))
            else: fs.extend(((a,b,c),(a,c,d)))
            mi.extend((5,5))
    for j in range(seg):
        fs.append((base+(len(tiers)-1)*seg+j,base+(len(tiers)-1)*seg+(j+1)%seg,top)); mi.append(5)
        fs.append((base+(j+1)%seg,base+j,bottom)); mi.append(5)


def _f_clump(vs, fs, mi, rng, name, dense):
    if name == 'rock':
        _f_rock(vs,fs,mi,rng,dense); return
    if name == 'pot_plant':
        _f_cylinder(vs,fs,mi,(0,0,0),(0,0,.72),.42,.52,3,10)
        _f_cylinder(vs,fs,mi,(0,0,.67),(0,0,.82),.57,.57,3,10)
        origin=(0,0,.79); count=18 if dense else 12; length=1.25
    elif name == 'shrub': origin=(0,0,0); count=36 if dense else 22; length=1.1
    else: origin=(0,0,0); count=(42 if dense else 24) if name=='grass' else (32 if dense else 20); length=1.5 if name=='reeds' else .72
    for j in range(count):
        a=rng.random()*2*math.pi; rad=rng.uniform(0,.65 if name=='shrub' else .35)
        p=(origin[0]+math.cos(a)*rad,origin[1]+math.sin(a)*rad,origin[2])
        if name in ('reeds','grass'):
            _f_leaf(vs,fs,mi,p,length*rng.uniform(.65,1.15),.035 if name=='reeds' else .055,a,rng.uniform(.65,1.1),1 if j%4 else 2)
        else:
            tip=(p[0]+math.cos(a)*rng.uniform(.25,.75),p[1]+math.sin(a)*rng.uniform(.25,.75),p[2]+rng.uniform(.65,1.45))
            _f_cylinder(vs,fs,mi,p,tip,.025,.008,0,5)
            for q in range(3): _f_leaf(vs,fs,mi,tip,.34,.09,a+q*2.1,rng.uniform(-.1,.35),1 if (j+q)%4 else 2)


def flora(name, dense=False):
    """Build one grounded flora/rock prototype as a single mesh object."""
    if name not in _F_SEEDS:
        raise ValueError('unknown flora prop: '+name)
    rng=random.Random(_F_SEEDS[name] + (1000 if dense else 0)); vs=[]; fs=[]; mi=[]
    if name in ('rain_tree','dipterocarp','frangipani','jackfruit'):
        _f_tree(vs,fs,mi,rng,name,dense)
    elif name == 'banana': _f_banana(vs,fs,mi,rng,dense)
    elif name == 'bamboo': _f_bamboo(vs,fs,mi,rng,dense)
    elif name == 'coconut_palm': _f_palm(vs,fs,mi,rng,dense)
    else: _f_clump(vs,fs,mi,rng,name,dense)
    all_materials=_f_materials(name)
    used=sorted(set(mi)); remap={old:new for new,old in enumerate(used)}
    mi=[remap[q] for q in mi]; materials=[all_materials[q] for q in used]
    return k.obj(('Beauty_' if dense else '')+'Flora_'+name, vs, (fs,mi), materials,
                 collection='Beauty' if dense else 'Scene', smooth=False)





def _v_add_box(v, f, mi, centre, size, material):
    """Append a cuboid and its material indices to raw mesh buffers."""
    x, y, z = centre
    sx, sy, sz = (q * .5 for q in size)
    n = len(v)
    v.extend((
        (x-sx, y-sy, z-sz), (x+sx, y-sy, z-sz),
        (x+sx, y+sy, z-sz), (x-sx, y+sy, z-sz),
        (x-sx, y-sy, z+sz), (x+sx, y-sy, z+sz),
        (x+sx, y+sy, z+sz), (x-sx, y+sy, z+sz),
    ))
    f.extend((
        (n, n+3, n+2, n+1), (n+4, n+5, n+6, n+7),
        (n, n+1, n+5, n+4), (n+1, n+2, n+6, n+5),
        (n+2, n+3, n+7, n+6), (n+3, n, n+4, n+7),
    ))
    mi.extend((material,) * 6)


def _v_add_rounded_box(v, f, mi, centre, size, radius, material, seg=3):
    """Append a compact rounded cuboid with bevelled silhouettes."""
    cx, cy, cz = centre
    hx, hy, hz = (q*.5 for q in size)
    r = min(radius, hx*.48, hy*.48, hz*.48)
    ring = []
    for ox, oy, start in ((hx-r, hy-r, 0), (-hx+r, hy-r, math.pi/2),
                           (-hx+r, -hy+r, math.pi), (hx-r, -hy+r, 3*math.pi/2)):
        for j in range(seg+1):
            a = start + j*(math.pi/2)/seg
            ring.append((ox+r*math.cos(a), oy+r*math.sin(a)))
    n, count = len(v), len(ring)
    # Contracted end rings make a visible bevel around the top and bottom.
    for z, shrink in ((-hz, r), (-hz+r, 0), (hz-r, 0), (hz, r)):
        for x, y in ring:
            sx = x-math.copysign(min(abs(x), shrink), x) if shrink else x
            sy = y-math.copysign(min(abs(y), shrink), y) if shrink else y
            v.append((cx+sx, cy+sy, cz+z))
    for layer in range(3):
        a = n + layer*count; b = a+count
        for j in range(count):
            q = (j+1) % count
            f.append((a+j, a+q, b+q, b+j)); mi.append(material)
    f.extend((tuple(n+j for j in reversed(range(count))),
              tuple(n+3*count+j for j in range(count))))
    mi.extend((material, material))


def _v_add_sloped_slab(v, f, mi, width, y_bottom, y_top, z_bottom, z_top, thickness, material):
    """Append a thin front-facing slab whose top leans along Y."""
    n = len(v); h = thickness*.5
    v.extend(((-width/2, y_bottom-h, z_bottom), (width/2, y_bottom-h, z_bottom),
              (-width/2, y_top-h, z_top), (width/2, y_top-h, z_top),
              (-width/2, y_bottom+h, z_bottom), (width/2, y_bottom+h, z_bottom),
              (-width/2, y_top+h, z_top), (width/2, y_top+h, z_top)))
    f.extend(((n,n+2,n+3,n+1), (n+4,n+5,n+7,n+6), (n,n+1,n+5,n+4),
              (n+2,n+6,n+7,n+3), (n,n+4,n+6,n+2), (n+1,n+3,n+7,n+5)))
    mi.extend((material,)*6)


def _v_add_wedge(v, f, mi, y0, y1, z0, z1, half0, half1, material):
    """Append a tapered rectangular prism, useful for hulls and vehicle noses."""
    n = len(v)
    v.extend((
        (-half0, y0, z0), (half0, y0, z0), (-half1, y1, z0), (half1, y1, z0),
        (-half0, y0, z1), (half0, y0, z1), (-half1, y1, z1), (half1, y1, z1),
    ))
    f.extend(((n, n+1, n+3, n+2), (n+4, n+6, n+7, n+5),
              (n, n+4, n+5, n+1), (n+2, n+3, n+7, n+6),
              (n, n+2, n+6, n+4), (n+1, n+5, n+7, n+3)))
    mi.extend((material,) * 6)


def _v_add_cylinder(v, f, mi, centre, radius, length, material, axis='x', seg=12):
    """Append a capped cylinder along one principal axis."""
    n = len(v)
    cx, cy, cz = centre
    for side in (-.5, .5):
        for i in range(seg):
            a = math.tau * i / seg
            p, q = radius * math.cos(a), radius * math.sin(a)
            if axis == 'x': v.append((cx + side*length, cy + p, cz + q))
            elif axis == 'y': v.append((cx + p, cy + side*length, cz + q))
            else: v.append((cx + p, cy + q, cz + side*length))
    for i in range(seg):
        j = (i + 1) % seg
        f.append((n+i, n+j, n+seg+j, n+seg+i)); mi.append(material)
    f.extend((tuple(n+i for i in reversed(range(seg))),
              tuple(n+seg+i for i in range(seg))))
    mi.extend((material, material))


def _v_add_rail(v, f, mi, a, b, radius, material, seg=8):
    """Append a cylinder between arbitrary endpoints."""
    ax, ay, az = a; bx, by, bz = b
    dx, dy, dz = bx-ax, by-ay, bz-az
    length = math.sqrt(dx*dx + dy*dy + dz*dz)
    if length < 1e-6:
        return
    ux, uy, uz = dx/length, dy/length, dz/length
    # Stable orthonormal pair around the rail direction.
    if abs(uz) < .9:
        vx, vy, vz = -uy, ux, 0.
    else:
        vx, vy, vz = 0., -uz, uy
    vl = math.sqrt(vx*vx + vy*vy + vz*vz)
    vx, vy, vz = vx/vl, vy/vl, vz/vl
    wx, wy, wz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx
    n = len(v)
    for px, py, pz in (a, b):
        for i in range(seg):
            ang = math.tau*i/seg; c, s = math.cos(ang)*radius, math.sin(ang)*radius
            v.append((px+vx*c+wx*s, py+vy*c+wy*s, pz+vz*c+wz*s))
    for i in range(seg):
        j = (i+1) % seg
        f.append((n+i, n+j, n+seg+j, n+seg+i)); mi.append(material)
    f.extend((tuple(n+i for i in reversed(range(seg))), tuple(n+seg+i for i in range(seg))))
    mi.extend((material, material))


def _v_materials():
    return [
        k.mat('M_vehicle_red', 'red_truck', rough=.46, detail='metal'),
        k.mat('M_vehicle_dark', '#17191a', rough=.36, detail='metal'),
        k.mat('M_vehicle_chrome', '#aab4b4', rough=.2, metal=.85, detail='metal'),
        k.mat('M_vehicle_glass', '#213946', rough=.16, detail='none'),
        k.mat('M_vehicle_wood', 'teak', rough=.7, detail='wood'),
        k.mat('M_vehicle_canvas', '#d8ccb0', rough=.82, detail='cloth'),
        k.mat('GLOW_vehicle_lamp', '#ffd08a', rough=.25, glow=5., detail='none'),
    ]


def _v_red_truck(v, f, mi, dense):
    # Rounded chassis, low pickup bed and a separate cab leave the passenger
    # compartment visibly open.  Benches can be seen through both sides/rear.
    _v_add_rounded_box(v, f, mi, (0, -.05, .47), (1.72, 3.92, .22), .08, 1)
    _v_add_rounded_box(v, f, mi, (0, -.79, .80), (1.84, 2.78, .66), .10, 0)
    _v_add_rounded_box(v, f, mi, (0, .57, 1.54), (1.80, 1.02, 1.18), .12, 0)
    # Bonnet tapers towards the grille. Chrome ridge makes its angle legible.
    _v_add_wedge(v, f, mi, .78, 2.12, .58, 1.15, .88, .68, 0)
    _v_add_rail(v, f, mi, (0, .83, 1.17), (0, 2.04, 1.18), .018, 2, 8)
    _v_add_rounded_box(v, f, mi, (0, .57, 2.13), (1.88, 1.10, .16), .06, 0)
    # Sloped windscreen is seated into the cab, with a central divider and seal.
    _v_add_sloped_slab(v, f, mi, 1.47, 1.177, 1.103, 1.38, 2.012, .035, 3)
    for x in (-.739, .739):
        _v_add_rail(v, f, mi, (x, 1.183, 1.38), (x, 1.108, 2.01), .025, 1)
    _v_add_rail(v, f, mi, (0, 1.197, 1.38), (0, 1.121, 2.012), .018, 2)
    for z,y in ((1.38,1.18),(2.012,1.107)):
        _v_add_rail(v, f, mi, (-.74,y,z), (.74,y,z), .026, 2, 8)
    _v_add_box(v, f, mi,(0,1.12,1.307),(1.56,.148,.14),0)
    for side in (-1,1):
        _v_add_box(v, f, mi,(.744*side,1.09,1.69),(.068,.159,.672),0)
    # Cab side windows and lower chrome belt line.
    for x in (-.905, .905):
        _v_add_box(v, f, mi, (x, .59, 1.68), (.025, .58, .45), 3)
        _v_add_rail(v, f, mi, (x, .12, 1.37), (x, .98, 1.37), .022, 2)
        _v_add_rail(v, f, mi, (x, .30, 1.46), (x, .48, 1.46), .014, 2, 6)
    for x in (-.34, .34):
        _v_add_rail(v, f, mi, (x, 1.198, 1.43), (x*.42, 1.165, 1.708), .010, 1, 6)
    # Songthaew canopy and stanchions. Rack coordinates remain frozen.
    _v_add_rounded_box(v, f, mi, (0, -.87, 2.18), (1.92, 2.72, .14), .055, 5)
    for x in (-.86, .86):
        for y in (-2.03, -1.12, -.20):
            _v_add_rail(v, f, mi, (x, y, 1.10), (x, y, 2.14), .035, 2, 10)
        _v_add_rail(v, f, mi, (x, -2.03, 2.10), (x, .18, 2.10), .030, 2)
        _v_add_rail(v, f, mi, (x, -2.03, 1.13), (x, .18, 1.13), .025, 2)
    # The rear stays open; only a slim safety rail frames the entry.
    for x in (-.72, .72):
        _v_add_rail(v, f, mi, (x, -2.10, 1.13), (x, -2.10, 1.64), .030, 2)
    _v_add_rail(v, f, mi, (-.72, -2.10, 1.64), (.72, -2.10, 1.64), .030, 2)
    for x in (-.58, .58):
        _v_add_rounded_box(v, f, mi, (x, -.92, 1.14), (.34, 2.18, .13), .035, 4)
        _v_add_rounded_box(v, f, mi, (x, -.92, 1.42), (.12, 2.18, .45), .030, 4)
    # Wheels and bright hubs. Contact plane is exactly z=0.
    for x in (-.91, .91):
        for y in (-1.38, 1.39):
            _v_add_cylinder(v, f, mi, (x, y, .44), .44, .24, 1, 'x', 32)
            _v_add_cylinder(v, f, mi, (x*1.015, y, .44), .19, .258, 2, 'x', 16)
            # Six exposed hub studs add scale and catch highlights.
            outer = x + math.copysign(.142, x)
            for j in range(6):
                a = math.tau*j/6
                _v_add_cylinder(v, f, mi, (outer, y+.105*math.cos(a), .44+.105*math.sin(a)),
                                .026, .035, 2, 'x', 8)
    # Bumpers, grille bars, mirrors, handles and shaped headlamp bezels.
    _v_add_rounded_box(v, f, mi, (0, 2.17, .56), (1.55, .14, .16), .05, 2)
    _v_add_rounded_box(v, f, mi, (0, 2.135, .91), (1.18, .055, .27), .035, 1)
    for z in (.83, .91, .99):
        _v_add_rail(v, f, mi, (-.50, 2.17, z), (.50, 2.17, z), .012, 2, 6)
    for x in (-.57, .57):
        _v_add_cylinder(v, f, mi, (x, 2.17, 1.04), .15, .055, 2, 'y', 20)
        _v_add_cylinder(v, f, mi, (x, 2.205, 1.04), .115, .04, 6, 'y', 20)
    for x in (-1.04, 1.04):
        _v_add_rail(v, f, mi, (x*.88, 1.02, 1.78), (x, 1.24, 1.93), .025, 2)
        _v_add_cylinder(v, f, mi, (x, 1.24, 1.93), .10, .04, 2, 'x', 10)
    # Footsteps and chrome rub rails attach to the sill and bed.
    for x in (-1.02, 1.02):
        _v_add_rail(v, f, mi, (x, -2.04, .58), (x, 1.04, .58), .045, 2, 10)
        for y in (-1.92, -.22, .72):
            _v_add_rail(v, f, mi, (x*.88, y, .58), (x, y, .58), .025, 2, 8)
        _v_add_rail(v, f, mi, (x*.93, -1.98, 1.02), (x*.93, .08, 1.02), .022, 2, 8)
    # Rear lamp clusters and tailgate hardware.
    for x in (-.69, .69):
        _v_add_rounded_box(v, f, mi, (x, -2.205, .75), (.25, .055, .34), .035, 1)
        _v_add_cylinder(v, f, mi, (x, -2.24, .82), .075, .035, 6, 'y', 12)
        _v_add_cylinder(v, f, mi, (x, -2.24, .67), .055, .035, 5, 'y', 12)
    _v_add_rail(v, f, mi, (-.42, -2.20, .98), (.42, -2.20, .98), .022, 2)
    # Roof rack footprint: x +/-0.78, y -1.92..0.98, z 2.40..2.55.
    for x in (-.78, .78):
        _v_add_rail(v, f, mi, (x, -1.92, 2.40), (x, .98, 2.40), .032, 2)
        for y in (-1.92, .98):
            _v_add_rail(v, f, mi, (x, y, 2.24), (x, y, 2.55), .032, 2)
    for y in (-1.92, -.95, .02, .98):
        _v_add_rail(v, f, mi, (-.78, y, 2.40), (.78, y, 2.40), .030, 2)
    if dense:
        for y in (-1.60, -1.28, -.63, -.31, .34, .66):
            _v_add_rail(v, f, mi, (-.76, y, 2.40), (.76, y, 2.40), .018, 2, 6)
        # Fine canopy lashing eyes and door handles are picture-only detail.
        for x in (-.54, 0., .54):
            _v_add_rounded_box(v, f, mi, (x, -2.225, .90), (.06, .025, .34), .01, 2, 2)


def _v_tuk_tuk(v, f, mi, dense):
    # Compact three-wheel silhouette, open passenger sides and canvas canopy.
    _v_add_rounded_box(v, f, mi, (0, -.08, .35), (1.42, 2.64, .24), .07, 1)
    _v_add_wedge(v, f, mi, .55, 1.42, .35, .92, .70, .36, 0)
    _v_add_rounded_box(v, f, mi, (0, -.62, .78), (1.42, 1.42, .52), .09, 0)
    _v_add_rounded_box(v, f, mi, (0, -.54, 1.93), (1.48, 1.72, .14), .05, 5)
    _v_add_sloped_slab(v, f, mi, 1.25, .42, .32, 1.12, 1.77, .025, 3)
    _v_add_rounded_box(v, f, mi, (0, -.90, .82), (1.08, .42, .15), .035, 4)
    _v_add_rounded_box(v, f, mi, (0, -1.38, 1.12), (1.18, .08, 1.05), .025, 1)
    # Three wheels, with narrow central front fork.
    for x, y in ((-.72, -.78), (.72, -.78), (0, 1.10)):
        width = .20 if x else .25
        _v_add_cylinder(v, f, mi, (x, y, .34), .34, width, 1, 'x', 16)
        _v_add_cylinder(v, f, mi, (x, y, .34), .13, width+.02, 2, 'x', 10)
    for x in (-.65, .65):
        _v_add_rail(v, f, mi, (x, -.98, .95), (x, -.98, 1.92), .035, 2)
        _v_add_rail(v, f, mi, (x, .31, 1.02), (x, .31, 1.92), .035, 2)
        _v_add_rail(v, f, mi, (x, -.98, 1.89), (x, .31, 1.89), .028, 2)
    _v_add_rail(v, f, mi, (-.65, .31, 1.92), (.65, .31, 1.92), .035, 2)
    # Front fork, handlebars, mudguard and lamp are physically connected.
    _v_add_rail(v, f, mi, (0, 1.08, .36), (0, .75, 1.28), .040, 2, 10)
    _v_add_rail(v, f, mi, (-.38, .72, 1.31), (.38, .72, 1.31), .030, 2, 10)
    _v_add_rail(v, f, mi, (-.43, 1.08, .68), (.43, 1.08, .68), .028, 0, 10)
    for x in (-.39, .39):
        _v_add_cylinder(v, f, mi, (x, 1.43, .77), .11, .04, 6, 'y', 14)
    _v_add_cylinder(v, f, mi, (0, 1.44, .95), .15, .06, 2, 'y', 18)
    _v_add_cylinder(v, f, mi, (0, 1.485, .95), .115, .035, 6, 'y', 18)
    # Passenger step and rear lamps.
    for x in (-.76, .76):
        _v_add_rail(v, f, mi, (x, -1.32, .42), (x, -.48, .42), .035, 2, 8)
    for x in (-.43, .43):
        _v_add_cylinder(v, f, mi, (x, -1.43, .66), .065, .035, 6, 'y', 10)
    if dense:
        _v_add_rail(v, f, mi, (-.45, .63, 1.25), (.45, .63, 1.25), .025, 2)
        _v_add_rail(v, f, mi, (0, .63, 1.25), (0, .95, .72), .025, 2)


def _v_longboat(v, f, mi, dense):
    # Faceted teak hull. The gunwales are at waterline +0.62, keel at -0.58.
    stations = [(-3.8, .08, .02), (-3.15, .52, -.28), (-1.7, .76, -.53),
                (0., .84, -.58), (1.7, .72, -.50), (3.1, .43, -.24), (3.85, .04, .03)]
    n0 = len(v)
    for y, half, keel in stations:
        v.extend(((-half, y, .58), (-half*.86, y, .10), (0, y, keel),
                  (half*.86, y, .10), (half, y, .58)))
    for s in range(len(stations)-1):
        for j in range(4):
            f.append((n0+s*5+j, n0+(s+1)*5+j, n0+(s+1)*5+j+1, n0+s*5+j+1)); mi.append(4)
    # Close the pointed bow/stern and make a dark inner floor.
    f.extend(((n0, n0+1, n0+2, n0+3, n0+4),
              tuple(n0+(len(stations)-1)*5+j for j in reversed(range(5)))))
    mi.extend((4, 4))
    _v_add_box(v, f, mi, (0, -.05, .25), (1.03, 5.28, .11), 1)
    # Gunwales and transverse seats give the boat a readable construction.
    for x in (-.80, .80):
        _v_add_rail(v, f, mi, (x*.12, -3.68, .60), (x, 0, .66), .055, 4, 8)
        _v_add_rail(v, f, mi, (x, 0, .66), (x*.10, 3.70, .60), .055, 4, 8)
    for y, width in ((-2.45, 1.15), (-1.25, 1.42), (0, 1.50), (1.25, 1.34), (2.40, 1.02)):
        _v_add_rounded_box(v, f, mi, (0, y, .54), (width, .20, .12), .025, 4, 2)
    # Long-tail engine and shaft identify a northern Thai river boat.
    _v_add_rounded_box(v, f, mi, (.34, -2.75, .79), (.55, .72, .43), .06, 1)
    _v_add_cylinder(v, f, mi, (.34, -2.76, 1.02), .12, .47, 2, 'x', 14)
    _v_add_rail(v, f, mi, (.38, -3.05, .72), (.40, -4.62, .13), .045, 2, 8)
    _v_add_rail(v, f, mi, (.34, -2.52, .93), (-.36, -1.95, 1.08), .026, 2, 8)
    # Two-bladed propeller at the shaft tip and mooring cleats at both ends.
    _v_add_rail(v, f, mi, (.18, -4.66, -.02), (.62, -4.58, .28), .040, 2, 8)
    _v_add_rail(v, f, mi, (.59, -4.68, -.03), (.21, -4.56, .29), .040, 2, 8)
    for y in (-3.15, 3.10):
        _v_add_rail(v, f, mi, (-.22, y, .70), (.22, y, .70), .035, 2, 8)
        _v_add_rail(v, f, mi, (-.16, y, .62), (-.16, y, .72), .030, 2, 8)
        _v_add_rail(v, f, mi, (.16, y, .62), (.16, y, .72), .030, 2, 8)
    # A shipped oar lies along the starboard gunwale, tied at two seats.
    _v_add_rail(v, f, mi, (.62, -1.80, .78), (.52, 2.55, .78), .030, 4, 10)
    _v_add_box(v, f, mi, (.50, 2.78, .78), (.23, .62, .055), 4)
    if dense:
        for y in (-1.85, -.65, .65, 1.85):
            _v_add_rail(v, f, mi, (-.60, y, .12), (.60, y, .12), .018, 2, 6)


def vehicle(name, dense=False):
    """Build and return one linked-copy-friendly vehicle mesh."""
    verts, faces, indices = [], [], []
    if name == 'red_truck':
        _v_red_truck(verts, faces, indices, dense)
    elif name == 'tuk_tuk':
        _v_tuk_tuk(verts, faces, indices, dense)
    elif name == 'longboat':
        _v_longboat(verts, faces, indices, dense)
    else:
        raise KeyError('unknown vehicle: ' + name)
    # Compact the material table per asset. This keeps the longboat and tuk-tuk
    # from carrying shader slots used only by the red truck.
    used = sorted(set(indices))
    remap = {old: new for new, old in enumerate(used)}
    all_materials = _v_materials()
    materials = [all_materials[i] for i in used]
    indices = [remap[i] for i in indices]
    obj = k.obj('PROP_' + name, verts, (faces, indices), materials, smooth=False)
    obj['prop'] = name
    obj['dense'] = bool(dense)
    return obj
