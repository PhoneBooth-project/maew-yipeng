import * as T from 'three'
import {clamp} from './geography.js'
import {onScreen} from './depth.js'
import {through} from './veil.js'

// Yai Sai and Yai Sri go where the kitten goes. Each has a place at its side, a little ahead, so that the player sees both of
// them and the way between stays open. Where a wall or a stall leaves no room beside it, they fall back behind the camera and
// step in the kitten's own footprints, which never lead through a wall.

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const turn=(from,to,step)=>from+clamp(wrap(to-from),-step,step)
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const toward=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z)
// The next height of somebody on a stair or a kerb. Knees take up the edge.
const knees=(y,floor,dt)=>y+clamp(floor-y,-Math.max(3,(y-floor)*9)*dt,Math.max(1.6,(floor-y)*11)*dt)

export function footprints(step=.4,keep=256){
  const P=new Float64Array(keep*3),here={}
  let n=0
  const at=(i,out={})=>{const k=i%keep*3;out.x=P[k];out.y=P[k+1];out.z=P[k+2];return out}
  return {step,at,
    get first(){return Math.max(0,n-keep)},get last(){return n-1},
    clear(){n=0},
    add(p){
      if(n&&Math.hypot(p.x-at(n-1,here).x,p.y-here.y,p.z-here.z)<step)return false
      const k=n++%keep*3
      P[k]=p.x;P[k+1]=p.y;P[k+2]=p.z
      return true
    },
    // The youngest footprint within reach, so that nobody walks a loop the kitten made.
    near(p,reach){
      for(let i=n-1;i>=Math.max(0,n-keep);i--)if(Math.hypot(at(i,here).x-p.x,here.z-p.z)<reach&&Math.abs(here.y-p.y)<1.2)return i
      return -1
    }
  }
}

// Which clip shows this speed, and how fast it has to play so that the shoes do not slide.
export const GAIT={walk:{seconds:2/3,metres:16/15},run:{seconds:.5,metres:2.25}}
export function stride(speed,running=false,gait=GAIT){
  if(speed<.12)return {clip:'stand',rate:1}
  const clip=speed>(running?2.2:2.6)?'run':'walk',{seconds,metres}=gait[clip]
  return {clip,rate:clamp(speed*seconds/metres,.45,1.9)}
}

// Knee height counts: she steps on a kerb, but a bench or a table is in her way.
const RADIUS=.27,TALL=.9,STEP=.55
const ONE=new T.Vector3(),TWO=new T.Vector3(),MOVE=new T.Vector3()
function clear(world,from,to,radius){
  const a=ONE.set(from.x,from.y+.55,from.z),b=TWO.set(to.x,to.y+.55,to.z),far=a.distanceTo(b)
  return far<.05||world.clipCamera(a,b,radius).distanceTo(a)>far-.06
}

// One granny on foot. `slot` is the place she would like to have, or null when there is no room for her.
export function walker(world,{gap=5}={}){
  const at=new T.Vector3(),here={}
  let vx=0,vz=0,yaw=0,speed=0,running=false,beside=true,mark=-1,stuck=0,room=0,waiting=false
  return {at,
    get yaw(){return yaw},set yaw(a){yaw=a},
    get speed(){return speed},get running(){return running},get beside(){return beside},get waiting(){return waiting},
    put(p,angle=yaw){at.copy(p);yaw=angle;vx=vz=speed=stuck=room=0;beside=true;mark=-1;waiting=false},
    // `others` keep their distance {x,z,r}. Returns false when she cannot follow and has to be brought back.
    step(dt,lead,slot,trail,face,others=[]){
      let tx=0,tz=0,limit=6.6
      waiting=false
      if(beside&&!slot){beside=false;mark=-1;room=0}
      else if(!beside){
        // Come forward again when there has been room for a moment, and nothing stands between.
        room=slot?room+dt:0
        if(room>.35&&clear(world,at,slot,RADIUS)){beside=true;stuck=0}
      }
      const still=lead.speed<.25
      if(beside){
        const dx=slot.x-at.x,dz=slot.z-at.z,d=Math.hypot(dx,dz)
        if(!still||d>(speed>.12?.12:.7)){
          tx=dx*2.3+(still?0:lead.vx);tz=dz*2.3+(still?0:lead.vz)
          limit=still?clamp(d*1.6,.7,3.4):Math.max(1.9,lead.speed*1.25+.5,d>2.5?5.6:0)
        }
      }else{
        const want=trail.last-Math.round(gap/trail.step)
        if(mark<trail.first)mark=trail.near(at,2.4)
        if(mark<0)return false
        while(mark<want&&flat(at,trail.at(mark,here))<.45)mark++
        trail.at(mark,here)
        // A wall top or a roof is for cats. She waits below.
        waiting=Math.abs(here.y-at.y)>.75
        const dx=here.x-at.x,dz=here.z-at.z,d=Math.hypot(dx,dz)
        if(!waiting&&mark<want&&d>.01){
          const v=clamp((want-mark)*trail.step*1.1+lead.speed,1.2,6.2)
          tx=dx/d*v;tz=dz/d*v
        }
      }
      const wish=Math.min(limit,Math.hypot(tx,tz))
      for(const o of others){
        const dx=at.x-o.x,dz=at.z-o.z,d=Math.hypot(dx,dz)
        if(d>=o.r)continue
        const push=(1-d/o.r)*3.4
        // Somebody exactly in the way: pass on her own side.
        tx+=(d>.02?dx/d:Math.cos(yaw))*push;tz+=(d>.02?dz/d:-Math.sin(yaw))*push
      }
      const v=Math.hypot(tx,tz)
      if(v>limit){tx*=limit/v;tz*=limit/v}
      const ax=tx-vx,az=tz-vz,change=Math.min(1,(v<.1?9:8)*dt/(Math.hypot(ax,az)||1))
      vx+=ax*change;vz+=az*change
      const x=at.x,z=at.z
      // A car that comes too near pushes her aside even while she stands.
      if(vx*vx+vz*vz>1e-5||world.touched?.(at,RADIUS)){
        const got=world.resolve(at,MOVE.set(vx*dt,0,vz*dt),RADIUS,TALL,STEP)
        at.x=got.position.x;at.z=got.position.z
        at.y=knees(at.y,got.floor?.y??at.y,dt)
      }
      const real=dt>0?Math.hypot(at.x-x,at.z-z)/dt:0
      speed+=(real-speed)*Math.min(1,dt*11)
      if(speed<.03&&v<.1)speed=0
      running=stride(speed,running).clip==='run'
      // Pushing against something: go round it in the footprints.
      stuck=wish>.7&&real<wish*.3?stuck+dt:Math.max(0,stuck-dt*2)
      if(stuck>.6){
        stuck=0
        if(beside){beside=false;mark=-1;room=-1.2}
        else return false
      }
      if(speed>.3)yaw=turn(yaw,Math.atan2(vx,vz),dt*7)
      else if(face!==null)yaw=turn(yaw,face,dt*3)
      return true
    }
  }
}

// Where there is room beside the kitten: seen from the camera on this side of it, a little ahead.
export function place(world,cat,view,side,ahead,wide,out=new T.Vector3()){
  const fx=Math.sin(view),fz=Math.cos(view)
  for(const k of [1,.78,.6]){
    if(wide*k<.75)break
    out.set(cat.x+fx*ahead-fz*side*wide*k,cat.y,cat.z+fz*ahead+fx*side*wide*k)
    const floor=world.floorHeight(out.x,out.z,cat.y+1.3)
    if(!floor||Math.abs(floor.y-cat.y)>.9||!floor.scene&&world.isWater(out.x,out.z))continue
    out.y=floor.y
    // Room for a body, not only for a line: move off the wall a little, or try nearer.
    const free=world.resolve(out,MOVE.set(0,0,0),RADIUS,TALL,STEP).position
    if(flat(free,out)>.3||flat(free,cat)<.7)continue
    out.x=free.x;out.z=free.z
    if(clear(world,cat,out,RADIUS+.05))return out
  }
  return null
}

// Seats in the open back of a red truck, from the middle of its floor: x to the left, z ahead, and which way she faces.
const SEATS={songthaew:[[.61,.70,-1.28,-Math.PI/2],[-.61,.70,-1.62,Math.PI/2]],tuktuk:[[.29,.31,-.6,0],[-.29,.31,-.6,0]],
  boat:[[.36,1.03,-5.02,0],[-.36,1.03,-5.02,0]]}

// The kitten, when somebody else is played: the same calls as a figure of person.js. It knows its own gaits and sits down by
// itself after a while.
export function pet(kitten){
  let pace=0
  return {who:'cat',available:true,clip:'idle',get group(){return kitten.group},
    seconds:()=>0,play(){},see(){},thin(){},aside(){},pace(v){pace=v},show(on){kitten.group.visible=on},
    tick(dt){if(kitten.away)kitten.animate(dt,pace,true)}}
}

// `people`: granny.js. `talk`: the bubbles of chat.js. `kitten`: the body that the player steers, kitten.js.
export const SAI=0,SRI=1,CAT=2
export function friends(people,world,camera,talk=null,kitten=null){
  const trail=footprints(),base=new T.Vector3(),spawn=new T.Vector3(),lead={vx:0,vz:0,speed:0}
  const all=[...people.pair,...kitten?[pet(kitten)]:[]].map((figure,i)=>({figure,i,side:i===SRI?-1:1,head:i===CAT?.45:1.42,foot:walker(world,{gap:[4.9,6.2,5.55][i]}),
    slot:null,kept:new T.Vector3(),goal:null,act:null,until:0,lost:0,eyes:new T.Vector3(),glance:0,bold:false,fast:false}))
  // Two walk along. `hero` is the granny who is played, null as long as it is the kitten.
  const grannies=all.slice(0,2),nobody=[]
  let crew=grannies,feet=crew.map(c=>c.foot.at),hero=null
  let mode='waiting',clock=0,still=0,checkAt=0,idleAt=0,before=null,sky=null,seen=false
  const pose=c=>{c.figure.group.position.copy(c.foot.at);c.figure.group.rotation.set(0,c.foot.yaw,0);c.figure.pace?.(c.foot.speed)}
  const each=fn=>crew.forEach(fn)
  const partner=c=>crew[Number(crew[0]===c)]
  // Whom she turns to while somebody speaks: the kitten, or the other granny, whoever of the two is played.
  function listens(c){
    const s=talk?.speaker??-1,other=s<0?null:s===CAT?all[CAT]:c.i<2?all[1-c.i]:all[s]
    return other&&other!==c&&other.figure.group.visible&&flat(other.foot.at,c.foot.at)<9?other:null
  }
  function act(c,name,seconds=c.figure.seconds(name)){if(c.figure.seconds(name)){c.act=name;c.until=clock+seconds}}

  // The floor below it, not the top of its jump.
  function ground(cat){base.copy(cat);const floor=world.floorHeight(cat.x,cat.z,cat.y+.35);if(floor&&cat.y-floor.y<2.2)base.y=floor.y;return base}
  function slot(c,cat,view,side=c.side,out=c.kept){
    const half=3.9*Math.tan(camera.fov*Math.PI/360)*camera.aspect
    return camera.aspect<1?place(world,cat,view,side,1.5,.86,out):place(world,cat,view,side,.55+Math.min(.5,lead.speed*.1),clamp(half*.44,1.1,1.5),out)
  }
  // Out of the picture, behind the camera.
  function back(cat,view,far=6.4){
    for(;far>3.6;far-=1.2){
      const to=new T.Vector3(cat.x-Math.sin(view)*far,cat.y,cat.z-Math.cos(view)*far),floor=world.floorHeight(to.x,to.z,cat.y+1.3)
      if(!floor||Math.abs(floor.y-cat.y)>.9||!floor.scene&&world.isWater(to.x,to.z))continue
      to.y=floor.y
      if(clear(world,cat,to,.3)&&!world.touched?.(to,.3))return to
    }
    return null
  }
  function bring(c,cat,view,late){
    const spot=(late?back(cat,view,6.4+c.i*1.1):slot(c,cat,view))??(late?slot(c,cat,view):back(cat,view,6.4+c.i*1.1))
    if(!spot)return false
    c.foot.put(spot,view);c.lost=0;c.goal=null;c.slot=null
    c.figure.show(true)
    return true
  }
  function gather(cat,view){
    if(kitten)kitten.away=Boolean(hero)
    ground(cat)
    trail.clear();trail.add(base);before=null;still=0;mode='with';checkAt=0
    lead.vx=lead.vz=lead.speed=0
    each(c=>{c.act=null;c.figure.thin(true);if(!bring(c,base,view,false)){c.foot.put(base,view);c.figure.show(false);c.lost=.4}pose(c)})
  }
  function cast(next){
    hero=next
    // She is the one the camera looks at: never let the picture through her.
    next?.figure.thin(false)
    crew=next?all.filter(c=>c!==next):grannies
    feet=crew.map(c=>c.foot.at)
    if(kitten)kitten.away=Boolean(next)
  }
  // Another one is played, everybody stays where they are. Returns where that one stands. Whoever is too far away, or up on a
  // roof, comes to the player instead. `now`: the body {position,yaw} as it is.
  function take(who,now){
    const next=all[who],old=hero??all[CAT]
    if(!kitten||next===old||!next.figure.available||mode==='ride'||mode==='bench')return null
    ground(now.position)
    const free=next.figure.group.visible&&!next.foot.waiting&&flat(next.foot.at,base)<14&&Math.abs(next.foot.at.y-base.y)<2.5
    const spot={x:free?next.foot.at.x:base.x,y:free?next.foot.at.y:base.y,z:free?next.foot.at.z:base.z,yaw:free?next.foot.yaw:now.yaw}
    old.side=next.side
    cast(who===CAT?null:next)
    each(c=>{c.act=null;c.goal=c.slot=null;c.lost=0})
    next.act=null;next.figure.show(true)
    old.foot.put(base,now.yaw)
    if(!free&&!bring(old,base,now.yaw,false))old.foot.put(base,now.yaw)
    trail.clear();trail.add(spot);before=null;still=0;checkAt=0;lead.vx=lead.vz=lead.speed=0
    if(mode==='opening')mode='with'
    pose(old)
    return spot
  }
  // The granny who is played goes where the body goes.
  function perform(self,dt){
    const {figure,foot}=hero,speed=self.velocity?Math.hypot(self.velocity.x,self.velocity.z):lead.speed,y=foot.at.y
    foot.at.copy(self.position);foot.yaw=self.yaw
    if(self.grounded&&Math.abs(y-foot.at.y)<.5)foot.at.y=knees(y,foot.at.y,dt)
    const s=stride(speed,hero.fast,people.gaits?.[hero.i]),busy=listens(hero)
    hero.fast=s.clip==='run'
    figure.play(!self.grounded?'cheer':s.clip!=='stand'?s.clip:clock<hero.until?hero.act:talk?.speaker===hero.i?'talk':'stand','stand',s.clip==='stand'?1:s.rate)
    figure.see(busy?hero.eyes.copy(busy.foot.at).setY(busy.foot.at.y+busy.head):null)
    figure.show(true)
    pose(hero)
  }
  // Whoever is nearer to the left place takes it, unless it hardly matters.
  function sides(cat,view){
    const [a,b]=crew,left=slot(a,cat,view,-1,ONE.clone()),right=slot(a,cat,view,1,TWO.clone())
    if(!left||!right)return
    const now=a.side>0?flat(a.foot.at,right)+flat(b.foot.at,left):flat(a.foot.at,left)+flat(b.foot.at,right)
    const other=a.side>0?flat(a.foot.at,left)+flat(b.foot.at,right):flat(a.foot.at,right)+flat(b.foot.at,left)
    if(other<now-1.2){a.side*=-1;b.side*=-1}
  }
  function idle(c,cat,view){
    c.goal=null
    if(Math.random()<.5){
      const p=place(world,cat,view+(Math.random()-.5),c.side,.8+Math.random()*2.4,1.1+Math.random()*1.2)
      if(p&&flat(p,partner(c).foot.at)>1)c.goal=p
    }else act(c,'lookup',3+Math.random()*3)
  }
  // What she looks at: whoever talks, the drone, the camera, or in turns the kitten, the player and the way ahead.
  function watch(c,cat,photo){
    if(photo)return c.eyes.copy(camera.position)
    const other=listens(c)
    if(other)return c.eyes.copy(other.foot.at).setY(other.foot.at.y+other.head)
    if(sky)return c.eyes.copy(sky)
    if(clock>c.glance){c.glance=clock+1.6+Math.random()*3.4;c.bold=Math.random()<.3;c.free=Math.random()<.3}
    if(c.free)return null
    return c.bold?c.eyes.copy(camera.position):c.eyes.copy(cat).setY(cat.y+(hero??all[CAT]??{head:.45}).head)
  }
  function stand(c,cat,photo){
    const {foot,figure}=c,other=listens(c)
    figure.see(watch(c,cat,photo))
    const speaking=talk?.speaker===c.i
    const name=clock<c.until?c.act:speaking?'talk':sky&&sky.y-foot.at.y>4?'lookup':'stand'
    figure.play(name)
    // She turns to the one she talks with, the kitten between them.
    if(photo||sky)return toward(foot.at,photo?camera.position:sky)
    const away=other?toward(foot.at,other.foot.at):null
    const home=Math.atan2(cat.x*.55+camera.position.x*.45-foot.at.x,cat.z*.55+camera.position.z*.45-foot.at.z)
    return away===null?home:home+wrap(away-home)*.55
  }
  function follow(dt,cat,view,photo){
    if(clock>=checkAt){
      checkAt=clock+.11
      ground(cat)
      if(lead.speed>.6)sides(base,view)
      // Their places stay where they are while the kitten stands: turning the camera moves nobody.
      each(c=>{if(still<.4||!c.slot||flat(c.slot,base)>3.2)c.slot=slot(c,base,view)})
    }
    if(still>6&&clock>idleAt&&!sky&&!photo&&!(talk?.speaker>=0)){
      const c=crew[Number(Math.random()<.5)]
      if(c.foot.beside&&!c.foot.speed)idle(c,base,view)
      idleAt=clock+3.5+Math.random()*4
    }
    const camera_={x:camera.position.x,z:camera.position.z,r:.95}
    each(c=>{
      const {foot,figure}=c
      if(still===0)c.goal=null
      let face=null
      if(foot.speed<.12)face=stand(c,cat,photo)
      const others=[{x:cat.x,z:cat.z,r:.62},{x:partner(c).foot.at.x,z:partner(c).foot.at.z,r:.72}]
      if(!photo)others.push(camera_)
      const ok=foot.step(dt,lead,c.goal&&foot.beside?c.goal:c.slot,trail,face,others)
      const far=flat(foot.at,cat)
      c.lost=!ok||far>26||foot.at.y-cat.y>9?c.lost+dt+(far>26?1:0):0
      if(c.lost>.8&&bring(c,base,view,true)&&c.i<2)talk?.tell('late',c.i)
      const s=stride(foot.speed,foot.running,people.gaits?.[c.i])
      if(s.clip!=='stand'){figure.play(s.clip,'stand',s.rate);figure.see(watch(c,cat,photo))}
      pose(c)
      c.figure.group.visible=figure.available&&flat(foot.at,camera.position)<120
    })
  }

  return {trail,take,
    get crew(){return crew},get hero(){return hero},get who(){return hero?hero.i:CAT},
    get mode(){return mode},
    // For the traffic: whoever is on foot.
    get feet(){return mode==='with'||mode==='opening'?feet:nobody},
    get seen(){return seen},
    start(cat){
      mode='opening';spawn.copy(cat)
      each(c=>{const {position,yaw}=people.opening(c.i);c.foot.put(position,yaw);c.figure.show(true);act(c,'wave');pose(c)})
    },
    gather,
    finale(){cast(null);mode='bench';each(c=>{const {position,yaw}=people.finale(c.i);c.foot.put(position,yaw);c.figure.show(true);c.figure.thin(false);c.act=null;pose(c)})},
    // Both do it, one a moment after the other.
    both(name){each(c=>act(c,name));if(crew[1].act===name)crew[1].until+=.15},
    // Who of the others stands under a finger at u, v (from -1 to 1), as a number for take(), or null.
    under(u,v){
      if(mode!=='with')return null
      let best=null,least=1
      for(const c of crew){
        if(!c.figure.group.visible)continue
        if(!onScreen(ONE.copy(c.foot.at),camera)||!onScreen(TWO.copy(c.foot.at).setY(c.foot.at.y+c.head*1.18),camera))continue
        // The distance to the line from shoes to hair, as a part of what still counts as touching.
        const ax=ONE.x*camera.aspect,bx=TWO.x*camera.aspect,dx=bx-ax,dy=TWO.y-ONE.y,long=dx*dx+dy*dy
        const k=clamp(((u*camera.aspect-ax)*dx+(v-ONE.y)*dy)/(long||1),0,1)
        const off=Math.hypot(u*camera.aspect-ax-dx*k,v-ONE.y-dy*k)/Math.max(.05,Math.sqrt(long)*.24)
        if(off<least){least=off;best=c.i}
      }
      return best
    },
    // The one who is played does it, if she knows how.
    show(name,seconds){if(hero)act(hero,name,seconds)},
    // ride: {x,y,z,hx,hz,open} the floor of the car under the kitten. film: the ending runs.
    // self: the body that is steered, {position,yaw,velocity,grounded}.
    update(dt,cat,view,{ride=null,air=null,photo=false,film=false,self=kitten}={}){
      clock+=dt
      if(kitten&&!kitten.away)all[CAT].foot.at.copy(kitten.position)
      sky=air&&crew[0].foot.at.distanceTo(air)<90?air:null
      if(mode==='waiting'){
        each(c=>{const {position,yaw}=people.opening(c.i);c.foot.put(position,yaw);c.figure.show(true);c.figure.play('stand');c.figure.see(null);pose(c)})
      }else if(ride){
        // In a car everybody has their seat: the kitten on the roof, whoever was played.
        if(kitten)kitten.away=false
        mode='ride'
        const yaw=Math.atan2(ride.hx,ride.hz)
        grannies.forEach(c=>{
          const [x,y,z,a]=(SEATS[ride.kind]??SEATS.songthaew)[c.i]
          c.foot.at.set(ride.x+x*ride.hz+z*ride.hx,ride.y+y+(ride.rise??0)*z,ride.z-x*ride.hx+z*ride.hz)
          c.foot.yaw=yaw+a
          c.figure.show(ride.open)
          c.figure.thin(!photo)
          c.figure.play('sit','film')
          c.figure.see(watch(c,cat,photo))
          pose(c)
        })
      }else if(mode==='ride')gather(cat,view)
      else if(mode==='bench'){
        each(c=>{c.figure.play(c.i?'sit':'film','stand');c.figure.see(c.i?film?null:watch(c,cat,photo):null)})
        // The show is over and the kitten walks off: they get up and come along.
        if(!film&&!photo&&flat(cat,crew[1].foot.at)>2.4){
          each(c=>{const {position,yaw}=people.finale(c.i);c.foot.put(position.clone().add(ONE.set(Math.sin(yaw)*.62,0,Math.cos(yaw)*.62)),yaw);c.figure.thin(true)})
          mode='with';still=0;before=null;trail.clear();checkAt=0
          each(c=>{c.slot=null})
        }
      }else{
        // How the kitten really moves, whoever steers it.
        if(hero&&!photo)perform(self,dt)
        if(before&&dt>0){
          const k=Math.min(1,dt*9)
          if(flat(cat,before)>4)gather(cat,view)
          else{
            lead.vx+=((cat.x-before.x)/dt-lead.vx)*k;lead.vz+=((cat.z-before.z)/dt-lead.vz)*k
            lead.speed=Math.hypot(lead.vx,lead.vz)
          }
        }
        before=before?before.copy(cat):cat.clone()
        still=lead.speed<.25?still+dt:0
        trail.add(cat)
        each(c=>c.figure.thin(!photo))
        if(mode==='opening'){
          if(flat(cat,spawn)>1.4)mode='with'
          each(c=>{
            const face=stand(c,cat,photo)
            c.foot.yaw=turn(c.foot.yaw,photo?face:toward(c.foot.at,cat),dt*.9)
            pose(c)
          })
        }else follow(dt,cat,view,photo)
      }
      // Whoever comes between the camera and the one who is played gives way.
      const open=mode==='with'&&!photo
      TWO.copy(cat).setY(cat.y+(hero?1.2:.45))
      each(c=>{
        const {x,y,z}=c.foot.at
        c.figure.aside(open&&flat(c.foot.at,cat)<9&&flat(c.foot.at,cat)>.3&&through(camera.position,TWO,{x,y,z,hx:0,hz:1},.5,.5,1.5,c.beside?.12:0)!==null,dt)
      })
      seen=crew.some(c=>c.figure.group.visible)
      for(const c of all)c.figure.tick(dt)
    }
  }
}
