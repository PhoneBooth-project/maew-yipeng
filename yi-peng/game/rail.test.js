import {describe,expect,test} from 'bun:test'
import {buildWorld} from '../city/src/world.js'
import {bareCity} from './bare-city.js'
import {circlePolygonPenetration,pointInPolygon} from './collision.js'
import {DIMENSIONS} from './drivers.js'
import {rail} from './rail.js'
import {laneOf,trace,wheels} from './route.js'
import streets from './shut-streets.json'

const bare=bareCity({models:false}),graph=buildWorld(bare.city,()=>.5,streets),net=wheels(graph),{collision,geo}=bare
let seed=111
const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
const floor=(x,z)=>geo.groundAt(x,z)
const top=(x,z)=>{
  let y=floor(x,z)
  for(const item of collision.nearbyPolygons(x,z,.05))if(pointInPolygon(x,z,item.polygon))y=Math.max(y,floor(x,z)+item.height)
  return y
}
const room={floor,top,aside:(p,r)=>collision.pushOut(p,r)}
// Kept local so this stress test does not inspect rail internals.
function awaitAlong(path,d){
  d=Math.max(0,Math.min(path.length,d));let i=1
  while(i<path.s.length-1&&path.s[i]<d)i++
  const a=path.s[i-1],t=(d-a)/((path.s[i]-a)||1),dx=path.x[i]-path.x[i-1],dz=path.z[i]-path.z[i-1],l=Math.hypot(dx,dz)||1
  return {x:path.x[i-1]+dx*t,z:path.z[i-1]+dz*t,hx:dx/l,hz:dz/l}
}
function overlap(a,b){
  const ahx=Math.sin(a.yaw),ahz=Math.cos(a.yaw),bhx=b.hx,bhz=b.hz,dx=b.x-a.x,dz=b.z-a.z
  const [al,aw]=DIMENSIONS[a.kind],bl=b.length,bw=b.width
  const apart=(x,z)=>Math.abs(dx*x+dz*z)>Math.abs(ahx*x+ahz*z)*al/2+Math.abs(ahz*x-ahx*z)*aw/2+Math.abs(bhx*x+bhz*z)*bl/2+Math.abs(bhz*x-bhx*z)*bw/2
  return !(apart(ahx,ahz)||apart(-ahz,ahx)||apart(bhx,bhz)||apart(-bhz,bhx))
}
function inWall(car){
  const [long,wide]=DIMENSIONS[car.kind],a=Math.sin(car.yaw),b=Math.cos(car.yaw)
  for(let f=-1;f<=1;f+=.2)for(const r of [-1,-.5,0,.5,1]){
    const x=car.x+a*f*long/2-b*r*wide/2,z=car.z+b*f*long/2+a*r*wide/2
    for(const item of collision.nearbyPolygons(x,z,.12))if(floor(x,z)+item.height>car.y+.12&&circlePolygonPenetration(x,z,.1,item.polygon))return true
  }
  return false
}

describe('the forward thread',()=>{
  test('carries at least sixty real-street rides through queues and crossings',()=>{
    const edges=[]
    for(let e=0;e<net.n;e++)if(net.len[e]>35&&Math.abs(net.X[net.A[e]])<2400&&Math.abs(net.Z[net.A[e]])<1600)edges.push(e)
    const routes=[]
    for(let tries=0;routes.length<64&&tries<5000;tries++){
      const a=edges[Math.floor(rnd()*edges.length)],b=edges[Math.floor(rnd()*edges.length)],route=net.find([{edge:a,at:rnd()*net.len[a]*.7}],[{edge:b,at:net.len[b]*(.3+rnd()*.7)}])
      if(route&&route.metres>150&&route.metres<720)routes.push(route)
    }
    expect(routes.length).toBeGreaterThanOrEqual(60)
    let rides=0,metres=0,seconds=0,highest=0,slowest=Infinity,physical=Infinity,walls=0,crashes=0,back=0,reverse=0,jump=0,turnRate=0
    for(const route of routes.slice(0,60)){
      const path=trace(net,route,e=>laneOf(net.way(e)),{step:1.2,radius:7}),at=awaitAlong(path,0),yaw=Math.atan2(at.hx,at.hz)+(rnd()-.5)*Math.PI*1.8
      const car={kind:['car','songthaew','truck','bus','tuktuk'][rides%5],x:at.x,y:floor(at.x,at.z),z:at.z,yaw,vx:0,vz:0,vy:0,lamps:0,way:0}
      const thread=rail(path,car,room),laid=thread.path
      expect(Math.abs(Math.atan2(Math.sin(car.yaw-yaw),Math.cos(car.yaw-yaw)))).toBeLessThan(.22)
      // A stopped queue, an oncoming body and a car which repeatedly crosses
      // the route. Their oriented boxes, not just their centres, are checked.
      const queue=[.28,.36,.44,.52].map((k,i)=>({kind:i===2?'bus':'car',d:laid.length*k,speed:0}))
      const oncoming={kind:'truck',d:laid.length*.76,speed:7}
      const crossing={kind:'bus',d:laid.length*.63,side:-15,speed:6}
      let time=0,old={x:car.x,z:car.z,yaw:car.yaw,d:thread.d}
      while(!thread.done&&time<laid.length/2.4+15){
        time+=1/60
        oncoming.d-=oncoming.speed/60;if(oncoming.d<5)oncoming.d=laid.length-5
        crossing.side+=crossing.speed/60;if(crossing.side>15)crossing.side=-15
        const vehicles=queue.map(o=>poseOn(laid,o.d,o)).concat(poseOn(laid,oncoming.d,oncoming,true),crossPose(laid,crossing))
        const sway=Math.sin(time*.73+rides)*.8,hop=Math.floor(time*2)%37===0
        thread.step(1/60,{sway,hop,gas:Math.sin(time*.21)<-.75?-1:0},vehicles)
        const moved=Math.hypot(car.x-old.x,car.z-old.z),forward=(car.x-old.x)*Math.sin(old.yaw)+(car.z-old.z)*Math.cos(old.yaw)
        back=Math.min(back,forward)
        const left=thread.length-thread.d,rate=(thread.d-old.d)*60
        if(left>5){slowest=Math.min(slowest,rate);physical=Math.min(physical,moved*60)}
        if(inWall(car))walls++
        for(const o of vehicles)if(overlap(car,o)&&car.y<o.y+o.high+.05)crashes++
        if(thread.d<old.d)reverse++
        jump=Math.max(jump,moved);turnRate=Math.max(turnRate,Math.abs(Math.atan2(Math.sin(car.yaw-old.yaw),Math.cos(car.yaw-old.yaw)))*60)
        highest=Math.max(highest,car.height);old={x:car.x,z:car.z,yaw:car.yaw,d:thread.d}
      }
      expect(thread.done).toBe(true)
      expect(Math.hypot(car.x-laid.x.at(-1),car.z-laid.z.at(-1))).toBeLessThan(.08)
      rides++;metres+=laid.length;seconds+=time
    }
    console.log(`${rides} rail rides, ${(metres/1000).toFixed(1)} km, ${(metres/seconds*3.6).toFixed(1)} km/h, slowest actual ${physical.toFixed(3)} m/s (thread ${slowest.toFixed(2)}), highest ${highest.toFixed(1)} m, walls ${walls}, overlaps ${crashes}, backwards ${reverse}`)
    expect(back).toBeGreaterThan(-1e-6)
    expect(reverse).toBe(0);expect(slowest).toBeGreaterThanOrEqual(2.399);expect(physical).toBeGreaterThanOrEqual(2.38);expect(jump).toBeLessThan(.7);expect(turnRate).toBeLessThan(5.4)
    expect(walls).toBe(0)
    expect(crashes).toBe(0)
  },120000)

  test('hangs collectible stars in side rows and hop arcs',()=>{
    const path={x:[0,0],z:[0,120],s:[0,120],length:120,leg:[0,0]},car={kind:'tuktuk',x:0,y:0,z:0,yaw:0,lamps:0},thread=rail(path,car,{floor:()=>0,top:()=>0,aside:p=>p})
    expect(thread.stars.length).toBeGreaterThan(15)
    expect(thread.stars.some(s=>s.left<0)).toBe(true);expect(thread.stars.some(s=>s.left>0)).toBe(true);expect(Math.max(...thread.stars.map(s=>s.high))).toBeGreaterThan(2.5)
    for(let i=0;i<1000&&!thread.done;i++)thread.step(1/60,{sway:Math.sin(i/30),hop:i%180===0},[])
    expect(thread.collected).toBeGreaterThan(0);expect(thread.takeCollected().length).toBe(thread.collected);expect(thread.takeCollected()).toEqual([])
  })

  test('starts an exact about-turn forwards, and keeps the controls familiar',()=>{
    const open={floor:()=>0,top:()=>0,aside:p=>p}
    for(const far of [5,10,20]){
      const path={x:[0,0],z:[0,far],s:[0,far],length:far,leg:[0,0]},car={kind:'scooter',x:0,y:0,z:0,yaw:Math.PI},thread=rail(path,car,open,{speed:6})
      let old={x:car.x,z:car.z,yaw:car.yaw},rate=0,back=0
      for(let i=0;i<1200&&!thread.done;i++){
        thread.step(1/60,{},[]);const dx=car.x-old.x,dz=car.z-old.z
        back=Math.min(back,dx*Math.sin(old.yaw)+dz*Math.cos(old.yaw));rate=Math.max(rate,Math.abs(Math.atan2(Math.sin(car.yaw-old.yaw),Math.cos(car.yaw-old.yaw)))*60);old={x:car.x,z:car.z,yaw:car.yaw}
      }
      expect(thread.done,far).toBe(true);expect(back,far).toBeGreaterThan(-1e-6);expect(rate,far).toBeLessThan(5.4)
    }
    const path={x:[0,0],z:[0,100],s:[0,100],length:100,leg:[0,0]},right={kind:'car',x:0,y:0,z:0,yaw:0},left={kind:'car',x:0,y:0,z:0,yaw:0},a=rail(path,right,open),b=rail(path,left,open)
    for(let i=0;i<90;i++){a.step(1/60,{turn:1},[]);b.step(1/60,{turn:-1},[])}
    expect(right.x).toBeLessThan(0);expect(left.x).toBeGreaterThan(0);expect(right.height).toBe(0);expect(left.height).toBe(0)
    const one={kind:'plane',x:0,y:0,z:0,yaw:0},large=rail(path,one,open),before=large.d;large.step(.5,{},[]);expect(large.d-before).toBeGreaterThan(3)
  })
})

function poseOn(path,d,o,reverse=false){
  const p=awaitAlong(path,d),[length,width]=DIMENSIONS[o.kind],high=o.kind==='bus'?3.1:o.kind==='truck'?2.4:1.9,k=reverse?-1:1
  return {x:p.x,z:p.z,y:floor(p.x,p.z),hx:p.hx*k,hz:p.hz*k,speed:o.speed,length,width,high}
}
function crossPose(path,o){
  const p=awaitAlong(path,o.d),x=p.x+p.hz*o.side,z=p.z-p.hx*o.side,[length,width]=DIMENSIONS[o.kind]
  return {x,z,y:floor(x,z),hx:p.hz,hz:-p.hx,speed:o.speed,length,width,high:3.1}
}
