// How a cat goes. The clips of kitten.glb are made for one speed each, and the only one near a walk was a bound: at the pace
// of a stroll the kitten hopped along like a rabbit. Here the steps are worked out while it goes, on its own bones.
//
// A walking cat has four beats, evenly spaced: left hind, left fore, right hind, right fore. A paw stands still on the ground
// until the body has passed over it. The paws keep near one line, the hind paw comes down about where the fore paw was, the
// shoulder blades rise and fall one after the other, and the head stays quiet. Faster, the diagonal pairs go together (trot),
// and then the back begins to bend and stretch (gallop). Four even beats and the change of gait at a Froude number of about
// 0.5: Bishop, Pai, Schmitt 2008, https://doi.org/10.1371/journal.pone.0003808
import {Matrix4,Quaternion,Vector3} from 'three'

const TAU=Math.PI*2
const SOFT=[1,.905,.655,.345,.095]
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,fract=x=>x-Math.floor(x)
const GIVE=.014
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),Z=new Vector3(0,0,1)
const wave=(clock,top)=>Math.cos(TAU*(clock-top))
// A hill between 0 and 1, highest at `top`.
const hill=(s,top)=>{const x=s<top?s/top:(1-s)/(1-top);return x<=0?0:x*x*(3-2*x)}

export const WALK=0,TROT=1,GALLOP=2
// The legs in the order in which a walking cat puts them down.
export const LEGS=[{name:'left hind',hind:true,side:1},{name:'left fore',hind:false,side:1},
  {name:'right hind',hind:true,side:-1},{name:'right fore',hind:false,side:-1}]
// At which part of a stride each of them comes down.
const LANDS=[[0,.25,.5,.75],[0,.5,.5,1],[.1,.52,0,.4]]
// How high a hind and a fore paw is lifted, and how far from the middle it comes down. The faster, the farther the hind paws
// reach past the fore paws, outside of them.
const LIFT=[[.05,.054],[.058,.06],[.066,.066]],TRACK=[[.062,.06],[.084,.054],[.1,.055]]

// Metres of ground under a standing paw, and the part of the stride in which it stands.
export function stepOf(gait,speed){
  if(gait===WALK)return {under:clamp(.15+.142*speed,.17,.37),duty:clamp(.7-.085*speed,.56,.7)}
  if(gait===TROT)return {under:.34,duty:clamp(.52-.033*speed,.4,.48)}
  const stride=clamp(.9+.16*speed,1.3,2.6)
  return {under:.4,duty:.4/stride}
}
export const strideOf=(gait,speed)=>{const {under,duty}=stepOf(gait,speed);return under/duty}

// The change comes a little later than the change back, so that nobody stumbles between two gaits.
export function gaitAt(speed,now=WALK){
  if(speed>(now===GALLOP?3:3.4))return GALLOP
  return speed>(now===WALK?1.95:1.7)?TROT:WALK
}

// What the trunk does in each gait, for a place in the stride: hips and shoulders (x to the left, y up, metres; yaw, roll and
// pitch in radians), how far the back is bent, how low the neck is carried.
const TRUNK=[
  t=>({hx:.011*wave(t,.29),hy:-.014+.005*wave(2*t,.58),hyaw:-.1*wave(t,0),hroll:.08*wave(t,.29),
    cx:.009*wave(t,.54),cy:-.026+.005*wave(2*t,1.08),cyaw:-.075*wave(t,.25),croll:.055*wave(t,.54),arch:0,neck:.17}),
  t=>({hx:.005*wave(t,.21),hy:-.018-.009*wave(2*t,.42),hyaw:-.07*wave(t,0),hroll:.05*wave(t,.21),
    cx:.005*wave(t,.71),cy:-.028-.009*wave(2*t,.42),cyaw:-.055*wave(t,.5),croll:.035*wave(t,.71),arch:.03,neck:.22}),
  t=>({hx:0,hy:-.026-.015*wave(t,.17)+.007*wave(t,.86),hyaw:.02*wave(t,0),hroll:0,
    cx:0,cy:-.034-.014*wave(t,.58)+.007*wave(t,.86),cyaw:0,croll:0,arch:.1+.3*wave(t,.92),neck:.34})
]
const PARTS=['hx','hy','hyaw','hroll','cx','cy','cyaw','croll','arch','neck']

// `model`: the scene of kitten.glb or a clone of it. `body`: the object that carries it over the ground.
export function catGait(model,body){
  const get=name=>model.getObjectByName(name)
  if(!get('pelvis')||!get('toes_hL'))return null
  model.updateWorldMatrix(true,true)
  const home=model.matrixWorld.clone().invert(),size=new Vector3(),M=new Matrix4()
  // Where a bone is when the kitten stands.
  const bones=[]
  function bone(name,parent){
    const node=get(name),b={node,parent,at:new Vector3(),turn:new Quaternion(),rest:node.position.clone(),
      now:new Vector3(),q:new Quaternion(),saved:new Quaternion(),stood:new Vector3(),place:new Vector3(),set:new Quaternion()}
    M.multiplyMatrices(home,node.matrixWorld).decompose(b.at,b.turn,size)
    if(parent)b.from=b.at.clone().sub(parent.at)
    bones.push(b)
    return b
  }
  const pelvis=bone('pelvis'),spine1=bone('spine01',pelvis),spine2=bone('spine02',spine1),chest=bone('chest',spine2)
  const neck1=bone('neck01',chest),neck2=bone('neck02',neck1),head=bone('head',neck2)
  const tail=[];for(let i=1;i<=8;i++)tail.push(bone('tail0'+i,tail.at(-1)??pelvis))
  const scale=size.x,rig=new Matrix4().multiplyMatrices(home,pelvis.node.parent.matrixWorld),rigBack=rig.clone().invert()
  const rigTurn=new Quaternion();rig.decompose(new Vector3(),rigTurn,new Vector3());rigTurn.invert()
  const legs=LEGS.map(({hind,side,name})=>{
    const s=side>0?'L':'R',blade=hind?null:bone('scapula'+s,chest)
    const upper=bone((hind?'thigh':'upperarm')+s,blade??pelvis),lower=bone((hind?'shin':'forearm')+s,upper)
    const foot=bone((hind?'foot':'hand')+s,lower),toes=bone((hind?'toes_h':'toes_f')+s,foot)
    const a=upper.at,m=lower.at,k=foot.at,line=k.clone().sub(a).normalize(),knee=m.clone().sub(a)
    return {hind,side,name,blade,upper,lower,foot,toes,
      long:a.distanceTo(m),short:m.distanceTo(k),
      // From hip to heel, to which side the knee or the elbow points, and the plane of the leg.
      line,pole:knee.clone().addScaledVector(line,-knee.dot(line)).normalize(),flat:new Vector3().crossVectors(line,knee).normalize(),
      stand:toes.at.clone(),walk:new Vector3(0,toes.at.y,hind?-.222:.2),
      // On the ground or in the air, how far through the swing, and where: all in the world.
      down:true,s:0,spot:new Vector3(),from:new Vector3(),turn:0,turnFrom:0,lands:0,p:0,ball:new Vector3(),real:new Vector3(),miss:0,strides:0}
  })
  const at=new Vector3(),last=new Vector3(),speed=new Vector3(),V=new Vector3(),W=new Vector3(),K=new Vector3(),D=new Vector3(),N=new Vector3(),P=new Vector3()
  const Q=new Quaternion(),R=new Quaternion(),B1=new Matrix4(),B2=new Matrix4(),HOLD=new Quaternion()
  const weights=[1,0,0],climbs=[0,0],board=[0,0],sum={}
  let clock=0,gait=WALK,moving=false,stir=0,weight=0,yaw=0,lastYaw=0,spin=0,fresh=true,applied=false,pace=0,lean=0,hips=0,shoulders=0,slope=0

  const toWorld=(p,angle,out)=>{const s=Math.sin(angle),c=Math.cos(angle);return out.set(p.x*c+p.z*s,p.y,p.z*c-p.x*s)}
  function plant(leg,p=leg.stand){
    toWorld(p,yaw,leg.spot).add(at)
    leg.turn=yaw;leg.down=true;leg.s=0;leg.miss=0
  }

  // `floor(x,z,y)`: the height of the ground there, or null. `rise`: how many seconds the steps take to come over the clip.
  function step(dt,{grounded=true,floor=null,rise=.06}={}){
    if(!(dt>0))return
    at.copy(body.position);yaw=body.rotation.y
    if(fresh||at.distanceTo(last)>Math.max(.6,16*dt)){
      fresh=false;last.copy(at);lastYaw=yaw;speed.set(0,0,0);spin=0;moving=false;stir=0;lean=0;hips=shoulders=at.y;climbs.fill(0)
      for(const leg of legs)plant(leg)
    }
    const soft=1-Math.exp(-dt/.05)
    V.copy(at).sub(last).divideScalar(dt);V.y=0
    speed.lerp(V,soft)
    spin+=(Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw))/dt-spin)*soft
    last.copy(at);lastYaw=yaw
    pace=speed.length()
    if(!grounded){
      // In the air another clip moves the legs. They go there from where they are, and where they come down, they stand.
      weight=Math.max(0,weight-dt/.08);moving=false;hips=shoulders=at.y;climbs.fill(0)
      for(const leg of legs)if(weight>0){toWorld(leg.ball,yaw,leg.spot).add(at);leg.turn=yaw;leg.miss=0}else plant(leg)
      return
    }
    const was=moving
    moving=pace>(moving?.1:.16)
    if(moving&&!was){
      // The left hind paw and the right fore paw go first.
      gait=gaitAt(pace);clock=.6
      legs.forEach((leg,i)=>{leg.lands=LANDS[gait][i];weights[i%3]=0});weights[gait]=1
    }
    if(moving)gait=gaitAt(pace,gait)
    const near=1-Math.exp(-dt/.11)
    for(let i=0;i<3;i++)weights[i]+=((i===gait?1:0)-weights[i])*near
    let under=0,duty=0
    for(let i=0;i<3;i++)if(weights[i]>.001){const o=stepOf(i,pace);under+=weights[i]*o.under;duty+=weights[i]*o.duty}
    const rate=moving?pace*duty/under:0
    clock=fract(clock+dt*rate)
    stir+=((moving?1:0)-stir)*(1-Math.exp(-dt/(moving?.09:.13)))
    level(dt,floor)
    // Uphill the paws come down farther ahead, or the legs would be too short behind.
    const shift=clamp(.17*slope/(1+slope*slope),-.09,.09)
    let busy=0,worst=null
    legs.forEach((leg,i)=>{
      // A new gait: the leg comes in a little sooner or later until it fits, never backwards.
      const off=fract(LANDS[gait][i]-leg.lands+.5)-.5,pull=clamp(off,-dt*rate*.45,dt*rate*.8)
      leg.lands=fract(leg.lands+pull);leg.p=fract(clock-leg.lands)
      if(!leg.down)busy++
    })
    legs.forEach((leg,i)=>{
      const p=leg.p,left=(1-p)/Math.max(rate,.01),kind=leg.hind?0:1
      leg.walk.x=leg.side*(weights[0]*TRACK[0][kind]+weights[1]*TRACK[1][kind]+weights[2]*TRACK[2][kind])
      if(leg.down){
        toWorld(K.copy(moving?leg.walk:leg.stand).setZ((moving?leg.walk:leg.stand).z+shift),yaw,W).add(at)
        const dx=leg.spot.x-W.x,dz=leg.spot.z-W.z
        if(moving){
          // Its time has come, or the body has left it too far behind, or the leg does not reach it any more.
          const behind=-(dx*speed.x+dz*speed.z)/pace,beside=Math.abs(dx*speed.z-dz*speed.x)/pace
          if(p>=duty||behind>under*.55||beside>.12||leg.miss>.012){
            if(p<duty)leg.lands=fract(clock-duty)
            lift(leg)
          }
        }else{
          // Standing still again: one paw after the other to its place.
          const far=Math.hypot(dx,dz)
          if(far>.03&&(!worst||far>worst.far))worst={far,leg}
        }
      }
      if(!leg.down){
        // It is due when its place in the stride comes round. A paw that is still in the air for another reason takes its time.
        const share=!moving?dt/.17:p>=duty?dt*rate/Math.max(1-p+dt*rate,1e-4)*(1-leg.s):leg.s>.6?1:dt/.12
        leg.s=Math.min(1,leg.s+share)
        // It comes down as far before the middle as it will be behind it when it leaves the ground.
        const rest=moving&&p>=duty?left:.17*(1-leg.s),half=moving?duty/Math.max(rate,.01)/2:0
        const turn=yaw+clamp(spin*(rest+half),-.6,.6)
        toWorld(K.copy(moving?leg.walk:leg.stand).setZ((moving?leg.walk:leg.stand).z+shift),turn,W).add(at).addScaledVector(speed,rest+half)
        W.y=ground(floor,W.x,W.z)+leg.toes.at.y
        const e=leg.s*leg.s*(3-2*leg.s),high=(weights[0]*LIFT[0][kind]+weights[1]*LIFT[1][kind]+weights[2]*LIFT[2][kind])*(moving?1:.6)
        leg.spot.lerpVectors(leg.from,W,e)
        // Up a stair it rises before it goes ahead, down a stair it goes ahead before it sinks.
        const rise=W.y-leg.from.y,u=clamp(rise>0?leg.s*1.8:leg.s*1.8-.8,0,1)
        leg.spot.y=leg.from.y+rise*u*u*(3-2*u)
        leg.spot.y+=high*hill(leg.s,.42)
        if(Math.abs(rise)>.02){
          // Over the edge of the stair, as far as a leg folds.
          leg.spot.y=Math.max(leg.spot.y,ground(floor,leg.spot.x,leg.spot.z)+leg.toes.at.y)
          leg.spot.y=Math.min(leg.spot.y,(leg.hind?hips:shoulders)+leg.upper.at.y-.18)
        }
        const out=.022*hill(leg.s,.5)*leg.side
        leg.spot.x+=out*Math.cos(yaw);leg.spot.z-=out*Math.sin(yaw)
        leg.turn=leg.turnFrom+Math.atan2(Math.sin(turn-leg.turnFrom),Math.cos(turn-leg.turnFrom))*e
        if(leg.s>=1){leg.down=true;leg.s=0;leg.spot.copy(W);leg.strides++}
      }
    })
    if(!moving&&worst&&busy<1)lift(worst.leg)
    const ease=1-Math.exp(-dt*14)
    // It leans into a bend.
    lean+=(clamp(-spin*.035,-.16,.16)*Math.min(1,pace/2)-lean)*ease
    // Paws are where the clip has them once the kitten stands: then the clip may have the bones back.
    const settled=!moving&&stir<.02&&!worst&&legs.every(leg=>leg.down)
    weight=clamp(weight+(settled?-dt/.25:dt/rise),0,1)
  }
  function lift(leg){leg.down=false;leg.s=0;leg.from.copy(leg.miss>.003?leg.real:leg.spot);leg.turnFrom=leg.turn}
  // Hips and shoulders follow the ground as if a soft board lay on it, 90 cm long: a stair lifts the body in one jerk, not them.
  function level(dt,floor){
    let sum=0,tilt=0
    if(floor){
      const s=Math.sin(yaw),c=Math.cos(yaw)
      for(let i=-4;i<=4;i++){const h=(ground(floor,at.x+s*i*.11,at.z+c*i*.11)-at.y)*SOFT[Math.abs(i)];sum+=h;tilt+=i*.11*h}
    }
    slope=tilt/.1972
    board[0]=at.y+sum/5-.222*slope;board[1]=at.y+sum/5+.2*slope
    // A follower that does not lag behind on a steady climb.
    const w=Math.min(13,.7/dt)
    let off=board[0]-hips;climbs[0]+=off*w*w*dt;hips+=(climbs[0]+off*2*w)*dt
    off=board[1]-shoulders;climbs[1]+=off*w*w*dt;shoulders+=(climbs[1]+off*2*w)*dt
  }
  const ground=(floor,x,z)=>{
    const f=floor?.(x,z,at.y+.62)
    return f===null||f===undefined||Math.abs(f-at.y)>.6?at.y:f
  }

  // One bone, turned by `r` from the way it stands. The place follows from the bone it hangs on.
  function pose(b,r,shift=null){
    b.q.copy(r)
    if(b.parent){
      b.now.copy(b.from).applyQuaternion(b.parent.q).add(b.parent.now)
      if(shift)b.now.add(shift)
    }
    b.set.copy(b.parent?Q.copy(b.parent.q).multiply(b.parent.turn).invert():rigTurn).multiply(R.copy(r).multiply(b.turn))
    b.place.copy(b.rest)
    if(!b.parent)b.place.copy(b.now).applyMatrix4(rigBack)
    else if(shift)b.place.add(V.copy(shift).applyQuaternion(Q.copy(b.parent.q).multiply(b.parent.turn).invert()).divideScalar(scale))
  }
  const turned=(pitch,yaw=0,roll=0,out=new Quaternion())=>out.setFromAxisAngle(Y,yaw).multiply(HOLD.setFromAxisAngle(X,pitch)).multiply(HOLD.setFromAxisAngle(Z,roll))
  const basis=(m,along,flat)=>m.makeBasis(along,flat,P.crossVectors(along,flat))
  const A=new Quaternion(),C=new Quaternion(),E=new Quaternion(),F=new Quaternion(),U=new Quaternion()

  function trunk(){
    for(const k of PARTS)sum[k]=0
    for(let i=0;i<3;i++)if(weights[i]>.001){const o=TRUNK[i](clock);for(const k of PARTS)sum[k]+=weights[i]*o[k]*stir}
    const run=weights[GALLOP]*stir,arch=sum.arch,back=clamp(hips-at.y,-.45,.45),front=clamp(shoulders-at.y,-.45,.45)
    // The back: hips under the body or behind it. The line from the hips to the shoulders carries both to where they belong.
    const tip=Math.asin(clamp((sum.hy+back-sum.cy-front-.041*arch)/.387,-.5,.5)),deep=-.05*Math.min(1,Math.abs(slope)*2)
    const side=(sum.cx-sum.hx-.065*sum.hyaw-.189*sum.cyaw)/.387
    turned(-arch*.85+tip,sum.hyaw+side,sum.hroll+lean,A)
    pelvis.now.copy(pelvis.at);pelvis.now.x+=sum.hx;pelvis.now.y+=sum.hy+back+deep;pelvis.now.z+=.03*(arch-.1*run)
    pose(pelvis,A)
    pose(spine1,turned(-arch*.45+tip,side,sum.hroll*.5+lean,E))
    pose(spine2,turned(arch*.25+tip,side,sum.croll*.5+lean,E))
    pose(chest,turned(arch*.6+tip,sum.cyaw+side,sum.croll+lean,C))
    const look=clamp(spin*.05,-.3,.3)
    // The shoulders sway from side to side, and the neck takes that out again.
    const calm=-.85*(chest.now.x+neck1.from.z*(sum.cyaw+side))*stir/.0164
    pose(neck1,turned(sum.neck,look*.4+calm*.07,lean*.5-calm*.107,E))
    pose(neck2,turned(sum.neck*.8,look*.7+calm*.07,lean*.3-calm*.107,E))
    // The head: level, whatever happens below. What the clip lets it do stays.
    HEAD.copy(neck2.turn).multiply(head.saved).multiply(R.copy(head.turn).invert())
    pose(head,turned(.05*stir+.03*run,look,0,F).multiply(HEAD))
    let before=pelvis
    tail.forEach((b,i)=>{
      // What the clip does with this bone, seen from the one it hangs on, then the sway and the way it streams out behind.
      U.copy(before.q).multiply(before.turn).multiply(b.saved).multiply(R.copy(b.turn).invert())
      const sway=stir*(.035+.01*i)*wave(clock,.62-.05*i)*(1-.6*run),back=run*(i<3?-.21:i<5?-.1:.08)+stir*(1-run)*(i<2?-.05:0)
      pose(b,turned(back+run*.05*wave(clock,.3+.04*i),0,sway,E).multiply(U));before=b
    })
  }
  const HEAD=new Quaternion()

  function limb(leg){
    // The paw in the frame of the body.
    V.copy(leg.spot).sub(at);toWorld(V,-yaw,leg.ball)
    const facing=clamp(Math.atan2(Math.sin(leg.turn-yaw),Math.cos(leg.turn-yaw)),-.7,.7)
    const from=leg.hind?pelvis:chest,mid=leg.hind?-.206:.2
    const reach=clamp((leg.ball.z-mid)/.2,-1.3,1.3),s=leg.down?0:leg.s
    let top=leg.upper
    if(leg.blade){
      // The shoulder blade swings with the paw and comes up over the back while the leg carries.
      const up=stir*(leg.down?.012*hill(clamp((1-reach)/2,0,1),.6)-.004:-.01+.004*s)-stir*.006*Math.max(0,reach)
      pose(leg.blade,turned(-.27*reach*stir,0,0,E).premultiply(from.q),W.set(0,up,0))
    }
    const hang=leg.blade??pelvis
    top.now.copy(top.from).applyQuaternion(hang.q).add(hang.now)
    // The heel comes up behind a paw that stays behind; in the swing the paw folds back.
    const roll=leg.hind?(reach<0?-reach*.68:-reach*.36):(reach<0?-reach*.75:-reach*.22)
    const fold=(leg.hind?.72:1.05)*hill(s,.4)*stir*(1-Math.min(.7,Math.abs(slope)*2)),toe=((leg.hind?.95:1.2)*hill(s,.36)-.26*hill(s,.86))*stir
    turned(roll*Math.max(stir,.001)+fold,facing,0,A)
    K.copy(leg.foot.at).sub(leg.toes.at).applyQuaternion(A).add(leg.ball)
    // Hip, knee, heel: two bones and the way the knee points.
    D.copy(K).sub(top.now)
    const want=D.length(),most=(leg.long+leg.short)*.996-GIVE
    // A leg that is nearly straight snaps with every millimetre. The last centimetre it gives in slowly.
    const far=want>most?most+GIVE*(1-Math.exp((most-want)/GIVE)):Math.max(want,Math.abs(leg.long-leg.short)+.012)
    leg.miss=Math.abs(want-far)
    D.divideScalar(want||1)
    // The knee goes along with the leg, also when a paw is nearly as high as the shoulder.
    N.copy(leg.pole).applyQuaternion(from.q).applyQuaternion(Q.setFromUnitVectors(P.copy(leg.line).applyQuaternion(from.q),D))
    const cos=clamp((leg.long**2+far**2-leg.short**2)/(2*leg.long*far),-1,1)
    // V: from the hip to the knee, W: from the knee to the heel.
    V.copy(D).multiplyScalar(leg.long*cos).addScaledVector(N,leg.long*Math.sqrt(1-cos*cos))
    W.copy(D).multiplyScalar(far).sub(V)
    N.crossVectors(D,V).normalize()
    turn2(leg.upper,leg.lower,V,leg.flat,N,E);pose(leg.upper,E)
    turn2(leg.lower,leg.foot,W,leg.flat,N,F);pose(leg.lower,F)
    pose(leg.foot,A)
    pose(leg.toes,turned(toe,facing,0,E))
    toWorld(leg.toes.now,yaw,leg.real).add(at)
    leg.bend=Math.acos(clamp((leg.long**2+leg.short**2-far**2)/(2*leg.long*leg.short),-1,1))
  }
  // The turn that takes a bone from the way it stands to a new direction, in a new plane of the leg.
  const S=new Vector3(),G=new Vector3()
  function turn2(b,next,to,flat,plane,out){
    basis(B1,S.copy(next.at).sub(b.at).normalize(),flat)
    basis(B2,G.copy(to).normalize(),plane)
    return out.setFromRotationMatrix(B2.multiply(B1.transpose()))
  }

  return {
    legs,step,
    get gait(){return gait},get clock(){return clock},get moving(){return moving},get weight(){return weight},get pace(){return pace},
    reset(){fresh=true;weight=0},
    // Before the clips move the bones: everything back to where they left it.
    restore(){
      if(!applied)return
      for(const b of bones){b.node.quaternion.copy(b.saved);b.node.position.copy(b.stood)}
      applied=false
    },
    // After them: the steps on top.
    apply(){
      if(weight<=0)return
      for(const b of bones){b.saved.copy(b.node.quaternion);b.stood.copy(b.node.position)}
      trunk()
      for(const leg of legs)limb(leg)
      const w=weight*weight*(3-2*weight)
      for(const b of bones){
        if(w>=1){b.node.quaternion.copy(b.set);b.node.position.copy(b.place)}
        else{b.node.quaternion.slerp(b.set,w);b.node.position.lerpVectors(b.stood,b.place,w)}
      }
      applied=true
    }
  }
}
