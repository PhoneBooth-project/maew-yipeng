// Chiang Mai airport in the game. The city knows from the start where it lies (airport-site.json): there no plain house stands and no pole, and the
// way to the terminal is one of its streets. Ground, buildings and lamps come only when somebody is near or sees it from high up: 96 kB from
// the server, and then a few milliseconds of work in every picture until all of it is there.
import * as T from 'three'
import SITE from './airport-site.json' with {type:'json'}
import {drawGround} from './airport-ground.js'
import {enough,GATES,makeAirportBuildings} from './airport-houses.js'
import {makeLights} from './airport-lamps.js'
import {HALL} from './airport-hall.js'
import {inPolygon} from './geography.js'
import {UNSEEN} from './sight.js'
import {staysWhole} from './veil.js'
import {photo,photoGLSL,photoLand} from './photo.js'
import {createField} from './airfield.js'
import {createAircraft} from './aircraft.js'
import {TYPES} from './airliner.js'
import {lit} from './airport-light.js'

const box=p=>p.reduce((b,[x,z])=>[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)],[1e9,1e9,-1e9,-1e9])
const places=[SITE.outline,...SITE.houses].map(p=>({p,b:box(p)})),ALL=box(places.flatMap(({b})=>[[b[0],b[1]],[b[2],b[3]]]))
export const site={...SITE,box:ALL,
  // Is this spot on the airport's ground, or under one of its buildings beyond the fence?
  covers(x,z){return x>=ALL[0]&&x<=ALL[2]&&z>=ALL[1]&&z<=ALL[3]&&places.some(({p,b})=>x>=b[0]&&x<=b[2]&&z>=b[1]&&z<=b[3]&&inPolygon(x,z,p))}}
// Metres from a spot on the map to the airport, 0 inside its box.
export const away=(x,z)=>Math.hypot(Math.max(0,ALL[0]-x,x-ALL[2]),Math.max(0,ALL[1]-z,z-ALL[3]))

// Everything flat, in the order in which it lies one over the other. It is drawn after all that stands, without a depth of its own: so nothing
// flickers, and wheels and paws stand exactly on it.
const KINDS={land:3,seams:1,'yellow from far':2,'white from far':2}
function* flat(layers,end){
  let n=0
  for(const l of layers)n+=l.pos.length/3
  const position=new Float32Array(n*3),paint=new Uint16Array(n*4)
  let v=0
  for(const {name,pos,col,color,kind} of layers){
    const code=(KINDS[name]??kind)/4
    for(let i=0;i<pos.length;i+=9){
      if(i%18000===17991)yield
      // Nothing beyond the end of the land.
      const south=Math.max(pos[i+2],pos[i+5],pos[i+8])
      if(Math.min(pos[i+2],pos[i+5],pos[i+8])>=end)continue
      for(let k=0;k<3;k++,v++){
        let x=pos[i+k*3],z=pos[i+k*3+2]
        if(south>end)z=Math.min(z,end)
        position[v*3]=x;position[v*3+1]=0;position[v*3+2]=z
        const c=col?[col[i+k*3],col[i+k*3+1],col[i+k*3+2]]:color
        // The square root keeps the dark colours apart.
        for(let j=0;j<3;j++)paint[v*4+j]=Math.round(Math.sqrt(Math.min(1,Math.max(0,c[j])))*65535)
        paint[v*4+3]=Math.round(code*65535)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position.slice(0,v*3),3))
  g.setAttribute('paint',new T.BufferAttribute(paint.slice(0,v*4),4,true))
  g.computeBoundingSphere()
  return g
}
const dot={value:.001}   // how many metres one point of the picture covers for every metre of the way
function groundMaterial(){
  const m=staysWhole(new T.MeshLambertMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}))
  lit(m,'ground-2',{
    vertexHead:'attribute vec4 paint;varying vec4 vPaint;',
    vertex:'vPaint=vec4(paint.rgb*paint.rgb,paint.a*4.);transformed.y+=.012;',
    head:`varying vec4 vPaint;uniform float portDot;
      float portHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float portGrain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(portHash(i),portHash(i+vec2(1,0)),f.x),mix(portHash(i+vec2(0,1)),portHash(i+1.),f.x),f.y);}
      #define grain portGrain
      ${photoGLSL}${photoLand}`,
    colour:`
      vec3 portSpot=airRay+cameraPosition;
      float portFar=length(airRay),portPixel=portFar*portDot;
      vec3 portInk=vPaint.rgb;float portShow=1.;
      if(vPaint.a>2.5){
        // Dry grass: lighter and darker, with tufts close by.
        portInk*=.80+.40*portGrain(portSpot.xz*.043)+.16*portGrain(portSpot.xz*.31);
        float near=1.-smoothstep(18.,85.,portFar);
        if(near>0.)portInk*=mix(1.,.55+.9*portGrain(portSpot.xz*vec2(7.1,5.3))*portGrain(portSpot.xz*2.3)+.38*portGrain(portSpot.xz*21.),near);
        // From the air it is as green or as dry as on the day of the picture.
        float real=photoShare(portFar,cameraPosition.y);
        if(real>0.)portInk=mix(portInk,photoGround(portSpot,portFar)*1.25,real);
      }else if(vPaint.a>1.5){
        // A line thinner than a point of the picture: a pale broad one takes its place.
        portShow=smoothstep(.15,.6,portPixel);
        portInk*=mix(vec3(1.),portInk.r>portInk.b*1.6?vec3(1.5,1.18,.35):vec3(1.6,1.7,1.85),portShow);
        portShow=step(.001,portShow);
      }else if(vPaint.a>.5){
        portShow=.42*(1.-smoothstep(.1,.45,portPixel));portInk*=.42;
      }else{
        float near=1.-smoothstep(9.,60.,portFar);
        portInk*=.93+.10*portGrain(portSpot.xz*.23)+near*(.13*portHash(floor(portSpot.xz*24.))-.05);
      }
      if(portShow<=0.)discard;
      diffuseColor=vec4(portInk*.80,portShow);`
  })
  const before=m.onBeforeCompile
  m.onBeforeCompile=(shader,renderer)=>{before(shader,renderer);shader.uniforms.portDot=dot;Object.assign(shader.uniforms,photo)}
  return m
}

const {x0,x1,z0,z1,high}=HALL
function houseMaterial(){
  return lit(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'houses-2',{
    colour:`
      // The fourth number of a colour: up to 100 a window pane and its luck, 150 something that gives light.
      float portCode=floor(vColor.a*255.+.5),portPane=1.-step(104.,portCode),portLamp=step(104.,portCode)*(1.-step(200.,portCode)),portLuck=fract(portCode*.0317);
      diffuseColor.a=1.;
      diffuseColor.rgb*=.97;`,
    glow:`
      bool portIn=portAt.x>${x0.toFixed(1)}&&portAt.x<${(x1+.2).toFixed(2)}&&portAt.z>${z0.toFixed(1)}&&portAt.z<${z1.toFixed(1)}&&portAt.y<${(high+.1).toFixed(2)};
      // In the hall the light is on at every hour.
      if(portIn)totalEmissiveRadiance+=diffuseColor.rgb*(1.-portPane)*vec3(.62,.57,.49);
      if(portLamp>.5)totalEmissiveRadiance+=vColor.rgb*(portIn?1.9:1.4);
      if(portPane>.5&&!portIn){
        float room=portDark*step(.38,portLuck);
        totalEmissiveRadiance+=mix(vec3(1.05,.66,.30),vec3(.86,.80,.64),fract(portLuck*7.))*room*(.34+.5*portLuck);
        #ifdef DAY
          vec3 look=normalize(airRay),face=normalize(cross(dFdx(airRay),dFdy(airRay)));
          face*=dot(face,look)>0.?-1.:1.;
          totalEmissiveRadiance+=day*dayMirror(reflect(look,face))*(.10+.55*pow(1.-clamp(-dot(look,face),0.,1.),4.));
        #endif
      }`
  })
}
function signMaterial(m){
  m.color.setScalar(1)
  return lit(m,'signs-1',{glow:`
    bool portIn=portAt.x>${x0.toFixed(1)}&&portAt.x<${(x1+1).toFixed(2)}&&portAt.z>${z0.toFixed(1)}&&portAt.z<${z1.toFixed(1)}&&portAt.y<${(high+.1).toFixed(2)};
    totalEmissiveRadiance+=diffuseColor.rgb*(portIn?.85:.55*portDark);`})
}

// From how far it is built, and from how far it is seen: over the roofs of the town only from high up. The aircraft are seen in the sky from everywhere.
const LOAD=1500,NEAR=750,HIGH=26,FAR=14000,SOON=12
// `known`: called once with the plan, as soon as it is there. `prepare`: gets the shaders of a group ready before it is seen.
export function createAirport(scene,{geo,collision,light=null,lite=false,known=null,prepare=null,url='./city/airport.json',fetchImpl=globalThis.fetch}={}){
  const group=new T.Group()
  group.name='AIRPORT';group.visible=false
  scene.add(group)
  // away, asked, known (the plan is there), building, there
  let state='away',work=null,lamps=null,ground=null,signs=null,houses=[],data=null,field=null,aircraft=null,coming=null,since=0,shown=0
  // One thing after the other, a little in every picture.
  function* build(){
    const layers=yield* drawGround(data)
    ground=new T.Mesh(yield* flat(layers,SITE.end),groundMaterial())
    ground.name='AIRPORT_GROUND';ground.renderOrder=-5;ground.layers.set(UNSEEN)
    group.add(ground);yield
    const built=yield* makeAirportBuildings(data,houseMaterial())
    houses=built.meshes;signs=built.signs
    for(const m of houses){m.receiveShadow=true;m.layers.set(UNSEEN);group.add(m)}
    if(signs){signMaterial(signs.material);signs.name='AIRPORT_SIGNS';signs.layers.set(UNSEEN);group.add(signs)}
    yield
    solid(built.solid);collision.roofs=[...collision.roofs??[],...built.roofs.map(([p,h])=>({polygon:p.map(([x,z])=>({x,z})),height:h,box:box(p)}))]
    yield
    const made=yield* makeLights(data);lamps=made;lamps.group.traverse(o=>o.layers.set(UNSEEN));group.add(lamps.group)
  }
  function solid(list){
    const start=new Uint32Array(list.length+1),xz=[],height=new Float32Array(list.length)
    list.forEach(([p,h],i)=>{for(const q of p)xz.push(q[0],q[1]);start[i+1]=xz.length/2;height[i]=h})
    collision.addBuildingOutlines({n:list.length,start,xz:Float32Array.from(xz),height},{insideCut:()=>false})
  }
  // The plan of the airport: enough for the aircraft in the sky.
  const load=()=>coming??=(async()=>{
    state='asked'
    try{
      data=await (await fetchImpl(url)).json()
      field=createField(data)
      const made=light&&createAircraft(scene,light,{lite})
      if(made)await prepare?.(made.group)
      aircraft=made
      for(const {way} of GATES)if(way)data.roads.push({w:6,p:way})
      state='known'
      known?.(data)
    }catch(e){console.warn('airport',e);state='failed'}
  })()
  async function raise(){
    if(state!=='known')return
    state='building'
    // The letters of the signs are drawn with the font of the game.
    await globalThis.document?.fonts?.load?.('700 72px Kanit','ท่าอากาศยาน')?.catch?.(()=>{})
    work=build()
  }
  // Sound needs three seconds for a kilometre. So everybody keeps where he was in the last seconds, and the ear hears him from there.
  const past=new Map()
  function remember(clock){
    for(const p of field.planes){
      if(p.phase==='parked'){past.delete(p.id);continue}
      const list=past.get(p.id)??[];past.set(p.id,list)
      if(!list.length||clock-list.at(-1)[0]>.12){list.push([clock,p.x,p.y,p.z,p.thrust]);while(list.length>2&&clock-list[1][0]>30)list.shift()}
    }
    for(const id of past.keys())if(!field.planes.some(p=>p.id===id))past.delete(id)
  }
  function sounds(ear,right,clock){
    const out=[]
    for(const p of field?.planes??none){
      const list=past.get(p.id);if(!list)continue
      let i=list.length-1;const far=q=>Math.hypot(q[1]-ear.x,q[2]-ear.y,q[3]-ear.z)
      while(i>0&&clock-list[i][0]<far(list[i])/343)i--
      const q=list[i],d=far(q),n=list[Math.min(list.length-1,i+1)],dt=n[0]-q[0]
      if(d<9000)out.push({kind:p.kind,thrust:q[4],far:d,closing:dt>.05?(d-far(n))/dt:0,side:((q[1]-ear.x)*right.x+(q[3]-ear.z)*right.z)/(d||1)})
    }
    return out
  }
  const none=[],all=[],port={
    group,site,get data(){return data},get state(){return state},get ready(){return state==='there'},get field(){return field},get aircraft(){return aircraft},
    get lamps(){return lamps},
    // All at once, for tests and pictures.
    async finish(){await load();await raise();while(work)port.step(1e9);while(state==='building')await new Promise(r=>setTimeout(r,5))},
    step(milliseconds){
      const from=performance.now()
      while(work&&performance.now()-from<milliseconds)if(work.next().done){
        work=null
        // Everything is there. It is shown as soon as the graphics chip has its shaders.
        const show=()=>{state='there'}
        prepare?prepare(group).then(show,show):show()
      }
    },
    // What is solid of the aircraft near a spot.
    bodies:(x,z,reach)=>field&&away(x,z)<60?field.bodies(x,z,reach):none,
    // How high an aircraft reaches over a spot. Nothing there: -Infinity.
    over(x,z){
      let high=-Infinity
      if(field&&away(x,z)<60)for(const p of field.planes){
        const t=TYPES[p.kind],dx=x-p.x,dz=z-p.z;if(p.y>60||dx*dx+dz*dz>900)continue
        const a=Math.sin(p.yaw),b=Math.cos(p.yaw),on=dx*a+dz*b,off=Math.abs(dx*b-dz*a);if(on>t.nose+.6||on<-t.tail-.6)continue
        if(off<t.wide/2+.8)high=Math.max(high,p.y+(on<-t.tail*.62?t.top:t.high)+.3)
        else if(off<t.span/2+.6&&Math.abs(on)<t.nose*.45)high=Math.max(high,p.y+t.high*.9)
      }
      return high
    },
    // What the ear hears of them. right: the direction to the right of whoever listens.
    sounds,
    // day: 0 in the evening, 1 at noon. pixels: how high the picture is. people: whoever walks or drives, as {x,z}. small: the player's aircraft of wings.js.
    update(camera,{dt=0,clock=0,day=0,pixels=900,budget=3,people=none,small=null}={}){
      const {x,y,z}=camera.position,far=away(x,z),up=y-geo.groundAt(x,z),wanted=far<LOAD||y>120&&far<FAR
      since+=dt
      if(state==='away'&&(wanted||since>SOON))load()
      if(state==='known'&&wanted)raise()
      if(work)port.step(budget)
      dot.value=2/(camera.projectionMatrix.elements[5]*pixels)
      if(field){
        if(dt){field.step(dt,people.filter(p=>away(p.x,p.z)<30));remember(clock)}
        if(aircraft){
          // The player's small one is drawn with them.
          all.length=0;all.push(...field.planes);if(small)all.push(small.plane)
          aircraft.update(all,camera,{dt,clock,day,dot:dot.value})
        }
      }
      const seen=state==='there'&&(far<NEAR||up>HIGH&&far<FAR||y>200&&far<FAR)
      group.visible=seen
      if(!seen)return
      // The first time one thing after the other goes to the graphics chip, one in every picture.
      if(shown<group.children.length){shown=budget>1e6?1e9:shown+1;group.children.forEach((o,i)=>{o.visible=i<shown})}
      for(const m of houses){
        const s=m.geometry.boundingSphere,d=Math.max(0,Math.hypot(s.center.x-x,s.center.y-y,s.center.z-z)-s.radius)
        const n=enough(m.userData.ends,d,dot.value*(lite?1.6:1))
        m.visible=n>0&&group.children.indexOf(m)<shown
        m.geometry.setDrawRange(0,n)
      }
      if(signs)signs.visible=far<900&&shown>houses.length+1
      lamps?.update(camera,clock,day,pixels)
    }
  }
  return port
}
