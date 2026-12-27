// The small aircraft in the player's hands, in the style of wheel.js: no physics engine, a thing that knows where it points, how fast it is and how
// far it leans. It flies by itself: without a key it keeps its height and its speed. Nobody can crash it. Over houses, trees and mountains it climbs
// in time, at the edge of the map it turns round, and it comes down to the ground only where there is room for its wings.
import {DIMENSIONS} from './drivers.js'

const {sin,cos,tan,exp,abs,sign,min,max,hypot,ceil,atan2}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),turned=a=>atan2(sin(a),cos(a)),near=(t,k)=>1-exp(-t*k)
// Metres and seconds. top, cruise, slow: how fast in the air with the gas open, without a key, and with the gas closed; lift: from where on it can
// leave the ground, self: from where on it does so without being asked; push, stop: gas and brakes on the ground; lock: how far the nose wheel turns;
// climb, sink: up and down; lean: the steepest bank, turn: how much more willingly than a real one it goes round; over: room above roofs and trees.
export const WINGS={top:60,cruise:42,slow:25,lift:23,self:37,push:4.6,stop:7,back:2.4,lock:.5,grip:9,climb:8.5,sink:7.5,lean:.8,turn:1.75,over:3.4,ceiling:1500}
// From the middle of the body to the main wheels, and from there to the wheel at the nose.
export const GEAR=1.6,BASE=1.65
// The parts that hit something: [how far forward, how far to the left, how high, radius]. The wings pass over whatever is lower than they are, and a lamp post beside a road does not stop them.
const PARTS=[3.4,2.2,1,-.2,-1.4,-2.6,-3.6].map(f=>[f,0,0,.6]).concat([1.7,3.4,5].flatMap(l=>[[1.7,l,2.45,.5],[1.7,-l,2.45,.5]]))
// How fast it meets the ground, and how much faster it may come down for every metre above it.
const TOUCH=.55,SOFT=.42
// Where it looks for things in its way: seconds ahead, and how far to both sides.
const AHEAD=[0,.35,.8,1.4,2.2,3.2,4.6,6.2,7.8],SIDE=[0,5.4,-5.4]

// `room`: the world around it, as in wheel.js, and `edge`: [x, z, x, z], the ends of the map.
export function flyer({x=0,y=0,z=0,yaw=0}={},room){
  const h=WINGS,[length,width]=DIMENSIONS.plane,half=length/2
  const car={kind:'plane',x,y,z,yaw,vx:0,vz:0,vy:0,steer:0,pitch:0,roll:0,way:0,lamps:0,air:false,height:0,free:true,slide:0,hit:0,wet:false,thrust:0,touch:0,held:false}
  const ahead=()=>car.vx*sin(car.yaw)+car.vz*cos(car.yaw)
  const beside=()=>-car.vx*cos(car.yaw)+car.vz*sin(car.yaw)       // to the right
  function go(v,s=0){const a=sin(car.yaw),b=cos(car.yaw);car.vx=a*v-b*s;car.vz=b*v+a*s}
  let strip=true

  function taxi(t,{gas,turn,hand}){
    let v=ahead(),s=beside()
    if(gas>0)v+=t*gas*(v<-.2?h.stop:h.push*max(.1,1-(v/h.top)**2))
    else if(gas<0)v+=t*gas*(v>.2?h.stop:v>-h.back?1.6:0)
    v-=sign(v)*min(abs(v),((gas>0?.05:.9)+.0008*v*v+(hand?6:0))*t)
    // The faster, the less the nose wheel turns. It goes round its main wheels, not round its middle.
    car.steer+=(turn/(1+(abs(v)/5)**1.7)-car.steer)*near(t,7)
    const a=sin(car.yaw),b=cos(car.yaw);go(v,s)
    car.yaw=turned(car.yaw-v/BASE*tan(car.steer*h.lock)*t)
    car.x+=GEAR*(a-sin(car.yaw));car.z+=GEAR*(b-cos(car.yaw))
    v=ahead();s=beside()*exp(-t*h.grip);go(v,s);car.way+=v*t
  }
  function fly(t,{gas,turn,down}){
    let v=hypot(car.vx,car.vz)
    // Uphill it gets slower, downhill faster.
    let goal=gas>0?h.cruise+(h.top-h.cruise)*gas:h.cruise+(h.cruise-h.slow)*gas
    // Low over a place where it can land, and on its way down: flaps out.
    if(down&&strip&&car.height<30&&gas<=0)goal=min(goal,h.slow+5)
    v+=(clamp(goal-car.vy*.8,h.slow-3,h.top+8)-v)*near(t,.6)
    car.steer+=(turn-car.steer)*near(t,2.6)
    car.yaw=turned(car.yaw-9.81*tan(car.steer*h.lean)/v*h.turn*t);go(v);car.way+=v*t
  }
  // At the edge of the map it turns back towards the middle, whatever the hand says.
  function home(turn){
    if(!room.edge)return turn
    const [a,b,c,d]=room.edge,m=520
    if(!(car.x<a+m&&car.vx<0||car.x>c-m&&car.vx>0||car.z<b+m&&car.vz<0||car.z>d-m&&car.vz>0))return turn
    const off=turned(atan2((a+c)/2-car.x,(b+d)/2-car.z)-car.yaw)
    return abs(off)<.5?turn:off>0?-1:1
  }
  // What lies on its way: how fast it has to climb to get over all of it, and whether the ground below is free and flat enough to roll on.
  // Whoever comes down looks no further than to the spot where the wheels touch.
  function look(down){
    const v=hypot(car.vx,car.vz),bend=-9.81*tan(car.steer*h.lean)/max(v,10)*h.turn,until=Math.log(1+max(0,car.height)*SOFT/TOUCH)/SOFT+.7,here=room.floor(car.x,car.z,car.y+.4)
    let x=car.x,z=car.z,yaw=car.yaw,before=0,must=-Infinity,high=-Infinity,flat=here!==null
    for(const t of AHEAD){
      if(down&&flat&&t>=until)break
      // What is there may begin right behind the spot before.
      const dt=t-before,soon=max((before+t)/2,.45);yaw+=bend*dt*.5;x+=sin(yaw)*v*dt;z+=cos(yaw)*v*dt;yaw+=bend*dt*.5;before=t
      const a=sin(yaw),b=cos(yaw)
      for(const s of t<1.5?SIDE:[0]){
        const px=x+b*s,pz=z-a*s,over=room.top(px,pz,car.y),land=room.floor(px,pz,(here??over)+1.2)
        // Under a wing something low may stand. Under the wheels nothing.
        const open=land!==null&&here!==null&&abs(land-here)<.35+abs(t)*.25&&over<=land+(s?1.5:.12)
        if(t<1.5&&!open)flat=false
        if(!t)high=max(high,over)
        must=max(must,open?-Infinity:(over+h.over-car.y)/soon)
      }
    }
    return {here,high,must,flat}
  }
  function climb(dt,up,down){
    const {here,high,must,flat}=look(down),v=hypot(car.vx,car.vz),level=here??high
    strip=car.free=flat
    let goal=up?h.climb*clamp((v-h.slow+8)/12,.3,1.15):down?-h.sink:0
    if(up)goal=min(goal,(h.ceiling-car.y)*.4)
    // The last metres it comes down softly, and it lifts its nose for that.
    if(goal<0&&flat)goal=max(goal,-(TOUCH+max(0,car.y-level)*SOFT))
    // Whoever wants to come down here, and cannot, gets to know it.
    car.held=Boolean(down&&!flat&&must>-1)
    const forced=must>goal;goal=max(goal,min(must,30))
    car.vy+=(goal-car.vy)*near(dt,forced?4.6:goal>car.vy?3.2:1.9);car.y+=car.vy*dt
    if(flat&&car.y<=level+.02&&car.vy<=0){car.touch=-car.vy;car.y=level;car.vy=0;car.air=false}
    else if(!flat&&car.y<high+.8){car.y+=(high+.8-car.y)*near(dt,9);car.vy=max(0,car.vy)}
    car.height=max(0,car.y-level)
  }
  // Out of what it has run into, as in wheel.js.
  function push(){
    let px=0,pz=0,turn=0,most=0
    const a=sin(car.yaw),b=cos(car.yaw)
    for(const [f,l,up,size] of PARTS){
      const ox=a*f+b*l,oz=b*f-a*l,p={x:car.x+ox,y:car.y+up,z:car.z+oz},to=room.aside(p,size),dx=to.x-p.x,dz=to.z-p.z,far=hypot(dx,dz)
      if(far<1e-4)continue
      most=max(most,far);if(abs(dx)>abs(px))px=dx
      if(abs(dz)>abs(pz))pz=dz
      turn+=dx*oz-dz*ox
    }
    if(!most)return 0
    car.x+=px;car.z+=pz;car.yaw=turned(car.yaw+clamp(turn/(half*half),-.05,.05))
    const n=hypot(px,pz)||1,into=(car.vx*px+car.vz*pz)/n
    if(into<0){car.vx-=1.15*into*px/n;car.vz-=1.15*into*pz/n;car.hit=max(car.hit,-into)}
    return most
  }
  let tight=Infinity
  function stand(from){
    let left=push()
    for(let i=0;i<4&&left>.02;i++)left=push()
    if(left>.12&&left>tight+.01){car.x=from.x;car.z=from.z;car.yaw=from.yaw;car.hit=max(car.hit,hypot(car.vx,car.vz)*.7);car.vx*=-.1;car.vz*=-.1}
    else tight=left
  }
  // input: gas and turn from -1 to 1 (turn: 1 is right), hand: brakes; up, down: the stick.
  car.step=(dt,input)=>{
    const {hand=false,up=0,down=0}=input,gas=clamp(input.gas??0,-1,1),turn=clamp(input.turn??0,-1,1)
    car.hit=0;car.wet=car.held=false;car.touch=0
    if(car.air){
      const n=max(1,ceil(dt*45)),t=dt/n
      for(let i=0;i<n;i++){fly(t,{gas,turn:home(turn),down});car.x+=car.vx*t;car.z+=car.vz*t;climb(t,up,down);if(!car.air)break}
    }else{
      const n=max(1,ceil(dt*90),ceil(hypot(car.vx,car.vz)*dt/.33)),t=dt/n
      for(let i=0;i<n;i++){
        const from={x:car.x,z:car.z,y:car.y,yaw:car.yaw}
        taxi(t,{gas,turn,hand});car.x+=car.vx*t;car.z+=car.vz*t
        stand(from)
        const under=room.floor(car.x,car.z,car.y+1.1)
        if(under===null||under>from.y+.55){car.wet=under===null;car.hit=max(car.hit,car.wet?0:hypot(car.vx,car.vz)*.6);car.x=from.x;car.z=from.z;car.vx*=-.18;car.vz*=-.18;break}
      }
      const v=ahead(),floor=room.floor(car.x,car.z,car.y+1.1);car.height=0;car.free=true
      if(floor!==null){if(car.y>floor+.06){car.vy-=9.81*dt;car.y=max(floor,car.y+car.vy*dt)}else{car.vy=0;car.y+=(floor-car.y)*near(dt,20)}}
      if(v>h.lift&&up||v>h.self&&gas>0&&!down){car.air=true;car.vy=1.2}
    }
    const v=ahead(),a=sin(car.yaw),b=cos(car.yaw),at=(f,l)=>room.floor(car.x+a*f+b*l,car.z+b*f-a*l,car.y+1.1)??car.y
    let nose=-.06*clamp((v-14)/12,0,1)*Number(up>0),bank=0
    if(car.air){
      // Close to the ground the nose comes up, further away it points where it goes.
      nose=-atan2(car.vy,max(v,10))*.8-(strip&&car.vy<0?.07*(1-clamp(car.height/14,0,1)):0)-.02;bank=car.steer*h.lean*clamp(car.height/6,.12,1)
    }else{nose+=clamp(atan2(at(GEAR,0)-at(GEAR+BASE,0),BASE),-.2,.2)+clamp(-gas,0,1)*.02*clamp(v/6,0,1);bank=clamp(atan2(at(GEAR,1.1)-at(GEAR,-1.1),2.2),-.2,.2)-v*car.steer*.006}
    car.pitch+=(nose-car.pitch)*near(dt,car.air?3:7);car.roll+=(bank-car.roll)*near(dt,car.air?6:9)
    // How hard the propeller works, for the ear and the eye. Nobody at the stick: it stands still after a while.
    car.thrust+=((car.air?.62+.38*gas-(down?.2:0):.16+.84*max(0,gas))-car.thrust)*near(dt,2.2)
    car.slide=car.air?0:abs(beside())
    return car
  }
  // The spot on the ground between its main wheels: around that it nods and leans. And the same thing as one more aircraft for aircraft.js.
  const pivot={x,y,z},shown={id:-1,kind:'small',livery:0,seed:.37,gear:1,phase:'parked'}
  Object.defineProperty(car,'pivot',{get(){pivot.x=car.x+GEAR*sin(car.yaw);pivot.y=car.y;pivot.z=car.z+GEAR*cos(car.yaw);return pivot}})
  Object.defineProperty(car,'plane',{get(){
    Object.assign(shown,car.pivot);shown.yaw=car.yaw;shown.pitch=-car.pitch;shown.roll=car.roll;shown.thrust=car.thrust
    shown.phase=car.air?'takeoff':car.thrust>.03?'in':'parked';return shown}})
  // Without anybody it runs down.
  car.rest=dt=>{car.thrust+=(0-car.thrust)*near(dt,.5);return car}
  Object.defineProperties(car,{speed:{get:ahead},kmh:{get:()=>Math.round(hypot(car.vx,car.vz)*3.6)},hx:{get:()=>sin(car.yaw)},hz:{get:()=>cos(car.yaw)}})
  // Where somebody gets off: beside the cabin, under the wing, at its left first.
  car.doors=(more=.35)=>{
    const a=sin(car.yaw),b=cos(car.yaw),w=width/2+more,l=half+more
    return [[w,1],[-w,1],[w,-1.2],[-w,-1.2],[0,-l],[0,l]].map(([left,on])=>({x:car.x+b*left+a*on,z:car.z-a*left+b*on}))
  }
  // Whom the cars see: the body, both wings, and a spot in front.
  car.seen=()=>{
    if(car.air&&car.height>3)return []
    const a=sin(car.yaw),b=cos(car.yaw)
    return [[half,0],[0,0],[-half,0],[1.7,4],[1.7,-4],[half+2+max(0,ahead())*.7,0]].map(([f,l])=>({x:car.x+a*f+b*l,z:car.z+b*f-a*l,r:width/2}))
  }
  return car
}
