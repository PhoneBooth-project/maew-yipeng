// A ride laid as one forward-only thread. It does not steer a wheel: the car is
// placed on the thread, so queues, lights and awkward walls can be crossed in a
// shallow flight instead of making the driver reverse and try again.
import {DIMENSIONS} from './drivers.js'
import {along,progress} from './route.js'

const {abs,min,max,hypot,sin,atan2,sqrt,ceil,floor,PI}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),wrap=a=>atan2(sin(a),Math.cos(a)),STEP=.6,GRADE=.42,CLEAR=.72
const PAD_TOUCH=.17,PAD_EARLY=.5,PAD_THROW=2.5,PAD_LEAP_HIGH=4.4,PAD_LEAP_LONG=24

function point(path,d,span=2.4){
  span=min(span,max(.18,min(d,path.length-d)*.45))
  const p=along(path,d),a=along(path,max(0,d-span)),b=along(path,min(path.length,d+span)),dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz)||1
  p.hx=dx/l;p.hz=dz/l
  return p
}

function smoothPath(path,car){
  const start={x:car.x??path.x[0],z:car.z??path.z[0]},heading={x:sin(car.yaw??0),z:Math.cos(car.yaw??0)}
  // Join far enough ahead that even an initially opposite route makes a broad
  // turn. The cubic's first derivative is exactly the car's current heading.
  let join=min(path.length,max(14,min(34,path.length*.22))),end=point(path,join),best=-Infinity
  for(const d of [join,20,27,34,42].filter(d=>d<path.length-1)){
    const p=point(path,d),score=(p.x-start.x)*heading.x+(p.z-start.z)*heading.z
    if(score>best){best=score;join=d;end=p}
  }
  const reach=min(12,max(5,join*.36)),x=[],z=[],leg=[],s=[]
  const add=(a,b,l)=>{if(x.length&&hypot(a-x.at(-1),b-z.at(-1))<.05)return;const i=x.length;s.push(i?s[i-1]+hypot(a-x[i-1],b-z[i-1]):0);x.push(a);z.push(b);leg.push(l)}
  const c1={x:start.x+heading.x*reach,z:start.z+heading.z*reach},c2={x:end.x-end.hx*reach,z:end.z-end.hz*reach},against=heading.x*end.hx+heading.z*end.hz
  if(against<-.65){const bow=min(16,max(8,join*.42));c2.x+=end.hz*bow;c2.z-=end.hx*bow}
  const n=max(18,ceil(join/.38))
  for(let i=0;i<=n;i++){
    const t=i/n,u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,e=t*t*t
    add(a*start.x+b*c1.x+c*c2.x+e*end.x,a*start.z+b*c1.z+c*c2.z+e*end.z,path.leg?.[end.i]??0)
  }
  for(let d=join+1;d<path.length;d+=1){const p=along(path,d);add(p.x,p.z,path.leg?.[p.i]??0)}
  {const p=along(path,path.length);add(p.x,p.z,path.leg?.[p.i]??0)}
  return {...path,x,z,s,leg,length:s.at(-1)}
}

function floorAt(room,x,z,y=2000){
  const f=room.floor?.(x,z,y)
  return typeof f==='number'?f:f?.y??0
}

// A height profile is part of the thread. Sampling the whole body, including
// the player's possible sway, keeps a long bus from clipping a corner which its
// centre cleared.
function lay(path,room,{length,width,sway}){
  const n=max(2,ceil(path.length/STEP)+1),sides=5,ground=Array.from({length:sides},()=>new Float32Array(n)),high=Array.from({length:sides},()=>new Float32Array(n))
  for(let i=0;i<n;i++){
    const d=path.length*i/(n-1),p=point(path,d),centres=[]
    for(let sideI=0;sideI<sides;sideI++){
      const side=(sideI/(sides-1)*2-1)*sway,cx=p.x+p.hz*side,cz=p.z-p.hx*side,g=ground[sideI][i]=floorAt(room,cx,cz)
      centres.push({side,g,under:g})
    }
    const reach=sway+width/2,count=max(2,ceil(reach*2/.48))
    for(let k=0;k<=count;k++){
      const r=(k/count*2-1)*reach,x=p.x+p.hz*r,z=p.z-p.hx*r,y=floorAt(room,x,z),top=room.top?.(x,z,y+2000),q=room.aside?.({x,y,z},.4)
      let under=y
      if(Number.isFinite(top)&&top>y+.25)under=max(under,top+CLEAR)
      if(q&&hypot(q.x-x,q.z-z)>.03)under=max(under,Number.isFinite(top)?top+CLEAR:y+4.2)
      for(const c of centres)if(abs(r-c.side)<=width/2+.3)c.under=max(c.under,under)
    }
    for(let sideI=0;sideI<sides;sideI++)high[sideI][i]=max(0,centres[sideI].under-centres[sideI].g)
  }
  // Every obstacle casts a shallow ramp in both directions. This is the
  // minimum envelope which respects the climb gradient, rather than a fixed
  // flying height.
  const ds=path.length/(n-1)
  const body=ceil(length/2/ds)
  for(const a of high){const raw=Float32Array.from(a);for(let i=0;i<n;i++)for(let j=max(0,i-body);j<=min(n-1,i+body);j++)a[i]=max(a[i],raw[j]);for(let i=1;i<n;i++)a[i]=max(a[i],a[i-1]-GRADE*ds);for(let i=n-2;i>=0;i--)a[i]=max(a[i],a[i+1]-GRADE*ds)}
  const at=(a,d)=>{
    const u=clamp(d/path.length*(n-1),0,n-1),i=min(n-2,floor(u)),t=u-i
    return a[i]+(a[i+1]-a[i])*t
  }
  return {ground,high,n,at,required(d){let y=-Infinity;for(let i=0;i<sides;i++)y=max(y,at(ground[i],d)+at(high[i],d));return y},pose(d,side){const u=clamp((side/sway+1)/2*(sides-1),0,sides-1),i=min(sides-2,floor(u)),t=u-i,g=at(ground[i],d)*(1-t)+at(ground[i+1],d)*t;return {ground:g,high:max(0,this.required(d)-g)}}}
}

function shapeOf(o){
  const size=DIMENSIONS[o.kind]??[o.length??o.long??4.6,o.width??o.wide??2]
  return {length:o.length??o.long??size[0],width:o.kind==='plane'?max(11,o.width??o.wide??0):o.width??o.wide??size[1],high:o.high??o.roof??(o.kind==='bus'?3.1:o.kind==='truck'?2.4:1.9)}
}

function otherClearance(path,d,base,vehicles,width,length,side){
  let height=0
  for(const o of vehicles??[]){
    if(!o||!Number.isFinite(o.x)||!Number.isFinite(o.z))continue
    const size=shapeOf(o),velocity=max(0,o.speed??0),ohx=o.hx??sin(o.yaw??0),ohz=o.hz??Math.cos(o.yaw??0)
    for(const t of velocity>.2?[0,.8,1.6,2.4,3.2]:[0]){
      const x=o.x+ohx*velocity*t,z=o.z+ohz*velocity*t,q=progress(path,x,z,d,56,14),p=point(path,q.d),dot=abs(ohx*p.hx+ohz*p.hz),cross=abs(ohx*p.hz-ohz*p.hx)
      const left=(x-p.x)*p.hz-(z-p.z)*p.hx,wide=width/2+size.width/2*dot+size.length/2*cross+.35
      if(abs(left-side)>wide)continue
      const edge=length/2+size.length/2*dot+size.width/2*cross+.5,gap=q.d-d
      if(gap<-edge-3||gap>52)continue
      const top=(o.y??base)+size.high
      height=max(height,top-base+CLEAR-max(0,abs(gap)-edge)*GRADE)
    }
  }
  return max(0,height)
}

function liveClearance(path,d,base,room,width,length,side){
  let high=0
  for(let s=d;s<=min(path.length,d+32);s+=3){
    const p=point(path,s),n=max(2,ceil(width/1.1))
    for(let k=0;k<=n;k++){
      const r=side+(k/n-.5)*width,x=p.x+p.hz*r,z=p.z-p.hx*r,y=floorAt(room,x,z,base+100),top=room.top?.(x,z,y+2000),q=room.aside?.({x,y,z},.4)
      let roof=y
      if(Number.isFinite(top)&&top>y+.25)roof=max(roof,top+CLEAR)
      if(q&&hypot(q.x-x,q.z-z)>.03)roof=max(roof,Number.isFinite(top)?top+CLEAR:y+4.2)
      high=max(high,roof-base-max(0,s-d-length/2)*GRADE)
    }
  }
  return max(0,high)
}

export function rail(path,car,room={},options={}){
  if(!path||path.x?.length<2||!(path.length>0))return null
  path=smoothPath(path,car)
  const size=DIMENSIONS[car.kind]??[options.length??4.64,options.width??2.16]
  const length=options.length??size[0],width=car.kind==='plane'?max(11,options.width??0):options.width??size[1],maxSway=options.sway??2.15
  const bed=lay(path,room,{length,width,sway:maxSway}),cruise=options.speed??9.5
  let d=clamp(options.d??0,0,path.length),speed=max(2.4,options.startSpeed??cruise),side=0,actualSide=0,offsetX=0,offsetZ=0,lift=0,live=0,liveAt=-1,hop=0,hopAt=-9,clock=0,pressed=false,done=false,lastY=car.y??0,yawState=car.yaw??0,collected=0,newly=[]
  let pad=0,touched=-1,said=null,arc=null,chain=0,spoilt=-1
  const prizes=stars(path).map(star=>({...star,y:bed.required(star.s)+star.high,collected:false}))
  const out={path,car,room,length:path.length,laid:bed,stars:prizes,pads:null,tune:null,maxSway,get d(){return d},get v(){return speed},get speed(){return speed},get off(){return -actualSide},get h(){return car.height??0},get low(){return lift},get done(){return done},get height(){return car.height??0},get air(){return Boolean(car.air)},get collected(){return collected},get pad(){return pad},get touched(){return touched},get said(){return said},get arc(){return arc},get chain(){return chain},takeCollected(){const got=newly;newly=[];return got},
    high(at,reach=0){
      let highest=0
      for(let q=max(0,at-reach);q<=min(path.length,at+reach)+.001;q+=max(.25,min(.6,reach||.6)))highest=max(highest,bed.pose(q,0).high)
      return highest
    },
    step(dt,input={},vehicles=[]){
      if(done||!(dt>0))return car
      if(dt>.1){
        const n=ceil(dt/.1),part=dt/n;let heard=null,changed=-1
        for(let i=0;i<n&&!done;i++){out.step(part,input,vehicles);if(said){heard=said;changed=touched}}
        said=heard;touched=changed;return car
      }
      out.beforeTuneStep?.(dt)
      clock+=dt;said=null;touched=-1
      const left=path.length-d,slow=input.gas<0||input.slow,fast=input.fast||input.gas>0
      const wanted=cruise*(fast?1.32:slow?.68:1),ending=sqrt(max(0,2*3.2*left))
      speed=left>5?max(2.4,min(wanted,ending)):min(wanted,ending)
      const tuneActive=Boolean(out.pads||out.tune),edge=input.hop===true&&!pressed
      pressed=input.hop===true
      const pads=out.pads,next=pads?.[pad]
      if(tuneActive&&next){
        const reachable=max(PAD_TOUCH*speed,2.4),far=next.d-d,near=far<max(PAD_EARLY*speed,reachable)
        if(d>next.d+reachable){
          next.state=2;touched=pad;pad++;said=chain>0?'broke':'fold';chain=0
          if(arc){lift=max(lift,car.height??0);arc=null}
        }else if(edge&&near&&spoilt!==pad){
          const top=next.high??next.top??0
          if(abs(far)<=reachable&&abs(next.off+actualSide)<2.1&&(car.height??0)<top+1.7){
            const after=next.last?null:pads[pad+1]
            next.state=1;touched=pad;pad++;chain++;said=after?'bounce':'leap'
            arc={from:d,to:after?after.d:d+PAD_LEAP_LONG,low:car.height??0,high:after?(after.high??after.top??0):0,peak:after?PAD_THROW:PAD_LEAP_HIGH}
          }else if(far>reachable)spoilt=pad
        }
        if(edge&&!near&&!arc&&clock-hopAt>.85&&(car.height??0)<2)hopAt=clock
      }else if(tuneActive&&edge&&!arc&&clock-hopAt>.85&&(car.height??0)<2)hopAt=clock
      const before=d;d=min(path.length,d+max(0,speed)*dt)
      if(d>=path.length-.015){d=path.length;done=true;speed=0}

      // As in wheel.js, positive input is right; positive `side` and star.left
      // are geometric left.
      const sideGoal=-clamp(input.sway??input.turn??0,-1,1)*maxSway*clamp(left/8,0,1)
      side+=(sideGoal-side)*(1-Math.exp(-dt*3.8))
      if(done)side=0
      if(tuneActive){
        if(clock-hopAt<.5)hop=max(0,1-(clock-hopAt)/.5)
        else hop=0
      }else{
        if(input.hop&&hop<=0)hop=1
        hop=max(0,hop-dt/1.15)
      }
      const p=point(path,d),follow=1-Math.exp(-dt*3.2),wantX=p.hz*side,wantZ=-p.hx*side,oldOffsetX=offsetX,oldOffsetZ=offsetZ
      offsetX+=(wantX-offsetX)*follow;offsetZ+=(wantZ-offsetZ)*follow
      if(done)offsetX=offsetZ=0
      actualSide=offsetX*p.hz-offsetZ*p.hx;let floor=bed.pose(d,actualSide),ground=floor.ground,staticHigh=floor.high,moving=otherClearance(path,d,ground,vehicles,width,length,actualSide)
      if(max(staticHigh,moving)>max(lift,tuneActive?car.height??0:0)+.08&&!done){
        const crossing=max(staticHigh,moving)
        offsetX=oldOffsetX;offsetZ=oldOffsetZ;actualSide=offsetX*p.hz-offsetZ*p.hx;floor=bed.pose(d,actualSide);ground=floor.ground;staticHigh=floor.high;moving=otherClearance(path,d,ground,vehicles,width,length,actualSide)
        // Rise toward the lane we mean to enter. Forgetting its roof here
        // leaves the hand pinned beside traffic that it can never clear.
        if(tuneActive)moving=max(moving,crossing)
      }
      if(liveAt<0||d-liveAt>max(.8,speed*.2)){live=liveClearance(path,d,ground,room,width,length,actualSide);liveAt=d}
      const hopHigh=hop>0?(tuneActive?3.3:2.8)*sin((1-hop)*PI):0,target=max(staticHigh,moving,live,hopHigh),up=hopHigh>lift?8:4.8,down=2.7
      lift=target>lift?min(target,lift+up*dt):max(target,lift-down*dt)
      let x=p.x+offsetX,z=p.z+offsetZ
      const oldX=car.x,oldZ=car.z,oldHx=sin(car.yaw),oldHz=Math.cos(car.yaw),dx=x-oldX,dz=z-oldZ,forward=dx*oldHx+dz*oldHz
      if(forward<0){x-=oldHx*forward;z-=oldHz*forward}
      const afterX=x-oldX,afterZ=z-oldZ,alongNow=afterX*oldHx+afterZ*oldHz,acrossNow=afterX*oldHz-afterZ*oldHx,least=left>5?2.4*dt:0,wantAlong=sqrt(max(0,least*least-acrossNow*acrossNow))
      if(alongNow<wantAlong){x+=oldHx*(wantAlong-alongNow);z+=oldHz*(wantAlong-alongNow)}
      const effective=progress(path,x,z,d,6,6).d,fp=point(path,effective)
      offsetX=x-p.x;offsetZ=z-p.z;actualSide=(x-fp.x)*fp.hz-(z-fp.z)*fp.hx
      floor=bed.pose(effective,actualSide);ground=floor.ground
      const finalNeed=max(floor.high,otherClearance(path,effective,ground,vehicles,width,length,actualSide),live)
      if(finalNeed>lift)lift=finalNeed
      let shown=lift
      if(arc){
        const u=clamp((d-arc.from)/max(.001,arc.to-arc.from),0,1),bow=arc.low+(arc.high-arc.low)*u+4*arc.peak*u*(1-u)
        shown=max(shown,bow)
        if(u>=1&&arc.high<=0){arc=null;chain=0}
      }
      const y=ground+shown,targetYaw=atan2(p.hx,p.hz);yawState=wrap(yawState+clamp(wrap(targetYaw-yawState),-5.1*dt,5.1*dt));const vy=(y-lastY)/dt
      Object.assign(car,{x,y,z,yaw:yawState,vx:done?0:(x-oldX)/dt,vz:done?0:(z-oldZ)/dt,vy,height:shown,air:shown>.08,free:shown<.08,steer:0,slide:0,hit:0})
      if(car.kind==='tuktuk')car.lamps+=((shown>.08?1:0)-(car.lamps??0))*(1-Math.exp(-dt*6))
      else if('lamps' in car)car.lamps=0
      car.way=(car.way??0)+(d-before);car.rail={d,length:path.length,side:actualSide,height:shown,done}
      if(!out.tune)for(const star of prizes)if(!star.collected&&abs(star.s-d)<3.2&&hypot(star.x-x,star.z-z,star.y-(y+1))<1.35){star.collected=true;collected++;newly.push(star)}
      lastY=y
      out.afterTuneStep?.(dt)
      return car
    }
  }
  // Put it at the first point at once; callers never see the old, possibly
  // backwards pose between boarding and the first picture.
  const p=point(path,d),floor=bed.pose(d,0),g=floor.ground,h=floor.high
  Object.assign(car,{x:p.x,z:p.z,y:g+h,yaw:yawState,vx:sin(yawState)*speed,vz:Math.cos(yawState)*speed,vy:0,height:h,air:h>.08,leap:null})
  lift=h;lastY=car.y
  return out
}

export const createRail=rail

// Collectibles are data, not three.js objects. Groups alternate left, right
// and a hop-sized arc, so a renderer can hang them along exactly the same line.
export function stars(path,{gap=18,start=14,end=9}={}){
  const list=[];let group=0
  for(let s=start;s<path.length-end;s+=gap,group++){
    const arc=group%3===2,count=arc?5:3
    for(let k=0;k<count;k++){
      const d=min(path.length,s+(k-(count-1)/2)*1.35),p=point(path,d),side=arc?(k-2)*.72:(group%3?-1:1)*(1.25+k*.42),high=arc?.75+2.35*sin(k/(count-1)*PI):.72
      list.push({id:list.length,s:d,x:p.x+p.hz*side,z:p.z-p.hx*side,y:high,left:side,high,group,collected:false})
    }
  }
  return list
}
