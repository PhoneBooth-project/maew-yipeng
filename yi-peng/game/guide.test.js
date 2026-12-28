import {describe,expect,test} from 'bun:test'
import {existsSync} from 'node:fs'
import {read} from './bare-city.js'
import {rehearsal} from './guide-check.js'
import {RUN} from './guide.js'

// In the real city: the real houses, walls and streets, and six hundred cars.
const {places}=read('city/places.json'),place=id=>places.find(p=>p.id===id),game=await rehearsal({cars:600}),{guide,kitten,traffic}=game,fps=60
const until=(done,seconds)=>{let t=0;while(!done()&&t<seconds){game.frame(1/fps);t+=1/fps}return t}
const near=(p,far=2)=>Math.hypot(kitten.position.x-p[0],kitten.position.z-p[1])<far
for(let i=0;i<60;i++)game.frame()

describe('on foot',()=>{
  test('it leads from the market to the shrine of King Mangrai, by itself, and says that it is there',()=>{
    game.put(458.8,35.6);expect(guide.go(place('mangraishrine'),'walk')).toBeTrue();expect(guide.leads).toBeTrue()
    const {metres}=guide.left(),t=until(()=>!guide.on,120);expect(near(place('mangraishrine').door)).toBeTrue();expect(game.said).toBe('there');expect(t).toBeLessThan(metres/RUN*1.25+6);expect(guide.counts.hops).toBe(0)
  })
  test('faster by four takes a third of the time or less',()=>{
    game.put(458.8,35.6);guide.pace=1;guide.go(place('mangraishrine'),'walk');const slow=until(()=>!guide.on,120)
    game.put(458.8,35.6);guide.pace=4;guide.go(place('mangraishrine'),'walk');const fast=until(()=>!guide.on,120);guide.pace=1;expect(fast).toBeLessThan(slow/2.8);expect(near(place('mangraishrine').door)).toBeTrue()
    expect([guide.faster(),guide.faster(),guide.faster()]).toEqual([2,4,1])
  })
  test('the player takes over at once, sees the way all the same, and gives back later from somewhere else',()=>{
    game.put(458.8,35.6);guide.go(place('mangraishrine'),'walk');until(()=>false,3);guide.pause()
    const {x,z}=kitten.position;until(()=>false,1);expect(Math.hypot(kitten.position.x-x,kitten.position.z-z)).toBeLessThan(.6);expect(guide.leads).toBeFalse();expect(guide.paused).toBeTrue()
    expect(guide.turn().metres).toBeGreaterThan(5);expect(guide.route().points.length).toBeGreaterThan(5)
    game.put(300,20);until(()=>false,4);expect(guide.left().metres).toBeLessThan(170)
    guide.resume();expect(guide.leads).toBeTrue();until(()=>!guide.on,60);expect(near(place('mangraishrine').door)).toBeTrue()
  })
  test('put down in the middle of a block, or pushed off its way, it finds back to a street',()=>{
    game.put(576,555);guide.go(place('phakhao')??place('chetlin'),'walk');until(()=>!guide.on,260);expect(near(place('chetlin').door)).toBeTrue()
    game.put(458.8,35.6);guide.go(place('mangraishrine'),'walk');until(()=>false,5);game.put(470,-60);until(()=>!guide.on,180);expect(near(place('mangraishrine').door)).toBeTrue()
  },20000)
})

describe('any spot of the map',()=>{
  test('in a house or in the moat it goes to the nearest place where one can stand',()=>{
    const {collision,geo}=game.bare,h=collision.polygons.find(h=>h.box.minX>380&&h.box.maxX<480&&h.box.minZ>-160&&h.box.maxZ<-40),x=(h.box.minX+h.box.maxX)/2,z=(h.box.minZ+h.box.maxZ)/2
    for(const at of [[x,z],[777,-300]]){const [u,v]=guide.stand(at);expect(geo.isWater(u,v)).toBeFalse();expect(collision.pushOut({x:u,y:0,z:v},.4).distanceTo({x:u,y:0,z:v})).toBeLessThan(.02);expect(Math.hypot(u-at[0],v-at[1])).toBeLessThan(45)}
    game.put(404,-60);expect(guide.go({id:null,n:'ตรงนี้',door:[x,z],kerb:null},'walk')).toBeTrue();until(()=>!guide.on,60);expect(near(guide.stand([x,z]),1.5)).toBeTrue();expect(guide.counts.hops).toBe(0)
  })
  test('a very long way can be cut short',()=>{
    const jumps=[];game.jump=(goal,kerb)=>jumps.push([goal.id,kerb]);game.put(404,-60);guide.go(place('doisuthep'),'walk');expect(guide.left().metres).toBeGreaterThan(9000);guide.arrive()
    expect(guide.on).toBeFalse();expect(jumps).toEqual([['doisuthep',null]]);expect(game.said).toBe('there');game.said=null
  })
})

describe('in a car',()=>{
  test('the tuk-tuk comes, takes them there and stops at the kerb, they get off and walk to the door',()=>{
    const p=place('duangdi');game.put(404,-60);guide.pace=1;expect(guide.go(p,'car')).toBeTrue();expect(guide.job.legs.map(l=>l.do)).toEqual(['walk','call','drive','off','walk'])
    const seen=new Set();let fast=0,shoulder=0;const t=until(()=>{if(guide.stage)seen.add(guide.stage);const c=traffic.mine;if(c){fast=Math.max(fast,c.speed);if(guide.stage==='drive'&&guide.job.legs[guide.job.i].path){const l=guide.job.legs[guide.job.i];if(l.path.length-l.d<1.5)shoulder=Math.hypot(c.x-p.kerb[0],c.z-p.kerb[1])}}return !guide.on},400)
    expect([...seen]).toEqual(['walk','call','drive','off']);expect(near(p.door)).toBeTrue();expect(game.mode).toBe('walk');expect(fast).toBeGreaterThan(6);expect(fast).toBeLessThan(13);expect(shoulder).toBeLessThan(3.5);expect(t).toBeLessThan(300)
  },30000)
  // The old stop-at-red and queue-wait expectations deliberately change: a ride
  // now flies over both. It must stay guided and moving while the player sways.
  test('flies over a red line without stopping and never crosses it at road level',()=>{
    game.put(404,-60);until(()=>false,1);guide.go(place('siphum'),'car',{until:'kerb'});until(()=>guide.stage==='drive'&&guide.leg?.path&&guide.leg.d>25&&traffic.mine?.speed>5,90)
    const l=guide.leg,car=traffic.mine,i=l.path.s.findIndex(s=>s>l.d+45),x=l.path.x[i],z=l.path.z[i],n=Math.hypot(l.path.x[i+1]-l.path.x[i-1],l.path.z[i+1]-l.path.z[i-1]),ux=(l.path.x[i+1]-l.path.x[i-1])/n,uz=(l.path.z[i+1]-l.path.z[i-1])/n
    const {crossings,lights}=traffic,past=()=>(car.x-x)*ux+(car.z-z)*uz
    traffic.crossings={found:[{node:{id:1},x,z}],arms:[{signal:0,edge:{id:1},ux,uz,half:3,one:true,back:2}]};traffic.lights={halt:()=>2}
    let slow=Infinity,low=Infinity
    try{
      until(()=>{slow=Math.min(slow,car.speed);if(Math.abs(past()+2)<2)low=Math.min(low,car.height);return past()>9},20)
      expect(past()).toBeGreaterThan(9);expect(slow).toBeGreaterThanOrEqual(2.4);expect(low).toBeGreaterThan(2.5);expect(guide.red).toBeFalse()
    }finally{Object.assign(traffic,{crossings,lights});guide.stop()}
  },30000)
  test('keeps the same vehicle and goes over a stopped car without waiting or reversing',()=>{
    game.put(404,-60);until(()=>false,1)
    guide.go(place('siphum'),'car',{until:'kerb'});until(()=>guide.stage==='drive'&&traffic.mine?.speed>5,90);const car=traffic.mine;expect(car.kind).toBe('tuktuk')
    guide.stop();expect(guide.go(place('phabong'),'car',{until:'kerb'})).toBeTrue();expect(guide.job.legs.map(l=>l.do)).toEqual(['drive'])
    until(()=>guide.leg?.path&&guide.leg.d>40,60)
    const l=guide.leg,i=l.path.s.findIndex(s=>s>l.d+24),x=l.path.x[i],z=l.path.z[i],was=traffic.nearestVehicle,pose=traffic.pose,at=l.d
    traffic.nearestVehicle=(a,b,r)=>Math.hypot(a-x,b-z)<r+1.2?{index:-7,distance:0,kind:'car'}:was(a,b,r);traffic.pose=k=>k===-7?{x,z,y:0,hx:0,hz:1,speed:0,kind:'car',length:4.6,high:1.6}:pose(k)
    let low=Infinity,minSpeed=Infinity,back=0,previous=l.d
    try{
      until(()=>{minSpeed=Math.min(minSpeed,car.speed);back=Math.max(back,previous-l.d);previous=l.d;if(Math.hypot(car.x-x,car.z-z)<2)low=Math.min(low,car.y);return l.d>at+35},15)
      expect(l.d).toBeGreaterThan(at+35);expect(minSpeed).toBeGreaterThanOrEqual(2.4);expect(back).toBe(0);expect(low).toBeGreaterThan(1.6);expect(traffic.mine).toBe(car)
    }finally{traffic.nearestVehicle=was;traffic.pose=pose;guide.stop()}
  },30000)
})

describe('the places',()=>{
  test('every one has a door that is free and a kerb on a street, a name, and a source for what is said',()=>{
    const {collision,geo}=game.bare,cars=game.nets.wheels(),foot=game.nets.feet()
    expect(places.length).toBeGreaterThan(44);expect(new Set(places.map(p=>p.id)).size).toBe(places.length)
    for(const p of places){
      const [x,z]=p.door,y=collision.floorHeight(x,z,geo.groundAt(x,z)+40)?.y??0,movers=collision.movers;collision.movers=null
      expect(p.n.length,p.id).toBeGreaterThan(4);expect(p.n+(p.fact??''),p.id).not.toMatch(/แมว|ผม|ครับ/)
      const q=collision.pushOut({x,y,z},.24);collision.movers=movers;expect(Math.hypot(q.x-x,q.z-z),p.id+' door').toBeLessThan(.06);expect(geo.isWater(x,z),p.id).toBeFalse()
      const [kx,kz,yaw]=p.kerb,s=cars.near(kx,kz,8).filter(s=>cars.ux[s.edge]*Math.sin(yaw)+cars.uz[s.edge]*Math.cos(yaw)>.7);expect(s.length,p.id+' kerb').toBeGreaterThan(0)
      expect(foot.near(...(p.tail?.[0]??p.door),6).length,p.id+' street').toBeGreaterThan(0)
      if(p.fact&&p.id!=='sea')expect(p.src,p.id).toMatch(/^https:\/\//)
      if(p.zone)expect(existsSync(new URL('../zones/'+p.zone,import.meta.url)),p.id).toBeTrue()
    }
  })
})
