// The bodies of cars, lorries, buses and red trucks. They wait for whoever runs to them, so one stands right beside them and
// sees them from the height of a kitten. One recipe for two distances: with few corners for those further away, and `close`
// with round corners, seams, handles and mirrors.
//
// Front is +z, the left side is +x: Thailand drives on the left, so the driver sits at -x and a bus has its doors at +x.
// Number plates stay empty. What is painted BODY takes the colour of the single car.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const BODY=[1,1,1],GLASS=[.045,.062,.078],DARK=[.055,.05,.045],RUBBER=[.034,.032,.031],METAL=[.62,.65,.63],LAMP=[1,.9,.66],TAIL=[.62,.032,.02],
  AMBER=[.92,.34,.04],PLATE=[.8,.8,.74],SKIN=[.72,.5,.34],CREAM=[.97,.8,.53],GOLD_TRIM=[.86,.56,.14]
// How much of the sky a surface shows, see polish().
const PAINT=.62,PANE=1,CHROME=.75,LENS=.85

// The size of the wheels, and how they turn. Every point of a wheel carries `hub`: how high and how far ahead its axle is, and a 1.
// All other points carry zeros. The shader turns those with a 1 by `roll`, one number for each car.
export const WHEEL={car:.335,truck:.47,bus:.48,songthaew:.4,scooter:.265,tuktuk:.25,boat:1}
const HOLES=5,STEP=.4*2*Math.PI/HOLES
// The angle after `way` more metres. A rim has five holes: when it turns by more than half of the space between two of them from one
// picture to the next, the eye sees it run backwards. So the fastest wheels turn a little slower than they should.
export const rolled=(roll,way,radius)=>(roll+Math.max(-STEP,Math.min(STEP,way/radius)))%(2*Math.PI)
// `single`: the angle for what is not drawn as an instance.
export function rolling(material,single={value:0}){
  const before=material.onBeforeCompile,key=material.customProgramCacheKey?.call(material)??''
  material.onBeforeCompile=function(shader,renderer){
    before?.call(this,shader,renderer)
    shader.uniforms.singleRoll=single
    shader.vertexShader=`attribute vec3 hub;
      #ifdef USE_INSTANCING
        attribute float roll;
      #else
        uniform float singleRoll;
        #define roll singleRoll
      #endif
      vec2 turned(vec2 p){float c=cos(roll),s=sin(roll);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
      if(hub.z>.5)objectNormal.yz=turned(objectNormal.yz);`).replace('#include <begin_vertex>',`#include <begin_vertex>
      if(hub.z>.5)transformed.yz=hub.xy+turned(transformed.yz-hub.xy);`)
  }
  material.customProgramCacheKey=()=>key+'rolling'
  return material
}

function tint(geometry,colour,gloss=0){
  geometry.deleteAttribute('uv')
  const n=geometry.attributes.position.count,colours=new Float32Array(n*3)
  for(let i=0;i<n;i++)colours.set(colour,i*3)
  geometry.setAttribute('color',new T.BufferAttribute(colours,3))
  geometry.setAttribute('gloss',new T.BufferAttribute(new Float32Array(n).fill(gloss),1))
  geometry.setAttribute('hub',new T.BufferAttribute(new Float32Array(n*3),3))
  return geometry
}

// A skin over rounded rectangles that stand one behind the other, from the back to the front. z: where. w: half of the width
// at the bottom, t: at the top. lo, hi: from where to where it goes up. r: how round.
export function loft(rings,corner){
  const points=[],index=[],round=4*(corner+1)
  const ring=({z,w,t=w,lo,hi,r=.1})=>{
    const first=points.length/3
    r=Math.min(r,w*.98,(hi-lo)*.49)
    for(let c=0;c<4;c++)for(let k=0;k<=corner;k++){
      const a=(c+k/corner)*Math.PI/2,y=(c<2?hi-r:lo+r)+r*Math.sin(a)
      points.push(((c===0||c===3?w-r:r-w)+r*Math.cos(a))*(1+(t/w-1)*(y-lo)/(hi-lo)),y,z)
    }
    return first
  }
  let last=null
  for(const shape of rings){
    const now=ring(shape)
    if(last!==null)for(let j=0;j<round;j++){
      const next=(j+1)%round
      index.push(last+j,last+next,now+j,last+next,now+next,now+j)
    }
    last=now
  }
  for(const [shape,front] of [[rings[0],false],[rings.at(-1),true]]){
    const first=ring(shape),middle=points.length/3
    points.push(0,(shape.lo+shape.hi)/2,shape.z)
    for(let j=0;j<round;j++){
      const next=(j+1)%round
      index.push(middle,first+(front?j:next),first+(front?next:j))
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setIndex(index);geometry.computeVertexNormals()
  return geometry
}

// More rectangles in between, so that the body bends instead of having corners. No bump that was not there: the slope is 0
// where a side turns back. `flat`: straight from the one before, as behind a pane.
const SHAPE=['w','t','lo','hi','r']
export function bent(rings,steps){
  const all=rings.map(({z,w,t=w,lo,hi,r=.1,flat})=>({z,w,t,lo,hi,r,flat})),out=[all[0]]
  const slope=(i,k)=>{
    const a=all[i-1],b=all[i],c=all[i+1]
    if(!a||!c)return k==='r'?0:((c??b)[k]-(a??b)[k])/((c??b).z-(a??b).z)
    const p=(b[k]-a[k])/(b.z-a.z),q=(c[k]-b[k])/(c.z-b.z)
    return p*q<=0?0:2*p*q/(p+q)
  }
  for(let i=1;i<all.length;i++){
    const a=all[i-1],b=all[i],long=b.z-a.z
    for(let n=1;n<steps;n++){
      const f=n/steps,g=f*f*(3-2*f),ring={z:a.z+f*long}
      for(const k of SHAPE)ring[k]=b.flat?a[k]+(b[k]-a[k])*f:a[k]+(b[k]-a[k])*g+long*(slope(i-1,k)*f*(1-f)*(1-f)-slope(i,k)*f*f*(1-f))
      out.push(ring)
    }
    out.push(b)
  }
  return out
}

const Z=new T.Vector3(0,0,1),turn=new T.Quaternion(),A=new T.Vector3(),B=new T.Vector3()
const box=(w,h,l,x,y,z)=>new T.BoxGeometry(w,h,l).translate(x,y,z)
// A beam from one point to another.
function bar(from,to,w,h=w){
  A.set(...from);B.set(...to).sub(A)
  const long=B.length()
  return new T.BoxGeometry(w,h,long).applyQuaternion(turn.setFromUnitVectors(Z,B.normalize())).translate((from[0]+to[0])/2,(from[1]+to[1])/2,(from[2]+to[2])/2)
}
const both=make=>[make(1),make(-1)]
// A round rail that bends through all its points.
const rail=(points,r,close)=>new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),close?14:4,r,close?8:4)
// A sheet between two level edges: half as wide as `a` says at the bottom, as `b` says at the top. It looks to the front, or to the back.
function sheet([a,y0,z0],[b,y1,z1],front=true){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-a,y0,z0,a,y0,z0,b,y1,z1,-b,y1,z1],3))
  geometry.setIndex(front?[0,1,2,0,2,3]:[0,2,1,0,3,2]);geometry.computeVertexNormals()
  return geometry
}

// Paper lanterns along the roof of the boat, and one at the tip of its tail.
export const BOAT_LAMPS=[[1.36,1.93,3.4],[1.36,1.93,1],[1.36,1.93,-1.5],[1.36,1.93,-3.8],[-1.36,1.93,3.4],[-1.36,1.93,1],[-1.36,1.93,-1.5],[-1.36,1.93,-3.8],[0,3.5,-5.72]]

export function vehicleGeometry(kind,close=true){
  const parts=[],corner=close?5:2
  const add=(colour,gloss,...shapes)=>{for(const s of shapes.flat())parts.push(tint(s,colour,gloss))}
  const ball=(x,y,z,w,h,l)=>new T.SphereGeometry(1,close?16:7,close?10:4).scale(w,h,l).translate(x,y,z)
  const skin=rings=>loft(close?bent(rings,3):rings,corner),body=rings=>add(BODY,PAINT,skin(rings)),glass=rings=>add(GLASS,PANE,skin(rings))

  // The body has no hollows, so a wheel stands out of it by the depth of its rim. `side` is half of the width there.
  function wheels(axles,side,w=.23,sides=[1,-1]){
    const r=WHEEL[kind]
    for(const z of axles)for(const s of sides){
      const first=parts.length
      const x=s*(side-w/2+.045),lathe=(profile,n)=>new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a*r,b)),n).rotateZ(-s*Math.PI/2).translate(x,r,z)
      if(close){
        add(RUBBER,.1,lathe([[.55,-w/2],[.9,-w/2],[1,-w/2+.045],[1,w/2-.045],[.9,w/2],[.64,w/2-.012]],22))
        add(METAL,CHROME,lathe([[.64,w/2-.012],[.6,w/2-.03],[.34,w/2-.024],[.22,w/2-.006],[0,w/2]],22))
        for(let k=0;k<5;k++){
          const a=k*Math.PI*.4+.3
          add(DARK,0,new T.BoxGeometry(.012,r*.2,r*.13).translate(0,r*.47,0).rotateX(a).translate(x+s*(w/2-.026),r,z))
        }
      }else{
        add(RUBBER,.1,new T.CylinderGeometry(r,r,w,12).rotateZ(Math.PI/2).translate(x,r,z))
        add(METAL,CHROME,new T.CylinderGeometry(r*.55,r*.55,w+.02,2*HOLES).rotateZ(Math.PI/2).translate(x,r,z))
        // A rim of one colour turns unseen: every other corner of it is dark.
        const {position,color,gloss}=parts.at(-1).attributes
        for(let i=0;i<position.count;i++){
          const up=position.getY(i)-r,ahead=position.getZ(i)-z
          if(Math.hypot(up,ahead)<r*.1||Math.round(Math.atan2(up,ahead)*HOLES/Math.PI)%2===0)continue
          color.setXYZ(i,...DARK);gloss.setX(i,0)
        }
      }
      for(const {attributes:{hub}} of parts.slice(first))for(let i=0;i<hub.count;i++)hub.setXYZ(i,r,z,1)
      // The dark arch above the wheel.
      if(sides.length>1)add(DARK,0,new T.RingGeometry(r*.8,r*1.15,close?24:8,1,0,Math.PI).rotateY(s*Math.PI/2).translate(s*(side+.004),r,z))
    }
  }

  if(kind==='car'){
    body([{z:-2.26,w:.62,t:.6,lo:.47,hi:.8,r:.12},{z:-2.17,w:.81,t:.77,lo:.39,hi:.91,r:.14},{z:-1.9,w:.88,t:.83,lo:.34,hi:.97,r:.15},{z:-1.2,w:.91,t:.86,lo:.31,hi:.99,r:.15},
      {z:0,w:.92,t:.87,lo:.3,hi:.985,r:.14},{z:1,w:.91,t:.86,lo:.31,hi:.96,r:.14},{z:1.6,w:.89,t:.83,lo:.33,hi:.88,r:.14},{z:2,w:.84,t:.78,lo:.36,hi:.79,r:.14},
      {z:2.18,w:.76,t:.7,lo:.39,hi:.71,r:.13},{z:2.27,w:.6,t:.55,lo:.44,hi:.62,r:.08}])
    glass([{z:-1.74,w:.76,t:.74,lo:.9,hi:.98,r:.04},{z:-1.27,w:.8,t:.69,lo:.9,hi:1.31,r:.1},{z:-.88,w:.82,t:.66,lo:.9,hi:1.5,r:.13},{z:-.2,w:.83,t:.66,lo:.9,hi:1.55,r:.13},
      {z:.35,w:.83,t:.66,lo:.9,hi:1.53,r:.13},{z:.78,w:.82,t:.69,lo:.9,hi:1.33,r:.1},{z:1.38,w:.77,t:.75,lo:.88,hi:.95,r:.03}])
    body([{z:-1.1,w:.6,t:.57,lo:1.37,hi:1.405,r:.015},{z:-.84,w:.68,t:.62,lo:1.42,hi:1.545,r:.05},{z:-.2,w:.695,t:.62,lo:1.455,hi:1.595,r:.06},{z:.3,w:.69,t:.62,lo:1.45,hi:1.58,r:.06},
      {z:.62,w:.62,t:.585,lo:1.38,hi:1.418,r:.015}])
    add(BODY,PAINT,both(s=>rail([[s*.757,.925,1.4],[s*.722,1.105,1.1],[s*.68,1.28,.79],[s*.655,1.395,.6],[s*.63,1.475,.42]],.032,close)),both(s=>bar([s*.835,.96,-.12],[s*.69,1.5,-.12],.05,.075)),both(s=>rail([[s*.75,.935,-1.72],[s*.715,1.105,-1.49],[s*.678,1.262,-1.27],[s*.65,1.37,-1.07],[s*.628,1.45,-.88]],.04,close)))
    add(LAMP,LENS,both(s=>ball(s*.61,.665,2.13,.17,.082,.1)))
    add(TAIL,LENS,both(s=>ball(s*.655,.79,-2.16,.16,.085,.075)))
    add(DARK,.2,box(.74,.075,.05,0,.6,2.258),box(1,.07,.05,0,.41,2.2))
    add(PLATE,0,box(.38,.105,.02,0,.495,2.28),box(.38,.105,.02,0,.62,-2.268))
    if(close){
      // Seams of the doors, a sill, handles, mirrors, a strip above the plate.
      for(const z of [-1.06,-.12,.93])add(DARK,0,both(s=>bar([s*.913,.4,z],[s*.878,.93,z],.012)))
      add(DARK,0,both(s=>bar([s*.916,.365,-.98],[s*.916,.365,.98],.014,.02)))
      for(const z of [-.93,.02])add(METAL,CHROME,both(s=>ball(s*.888,.82,z,.018,.016,.085)))
      add(BODY,PAINT,both(s=>ball(s*.975,1.03,.97,.085,.068,.055)));add(GLASS,PANE,both(s=>ball(s*.975,1.03,.945,.07,.053,.045)));add(DARK,0,both(s=>bar([s*.84,.98,1],[s*.94,1.01,.97],.03)))
      for(const y of [.58,.6,.62])add(METAL,CHROME,box(.7,.007,.054,0,y,2.262))
      add(METAL,CHROME,box(.5,.022,.03,0,.71,-2.262));add(AMBER,LENS,both(s=>ball(s*.79,.64,2.02,.045,.045,.07)),both(s=>ball(s*.795,.77,-2.1,.05,.06,.05)))
      add(DARK,0,box(.9,.05,.05,0,.43,-2.215))
    }
    wheels([-1.36,1.36],.92)
  }else if(kind==='truck'){
    // A six-wheeler: a box with ribs behind a cab that stands over its front axle.
    add(DARK,0,box(.9,.2,6.6,0,.72,-.1))
    body([{z:1.4,w:1.07,t:1.03,lo:.56,hi:2.16,r:.12},{z:1.6,w:1.09,t:1.04,lo:.52,hi:2.27,r:.14},{z:2.8,w:1.09,t:1.04,lo:.5,hi:2.3,r:.14},{z:3.12,w:1.09,t:1.02,lo:.5,hi:2.24,r:.13},
      {z:3.3,w:1.08,t:1.04,lo:.5,hi:1.46,r:.12,flat:true},{z:3.46,w:1.04,t:1,lo:.52,hi:1.33,r:.12},{z:3.55,w:.94,t:.9,lo:.58,hi:1.2,r:.1}])
    add(GLASS,PANE,sheet([.94,1.47,3.312],[.88,2.13,3.158]),both(s=>{const g=sheet([.36,1.42,0],[.32,2.02,-s*0]);return g.rotateY(s*Math.PI/2).translate(s*1.078,0,2.64)}))
    body([{z:-3.55,w:1.1,lo:.93,hi:2.66,r:.05},{z:-3.5,w:1.13,lo:.9,hi:2.71,r:.06},{z:1.2,w:1.13,lo:.9,hi:2.71,r:.06},{z:1.25,w:1.1,lo:.93,hi:2.66,r:.05}])
    add(CREAM,.3,...[1.02,1.72,2.6].flatMap(y=>both(s=>box(.02,.05,4.6,s*1.136,y,-1.15))))
    if(close)for(let z=-3.3;z<1.2;z+=.44)add(BODY,PAINT,both(s=>box(.035,1.66,.06,s*1.14,1.81,z)))
    add(METAL,CHROME,box(2.16,.2,.14,0,.5,3.57),box(2.2,.12,.12,0,.62,-3.58));add(DARK,.2,box(1.1,.24,.04,0,.94,3.545))
    add(LAMP,LENS,both(s=>ball(s*.8,.9,3.5,.13,.13,.07)));add(TAIL,LENS,both(s=>ball(s*.93,.82,-3.57,.11,.07,.05)));add(PLATE,0,box(.4,.12,.02,0,.5,3.65),box(.4,.12,.02,0,.8,-3.6))
    if(close){
      for(const y of [.86,.92,.98,1.04])add(METAL,CHROME,box(1.06,.014,.046,0,y,3.547))
      add(DARK,0,both(s=>bar([s*1.094,.6,2.12],[s*1.05,2.05,2.12],.014)),both(s=>bar([s*1.094,.62,3.06],[s*1.06,1.4,3.06],.014)),both(s=>bar([s*1.06,1.85,3.2],[s*1.2,1.92,3.3],.025)),both(s=>bar([s*1.06,1.5,3.24],[s*1.2,1.56,3.3],.025)),both(s=>box(.12,.44,.04,s*1.2,1.74,3.31)))
      add(GLASS,PANE,both(s=>box(.1,.4,.012,s*1.2,1.74,3.285)));add(METAL,CHROME,both(s=>ball(s*1.082,1.3,2.28,.02,.02,.09)))
      add(AMBER,LENS,both(s=>ball(s*.98,.9,3.44,.05,.08,.06)),both(s=>ball(s*.72,.82,-3.57,.07,.06,.04)));add(DARK,0,both(s=>box(.42,.42,.02,s*.86,.42,-3.02)),box(1.86,.02,.05,0,1.44,3.33))
      add(BODY,PAINT,both(s=>box(.02,1.72,.02,s*.03,1.8,-3.56)));add(METAL,CHROME,both(s=>box(.03,1.5,.03,s*.2,1.8,-3.57)))
    }
    wheels([-2.42,-1.36,2.4],1.09,.28)
  }else if(kind==='bus'){
    body([{z:-4.5,w:.98,t:.92,lo:.6,hi:2.6,r:.2},{z:-4.4,w:1.14,t:1.07,lo:.5,hi:2.76,r:.24},{z:-4.1,w:1.2,t:1.12,lo:.44,hi:2.86,r:.26},{z:3.9,w:1.2,t:1.12,lo:.44,hi:2.86,r:.26},
      {z:4.3,w:1.17,t:1.08,lo:.47,hi:2.78,r:.26},{z:4.47,w:1.08,t:1,lo:.53,hi:2.62,r:.22},{z:4.52,w:.95,t:.9,lo:.62,hi:2.4,r:.16}])
    // One long band of glass with posts in it, a big pane in front, a smaller one behind.
    add(GLASS,PANE,both(s=>{const g=sheet([3.86,1.44,0],[3.86,2.4,-.032]);return g.rotateY(s*Math.PI/2).translate(s*1.176,0,-.1)}),sheet([.92,1.3,4.532],[.85,2.3,4.532]),sheet([.82,1.55,-4.512],[.77,2.34,-4.512],false))
    for(let z=-2.96;z<3.6;z+=1.1)add(BODY,PAINT,both(s=>bar([s*1.17,1.41,z],[s*1.138,2.43,z],.04,.075)))
    add(CREAM,.3,box(.02,.14,6.75,1.177,1.24,-.72),box(.02,.14,8,-1.177,1.24,-.1),box(1.9,.16,.02,0,1.17,4.52));add(DARK,.2,box(1.24,.2,.03,0,.76,4.53),box(1.3,.24,.03,0,2.5,4.49))
    add(METAL,CHROME,box(2.02,.15,.12,0,.52,4.5),box(2.02,.15,.12,0,.52,-4.47));add(LAMP,LENS,both(s=>ball(s*.8,.84,4.47,.13,.12,.07)));add(TAIL,LENS,both(s=>ball(s*.86,1,-4.42,.09,.2,.07)))
    add(PLATE,0,box(.42,.12,.02,0,.52,4.57),box(.42,.12,.02,0,.8,-4.52))
    body([{z:-3.3,w:.72,t:.62,lo:2.8,hi:2.98,r:.05},{z:-3.1,w:.8,t:.68,lo:2.8,hi:3.04,r:.07},{z:-1.5,w:.8,t:.68,lo:2.8,hi:3.04,r:.07},{z:-1.3,w:.72,t:.62,lo:2.8,hi:2.98,r:.05}])
    if(close){
      // The doors, on the side of the pavement.
      const leaf=(half,low,top,z,out)=>sheet([half,low,0],[half,top,-.0331*(top-low)]).rotateY(Math.PI/2).translate(1.2-.0331*(low-.44)+out,0,z)
      add(DARK,.2,leaf(.52,.5,2.42,3.28,.008));add(GLASS,PANE,leaf(.215,.66,2.3,3.53,.013),leaf(.215,.66,2.3,3.04,.013))
      add(DARK,0,box(.03,1,.03,0,1.8,4.536),both(s=>bar([s*1.06,2.3,4.4],[s*1.2,2.1,4.62],.03)),both(s=>box(.16,.4,.06,s*1.2,1.92,4.64)),both(s=>box(.012,.014,6.4,s*1.184,.86,-.86)))
      add(GLASS,PANE,both(s=>box(.13,.36,.012,s*1.2,1.92,4.605)));add(AMBER,LENS,both(s=>ball(s*.98,.84,4.4,.05,.09,.06)),both(s=>ball(s*.86,1.28,-4.42,.07,.06,.06)))
      for(let z=-3;z<-1.6;z+=.2)add(DARK,0,box(1.1,.012,.05,0,3.045,z))
    }
    wheels([-2.9,3],1.2,.28)
  }else if(kind==='tuktuk'){
    // Three wheels, a bench for two grannies, a handlebar, and a canvas roof with a rail that the lanterns are tied to.
    add(DARK,0,box(1.2,.07,2.12,0,.35,-.42))
    // The front narrows to one wheel. Behind it the body widens to the bench.
    body([{z:.62,w:.6,t:.56,lo:.36,hi:.86,r:.07},{z:.9,w:.54,t:.49,lo:.37,hi:.93,r:.1},{z:1.16,w:.38,t:.33,lo:.42,hi:.94,r:.12},{z:1.32,w:.24,t:.2,lo:.5,hi:.88,r:.11},{z:1.37,w:.12,t:.1,lo:.58,hi:.8,r:.07}])
    body([{z:-1.52,w:.56,t:.55,lo:.44,hi:.98,r:.08},{z:-1.44,w:.64,t:.63,lo:.38,hi:1.03,r:.09},{z:-.86,w:.66,t:.65,lo:.34,hi:1.02,r:.08},{z:-.72,w:.66,t:.65,lo:.34,hi:.62,r:.06,flat:true},{z:.0,w:.64,t:.63,lo:.34,hi:.56,r:.05}])
    // The bench and its back, the seat of the driver.
    add([.46,.035,.03],.12,box(1.16,.15,.52,0,.7,-.62),box(1.16,.5,.12,0,1,-.93),box(.46,.12,.36,0,.68,.18),box(.4,.3,.07,0,.88,-.02))
    add(CREAM,.2,box(1.17,.025,.53,0,.74,-.62),box(1.17,.03,.125,0,1.24,-.93))
    // Roof: four bows of canvas, a fringe of gold, a rail on top.
    const roof=[{z:-1.5,w:.63,t:.52,lo:1.7,hi:1.78,r:.04},{z:-1.36,w:.7,t:.55,lo:1.7,hi:1.85,r:.07},{z:-.4,w:.72,t:.56,lo:1.72,hi:1.89,r:.08},{z:.5,w:.69,t:.54,lo:1.7,hi:1.85,r:.07},{z:.78,w:.58,t:.48,lo:1.66,hi:1.74,r:.04}]
    add(CREAM,.16,skin(roof))
    add(GOLD_TRIM,.5,box(1.4,.045,.03,0,1.69,.74),box(1.3,.045,.03,0,1.7,-1.5),...both(s=>box(.03,.045,2.2,s*.705,1.7,-.38)))
    add(METAL,CHROME,...both(s=>rail([[s*.5,1.86,-1.25],[s*.55,1.99,-1.1],[s*.55,2,-.4],[s*.55,1.98,.3],[s*.48,1.86,.52]],.018,close)),bar([-.55,1.99,-1.05],[.55,1.99,-1.05],.03),bar([-.55,1.99,.2],[.55,1.99,.2],.03))
    // Posts, the frame of the windscreen, and the rails beside the bench. The screen is folded away: the evening is warm.
    add(METAL,CHROME,...both(s=>bar([s*.62,1,-1.42],[s*.62,1.72,-1.38],.035)),...both(s=>bar([s*.62,.56,-.04],[s*.64,1.72,-.08],.032)),...both(s=>bar([s*.5,.9,.9],[s*.56,1.7,.66],.038)),bar([-.52,.94,.91],[.52,.94,.91],.03),bar([-.56,1.66,.68],[.56,1.66,.68],.03),...both(s=>bar([s*.655,1.06,-1.3],[s*.655,1.06,-.1],.026)))
    add(METAL,CHROME,bar([0,.8,.72],[0,1.06,.5],.03),bar([-.34,1.08,.46],[.34,1.08,.46],.026));add(DARK,0,...both(s=>bar([s*.27,1.08,.46],[s*.38,1.08,.45],.036)))
    // The fork and the mudguard of the front wheel.
    add(METAL,CHROME,...both(s=>bar([s*.085,.25,1.2],[s*.085,.62,1.1],.028)));add(BODY,PAINT,...[1,-1].map(k=>{const g=new T.CylinderGeometry(.305+k*.006,.305+k*.006,.2,close?16:8,1,true,Math.PI*.06,Math.PI*.84).rotateZ(Math.PI/2).translate(0,.25,1.2);if(k<0){const i=g.index.array;for(let n=0;n<i.length;n+=3)[i[n],i[n+1]]=[i[n+1],i[n]];g.attributes.normal.array.forEach((v,n,list)=>{list[n]=-v})}return g}))
    add(LAMP,LENS,ball(0,.77,1.37,.115,.115,.06),...both(s=>ball(s*.4,.72,1.13,.055,.055,.05)));add(METAL,CHROME,new T.TorusGeometry(.12,.016,6,close?20:10).translate(0,.77,1.385))
    add(TAIL,LENS,...both(s=>ball(s*.5,.82,-1.5,.07,.06,.035)));add(AMBER,LENS,...both(s=>ball(s*.5,.68,-1.5,.055,.045,.03)));add(PLATE,0,box(.3,.11,.02,0,.62,-1.545));add(METAL,CHROME,box(1.1,.06,.06,0,.42,-1.55))
    if(close){
      // Garlands of marigold under the roof, a step, a mirror on each side.
      for(let i=0;i<=16;i++){const f=i/16;add(i%2?[1.9,.62,.03]:[2.1,1.05,.12],.05,new T.SphereGeometry(.03,6,5).translate(-.56+1.12*f,1.62-.13*Math.sin(Math.PI*((f*3)%1)),.735))}
      add(METAL,CHROME,...both(s=>box(.12,.025,.5,s*.68,.32,-.2)),...both(s=>bar([s*.5,1.15,.84],[s*.7,1.24,.86],.015)));add(GLASS,PANE,...both(s=>ball(s*.72,1.26,.86,.06,.05,.02)))
      for(let k=0;k<5;k++)add(CREAM,.3,box(.05,.018,.012,-.14+.07*k,.52,1.362-.03*Math.abs(k-2)))
    }
    wheels([-.88],.68,.16);wheels([1.2],.035,.16,[1])
  }else if(kind==='scooter'){
    // The small motorbike that every third vehicle of the town is, and whoever rides it: helmet, long sleeves against the sun, sandals.
    // The long seat has room for one more behind.
    const SHIRT=[.16,.20,.27],TROUSERS=[.07,.075,.09]
    body([{z:-.90,w:.05,t:.045,lo:.60,hi:.69,r:.03},{z:-.72,w:.11,t:.10,lo:.47,hi:.755,r:.05},{z:-.40,w:.14,t:.125,lo:.37,hi:.76,r:.06},{z:-.10,w:.135,t:.12,lo:.32,hi:.73,r:.06},{z:.02,w:.10,t:.08,lo:.29,hi:.42,r:.04}])
    body([{z:.29,w:.13,t:.17,lo:.32,hi:.93,r:.05},{z:.40,w:.19,t:.18,lo:.36,hi:1.01,r:.07},{z:.50,w:.15,t:.13,lo:.46,hi:1.0,r:.07},{z:.565,w:.07,t:.06,lo:.60,hi:.93,r:.04}])
    add(DARK,.1,box(.25,.05,.36,0,.31,.14),box(.23,.10,.84,0,.79,-.42),box(.10,.12,.34,0,.30,-.34));add(METAL,CHROME,bar([.13,.30,-.12],[.15,.44,-.84],.075),bar([0,.27,-.62],[0,.42,-.30],.09,.05))
    add(METAL,CHROME,...both(s=>bar([s*.07,.27,.63],[s*.055,.70,.49],.026)),bar([-.29,1.05,.34],[.29,1.05,.34],.026));add(DARK,0,...both(s=>bar([s*.21,1.05,.34],[s*.34,1.045,.32],.036)))
    add(BODY,PAINT,box(.10,.05,.34,0,.565,.60));add(LAMP,LENS,ball(0,.90,.565,.075,.065,.04));add(TAIL,LENS,ball(0,.665,-.905,.065,.045,.025));add(AMBER,LENS,...both(s=>ball(s*.13,.86,.50,.035,.028,.03)),...both(s=>ball(s*.09,.70,-.87,.03,.024,.025)));add(PLATE,0,box(.18,.13,.012,0,.50,-.93))
    // The rider leans a little to the front, hands on the grips.
    add(SHIRT,.05,skin([{z:-.36,w:.13,t:.17,lo:.86,hi:1.34,r:.10},{z:-.25,w:.155,t:.205,lo:.84,hi:1.42,r:.12},{z:-.13,w:.15,t:.19,lo:.85,hi:1.41,r:.11},{z:-.06,w:.11,t:.14,lo:.90,hi:1.34,r:.09}]),...both(s=>bar([s*.20,1.34,-.20],[s*.29,1.13,.04],.085)),...both(s=>bar([s*.29,1.14,.03],[s*.275,1.06,.30],.07)))
    add(TROUSERS,.04,...both(s=>bar([s*.09,.87,-.26],[s*.155,.80,.16],.13)),...both(s=>bar([s*.155,.82,.15],[s*.12,.38,.10],.10)));add(DARK,0,...both(s=>box(.085,.05,.23,s*.12,.355,.16)))
    add(SKIN,0,ball(0,1.53,-.15,.082,.10,.09),...both(s=>ball(s*.27,1.06,.33,.04,.035,.045)));add(BODY,PAINT,ball(0,1.60,-.17,.132,.125,.150));add(GLASS,PANE,ball(0,1.565,-.075,.098,.058,.075))
    if(close){
      add(METAL,CHROME,...both(s=>bar([s*.20,1.06,.34],[s*.26,1.20,.30],.012)));add(GLASS,PANE,...both(s=>ball(s*.275,1.215,.30,.05,.035,.012)))
      add(DARK,0,box(.02,.30,.02,0,.62,.578),bar([-.16,.24,-.30],[.16,.24,-.30],.03));add(METAL,CHROME,...both(s=>rail([[s*.10,.80,-.84],[s*.11,.88,-.88],[s*.06,.90,-.93]],.012,close)))
    }
    wheels([-.62],.030,.10,[1]);wheels([.63],.030,.09,[1])
  }else if(kind==='boat'){
    // A scorpion-tail boat of the River Ping, after boat.py of the landing: a low hull that rises to both ends, a roof of woven
    // bamboo over the cargo, and the stern curled like a scorpion. The water line is at 0. The bench at the stern is for guests.
    const [TEAK,OLD,WORN,BAMBOO,WEAVE,ROPE,BRONZE,CARGO]=['#4b2f1f','#2c1b13','#8d5f3b','#a89b58','#a08455','#9a7444','#76522b','#765b39'].map(c=>new T.Color(c).toArray())
    const stations=[[-7.25,.1,.42,.62],[-6.75,.72,.7,.85],[-5.5,1.12,.82,.88],[-3.5,1.36,.86,.84],[0,1.44,.88,.82],[3.5,1.35,.84,.86],[5.5,1.06,.76,.95],[6.7,.58,.58,1.12],[7.25,.08,.28,1.42]]
    // Rows of points along the boat, sewn together; `turn` for the side that looks inwards.
    const sew=(rows,turn=false)=>{
      const at=[],index=[],n=rows[0].length
      for(const row of rows)for(const p of row)at.push(...p)
      for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+n;index.push(...turn?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1])}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setIndex(index);g.computeVertexNormals();return g
    }
    // Both ends lean outwards: what lies lower stands farther back.
    const lean=(z,down)=>z-Math.sign(z)*down*.95*T.MathUtils.smoothstep(Math.abs(z),4.6,7.25),wide=z=>{const i=Math.max(1,stations.findIndex(s=>s[0]>=z)),[a,b]=[stations[i-1],stations[i]];return a[1]+(b[1]-a[1])*(z-a[0])/(b[0]-a[0])}
    const hull=stations.map(([z,w,deep,top])=>[[w,top,z],[w*.78,-deep*.35,lean(z,top+deep*.35)],[0,-deep,lean(z,top+deep)],[-w*.78,-deep*.35,lean(z,top+deep*.35)],[-w,top,z]])
    add(TEAK,.1,sew(hull,true));add(OLD,.05,sew(hull))
    add(OLD,.05,sew(stations.slice(1,-1).map(([z,w,,top])=>[[w*.96,top-.2,z],[-w*.96,top-.2,z]])))
    add(WORN,.18,...both(s=>rail(stations.map(([z,w,,top])=>[s*w,top+.02,z]),.05,close)))
    add(OLD,.08,...both(s=>box(.34,.1,8.9,s*1.03,.86,-.05)));add(TEAK,.12,box(1.6,.12,1.2,0,.98,5.45),box(1.74,.12,1.65,0,.98,-5.72))
    for(const z of close?[-5.15,-4,-2.8,-1.6,-.4,.8,2,3.2,4.4,5.25]:[-4,-.4,3.2])add(WORN,.12,box(wide(z)*1.9,.12,.075,0,.75,z))
    add(OLD,.14,rail([[0,.86,-6.4],[0,1.35,-6.95],[0,2.35,-7.15],[0,3.5,-6.85],[0,4.12,-6.23],[0,3.82,-5.76]],.17,close),rail([[0,1,6.15],[0,1.25,6.8],[0,1.82,7.12]],.1,close))
    add(WORN,.2,rail([[0,1.4,-6.99],[0,2.38,-7.24],[0,3.56,-6.95],[0,4.27,-6.26],[0,3.98,-5.7]],.055,close))
    add(BAMBOO,.1,...[-3.9,-2.45,-1,.45,1.9,3.65].map(z=>rail([[-1.22,.92,z],[-1.22,1.7,z],[-1.16,2.3,z],[0,2.83,z],[1.16,2.3,z],[1.22,1.7,z],[1.22,.92,z]],.045,close)),box(.075,.075,7.55,-1.22,2.24,-.12),box(.075,.075,7.55,1.22,2.24,-.12))
    const cover=[-4.08,-2,0,2,3.83].map(z=>[[1.37,2.17,z],[.92,2.63,z],[0,2.91,z],[-.92,2.63,z],[-1.37,2.17,z]])
    add(WEAVE,.06,sew(cover));add(OLD,0,sew(cover.map(row=>row.map(([x,y,z])=>[x*.985,y-.03,z])),true));add(WEAVE,.1,box(1.72,.07,3.65,0,2.94,-1.18))
    for(const [x,z,w,l] of [[-.62,-2.55,.72,.86],[.34,-2.45,.82,.78],[-.36,-.45,.92,1.05],[.52,.68,.68,.82],[-.55,2.35,.76,.82]]){add(CARGO,.06,box(w,.56,l,x,1.02,z));if(close)add(ROPE,0,box(w+.03,.58,.05,x,1.02,z),box(.05,.58,l+.03,x,1.02,z))}
    for(const [x,z] of [[.69,-1.25],[-.73,1.37]])add(BRONZE,.4,new T.LatheGeometry([[.32,0],[.39,.15],[.38,.46],[.24,.62],[.18,.66]].map(p=>new T.Vector2(...p)),close?14:7).translate(x,.74,z))
    add(BAMBOO,.1,bar([1.18,.96,-4.8],[1.2,.99,5.55],.07));add(TEAK,.14,box(1.5,.07,.42,0,1.46,-5),box(1.4,.4,.06,0,1.24,-4.86));add(OLD,0,...both(s=>box(.08,.42,.36,s*.66,1.25,-5)))
    // The long oar at the stern.
    add(WORN,.12,bar([.55,1.35,-5.9],[1.5,-.1,-9.3],.07),bar([1.42,.05,-9],[1.72,-.5,-10],.03,.3))
    BOAT_LAMPS.forEach(([x,y,z],i)=>{add([[1.6,.5,.62],[1.7,1.05,.25],[1.65,.62,.16]][i%3],.05,new T.CylinderGeometry(.13,.13,.24,8).translate(x,y,z));add(GOLD_TRIM,.4,new T.CylinderGeometry(.09,.09,.03,8).translate(x,y+.135,z),new T.CylinderGeometry(.09,.09,.03,8).translate(x,y-.135,z))})
  }else{
    // The red truck: a pick-up with a roof over two benches. From the cab backwards everything stays where the passengers sit.
    add(BODY,PAINT,box(1.8,.65,2.75,0,.75,-1.05),box(1.85,.14,2.7,0,2.2,-1.1))
    body([{z:.3,w:.9,lo:.43,hi:1.075,r:.04},{z:1.3,w:.9,t:.86,lo:.42,hi:1.09,r:.1},{z:1.72,w:.87,t:.79,lo:.42,hi:1.07,r:.13},{z:2.2,w:.8,t:.7,lo:.44,hi:1.0,r:.14},{z:2.36,w:.72,t:.62,lo:.46,hi:.93,r:.13},{z:2.42,w:.62,t:.54,lo:.5,hi:.86,r:.08}])
    glass([{z:.24,w:.84,t:.72,lo:1.02,hi:1.7,r:.09},{z:.4,w:.845,t:.71,lo:1.02,hi:1.76,r:.12},{z:1.02,w:.845,t:.71,lo:1.02,hi:1.74,r:.12},{z:1.24,w:.835,t:.73,lo:1.02,hi:1.56,r:.09},{z:1.62,w:.8,t:.78,lo:1.02,hi:1.08,r:.02}])
    body([{z:.2,w:.74,t:.66,lo:1.66,hi:1.76,r:.04},{z:.4,w:.75,t:.66,lo:1.67,hi:1.83,r:.07},{z:1,w:.745,t:.66,lo:1.665,hi:1.82,r:.07},{z:1.16,w:.68,t:.62,lo:1.64,hi:1.73,r:.03}])
    add(BODY,PAINT,both(s=>rail([[s*.785,1.05,1.61],[s*.752,1.3,1.42],[s*.715,1.51,1.245],[s*.69,1.63,1.13],[s*.665,1.71,1.03]],.034,close)),both(s=>bar([s*.85,1.06,.3],[s*.725,1.72,.3],.09)))
    // Fenders over the front wheels.
    for(const s of [1,-1])body([{z:1.02,w:.1,lo:.62,hi:.74,r:.04},{z:1.18,w:.12,lo:.66,hi:.9,r:.06},{z:1.5,w:.13,lo:.74,hi:.965,r:.07},{z:1.84,w:.12,lo:.66,hi:.9,r:.06},{z:2.02,w:.1,lo:.56,hi:.74,r:.04}].map(r=>({...r}))),parts.at(-1).translate(s*.83,0,0)
    for(const x of [-.85,.85])for(const z of [.15,-2.35])add(BODY,PAINT,box(.09,1.1,.09,x,1.65,z))
    add(METAL,CHROME,box(1.95,.06,.06,0,2.36,-2.3),box(1.95,.06,.06,0,2.36,.1),box(.06,.06,2.45,-.95,2.36,-1.1),box(.06,.06,2.45,.95,2.36,-1.1))
    for(const x of [-.74,.74]){
      add(DARK,0,box(.28,.12,2.4,x,1.1,-1.1),box(.11,.47,2.4,x,1.31,-1.1),box(.282,.28,.082,x,.765,-2.44))
      add(METAL,CHROME,box(.045,.045,2.46,x,1.69,-1.1),box(.055,.45,.05,x,.402,-2.52))
      add([3.8,.028,.01],0,box(.205,.19,.078,x,.765,-2.485));add(CREAM,.3,box(.22,.078,.05,x,.993,-2.428))
    }
    add(CREAM,.3,box(1.82,.091,2.77,0,.975,-1.05),box(1.883,.066,2.723,0,2.18,-1.1),both(s=>bar([s*.905,.975,.3],[s*.875,.98,1.02],.02,.085)))
    add(DARK,0,box(1.68,.07,.43,0,.226,-2.67));add(METAL,CHROME,box(1.73,.04,.035,0,.25,-2.89))
    for(let x=-.73;x<.8;x+=close?.09:.36)add(METAL,CHROME,box(.026,.02,.393,x,.27,-2.68))
    for(let z=-2.1;z<.1;z+=.45)add(METAL,CHROME,box(1.84,.035,.042,0,2.294,z))
    add(DARK,0,box(.42,.58,.4,-.4,1.18,.6));add(SKIN,0,new T.SphereGeometry(.16,close?12:8,close?8:5).translate(-.4,1.5,.72))
    add(METAL,CHROME,box(1.78,.12,.12,0,.45,2.44),box(1.92,.14,.17,0,.46,-2.44));add(DARK,.2,box(.86,.24,.05,0,.7,2.415))
    add(LAMP,LENS,both(s=>ball(s*.6,.72,2.36,.115,.115,.08)));add(PLATE,0,box(.4,.12,.02,0,.45,2.51))
    if(close){
      for(const y of [.62,.68,.74,.8])add(METAL,CHROME,box(.82,.016,.056,0,y,2.417))
      add(METAL,CHROME,both(s=>new T.TorusGeometry(.12,.016,6,20).translate(s*.6,.72,2.405)),both(s=>ball(s*.875,.92,.5,.018,.018,.08)))
      add(DARK,0,both(s=>bar([s*.903,.5,1.02],[s*.872,1.03,1.02],.012)),both(s=>bar([s*.8,1.1,1.42],[s*.95,1.16,1.4],.025)),box(.62,.012,.03,0,1.035,2.02));add(BODY,PAINT,both(s=>ball(s*.985,1.2,1.4,.07,.095,.04)));add(GLASS,PANE,both(s=>ball(s*.985,1.2,1.38,.056,.08,.036)))
      add(AMBER,LENS,both(s=>ball(s*.79,.9,2.02,.05,.045,.07)))
    }
    wheels([-1.5,1.5],.915)
  }
  return mergeGeometries(parts)
}

// Half of the distance between two lamps, how high they are and how far from the middle: in front, behind, and the same for
// the orange ones.
export const LAMPS={
  car:[[.61,.665,2.21],[.655,.79,-2.22],[.8,.64,2.05],[.8,.77,-2.13]],
  truck:[[.8,.9,3.56],[.93,.82,-3.6],[.98,.9,3.47],[.72,.82,-3.6]],
  bus:[[.8,.84,4.53],[.86,1,-4.47],[.98,.84,4.43],[.86,1.28,-4.47]],
  songthaew:[[.6,.72,2.42],[.74,.765,-2.51],[.79,.9,2.05],[.74,.765,-2.51]],
  scooter:[[.03,.90,.61],[.03,.665,-.94],[.13,.86,.54],[.09,.70,-.90]],
  tuktuk:[[.06,.77,1.42],[.5,.82,-1.53],[.4,.72,1.18],[.5,.68,-1.53]],
  boat:[]
}

// A list of flat pieces that is packed anew for every picture. `names`: numbers per piece, for the shader.
function pieces(most,names,material){
  const geometry=new T.InstancedBufferGeometry(),square=new T.PlaneGeometry(2,2),lists=[]
  geometry.setIndex(square.index);geometry.setAttribute('position',square.attributes.position)
  for(const [name,size] of Object.entries(names)){
    const list=new T.InstancedBufferAttribute(new Float32Array(most*size),size).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,list);lists.push(list)
  }
  geometry.instanceCount=0
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  let n=0,kept=0
  return {
    mesh,most,get count(){return n},
    begin(){n=0},
    // Writes the first ones once more, after all the others: rewind(), put(…), resume().
    rewind(){kept=n;n=0},
    resume(){n=kept},
    // One row of numbers for every list. False when there is no room left.
    put(...rows){
      if(n>=most)return false
      lists.forEach((list,i)=>list.array.set(rows[i],n*list.itemSize))
      n++
      return true
    },
    end(){
      geometry.instanceCount=n;mesh.visible=n>0
      for(const list of lists){list.clearUpdateRanges();list.addUpdateRange(0,n*list.itemSize);list.needsUpdate=n>0}
    },
    dispose(){geometry.dispose();material.dispose()}
  }
}

// The light of the lamps themselves: round and soft, strongest for whoever they point at, and a little in front of the glass.
export function lamplight(cars){
  const list=pieces(cars*4+4,{at:4,turn:4},new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 at,turn;
    varying vec2 v;varying vec3 hue;
    void main(){
      v=position.xy;
      vec3 look=normalize(cameraPosition-at.xyz);
      float aim=.12+.88*smoothstep(-.25,.7,dot(look.xz,turn.xy));
      hue=turn.z*(turn.w>1.5?vec3(1.6,.42,.03):turn.w>.5?vec3(1.,.026,.012)*aim:vec3(1.,.74,.42)*aim);
      vec4 mvPosition=viewMatrix*vec4(at.xyz+look*.2,1.);
      mvPosition.xy+=v*at.w;
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 v;varying vec3 hue;
    void main(){
      #include <logdepthbuf_fragment>
      float f=max(0.,1.-length(v));
      gl_FragColor=vec4(hue*(.55*f*f+1.5*smoothstep(.62,.86,f)),1.);
    }`
  }))
  list.mesh.name='TRAFFIC_lamplight';list.mesh.renderOrder=.6
  // `part`: how much of the car is there, see veil.js. `far`: from the eye; the lamps of far cars are drawn larger than they are.
  // `blink`: the orange ones are on too.
  // `rise`: metres up for every metre ahead.
  list.add=(kind,x,y,z,hx,hz,part=1,far=0,blink=false,rise=0)=>{
    for(let i=0;i<(blink?4:2);i++){
      const [side,up,ahead]=LAMPS[kind][i],r=[.2,.13,.21,.21][i]+far*[.0012,.0006,.001,.001][i],s=i&1?-1:1
      for(const k of [side,-side])list.put([x+hx*ahead+hz*k,y+up+rise*ahead,z+hz*ahead-hx*k,r],[hx*s,hz*s,part,Math.min(i,2)])
    }
  }
  // A paper lantern shines to all sides.
  list.glow=(x,y,z,r,power)=>list.put([x,y,z,r],[0,0,power,0])
  return list
}

// Under a car it is dark, and in front of it the road is lit. One sheet on the ground does both.
const EDGE=.55,BEAM=11,BESIDE=3.4
export function underneath(cars,light){
  const list=pieces(cars,{at:4,turn:4,size:3},new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{night:light?.night??{value:0}},
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 at,turn;attribute vec3 size;
    varying vec2 p;varying vec2 part;varying vec3 car;
    void main(){
      float room=turn.w>0.?${BEAM.toFixed(1)}:${EDGE};
      p=vec2(position.x*(size.x+(turn.w>0.?${BESIDE}:${EDGE})),position.y>0.?size.y+room:-size.y-${EDGE});
      part=turn.zw;car=size;
      vec4 mvPosition=viewMatrix*vec4(at.x+turn.y*p.x+turn.x*p.y,at.y+at.w*p.y,at.z-turn.x*p.x+turn.y*p.y,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float night;
    varying vec2 p;varying vec2 part;varying vec3 car;
    void main(){
      #include <logdepthbuf_fragment>
      vec2 q=abs(p)-car.xy+.4;
      float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.4;
      float dark=.86*(1.-smoothstep(-.45,${EDGE},edge))*part.x;
      float f=p.y-car.y,wide=.42+.21*max(f,0.);
      vec2 s=vec2(p.x-car.z,p.x+car.z)/wide;
      float lit=smoothstep(.1,2.4,f)*exp(-.3*f)*smoothstep(${BEAM.toFixed(1)},${(BEAM*.55).toFixed(2)},f)*(exp(-s.x*s.x)+exp(-s.y*s.y));
      lit*=smoothstep(car.x+${BESIDE},car.x+${BESIDE-2.2},abs(p.x));
      gl_FragColor=vec4(vec3(1.,.72,.42)*lit*part.y*mix(.09,.22,night),dark);
    }`
  }))
  list.mesh.name='TRAFFIC_underneath';list.mesh.renderOrder=.3
  // `rise`: metres up for every metre ahead. `beam`: 0 for one that is parked.
  list.add=(kind,[long,wide],x,y,z,hx,hz,part=1,beam=1,rise=0)=>
    list.put([x,y+.032,z,rise],[hx,hz,part,part*beam],[wide/2-.12,long/2-.06,LAMPS[kind][0][0]])
  return list
}

// Paint, glass and chrome show the sky they look at: more of it the flatter one looks along them.
export function polish(material,light){
  if(!light)return material
  const before=material.onBeforeCompile,key=material.customProgramCacheKey?.call(material)??''
  material.onBeforeCompile=function(shader,renderer){
    before?.call(this,shader,renderer)
    for(const name of ['lowSky','midSky','highSky','lightColor','sunDir'])shader.uniforms[name]=light[name]
    shader.vertexShader='attribute float gloss;varying float shine;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n shine=gloss;')
    shader.fragmentShader='varying float shine;uniform vec3 lowSky,midSky,highSky,lightColor,sunDir;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(shine>0.){
        vec3 look=normalize(vViewPosition),back=(vec4(reflect(-look,normal),0.)*viewMatrix).xyz;
        float edge=pow(1.-clamp(dot(look,normal),0.,1.),4.);
        vec3 sky=mix(mix(lowSky,midSky,smoothstep(0.,.3,back.y)),highSky,smoothstep(.25,.85,back.y));
        sky=mix(vec3(dot(lowSky,vec3(.2)))*vec3(1.,.78,.66),sky,smoothstep(-.12,.05,back.y));
        outgoingLight=mix(outgoingLight,sky,shine*(.1+.62*edge));
        outgoingLight+=lightColor*shine*pow(max(dot(back,sunDir),0.),90.)*1.4;
      }
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey=()=>key+'polish'
  return material
}
