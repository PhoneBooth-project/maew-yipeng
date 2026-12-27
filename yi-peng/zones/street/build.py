"""Ratchadamnoen Sunday market. Run via blender -b --factory-startup --python build.py.

After --, 'look <name> <view>' builds a quick proof, 'card <number>' photographs
the finished file. The default writes the game scene and the native file.
"""
import sys
import json
import math
import random
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1]/'lib')]
import kit
import props
from temples import temples
from life import shoppers, sleeper
from geometry import Frame, circle, tau
from houses import houses, _clip_polygon
from goods import goods

PI = math.pi
INK = 'wood:#33201d'
BAMBOO = 'wood:#ae7a3f'
BRONZE = 'metal:#624330'
SILK = ['#b64531','#da7738','#276465','#344a66','#e4b362','#a02d46','#74744e','#d3ae84']
PAPERS = ['#ffdc96','#ff7c1a','#ff536a','#fa2310']
SIGNS = dict(noodle='ข้าวซอย', sausage='ไส้อั่ว', umbrella='ร่มบ่อสร้าง', cotton='ผ้าฝ้ายพื้นเมือง',
             roti='โรตี', tea='ชาเย็น', massage='นวดแผนไทย')
PROTOS = {}
CHECKS = {}
RNG = random.Random(981102)
ROAD = [(-133.7,12.6),(-122.5,12.5),(-109.5,11.3),(69.7,-8.1),(111.6,-11.3),(119.8,-11.9),(153.8,-14.5)]


def lane(x):
    for (a,b),(u,v) in zip(ROAD,ROAD[1:]):
        if x <= u:
            return b+(v-b)*(x-a)/(u-a), math.atan2(v-b,u-a)
    raise ValueError(x)


def row(frame, x, side=1, offset=0, z=0):
    y,angle = lane(x)
    return frame.sub(x,y,z,angle+(PI if side<0 else 0)).sub(0,offset,0)


def point(x, offset=0, z=.6):
    return row(Frame(), x, 1, offset, z).origin


def light(where, energy, color='#ffac63', radius=.41):
    d = bpy.data.lights.new('Lantern spill', 'POINT')
    d.energy, d.color, d.shadow_soft_size = energy, kit.lin(color), radius
    o = bpy.data.objects.new('Lantern spill', d)
    o.location = where
    kit.coll('Beauty').objects.link(o)
    return o


WORDS = json.loads((HERE/'lib/signs.json').read_text())
BOARDS = {}


def label(f, word, center, h):
    # Use the shared shaper's zone-local Sarabun outlines with the shared Blender sign tool.
    m = kit.mat('GLOW_script','#ffedc8',glow=.97)
    x,y,z = center
    glyphs=WORDS[word]
    ys=[sy for contour in glyphs['contours'] for sx,sy in contour]
    h=min(h, (4.36 if h>.5 else 1.91)/glyphs['width'])
    loc,rot = f.xyz((x,y,z-(max(ys)+min(ys))*.5*h)), (PI/2,0,f.a)
    if word in BOARDS:
        kit.copy(BOARDS[word][0],loc,rot)
    else:
        root=kit.WORLD
        try:
            kit.WORLD=HERE
            lettering=kit.sign(word,h,m,loc,rot,0)
        finally:
            kit.WORLD=root
        BOARDS[word]=(lettering,h,(max(ys)+min(ys))*.5*h)


def sign_proofs():
    # Three linked game signs per plate, using the exact mesh, colour and dimensions.
    kit.stage('dusk')
    for j,words in enumerate([('ข้าวซอย','ไส้อั่ว','ชาเย็น'),('ผ้าฝ้ายพื้นเมือง','ร่มบ่อสร้าง','นวดแผนไทย'),
                              ('โรตี','ร้านโคมยายสาย','ไส้อั่ว')]):
        f=Frame().sub(j*11,80,1.8)
        f.box('wood:#381d16',(0,.18,0),(5.8,.15,3.3))
        for k,word in enumerate(words):
            src,h,off=BOARDS[word]
            z=(1-k)*.664
            scale=.493 if h>.5 else 1.
            f.box(INK,(0,0,z),(2.22,.077,.57))
            f.box('wood:#49251c',(0,-.046,z),(2.15,.02,.51))
            kit.copy(src,f.xyz((0,-.063,z-off*scale)),(PI/2,0,0),scale,'Beauty')
        for x in (-1.36,1.36):
            f.rod('wood:teak',(x,0,-1.6),(x,0,1.6),.043)
            for z in (.97,.31,-.36):
                paper_sign=PROTOS[('khom',0 if z>0 else 1)][0]
                kit.copy(paper_sign,f.xyz((x,-.066,z)),0,.87,'Beauty')
        f.batch.flush('Sample','Beauty')
        light(f.xyz((-.2,-1.82,.53)),52,'#ffcd91',1.05)
        kit.shot('signs-'+str(j+1),f.xyz((0,-4.12,0)),f.origin,lens=41,samples=8,city=False)


def paper(f, pos, color=0, size=1., stretch=1., angle=0):
    """One hanging, shouldered khom form. Four papers share its cutting pattern."""
    key = ('khom',color)
    if key not in PROTOS:
        p = Frame()
        p.turn('glow:'+PAPERS[color],(0,0,0),[(.114,-.43),(.235,-.32),(.235,-.113),(.11,-.026)],8)
        for z in (-.445,-.041):
            p.turn('wood:#92471d',(0,0,z),[(.126,0),(.126,.029)],8)
        for i,(c,s) in enumerate(circle(8)):
            q = p.sub(0,0,0,PI*i/4+PI/8)
            q.poly('cloth:#b6311b', [(.219,-.014,-.318),(.219,.001,-.318),(.219,.001,-.11),(.219,-.014,-.11)])
            q.poly('cloth:#ffca67',[(.219,-.038,-.21),(.219,0,-.272),(.219,.038,-.21),(.219,0,-.15)])
            q.poly('cloth:'+PAPERS[color],[(.1,-.031,-.44),(.1,.031,-.44),(.124,.021,-.695),(.121,0,-.753),(.119,-.019,-.69)])
        p.rod(BRONZE,(0,0,-.032),(0,0,.005),.015,4)
        merged=kit.join(p.batch.flush('Khom'+str(color)), 'Khom'+str(color))
        merged.data['painted']=True
        PROTOS[key] = [merged]
    else:
        for o in PROTOS[key]:
            kit.copy(o,f.xyz(pos),angle,(size,size,size*stretch))
        return
    for o in PROTOS[key]:
        o.location, o.rotation_euler.z = f.xyz(pos),angle
        o.scale = (size,size,size*stretch)


def pickup(n, frame, p, aim):
    """The mark is at kitten nose height. Its amber light sits over a little low stand."""
    x,y,z = p
    pos = frame.xyz((x,y,z+.58))
    kit.mark('LANTERN_'+str(n),pos)
    CHECKS[n] = (frame.xyz((x,y,z+.6)),frame.xyz(aim),25)
    frame.turn('wood:teak_red',(x,y,z),[(.225,0),(.23,.04),(.18,.077),(.205,.11)],12)
    frame.turn('gold:gold',(x,y,z+.09),[(.209,0),(.21,.025)],12)
    frame.turn('glow:#ffb638',(x,y,z+.115),[(.155,0),(.194,.18),(.155,.355)],8)
    frame.turn('wood:teak_dark',(x,y,z+.47),[(.17,0),(.1,.07)],8)
    for c,s in circle(8):
        frame.rod('gold:gold',(x+.17*c,y+.17*s,z+.113),(x+.17*c,y+.17*s,z+.48),.009,4)
    light(frame.xyz((x,y,z+.33)),12)


def roadway(w,site):
    w.box('soil:#756246',(0,0,-.13),(256,96,.26))
    w.solid('FLOOR',(0,0,-.15),(256,96,.3))
    for j,r in enumerate(site['roads']):
        for (x,y),(u,v) in zip(r['line'],r['line'][1:]):
            length = math.hypot(u-x,v-y)
            a = w.sub(x,y,0,math.atan2(v-y,u-x))
            m = r['width']/2
            for width,z,color in [(m+.93,.006,'stone:#806958'),(m,.011+j*.0002,'stone:paving')]:
                points = [a.xyz((s,t,0))[:2] for s,t in ((-.12,-width),(length+.12,-width),(length+.12,width),(-.12,width))]
                p = _clip_polygon(points,site['cut'])
                if len(p)>=3:
                    w.poly(color,[(a,b,z) for a,b in p])
    # Narrow dark surface stops short of the intersections. City paving carries through each join.
    for (x,y),(u,v) in zip(ROAD[2:4],ROAD[3:5]):
        start,end = max(-117,x-8 if x<0 else x),min(114.5,u+3 if u>100 else u)
        f = row(w,x)
        f.box('road:#51484a',((end+start-2*x)/2/f.c,0,.012),((end-start)/f.c,6.19,.014))
    for side in (-1,1):
        for i in range(164):
            x = -115.5+i*1.4
            f = row(w,x,side)
            f.box('stone:'+RNG.choice(('#9e9082','#7e7973','#857879')), (0,3.185,.073),(1.387,.21,.146))
            if i%6 == 1:
                f.box('metal:#2f3032',(0,2.87,.024),(.65,.38,.018))
                for k in range(9):
                    f.box('metal:#74695c',(.07*(k-4),2.87,.038),(.026,.36,.024))
            if RNG.random()<.78:
                f.box('stone:#c4b7a1',(0,2.63,.021),(RNG.uniform(.5,1.35),.068,.003))
    for x in range(-112,114,5):
        f = row(w,x)
        for j in range(12):
            if RNG.random()>.25:
                f.box('stone:#bba06b',(j*.132,.02,.021),(.127,RNG.uniform(.04,.09),.002),RNG.uniform(-.13,.13))
    for x in (-115,114):
        f = row(w,x)
        for j in range(-4,5):
            f.box('stone:#ddd2ba',(0,j*.61,.024),(2.3,.35,.006))
    # Single filled WATER_ faces for the game. In Cycles the same pools
    # change the actual asphalt shader, so they cannot cast a dark edge.
    for i in range(143):
        f = row(w,RNG.uniform(-113,113),1,RNG.uniform(-1.96,1.96),.025+.00003*i)
        a,b = RNG.uniform(.35,2.9),RNG.uniform(.12,.64)
        radii = []
        for j in range(64):
            q = 1+.053*math.sin(j*.48+i)+.037*math.cos(j*.97)+RNG.uniform(-.014,.014)
            if j%8==0:
                q += RNG.uniform(-.018,.018)
            radii.append(q)
        f.poly('water:#51484a',[(a*c*r,b*s*r,0) for (c,s),r in zip(circle(64),radii)])
        rain_patch(f,a,b,radii)


def high_parasol(f,anchor,r,color,orientation):
    # The paper is turned inside-out to show the hand-painted underside to the kitten.
    p=f.sub(*anchor,orientation)
    p.rod(BAMBOO,(0,0,0),(0,0,-.83*r),.017,7)
    p.ball('wood:teak',(0,0,-.84*r),(.03,.03,.08),6,4)
    for i in range(20):
        a,b = i*tau/20,(i+1)*tau/20
        def rim(t,k,h):
            return r*k*math.cos(t),r*k*math.sin(t),r*h-.085*math.cos(t)*k
        for s,t,u,v,c in [(.032,-.035,.71,-.242,color),(.71,-.242,.906,-.36,color),(.906,-.36,1,-.412,'#ffbc54')]:
            p.poly('cloth:'+c,[rim(a,s,t),rim(b,s,t),rim(b,u,v),rim(a,u,v)])
        p.rod(BAMBOO,(0,0,-.057*r),rim(a,.722,-.27),.01,4)
        p.rod(BAMBOO,rim(a,.722,-.27),rim(a,1,-.43),.009,4)
        p.rod('wood:teak',(0,0,-.63*r),rim(a,.57,-.214),.009,4)
        p.poly('cloth:#ffdeb2',[rim(a+.04,.73,-.27),rim(a+.14,.863,-.352),
                                rim(b-.04,.73,-.27),rim(a+.14,.63,-.241)])


def strings(w):
    for j,x in enumerate(range(-114,116,8)):
        f = row(w,x)
        h = 5.55+RNG.uniform(-.55,1.15)
        sag = RNG.uniform(.72,1.1)
        skew = RNG.uniform(-1.6,1.6)
        for side in (-1,1):
            f.rod('wood:#472d24',(skew*side,3.68*side,0),(skew*side,3.68*side,h+.22),.066,8)
            f.rod(BAMBOO,(skew*side-.32,3.68*side,h),(skew*side+.32,3.68*side,h),.038)
            for z in (h-.12,h+.11):
                f.turn('metal:#c18b54',(skew*side,3.68*side,z),[(.081,0),(.081,.067)],8)
        def line(q):
            return skew*q,3.68*q,h-sag*(1-q*q)
        last = line(-1)
        for k in range(1,15):
            t = -1+k/7
            p = line(t)
            f.rod('#342826',last,p,.013,4)
            if k in (5,6,7,8,9) and x<-30 or k in (6,7,8) and x<27:
                pass
            elif k in (5,9) and (x in (54,38,22,-18,-82) or j%7==1):
                high_parasol(f,p,.74+(.08 if k==5 else 0),SILK[(k+j)%8],x)
            elif k%2 and j%4!=1 or (j%4==1 and k in (1,3,11,13)):
                paper(f,p,(j+3*k//2)%4,RNG.uniform(.87,1.33),RNG.uniform(.89,1.25),j+k)
            elif k<14:
                xx,yy,zz=p
                f.poly('cloth:'+SILK[(k+j)%8],[(xx,yy-.16,zz),(xx,yy+.16,zz),(xx+.026,yy,zz-.33)])
            last=p
        if j%3==1:
            light(f.xyz((0,0,h-sag-.38)),140,'#ff995f',.84)
    for side in (-1,1):
        for t in (0,.13,.39):
            wires = [point(i,side*(3.7+t),4.18+t+.24*math.cos(i/3)) for i in range(-118,117,2)]
            for a,b in zip(wires,wires[1:]):
                w.rod('#302928',a,b,.012 if t else .025,4)


def canopy(f, width, h, shade, trim, seed):
    # Seamed cotton over a bamboo ridge, shade on the rims and a scalloped skirt.
    n = 12+seed%4
    for end in (-1,1):
        x = end*(width*.5-.14)
        for y in (.05,1.4):
            f.rod(BAMBOO,(x,y,0),(x,y,h+.06),.039,7)
            f.rod(INK,(x,y,h-.43),(x-end*.39,y,h-.017),.024,5)
            f.turn('cloth:'+trim,(x,y,h-.175),[(.047,0),(.047,.085)],6)
        f.rod(BAMBOO,(x,-.34,h-.04),(x,.74,h+.37),.037)
        f.rod(BAMBOO,(x,.74,h+.37),(x,1.76,h-.08),.037)
    for y,z in [(-.32,h-.06),(.74,h+.34),(1.72,h-.08)]:
        f.rod(INK,(-width/2,y,z),(width/2,y,z),.041)
    for i in range(n):
        a,b = (i/n-.5)*width,((i+1)/n-.5)*width
        col = 'cloth:'+(trim if seed%4==1 and i%2 else shade)
        def node(x,y,z):
            return x,y,z-.048*math.cos(x/width*PI)**2 +.011*math.sin(15*x)
        for (y1,z1),(y2,z2) in [((-.36,h),(.21,h+.16)),((.21,h+.16),(.74,h+.41)),((.74,h+.41),(1.78,h-.04))]:
            f.poly(col,[node(a,y1,z1),node(b,y1,z1),node(b,y2,z2),node(a,y2,z2)])
        drop = .15+.055*math.sin(i+seed)
        p = [node(a,-.36,h),node(b,-.36,h),node(b,-.365,h-.139),node((a+b)/2,-.367,h-drop-.075),node(a,-.365,h-.139)]
        f.poly(col,p)
        for first,last in zip(p[2:4],p[3:5]):
            f.poly('cloth:'+trim,[first,last,(last[0],last[1]-.002,last[2]-.029),(first[0],first[1]-.002,first[2]-.029)])
    for x in (-width*.37,width*.37):
        paper(f,(x,-.313,h-.06),(seed+int(x>0))%4,.61+.065*(seed%4),1,seed)
    if seed%3 and seed!=5:
        for i in range(5):
            x = (i-2)*.56
            f.poly('cloth:'+shade,[(x-.29,1.4,h),(x+.29,1.4,h),(x+.282,1.415,.65+.07*i),(x-.272,1.435,.73)])
            for z in (1.14,1.22):
                f.poly('cloth:'+trim,[(x-.27,1.403,z),(x+.27,1.403,z),(x+.27,1.403,z+.034),(x-.27,1.403,z+.034)])


def counter(f, kind, seed, shade, trim):
    if kind not in ('music','massage'):
        for x in (-1.17,1.17):
            for y in (.08,.77):
                f.box(INK,(x,y,.38),(.083,.083,.76))
            f.box(BAMBOO,(x,.415,.235),(.071,.81,.08))
        f.box('wood:teak',(0,.412,.766),(2.71,.93,.09))
        f.box('cloth:'+shade,(0,.412,.815),(2.735,.95,.01))
        drop = .27+seed%5*.062
        for i in range(18):
            x = (i/18-.5)*2.72
            p = [(x+t,-.064-.019*math.cos(21*(x+t)),.82-drop-.025*math.cos(x*5)-.01*math.sin(20*(x+t))) for t in (0,2.72/18)]
            f.poly('cloth:'+shade,[(x,-.062,.819),p[0],p[1],(x+2.72/18,-.062,.819)])
            f.poly('cloth:'+trim,p+[(a,b-.005,c-.043) for a,b,c in p[::-1]])
            if i%(2+seed%3)==1 and seed%5:
                f.poly('cloth:'+trim,[(x+.079,-.097,.731),(x+.144,-.097,.65),(x+.079,-.097,.575),(x+.012,-.097,.65)])
        f.solid('WALL',(0,.415,.41),(2.68,.92,.82))
    if kind=='massage':
        f.solid('WALL',(0,.62,.49),(2.5,1.53,.96))
    goods(f.sub(0,0,.82),kind,seed)
    if seed % 5 == 1 or seed in (24,25,53,54):
        props.place('oil_lamp',f.xyz((-.94,-.19,0)),f.a,.76)
        light(f.xyz((-.94,-.19,.195)),5,'#ffb259',.047)
    if kind in ('mango','noodle','tea','rice'):
        spot=f.sub(.56,-.094,0)
        props.place('basket',spot.origin,f.a,.72)
        for i in range(10):
            c,s=circle(7)[i%7]
            r=.156 if i<7 else .066
            spot.ball('#dd9823' if i%2 else '#92a33d',(c*r,s*r,.277 if i<7 else .359),(.084,.075,.07),7,3)
    if kind in ('mango','tea','flower','rice','noodle'):
        for j in range(4):
            x,y=RNG.uniform(-1.05,1.05),RNG.uniform(-.31,.37)
            f.ball('#e7aa3a' if kind=='mango' else '#b66631',(x,y,.075),(.093,.069,.06),6,3)
    if kind in ('sausage','noodle','roti'):
        steam(f,seed,kind)
        kit.mark('FX_steam_'+str(seed),f.xyz((-.3,.3,1.17)),kind='steam')
        if seed%3==1:
            kit.mark('NPC_cook_'+str(seed),f.xyz((.42,1.08,.02)),f.a,kind='cook')


def stall_bulb(f, h, seed, parasol):
    # Hang just inside the eave. Light comes from the lower, street-facing
    # side of the globe so the front of the counter catches the spill too.
    x, y = (.46 if seed%2 else -.46), -.16
    z = min(1.94, h-.74) if not parasol else 1.83
    anchor = (x,.04,2.57) if parasol else (x,-.32,h-.06)
    f.rod(INK,anchor,(x,y,z+.09),.009,5)
    f.turn(BRONZE,(x,y,z+.044),[(.041,0),(.039,.064),(.022,.082)],7)
    f.ball('glow:#ffe5ac',(x,y,z),(.069,.069,.081),9,5)
    spill=light(f.xyz((x,y-.16,z-.126)),RNG.uniform(235,322),'#ffd299',.32)
    # Only the visible globe should appear in the road reflection.
    spill.visible_glossy=False


def stalls(w):
    kinds = ['umbrella','silver','mango','sausage','rice','cotton','flower','elephant','tea','lacquer','roti','massage','noodle']
    centers = [-111,-103,-97,-91,-83,-77,-71,-65,-57,-52,-46,-41,-36,-30,-25,-19,-13,-7,0,6,13,18,23,28,33,38,42,46,50,54,58,62,66,70,75,82,92,100,108]
    seed = 0
    for side in (1,-1):
        for x in centers:
            if side<0 and (-24 < x < 12 or x in (-97,-65,-41,75,100)): continue
            if side>0 and x in (-103,-83,-52,-25,-7,18,82): continue
            seed+=1
            angle = RNG.uniform(-.039,.039)
            f = row(w, x+RNG.uniform(-.21,.21),side,RNG.uniform(1.47,1.81),.019).sub(0,0,0,angle)
            kind = kinds[(seed*7+int(side<0)*4)%len(kinds)]
            if kind=='massage' and x>0: kind='tea'
            if side==1 and x == -71: kind='music'
            if x in (58,54,50,46):
                kind = (['noodle','flower','tea','silver'] if side==1 else ['umbrella','sausage','mango','cotton'])[(58-x)//4]
            shade = RNG.choice(SILK)
            trim = RNG.choice(['#ffda94','#f3dfb4','#dfa548','#ebbc82'])
            h = RNG.uniform(2.24,2.88)
            width = RNG.uniform(3.05,3.66)
            parasol = (seed % 6==0 or kind=='umbrella') and x!=33
            if parasol:
                props.place('umbrella',f.xyz((0,1.01,0)),f.a,1.22)
                for a in (-.8,.8):
                    f.rod(BRONZE,(a,.15,2.56),(a,.15,2.725),.009,4)
                    paper(f,(a,.15,2.56),seed%4,.74)
            else:
                canopy(f,width,h,shade,trim,seed)
            if seed%3==0 or x in (54,58):
                props.place('pot_plant',f.xyz((1.38,-.09,0)),seed,.42+.04*(seed%5))
            counter(f,kind,seed,RNG.choice(SILK),trim)
            if kind in SIGNS and (kind=='umbrella' or seed%6!=0):
                if kind=='umbrella':
                    h=2.51
                    for dx in (-.74,.74): f.rod(INK,(dx,-.348,2.26),(dx,.26,2.58),.025)
                f.box(INK,(0,-.348,h-.37),(2.22,.077,.57))
                f.box('wood:#49251c',(0,-.39,h-.37),(2.15,.021,.51))
                label(f,SIGNS[kind],(0,-.412,h-.37),.341)
            stall_bulb(f,h,seed,parasol)
            if seed%6==2:
                kit.mark('LAMP_'+str(seed),f.xyz((0,.04,h-.59)),color='#ffae66',reach=4.6)
            if kind=='music':
                pickup(4,f,(.31,2.34,0),(-.04,.43,.78))
                kit.mark('NPC_player',f.xyz((-.05,.81,.06)),f.a,kind='musician')
            if x==33 and side==1:
                # Market delivery crates lead up to the slatted platform on the canopy.
                for i in range(4):
                    z = (h+.42)*(i+1)/5
                    c = (2.08,2.53-i*.81,z*.5)
                    f.box('wood:teak',c,(.85,.79,z))
                    f.solid('WALL',c,(.85,.79,z-.075))
                    f.solid('FLOOR',(c[0],c[1],z-.043),(.85,.79,.086))
                    for v in (.095,z-.094):
                        f.box(BAMBOO,(c[0],c[1],v),(.89,.81,.085))
                f.box('wood:teak',(.8,.65,h+.419),(1.85,1.5,.09))
                f.solid('FLOOR',(.8,.65,h+.419),(1.85,1.5,.09))
                pickup(2,f,(.47,.47,h+.464),(-7,-1,h+1.2))
    print('STALLS',seed,flush=True)


def plantings(w):
    for x,y in [(92.2,-39),(-97,1),(55,-.9),(46,.1),(-7,7.6),(-26,12.3),(77,-2.1),(103,-5.5),(-78,16.2)]:
        scale = .88+math.cos(x)*.16
        props.place('frangipani',(x,y,0),x,scale)
        w.solid('WALL',(x,y,1.2),(.46,.46,2.4))
    for x,y in [(34,2),(49,6),(-57,21),(-17,26),(28,16),(91,-40),(-96,-7),(-103,-17),(16,7),(60,2.6)]:
        # The dense backdrop trees stay in the native scene.
        props.place('rain_tree',(x,y,0),x,.7+math.sin(y)*.09,dense=True)
    for j,x in enumerate([-104,-86,-58,-35,-6,17,43,61,78,101]):
        side = 1 if j%2 else -1
        if x!=-6:
            props.place('bench',point(x,4.9*side,0),lane(x)[1]+(PI if side<0 else 0))


def tint_dense():
    """Beauty objects never enter kit.paint's export pass."""
    for me in {o.data for o in kit.coll('Beauty').all_objects if o.type=='MESH'}:
        if me.color_attributes.get('Col') or 'col' not in me.materials[0]: continue
        colors = np.array([(*kit.lin(m['col']),1) for m in me.materials],dtype='f4')
        idx = np.empty(len(me.polygons),'i4')
        length = idx.copy()
        me.polygons.foreach_get('material_index',idx)
        me.polygons.foreach_get('loop_total',length)
        a = me.color_attributes.new('Col','BYTE_COLOR','CORNER')
        a.data.foreach_set('color',colors[np.repeat(idx,length)].ravel())
        me.color_attributes.active_color = a


def shrines(w,b,site):
    temples(w,b,site)
    for x,y in [(124,7),(-124.4,-32)]:
        for s in (-1,1):
            paper(w,(x,y+s*1.24,2.94),0,1.18)
            props.place('pot_plant',(x+s*.36,y+s*2.96,0),x,.64)
            light((x-s*.71,y+s*1.35,2.15),95)
        kit.mark('FX_court'+str(int(x)),(x,y+1.7,.36),kind='incense')
        kit.mark('LAMP_gate'+str(int(x)),(x,y,2.43),color='#ffe6a6',reach=6.5)
    kit.mark('NPC_saffron',(126.9,9.4,.02),PI/2,kind='monk')
    pickup(3,w,(122.93,7.02,.013),(125.41,7.4,2.43))
    CHECKS[3] = (*CHECKS[3][:2], 15)
    for x,y in [(-172,-35.1),(145.3,18)]:
        light((x+5,y-2,8),2750,'#ffbc53',2.15)



def flight(f, rise=2.78, run=4.68):
    """The origin is the foot of the flight, local +Y climbs."""
    angle = math.atan2(rise,run)
    f.solid('RAMP',(0,run/2,rise/2-.027),(1.45,math.hypot(run,rise),.13),angle)
    for k in range(15):
        z = (k+1)*rise/15
        y = (k+.5)*run/15
        f.box('wood:teak',(0,y,z-.076),(1.46,run/15+.005,.152))
        f.box('wood:#be8355',(0,k*run/15,z-.027),(1.47,.049,.053))
    for side in (-1,1):
        x=side*.72
        f.rod(INK,(x,0,-.09),(x,run,rise-.08),.088)
        f.rod('wood:teak_red',(x,0,.86),(x,run,rise+.86),.053,8)
        for k in range(6):
            y = k*run/5
            z = rise*k/5
            f.rod(INK,(x,y,z-.1),(x,y,z+.89),.038,7)
            f.turn('gold:gold',(x,y,z+.86),[(.063,0),(.046,.092)],7)
            if k<5: paper(f,(x+side*.11,y+.17,z+.943),k%4,.49)


def granny(w):
    # Outline 151. Local x points west, +y through the open front into the house.
    f = w.sub(1.7,-4.25,0,math.atan2(1.5,-11.6))
    def deck(x,y,z,sx,sy):
        f.solid('FLOOR',(x,y,z-.071),(sx,sy,.142))
        f.box(INK,(x,y,z-.115),(sx,sy,.12))
        n = math.ceil(sy/.23)
        for i in range(n):
            f.box('wood:'+RNG.choice(('teak','#875537','#7c4a2f','#794630')),
                  (x,y-sy/2+(i+.5)*sy/n,z-.033),(sx,sy/n-.009,.066))
    deck(0,3.82,.14,11.62,7.7)
    deck(0,6.79,2.92,11.58,1.88)
    deck(-1.14,3.86,5.7,9.36,7.78)
    deck(5.42,3.86,5.7,.8,7.78)
    deck(4.28,.57,5.7,1.5,1.2)
    deck(4.28,6.79,5.7,1.5,1.91)
    flight(f.sub(-4.25,1.17,.14))
    flight(f.sub(4.28,5.85,2.92,PI))
    for x in (-5.73,5.73):
        f.box('wood:teak',(x,3.87,2.85),(.165,7.74,5.7))
        f.solid('WALL',(x,3.87,2.85),(.165,7.74,5.7))
    f.box('wood:teak_dark',(0,7.62,2.85),(11.6,.18,5.7))
    f.solid('WALL',(0,7.62,2.85),(11.6,.18,5.7))
    for i in range(58):
        x = (i-28.5)*.195
        f.box('wood:teak',(x,7.518,2.8),(.181,.052,5.53))
    for x in (-5.62,-3.18,3.18,5.62):
        f.rod(INK,(x,0,.08),(x+.079,0,5.69),.125,8)
        f.solid('WALL',(x,0,2.8),(.26,.24,5.6))
        for z in (.19,2.7,5.22):
            f.turn('wood:#9d5328',(x,0,z),[(.16,0),(.16,.13),(.145,.18)],8)
        f.rod('wood:teak',(x,0,1.94),(x-math.copysign(.83,x),0,2.82),.076)
    for z in (2.81,5.44):
        f.box(INK,(0,-.07,z),(11.95,.31,.24))
        f.box('wood:#bc885a',(0,-.24,z+.07),(11.84,.044,.045))
        for j in range(18):
            x = (j-8.5)*.625
            if z>4 or abs(x)>2.11:
                props.place(props.LANTERNS[j%6],f.xyz((x,-.118,z-.105)),.42*j,.81+.11*(j%3))
    for x in (-4.44,4.44):
        for z in (1.22,4.13):
            f.box(INK,(x,-.02,z-.84),(2.23,.24,.14))
            f.box(INK,(x,-.02,z+.9),(2.23,.24,.156))
            for j in (-1,1):
                f.box('wood:teak_red',(x+j*.98,-.13,z),(.36,.18,1.77),j*.32)
                for k in range(8):
                    f.box('wood:teak',(x+j*.98,-.245,z-.693+k*.19),(.34,.052,.121),j*.32)
            for j in range(3):
                paper(f,(x+.53*(j-1),-.17,z+.82),j+1,.88,1.43)
    # Hanging fascia and a slightly bowed second-storey gallery.
    for x in (-1.66,1.66):
        f.rod(BRONZE,(x,-.3,5.46),(x,-.49,3.85),.019)
    f.box('wood:#3f211b',(0,-.46,3.56),(4.75,.18,1.0))
    for z in (3.12,4.0):
        f.box('gold:gold',(0,-.568,z),(4.61,.026,.034))
    label(f,'ร้านโคมยายสาย',(0,-.59,3.56),.655)
    for y in (1.35,2.73,4.12,5.48,6.84):
        f.box(INK,(0,y,5.38),(11.48,.135,.25))
        for j in range(12):
            x = (j-5.5)*.553
            drop = (.38+.72*(1+math.sin(y*2.6+x*1.44))) if y<5.7 else .09
            f.rod(BRONZE,(x,y,5.28),(x,y,5.28-drop),.009,4)
            paper(f,(x,y,5.28-drop),RNG.randrange(4),RNG.uniform(.63,1.17),RNG.uniform(.85,1.46),j)
        light(f.xyz((0,y,3.68)),148,'#ff9738',.87)
    props.place('basket',f.xyz((-.88,2.29,.14)),f.a,.81)
    props.place('jar',f.xyz((-2.73,1.39,.14)),f.a,.65)
    for z in (1.28,2.39,4.52):
        f.box('wood:teak_red',(0,7.21,z),(10.8,.53,.13))
        for j in range(16):
            paper(f,((j-7.5)*.654,7.1,z-.053),(3*j+int(z))%4,.68+.07*(j%4),1+.25*math.sin(j*6.92+z))
    for x in (-3.04,3.05):
        for z in (2.02,3.06):
            f.box(INK,(x,3.44,z),(.095,4.12,.088))
            for j in range(7):
                paper(f,(x,1.65+j*.59,z-.03),(j+int(z))%4,.67,1.37)
        for y in (1.4,5.44):
            f.rod('wood:teak',(x,y,.14),(x,y,5.46),.064)
    # Low teak workbench: unfinished bamboo ribs, uncut coloured papers, and binding thread.
    bench = f.sub(-1.37,3.17,.14,-.17)
    bench.solid('WALL',(0,0,.33),(2.59,.91,.66))
    for x in (-1.15,1.15):
        for y in (-.37,.37):
            bench.box(INK,(x,y,.32),(.11,.11,.64))
    bench.box('wood:#af7545',(0,0,.617),(2.62,.97,.086))
    for j,x in enumerate((-.91,-.28,.39)):
        p = bench.sub(x,.04,.66,j*.3)
        for a,b in circle(8):
            p.rod(BAMBOO,(.133*a,.133*b,0),(.266*a,.266*b,.22),.009,4)
            p.rod(BAMBOO,(.266*a,.266*b,.22),(.181*a,.181*b,.46),.009,4)
        for r,z in ((.134,0),(.266,.22),(.181,.46)):
            ring = [(r*a,r*b,z) for a,b in circle(8)]
            for a,b in zip(ring,ring[1:]+ring[:1]): p.rod(BAMBOO,a,b,.009,4)
        for i in range(j*2):
            a,b = circle(8)[i:i+2]
            p.poly('cloth:'+PAPERS[j],[(u*r,v*r,z) for (u,v),r,z in [(a,.134,0),(b,.134,0),(b,.266,.22),(a,.266,.22)]])
    for i in range(9):
        bench.box('cloth:'+SILK[i%8],(.973,.06,.666+.009*i),(.47,.43,.009),i*.089)
    for i in range(3):
        bench.turn('cloth:'+PAPERS[i],(.77+i*.16,-.321,.66),[(.055,0),(.061,.17)],10)
    for i in range(2):
        bench.rod('metal:#60504b',(-.23,-.402,.672),(.08,-.41+.086*i,.68),.011)
        bench.ball('metal:#be8742',(.14,-.424+.09*i,.675),(.08,.045,.014),10,4)
    # A stitched bolster on Granny's cushion next to the kitten's lantern.
    pad = f.sub(1.37,2.1,.14,.23)
    pad.ball('cloth:#762446',(0,0,.09),(.82,.65,.169),22,8)
    pad.ball('cloth:#b2333b',(0,0,.145),(.77,.616,.14),22,8)
    pad.rod('cloth:#e39750',(-.57,.44,.26),(.57,.44,.26),.174,14)
    pickup(1,f,(.57,3.48,.14),(-1.11,3.27,1.26))
    kit.mark('NPC_sai',f.xyz((-1.36,4.47,.14)),f.a,kind='granny')
    kit.mark('NPC_shopcat',pad.xyz((0,0,.28)),f.a,kind='cat')
    kit.mark('LAMP_sai',f.xyz((0,.46,2.23)),color='#ffb05b',reach=6.1)
    light(f.xyz((.22,1.57,2.18)),165)
    # Scraps of dyed saa paper around the bench and the uneven doorstep.
    rng=random.Random(3425)
    for j in range(86):
        xx,yy=rng.uniform(-2.96,.41),rng.uniform(.06,4)
        a,b=rng.uniform(.018,.057),rng.uniform(.012,.049)
        p=f.sub(xx,yy,.143+j*.000015,rng.uniform(0,tau))
        p.poly('cloth:'+rng.choice(SILK),[(-a,0,0),(0,-b,0),(a,b*.64,.007),(0,b,.003)])
    for i in range(31):
        x=(i-15)*.365
        f.box('wood:'+('teak_red' if i%5 else 'teak_dark'),(x,-.058,.113),(.354,.115,.051))
        for j in (-1,1): f.rod('metal:#463633',(x+.12*j,-.059,.135),(x+.12*j,-.059,.142),.011,5)
    light(f.xyz((-1.1,3.62,1.93)),83)
    # Roof walk leading west, alternating beam, awning, beam. None of the gaps exceeds 1 m.
    for i,(x,z,width) in enumerate(((5.49,5.7,1.53),(7.62,5.93,2.1),(10.34,6.17,2.51),(13.36,6.5,2.46),(15.63,6.53,1.41))):
        y = -.67 if i else -.42
        deck(x,y,z,width,1.35)
        for t in (-1,1):
            xx=x+t*(width*.5-.1)
            f.rod(INK,(xx,.09,z-1.13),(xx,y-.63,z-.13),.074)
        if i%2==1:
            f.box('cloth:#984331',(x,y-.68,z-.14),(width,.045,.31))
            for k in range(4): paper(f,(x+(k-1.5)*.49,y-.69,z-.25),k,.75)
    # Workshop overflow: on dry evenings the roof becomes a rack for finished lanterns.
    rack=f.sub(20.1,1.24,6.5,-.22)
    for x in (-1.87,1.87):
        rack.box(INK,(x,0,.088),(.45,.52,.176))
        rack.rod(BAMBOO,(x,0,0),(x,0,2.45),.052,7)
        rack.rod(INK,(x,-.31,.1),(x,0,.91),.035)
    rack.rod(BAMBOO,(-2,0,2.27),(2,0,2.27),.054,8)
    for i in range(6):
        props.place(props.LANTERNS[i],rack.xyz(((i-2.5)*.57,0,2.24)),i*.67,.89)
    for i in range(26):
        rack.box('wood:teak',(0,1.38+.084*i,.022),(4.03,.082,.044))
    rack.box('cloth:#27485f',(-.03,2.2,.055),(2.81,1.26,.023),.03)
    for i in (-1,1):
        for j in range(3):
            rack.box('cloth:#b2884f',(-.03,2.2+i*(.42+.065*j),.068),(2.76,.027,.005),.03)
    sleeper(rack.sub(.46,2.16,.072,-.91))
    props.place('basket',rack.xyz((1.59,2.83,.044)),rack.a,.96)
    rack.turn('#6b9999',(-.53,2.24,.07),[(.14,0),(.241,.122),(.21,.135),(.145,.034)],14)
    rack.turn('metal:#b5d3c9',(-.53,2.24,.135),[(.17,0),(.17,.014)],14)
    light(rack.xyz((0,.74,1.21)),93)
    for i in range(4):
        f.box(INK,(16.91+1.76*i,.047,6.79),(.09,.09,.58))
    f.rod('wood:teak_red',(16.91,.047,7.06),(22.19,.047,7.06),.048)
    pickup(5,f,(17.71,3.2,6.5),(21.6,.24,7.43))
    kit.mark('FX_roof',f.xyz((17,1.6,6.94)),kind='fireflies')
    return f


# A 25 mm grid aligned to the street. The second coordinate is y + x/10
# so the mask only needs a narrow strip, even where the road curves.
RAIN = np.zeros((400, 9600), dtype='f4')


def rain_patch(f,a,b,radii):
    x,y,_ = f.origin
    u,v = x+120, y+x*.1+5
    i,j = int((u-a-.69)*40), int((v-b-.54)*40)
    cols = np.arange(i,math.ceil((u+a+.69)*40))
    rows = np.arange(j,math.ceil((v+b+.54)*40))
    dx = (cols+.5)/40 - u
    dy = (rows[:,None]+.5)/40 - v - dx*.1
    px,py = (f.c*dx+f.s*dy)/a, (f.c*dy-f.s*dx)/b
    radial = np.hypot(px,py)
    rim = np.interp(np.arctan2(py,px), np.arange(64)*tau/64, radii, period=tau)
    # Convert the local elliptical radius to metres along the surface
    # normal, then smoothstep across a 15 cm transition at the waterline.
    slope = np.hypot(px/a,py/b)/np.maximum(radial,.0001)
    distance = (rim-radial) / np.maximum(slope,.001)
    t = np.clip(.5+distance/.15,0,1)
    patch = RAIN[j:j+len(rows),i:i+len(cols)]
    np.maximum(patch,t*t*(3-2*t),out=patch)


def pack_rain():
    bpy.data.objects['Ratchadamnoen_water'].hide_render=True
    # Pack the generated field into the native scene for the postcard runs.
    image=bpy.data.images.new('Rain on the lane',RAIN.shape[1],RAIN.shape[0],alpha=False)
    image.colorspace_settings.name='Non-Color'
    rgba=np.ones((*RAIN.shape,4),'f4')
    rgba[:,:,:3]=RAIN[:,:,None]
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    image.use_fake_user=True


def wet_film():
    # Only the picture shader needs this map. Connecting it during the game
    # export would embed textures with no UVs in the vertex-colour GLB.
    t=bpy.data.materials['M_damp_asphalt'].node_tree
    if any(n.type=='TEX_IMAGE' for n in t.nodes):
        return
    image=bpy.data.images['Rain on the lane']
    N,link=t.nodes.new,t.links.new
    shader=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    position=N('ShaderNodeNewGeometry').outputs['Position']
    vector=N('ShaderNodeCombineXYZ')
    for axis,weights,offset in [(0,(1/240,0,0),.5),(1,(.01,.1,0),.5)]:
        dot=N('ShaderNodeVectorMath')
        dot.operation='DOT_PRODUCT'
        link(position,dot.inputs[0])
        dot.inputs[1].default_value=weights
        add=N('ShaderNodeMath')
        add.operation='ADD'
        add.inputs[1].default_value=offset
        link(dot.outputs['Value'],add.inputs[0])
        link(add.outputs[0],vector.inputs[axis])
    rain=N('ShaderNodeTexImage')
    rain.image=image
    rain.extension='CLIP'
    link(vector.outputs[0],rain.inputs['Vector'])
    for key,dry,wet in [('Roughness',.38,.041),('Coat Weight',.32,.68),('Coat Roughness',.17,.052)]:
        blend=N('ShaderNodeMapRange')
        blend.inputs[3].default_value=dry
        blend.inputs[4].default_value=wet
        link(rain.outputs['Color'],blend.inputs[0])
        link(blend.outputs[0],shader.inputs[key])
    for node in t.nodes:
        if node.type=='BUMP':
            node.inputs['Distance'].default_value=.011


def steam(f,seed,kind):
    # Faint overlapping puffs. Density falls to zero at every silhouette
    # and is broken up with world-space noise, even when viewed edge-on.
    m=bpy.data.materials.get('Vapour')
    if not m:
        m=bpy.data.materials.new('Vapour')
        m.use_nodes=True
        t=m.node_tree
        N,link=t.nodes.new,t.links.new
        output=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL')
        mix=N('ShaderNodeAddShader')
        clear=N('ShaderNodeBsdfTransparent')
        mist=N('ShaderNodeEmission')
        mist.inputs[0].default_value=(1,.87,.75,1)
        geo=N('ShaderNodeNewGeometry')
        noise=N('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=8
        noise.inputs['Detail'].default_value=4
        link(geo.outputs['Position'],noise.inputs['Vector'])
        dot=N('ShaderNodeVectorMath')
        dot.operation='DOT_PRODUCT'
        link(geo.outputs['Normal'],dot.inputs[0])
        link(geo.outputs['Incoming'],dot.inputs[1])
        def product(a,b):
            op=N('ShaderNodeMath')
            op.operation='MULTIPLY'
            link(a,op.inputs[0])
            link(b,op.inputs[1])
            return op.outputs[0]
        cosine2=product(dot.outputs['Value'],dot.outputs['Value'])
        density=N('ShaderNodeAttribute')
        density.attribute_name='Vapour'
        thin=product(noise.outputs['Fac'],density.outputs['Fac'])
        link(product(thin,product(cosine2,cosine2)),mist.inputs[1])
        link(clear.outputs[0],mix.inputs[0])
        link(mist.outputs[0],mix.inputs[1])
        link(mix.outputs[0],output.inputs[0])
    clouds=Frame()
    strength=[]
    rng=random.Random(436+seed)
    for x in ((-.31,.32) if kind=='roti' else (-.72,0,.72)):
        for i in range(4):
            r=.091+.032*i
            center=f.xyz((x+rng.uniform(-.05,.05),.34+rng.uniform(-.06,.06),1.18+i*.145))
            clouds.ball('#ffffff',center,(r*1.21,r,r*1.34),12,8)
            strength.extend([.059*(1-i*.235)]*(12*7+2))
    verts,faces,_,_=clouds.batch.groups['base']
    smoke=kit.obj('Steam',verts,faces,m,'Beauty',smooth=True)
    a=smoke.data.attributes.new('Vapour','FLOAT','POINT')
    a.data.foreach_set('value',np.asarray(strength,'f4'))
    smoke.visible_shadow=False


def western_goal(b):
    """The city context ends before Wat Phra Singh. Pick up its silhouette on the survey."""
    f=b.sub(-769,53,0,-.073)
    f.box('base:#dcbd8f',(0,0,-6),(46,17,36))
    b.turn('stone:#75685a',(-827,57,-24),[(13,0),(13,24)],16)
    for z,length,width,height in [(10.5,49,24,9.4),(14.3,44,19,8.5),(17.8,35,13,7.1)]:
        for s in (-1,1):
            f.poly('tile:#7b3222',[(x,y,h) for x,y,h in ((-length/2,0,z+height),(length/2,0,z+height),(length/2,s*width/2,z),(-length/2,s*width/2,z))])
            f.rod('glow:#ffc151',(length/2,s*width/2,z),(length/2,0,z+height),.49,8)
            f.rod('glow:#fca538',(length/2,s*width/2,z),(length/2,s*(width/2+1),z+2.5),.27,7)
        f.poly('window:#ed9320',[(length/2,-width/2,z),(length/2,width/2,z),(length/2,0,z+height)])
        f.rod('glow:#ffda65',(length/2,0,z+height),(length/2+.9,0,z+height+3.7),.29,6)
    for j in (-9,-5,5,9):
        f.rod('glow:#ffe08d',(24,j,0),(24,j,11),.41,8)
    b.turn('window:#ffa821',(-827,57,0),[(13,0),(12,10),(11,13),(12,15),(7,19),(5.2,25),(2.1,28),(1.5,34),(.21,45)],20)
    for i in range(8):
        r=4.2-i*.45
        b.turn('glow:#ffd966',(-827,57,28+i*1.32),[(r,0),(r*.88,.5)],16)


def walk_checks():
    """Ray test the two stair flights and all takeoff / landing points."""
    f = Frame().sub(1.7,-4.25,0,math.atan2(1.5,-11.6))
    def check(frame,x,y,z):
        u,v,_=frame.xyz((x,y,z))
        floor=kit.floor_at(u,v,z+.23)
        assert floor is not None and abs(z-floor)<.12, (u,v,z,floor)
    for t in np.linspace(.02,.98,11):
        check(f,-4.25,1.17+4.68*t,.14+2.78*t)
        check(f,4.28,5.85-4.68*t,2.92+2.78*t)
    for x in np.linspace(-4.25,4.28,9): check(f,x,6.45,2.92)
    for x in np.linspace(4.28,5.48,4): check(f,x,.55,5.7)
    stops=[(5.49,-.42,5.7,1.53),(7.62,-.67,5.93,2.1),(10.34,-.67,6.17,2.51),
           (13.36,-.67,6.5,2.46),(15.63,-.67,6.53,1.41)]
    for x,y,z,width in stops:
        check(f,x-width*.47,y,z)
        check(f,x+width*.47,y,z)
    for (x,y,z,width),(xx,yy,zz,ww) in zip(stops,stops[1:]):
        assert math.hypot(xx-x-(width+ww)/2,yy-y)<=2 and zz-z<=1
    for x,y in [(15.63,.64),(16.1,1.4),(17.71,3.2)]: check(f,x,y,6.5)
    for n,(loc,_,_) in CHECKS.items(): check(Frame(),*loc[:2],loc[2]-.6)
    for x in range(-127,128,3): check(Frame(),x,lane(x)[0],0)
    print('WALK PASS: road, both stair flights, roof beams, all five pickup floors',flush=True)


def build(args):
    site=kit.fresh('street')
    w,beauty = Frame(),Frame()
    roadway(w,site)
    assert houses(w,site,{151}) == 37
    strings(w)
    stalls(w)
    shrines(w,beauty,site)
    plantings(w)
    shop = granny(w)
    # The road bends roughly 30 metres away from the view axis beyond the context cut.
    # The backdrop is raised and moved north to clear off-site foreground roofs.
    western_goal(beauty.sub(0,28,24))
    shoppers(beauty)
    light(point(56.62,.82,2.06),65,'#ffc688',.91)
    light(point(-.32,.09,2.42),64,'#fdc27d',.76)
    sleeper(shop.sub(2.13,.98,.14,.06))
    sleeper(row(w,56,-1,1.87,.024))
    props.place('red_truck',(113.1,-5.29,0),-.11,.93)
    w.solid('WALL',(113.1,-5.29,1),(2.05,4.13,2.07))
    kit.mark('NPC_child',point(11,1.04,.023),-PI/2,kind='child')
    kit.mark('SPAWN',point(115.8,0,.032),-PI/2+lane(115.8)[1])
    kit.mark('RIDE_1',point(119.8,0,.035),-PI/2)
    w.batch.flush()
    beauty.batch.flush('Distance','Beauty')
    pack_rain()
    tint_dense()
    bpy.context.view_layer.update()
    if not args or args[0]=='export':
        bpy.context.scene['check_views']=json.dumps(CHECKS)
        walk_checks()
        result=kit.finish(bake=not args)
        assert not result['broken'], result
    else:
        kit.paint()
        kit.check()


def picture_town():
    """Replace four generic city blocks with their hand-built temple counterparts."""
    if bpy.data.objects.get('CtxHouses'):
        return
    with np.load(HERE/'context.npz') as source:
        data = dict(source)
    # House IDs repeat every 997 buildings. Match the first wall of each
    # contiguous group against the survey instead of removing every matching ID.
    ids, counts = data['house_id'], data['house_n']
    starts = np.r_[0, np.flatnonzero(np.diff(ids))+1]
    offsets = np.r_[0, np.cumsum(counts)]
    xy = data['house_v'][data['house_loops'][offsets[starts]], :2]
    keep = np.ones(len(starts), bool)
    for index in (110, 111, 193, 194):
        outline = np.array(kit.SITE['buildings'][index]['outline'])
        keep &= ~np.any(np.linalg.norm(xy[:,None,:]-outline, axis=-1) < .01, axis=1)
    assert (~keep).sum() == 4
    faces = np.repeat(keep, np.diff(np.r_[starts,len(ids)]))
    data['house_loops'] = data['house_loops'][np.repeat(faces, counts)]
    for key in ('house_id','house_mat','house_n'):
        data[key] = data[key][faces]
    # The kit builds window trim and eaves from the same file. Filter its
    # picture input once, leaving the real survey and exported zone untouched.
    with TemporaryDirectory(dir=HERE) as tmp:
        np.savez(Path(tmp)/'context.npz', **data)
        root = kit.Z['dir']
        try:
            kit.Z['dir'] = Path(tmp)
            kit.context()
        finally:
            kit.Z['dir'] = root


def shop_portrait():
    """A portrait in front of the workshop. The rig stays in Stage."""
    kit.kitten((2.42,-2.85,.03),-3.03)
    arm=bpy.data.objects['KittenRig']
    arm.animation_data.action=None
    yaw,pitch=math.radians(-24),math.radians(5)
    for name,share in (('neck.01',.3),('ctrl_head',.7)):
        pb=arm.pose.bones[name]
        b=pb.bone.matrix_local.to_3x3()
        turn=Matrix.Rotation(yaw*share,3,'Z') @ Matrix.Rotation(-pitch*share,3,'X')
        pb.matrix_basis=(b.transposed() @ turn @ b).to_4x4()
    light((1.59,-1.46,1.32),119,'#ffe1b2',.79)
    light((3.10,-3.68,1.23),143,'#ffb46f',.42)


def shoot(name,view,final=False):
    wet_film()
    loc,aim,lens = {
        'hero': (point(62.12,.16),point(42,.12,4.18),23),
        'spawn': (point(115.8),point(95,0,3.8),28),
        'shop': ((3.72,.35,.6),(2.28,-2.37,.61),47),
        'west': (point(-61.52,-.25),point(-84,.12,4.43),28),
        'night': (point(9.85,.58),point(1.32,-2.17,2.34),23),
    }.get(view,CHECKS.get(int(view) if view.isdigit() else 0))
    mood='night' if view=='night' else 'dusk'
    # A stop of extra diffuse skylight under the awnings. Preserve the
    # reflected sky, the camera exposure and the workshop portrait lighting.
    look = kit.LOOK['moods'][mood]
    ambient = look['ambient']
    try:
        if view != 'shop':
            look['ambient'] = 2 * ambient
        kit.stage(mood)
    finally:
        look['ambient'] = ambient
    picture_town()
    scene = bpy.context.scene
    scene.view_settings.exposure = -.07 if view!='shop' else -.21
    scene.cycles.max_bounces=5
    scene.cycles.diffuse_bounces=2
    scene.cycles.glossy_bounces=2
    scene.cycles.transparent_max_bounces=32
    scene.cycles.adaptive_threshold=.074 if final else .065
    if view=='hero' and not final:
        deps=bpy.context.evaluated_depsgraph_get()
        for y,z in [(80,35),(81,43),(81,49),(85,53),(85,60),(85,67)]:
            hit,at,_,_,o,_=scene.ray_cast(deps,Vector(loc), (Vector((-769 if z<50 else -827,y,z))-Vector(loc)).normalized())
            print('SIGHT',y,z,at,o.name if hit else 'sky',flush=True)
    if view=='night': scene.view_settings.exposure=.06
    if view == 'shop':
        shop_portrait()
    kit.shot(name,loc,aim,lens=lens,mood=mood,size=(1920,1080) if final else (960,540),
             dof=2.8 if view=='shop' else None,
             samples=160 if final else (8 if name.startswith('check-') else 10))


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if args and args[0]=='checks' and (HERE/'street.blend').exists():
        kit.reopen('street')
        CHECKS.update({int(k):v for k,v in json.loads(bpy.context.scene['check_views']).items()})
    elif args and args[0]=='card':
        kit.reopen('street')
        index=int(args[1])
        shoot('card-'+str(index),('hero','shop','night')[index-1],True)
    else:
        build(args)
    if args and args[0]=='signs':
        sign_proofs()
        for view in args[1:]: shoot('sign-view-'+view,view)
    if args and args[0]=='checks':
        for v in args[1:]: shoot('check-'+v,v)
    if args and args[0]=='look':
        for v in args[2:]: shoot(args[1]+('-'+v if len(args)>3 else ''),v)
