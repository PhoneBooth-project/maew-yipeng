import {expect,test} from 'bun:test'
import {rideTune,umbrellaRoom} from './ride-tune.js'
import {rail} from './rail.js'
import {guide} from './guide.js'
import {network} from './route.js'
import words from './texts.th.json'

const room={floor:()=>0,top:()=>0,aside:p=>p}
const car=()=>({kind:'tuktuk',x:0,y:0,z:0,yaw:0,lamps:0})
const path=length=>({x:[0,0],z:[0,length],s:[0,length],length})
function fixture(store){
  const sounds=[],said=[],audio=Object.fromEntries(['rideNote','ridePhrase','rideUmbrella','rideLeap','rideFold'].map(name=>[name,(...args)=>sounds.push([name,...args])]))
  const song=rideTune({audio,words:words.tune,say:(...args)=>said.push(args),store})
  return {song,sounds,said}
}
function probe(length=650){return {car:car(),path:path(length),length,d:0,off:0,h:0,low:0,v:17,pad:0,said:null,touched:-1,high:()=>0}}
function catchPhrase(thread,id){
  const p=thread.tune.phrases[id]
  for(let i=p.first;i<=p.last;i++){
    const n=thread.tune.notes[i];Object.assign(thread,{d:n.d,off:n.off,h:n.high});thread.afterTuneStep()
  }
  thread.d=p.to+.01;thread.afterTuneStep()
}

test('starts at level zero, scores once, resumes the unfinished phrase, and stores a best',()=>{
  const values=new Map(),store={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},f=fixture(store),thread=probe()
  f.song.start(thread)
  expect(thread.tune.level).toBe(0);expect(thread.tune.song).toBe(0)
  expect(thread.tune.pads.filter(p=>p.row===0)).toHaveLength(3)
  expect(thread.tune.notes.every(n=>n.high===1.1)).toBe(true)
  expect(f.song.goal).toBe(`${words.tune.goal} 0/7`)
  catchPhrase(thread,0);catchPhrase(thread,1)
  const catches=thread.takeTuneCollected()
  expect(catches.length).toBeGreaterThan(8);expect(thread.takeTuneCollected()).toEqual([])
  expect(f.sounds.filter(s=>s[0]==='rideNote')).toHaveLength(catches.length)
  expect(f.song.count).toBe(2);expect(thread.tune.score).toBe(2)
  expect(f.said.filter(s=>s[0]===words.tune.whole)).toHaveLength(2)
  expect(thread.tune.bursts).toEqual([{kind:'phrase',id:0},{kind:'phrase',id:1}])
  f.song.finish();f.song.finish()
  expect(thread.tune).toBeNull();expect(thread.pads).toBeNull();expect(thread.afterTuneStep).toBeNull()
  expect(f.song.song).toBe(2);expect(f.song.level).toBe(1);expect(f.song.best).toBe(1)
  expect(values.get('yi-peng-tune-best')).toBe('1')
  expect(f.said.at(-1)[0]).toBe(words.tune.best.replace('{n}',100))
  const next=probe();f.song.start(next)
  expect(next.tune.song).toBe(2);expect(next.tune.level).toBe(1)
  const fresh=fixture(store).song
  expect(fresh.best).toBe(1);expect(fresh.level).toBe(0)
})

test('idle completed phrases lower difficulty; short and abandoned phrases cannot earn a best',()=>{
  const {song}=fixture({getItem(){throw Error('private')},setItem(){throw Error('full')}}),a=probe()
  song.start(a);catchPhrase(a,0);song.finish()
  expect(song.level).toBe(0);expect(song.best).toBe(0)
  const b=probe();song.start(b);catchPhrase(b,0);catchPhrase(b,1);song.finish()
  expect(song.level).toBe(1);expect(song.best).toBe(1)
  const c=probe();song.start(c);c.d=c.tune.phrases[1].to+1;c.afterTuneStep();song.finish()
  expect(song.level).toBe(0);expect(song.best).toBe(1)
  const tiny=probe(70);song.start(tiny);expect(tiny.tune.notes).toEqual([]);expect(song.goal).toBe('')
  song.finish();const other=probe();other.car.kind='boat';song.start(other);expect(song.rail).toBeNull();expect(other.tune).toBeUndefined()
})

test('each umbrella sounds, only a complete row earns a star, and visual events queue',()=>{
  const {song,sounds,said}=fixture(),thread=probe();song.start(thread)
  const row=thread.tune.pads.filter(p=>p.row===0)
  for(let i=0;i<row.length;i++){
    Object.assign(thread,{touched:i,said:row[i].last?'leap':'bounce'});thread.afterTuneStep()
  }
  expect(song.count).toBe(1);expect(sounds.map(s=>s[0])).toEqual(['rideUmbrella','rideUmbrella','rideUmbrella','rideLeap'])
  expect(said.at(-1)[0]).toBe(words.tune.bounced)
  expect(thread.takeTuneEvents().map(e=>e.touched)).toEqual([0,1,2]);expect(thread.takeTuneEvents()).toEqual([])
  Object.assign(thread,{touched:3,said:'broke'});thread.afterTuneStep()
  expect(sounds.at(-1)[0]).toBe('rideFold');expect(song.count).toBe(1)
})

test('scores every physics substep, even when several notes pass between render frames',()=>{
  const {song,sounds}=fixture(),thread=rail(path(650),car(),room,{sway:2.5,speed:17})
  song.start(thread,()=>false)
  // Each note is passed in a long step, with the hand on its side throughout.
  while(thread.d<115){const note=thread.tune.notes.find(n=>n.d>=thread.d-1.9);thread.step(.5,{sway:(note?.off??0)/2.5})}
  expect(sounds.filter(s=>s[0]==='rideNote').length).toBeGreaterThan(4)
  expect(thread.takeTuneCollected().length).toBeGreaterThan(4)
})

test('guide attaches before its first step and retires on pause, replacement, arrival and stop',()=>{
  const net=network([{p:[[0,0],[0,700]],k:'residential',half:4,lanes:1,one:false,price:1}]),c=car(),{song}=fixture(),events=[]
  const g=guide({world:{movers:null,nearbyPolygons:()=>[],floorHeight:()=>({y:0})},room,
    traffic:{mine:c,count:0,own:[],nearestVehicle:()=>null},nets:{feet:()=>net,wheels:()=>net},
    act:{at:()=>c,seated:()=>true,rail:r=>{events.push(r);song.start(r,()=>true)}}})
  const goal={id:'end',door:[0,650],kerb:[0,650,0]}
  const start=()=>{g.go(goal,'car',{until:'kerb'});g.drive(1/60,c);expect(song.rail).toBe(g.leg.rail);expect(g.leg.rail.maxSway).toBe(2.5);expect(g.leg.rail.tune).toBeTruthy();return g.leg.rail}
  let old=start();g.pause();expect(old.tune).toBeNull();expect(events.at(-1)).toBeNull()
  g.resume();g.drive(1/60,c);expect(song.rail).not.toBe(old)
  old=song.rail;start();expect(old.tune).toBeNull()
  g.arrive();expect(song.rail).toBeNull()
  start();g.stop();expect(song.rail).toBeNull()
  start();for(let i=0;i<2000&&g.on;i++)g.drive(.05,c)
  expect(g.on).toBe(false);expect(song.rail).toBeNull();expect(events.at(-1)).toBeNull()
})

test('umbrellas avoid bends, mixed roofs and signals; a level roof can carry floating pads',()=>{
  const thread=probe(650)
  expect(umbrellaRoom(thread)(100,180)).toBe(true)
  expect(umbrellaRoom(thread,{found:[{x:0,z:150}]})(100,180)).toBe(false)
  thread.high=d=>d<140?0:6
  expect(umbrellaRoom(thread)(100,180)).toBe(false)
  thread.high=()=>6
  expect(umbrellaRoom(thread)(100,180)).toBe(true)
  const {song}=fixture();song.start(thread,umbrellaRoom(thread))
  expect(thread.tune.pads.length).toBeGreaterThan(0)
  expect(thread.tune.pads.every(p=>p.air&&p.top===6.35)).toBe(true)
  thread.path={x:[0,0,200],z:[0,150,150],s:[0,150,350],length:350}
  expect(umbrellaRoom(thread)(100,180)).toBe(false)
})
