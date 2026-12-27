import {describe,expect,test} from 'bun:test'
import {decodeClient,decodeServer,encodeClient,encodeServer} from './wire.js'

const dir=import.meta.dir,protoc='/opt/homebrew/bin/protoc'
const run=(args,input)=>{
  const stdin=typeof input==='string'?new TextEncoder().encode(input):input
  const result=Bun.spawnSync({cmd:[protoc,'--proto_path=.',...args,'yipeng.proto'],cwd:dir,stdin,stdout:'pipe',stderr:'pipe'})
  if(result.exitCode)throw new Error(result.stderr.toString())
  return new Uint8Array(result.stdout)
}
const generated=(type,text)=>run(['--encode=yipeng.v1.'+type],text)
const accepted=(type,bytes)=>run(['--decode=yipeng.v1.'+type],bytes)
const same=(a,b)=>expect([...a]).toEqual([...b])
const bytes=(...parts)=>new Uint8Array(parts.flat(Infinity))
const varint=value=>{
  let n=BigInt(value),out=[]
  while(n>127n){out.push(Number(n&127n)|128);n>>=7n}
  out.push(Number(n));return out
}
const message=(tag,body)=>bytes(tag,varint(body.length),[...body])

const pose={x:79012,y:-34,z:6011,yaw:3072,speed:185,clip:2,who:1,ride:1,
  drone:{x:79020,y:1434,z:6002,yaw:120}}
const poseText=`x: 79012 y: -34 z: 6011 yaw: 3072 speed: 185 clip: CLIP_RUN who: WHO_YAI_SAI ride: RIDE_RED_TRUCK
  drone { x: 79020 y: 1434 z: 6002 yaw: 120 }`
const player={id:7,name:'บัวลอย',coat:5,pose}
const playerText=`id: 7 name: "บัวลอย" coat: 5 pose { ${poseText} }`

const clients=[
  ['hello',{hello:{version:1,name:'ข้าวซอย',coat:3,room:'lantern-1'}},`hello { version: 1 name: "ข้าวซอย" coat: 3 room: "lantern-1" }`],
  ['move',{move:{seq:4294967295,ms:1766790900123,pose}},`move { seq: 4294967295 ms: 1766790900123 pose { ${poseText} } }`],
  ['emote',{emote:{kind:8}},`emote { kind: 8 }`],
  ['ping',{ping:{ms:1766790900456}},`ping { ms: 1766790900456 }`]
]
const servers=[
  ['welcome',{welcome:{id:9,rate:15,players:[player]}},`welcome { id: 9 rate: 15 players { ${playerText} } }`],
  ['joined',{joined:player},`joined { player { ${playerText} } }`],
  ['left',{left:{id:7}},`left { id: 7 }`],
  ['snapshot',{snapshot:{ms:1766790900789,players:[{id:7,pose}]}},`snapshot { ms: 1766790900789 players { id: 7 pose { ${poseText} } } }`],
  ['spots',{spots:{players:[{id:7,x:790,z:60},{id:8,x:-6780,z:-1840}]}},`spots { players { id: 7 x: 790 z: 60 } players { id: 8 x: -6780 z: -1840 } }`],
  ['said',{said:{id:7,kind:4}},`said { id: 7 kind: 4 }`],
  ['pong',{pong:{ms:1766790900456,serverMs:123456}},`pong { ms: 1766790900456 server_ms: 123456 }`],
  ['refused',{refused:{reason:2}},`refused { reason: REFUSAL_TOO_MANY_ROOMS }`]
]

function interoperability(type,cases,encode,decode){
  describe(type+' protobuf interoperability',()=>{
    for(const [name,value,text] of cases)test(name+' travels in both directions',()=>{
      const official=generated(type,text),ours=encode(value)
      // The hand-written bytes use the canonical field order emitted by protoc.
      same(ours,official)
      expect(decode(official)).toEqual(value)
      // protoc parses our bytes and can encode its decoded text without a change.
      same(generated(type,new TextDecoder().decode(accepted(type,ours))),ours)
    })
  })
}
interoperability('ClientFrame',clients,encodeClient,decodeClient)
interoperability('ServerFrame',servers,encodeServer,decodeServer)

test('zero values are explicit after decoding',()=>{
  expect(decodeClient(encodeClient({move:{seq:0,ms:0,pose:{}}}))).toEqual({move:{seq:0,ms:0,
    pose:{x:0,y:0,z:0,yaw:0,speed:0,clip:0,who:0,ride:0}}})
  expect(decodeServer(encodeServer({pong:{}}))).toEqual({pong:{ms:0,serverMs:0}})
})

test('unknown protobuf fields are skipped',()=>{
  const known=encodeClient({emote:{kind:6}})
  const group=[0x2b,0x08,...varint(0xffffffffffffffffn),0x13,0x0d,1,2,3,4,0x14,0x2c]
  const largestField=[0xf8,0xff,0xff,0xff,0x0f,1]
  const withUnknown=bytes([...known],group,largestField)
  expect(decodeClient(withUnknown)).toEqual({emote:{kind:6}})
})

test('empty and nonbinary frames are rejected',()=>{
  for(const value of [new Uint8Array(),new ArrayBuffer(0),new DataView(new ArrayBuffer(0)),null,undefined,
    '',[0x1a,0],{length:2},42]){
    expect(decodeClient(value)).toBeNull()
    expect(decodeServer(value)).toBeNull()
  }
})

test('integer widths are enforced in both directions',()=>{
  const uintOverflow=message(0x1a,bytes(0x08,varint(0x100000000n)))
  const wideOverflow=message(0x22,bytes(0x08,varint(0x20000000000000n)))
  const spot=message(0x0a,bytes(0x10,varint(0x100000000n)))
  expect(decodeClient(uintOverflow)).toBeNull()
  expect(decodeClient(wideOverflow)).toBeNull()
  expect(decodeServer(message(0x2a,spot))).toBeNull()
  expect(()=>encodeClient({emote:{kind:0x100000000}})).toThrow()
  expect(()=>encodeClient({ping:{ms:Number.MAX_SAFE_INTEGER+1}})).toThrow()
  expect(()=>encodeServer({spots:{players:[{id:1,x:0x80000000,z:0}]}})).toThrow()
  expect(()=>encodeServer({spots:{players:[{id:1,x:-0x80000001,z:0}]}})).toThrow()
  const limits={spots:{players:[{id:0xffffffff,x:-0x80000000,z:0x7fffffff}]}}
  expect(decodeServer(encodeServer(limits))).toEqual(limits)
  const safe={ping:{ms:Number.MAX_SAFE_INTEGER}}
  expect(decodeClient(encodeClient(safe))).toEqual(safe)
})

test('malformed tags, groups and varints return null',()=>{
  const tooLargeField=[0x80,0x80,0x80,0x80,0x10,0]
  const uint64Overflow=[0xa0,0x06,...Array(9).fill(0xff),0x02]
  for(const value of [[0],[0x0c],[0x0b],[0x0b,0x14],[0x0e],tooLargeField,uint64Overflow])
    expect(decodeClient(bytes(value))).toBeNull()
})

test('cut and malformed messages return null',()=>{
  for(const [,value] of [...clients,...servers]){
    const client='hello' in value||'move' in value||'emote' in value||'ping' in value
    const bytes=(client?encodeClient:encodeServer)(value),decode=client?decodeClient:decodeServer
    for(let n=1;n<bytes.length;n++)expect(decode(bytes.subarray(0,n))).toBeNull()
  }
  for(const bytes of [new Uint8Array([0]),new Uint8Array([0x0b]),new Uint8Array([0x0a,0x80]),
    new Uint8Array([0x0a,0x02,0x08]),new Uint8Array(11).fill(0x80)]){
    expect(()=>decodeClient(bytes)).not.toThrow()
    expect(decodeClient(bytes)).toBeNull()
  }
})

test('random bytes never throw',()=>{
  let seed=0x51a17
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed}
  for(let n=0;n<10000;n++){
    const bytes=new Uint8Array(random()%80)
    for(let i=0;i<bytes.length;i++)bytes[i]=random()
    expect(()=>decodeClient(bytes)).not.toThrow()
    expect(()=>decodeServer(bytes)).not.toThrow()
  }
})
