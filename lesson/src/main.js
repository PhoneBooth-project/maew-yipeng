// The table the kitten is made on: lumps of clay, a kitten of glass that shows where they belong, and granny who looks on.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {furCoat} from './fur.js'
import {AXES,begin,press,result,words} from './ops.js'
import {EAR,GOAL,STEPS,fit,good,slip,tailAt} from './steps.js'
import {drop,lift,meow,no,wake,well} from './sound.js'

// Who asked for less motion gets still views and no turning table; the hands and the ring of light are the lesson itself and stay.
const $=id=>document.getElementById(id),calm=matchMedia('(prefers-reduced-motion: reduce)').matches
const fingers=matchMedia('(pointer: coarse)').matches,V=(x,y,z)=>new T.Vector3(x,y,z),wait=ms=>new Promise(r=>setTimeout(r,ms))
// Without 3D the module stops at the next line: say so on the button instead of waiting for ever.
addEventListener('error',()=>{const b=$('go');if(b.disabled)b.textContent='เครื่องนี้เปิดภาพสามมิติไม่ได้'})
const canvas=$('stage'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,stencil:true})
renderer.toneMapping=T.NeutralToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.VSMShadowMap;renderer.localClippingEnabled=true
const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,.05,40),controls=new OrbitControls(camera,canvas)
controls.enableDamping=true;controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.ROTATE,RIGHT:null};controls.minDistance=1.2;controls.maxDistance=7;controls.maxPolarAngle=1.62

const sky=new T.HemisphereLight(0xfffaf6,0xdcb4a8,1.6),key=new T.DirectionalLight(0xfff1df,2.75),rim=new T.DirectionalLight(0xcfe0ff,1.2)
key.position.set(1.3,2.4,1.9);key.castShadow=true;key.shadow.mapSize.setScalar(fingers?512:1024);key.shadow.radius=fingers?5:9;key.shadow.blurSamples=fingers?10:20;key.shadow.bias=-.0006;key.shadow.normalBias=.012
Object.assign(key.shadow.camera,{left:-1.2,right:1.2,top:1.3,bottom:-1.1,near:.4,far:7});rim.position.set(-1.6,1.6,-2)
const floor=new T.Mesh(new T.CircleGeometry(6,48).rotateX(-Math.PI/2),new T.ShadowMaterial({color:0x5a2f2a,opacity:.3}));floor.receiveShadow=true
scene.add(sky,key,rim,floor)

// Clay takes the marks of fingers: shallow dents, and here and there the print of a thumb. Heights in metres on a tile of 31 cm.
const TILE=.31,marks=(()=>{
  const n=256,dot=TILE/n,h=new Float32Array(n*n);let s=7;const r=()=>(s=s*16807%2147483647)/2147483647
  const press=(w,depth)=>{const x=r()*n|0,y=r()*n|0,R=Math.ceil(w);for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const d=Math.hypot(i,j)/w;if(d<1)h[(y+j+n)%n*n+(x+i+n)%n]+=depth(d,i,j)*dot}}
  for(let k=0;k<150;k++){const w=14+r()*34,a=(r()>.4?-1:1)*(.03+.05*r())*w;press(w,d=>a*(1-d*d)**2)}
  for(let k=0;k<7;k++){const w=17+r()*5,t=r()*6.3,c=Math.cos(t),q=Math.sin(t);press(w,(d,i,j)=>(1-d*d)*(-1.1+.17*Math.sin(1.35*Math.hypot(i*c+j*q,(j*c-i*q)*.75-w*.35))))}
  const t=new T.DataTexture(Uint16Array.from(h,T.DataUtils.toHalfFloat),n,n,T.RedFormat,T.HalfFloatType);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t
})()
// The marks are laid on from three sides, so there is no seam and no pole, and they are as deep on every screen. `rest` is the lump as it was rolled.
const LAID=`varying vec3 vRest,vRestUp;
float mark(vec3 p){vec3 w=vRestUp*vRestUp;w*=w;w/=w.x+w.y+w.z;p/=${TILE};return texture2D(bumpMap,p.zy).x*w.x+texture2D(bumpMap,p.xz+.37).x*w.y+texture2D(bumpMap,p.xy+.71).x*w.z;}
vec2 dHdxy_fwd(){float h=mark(vRest);return bumpScale*vec2((mark(vRest+dFdx(vRest))-h)/max(1e-6,length(dFdx(vViewPosition))),(mark(vRest+dFdy(vRest))-h)/max(1e-6,length(dFdy(vViewPosition))));}`
const clay=(color,warm)=>{
  const m=new T.MeshPhysicalMaterial({color,roughness:.82,bumpMap:marks,bumpScale:1,sheen:.35,sheenRoughness:.55,sheenColor:warm})
  m.onBeforeCompile=s=>{
    s.vertexShader='attribute vec3 rest,restUp;varying vec3 vRest,vRestUp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=rest;vRestUp=restUp;')
    s.fragmentShader=s.fragmentShader.replace('#include <bumpmap_pars_fragment>',T.ShaderChunk.bumpmap_pars_fragment.replace(/vec2 dHdxy_fwd\(\)\s*\{[\s\S]*?\n\s*\}/,LAID))
  }
  return m
}
const cream=clay(0xfff0e0,0xffeadb),brown=clay(0x7a4c39,0xd59a78),apricot=clay(0xf6a05c,0xffd9b0)
// Where clay stands no glass is drawn over it.
for(const m of [cream,brown,apricot])Object.assign(m,{stencilWrite:true,stencilRef:1,stencilZPass:T.ReplaceStencilOp})
// Rolled by hand: no lump is a perfect ball. The surface moves with a slow wave, its normals are worked out from the same wave.
function byHand(shape,seed,much=.0042){
  const p=shape.attributes.position,q=shape.attributes.normal,at=V(0,0,0),up=V(0,0,0),g=V(0,0,0)
  const h=(x,y,z)=>much*(Math.sin(13*x+seed)*Math.cos(11*y-seed)+.6*Math.sin(19*z+2.1*seed+7*x)+.35*Math.sin(31*y+3*seed)*Math.cos(27*x+z*9)),e=.002
  for(let i=0;i<p.count;i++){
    at.fromBufferAttribute(p,i);up.fromBufferAttribute(q,i);const v=h(at.x,at.y,at.z);g.set((h(at.x+e,at.y,at.z)-v)/e,(h(at.x,at.y+e,at.z)-v)/e,(h(at.x,at.y,at.z+e)-v)/e)
    g.addScaledVector(up,-g.dot(up));at.addScaledVector(up,v);up.sub(g).normalize();p.setXYZ(i,at.x,at.y,at.z);q.setXYZ(i,up.x,up.y,up.z)
  }
  shape.setAttribute('rest',p.clone());shape.setAttribute('restUp',q.clone());return shape
}
// Glass: only its edge is seen. `beat` lets the place that waits for a lump breathe.
const glass=(edge,core,strength)=>{
  const m=new T.MeshLambertMaterial({color:edge,transparent:true,depthWrite:false}),u={beat:{value:1},core:{value:core},strength:{value:strength}}
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.fragmentShader='uniform float beat,core,strength;\n'+s.fragmentShader.replace('#include <opaque_fragment>','{float f=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),1.9);outgoingLight=diffuseColor.rgb;diffuseColor.a=(core+strength*f)*beat;}\n#include <opaque_fragment>')}
  m.userData=u;return m
}
const ghostly=Object.assign(glass(0x6f86c9,.05,.62),{stencilWrite:true,stencilRef:1,stencilFunc:T.NotEqualStencilFunc}),waiting=glass(0xff6a14,.3,.95)
// Drawn unseen before the glass, so that only its front is left: without it the tail stands in the head like a rod.
const unseen=new T.MeshBasicMaterial({colorWrite:false,transparent:true})

const ear=new T.LatheGeometry(new T.SplineCurve([[0,-.095],[.045,-.0945],[.074,-.086],[.083,-.064],[.07,-.008],[.046,.056],[.024,.097],[.009,.1115],[0,.113]].map(p=>new T.Vector2(...p))).getPoints(56).map(p=>p.set(Math.max(0,p.x),p.y)),48).scale(1,1,.5)
const ball=(r,seed,much)=>byHand(new T.SphereGeometry(r,72,48).rotateZ(Math.PI/2),seed,much),leg=()=>byHand(mergeGeometries([new T.CapsuleGeometry(.053,.18,14,32).translate(0,.008,0),new T.SphereGeometry(.064,36,24).scale(1,.66,1.24).translate(0,-.107,.016)]),3,.0022)
const SHAPES={head:[ball(.2,1),cream],body:[ball(.146,2,.0034),cream],ear:[byHand(ear,4,.0016),brown],front:[leg(),brown],hind:[leg(),brown],tail:[ball(.052,5,.0018),brown]}
const START={head:[.48,.2,.215],body:GOAL.body.position.toArray(),ear:GOAL.ear.position.toArray(),front:GOAL.front.position.toArray(),hind:GOAL.front.position.toArray(),tail:[0,.24,-.62]}
const clayGroup=new T.Group(),things={},twins=[];scene.add(clayGroup)
for(const [name,[shape,skin]] of Object.entries(SHAPES)){
  const m=things[name]=new T.Mesh(shape,skin);m.name=name;m.castShadow=m.receiveShadow=true;m.visible=false;clayGroup.add(m)
  if(['ear','front','hind'].includes(name)){const t=new T.Mesh(shape,skin);t.castShadow=t.receiveShadow=true;clayGroup.add(t);twins.push([m,t])}
}
// The tail is one roll of clay from the back to the lump at its tip, made anew when the tip moves.
const RINGS=72,ROUND=24,roll=new T.Mesh(new T.BufferGeometry(),brown);{
  const index=[],rest=[],up=[];for(let i=0;i<=RINGS;i++)for(let j=0;j<=ROUND;j++){const w=j/ROUND*2*Math.PI;rest.push(.06*Math.cos(w),i/RINGS*.62,.06*Math.sin(w));up.push(Math.cos(w),0,Math.sin(w));if(i<RINGS&&j<ROUND){const a=i*(ROUND+1)+j,b=a+ROUND+1;index.push(a,a+1,b,b,a+1,b+1)}}
  const n=(RINGS+1)*(ROUND+1)*3;roll.geometry.setIndex(index);roll.geometry.setAttribute('rest',new T.Float32BufferAttribute(rest,3));roll.geometry.setAttribute('restUp',new T.Float32BufferAttribute(up,3));roll.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(n),3));roll.geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(n),3));roll.castShadow=roll.receiveShadow=true;roll.frustumCulled=false;clayGroup.add(roll)
}
const rolled=V(9,9,9)
function bend(){
  const tip=things.tail.position;roll.visible=things.tail.visible;if(!roll.visible||rolled.distanceTo(tip)<1e-5)return
  rolled.copy(tip);const p=roll.geometry.attributes.position,q=roll.geometry.attributes.normal,m=V(0,0,0),a=V(0,0,0),b=V(0,0,0),up=V(0,0,0),side=V(1,0,0),o=V(0,0,0)
  for(let i=0,k=0;i<=RINGS;i++){
    const t=i/RINGS;tailAt(t,tip,m);tailAt(Math.min(1,t+.01),tip,a);tailAt(Math.max(0,t-.01),tip,b);a.sub(b).normalize();up.crossVectors(a,side).normalize();const r=(.062-.012*t)*(1+.028*Math.sin(t*19)+.014*Math.sin(t*43+1))
    for(let j=0;j<=ROUND;j++,k++){const w=j/ROUND*2*Math.PI;o.set(0,0,0).addScaledVector(side,Math.cos(w)).addScaledVector(up,Math.sin(w));q.setXYZ(k,o.x,o.y,o.z);p.setXYZ(k,m.x+o.x*r,m.y+o.y*r,m.z+o.z*r)}
  }
  p.needsUpdate=q.needsUpdate=true
}
// Eyes, nose and muzzle come with the head once it sits: a face is what makes a lump somebody.
const face=new T.Group();{
  const dark=new T.MeshPhysicalMaterial({color:0x1b3f8f,roughness:.12,clearcoat:1,clearcoatRoughness:.08}),nose=new T.MeshPhysicalMaterial({color:0x2c1712,roughness:.3,clearcoat:.7}),shine=new T.MeshBasicMaterial({color:0xffffff}),line=new T.MeshStandardMaterial({color:0x2c1712,roughness:.7})
  const add=(shape,skin,x,y,z,sx=1,sy=1,sz=1)=>{const m=new T.Mesh(shape,skin);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=false;m.receiveShadow=skin===brown;face.add(m);return m}
  add(ball(.118,6,.002),brown,0,-.034,.102,1.06,.9,.92)
  // The place on the muzzle in front of x, y: whatever is drawn there follows its curve.
  const on=(x,y)=>V(x,y,.1025+.1086*Math.sqrt(1-(x/.125)**2-((y+.034)/.106)**2)),out=V(0,0,1)
  for(const s of [-1,1]){
    const way=V(.41*s,.05,.91).normalize(),eye=add(new T.SphereGeometry(.037,40,28),dark,0,0,0,1,1.1,.5);eye.position.copy(way).multiplyScalar(.197);eye.quaternion.setFromUnitVectors(out,way)
    const gleam=add(new T.SphereGeometry(.0088,14,12),shine,0,0,0,1,1,.5);gleam.position.set(.011,.016,.0158).applyQuaternion(eye.quaternion).add(eye.position);gleam.quaternion.copy(eye.quaternion)
    add(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>{const a=i/8*Math.PI;return on(s*.0165*(1-Math.cos(a)),-.07-.0165*Math.sin(a))})),24,.0031,8),line,0,0,0)
  }
  add(new T.SphereGeometry(.0185,28,20),nose,0,-.048,.21,1.3,.82,.7);things.head.add(face);face.visible=false
}
const place=new T.Mesh(SHAPES.head[0],waiting),placeTwin=new T.Mesh(SHAPES.head[0],waiting);place.visible=placeTwin.visible=false;for(const p of [place,placeTwin]){const b=new T.Mesh(p.geometry,unseen);b.renderOrder=.5;p.renderOrder=1;p.add(b)}scene.add(place,placeTwin)
const wear=(t,s)=>{t.position.copy(s.position);t.quaternion.copy(s.quaternion);t.scale.copy(s.scale)}
const reset=name=>{const t=things[name];t.position.fromArray(START[name]);t.quaternion.identity();t.scale.set(1,name==='body'?.95:1,1)}
Object.keys(things).forEach(reset)
const mirror=(from,to)=>{to.visible=from.visible;to.position.set(-from.position.x,from.position.y,from.position.z);to.quaternion.set(from.quaternion.x,-from.quaternion.y,-from.quaternion.z,from.quaternion.w);to.scale.copy(from.scale)}
function assemble(){for(const [n,t] of Object.entries(things)){wear(t,GOAL[n]);t.visible=true}face.visible=true}
function follow(){
  for(const [a,b] of twins)mirror(a,b)
  bend()
}

// Which way one looks, from how far at least, and how much must fit in to the left and right of the middle.
const VIEWS={front:[V(0,.12,1),3.45,.71],side:[V(1,.1,0),3.85,.62],top:[V(0,1,.002),4,.6],home:[V(.62,.34,.8),3.7,.56],start:[V(.62,.28,.8),3.05,.55],end:[V(.42,.1,.9),3.05,.42]},MID=V(0,.42,-.03)
let step=-1,op=null,dragged=false,busy=true,past=[],glide=null,locked=false,done=false,axisWish=null,tool='G',pointer={x:0,y:0},kitten=null,coat=null,mixer=null,clips={},lanterns=null
const task=()=>STEPS[step],active=()=>things[task()?.copy&&!things.hind.visible?task().copy:task()?.thing]

let room=0      // dots between the middle of the kitten and whatever stands in its way
function size(){
  const w=innerWidth,h=innerHeight,low=h<=560,wide=w>820||low,first=step<0&&!done
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h,false);camera.aspect=w/h
  // The card stands on the left, or below on an upright phone: the table moves to the middle of what is left.
  const card=low?320:386,aside=first?w*.2:card/2
  room=wide?w/2-aside-16:w/2-8
  if(wide)camera.setViewOffset(w,h,-aside,first||low?0:h*.025,w,h);else camera.setViewOffset(w,h,done?-w*.06:0,h*(first?.19:done?.15:.17),w,h)
  camera.updateProjectionMatrix()
}
let now='start'
addEventListener('resize',()=>{size();look(now,true)});size()
function look(name,quick=false){
  now=name
  const [way,far,half]=VIEWS[name],need=Math.max(far,half*innerHeight/2/room/Math.tan(camera.fov*Math.PI/360)),to=MID.clone().addScaledVector(way.clone().normalize(),need)
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===name))
  if(quick||calm){camera.position.copy(to);controls.target.copy(MID);controls.update();glide=null}
  else glide={from:camera.position.clone().sub(controls.target),target:controls.target.clone(),to:to.sub(MID),t:0}
}
look('start',true)

const project=p=>{const q=p.clone().project(camera);return {x:(q.x+1)/2*innerWidth,y:(1-q.y)/2*innerHeight}}
function eye(thing){
  // The straight views look down a little, so that the table is seen. The hand works in them as if they were quite straight.
  const straight=v=>{for(const a of Object.values(AXES)){const d=v.dot(a);if(Math.abs(d)>.985)return a.clone().multiplyScalar(Math.sign(d))}return v}
  camera.updateMatrixWorld();const m=camera.matrixWorld.elements,[right,up,back]=[0,4,8].map(i=>straight(V(m[i],m[i+1],m[i+2]))),middle=thing.position.clone()
  const deep=camera.position.clone().sub(middle).dot(back),centre=project(middle)
  return {right,up,back,centre,metres:2*deep*Math.tan(camera.fov*Math.PI/360)/innerHeight,flat:a=>{const q=project(middle.clone().addScaledVector(a,.1));return {x:(q.x-centre.x)*10,y:(q.y-centre.y)*10}}}
}
const shot=t=>({position:t.position.clone(),quaternion:t.quaternion.clone(),scale:t.scale.clone()})
function meter(){
  const s=task();if(!s)return
  const t=things[s.thing],p=Math.round(100*(t.visible?fit(s,t):0)),b=$('fit')
  b.firstElementChild.style.width=p+'%';b.lastElementChild.textContent='ตรงเงา '+p+'%';b.setAttribute('aria-valuenow',p)
}
function buttons(){
  document.querySelectorAll('#tools [data-do]').forEach(b=>b.classList.toggle('on',op?op.kind===b.dataset.do&&!(b.dataset.do==='G'&&op.copied)||op.copied&&b.dataset.do==='D':fingers&&tool===b.dataset.do))
  document.querySelectorAll('[data-axis]').forEach(b=>b.classList.toggle('on',(op?op.axis:axisWish)===b.dataset.axis))
  $('head').hidden=!op;if(op)$('head').textContent=(op.copied?'ก๊อป  ·  ':'')+words(op)
}
// Thai has no spaces between words, and browsers cut some of them in two. Here a line ends where granny takes breath.
const JOIN='\u2060',whole=t=>t.replace(/แหมว|ก้อนกลม|ก๊อป|ปาร์ตี้/g,w=>[...w].reduce((a,c)=>a+(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(c)||!a?'':JOIN)+c,''))
const phrases=(el,text)=>{el.textContent='';for(const [i,p] of text.split(' ').entries()){const s=document.createElement('span');s.className='p';s.textContent=whole(p);if(i)el.append(' ');el.append(s)}}
const tell=(text,mood)=>{phrases($('say'),text);if(mood==='no')no()}

// ── the three commands, and the copy
function start(kind,at=pointer,copied=false){
  if(busy||locked||op)return false
  if(task().copy&&!things.hind.visible&&!copied){tell(fingers?'อย่าเพิ่งขยับขาหน้านะ กดปุ่มก๊อปก่อน':'อย่าเพิ่งขยับขาหน้านะ กด Shift กับ D ก๊อปมันก่อน','no');return false}
  const t=active();op=begin(kind,t,at,eye(t));op.thing=t;op.before=shot(t);op.copied=copied;if(axisWish)op.axis=axisWish
  controls.enabled=false;lift();buttons();return true
}
function copy(at=pointer){
  if(busy||locked||op)return
  if(!task().copy){tell('ขั้นนี้ยังไม่ต้องก๊อปจ้ะ ก้อนเดียวพอ','no');return}
  if(things.hind.visible){tell(fingers?'ก๊อปไปแล้วนี่นา เลือกย้าย แล้วลากขาใหม่ได้เลย':'ก๊อปไปแล้วนี่นา กด G ขยับขาใหม่ได้เลย','no');return}
  wear(things.hind,shot(things.front));things.hind.visible=true
  if(!start('G',at,true))things.hind.visible=false
}
function change(){const r=result(op);if(op.thing.name==='tail'||op.thing.name==='head')r.position.y=Math.max(.05,r.position.y);wear(op.thing,r);buttons();meter()}
function cancel(){if(!op)return;wear(op.thing,op.before);if(op.copied)things.hind.visible=false;end()}
function end(){op=null;controls.enabled=true;if(!fingers)axisWish=null;buttons();meter()}
function confirm(){
  if(!op)return
  const {thing,before,copied}=op,s=task();change();past.push({thing,before,copied});end();drop()
  if(good(s,things[s.thing]))finish();else tell(hint(s,things[s.thing]))
}
// What granny says to a place that is not right yet.
function hint(s,t){
  const p=fit(s,t),usual=slip(s,t,fingers);if(usual)return usual
  if(p<.9&&s.asks==='G'){
    // The oldest trap of three dimensions: from here it looks right.
    const a=project(t.position),b=project(GOAL[s.thing].position)
    if(Math.hypot(a.x-b.x,a.y-b.y)<24)return fingers?'มุมนี้ดูตรงแล้ว แต่มุมอื่นยังเหลื่อม เปลี่ยนมุมดูอีกทีนะ':'มุมนี้ดูตรงแล้ว แต่มุมอื่นยังเหลื่อม กด 1 กับ 3 ดูอีกทีนะ'
  }
  return p>.8?'เกือบแล้วหลาน อีกนิดเดียว':p>.45?'ใกล้เข้าไปแล้ว ดูเงาสีส้มไว้นะ':'ยังห่างอยู่ ไม่เป็นไร ลองใหม่ได้เรื่อยๆ'
}
function undo(){
  if(op)return cancel()
  const last=past.pop();if(!last||busy||locked)return
  wear(last.thing,last.before);if(last.copied)things.hind.visible=false;drop();meter();tell('ย้อนให้แล้ว ลองใหม่ได้เลย')
}
async function finish(){
  locked=true;const s=task(),t=things[s.thing],from=shot(t),to=GOAL[s.thing]
  well(step);$('paws').children[step].className='done'
  if(s.id==='head'){face.visible=true;face.scale.setScalar(.01);ease(520,k=>face.scale.setScalar(k*(1+.35*Math.sin(Math.PI*k))))}
  await ease(320,k=>{t.position.lerpVectors(from.position,to.position,k);t.quaternion.slerpQuaternions(from.quaternion,to.quaternion,k);t.scale.lerpVectors(from.scale,to.scale,k);meter()})
  things.tail.material=brown;place.visible=placeTwin.visible=false;tell(['เก่งมากหลาน ตากับจมูกยายแถมให้','ใช่เลย แบบนั้นแหละ','น่ารักขึ้นมาเชียว','ขี้เกียจเป็นแล้วนะเนี่ย','ครบตัวแล้ว'][step])
  await wait(1150);locked=false
  if(step+1<STEPS.length)open(step+1);else ready()
}
const ease=(ms,each)=>new Promise(r=>{const t0=performance.now(),f=now=>{const x=Math.min(1,(now-t0)/ms);each(x*x*(3-2*x));x<1?requestAnimationFrame(f):r()};requestAnimationFrame(f)})

// ── one task after the other
function how(s){
  const h=$('how');h.textContent=''
  for(const w of fingers?[s.touch]:s.how){const k=/^\{(.+)\}$/.exec(w);if(k){const e=document.createElement('kbd');e.textContent=k[1];h.append(e)}else{const e=document.createElement('span');phrases(e,w);h.append(' ',e,' ')}}
}
function open(n){
  step=n;past=[];const s=task(),t=things[s.thing];busy=false
  if(s.copy){things.front.visible=true;reset('front');t.visible=false}else{reset(s.thing);t.visible=true}
  things.tail.material=s.id==='tail'?apricot:brown
  const g=GOAL[s.thing];for(const p of [place,placeTwin])p.geometry=p.children[0].geometry=t.geometry
  wear(place,g);place.scale.multiplyScalar(1.012);place.visible=true;if(['ear','hind'].includes(s.thing))mirror(place,placeTwin)
  $('card').hidden=$('tools').hidden=$('views').hidden=false;$('title').textContent=(n+1)+'. '+s.title;phrases($('learn'),s.learn);how(s);tell(s.say)
  $('paws').querySelectorAll('li').forEach((l,i)=>l.className=i<n?'done':i===n?'now':'');tool='G';axisWish=null;look(s.view);meter();buttons()
}
// Granny does it once herself, with the same commands and a hand of her own, and then puts everything back.
async function show(){
  if(busy||locked)return;cancel();busy=true;controls.enabled=false;$('show').disabled=true;const s=task(),copied=Boolean(s.copy)
  if(copied){reset('front');wear(things.hind,shot(things.front));things.hind.visible=true}else reset(s.thing)
  if(s.view)look(s.view);await wait(calm?50:750)
  const t=things[s.thing],e=eye(t),c=e.centre,g=GOAL[s.thing],kind=s.asks,from=kind==='G'?c:{x:c.x+95,y:c.y-(kind==='R'?40:0)}
  const to=kind==='G'?project(g.position):kind==='S'?{x:c.x+95*g.scale.z,y:c.y}:(()=>{const a=EAR*Math.PI/180,x=95,y=-40;return {x:c.x+x*Math.cos(a)-y*Math.sin(a),y:c.y+x*Math.sin(a)+y*Math.cos(a)}})()
  const hand=$('hand'),at=p=>hand.style.transform=`translate(${p.x}px,${p.y}px)`;hand.hidden=false;at(from)
  const caps=[...$('how').querySelectorAll('kbd')];op=begin(kind,t,from,e);op.thing=t;op.before=shot(t);op.copied=copied;controls.enabled=false
  for(const k of caps){k.style.background='#ff8b3d';lift();await wait(420)}
  if(s.keys.includes('Y'))op.axis='Y'
  await ease(1500,k=>{op.now={x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k};at(op.now);change()})
  drop();await wait(900);caps.forEach(k=>k.style.background='');hand.hidden=true
  wear(t,op.before);if(copied)t.visible=false;end();busy=false;$('show').disabled=false;tell('แบบนี้แหละ ตาหลานบ้างนะ')
}
function ready(){
  step=STEPS.length;busy=true;place.visible=placeTwin.visible=false;look('home');$('title').textContent='6. ใส่ขน';$('fit').hidden=$('tools').hidden=$('views').hidden=true;$('show').hidden=$('again').hidden=true
  $('paws').children[5].className='now';tell('ปั้นเสร็จแล้ว ทีนี้ยายใส่ขนให้ ตัวเต็มใน Blender มีขนล้านกว่าเส้นเลยนะ');$('how').textContent='';phrases($('learn'),'ก้อนที่ปั้นไว้คือโครง ช่างปั้นวางก้อนใหญ่ให้ถูกก่อน แล้วค่อยเก็บรายละเอียด')
  const b=document.createElement('button');b.className='go';b.id='fur';b.type='button';b.textContent='ใส่ขน';b.onclick=()=>{b.remove();alive()};$('how').append(b);b.focus()
}
// A line of light goes up from the floor. Below it the lumps are a kitten, and right behind it the fur comes out.
async function alive(){
  $('card').hidden=true;done=true;size();const cut=new T.Plane(V(0,1,0),0),under=new T.Plane(V(0,-1,0),0),ring=new T.Mesh(new T.TorusGeometry(.5,.006,8,90).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0xffb55e,transparent:true}))
  for(const m of [cream,brown,...face.children.map(c=>c.material)]){m.clippingPlanes=[cut];m.clipShadows=true;m.needsUpdate=true}
  ghost.visible=false;kitten.visible=coat.mesh.visible=true;coat.uniforms.furRing.value=-1
  const skins=new Set(),light=new T.MeshBasicMaterial({color:0xffc27a,side:T.BackSide,clippingPlanes:[under]});let body=null
  kitten.traverse(o=>{if(!o.isMesh||o===coat.mesh)return;skins.add(o.material);if(o.geometry.attributes._fur)body=o});for(const m of skins){m.clippingPlanes=[under];m.needsUpdate=true}
  // The inner side in one flat colour looks like a body full of light, not like an empty pot.
  const inner=new T.SkinnedMesh(body.geometry,light);inner.position.copy(body.position);inner.quaternion.copy(body.quaternion);inner.scale.copy(body.scale);inner.bind(body.skeleton,body.bindMatrix);inner.frustumCulled=false;body.parent.add(inner);scene.add(ring);well(3)
  await ease(2300,k=>{const y=-.02+.92*k;cut.constant=-y;under.constant=coat.uniforms.furRing.value=y;ring.position.y=y;const w=.3+.32*Math.sin(Math.PI*Math.min(1,k*1.05));ring.scale.set(w*.8,1,w*1.35);ring.material.opacity=Math.min(1,4*k,6*(1-k))})
  scene.remove(ring);inner.removeFromParent();clayGroup.visible=false;for(const m of skins){m.clippingPlanes=null;m.needsUpdate=true}well(5)
  await ease(1000,k=>{coat.uniforms.furRing.value=.9+.4*k});$('paws').children[5].className='done'
  document.body.classList.add('dusk');sky.intensity=1.65;sky.color.set(0xffe9e0);key.color.set(0xffe2c0);key.intensity=2.3;rim.color.set(0xffa35e);rim.intensity=4.2;look('end');rise();meow(.2);await wait(1500);$('end').hidden=false;$('keep').focus();setTimeout(()=>{fade('sit');meow(1.2)},2600)
}
function fade(name){const a=clips[name];if(!a)return;for(const b of Object.values(clips))if(b!==a&&b.isRunning())b.fadeOut(.35);a.reset().fadeIn(.35).play()}
// Paper lanterns, lit from below, all around and far enough away that none ever hides the kitten.
function rise(){
  const draw=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
  const paper=draw(4,64,g=>{const q=g.createLinearGradient(0,64,0,0);[[0,'#fff6cf'],[.25,'#ffd27a'],[.6,'#ff9d3f'],[1,'#c9561f']].forEach(p=>q.addColorStop(...p));g.fillStyle=q;g.fillRect(0,0,4,64)})
  const halo=draw(64,64,g=>{const q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'rgba(255,190,100,.6)');q.addColorStop(.35,'rgba(255,150,60,.2)');q.addColorStop(1,'rgba(255,120,40,0)');g.fillStyle=q;g.fillRect(0,0,64,64)})
  const n=240,lamps=new T.InstancedMesh(new T.CylinderGeometry(.15,.115,.34,18,1,true),new T.MeshBasicMaterial({map:paper,side:T.DoubleSide,toneMapped:false}),n)
  const air=new T.BufferGeometry();air.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3))
  const glow=new T.Points(air,new T.PointsMaterial({map:halo,size:3.6,transparent:true,depthWrite:false,toneMapped:false}));lamps.frustumCulled=glow.frustumCulled=false
  const each=Array.from({length:n},(_,i)=>{const a=i*2.39996,r=5.2+14*((i*.7549)%1)**1.4,low=.55-.13*(r+3);return {x:Math.cos(a)*r,low,y:low+(3.6-low)*((i*.5698)%1),z:Math.sin(a)*r,v:.1+.13*((i*.77)%1),tilt:.09*Math.sin(i*5),born:performance.now()+i*9}})
  scene.add(lamps,glow);lanterns={each,lamps,glow,one:new T.Object3D()}
}
function float(now,dt){
  const {each,lamps,glow,one}=lanterns,at=glow.geometry.attributes.position
  each.forEach((l,i)=>{l.y+=l.v*dt;if(l.y>3.8)l.y=l.low;const k=Math.max(.001,Math.min(1,(now-l.born)/900,(l.y-l.low)/.5,(3.8-l.y)/.4));one.position.set(l.x,l.y,l.z);one.rotation.z=l.tilt;one.scale.setScalar(k*(2-k));one.updateMatrix();lamps.setMatrixAt(i,one.matrix);at.setXYZ(i,l.x,l.y-.08,l.z)})
  lamps.instanceMatrix.needsUpdate=at.needsUpdate=true;glow.material.opacity=Math.min(1,Math.max(0,(now-each[0].born-500)/1500))
}

// ── hands: keys as in Blender, whatever language the keyboard is set to
addEventListener('keydown',e=>{
  if(e.target.closest?.('#start,#end')||step<0)return
  const c=e.code
  if((e.ctrlKey||e.metaKey)&&c==='KeyZ'){e.preventDefault();return undo()}
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(op&&!busy){
    const digit=/^(?:Digit|Numpad)([0-9])$/.exec(c)?.[1]??{Minus:'-',NumpadSubtract:'-',Period:'.',NumpadDecimal:'.',Backspace:'Backspace',KeyX:'X',KeyY:'Y',KeyZ:'Z'}[c]
    if(digit&&press(op,digit)){e.preventDefault();return change()}
    if(c==='Enter'||c==='NumpadEnter'||c==='Space'){e.preventDefault();return confirm()}
    if(c==='Escape')return cancel()
    if({KeyG:1,KeyR:1,KeyS:1}[c]){const k=c[3],at=pointer;if(k!==op.kind&&!op.copied){cancel();start(k,at)}}
    return
  }
  if(c==='KeyD'&&e.shiftKey){e.preventDefault();return copy()}
  const kind={KeyG:'G',KeyR:'R',KeyS:'S'}[c],view={Digit1:'front',Numpad1:'front',Digit3:'side',Numpad3:'side',Digit7:'top',Numpad7:'top',Digit0:'home',Numpad0:'home'}[c]
  if(kind){e.preventDefault();start(kind)}else if(view&&!busy)look(view)
})
const ray=new T.Raycaster()
// A finger is thicker than an arrow, and turning or sizing goes better from further out.
const hits=e=>{
  const t=active();if(!t||busy||locked)return false
  if(fingers){const c=project(t.position);if(Math.hypot(e.clientX-c.x,e.clientY-c.y)<('RS'.includes(tool)?140:44))return true}
  ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);return ray.intersectObject(t,false).length>0
}
canvas.addEventListener('pointerdown',e=>{
  pointer={x:e.clientX,y:e.clientY}
  // A second finger means the view, not the lump.
  if(op&&!busy){e.stopImmediatePropagation();e.button===2||dragged?cancel():confirm();return}
  // Whoever takes hold of the lump itself moves it, or does what the chosen tool does. Beside it the view turns.
  if(e.button===0&&hits(e)){
    e.stopImmediatePropagation();const made=task().copy&&!things.hind.visible&&fingers&&tool==='D'?(copy(pointer),Boolean(op)):start(fingers||tool==='D'?tool==='D'?'G':tool:'G',pointer)
    if(made){dragged=true;canvas.setPointerCapture(e.pointerId)}
  }
},true)
addEventListener('pointermove',e=>{pointer={x:e.clientX,y:e.clientY};if(op&&!busy){op.now={...pointer};change()}else if(step>=0&&!done)canvas.style.cursor=hits(e)?'grab':'default'})
// A press that did not move anything is only a press.
addEventListener('pointerup',()=>{if(op&&dragged)Math.hypot(op.now.x-op.from.x,op.now.y-op.from.y)<4&&!op.copied?cancel():confirm();dragged=false})
addEventListener('pointercancel',()=>{if(dragged&&!busy)cancel();dragged=false})
addEventListener('contextmenu',e=>{e.preventDefault();cancel()})
$('tools').onclick=e=>{
  const b=e.target.closest('button');if(!b||busy)return
  const {do:what,axis}=b.dataset
  if(axis){if(op){press(op,axis);change()}else axisWish=axisWish===axis?null:axis}
  else if(what==='undo')undo()
  else if(fingers)tool=what
  else if(what==='D')copy();else if(op?.kind!==what){cancel();start(what)}
  buttons()
}
$('views').onclick=e=>{const b=e.target.closest('button');if(b&&!busy)look(b.dataset.view)}
$('show').onclick=show
$('again').onclick=()=>{if(busy||locked)return;cancel();open(step)}
$('more').onclick=()=>location.reload()
// A square picture with a line of words, to show around. It is made for itself, so it looks the same from a phone.
function postcard(){
  const s=1200,o=document.createElement('canvas'),g=o.getContext('2d'),was=camera.position.clone();o.width=o.height=s
  const q=g.createRadialGradient(s*.5,s*.55,0,s*.5,s*.55,s*.8);q.addColorStop(0,'#f59a68');q.addColorStop(.5,'#8a4a72');q.addColorStop(1,'#1b2350');g.fillStyle=q;g.fillRect(0,0,s,s)
  renderer.setPixelRatio(1);renderer.setSize(s,s,false);camera.aspect=1;camera.setViewOffset(s,s,-s*.045,s*.075,s,s)
  camera.position.copy(was).sub(controls.target).setLength(2.75).add(controls.target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  // No lantern behind the words.
  lanterns?.each.forEach((l,i)=>{if(V(l.x,l.y,l.z).project(camera).y<-.5)lanterns.lamps.setMatrixAt(i,new T.Matrix4().makeScale(0,0,0))});renderer.render(scene,camera);g.drawImage(renderer.domElement,0,0)
  camera.position.copy(was);size();renderer.render(scene,camera)
  g.textAlign='center';g.fillStyle='#fff2da';g.shadowColor='#1b2350';g.shadowBlur=24;g.font='600 84px Kanit';g.fillText('แ\u2060ห\u2060ม\u2060วตัวแรกของฉัน',s/2,s-112);g.font='600 38px Kanit';g.fillStyle='#ffd9a8';g.fillText('ปั้นเองกับยายสาย',s/2,s-52)
  return o
}
$('keep').onclick=()=>{
  // Made at once and not in the background, because a phone opens its share sheet only right after a tap. A desk gets a download.
  const bytes=Uint8Array.from(atob(postcard().toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0)),f=new File([bytes],'maew-tua-raek.png',{type:'image/png'})
  if(fingers&&navigator.canShare?.({files:[f]}))return navigator.share({files:[f]}).catch(()=>{})
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}

let last=performance.now()
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now
  if(glide){
    glide.t=Math.min(1,glide.t+dt/.7);const k=glide.t*glide.t*(3-2*glide.t),a=new T.Spherical().setFromVector3(glide.from),b=new T.Spherical().setFromVector3(glide.to);let turn=b.theta-a.theta;turn=Math.atan2(Math.sin(turn),Math.cos(turn))
    controls.target.lerpVectors(glide.target,MID,k);camera.position.setFromSpherical(new T.Spherical(a.radius+(b.radius-a.radius)*k,a.phi+(b.phi-a.phi)*k,a.theta+turn*k)).add(controls.target);if(glide.t===1)glide=null
  }
  if(step<0&&!done&&!calm)camera.position.sub(controls.target).applyAxisAngle(V(0,1,0),dt*.2*Math.cos(now/2400)).add(controls.target)      // to and fro: the face stays in sight
  if(done){const a=(now/1000)*.12;camera.position.add(V(Math.cos(a),0,-Math.sin(a)).multiplyScalar(calm?0:.05*dt))}
  controls.update();waiting.userData.beat.value=calm?1:.88+.2*Math.sin(now/260);mixer?.update(dt);follow()
  if(lanterns)float(now,dt)
  renderer.render(scene,camera)
}
renderer.setAnimationLoop(frame)

document.querySelectorAll('#start p,#end p').forEach(p=>phrases(p,(fingers&&p.dataset.touch||p.textContent).replaceAll(JOIN,'')));assemble();for(let i=0;i<6;i++)$('paws').append(document.createElement('li'))
let ghost=null
new GLTFLoader().loadAsync('assets/kitten.glb').then(async g=>{
  kitten=g.scene;mixer=new T.AnimationMixer(kitten);for(const c of g.animations)clips[c.name]=mixer.clipAction(c);clips.idle.play();mixer.update(0);kitten.updateMatrixWorld(true)
  // The glass kitten is a cast of the real one as it stands.
  ghost=new T.Group();kitten.traverse(o=>{
    if(!o.isSkinnedMesh)return
    o.castShadow=o.receiveShadow=true;o.frustumCulled=false;if(o.name!=='KittenBody'&&o.parent?.name!=='KittenBody'&&!o.geometry.attributes._fur)return
    const p=o.geometry.attributes.position,out=new Float32Array(p.count*3),q=V(0,0,0);for(let i=0;i<p.count;i++){o.getVertexPosition(i,q).applyMatrix4(o.matrixWorld).toArray(out,i*3)}
    const s=new T.BufferGeometry();s.setAttribute('position',new T.BufferAttribute(out,3));s.setIndex(o.geometry.index);s.computeVertexNormals();const back=new T.Mesh(s,unseen),front=new T.Mesh(s,ghostly);back.renderOrder=2;front.renderOrder=3
    // The glass lies over the orange place as a whole: it starts with an empty depth, and keeps off the clay by the stencil.
    if(!ghost.children.length)back.onBeforeRender=r=>{r.state.buffers.depth.setMask(true);r.clearDepth()}
    ghost.add(back,front)
  })
  coat=furCoat(kitten,{layers:fingers?12:24});kitten.visible=ghost.visible=false;scene.add(ghost,kitten);await document.fonts.load('600 20px Kanit');const b=$('go');b.disabled=false;b.textContent='เริ่มปั้น';b.focus()
}).catch(e=>{$('go').textContent='โหลดไม่สำเร็จ กดเพื่อลองใหม่';$('go').disabled=false;$('go').onclick=()=>location.reload();console.error(e)})
$('go').onclick=()=>{wake();$('start').hidden=true;ghost.visible=true;for(const t of Object.values(things))t.visible=false;face.visible=false;step=0;size();open(0)}
if(new URLSearchParams(location.search).has('test'))window.lesson={things,camera,controls,postcard,renderer,frame,T,get kitten(){return kitten},get coat(){return coat},get ghost(){return ghost},clayGroup,key,skip(){$('start').hidden=true;$('card').hidden=false;assemble();ready();size()},GOAL,STEPS,project,get step(){return step},get op(){return op},get busy(){return busy||locked},get done(){return done},get fit(){return task()&&fit(task(),things[task().thing])}}
