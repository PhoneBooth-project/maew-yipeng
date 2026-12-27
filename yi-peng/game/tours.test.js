import {describe,expect,test} from 'bun:test'
import {PerspectiveCamera,Vector3} from 'three'
import {CollisionWorld,pointInPolygon} from './collision.js'
import {conductor,reading,showing,viewpoint} from './tours.js'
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
      expect(Math.hypot(eye.x-target.x,eye.z-target.z),p.id).toBeGreaterThan(8);if(v.bad>1)hidden++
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
