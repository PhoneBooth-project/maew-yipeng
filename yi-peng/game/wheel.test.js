import {describe,expect,test} from 'bun:test'
import {AIR,HANDLING,LANTERNS,driver,strings} from './wheel.js'
import {DIMENSIONS} from './drivers.js'

const open={floor:()=>0,aside:p=>p}
const drive=(car,seconds,input,fps=60)=>{for(let i=0;i<seconds*fps;i++)car.step(1/fps,typeof input==='function'?input(i/fps,car):input);return car}
// A wall along x = 6: whoever comes closer than his radius is put back.
const wall={floor:()=>0,aside:(p,r)=>({x:Math.min(p.x,6-r),z:p.z})}

describe('a car in the hands of the player',()=>{
  test('gathers speed up to its top and rolls out when the foot leaves the pedal',()=>{
    for(const kind of Object.keys(HANDLING)){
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
