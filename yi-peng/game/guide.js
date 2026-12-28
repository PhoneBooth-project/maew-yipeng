// "Take me there": whoever is played runs along the way by itself, or the car drives there by itself. Both move through the ordinary
// controls, a stick and a wheel in invisible hands: walls stay walls, other cars stay in the way. What the guide knows of streets is
// in route.js, what it knows of the next few steps in footing.js. No picture here: guide-line.js draws the way, guide-panel.js the words.
import {along,cruise,laneOf,progress,speeds,trace,turnList} from './route.js'
import {circlePolygonPenetration} from './collision.js'
import {DIMENSIONS} from './drivers.js'
import {HANDLING} from './wheel.js'
import {straight,stepper,wayRound} from './footing.js'

const {abs,min,max,hypot,sin,cos,atan,atan2,sqrt,sign,floor}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),wrap=a=>atan2(sin(a),cos(a)),soft=t=>(t=clamp(t,0,1),t*t*(3-2*t))
// Metres a second on foot, and how many of a car's own seconds go by in one: x1, x2, x4.
export const RUN=5,PACES=[1,2,4]
// How long somebody pushes against a wall before looking for a way round; how long a car waits behind another.
const STUCK=.75,PATIENT=5.5,TIRED=13,LIFTS=9

// world: collision.js. room: what a car asks of the city (wheel.js). nets: {feet(),wheels()} of route.js, made when first needed.
// act: what the game does for the guide: summon(spot), board(), leave(), hop(x,y,z), honk(), show(goal,seconds), said(kind,goal).
export function guide({world,room,traffic,nets,act,wet=()=>false,random=Math.random}){
  let job=null,pace=1,clock=0,hops=0,lifts=0,replans=0,passes=0,shies=0,vaults=0
  const free=(x,z,r=.36)=>{
    for(const {polygon,box} of world.nearbyPolygons(x,z,r))if(x>box.minX-r&&x<box.maxX+r&&z>box.minZ-r&&z<box.maxZ+r&&circlePolygonPenetration(x,z,r,polygon))return false
    return !wet(x,z)
  }
  const floorAt=(x,z,y)=>world.floorHeight(x,z,y)?.y??null
  const leg=()=>job&&!job.paused?job.legs[job.i]??null:null

  // ---- lines
  // One line out of the spot where somebody is, a traced route and the last steps.
  function joined(before,route,after=[]){
    const x=[],z=[],s=[],of=[]
    const add=(u,v,k)=>{const i=x.length;if(i){const d=hypot(u-x[i-1],v-z[i-1]);if(d<.06)return;s.push(s[i-1]+d)}else s.push(0);x.push(u);z.push(v);of.push(k)}
    for(const p of before)add(p[0],p[1],-1)
    if(route)for(let i=0;i<route.x.length;i++)add(route.x[i],route.z[i],route.leg[i])
    for(const p of after)add(p[0],p[1],1e9)
    if(x.length<2){x.push(x[0]+.01);z.push(z[0]);s.push(.01);of.push(of[0]??-1)}
    return {x,z,s,leg:of,length:s.at(-1)}
  }
  // The turns of the net, in metres of the line.
  const turnsOn=(path,list)=>list.map(t=>{let i=path.leg.findIndex(k=>k>=t.leg);if(i<0)i=path.x.length-1;return {...t,s:path.s[i]}})
  // The streets near a spot; in a forest or on a beach the next one is farther off.
  const snap=(net,x,z,reach,most,price=1)=>{for(const r of [reach,reach*4,reach*16]){const list=net.near(x,z,r);if(list.length)return list.slice(0,most).map(s=>({edge:s.edge,at:s.at,cost:s.off*price}))}return []}
  const body=()=>{const b=act.body?.();return b?{radius:b.radius+.02,height:b.height,climb:b.step}:{}}
  // Where somebody can stand who wants to go to a spot that lies in a house or in the river: the nearest such place.
  function stand([x,z]){
    const ok=(u,v)=>free(u,v,.45)&&!wet(u,v)&&floorAt(u,v,1500)!==null
    if(ok(x,z))return [x,z]
    for(let r=1.5;r<60;r+=1.5)for(let k=0;k<Math.ceil(r*2.5);k++){const a=k/Math.ceil(r*2.5)*2*Math.PI;if(ok(x+sin(a)*r,z+cos(a)*r))return [x+sin(a)*r,z+cos(a)*r]}
    const s=nets.feet().near(x,z,900)[0];return s?[s.x,s.z]:[x,z]
  }

  // ---- on foot
  function planWalk(l,p,blocked=null){
    const net=nets.feet(),[gx,gz]=l.to,far=hypot(gx-p.x,gz-p.z),tail=l.tail?.length?l.tail:null,end=tail?tail[0]:l.to
    const route=net.find(snap(net,p.x,p.z,80,14,1.4),snap(net,end[0],end[1],tail?5:70,tail?6:12,1.4),{blocked})
    let path=null,turns=[]
    if(route){
      // On the side of the street where nothing stands, a step off the kerb.
      const sides=[1,-1].map(k=>{let n=0;for(const e of route.edges){const w=net.way(e);if(!w.street)continue;for(const t of [.25,.75]){const o=(w.half+.15)*k,a=net.len[e]*t;if(!free(net.X[net.A[e]]+net.ux[e]*a+net.uz[e]*o,net.Z[net.A[e]]+net.uz[e]*a-net.ux[e]*o))n++}}return n}),k=sides[0]<=sides[1]?1:-1
      const aside=(e,at)=>{
        const w=net.way(e);if(!w.street)return 0
        for(const o of [w.half+.15,w.half-.35,w.half-1.1,w.half*.45])if(o>0&&free(net.X[net.A[e]]+net.ux[e]*at+net.uz[e]*o*k,net.Z[net.A[e]]+net.uz[e]*at-net.ux[e]*o*k))return o*k
        return 0
      }
      const line=trace(net,route,aside,{step:2.4,radius:2.2});path=joined([[p.x,p.z]],line,tail?tail.slice(1):[l.to]);turns=turnsOn(path,turnList(net,route))
    }
    Object.assign(l,{path,turns,route,net,d:0,mark:0,since:0,search:null,asked:clock,least:undefined,leastAt:clock})
    // Not far: over the open ground, when that is shorter than along the streets.
    if(!path||far<60||!straight(stepper(world,body()),p,{x:path.x[1],z:path.z[1]})&&hypot(path.x[1]-p.x,path.z[1]-p.z)>1.5){
      if(far<60||!path)l.search={kind:'direct',run:wayRound(world,p,{x:gx,z:gz},{reach:far+30,most:far<60?9000:30000,near:.8,body:{...body(),drop:3.5}})}
      else l.search=round(l,p,0)
    }
    return Boolean(path||l.search)
  }
  // Back to the line, somewhere ahead, round what is in the way.
  function round(l,p,tries){
    const spots=[],from=l.d+(tries?4:1.5),to=min(l.path.length,l.d+(tries?46:30));for(let s=from;s<to;s+=.8)spots.push({...along(l.path,s),s});if(!spots.length)spots.push({...along(l.path,l.path.length),s:l.path.length})
    const run=wayRound(world,p,(x,z)=>spots.some(q=>abs(q.x-x)<.5&&abs(q.z-z)<.5),{toward:spots[min(spots.length-1,tries?14:8)],reach:tries?55:38,most:tries?16000:7000,cars:tries<2,body:{...body(),drop:3.5}})
    return {kind:'round',run,spots}
  }
  function follow(l,points,from){
    // The found steps, then what is left of the line.
    const rest=[],{path}=l,i0=path.s.findIndex(s=>s>=from);if(i0>=0)for(let i=i0;i<path.x.length;i++)rest.push(i)
    const before=points.map(p=>[p.x,p.z]),line=joined(before,rest.length?{x:rest.map(i=>path.x[i]),z:rest.map(i=>path.z[i]),leg:rest.map(i=>path.leg[i])}:null)
    // The way round may be longer. But whoever starts out again and again from the same spot is caught.
    const p=points[0];l.same=l.roundAt&&hypot(l.roundAt.x-p.x,l.roundAt.z-p.z)<2.5?(l.same??0)+1:0;l.roundAt=p;l.least=undefined;l.leastAt=clock
    l.path=line;l.turns=turnsOn(line,(l.turns??[]).filter(t=>t.s>=from-1));l.d=0;l.mark=0;l.since=0
    if(l.same>3){l.same=0;hop(l,p)}
  }
  function hop(l,p){
    // Nothing helps: a small leap along the way, as a cat does. The third one goes to where this leg ends.
    l.hops=(l.hops??0)+1
    if(l.hops<3)for(let s=l.d+3;s<min(l.path.length,l.d+24);s+=1){
      const q=along(l.path,s),y=floorAt(q.x,q.z,p.y+2.2)??floorAt(q.x,q.z,p.y+40);if(y===null||wet(q.x,q.z)||!free(q.x,q.z,.3))continue
      hops++;act.hop?.(q.x,y,q.z);l.d=s;l.mark=s;l.since=0;l.tries=0;return
    }
    const [x,z]=stand(l.to),y=floorAt(x,z,p.y+40);hops++;act.hop?.(x,y??p.y,z);l.to=[x,z];next()
  }
  // The stick for whoever is on foot: which way in the world, or null while nobody is led.
  function walk(dt,p,speed=0){
    const l=leg();if(l?.do!=='walk')return null
    if(!l.path&&!l.search&&!planWalk(l,p)){act.said?.('lost',job.goal);stop();return null}
    if(l.search){
      const got=l.search.run.run(3.2)
      if(got==='busy')return STAND
      const {kind,run,spots}=l.search;l.search=null
      if(got==='found'){
        const long=run.path.reduce((sum,q,i)=>i?sum+hypot(q.x-run.path[i-1].x,q.z-run.path[i-1].z):0,0)
        if(kind==='direct'){if(!l.path||long<l.path.length*1.12+3){l.path=joined(run.path.map(q=>[q.x,q.z]),null,[l.to]);l.turns=[];l.d=l.mark=l.since=0}}
        else{const end=run.path.at(-1),at=spots.reduce((a,b)=>hypot(a.x-end.x,a.z-end.z)<=hypot(b.x-end.x,b.z-end.z)?a:b);follow(l,run.path,at.s)}
      }else if(kind==='round'){
        l.tries=(l.tries??0)+1
        if(l.tries<2)l.search=round(l,p,l.tries)
        else if(l.tries<4&&l.route){
          // This street is closed, whatever the map says.
          job.blocked??=new Map();const k=l.path.leg[max(0,l.path.s.findIndex(s=>s>l.d+2))];const e=l.route.edges[clamp(k,0,l.route.edges.length-1)]
          for(const b of [e,l.net.back[e]])if(b>=0)job.blocked.set(b,300)
          replans++;const {tries}=l;planWalk(l,p,job.blocked);l.tries=tries
        }else hop(l,p)
        return STAND
      }else if(!l.path){act.said?.('lost',job.goal);stop();return null}
      return STAND
    }
    const {path}=l,here=progress(path,p.x,p.z,l.d,9,2.5)
    // Somebody was put somewhere else: from there, anew.
    if(here.off>9){replans++;planWalk(l,p,job.blocked);return STAND}
    l.d=max(l.d-.6,here.d);const left=path.length-l.d
    // Whoever has come no nearer for a while tries another street, and then takes a leap.
    if(!(left>=(l.least??Infinity)-1)){l.least=left;l.leastAt=clock}
    else if(clock-l.leastAt>8){l.leastAt=clock;l.least=Infinity;hop(l,p);return STAND}
    if(left<.55||hypot(l.to[0]-p.x,l.to[1]-p.z)<.6){next();return STAND}
    l.since+=dt
    if(l.since>STUCK){
      if(l.d-l.mark<.5){l.search=round(l,p,0);l.mark=l.d;l.since=0;return STAND}
      if(l.d-l.mark>3)l.tries=0
      l.mark=l.d;l.since=0
    }
    // As far ahead as one can go straight: round a corner it looks at its own feet, and slows down.
    const step=l.step??=stepper(world,body());let q=null,look=.9+speed*.2
    for(const k of [1,.6,.34,.2]){q=along(path,l.d+look*k);if(k===.2||straight(step,p,q,.45)!==null){look*=k;break}}
    const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz)||1,push=left<1.6?clamp(left/1.6,.45,1):1
    return {x:dx/d*push,z:dz/d*push,run:look>.95&&(left>1.4||l!==job.legs.at(-1))}
  }

  // ---- behind a wheel
  // Lanes: at the kerb, but on the right side in time for a turn to the right.
  function lanes(net,route,kerb){
    const n=route.edges.length,want=new Float32Array(n),start=new Float32Array(n);let ahead=Infinity,right=false
    for(let i=n-1;i>=0;i--){
      const e=route.edges[i],w=net.way(e),l=net.len[e]
      if(i<n-1){const a=atan2(net.ux[e]*net.uz[route.edges[i+1]]-net.uz[e]*net.ux[route.edges[i+1]],net.ux[e]*net.ux[route.edges[i+1]]+net.uz[e]*net.uz[route.edges[i+1]]);if(abs(a)>.6){ahead=0;right=a>0}}
      want[i]=laneOf(w,right&&ahead<85?w.lanes-1:0);ahead+=l
    }
    for(let i=0;i<n;i++){
      if(!i){start[0]=want[0];continue}
      const e=route.edges[i-1],f=route.edges[i],turn=net.ux[e]*net.ux[f]+net.uz[e]*net.uz[f]<.82,l=net.len[e]
      start[i]=turn?want[i]:start[i-1]+clamp(want[i-1]-start[i-1],-.15*l,.15*l)
      const w=net.way(f);start[i]=clamp(start[i],-w.half+1.2,w.half-1.2)
    }
    return (e,at,s,i)=>{
      const o=start[i]+clamp(want[i]-start[i],-.15*at,.15*at),left=route.metres-s
      return kerb&&left<26?o+(net.way(e).half-1.3-o)*soft(1-left/26):o
    }
  }
  function planDrive(l,car,blocked=null){
    const net=nets.wheels(),[kx,kz,kyaw]=l.to,v=abs(car.speed??0)
    const starts=[60,240,1200].map(r=>net.near(car.x,car.z,r)).find(l=>l.length)?.slice(0,24).map(s=>{const a=net.ux[s.edge]*sin(car.yaw)+net.uz[s.edge]*cos(car.yaw);return {edge:s.edge,at:s.at,cost:s.off*.45+(1-a)*(4+v)}})??[]
    let goals=net.near(kx,kz,12).filter(s=>kyaw===undefined||net.ux[s.edge]*sin(kyaw)+net.uz[s.edge]*cos(kyaw)>.7).slice(0,5).map(s=>({edge:s.edge,at:s.at,cost:s.off*.2}))
    if(!goals.length)goals=([160,700,2500].map(r=>net.near(kx,kz,r)).find(l=>l.length)??[]).slice(0,6).map(s=>({edge:s.edge,at:s.at,cost:s.off}))
    const route=net.find(starts,goals,{blocked});if(!route)return false
    const path=trace(net,route,lanes(net,route,true),{step:2,radius:6}),top=HANDLING[car.kind]?.top??17
    if(path.x.length<2)return false
    const list=turnList(net,route),line={...path,turns:null}
    const side=car.kind==='bus'||car.kind==='truck'?1.9:2.6,limit=i=>cruise(net.way(route.edges[path.leg[i]]).k)
    // v: how fast it goes at every point of the line; quick: while it passes somebody.
    line.v=speeds(path,i=>min(limit(i),top*.86),{side});line.quick=speeds(path,i=>min(limit(i)*1.4,top*.95),{side})
    Object.assign(l,{path:line,turns:turnsOn(line,list),route,net,d:0,wait:0,still:0,back:null,fly:null,over:null,sliding:false,slow:0,swung:0,even:0,level:undefined,asked:clock})
    smoothOut(l,car,170)
    return true
  }
  // Houses that stand in a lane, a wall that sticks out: the line gives way to them, in a soft curve, a piece at a time.
  function smoothOut(l,car,to){
    const {path}=l,n=path.x.length,r=DIMENSIONS[car.kind][1]/2+.22,movers=world.movers,first=max(1,path.s.findIndex(s=>s>=(l.even??0)));let last=first
    while(last<n-1&&path.s[last]<to)last++
    world.movers=null
    try{for(let pass=0;pass<2;pass++){
      const push=new Float32Array(last+1);let any=false
      for(let i=first;i<=last;i++){
        const h=along(path,path.s[i]),y=room.floor(path.x[i],path.z[i],(l.level??car.y)+4)??car.y,q=room.aside({x:path.x[i],y,z:path.z[i]},r),o=(q.x-path.x[i])*h.hz-(q.z-path.z[i])*h.hx;l.level=y
        if(abs(o)>.02){push[i]=clamp(o,-3.4,3.4);any=true}
      }
      if(!any)break
      const left=push.map(v=>max(0,v)),right=push.map(v=>max(0,-v))
      for(const a of [left,right]){for(let i=first+1;i<=last;i++)a[i]=max(a[i],a[i-1]-.15*(path.s[i]-path.s[i-1]));for(let i=last-1;i>=first;i--)a[i]=max(a[i],a[i+1]-.15*(path.s[i+1]-path.s[i]))}
      const x=Float64Array.from(path.x),z=Float64Array.from(path.z)
      for(let i=first;i<=last;i++){
        const o=left[i]-right[i];if(abs(o)<.01)continue
        const a=max(0,i-1),b=min(n-1,i+1),dx=x[b]-x[a],dz=z[b]-z[a],d=hypot(dx,dz)||1;path.x[i]+=dz/d*o;path.z[i]-=dx/d*o
        if(max(left[i],right[i])>.35){path.v[i]=min(path.v[i],6);path.quick[i]=min(path.quick[i],6)}
      }
    }}finally{world.movers=movers}
    // And it slows down for that in time.
    for(let i=min(last+1,n-2);i>=0&&path.s[i]>l.d-1;i--)for(const v of [path.v,path.quick])v[i]=min(v[i],sqrt(v[i+1]**2+4.4*(path.s[i+1]-path.s[i])))
    l.even=path.s[last]
  }
  // What stands on the line in front of the car, a car or somebody on foot: {gap, v, dot, index} or null. Walls stop it by themselves.
  // `lane`: how far to the left of the line it will be at a spot of it.
  function ahead(l,car,range,lane=()=>0,from=null){
    const [length,width]=DIMENSIONS[car.kind],s0=(from??l.d)+length/2+.2
    const people=(act.people?.()??[]).filter(p=>abs(p.x-car.x)<range+4&&abs(p.z-car.z)<range+4)
    for(let s=s0;s<min(l.path.length+1.5,s0+range);s+=1.5){
      const p=along(l.path,s),o1=lane(s);if(o1){p.x+=p.hz*o1;p.z-=p.hx*o1}
      if(people.length&&people.some(q=>hypot(q.x-p.x,q.z-p.z)<width/2+.75))return {gap:s-s0,v:0,dot:1,index:-1,long:.6,speed:0,s}
      const hit=traffic.nearestVehicle(p.x,p.z,width/2+.25);if(!hit)continue
      const o=traffic.pose(hit.index);if(!o)continue
      // Not itself, and not one that is beside it while it is still squeezing past.
      const dx=o.x-car.x,dz=o.z-car.z;if(dx*sin(car.yaw)+dz*cos(car.yaw)<-.5)continue
      const dot=o.hx*p.hx+o.hz*p.hz;return {gap:s-s0,v:dot*(o.speed??0),dot,index:hit.index,long:o.length??4.6,speed:o.speed??0,s}
    }
    return null
  }
  // Somebody from the side who will be there when it gets there: metres until then. The others see it only when it is in front of them.
  function crossing(l,car,v){
    const D=traffic.drivers,n=traffic.count;if(!D||v<2.5)return Infinity
    const a=sin(car.yaw),b=cos(car.yaw),half=DIMENSIONS[car.kind][0]/2,at=[];let near=Infinity
    for(let i=0;i<n;i++){
      if(!D.ON[i]||D.speed[i]<1)continue
      const dx=D.X[i]-car.x,dz=D.Z[i]-car.z;if(abs(dx)>42||abs(dz)>42||dx*a+dz*b<1)continue
      const dot=D.HX[i]*a+D.HZ[i]*b;if(dot>.86||dot<-.93)continue
      for(let k=1;k<6;k++){
        const t=k*.45,q=at[k]??=along(l.path,l.d+v*t,{}),x=D.X[i]+D.HX[i]*D.speed[i]*t,z=D.Z[i]+D.HZ[i]*D.speed[i]*t
        if(hypot(x-q.x,z-q.z)<2.9+half*.35){near=min(near,v*t-half);break}
      }
    }
    return near
  }
  // A red light in front, where the map has lights: metres from the nose of the car to the line, or Infinity.
  function light(car,far=75){
    const plan=traffic.crossings,clock=traffic.lights;if(!plan||!clock)return Infinity
    const a=sin(car.yaw),b=cos(car.yaw),nose=DIMENSIONS[car.kind][0]/2;let near=Infinity
    for(const arm of plan.arms){
      const f=plan.found[arm.signal],dx=car.x-f.x,dz=car.z-f.z,space=-(dx*arm.ux+dz*arm.uz+arm.back)-nose
      if(space<-nose||space>far||a*arm.ux+b*arm.uz<.7)continue
      // On a street with two directions only the left half is ours.
      const side=dx*arm.uz-dz*arm.ux;if(abs(side)>arm.half+.6||!arm.one&&side<-.6)continue
      if(clock.halt(f.node.id,arm.edge.id,arm.ux,arm.uz)>=0)near=min(near,space)
    }
    return near
  }
  const roomy=(car,x,z,y=car.y)=>{const r=DIMENSIONS[car.kind][1]/2+.1,q=room.aside({x,y,z},r);return hypot(q.x-x,q.z-z)<.06&&room.floor(x,z,y+1.1)!==null}
  // Past a car that stands there: over to one side and back again, where nobody comes the other way.
  function pass(l,car,hit){
    const {path}=l,width=DIMENSIONS[car.kind][1];let end=hit.s+hit.long
    for(let s=end;s<end+26&&s<path.length;s+=2){const p=along(path,s);if(traffic.nearestVehicle(p.x,p.z,width/2+.2))end=s+3}
    if(end-l.d>75)return false
    for(const side of [-1,1])for(const wide of [2.5,3.1,3.8]){
      const at=s=>side*wide*soft((s-l.d)/8)*(1-soft((s-end-2)/10)),spots=[];let ok=true
      for(let s=l.d+1;s<end+13&&ok;s+=1.6){
        const p=along(path,min(s,path.length)),o=at(s),x=p.x+p.hz*o,z=p.z-p.hx*o;spots.push([x,z])
        if(!roomy(car,x,z)||traffic.nearestVehicle(x,z,width/2+.3))ok=false
      }
      // Somebody coming towards it in that lane?
      for(let s=end;s<end+34&&ok;s+=3){const p=along(path,min(s,path.length)),h=traffic.nearestVehicle(p.x+p.hz*side*wide,p.z-p.hx*side*wide,1.4),o=h&&traffic.pose(h.index);if(o&&o.speed>.6&&o.hx*p.hx+o.hz*p.hz<-.3)ok=false}
      if(!ok)continue
      for(let i=0;i<path.x.length;i++){const s=path.s[i];if(s<l.d||s>end+13)continue;const p=along(path,s),o=at(s);path.x[i]=p.x+p.hz*o;path.z[i]=p.z-p.hx*o;path.v[i]=min(path.v[i],4.2);path.quick[i]=min(path.quick[i],4.2)}
      l.swung=clock;return true
    }
    return false
  }
  // ---- past a slower one, as a driver does it: look, move over, go by, come back in
  // Everybody near the next `far` metres of the line, in order: how far along it, how far to its left, and how fast along it, in seconds of the car itself.
  function others(l,car,far){
    const D=traffic.drivers,list=[];if(!D||!traffic.fleet)return list
    const {path}=l,points=[];for(let s=max(0,l.d-18);s<min(path.length,l.d+far);s+=4)points.push({...along(path,s),s})
    for(let i=0;i<traffic.count;i++){
      if(!D.ON[i])continue
      const x=D.X[i],z=D.Z[i];if(abs(x-car.x)>far+10||abs(z-car.z)>far+10)continue
      let p=null,least=110;for(const q of points){const e=(q.x-x)**2+(q.z-z)**2;if(e<least){least=e;p=q}}
      if(!p)continue
      const [long,wide]=DIMENSIONS[traffic.fleet[i].kind],dx=x-p.x,dz=z-p.z,dot=D.HX[i]*p.hx+D.HZ[i]*p.hz
      list.push({i,s:p.s+dx*p.hx+dz*p.hz,left:dx*p.hz-dz*p.hx,dot,v:D.speed[i]*dot/pace,long:long/2,wide:wide/2})
    }
    return list.sort((a,b)=>a.s-b.s)
  }
  // Is the lane `shift` metres to the left of the line (less than nothing: to the right) free for the next t seconds at v metres a second?
  // `gone`: those that are being passed.
  function open(l,car,list,gone,shift,v,t){
    const [length,width]=DIMENSIONS[car.kind],long=length/2
    for(const o of list){
      if(gone.has(o.i)||abs(o.left-shift)>width/2+o.wide+.4)continue
      const gap=o.s-l.d-long-o.long,behind=l.d-long-o.s-o.long
      if(o.dot<-.3){if(behind<0&&gap<(v-o.v)*(t+.9)+5)return false}          // comes towards us
      else if(o.dot>.3){if(o.s>l.d?gap<3+max(0,v-o.v)*t:behind<2+max(0,o.v-car.speed)*1.3)return false}
      else if(behind<0&&gap<v*t)return false
    }
    return true
  }
  // How fast it can go on the next `far` metres while it passes: the mean.
  const swift=(l,far)=>{const {path}=l;let sum=0,n=0;for(let s=l.d+4;s<=l.d+far;s+=6){sum+=path.quick[along(path,min(s,path.length)).i];n++}return n?sum/n:0}
  // A plan for passing the one in front, or null: {shift, gone, last, two}.
  function overtake(l,car,first){
    const {path,net,route}=l,[length,width]=DIMENSIONS[car.kind],long=length/2,h=HANDLING[car.kind],edgeAt=s=>route.edges[clamp(path.leg[along(path,clamp(s,0,path.length)).i]??0,0,route.edges.length-1)]
    const w=net.way(edgeAt(l.d+4)),both=w.both??!w.one,spare=w.lanes>1,list=others(l,car,240),lead=list.find(o=>o.i===first);if(!lead||lead.dot<.8)return null
    // With it everybody who goes so close in front of it that nobody can come in between.
    const gone=[lead];for(const o of list){const last=gone.at(-1);if(o.s<=last.s||o.dot<.5||abs(o.left-lead.left)>o.wide+lead.wide)continue;if(o.s-o.long-last.s-last.long>length+5)break;gone.push(o)}
    if(gone.length>(spare?8:5))return null
    const last=gone.at(-1),ids=new Set(gone.map(o=>o.i)),need=width/2+max(...gone.map(o=>o.wide))+.6,lane=min(3.3,w.half*2/(both?w.lanes*2:w.lanes)),right=lead.left-need,left=lead.left+need
    for(const shift of spare?[min(right,lead.left-lane),max(left,lead.left+lane)]:[right-.35,right]){
      let v=0,t=0,far=70
      for(let k=0;k<2;k++){
        v=swift(l,far);const more=v-max(0,last.v);if(more<1.4){t=Infinity;break}
        t=(last.s+last.long+long+4-l.d)/more+max(0,v-car.speed)/(h.push*.55)*.5;far=v*t
      }
      if(t>(spare?26:12)||far>(spare?380:200))continue
      const end=l.d+far+8
      if(end>path.length-18||l.turns.some(q=>q.kind!=='on'&&q.s>l.d-2&&q.s<end+10)||light(car,min(75,far+10))<Infinity)continue
      // One that is about to turn to the right would drive into us, and one that leaves to the left is gone in a moment.
      if(gone.some(o=>traffic.drivers.turns?.(o.i,max(0,o.v)*t+24)===(shift<lead.left?1:-1)||traffic.drivers.turns?.(o.i,30)))continue
      if(!open(l,car,list,ids,shift,v,t))continue
      // The street is wide enough, and nothing stands there.
      let level=car.y,ok=true
      for(let s=l.d+5;s<end&&ok;s+=2.6){
        const p=along(path,s),x=p.x+p.hz*shift,z=p.z-p.hx*shift,e=edgeAt(s),off=(x-net.X[net.A[e]])*net.uz[e]-(z-net.Z[net.A[e]])*net.ux[e],r=width/2+.12
        level=room.floor(x,z,level+2)??level;const q=room.aside({x,y:level,z},r);ok=abs(off)<net.way(e).half-width/2-.05&&hypot(q.x-x,q.z-z)<.06
      }
      if(ok)return {shift,gone:ids,last:last.i,spare,look:0,back:false,left:t*1.8+5}
    }
    return null
  }
  // While it passes: go on looking, come in again behind the last one, or fall back when somebody comes after all.
  function passing(dt,l,car,beside){
    const o=l.over,{path}=l,v=max(0,car.speed),[length,width]=DIMENSIONS[car.kind],long=length/2
    if(o)o.left-=dt
    if(o&&(o.look-=dt)<=0){
      o.look=.1
      const list=others(l,car,150),still=list.filter(q=>o.gone.has(q.i)),last=list.find(q=>q.i===o.last)??still.at(-1),nose=l.d+long,tail=l.d-long
      // Its own turn comes, or the end of the way: then it has to be in its lane again.
      const soon=path.length-l.d<45+v*2||l.turns.some(q=>q.kind!=='on'&&q.s>l.d-2&&q.s<l.d+24+v*2)
      if(!last||tail>last.s+last.long+2.2){
        // By. In front there has to be room, and on a street with a lane to spare it stays out for the next slow one.
        const mine=list.filter(q=>!o.gone.has(q.i)&&q.dot>.3&&abs(q.left)<width/2+q.wide+.3),close=mine.find(q=>q.s+q.long>tail-1&&q.s-q.long<nose+4),next=o.spare&&!soon&&mine.find(q=>q.s>l.d&&q.s-q.long<nose+26&&q.v<v-1.5)
        if(!close&&!next){l.over=null;passes+=o.gone.size}
        else{const q=close??next;if(soon&&close){o.gone.add(q.i);o.last=q.i;if(q.s>l.d-long)o.back=true}else if(open(l,car,list,o.gone,o.shift,v,3)){o.gone.add(q.i);o.last=q.i}else if(!close)l.over=null}
      }else if(o.back){const q=still.find(q=>q.s+q.long>tail-.5);if(!q||nose<q.s-q.long-1.3){l.over=null;shies++;l.tryAt=clock+2.5}}
      else{
        const fast=max(v,swift(l,60)*.85),t=(last.s+last.long+long+2.2-l.d)/max(.9,fast-max(0,last.v)),q=still.find(q=>q.s+q.long>tail)
        // Not when somebody comes, and not when it takes far longer than it thought.
        if((o.left<0||soon||!open(l,car,list,o.gone,o.shift,fast,t))&&q){
          // Still behind it: back in. Beside it, but not half past: fall back. Else go on, that is the shorter way.
          if(nose<q.s-q.long-1.3){l.over=null;shies++;l.tryAt=clock+2.5}else if(l.d<last.s-.5)o.back=true
        }
      }
    }
    // Over and back in a slanting line, some two metres to the side in a second. Afterwards it follows the street as before.
    if(l.over)l.sliding=true;else if(abs(beside)<.3)l.sliding=false
    if(!l.sliding)return null
    const to=l.over?l.over.shift:0,slant=clamp(2.2/max(1,v),.14,.34)
    // Where the wheel aims, and where the car really is by then: it needs a moment to swing round.
    const line=(late,part)=>s=>beside+clamp(to-beside,-max(0,s-l.d-late)*slant*part,max(0,s-l.d-late)*slant*part)
    return {aim:line(0,1),real:line(1.6,.72)}
  }
  // Another street begins right in front of that one: it may only be waiting for its turn.
  function corner(l,s){const {path,net,route}=l;for(let k=max(0,path.leg[along(path,clamp(s,0,path.length)).i]??0),far=0;k<route.edges.length&&far<18;k++){const e=route.edges[k];far+=net.len[e];if(net.meet[net.B[e]]>2&&far<18+net.len[e])return far<34}return false}
  const REST={gas:0,turn:0,hand:true}
  function drive(dt,car){
    const l=leg();if(l?.do!=='drive'||!car||car.kind==='boat')return null
    if(!l.path&&!planDrive(l,car,job.blocked)){act.said?.('lost',job.goal);stop();return null}
    const {path}=l,v=car.speed,[length,width]=DIMENSIONS[car.kind],h=HANDLING[car.kind]
    if(l.fly||car.air)return aloft(dt,l,car)
    // In the middle of a leap there is nothing to steer.
    if(car.leap){l.d=progress(path,car.x,car.z,l.d,30,2).d;l.wait=l.still=l.slow=0;l.over=null;return REST}
    const here=progress(path,car.x,car.z,l.d,15,4);l.d=here.d>l.d-4?here.d:l.d
    const at0=along(path,l.d),beside=(car.x-at0.x)*at0.hz-(car.z-at0.z)*at0.hx,lane=passing(dt,l,car,beside),off=lane?0:here.off
    if(here.off>13&&clock-l.asked>3){replans++;planDrive(l,car,job.blocked);return REST}
    const left=path.length-l.d;if(l.even<path.length-1&&l.d>l.even-95)smoothOut(l,car,l.even+90)
    // There: stand still, then the leg is over. Somebody may be parked on the very spot; behind that one is good enough.
    if(left<1.2||left<7&&l.wait>2.5){if(abs(v)<.35){next();return REST}return {gas:-sign(v)*.55,turn:0,hand:true}}
    // Backwards for a moment, with the wheel the other way: out of a corner, or to let somebody pass.
    if(l.back){
      l.back.t-=dt;const x=car.x-sin(car.yaw)*(length/2+1.4),z=car.z-cos(car.yaw)*(length/2+1.4)
      if(l.back.t<=0||traffic.nearestVehicle(x,z,width/2)){l.back=null;l.still=0}
      else return {gas:v<-2.4?0:-.62,turn:l.back.turn,hand:false}
    }
    const look=clamp(2.4+abs(v)*(lane?.46:.56),3.4,12.5),g=along(path,min(l.d+look,path.length+.01)),a=sin(car.yaw),b=cos(car.yaw)
    // Near the end there is nothing to aim at any more but the way the kerb points.
    const o1=lane?lane.aim(l.d+look):0;let dx=g.x+g.hz*o1-car.x,dz=g.z-g.hx*o1-car.z;if(l.d+look>path.length){const more=l.d+look-path.length;dx+=g.hx*more;dz+=g.hz*more}
    const f=dx*a+dz*b,r=dz*a-dx*b,q=max(1,dx*dx+dz*dz),steer=f<.3&&hypot(dx,dz)>1?sign(r||1)*h.lock:atan(h.base*2*r/q)
    const turn=clamp(steer/h.lock*(1+(abs(v)/10)**1.5),-1,1)
    // As fast as the line allows here and a moment later, not into anybody, slowly while it is far off the line or turns round.
    const table=l.over&&!l.over.back?path.quick:path.v,at=i=>table[clamp(i,0,table.length-1)],i0=along(path,l.d+max(0,v)*.25).i;let goal=min(at(i0),at(i0+1)+1.2)
    if(left<14)goal=min(goal,sqrt(2*1.7*max(.05,left-.5)))
    goal=max(goal,1.4);if(off>2.2)goal=min(goal,5);const wish=goal;if(f<look*.35)goal=min(goal,2.6)
    const hit=ahead(l,car,5+max(0,v)*1.3+v*v/6.2,lane?.real)
    const soon=crossing(l,car,v);if(soon<40)goal=min(goal,max(2.6,sqrt(max(0,2*2.6*(soon-3)))))
    // Behind one that stands it leaves room to swing out, unless that is a red light.
    const line=light(car),halt=line<Infinity&&v*v<2*5*(line+1.2),room4=hit&&hit.index>=0&&hit.speed<.4&&hit.dot>.8&&!halt&&!l.over?3.2:0
    if(hit)goal=min(goal,sqrt(max(0,2*3*(hit.gap-1.5-room4))+(max(0,hit.v)/pace)**2),max(0,hit.gap-.9-room4)*2)
    if(l.over?.back){const q=traffic.pose(l.over.last);goal=min(goal,max(0,(q?.speed??0)/pace-4))}
    l.block=hit
    // Up to the line and no farther; whoever cannot stop before it any more drives on. A queue at a red light is no jam.
    if(halt)goal=min(goal,line<.5?0:sqrt(2*2.4*(line-.4)))
    l.red=halt&&(line<9||Boolean(hit&&hit.gap<6))&&abs(v)<2.5
    // Waiting: for the queue in front with patience, for somebody across the way with a step back, and round one that does not move.
    const waits=hit&&abs(v)<.6&&hit.gap<4.5+room4&&!halt
    // Behind a slower one: after a moment it looks whether it can pass. One that stands may only wait at a corner, so it gets more time.
    const slow=hit&&!l.over&&!halt&&hit.index>=0&&hit.index<traffic.count&&hit.dot>.8&&hit.gap<8+max(0,v)*1.4&&wish-max(0,hit.v)/pace>1.3
    l.slow=slow?l.slow+(hit.speed<.4?dt/pace:dt):max(0,l.slow-dt*2)
    if(slow&&clock>=(l.tryAt??0)&&l.slow>(hit.speed>=.4?.4:corner(l,hit.s)?4:1.3)){l.tryAt=clock+.25;l.over=overtake(l,car,hit.index);if(l.over)l.slow=0}
    l.wait=waits?l.wait+dt:max(0,l.wait-dt*1.6)
    // No way past it: the horn, and those in front make room. Nobody is sounded at in a queue at a red light.
    if(!l.over&&hit&&hit.index>=0&&hit.dot>.8&&(l.slow>1.2||l.wait>1.8)&&clock-(l.honked??-99)>6&&light(car,90)===Infinity){l.honked=clock;act.honk?.(car.kind);traffic.honk?.(car)}
    if(waits){
      // Still there after the horn, or two that wait for each other at a corner: over it.
      if(hit.speed<.4&&!l.over&&(hit.dot>.8?l.wait>3.2&&clock-(l.honked??clock)>1.4:l.wait>4.6)&&vault(l,car)){l.wait=0;return REST}
      if(abs(hit.dot)<.72&&hit.speed<.3&&l.wait>2.6&&clock-(l.gave??-99)>6){l.gave=clock;l.back={t:1.1,turn:0}}
      // Too close to swing out: a step back first.
      else if(hit.index>=0&&hit.dot>.8&&hit.speed<.4&&hit.gap<(l.over?1.6:2.6)&&l.wait>1.2&&clock-(l.gave??-99)>3){l.gave=clock;l.back={t:1.5,turn:0}}
      else if(!l.over&&l.wait>PATIENT&&clock-l.swung>4){l.swung=clock-2;if(pass(l,car,hit))l.wait=0}
      if(l.wait>(car.kind==='tuktuk'?LIFTS:TIRED)){
        if(car.kind==='tuktuk'&&(room.top?.(car.x,car.z,car.y+30)??0)<=car.y+1.2){l.fly={from:l.d,t:0,down:false};lifts++;return aloft(dt,l,car)}
        if((l.other??0)<1){l.other=(l.other??0)+1;job.blocked??=new Map();for(let k=max(0,path.leg[along(path,l.d).i]??0),n=0;n<3;n++){const e=l.route.edges[min(l.route.edges.length-1,k+n)];job.blocked.set(e,45)}replans++;const {other}=l;planDrive(l,car,job.blocked);l.other=other;return REST}
        leap(l,car);return REST
      }
    }
    // It wants to and does not get anywhere: a wall.
    l.still=!waits&&goal>1&&abs(v)<.45?l.still+dt:max(0,l.still-dt*2)
    if(l.still>.9){l.still=0;l.bumps=(l.bumps??0)+1;l.bumped=clock;if(l.bumps>7){l.bumps=0;leap(l,car);return REST}l.back={t:1.25+.5*random(),turn:-sign(turn||1)*.9}}
    else if(l.bumps&&clock-l.bumped>12)l.bumps=0
    const gas=v<goal-.15?clamp((goal-v)*.55,.12,1):v>goal+.35?-clamp((v-goal)*.24,.05,hit&&hit.gap<4?1:.75):.06
    const stands=hit&&hit.gap<1||halt&&line<.7
    return {gas:stands&&abs(v)<.4?0:gas,turn,hand:Boolean(stands&&abs(v)<.5)}
  }
  // The lanterns of the tuk-tuk lift it over what does not move. Down again on the first free piece of road behind it.
  function aloft(dt,l,car){
    const y=l.fly??={from:l.d,t:0,down:true};y.t+=dt
    const here=progress(l.path,car.x,car.z,l.d,26,4);l.d=here.d
    const g=along(l.path,min(l.path.length,l.d+13)),err=wrap(atan2(g.x-car.x,g.z-car.z)-car.yaw),v=car.speed
    if(!car.air&&(y.t>2||y.down)){l.fly=null;l.wait=0;l.d=progress(l.path,car.x,car.z,l.d,20,6).d;return REST}
    const clear=[-3,0,3,6].every(o=>{const p=along(l.path,clamp(l.d+o,0,l.path.length));return !traffic.nearestVehicle(p.x,p.z,1.6)&&roomy(car,p.x,p.z,car.y-car.height)})
    if(!y.down&&(l.d-y.from>20&&clear&&here.off<2.5||l.path.length-l.d<4||y.t>45))y.down=true
    if(y.down&&!clear&&car.height>3&&y.t<45&&l.path.length-l.d>12)y.down=false
    const speed=y.down?here.off>1.2?2.2:.8:car.height<4?.5:8.5
    return {gas:clamp((speed-v)*.6,-1,1),turn:clamp(-err*1.5,-1,1),hand:false,up:Number(!y.down&&car.height<6.5),down:Number(y.down)}
  }
  // Over whoever does not make room: from where it stands onto the first free piece of road behind them. A queue at a light is left in peace.
  function vault(l,car){
    if(!car.hop||light(car,120)<Infinity)return false
    const {path}=l,long=DIMENSIONS[car.kind][0]/2
    for(let s=l.d+long*2+4;s<min(path.length-3,l.d+36);s+=1.5){
      const p=along(path,s),way=atan2(p.x-car.x,p.z-car.z);if(abs(wrap(way-car.yaw))>.4||abs(wrap(atan2(p.hx,p.hz)-way))>.5)return false
      if([-long-.8,0,long+.8].some(o=>{const q=along(path,clamp(s+o,0,path.length));return traffic.nearestVehicle(q.x,q.z,1.4)}))continue
      if(car.hop(hypot(p.x-car.x,p.z-car.z),way)){vaults++;return true}
    }
    return false
  }
  function leap(l,car){
    for(let s=l.d+9;s<min(l.path.length,l.d+110);s+=3){
      const p=along(l.path,s);if([-4,-1.5,1.5,4].some(o=>{const q=along(l.path,clamp(s+o,0,l.path.length));return traffic.nearestVehicle(q.x,q.z,1.7)||!roomy(car,q.x,q.z,room.floor(q.x,q.z,car.y+40)??car.y)}))continue
      const y=room.floor(p.x,p.z,car.y+40);if(y===null)continue
      hops++;Object.assign(car,{x:p.x,z:p.z,y,yaw:atan2(p.hx,p.hz),vx:0,vz:0,vy:0});l.d=s;l.wait=l.still=0;act.leapt?.(car);return
    }
    l.wait=0
  }

  // ---- the tuk-tuk is called to the nearest piece of street from where the way is short
  function planCall(p,goal){
    const net=nets.wheels(),kerb=kerbOf(goal),[kx,kz,kyaw]=kerb??[...goal.door]
    const ends=(kerb?net.near(kx,kz,12):[160,700,2500].map(r=>net.near(kx,kz,r)).find(l=>l.length)??[]).filter(s=>kyaw===undefined||net.ux[s.edge]*sin(kyaw)+net.uz[s.edge]*cos(kyaw)>.7).slice(0,6).map(s=>({edge:s.edge,at:s.at,cost:s.off*(kerb?.2:1)}))
    for(const reach of [70,160,420,1500]){
      const starts=[]
      for(const s of net.near(p.x,p.z,reach).slice(0,reach>200?160:90)){
        const w=net.way(s.edge);if(w.k==='turn')continue
        for(const more of [0,7,-7]){
          const at=clamp(s.at+more,min(3,net.len[s.edge]/2),net.len[s.edge]-min(3,net.len[s.edge]/2)),o=laneOf(w),x=net.X[net.A[s.edge]]+net.ux[s.edge]*at+net.uz[s.edge]*o,z=net.Z[net.A[s.edge]]+net.uz[s.edge]*at-net.ux[s.edge]*o
          const y=room.floor(x,z,p.y+3);if(y===null||traffic.nearestVehicle(x,z,2.6)||(room.top?.(x,z,y+3)??y)>y+.8)continue
          const q=room.aside({x,y,z},.95);if(hypot(q.x-x,q.z-z)>.05)continue
          starts.push({edge:s.edge,at,cost:hypot(x-p.x,z-p.z)/RUN*2+2,x,z,y});break
        }
      }
      const route=starts.length&&net.find(starts,ends);if(!route)continue
      const s=starts.filter(s=>s.edge===route.edges[0]).reduce((a,b)=>abs(a.at-route.from)<=abs(b.at-route.from)?a:b),e=s.edge,yaw=atan2(net.ux[e],net.uz[e])
      // Beside it, at the kerb, that is on its left; where a house stands there, on the other side.
      const by=k=>[s.x+net.uz[e]*k,s.z-net.ux[e]*k],beside=[1.6,-1.6].map(by).find(q=>free(q[0],q[1],.4))??stand(by(1.6))
      return {x:s.x,y:s.y,z:s.z,yaw,beside,metres:route.metres}
    }
    return null
  }

  // Where a car stops for a place. `front` is right before the door, on a road that not every map has yet; otherwise the kerb.
  const kerbOf=goal=>goal.front&&nets.wheels().near(goal.front[0],goal.front[1],6).length?goal.front:goal.kerb

  // ---- the job: a list of legs, one after the other
  function legs(goal,how,{until='door'}={}){
    const walkTo={do:'walk',to:goal.door,tail:goal.tail},kerb=kerbOf(goal),stops=kerb?[...kerb]:[...goal.door]
    if(how==='walk')return [walkTo]
    const last=until==='kerb'?[]:[{do:'off'},walkTo]
    if(act.seated())return [{do:'drive',to:stops},...last]
    const spot=planCall(act.at(),goal);if(!spot)return null
    // The tuk-tuk that is already here takes them too.
    const here=traffic.own?.find(o=>o.kind==='tuktuk'&&!o.leaving&&!o.car.air),p=act.at()
    if(here&&hypot(here.car.x-p.x,here.car.z-p.z)<45){const {x,z,yaw}=here.car;spot.x=x;spot.z=z;spot.yaw=yaw;spot.y=here.car.y;spot.beside=[1.55,-1.55].map(k=>[x+cos(yaw)*k,z-sin(yaw)*k]).find(q=>free(q[0],q[1],.4))??stand([x,z]);spot.here=true}
    return [{do:'walk',to:spot.beside},{do:'call',spot},{do:'drive',to:stops,guess:spot.metres},...last]
  }
  function go(goal,how='walk',more={}){
    if(!goal.id)goal={...goal,door:stand(goal.door)}
    const list=legs(goal,how,more);if(!list)return false
    job={goal,how,more,legs:list,i:0,paused:false,blocked:null,since:clock,ran:0,...more.tour?{tour:more.tour}:{}}
    begin();return true
  }
  function begin(){
    const l=job.legs[job.i];if(!l)return
    l.t=0
    if(l.do==='walk')planWalk(l,act.at(),job.blocked)
    if(l.do==='walk'&&job.legs[job.i+1]?.do==='call'&&!job.legs[job.i+1].spot.here){const s=job.legs[job.i+1].spot;if((l.path?.length??0)<26){act.summon(s);job.legs[job.i+1].called=true}}
  }
  function next(){
    if(!job)return
    job.i++
    if(job.i>=job.legs.length){const {goal}=job;job.done=true;const was=job;job=null;act.said?.('there',goal,was);return}
    begin()
  }
  function stop(){if(job){job=null}}
  // No patience for a long way: there at once.
  function arrive(){
    if(!job)return
    const was=job,{goal,more}=was,kerb=kerbOf(goal);job=null
    act.jump?.(goal,more.until==='kerb'&&act.seated()?kerb:null);act.said?.('there',goal,was)
  }
  // Once a picture, before walk() and drive(). mode: 'walk' or 'roof', as in main.js.
  function update(dt,mode){
    clock+=dt
    if(job?.paused){beside(dt,mode);return}
    const l=leg();if(!l)return
    l.t=(l.t??0)+dt;job.ran+=dt
    const p=act.at()
    if(l.do==='walk'&&mode!=='walk'||l.do==='drive'&&mode!=='roof'){resume(false);return}
    if(l.do==='call'){
      const {spot}=l
      if(!l.called){l.called=true;l.t=0;if(!spot.here&&!act.summon(spot)){again();return}}
      const o=traffic.own?.find(o=>o.kind==='tuktuk'&&!o.leaving)
      if(!o){if(l.t>1)again();return}
      if(!o.car.air&&l.t>.4&&abs(o.car.speed)<.3){
        if(hypot(o.car.x-p.x,o.car.z-p.z)>4.4){
          // It came down a few steps farther off.
          if((l.walks??0)>3){again();return}
          l.walks=(l.walks??0)+1;const {x,z,yaw}=o.car;job.legs.splice(job.i,0,{do:'walk',to:stand([x+cos(yaw)*1.55,z-sin(yaw)*1.55])});begin();return
        }
        if(act.board()){next();return}
        if(l.t>6)again()
      }else if(l.t>25)again()
    }
    if(l.do==='off'){
      if(mode==='walk'){next();return}
      if(act.leave()!==false&&!act.seated()){next();return}
      if(l.t>5)next()
    }
  }
  // The player leads: the line and the words go on, from wherever they are, and it still says when they are there.
  function beside(dt,mode){
    let l=job.legs[job.i];const car=mode==='roof'?traffic.mine:null,want=mode==='walk'?'walk':'drive',{goal}=job
    if(mode!=='walk'&&(!car||car.kind==='boat'))return
    if(!l||l.do!==want||want==='walk'&&l!==job.legs.at(-1)){l=want==='walk'?{do:'walk',to:goal.door,tail:goal.tail}:{do:'drive',to:[...(kerbOf(goal)??goal.door)]};job.legs=want==='walk'?[l]:[l,{do:'off'},{do:'walk',to:goal.door,tail:goal.tail}];job.i=0}
    if(!l.path){if(clock-(l.asked??-9)<3)return;l.asked=clock;if(!(car?planDrive(l,car):planWalk(l,act.at())))return;l.search=null;if(!l.path)return}
    const at=car??act.at(),here=progress(l.path,at.x,at.z,l.d,car?24:12,car?9:5);l.d=here.d
    if(here.off>(car?16:11)&&clock-l.asked>2.5){l.asked=clock;if(car)planDrive(l,car);else{planWalk(l,at);l.search=null}}
    const end=l.do==='walk'?l.to:[l.to[0],l.to[1]];if(hypot(end[0]-at.x,end[1]-at.z)<(car?7:2.2)&&(!car||abs(car.speed)<1)){if(l===job.legs.at(-1))next()}
  }
  function again(){
    if((job.retries=(job.retries??0)+1)>4){act.said?.('lost',job.goal);stop();return}
    const list=legs(job.goal,job.how,job.more);if(!list){act.said?.('lost',job.goal);stop();return}
    job.legs=list;job.i=0;begin()
  }
  // The player takes over at once, and gives back when they like: from where they are then, on foot or in a car.
  function pause(){if(job&&!job.paused){job.paused=true;act.said?.('paused',job.goal)}}
  function resume(tell=true){
    if(!job)return false
    const {goal,more}=job,how=act.seated()?'car':job.how;const list=legs(goal,how,more);if(!list){stop();return false}
    Object.assign(job,{legs:list,i:0,paused:false,how,blocked:null});begin();if(tell)act.said?.('on',goal);return true
  }

  // ---- what there is to tell and to draw
  function left(){
    if(!job)return null
    let metres=0,seconds=0
    for(let i=job.i;i<job.legs.length;i++){
      const l=job.legs[i],m=i===job.i&&l.path?max(0,l.path.length-l.d):l.path?l.path.length:l.guess??(l.do==='walk'&&i?hypot(l.to[0]-(job.legs[i-2]?.to?.[0]??l.to[0]),l.to[1]-(job.legs[i-2]?.to?.[1]??l.to[1]))*1.15:0)
      metres+=m;seconds+=l.do==='walk'?m/RUN/pace:l.do==='drive'?m/9.5/pace:l.do==='call'?6:1
    }
    return {metres,seconds}
  }
  function turn(){
    const l=job?.legs[job.i];if(!l?.path)return null
    const t=l.turns?.find(t=>t.s>l.d+1.5);return t?{kind:t.kind,name:t.name,metres:t.s-l.d}:{kind:'end',name:'',metres:l.path.length-l.d}
  }
  // For the maps: the whole way, thinned out, how far one has come, and the stops.
  let drawn=null,drawnFor=null
  function route(){
    if(!job)return null
    const l=job.legs[job.i],key=job.legs.map(l=>l.path?.length??0).join()+job.i
    if(drawnFor!==key){
      drawnFor=key;const points=[],put=(x,z)=>{const p=points.at(-1);if(!p||hypot(p[0]-x,p[1]-z)>5)points.push([+x.toFixed(1),+z.toFixed(1)])}
      for(let i=job.i;i<job.legs.length;i++){const {path,to}=job.legs[i];if(path)for(let k=0;k<path.x.length;k++)put(path.x[k],path.z[k]);else if(to)put(to[0],to[1])}
      drawn={points,done:0,stops:job.more.stops??[job.goal.door??[job.goal.x,job.goal.z]]}
    }
    drawn.done=l?.d??0
    return drawn
  }
  return {
    go,stop,arrive,stand,pause,resume,update,walk,drive,kerbOf,next:()=>job&&next(),route,left,turn,
    get on(){return Boolean(job)},get leads(){return Boolean(job&&!job.paused)},get paused(){return Boolean(job?.paused)},get goal(){return job?.goal??null},get how(){return job?.how??null},get job(){return job},
    get leg(){return leg()},get stage(){const l=job?.legs[job.i];return l?l.do:null},get blockedBy(){return leg()?.block??null},get red(){return Boolean(leg()?.red)},
    get pace(){return pace},set pace(n){pace=PACES.includes(n)?n:1},faster(){pace=PACES[(PACES.indexOf(pace)+1)%PACES.length];return pace},
    get counts(){return {hops,lifts,replans,passes,shies,vaults}},get passing(){return Boolean(leg()?.over)},
  }
}
const STAND={x:0,z:0,run:false}
