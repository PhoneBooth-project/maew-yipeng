import {decodeClient} from './wire.js'
import {createRoom} from './room.js'

const bare=name=>name?.replace(/^\[|\]$/g,'').toLowerCase()
const loopback=name=>bare(name)==='127.0.0.1'||bare(name)==='localhost'||bare(name)==='::1'

function hostname(host){
  try{return new URL('http://'+host).hostname}
  catch{return ''}
}

export function originAllowed(origin,host,local=false){
  if(!origin||!host)return false
  try{
    const page=new URL(origin)
    if(page.protocol!=='http:'&&page.protocol!=='https:')return false
    if(page.host.toLowerCase()===host.toLowerCase())return true
    return local&&loopback(page.hostname)&&loopback(hostname(host))
  }catch{return false}
}

export function startServer({port=Number(process.env.PORT||8856),local=process.env.LOCAL==='1'}={}){
  const world=createRoom({clock:()=>performance.now()})
  let messages=0,bytes=0,sampledAt=performance.now()
  const rates={messages:0,bytes:0}
  function count(data){messages++;bytes+=data.byteLength}
  function tick(){
    const at=performance.now(),seconds=(at-sampledAt)/1000
    world.tick(at)
    if(seconds>=1){
      rates.messages=Math.round(messages/seconds)
      rates.bytes=Math.round(bytes/seconds)
      messages=bytes=0
      sampledAt=at
    }
  }
  const server=Bun.serve({
    hostname:'127.0.0.1',port,
    fetch(request,server){
      const url=new URL(request.url)
      if(request.headers.get('upgrade')?.toLowerCase()==='websocket'){
        if(!originAllowed(request.headers.get('origin'),request.headers.get('host'),local))return new Response('Forbidden',{status:403})
        if(server.upgrade(request,{data:{id:null,timer:null}}))return
        return new Response('Upgrade failed',{status:400})
      }
      if(request.method==='GET'&&url.pathname==='/health')return Response.json({...world.status(),...rates})
      return new Response('Not found',{status:404})
    },
    websocket:{
      perMessageDeflate:false,maxPayloadLength:512,
      open(socket){socket.data.timer=setTimeout(()=>socket.close(1008),45000)},
      message(socket,data){
        if(typeof data==='string'){socket.close(1003);return}
        count(data)
        if(data.byteLength>512){socket.close(1009);return}
        if(socket.data.id===null){
          const frame=decodeClient(data)
          if(!frame?.hello){socket.close(1008);return}
          clearTimeout(socket.data.timer);socket.data.timer=null
          const callback=payload=>{count(payload);socket.send(payload,false)}
          callback.close=()=>socket.close(1008)
          socket.data.id=world.join(callback,frame)
          return
        }
        world.receive(socket.data.id,data)
      },
      close(socket){clearTimeout(socket.data.timer);if(socket.data.id!==null)world.leave(socket.data.id)}
    }
  })
  // Sample twice as often as the broadcast rate, so timer rounding cannot halve snapshots.
  const timer=setInterval(tick,1000/30)
  const stop=()=>{clearInterval(timer);server.stop(true)}
  return {server,world,stop}
}

if(import.meta.main){
  const running=startServer()
  console.log(JSON.stringify({port:running.server.port}))
}
