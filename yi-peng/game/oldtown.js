// The ground of the old town as it is today: carriageways with their paint, kerbs, footpaths, lanes, yards, temple grounds, lawns, and
// what is left of the town wall. city/oldtown.json comes from the map (city/tools/oldtown.py); here it becomes one mesh for
// every square of 250 m, with one material that knows all grounds. Outside this area city.js draws the streets.
import * as T from 'three'
import {UNSEEN} from './sight.js'
import {inPolygon} from './geography.js'

export const KERB=.13
// The grounds of the file come first and keep their order; what is made here follows.
const GROUND={asphalt:.045,concrete:.045,walk:KERB,alley:.036,path:.038,grass:.024,temple:.02,yard:.016,plaza:.032,parking:.028,court:.032,block:.012}
export const KINDS=['asphalt','concrete','walk','alley','path','grass','temple','yard','plaza','parking','court','block','white','yellow','stone','red','moat','brick','fence']
const kindOf=name=>KINDS.indexOf(name)
// Every ring and line of the file: a corner, then steps from corner to corner, in centimetres.
export function corners(list,from=0){
  let x=list[from],z=list[from+1]
  const out=[[x/100,z/100]]
  for(let i=from+2;i<list.length;i+=2){x+=list[i];z+=list[i+1];out.push([x/100,z/100])}
  return out
}
// The parts of a line from a to b that lie outside a box, as pairs of numbers from 0 to 1.
export function outside([ax,az],[bx,bz],[x0,z0,x1,z1]){
  let t0=0,t1=1
  for(const [p,d,lo,hi] of [[ax,bx-ax,x0,x1],[az,bz-az,z0,z1]]){
    if(Math.abs(d)<1e-9){if(p<lo||p>hi)return [[0,1]];continue}
    let a=(lo-p)/d,b=(hi-p)/d
    if(a>b)[a,b]=[b,a]
    t0=Math.max(t0,a);t1=Math.min(t1,b)
  }
  if(t0>=t1)return [[0,1]]
  return [[0,t0],[t1,1]].filter(([a,b])=>b-a>1e-6)
}

// Where somebody walks 13 cm higher: on a footpath. Asked for every step, so the answers are kept.
export function footpath(town){
  const size=town.tile,squares=new Map(),walk=town.kinds.indexOf('walk'),known=new Map()
  for(const [i,j,parts] of town.tiles){
    const list=parts.filter(p=>p[0]===walk).map(p=>{
      const rings=p.slice(1).map(r=>corners(r)),xs=rings[0].map(q=>q[0]),zs=rings[0].map(q=>q[1])
      return {rings,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
    })
    if(list.length)squares.set(i+','+j,list)
  }
  return (x,z)=>{
    const [x0,z0,x1,z1]=town.box
    if(x<x0||x>x1||z<z0||z>z1)return 0
    const key=Math.floor(x*5)*65536+Math.floor(z*5)
    let up=known.get(key)
    if(up===undefined){
      const u=(Math.floor(x*5)+.5)/5,v=(Math.floor(z*5)+.5)/5,list=squares.get(Math.floor(u/size)+','+Math.floor(v/size))
      up=list?.some(p=>u>=p.x0&&u<=p.x1&&v>=p.z0&&v<=p.z1&&inPolygon(u,v,p.rings[0])&&!p.rings.slice(1).some(h=>inPolygon(u,v,h)))?KERB:0
      if(known.size>60000)known.clear()
      known.set(key,up)
    }
    return up
  }
}

// ---------- shapes. `out` collects corners: place, kind, how far along (kerbs, bricks), which way it faces.
const sheet=()=>({p:[],k:[],n:[],i:[]})
function corner(out,x,y,z,kind,along,nx,ny,nz){out.p.push(x,y,z);out.k.push(kind,along);out.n.push(nx,ny,nz);return out.p.length/3-1}
function flat(out,rings,y,kind){
  const shape=rings.map(r=>r.map(([x,z])=>new T.Vector2(x,z)))
  if(shape[0].length<3)return
  // Earcut wants the outline one way round and holes the other; the triangles must face up.
  const first=out.p.length/3,all=shape.flat()
  for(const {x,y:z} of all)corner(out,x,y,z,kind,0,0,1,0)
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(shape[0],shape.slice(1))){
    const up=(all[b].x-all[a].x)*(all[c].y-all[a].y)-(all[b].y-all[a].y)*(all[c].x-all[a].x)<0
    out.i.push(first+a,first+(up?b:c),first+(up?c:b))
  }
}
function quad(out,a,b,c,d,y,kind){
  const up=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0,first=out.p.length/3
  for(const q of up?[a,b,c,d]:[d,c,b,a])corner(out,q[0],y,q[1],kind,0,0,1,0)
  out.i.push(first,first+1,first+2,first,first+2,first+3)
}
// A painted line, whole or in dashes.
export function stripes(points,width,on,off){
  const list=[],h=width/2
  let left=0
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],l=Math.hypot(bx-ax,bz-az)
    if(l<1e-4)continue
    const ux=(bx-ax)/l,uz=(bz-az)/l,piece=(s,e)=>list.push([[ax+ux*s-uz*h,az+uz*s+ux*h],[ax+ux*e-uz*h,az+uz*e+ux*h],[ax+ux*e+uz*h,az+uz*e-ux*h],[ax+ux*s+uz*h,az+uz*s-ux*h]])
    if(!on){piece(0,l);continue}
    let t=left
    for(;t<l;t+=on+off)if(t+on>0)piece(Math.max(0,t),Math.min(l,t+on))
    left=t-l
  }
  return list
}
// The bars of a crossing: across the street, each of them along it.
export function bars([x,z,yaw,across,along]){
  const fx=Math.sin(yaw),fz=Math.cos(yaw),n=Math.max(2,Math.round(across/.95)),list=[]
  for(let i=0;i<n;i++){
    const a=-across/2+across*(i+.24)/n,b=a+across*.52/n,at=(s,f)=>[x-fz*s+fx*f,z+fx*s+fz*f]
    list.push([at(a,-along/2),at(b,-along/2),at(b,along/2),at(a,along/2)])
  }
  return list
}
// A kerb: the stone that shows towards the street, and its top.
function kerb(out,points,kind){
  let way=0
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],l=Math.hypot(bx-ax,bz-az)
    if(l<.02)continue
    const nx=-(bz-az)/l,nz=(bx-ax)/l,w=.15,first=out.p.length/3
    // Both sides stand: which of them is the street does not matter, the other one is inside the footpath.
    for(const s of [1,-1]){
      const k=out.p.length/3
      corner(out,ax+nx*w/2*s,0,az+nz*w/2*s,kind,way,nx*s,0,nz*s);corner(out,bx+nx*w/2*s,0,bz+nz*w/2*s,kind,way+l,nx*s,0,nz*s)
      corner(out,bx+nx*w/2*s,KERB+.012,bz+nz*w/2*s,kind,way+l,nx*s,0,nz*s);corner(out,ax+nx*w/2*s,KERB+.012,az+nz*w/2*s,kind,way,nx*s,0,nz*s)
      s>0?out.i.push(k,k+1,k+2,k,k+2,k+3):out.i.push(k,k+2,k+1,k,k+3,k+2)
    }
    const k=out.p.length/3
    corner(out,ax+nx*w/2,KERB+.012,az+nz*w/2,kind,way,0,1,0);corner(out,bx+nx*w/2,KERB+.012,bz+nz*w/2,kind,way+l,0,1,0)
    corner(out,bx-nx*w/2,KERB+.012,bz-nz*w/2,kind,way+l,0,1,0);corner(out,ax-nx*w/2,KERB+.012,az-nz*w/2,kind,way,0,1,0)
    out.i.push(k,k+1,k+2,k,k+2,k+3)
    way+=l
  }
}
const turn=ring=>ring.reduce((s,[x,z],i)=>{const [u,v]=ring[(i+1)%ring.length];return s+x*v-u*z},0)/2
// The town wall: brick, higher here and lower there where it has fallen, with the teeth of its top where it is whole.
export function townWall(out,ring,height,seed=0){
  if(turn(ring)<0)ring=[...ring].reverse()
  const kind=kindOf('brick'),odd=(x,z)=>{const s=Math.sin(x*1.27+z*2.31+seed)*43758.5;return s-Math.floor(s)}
  const top=(x,z)=>height*(.78+.22*(.5+.5*Math.sin(x*.21+z*.17+seed)))-(odd(Math.round(x/7),Math.round(z/7))>.72?.9:0)
  let way=0
  const upper=[]
  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length],l=Math.hypot(bx-ax,bz-az)
    if(l<.05)continue
    const nx=(bz-az)/l,nz=-(bx-ax)/l,n=Math.max(1,Math.ceil(l/1.25))
    for(let k=0;k<n;k++){
      const a=[ax+(bx-ax)*k/n,az+(bz-az)*k/n],b=[ax+(bx-ax)*(k+1)/n,az+(bz-az)*(k+1)/n],ha=top(...a),hb=top(...b),j=out.p.length/3,s=l*k/n,e=l*(k+1)/n
      upper.push([a,ha])
      corner(out,a[0],0,a[1],kind,way+s,nx,0,nz);corner(out,b[0],0,b[1],kind,way+e,nx,0,nz);corner(out,b[0],hb,b[1],kind,way+e,nx,0,nz);corner(out,a[0],ha,a[1],kind,way+s,nx,0,nz)
      out.i.push(j,j+2,j+1,j,j+3,j+2)
      // Teeth: a brick block on every second piece where nothing has fallen.
      if(k%2===0&&l/n>.7&&ha>height*.86&&hb>height*.86)block(out,a,b,nx,nz,Math.min(ha,hb)-.1,Math.min(ha,hb)+.78,.42,kind,way+s)
    }
    way+=l
  }
  const flatRing=upper.map(([q])=>new T.Vector2(...q)),first=out.p.length/3
  for(const [q,h] of upper)corner(out,q[0],h,q[1],kind,q[0]+q[1],0,1,0)
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(flatRing,[])){
    const A=flatRing[a],B=flatRing[b],C=flatRing[c],up=(B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x)<0
    out.i.push(first+a,first+(up?b:c),first+(up?c:b))
  }
}
// An upright block along a to b, `deep` metres inwards from the side that faces (nx, nz).
function block(out,a,b,nx,nz,y0,y1,deep,kind,along){
  const q=[a,b,[b[0]-nx*deep,b[1]-nz*deep],[a[0]-nx*deep,a[1]-nz*deep]]
  for(let i=0;i<4;i++){
    const c=q[i],d=q[(i+1)%4],l=Math.hypot(d[0]-c[0],d[1]-c[1])||1,ox=(d[1]-c[1])/l,oz=-(d[0]-c[0])/l,j=out.p.length/3
    corner(out,c[0],y0,c[1],kind,along,ox,0,oz);corner(out,d[0],y0,d[1],kind,along+l,ox,0,oz);corner(out,d[0],y1,d[1],kind,along+l,ox,0,oz);corner(out,c[0],y1,c[1],kind,along,ox,0,oz)
    out.i.push(j,j+2,j+1,j,j+3,j+2)
  }
  const j=out.p.length/3
  for(const c of q)corner(out,c[0],y1,c[1],kind,along,0,1,0)
  const up=(q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[1][1]-q[0][1])*(q[2][0]-q[0][0])<0
  up?out.i.push(j,j+1,j+2,j,j+2,j+3):out.i.push(j,j+2,j+1,j,j+3,j+2)
}
export function fence(out,points,height){
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],l=Math.hypot(bx-ax,bz-az)
    if(l<.2)continue
    const nx=(bz-az)/l,nz=-(bx-ax)/l
    block(out,[ax+nx*.09,az+nz*.09],[bx+nx*.09,bz+nz*.09],nx,nz,0,height,.18,kindOf('fence'),0)
    const n=Math.max(1,Math.round(l/3))
    for(let k=0;k<=n;k++){
      const x=ax+(bx-ax)*k/n,z=az+(bz-az)*k/n,ux=(bx-ax)/l*.14,uz=(bz-az)/l*.14
      block(out,[x-ux+nx*.14,z-uz+nz*.14],[x+ux+nx*.14,z+uz+nz*.14],nx,nz,0,height+.14,.28,kindOf('fence'),0)
    }
  }
}
// What stands in the way of feet and wheels, in the form of the houses' outlines.
export function solids(town){
  const list=town.walls.map(([h,...r])=>({polygon:corners(r).map(([x,z])=>({x,z})),height:h/100+.4}))
  for(const [h,...r] of town.fences){
    const p=corners(r)
    for(let i=1;i<p.length;i++){
      const [ax,az]=p[i-1],[bx,bz]=p[i],l=Math.hypot(bx-ax,bz-az)
      if(l<.2)continue
      const nx=(bz-az)/l*.14,nz=-(bx-ax)/l*.14
      list.push({polygon:[{x:ax+nx,z:az+nz},{x:bx+nx,z:bz+nz},{x:bx-nx,z:bz-nz},{x:ax-nx,z:az-nz}],height:h/100})
    }
  }
  return list
}

function geometry(out){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(out.p,3))
  g.setAttribute('town',new T.Float32BufferAttribute(out.k,2))
  g.setAttribute('normal',new T.Float32BufferAttribute(out.n,3))
  g.setIndex(out.i);g.computeBoundingSphere()
  return g
}
// Everything that belongs to one square.
export function tileSheet(town,index){
  const [i,j,parts]=town.tiles[index],out=sheet(),size=town.tile
  for(const [kind,...rings] of parts){const name=town.kinds[kind];flat(out,rings.map(r=>corners(r)),GROUND[name],kindOf(name))}
  const here=q=>Math.floor(q[0]/size)===i&&Math.floor(q[1]/size)===j
  for(const [colour,w,on,off,...r] of town.lines){
    const p=corners(r)
    if(!p.some(here))continue
    for(const q of stripes(p,w/100,on/100,off/100))if(here(q[0]))quad(out,...q,.058,kindOf(colour?'yellow':'white'))
  }
  for(const [colour,...r] of town.shapes){const p=corners(r);if(here(p[0]))flat(out,[p],.06,kindOf(colour?'yellow':'white'))}
  for(const [x,z,yaw,w,d] of town.zebra)if(here([x/100,z/100]))for(const q of bars([x/100,z/100,yaw,w/100,d/100]))quad(out,...q,.062,kindOf('white'))
  for(const [paint,...r] of town.kerbs){
    const p=corners(r)
    // A long kerb is cut where it leaves the square: each piece belongs to the square it begins in.
    let run=[]
    for(let k=0;k<p.length;k++){
      if(k<p.length-1&&here(p[k])){run.push(p[k]);if(!here(p[k+1])){run.push(p[k+1]);kerb(out,run,kindOf(['stone','red','moat'][paint]));run=[]}}
      else if(run.length){run.push(p[k]);kerb(out,run,kindOf(['stone','red','moat'][paint]));run=[]}
    }
  }
  town.walls.forEach(([h,...r],k)=>{const p=corners(r);if(here(p[0]))townWall(out,p,h/100,k)})
  for(const [h,...r] of town.fences){const p=corners(r);if(here(p[0]))fence(out,p,h/100)}
  return out
}

const paintGLSL=/* glsl */`
varying vec3 townAt;
varying vec2 townKind;
float townHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float townNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(townHash(i),townHash(i+vec2(1,0)),f.x),mix(townHash(i+vec2(0,1)),townHash(i+vec2(1,1)),f.x),f.y);
}
// Joints between stones of the size s: 1 in the joint. They fade before they become finer than the dots of the picture.
float townJoint(vec2 p,vec2 s,float w,float wide){
  vec2 q=abs(fract(p/s)-.5)*s,d=s*.5-q;float near=min(d.x,d.y);
  return (1.-smoothstep(w*.5,w*.5+wide,near))*(1.-smoothstep(.12,.34,wide/min(s.x,s.y)));
}
vec3 townColour(vec3 at,float kind,float along,vec3 face,float wide){
  vec2 p=at.xz;
  float slow=townNoise(p*.23),mid=townNoise(p*1.1+7.),grain=mix(townHash(floor(p*46.)),.5,smoothstep(.008,.03,wide));
  float fine=1.-smoothstep(.02,.12,wide);
  int k=int(kind+.5);
  if(k==0||k==9){          // asphalt: patched, worn lighter where the wheels go, with cracks filled with tar
    float patchy=step(.66,townNoise(floor(p*.21+vec2(slow*.4))*3.7));
    float crack=(1.-smoothstep(.003,.010,abs(townNoise(p*1.35+mid*.4)-.5)))*smoothstep(.60,.72,townNoise(p*.11+3.))*fine;
    vec3 c=mix(vec3(.080,.082,.087),vec3(.122,.121,.120),slow*.75)*(.86+.28*mid)*(1.-.16*patchy)*(.86+.28*grain);
    return (k==9?c*1.35:c)*(1.-.34*crack);
  }
  if(k==1||k==3){          // concrete slabs of the lanes
    float j=townJoint(p,vec2(3.1,3.1),.02,wide),stain=smoothstep(.52,.9,townNoise(p*.55+11.));
    return mix(vec3(.262,.254,.234),vec3(.205,.197,.180),slow)*(.88+.2*mid)*(.93+.14*grain)*(1.-.38*j)*(1.-.24*stain);
  }
  if(k==2||k==4||k==8){    // paving: grey stones, a red row now and then
    vec2 s=k==8?vec2(.6,.6):vec2(.4,.4),cell=floor(p/s);
    float tone=mix(townHash(cell),.5,smoothstep(.06,.26,wide)),row=step(mod(cell.x+cell.y*2.,k==8?9.:7.),.5)*(1.-smoothstep(.1,.4,wide));
    vec3 c=mix(vec3(.262,.245,.222),vec3(.322,.304,.276),tone);
    c=mix(c,vec3(.262,.110,.070),max(row,k==4?.35:.10)*(.8+.4*tone));
    return c*(.86+.24*mid)*(.93+.14*grain)*(1.-.44*townJoint(p,s,.012,wide));
  }
  float weeds=townNoise(p*.09+21.)*.56+mid*.20+townNoise(p*4.3)*.14+townNoise(p*13.)*.10;
  if(k==5||k==11&&weeds>.61){   // grass, and the weeds of the yards
    float blade=mix(.5*townNoise(p*vec2(34.,41.))+.5*townNoise(p.yx*vec2(71.,63.)+9.),.5,smoothstep(.02,.08,wide));
    vec3 c=mix(vec3(.060,.118,.022),vec3(.128,.178,.045),slow)*(.72+.42*mid)*(.76+.48*blade);
    return mix(c,vec3(.215,.165,.095),smoothstep(.70,.92,townNoise(p*.42+5.))*.6);
  }
  if(k==6){                // temple ground: swept sand and light stones
    float j=townJoint(p,vec2(1.2,1.2),.02,wide);
    return mix(vec3(.365,.312,.232),vec3(.300,.258,.198),slow)*(.88+.22*mid)*(.94+.12*grain)*(1.-.26*j);
  }
  if(k==10)return mix(vec3(.105,.235,.185),vec3(.085,.195,.165),slow)*(.92+.14*grain);
  if(k==7||k==11){         // yards: old concrete, bare earth between
    float j=townJoint(p,vec2(2.6,2.6),.018,wide),earth=smoothstep(.42,.74,townNoise(p*.17+31.));
    vec3 c=mix(vec3(.248,.237,.212),vec3(.202,.191,.168),slow)*(1.-.3*j);
    return mix(c,vec3(.200,.148,.092),earth*(k==11?.8:.35))*(.84+.28*mid)*(.92+.16*grain);
  }
  // Paint on the road is worn off in places.
  float worn=smoothstep(.60,.86,townNoise(p*3.1))*.34+.16*(1.-grain);
  if(k==12)return mix(vec3(.63,.62,.58),vec3(.17),worn);
  if(k==13)return mix(vec3(.66,.42,.045),vec3(.17),worn);
  if(k==14)return vec3(.385,.368,.335)*(.84+.26*mid)*(.94+.12*grain);
  if(k==15||k==16){        // one metre of colour, one metre of white
    float on=smoothstep(-wide,wide,abs(fract(along*.5)-.5)*2.-.5);
    vec3 c=mix(vec3(.62,.60,.56),k==15?vec3(.475,.040,.028):vec3(.66,.41,.035),on);
    return mix(c,vec3(.34,.32,.29),worn*1.1)*(.88+.2*mid);
  }
  if(k==17){               // old brick: thin courses, washed out, moss in the shade and at the foot
    vec2 q=abs(face.y)>.6?p:vec2(along,at.y);float course=floor(q.y/.082);q.x+=mod(course,2.)*.15;
    vec2 s=vec2(.30,.082),cell=vec2(floor(q.x/s.x),course);
    float tone=mix(townHash(cell),.5,smoothstep(.02,.09,wide)),j=townJoint(q,s,.014,wide),moss=smoothstep(.50,.82,townNoise(vec2(q.x*.7,at.y*.9)+3.)+.24*(1.-smoothstep(0.,1.1,at.y)));
    vec3 c=mix(vec3(.300,.105,.058),vec3(.415,.190,.112),tone)*(.78+.34*townNoise(q*1.7));
    c=mix(c,vec3(.37,.33,.27),j*.55);c=mix(c,vec3(.40,.35,.28),smoothstep(.72,.90,townNoise(q*.62+40.))*.55);
    return mix(c,vec3(.075,.095,.035),moss*.62);
  }
  // A garden wall: whitewash with rain on it.
  float rain=smoothstep(.45,.9,townNoise(vec2((abs(face.x)>abs(face.z)?p.y:p.x)*2.3,at.y*.35)));
  return vec3(.44,.42,.375)*(.84+.22*mid)*(1.-.3*rain)*(1.-.34*(1.-smoothstep(.0,.35,at.y)));
}`
export function townMaterial(){
  const material=new T.MeshStandardMaterial({roughness:.92,metalness:0})
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 town;\nvarying vec3 townAt;\nvarying vec2 townKind;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntownAt=(modelMatrix*vec4(position,1.)).xyz;townKind=town;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+paintGLSL)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 townFace=normalize(cross(dFdx(townAt),dFdy(townAt)));
      float townWide=max(length(dFdx(townAt)),length(dFdy(townAt)));
      diffuseColor.rgb=townColour(townAt,townKind.x,townKind.y,townFace,townWide);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(townKind.x>11.5&&townKind.x<13.5)roughnessFactor=.62;')
  }
  material.customProgramCacheKey=()=>'chiang-mai-old-town-v1'
  return material
}

export function createOldTown(town,scene,{lite=false}={}){
  const group=new T.Group(),material=townMaterial(),far=lite?900:1500
  group.name='OLD_TOWN_GROUND';scene.add(group)
  const middle=k=>[(town.tiles[k][0]+.5)*town.tile,(town.tiles[k][1]+.5)*town.tile]
  const waiting=town.tiles.map((_,k)=>k)
  let x=790,z=60
  return {
    group,material,get pending(){return waiting.length},
    // The squares nearest to the eye first, for about so many milliseconds.
    more(ms=4){
      const begun=performance.now()
      while(waiting.length&&performance.now()-begun<ms){
        let best=0,least=Infinity
        waiting.forEach((k,n)=>{const [u,v]=middle(k),d=(u-x)**2+(v-z)**2;if(d<least){least=d;best=n}})
        const [k]=waiting.splice(best,1),mesh=new T.Mesh(geometry(tileSheet(town,k)),material)
        mesh.name='OLD_TOWN_SQUARE';mesh.receiveShadow=true;mesh.layers.set(UNSEEN)
        mesh.userData.at=middle(k);group.add(mesh)
      }
      return waiting.length
    },
    update(camera){
      x=camera.position.x;z=camera.position.z
      const reach=(far+6*Math.max(0,camera.position.y))**2
      for(const mesh of group.children)mesh.visible=(mesh.userData.at[0]-x)**2+(mesh.userData.at[1]-z)**2<reach
    }
  }
}
