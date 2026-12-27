import {describe,expect,test} from 'bun:test'
import {cleanName,createRoom,REFUSED} from './room.js'
import {decodeServer,encodeClient} from './wire.js'

const pose=(x=0,z=0)=>({x,y:0,z,yaw:0,speed:0,clip:0,who:0,ride:0})
const hello=(name='Mali',room='')=>({hello:{version:1,name,coat:2,room}})
const move=(seq,x=0,z=0)=>encodeClient({move:{seq,ms:seq,pose:pose(x,z)}})

function guest(world,frame=hello()){
  const frames=[]
  let closed=0
  const send=bytes=>frames.push(decodeServer(bytes))
  send.close=()=>closed++
  const id=world.join(send,frame)
  return {id,frames,send,get closed(){return closed}}
}

describe('names',()=>{
  test('removes invisible controls, bounds marks, and counts code points',()=>{
    expect(cleanName('\u0000A\u202eB\u200dC\u2060D',9)).toBe('ABCD')
    expect(cleanName('a\u034f\ufe0f\u2028b',9)).toBe('ab')
    expect(cleanName('a\u0301\u0302\u0303b',9)).toBe('a\u0301\u0302b')
    expect([...cleanName('🐈'.repeat(30),9)]).toHaveLength(24)
    expect(cleanName('\u200b\u0000',17)).toBe('17')
  })
})

describe('rooms',()=>{
  test('welcomes a player, announces joins, emotes and leaves only in one room',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('Dao')),other=guest(world,hello('Else','quiet'))
    expect(a.frames[0].welcome.players).toEqual([])
    expect(b.frames[0].welcome.players).toEqual([{id:a.id,name:'Mali',coat:2}])
    expect(a.frames.at(-1)).toEqual({joined:{id:b.id,name:'Dao',coat:2}})
    a.frames.length=b.frames.length=other.frames.length=0
    world.receive(a.id,encodeClient({emote:{kind:6}}))
    expect(b.frames).toEqual([{said:{id:a.id,kind:6}}])
    expect(other.frames).toEqual([])
    world.leave(a.id)
    expect(b.frames.at(-1)).toEqual({left:{id:a.id}})
  })

  test('refuses invalid, ninth, and full rooms with distinct reasons',()=>{
    const rooms=createRoom({maxRooms:1,maxPlayers:1})
    const bad=guest(rooms,hello('Bad','UPPER'))
    expect(bad.id).toBeNull();expect(bad.frames[0]).toEqual({refused:{reason:REFUSED.ROOM}});expect(bad.closed).toBe(1)
    const one=guest(rooms,hello('One','one'))
    expect(one.id).toBeNumber()
    const full=guest(rooms,hello('Two','one'))
    expect(full.frames[0]).toEqual({refused:{reason:REFUSED.FULL}})
    const ninth=guest(rooms,hello('Nine','two'))
    expect(ninth.frames[0]).toEqual({refused:{reason:REFUSED.ROOMS}})
  })
})

describe('movement',()=>{
  test('sends nearby changes and refreshes, with far players in spots',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('B')),far=guest(world,hello('Far'))
    a.frames.length=b.frames.length=far.frames.length=0
    world.receive(a.id,move(1,0,0));world.receive(b.id,move(1,1200,0));world.receive(far.id,move(1,50000,0))
    world.tick(0)
    expect(a.frames.find(f=>f.snapshot)?.snapshot.players).toEqual([{id:b.id,pose:pose(1200,0)}])
    expect(a.frames.some(f=>f.spots?.players.some(p=>p.id===far.id&&p.x===500))).toBe(true)
    a.frames.length=0
    world.tick(70)
    expect(a.frames).toEqual([])
    world.receive(b.id,move(2,1300,0));world.tick(140)
    expect(a.frames[0].snapshot.players[0].pose.x).toBe(1300)
    a.frames.length=0;world.tick(1141)
    expect(a.frames.find(f=>f.snapshot)?.snapshot.players[0].id).toBe(b.id)
    expect(a.frames.find(f=>f.spots)?.spots.players[0].id).toBe(far.id)
  })

  test('allows fifteen immediate moves and ignores the next',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('B'))
    for(let i=1;i<=16;i++)world.receive(a.id,move(i,i*100,0))
    world.receive(b.id,move(1,0,0));b.frames.length=0
    world.tick(0)
    expect(b.frames[0].snapshot.players[0].pose.x).toBe(1500)
  })

  test('keeps the snapshot deadline anchored when ticks are late',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('B'))
    a.frames.length=0;b.frames.length=0
    for(let at=0,seq=1;at<1000;at+=34,seq++){
      world.receive(a.id,move(seq,seq,0));world.receive(b.id,move(seq,0,0));world.tick(at)
    }
    const snapshots=b.frames.filter(frame=>frame.snapshot).length
    expect(snapshots).toBeGreaterThanOrEqual(14)
    expect(snapshots).toBeLessThanOrEqual(15)
  })

  test('a duplicate stationary pose refreshes only after a second',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('B'))
    world.receive(a.id,move(1,100,0));world.receive(b.id,move(1,0,0));b.frames.length=0;world.tick(0)
    expect(b.frames.filter(frame=>frame.snapshot)).toHaveLength(1)
    b.frames.length=0;world.tick(500);world.receive(a.id,move(2,100,0));world.tick(570)
    expect(b.frames.filter(frame=>frame.snapshot)).toHaveLength(0)
    world.tick(1001)
    expect(b.frames.filter(frame=>frame.snapshot)).toHaveLength(1)
  })

  test('rejects out-of-range poses and old sequences',()=>{
    const world=createRoom(),a=guest(world),b=guest(world,hello('B'))
    world.receive(a.id,move(2,100,0));world.receive(a.id,move(1,200,0));world.receive(a.id,move(3,6000001,0))
    world.receive(b.id,move(1,0,0));b.frames.length=0;world.tick(0)
    expect(b.frames[0].snapshot.players[0].pose.x).toBe(100)
  })
})

describe('limits',()=>{
  test('echoes ping with server time, closes flooding and silence',()=>{
    const world=createRoom(),a=guest(world)
    a.frames.length=0;world.tick(321)
    world.receive(a.id,encodeClient({ping:{ms:123}}))
    expect(a.frames[0]).toEqual({pong:{ms:123,serverMs:321}})
    for(let i=0;i<36;i++)world.receive(a.id,encodeClient({ping:{ms:i}}))
    expect(a.closed).toBe(1);expect(world.status().players).toBe(0)
    const quiet=guest(world)
    world.tick(45321)
    expect(quiet.closed).toBe(1)
  })

  test('closes an oversized message and never throws on random bytes',()=>{
    const world=createRoom(),large=guest(world)
    expect(()=>world.receive(large.id,new Uint8Array(513))).not.toThrow()
    expect(large.closed).toBe(1)
    const random=guest(world)
    expect(()=>{
      for(let i=0;i<200;i++){
        world.tick(i*40)
        const bytes=crypto.getRandomValues(new Uint8Array(1+i%31))
        bytes[0]=0 // Field zero makes even a chance valid payload malformed.
        expect(world.receive(random.id,bytes)).toBe(false)
      }
      expect(random.closed).toBe(0)
      world.receive(random.id,crypto.getRandomValues(new Uint8Array(10000)))
      expect(random.closed).toBe(1)
    }).not.toThrow()
  })
})
