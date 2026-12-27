import {expect,test} from 'bun:test'
import {online,toWire} from './online.js'
import {decodeClient,encodeServer} from '../net/wire.js'
import text from './texts.th.json'

const words=text.online
const guest={id:2,name:'ไส้อั่ว',coat:1}
const pose=(x=0,speed=1.6)=>({x,y:.035,z:61.15,yaw:-Math.PI/2,speed,clip:speed?2:0,who:0,ride:0})
const snapshot=(ms,p)=>({snapshot:{ms,players:[{id:2,pose:toWire(p)}]}})

function walk(probe){
  const links=[],sent=[],counts=[],me=pose(800,0),doc=new EventTarget()
  let now=0
  function dial(url,callbacks){
    const link={...callbacks,send:bytes=>sent.push(bytes)}
    links.push(link)
    return {send:link.send,close:()=>{link.closed=true}}
  }
  const client=online({url:'ws://test',me:()=>me,words,dial,doc,probe,clock:()=>now,on:{count:s=>counts.push(s)}})
  const feed=frame=>links.at(-1).frame(encodeServer(frame))
  function welcome(players=[guest]){
    links.at(-1).open()
    feed({welcome:{id:1,rate:15,players}})
  }
  client.start()
  return {client,me,doc,links,sent,counts,feed,welcome,
    tick(t){now=t;client.update()},
    hide(hidden){doc.hidden=hidden;doc.dispatchEvent(new Event('visibilitychange'))}
  }
}

test('15 moves a second when walking, one sign of life when resting',()=>{
  const {me,welcome,tick,sent,feed}=walk()
  welcome([])
  const measure=walking=>{
    sent.length=0
    me.speed=walking?1.6:0
    me.clip=walking?2:0
    for(let i=1;i<=3600;i++){
      if(walking)me.x+=1.6/60
      const now=(walking?0:60000)+i*1000/60
      tick(now)
      if(i%240===0)feed({pong:{ms:now,serverMs:now}})
    }
    return {bytes:sent.reduce((n,b)=>n+b.length,0)/60,moves:sent.filter(b=>decodeClient(b).move).length}
  }
  const moving=measure(true),still=measure(false)
  console.log('60 seconds each, protobuf sent',JSON.stringify({moving,still}))
  expect(moving.bytes).toBeLessThan(600)
  expect(still.bytes).toBeLessThan(60)
  expect(moving.moves).toBeGreaterThan(890)
  expect(moving.moves).toBeLessThanOrEqual(900)
  expect(still.moves).toBeLessThanOrEqual(61)
})

test('120 ms behind the room, with 80 ms delay and ±40 ms jitter in the transport',()=>{
  const {client,welcome,tick,feed}=walk()
  welcome()
  let seed=72
  const events=[]
  function deliver(at,frame){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    events.push({at:at+40+80*seed/2**32,frame})
  }
  const truth=ms=>800+1.6*ms/1000
  deliver(80,{pong:{ms:0,serverMs:80}})
  for(let i=0;i<300;i++){
    const ms=Math.round(i*1000/15)
    deliver(ms,snapshot(ms,pose(truth(ms))))
  }
  for(let ms=4000;ms<20000;ms+=4000)deliver(ms+80,{pong:{ms,serverMs:ms+80}})
  events.sort((a,b)=>a.at-b.at)
  let error=0,jump=0,last
  for(let i=0;i<1200;i++){
    const now=i*1000/60
    while(events.length&&events[0].at<=now){
      const e=events.shift()
      tick(e.at);feed(e.frame)
    }
    tick(now)
    if(!client.near.length||now<120)continue
    const {x}=client.near[0]
    error=Math.max(error,Math.abs(x-truth(now-120)))
    if(last!==undefined)jump=Math.max(jump,Math.abs(x-last))
    last=x
  }
  console.log('Maximum path error and frame step in cm',error*100,jump*100)
  expect(last).toBeGreaterThan(831)
  expect(error).toBeLessThan(.12)
  expect(jump).toBeLessThan(.15)
})

test('interpolates across north, coasts for 250 ms, then stands and snaps long trips',()=>{
  const {client,welcome,tick,feed}=walk()
  welcome()
  feed(snapshot(0,{...pose(0),yaw:-.1}))
  tick(100)
  feed(snapshot(100,{...pose(.16),yaw:.1}))
  tick(170)
  const p=client.near[0]
  expect(p.x).toBeCloseTo(.08)
  expect(Math.sin(p.yaw)).toBeCloseTo(0)
  tick(470);expect(p.x).toBeCloseTo(.56)
  tick(700);expect(p.x).toBeCloseTo(.56);expect(p.speed).toBe(0);expect(p.clip).toBe(0)
  feed(snapshot(700,pose(100)))
  tick(701);expect(p.x).toBe(100)
})

test('far dots share the roster, never create a second walker and leave with their owner',()=>{
  const {client,welcome,tick,feed,counts,sent}=walk()
  welcome()
  expect(counts.at(-1)).toBe('มีเพื่อนอยู่ 1 คน')
  feed({spots:{players:[{id:2,x:-6780,z:-1840}]}})
  tick(1)
  expect(client.players[0].x).toBe(-6780)
  expect(client.near).toHaveLength(0)
  feed(snapshot(10,{...pose(22),who:1,ride:1,drone:{x:30,y:40,z:60,yaw:1}}))
  feed({said:{id:2,kind:0}})
  tick(10)
  expect(client.near[0]).toMatchObject({emote:0,who:1,ride:1,drone:{x:30,y:40,z:60}})
  expect(client.players).toHaveLength(1)
  tick(3010);expect(client.near[0].emote).toBeNull()
  client.emote(6);client.emote('text')
  expect(decodeClient(sent.at(-1))).toEqual({emote:{kind:6}})
  feed({left:{id:2}});tick(3020)
  expect(client.players).toHaveLength(0)
  expect(counts.at(-1)).toBe('')
})

test('rests while hidden, retries at 1, 2, 4 ... 30 seconds and ignores stale sockets',()=>{
  const {client,welcome,tick,feed,links,hide}=walk()
  welcome()
  feed(snapshot(0,pose(1)));tick(1)
  expect(client.near).toHaveLength(1)
  let t=1
  for(const delay of [1,2,4,8,16,30,30]){
    const n=links.length
    links.at(-1).close()
    t+=delay*1000
    tick(t-1);expect(links).toHaveLength(n)
    tick(t);expect(links).toHaveLength(n+1)
  }
  welcome();feed(snapshot(t,pose(2)));tick(t+1)
  links[0].close()
  links[0].frame(encodeServer({joined:{id:3,name:'old'}}))
  expect(client.count).toBe(1)
  expect(client.near).toHaveLength(1)
  hide(true);tick(t+40000)
  expect(client.count).toBe(0)
  expect(links.at(-1).closed).toBe(true)
  hide(false);welcome()
  expect(client.count).toBe(1)
  client.close()
})

test('the only player words are names and the eight fixed greetings',()=>{
  expect(new Set(words.names).size).toBe(24)
  expect(words.coats).toHaveLength(8)
  expect(words.emotes).toHaveLength(8)
  expect(JSON.stringify(words)).not.toMatch(/ครับ|ผม/)
})

test('detects a silent socket and rejoins during a long backoff without duplicate walkers',async()=>{
  let ready=false
  const {welcome,tick,links,client,feed}=walk(async()=>ready)
  welcome();feed(snapshot(0,pose(1)))
  tick(7900);feed(snapshot(7900,pose(4)))
  tick(8100)
  expect(links[0].closed).toBe(true)
  for(const t of [9100,11100,15100,20100,23100,28100,33100,38100,39100]){
    tick(t)
    await Promise.resolve()
  }
  expect(links).toHaveLength(1)
  ready=true
  tick(44100)
  await Promise.resolve()
  expect(links).toHaveLength(2)
  welcome();feed(snapshot(44100,pose(2)));tick(44101)
  expect(client.near).toHaveLength(1)
  expect(client.near[0].x).toBe(2)
})
