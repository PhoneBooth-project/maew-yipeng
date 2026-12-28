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
    pose:i=>({x:D.X[i],z:D.Z[i],hx:0,hz:D.HZ[i],speed:D.speed[i],kind:cars[i].kind??'car',high:(cars[i].kind==='bus'?2.88:1.595),y:0,long:size(i)[0],length:size(i)[0]})}
  const room={floor:()=>0,top:(x,z)=>walls(x,z,0)?4:0,aside:(p,r)=>walls(p.x,p.z,r)?{...p,x:p.x+.5}:p},car=driver(kind,{x:net.way(0).half>3?2.4:1.6,y:0,z:20,yaw:0,speed:9},room)
  const g=guide({world:{nearbyPolygons:()=>[],floorHeight:()=>({y:0}),movers:null},room,traffic,nets:{wheels:()=>net,feet:()=>net},act:{at:()=>({x:car.x,y:0,z:car.z}),seated:()=>true,said(){}}})
  g.pace=pace;g.go({id:'end',door:[2.7,880],kerb:[2.7,880,0]},'car',{until:'kerb'})
  const log={t:0,touch:0,low:Infinity,back:0,high:0}
  const run=(seconds,until=()=>false)=>{
    for(let f=0;f<seconds*60&&!until();f++){
      const dt=1/60;log.t+=dt;for(const c of cars)c.s+=(c.way??1)*c.v*dt;put();g.update(dt,'roof')
      for(let i=0;i<pace;i++){
        const before=g.leg?.d??0,hand=g.drive(dt,car)
        if(!hand?.rail)car.step(dt,hand??{hand:true})
        if(g.leg?.path){log.back=Math.max(log.back,before-g.leg.d);if(g.leg.path.length-g.leg.d>5)log.low=Math.min(log.low,car.speed)}
      }
      log.high=Math.max(log.high,car.height)
      for(let i=0;i<n;i++){const dz=Math.abs(car.z-D.Z[i])-(DIMENSIONS[kind][0]+size(i)[0])/2,dx=Math.abs(car.x-D.X[i])-(DIMENSIONS[kind][1]+size(i)[1])/2;if(dz<0&&dx<0&&car.y<(cars[i].kind==='bus'?2.88:1.595))log.touch++}
    }
    return log
  }
  return {g,car,cars,run,log}
}

// The old lane-overtake/wait/fall-back expectations change deliberately:
// the requested driver holds one thread and flies over traffic.
describe('over traffic on the same thread',()=>{
  const clear=s=>{expect(s.log.touch).toBe(0);expect(s.log.back).toBe(0);expect(s.log.low).toBeGreaterThanOrEqual(2.4)}
  test('passes a slower car and comes down again',()=>{
    const s=street({cars:[{s:60,v:5,lane:2.4}]});s.run(22,()=>s.car.z>s.cars[0].s+20)
    expect(s.car.z).toBeGreaterThan(s.cars[0].s+16);expect(s.log.high).toBeGreaterThan(1.595);clear(s)
    s.run(5);expect(s.car.height).toBeLessThan(.1)
  })
  test('oncoming traffic cannot make it wait or reverse',()=>{
    const s=street({cars:[{s:55,v:5,lane:2.4},{s:150,v:9,lane:-2.4,way:-1},{s:185,v:9,lane:-2.4,way:-1}]})
    s.run(25,()=>s.car.z>s.cars[0].s+16);expect(s.car.z).toBeGreaterThan(s.cars[0].s+10);clear(s)
  })
  test('a car entering ahead is cleared without falling back',()=>{
    const s=street({cars:[{s:55,v:6,lane:2.4},{s:3000,v:0,lane:2.4,way:-1}]});s.run(5)
    s.cars[1].s=s.car.z+62;s.cars[1].v=11;s.run(16);clear(s)
  })
  test('goes over both short and long queues',()=>{
    for(const n of [3,8]){
      const s=street({cars:Array.from({length:n},(_,i)=>({s:60+i*8,v:0,lane:2.4}))})
      s.run(25,()=>s.car.z>s.cars[n-1].s+16);expect(s.car.z).toBeGreaterThan(s.cars[n-1].s+10);clear(s)
    }
  })
  test('a narrow street and a wall do not stop it',()=>{
    const s=street({half:2.3,k:'residential',cars:[{s:60,v:3,lane:1}],walls:(x,z,r)=>z+r>100&&z-r<106})
    let over=Infinity;s.run(22,()=>{if(s.car.z>98&&s.car.z<108)over=Math.min(over,s.car.y);return s.car.z>145})
    expect(s.car.z).toBeGreaterThan(140);expect(over).toBeGreaterThan(4);clear(s)
  })
  test('clears a bus at every guide pace',()=>{
    for(const pace of [1,2,4]){
      const s=street({half:4,lanes:2,one:true,k:'primary',pace,cars:[{s:60,v:6,lane:1.5,kind:'bus'},{s:110,v:7,lane:1.5}]})
      s.run(45,()=>s.car.z>s.cars[1].s+14);expect(s.car.z,'x'+pace).toBeGreaterThan(s.cars[1].s+10);clear(s)
    }
  })
  test('finishes at the kerb after a long queue',()=>{
    const s=street({half:4,lanes:2,one:true,k:'primary',cars:Array.from({length:24},(_,i)=>({s:60+i*29,v:0,lane:1.5}))})
    s.run(110,()=>!s.g.on);expect(s.g.on).toBeFalse();expect(Math.hypot(s.car.x-2.7,s.car.z-880)).toBeLessThan(.1);clear(s)
  })
  test('a stopped car is cleared without a patience timer',()=>{
    const s=street({cars:[{s:70,v:0,lane:2.4}]});s.run(14,()=>s.car.z>90)
    expect(s.car.z).toBeGreaterThan(88);expect(s.log.t).toBeLessThan(13);clear(s)
  })
})
