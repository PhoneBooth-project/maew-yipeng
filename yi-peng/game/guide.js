// "Take me there": feet follow the walking controls; every vehicle follows one pre-laid rail.
// The rail keeps going forwards, rising over obstacles. No picture here: guide-line.js draws the way.
import {along,laneOf,progress,trace,turnList} from './route.js'
import {circlePolygonPenetration} from './collision.js'
import {DIMENSIONS} from './drivers.js'
import {rail} from './rail.js'
import {straight,stepper,wayRound} from './footing.js'

const {abs,min,max,hypot,sin,cos,atan2}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),soft=t=>(t=clamp(t,0,1),t*t*(3-2*t))
// Metres a second on foot, and how many of a car's own seconds go by in one: x1, x2, x4.
export const RUN=5,PACES=[1,2,4]
// How long somebody on foot pushes against a wall before looking for a way round.
const STUCK=.75

// world: collision.js. room: what a car asks of the city (wheel.js). nets: {feet(),wheels()} of route.js, made when first needed.
// act: what the game does for the guide: summon(spot), board(), leave(), hop(x,y,z), honk(), show(goal,seconds), said(kind,goal).
export function guide({world,room,traffic,nets,act,wet=()=>false}){
  let job=null,pace=1,clock=0,hops=0,lifts=0,replans=0,passes=0,shies=0,vaults=0,riding=null
  const tellRail=next=>{if(next!==riding){riding=next;act.rail?.(next)}}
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
  // A rail may arrive hovering above an occupied kerb. Step down beside it,
  // onto dry ground clear of both the scenery and the live traffic below.
  function landing(){
    const car=traffic.mine;if(!car)return null
    const radius=act.body?.()?.radius??.36,spots=[...(traffic.doorsteps?.(radius+.12)??[])]
    for(const r of [2,3.5,5,8,12])for(let i=0;i<16;i++)spots.push({x:car.x+sin(i*Math.PI/8)*r,z:car.z+cos(i*Math.PI/8)*r})
    for(const {x,z} of spots){
      const f=world.floorHeight(x,z,car.y+.5);if(!f||!f.scene&&wet(x,z))continue
      const p={x,y:f.y,z},q=world.pushOut(p,radius)
      if(hypot(q.x-x,q.z-z)<.03)return p
    }
    return null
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
    const route=net.find(starts,goals,{blocked})
    // Off the mapped network (an aircraft, boat or a closed street) the same rail can
    // bridge the gap. Start, bends, destination and static clearance are laid once.
    const traced=route?trace(net,route,lanes(net,route,true),{step:2,radius:8}):null
    const path=joined([[car.x,car.z]],traced,[[kx,kz]])
    // Moving traffic belongs to the live clearance envelope, not the fixed bed.
    const movers=world.movers,preview=Boolean(job?.paused);let rider
    world.movers=null
    try{rider=rail(path,preview?{...car}:car,room,car.kind==='tuktuk'?{sway:2.5}:{})}finally{world.movers=movers}
    Object.assign(l,{path:rider.path,rail:preview?null:rider,turns:route?turnsOn(rider.path,turnList(net,route)):[],route,net,d:0,asked:clock})
    if(!preview)tellRail(rider)
    return true
  }
  // A broad neighbourhood includes cars crossing the thread as well as the queue
  // in its lane. Read current poses every frame; the rail predicts their motion.
  function obstacles(l,car){
    const list=[],seen=new Set(),D=traffic.drivers,reach=110
    const add=(id)=>{
      if(seen.has(id))return
      seen.add(id);const p=traffic.pose(id);if(!p)return
      const [length,width]=DIMENSIONS[p.kind]??[p.length??4.64,2.16]
      list.push({...p,length,width,high:p.high??3.2})
    }
    if(D)for(let i=0;i<traffic.count;i++)if(D.ON[i]&&abs(D.X[i]-car.x)<reach&&abs(D.Z[i]-car.z)<reach)add(i)
    for(const o of traffic.own??[])if(o.car!==car&&!o.leaving&&hypot(o.car.x-car.x,o.car.z-car.z)<reach)add(o.id)
    // Also supports small traffic adapters, and independently spawned blockers.
    for(let s=l.d;s<min(l.path.length,l.d+65);s+=4){const p=along(l.path,s),hit=traffic.nearestVehicle?.(p.x,p.z,4);if(hit)add(hit.index)}
    for(const p of act.people?.()??[])if(hypot(p.x-car.x,p.z-car.z)<reach)list.push({...p,y:p.y??car.y,length:.8,width:.8,high:1.8,hx:0,hz:1,speed:0})
    // A red stop line is a low virtual obstacle, so the car floats over the junction
    // instead of waiting in its queue or crossing the light at road level.
    const plan=traffic.crossings,lights=traffic.lights
    if(plan&&lights)for(const a of plan.arms){
      const f=plan.found[a.signal]
      if(hypot(f.x-car.x,f.z-car.z)>reach||lights.halt(f.node.id,a.edge.id,a.ux,a.uz)<0)continue
      const x=f.x-a.ux*a.back,z=f.z-a.uz*a.back
      list.push({x,z,y:room.floor(x,z,car.y+100)??car.y,hx:a.ux,hz:a.uz,length:4,width:2*a.half+2,high:2.5,speed:0})
    }
    return list
  }
  function drive(dt,car,input={}){
    const l=leg();if(l?.do!=='drive'||!car)return null
    if(!l.rail&&!planDrive(l,car,job.blocked)){act.said?.('lost',job.goal);stop();return null}
    const was=car.air
    l.rail.step(dt,input,obstacles(l,car));l.d=l.rail.d
    if(car.air&&!was){lifts++;if(input.hop)hops++}
    if(l.rail.done)next()
    // The caller must not run the wheel physics a second time.
    return {rail:true}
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
    tellRail(null)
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
    tellRail(null)
    job.i++
    if(job.i>=job.legs.length){const {goal}=job;job.done=true;const was=job;job=null;act.said?.('there',goal,was);return}
    begin()
  }
  function stop(){tellRail(null);if(job){job=null}}
  // No patience for a long way: there at once.
  function arrive(){
    if(!job)return
    tellRail(null)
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
    if(mode!=='walk'&&!car)return
    if(!l||l.do!==want||want==='walk'&&l!==job.legs.at(-1)){l=want==='walk'?{do:'walk',to:goal.door,tail:goal.tail}:{do:'drive',to:[...(kerbOf(goal)??goal.door)]};job.legs=want==='walk'?[l]:[l,{do:'off'},{do:'walk',to:goal.door,tail:goal.tail}];job.i=0}
    if(!l.path){if(clock-(l.asked??-9)<3)return;l.asked=clock;if(!(car?planDrive(l,car):planWalk(l,act.at())))return;l.search=null;if(!l.path)return}
    const at=car??act.at(),here=progress(l.path,at.x,at.z,l.d,car?24:12,car?9:5);l.d=here.d
    if(here.off>(car?16:11)&&clock-l.asked>2.5){l.asked=clock;if(car)planDrive(l,car);else{planWalk(l,at);l.search=null}}
    const end=l.do==='walk'?l.to:[l.to[0],l.to[1]];if(hypot(end[0]-at.x,end[1]-at.z)<(car?7:2.2)&&(!car||abs(car.speed)<1)){if(l===job.legs.at(-1))next()}
  }
  function again(){
    if((job.retries=(job.retries??0)+1)>4){act.said?.('lost',job.goal);stop();return}
    const list=legs(job.goal,job.how,job.more);if(!list){act.said?.('lost',job.goal);stop();return}
    tellRail(null)
    job.legs=list;job.i=0;begin()
  }
  // The player takes over at once, and gives back when they like: from where they are then, on foot or in a car.
  function pause(){if(job&&!job.paused){tellRail(null);job.paused=true;act.said?.('paused',job.goal)}}
  function resume(tell=true){
    if(!job)return false
    const {goal,more}=job,how=act.seated()?'car':job.how;const list=legs(goal,how,more);if(!list){stop();return false}
    tellRail(null)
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
    go,stop,arrive,stand,landing,pause,resume,update,walk,drive,kerbOf,next:()=>job&&next(),route,left,turn,
    get on(){return Boolean(job)},get leads(){return Boolean(job&&!job.paused)},get paused(){return Boolean(job?.paused)},get goal(){return job?.goal??null},get how(){return job?.how??null},get job(){return job},
    get leg(){return leg()},get stage(){const l=job?.legs[job.i];return l?l.do:null},get blockedBy(){return leg()?.block??null},get red(){return Boolean(leg()?.red)},
    get pace(){return pace},set pace(n){pace=PACES.includes(n)?n:1},faster(){pace=PACES[(PACES.indexOf(pace)+1)%PACES.length];return pace},
    get counts(){return {hops,lifts,replans,passes,shies,vaults}},get passing(){return Boolean(leg()?.over)},
  }
}
const STAND={x:0,z:0,run:false}
