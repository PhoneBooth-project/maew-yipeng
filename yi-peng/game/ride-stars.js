// Three batches draw a ride: lamps and petals, their thread, and umbrellas.
import * as T from 'three'
const {min,max,hypot,sin,cos,PI,exp}=Math,clamp=(x,a,b)=>min(b,max(a,x))
const LOW=new T.Color(0x109e92),HIGH=new T.Color(0xce2c76),GOT=new T.Color(0xecb046)
const EMPTY=[]
const PALETTES=[[0xc9302c,0xf2b632,0xffe9c9,0xf6a21b],[0xe8862a,0xb8322a,0xfff0d2,0xc22f2a],[0xd94b83,0xf7d6df,0xfff4ee,0xf2b632],[0x2f8f86,0xf0cf7a,0xffe7ea,0xe46a8f],[0x6a4aa0,0xf0b9d4,0xfff1da,0xf2b632]]

function at(path,d){
  const s=path?.s??[],n=s.length;if(n<2)return null
  d=clamp(d,0,path.length??s.at(-1));let low=1,high=n-1
  while(low<high){const mid=(low+high)>>1;if(s[mid]<d)low=mid+1;else high=mid}
  const i=low
  const q=(d-s[i-1])/((s[i]-s[i-1])||1),dx=path.x[i]-path.x[i-1],dz=path.z[i]-path.z[i-1],far=hypot(dx,dz)||1
  return {x:path.x[i-1]+dx*q,z:path.z[i-1]+dz*q,y:(path.y?.[i-1]??0)+((path.y?.[i]??path.y?.[i-1]??0)-(path.y?.[i-1]??0))*q,hx:dx/far,hz:dz/far}
}

// Old rails still use these pure helpers; tune rails supply their laid notes.
export function starRows(path,{gap=28,start=16,limit=240}={}){
  const list=[]
  for(let base=start,row=0;base<(path.length??0)-7&&list.length<limit;base+=gap,row++)for(let j=0;j<3;j++){
    const high=row%3===2,side=row%3===0?-1:1,p=at(path,base+j*3.2);if(!p)continue
    const bow=high?(j===1?2.45:1.05):.12,off=high?(j-1)*1.45:side*(1.15+j*.58)
    list.push({id:list.length,d:base+j*3.2,s:base+j*3.2,x:p.x+p.hz*off,z:p.z-p.hx*off,y:p.y+1.05+bow,off,high:1.05+bow,phrase:row,collected:false})
  }return list
}
export function collectStars(stars,car,radius=1.12){const caught=[];for(const s of stars)if(!s.collected&&hypot(s.x-car.x,s.z-car.z)<radius&&Math.abs(s.y-(car.y+1.05))<1.35){s.collected=true;caught.push(s)}return caught}
export const starPitch=n=>420*2**(min(18,max(1,n))/24)

// Other vehicles retain their existing pickups and chime.
function legacyChime(audio,n){
  const context=audio?.context
  if(!context||!audio.started||!audio.enabled||context.state==='closed')return
  const now=context.currentTime,o=context.createOscillator(),g=context.createGain()
  o.type='sine';o.frequency.setValueAtTime(starPitch(n),now)
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.035,now+.018);g.gain.exponentialRampToValueAtTime(.0001,now+.24)
  o.connect(g).connect(context.destination);o.start(now);o.stop(now+.25)
}

// Roles: paper, band, flower, bamboo, leaf, timing ring. The palette is chosen
// per instance, preserving painted flowers while all five looks share geometry.
export function umbrellaGeometry(){
  const pos=[],role=[],part=[],colours=PALETTES.map(()=>[]),rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255].map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  const paint=(palette,r)=>rgb(r===5?0xe28a2c:r===4?0x2f6b3c:PALETTES[palette][min(3,r)])
  const tri=(a,b,c,r,p=0)=>{pos.push(...a,...b,...c);role.push(r,r,r);part.push(p,p,p);for(let k=0;k<5;k++){const q=paint(k,r);colours[k].push(...q,...q,...q)}}
  const quad=(a,b,c,d,r,p=0)=>{tri(a,b,c,r,p);tri(a,c,d,r,p)}
  const N=16,R=2.3,TOP=1.86,EDGE=1.36,high=r=>TOP-(TOP-EDGE)*(r/R)**1.35,pt=(a,r,y)=>[sin(a)*r,y,cos(a)*r],rings=[.08,.6,1.2,1.84,2.14,R]
  for(let i=0;i<N;i++){
    const a=i/N*2*PI,b=(i+1)/N*2*PI
    tri(pt(0,0,high(0)+.01),pt(a,rings[0],high(rings[0])),pt(b,rings[0],high(rings[0])),0)
    for(let j=1;j<rings.length;j++){const r=rings[j-1],s=rings[j];quad(pt(a,r,high(r)),pt(a,s,high(s)),pt(b,s,high(s)),pt(b,r,high(r)),j===4?1:0)}
    tri(pt(a,R,EDGE),pt((a+b)/2,R*1.015,EDGE-.25),pt(b,R,EDGE),1)
    const w=.025,p=(r,d,y)=>[sin(a)*r+cos(a)*d,y,cos(a)*r-sin(a)*d]
    quad(p(.12,-w,high(.12)-.08),p(R,w,EDGE-.05),p(R,-w,EDGE-.05),p(.12,w,high(.12)-.08),3)
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)/8*2*PI,r=1.52,surface=(x,z,raise=.025)=>[x,high(hypot(x,z))+raise,z],base=pt(a,r,0),c=surface(base[0],base[2])
    for(let k=0;k<6;k++){const q=a+k/6*2*PI,w=.22,l=.34,p=d=>surface(c[0]+sin(q+d[0])*d[1],c[2]+cos(q+d[0])*d[1]);tri(c,p([-.45,w]),p([0,l]),2);tri(c,p([0,l]),p([.45,w]),2)}
    const b=a+PI/8,leaf=(side,along)=>{const q=pt(b,r+along,0);q[0]+=cos(b)*side;q[2]-=sin(b)*side;return surface(q[0],q[2],.018)};quad(leaf(0,-.22),leaf(.13,0),leaf(0,.25),leaf(.025,0),4);quad(leaf(0,-.22),leaf(-.025,0),leaf(0,.25),leaf(-.13,0),4)
  }
  for(let i=0;i<8;i++){const a=i/8*2*PI,b=(i+1)/8*2*PI;quad(pt(a,.045,0),pt(b,.045,0),pt(b,.045,TOP),pt(a,.045,TOP),3)}
  for(let i=0;i<32;i++){const a=i/32*2*PI,b=(i+1)/32*2*PI,r=R*1.06,w=.035;quad(pt(a,r-w,EDGE),pt(a,r+w,EDGE),pt(b,r+w,EDGE),pt(b,r-w,EDGE),5,1)}
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('role',new T.Float32BufferAttribute(role,1));g.setAttribute('part',new T.Float32BufferAttribute(part,1));for(let k=0;k<5;k++)g.setAttribute(`color${k}`,new T.Float32BufferAttribute(colours[k],3));return g
}

function umbrellaMaterial(){const material=new T.ShaderMaterial({transparent:true,depthWrite:true,side:T.DoubleSide,vertexShader:`
attribute float part;attribute vec4 instanceState;attribute float instancePalette;attribute vec3 color0;attribute vec3 color1;attribute vec3 color2;attribute vec3 color3;attribute vec3 color4;varying vec3 vc;varying float va;
void main(){vec3 p=position;p.y*=instanceState.y;if(part>.5){p.xz*=instanceState.z;va=instanceState.w;}else{p.xz*=instanceState.x;va=1.;}if(instancePalette<.5)vc=color0;else if(instancePalette<1.5)vc=color1;else if(instancePalette<2.5)vc=color2;else if(instancePalette<3.5)vc=color3;else vc=color4;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
fragmentShader:`varying vec3 vc;varying float va;void main(){if(va<.01)discard;gl_FragColor=vec4(vc,va);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});material.forceSinglePass=true;return material}

function notePlace(rail,n){
  if(Number.isFinite(n.x)&&Number.isFinite(n.y)&&Number.isFinite(n.z))return {x:n.x,y:n.y,z:n.z}
  const p=at(rail.path,n.d??n.s??0);if(!p)return {x:0,y:-1000,z:0}
  const off=n.off??0,pose=rail.laid?.pose?.(n.d??n.s??0,-off),up=rail.high?.(n.d??n.s??0,5)??pose?.high??0,ground=pose?.ground??p.y
  // Tune off is left-negative; yaw zero looks south, so left is world +x.
  return {x:p.x-p.hz*off,z:p.z+p.hx*off,y:ground+(n.high??1)+up,up}
}
function padPlace(rail,p){
  if(Number.isFinite(p.x)&&Number.isFinite(p.z))return {x:p.x,y:p.y??0,z:p.z}
  const q=at(rail.path,p.d);if(!q)return {x:0,y:-1000,z:0};const off=p.off??0,pose=rail.laid?.pose?.(p.d,-off),ground=pose?.ground??q.y,up=p.top??rail.high?.(p.d,7)??0
  return {x:q.x-q.hz*off,z:q.z+q.hx*off,y:ground+(p.air?max(0,up-1.86):0)}
}

export function rideStars(scene,audio){
  const group=new T.Group(),lampG=new T.OctahedronGeometry(.24,1),lampM=new T.MeshBasicMaterial({toneMapped:false}),lamps=new T.InstancedMesh(lampG,lampM,64)
  lamps.instanceMatrix.setUsage(T.DynamicDrawUsage);lamps.frustumCulled=false;lamps.count=0
  const lineP=new Float32Array(96*2*3),lineG=new T.BufferGeometry(),lineM=new T.LineBasicMaterial({color:0x96d6cc,transparent:true,opacity:.58,toneMapped:false})
  lineG.setAttribute('position',new T.BufferAttribute(lineP,3).setUsage(T.DynamicDrawUsage));lineG.setDrawRange(0,0)
  const lines=new T.LineSegments(lineG,lineM);lines.frustumCulled=false
  const romG=umbrellaGeometry(),state=new T.InstancedBufferAttribute(new Float32Array(6*4),4),palette=new T.InstancedBufferAttribute(new Float32Array(6),1)
  romG.setAttribute('instanceState',state);romG.setAttribute('instancePalette',palette)
  const romM=umbrellaMaterial(),roms=new T.InstancedMesh(romG,romM,6);roms.instanceMatrix.setUsage(T.DynamicDrawUsage);roms.frustumCulled=false;roms.count=0
  group.add(lamps,lines,roms);group.visible=false;scene.add(group)
  const dummy=new T.Object3D(),colour=new T.Color(),noteState=new Map(),padState=new Map(),noteOf=new Map()
  let controller=null,notes=[],pads=[],score=0,petals=[],first=0,padFirst=0,lastClock=0,legacy=false
  function clear(){controller=null;notes=[];pads=[];petals=[];first=padFirst=0;lastClock=0;legacy=false;noteState.clear();padState.clear();noteOf.clear();lamps.count=roms.count=0;lineG.setDrawRange(0,0);group.visible=false}
  function start(next){
    controller=next
    const tune=next.tune;legacy=!tune
    notes=(tune?tune.notes??[]:next.stars?.length?next.stars:starRows(next.path)).map((source,id)=>({source,id,...source}))
    pads=(tune?.pads??next.pads??[]).map((source,id)=>({source,id,...source}))
    for(const n of notes){noteState.set(n.source,{caught:-1});noteOf.set(n.source,n)}
    for(const p of pads)padState.set(p.source,{open:0,hit:-1,gone:-1})
    group.visible=true
  }
  function burst(car,clock,count=18){for(let i=0;i<count&&petals.length<24;i++)petals.push({x:car.x,y:car.y+2,z:car.z,born:clock,seed:i*2.399+petals.length*.31})}
  return {
    get count(){return score},get drawCalls(){return 3},get buffers(){return {lamps:64,segments:96,umbrellas:6}},
    reset(){score=0;clear()},burst(car,count=18,clock=0){burst(car,clock,count)},
    update(next,car,clock=0){
      if(!next||!car){group.visible=false;lamps.count=roms.count=0;lineG.setDrawRange(0,0);return score}
      if(next!==controller){clear();start(next)}
      const dt=lastClock?clamp(clock-lastClock,0,.1):1/60;lastClock=clock
      score=next.tune?.score??score
      const queue=next.takeTuneCollected?.()??next.takeCollected?.()??(legacy?collectStars(notes,car):EMPTY)
      for(const source of queue){const n=noteOf.get(source)??notes[source.id];if(n){const r=noteState.get(n.source);if(r.caught<0){r.caught=clock;if(legacy){score++;legacyChime(audio,score)}}}}
      const bursts=next.tune?.bursts
      if(bursts?.length){for(const event of bursts)burst(car,clock,event.kind==='row'?24:18);bursts.length=0}
      const events=next.takeTuneEvents?.()??(next.said?[{said:next.said,touched:next.touched}]:EMPTY)
      for(const {said,touched} of events){const pad=pads[touched];if(pad){const r=padState.get(pad.source);if(said==='bounce'||said==='leap'){if(r.hit<0)r.hit=clock}else if(r.gone<0)r.gone=clock}}
      let li=0,lineI=0,last=false,lastX=0,lastY=0,lastZ=0,lastPhrase,romI=0;const d=next.d??0
      while(first<notes.length&&(notes[first].d??notes[first].s??0)<d-7){const caught=noteState.get(notes[first].source).caught;if(caught>=0&&clock-caught<.26)break;first++}
      for(let ni=max(0,first-8);ni<notes.length;ni++){const n=notes[ni]
        if(n.source.collected&&noteState.get(n.source).caught<0)noteState.get(n.source).caught=clock
        const r=noteState.get(n.source),behind=(n.d??n.s??0)<d-7,t=r.caught>=0?(clock-r.caught)/.26:-1
        if((behind&&r.caught<0)||t>=1)continue
        if(r.caught<0&&(n.d??n.s??0)>d+240)break
        // The laid bed is fixed; only live coordinates and catch flight move.
        const source=n.source,place=n.place??=notePlace(next,source),off=source.off??n.off??0,high=source.high??n.high??1,phrase=source.phrase??n.phrase
        let x=source.x??place.x,y=(source.y??place.y)+(place.up===0?next.tune?.lift??0:0)+.08*sin(clock*2.6+n.id*.8),z=source.z??place.z,scale=high>2?.32:.25
        if(r.caught>=0){const u=clamp(t,0,1),e=u*u;x+=(car.x-x)*e;y+=(car.y+2.1-y)*e;z+=(car.z-z)*e;scale*=1+sin(u*PI)-.6*u}
        dummy.position.set(x,y,z);dummy.scale.setScalar(scale/.25);dummy.rotation.set(clock*.7+n.id,n.id*.6,0);dummy.updateMatrix();lamps.setMatrixAt(li,dummy.matrix)
        colour.copy(r.caught>=0?GOT:off<0?LOW:HIGH);lamps.setColorAt(li,colour);li++
        if(r.caught<0&&last&&lastPhrase===phrase&&lineI<96){const j=lineI++*6;lineP[j]=lastX;lineP[j+1]=lastY;lineP[j+2]=lastZ;lineP[j+3]=x;lineP[j+4]=y;lineP[j+5]=z}
        last=r.caught<0;lastX=x;lastY=y;lastZ=z;lastPhrase=phrase
        if(li>=40)break
      }
      for(const p of petals){const t=clock-p.born;if(t<0||t>1.2||li>=64)continue;dummy.position.set(p.x+sin(p.seed)*t*3,p.y+2.5*t-3.8*t*t,p.z+cos(p.seed)*t*3);dummy.scale.setScalar(.7*(1-t/1.2));dummy.rotation.set(t*8,p.seed,t*5);dummy.updateMatrix();lamps.setMatrixAt(li,dummy.matrix);lamps.setColorAt(li,colour.setHex(p.seed%2<1?0xffd68c:0xf0788c));li++}
      let kept=0;for(const p of petals)if(clock-p.born<=1.2)petals[kept++]=p;petals.length=kept
      lamps.count=li;lamps.instanceMatrix.needsUpdate=true;if(lamps.instanceColor)lamps.instanceColor.needsUpdate=true
      lineG.setDrawRange(0,lineI*2);lineG.attributes.position.needsUpdate=true
      while(padFirst<pads.length&&(pads[padFirst].source.d??pads[padFirst].d)<d-12)padFirst++
      for(let pi=padFirst;pi<pads.length;pi++){const p=pads[pi],source=p.source
        if(romI>=6)break;const far=(source.d??p.d??0)-d,r=padState.get(source);if(far>85)break;if(far< -12)continue
        r.open=min(1,r.open+dt*3.2);const open=1-(1-r.open)**3,left=far/max(next.speed??next.v??6,6),air=Boolean(source.air),floating=air?.2*sin(clock*1.7+p.id):0,place=padPlace(next,source)
        let wide=.12+.88*open,tall=(1.25-.25*open)*(air?1:(source.top??1.86)/1.86)
        if(r.hit>=0){const t=clock-r.hit,e=exp(-t*5.5);tall*=1-.42*e*cos(t*19);wide*=1+.12*e*cos(t*19)}
        if(r.gone>=0){const t=clamp((clock-r.gone)/.4,0,1);wide*=1-.86*t;tall*=1-.3*t}
        dummy.position.set(place.x,place.y+floating,place.z);dummy.rotation.set(0,p.id*.9,0);dummy.scale.setScalar(1);dummy.updateMatrix();roms.setMatrixAt(romI,dummy.matrix)
        const show=(source.state??0)===0&&left<=1.1,ring=show?1.08+1.5*max(0,left):1.08
        state.setXYZW(romI,wide,tall,ring,show?clamp((1.1-left)/.35,0,1):0);palette.setX(romI,((source.row??p.row)*2+p.id)%5);romI++
      }
      roms.count=romI;roms.instanceMatrix.needsUpdate=true;state.needsUpdate=palette.needsUpdate=true;group.visible=true
      return score
    },clear,dispose(){clear();scene.remove(group);lampG.dispose();lampM.dispose();lineG.dispose();lineM.dispose();romG.dispose();romM.dispose()}
  }
}
