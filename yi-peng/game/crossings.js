// What stands at the corners of the old town: the traffic lights of the map, with a clock that the drivers obey, and the blue boards
// with the names of the streets.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {roadWidth} from './geography.js'
import {sight} from './sight.js'

// Seconds. Two directions take turns; where only one street has a light, people walk while it is red.
export const PHASE={green:13,yellow:2.6,still:1.6,walk:7}
const near=(a,b,far)=>(a.x-b.x)**2+(a.z-b.z)**2<far*far

// The signals of oldtown.json find the points of the traffic graph they stand at. Those of one crossing share a clock.
export function signalPlan(list,nodes){
  const found=[]
  for(const [x,z] of list){
    let best=null,least=3.2
    for(const n of nodes){const d=Math.hypot(n.x-x/100,n.z-z/100);if(d<least&&n.out.length){least=d;best=n}}
    if(best&&!found.some(f=>f.node===best))found.push({node:best,x:best.x,z:best.z,group:-1})
  }
  let groups=0
  for(const f of found){
    if(f.group>=0)continue
    const todo=[f];f.group=groups++
    while(todo.length){const a=todo.pop();for(const b of found)if(b.group<0&&near(a,b,46)){b.group=a.group;todo.push(b)}}
  }
  // Whoever comes along: from which side, how wide the street is, and how far before the point he has to stop.
  const into=new Map(found.map(f=>[f.node,[]]))
  for(const n of nodes)for(const e of n.out)into.get(e.b)?.push(e)
  const arms=[]
  for(const [i,f] of found.entries()){
    const come=into.get(f.node),far=new Set([...come.map(e=>e.a),...f.node.out.map(e=>e.b)]).size
    for(const e of come){
      const ux=(e.b.x-e.a.x)/e.len,uz=(e.b.z-e.a.z)/e.len,cross=Math.max(0,...[...come,...f.node.out].filter(o=>Math.abs(((o.b.x-o.a.x)*ux+(o.b.z-o.a.z)*uz)/o.len)<.7).map(o=>roadWidth(o.road)))
      arms.push({signal:i,group:f.group,edge:e,ux,uz,half:roadWidth(e.road)/2,one:e.road.one,back:far>2?cross/2+2.4:.6,axis:Math.abs(ux)>Math.abs(uz)?0:1})
    }
  }
  const both=Array.from({length:groups},(_,g)=>new Set(arms.filter(a=>a.group===g).map(a=>a.axis)).size>1)
  return {found,arms,groups,both}
}
// 'green', 'yellow' or 'red' for one direction of one crossing. Crossings do not change all at once.
export function colourAt(time,group,axis,both){
  const {green,yellow,still,walk}=PHASE,half=green+yellow+still,round=both?2*half:half+walk
  const t=((time+group*7.3+(both?axis*half:0))%round+round)%round
  return t<green?'green':t<green+yellow?'yellow':'red'
}
// What the drivers ask: by the number of the point a street ends at. -1: go on. Else how many metres before that point to stand.
export function signalClock(plan,count){
  const at=new Int16Array(count).fill(-1),back=new Map()
  plan.found.forEach((f,i)=>{at[f.node.id]=i})
  for(const a of plan.arms)back.set(a.edge.id,a.back)
  return {time:0,
    halt(node,edge,ux,uz){
      const i=at[node]
      if(i<0)return -1
      const g=plan.found[i].group
      return colourAt(this.time,g,Math.abs(ux)>Math.abs(uz)?0:1,plan.both[g])==='green'?-1:back.get(edge)??1
    }}
}

// Whoever plays drives over the line while it is red. Told once for every line, by the car's middle.
export function redWatch(plan){
  const last=new Map()
  return (car,time)=>{
    let red=false
    plan.arms.forEach((a,i)=>{
      const f=plan.found[a.signal],dx=car.x-f.x,dz=car.z-f.z
      if(dx*dx+dz*dz>30*30){last.delete(i);return}
      const along=dx*a.ux+dz*a.uz+a.back,before=last.get(i)
      last.set(i,along)
      // Drive on the left: on a street with two directions only that half is ours.
      const left=dx*a.uz-dz*a.ux
      if(before===undefined||before>0||along<=0||along>4||Math.abs(left)>a.half+.6||!a.one&&left<-.4)return
      if(car.hx*a.ux+car.hz*a.uz>.5&&colourAt(time,a.group,a.axis,plan.both[a.group])==='red')red=true
    })
    return red
  }
}

function painted(shape,hex){
  const c=new T.Color(hex),n=shape.attributes.position.count,a=new Float32Array(3*n)
  for(let i=0;i<n;i++)c.toArray(a,3*i)
  shape.setAttribute('color',new T.BufferAttribute(a,3));shape.deleteAttribute('uv')
  return shape
}
const box=(w,h,d,x,y,z,hex)=>painted(new T.BoxGeometry(w,h,d).translate(x,y,z),hex)
// A post at the kerb with an arm over the lane, two heads with three lamps each. It looks towards -Z, at those who come along +Z.
function lightPost(){
  const list=[painted(new T.CylinderGeometry(.075,.1,5.6,8).translate(0,2.8,0),0xb9b4a6),box(.34,.24,.34,0,.12,0,0x8d877b),painted(new T.CylinderGeometry(.045,.06,3.2,6).rotateZ(Math.PI/2).translate(-1.6,5.45,0),0xb9b4a6)]
  for(const [x,y] of LAMPS){
    list.push(box(.42,1.16,.24,x,y,0,0x24282b),box(.60,1.36,.03,x,y,.13,0x1a1d1f))
    for(const k of [-1,0,1])list.push(box(.32,.03,.20,x,y+k*.35+.15,-.2,0x1a1d1f))
  }
  return mergeGeometries(list)
}
const LAMPS=[[-2.9,5.0],[-.02,2.75]]
const SHOWN={red:0xff2417,yellow:0xffb01a,green:0x19e06a},OFF=.045

export function createCrossings({town,signs,plates,plan},scene,{raised=()=>0,groundAt=()=>0,streets,lite=false}){
  const group=new T.Group();group.name='CROSSINGS';scene.add(group)
  const place=new T.Object3D(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.7})
  // ---------- lights
  const posts=plan.arms.filter(a=>town.box[0]<plan.found[a.signal].x&&plan.found[a.signal].x<town.box[2]).map(a=>{
    const f=plan.found[a.signal],px=f.x-a.ux*a.back,pz=f.z-a.uz*a.back,side=a.half+.55
    // Left of whoever comes: we drive on the left.
    return {...a,x:px+a.uz*side,z:pz-a.ux*side,yaw:Math.atan2(a.ux,a.uz)}
  })
  const post=new T.InstancedMesh(lightPost(),paint,Math.max(1,posts.length)),lamp=new T.InstancedMesh(new T.CircleGeometry(.125,14).rotateY(Math.PI),new T.MeshBasicMaterial({toneMapped:false}),Math.max(1,posts.length*6))
  post.name='TRAFFIC_LIGHTS';lamp.name='TRAFFIC_LAMPS';post.castShadow=true;post.count=posts.length;lamp.count=posts.length*6
  posts.forEach((p,i)=>{
    const y=groundAt(p.x,p.z)+raised(p.x,p.z)
    place.position.set(p.x,y,p.z);place.rotation.set(0,p.yaw,0);place.scale.setScalar(1);place.updateMatrix();post.setMatrixAt(i,place.matrix)
    LAMPS.forEach(([lx,ly],k)=>['red','yellow','green'].forEach((_,c)=>{
      const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw)
      place.position.set(p.x+lx*cos-.135*sin,y+ly+(1-c)*.35,p.z-lx*sin-.135*cos);place.updateMatrix();lamp.setMatrixAt(i*6+k*3+c,place.matrix);lamp.setColorAt(i*6+k*3+c,new T.Color(0x000000))
    }))
  })
  post.computeBoundingSphere();lamp.computeBoundingSphere()
  if(posts.length)group.add(post,lamp)
  const now=posts.map(()=>''),tone=new T.Color()
  function show(time,bright){
    let changed=false
    posts.forEach((p,i)=>{
      const c=colourAt(time,p.group,p.axis,plan.both[p.group]),key=c+bright
      if(now[i]===key)return
      now[i]=key;changed=true
      ;['red','yellow','green'].forEach((name,k)=>{for(const h of [0,3])lamp.setColorAt(i*6+h+k,tone.setHex(SHOWN[name]).multiplyScalar(name===c?bright:OFF))})
    })
    if(changed)lamp.instanceColor.needsUpdate=true
  }
  // ---------- names: a board for a street stands along that street, on the corner where one turns into it
  const boards=nameBoards(streets,town.box,signs.streets),count=lite?60:140
  const quad=new T.PlaneGeometry(1.24,.36),back=quad.clone().rotateY(Math.PI),both=mergeGeometries([quad.clone().translate(0,0,.012),back.translate(0,0,-.012)])
  const which=new T.InstancedBufferAttribute(new Float32Array(count),1);both.setAttribute('plate',which)
  const skin=new T.MeshStandardMaterial({map:plates,roughness:.55})
  skin.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float plate;')
      .replace('#include <uv_vertex>',`#include <uv_vertex>\nvMapUv=(vec2(mod(plate,8.),floor(plate/8.))+vec2(uv.x,1.-uv.y)*vec2(.98,.94)+vec2(.01,.03))/vec2(8.,${signs.rows.toFixed(1)});`)
  }
  skin.customProgramCacheKey=()=>'street-names-'+signs.rows
  const plate=new T.InstancedMesh(both,skin,count),pole=new T.InstancedMesh(mergeGeometries([painted(new T.CylinderGeometry(.032,.036,2.75,6).translate(0,1.375,0),0x9aa09c),box(1.28,.035,.03,0,2.62,0,0x9aa09c),box(1.28,.035,.03,0,2.24,0,0x9aa09c)]),paint,count)
  plate.name='STREET_NAMES';pole.name='STREET_NAME_POSTS'
  for(const m of [plate,pole]){m.count=0;m.frustumCulled=false;group.add(m)}
  const seen=sight(5)
  return {group,posts,boards,
    update(camera,time,day=0){
      show(time,day>.5?1.15:2.1)
      group.visible=camera.position.y<150
      if(!seen.moved(camera))return
      let n=0
      for(const b of boards){
        if(n>=count)break
        if(seen.far(b.x,b.z,lite?70:130)<0)continue
        const y=groundAt(b.x,b.z)+raised(b.x,b.z)
        place.position.set(b.x,y,b.z);place.rotation.set(0,b.yaw,0);place.scale.setScalar(1);place.updateMatrix();pole.setMatrixAt(n,place.matrix)
        place.position.y=y+2.43;place.updateMatrix();plate.setMatrixAt(n,place.matrix);which.setX(n,b.plate);n++
      }
      for(const m of [plate,pole]){m.count=n;m.instanceMatrix.needsUpdate=true}
      which.needsUpdate=true
    }}
}
// Every corner where a named street begins or crosses another one: [{x, z, yaw, plate}].
export function nameBoards(streets,[x0,z0,x1,z1],names){
  const number=new Map(names.map((n,i)=>[n,i])),points=new Map(),out=[]
  for(const road of streets)road.p.forEach((q,i)=>{
    if(q[0]<=x0||q[0]>=x1||q[1]<=z0||q[1]>=z1)return
    const key=q.join();if(!points.has(key))points.set(key,[])
    for(const d of [-1,1]){const o=road.p[i+d];if(o){const l=Math.hypot(o[0]-q[0],o[1]-q[1])||1;points.get(key).push({road,at:q,ux:(o[0]-q[0])/l,uz:(o[1]-q[1])/l,l})}}
  })
  for(const arms of points.values()){
    const named=new Set(arms.map(a=>a.road.n).filter(Boolean))
    if(arms.length<3||named.size<2)continue
    for(const name of named){
      if(!number.has(name))continue
      // One board for a street at a crossing: along its shortest way out of the corner, clear of the street it meets.
      const mine=arms.filter(a=>a.road.n===name),a=mine[0],others=arms.filter(o=>o.road.n!==name),wide=Math.max(...others.map(o=>roadWidth(o.road)))/2,side=roadWidth(a.road)/2+.42,on=wide+1.15
      if(a.l<on+.5&&mine.length>1&&mine[1].l>a.l)Object.assign(a,mine[1])
      out.push({x:a.at[0]+a.ux*on+a.uz*side,z:a.at[1]+a.uz*on-a.ux*side,yaw:Math.atan2(a.uz,-a.ux)+Math.PI,plate:number.get(name),name})
    }
  }
  return out
}
