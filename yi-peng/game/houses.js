// The houses of the city: 117,000 outlines of the map, each with walls, storeys, a roof in the colour the satellite sees, and at the
// street the shops that are there today. house-plan.js decides what a house looks like; here it becomes one mesh for every square of
// 500 m. A corner takes 20 bytes: whole numbers for the place, the unit and storey of the wall, and the paint.
import * as T from 'three'
import {UNSEEN} from './sight.js'
import {DARK,EXACT,LOOSE,METAL,ROW,ROWS,SLAB,TILES,area,boxes,cellOf,doors,frontSides,plan,shopCell,units} from './house-plan.js'

const TILE=500,FAR=4500,FAR_SHARE=.4,FINE=512
// From high up by day the houses get fewer with the distance, the small ones first: [share of the houses, up to which part of `bare` metres].
const THIN=[[.4,.65],[.15,.85],[.05,1.05]],GONE=1.25
export const readRoofs=(file,n)=>{const b=new Uint8Array(file);if(b.length!==n)throw new Error('roofs.bin belongs to another map: '+b.length+' roofs, '+n+' houses');return b}
// Kinds, floors and shops of the old town, by the number of the house.
export function readShops(file){
  const known=new Map(),shops=new Map()
  for(const [id,kind,floors] of file?.kinds??[])known.set(id,{kind,floors})
  for(const [id,word,x,z] of file?.shops??[]){if(!shops.has(id))shops.set(id,[]);shops.get(id).push({word:file.words[word],x,z})}
  return {known,shops}
}

// ---------- a list of corners that grows
export class Sheet{
  constructor(n=4096){this.n=0;this.at=new Float32Array(n*3);this.wall=new Uint16Array(n*4);this.tint=new Uint8Array(n*4);this.index=[]}
  grow(){const bigger=(a,T)=>{const b=new T(a.length*2);b.set(a);return b};this.at=bigger(this.at,Float32Array);this.wall=bigger(this.wall,Uint16Array);this.tint=bigger(this.tint,Uint8Array)}
  // u and v: units and storeys of a wall, metres of a roof.
  corner(x,y,z,u,v,seed,code,c){
    if(this.n*3>=this.at.length)this.grow()
    const k=this.n++,a=k*3,b=k*4
    this.at[a]=x;this.at[a+1]=y;this.at[a+2]=z
    this.wall[b]=Math.min(65535,Math.max(0,Math.round(u*FINE)));this.wall[b+1]=Math.min(65535,Math.max(0,Math.round(v*FINE)));this.wall[b+2]=seed;this.wall[b+3]=code
    this.tint[b]=Math.min(255,c[0]*255);this.tint[b+1]=Math.min(255,c[1]*255);this.tint[b+2]=Math.min(255,c[2]*255);this.tint[b+3]=255
    return k
  }
  face(a,b,c,d){this.index.push(a,b,c);if(d!==undefined)this.index.push(a,c,d)}
  // Seen from above and from below.
  both(a,b,c,d){this.face(a,b,c,d);d===undefined?this.index.push(a,c,b):this.index.push(a,c,b,a,d,c)}
}

// Corners of a side as somebody in the street sees it: from the left to the right.
export function side(points,i,turned){
  const a=points[i],b=points[(i+1)%points.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l*turned,nz=(b[0]-a[0])/l*turned
  return (b[0]-a[0])*nz-(b[1]-a[1])*nx>0?{from:a,to:b,l,nx,nz,back:false}:{from:b,to:a,l,nx,nz,back:true}
}
// Ground and floors above in one number: the shader takes the one or the other by the storey.
const both=(ground,upper)=>ground+256*upper
const PARAPET=.62

export function addHouse(out,p,points,groundAt,shops=null){
  const turned=area(points)<0?1:-1,mid=points.reduce(([x,z],q)=>[x+q[0]/points.length,z+q[1]/points.length],[0,0]),base=groundAt(...mid),top=base+p.height,{seed,wall}=p
  const placed=shops?doors(points,p.sides,shops):[]
  for(let i=0;i<points.length;i++){
    const s=side(points,i,turned),{n,part}=units(s.l),{ground,upper}=p.sides[i],own=(seed+i*977)&65535
    if(s.l<.05)continue
    const at=t=>[s.from[0]+(s.to[0]-s.from[0])*t,s.from[1]+(s.to[1]-s.from[1])*t],y0=groundAt(...s.from),y1=groundAt(...s.to)
    const panel=(t0,t1,u0,u1,code)=>{
      const a=at(t0),b=at(t1),ya=y0+(y1-y0)*t0-.05,yb=y0+(y1-y0)*t1-.05
      out.face(out.corner(a[0],ya,a[1],u0,0,own,code,wall),out.corner(b[0],yb,b[1],u1,0,own,code,wall),out.corner(b[0],top,b[1],u1,p.storeys,own,code,wall),out.corner(a[0],top,a[1],u0,p.storeys,own,code,wall))
    }
    if(part){panel(0,1,.5-n/2,.5+n/2,both(ROW.indexOf(p.kind==='temple'?'gilt':'rear'),ROW.indexOf(p.kind==='temple'?'gilt':p.kind==='teak'?'boards':'rear')));continue}
    const here=placed.filter(d=>d.side===i).map(d=>[s.back?n-1-d.unit:d.unit,shopCell(d.word)]).sort((a,b)=>a[0]-b[0])
    let u=0
    for(const [unit,cell] of here){
      if(unit>u)panel(u/n,unit/n,u,unit,both(ground,upper))
      panel(unit/n,(unit+1)/n,unit,unit+1,both(EXACT+cell,upper));u=unit+1
    }
    if(u<n)panel(u/n,1,u,n,both(ground,upper))
  }
  const cap=(y,code,c)=>{
    const shape=points.map(([x,z])=>new T.Vector2(x,z)),first=out.n
    for(const [x,z] of points)out.corner(x,y,z,x-mid[0]+60,z-mid[1]+60,seed,code,c)
    for(const [a,b,c2] of points.length===3?[[0,1,2]]:points.length===4&&convex(points)?[[0,1,2],[0,2,3]]:T.ShapeUtils.triangulateShape(shape,[])){
      const A=points[a],B=points[b],C=points[c2],up=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])<0
      up?out.face(first+a,first+b,first+c2):out.face(first+a,first+c2,first+b)
    }
  }
  const list=boxes(points)
  if(p.top==='flat'){
    cap(top,SLAB,p.roof)
    const rim=wall.map(v=>v*.93),code=both(EXACT+cellOf('plaster_stained'),0)
    for(let i=0;i<points.length;i++){
      const {from:a,to:b,l,nx,nz}=side(points,i,turned)
      if(l<.3)continue
      const n=l/4,w=.16,y=top+PARAPET
      out.face(out.corner(a[0],top,a[1],0,.03,seed,code,rim),out.corner(b[0],top,b[1],n,.03,seed,code,rim),out.corner(b[0],y,b[1],n,.22,seed,code,rim),out.corner(a[0],y,a[1],0,.22,seed,code,rim))
      const c=[a[0]-nx*w,a[1]-nz*w],d=[b[0]-nx*w,b[1]-nz*w]
      out.face(out.corner(a[0],y,a[1],0,0,seed,SLAB,rim),out.corner(b[0],y,b[1],1,0,seed,SLAB,rim),out.corner(d[0],y,d[1],1,1,seed,SLAB,rim),out.corner(c[0],y,c[1],0,1,seed,SLAB,rim))
      out.face(out.corner(d[0],top,d[1],n,.03,seed,code,rim),out.corner(c[0],top,c[1],0,.03,seed,code,rim),out.corner(c[0],y,c[1],0,.22,seed,code,rim),out.corner(d[0],y,d[1],n,.22,seed,code,rim))
    }
    const b=list[0]
    // The head of the stairs, on every second roof that has room for it.
    if(b&&b.w>6.5&&b.d>6.5&&seed%5<3)hut(out,b,top,seed,wall)
    return p
  }
  const covered=list.reduce((s,b)=>s+b.w*b.d,0)
  if(list.length>1||Math.abs(area(points))<.97*covered)cap(top-.02,SLAB,p.roof.map(v=>v*.6))
  const code=p.top==='tiles'?TILES:METAL,over=p.top==='tiles'?.58:.4
  list.forEach((b,k)=>slope(out,b,top-(k?.18*k:0),p,code,over,seed,wall))
  return p
}
const convex=p=>{let sign=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],c=p[(i+2)%p.length],k=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(k*sign<0)return false;if(k)sign=k}return true}
function hut(out,b,y,seed,c){
  const cos=Math.cos(b.turn),sin=Math.sin(b.turn),ox=(b.w/2-2.2)*(seed%2?1:-1),oz=(b.d/2-2.2)*(seed%3?1:-1),w=1.5,h=2.35,q=[[-w,-w],[w,-w],[w,w],[-w,w]].map(([u,v])=>[b.x+(ox+u)*cos-(oz+v)*sin,b.z+(oz+v)*cos+(ox+u)*sin])
  const code=both(EXACT+cellOf('plaster_stained'),0)
  for(let i=0;i<4;i++){
    const s=side(q,i,area(q)<0?1:-1)
    out.face(out.corner(s.from[0],y,s.from[1],0,0,seed,code,c),out.corner(s.to[0],y,s.to[1],.75,0,seed,code,c),out.corner(s.to[0],y+h,s.to[1],.75,.75,seed,code,c),out.corner(s.from[0],y+h,s.from[1],0,.75,seed,code,c))
  }
  const k=q.map(([x,z])=>out.corner(x,y+h,z,1,1,seed,SLAB,c)),up=(q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[1][1]-q[0][1])*(q[2][0]-q[0][0])<0
  up?out.face(...k):out.face(k[3],k[2],k[1],k[0])
}
// A roof over one box: two slopes and gables, or four slopes. Its underside is there too, for whoever stands below the eaves.
function slope(out,b,top,p,code,over,seed,wall){
  const long=b.w>=b.d,L=(long?b.w:b.d)/2,S=(long?b.d:b.w)/2,turn=b.turn+(long?0:Math.PI/2),cos=Math.cos(turn),sin=Math.sin(turn)
  // A wide house has a flatter roof, not one like a mountain.
  const k=Math.min(p.slope,(p.kind==='temple'||p.kind==='teak'?5.4:3.5)/S)
  const at=(u,v)=>[b.x+u*cos-v*sin,b.z+v*cos+u*sin],rise=k*S,low=top-k*over,c=p.roof,up=(S+over)*Math.hypot(1,k)
  const put=(u,v,y,a,e)=>{const [x,z]=at(u,v);return out.corner(x,y,z,a,e,seed,code,c)}
  if(p.gable||L-S<.4&&p.top==='metal'){
    const e=L+over*.75,ridge=top+rise
    for(const s of [1,-1]){
      // v runs up the slope, u along the eaves.
      const a=put(-e,s*(S+over),low,0,0),d=put(e,s*(S+over),low,2*e,0),f=put(e,0,ridge,2*e,up),g=put(-e,0,ridge,0,up)
      s>0?out.both(a,d,f,g):out.both(d,a,g,f)
    }
    const code2=both(EXACT+cellOf(p.kind==='teak'?'teak_boards':p.kind==='temple'?'temple_wall':'plaster_blank'),0)
    for(const s of [1,-1]){
      const q=[at(s*L,S),at(s*L,-S),at(s*L,0)],[x0,z0]=q[0],[x1,z1]=q[1],m=q[2],n=S/2
      const a=out.corner(x0,top,z0,0,.05,seed,code2,wall),d=out.corner(x1,top,z1,n,.05,seed,code2,wall),f=out.corner(m[0],top+rise,m[1],n/2,Math.min(.95,.05+rise/3.2),seed,code2,wall)
      s>0?out.face(a,d,f):out.face(d,a,f)
    }
    return
  }
  const r=Math.max(0,L-S),ridge=top+rise,e=L+over
  for(const s of [1,-1]){
    const a=put(-e,s*(S+over),low,0,0),d=put(e,s*(S+over),low,2*e,0),f=put(r,0,ridge,e+r,up),g=put(-r,0,ridge,e-r,up)
    if(r>.05)s>0?out.both(a,d,f,g):out.both(d,a,g,f)
    else s>0?out.both(a,d,f):out.both(d,a,f)
    const h=put(s*e,S+over,low,0,0),i=put(s*e,-S-over,low,2*(S+over),0),j=put(s*r,0,ridge,S+over,up)
    s>0?out.both(h,i,j):out.both(i,h,j)
  }
}

// ---------- the material. One picture of 64 cells for the walls, a second one for what shines in them after dark.
const glsl=/* glsl */`
uniform sampler2D houseSheet,houseLight,houseMask;
uniform highp usampler2D houseRows;
uniform float houseOn,houseCells;
flat varying vec2 houseId;
varying vec2 houseUnit;
varying vec3 houseTint,houseAt;
uint townMix(uint a,uint b,uint c){uint h=a*374761393u+b*668265263u+c*2246822519u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
#ifdef HOUSE_DEEP
uniform sampler2D houseDepth;
// How far behind the wall the picture is at a spot of a cell, in metres; what stands out in front is below zero.
float houseBehind(vec2 p,int id,vec2 gx,vec2 gy){p=clamp(p,.004,.996);return textureGrad(houseDepth,(vec2(float(id%8),float(id/8))+vec2(p.x,1.-p.y))/8.,gx,gy).r*2.-.5;}
// Where the line of sight ends that meets the wall at p. slide: how far it moves along the wall for every metre behind it.
vec2 houseLook(vec2 p,vec2 slide,int id,vec2 gx,vec2 gy){
  // Things are thin: whoever looks past a motorbike sees what is behind it, not the motorbike drawn out to the back wall.
  float t=-.36,before=t,open=t;bool met=false;
  for(int i=0;i<15;i++){
    float d=houseBehind(p+slide*t,id,gx,gy);
    if(d>t)open=t;
    else if(t-d<.26){met=true;break;}
    before=t;t+=.134;
  }
  // Nothing met: as far as the way is open, that is the edge of the room.
  if(!met){before=open;t=open+.134;}
  for(int i=0;i<5;i++){float m=(before+t)*.5;if(houseBehind(p+slide*m,id,gx,gy)<=m)t=m;else before=m;}
  return p+slide*(met?t:before);
}
#endif
float houseHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float houseNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(houseHash(i),houseHash(i+vec2(1,0)),f.x),mix(houseHash(i+vec2(0,1)),houseHash(i+vec2(1,1)),f.x),f.y);}`
const colour=/* glsl */`
float houseRough=.88;
vec3 houseGlow=vec3(0.);
float houseGloss=0.;
{
  int seed=int(houseId.x+.5),code=int(houseId.y+.5),low=code&255,high=code>>8;
  vec2 dx=dFdx(houseUnit),dy=dFdy(houseUnit);
  vec3 ax=dFdx(houseAt),ay=dFdy(houseAt);
  float wide=max(length(ax),length(ay)),turnOf=dx.x*dy.y-dx.y*dy.x;
  if(low>=${TILES}){
    vec3 face=normalize(cross(dFdx(houseAt),dFdy(houseAt)));
    float under=step(face.y*sign(dot(face,cameraPosition-houseAt)),-.02);
    vec2 p=houseUnit;
    vec3 c=houseTint;
    float old=houseNoise(p*.55+houseId.x*.13),fine=1.-smoothstep(.05,.26,wide);
    if(low==${TILES}){
      float row=p.y/.31,shift=mod(floor(row),2.)*.5,line=smoothstep(.0,.16,fract(row)),seam=smoothstep(.0,.14,abs(fract(p.x/.23+shift)-.5));
      c*=(.80+.36*old)*mix(1.,(.62+.38*line)*(.80+.20*seam)*(.90+.2*houseHash(vec2(floor(p.x/.23+shift),floor(row))+houseId.x)),fine);
      c=mix(c,vec3(.055,.058,.036),smoothstep(.62,.95,houseNoise(p*.23+9.))*.45);
      houseRough=.86;
    }else if(low==${METAL}){
      float rib=abs(fract(p.x/.38)-.5)*2.;
      c*=(.86+.22*old)*mix(1.,.84+.24*smoothstep(.55,.95,rib),1.-smoothstep(.05,.20,wide));
      c=mix(c,vec3(.150,.070,.034),smoothstep(.66,.93,houseNoise(vec2(p.x*.9,p.y*.22)+houseId.x))*.42);
      houseRough=.52;
    }else{
      c*=(.80+.34*old)*(.93+.14*houseNoise(p*3.7));
      c=mix(c,vec3(.075,.078,.072),smoothstep(.55,.88,houseNoise(p*.21+houseId.x*.7))*.40);
    }
    diffuseColor.rgb=mix(c,c*.20,under);
  }else{
    vec2 cell=floor(houseUnit),f=houseUnit-cell;
    uint own=townMix(uint(seed),uint(cell.x)+1u,uint(cell.y)+1u),same=townMix(uint(seed),0u,cell.y<.5?0u:1u);
    int row=cell.y<.5?low:high,id;
    if(row>=${EXACT})id=row-${EXACT};
    else id=int(texelFetch(houseRows,ivec2(int(((own%100u<(cell.y<.5?${LOOSE.ground}u:${LOOSE.upper}u)?own:same)>>8)%16u),row),0).r);
    // Every second one the other way round.
    bool turned=(own&64u)!=0u;
    #ifdef HOUSE_DEEP
    // Metres along the wall and up it for one unit, from what the neighbouring dots of the picture say.
    vec3 along=(ax*dy.y-ay*dx.y)/turnOf,up=(ay*dx.x-ax*dy.x)/turnOf;
    #endif
    if(turned){f.x=1.-f.x;dx.x=-dx.x;dy.x=-dy.x;}
    f=clamp(f,.004,.996);
    float far=max(length(dx),length(dy)),keep=min(1.,.30/max(far,1e-5));
    vec2 gx=vec2(dx.x,-dx.y)*keep/8.,gy=vec2(dy.x,-dy.y)*keep/8.;
    #ifdef HOUSE_DEEP
    // For whoever stands in the street and looks in. Beside a wall, or along it, the picture stays a picture.
    // The last row of pictures is bare wall, and a lattice of small blocks is too fine for it.
    float away=length(houseAt-cameraPosition);
    if(away<38.&&id<56&&id!=36&&abs(turnOf)>1e-12){
      vec3 look=(houseAt-cameraPosition)/away,face=normalize(cross(along,up));
      float into=abs(dot(look,face));
      vec2 slide=vec2(dot(look,along)/dot(along,along),dot(look,up)/dot(up,up))/max(into,.34);
      if(turned)slide.x=-slide.x;
      f=clamp(houseLook(f,slide*.66*smoothstep(1.8,4.6,away)*(1.-smoothstep(20.,38.,away))*(1.-smoothstep(.0045,.0125,far))*smoothstep(.36,.70,into),id,gx,gy),.004,.996);
    }
    #endif
    vec2 at=(vec2(float(id%8),float(id/8))+vec2(f.x,1.-f.y))/8.;
    vec4 pic=vec4(textureGrad(houseSheet,at,gx,gy).rgb,textureGrad(houseMask,at,gx,gy).r);
    // Neighbours in a row have painted their fronts at different times.
    vec3 paint=houseTint*(.90+.20*float((own>>16)%16u)/15.);
    if((own>>20)%9u==0u)paint=mix(paint,paint.zyx*vec3(1.05,1.,.95),.55);
    vec3 c=pic.rgb*mix(vec3(.86),paint*1.52,pic.a);
    float high0=houseUnit.y*3.2,streak=smoothstep(.52,.92,houseNoise(vec2(houseUnit.x*9.+houseId.x,houseUnit.y*.8)));
    c*=1.-.22*streak*pic.a;
    c*=1.-.34*exp(-high0*2.1);
    diffuseColor.rgb=c;
    houseGloss=(1.-pic.a)*(1.-smoothstep(.02,.14,dot(pic.rgb,vec3(.33))));
    houseRough=mix(.88,.30,houseGloss);
    if(houseOn>0.){
      // Shops stay open in the evening; upstairs every third window has a light.
      float awake=cell.y<.5?.74:.36;
      float on=step(float((own>>4)%128u)/128.,awake*houseOn)*(.72+.5*float((own>>12)%8u)/7.);
      houseGlow=textureGrad(houseLight,at,gx,gy).rgb*on*2.4;
    }
  }
}`
// Three sheets: the pictures, what shines in them, and where there is plaster that takes the colour of the house.
export function houseMaterial(sheet,light,mask,depth=null){
  const rows=new T.DataTexture(new Uint8Array(ROW.flatMap(name=>ROWS[name])),16,ROW.length,T.RedIntegerFormat,T.UnsignedByteType)
  rows.internalFormat='R8UI';rows.magFilter=rows.minFilter=T.NearestFilter;rows.unpackAlignment=1;rows.needsUpdate=true
  const material=new T.MeshStandardMaterial({roughness:.88,flatShading:true}),uniforms={houseSheet:{value:sheet},houseLight:{value:light},houseMask:{value:mask},houseRows:{value:rows},houseOn:{value:1},...depth?{houseDepth:{value:depth}}:{}}
  // With a fourth sheet the rooms behind the shop fronts have depth.
  if(depth)material.defines={...material.defines,HOUSE_DEEP:''}
  material.userData.uniforms=uniforms
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 wall;
      attribute vec4 tint;
      flat varying vec2 houseId;
      varying vec2 houseUnit;
      varying vec3 houseTint,houseAt;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      houseId=wall.zw;houseUnit=wall.xy/${FINE}.;houseTint=tint.rgb;houseAt=(modelMatrix*vec4(position,1.)).xyz;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+glsl)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+colour)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=houseRough;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float houseFar=length(houseAt-cameraPosition);
      #ifdef DAY
        houseGlow*=1.-day;
        // By day the sky stands in the panes.
        vec3 houseLook=normalize(airRay),houseFace=normalize(cross(dFdx(airRay),dFdy(airRay)));
        houseFace*=dot(houseFace,houseLook)>0.?-1.:1.;
        totalEmissiveRadiance+=day*houseGloss*dayMirror(reflect(houseLook,houseFace))*(.10+.55*pow(1.-clamp(-dot(houseLook,houseFace),0.,1.),4.));
      #endif
      totalEmissiveRadiance+=houseGlow*mix(1.,1.9,smoothstep(120.,900.,houseFar))*(1.-.7*smoothstep(1200.,4200.,houseFar));`)
  }
  material.customProgramCacheKey=()=>'chiang-mai-houses-today-v6'+(depth?'-deep':'')
  return material
}

export function createHouses(data,scene,options={}){
  const {cuts=[],insideCut,groundAt=()=>0,lite=false,roofs=null,shops=null,streets=()=>[],skip=new Set(),sheet=null,light=null,mask=null,depth=null}=options
  const group=new T.Group();group.name='CITY_BUILDINGS';scene.add(group)
  const material=houseMaterial(sheet,light,mask,depth),town=readShops(shops),squares=new Map()
  const inCut=(x,z)=>Boolean(insideCut?.(x,z))||cuts.some(c=>x>=c[0]&&x<=c[2]&&z>=c[1]&&z<=c[3])
  for(let id=0;id<data.n;id++){
    const a=data.start[id],b=data.start[id+1]
    if(b-a<3||skip.has(id))continue
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    for(let j=a;j<b;j++){const x=data.xz[2*j],z=data.xz[2*j+1];x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
    const x=(x0+x1)/2,z=(z0+z1)/2
    if(inCut(x,z))continue
    const i=Math.floor(x/TILE),j=Math.floor(z/TILE),key=i*4096+j
    if(!squares.has(key))squares.set(key,{x:(i+.5)*TILE,z:(j+.5)*TILE,rows:[]})
    squares.get(key).rows.push({id,size:(x1-x0+z1-z0)*Math.max(2.8,data.height[id]),reach:Math.hypot(x1-x0,z1-z0)/2,x,z})
  }
  const pending=[...squares.values()],tiles=[],gone=new Set()
  let eyeX=0,eyeZ=0,visible=0,work=null
  const outline=id=>{const p=[];for(let j=data.start[id];j<data.start[id+1];j++)p.push([data.xz[2*j],data.xz[2*j+1]]);return p}
  // The plan of one house, for whoever wants to hang something on its walls.
  function planOf({id,x,z,reach}){
    const points=outline(id),near=[...streets(x,z,reach+17)],{fronts,busy,modern}=frontSides(points,()=>near),known=town.known.get(id)
    return {points,plan:plan({id,points,height:Math.max(2.7,data.height[id]),temple:Boolean(data.flag[id]&1),roof:roofs?roofs[id]:6,known:known?.kind??'',floors:known?.floors??0,fronts,busy,modern})}
  }
  // One square takes a few hundredths of a second, so it is made in slices.
  function*make(square){
    square.rows.sort((a,b)=>b.size-a.size)
    const old=square.mesh,out=new Sheet(square.rows.length*48),thin=[0,0,0];let few=0
    for(const [i,row] of square.rows.entries()){
      if(gone.has(row.id))continue
      const {points,plan:p}=planOf(row)
      addHouse(out,p,points,groundAt,town.shops.get(row.id));visible++
      if(i<square.rows.length*FAR_SHARE)few=out.index.length
      THIN.forEach(([share],k)=>{if(i<square.rows.length*share)thin[k]=out.index.length})
      if(i%24===23)yield
    }
    const mesh=finish(out,square,material);mesh.castShadow=Math.hypot(square.x,square.z)<1500;mesh.userData.few=few;mesh.userData.thin=thin
    square.mesh=mesh;group.add(mesh)
    if(old){group.remove(old);old.geometry.dispose()}else tiles.push(square)
  }
  return {
    group,material,total:data.n,squares,planOf,outline,shopsOf:id=>town.shops.get(id)??null,isGone:id=>gone.has(id),
    // Takes the houses away whose middle lies where a modelled place has come: their square is made anew, and changed when it is ready.
    clear(where){
      for(const s of squares.values()){
        const list=s.rows.filter(r=>!gone.has(r.id)&&where(r.x,r.z))
        if(!list.length)continue
        for(const r of list)gone.add(r.id)
        if(s.mesh&&!pending.includes(s))pending.unshift(s)
      }
    },
    get visible(){return visible},get pending(){return pending.length+(work?1:0)},
    more(milliseconds=lite?2.5:5){
      const begun=performance.now()
      while((work||pending.length)&&performance.now()-begun<milliseconds){
        if(!work){
          let nearest=0,least=Infinity
          for(let i=0;i<pending.length;i++){const d=(pending[i].x-eyeX)**2+(pending[i].z-eyeZ)**2;if(d<least){least=d;nearest=i}}
          work=make(pending.splice(nearest,1)[0])
        }
        if(work.next().done)work=null
      }
      return pending.length+(work?1:0)
    },
    // bare: from how many metres on no houses are drawn when somebody looks down from high up. By day the ground there is a picture of the real
    // roofs, and houses smaller than a dot would only glitter. After dark their windows are the lights of the town.
    update(camera,bare=Infinity){
      if(camera){eyeX=camera.position.x;eyeZ=camera.position.z}
      const high=camera?.position.y||0
      for(const t of tiles){
        const d=Math.hypot(Math.max(0,Math.abs(t.x-eyeX)-TILE/2),Math.max(0,Math.abs(t.z-eyeZ)-TILE/2)),{mesh}=t
        mesh.visible=(high>120||d<(lite?1200:1600))
        // A handful of houses seven kilometres away is less than a dot each. From high up they are still the lights of a village.
        if(d>7000&&high<700&&t.rows.length<400)mesh.visible=false
        const e=high>700?Math.hypot(d,high)/bare:0
        if(e>GONE)mesh.visible=false
        // The houses farther off are behind these in every reflection.
        mesh.layers.set(d<420?0:UNSEEN)
        let most=d>FAR?mesh.userData.few:Infinity
        THIN.forEach(([,from],k)=>{if(e>from)most=Math.min(most,mesh.userData.thin[k])})
        mesh.geometry.setDrawRange(0,most)
      }
    },
    dispose(){group.traverse(o=>o.geometry?.dispose());material.dispose();group.removeFromParent()},
  }
}
// Whole numbers of one centimetre from the middle of the square, two where it lies on a steep hill.
function finish(out,{x,z},material){
  const n=out.n;let low=Infinity,high=-Infinity
  for(let k=0;k<n;k++){const y=out.at[3*k+1];low=Math.min(low,y);high=Math.max(high,y)}
  const step=high-low>300?.02:.01,base=(high-low)/2>300?low+300:low,at=new Int16Array(n*4)
  for(let k=0;k<n;k++){at[4*k]=Math.round((out.at[3*k]-x)/step);at[4*k+1]=Math.round((out.at[3*k+1]-base)/step);at[4*k+2]=Math.round((out.at[3*k+2]-z)/step)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(at,4));g.setAttribute('wall',new T.BufferAttribute(out.wall.slice(0,n*4),4));g.setAttribute('tint',new T.BufferAttribute(out.tint.slice(0,n*4),4,true))
  g.setIndex(new T.BufferAttribute(n>65535?new Uint32Array(out.index):new Uint16Array(out.index),1));g.computeBoundingSphere()
  const mesh=new T.Mesh(g,material);mesh.name='CITY_BUILDING_TILE';mesh.position.set(x,base,z);mesh.scale.setScalar(step);mesh.receiveShadow=true;mesh.updateMatrixWorld()
  return mesh
}
