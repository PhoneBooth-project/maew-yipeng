import {describe,expect,test} from 'bun:test'
import {guide} from './guide.js'
import {network} from './route.js'
import {driver} from './wheel.js'
import {DIMENSIONS} from './drivers.js'

// A straight street of 900 m to the south, and cars that drive along it as they are told: {s, v, lane (metres to the left of the middle), way: 1 with us, -1 against us, kind}.
function street({half=4,lanes=1,one=false,cars=[],pace=1,k='secondary',kind='car',walls=()=>false}={}){
  const net=network([{p:[[0,0],[0,450],[0,900]],k,n:'',one,lanes,half,price:1}],{turns:true}),n=cars.length,D={X:new Float64Array(n),Z:new Float64Array(n),HX:new Float64Array(n),HZ:new Float64Array(n),speed:new Float64Array(n),ON:new Uint8Array(n).fill(1),turns:i=>cars[i].turns??0}
  const put=()=>cars.forEach((c,i)=>{D.X[i]=c.lane;D.Z[i]=c.s;D.HZ[i]=c.way??1;D.speed[i]=c.v}),size=i=>DIMENSIONS[cars[i].kind??'car'];put()
  const gap=(i,x,z)=>{const [long,wide]=size(i);return Math.hypot(Math.max(0,Math.abs(x-D.X[i])-wide/2),Math.max(0,Math.abs(z-D.Z[i])-long/2))}
  const traffic={count:n,drivers:D,fleet:cars.map(c=>({kind:c.kind??'car'})),own:[],nearestVehicle(x,z,reach=1.9){let best=null;for(let i=0;i<n;i++){const d=gap(i,x,z);if(d<=(best?.distance??reach))best={index:i,distance:d,kind:cars[i].kind??'car'}}return best},
    pose:i=>({x:D.X[i],z:D.Z[i],hx:0,hz:D.HZ[i],speed:D.speed[i],long:size(i)[0],length:size(i)[0]})}
  const room={floor:()=>0,aside:(p,r)=>walls(p.x,p.z,r)?{...p,x:p.x+.5}:p},car=driver(kind,{x:net.way(0).half>3?2.4:1.6,y:0,z:20,yaw:0,speed:9},room)
  const g=guide({world:{nearbyPolygons:()=>[],floorHeight:()=>({y:0}),movers:null},room,traffic,nets:{wheels:()=>net,feet:()=>net},act:{at:()=>({x:car.x,y:0,z:car.z}),seated:()=>true,said(){}}})
  g.pace=pace;g.go({id:'end',door:[2.7,880],kerb:[2.7,880,0]},'car',{until:'kerb'})
  const log={t:0,least:Infinity,touch:0,right:Infinity,behind:0}
  const run=(seconds,until=()=>false)=>{
    for(let f=0;f<seconds*60&&!until();f++){
      const dt=1/60;log.t+=dt;for(const c of cars)c.s+=(c.way??1)*c.v*dt;put();g.update(dt,'roof')
      for(let i=0;i<pace;i++)car.step(dt,g.drive(dt,car)??{hand:true})
      log.right=Math.min(log.right,car.x)
      for(let i=0;i<n;i++){const dz=Math.abs(car.z-D.Z[i])-(DIMENSIONS[kind][0]+size(i)[0])/2,dx=Math.abs(car.x-D.X[i])-(DIMENSIONS[kind][1]+size(i)[1])/2;if(dz<0){log.least=Math.min(log.least,dx);if(dx<0)log.touch++}}
    }
    return log
  }
  return {g,car,cars,run,log}
}

describe('past a slower one',()=>{
  test('on a street with one lane each way it goes by on the right, with room between them, and comes back in',()=>{
    const s=street({cars:[{s:60,v:5,lane:2.4}]}),log=s.run(16,()=>s.car.z>s.cars[0].s+16);expect(log.t).toBeLessThan(13);expect(s.g.counts.passes).toBe(1)
    expect(log.touch).toBe(0);expect(log.least).toBeGreaterThan(.35);expect(log.right).toBeLessThan(.4);expect(log.right).toBeGreaterThan(-3.1)
    s.run(3);expect(s.car.x).toBeGreaterThan(1.7);expect(s.g.passing).toBeFalse()
  })
  test('not while somebody comes the other way: it waits behind, and goes when the road is free',()=>{
    const s=street({cars:[{s:55,v:5,lane:2.4},{s:150,v:9,lane:-2.4,way:-1},{s:185,v:9,lane:-2.4,way:-1}]}),log=s.run(5.5);expect(log.right).toBeGreaterThan(.9);expect(s.car.z).toBeLessThan(s.cars[0].s)
    s.run(16,()=>s.car.z>s.cars[0].s+14);expect(s.car.z).toBeGreaterThan(s.cars[0].s+10);expect(log.touch).toBe(0)
  })
  test('somebody turns into the road after all: it falls back behind the slow one instead of driving into anybody',()=>{
    const s=street({cars:[{s:55,v:6,lane:2.4},{s:3000,v:0,lane:-2.4,way:-1}]});s.run(9,()=>s.g.passing&&s.car.x<1.2);expect(s.g.passing).toBeTrue()
    s.cars[1].s=s.car.z+62;s.cars[1].v=11;const log=s.run(7);expect(log.touch).toBe(0);expect(s.g.counts.shies+s.g.counts.passes).toBeGreaterThan(0)
  })
  test('three in a row are passed together, eight on a narrow road are not',()=>{
    const row=n=>Array.from({length:n},(_,i)=>({s:60+i*8,v:4,lane:2.4})),three=street({cars:row(3)});three.run(24,()=>three.car.z>three.cars[2].s+14);expect(three.car.z).toBeGreaterThan(three.cars[2].s+10);expect(three.log.touch).toBe(0)
    const eight=street({cars:row(8)});eight.run(8);expect(eight.log.right).toBeGreaterThan(1.2)
  })
  test('one that is about to turn right is not passed on the right, and nobody passes through a wall',()=>{
    const s=street({cars:[{s:60,v:5,lane:2.4,turns:1}]});s.run(8);expect(s.log.right).toBeGreaterThan(1.2)
    const w=street({cars:[{s:60,v:5,lane:2.4}],walls:(x,z,r)=>x<1&&z>40});w.run(8);expect(w.log.right).toBeGreaterThan(1)
    const lane=street({half:2.3,k:'residential',cars:[{s:60,v:3,lane:1}]});lane.run(8);expect(lane.log.touch).toBe(0);expect(lane.g.counts.passes).toBe(0)
  })
  test('on a road with two lanes it takes the other one, also past a bus, and at every pace',()=>{
    for(const pace of [1,2,4]){const s=street({half:4,lanes:2,one:true,k:'primary',pace,cars:[{s:60,v:6,lane:1.5,kind:'bus'},{s:110,v:7,lane:1.5}]});s.run(20,()=>s.car.z>s.cars[1].s+14);expect(s.car.z,'x'+pace).toBeGreaterThan(s.cars[1].s+10);expect(s.log.touch,'x'+pace).toBe(0)}
  })
  test('it is in its own lane again before the end of the way',()=>{
    const s=street({half:4,lanes:2,one:true,k:'primary',cars:Array.from({length:30},(_,i)=>({s:60+i*34,v:3,lane:1.5}))});s.run(70,()=>s.car.z>858||!s.g.on);expect(s.cars.filter(c=>c.s<s.car.z-5).length).toBeGreaterThan(14);expect(s.car.x).toBeGreaterThan(.6);expect(s.log.touch).toBe(0)
  })
  test('one that stands is passed after a moment',()=>{const s=street({cars:[{s:70,v:0,lane:2.4}]});s.run(14,()=>s.car.z>90);expect(s.car.z).toBeGreaterThan(88);expect(s.log.t).toBeLessThan(13);expect(s.log.touch).toBe(0)})
})
