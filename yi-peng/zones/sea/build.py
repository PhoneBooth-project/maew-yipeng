"""ทะเลเชียงใหม่ • a road that someone forgot to end.

Run through blender -b --factory-startup --python build.py
Add -- look n | polish | proof | card 1..3 | studio for photographs.
With -- delivery, export the game first and then photograph all three cards.
"""
import bpy, math, sys, random
import numpy as np
from math import sin,cos,atan2,pi,tau
from mathutils import Vector, Euler, Matrix
from pathlib import Path

BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE.parents[1]/'lib'))
import kit as k
import props as p
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if args and args[0] in ('look','proof','polish'): (BASE/'refs').mkdir(exist_ok=True)
S=k.fresh('sea')
rng=random.Random(108)
U=rng.uniform
water=S['sea_level']
perch=-1.304
cx,cy=zip(*S['coast'])
coast=lambda x: float(np.interp(x,cx,cy))
def height(x,y):
    d=y-coast(x)
    return max(-9,-3.6+(d+14)*.0275) if d<-14 else -2+d*1.6/14 if d<0 else min(0,-2+d/9)
def land(x,y,b=0): return (x,y,height(x,y)+b)
def swash(x,d,b=0): return land(x,coast(x)+d,b)
def wave(x,d):
    return water+.005+.029*sin(d*3+.63*sin(x*.89)+cos(d*.78+x*.28))+.014*sin(x*1.43+d*5)
def skin(grid,mat,b):
    for a,c in zip(grid,grid[1:]):
        for j in range(len(a)-1): b.face([a[j],a[j+1],c[j+1],c[j]],mat)

def beach():
    # Exact land-sea profile, with all source knots retained at both cut edges.
    xs=sorted({-150,150,*[x for x in cx if -150<x<150],*range(-145,150,5)})
    bands=[None,-14,-2.55,0,1.3,3,5,8,12,18,30,60,95,125,None]
    v=[]; faces=[]; idx=[]
    for i,x in enumerate(xs):
        for j,d in enumerate(bands):
            y=coast(x)+d if d is not None else (160 if j else -140)
            o=len(v); v.append(land(x,y))
            if i*j:
                faces.append((o-len(bands)-1,o-1,o,o-len(bands)))
                idx.append(0 if j<5 else 1 if j<7 else 2 if j<=9 else 3)
    k.obj('Salt • wet line • dune',v,(faces,idx),[wet,sand,beige,grass])
    k.collide_mesh(v,faces)
    # The depth fence follows the 30 cm contour. Leave the jetty free.
    stops=sorted([-150,150,-77.58,-74.42,*[x for x in cx if -150<x<150 and abs(x+76)>1.58]])
    for a,b in zip(stops,stops[1:]):
        if a==-77.58: continue
        dy=coast(b)-coast(a)
        k.collide('WALL',(math.hypot(b-a,dy)+.08,.19,3.),((a+b)/2,(coast(a)+coast(b))/2-2.69,-1.3),(0,0,atan2(dy,b-a)))
    # Mesh waves fade into the surrounding sea. Coast-relative vertices ensure
    # that the first breaker tracks the supplied polyline around both bends.
    xs=np.linspace(-150,150,451)
    offsets=[None,-84.,-55.,-37.,-28.,*np.arange(-22.,1.23,.31)]
    v=[]; f=[]
    for j,d in enumerate(offsets):
        for i,x in enumerate(xs):
            o=len(v); v.append((x,-140 if d is None else coast(x)+d,water if d is None else wave(x,d)))
            if i*j: f.append((o-452,o-451,o,o-1))
    k.obj('Andaman shallows',v,f,k._sea(),smooth=True)
    # Short torn ribbons with a lace of secondary bubbles.
    for di,dist in enumerate(k.LOOK['sea']['breakers']):
        for i in range(45 if di<4 else 21):
            x=U(-147,136); length=min(U(1.2,12),149-x)
            off=U(-.37,.37)-dist
            n=int(length*9); a=None
            for j in range(n+1):
                t=j/n; xx=x+length*t
                d=off+.21*sin(xx*1.36+di)+.042*sin(xx*4.4)+U(-.026,.026)
                width=(.009+.018*sin(xx*3)**2)*sin(pi*t)**.6*U(.27,1.45)
                y=coast(xx)+d; z=wave(xx,d)+.036
                b=[(xx,y-width,z),(xx,y+width,z+.009)]
                if a and rng.random()>.36: debris.face([*a,*b[::-1]],foam)
                if rng.random()<.41: debris.face([(xx,y-.14,z),(xx+.028,y-.121,z),(xx-.008,y-.105,z)],foam)
                a=b

def lamp(x,y,z,idx,scale=1.):
    outside=abs(x)>149 or y<-139
    p.place('street_lamp',(x,y,z),scale=scale,dense=outside)
    if not outside and z>height(x,y)+.02:
        built.rod(land(x,y,-.1),(x,y,z),.18,iron,8)
    if idx and not outside: k.mark(f'LAMP_{idx}',(x,y,z+3.88*scale),color='#ffb557',reach=8.5)
    if abs(y)<85: lights.append(((x,y,z+3.87*scale),125,.45))

def lane(y): return 67.45+(y-160)*.662
def road():
    # Two carriageways meet the five overlapping surveyed centre lines. The
    # island narrows to a double saffron line where the road reaches the surf.
    def edge(y,side,u,lift=.033):
        spread=max(0,min(1,(y-20)/118))
        inner=.19+.52*spread
        joins=S['joins']
        reach=max(side*(q['at'][0]-lane(160))+q['width']/2 for q in joins)
        r=inner+(6.43+(reach-.71-6.43)*spread)*u
        x=lane(y)+side*r
        return land(x,y,lift)
    for side in (-1,1):
        for j in range(-24,160):
            if j%2 and j>24: continue
            end=j+(2 if j>=24 else 1)
            mat=pave if j>=138 else tar
            for a,b,col,h in [(0,1,mat,.033),(.017,.035,yellow,.049),(.96,.978,stripe,.048),(.47,.49,stripe,.048)]:
                if a==.47 and j%8>=4: continue
                xs=np.linspace(a,b,7 if not a and j<25 else 2)
                skin([[edge(y,side,u,h) for u in xs] for y in (j,end)],col,built)
        for y in range(9,153,18):
            x=lane(y)+side*(7.4+7.9*min(1,max(0,(y-20)/118)))
            lamp(*land(x,y),None)
    for j in range(9):
        y=4.15-j*12.4; x=lane(y)-6.84
        lamp(x,y,max(-3.85,height(x,y)),j+1,1.03)
    for j in range(9,15):
        y=4.15-j*12.4; x=lane(y)-6.84
        lamp(x,y,-3.85,None)
    for j in range(26,150,5):
        x=lane(j)
        p.place('grass',land(x,j),j,scale=.78)
    k.mark('SPAWN',land(57.4,155,.04),-.585)
    k.mark('RIDE_1',land(54,155,.04),-.585)

def truck():
    # Fit both axles to the left carriageway. The double stripe now runs
    # between the camera and the truck, clear of the stepping stones.
    x=-40.52; y=coast(x)-2.32
    yaw=-math.atan(.662)
    dx=height(x+1,y)-height(x,y); dy=height(x,y+1)-height(x,y)
    pitch=math.atan(dy*cos(yaw)-dx*sin(yaw))
    roll=-math.atan((dx*cos(yaw)+dy*sin(yaw))*cos(pitch))
    pos=Vector(land(x,y,.033)); angles=(pitch,roll,yaw)
    R=Euler(angles).to_matrix()
    def tr(a,b,c): return pos+R@Vector((a,b,c))
    p.place('red_truck',pos,angles)
    k.collide('WALL',(2.,4.48,2.21),tr(0,0,1.14),angles)
    # Two raised bamboo rails carry the strings clear of the roof rack.
    for side in (-1,1):
        a=.738*side
        for yy in (-1.92,.98):
            built.rod(tr(a,yy,2.39),tr(a,yy,3.53),.024,stick)
        built.rod(tr(a,-1.92,3.53),tr(a,.98,3.53),.021,stick)
        for j in range(6):
            anchor=tr(a,-1.78+j*.513,3.53)
            p.place(p.LANTERNS[(j+side)%6],anchor,scale=.932)
    for yy in (-1.92,.98):
        built.rod(tr(-.738,yy,3.53),tr(.738,yy,3.53),.021,stick)
        for xx in (-.27,.27): p.place('lantern_round',tr(xx,yy,3.53),scale=.98)
    lights.append((tr(0,-.65,3.),166.,.65))
    for xx in (-.57,.57): lights.append((tr(xx,2.31,1.04),38.,.2))
    k.mark('LAMP_11',tr(0,-.4,3.2),color='#ff9555',reach=6.)
    k.mark('LAMP_12',tr(0,2.4,1.1),color='#ffc26c',reach=7.)
    k.mark('LANTERN_2',swash(x+3.36,.93,.88))
    for side in (-.91,.91):
        for yy in (-1.38,1.39):
            foot=tr(side,yy,0.)
            assert .58<lane(foot.y)-foot.x<6.1
            assert abs(foot.z-height(foot.x,foot.y)-.033)<.003
            hub=tr(side,yy,.44)
            tyres.append((hub.x,hub.y))
            for j in range(64):
                a=tau*j/64; r=U(.4,.57)
                xx=hub.x+r*cos(a); v=hub.y+r*sin(a); h=wave(xx,v-coast(xx))+.035
                debris.face([(xx,v,h),(xx+.102,v-.035,h),(xx+.047,v+.048,h+.012)],foam)
    for i in range(7):
        u=i/6; yy=y+u*5.5+.37; xx=lane(yy)-7.74-.21*sin(6*u)
        stone(xx,yy,.73,.64,.47,top=max(-1.899,height(xx,yy)+.11))
    for x,y in ((x+1.75,y+.68),(x-1.4,y-.37)):
        k.mark('FX_surf_'+str(x),(x,y,-1.91),kind='mist')

def stone(x,y,a,b,h,top=None,solid=True,ang=None):
    z=height(x,y)
    angle=ang if ang is not None else U(-pi,pi)
    base=z-h*.27 if top is None else top-.89*h
    o=p.place('rock',(x,y,base),angle,(a,b,h))
    if solid: k.collide('FLOOR',(1.28*a,.91*b,h*.85),(x,y,base+.422*h),(0,0,angle))
    return o

class Surface:
    """Scalar operations shared by the wet stone and aerated water shaders."""
    def __init__(self,mat):
        self.new=mat.node_tree.nodes.new
        self.link=mat.node_tree.links.new
        self.pos=self.new('ShaderNodeNewGeometry').outputs['Position']
        self.pbr=next(q for q in mat.node_tree.nodes if q.type=='BSDF_PRINCIPLED')

    def op(self,kind,*args):
        node=self.new('ShaderNodeMath'); node.operation=kind
        for i,x in enumerate(args):
            if hasattr(x,'links'): self.link(x,node.inputs[i])
            else: node.inputs[i].default_value=x
        return node.outputs[0]

    def fade(self,x,a,b,lo=0.,hi=1.):
        n=self.new('ShaderNodeMapRange'); n.interpolation_type='SMOOTHSTEP'
        self.link(x,n.inputs[0])
        for i,v in enumerate((a,b,lo,hi),1): n.inputs[i].default_value=v
        return n.outputs[0]

    def noise(self,scale,detail=3):
        n=self.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale
        n.inputs['Detail'].default_value=detail
        self.link(self.pos,n.inputs[0]); return n.outputs[0]


def salt_film(s,surface):
    # The first lace edge curls over a 1.5 m return flow. At grazing angles
    # shading the water itself keeps every small bubble attached to a wave.
    N,K,M,F=s.new,s.link,s.op,s.fade
    a=N('ShaderNodeAttribute'); a.attribute_name='offshore'
    whorl=s.noise(1.12,4)
    shore=M('ADD',a.outputs['Fac'],F(whorl,.22,.78,-.33,.33))
    shore=M('ADD',shore,F(s.noise(6.8),.25,.75,-.083,.083))
    # A sharp leading crest with frayed edges followed by progressively more
    # isolated traces. Distant breakers lose contrast in the same water.
    front=film=0.
    for i,dist in enumerate(k.LOOK['sea']['breakers']):
        weight=(1.,.61,.32,.20,.14,.09)[i]
        front=M('MAXIMUM',front,F(M('ABSOLUTE',M('SUBTRACT',shore,dist)),.005,.135,weight,0.))
        trail=M('MULTIPLY',F(shore,dist-.035,dist+.06),F(shore,dist+.065,dist+1.5,weight,0.))
        film=M('MAXIMUM',film,trail)
    # Broken rings where the shallow wash curls around a tyre.
    for x,y in tyres:
        v=N('ShaderNodeVectorMath'); v.operation='DISTANCE'
        K(s.pos,v.inputs[0]); v.inputs[1].default_value=(x,y,water)
        r=M('ADD',v.outputs['Value'],F(whorl,.32,.68,-.084,.081))
        front=M('MAXIMUM',front,F(M('ABSOLUTE',M('SUBTRACT',r,.368)),.015,.18,.72,0.))
        film=M('MAXIMUM',film,F(r,.34,.76))
    # Irregular cells and much smaller pin bubbles share a thin milky skin.
    cells=N('ShaderNodeTexVoronoi'); cells.voronoi_dimensions='2D'
    cells.feature='DISTANCE_TO_EDGE'; cells.inputs['Scale'].default_value=13.5
    drift=N('ShaderNodeTexNoise'); drift.inputs['Scale'].default_value=3.9
    drift.inputs['Detail'].default_value=3.; K(s.pos,drift.inputs[0])
    ripple=N('ShaderNodeVectorMath'); ripple.operation='SCALE'
    ripple.inputs['Scale'].default_value=.112; K(drift.outputs['Color'],ripple.inputs[0])
    curl=N('ShaderNodeVectorMath'); curl.operation='ADD'
    K(s.pos,curl.inputs[0]); K(ripple.outputs[0],curl.inputs[1])
    K(curl.outputs[0],cells.inputs['Vector'])
    web=F(cells.outputs['Distance'],.012,.109,1.,0.)
    pin=N('ShaderNodeTexVoronoi'); pin.voronoi_dimensions='2D'
    pin.inputs['Scale'].default_value=48.; K(curl.outputs[0],pin.inputs['Vector'])
    beads=F(M('ABSOLUTE',M('SUBTRACT',pin.outputs['Distance'],.255)),.025,.116,1.,0.)
    islands=F(s.noise(3.8),.369,.59)
    gaps=F(s.noise(23.,2),.32,.58)
    texture=M('ADD',M('MULTIPLY',web,.435),M('MULTIPLY',beads,.29))
    rim=M('MULTIPLY',front,M('ADD',gaps,texture))
    wake=M('MULTIPLY',film,M('ADD',.068,M('MULTIPLY',texture,gaps)))
    alpha=M('MULTIPLY',islands,M('ADD',rim,wake))
    foam=N('ShaderNodeBsdfPrincipled')
    foam.inputs['Base Color'].default_value=(*k.lin('#e3faf4'),1)
    foam.inputs['Roughness'].default_value=.35
    foam.inputs['Emission Color'].default_value=(*k.lin('#bde2eb'),1)
    foam.inputs['Emission Strength'].default_value=.17
    bump=N('ShaderNodeBump'); bump.inputs['Distance'].default_value=.006
    bump.inputs['Strength'].default_value=.5
    K(texture,bump.inputs['Height']); K(bump.outputs[0],foam.inputs['Normal'])
    mix=N('ShaderNodeMixShader'); K(M('MINIMUM',alpha,.94),mix.inputs[0])
    K(surface,mix.inputs[1]); K(foam.outputs[0],mix.inputs[2])
    return mix.outputs[0]


def shallows():
    # Refract the view of the sloping sand in the stills. The game uses its
    # own animated shader on the same WATER_ mesh.
    o=bpy.data.objects['Andaman shallows']; me=o.data
    xyz=np.empty((len(me.vertices),3),'f4')
    me.vertices.foreach_get('co',xyz.ravel())
    depth=np.interp(xyz[:,0],cx,cy)-xyz[:,1]
    a=me.attributes.new('offshore','FLOAT','POINT')
    a.data.foreach_set('value',depth.astype('f4'))
    c=np.clip((depth+.13)/7.1,0,1)
    a=me.attributes.new('shelf','FLOAT','POINT')
    road=np.clip((8.3-abs(xyz[:,0]-lane(xyz[:,1])))/1.45,0.,1.)
    clear=road*np.clip((5.1-depth)/3.15,0,1)
    a.data.foreach_set('value',np.maximum(1.-c**.55,.91*clear).astype('f4'))
    road_attr=me.attributes.new('road_shelf','FLOAT','POINT')
    road_attr.data.foreach_set('value',clear.astype('f4'))
    m=k._sea(); t=m.node_tree; N,K=t.nodes.new,t.links.new
    att=N('ShaderNodeAttribute'); att.attribute_name='shelf'
    out=next(q for q in t.nodes if q.type=='OUTPUT_MATERIAL')
    shader=out.inputs[0].links[0].from_socket
    tr=N('ShaderNodeBsdfRefraction'); tr.inputs[0].default_value=(.65,.98,.91,1)
    tr.inputs['IOR'].default_value=1.065; tr.inputs['Roughness'].default_value=.032
    mix=N('ShaderNodeMixShader'); K(att.outputs['Fac'],mix.inputs[0])
    # Let the double yellow line show through the first two metres. A small
    # refracted component makes its edges move across the wet asphalt.
    path=N('ShaderNodeAttribute'); path.attribute_name='road_shelf'
    s=Surface(m)
    clear_glass=N('ShaderNodeBsdfRefraction')
    clear_glass.inputs['IOR'].default_value=1.006
    clear_glass.inputs['Roughness'].default_value=.009
    clear_glass.inputs[0].default_value=(.86,.985,.961,1.)
    ref=N('ShaderNodeMixShader')
    K(s.op('MULTIPLY',path.outputs['Fac'],.64),ref.inputs[0])
    K(tr.outputs[0],ref.inputs[1]); K(clear_glass.outputs[0],ref.inputs[2])
    K(shader,mix.inputs[1]); K(ref.outputs[0],mix.inputs[2])
    K(salt_film(s,mix.outputs[0]),out.inputs[0])
    # The roughness of the high tide line changes across a few centimetres.
    t=wet.node_tree; pbr=next(q for q in t.nodes if q.type=='BSDF_PRINCIPLED')
    pbr.inputs['Coat Weight'].default_value=.82; pbr.inputs['Coat Roughness'].default_value=.13
    for n in t.nodes:
        if n.type=='BUMP': n.inputs['Distance'].default_value=.009

def outside_water():
    # Keep the city plane outside the rectangle so it cannot mask the sand.
    sea=bpy.data.objects['CtxSea']; me=sea.data
    if me.attributes.get('offshore'): return
    v=[]; f=[]
    for x,y,u,w in [(-30000,-30000,-150,30000),(150,-30000,30000,30000),(-150,-30000,150,-140),(-150,160,150,30000)]:
        base=len(v); v.extend(((x,y,-2),(u,y,-2),(u,w,-2),(x,w,-2))); f.append(tuple(range(base,base+4)))
    me.clear_geometry(); me.from_pydata(v,[],f); me.update()
    seas=me.attributes.new('offshore','FLOAT','POINT')
    seas.data.foreach_set('value',np.full(len(v),500.,'f4'))

def valley(mat,dist,layer):
    """Cool moist belts cling to slopes below the saddle and thin on summits."""
    t=mat.node_tree; N,K=t.nodes.new,t.links.new
    pos=N('ShaderNodeNewGeometry').outputs['Position']
    pbr=next(q for q in t.nodes if q.type=='BSDF_PRINCIPLED')
    altitude=N('ShaderNodeSeparateXYZ'); K(pos,altitude.inputs[0])
    f=N('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=11/dist; f.inputs['Detail'].default_value=4.
    K(pos,f.inputs['Vector'])
    mapping=N('ShaderNodeMapRange'); mapping.inputs[1].default_value=.3
    mapping.inputs[2].default_value=.69; mapping.inputs[3].default_value=-.017*dist
    mapping.inputs[4].default_value=.017*dist; K(f.outputs[0],mapping.inputs[0])
    shift=N('ShaderNodeMath'); shift.operation='ADD'; K(altitude.outputs[2],shift.inputs[0]); K(mapping.outputs[0],shift.inputs[1])
    m=N('ShaderNodeMapRange'); m.inputs[1].default_value=(.026+layer*.006)*dist
    m.inputs[2].default_value=(.063+layer*.021)*dist; K(shift.outputs[0],m.inputs[0])
    ramp=N('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color=(0,0,0,1)
    ramp.color_ramp.elements[1].color=(0,0,0,1); ramp.color_ramp.interpolation='B_SPLINE'
    ramp.color_ramp.elements.new(.32).color=(.68,.68,.68,1)
    K(m.outputs[0],ramp.inputs[0])
    mx=N('ShaderNodeMixRGB'); K(ramp.outputs[0],mx.inputs[0])
    K(pbr.inputs['Base Color'].links[0].from_socket,mx.inputs[1]); mx.inputs[2].default_value=(*k.lin('#b1c3cc'),1)
    K(mx.outputs[0],pbr.inputs['Base Color'])


def folds():
    # The last folds of the DEM are echoed as islands on the dream side.
    # Use sightline slopes so a saddle always frames the setting sun.
    noise=np.random.default_rng(129)
    for layer,dist in enumerate((430,780,1410,2760,5100)):
        tone=k.LOOK['haze']['ridges'][layer]
        mat=k.mat('M_ridge_stone_'+str(layer),tone)
        if layer: valley(mat,dist,layer)
        u=np.linspace(-1.42,1.15,426)
        left=-.96+layer*.065; right=.37-layer*.103
        mass=np.exp(-((u-left)/(.21+.003*layer))**2)*(.108+.04*layer)
        mass+=np.exp(-((u-right)/.245)**2)*(.109+.03*layer)
        mass+=np.exp(-((u-.56)/.3)**2)*(.137+.029*layer)
        mass+=np.exp(-((u+.31)/.15)**2)*(.009*layer)
        mass+=np.exp(-((u+1.16)/.12)**2)*.17
        mass*=.93+.065*np.cos(24*u+layer*5)+.032*np.sin(u*77-layer)+.026*np.sin(139*u+layer)
        mass+=noise.uniform(-.003,.003,len(u))
        mass-=.043-layer*.006
        pts=[]
        for h in np.linspace(-1,1,26):
            r=dist*(1+h*.24+.015*np.sin(6*u+layer))
            z=mass*(1-abs(h)**1.45)+.012*np.sin(29*u+2*h+layer)*abs(h)
            z+=.004*np.sin(121*u+h*7)*abs(h)
            z-=.033*h*h
            pts.append(np.stack((-r-12,r*u,dist*z-2.),axis=1))
        points=np.array(pts); stride=len(u)
        i,j=np.meshgrid(np.arange(stride-1),np.arange(len(pts)-1))
        base=(j*stride+i).ravel()
        faces=np.stack((base,base+1,base+1+stride,base+stride),axis=1)
        k.obj('Blue promontory',points.reshape(-1,3),faces,mat,collection='Beauty',smooth=True)
        if layer>2: continue
        # Fragment the nearer tree line. Every crown sinks into its hill.
        a=points[:14].reshape(-1,3); a=a[a[:,2]>-.4]
        radius=noise.uniform(.002,.0075,len(a))*dist
        shape=np.array([[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[.14,.14,1.21],[.02,.04,-1.34]])
        tri=np.array([(i,(i+1)%4,4) for i in range(4)]+[((i+1)%4,i,5) for i in range(4)])
        V=a[:,None,:]+shape[None]*radius[:,None,None]
        F=tri[None]+(np.arange(len(a))*6)[:,None,None]
        k.obj('Shore forest',V.reshape(-1,3),F.reshape(-1,3),mat,collection='Beauty',smooth=True)

def wrack():
    # Holes between the gravel are still visible from 0.6 m.
    drift=k.mat('M_bleached_wood','#a58861')
    for x,d,ax,ay in ((-16.5,1.1,-2.55,.63),(-21.8,3.51,2.12,.17),(-25.5,2.53,1.22,-.17),(-44,1.,-3.12,-.2),(-6.8,2.,2.1,.54)):
        a=Vector(swash(x,d,.085)); b=Vector(swash(x+ax,d+ay,.075)); mid=(a+b)/2+Vector((.16,-.042,.062))
        built.rod(a,mid,.069,drift,9,.116); built.rod(mid,b,.112,drift,9,.078)
        for i in range(4):
            pt=mid.lerp(b,i*.14)
            built.rod(pt,pt+Vector((U(-.38,.43),U(-.14,.33),U(.1,.42))),.048,drift,6,.017)
    for i in range(145):
        x=U(-29,-13); d=U(.36,3.9)
        if sin(x*2+d*.7)<-.16: continue
        r=U(.026,.157)
        p.place('rock',swash(x,d,-.012),U(0,tau),(r,r*.81,r*U(.43,.71)))
    for i in range(62):
        x=U(-145,145); d=rng.choice([-1,1])*U(.8,6.5)
        if -48<x<-11 or abs(x+76)<9 or abs(x-20)<5: continue
        r=U(.46,2.35); stone(x,coast(x)+d,r,r*.91,r*U(.7,1.2))



def jetty():
    x=-76; line=coast(x)
    z=-1.048
    start=line+8.55; end=line-26.5
    for i in range(113):
        y=start-.31*i
        built.block((x+U(-.027,.027),y,z-.062+U(-.008,.008)),(3.26+U(-.15,.15),.293,.124),wood,U(-.006,.006))
        for side in (-1,1):
            built.rod((x+side*1.23,y,z-.03),(x+side*1.23,y,z+.018),.024,iron,6)
    k.collide('FLOOR',(3.19,35.07,.23),(x,(start+end)/2,z-.115))
    for side in (-1,1):
        xx=x+side*1.44
        built.block((xx,(start+end)/2,z-.206),(.177,35.1,.187),wood)
        k.collide('WALL',(.19,24,1.5),(xx,end+11.95,z+.55))
        last=z
        for i in range(11):
            y=start-3.45*i
            h=z+U(.72,1.14)
            built.rod((xx,y,-5.9),(xx,y,h),.121,wood,10,.114)
            for j in range(4):
                built.turn([(.126,-.24+j*.033),(.126,-.216+j*.033)],rope,10,(xx,y,h),False)
            if i>0:
                a=Vector((xx,y,h-.18)); b=Vector((xx,y+3.45,last-.18))
                for j in range(8):
                    def c(t): return a.lerp(b,t)+Vector((0,0,-.88*t*(1-t)))
                    built.rod(c(j/8),c((j+1)/8),.031,rope,5)
            if i%3==1: p.place('oil_lamp',(xx,y,h))
            last=h
        built.rod((xx,end,-4.9),(xx,end,1.68),.11,wood)
    k.collide('WALL',(3.2,.14,1.63),(x,end,z+.5))
    built.rod((x-1.75,end,1.68),(x+1.75,end,1.68),.091,wood)
    for i in range(5): p.place(p.LANTERNS[i],(x+(.57*i-1.14),end,1.66),rot=1.83*i)
    for side,y,angle in ((1,end+4.7,-.09),(-1,end+10,.081),(1,end+16,.12)):
        xx=x+side*2.832
        p.place('longboat',(xx,y,water),angle)
        built.rod((xx-sin(angle)*3.5,y+cos(angle)*3.5,water+.58),(x+side*1.44,y+3.8,z+.23),.019,rope)
        p.place('basket',(xx,y,water+.6),scale=.73)
        p.place('oil_lamp',(xx,y-1.24,water+.59))
    p.place('jar',(x+.83,end+1.88,z))
    p.place('basket',(x+.93,end+2.54,z))
    p.place('crate',(x-1.06,end+3,z))
    p.place('candle',(x-1.06,end+3,z+.445))
    k.mark('LANTERN_1',(x,end+2.68,z+.79))
    k.mark('LAMP_10',(x,end,.79),color='#ffae53',reach=6.)
    k.mark('FX_flotsam',(x+5,end+3,water),kind='krathong')
    lights.append(((x,end,.55),96,.54))
    for i in range(11):
        xx=x+U(5.,12.); yy=end+U(-6,7)
        p.place('krathong',(xx,yy,water+.031),rot=i*.788,scale=1.45)


def guide(i,pos):
    x,y,z=pos
    k.mark(f'LANTERN_{i}',pos)
    k.mark(f'LAMP_{10+i}',pos,color='#ff9753',reach=5.5)
    lights.append((pos,81.,.32))

def sand_tower():
    # A remembered Pi Mai Mueang offering. The bamboo retaining rings
    # get progressively lighter as the cone rises.
    x=3.8; y=coast(x)+8.1; z=height(x,y)
    for i in range(6):
        r=1.69-i*.243
        built.turn([(r,-.22),(r,.145),(r-.145,.29)],sand,32,(x,y,z))
        for t in (.109,.153):
            built.turn([(r+.009,t-.016),(r+.002,t+.014)],stick,32,(x,y,z),False)
        for j in range(16):
            a=tau*j/16
            built.rod((x+r*cos(a),y+r*sin(a),z-.018),(x+r*cos(a),y+r*sin(a),z+.18),.017,stick,4)
        z+=.27
    built.turn([(.359,-.12),(.183,.42),(.043,.78)],beige,20,(x,y,z))
    k.collide('WALL',(2.16,2.16,2.1),(x,y,z-.73))
    papers=[k.mat('CLOTH_vow_'+c,c) for c in ('cloth_red','cloth_yellow','cloth_white','cloth_pink','cloth_orange')]
    for i in range(23):
        a=i*2.4; r=.31+(i%6)*.245
        pt=Vector((x+r*cos(a),y+r*sin(a),z+.21-(i%6)*.27))
        tip=pt+Vector((.23*cos(a),.23*sin(a),.65+U(.2,.6)))
        built.rod(pt-Vector((0,0,.29)),tip,.008,stick,4)
        built.face([tip,tip+Vector((.29,.092,-.127)),tip-Vector((0,0,.182))],papers[i%5])
    for i in range(10):
        a=tau*i/10
        p.place('oil_lamp',(x+1.42*cos(a),y+1.42*sin(a),z-1.33),scale=1.46)
    for s in (-1,1):
        a=land(x+2.21*s,y); b=(*a[:2],a[2]+3.24)
        built.rod(a,b,.04,stick,8)
        p.place('flag',b,rot=.54)
        if s>0:
            c=Vector(b)+Vector((0,-.48,-.1))
            built.rod((b[0],b[1],b[2]-.1),c,.028,stick)
            p.place('lantern_lotus',c,scale=1.53)
    guide(4,land(x+2.69,y-2.16,.85))
    k.mark('FX_vows',land(x-1.9,y,.55),kind='petals')

def swing():
    # A rain tree bends seaward. The cane seat is wrapped through its two
    # rope loops. Cut ends of each cane are visible from the walking path.
    bark=k.mat('M_swing_bark','#483428')
    leaf=[k.mat('LEAF_arch'+str(i),c) for i,c in enumerate(('#264337','#495c24','#73923c','#29482b'))]
    def branch(a,b,r,t):
        built.rod(a,b,r,bark,9,t)
    root=Vector(land(-16.8,6.55,-.13))
    pts=[root,Vector((-16.92,6.32,.85)),Vector((-16.85,5.81,2.61)),Vector((-17.74,4.37,3.51)),Vector((-18.6,1.77,3.85))]
    for j in range(4): branch(pts[j],pts[j+1],.43-j*.08,.36-j*.085)
    for i in range(6):
        a=tau*i/6; tip=land(root.x+1.42*cos(a),root.y+1.42*sin(a),.02)
        branch(pts[0].lerp(pts[1],.38),tip,.214,.043)
    k.collide('WALL',(.88,.87,3.),(root.x,root.y,root.z+1.5))
    swing_a=Vector((-17.74,4.37,3.51)); swing_b=Vector((-18.6,1.77,3.85))
    for t in (.21,.56):
        a=swing_a.lerp(swing_b,t); b=Vector((a.x,a.y,height(a.x,a.y)+.54))
        built.rod(a,b,.021,rope)
        for x in (-.184,.184): built.rod(b+Vector((0,0,.235)),b+Vector((x,0,0)),.018,rope)
    for j in range(6):
        dx=(j-2.5)*.076
        a=swing_a.lerp(swing_b,.15); b=swing_a.lerp(swing_b,.62)
        built.rod(land(a.x+dx,a.y,.54),land(b.x+dx,b.y,.54),.038,stick,9)
    tether=swing_a.lerp(swing_b,.972)
    hook=tether-Vector((0,0,2.66))
    built.rod(tether,hook,.009,rope,4)
    p.place('lantern_octagon',hook,rot=.31,scale=1.15)
    guide(3,land(-20.44,4.42,.87))
    # Dappled fringe on the windward side, with a near bough above the lens.
    for j,end in enumerate([(-14,-1.6,.39),(-16,1.3,.79),(-19.6,.6,2.56),(-21.9,6.4,4.9),(-17.4,9.6,4.2),(-13,6.4,4.47),(-14.1,-2.95,.61)]):
        bend=Vector(end)
        root=pts[2] if j in (0,5,6) else pts[3]
        mid=root.lerp(bend,.63)+Vector((-.14,0,.61))
        branch(root,mid,.14,.089); branch(mid,bend,.095,.033)
        for i in range(12):
            v=mid.lerp(bend,i/11)
            a=i*2.4
            twig=v+Vector((U(-1.3,.46),cos(a)*.96,U(-.31,.54)))
            built.rod(v,twig,.036,bark,5,.016)
            for n in range(5):
                q=twig+Vector((U(-.76,.44),U(-.79,.79),U(-.47,.38)))
                built.rod(twig,q,.013,bark,4,.005)
                for ii in range(7):
                    u=twig.lerp(q,ii/7)
                    f=U(0,tau)
                    slope=U(-.95,.43); length=U(.07,.178); colour=rng.choice(leaf)
                    # Paired blades with a raised midrib and a hooked tip.
                    for hand in (-1,1):
                        angle=f+hand*1.14
                        d=Vector((cos(angle),sin(angle),slope+.16*hand))*length
                        w=Vector((-d.y,d.x,.086*length*hand))*.238
                        spine=u+d*.37+Vector((0,0,.106*length))
                        far=u+d*.72+Vector((0,0,.072*length))
                        tip=u+d-Vector((0,0,.135*length))
                        built.face([u,spine-w,spine+w],colour)
                        built.face([spine-w,far-w*.68,far+w*.68,spine+w],colour)
                        built.face([far-w*.68,tip,far+w*.68],colour)
    for a in (-2.3,-.8,.2,1.9): p.place('grass',land(-16.8+cos(a),6.55+sin(a)),a)

def dunes():
    for x in range(-135,139,9):
        if -58<x<-5: continue
        d=U(15,31); y=coast(x)+d
        if x<-31 and .274<(y+.22)/(-16.8-x)<.49: y+=11.
        if abs(x-lane(y))<24: continue
        p.place(rng.choice(['rain_tree','dipterocarp','jackfruit','coconut_palm']),land(x,y,-.16),U(0,tau),U(.78,1.1))
        for j in range(4):
            p.place('shrub',swash(x+U(-4,4),d+U(-4,2),-.09),U(0,tau),U(.5,1.3))
    for j in range(72):
        y=U(24,153); x=lane(y)+rng.choice([-1,1])*U(18,39)
        p.place(rng.choice(['bamboo','dipterocarp','rain_tree','banana']),land(x,y,-.24),U(0,tau),U(.65,1.19),dense=j%3!=0)
    for j in range(62):
        x=U(-139,140); y=U(26,139)
        if x<-31 and .274<(y+.22)/(-16.8-x)<.49: y+=13.
        if abs(x-lane(y))>17:
            p.place(rng.choice(['bamboo','dipterocarp','rain_tree','banana']),land(x,y,-.24),U(0,tau),U(.7,1.29),dense=True)
    # The last stalls are open along the green edge of the beach.
    for j in range(5):
        x=-63-j*4.13; d=14.1; xx=x-.63
        p.place('umbrella',swash(x,d),j*.63,1.11)
        p.place('bench',swash(x,d-.72),.025)
        p.place('pot_plant',swash(x+1.4,d-.1),scale=.6)
        p.place('basket',swash(xx,d-1.15))
        p.place('oil_lamp',swash(x,d-.72,.49))
        p.place('lantern_cylinder',swash(xx,d-.63,2.44),j*.64)
    for j in range(12):
        x=-52-j*6; y=coast(x)+8.76
        if abs(x+76)>2: lamp(*land(x,y),None,.83)


def tide_stain(mat):
    """Patches of moss follow the damp band above the wet, reflective foot."""
    s=Surface(mat)
    M,F,K=s.op,s.fade,s.link
    split=s.new('ShaderNodeSeparateXYZ'); K(s.pos,split.inputs[0])
    z=M('ADD',split.outputs['Z'],F(s.noise(2.4),.27,.72,-.094,.094))
    grit=s.noise(17.,5); z=M('ADD',z,F(grit,.31,.69,-.024,.024))
    damp=F(z,-1.92,-1.747,1.,0.)
    moss=M('MULTIPLY',F(z,-1.98,-1.82),F(z,-1.74,-1.56,1.,0.))
    moss=M('MULTIPLY',moss,F(M('ADD',s.noise(5.),grit),1.,1.27,0.,.78))
    pbr=s.pbr.inputs
    colour=pbr['Base Color'].links[0].from_socket
    tint=s.new('ShaderNodeMixRGB')
    K(moss,tint.inputs[0]); K(colour,tint.inputs[1]); tint.inputs[2].default_value=(*k.lin('#576331'),1)
    wetting=s.new('ShaderNodeMixRGB'); wetting.blend_type='MULTIPLY'
    K(damp,wetting.inputs[0]); K(tint.outputs[0],wetting.inputs[1])
    wetting.inputs[2].default_value=(.28,.43,.47,1.)
    K(wetting.outputs[0],pbr['Base Color'])
    K(F(z,-1.94,-1.72,.16,.66),pbr['Roughness'])
    K(damp,pbr['Coat Weight']); pbr['Coat Roughness'].default_value=.085
    bump=s.new('ShaderNodeBump'); bump.inputs['Distance'].default_value=.008
    bump.inputs['Strength'].default_value=.37
    K(grit,bump.inputs['Height']); K(pbr['Normal'].links[0].from_socket,bump.inputs['Normal'])
    K(bump.outputs[0],pbr['Normal'])


def worn_plate(layers,thin,wear):
    # Round the corners in plan, then cut a different bite from every edge.
    # The narrow shoulder rolls through three cross sections into the top.
    side=layers[1]
    rings=[[] for _ in range(3 if thin else 5)]
    for i in range(len(side)):
        j=(i+1)%len(side)
        trim=wear(.09,.21)
        size=wear(.75,1.15)*(.017,.045,.094)[(i+int(wear(0,3)))%3]
        mid=wear(.34,.65); half=min(.15,size/max(.1,(side[j]-side[i]).length))
        def softened(loop):
            p=loop[i]
            a=p.lerp(loop[i-1],trim); b=p.lerp(loop[j],trim)
            corner=(a+2*p+b)*.25
            return [a,corner,b]+[p.lerp(loop[j],t) for t in (mid-half,mid,mid+half)]
        for n,(base,wall,top) in enumerate(zip(*(softened(row) for row in layers))):
            tooth=size if n==4 else wear(.001,.011)
            inward=Vector((top.x-wall.x,top.y-wall.y,0)).normalized()
            top+=inward*tooth+Vector((0,0,-.36*tooth))
            wall+=inward*(tooth*wear(.4,1.))
            wall.z=min(wall.z,top.z-.013)
            if thin:
                profile=base,wall,top
            else:
                knee=wall.lerp(top,.43)+Vector((0,0,.012))
                heel=base.lerp(wall,.115)+inward*.004
                profile=base,heel,wall,knee,top
            for ring,v in zip(rings,profile): ring.append(v)
    return rings


def reef():
    shale=[k.mat('M_wave_stone_'+str(i),c,.23 if i<2 else .54) for i,c in enumerate(('#222d33','#303c41','#57534c','#796956','#625849'))]
    for mat in shale: tide_stain(mat)
    wear=random.Random(204).uniform
    chalk=k.mat('M_chipped_stone','#d2ae88',.57)
    void=k.mat('M_shadow_stone','#28282c')
    weed=k.mat('LEAF_kelp','#556527')
    shell=k.mat('M_cowrie','#ffe4b2')
    flesh=k.mat('M_star_coral','#d45726')
    def ledge(x,y,r,w,h,ang,base):
        # A common bedding angle ties a group together. Alternate thin dark
        # partings, displaced plates, clipped corners and a low wet foot.
        def pt(u,v,z):
            return Vector((x+r*u*cos(ang)-w*v*sin(ang),y+w*v*cos(ang)+r*u*sin(ang),base+h*(z+.083*u-.05*v)))
        rim=[(-1,-.5),(-.71,-.89),(-.35,-.91),(-.17,-.83),(.28,-1.),(.92,-.69),(1,.08),(.83,.56),(.21,.9),(-.42,.82),(-.93,.39)]
        rim=[(u+U(-.094,.094),v+U(-.084,.084)) for u,v in rim]
        shift=U(-.31,.25)
        for i,(z,t,s) in enumerate(((0,.285,1),(.28,.405,.96),(.4,.43,.88),(.425,.692,.941),(.683,.708,.84),(.702,.905,.85),(.898,.967,.76))):
            layers=[]
            for a,sz in ((z,s),(t-.035,s*1.02),(t,s*.93)):
                layers.append([pt(u*sz+a*shift,v*sz+.046*sin(i+u*3),a+U(-.038,.038)+.044*sin(5*u+v)) for u,v in rim])
            m=shale[0] if i==0 else void if i in (2,4) else shale[rng.randrange(1 if i<4 else 2,5)]
            plate=worn_plate(layers,i in (2,4),wear)
            if i==6 and x==-21:
                # A smooth patch in the rough crown, wide enough for all
                # four pads. Leave the weathered perimeter untouched.
                plate.append([(x+.67*(v.x-x),y+.67*(v.y-y),perch) for v in plate[-1]])
            built.rings(plate,m,True)
        for i in range(6):
            u=U(-.7,.5); v=U(-.55,.3)
            for j in range(4):
                q=u+U(-.14,.12); d=v+U(.05,.21)
                built.face([pt(u,v,.976),pt(u+.014,v,.976),pt(q+.005,d,.976),pt(q,d,.976)],void)
                u,v=q,d
        for i in range(23):
            j=rng.randrange(len(rim)); a=rim[j]; b=rim[(j+1)%len(rim)]
            u,v=Vector(a).lerp(Vector(b),U(.06,.91))
            z=U(.06,.43); o=pt(u*1.034,v*1.034,z)
            size=U(.017,.049)*min(1,r)
            built.rod(o,o+Vector((u*size,v*size,size*.82)),size,chalk,5,size*.45)
        for i in range(14):
            a=U(0,tau); o=pt(cos(a)*1.036,sin(a)*1.036,.279)
            for j in range(3):
                d=Vector((U(-.06,.09),U(-.07,.07),U(.064,.28)))
                e=Vector((.022,.016,.01))
                built.face([o,o+d*.53+e,o+d,o+d*.5-e],weed)
    for x,y,r,w,h,angle,z in ((-15.88,-3.69,1.38,1.12,.69,-.4,-2.32),(-16.95,-3.94,1.17,.86,.73,-.52,-2.31),
         (-15.3,-2.44,.78,.71,.35,-.65,-2.26),(-15.5,-2.42,.82,.64,.53,.12,-2.2),
         (-17.11,5.71,1.21,.84,.88,.51,-1.78),(-17.91,5.27,.93,.77,.57,.64,-1.67),
         (-21,1.32,1.32,1.03,.84,.3,-2.099),(-21.68,.72,.81,.84,.59,.12,-2.16),
         (-20.02,1.06,.75,.74,.57,.21,-2.08),(-18.8,-4.57,1.23,.92,.54,-.6,-2.26),
         (-23.09,.48,1.18,.96,.41,.36,-2.19),(-15.01,1.39,.76,.65,.39,-.42,-2.05)):
        ledge(x,y,r,w,h,angle,z)
        if y>0: k.collide('FLOOR',(r*1.32,w*1.18,h*.95),(x,y,z+h*.477),(0,0,angle))
    # A tiny rock-pool garden. Water is enclosed by a rim of stone and sand.
    for j,(x,d,r) in enumerate(((19.4,1.4,1.38),(23,1.9,1.65),(-25.4,1.25,.72))):
        y=coast(x)+d; z=height(x,y)+.082
        built.turn([(r*.93,z-.15),(r,z)],pool,24,(x,y,0))
        for i in range(13):
            a=tau*i/13; xx=x+cos(a)*r; yy=y+sin(a)*r
            stone(xx,yy,r*.431,r*.36,U(.26,.5),solid=False,ang=a)
        for i in range(8):
            a=i*2.3999; xx=x+.63*r*cos(a); yy=y+.63*r*sin(a)
            for l in range(5):
                t=l*tau/5+i
                built.face([(xx-.021*sin(t),yy+.021*cos(t),z+.013),(xx+.154*cos(t),yy+.154*sin(t),z+.015),
                            (xx+.021*sin(t),yy-.021*cos(t),z+.013),(xx,yy,z+.051)],flesh)
        k.mark('FX_tide_'+str(j),(x,y,z+.02),kind='fish')
    x=20.41; y=coast(x)+2.96
    stone(x,y,1.55,1.14,1.34,top=height(x,y)+1.)
    built.rod(land(x,y),land(x,y,2.3),.055,wood)
    built.rod(land(x,y,2.28),land(x-.78,y,2.28),.046,wood)
    p.place('lantern_diamond',land(x-.68,y,2.28),scale=1.41)
    guide(5,land(x-2.67,y+1.11,.8))
    for i in range(225):
        x=U(-37.,28); d=U(.43,5.2); r=U(.014,.062); angle=U(0,tau)
        a=Vector(swash(x,d,.018))
        for j in range(5):
            q=angle+j*.323
            built.face([a,a+Vector((cos(q)*r,sin(q)*r,.007)),a+Vector((cos(q+.34)*r,sin(q+.34)*r,.014))],shell if j%2 else chalk)
    # Paw prints wander out of the wrack, double back and leap onto the slab.
    for i in range(31):
        x=-14-i*.204; d=1.23+.4*sin(i*.37)+.091*(-1)**i
        for xx,dd,r in [(0,0,.048),(-.044,.04,.019),(-.063,.01,.021),(-.065,-.023,.019),(-.038,-.048,.018)]:
            pts=[swash(x+xx+r*cos(t),d+dd+r*sin(t),.008) for t in np.arange(0,tau,tau/8)]
            built.face(pts,shale[1])

def wish():
    # Individual long-exposure glints in the moving breaks between crests.
    trim=p.Mesh()
    flame=k.mat('GLOW_sky_core','#ffce6a',glow=13.)
    gold=k.mat('GLOW_fire_on_water','#ff9b36',glow=4.7)
    soft=k.mat('GLOW_copper_on_water','#ff8838',glow=1.23)
    eye=Vector((-12.3,-.43,-.82))
    for i in range(1,15):
        y=1.2-i*12.4; x=lane(y)-6.84
        for j in range(102):
            f=U(.127,.95)
            xx=eye.x+f*(x-eye.x); yy=eye.y+f*(y-eye.y)+U(-.16,.16)*(1+f)
            d=yy-coast(xx)
            if d>-.18: continue
            z=wave(xx,d)+.049 if d>-22 else -1.931
            w=U(.038,.22); h=U(.017,.092)
            sparks.face([(xx-w,yy,z),(xx,yy-h,z),(xx+w,yy,z+.004),(xx,yy+h,z)],gold if j%4==0 or f>.65 else soft)
    for i in range(31):
        f=i/30
        x=-49-f*104; y=coast(-37.35)-3.-f**1.32*41+U(-1.9,1.9)
        z=2.78+f*23.6+U(-1.15,2.9)*(.45+f)
        size=U(.49,.86)
        p.place('sky_lantern',(x,y,z),rot=i*.72,scale=size,dense=x<-149)
        trim.turn([(.27*size,.01*size),(.277*size,.066*size)],wood,12,(x,y,z),False)
        trim.turn([(.055*size,-.077*size),(.123*size,.019*size),(.069*size,.127*size)],flame,8,(x,y,z))
    trim.build('Khom loi hearts','Beauty')


def last_stop():
    # Last tuk-tuk on dry land. Tied cane, sleeping baskets, and wax at the
    # kerb mark the old turn-around now that the road goes out to sea.
    red=k.mat('M_red_curb','#b44a36')
    cable=k.mat('M_wire_iron','#211f20')
    for j in range(42,158,2):
        side=.53*(j-24)/134
        for sign in (-1,1):
            xx=lane(j)+sign*side
            built.block((xx,j,.088),(.17,2.37,.15),stripe if (j//2)%2 else red,-.585)
    for side in (-1,1):
        last=None
        for y in range(34,152,28):
            x=lane(y)+side*(9.34+7.4*min(1,(y-20)/118))
            p.place('wire_pole',land(x,y),rot=-.585)
            if last:
                for u in (-1.09,.69,1.09):
                    a=Vector((last[0]+.833*u,last[1]-.552*u,9.38))
                    b=Vector((x+.833*u,y-.552*u,9.38))
                    for j in range(10):
                        def sag(t): return a.lerp(b,t)-Vector((0,0,4.35*t*(1-t)))
                        built.rod(sag(j/10),sag((j+1)/10),.018,cable,4,caps=False)
            last=(x,y)
        for j in range(28,151,3):
            x=lane(j)+side*(6.82+7.9*min(1,(j-20)/118))
            built.block((x,j,.11),(.18,3.54,.17),beige,-.585)
            if j%12==1: p.place('shrub',land(x+side*.85,j),j,scale=.75)
    for y in (48,112,145):
        x=lane(y)
        left,right=Vector((x-16,y+2,5.23)),Vector((x+16,y-2,5.23))
        for point in (left,right):
            built.rod((point.x,point.y,0),point,.079,stick,7)
        p.lantern_string(left,right,16)
    x=lane(128)-11
    p.place('tuk_tuk',land(x,128,.035),rot=2.51)
    k.collide('WALL',(1.5,3.11,1.97),(x,128,1.02),(0,0,2.51))
    x=lane(88)-11.2
    p.place('umbrella',land(x,88),rot=-.585,scale=1.28)
    p.place('bench',land(x,87.8),rot=.94)
    p.place('crate',land(x-.71,88.83))
    p.place('basket',land(x-.23,89.3))
    p.place('pot_plant',land(x-1,87),scale=.94)
    p.place('lantern_round',land(x+.32,88.42,2.77),rot=.8,scale=1.27)
    k.mark('FX_stop',(x,87.4,.88),kind='fireflies')


def shore():
    global tyres,sparks,pool,iron,wet,sand,beige,grass,foam,pave,tar,yellow,stripe,stick,built,debris,lights,wood,rope
    tyres=[]; lights=[]; built=p.Mesh(); debris=p.Mesh()
    wet=k.mat('M_sand_mirror','#987761',.17)
    sand=k.mat('M_sand_ripple','#cca877',.35)
    beige=k.mat('M_sand_quartz','#e3c894')
    grass=k.mat('M_grass_meadow','#798344')
    foam=k.mat('M_salt_foam','#d4efe4',.39,detail='none')
    pave=k.mat('M_lane_paving','paving')
    tar=k.mat('M_asphalt','#4e5256',.42)
    yellow=k.mat('M_ochre_line','#ffbd35',.26,detail='stone')
    line=Surface(yellow)
    line.pbr.inputs['Coat Weight'].default_value=.77
    line.pbr.inputs['Coat Roughness'].default_value=.124
    line.pbr.inputs['Emission Color'].default_value=(*k.lin('#fbae31'),1)
    split=line.new('ShaderNodeSeparateXYZ'); line.link(line.pos,split.inputs[0])
    sheen=line.fade(split.outputs[2],-2.48,-2.18)
    shine=line.fade(split.outputs[2],-2.12,-1.84,1.,0.)
    fleck=line.fade(line.noise(8.),.27,.67,.26,1.27)
    line.link(line.op('MULTIPLY',line.op('MULTIPLY',sheen,shine),fleck),line.pbr.inputs['Emission Strength'])
    stripe=k.mat('M_worn_line','#e1d8bc')
    stick=k.mat('M_old_bamboo','#bf914e')
    wood=k.mat('M_wet_teak','#594131',.48)
    rope=k.mat('M_rope','#aa8056',detail='cloth')
    pool=k.mat('M_tide_pool','#147c79',.091,.21)
    iron=k.mat('M_nail_iron','#443731',.37,.66)
    sparks=p.Mesh()
    beach(); road(); truck(); shallows(); folds(); wrack()
    jetty(); sand_tower(); swing(); reef(); wish(); dunes(); last_stop()
    sparks.build('Amber glints','Beauty')
    built.build('Road • shoulders and markings')
    debris.build('Salt lace')
    bpy.context.view_layer.update()
    if args and args[0]!='delivery':
        k.paint()
        result=k.check()
        assert not result['broken'],result['broken']

def light(mood):
    # Only the game needs the low-cost crest geometry.
    bpy.data.objects['Salt lace'].hide_render=True
    k.stage(mood)
    k.context(); outside_water()
    for loc,power,size in lights+[((-19.78,.09,.74),55.,.66)]:
        lamp=bpy.data.lights.new('Amber','POINT'); lamp.energy=power
        lamp.color=k.lin('#ffab55'); lamp.shadow_soft_size=size
        o=bpy.data.objects.new('Amber',lamp); k.coll('Stage').objects.link(o); o.location=loc

def moon_disc(loc,aim):
    # Evaluate just the disc in the camera plane. Its direction, cloud cover,
    # atmospheric halo and reflections stay aligned with the kit moon.
    tree=bpy.context.scene.world.node_tree
    N,K=tree.nodes.new,tree.links.new
    radius=math.radians(k.LOOK['sky']['discDegrees'])
    rim=next(n for n in tree.nodes if n.type=='MAP_RANGE'
             and n.inputs[1].default_value<math.cos(radius)<n.inputs[2].default_value
             and n.inputs[1].default_value>.999)
    dot=rim.inputs[0].links[0].from_node
    moon=Vector(dot.inputs[1].default_value)
    sky=dot.inputs[0].links[0].from_socket
    forward=(Vector(aim)-Vector(loc)).normalized()
    depth=N('ShaderNodeVectorMath'); depth.operation='DOT_PRODUCT'
    K(sky,depth.inputs[0]); depth.inputs[1].default_value=forward
    inv=N('ShaderNodeMath'); inv.operation='DIVIDE'; inv.inputs[0].default_value=1.
    K(depth.outputs['Value'],inv.inputs[1])
    plane=N('ShaderNodeVectorMath'); plane.operation='SCALE'
    K(sky,plane.inputs[0]); K(inv.outputs[0],plane.inputs['Scale'])
    dist=N('ShaderNodeVectorMath'); dist.operation='DISTANCE'
    K(plane.outputs[0],dist.inputs[0]); dist.inputs[1].default_value=moon/forward.dot(moon)
    # Convert the original angular soft edge into projected radii.
    for i in (1,2):
        rim.inputs[i].default_value=math.tan(math.acos(rim.inputs[i].default_value))/forward.dot(moon)
    K(dist.outputs['Value'],rim.inputs[0])


def photo(name,view=1,final=False):
    mood='night' if view==3 else 'dusk'
    light(mood)
    bpy.data.objects['Amber glints'].hide_render=view!=1
    if view in (1,2):
        # The tide pool is the kitten's stage. Turn the head alone so the
        # paws stay planted. In the wide view it stands across the picture and
        # looks back over the surf: from behind, without its mask, nobody would
        # know it for a Siamese.
        k.kitten((-21,1.32,perch-.009),heading=.96 if view==2 else .42)
        yaw,pitch=map(math.radians,(15.,2.) if view==2 else (22.,9.))
        arm=bpy.data.objects['KittenRig']; arm.animation_data.action=None
        for name_,share in (('neck.01',.3),('ctrl_head',.7)):
            pb=arm.pose.bones[name_]; b=pb.bone.matrix_local.to_3x3()
            pb.matrix_basis=(b.transposed() @ Matrix.Rotation(yaw*share,3,'Z')
                             @ Matrix.Rotation(-pitch*share,3,'X') @ b).to_4x4()
        for label,point,energy,width,tint in (
                ('Sand bounce',(-19.76,.05,-.09),83,1.55,'#ffdfac'),
                ('Last sunlight',(-22.05,1.97,.22),93,.92,'#ffbd77')):
            lamp=bpy.data.lights.new(label,'AREA')
            lamp.energy=energy if view==2 else energy*.58
            lamp.shape='DISK'; lamp.size=width; lamp.color=k.lin(tint)
            obj=bpy.data.objects.new(label,lamp); obj.location=point
            obj.rotation_euler=(Vector((-21,1.32,-.68))-obj.location).to_track_quat('-Z','Y').to_euler()
            k.coll('Stage').objects.link(obj)
    if view==3:
        cold=bpy.data.lights.new('Moon bounce','AREA')
        cold.energy=174; cold.shape='DISK'; cold.size=5.; cold.color=k.lin('#8bbce6')
        l=bpy.data.objects.new('Moon bounce',cold); l.location=(-37.77,-3.96,1.36)
        l.rotation_euler=(Vector((-40.37,-.10,-1.2))-l.location).to_track_quat('-Z','Y').to_euler()
        k.coll('Stage').objects.link(l)
    loc,aim,lens={1:((-12.3,-.43,-.82),(-95,-13,2.74),26),
                  2:((-17.31,-.033,-.716),(-25,2.36,-.939),47),
                  3:((-32.44,-1.55,-1.14),(-48.17,1.38,1.46),22)}[view]
    if view==3: moon_disc(loc,aim)
    if final:
        cycles=bpy.context.scene.cycles
        cycles.use_adaptive_sampling=True
        cycles.adaptive_threshold=.042
        cycles.max_bounces=6
        cycles.diffuse_bounces=2
    k.shot(name,loc,aim,lens=lens,mood=mood,
           size=(1920,1080) if final else (800,450),samples=160 if final else 12)

def proof():
    (BASE/'checks').mkdir(exist_ok=True)
    light('dusk')
    bpy.data.objects['Amber glints'].hide_render=True
    views={
        'SPAWN':(-34,24,-3),
        'LANTERN_1':(-76.6,coast(-76)-27.1,.56),
        'LANTERN_2':(-40.7,1.3,-.45),
        'LANTERN_3':(-17.8,3.31,.13),
        'LANTERN_4':(3.8,coast(3.8)+8,.21),
        'LANTERN_5':(20.27,coast(20)+2.62,-.12),
    }
    for tag,target in views.items():
        x,y,z=bpy.data.objects[tag].location
        floor=k.floor_at(x,y,z+1.5)
        assert floor is not None and -.1<=z-floor<1.65, (tag,x,y,z,floor)
        k.shot('checks/'+tag,(x,y,floor+.6),target,lens=19,samples=6,size=(640,360))
    k.shot('refs/map',(-22,-76,62),(-30,14,-.5),lens=24,samples=5,size=(720,405))


def _gallery_bounds(obj):
    """Exact world bounds from transformed mesh vertices, not the object box."""
    bpy.context.view_layer.update()
    points = np.array([tuple(obj.matrix_world @ vertex.co) for vertex in obj.data.vertices], dtype=float)
    return points.min(axis=0), points.max(axis=0)


def _gallery_area(name, location, energy, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    data.color = color
    lamp = bpy.data.objects.new(name, data)
    lamp.location = location
    lamp.rotation_euler = (Vector((0, 0, 10.5))-lamp.location).to_track_quat('-Z', 'Y').to_euler()
    k.coll('Stage').objects.link(lamp)
    return lamp


def gallery():
    """Render all 35 props as a seven-by-five cabinet of curiosities."""
    k.stage('dusk')
    sandstone = k.mat('M_gallery_warm_sandstone', '#ae8061', rough=.88, detail='stone')
    sandstone_edge = k.mat('M_gallery_shelf_edge', '#775242', rough=.9, detail='stone')
    slate = k.mat('M_gallery_slate_blue', '#253747', rough=.82, detail='plaster')

    columns, rows = 7, 5
    cell_w, cell_h = 4.25, 4.45
    total_w = columns*cell_w
    # A deep matte wall and thick shelves keep even pale paper props legible.
    k.box('GalleryBackdrop', (total_w+10.0, .42, rows*cell_h+2.1),
          (0, -2.12, rows*cell_h/2-.2), slate, bevel=.16, collection='Beauty')
    for row in range(rows):
        z = row*cell_h-.14
        y = -.12-.08*row
        k.box('GalleryShelf', (total_w+1.15, 3.55, .28), (0, y, z),
              sandstone, bevel=.09, collection='Beauty')
        k.box('GalleryShelfEdge', (total_w+1.2, .18, .46), (0, 1.58, z-.02),
              sandstone_edge, bevel=.07, collection='Beauty')
    # Slim uprights give each item a visual bay without enclosing it.
    for column in range(columns+1):
        x=(column-columns/2)*cell_w
        k.box('GalleryUpright', (.16, .34, rows*cell_h+.25),
              (x, -1.78, rows*cell_h/2-.2), sandstone_edge, bevel=.055,
              collection='Beauty')

    if len(p.NAMES) != columns*rows:
        raise ValueError(f'gallery expects 35 props, found {len(p.NAMES)}')
    for index, name in enumerate(p.NAMES):
        column=index % columns
        row=rows-1-index//columns
        x=(column-(columns-1)/2)*cell_w
        shelf_z=row*cell_h
        # Present vehicles in three-quarter view to show the side rails.
        if name in p.VEHICLES:
            turn=(-1.16, .97, .93)[index % 3]
        else:
            turn=(-.24, .16, -.10, .22)[index % 4]
        item=p.place(name, (0, 0, 0), rot=turn)
        lo,hi=_gallery_bounds(item)
        extent=np.maximum(hi-lo, .001)
        fit=min(3.48/extent[0], 3.50/extent[2], 3.05/extent[1], 17.0)
        item.scale=(fit,fit,fit)
        lo,hi=_gallery_bounds(item)
        center=(lo+hi)/2
        target_y=-.02-.08*row
        item.location += Vector((x-center[0], target_y-center[1], shelf_z+.04-lo[2]))

    # Broad, soft sources provide a cool key and a warm lift under the shelves.
    _gallery_area('GalleryKey', (9.5, 15.0, 25.0), 3100, 10.0, (.70, .82, 1.0))
    _gallery_area('GalleryFill', (-11.0, 10.0, 13.0), 2400, 8.0, (1.0, .72, .53))
    _gallery_area('GalleryTop', (0, 2.0, 28.0), 1100, 7.0, (1.0, .88, .72))

    _gallery_area('CabinetBounce', (1.5, 9.5, 4.8), 4200, 10., (.9,.97,1.))
    camera=bpy.data.objects.get('Shot')
    if camera is None:
        camera=bpy.data.objects.new('Shot', bpy.data.cameras.new('Shot'))
        bpy.context.scene.collection.objects.link(camera)
    camera.data.type='ORTHO'
    camera.data.ortho_scale=32.9
    k.paint()
    aim=(0, -.2, rows*cell_h/2-.3)
    k.shot('props', (0, 43, aim[2]+5.), aim, lens=58, size=(1280,912),
           samples=12, mood='dusk', city=False)
    source=BASE/'props.png'
    destination=BASE.parents[1]/'lib'/'props.png'
    source.replace(destination)
    return destination


if args and args[0]=='studio':
    gallery()
else:
    shore()
    if not args or args[0]=='delivery':
        result=k.finish()
        assert not result['broken'],result['broken']
        if args:
            # The exported colours include baked shadows. Restore the
            # unshaded albedo for Cycles while this same build is in memory.
            k.paint()
            for view in (1,2,3): photo(f'card-{view}',view,True)
    elif args[0]=='look':
        photo('refs/r'+args[1])
        if 'angles' in args:
            photo('refs/close'+args[1],2)
            photo('refs/night'+args[1],3)
        if 'walk' in args: proof()
    elif args[0]=='polish':
        # Five independent small views, from a single scene build.
        (BASE/'checks/details').mkdir(parents=True,exist_ok=True)
        photo('checks/details/leaves',1)
        photo('checks/details/stone',2)
        k.shot('checks/details/lace',(-16.1,-3.07,-.73),(-20.8,.68,-1.98),lens=36,size=(800,450),samples=12)
        photo('checks/details/moon',3)
        k.shot('checks/details/tyres',(-34.02,-1.58,1.62),(-40.2,.18,-1.58),lens=34,mood='night',size=(800,450),samples=12)
        proof()
    elif args[0]=='proof': proof()
    elif args[0]=='card':
        photo('card-'+args[1],int(args[1]),True)
