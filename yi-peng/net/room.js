import {decodeClient,encodeServer,REFUSAL} from './wire.js'

export const REFUSED={VERSION:REFUSAL.badHello,ROOM:REFUSAL.badHello,FULL:REFUSAL.roomFull,ROOMS:REFUSAL.tooManyRooms}

const ROOM=/^[a-z0-9-]{0,16}$/
const LIMIT=6000000
const NEAR2=40000**2
const SNAPSHOT_MS=1000/15

const finite=value=>Number.isFinite(value)
const integer=value=>Number.isSafeInteger(value)

export function cleanName(value,id){
  const plain=String(value??'').replace(/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/gu,'').trim()
  let marks=0,result='',length=0
  for(const letter of plain){
    if(/\p{M}/u.test(letter)){
      if(marks++<2)result+=letter
    }else{
      marks=0
      result+=letter
    }
    if(++length>=24)break
  }
  return result||String(id)
}

function validPose(pose){
  if(!pose||![pose.x,pose.y,pose.z,pose.yaw,pose.speed,pose.clip,pose.who,pose.ride].every(finite))return false
  if(Math.abs(pose.x)>LIMIT||Math.abs(pose.y)>LIMIT||Math.abs(pose.z)>LIMIT)return false
  if(!integer(pose.yaw)||pose.yaw<0||pose.yaw>4095)return false
  if(!integer(pose.clip)||pose.clip<0||pose.clip>10)return false
  if(!integer(pose.who)||pose.who<0||pose.who>2)return false
  if(!integer(pose.ride)||pose.ride<0||pose.ride>5)return false
  if(pose.drone){
    const d=pose.drone
    if(![d.x,d.y,d.z,d.yaw].every(finite))return false
    if(Math.abs(d.x)>LIMIT||Math.abs(d.y)>LIMIT||Math.abs(d.z)>LIMIT)return false
    if(!integer(d.yaw)||d.yaw<0||d.yaw>4095)return false
  }
  return true
}

const copyPose=pose=>({...pose,drone:pose.drone?{...pose.drone}:undefined})
const sameDrone=(a,b)=>!a&&!b||a&&b&&a.x===b.x&&a.y===b.y&&a.z===b.z&&a.yaw===b.yaw
const samePose=(a,b)=>a&&b&&a.x===b.x&&a.y===b.y&&a.z===b.z&&a.yaw===b.yaw&&a.speed===b.speed&&
  a.clip===b.clip&&a.who===b.who&&a.ride===b.ride&&sameDrone(a.drone,b.drone)

export function createRoom({maxRooms=8,maxPlayers=64,clock=null}={}){
  const players=new Map(),rooms=new Map()
  let nextId=1,now=0,nextSnapshot=null,nextSpots=null

  function send(player,frame){
    if(!player||player.closed)return false
    try{player.send(encodeServer(frame));return true}
    catch{close(player.id);return false}
  }
  function refuse(callback,reason){
    try{callback(encodeServer({refused:{reason}}))}catch{}
    try{callback.close?.()}catch{}
    return null
  }
  function members(name){return rooms.get(name)}
  function broadcast(room,frame,except=0){
    for(const id of room)if(id!==except)send(players.get(id),frame)
  }
  function close(id){
    const player=players.get(id)
    if(!player||player.closed)return false
    player.closed=true
    try{player.send.close?.()}catch{}
    return leave(id)
  }
  function join(callback,frame){
    const hello=frame?.hello??frame
    if(!hello||hello.version!==1)return refuse(callback,REFUSED.VERSION)
    const roomName=hello.room??''
    if(typeof roomName!=='string'||!ROOM.test(roomName))return refuse(callback,REFUSED.ROOM)
    let room=members(roomName)
    if(!room){
      if(rooms.size>=maxRooms)return refuse(callback,REFUSED.ROOMS)
      room=new Set();rooms.set(roomName,room)
    }
    if(room.size>=maxPlayers)return refuse(callback,REFUSED.FULL)
    while(players.has(nextId))nextId=nextId===0xffffffff?1:nextId+1
    const id=nextId
    nextId=nextId===0xffffffff?1:nextId+1
    const player={id,name:cleanName(hello.name,id),coat:integer(hello.coat)?Math.max(0,Math.min(7,hello.coat)):0,
      room:roomName,send:callback,lastSeen:now,tokens:36,tokenAt:now,moves:15,moveAt:now,
      pose:null,revision:0,seq:null,heard:new Map(),closed:false}
    const roster=[]
    for(const otherId of room){
      const other=players.get(otherId)
      roster.push({id:other.id,name:other.name,coat:other.coat})
    }
    players.set(id,player);room.add(id)
    if(!send(player,{welcome:{id,rate:15,players:roster}}))return null
    broadcast(room,{joined:{id,name:player.name,coat:player.coat}},id)
    return id
  }
  function refill(player,key,at,rate,capacity){
    player[key]=Math.min(capacity,player[key]+Math.max(0,now-player[at])*rate/1000)
    player[at]=now
  }
  function receive(id,bytes){
    const player=players.get(id)
    if(!player||player.closed)return false
    if(!bytes||bytes.byteLength>512){close(id);return false}
    refill(player,'tokens','tokenAt',30,36)
    if(player.tokens<1){close(id);return false}
    player.tokens--
    const frame=decodeClient(bytes)
    if(!frame)return false
    player.lastSeen=now
    if(frame.move){
      refill(player,'moves','moveAt',15,15)
      if(player.moves<1)return false
      player.moves--
      const {seq,ms,pose}=frame.move
      if(!integer(seq)||!integer(ms)||!validPose(pose))return false
      const serial=seq>>>0
      if(player.seq!==null){
        const ahead=(serial-player.seq)>>>0
        if(ahead===0||ahead>=0x80000000)return false
      }
      player.seq=serial
      if(!samePose(player.pose,pose)){player.pose=copyPose(pose);player.revision++}
      return true
    }
    if(frame.emote){
      const kind=frame.emote.kind
      if(integer(kind)&&kind>=0&&kind<8)broadcast(members(player.room),{said:{id,kind}},id)
      return true
    }
    if(frame.ping){
      if(integer(frame.ping.ms))send(player,{pong:{ms:frame.ping.ms,serverMs:Math.round(clock?clock():now)>>>0}})
      return true
    }
    return false
  }
  function leave(id){
    const player=players.get(id)
    if(!player)return false
    players.delete(id)
    const room=members(player.room)
    room?.delete(id)
    for(const other of players.values())other.heard.delete(id)
    if(room?.size)broadcast(room,{left:{id}})
    else rooms.delete(player.room)
    return true
  }
  function snapshots(at){
    for(const target of players.values()){
      if(!target.pose)continue
      const list=[]
      for(const id of members(target.room)){
        if(id===target.id)continue
        const source=players.get(id)
        if(!source?.pose)continue
        const dx=source.pose.x-target.pose.x,dz=source.pose.z-target.pose.z
        if(dx*dx+dz*dz>NEAR2)continue
        const heard=target.heard.get(id)
        if(heard?.revision===source.revision&&at-heard.at<1000)continue
        list.push({id,pose:source.pose})
        target.heard.set(id,{revision:source.revision,at})
      }
      if(list.length)send(target,{snapshot:{ms:Math.round(at)>>>0,players:list}})
    }
  }
  function spots(){
    for(const target of players.values()){
      const list=[]
      for(const id of members(target.room)){
        if(id===target.id)continue
        const source=players.get(id)
        if(!source?.pose)continue
        if(target.pose){
          const dx=source.pose.x-target.pose.x,dz=source.pose.z-target.pose.z
          if(dx*dx+dz*dz<=NEAR2)continue
        }
        list.push({id,x:Math.round(source.pose.x/100),z:Math.round(source.pose.z/100)})
      }
      if(list.length)send(target,{spots:{players:list}})
    }
  }
  function tick(time){
    if(!finite(time))return false
    now=Math.max(now,time)
    for(const player of [...players.values()])if(now-player.lastSeen>=45000)close(player.id)
    if(nextSnapshot===null)nextSnapshot=now
    if(nextSpots===null)nextSpots=now
    if(now>=nextSnapshot){snapshots(now);nextSnapshot+=Math.floor((now-nextSnapshot)/SNAPSHOT_MS+1)*SNAPSHOT_MS}
    if(now>=nextSpots){spots();nextSpots+=Math.floor((now-nextSpots)/1000+1)*1000}
    return true
  }
  function status(){return {players:players.size,rooms:rooms.size}}
  return {join,receive,leave,tick,status}
}

export const room=createRoom
