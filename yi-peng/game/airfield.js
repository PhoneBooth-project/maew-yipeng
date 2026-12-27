// Who lands, who stands at the terminal and who leaves. The timetable is made up; the runway, the taxiways and the stands are the real ones
// (city/airport.json). There is nothing here that draws: aircraft.js does that, and the tests run this file alone.
//
// An aircraft follows a line on the ground with its nose wheel and its main wheels, so it bends into a curve as a long thing does, and is
// pushed back along the same line. In the air it has a glide path of three degrees and a height of its own.
//
// Nobody is hurt: whoever stands on the runway sends a landing aircraft round again, and one that rolls stops for everybody.
import {runwayOf} from './airport-ground.js'
import {TYPES} from './airliner.js'

const {min,max,abs,hypot,sqrt,atan2,sin,cos,PI,tan,exp}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),turned=a=>atan2(sin(a),cos(a)),dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1])
const GLIDE=tan(3*PI/180)
// Where the wheels touch: beside the lamps that show the glide path, 400 m behind the threshold of 36. Runway 36 is flown towards the north.
export const AIM=3480
// Metres and seconds. come: speed on the final approach; lift: speed at which it leaves the ground; push: how it gathers speed; climb: metres a second up.
export const FLIGHT={jet:{come:71,lift:77,push:2.1,climb:12.5,taxi:10.5,nose:2.6},prop:{come:57,lift:56,push:1.75,climb:8,taxi:9,nose:.4}}
const FROM=12500,TO=13500   // metres from the runway to where they come out of the haze and go into it

// ---------------------------------------------------------------- lines on the ground
// Every corner sharper than a few degrees becomes a curve that begins `reach` metres before it, or half a piece.
export function soft(line,reach=34){
  const p=line.filter((q,i)=>!i||dist(q,line[i-1])>.05),out=[p[0]]
  for(let i=1;i<p.length-1;i++){
    const [a,b,c]=[p[i-1],p[i],p[i+1]],m=dist(a,b),n=dist(b,c),turn=turned(atan2(c[0]-b[0],c[1]-b[1])-atan2(b[0]-a[0],b[1]-a[1]))
    const t=min(reach*min(1,abs(turn)),m/2,n/2)
    if(abs(turn)<.03||t<.3){out.push(b);continue}
    const u=[b[0]+(a[0]-b[0])*t/m,b[1]+(a[1]-b[1])*t/m],v=[b[0]+(c[0]-b[0])*t/n,b[1]+(c[1]-b[1])*t/n],k=max(2,Math.ceil(abs(turn)*t/2.5))
    for(let j=0;j<=k;j++){const s=j/k,r=1-s;out.push([r*r*u[0]+2*r*s*b[0]+s*s*v[0],r*r*u[1]+2*r*s*b[1]+s*s*v[1]])}
  }
  out.push(p.at(-1))
  return out
}
// A line with its lengths. at(s): the spot s metres from its start; beyond both ends it goes straight on. slow[i]: how fast one may roll at point i.
export function track(line,most=()=>11){
  const p=[],S=[0]
  // Small steps in the curves, long ones on the runway.
  for(let i=0;i<line.length;i++){
    if(!i){p.push(line[0]);continue}
    const a=line[i-1],b=line[i],l=dist(a,b);if(l<1e-6)continue
    const n=l>400?1:Math.ceil(l/12);for(let j=1;j<=n;j++)p.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])
  }
  for(let i=1;i<p.length;i++)S.push(S[i-1]+dist(p[i-1],p[i]))
  const long=S.at(-1),find=s=>{let lo=1,hi=S.length-1;while(lo<hi){const m=(lo+hi)>>1;S[m]<s?lo=m+1:hi=m}return lo}
  const at=s=>{const i=find(s),t=(s-S[i-1])/(S[i]-S[i-1]||1);return [p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t]}
  // How much the line turns within 24 m says how slowly it has to be rolled.
  const slow=S.map(s=>{const a=at(max(0,s-13)),b=at(s),c=at(min(long,s+13)),t=abs(turned(atan2(c[0]-b[0],c[1]-b[1])-atan2(b[0]-a[0],b[1]-a[1])))/13;return s<13||s>long-13?most(s,b):min(most(s,b),max(3.2,sqrt(.55/max(t,1e-4))))})
  // Where the point of the line nearest to q lies.
  const near=q=>{let best=0,least=Infinity;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],l=S[i]-S[i-1]||1,t=clamp(((q[0]-a[0])*(b[0]-a[0])+(q[1]-a[1])*(b[1]-a[1]))/l/l,0,1),d=hypot(a[0]+(b[0]-a[0])*t-q[0],a[1]+(b[1]-a[1])*t-q[1]);if(d<least){least=d;best=S[i-1]+l*t}}return [best,least]}
  return {p,S,long,at,near,
    // The highest speed at s from which it still gets round every bend and stops at every line ahead.
    speed(s,brake=.8,stop=Infinity){
      let v=slow[find(clamp(s,0,long))]
      for(let i=find(clamp(s,0,long));i<S.length&&S[i]-s<110;i++)v=min(v,sqrt(slow[i]**2+2*brake*max(0,S[i]-s)))
      return stop<Infinity?min(v,sqrt(2*brake*max(0,stop-s))):v
    }}
}

// ---------------------------------------------------------------- the net of the taxiways
// way(from, heading, to): the shortest way for something that cannot turn on the spot, from a spot on a line and a first direction to another spot.
export function taxiNet(data){
  const run=runwayOf(data),lines=[]
  for(const t of data.taxiways)if(t.ref)lines.push({ref:t.ref,p:t.p.map(q=>[...q])})
  const {north,south}=data.runway.ends
  lines.push({ref:'RWY',p:Array.from({length:35},(_,i)=>run.at(north[1]+(south[1]-north[1])*i/34))})
  for(const s of data.stands)if(s.p.length>3)for(const p of [s.p,s.second])if(p)lines.push({ref:'stand '+s.ref,p:p.map(q=>[...q])})
  // Where a line ends beside another one, both get a corner there.
  const hook=(q,own)=>{
    for(const l of lines){
      if(l===own)continue
      for(let i=1;i<l.p.length;i++){
        const [a,b]=[l.p[i-1],l.p[i]],m=dist(a,b)||1,t=((q[0]-a[0])*(b[0]-a[0])+(q[1]-a[1])*(b[1]-a[1]))/m
        if(t<0||t>m)continue
        const c=[a[0]+(b[0]-a[0])*t/m,a[1]+(b[1]-a[1])*t/m]
        if(dist(c,q)>3.4)continue
        if(t>1.5&&m-t>1.5){l.p.splice(i,0,c);i++}
      }
    }
  }
  for(const l of lines.slice())for(const q of [l.p[0],l.p.at(-1)])hook(q,l)
  const nodes=[],node=q=>{let k=nodes.findIndex(n=>dist(n.q,q)<3.5&&(dist(n.q,q)<1.6||n.end||q.end));if(k<0){k=nodes.length;nodes.push({q,out:[]})}return k}
  for(const l of lines){let was=-1;l.p.forEach((q,i)=>{const k=node(q);if(!i||i===l.p.length-1)nodes[k].end=true;if(was>=0&&was!==k){const d=dist(nodes[was].q,nodes[k].q);nodes[was].out.push({to:k,d,ref:l.ref});nodes[k].out.push({to:was,d,ref:l.ref})}was=k})}
  // Ends that nearly meet are joined by a short piece.
  nodes.forEach((a,i)=>{if(a.end)nodes.forEach((b,j)=>{const d=dist(a.q,b.q);if(j!==i&&d<4.5&&!a.out.some(e=>e.to===j))a.out.push({to:j,d,ref:'join'})})})
  const nearest=q=>{let k=0;nodes.forEach((n,i)=>{if(dist(n.q,q)<dist(nodes[k].q,q))k=i});return k}
  function way(from,heading,to,allowed=()=>true){
    const start=nearest(from),goal=nearest(to),best=new Map(),open=[{k:start,a:heading,cost:0,prev:null}]
    while(open.length){
      let m=0;for(let i=1;i<open.length;i++)if(open[i].cost<open[m].cost)m=i
      const s=open.splice(m,1)[0],key=s.k+':'+Math.round(s.a*8/PI)
      if(best.has(key))continue
      best.set(key,s)
      if(s.k===goal){const out=[];for(let x=s;x;x=x.prev)out.unshift(nodes[x.k].q);return out}
      for(const e of nodes[s.k].out){
        const a=nodes[s.k].q,b=nodes[e.to].q,h=atan2(b[0]-a[0],b[1]-a[1]),t=abs(turned(h-s.a)),short=e.d<5
        if(t>(short?2:1.75)||!allowed(e.ref,a,b))continue
        // A long bend that is drawn on the ground is better than a sharp corner.
        open.push({k:e.to,a:short&&t>.6?s.a:h,cost:s.cost+e.d+(t<.36?0:t<.9?25*t:260*t),prev:s})
      }
    }
    return null
  }
  return {nodes,way,run}
}

// ---------------------------------------------------------------- the stands
const LONG={ATR72:27.2,DH8D:32.8,'B737-400':36.4,A320neo:37.6,'B737-900':42.1,A300:54.1,'B747-400':76},APART=34.5
const USED=['1','4','5','6','7','8','10','11','13','14','16','18']   // those that a passenger sees from the windows, and three for the ones with propellers
export function freeStands(stands,kind,taken){
  const full=stands.filter(s=>taken.has(s.ref))
  return stands.filter(s=>USED.includes(s.ref)&&!taken.has(s.ref)&&LONG[s.largest]+.5>=TYPES[kind].long&&(kind==='jet')===(LONG[s.largest]>28)&&!full.some(f=>dist(f.p.at(-1),s.p.at(-1))<APART))
}

// ---------------------------------------------------------------- the traffic
const mulberry=seed=>()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
export function createField(data,{seed=11,random=mulberry(seed),busy=3,plan=true}={}){
  const net=taxiNet(data),{run}=net,stands=data.stands.filter(s=>USED.includes(s.ref)),planes=[],south=0,north=PI
  const hold=ref=>data.holds.find(h=>h.ref===ref).at
  const oneWay=(ref,a,b)=>!(ref==='Q'&&a[0]>-2072&&b[1]<a[1]-.5)&&!ref.startsWith('stand')   // on the apron everybody rolls south: so nobody meets anybody
  const standLine=s=>soft(s.p,30)
  const ways=new Map()
  // The way in: down the glide path, along the runway, out to the right at E and south along the apron to the stand.
  function wayIn(stand){
    const k='in '+stand.ref;if(ways.has(k))return ways.get(k)
    const off=run.at(1868.2),first=stand.p[0],roll=net.way(off,PI/2,first,oneWay)
    const line=soft([run.at(AIM+FROM),run.at(AIM+400),...roll.slice(0,-1),...stand.p],44),t=track(line,(s,q)=>q[0]<-2380?14:q[0]>-1995?3.4:q[0]>-2075?7.5:10.5)
    t.turn=t.near([off[0]+4,1890])[0];t.stop=t.long-6-(TYPES.jet.nose-TYPES.jet.wheels)
    ways.set(k,t);return t
  }
  // The way out: back from the stand onto the apron, south, and round to one end of the runway. to36: towards the north, from the southern end.
  function wayOut(stand,to36){
    const k='out '+stand.ref+to36;if(ways.has(k))return ways.get(k)
    const p=stand.p,u=[p[0][0]-p[1][0],p[0][1]-p[1][1]],l=hypot(...u),tail=[p[0][0]+u[0]/l*4-1.5,p[0][1]-52]
    const back=track(soft([tail,p[0],...p.slice(1)],30),()=>1.9)
    const end=to36?run.at(3886.3):run.at(819.7),roll=net.way(p[0],south,end,(ref,a,b)=>oneWay(ref,a,b)&&ref!=='RWY')
    const far=to36?run.at(AIM-3400-TO):run.at(820+TO),line=soft([tail,...roll,run.at(end[1]+(to36?-60:60)),far],44)
    const out=track(line,(s,q)=>q[0]<-2395?9:q[0]>-2075?7.5:10.5),[at]=out.near(hold(to36?'H':'B')),[on]=out.near(run.at(end[1]+(to36?-48:48)))
    const w={back,out,hold:at-3,line:on+14};ways.set(k,w);return w
  }

  let clock=0,serial=0,nextIn=0,nextOut=24
  const make=(kind,more)=>({id:serial++,kind,livery:Math.floor(random()*6),phase:'parked',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,v:0,vy:0,s:0,gear:1,thrust:0,doors:0,since:clock,way:null,stand:null,seed:random()*99,waits:null,...more})
  const taken=()=>new Set(planes.map(p=>p.stand?.ref).filter(Boolean))
  function place(p){
    const wb=TYPES[p.kind].wheels,a=p.way.at(p.s),b=p.way.at(p.s+wb)
    p.x=a[0];p.z=a[1];p.yaw=atan2(b[0]-a[0],b[1]-a[1])
  }
  const parkAt=(p,stand)=>{p.stand=stand;p.way=wayIn(stand);p.s=p.way.long-6-(TYPES[p.kind].nose);p.phase='parked';p.v=0;place(p)}
  // The apron is never empty.
  function fill(){
    for(const [kind,refs] of [['jet',['6','4','13','18']],['prop',['14','11']]])for(const ref of refs){
      const s=freeStands(stands,kind,taken()).find(s=>s.ref===ref);if(s){const p=make(kind,{since:clock-60-random()*200});planes.push(p);parkAt(p,s)}
    }
  }
  function arrive(metres=FROM){
    const kind=random()<.3?'prop':'jet',list=freeStands(stands,kind,taken());if(!list.length)return null
    const p=make(kind,{phase:'final',stand:list[Math.floor(random()*list.length)],gear:0,thrust:.4});p.way=wayIn(p.stand);p.s=max(0,FROM-metres);p.v=FLIGHT[kind].come;p.y=(FROM-p.s)*GLIDE;place(p);planes.push(p)
    return p
  }
  function leave(p,to36=random()<.62){if(p.phase!=='parked')return;p.to36=to36;p.out=wayOut(p.stand,to36);const [s]=p.out.back.near([p.x,p.z]);p.way=p.out.back;p.s=s;p.phase='push';p.since=clock;place(p)}

  // ---------- who is in the way. people: [{x,z}], whoever walks or drives near the airport
  let people=[]
  const strip=q=>abs(q.x-run.at(q.z)[0])<33&&q.z>470&&q.z<3960
  const onRunway=p=>p.y<25&&strip(p)&&['roll','line','takeoff','around'].includes(p.phase)
  const eta=p=>p.phase==='final'?max(0,(FROM-p.s)/p.v):Infinity
  // Metres that are free in front of the nose, up to `look`.
  function room(p,look){
    const a=sin(p.yaw),b=cos(p.yaw),t=TYPES[p.kind];let free=look;p.waits=null
    const test=(x,z,r,wide,who)=>{const dx=x-p.x,dz=z-p.z,f=dx*a+dz*b-t.nose-r,side=abs(dx*b-dz*a);if(f>-t.nose-r&&f<free&&side<wide+r&&dx*a+dz*b>2){free=max(0,f);p.waits=who}}
    for(const q of people)test(q.x,q.z,1.2,t.engines[0][0]+1.6,'person')
    for(const o of planes)if(o!==p&&o.phase!=='parked'&&o.y<4&&!(o.waits===p&&o.id>p.id))test(o.x,o.z,20,6,o)
    return free
  }
  const ease=(p,goal,up,down,dt)=>{p.v+=clamp(goal-p.v,-down*dt,up*dt)}

  const PHASES={
    parked(){},
    // Down the glide path, a flare, and the wheels touch.
    final(p,dt){
      const f=FLIGHT[p.kind],d=FROM-p.s
      ease(p,f.come,1,1,dt);p.s+=p.v*dt
      if(p.gear<1&&d<4200)p.gear=min(1,p.gear+dt/6)
      const goal=d*GLIDE
      if(p.y>11&&goal>8){p.vy=(goal-p.y)*.8-p.v*GLIDE;p.y=max(.5,goal+(p.y-goal)*exp(-dt*.8))}
      else{const want=-(.75+3.1*clamp((p.y-1)/9,0,1)**1.2);p.vy+=(want-p.vy)*(1-exp(-dt*2.2));p.y+=p.vy*dt}
      p.pitch+=((f.nose+(p.y<11?3.4*(1-p.y/11):0))*PI/180-p.pitch)*(1-exp(-dt*1.6));p.roll=.012*sin(clock*.7+p.seed)*min(1,p.y/60)
      p.thrust+=((p.y<9?.12:.42)-p.thrust)*(1-exp(-dt*1.2))
      if(d<1700&&d>560&&(people.some(strip)||planes.some(o=>o!==p&&onRunway(o))))return go(p,'around')
      if(p.y<=0){p.y=0;p.vy=0;go(p,'roll')}
    },
    // Somebody is on the runway: up again, straight on, and later once more from the beginning.
    around(p,dt){
      const f=FLIGHT[p.kind];ease(p,f.lift+14,1.6,1,dt);p.s+=p.v*dt;p.thrust+=(1-p.thrust)*(1-exp(-dt*1.4))
      p.vy+=(f.climb*.9-p.vy)*(1-exp(-dt*.55));p.y=max(1.5,p.y+p.vy*dt);p.pitch+=(.17-p.pitch)*(1-exp(-dt*.9));p.roll*=1-dt
      if(p.y>90)p.gear=max(0,p.gear-dt/7)
      // Beyond the airport the line of the ground turns off to the stand: it flies straight north.
      p.free=true
      if(p.z<run.at(0)[1]-9500)p.gone=true
    },
    roll(p,dt){
      const f=FLIGHT[p.kind],left=max(1,p.way.turn-p.s);p.pitch+=(0-p.pitch)*(1-exp(-dt*1.1));p.roll*=1-dt
      const need=(p.v**2-81)/(2*left);let brake=clip(need,.25,2.6);if(p.v<10.5)brake=0
      const free=room(p,p.v**2/5+40);if(free<p.v**2/5+20)brake=max(brake,3.6)
      p.v=max(p.v<10.5&&free>25?10:0,p.v-brake*dt);p.s+=p.v*dt;p.thrust+=((clock-p.since>1.2&&p.v>32?.72:.1)-p.thrust)*(1-exp(-dt*1.8))
      if(p.s>=p.way.turn)go(p,'in')
    },
    in(p,dt){
      const stop=p.way.long-6-TYPES[p.kind].nose,free=room(p,60);ease(p,min(p.way.speed(p.s,.7,stop),FLIGHT[p.kind].taxi,free<8?0:sqrt(1.4*(free-8))),.6,free<30?2.4:1.2,dt);p.s+=max(0,p.v)*dt
      p.thrust+=(.13-p.thrust)*(1-exp(-dt))
      if(stop-p.s<.35||p.v<.02&&stop-p.s<1.5){p.s=stop;p.v=0;go(p,'parked')}
    },
    push(p,dt){
      // Backwards. Whoever stands behind it is seen by the man with the wing lights: he waits too.
      const a=sin(p.yaw),b=cos(p.yaw),t=TYPES[p.kind],behind=people.some(q=>{const dx=q.x-p.x,dz=q.z-p.z,f=-(dx*a+dz*b);return f>-4&&f<t.tail+9&&abs(dx*b-dz*a)<t.engines[0][0]+3})||planes.some(o=>o!==p&&o.phase!=='parked'&&o.y<4&&o.waits!==p&&dist([o.x,o.z],p.out.back.at(max(0,p.s-34)))<46)
      ease(p,behind?0:-min(1.7,sqrt(.35*max(0,p.s-1))),.8,.35,dt);p.s+=p.v*dt;p.thrust+=((p.s<30?.13:0)-p.thrust)*(1-exp(-dt*.4))
      if(p.s<1.4){p.stand=null;p.way=p.out.out;p.v=0;go(p,'start')}
    },
    start(p,dt){p.thrust+=(.14-p.thrust)*(1-exp(-dt*.4));if(clock-p.since>9)go(p,'out')},
    out(p,dt){
      const nose=TYPES[p.kind].nose,wait=runwayFree(p)?Infinity:p.out.hold-nose,past=p.s+nose>p.out.hold+1,free=room(p,60)
      ease(p,min(p.way.speed(p.s,.7,past?p.out.line:min(wait,p.out.line)),FLIGHT[p.kind].taxi,free<8?0:sqrt(1.4*(free-8))),.6,free<30?2.4:1.2,dt);p.s+=max(0,p.v)*dt
      p.thrust+=((p.v>.3?.15:.12)-p.thrust)*(1-exp(-dt));p.holds=!past&&p.v<.1&&wait<Infinity
      if(p.out.line-p.s<.6||past&&p.out.line-p.s<3&&p.v<.05)go(p,'line')
    },
    line(p,dt){ease(p,0,1,1.5,dt);p.s+=p.v*dt;if(clock-p.since>4&&!people.some(strip)&&!planes.some(o=>o!==p&&(onRunway(o)||eta(o)<38)))go(p,'takeoff')},
    takeoff(p,dt){
      const f=FLIGHT[p.kind],free=p.y<2?room(p,p.v**2/6+60):Infinity
      // Somebody runs onto the runway while it is still slow: it stops. Later it is in the air sooner than it could stop.
      if(p.y<1&&free<p.v**2/6+50&&p.v<42){p.v=max(0,p.v-3.4*dt);p.s+=p.v*dt;p.thrust+=(.1-p.thrust)*(1-exp(-dt*2));if(p.v===0&&p.s<p.out.line+900){p.since=clock;p.phase='line'}return}
      p.thrust+=(1-p.thrust)*(1-exp(-dt*.7));p.v+=f.push*(1-.35*(p.v/f.lift)**2)*p.thrust*dt*(p.v>f.lift+12?0:1);p.s+=p.v*dt
      const up=clamp((p.v-f.lift+5)/5,0,1);p.pitch+=(up*(p.kind==='jet'?.21:.14)*(p.y>400?.7:1)-p.pitch)*(1-exp(-dt*.75))
      if(p.v>f.lift&&p.pitch>.09)p.vy+=(f.climb-p.vy)*(1-exp(-dt*.5));p.y=max(0,p.y+p.vy*dt);if(p.y>45)p.gear=max(0,p.gear-dt/6);p.roll=.014*sin(clock*.6+p.seed)*min(1,p.y/80)
      if(p.s>p.way.long-60)p.gone=true
    }
  }
  const clip=(x,a,b)=>min(b,max(a,x))
  function go(p,phase){p.phase=phase;p.since=clock}
  // May it roll onto the runway? Nobody on it, and nobody who will need it soon.
  const runwayFree=p=>!people.some(strip)&&!planes.some(o=>o!==p&&(onRunway(o)||eta(o)<(p.to36?86:104)||o.phase==='out'&&o.s+TYPES[o.kind].nose>o.out.hold+1))

  function step(dt,near=[]){
    people=near
    for(let left=min(dt,1);left>0;left-=.05){
      const t=min(.05,left);clock+=t
      for(const p of planes){
        PHASES[p.phase](p,t)
        if(p.free){p.z-=p.v*t;p.x=run.at(max(300,p.z))[0];p.yaw=PI}else if(p.phase!=='parked')place(p)
      }
    }
    for(let i=planes.length-1;i>=0;i--)if(planes[i].gone)planes.splice(i,1)
    // The timetable: somebody comes, somebody goes, every two or three minutes.
    if(!plan)return
    const moving=planes.filter(p=>p.phase!=='parked').length
    if(clock>nextIn){const first=!nextIn;nextIn=clock+(moving<=busy&&arrive(first?5200:FROM)?150+random()*80:20)}
    if(clock>nextOut){
      const ready=planes.filter(p=>p.phase==='parked'&&clock-p.since>70),go1=moving<=busy&&planes.filter(p=>p.phase==='parked').length>2&&ready[Math.floor(random()*ready.length)]
      if(go1)leave(go1);nextOut=clock+(go1?150+random()*80:15)
    }
  }
  fill()
  return {planes,step,arrive,leave,net,wayIn,wayOut,strip,get clock(){return clock},
    // For people and cars: what is solid of the aircraft near a spot, like traffic.bodies().
    bodies(x,z,reach){
      const out=[]
      for(const p of planes){
        const t=TYPES[p.kind];if(p.y>3||abs(p.x-x)>t.long+reach||abs(p.z-z)>t.long+reach)continue
        const a=sin(p.yaw),b=cos(p.yaw),piece=(back,front,left,right,top)=>{const q=[[left,back],[right,back],[right,front],[left,front]].map(([s,f])=>({x:p.x+b*s+a*f,z:p.z-a*s+b*f}));if(q.some(c=>hypot(c.x-x,c.z-z)<reach+t.long*.6))out.push({polygon:q,top:p.y+top})}
        piece(-t.tail*.55,t.nose-.6,-t.wide*.42,t.wide*.42,t.high)
        if(p.kind==='jet')for(const [ex,,ez] of t.engines)piece(ez-2.6,ez+2.2,ex-1.2,ex+1.2,3)
        else for(const s of [1,-1])piece(-1.6,1.6,s*1.9-.7,s*1.9+.7,2)
      }
      return out
    }}
}
