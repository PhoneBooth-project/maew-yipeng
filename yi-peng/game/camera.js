import * as T from 'three'
import {smooth,clamp} from './geography.js'

const vector=(x,y,z)=>new T.Vector3(x,y,z)
// A phone held upright sees a narrow strip of the world. Open the lens a little, so that company at the kitten's side fits in.
export const viewAngle=aspect=>54+17*clamp((1.2-aspect)/.74,0,1)

export function finale(camera,origin,sky,words,say,seat){
  let time=0,cue=-1
  const center=vector(230,94,140)
  const aim=vector(0,0,0)
  const terrace=(t,opening=0)=>{
    camera.position.lerpVectors(seat.first.position,seat.last.position,t)
    aim.lerpVectors(seat.first.target,seat.last.target,t)
    aim.x+=3.2+t*3
    if(opening){
      camera.position.lerp(seat.quarter.position,opening)
      // Interpolate equal length sight lines. A far target would otherwise
      // pull the view past the phone in the opening second.
      aim.sub(camera.position).setLength(2.65).add(camera.position)
      aim.lerp(seat.quarter.target,opening)
    }
    camera.lookAt(aim)
  }
  return dt=>{
    time+=dt
    const stage=Math.min(2,Math.floor(time/3))
    if(stage!==cue){
      cue=stage;say(words.finale[cue],2.85)
      if(cue===2) sky.release(origin,true)
    }
    // Begin behind the pair, fly through the release and come home to them.
    if(time<10){
      const t=smooth(time/10)
      terrace(.4*t,1-smooth((time-1.55)/4.45))
    } else if(time<21){
      const t=smooth((time-10)/11)
      camera.position.copy(origin).add(vector(40+t*360,35+140*t,-145+t*310))
      camera.lookAt(center)
    } else {
      const t=smooth((time-21)/12)
      terrace(1-.91*t)
    }
    return time>=33
  }
}

export function photoCamera(camera){
  let rotation=0,pan=0,tilt=0
  const forward=vector(0,0,0),right=vector(0,0,0)
  function fov(deg){camera.fov=clamp(deg,15,90);camera.updateProjectionMatrix()}
  return {
    fov,
    roll(r){rotation=r},
    enter(){
      camera.getWorldDirection(forward)
      tilt=Math.asin(forward.y)
      pan=Math.atan2(forward.x,forward.z)
      rotation=0
    },
    move(dx,dy){pan-=dx*.004;tilt=clamp(tilt-dy*.004,-1.55,1.55)},
    update(dt,input,up){
      forward.set(Math.sin(pan)*Math.cos(tilt),Math.sin(tilt),Math.cos(pan)*Math.cos(tilt))
      right.crossVectors(forward,camera.up).normalize()
      const speed=dt*(input.run?32:4)
      camera.position.addScaledVector(forward,input.z*speed).addScaledVector(right,input.x*speed)
      camera.position.y+=up*speed
      camera.lookAt(forward.add(camera.position))
      camera.rotateZ(rotation)
    }
  }
}

// How much of its way to its place a camera goes. In front of a wall it comes nearer, but not with a leap, and it takes its
// time to go back: a picture that jumps to and fro makes people dizzy. `least`: it never comes nearer than that.
export function boom(){
  let part=null,rest=0
  return {
    get part(){return part??1},
    reset(){part=null},
    step(dt,free,least=0){
      const goal=clamp(Math.max(free,least),0,1)
      if(part===null)part=goal
      else if(goal<1&&goal<part+.002){part+=(goal-part)*(1-Math.exp(-dt/.08));rest=.35}
      else if((rest-=dt)<=0)part+=(goal-part)*(1-Math.exp(-dt/.4))
      return part
    }
  }
}

// Behind the car. A finger or the mouse may look around it; after a while the camera comes back by itself.
export function chase(camera,collision){
  const back=vector(0,0,0),look=vector(0,0,0),eye=vector(0,0,0),arm=boom()
  let duration=0,round=0,over=0,turned=9,far=4.7
  // wheel: the car of wheel.js when the player drives it. Then the view is in the middle, farther back the longer and faster it
  // is, and it looks at the road ahead.
  function follow(dt,pose,truck,wheel=null,riding=false){
    const {hx,hz,x,y,z}=pose
    const damp=duration===0?1:1-Math.exp(-dt*(wheel?wheel.air?1.9:3.4:4))
    duration+=dt;turned+=dt
    if(turned>2.4&&!follow.steady){const k=1-Math.exp(-dt*1.6);round-=round*k;over-=over*k}
    back.lerp(eye.set(-hx,0,-hz),damp).normalize()
    if(wheel){
      const pace=Math.abs(wheel.speed)
      far+=(3.1+pose.long*.62+Math.min(3.4,pace*.13)+(wheel.air?2.2:0)+(riding?2.8:0)-far)*(1-Math.exp(-dt*2.2))
    }else far=truck?6.1:4.7
    const side=truck?Math.sin(duration*.29+.55)*2.7:wheel?0:1.2
    const dist=far*Math.cos(over),sin=Math.sin(round),cos=Math.cos(round)
    const bx=back.x*cos+back.z*sin,bz=back.z*cos-back.x*sin
    look.set(x,y+(wheel?.72:.55)+(riding?.5:0),z)
    if(wheel)look.add(eye.set(hx,0,hz).multiplyScalar((riding?4.2:1.4)*cos))
    // Seeing the next umbrella matters more than filling the view with the roof.
    eye.set(x+bx*dist+bz*side,y+(truck?1.95+.77*Math.sin(duration*.45):wheel?1.35+far*.13+(wheel.air?.9:0):1.6)+(riding?1.8:0)+Math.sin(over)*5.5,z+bz*dist-bx*side)
    const full=look.distanceTo(eye)
    camera.position.lerpVectors(look,eye,arm.step(dt,collision.clipCamera(look,eye,.22,true).distanceTo(look)/full,.5))
    camera.lookAt(look)
  }
  // steady: the view stays where the player has turned it.
  follow.steady=false
  // How far the one who is followed is from the lens.
  Object.defineProperty(follow,'far',{get:()=>camera.position.distanceTo(look)})
  follow.turn=(dx,dy)=>{
    round=Math.atan2(Math.sin(round-dx*.005),Math.cos(round-dx*.005))
    over=clamp(over+dy*.004,-.16,1.2);turned=0
  }
  return follow
}
