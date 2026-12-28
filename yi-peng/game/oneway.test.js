import {describe,expect,test} from 'bun:test'
import {bareCity,bareTraffic} from './bare-city.js'
import {againstOneWay,arrows} from './oneway.js'
import {driver} from './wheel.js'
import {wheels} from './route.js'

const bare=bareCity(),{city}=bare
describe('one-way streets',()=>{
  test('the outer ring round the moat runs clockwise, the inner one the other way, and every arrow points as the street runs',()=>{
    const east=n=>{const l=arrows(city.roads.filter(r=>r.n===n));expect(l.length,n).toBeGreaterThan(20);return l.reduce((a,[,,ux])=>a+Math.sign(ux),0)/l.length}
    expect(east('ถนนมณีนพรัตน์')).toBeGreaterThan(.8);expect(east('ถนนศรีภูมิ')).toBeLessThan(-.8)      // north: outside to the east, inside to the west
    expect(east('ถนนช่างหล่อ')).toBeLessThan(-.8);expect(east('ถนนบำรุงบุรี')).toBeGreaterThan(.8)      // south
    expect(arrows(city.roads.filter(r=>!r.one))).toHaveLength(0)
    const straight=arrows([{p:[[0,0],[0,-120]],k:'secondary',one:true,lanes:3}]);expect(straight.length%3).toBe(0);for(const [x,z,ux,uz] of straight){expect(uz).toBe(-1);expect(Math.abs(x)).toBeLessThan(5);expect(z).toBeLessThan(-8);expect(z).toBeGreaterThan(-112)}
  })
  test('whoever drives against one is told, once, and nobody who goes with it, turns round or stands',async()=>{
    const traffic=await bareTraffic(bare,0),net=wheels(traffic.graph,[]),s=net.near(0,-820,160).find(s=>{const w=net.way(s.edge);return w.one&&!w.both&&w.lanes>1}),hx=net.ux[s.edge],hz=net.uz[s.edge]
    const say=(k,speed,seconds=12)=>{const f=againstOneWay(net);let n=0;for(let t=0;t<seconds;t+=1/30)if(f({x:s.x,z:s.z,hx:k*hx,hz:k*hz,speed},1/30))n++;return n}
    expect(say(-1,9)).toBe(1);expect(say(1,9)).toBe(0);expect(say(-1,.5)).toBe(0);expect(say(1,-1.5)).toBe(0);traffic.dispose()
  })
  test('the horn: those in front make way within three seconds, those beside and behind do not care',async()=>{
    const traffic=await bareTraffic(bare,1600),D=traffic.drivers,camera={position:{x:0,y:40,z:0}};for(let i=0;i<120;i++)D.step(1/60,traffic.count)
    let asked=0,moved=0;const net=wheels(traffic.graph,[])
    for(let i=0;i<traffic.count&&asked<24;i++){
      if(!D.ON[i]||D.speed[i]<4)continue
      const w=net.near(D.X[i],D.Z[i],3)[0];if(!w||!net.way(w.edge).one||net.way(w.edge).both)continue
      const hx=D.HX[i],hz=D.HZ[i],x=D.X[i]-hx*9,z=D.Z[i]-hz*9,side=()=>(D.X[i]-x)*hz-(D.Z[i]-z)*hx,was=side();asked++
      for(let k=0;k<180;k++){const f=k/60*7;D.horn={x:x+hx*f,z:z+hz*f,hx,hz,r:.9};D.step(1/60,traffic.count)}
      D.horn=null;if(!D.ON[i]||Math.abs(side()-was)>.7)moved++;for(let k=0;k<30;k++)D.step(1/60,traffic.count)
    }
    expect(asked).toBeGreaterThan(12);expect(moved/asked).toBeGreaterThan(.6);traffic.dispose()
  },30_000)
})
describe('the leap over whoever is in the way',()=>{
  const flat={floor:()=>0,aside:p=>p,top:()=>0},fly=(car)=>{let top=0,t=0;while(car.leap&&t<5){car.step(1/60,{});top=Math.max(top,car.y);t+=1/60}return {top,t}}
  test('is higher than a bus, lands on its wheels some lengths on, and does not begin in the air',()=>{
    const car=driver('car',{speed:4},flat);expect(car.hop()).toBe(true);expect(car.hop()).toBe(false);const {top,t}=fly(car);expect(top).toBeGreaterThan(3.2);expect(t).toBeLessThan(2);expect(car.y).toBe(0);expect(car.z).toBeGreaterThan(11);expect(car.z).toBeLessThan(16);expect(car.hit).toBeGreaterThan(2)
    expect(driver('boat',{},{...flat,water:()=>-1.4}).hop()).toBe(false)
  })
  test('finds a free spot: farther when somebody stands there, on the same spot before a wall, never into the water',()=>{
    const parked={...flat,aside:(p,r)=>p.z>9&&p.z<19&&p.y<1?{...p,x:p.x+2}:p},car=driver('car',{},parked);car.hop();fly(car);expect(car.z).toBeGreaterThan(20)
    const wall={...flat,aside:p=>p.z>3?{...p,z:3}:p},here=driver('car',{},wall);here.hop();fly(here);expect(Math.abs(here.z)).toBeLessThan(1.2)
    const river={...flat,floor:(x,z)=>z>5?null:0},wet=driver('car',{},river);wet.hop();fly(wet);expect(wet.z).toBeLessThan(3)
  })
})
