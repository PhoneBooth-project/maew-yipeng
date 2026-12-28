import {expect,test} from 'bun:test'
import {guide} from './guide.js'
import {network} from './route.js'
import {DIMENSIONS} from './drivers.js'

test('getting out over a parked bus chooses dry, unoccupied ground',()=>{
  const occupied=(p,r)=>Math.abs(p.x)<1.4+r&&Math.abs(p.z)<4.6+r
  const world={floorHeight:()=>({y:0}),pushOut:(p,r)=>occupied(p,r)?{...p,x:p.x+10}:p}
  const traffic={mine:{x:0,y:5,z:0,air:true},doorsteps:()=>[{x:1,z:0},{x:-1,z:0}]}
  let water=false
  const g=guide({world,traffic,room:{},nets:{},wet:()=>water,act:{body:()=>({radius:.4})}})
  const p=g.landing();expect(p.y).toBe(0);expect(occupied(p,.4)).toBe(false)
  water=true;expect(g.landing()).toBeNull()
})

// This exercises the guide adapter, independently of wheel physics and the UI.
// A rail result means the browser must not advance wheel physics a second time.
test('every vehicle can be taken, paused and resumed without losing its goal',()=>{
  const net=network([{p:[[0,0],[0,220]],k:'residential',half:4,lanes:1,one:false,price:1}])
  const room={floor:()=>0,top:()=>0,aside:p=>p},world={movers:null,nearbyPolygons:()=>[],floorHeight:()=>({y:0})}
  for(const kind of Object.keys(DIMENSIONS)){
    const car={kind,x:2.4,y:0,z:10,yaw:0,lamps:0,vx:0,vz:0,vy:0,get speed(){return this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw)}}
    const traffic={mine:car,count:0,own:[],nearestVehicle:()=>null},said=[]
    const g=guide({world,room,traffic,nets:{feet:()=>net,wheels:()=>net},act:{at:()=>car,seated:()=>true,said:word=>said.push(word)}})
    const goal={id:'garden',door:[2.4,190],kerb:[2.4,190,0]}
    expect(g.go(goal,'car',{until:'kerb'}),kind).toBe(true)
    for(let i=0;i<60;i++)expect(g.drive(1/60,car,{turn:.4,gas:-1,hop:i===20}),kind).toEqual({rail:true})
    expect(g.leads,kind).toBe(true);expect(car.speed,kind).toBeGreaterThanOrEqual(2.4)
    g.pause();const at={x:car.x,z:car.z}
    expect(g.drive(1/60,car),kind).toBeNull();expect({x:car.x,z:car.z}).toEqual(at)
    // Navigation may redraw while the player drives away from the old line.
    // Planning that preview must not take the wheel or move the manual car.
    Object.assign(car,{x:35,y:7,yaw:1,vx:1,vz:2})
    const manual={x:car.x,y:car.y,z:car.z,yaw:car.yaw,vx:car.vx,vz:car.vz}
    for(let i=0;i<240;i++)g.update(1/60,'roof')
    expect({x:car.x,y:car.y,z:car.z,yaw:car.yaw,vx:car.vx,vz:car.vz},kind).toEqual(manual)
    expect(g.resume(),kind).toBe(true);expect(g.goal).toBe(goal)
    for(let i=0;i<2400&&g.on;i++)g.drive(1/60,car)
    expect(g.on,kind).toBe(false);expect(said.at(-1),kind).toBe('there')
    expect(Math.hypot(car.x-2.4,car.z-190),kind).toBeLessThan(.1)
  }
})
