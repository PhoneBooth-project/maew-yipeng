import {describe,expect,test} from 'bun:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {CEILING,createDrone,EDGE,FAST} from './drone.js'

// A plain with one row of towers, and in the west a mountain as steep as the real one: 1,390 m high, its ridge behind the old end of the flight.
const hill=x=>x<-4000?Math.min(1390,(-4000-x)*.30):0
const towers=[[300,60],[420,95],[1500,140]].map(([x,h])=>({height:h,box:{minX:x-15,maxX:x+15,minZ:-15,maxZ:15},polygon:[[x-15,-15],[x+15,-15],[x+15,15],[x-15,15]].map(([x,z])=>({x,z}))}))
function world(){
  const cells=new Map(),size=64;for(const t of towers)for(let i=Math.floor(t.box.minX/size);i<=Math.floor(t.box.maxX/size);i++)for(let j=-1;j<=0;j++){const k=i+','+j;cells.set(k,[...cells.get(k)??[],t])}
  const geo={groundAt:x=>hill(x),isWater:()=>false,insideCut:()=>false},collision={cells,cellSize:size,nearbyPolygons:()=>[],nearbyColliders:()=>[],_raycast:()=>null}
  const drone=createDrone(new Scene(),new PerspectiveCamera(54,1.6,.05,30000),collision,geo,{nearestVehicle:()=>null,pose:()=>null})
  return drone
}
const over=(x,z,y)=>towers.reduce((h,t)=>x>t.box.minX&&x<t.box.maxX&&z>t.box.minZ&&z<t.box.maxZ?Math.max(h,t.height):h,hill(x))
function fly(drone,seconds,input,up=0,dt=1/60){
  let least=Infinity,most=0
  for(let t=0;t<seconds;t+=dt){drone.update(dt,{x:0,z:0,run:false,...input},up);least=Math.min(least,drone.at.y-over(drone.at.x,drone.at.z));most=Math.max(most,drone.speed*3.6)}
  return {least,most}
}
describe('the drone',()=>{
  test('five hundred kilometres an hour with Shift, a few seconds after the start and low over the ground',()=>{
    const drone=world();drone.launch(new Vector3(2000,0,200),Math.PI/2);fly(drone,1,{});const {most}=fly(drone,3.5,{z:1,run:true})
    expect(FAST*3.6).toBeCloseTo(500);expect(most).toBeGreaterThan(494);expect(drone.at.x).toBeLessThan(EDGE[2])
  })
  test('without Shift it gets as fast by itself over the roofs, and stays slow down in the street',()=>{
    const drone=world();drone.launch(new Vector3(-3000,0,400),Math.PI/2);fly(drone,1,{});expect(fly(drone,4,{z:1}).most).toBeLessThan(90)
    fly(drone,2.2,{},1);expect(drone.height).toBeGreaterThan(16);expect(fly(drone,9,{z:1}).most).toBeGreaterThan(480)
    fly(drone,2.4,{});expect(drone.speed).toBeLessThan(2)
  })
  test('over towers at full speed, never through one, at sixty and at fifteen pictures a second',()=>{
    for(const dt of [1/60,1/15]){
      const drone=world();drone.launch(new Vector3(-300,0,0),Math.PI/2);fly(drone,1,{},0,dt)
      const {least,most}=fly(drone,18,{z:1,run:true},0,dt);expect(least).toBeGreaterThan(0);expect(most).toBeGreaterThan(480);expect(drone.at.x).toBeGreaterThan(1700)
    }
  })
  test('up the mountain without a stop, over the ridge, and on to the shore behind it',()=>{
    const drone=world();drone.launch(new Vector3(-3000,0,300),-Math.PI/2);fly(drone,1,{})
    const {least}=fly(drone,30,{z:1,run:true});expect(least).toBeGreaterThan(.5);expect(drone.at.x).toBeLessThan(-6500);const x=drone.at.x
    fly(drone,45,{z:1,run:true});expect(drone.at.x).toBeLessThan(x-3000);expect(drone.at.x).toBeLessThan(-12000)
    fly(drone,60,{z:1,run:true});expect(drone.at.x).toBeCloseTo(EDGE[0],0)
  })
  test('higher than twice the mountain, in half a minute, and no higher',()=>{
    const drone=world();drone.launch(new Vector3(-2000,0,300),0);fly(drone,1,{});fly(drone,40,{},1);expect(drone.at.y).toBeGreaterThan(2800);fly(drone,20,{},1);expect(drone.at.y).toBeLessThanOrEqual(CEILING);expect(CEILING).toBeGreaterThan(2*1390)
  })
  test('home again from behind the ridge without going through it',()=>{
    const drone=world();drone.launch(new Vector3(-9500,1390,300),0);drone.at.set(-11000,1420,300);const pose=()=>({eye:new Vector3(0,2,4),target:new Vector3()});drone.land(new Vector3(0,0,300),0,pose)
    let least=Infinity,n=0;while(drone.on&&n++<900){drone.update(1/60,{x:0,z:0},0);if(drone.on)least=Math.min(least,drone.at.y-hill(drone.at.x))}
    expect(drone.on).toBeFalse();expect(least).toBeGreaterThan(.5)
  })
})
