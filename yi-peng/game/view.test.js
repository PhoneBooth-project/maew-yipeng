import {expect,test} from 'bun:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {HIGH,errand,glide,highPose,pick,rings,walkView} from './view.js'
import {behind} from './light.js'

const near=(a,b,d=6)=>['x','y','z'].forEach(k=>expect(a[k]).toBeCloseTo(b[k],d))
test('from above the hero is in the middle, at the asked distance, and the stick means what the screen shows',()=>{
  const p=new Vector3(10,2,-4),camera=new PerspectiveCamera(54,1.6,.1,100)
  for(const yaw of [0,1.1,-2.4]){
    const {eye,target}=highPose(p,yaw,HIGH.pitch,9,.6)
    expect(eye.distanceTo(target)).toBeCloseTo(9)
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld()
    near(target.clone().project(camera).setZ(0),{x:0,y:0,z:0})
    // One metre along the heading is up on the screen, one metre to the right of it is right.
    const ahead=new Vector3(p.x+Math.sin(yaw),p.y+.6,p.z+Math.cos(yaw)).project(camera)
    expect(ahead.y).toBeGreaterThan(.05);expect(ahead.x).toBeCloseTo(0)
    const right=new Vector3(p.x-Math.cos(yaw),p.y+.6,p.z+Math.sin(yaw)).project(camera)
    expect(right.x).toBeGreaterThan(.05);expect(right.y).toBeCloseTo(0)
  }
})
test('a finger finds the ground, also on a step, and nothing in the sky',()=>{
  const camera=new PerspectiveCamera(54,1.6,.1,100),{eye,target}=highPose(new Vector3(),0,HIGH.pitch,9,.6)
  camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld()
  const step=(x,z)=>({y:z>1?.4:0})
  for(const p of [new Vector3(1.4,0,-.9),new Vector3(-2,.4,2.2)]){
    const at=p.clone().project(camera)
    near(pick(camera,at.x,at.y,0,step),p,1)
  }
  expect(pick(camera,0,.2,0,()=>null)).toBeNull()
  camera.lookAt(0,eye.y+1,30);camera.updateMatrixWorld()
  expect(pick(camera,0,.6,0,step)).toBeNull()
})
test('a walk to a spot arrives, and ends at a wall',()=>{
  const walk=errand(),p={x:0,z:0}
  walk.go({x:6,z:0})
  expect(walk.step(p,.016).run).toBeTrue()
  let n=0
  while(walk.goal&&n++<2000){const s=walk.step(p,1/60);if(s){p.x+=s.x*(s.run?5:1.6)/60;p.z+=s.z/60}}
  expect(Math.abs(p.x-6)).toBeLessThan(.3)
  walk.go({x:20,z:0})
  for(let i=0;i<70;i++)walk.step(p,1/60)
  expect(walk.goal).toBeNull()
})
test('a change of view starts from the picture on the screen and ends in the new one',()=>{
  const g=glide(1),camera={position:new Vector3(0,10,0)}
  g.start(camera,new Vector3(0,0,5))
  const pose=()=>({eye:new Vector3(8,2,0),target:new Vector3(0,1,0)})
  const first=g.apply(pose(),1e-6)
  near(first.eye,{x:0,y:10,z:0},3);near(first.target,{x:0,y:0,z:5},3)
  near(g.apply(pose(),1).eye,{x:8,y:2,z:0});expect(g.busy).toBeFalse()
})

// clear(target,desired): how much of the way from the hero to the camera is free, 0 to 1.
function walker({clear=()=>1,floor=()=>({y:1})}={}){
  const camera=new PerspectiveCamera(54,1.6,.1,100),self={position:new Vector3(4,1,-3),yaw:.7,burst:0,grounded:true}
  const v=walkView(camera,self,(target,desired)=>target.clone().lerp(desired,clear(target,desired)),()=>0,floor)
  return {camera,self,v,see(seconds){for(let i=0;i<seconds*60;i++)v.look(1/60);camera.updateMatrixWorld()}}
}
test('behind and above keep their own distance and tilt, each within its limits',()=>{
  const {v,see,camera,self}=walker()
  see(.1)
  // Behind: over the shoulder, on the side away from the heading.
  expect(camera.position.x).toBeLessThan(self.position.x);expect(camera.position.z).toBeLessThan(self.position.z)
  const behind=camera.position.distanceTo(self.position)
  v.nearer(9999);v.turn(0,9999);expect(v.zoom).toBe(4);expect(v.pitch).toBe(1.1)
  v.high=true
  expect(v.steep).toBe(HIGH.pitch);expect(v.range).toBe(HIGH.range)
  v.nearer(9999);v.turn(0,9999);expect(v.range).toBe(HIGH.far);expect(v.steep).toBe(HIGH.top)
  v.nearer(-9999);v.turn(0,-9999);expect(v.range).toBe(HIGH.near);expect(v.steep).toBe(HIGH.low)
  expect(v.zoom).toBe(4)
  see(.1)
  expect(camera.position.distanceTo(self.position)).toBeGreaterThan(behind)
})
test('a hop leaves both views where they are, a stair and a ride to another place do not',()=>{
  for(const high of [false,true]){
    const {v,see,camera,self}=walker()
    v.high=high;see(1)
    const eye=camera.position.y
    self.grounded=false
    for(let t=0;t<.95;t+=1/60){self.position.y=1+4.64*t-4.905*t*t;see(1/60);expect(camera.position.y).toBeCloseTo(eye,3)}
    self.position.y=1;self.grounded=true;see(.1);expect(camera.position.y).toBeCloseTo(eye,3)
    // Seven steps of 16 cm: up it goes, but never with a jerk.
    let last=camera.position.y,speed=0,jerk=0
    for(let i=0;i<150;i++){
      if(i%20===0&&i<140)self.position.y+=.16
      see(1/60);const now=camera.position.y-last;jerk=Math.max(jerk,Math.abs(now-speed));speed=now;last=camera.position.y
    }
    see(1);expect(camera.position.y-eye).toBeCloseTo(1.12,2);expect(jerk).toBeLessThan(.025)
    self.position.set(-6000,750,-1800);see(1/60)
    expect(camera.position.y-self.position.y).toBeCloseTo(eye-1,1)
  }
})
test('the camera comes a moment after the body, the same moment however long a picture takes',()=>{
  const {v,camera,self}=walker(),gap=[]
  for(let i=0,t=0;i<240;i++){
    const dt=[.0083,.0167,.0333,.0167,.05][i%5];t+=dt
    self.position.set(4+5*t*Math.sin(.7),1,-3+5*t*Math.cos(.7));v.look(dt)
    if(i>80)gap.push(camera.position.distanceTo(self.position))
  }
  expect(Math.max(...gap)-Math.min(...gap)).toBeLessThan(.002)
  // A dash does not leave it behind.
  for(let i=0;i<20;i++){self.position.x+=11/60*Math.sin(.7);self.position.z+=11/60*Math.cos(.7);v.look(1/60)}
  expect(camera.position.distanceTo(self.position)).toBeLessThan(gap[0]+.2)
})
test('in front of a house the camera comes nearer without a leap, never too near, and takes its time to go back',()=>{
  let free=1
  const {v,camera,self,see}=walker({clear:()=>free}),far=()=>camera.position.distanceTo(new Vector3(self.position.x,self.position.y+.91,self.position.z))
  see(1);const full=far()
  expect(full).toBeCloseTo(3.35,1)
  free=.1
  let last=full,leap=0
  for(let i=0;i<60;i++){see(1/60);leap=Math.max(leap,last-far());last=far()}
  expect(far()).toBeCloseTo(1.3,1);expect(leap).toBeLessThan(.45)
  free=1;see(.3);expect(far()).toBeCloseTo(1.3,1)
  leap=0;last=far();for(let i=0;i<180;i++){see(1/60);leap=Math.max(leap,far()-last);last=far()}
  expect(far()).toBeCloseTo(full,1);expect(leap).toBeLessThan(.1)
  // The wheel acts at once.
  v.nearer(100);see(1/60);expect(full-far()).toBeLessThan(0);expect(far()).toBeCloseTo(3.65,1)
})
test('nothing but the hand turns the camera, and a dash does not touch the lens',()=>{
  const {v,see,camera,self}=walker(),yaw=v.yaw,pitch=v.pitch,lens=camera.fov
  self.burst=.3
  for(let i=0;i<120;i++){self.position.x+=.08;self.yaw+=.05;self.position.y+=i%30?0:.1;see(1/60);expect(camera.fov).toBe(lens)}
  expect(v.yaw).toBe(yaw);expect(v.pitch).toBe(pitch)
})
test('things in between open in both views, and stairs behind the hero stay',()=>{
  const {v,see,camera}=walker()
  see(1);expect(v.open).toBeCloseTo(behind(3.35),1)
  const before=camera.position.clone()
  v.change(()=>{v.high=true});see(1/60)
  expect(camera.position.distanceTo(before)).toBeLessThan(.2)
  see(1);expect(v.open).toBeCloseTo(HIGH.range,1)
  v.change(()=>{v.high=false});see(.2);expect(v.open).toBeGreaterThan(0);expect(v.open).toBeLessThan(64)
  see(1);expect(Math.floor(v.open/64)).toBe(1)
  // Half a metre up for every metre towards the camera, and a table that stands there alone.
  const stair=(x,z)=>({y:1+.5*Math.max(0,(4-x)*Math.sin(.7)+(-3-z)*Math.cos(.7))}),table=(x,z)=>({y:Math.hypot(x-4,z+3)>1.6&&Math.hypot(x-4,z+3)<2.6?1.8:1})
  const up=walker({floor:stair});up.see(2);expect(Math.floor(up.v.open/64)).toBe(6)
  const flat=walker({floor:table});flat.see(2);expect(Math.floor(flat.v.open/64)).toBe(1)
})
test('rings on the ground open, fade and are used again',()=>{
  const scene=new Scene(),r=rings(scene,2)
  expect(scene.children.filter(m=>m.visible)).toHaveLength(0)
  r.add(new Vector3(1,0,2),{seconds:1,to:3});r.add(new Vector3(5,0,2),{seconds:1,delay:.5})
  r.update(.2);expect(scene.children.filter(m=>m.visible)).toHaveLength(1)
  const [ring]=scene.children.filter(m=>m.visible),size=ring.scale.x,light=ring.material.opacity
  r.update(.4);expect(ring.scale.x).toBeGreaterThan(size);expect(ring.material.opacity).toBeLessThan(light)
  expect(scene.children.filter(m=>m.visible)).toHaveLength(2)
  r.update(1);expect(scene.children.filter(m=>m.visible)).toHaveLength(0)
})
