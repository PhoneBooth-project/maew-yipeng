import {decodeServer,encodeClient} from '../net/wire.js'
import {connect,available} from './transport.js'

const turn=2*Math.PI,step=1000/15
const clips=['idle','walk','run','jump','sit','stand','wave','cheer','talk','lookup','film']
const rides=['','songthaew','car','truck','bus','tuktuk','boat','scooter','plane']
const metres=n=>Math.round(n*100)
function point({x,y,z,yaw}){
  return {x:metres(x),y:metres(y),z:metres(z),yaw:Math.round(yaw*4096/turn)&4095}
}
export function toWire(p){
  return {...point(p),speed:metres(p.speed),clip:p.clip,who:p.who,ride:p.ride,drone:p.drone&&point(p.drone)}
}
// `hero`: the granny who is played (friends.js), or null for the kitten. In a car everybody has their usual seat.
export function myPose(kitten,traffic,ride,drone,hero=null){
  const {x,y,z}=kitten.position,velocity=kitten.velocity
  const kind=ride&&(ride.index===undefined?'songthaew':ride.kind??traffic.fleet[ride.index].kind)
  const granny=ride?null:hero,clip=granny?granny.figure.clip:kitten.currentAction?.getClip().name.toLowerCase()
  return {x,y,z,yaw:kitten.yaw,speed:Math.hypot(velocity.x,velocity.z),clip:Math.max(0,clips.indexOf(clip)),
    who:granny?granny.i+1:0,ride:kind?rides.indexOf(kind):0,drone:drone.on?{x:drone.at.x,y:drone.at.y,z:drone.at.z,yaw:drone.yaw}:null}
}
const same=(a,b)=>a===b||a&&b&&a.x===b.x&&a.y===b.y&&a.z===b.z&&a.yaw===b.yaw
const unchanged=(a,b)=>same(a,b)&&a.speed===b.speed&&a.clip===b.clip&&a.who===b.who&&a.ride===b.ride&&same(a.drone,b.drone)

function blend(out,a,b,t){
  out.x=(a.x+(b.x-a.x)*t)/100
  out.y=(a.y+(b.y-a.y)*t)/100
  out.z=(a.z+(b.z-a.z)*t)/100
  out.yaw=(a.yaw+(((b.yaw-a.yaw+2048)&4095)-2048)*Math.min(1,t))*turn/4096
}
const jumped=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2>1200**2
// Keep a short trail in the room's clock. Arrival times include network jitter.
function remember(player,ms,pose){
  const trail=player.trail,last=trail.at(-1)
  if(last&&last.ms>=ms)return
  if(last&&jumped(last.pose,pose))trail.length=0
  trail.push({ms,pose})
  if(trail.length>8)trail.shift()
}
function sample(p,when){
  const trail=p.trail
  while(trail.length>2&&trail[1].ms<=when)trail.shift()
  const first=trail[0],last=trail[1]??first,a=first.pose,b=last.pose
  const span=last.ms-first.ms,late=when-last.ms
  const t=span?Math.max(0,(when-first.ms)/span):1
  const pose=t<1?a:b
  // A stopped walker must not slide on the last step. A moving vehicle can
  // coast even though the kitten sitting on its roof reports zero speed.
  const coast=1+Math.min(250,Math.max(0,late))/(span||1)
  blend(p,a,b,t<=1?t:b.speed||b.ride||b.clip===3?coast:1)
  p.who=pose.who
  p.ride=pose.ride
  p.speed=late>250?0:pose.speed/100
  p.clip=late>250&&pose.speed?(p.who?5:0):pose.clip
  if(pose.drone){
    const d=a.drone&&b.drone&&!jumped(a.drone,b.drone)
    blend(p.drone??={},d?a.drone:pose.drone,d?b.drone:pose.drone,Math.min(t,coast))
  }else p.drone=null
}

// Hooks for a test clock and transport keep the same path through the player list.
export function online({url,me,words,store,on={},room='',dial=connect,probe=dial===connect?available:null,clock=()=>performance.now(),doc=globalThis.document}){
  const roster=new Map(),players=[],near=[]
  const read=k=>{try{return store?.getItem('yipeng.'+k)}catch{}}
  const save=(k,v)=>{try{store?.setItem('yipeng.'+k,String(v))}catch{}}
  const pick=()=>words.names[Math.floor(Math.random()*words.names.length)]
  let name=read('name')||pick(),coat=Number(read('coat'))&7,alone=read('alone')==='true'
  let socket,id=null,started=false,retry=1,retryAt=0,timeout=0,seq=0,lastPose,lastSent,nextMove,pingAt
  let origin=null,offset=null,refresh=null,checking=null,checkAt=Infinity,lastPong=0
  save('name',name)
  function add(p){
    if(p.id!==id)roster.set(p.id,{...p,trail:[],emote:null,color:on.colors?.[p.coat]})
  }
  function reset(){
    const old=socket
    socket=checking=null
    checkAt=Infinity
    id=null
    origin=offset=null
    roster.clear()
    players.length=near.length=0
    refresh?.(clock(),true)
    on.count?.('')
    old?.close()
  }
  function later(refused=false){
    reset()
    retryAt=clock()+retry*1000
    if(probe&&!refused)checkAt=Math.min(retryAt,clock()+5000)
    retry=Math.min(30,retry*2)
  }
  // A returning room can wake us during a long backoff. A page switch or
  // change of identity invalidates any outstanding health check.
  async function check(){
    const ticket=checking={}
    let ready=null
    try{ready=await probe(url)}catch{}
    if(checking!==ticket)return
    checking=null
    if(ready===true||ready==null&&clock()>=retryAt)join()
    else if(clock()>=retryAt)later()
    else checkAt=Math.min(retryAt,clock()+5000)
  }
  function restart(){
    reset()
    retryAt=0
    retry=1
    if(started&&!alone&&!doc?.hidden)join()
  }
  function send(frame){socket?.send(encodeClient(frame))}
  function move(now){
    const pose=toWire(me())
    if(now-lastSent<1000&&unchanged(pose,lastPose))return
    send({move:{seq:++seq,ms:now>>>0,pose}})
    lastPose=pose
    lastSent=now
    nextMove=Math.max(nextMove+step,now+step*.6)
  }
  function receive(bytes){
    const f=decodeServer(bytes)
    if(!f)return
    const now=clock()
    if(f.welcome||f.pong)lastPong=now
    if(f.refused)return later(true)
    if(f.welcome){
      id=f.welcome.id
      retry=1
      for(const p of f.welcome.players)add(p)
      lastSent=-Infinity
      nextMove=now
      move(now)
      send({ping:{ms:now>>>0}})
      pingAt=now+4000
    }else if(f.joined)add(f.joined)
    else if(f.left)roster.delete(f.left.id)
    else if(f.said){
      const p=roster.get(f.said.id)
      if(p){p.emote=f.said.kind;p.until=now+3000}
    }else if(f.pong){
      const rtt=(now-f.pong.ms)>>>0
      // Signed differences also work when a 32-bit clock rolls over.
      if(rtt<2000)offset=((now-f.pong.serverMs)|0)-rtt/2
    }else if(f.snapshot){
      const {ms,players}=f.snapshot
      origin??=offset??((now-ms)|0)
      const time=now-((now-ms)|0)
      for(const {id,pose} of players){
        const p=roster.get(id)
        if(p&&pose)remember(p,time,pose)
      }
    }else if(f.spots){
      for(const {id,x,z} of f.spots.players){
        const p=roster.get(id)
        if(p){p.trail.length=0;p.x=x;p.z=z;p.y=undefined;p.drone=null}
      }
    }
    if(f.welcome||f.joined||f.left)on.count?.(roster.size?words.count.replace('{n}',roster.size):'')
  }
  function join(){
    checkAt=Infinity
    timeout=clock()+8000
    try{
      const link=dial(url,{
        open(){if(socket===link)send({hello:{version:1,name,coat,room}})},
        frame(bytes){if(socket===link)receive(bytes)},
        close(){if(socket===link)later()}
      })
      socket=link
    }catch{later()}
  }
  doc?.addEventListener('visibilitychange',restart)
  function update(){
    if(!started||alone||doc?.hidden)return
    const now=clock()
    if(!socket){
      if(checking)return
      if(now>=checkAt)check()
      else if(now>=retryAt)join()
      return
    }
    if(id===null){if(now>timeout)later();return}
    if(now-lastPong>8000)return later()
    if(now>=nextMove)move(now)
    if(now>=pingAt){send({ping:{ms:now>>>0}});pingAt=now+4000}
    // Ease onto the clock measured by Ping without stepping backward when
    // the first Snapshot took longer than usual to arrive.
    if(origin!==null&&offset!==null)origin+=Math.max(-8,Math.min(8,offset-origin))
    players.length=near.length=0
    for(const p of roster.values()){
      if(p.until<=now)p.emote=null
      if(p.trail.length){sample(p,now-origin-120);near.push(p)}
      if(p.x!==undefined)players.push(p)
    }
    refresh?.(now)
  }
  function emote(kind){
    if(id!==null&&Number.isInteger(kind)&&kind>=0&&kind<8)send({emote:{kind}})
  }
  function page(parent){
    refresh=visitorPage(parent,{words,players,me,name,coat,alone,on,emote,
      rename(value){name=value.trim()||pick();save('name',name);restart();return name},
      choose(value){coat=value;save('coat',coat);restart()},
      solo(value){alone=value;save('alone',alone);restart()}
    })
  }
  function open(panel){
    panel.replaceChildren()
    panel.dataset.page='online'
    const header=element(panel,'header')
    element(header,'h2',words.title)
    const close=element(header,'button','×')
    close.setAttribute('aria-label',words.close)
    close.onclick=()=>panel.close()
    page(panel)
    panel.showModal()
  }
  return {players,near,update,emote,page,open,get id(){return id},get count(){return roster.size},
    start(){if(!started){started=true;restart()}},
    close(){started=false;reset();doc?.removeEventListener('visibilitychange',restart)}
  }
}

// A distant map dot has no height. Find ground again, off the roof and out
// of the water, with a little room for two friends to face one another.
export function visitGround(p,world,position){
  const spot=position.clone(),zero=position.clone().set(0,0,0)
  for(const radius of [1.6,3,5,9]){
    for(let i=0;i<12;i++){
      const yaw=i*turn/12,x=p.x-Math.sin(yaw)*radius,z=p.z-Math.cos(yaw)*radius
      const floor=world.floorHeight(x,z,(p.y??1997)+3)
      if(!floor||!floor.scene&&world.isWater(x,z))continue
      spot.set(x,floor.y,z)
      if(world.resolve(spot,zero).position.distanceTo(spot)<.1)return {x,y:floor.y,z,yaw}
    }
  }
}

export {gameUrl} from './transport.js'

function element(parent,tag,text='',cls=''){
  const el=document.createElement(tag)
  el.className=cls
  el.textContent=text
  parent.append(el)
  return el
}
function visitorPage(parent,{words,players,me,name,coat,alone,on,emote,rename,choose,solo}){
  const box=element(parent,'section','','company')
  const label=element(box,'label',words.name)
  const input=element(label,'input')
  input.value=name
  input.maxLength=24
  input.autocomplete='off'
  input.onchange=()=>{input.value=rename(input.value)}
  input.onkeydown=e=>{
    if(e.code==='Enter')input.blur()
    if(e.code!=='Escape')e.stopPropagation()
  }
  const soloLabel=element(box,'label',words.alone),check=element(soloLabel,'input')
  check.type='checkbox'
  check.checked=alone
  const coats=element(box,'div','','coats')
  coats.setAttribute('aria-label',words.coat)
  words.coats.forEach((title,i)=>{
    const b=element(coats,'button')
    b.title=title
    b.setAttribute('aria-label',title)
    b.setAttribute('aria-pressed',String(i===coat))
    b.style.setProperty('--color',on.colors[i])
    b.onclick=()=>{
      for(const swatch of coats.children)swatch.setAttribute('aria-pressed',String(b===swatch))
      choose(i)
    }
  })
  const together=element(box,'div')
  together.hidden=alone
  check.onchange=()=>{together.hidden=check.checked;solo(check.checked)}
  element(together,'h3',words.greet)
  const greetings=element(together,'div','','greetings')
  words.emotes.forEach((line,i)=>{
    element(greetings,'button',line).onclick=()=>{emote(i);box.closest('dialog')?.close()}
  })
  const title=element(together,'h3',words.here),list=element(together,'div','','visits')
  const rows=new Map()
  let next=0
  function refresh(now,clear=false){
    if(!clear&&now<next||!box.isConnected||together.hidden)return
    next=now+350
    const here=me(),distance=p=>Math.hypot(p.x-here.x,p.z-here.z)
    title.hidden=!players.length
    for(const [p,row] of rows)if(!players.includes(p)){row.remove();rows.delete(p)}
    for(const p of [...players].sort((a,b)=>distance(a)-distance(b))){
      let row=rows.get(p)
      if(!row){
        row=element(list,'div')
        rows.set(p,row)
        row.style.setProperty('--color',p.color)
        element(row,'b',p.name)
        element(row,'span')
        element(row,'button',words.visit).onclick=()=>on.visit(p)
      }
      const d=distance(p)
      row.children[1].textContent=(d<1000?words.m:words.km).replace('{n}',d<1000?Math.round(d):(d/1000).toFixed(1))
    }
  }
  refresh(0)
  return refresh
}
