// bun net/bots.js --url ws://127.0.0.1:8858 --count 12 --seconds 60 --place thaphae
import {parseArgs} from 'node:util'
import {createRequire} from 'node:module'
import {CollisionWorld} from '../game/collision.js'
import world from '../world.json'
import words from '../game/texts.th.json'
import {decodeServer,encodeClient} from './wire.js'
import {toWire} from '../game/online.js'

// Read the same floor and wall colliders as the game. No pictures are needed.
const game=createRequire(new URL('../game/main.js',import.meta.url))
const {GLTFLoader}=await import(game.resolve('three/addons/loaders/GLTFLoader.js'))
export async function ground(place){
  const {glb,at,ground}=world[place]
  const loader=new GLTFLoader()
  loader.register(()=>({name:'skipImages',loadTexture:()=>Promise.resolve(null)}))
  const data=await Bun.file(new URL('../'+glb,import.meta.url)).arrayBuffer()
  const {scene}=await loader.parseAsync(data,'')
  scene.position.set(at[0],ground,at[1])
  const collision=new CollisionWorld({insideCut:()=>true,ownFloor:()=>!world[place].own}).addScene(scene)
  const mark=name=>scene.getObjectByName(name).getWorldPosition(scene.position.clone())
  const forward=scene.getObjectByName('RIDE_1').getWorldDirection(scene.position.clone())
  return {collision,spawn:mark('SPAWN'),stop:mark('RIDE_1'),forward}
}

// Trace a short path once, then walk back and forth. Never step off a ledge.
export function path({collision,spawn},i){
  const points=[],delta=spawn.clone()
  const a=i*2.4
  for(let n=0;n<48;n++){
    const x=spawn.x-4.8+Math.floor(i/8)*-.9+Math.sin(a+n)*n*.16
    const z=spawn.z+(i%8-3.5)*1.18+Math.cos(a+n)*n*.16
    const floor=collision.floorHeight(x,z,spawn.y+1)
    if(!floor||Math.abs(floor.y-spawn.y)>1.5)continue
    const p=spawn.clone().set(x,floor.y,z)
    if(collision.resolve(p,delta.set(0,0,0),.34).position.distanceTo(p)>.05)continue
    points.push(p)
    break
  }
  if(!points.length)throw new Error('No free ground by the spawn')
  for(let j=0;j<48&&points.length<42;j++){
    const angle=a+j*2.4
    delta.set(Math.sin(angle)*.1,0,Math.cos(angle)*.1)
    while(points.length<42){
      const last=points.at(-1),p=collision.resolve(last,delta,.34)
      if(p.water||!p.floor||Math.abs(p.floor.y-last.y)>.3||p.position.distanceTo(last)<.09)break
      points.push(p.position)
    }
  }
  return points
}

export function walk(points,i,t,lineup=false){
  const who=i%16>=8&&i%16<12?1+i%2:0
  const duration=(points.length-1)/16,cycle=duration+1.2
  const time=lineup?0:t+(i%7)*.29,back=Math.floor(time/cycle)%2
  const u=time%cycle,stopped=lineup||u>=duration
  const at=Math.min(points.length-1,u*16),d=back?points.length-1-at:at
  const j=Math.floor(d),p=points[j],q=points[j+1]??p,k=d-j
  const yaw=lineup?Math.PI/2:Math.atan2(q.x-p.x,q.z-p.z)+back*Math.PI
  return {x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k,z:p.z+(q.z-p.z)*k,
    yaw,speed:stopped?0:1.6,who,clip:stopped?(who?5:0):(who?1:2),ride:0}
}

async function run({url,count,seconds,place,lineup,room}){
  const site=await ground(place),bots=[]
  for(let i=0;i<count;i++){
    const route=path(site,i),name=words.online.names[i%24]+(i>=24?Math.floor(i/24)+1:'')
    const socket=new WebSocket(url,{headers:{Origin:new URL(url.replace(/^ws/,'http')).origin}})
    socket.binaryType='arraybuffer'
    const send=frame=>socket.send(encodeClient(frame))
    const bot={socket,route,send,i,seq:0,bytes:0,ready:false}
    bots.push(bot)
    socket.onopen=()=>send({hello:{version:1,name,coat:i%8,room}})
    socket.onmessage=e=>{
      bot.bytes+=e.data.byteLength
      // One observer checks the motion it actually sees. Other sockets count bytes.
      if(i&&bot.ready)return
      const f=decodeServer(e.data)
      if(f?.welcome){bot.ready=true;bot.id=f.welcome.id}
      if(f?.snapshot)for(const {id,pose} of f.snapshot.players){
        const last=seen.get(id)
        if(last&&(pose.x!==last.x||pose.z!==last.z))moving.add(id)
        seen.set(id,pose)
      }
    }
    socket.onclose=()=>{bot.ready=false}
  }
  const seen=new Map(),moving=new Set()
  const start=performance.now()
  let tick=0
  while(performance.now()-start<seconds*1000){
    const now=performance.now(),t=(now-start)/1000
    for(const bot of bots){
      if(!bot.ready)continue
      const {route,i,send}=bot,p=walk(route,i,t,lineup)
      // Take turns riding through the stop in the direction of the road.
      if(!lineup&&t>=12&&Math.floor((t-12)/6)%bots.length===i){
        const {stop,forward}=site,d=(t%6-3)*3
        p.x=stop.x+d*forward.x;p.z=stop.z+d*forward.z
        p.y=(site.collision.floorHeight(p.x,p.z,stop.y+1)?.y??stop.y)+2.27
        p.yaw=Math.atan2(forward.x,forward.z)
        p.ride=1;p.clip=4;p.speed=0
      }
      if(!lineup&&i===2)p.drone={x:p.x,y:p.y+4,z:p.z,yaw:p.yaw}
      if(!lineup&&tick%150===15+i*2)send({emote:{kind:i%8}})
      send({move:{seq:++bot.seq,ms:now>>>0,pose:toWire(p)}})
    }
    await Bun.sleep(Math.max(1,start+(++tick)*1000/15-performance.now()))
  }
  const elapsed=(performance.now()-start)/1000
  console.log(JSON.stringify({seconds:elapsed,joined:bots.filter(b=>b.ready).length,moves:bots[0].seq,
    observed:seen.size,walking:moving.size,bytesPerSecond:Math.round(bots[0].bytes/elapsed)}))
  for(const {socket} of bots)socket.close()
}
if(import.meta.main){
  const {values}=parseArgs({options:{
    url:{type:'string',default:'ws://127.0.0.1:8856'},count:{type:'string',default:'12'},
    seconds:{type:'string',default:'60'},place:{type:'string',default:'thaphae'},
    room:{type:'string',default:''},lineup:{type:'boolean'}
  }})
  await run(values)
}
