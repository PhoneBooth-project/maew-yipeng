import {describe,expect,test} from 'bun:test'
import {flyer,GEAR,WINGS} from './wings.js'

// A world of numbers: flat ground, water where `sea` says so, and things [x0, z0, x1, z1, height] that stand on it. `hill` is the ground itself.
function world({things=[],sea=()=>false,hill=()=>0,edge=null}={}){
  const on=(x,z)=>things.filter(([a,b,c,d])=>x>=a&&x<=c&&z>=b&&z<=d)
  return {edge,floor:(x,z)=>sea(x,z)?null:hill(x,z),top:(x,z)=>max(sea(x,z)?-1.4:hill(x,z),...on(x,z).map(t=>hill(x,z)+t[4])),
    aside(p,r){
      const to={x:p.x,z:p.z}
      for(const [a,b,c,d,h] of things){
        if(h<=p.y||p.x<a-r||p.x>c+r||p.z<b-r||p.z>d+r)continue
        const ways=[[a-r-p.x,0],[c+r-p.x,0],[0,b-r-p.z],[0,d+r-p.z]].sort((m,n)=>hypot(...m)-hypot(...n))[0];to.x+=ways[0];to.z+=ways[1]
      }
      return to
    }}
}
const {max,hypot,abs,PI,sin,cos,tan}=Math
const run=(p,seconds,input,each,dt=1/60)=>{for(let t=0;t<seconds;t+=dt){p.step(dt,typeof input==='function'?input(t):input);each?.(t)}return p}
const up=(room,y=60,speed=42,more={})=>{const p=flyer({y,...more},room);p.air=true;p.vx=sin(p.yaw)*speed;p.vz=cos(p.yaw)*speed;return p}

describe('on the ground',()=>{
  test('it rolls, it brakes, and it goes round its main wheels',()=>{
    const p=flyer({},world());run(p,2,{gas:1});expect(p.speed).toBeGreaterThan(7);expect(p.air).toBeFalse()
    run(p,3,{gas:-1});expect(p.speed).toBeLessThan(0);expect(p.speed).toBeGreaterThan(-3);run(p,4,{hand:true});expect(abs(p.speed)).toBeLessThan(.01)
    const q=flyer({},world()),wheel=()=>[q.x+GEAR*sin(q.yaw),q.z+GEAR*cos(q.yaw)];run(q,1,{gas:.4});let widest=0;const a=wheel()
    run(q,14,()=>({gas:q.speed<2.2?.4:0,turn:1}),()=>{const b=wheel();widest=max(widest,hypot(b[0]-a[0],b[1]-a[1]))});expect(widest).toBeLessThan(9);expect(q.yaw).not.toBeCloseTo(0,1)
  })
  test('right is right, on the ground and in the air',()=>{
    const p=flyer({},world());run(p,3,{gas:.5,turn:1});expect(p.x).toBeLessThan(-1)
    const q=up(world());run(q,3,{turn:1});expect(q.x).toBeLessThan(-20);expect(q.roll).toBeGreaterThan(.5)
  })
  test('neither its body nor its wings go through a wall',()=>{
    const wall=world({things:[[-30,40,30,44,9]]}),p=flyer({},wall);let bump=0;run(p,9,{gas:.6},()=>bump=max(bump,p.hit));expect(p.z+4.1).toBeLessThan(40.3);expect(bump).toBeGreaterThan(3)
    // A house beside the way, four metres off the middle: the wing touches it.
    const side=world({things:[[-9,30,-4,60,7]]}),q=flyer({},side);run(q,9,{gas:.5});for(const l of [1.7,3.4,5]){const x=q.x-cos(q.yaw)*l+sin(q.yaw)*1.7,z=q.z+sin(q.yaw)*l+cos(q.yaw)*1.7;expect(x>-9&&x<-4&&z>30&&z<60).toBeFalse()}
    // A fence as high as a man's hip passes below the wing.
    const low=world({things:[[-9,30,-2,60,1]]}),r=flyer({},low);run(r,8,{gas:.5});expect(r.z).toBeGreaterThan(60)
  })
  test('water stops it',()=>{const p=flyer({},world({sea:(x,z)=>z>30}));let wet=false;run(p,8,{gas:.5},()=>wet||=p.wet);expect(p.z).toBeLessThan(30.5);expect(wet).toBeTrue();expect(p.air).toBeFalse()})
})

describe('up',()=>{
  test('with the stick it leaves the ground within 120 metres, and without it a little later',()=>{
    for(const [input,far] of [[{gas:1,up:1},120],[{gas:1},290]]){
      const p=flyer({},world());let at=null;run(p,14,input,()=>{if(p.air&&at===null)at=p.z});expect(at).not.toBeNull();expect(at).toBeLessThan(far)
      expect(p.y).toBeGreaterThan(.5)
    }
    const slow=flyer({},world());run(slow,3,{gas:1,up:1});expect(slow.air).toBeFalse()
  })
  test('it climbs, it keeps its height without a key, and it does not go through the ceiling',()=>{
    const p=up(world(),20);run(p,8,{gas:1,up:1});expect(p.y).toBeGreaterThan(65);expect(p.pitch).toBeLessThan(-.08)
    run(p,3,{});const y=p.y;run(p,20,{});expect(abs(p.y-y)).toBeLessThan(1);expect(p.speed).toBeCloseTo(WINGS.cruise,0)
    const q=up(world(),1440);run(q,60,{gas:1,up:1});expect(q.y).toBeLessThan(1501);expect(q.y).toBeGreaterThan(1470)
  })
  test('W makes it fast, S makes it slow, and it never stands still up there',()=>{
    const p=up(world(),200);run(p,12,{gas:1});expect(p.speed).toBeGreaterThan(56);run(p,14,{gas:-1});expect(p.speed).toBeGreaterThan(23);expect(p.speed).toBeLessThan(28);expect(p.y).toBeGreaterThan(198)
  })
  test('a full circle takes less than twenty seconds and comes back to where it began',()=>{
    const p=up(world(),200);run(p,2,{turn:1});const a=[p.x,p.z,p.yaw];let round=0,last=p.yaw,seconds=0;while(round<2*PI&&seconds<60){p.step(1/60,{turn:1});round+=abs(Math.atan2(sin(p.yaw-last),cos(p.yaw-last)));last=p.yaw;seconds+=1/60}
    expect(seconds).toBeLessThan(20);expect(hypot(p.x-a[0],p.z-a[1])).toBeLessThan(25);expect(abs(p.y-200)).toBeLessThan(1)
  })
  test('a slow picture and a fast one fly the same way',()=>{
    const way=dt=>{const p=up(world({things:[[-40,300,40,340,45]]}),30);run(p,12,t=>({gas:1,turn:t>8?1:0}),null,dt);return p}
    const a=way(1/120),b=way(1/20);expect(hypot(a.x-b.x,a.z-b.z)).toBeLessThan(12);expect(abs(a.y-b.y)).toBeLessThan(4)
  })
})

describe('nobody can crash it',()=>{
  test('over houses and towers it climbs in time, even with the stick down',()=>{
    for(const down of [0,1])for(const tall of [12,45,110])for(const y of [5,14,30]){
      const things=[[-60,260,60,330,tall],[-60,340,60,420,9]],p=up(world({things}),y);let least=99
      run(p,14,{down,gas:.3},()=>{for(const [a,b,c,d,h] of things)if(p.x>a&&p.x<c&&p.z+3>b&&p.z-3<d)least=Math.min(least,p.y-h)})
      expect(least,[down,tall,y].join(' ')).toBeGreaterThan(.4)
    }
  })
  test('up a mountain as steep as the one in the west',()=>{
    const hill=(x,z)=>z<400?0:Math.min(1050,(z-400)*.48),p=up(world({hill}),40);let least=99;run(p,120,{gas:1},()=>{least=Math.min(least,p.y-hill(p.x,p.z))});expect(p.z).toBeGreaterThan(2700);expect(least).toBeGreaterThan(1)
  })
  test('water carries nobody: it stays above',()=>{const p=up(world({sea:(x,z)=>z>100}),20);run(p,14,{down:1});expect(p.air).toBeTrue();expect(p.y).toBeGreaterThan(1)})
  test('at the edge of the map it turns round, whatever the hand says',()=>{
    for(const turn of [0,1,-1]){const p=up(world({edge:[-2000,-2000,2000,2000]}),300);let far=0;run(p,150,{gas:1,turn:turn*.12},()=>far=max(far,abs(p.x),abs(p.z)));expect(far).toBeLessThan(2000)}
  })
})

describe('down',()=>{
  const land=(room,y=60,more)=>{const p=up(room,y,42,more);let touched=null;run(p,40,()=>p.air?{down:1}:{gas:p.speed>.5?-1:0,hand:true},()=>{if(!p.air&&!touched)touched={z:p.z,sink:p.touch,speed:p.speed,nose:p.pitch}});return {p,touched}}
  test('a soft touch with the nose up, and it stops within 90 metres',()=>{
    const {p,touched}=land(world());expect(touched).not.toBeNull();expect(touched.sink).toBeLessThan(1);expect(touched.speed).toBeLessThan(33);expect(touched.nose).toBeLessThan(0)
    expect(p.z-touched.z).toBeLessThan(90);expect(abs(p.speed)).toBeLessThan(.6);expect(p.y).toBeCloseTo(0,1)
  })
  test('on a road of sixteen metres between houses it lands, in a lane of nine it does not',()=>{
    const road=wide=>world({things:[[-60,0,-wide/2,3000,8],[wide/2,0,60,3000,8]]})
    const a=land(road(16),30,{z:200});expect(a.touched).not.toBeNull();expect(abs(a.p.x)).toBeLessThan(.5)
    const b=land(road(9),30,{z:200});expect(b.touched).toBeNull();expect(b.p.y).toBeGreaterThan(8);expect(b.p.free).toBeFalse()
  })
  test('and from there it leaves again',()=>{const {p}=land(world());run(p,12,{gas:1,up:1});expect(p.air).toBeTrue();expect(p.y).toBeGreaterThan(20)})
})
test('one gets off beside the cabin, and the cars see it only when it is low',()=>{
  const p=flyer({x:10,z:20,yaw:PI/2},world()),[left]=p.doors(.3);expect(left.z).toBeLessThan(19.2);expect(abs(left.x-11)).toBeLessThan(.01)
  expect(p.seen().length).toBeGreaterThan(4);expect(up(world(),80).step(.1,{}).seen()).toEqual([])
})
test('its propeller works harder with the gas open and stands still when nobody is there',()=>{const p=flyer({},world());run(p,3,{gas:1});const full=p.thrust;run(p,6,{hand:true});expect(p.thrust).toBeLessThan(full*.4);for(let i=0;i<900;i++)p.rest(1/60);expect(p.thrust).toBeLessThan(.01);expect(tan(0)).toBe(0)})
