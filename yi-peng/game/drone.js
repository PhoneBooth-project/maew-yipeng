// The kitten's drone. The idea is the flying eye of our traffic map of Chiang Mai: it hangs behind one car and films it from
// above. Here it is as small as a real one, looks like the kitten, carries a lantern, and can also be flown by hand.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp,smooth} from './geography.js'
import {pointInPolygon,segmentPolygonHit} from './collision.js'

const CREAM='#efe2cc',SEAL='#35241f',BLUE=new T.Color(.5,2.3,4.2),GOLD=new T.Color(2.6,1.5,.5)
const vector=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const turnTo=(from,to,part)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*part
const ease=(dt,tau)=>1-Math.exp(-dt/tau)

function part(shape,colour,at=[0,0,0],turn=[0,0,0],size=[1,1,1]){
  const g=shape.index?shape.toNonIndexed():shape
  g.applyMatrix4(new T.Matrix4().compose(vector(...at),new T.Quaternion().setFromEuler(new T.Euler(...turn)),vector(...size)))
  g.deleteAttribute('uv')
  const c=new T.Color(colour),list=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<list.length;i+=3)c.toArray(list,i)
  g.setAttribute('color',new T.BufferAttribute(list,3))
  return g
}
// 62 cm from rotor to rotor. Front is +z, like everything that walks or drives in this world.
export function droneModel(){
  const group=new T.Group(),hubs=[[.23,.23],[-.23,.23],[.23,-.23],[-.23,-.23]]
  const ball=()=>new T.SphereGeometry(1,20,14)
  const parts=[
    part(ball(),CREAM,[0,0,0],[0,0,0],[.145,.078,.2]),
    part(ball(),SEAL,[0,-.004,.135],[0,0,0],[.104,.063,.088]),
  ]
  for(const side of [-1,1]){
    parts.push(part(new T.ConeGeometry(.052,.1,4),SEAL,[side*.078,.098,.075],[.12,Math.PI/4,side*-.24]))
    for(const end of [-1,1]){
      parts.push(part(new T.CylinderGeometry(.011,.013,.08,8),SEAL,[side*.082,-.09,end*.1]))
      parts.push(part(ball(),CREAM,[side*.082,-.131,end*.1+.008],[0,0,0],[.022,.015,.029]))
    }
  }
  for(const [x,z] of hubs){
    parts.push(part(new T.BoxGeometry(.026,.017,.33),SEAL,[x/2,.012,z/2],[0,Math.atan2(x,z),0]))
    parts.push(part(new T.CylinderGeometry(.02,.026,.05,12),CREAM,[x,.035,z]))
    parts.push(part(new T.TorusGeometry(.152,.0055,6,32),SEAL,[x,.052,z],[Math.PI/2,0,0]))
  }
  const tail=new T.CatmullRomCurve3([vector(0,.015,-.185),vector(0,.03,-.27),vector(0,.1,-.32),vector(0,.19,-.3)])
  parts.push(part(new T.TubeGeometry(tail,14,.011,7),SEAL))
  group.add(new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.5,emissive:'#ffb98a',emissiveIntensity:.035})))
  const glow=new T.MeshBasicMaterial({color:BLUE})
  for(const side of [-1,1]){
    const eye=new T.Mesh(new T.SphereGeometry(.0155,10,8),glow)
    eye.position.set(side*.041,.01,.213);group.add(eye)
  }
  const tip=new T.Mesh(new T.SphereGeometry(.019,10,8),glow)
  tip.position.set(0,.2,-.297);group.add(tip)
  const blade=part(new T.BoxGeometry(.285,.004,.021),SEAL),blades=new T.MeshStandardMaterial({vertexColors:true,roughness:.6})
  const blur=new T.CircleGeometry(.145,28).rotateX(-Math.PI/2),veil=new T.MeshBasicMaterial({color:'#e9dcc8',transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide})
  const rotors=hubs.map(([x,z])=>{
    const rotor=new T.Group();rotor.position.set(x,.064,z)
    rotor.add(new T.Mesh(blade,blades),new T.Mesh(blur,veil))
    group.add(rotor)
    return rotor
  })
  // One paper lantern on a thread. The bloom of the picture turns it into a light.
  const lantern=new T.Group();lantern.position.y=-.075
  const paper=new T.LatheGeometry([[.034,-.33],[.056,-.31],[.066,-.25],[.062,-.19],[.045,-.155],[.03,-.15]].map(p=>new T.Vector2(...p)),18)
  const heat=[],p=paper.attributes.position
  for(let i=0;i<p.count;i++){const k=clamp((p.getY(i)+.33)/.18,0,1);heat.push(3.4-2.1*k,1.62-1.16*k,.5-.4*k)}
  paper.setAttribute('color',new T.Float32BufferAttribute(heat,3))
  lantern.add(new T.Mesh(paper,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
  lantern.add(new T.Mesh(new T.CylinderGeometry(.0016,.0016,.15,4).translate(0,-.075,0),new T.MeshBasicMaterial({color:'#4a3a35'})))
  group.add(lantern)
  return {group,rotors,tip,lantern}
}

// The highest thing under a point: the ground, a real house of the map, or a wall or floor of one of the six places.
export function skyline(collision,geo,trees){
  const from=new T.Vector3(),down=new T.Vector3(0,-1,0)
  return (x,z,y)=>{
    const ground=Math.max(geo.groundAt(x,z),geo.isWater(x,z)?-1.4:-2)
    let high=ground
    for(const item of collision.cells.get(Math.floor(x/collision.cellSize)+','+Math.floor(z/collision.cellSize))??[]){
      const {box}=item
      if(ground+item.height>high&&x>=box.minX&&x<=box.maxX&&z>=box.minZ&&z<=box.maxZ&&pointInPolygon(x,z,item.polygon))high=ground+item.height
    }
    // Roofs over a place where one can walk.
    for(const {box:[a,b,c,d],height,polygon} of collision.roofs??[])if(ground+height>high&&x>=a&&x<=c&&z>=b&&z<=d&&pointInPolygon(x,z,polygon))high=ground+height
    high=Math.max(high,trees?.over(x,z,y)??high)
    if(geo.insideCut(x,z)){
      const hit=collision._raycast(from.set(x,y+45,z),down,y+200,collision.nearbyColliders(x,z,.3))
      if(hit)high=Math.max(high,hit.point.y)
    }
    return high
  }
}

// Five hundred kilometres an hour, in metres a second. Shift is there at once; whoever holds the way forward above the roofs gets there in some
// seconds. Higher than twice the highest mountain, and past the shore on every side: the mountain goes on for seven kilometres behind its ridge.
export const FAST=500/3.6,CEILING=3200,EDGE=[-17500,-11500,8500,8500]
export function createDrone(scene,camera,collision,geo,traffic,trees=null){
  const {group,rotors,tip,lantern}=droneModel(),at=group.position
  group.visible=false;scene.add(group)
  const ring=new T.Mesh(new T.RingGeometry(.93,1,56).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:GOLD.clone(),transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}))
  const thread=new T.Line(new T.BufferGeometry().setFromPoints([vector(),vector()]),new T.LineBasicMaterial({color:BLUE,transparent:true,opacity:.5,depthWrite:false}))
  for(const o of [ring,thread]){o.visible=false;o.frustumCulled=false;scene.add(o)}
  const move=vector(),want=vector(),before=vector(),pull=vector(),dir=vector(),eye=vector(),look=vector()
  const from={position:vector(),quaternion:new T.Quaternion()},swing=[0,0],rate=[0,0]
  let on=false,yaw=0,pitch=.3,range=3.1,body=0,clock=0,blend=1,rise=0,car=null,orbit=0,lift=.98,hang=29,home=null,scan=0,candidate=null,speed=0,height=0,climb=-Infinity,rush=0,held=0

  const top=skyline(collision,geo,trees)
  // What lies on the way of the next second: how high it has to be to pass over it, and how fast it may go so that it still gets up in time.
  function lookOut(vx,vz,up){
    const v=Math.hypot(vx,vz);let need=-Infinity,most=Infinity
    if(v<.4)return {need,most}
    const far=Math.max(5,v*1.3),n=Math.min(26,Math.ceil(far/6.5))
    for(let i=1;i<=n;i++){
      const d=far*i/n,h=top(at.x+vx/v*d,at.z+vz/v*d,at.y)+1.1
      if(d<=v*.8+3)need=Math.max(need,h)
      if(h>at.y)most=Math.min(most,Math.max(3,.8*d*up/(h-at.y)))
    }
    return {need,most}
  }
  // Keep the camera out of a house or a temple wall that stands between it and the drone.
  function clip(){
    dir.subVectors(eye,at)
    const far=dir.length()
    dir.divideScalar(far)
    let free=far
    const x=(at.x+eye.x)/2,z=(at.z+eye.z)/2
    for(const item of collision.nearbyPolygons(x,z,far/2+.3)){
      if(geo.groundAt(item.box.minX,item.box.minZ)+item.height<Math.min(at.y,eye.y)-.2)continue
      const t=segmentPolygonHit(at,eye,item.polygon)
      if(t!==null)free=Math.min(free,t*far-.2)
    }
    const hit=collision._raycast(at,dir,far,collision.nearbyColliders(x,z,far/2+.2))
    if(hit)free=Math.min(free,hit.distance-.2)
    if(free<far)eye.copy(at).addScaledVector(dir,Math.max(.7,free))
  }
  function hold(){from.position.copy(camera.position);from.quaternion.copy(camera.quaternion);blend=0}
  // From the picture that is on screen now, so that letting go of a car never turns the head.
  function freeView(){
    camera.getWorldDirection(dir)
    yaw=Math.atan2(dir.x,dir.z);pitch=Math.asin(clamp(-dir.y,-1,1))
  }
  const target=()=>car?.pose?.()??null
  function follow(next){
    if(car&&!next)freeView()
    car=next;hold()
    // Sixteen metres behind the car and twenty-four above it, as in the traffic map: over the trees of the street.
    if(car){orbit=0;lift=.98;hang=29}
  }
  return {
    group,at,ring,
    get on(){return on},get coming(){return Boolean(home)},get following(){return Boolean(car)},get candidate(){return candidate},
    get yaw(){return car?body:yaw},get speed(){return speed},get height(){return height},
    // `clear` metres are free of lanterns and strings over the kitten; until then it goes on climbing by itself.
    launch(position,direction,vehicle=null,clear=0){
      on=true;home=null;car=null;candidate=null;group.visible=true;rush=held=0
      yaw=body=direction;pitch=.27;range=3.1;move.set(0,0,0);rise=1.15;climb=clear?position.y+clear:-Infinity
      at.copy(position).add(want.set(Math.sin(direction)*.9,.75,Math.cos(direction)*.9))
      hold()
      if(vehicle)follow(vehicle)
    },
    follow,
    // Fly back. pose() is the camera behind the kitten; the last quarter of the way fades into it.
    land(position,direction,pose){
      if(car)freeView()
      car=null
      const far=at.distanceTo(position)
      // Over every ridge on the way.
      let high=Math.max(at.y,position.y+Math.min(60,far*.08));for(let i=1;i<24;i++)high=Math.max(high,geo.groundAt(at.x+(position.x-at.x)*i/24,at.z+(position.z-at.z)*i/24)+30)
      home={from:at.clone(),yaw,pitch,position,direction,pose,time:0,length:clamp(far/420,1,2.9)+clamp((far-3000)/5000,0,2.2),high}
    },
    stop(){on=false;home=car=candidate=null;group.visible=ring.visible=thread.visible=false},
    turn(dx,dy){
      if(home)return
      if(car){orbit-=dx*.005;lift=clamp(lift+dy*.004,.08,1.5)}
      else{yaw-=dx*.005;pitch=clamp(pitch+dy*.004,-.7,1.5)}
    },
    wheel(d){
      if(car)hang=clamp(hang*Math.exp(d*.0014),7,90)
      else range=clamp(range*Math.exp(d*.0014),1.7,9)
    },
    update(dt,input,up){
      if(!on)return false
      clock+=dt
      before.copy(at)
      const old=vector().copy(at)
      const vehicle=target()
      if(car&&!vehicle)follow(null)
      if(home){
        home.time+=dt
        const t=Math.min(1,home.time/home.length),k=smooth(t)
        const x=home.from.x+(home.position.x-home.from.x)*k,z=home.from.z+(home.position.z-home.from.z)*k
        const end=home.position.y+.95
        at.set(x,t<.5?home.from.y+(home.high-home.from.y)*smooth(t*2):home.high+(end-home.high)*smooth(t*2-1),z)
        if(home.high>200)at.y=Math.max(at.y,geo.groundAt(x,z)+18*(1-k))
        yaw=turnTo(home.yaw,home.direction,k);pitch=home.pitch+(.15-home.pitch)*k
      }else if(vehicle){
        if(input.x||input.z||up)follow(null)
        else{
          const heading=Math.atan2(vehicle.hx,vehicle.hz)+orbit,flat=Math.cos(lift)*hang
          want.set(vehicle.x-Math.sin(heading)*flat,vehicle.y+1.2+Math.sin(lift)*hang+Math.sin(clock*1.7)*.16,vehicle.z-Math.cos(heading)*flat)
          want.y=Math.max(want.y,top(want.x,want.z,want.y)+1.5)
          at.lerp(want,ease(dt,.45/(1+speed/25)))
        }
      }
      if(!home&&!car){
        const over=at.y-geo.groundAt(at.x,at.z),slow=clamp(9+over*.42,9,170)
        // Low between the houses it stays slow, so that one can film there.
        held=Math.hypot(input.x,input.z)>.8&&over>16?held+dt:0
        const eager=input.run?1:smooth((held-1.1)/2.6)
        rush+=(eager-rush)*ease(dt,eager>rush?.4:.22)
        const free=slow+(Math.max(FAST,slow*(input.run?2.6:1))-slow)*rush
        const sin=Math.sin(yaw),cos=Math.cos(yaw)
        if(up<0||at.y>climb)climb=-Infinity
        want.set(sin*input.z-cos*input.x,Math.max(up*.62+rise*.32,climb>at.y?.5:-1),cos*input.z+sin*input.x)
        const push=Math.hypot(want.x,want.z)
        if(push>1){want.x/=push;want.z/=push}
        want.multiplyScalar(free)
        rise=Math.max(0,rise-dt)
        move.lerp(want,ease(dt,.3+.3*rush))
        // Up as steeply as it is fast: neither a tower nor the mountain stands in its way for long.
        const steep=26+Math.hypot(move.x,move.z)*.55,way=lookOut(move.x,move.z,steep),quick=Math.hypot(move.x,move.z)
        if(quick>way.most){move.x*=way.most/quick;move.z*=way.most/quick}
        const x=clamp(at.x+move.x*dt,EDGE[0],EDGE[2]),z=clamp(at.z+move.z*dt,EDGE[1],EDGE[3])
        // It sees the house in front of it, climbs, and waits at the wall until it is high enough.
        let need=top(x,z,at.y)
        const wall=need>at.y-.35
        need=Math.max(need,way.need-1.1)
        if(wall)move.x=move.z=0
        else{at.x=x;at.z=z}
        at.y+=move.y*dt+Math.sin(clock*1.7)*.05*dt
        if(at.y<need+1.1)at.y+=Math.min(steep*dt,(need+1.1-at.y)*ease(dt,.16))
        at.y=Math.min(at.y,CEILING)
      }
      // How it really moved: lean into it, let the lantern swing after it.
      const vx=(at.x-old.x)/dt,vy=(at.y-old.y)/dt,vz=(at.z-old.z)/dt
      const was=speed
      speed+=(Math.hypot(vx,vy,vz)-speed)*ease(dt,.25)
      height=at.y-Math.max(geo.groundAt(at.x,at.z),-1.4)
      const now=target()
      body=turnTo(body,now?Math.atan2(now.x-at.x,now.z-at.z):yaw,ease(dt,now?.35:.16))
      const sin=Math.sin(body),cos=Math.cos(body),ahead=vx*sin+vz*cos,side=vz*sin-vx*cos
      group.rotation.set(.34*Math.tanh(ahead/20),body,.3*Math.tanh(side/16),'YXZ')
      for(const [i,v] of [ahead,side].entries()){
        const goal=.6*Math.tanh(v/24)
        rate[i]+=((goal-swing[i])*34-rate[i]*2.6)*Math.min(dt,.033)
        swing[i]+=rate[i]*Math.min(dt,.033)
      }
      lantern.rotation.set(swing[0]-group.rotation.x,0,swing[1]-group.rotation.z)
      for(const [i,r] of rotors.entries())r.rotation.y+=dt*(i%3?41:-41)
      tip.visible=Math.floor(clock*2.5)%2===0
      // The camera flies a little behind and above, so the drone stays in the lower part of the picture.
      if(now){
        look.set(now.x,now.y+1.1,now.z)
        dir.subVectors(look,at).normalize()
      }else dir.set(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      // Above means above in the picture, also when it looks straight down on a roof.
      pull.set(0,1,0).addScaledVector(dir,-dir.y)
      if(pull.lengthSq()<1e-4)pull.set(Math.sin(body),0,Math.cos(body))
      eye.copy(at).addScaledVector(dir,-range).addScaledVector(pull.normalize(),range*(camera.aspect<1?.14:.33))
      clip()
      if(!now)look.copy(eye).addScaledVector(dir.set(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)),20)
      camera.position.copy(eye);camera.lookAt(look)
      if(blend<1){
        blend=Math.min(1,blend+dt/1.05)
        const k=smooth(blend)
        camera.position.lerpVectors(from.position,eye,k)
        camera.quaternion.slerpQuaternions(from.quaternion,camera.quaternion.clone(),k)
      }
      if(home){
        const k=smooth((home.time/home.length-.72)/.28)
        if(k>0){
          const pose=home.pose()
          eye.copy(camera.position);from.quaternion.copy(camera.quaternion)
          camera.position.copy(pose.eye);camera.lookAt(pose.target)
          camera.position.lerpVectors(eye,pose.eye,k)
          camera.quaternion.slerpQuaternions(from.quaternion,camera.quaternion.clone(),k)
        }
        if(home.time>=home.length){this.stop();return false}
      }
      // Which car would it follow? The one nearest to the middle of the picture.
      scan-=dt
      if(!car&&!home&&scan<=0){
        scan=.12
        camera.getWorldDirection(dir)
        const ground=geo.groundAt(at.x,at.z),t=dir.y<-.05?Math.min((at.y-ground)/-dir.y,160+height*2):45
        const hit=height<260?traffic.nearestVehicle(at.x+dir.x*t,at.z+dir.z*t,9+height*.16):null
        candidate=hit?hit.index:null
      }
      if(car||home)candidate=null
      const marked=now??(candidate===null?null:traffic.pose(candidate))
      ring.visible=Boolean(marked);thread.visible=Boolean(now)
      if(marked){
        const size=(marked.length??4.4)*.5+1+.12*Math.sin(clock*4)
        ring.position.set(marked.x,marked.y+.07,marked.z);ring.scale.setScalar(size)
        ring.material.color.copy(now?BLUE:GOLD)
      }
      if(now){
        const p=thread.geometry.attributes.position
        p.setXYZ(0,at.x,at.y-.1,at.z);p.setXYZ(1,now.x,now.y+1.6,now.z);p.needsUpdate=true
      }
      return true
    }
  }
}
