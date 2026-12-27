const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true})
const MAX_FIELD=0x1fffffff,MAX_UINT32=0xffffffff,MIN_SINT32=-0x80000000,MAX_SINT32=0x7fffffff

export const CLIP={idle:0,walk:1,run:2,jump:3,sit:4,stand:5,wave:6,cheer:7,talk:8,lookup:9,film:10}
export const WHO={cat:0,yaisai:1,yaisri:2}
export const RIDE={nothing:0,redTruck:1,car:2,truck:3,bus:4}
export const REFUSAL={unspecified:0,roomFull:1,tooManyRooms:2,badHello:3}

class Writer{
  constructor(size=128){this.bytes=new Uint8Array(size);this.n=0}
  room(more){
    if(this.n+more<=this.bytes.length)return
    let size=this.bytes.length
    while(size<this.n+more)size*=2
    const next=new Uint8Array(size);next.set(this.bytes);this.bytes=next
  }
  byte(value){this.room(1);this.bytes[this.n++]=value}
  varint(value){
    let n=Number(value)
    if(!Number.isSafeInteger(n)||n<0)throw new RangeError('unsigned integer')
    while(n>127){this.byte(n%128+128);n=Math.floor(n/128)}
    this.byte(n)
  }
  tag(field,wire){this.varint(field*8+wire)}
  uint(field,value=0){
    if(!Number.isInteger(value)||value<0||value>MAX_UINT32)throw new RangeError('uint32')
    if(value){this.tag(field,0);this.varint(value)}
  }
  wide(field,value=0){
    if(!Number.isSafeInteger(value)||value<0)throw new RangeError('uint64')
    if(value){this.tag(field,0);this.varint(value)}
  }
  sint(field,value=0){
    if(!Number.isInteger(value)||value<MIN_SINT32||value>MAX_SINT32)throw new RangeError('sint32')
    if(value){this.tag(field,0);this.varint(((value<<1)^(value>>31))>>>0)}
  }
  string(field,value){
    if(!value)return
    const bytes=encoder.encode(value);this.tag(field,2);this.varint(bytes.length);this.raw(bytes)
  }
  raw(bytes){this.room(bytes.length);this.bytes.set(bytes,this.n);this.n+=bytes.length}
  message(field,value,write){
    if(value==null)return
    this.tag(field,2)
    const lengthAt=this.n
    this.room(5);this.n+=5
    const start=this.n
    write(this,value)
    const length=this.n-start
    let n=length,count=1
    while(n>127){count++;n=Math.floor(n/128)}
    this.bytes.copyWithin(lengthAt+count,start,this.n)
    this.n-=5-count
    n=length
    for(let i=0;i<count;i++){this.bytes[lengthAt+i]=n>127?n%128+128:n;n=Math.floor(n/128)}
  }
  finish(){return this.bytes.slice(0,this.n)}
}

class Reader{
  constructor(bytes){
    if(bytes instanceof Uint8Array)this.bytes=bytes
    else if(bytes instanceof ArrayBuffer)this.bytes=new Uint8Array(bytes)
    else if(ArrayBuffer.isView(bytes))this.bytes=new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    else throw new TypeError('binary frame')
    this.n=0
  }
  get done(){return this.n===this.bytes.length}
  varint(limit=Number.MAX_SAFE_INTEGER){
    let value=0,factor=1
    for(let i=0;i<10;i++){
      if(this.n>=this.bytes.length)throw new RangeError('cut varint')
      const byte=this.bytes[this.n++]
      value+=(byte&127)*factor
      if(!Number.isSafeInteger(value)||value>limit)throw new RangeError('large varint')
      if(byte<128)return value
      factor*=128
    }
    throw new RangeError('long varint')
  }
  skipVarint(){
    for(let i=0;i<10;i++){
      if(this.n>=this.bytes.length)throw new RangeError('cut varint')
      const byte=this.bytes[this.n++]
      if(byte<128){if(i===9&&byte>1)throw new RangeError('large varint');return}
    }
    throw new RangeError('long varint')
  }
  tag(){
    const tag=this.varint(MAX_UINT32),field=Math.floor(tag/8),wire=tag&7
    if(!field||field>MAX_FIELD||wire>5)throw new RangeError('bad tag')
    return [field,wire]
  }
  uint(wire){if(wire!==0)throw new RangeError('bad integer');return this.varint(MAX_UINT32)}
  wide(wire){if(wire!==0)throw new RangeError('bad integer');return this.varint()}
  sint(wire){const n=this.uint(wire);return n&1?-(n+1)/2:n/2}
  string(wire){return decoder.decode(this.data(wire))}
  data(wire){
    if(wire!==2)throw new RangeError('bad bytes')
    const length=this.varint(MAX_UINT32),end=this.n+length
    if(end>this.bytes.length)throw new RangeError('cut bytes')
    const value=this.bytes.subarray(this.n,end);this.n=end;return value
  }
  message(wire,read){const child=new Reader(this.data(wire)),value=read(child);if(!child.done)throw new RangeError('trailing message');return value}
  skip(wire,field){
    if(wire===0){this.skipVarint();return}
    if(wire===1){if(this.n+8>this.bytes.length)throw new RangeError('cut fixed64');this.n+=8;return}
    if(wire===2){this.data(wire);return}
    if(wire===3){
      while(!this.done){
        const [nested,type]=this.tag()
        if(type===4){if(nested!==field)throw new RangeError('wrong group');return}
        this.skip(type,nested)
      }
      throw new RangeError('cut group')
    }
    if(wire===5){if(this.n+4>this.bytes.length)throw new RangeError('cut fixed32');this.n+=4;return}
    throw new RangeError('bad wire')
  }
}

const fields=(reader,handlers)=>{
  while(!reader.done){const [field,wire]=reader.tag(),handler=handlers[field];if(handler)handler(wire);else reader.skip(wire,field)}
}

function writeDrone(w,d){w.sint(1,d.x);w.sint(2,d.y);w.sint(3,d.z);w.uint(4,d.yaw)}
function readDrone(r){
  const d={x:0,y:0,z:0,yaw:0}
  fields(r,{1:w=>d.x=r.sint(w),2:w=>d.y=r.sint(w),3:w=>d.z=r.sint(w),4:w=>d.yaw=r.uint(w)})
  return d
}
function writePose(w,p){
  w.sint(1,p.x);w.sint(2,p.y);w.sint(3,p.z);w.uint(4,p.yaw);w.uint(5,p.speed)
  w.uint(6,p.clip);w.uint(7,p.who);w.uint(8,p.ride);w.message(9,p.drone,writeDrone)
}
function readPose(r){
  const p={x:0,y:0,z:0,yaw:0,speed:0,clip:0,who:0,ride:0}
  fields(r,{1:w=>p.x=r.sint(w),2:w=>p.y=r.sint(w),3:w=>p.z=r.sint(w),4:w=>p.yaw=r.uint(w),
    5:w=>p.speed=r.uint(w),6:w=>p.clip=r.uint(w),7:w=>p.who=r.uint(w),8:w=>p.ride=r.uint(w),
    9:w=>p.drone=r.message(w,readDrone)})
  return p
}
function writePlayer(w,p){w.uint(1,p.id);w.string(2,p.name);w.uint(3,p.coat);w.message(4,p.pose,writePose)}
function readPlayer(r){
  const p={id:0,name:'',coat:0}
  fields(r,{1:w=>p.id=r.uint(w),2:w=>p.name=r.string(w),3:w=>p.coat=r.uint(w),4:w=>p.pose=r.message(w,readPose)})
  return p
}
function writePlayerPose(w,p){w.uint(1,p.id);w.message(2,p.pose,writePose)}
function readPlayerPose(r){
  const p={id:0}
  fields(r,{1:w=>p.id=r.uint(w),2:w=>p.pose=r.message(w,readPose)})
  return p
}
function writeSpot(w,p){w.uint(1,p.id);w.sint(2,p.x);w.sint(3,p.z)}
function readSpot(r){
  const p={id:0,x:0,z:0}
  fields(r,{1:w=>p.id=r.uint(w),2:w=>p.x=r.sint(w),3:w=>p.z=r.sint(w)})
  return p
}

const clientWriters={
  hello:[1,(w,m)=>{w.uint(1,m.version);w.string(2,m.name);w.uint(3,m.coat);w.string(4,m.room)}],
  move:[2,(w,m)=>{w.uint(1,m.seq);w.wide(2,m.ms);w.message(3,m.pose,writePose)}],
  emote:[3,(w,m)=>w.uint(1,m.kind)],ping:[4,(w,m)=>w.wide(1,m.ms)]
}
const serverWriters={
  welcome:[1,(w,m)=>{w.uint(1,m.id);w.uint(2,m.rate);for(const p of m.players??[])w.message(3,p,writePlayer)}],
  joined:[2,(w,m)=>w.message(1,m.player??m,writePlayer)],left:[3,(w,m)=>w.uint(1,m.id)],
  snapshot:[4,(w,m)=>{w.wide(1,m.ms);for(const p of m.players??[])w.message(2,p,writePlayerPose)}],
  spots:[5,(w,m)=>{for(const p of m.players??[])w.message(1,p,writeSpot)}],
  said:[6,(w,m)=>{w.uint(1,m.id);w.uint(2,m.kind)}],pong:[7,(w,m)=>{w.wide(1,m.ms);w.uint(2,m.serverMs)}],
  refused:[8,(w,m)=>w.uint(1,m.reason)]
}

function encode(frame,writers){
  const key=Object.keys(frame)[0],entry=writers[key]
  if(!entry)throw new TypeError('unknown frame')
  const writer=new Writer();writer.message(entry[0],frame[key],entry[1]);return writer.finish()
}
export const encodeClient=frame=>encode(frame,clientWriters)
export const encodeServer=frame=>encode(frame,serverWriters)

function readHello(r){const m={version:0,name:'',coat:0,room:''};fields(r,{1:w=>m.version=r.uint(w),2:w=>m.name=r.string(w),3:w=>m.coat=r.uint(w),4:w=>m.room=r.string(w)});return m}
function readMove(r){const m={seq:0,ms:0};fields(r,{1:w=>m.seq=r.uint(w),2:w=>m.ms=r.wide(w),3:w=>m.pose=r.message(w,readPose)});return m}
function readEmote(r){const m={kind:0};fields(r,{1:w=>m.kind=r.uint(w)});return m}
function readPing(r){const m={ms:0};fields(r,{1:w=>m.ms=r.wide(w)});return m}
function readWelcome(r){const m={id:0,rate:0,players:[]};fields(r,{1:w=>m.id=r.uint(w),2:w=>m.rate=r.uint(w),3:w=>m.players.push(r.message(w,readPlayer))});return m}
function readJoined(r){let player;fields(r,{1:w=>player=r.message(w,readPlayer)});return player??{id:0,name:'',coat:0}}
function readLeft(r){const m={id:0};fields(r,{1:w=>m.id=r.uint(w)});return m}
function readSnapshot(r){const m={ms:0,players:[]};fields(r,{1:w=>m.ms=r.wide(w),2:w=>m.players.push(r.message(w,readPlayerPose))});return m}
function readSpots(r){const m={players:[]};fields(r,{1:w=>m.players.push(r.message(w,readSpot))});return m}
function readSaid(r){const m={id:0,kind:0};fields(r,{1:w=>m.id=r.uint(w),2:w=>m.kind=r.uint(w)});return m}
function readPong(r){const m={ms:0,serverMs:0};fields(r,{1:w=>m.ms=r.wide(w),2:w=>m.serverMs=r.uint(w)});return m}
function readRefused(r){const m={reason:0};fields(r,{1:w=>m.reason=r.uint(w)});return m}

const clientReaders={1:['hello',readHello],2:['move',readMove],3:['emote',readEmote],4:['ping',readPing]}
const serverReaders={1:['welcome',readWelcome],2:['joined',readJoined],3:['left',readLeft],4:['snapshot',readSnapshot],
  5:['spots',readSpots],6:['said',readSaid],7:['pong',readPong],8:['refused',readRefused]}
function decode(bytes,readers){
  try{
    const reader=new Reader(bytes);let frame=null
    while(!reader.done){
      const [field,wire]=reader.tag(),entry=readers[field]
      if(entry)frame={[entry[0]]:reader.message(wire,entry[1])};else reader.skip(wire,field)
    }
    return frame
  }catch{return null}
}
export const decodeClient=bytes=>decode(bytes,clientReaders)
export const decodeServer=bytes=>decode(bytes,serverReaders)
