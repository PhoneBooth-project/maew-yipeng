import * as T from 'three'
import {clamp,smooth} from './geography.js'
import {boom} from './camera.js'
import {behind} from './light.js'
import {thirdPersonPose} from './kitten.js'

// Two ways to look at whoever is played. From behind, over the shoulder: a house pushes the camera nearer, through anything
// smaller one sees the hero, light.js opens it. From above, as in the arena games on a phone: the hero stays in the middle, and
// whatever hangs in between opens. In both nothing but the player turns the camera.
export const HIGH={pitch:.76,low:.5,top:1.38,range:7.8,near:4.6,far:19}

export function highPose(p,yaw,pitch,range,lift,out={target:new T.Vector3(),eye:new T.Vector3()}){
  const flat=Math.cos(pitch)*range
  out.target.set(p.x,p.y+lift,p.z)
  out.eye.set(p.x-Math.sin(yaw)*flat,p.y+lift+Math.sin(pitch)*range,p.z-Math.cos(yaw)*flat)
  return out
}

// From one way of looking to the other without a cut. It starts from the picture that is on the screen.
export function glide(seconds=.6){
  const eye=new T.Vector3(),target=new T.Vector3()
  let t=1
  return {
    get busy(){return t<1},
    start(camera,at){eye.copy(camera.position);target.copy(at);t=0},
    stop(){t=1},
    apply(pose,dt){
      if(t>=1)return pose
      t=Math.min(1,t+dt/seconds)
      const k=smooth(t)
      pose.eye.lerpVectors(eye,pose.eye,k);pose.target.lerpVectors(target,pose.target,k)
      return pose
    }
  }
}

// Metres and seconds: how long the camera of a walk takes to come after the body, and how far it may be behind it.
const LAG=.09,LOOSE=.55

// The camera of a walk. `self`: the body that is steered. `clip`: keeps the eye on this side of a wall. `ground(x,z)`: the
// height of the terrain. `floor(x,z,y)`: the floor below a height, or null.
export function walkView(camera,self,clip,ground,floor=()=>null){
  const above={target:new T.Vector3(),eye:new T.Vector3()},move=glide(),aim=new T.Vector3(),arm=boom()
  // Where the camera thinks the body is. Starting, stopping, a hop and every step of a stair reach it softened.
  const anchor=new T.Vector3(),was=new T.Vector3(),chest=new T.Vector3()
  let level=null,lift=0,slope=0
  function fresh(){
    const p=self.position
    anchor.copy(p);was.copy(p);level=p.y;lift=slope=0;arm.reset()
  }
  // From behind: the point that is looked at, and the place of the eye when nothing is in the way.
  function wanted(){
    const far=v.zoom*(v.tall?1.22:1),{target,desired}=thirdPersonPose(anchor.clone().setY(level),v.yaw,far*Math.cos(v.pitch),far*Math.sin(v.pitch))
    target.y+=v.tall?.83:.39
    desired.y=Math.max(desired.y,level+.22)
    return {target,desired}
  }
  function settle(dt){
    const p=self.position
    if(level===null||p.distanceToSquared(anchor)>9)fresh()
    // It comes LAG seconds after the body, exactly, however long this picture took.
    const soft=Math.exp(-dt/LAG)
    for(const k of ['x','z']){
      const back=(p[k]-was[k])/dt*LAG
      anchor[k]=p[k]-back+(anchor[k]-was[k]+back)*soft
    }
    const loose=Math.hypot(anchor.x-p.x,anchor.z-p.z)
    if(loose>LOOSE){anchor.x=p.x+(anchor.x-p.x)*LOOSE/loose;anchor.z=p.z+(anchor.z-p.z)*LOOSE/loose}
    was.copy(p)
    // A hop leaves the picture where it is. Stairs and falling move it.
    const off=p.y-level
    level=clamp(level+off*(1-Math.exp(-dt*(self.grounded?8:off<0?5:0))),p.y-1.2,p.y+.9)
    if(v.high)return
    const {target,desired}=wanted(),x=Math.sin(v.yaw),z=Math.cos(v.yaw)
    const under=floor(desired.x,desired.z,desired.y+1.5)
    lift+=(Math.max(0,(under?under.y+.25:-Infinity)-desired.y)-lift)*(1-Math.exp(-dt*9))
    desired.y+=lift
    const full=target.distanceTo(desired)
    arm.step(dt,clip(target,desired,.2).distanceTo(target)/full,(v.tall?1.9:1.3)/full)
    // Does the floor rise behind the hero? Then it is stairs or a hill and has to stay when light.js opens the view.
    let rise=1.5
    for(const s of [1.1,2.1,3.1]){
      const f=floor(anchor.x-x*s,anchor.z-z*s,level+1+s)
      rise=Math.min(rise,f?Math.max(0,f.y-level)/s:0)
    }
    slope+=(rise-slope)*(1-Math.exp(-dt*7))
  }
  const v={
    yaw:self.yaw,pitch:.15,zoom:3.35,steep:HIGH.pitch,range:HIGH.range,
    // tall: a granny, not the kitten. high: from above.
    tall:false,high:false,
    // A finger or the mouse has moved by so many pixels.
    turn(dx,dy){
      v.yaw-=dx*.005
      if(v.high)v.steep=clamp(v.steep+dy*.004,HIGH.low,HIGH.top)
      else v.pitch=clamp(v.pitch+dy*.004,-.18,1.1)
    },
    nearer(d){
      if(v.high)v.range=clamp(v.range*Math.exp(d*.0011),HIGH.near,HIGH.far)
      else v.zoom=clamp(v.zoom+d*.003,2,4)
    },
    // Where the camera belongs now.
    pose(){
      const p=self.position
      if(level===null||p.distanceToSquared(anchor)>9)fresh()
      if(v.high){
        // On a phone held upright the picture is narrow: a little farther away.
        const {target,eye}=highPose({x:p.x,y:level,z:p.z},v.yaw,v.steep,v.range*(camera.aspect<1?1.2:1),v.tall?.95:.5,above)
        eye.y=Math.max(eye.y,ground(eye.x,eye.z)+.6)
        return {target,eye}
      }
      const {target,desired}=wanted()
      desired.y+=lift
      return {target,eye:desired.sub(target).multiplyScalar(arm.part).add(target)}
    },
    // The next picture.
    look(dt){
      settle(dt)
      const {target,eye}=move.apply(v.pose(),dt)
      aim.copy(target);camera.position.copy(eye);camera.lookAt(target)
    },
    // Whatever `how` changes, the picture gets there without a cut.
    change(how){move.start(camera,aim);how()},
    cut(){move.stop();level=null},
    // The spot of the hero that has to be seen.
    get focus(){const p=self.position;return chest.set(p.x,p.y+(v.tall?.95:.35),p.z)},
    // For light.open: how far away the hero is. Things in between give way.
    get open(){const far=camera.position.distanceTo(aim);return v.high||move.busy?far:behind(far,slope)}
  }
  return v
}

// The spot on the ground under a finger or the mouse, or null. `floor(x,z,y)` is the floor below a height.
const RAY=new T.Vector3(),AT=new T.Vector3()
export function pick(camera,u,v,y,floor){
  RAY.set(u,v,.5).unproject(camera).sub(camera.position).normalize()
  if(RAY.y>-.05)return null
  let h=y
  for(let i=0;i<5;i++){
    AT.copy(camera.position).addScaledVector(RAY,(h-camera.position.y)/RAY.y)
    const f=floor(AT.x,AT.z,y+1.6)
    if(!f)return null
    if(Math.abs(f.y-h)<.03)break
    h=f.y
  }
  return AT.clone().setY(h)
}

// Where a walk to a spot stands: the way to push the stick, or null when there or when nothing moves any more.
export function errand(){
  let goal=null,stuck=0,best=Infinity
  return {
    get goal(){return goal},
    go(p){goal=p;stuck=0;best=Infinity},
    stop(){goal=null},
    step(p,dt){
      if(!goal)return null
      const dx=goal.x-p.x,dz=goal.z-p.z,far=Math.hypot(dx,dz)
      stuck=far<best-.02?0:stuck+dt
      best=Math.min(best,far)
      if(far<.28||stuck>.8){goal=null;return null}
      const push=clamp(far/.7,.35,1)
      return {x:dx/far*push,z:dz/far*push,run:far>4.5}
    }
  }
}

// A ring on the ground that opens and fades: where the player sends somebody, and where a call goes out from.
export function rings(scene,count=4){
  const shape=new T.RingGeometry(.86,1,48).rotateX(-Math.PI/2),list=[]
  for(let i=0;i<count;i++){
    const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}))
    mesh.visible=false;mesh.renderOrder=3;scene.add(mesh)
    list.push({mesh,age:9,seconds:1,from:0,to:1})
  }
  return {
    add(p,{color='#ffc56a',from=.2,to=1,seconds=.6,delay=0}={}){
      const r=list.reduce((a,b)=>a.age/a.seconds>b.age/b.seconds?a:b)
      r.mesh.position.copy(p);r.mesh.position.y+=.06
      r.mesh.material.color.set(color).multiplyScalar(1.7)
      Object.assign(r,{age:-delay,seconds,from,to})
    },
    update(dt){
      for(const r of list){
        r.age+=dt
        const k=r.age/r.seconds
        if(!(r.mesh.visible=k>=0&&k<1))continue
        r.mesh.scale.setScalar(r.from+(r.to-r.from)*(1-(1-k)**2))
        r.mesh.material.opacity=(1-k)**1.4
      }
    }
  }
}
