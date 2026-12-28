import {describe,expect,test} from 'bun:test'
import {AIR,HANDLING,LANTERNS,RIVER,driver,strings} from './wheel.js'
import {wake} from './wake.js'
import {DIMENSIONS} from './drivers.js'
import {CollisionWorld,circlePolygonPenetration} from './collision.js'

const open={floor:()=>0,aside:p=>p}
const drive=(car,seconds,input,fps=60)=>{for(let i=0;i<seconds*fps;i++)car.step(1/fps,typeof input==='function'?input(i/fps,car):input);return car}
// A wall along x = 6: whoever comes closer than his radius is put back.
const wall={floor:()=>0,aside:(p,r)=>({x:Math.min(p.x,6-r),z:p.z})}

describe('a car in the hands of the player',()=>{
  test('gathers speed up to its top and rolls out when the foot leaves the pedal',()=>{
    for(const kind of Object.keys(HANDLING))if(kind!=='boat'){
      const car=drive(driver(kind,{},open),14,{gas:1})
      expect(car.speed,kind).toBeGreaterThan(HANDLING[kind].top*.8);expect(car.speed,kind).toBeLessThanOrEqual(HANDLING[kind].top)
      expect(Math.abs(car.x)).toBeLessThan(1e-6)
      drive(car,16,{});expect(car.speed,kind).toBe(0)
    }
  })
  test('W and S are gas and brake first, and then the way back',()=>{
    const car=drive(driver('car',{speed:15},open),1.5,{gas:-1});expect(car.speed).toBeLessThan(.2)
    drive(car,3,{gas:-1});expect(car.speed).toBeLessThan(-3);expect(car.speed).toBeGreaterThan(-6)
    // Right about: with the same wheel it goes the other way round.
    const on=drive(driver('car',{speed:3},open),1,{gas:.2,turn:1}),back=drive(driver('car',{speed:-3},open),1,{gas:-.2,turn:1})
    expect(on.yaw).toBeLessThan(-.2);expect(back.yaw).toBeGreaterThan(.2);expect(on.x).toBeLessThan(0)
  })
  test('a bus needs more room to turn than a tuk-tuk, and nobody turns on the spot',()=>{
    const circle=kind=>{const car=driver(kind,{speed:3},open);let west=0;for(let i=0;i<60*30;i++){car.step(1/60,{gas:car.speed<3?.5:0,turn:1});west=Math.min(west,car.x)}return -west}
    expect(circle('bus')).toBeGreaterThan(circle('car')+5);expect(circle('car')).toBeGreaterThan(circle('tuktuk'));expect(circle('tuktuk')).toBeGreaterThan(3.5)
    expect(drive(driver('car',{},open),1,{turn:1}).yaw).toBeCloseTo(0)
  })
  test('the hand brake lets the tail go: it slides more, and turns further',()=>{
    const calm=drive(driver('car',{speed:16},open),.9,{gas:.4,turn:1}),wild=driver('car',{speed:16},open);let slide=0
    for(let i=0;i<54;i++){wild.step(1/60,{gas:.4,turn:1,hand:true});slide=Math.max(slide,wild.slide)}
    expect(slide).toBeGreaterThan(2.5);expect(calm.slide).toBeLessThan(2);expect(Math.abs(wild.yaw)).toBeGreaterThan(Math.abs(calm.yaw))
  })
  test('the wheel is gentler at speed, and finds the middle of a lane when the hands let go',()=>{
    const slow=driver('car',{speed:5},open),fast=driver('car',{speed:20},open)
    slow.step(.5,{gas:1,turn:1});fast.step(.5,{gas:1,turn:1})
    expect(Math.abs(fast.steer)).toBeLessThan(Math.abs(slow.steer)*.4)
    const lane={...open,lane:()=>({x:0,z:0,hx:0,hz:1})},car=driver('car',{x:1.7,speed:8},lane)
    drive(car,4,{gas:.4});expect(Math.abs(car.x)).toBeLessThan(.75);expect(Math.abs(car.yaw)).toBeLessThan(.2)
  })
  test('the same drive on a slow and on a fast machine ends at almost the same spot',()=>{
    const way=(t)=>({gas:t<4?1:-.3,turn:Math.sin(t)}),end=fps=>{const c=drive(driver('car',{},open),6,way,fps);return [c.x,c.z,c.yaw]}
    const best=end(120);for(const fps of [20,30,60])end(fps).forEach((v,i)=>expect(Math.abs(v-best[i]),fps+' '+i).toBeLessThan(i<2?1.6:.06))
  })
  test('no wall lets it through, not at full speed and not on a slow machine; it takes the speed out',()=>{
    for(const fps of [16,60])for(const kind of ['car','bus']){
      const car=driver(kind,{x:-18,yaw:Math.PI/2,speed:HANDLING[kind].top},wall);let hit=0
      for(let i=0;i<3*fps;i++){car.step(1/fps,{gas:1});hit=Math.max(hit,car.hit)}
      expect(car.x+DIMENSIONS[kind][0]/2,kind+fps).toBeLessThan(6.05);expect(hit).toBeGreaterThan(8);expect(Math.abs(car.speed)).toBeLessThan(2)
    }
  })
  test('a glancing car keeps sliding along a wall, and hops a low blockage after .6 seconds',()=>{
    const glancing=driver('car',{x:3,z:0,yaw:.55,speed:12},wall);drive(glancing,2,{gas:.5})
    const [length,width]=DIMENSIONS.car,envelope=Math.abs(Math.sin(glancing.yaw))*length/2+Math.abs(Math.cos(glancing.yaw))*width/2
    expect(glancing.x+envelope).toBeLessThan(6.16);expect(glancing.z).toBeGreaterThan(6)
    // The obstruction is low: once the body rises, it no longer pushes the car back.
    const low={floor:()=>0,aside:(p,r)=>p.y<1.2&&p.z+r>6&&p.z-r<7?{...p,z:6-r}:p}
    const car=driver('car',{},low);let first=null,stuck=null
    for(let i=0;i<150;i++){const z=car.z;car.step(1/60,{gas:1});if(stuck===null&&car.hit&&car.z-z<.005)stuck=i/60;if(car.leap&&first===null)first=i/60}
    expect(first-stuck).toBeGreaterThanOrEqual(.58);expect(first-stuck).toBeLessThan(.75);expect(car.z).toBeGreaterThan(7)
  })
  test('no car gets into a house of the city: head-on, slantwise, backwards, along the corner, and the long ones no more than the short ones',()=>{
    // The real thing: outlines as they come from the map, a street of six metres between two rows, and a corner that sticks out.
    const xz=[[-40,3,0,3,0,15,-40,15],[-40,-15,0,-15,0,-3,-40,-3],[12,-1,24,-1,24,9,12,9]].flat(),houses={n:3,start:new Uint32Array([0,4,8,12]),xz:new Float32Array(xz),height:new Float32Array([6,8,9])}
    const world=new CollisionWorld().addBuildingOutlines(houses),room={floor:()=>0,aside:(p,r)=>world.pushOut(p,r)}
    // How deep the body is inside a house, at the worst of a hundred points along its sides.
    const deep=car=>{
      const [l,w]=DIMENSIONS[car.kind],a=Math.sin(car.yaw),b=Math.cos(car.yaw);let worst=0
      for(let f=-1;f<=1;f+=.05)for(const r of f*f>.99?[-1,-.5,0,.5,1]:[-1,1]){
        const x=car.x+a*f*l/2-b*r*w/2,z=car.z+b*f*l/2+a*r*w/2
        for(const h of world.polygons)worst=Math.max(worst,circlePolygonPenetration(x,z,0,h.polygon)?.depth??0)
      }
      return worst
    }
    const starts=[{x:4,z:0,yaw:Math.PI/2,speed:16},{x:-20,z:0,yaw:1.25,speed:14},{x:-20,z:0,yaw:1.9,speed:14},{x:4,z:1.6,yaw:Math.PI/2,speed:-5},{x:6,z:-12,yaw:.72,speed:15},{x:26.5,z:-9,yaw:-.16,speed:12}]
    for(const kind of ['car','songthaew','truck','bus','tuktuk'])for(const s of starts)for(const fps of [20,60]){
      const car=driver(kind,s,room);let worst=0,far=0
      for(let i=0;i<fps*5;i++){car.step(1/fps,{gas:Math.sign(s.speed),turn:Math.sin(i/fps*2)});worst=Math.max(worst,deep(car));far=Math.max(far,Math.hypot(car.x-s.x,car.z-s.z))}
      expect(worst,kind+' '+JSON.stringify(s)+' '+fps).toBeLessThan(.3)
      // And it does not stick to the first wall it touches.
      expect(far,kind+' '+JSON.stringify(s)+' '+fps).toBeGreaterThan(3)
    }
    // Taken over askew in a lane too narrow for it, a truck works its way out.
    const jammed=driver('truck',{x:-20,yaw:.5},room);expect(deep(jammed)).toBeGreaterThan(.7);drive(jammed,2,{gas:1});expect(deep(jammed)).toBeLessThan(.3)
  })
  test('it stops at the water and at a high step, and drives up a kerb and a hill',()=>{
    const river={floor:(x,z)=>z>10?null:0,aside:p=>p},car=drive(driver('car',{speed:12},river),4,{gas:1});expect(car.z).toBeLessThanOrEqual(10)
    const step={floor:(x,z)=>z>10?1.2:0,aside:p=>p};expect(drive(driver('car',{},step),5,{gas:1}).z).toBeLessThanOrEqual(10)
    const kerb={floor:(x,z)=>z>10?.18:0,aside:p=>p};const over=drive(driver('car',{},kerb),4,{gas:1});expect(over.z).toBeGreaterThan(12);expect(over.y).toBeCloseTo(.18,2)
    const hill={floor:(x,z)=>z*.12,aside:p=>p},up=drive(driver('car',{},hill),4,{gas:1});expect(up.y).toBeCloseTo(up.z*.12,0);expect(up.pitch).toBeLessThan(-.05)
  })
  test('others see its nose, its tail and where it is going; the doors are beside it, the left one first',()=>{
    const car=driver('car',{speed:10},open),z=car.seen().map(p=>p.z);expect(Math.max(...z)).toBeGreaterThan(10);expect(Math.min(...z)).toBeLessThan(-2)
    const [left]=car.doors();expect(left.x).toBeGreaterThan(1.2);expect(Math.abs(left.z)).toBeLessThan(.01)
  })
})

describe('the tuk-tuk with the lanterns',()=>{
  test('rises while the lanterns are lit, holds almost still, and comes down softly by itself',()=>{
    const car=drive(driver('tuktuk',{},open),6,{up:1});expect(car.air).toBe(true);expect(car.y).toBeGreaterThan(14)
    const high=car.y;drive(car,3,{});expect(high-car.y).toBeLessThan(3);let hard=0
    for(let i=0;i<60*20&&car.air;i++){car.step(1/60,{down:1});hard=car.vy||hard}
    expect(car.air).toBe(false);expect(car.y).toBe(0);expect(hard).toBeGreaterThan(-1.2)
  })
  test('flies forward and never above its ceiling; no other car can fly',()=>{
    const car=drive(driver('tuktuk',{},open),70,{up:1,gas:1});expect(car.y).toBeLessThan(AIR.ceiling+1);expect(car.z).toBeGreaterThan(400);expect(car.speed).toBeLessThan(AIR.top)
    expect(drive(driver('car',{},open),4,{up:1}).y).toBe(0)
  })
  test('over water it stays above the waves, and can come back',()=>{
    const sea={floor:(x,z)=>z>30?null:0,aside:p=>p,top:(x,z)=>z>30?-1.4:0},car=drive(driver('tuktuk',{},sea),9,{up:1,gas:1});expect(car.z).toBeGreaterThan(40)
    drive(car,20,{down:1});expect(car.air).toBe(true);expect(car.y).toBeGreaterThan(-1.1)
    // Turned round and back over the land it can be put down.
    car.yaw=Math.PI;car.vz=-6;drive(car,20,{gas:car.z>10?1:0,up:0});for(let i=0;i<60*30&&car.air;i++)car.step(1/60,{down:1});expect(car.z).toBeLessThan(30);expect(car.air).toBe(false);expect(car.y).toBe(0)
  })
  test('it climbs over a house in its way by itself, never through it, and does not land on the roof',()=>{
    const house=(x,z)=>z>40&&z<60?12:0,town={floor:(x,z)=>0,aside:p=>p,top:house},car=drive(driver('tuktuk',{},town),1.6,{up:1})
    let worst=9
    for(let i=0;i<60*16;i++){car.step(1/60,{gas:1});if(house(car.x,car.z))worst=Math.min(worst,car.y-12)}
    expect(car.z).toBeGreaterThan(60);expect(worst).toBeGreaterThan(0)
    const above=driver('tuktuk',{y:20,z:50},town);above.air=true;drive(above,25,{down:1});expect(above.air).toBe(true);expect(above.y).toBeGreaterThan(12.3);expect(above.y).toBeLessThan(14)
  })
  test('the lanterns stay with it, lag behind when it goes and never shake themselves to pieces',()=>{
    const car=driver('tuktuk',{},open),s=strings();expect(s.list).toHaveLength(LANTERNS)
    for(const fps of [15,60])for(let i=0;i<8*fps;i++){car.step(1/fps,{gas:1,up:i>fps});s.step(1/fps,car,i/fps)}
    for(const l of s.list){expect(Math.hypot(l.at.x-car.x,l.at.z-car.z)).toBeLessThan(6);expect(l.at.y).toBeGreaterThan(car.y+1);expect(l.at.y).toBeLessThan(car.y+6)}
  })
})

describe('the boat on the river',()=>{
  // A river forty metres wide that runs to the south, with banks at both sides and a low bridge at 300.
  const wet=(x,z)=>Math.abs(x)<20&&z<300,river={water:(x,z)=>wet(x,z)?RIVER:null,floor:()=>0,aside(p,r){
    let {x}=p;x=Math.max(-20+r,Math.min(20-r,x));return {x,z:Math.min(p.z,300-r)}}}
  test('is as fast as a car in town within a few seconds, glides on, and turns within the width of the river',()=>{
    const long={...river,water:()=>RIVER,aside:p=>p},boat=drive(driver('boat',{y:RIVER},long),2,{gas:1});expect(boat.speed).toBeGreaterThan(8)
    drive(boat,6,{gas:1});expect(boat.kmh).toBeGreaterThan(60)
    drive(boat,30,{gas:1});expect(boat.speed).toBeGreaterThan(19);expect(boat.speed).toBeLessThan(21)
    const z=boat.z;drive(boat,8,{});expect(boat.z-z).toBeGreaterThan(14);expect(boat.speed).toBeGreaterThan(.5)
    const turn=driver('boat',{y:RIVER,speed:4},long);let slide=0;for(let i=0;i<60*6;i++){turn.step(1/60,{gas:1,turn:1});slide=Math.max(slide,Math.abs(turn.vx*Math.cos(turn.yaw)-turn.vz*Math.sin(turn.yaw)))}
    expect(slide).toBeGreaterThan(.4);expect(Math.abs(turn.yaw)).toBeGreaterThan(.8);expect(Math.abs(turn.yaw)).toBeLessThan(3.1)
    // At full speed all the way round: the Ping is about a hundred metres wide.
    const fast=drive(driver('boat',{y:RIVER},long),12,{gas:1}),from=fast.x;let wide=0;for(let i=0;i<60*14;i++){fast.step(1/60,{gas:1,turn:1});wide=Math.max(wide,Math.abs(fast.x-from))}
    expect(wide).toBeGreaterThan(40);expect(wide).toBeLessThan(100)
    // The brake holds it within a few lengths, and backwards it comes off the bank.
    const stop=drive(driver('boat',{y:RIVER},long),12,{gas:1}),z0=stop.z;let t=0;while(stop.speed>.3&&t++<60*20)stop.step(1/60,{gas:-1});expect(stop.z-z0).toBeLessThan(45)
    drive(stop,4,{gas:-1});expect(stop.speed).toBeLessThan(-2)
    // With the oar alone it turns on the spot, slowly.
    expect(Math.abs(drive(driver('boat',{y:RIVER},long),4,{turn:1}).yaw)).toBeGreaterThan(.2)
  })
  test('stays in the river, whatever the hands do, and does not go under the low bridge',()=>{
    for(const seed of [1,2,3]){
      const boat=driver('boat',{y:RIVER},river);let r=seed*77,turn=0,gas=1
      for(let i=0;i<60*150;i++){
        if(i%90===0){r=(r*16807)%2147483647;turn=r%3-1;gas=r%7?1:-1}
        boat.step(1/60,{gas,turn})
        for(const o of [6,0,-6])expect(Math.abs(boat.x+Math.sin(boat.yaw)*o)).toBeLessThan(20.6)
      }
      expect(boat.z).toBeLessThan(300);expect(Math.abs(boat.y-RIVER)).toBeLessThan(.05)
    }
  })
  test('a gangplank reaches two metres and a half, the nearest places come first',()=>{
    const boat=driver('boat',{y:RIVER},river),d=boat.doors(.3).map(p=>Math.max(Math.abs(p.x)-1.45,Math.abs(p.z)-7.25))
    expect(Math.min(...d)).toBeCloseTo(.3);expect(Math.max(...d)).toBeLessThan(2.5);expect(d.slice(0,8).every(v=>v<.4)).toBe(true);expect(boat.seen()).toEqual([])
  })
  test('leaves a wake that widens and fades, and none when it lies still',()=>{
    const foam=wake(),boat=driver('boat',{y:RIVER},{...river,water:()=>RIVER,aside:p=>p})
    for(let i=0;i<120;i++){boat.step(1/60,{});foam.update(1/60,boat,RIVER)}
    expect(foam.mesh.visible).toBe(false)
    for(let i=0;i<60*20;i++){boat.step(1/60,{gas:1});foam.update(1/60,boat,RIVER)}
    expect(foam.mesh.visible).toBe(true);expect(foam.length).toBeLessThan(60)
    const at=foam.mesh.geometry.attributes.position.array,wide=i=>Math.hypot(at[i*6]-at[i*6+3],at[i*6+2]-at[i*6+5]);expect(wide(30)).toBeGreaterThan(wide(2)*2)
    // Back at its landing stage it leaves no line across the river.
    const home=wake(),other=driver('boat',{y:RIVER},{...river,water:()=>RIVER,aside:p=>p});for(let i=0;i<60*8;i++){other.step(1/60,{gas:1});home.update(1/60,other,RIVER)}
    expect(home.length).toBeGreaterThan(10);home.update(1/60,driver('boat',{x:0,y:RIVER,z:-400},river),RIVER);expect(home.length).toBeLessThan(3)
    for(let i=0;i<60*14;i++)foam.update(1/60,null,RIVER)
    expect(foam.mesh.visible).toBe(false);expect(foam.length).toBe(0)
  })
})
