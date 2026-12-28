import {beforeAll,describe,expect,test} from 'bun:test'
import {MeshLambertMaterial,Vector3} from 'three'
import {away,site} from './airport.js'
import {drawGround,finish,runwayOf} from './airport-ground.js'
import {enough,GATES,makeAirportBuildings} from './airport-houses.js'
import {HALL} from './airport-hall.js'
import {makeLights} from './airport-lamps.js'
import {CollisionWorld,pointInPolygon} from './collision.js'
import {driver} from './wheel.js'

const data=await Bun.file('../city/airport.json').json(),city=await Bun.file('../city/city.json').json()

test('the city knows where the airport lies',()=>{
  expect(site.covers(-2425,2300)).toBeTrue();expect(site.covers(-1873,2060)).toBeTrue();expect(site.covers(-1671,2351)).toBeTrue()
  expect(site.covers(790,60)).toBeFalse();expect(site.covers(-1600,2000)).toBeFalse()
  // Nothing of it beyond the end of the land.
  expect(Math.max(...site.outline.map(p=>p[1]))).toBeLessThanOrEqual(site.end)
  expect(away(-2100,2000)).toBe(0);expect(away(0,2000)).toBeGreaterThan(1500)
})
test('its road begins at a corner of the streets of the city, and nobody gets lost on it',()=>{
  const nodes=new Set(city.roads.flatMap(r=>r.p).map(String)),[main,front,out]=site.roads
  expect(nodes.has(String(main.p[0]))).toBeTrue()
  const own=new Set(site.roads.flatMap(r=>r.p).map(String))
  for(const p of [main.p.at(-1),front.p[0],front.p.at(-1),out.p[0],out.p.at(-1)])expect(own.has(String(p))).toBeTrue()
  expect(main.p.map(String)).toContain(String(front.p[0]));expect(main.p.map(String)).toContain(String(front.p.at(-1)));expect(front.p.map(String)).toContain(String(out.p[0]));expect(main.p.map(String)).toContain(String(out.p.at(-1)))
  // One drives north past the doors: they are on the left.
  expect(front.one).toBeTrue();const doors=front.p.filter(p=>p[1]>2000&&p[1]<2120);expect(doors[0][1]).toBeGreaterThan(doors.at(-1)[1]);expect(doors[0][0]).toBeGreaterThan(HALL.x1)
})

describe('ground and buildings',()=>{
  let layers,built,world
  beforeAll(()=>{
    layers=finish(drawGround(data));built=finish(makeAirportBuildings(data,new MeshLambertMaterial()))
    const list=built.solid,xz=[],start=[0];for(const [p] of list){for(const q of p)xz.push(...q);start.push(xz.length/2)}
    world=new CollisionWorld().addBuildingOutlines({n:list.length,start,xz,height:list.map(s=>s[1])})
  })
  test('the ground comes in layers, from the grass to the white paint, and every number is a number',()=>{
    expect(layers.map(l=>l.name).slice(0,2)).toEqual(['land','pavement']);expect(layers.at(-1).name).toBe('white paint')
    let n=0
    for(const {pos,col} of layers){n+=pos.length/9;expect(pos.every(Number.isFinite)).toBeTrue();if(col)expect(col.length).toBe(pos.length)}
    expect(n).toBeGreaterThan(40000);expect(n).toBeLessThan(70000)
  })
  test('small steps, so that no picture has to wait',()=>{
    // Each step counts with the best of four rounds: whatever else the computer does is not the fault of the step. A phone is about six times slower.
    let worst=0
    for(const make of [()=>drawGround(structuredClone(data)),()=>makeAirportBuildings(data,new MeshLambertMaterial()),()=>makeLights(data)]){
      const best=[]
      for(let round=0;round<4;round++){const steps=make();for(let i=0,r;;i++){const t=performance.now();r=steps.next();best[i]=Math.min(best[i]??1e9,performance.now()-t);if(r.done)break}}
      expect(best.length).toBeGreaterThan(6);worst=Math.max(worst,...best)
    }
    expect(worst).toBeLessThan(60)
  })
  test('from far away only the great faces are drawn',()=>{
    const total=built.meshes.reduce((s,m)=>s+m.geometry.index.count,0)
    expect(total/3).toBeLessThan(60000)
    for(const {userData:{ends},geometry} of built.meshes){
      expect(enough(ends,0,.0011)).toBe(Infinity)
      expect([...ends]).toEqual([...ends].sort((a,b)=>b-a));expect(enough(ends,5000,.0011)).toBeLessThanOrEqual(geometry.index.count)
    }
    expect(built.meshes.reduce((s,{userData:{ends}})=>s+Math.min(1e9,enough(ends,4000,.0011)),0)).toBeLessThan(total*.4)
  })
  const walk=(from,to,seconds=20)=>{
    const p=new Vector3(...from)
    for(let i=0;i<seconds*60;i++){const dx=to[0]-p.x,dz=to[1]-p.z,d=Math.hypot(dx,dz);if(d<.15)break;p.copy(world.resolve(p,new Vector3(dx/d*Math.min(d,.05),0,dz/d*Math.min(d,.05)),.22).position)}
    return p
  }
  test('one walks through every door into the hall and out again, but not through the glass',()=>{
    for(const z of HALL.doors){
      const inside=walk([HALL.x1+9,0,z],[HALL.x1-6,z]);expect(inside.x,'door '+z).toBeLessThan(HALL.x1-5.8)
      expect(walk(inside.toArray(),[HALL.x1+9,z]).x).toBeGreaterThan(HALL.x1+8.8)
      const wall=walk([HALL.x1+2,0,z+4],[HALL.x1-6,z+4]);expect(wall.x).toBeGreaterThan(HALL.x1+.3)
    }
    // From one end of the hall to the other, and the back wall holds.
    expect(walk([HALL.x1-3,0,HALL.doors[0]],[HALL.x1-3,HALL.doors[3]],60).z).toBeGreaterThan(HALL.doors[3]-.3)
    expect(walk([HALL.x0+6,0,2063],[HALL.x0-8,2063]).x).toBeGreaterThan(HALL.x0)
  })
  // Follows a line at the wheel.
  const drive=(car,way,seconds,room)=>{
    let i=1,hit=0,t=0
    for(;t<seconds&&i<way.length;t+=1/60){
      const [x,z]=way[i];if(Math.hypot(x-car.x,z-car.z)<4){i++;continue}
      const turn=Math.atan2(x-car.x,z-car.z)-car.yaw,e=Math.atan2(Math.sin(turn),Math.cos(turn));car.step(1/60,{gas:Math.abs(e)>.4?(car.speed>4?-1:.3):car.speed>8?0:.7,turn:Math.max(-1,Math.min(1,-e*2.4))});hit=Math.max(hit,car.hit)
    }
    return {there:i>=way.length,hit,t}
  }
  test('a car drives from the street in front of the terminal through both gates onto the apron and down the runway',()=>{
    const room={floor:()=>0,aside:(p,r)=>world.pushOut(p,r)},{at}=runwayOf(data)
    for(const [way,to] of [[GATES[0].way,[[-1928,1962],[-1960,1985],[-2050,2050],[-2180,1960],[-2200,1880],[-2300,1868],[-2400,1868]]],[[[-1836,2461.5],...GATES[1].way],[[-2060,2461.5],[-2180,2480],[-2190,2900],[-2300,2925],[-2400,2925]]]]){
      const [a,b]=way,car=driver('car',{x:a[0],z:a[1],yaw:Math.atan2(b[0]-a[0],b[1]-a[1])},room),r=drive(car,[...way,...to],160,room)
      expect(r.there,JSON.stringify({x:car.x|0,z:car.z|0,...r})).toBeTrue();expect(r.hit).toBeLessThan(1)
      const [x,z]=at(1700);car.x=x;car.z=z;car.yaw=0;car.vx=car.vz=0
      for(let i=0;i<60*30;i++)car.step(1/60,{gas:1});expect(car.speed).toBeGreaterThan(20);expect(Math.abs(car.x-at(car.z)[0])).toBeLessThan(8);expect(car.hit).toBe(0)
    }
  })
  test('the fence holds a car on the ground; the automatic hop clears it above the wire',()=>{
    const room={floor:()=>0,aside:(p,r)=>world.pushOut(p,r)}
    // West of the runway there is no gate. Holding the gas now asks for a small hop after .6 s, so check height as well as the map:
    // the axle may cross the fence only after it is above its 2.4 m top.
    for(const z of [900,1600,2500,3000]){
      const car=driver('car',{x:-2720,z,yaw:Math.PI/2,speed:14},room);let throughLow=false,highest=0,leapt=false
      for(let i=0;i<60*12;i++){
        car.step(1/60,{gas:1});highest=Math.max(highest,car.y);leapt||=Boolean(car.leap)
        for(const h of world.nearbyPolygons(car.x,car.z,.1))if(pointInPolygon(car.x,car.z,h.polygon)&&car.y+.3<h.height)throughLow=true
      }
      expect(throughLow,'through fence at '+z).toBeFalse();expect(leapt,'hop at '+z).toBeTrue();expect(highest,'height at '+z).toBeGreaterThan(2.4);expect(car.x,'past '+z).toBeGreaterThan(-2600)
    }
  })
  test('no wall stands on a street of the city or on the way to the doors',()=>{
    for(const r of [...city.roads,...site.roads])for(let i=1;i<r.p.length;i++){
      const [a,b]=[r.p[i-1],r.p[i]];if(away(...a)>60&&away(...b)>60)continue
      const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/3)||1
      for(let k=0;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,z=a[1]+(b[1]-a[1])*k/n;for(const h of world.nearbyPolygons(x,z,1))expect(pointInPolygon(x,z,h.polygon),(r.n||r.k)+' '+[x,z].map(Math.round)).toBeFalse()}
    }
  })
})

test('on the right path to the runway two lamps are white and two are red, too low all are red',()=>{
  const l=finish(makeLights(data)),m=l.group.children.find(o=>o.name==='airport lamps'),{at}=runwayOf(data),papi=3502.3
  const look=degrees=>{
    const z=papi+2500,[x]=at(z),camera={position:{x,y:2500*Math.tan(degrees*Math.PI/180)+.75,z},projectionMatrix:{elements:[0,0,0,0,0,1.96]}};l.update(camera,0,0,900)
    let red=0,white=0
    for(let i=0;i<m.count;i++){const e=m.instanceMatrix.array,z1=e[i*16+14];if(Math.abs(z1-papi)>2||!e[i*16])continue;const c=m.instanceColor.array;c[i*3+1]>.5?white++:red++}
    return [red,white]
  }
  expect(look(3)).toEqual([4,4]);expect(look(2.2)).toEqual([8,0]);expect(look(4)).toEqual([0,8])
})
