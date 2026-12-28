// A car in the player's hands. No physics engine: a body that knows where it points and which way it goes. The tyres turn it, and
// what is left of its way to the side dies away as fast as they grip. With the hand brake they grip less, and the tail comes round.
// The tuk-tuk can do one thing more: nine paper lanterns on strings lift it off the road.
import {DIMENSIONS} from './drivers.js'

const {sin,cos,tan,exp,abs,sign,min,max,hypot,ceil}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),turned=a=>Math.atan2(sin(a),cos(a))
// Metres and seconds. top: how fast; push: how it gathers speed; stop: brakes; base: between the axles; lock: front wheels, radians;
// grip: how fast a slide dies away.
export const HANDLING={
  car:{top:25,push:6.6,stop:12,base:2.72,lock:.6,grip:10},
  songthaew:{top:20,push:4.6,stop:9.5,base:3,lock:.54,grip:8},
  truck:{top:17,push:3,stop:8,base:4.3,lock:.52,grip:8},
  bus:{top:16,push:2.6,stop:7.5,base:5.9,lock:.52,grip:8},
  scooter:{top:19,push:6,stop:8.5,base:1.25,lock:.62,grip:9},
  tuktuk:{top:17,push:5.2,stop:9.5,base:2.05,lock:.7,grip:7.5},
  // On the River Ping nobody is in the way: 70 km/h down the middle, and it still slides through every bend.
  boat:{top:50,push:6,stop:6,base:10,lock:1,grip:2},
}
export const RIVER=-1.4
const BACK=5.5,HAND=6.5,LOOSE=1.5,FALL=9.81,CORNER=.34,RISE=8.4
// In the air: metres a second up, down and by itself; forward; how much a wind-blown thing keeps of its way.
export const AIR={up:4.6,down:4.2,sink:.35,top:19,push:4.2,drift:.9,turn:.95,ceiling:170}

// `room`: the world around it.
//   floor(x,z,y)   height of what carries a wheel there, not above y; null over water
//   aside(p,r)     where a round body of radius r at p={x,y,z} is pushed to, by houses, walls and other cars
//   lane(x,z,yaw)  optional nearest lane centre and tangent, {x,z,hx,hz}; it gently centres a car when the wheel is free
//   top(x,z,y)     the highest thing there, roofs and trees too: only the tuk-tuk asks, when it flies
//   water(x,z)     the height of the river there, or null: that is the floor of the boat
export function driver(kind,{x=0,y=0,z=0,yaw=0,speed=0}={},room){
  const h=HANDLING[kind],[length,width]=DIMENSIONS[kind],radius=width/2,half=length/2
  // Circles along the body, close enough together that no corner of a house fits between them, and a small one in each of its own
  // four corners: [how far forward, how far to the right, radius]. A boat is round at both ends.
  const boat=kind==='boat',rings=[],floor=boat?room.water:room.floor
  if(boat)for(const o of [5.8,2.9,0,-2.9,-5.8])rings.push([o,0,radius])
  else{
    const n=ceil((length-width)/(radius*1.2)),c=CORNER
    for(let i=0;i<=n;i++)rings.push([(half-radius)*(1-2*i/n),0,radius])
    for(const f of [1,-1])for(const r of [1,-1])rings.push([f*(half-c),r*(radius-c),c])
  }
  // under: the height of the road below the axles in the step before.
  let clock=0,under=null,blocked=0
  const car={kind,x,y,z,yaw,vx:sin(yaw)*speed,vz:cos(yaw)*speed,vy:0,steer:0,pitch:0,roll:0,way:0,lamps:0,air:false,height:0,free:true,slide:0,hit:0,wet:false}
  const ahead=()=>car.vx*sin(car.yaw)+car.vz*cos(car.yaw)
  const beside=()=>-car.vx*cos(car.yaw)+car.vz*sin(car.yaw)       // to the right
  function go(v,s){const a=sin(car.yaw),b=cos(car.yaw);car.vx=a*v-b*s;car.vz=b*v+a*s}

  // With no hand on the wheel, look a little toward the middle of the lane. The hook is optional: rooms without road knowledge keep
  // the old straight-ahead behaviour. Heading and side error work together, so it eases back instead of weaving across the paint.
  function centred(turn){
    if(turn||!room.lane||ahead()<1||boat||car.air)return turn
    const lane=room.lane(car.x,car.z,car.yaw)
    if(!lane||!Number.isFinite(lane.x+lane.z+lane.hx+lane.hz))return turn
    const side=(lane.x-car.x)*-lane.hz+(lane.z-car.z)*lane.hx
    const heading=turned(car.yaw-Math.atan2(lane.hx,lane.hz))
    return clamp(side*.11+heading*.7,-.38,.38)
  }

  function roll(t,{gas,turn,hand}){
    let v=ahead(),s=beside()
    if(gas>0)v+=t*gas*(v<-.2?h.stop:h.push*max(0,1-(v/h.top)**2))
    else if(gas<0)v+=t*gas*(v>.2?h.stop:v>-BACK?h.push*.8:0)
    // Air and tyres, and a foot off the pedal.
    const drag=(gas?.05:1.25)+.0022*v*v+(hand?HAND:0)
    v-=sign(v)*min(abs(v),drag*t)
    // The faster, the less a hand dares to turn the wheel.
    const goal=turn*h.lock/(1+(abs(v)/8)**1.7);car.steer+=(goal-car.steer)*(1-exp(-t*9))
    go(v,s);car.yaw=turned(car.yaw-v/h.base*tan(car.steer)*(hand?1.5:1)*t)
    v=ahead();s=beside()*exp(-t*(hand?LOOSE:h.grip));go(v,s);car.way+=v*t
  }
  // The long oar at the stern turns a boat even when it hardly moves, and at full speed within the width of the river.
  function row(t,{gas,turn}){
    let v=ahead(),s=beside()
    v+=t*(gas>0?gas*h.push*max(0,1-v/h.top):gas*(v>.2?h.stop:v>-4?h.push*.5:0));v-=sign(v)*min(abs(v),(.04+.009*v*v)*t)
    car.steer+=(turn-car.steer)*(1-exp(-t*3));go(v,s);car.yaw=turned(car.yaw-car.steer*(.11+.034*min(abs(v),5)+.014*clamp(abs(v)-5,0,15))*(v<-.3?-1:1)*t)
    v=ahead();s=beside()*exp(-t*h.grip);go(v,s);car.way+=v*t
  }
  function glide(t,{gas,turn}){
    let v=ahead(),s=beside()
    v+=t*(gas>0?gas*AIR.push*max(0,1-v/AIR.top):gas*AIR.push);v-=sign(v)*min(abs(v),(.35+.004*v*v)*t)
    car.steer+=(turn-car.steer)*(1-exp(-t*3));go(max(v,-4),s);car.yaw=turned(car.yaw-car.steer*AIR.turn*t);v=ahead();s=beside()*exp(-t*AIR.drift);go(v,s)
  }
  // Out of whatever it has run into: the push moves it and turns it, and takes the speed that led there. Between two walls that takes
  // more than one push. Gives back how far the last one was: what is left of a wall inside the car.
  function push(){
    let px=0,pz=0,turn=0,most=0
    const a=sin(car.yaw),b=cos(car.yaw)
    for(const [f,r,size] of rings){
      const ox=a*f-b*r,oz=b*f+a*r,p={x:car.x+ox,y:car.y,z:car.z+oz},to=room.aside(p,size),dx=to.x-p.x,dz=to.z-p.z,far=hypot(dx,dz)
      if(far<1e-4)continue
      if(far>most)most=far
      if(abs(dx)>abs(px))px=dx
      if(abs(dz)>abs(pz))pz=dz
      turn+=dx*oz-dz*ox
    }
    if(!most)return 0
    car.x+=px;car.z+=pz;car.yaw=turned(car.yaw+clamp(turn/(half*half),-.06,.06))
    const n=hypot(px,pz)||1,into=(car.vx*px+car.vz*pz)/n
    // Lose only the part of the velocity that points into the wall. Keeping the part along it lets a glancing car slide free.
    const back=boat?1.05:1
    if(into<0){car.vx-=back*into*px/n;car.vz-=back*into*pz/n;car.hit=max(car.hit,-into)}
    return most
  }
  // Somebody may take the wheel of a car that stands askew in a narrow lane: at first every push is right that makes it better.
  let tight=Infinity
  function stand(from){
    let left=push(),touched=left
    for(let i=0;i<4&&left>.02;i++)left=push()
    // Too narrow for it: it stays where it was, unless it stood no better there.
    if(left>.12&&left>tight+.01){car.x=from.x;car.z=from.z;car.yaw=from.yaw;car.hit=max(car.hit,hypot(car.vx,car.vz)*.7);car.vx*=-.1;car.vz*=-.1}
    else tight=left
    return touched
  }
  function level(){
    const a=sin(car.yaw),b=cos(car.yaw),at=(f,r)=>room.floor(car.x+a*f-b*r,car.z+b*f+a*r,car.y+1.1)
    return {front:at(h.base/2,0),back:at(-h.base/2,0),mid:at(0,0),left:at(0,-radius*.8),right:at(0,radius*.8)}
  }
  // Over a house, a tree or water it keeps a little height by itself, and it sees them coming. It lands only where it can stand.
  function hover(dt,up,down){
    const land=room.floor(car.x,car.z,car.y+.3),here=room.top?.(car.x,car.z,car.y)??land??-1.4,free=land!==null&&here<=land+.15
    let keep=free?land:here+1.1
    for(const t of [.4,1,1.8]){
      const x=car.x+car.vx*t,z=car.z+car.vz*t,over=room.top?.(x,z,car.y)
      // A river bank counts as well as a house.
      if(over!==undefined&&over>(land??here)+.25&&over>car.y-1.2)keep=max(keep,over+1.1)
    }
    const height=car.y-(land??here),goal=up?AIR.up*clamp((AIR.ceiling-height)/12,0,1):down?-AIR.down:-AIR.sink
    // The last metres it comes down softly. The lanterns answer slowly, but they catch it before the ground does.
    const soft=car.y<keep-.05?min(10,(keep-car.y)*2.2+.6):goal<0?max(goal,-.5-max(0,car.y-keep)*.9):goal
    car.vy+=(soft-car.vy)*(1-exp(-dt*(soft>car.vy&&!up?5.5:1.7)));car.y+=car.vy*dt
    if(free&&car.y<=land+.02&&car.vy<=0){car.y=land;car.vy=0;car.air=false}
    else if(!free&&car.y<here+.35){car.y=here+.35;car.vy=max(0,car.vy)}
    car.height=max(0,car.y-(land??here));car.free=free
  }
  // One leap over whoever is in the way, higher than a bus, onto the first free piece of road behind: `far` metres on in the direction `way`, or the
  // nearest spot that will do. Not into a wall, the river or somebody's roof.
  car.hop=(far=null,way=car.yaw)=>{
    if(boat||kind==='plane'||car.air||car.leap)return false
    const a=sin(way),b=cos(way),fits=d=>[-half+.6,0,half-.6].every(o=>{const x=car.x+a*(d+o),z=car.z+b*(d+o),y=floor(x,z,car.y+1.2);if(y===null||abs(y-car.y)>1.3)return false;const q=room.aside({x,y,z},radius);return hypot(q.x-x,q.z-z)<.3})
    const list=far===null?[13,14.5,16,17.5,19,20.5,22,23.5,11.5,10,8.5,7,0]:[far],d=list.find(fits);if(d===undefined)return false
    car.leap={y:car.y,t:0};car.yaw=turned(way);car.steer=0;car.vy=RISE;go(d/(2*RISE/FALL),0);under=null;return true
  }
  function leap(dt){
    const k=max(1,ceil(dt*90)),t=dt/k
    for(let i=0;i<k&&car.leap;i++){
      const {x,z}=car;car.x+=car.vx*t;car.z+=car.vz*t;car.vy-=FALL*t;car.y+=car.vy*t;car.leap.t+=t;car.height=max(0,car.y-car.leap.y)
      const q=room.aside({x:car.x,y:car.y,z:car.z},radius*.8);if(hypot(q.x-car.x,q.z-car.z)>.06&&car.vy>0){car.x=x;car.z=z;car.vx=car.vz=0}
      const below=floor(car.x,car.z,car.y+1.1);if(below===null&&car.vy<0){car.x=x;car.z=z;car.vx=car.vz=0}
      if(car.vy<0&&car.y<=(below??car.leap.y)+.01){car.y=below??car.leap.y;car.vy=0;car.height=0;car.leap=null;car.hit=3;under=null}
    }
    const calm=1-exp(-dt*9);car.pitch+=((car.leap?clamp(-car.vy*.03,-.24,.24):0)-car.pitch)*calm;car.roll+=-car.roll*calm;car.slide=0
    return car
  }
  // input: gas and turn from -1 to 1 (turn: 1 is right), hand: the hand brake; up, down: the lanterns of the tuk-tuk.
  car.step=(dt,input)=>{
    const {gas=0,turn=0,hand=false,up=0,down=0}=input,flies=kind==='tuktuk'
    car.hit=0;car.wet=false
    if(car.leap)return leap(dt)
    // Never further in one go than a third of a metre: no wall is that thin.
    const n=max(1,ceil(dt*90),ceil(hypot(car.vx,car.vz)*dt/.33)),t=dt/n,wheel=centred(clamp(turn,-1,1))
    if(flies)car.lamps+=((up?1:car.air?(down?.25:.62):0)-car.lamps)*(1-exp(-dt*2.6))
    const begun=[car.x,car.z];let touched=false
    for(let i=0;i<n;i++){
      const from={x:car.x,z:car.z,y:car.y,yaw:car.yaw}
      if(car.air)glide(t,{gas:clamp(gas,-1,1),turn:clamp(turn,-1,1)});else if(boat)row(t,{gas:clamp(gas,-1,1),turn:clamp(turn,-1,1)});else roll(t,{gas:clamp(gas,-1,1),turn:wheel,hand:hand&&!flies})
      car.x+=car.vx*t;car.z+=car.vz*t
      if(car.air){
        // A house in front that it has not climbed over yet: it waits at the wall.
        if((room.top?.(car.x,car.z,car.y)??-Infinity)>car.y+.1){car.x=from.x;car.z=from.z;car.vx*=.2;car.vz*=.2;break}
        continue
      }
      if(stand(from))touched=true
      const below=floor(car.x,car.z,car.y+1.1)
      // Water stops it at the edge, and so does a step higher than a kerb.
      if(below===null||below>from.y+.55){car.wet=below===null;car.hit=max(car.hit,car.wet?0:hypot(car.vx,car.vz)*.6);car.x=from.x;car.z=from.z;car.vx*=-.18;car.vz*=-.18;break}
    }
    // Gas held against a low obstruction: after a short, unmistakable pause, make the same safe little leap as the hop control.
    const moved=hypot(car.x-begun[0],car.z-begun[1])
    if(!boat&&!car.air&&gas>.35&&touched&&car.hit>.01&&moved<max(.012,dt*.3))blocked+=dt
    else blocked=max(0,blocked-dt*3)
    if(blocked>=.6){
      // A post with no known top is a wall, not a jump. Hop only when every touching part of the body is clear at the apex.
      const a=sin(car.yaw),b=cos(car.yaw),high=car.y+RISE*RISE/(2*FALL),clear=rings.every(([f,r,size])=>{const p={x:car.x+a*(f+.5)-b*r,y:high,z:car.z+b*(f+.5)+a*r},q=room.aside(p,size);return hypot(q.x-p.x,q.z-p.z)<.03})
      if(clear&&car.hop(7)){blocked=0;return car}else blocked=.45
    }
    if(flies&&!car.air&&up&&car.lamps>.55){car.air=true;car.vy=.6}
    let f={}
    if(boat){
      // It lies still in the water and is never quite still.
      clock+=dt;car.y=RIVER+.025*sin(clock*.9);car.height=0
      const k=1-exp(-dt*2),v=clamp(ahead(),-12,12);car.slide=0
      car.pitch+=(.007*sin(clock*1.1)-.004*v-car.pitch)*k;car.roll+=(.011*sin(clock*.8+1)+car.steer*v*.009-car.roll)*k
      return car
    }
    if(car.air){hover(dt,up,down);under=null}
    else{
      f=level();car.height=0
      if(f.mid!==null){
        // It stands on its axles. A slope lifts and lowers it at once, so that it neither sinks in uphill nor hangs in the air downhill; only a kerb is a step.
        const rest=f.front!==null&&f.back!==null&&abs(f.front-f.back)<h.base*.6?(f.front+f.back)/2:f.mid
        if(under!==null&&abs(rest-under)<=.5*moved+.002)car.y+=rest-under
        under=rest
        if(car.y>rest+.06){car.vy-=FALL*dt;car.y=max(rest,car.y+car.vy*dt)}else{car.vy=0;car.y+=(rest-car.y)*(1-exp(-dt*20))}
      }else under=null
    }
    const calm=1-exp(-dt*9),v=ahead(),s=beside(),lift=car.air?0:1
    const nose=lift*Math.atan2((f.back??car.y)-(f.front??car.y),h.base),lean=lift*Math.atan2((f.left??car.y)-(f.right??car.y),radius*1.6)
    // It dips when it brakes and leans out of a bend; in the air it leans into it.
    car.pitch+=(clamp(nose,-.5,.5)+(car.air?v*.005-car.vy*.012:-clamp(gas,-1,1)*.02*(abs(v)<h.top*.9?1:0))-car.pitch)*calm
    car.roll+=(clamp(lean,-.35,.35)+(car.air?car.steer*.24:kind==='scooter'?clamp(v*v/h.base*tan(car.steer)/FALL,-.5,.5):-v*v/h.base*tan(car.steer)*.0042)-car.roll)*calm
    car.slide=car.air?0:abs(s)
    return car
  }
  Object.defineProperties(car,{speed:{get:ahead},kmh:{get:()=>Math.round(hypot(car.vx,car.vz)*3.6)},hx:{get:()=>sin(car.yaw)},hz:{get:()=>cos(car.yaw)}})
  // Where somebody gets off: at the kerb first, that is on the left, then right, behind, in front.
  car.doors=(more=.35)=>{
    if(boat){
      // A gangplank reaches two metres.
      const a=sin(car.yaw),b=cos(car.yaw),list=[]
      for(const far of [more,more+.9,more+1.9]){
        for(const on of [0,3,-3,5.6,-5.6])for(const k of [1,-1])list.push([k*(radius+far),on])
        list.push([0,-half-far],[0,half+far])
      }
      return list.map(([left,on])=>({x:car.x+b*left+a*on,z:car.z-a*left+b*on}))
    }
    const a=sin(car.yaw),b=cos(car.yaw),w=radius+more,l=half+more
    return [[w,0],[w,-l*.6],[-w,0],[-w,-l*.6],[0,-l],[0,l]].map(([left,on])=>({x:car.x+b*left+a*on,z:car.z-a*left+b*on}))
  }
  // Whom the others see: nose, middle and tail, and a spot in front as far as it goes in the next moment. `by`: that spot is only where it will be. One that
  // drives in front of it must not brake for that.
  car.seen=()=>boat||car.air&&car.height>2.5||car.leap&&car.height>1.3?[]:[half,0,-half,half+2+max(0,ahead())*.7].map((o,i)=>({x:car.x+sin(car.yaw)*o,z:car.z+cos(car.yaw)*o,r:radius,...i===3?{by:car}:{}}))
  return car
}

// The nine lanterns: each hangs on its string and lags behind, like a balloon in a hand.
export const LANTERNS=9
export function strings(seed=3){
  // Three rows of three, as they are tied: no string crosses another. Those in the middle rise highest.
  const list=Array.from({length:LANTERNS},(_,i)=>{
    const across=i%3-1,row=Math.floor(i/3)-1,odd=k=>((i*k+seed)*.618)%1-.5,mid=2-Math.abs(across)-Math.abs(row)
    return {rest:{x:across*.92+odd(7)*.3,y:2.35+mid*.34+odd(3)*.5,z:-.35-row*.86+odd(5)*.34},at:{x:0,y:0,z:0},v:{x:0,y:0,z:0},phase:i*1.7}
  })
  let fresh=true
  return {list,reset(){fresh=true},step(dt,car,clock){
    const a=sin(car.yaw),b=cos(car.yaw)
    for(const l of list){
      const gx=car.x+b*l.rest.x+a*l.rest.z,gz=car.z-a*l.rest.x+b*l.rest.z,gy=car.y+1.85+l.rest.y*(.8+.2*car.lamps)
      if(fresh){Object.assign(l.at,{x:gx,y:gy,z:gz});Object.assign(l.v,{x:0,y:0,z:0});continue}
      const steps=max(1,ceil(dt*60)),t=dt/steps
      for(let i=0;i<steps;i++){
        l.v.x+=((gx+.1*sin(clock*.9+l.phase)-l.at.x)*26-l.v.x*5.2)*t;l.v.y+=((gy+.07*sin(clock*1.3+l.phase)-l.at.y)*26-l.v.y*5.2)*t;l.v.z+=((gz+.1*cos(clock*.8+l.phase)-l.at.z)*26-l.v.z*5.2)*t
        l.at.x+=l.v.x*t;l.at.y+=l.v.y*t;l.at.z+=l.v.z*t
      }
    }
    fresh=false
  }}
}
