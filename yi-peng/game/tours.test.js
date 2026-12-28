import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Vector3} from 'three'
import {CollisionWorld,pointInPolygon} from './collision.js'
import {conductor,nextRideStops,roaming,reading,showing,viewpoint} from './tours.js'
import {groups,metres,minutes,sentence,source} from './guide-panel.js'
import {bareCity,read} from './bare-city.js'

const words=read('game/texts.th.json').guide,{places}=read('city/places.json')

describe('a tour',()=>{
  const list=['a','b','c'].map((id,i)=>({id,n:id,door:[i*10,0],kerb:[i*10,2,0]}))
  const play=()=>{
    const log=[];let job=null
    const guide={go(p,how,more){log.push('go '+p.id+' '+how);job={goal:p,more};return p.id!=='x'},stop(){job=null},pause(){log.push('pause')},resume(){log.push('resume');return true},get on(){return Boolean(job)},get goal(){return job?.goal??null}}
    const act={show:p=>log.push(p?'show '+p.id:'hide'),hour:h=>log.push('hour '+h),done:t=>log.push('done '+t.id)},tours=conductor({guide,places:list,act})
    return {log,tours,arrive:()=>{const j=job;job=null;return tours.arrived(j.goal,j)}}
  }
  test('goes from stop to stop, shows each for a while and says when it is over',()=>{
    const {log,tours,arrive}=play();tours.start({id:'t',how:'walk',hour:1,stops:['a','b','gone']})
    expect(tours.number).toEqual({i:1,n:2});expect(arrive()).toBeTrue();expect(tours.showing).toBeTrue();for(let i=0;i<60*7;i++)tours.update(1/60)
    expect(tours.number.i).toBe(2);arrive();tours.skip();expect(tours.tour).toBeNull();expect(log.filter(l=>l!=='hide')).toEqual(['hour 1','go a walk','show a','go b walk','show b','done t'])
  })
  test('a round trip begins at the nearest stop; whoever moves during a sight goes on when they like',()=>{
    const {log,tours,arrive}=play();tours.start({id:'r',how:'car',round:true,stops:['a','b','c']},{x:12,z:0});expect(tours.tour.stops).toEqual(['b','c','a'])
    arrive();tours.pause();expect(tours.held).toBeTrue();for(let i=0;i<900;i++)tours.update(1/60);expect(tours.place.id).toBe('b');tours.resume();expect(log.at(-1)).toBe('go c car')
    tours.stop();expect(tours.tour).toBeNull();expect(tours.arrived(list[0],{more:{}})).toBeFalse()
  })
  test('all stops of all tours are places, and every one of them has something to say',()=>{
    expect(words.trips.length).toBeGreaterThanOrEqual(4)
    for(const t of words.trips){expect(t.stops.length).toBeGreaterThan(1);for(const id of t.stops){const p=places.find(p=>p.id===id);expect(p,id).toBeDefined();expect(p.fact,id).toBeString();expect(reading(p)).toBeGreaterThan(5)}}
  })
})

describe('the camera at a sight',()=>{
  const city=bareCity(),{collision,geo}=city
  test('stands outside of every house, over the ground, and looks at the place from in front',()=>{
    let hidden=0
    for(const p of places){
      const v=viewpoint(collision,geo.groundAt,p),{eye,target}=v,y=collision.floorHeight(eye.x,eye.z,eye.y+1)?.y??geo.groundAt(eye.x,eye.z);expect(eye.y,p.id).toBeGreaterThan(y+1.2)
      for(const h of collision.nearbyPolygons(eye.x,eye.z,1))if(pointInPolygon(eye.x,eye.z,h.polygon))expect(eye.y,p.id).toBeGreaterThan(geo.groundAt(eye.x,eye.z)+h.height)
      expect(Math.hypot(eye.x-target.x,eye.z-target.z),p.id).toBeGreaterThan(p.near?p.near*.7:8);if(v.bad>1)hidden++
    }
    expect(hidden).toBeLessThan(5)
  })
  test('goes there and comes back softly, without a jump',()=>{
    const camera=new PerspectiveCamera(54,1.6,.05,3e4),film=showing(camera),was=new Vector3();let most=0
    const frame=()=>{camera.position.set(0,2,-4);camera.lookAt(0,1,0);film.update(1/60)}
    frame();was.copy(camera.position);film.start({eye:{x:20,y:9,z:20},target:{x:40,y:4,z:40}})
    for(let i=0;i<400;i++){if(i===260)film.stop();frame();most=Math.max(most,camera.position.distanceTo(was));was.copy(camera.position);if(i===200)expect(camera.position.distanceTo(new Vector3(20,9,20))).toBeLessThan(4)}
    expect(most).toBeLessThan(1);expect(film.on).toBeFalse();expect(camera.position.toArray()).toEqual([0,2,-4])
  })
})

describe('the words',()=>{
  test('metres as one says them, minutes never none, and the next turn with the name of the street',()=>{
    expect([7,43,128,994,1240].map(m=>metres(m,words))).toEqual(['5 ม.','45 ม.','130 ม.','990 ม.','1.2 กม.']);expect(minutes(4)).toBe(1);expect(minutes(150)).toBe(3)
    expect(sentence({kind:'left',name:'ถนนราชดำเนิน',metres:118},'วัดพระสิงห์',words)).toBe('อีก 120 ม. เลี้ยวซ้ายเข้าถนนราชดำเนิน')
    expect(sentence({kind:'right',name:'',metres:9},'วัดพระสิงห์',words)).toBe('เลี้ยวขวา');expect(sentence({kind:'end',name:'',metres:60},'วัดพระสิงห์',words)).toBe('ตรงไปอีก 60 ม. ถึงวัดพระสิงห์');expect(sentence(null,'',words)).toBe('')
  })
  test('every place stands in one group, and a source is named short',()=>{
    const all=groups(places).flatMap(g=>g.list);expect(all.length).toBe(places.length);for(const g of groups(places))expect(words.groups[g.name],g.name).toBeString()
    expect(source('https://th.wikipedia.org/wiki/วัดพันเตา')).toBe('วิกิพีเดีย');expect(source('https://www.finearts.go.th/chiangmaiarchives/view/1')).toBe('finearts.go.th')
  })
})

describe('a ride without an end',()=>{
  const places=[['a',0,300],['b',0,900],['c',500,900],['d',0,-250],['e',3900,900]].map(([id,x,z])=>({id,kind:'temple',kerb:[x,z,0],door:[x+5,z]})).concat({id:'s',kind:'school',kerb:[0,100,0],door:[0,100]},{id:'m',kind:'mountain',kerb:[0,400,0],door:[0,400]})
  test('goes on ahead rather than back, to every sight in town once, and to no school and no mountain',()=>{
    expect(roaming(places,{x:0,z:0,hx:0,hz:1}).slice(0,3)).toEqual(['a','b','c'])
    expect(roaming(places,{x:0,z:0,hx:0,hz:-1})[0]).toBe('d')
    const all=roaming(places,{x:0,z:0,hx:0,hz:1});expect(new Set(all).size).toBe(all.length);expect(all).not.toContain('s');expect(all).not.toContain('m')
    // Too far for a next stop, but better than none at the start.
    expect(all).not.toContain('e');expect(roaming(places,{x:9000,z:900,hx:0,hz:0})[0]).toBe('e')
  })
  test('on the mountain it stays on the mountain, up to the last village',()=>{
    const real=JSON.parse(readFileSync(new URL('../city/places.json',import.meta.url),'utf8')).places,list=roaming(real,{x:-6400,z:-420,hx:1,hz:0})
    expect(new Set(list)).toEqual(new Set(['viewpoint','phalat','doisuthep','phuphing','doipui','khunchangkhian']));expect(list.at(-1)).toBe('khunchangkhian')
    const town=roaming(real,{x:700,z:0,hx:0,hz:1});expect(town.length).toBeGreaterThan(15);for(const id of ['viewpoint','doisuthep','doipui','doikham','nightsafari'])expect(town).not.toContain(id)
  })
  test('starts at the nearest sight not visited yet, and begins a fresh round after all are seen',()=>{
    const visited=new Set(['a']),pose={x:0,z:0,hx:0,hz:1}
    expect(nextRideStops(places,pose,visited)[0]).toBe('d')
    expect(nextRideStops(places,pose,visited)).not.toContain('a')
    for(const p of places)if(p.kerb)visited.add(p.id)
    expect(nextRideStops(places,pose,visited)[0]).toBe('d')
    expect(visited.size).toBe(0)
    const close=[{id:'behind',kind:'temple',kerb:[0,-20]},{id:'ahead',kind:'temple',kerb:[0,100]}]
    expect(nextRideStops(close,pose,new Set())).toEqual(['behind','ahead'])
  })
  test('has no numbers, skips a place without a way, and begins anew when all have been seen',()=>{
    const log=[],guide={on:false,goal:null,go(p){log.push(p.id);guide.goal=p;guide.on=p.id!=='b';return true},stop(){guide.on=false},pause(){},resume(){}};let done=0
    const c=conductor({guide,places,act:{show(){},done(t){done++;expect(t.roam).toBeTrue()}}})
    c.start({id:'roam',roam:true,how:'car',until:'kerb',stops:['a','b','c']});expect(c.roams).toBeTrue();expect(c.number).toBeNull()
    guide.on=false;expect(c.arrived(guide.goal,{more:{tour:'roam'}})).toBeTrue();for(let i=0;i<400&&log.at(-1)!=='b';i++)c.update(.1)
    for(let i=0;i<12;i++)c.update(.1);expect(log).toEqual(['a','b','c'])
    guide.on=false;c.arrived(guide.goal,{more:{tour:'roam'}});for(let i=0;i<400&&!done;i++)c.update(.1);expect(done).toBe(1);expect(c.roams).toBeFalse()
  })
})
