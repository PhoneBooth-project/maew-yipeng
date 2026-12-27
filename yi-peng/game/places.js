import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {cityRect} from './geography.js'
import {uniform} from './light.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// "แหมว" is our own spelling: no browser has it in its Thai word list and would cut it in two at the end of a line. Invisible word joiners hold it.
export const whole=text=>text.replaceAll('แหมว','แ\u2060ห\u2060ม\u2060ว')

export async function json(url,optional=false) {
  const r=await fetch(url)
  if (!r.ok) {
    if(optional && r.status===404) return null
    throw new Error(url+' '+r.status)
  }
  return JSON.parse(whole(await r.text()))
}

export async function readPlaces(world) {
  const loader=new GLTFLoader()
  const places=Object.entries(world).map(([id,data])=>({
    ...data,id,rect:cityRect(data),marks:[],root:null,group:new T.Group(),
    pos:new T.Vector3(data.at[0],data.ground,data.at[1]),awaken:uniform(0)
  }))
  await Promise.all(places.map(async place=>{
    try {
      const meta=await json('./zones/'+place.id+'/zone.json',true)
      if(!Array.isArray(meta?.broken) || meta.broken.length) return
      const {scene}=await loader.loadAsync('./'+place.glb)
      scene.position.copy(place.pos)
      scene.updateMatrixWorld(true)
      scene.traverse(o=>{
        const name=o.userData.name||o.name
        if(!/^(SPAWN|LANTERN_|LAMP_|FX_|BELL_|RIDE_|NPC_)/.test(name)) return
        const pos=o.getWorldPosition(new T.Vector3())
        const heading=o.getWorldDirection(new T.Vector3())
        place.marks.push({...o.userData,name,pos,yaw:Math.atan2(heading.x,heading.z)})
      })
      place.root=scene
    } catch (e) {console.warn(place.id,e)}
  }))
  return places
}

function lampUniforms(place){
  const lights=place.marks.filter(m=>m.name.startsWith('LAMP_')).slice(0,16)
  const lamps=[],colors=[]
  for(let i=0;i<16;i++){
    const m=lights[i]
    lamps.push(m?new T.Vector4(...m.pos.toArray(),Number(m.reach)||8):new T.Vector4())
    const c=m?.color||m?.colour||'#ffb567'
    colors.push(Array.isArray(c)?new T.Color().fromArray(c):new T.Color(c))
  }
  return {lamps:uniform(lamps),lampColor:uniform(colors),lampCount:uniform(lights.length),awaken:place.awaken}
}

const THAPHAE_ROOF=/^M_(roof_(terracotta|zinc|green)|shop_roof)$/
const THAPHAE_TREE=/^Flora_(rain_tree|frangipani)/

// The export stores a wide luminance range on the corners of very large roof
// triangles. Interpolation turns that useful face shading into long black
// streaks. Work on a non-indexed batch clone and keep one averaged shade per
// triangle, so neighbouring roof faces still differ without a gradient inside.
export function thaphaeRoofGeometry(source){
  const geometry=source.index?source.toNonIndexed():source.clone()
  const color=geometry.attributes.color,position=geometry.attributes.position
  if(!color||!position)return geometry
  const flat=new Float32Array(color.count*3)
  const planes=new Map()
  for(let i=0;i<color.count;i+=3){
    const ax=position.getX(i),ay=position.getY(i),az=position.getZ(i)
    const ux=position.getX(i+1)-ax,uy=position.getY(i+1)-ay,uz=position.getZ(i+1)-az
    const vx=position.getX(i+2)-ax,vy=position.getY(i+2)-ay,vz=position.getZ(i+2)-az
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const length=Math.hypot(nx,ny,nz)||1;nx/=length;ny/=length;nz/=length
    const plane=nx*ax+ny*ay+nz*az,key=`${Math.round(nx*50)},${Math.round(ny*50)},${Math.round(nz*50)},${Math.round(plane*20)}`
    let group=planes.get(key)
    if(!group)planes.set(key,group={triangles:[],r:0,g:0,b:0,n:0})
    group.triangles.push(i)
    for(let j=0;j<3;j++){group.r+=color.getX(i+j);group.g+=color.getY(i+j);group.b+=color.getZ(i+j);group.n++}
  }
  for(const group of planes.values()){
    const r=group.r/group.n,g=group.g/group.n,b=group.b/group.n
    for(const i of group.triangles)for(let j=0;j<3;j++){flat[(i+j)*3]=r;flat[(i+j)*3+1]=g;flat[(i+j)*3+2]=b}
  }
  geometry.setAttribute('color',new T.BufferAttribute(flat,3))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function addLeaflet(position,normal,color,center,size,angle,tilt,tint){
  const dx=Math.cos(angle),dz=Math.sin(angle),px=-dz,pz=dx
  const base=[center[0]-dx*size*.42,center[1]-tilt*size*.32,center[2]-dz*size*.42]
  const tip=[center[0]+dx*size*.76,center[1]+tilt*size*.58,center[2]+dz*size*.76]
  const left=[center[0]+px*size*.34,center[1]+tilt*size*.08,center[2]+pz*size*.34]
  const right=[center[0]-px*size*.34,center[1]+tilt*size*.08,center[2]-pz*size*.34]
  const corners=[base,left,tip,right]
  const ax=left[0]-base[0],ay=left[1]-base[1],az=left[2]-base[2]
  const bx=tip[0]-base[0],by=tip[1]-base[1],bz=tip[2]-base[2]
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,length=Math.hypot(nx,ny,nz)||1
  for(const id of [0,1,2,0,2,3]){position.push(...corners[id]);normal.push(nx/length,ny/length,nz/length);color.push(...tint)}
}

// Add foliage to the cloned batch geometry. Four pointed, tilted leaflets
// at each sampled crown point read as a cluster from the welcome flight and
// from kitten height. They remain in the source LEAF draw call and material.
export function thaphaeLeafGeometry(source,name,materialName){
  const geometry=source.index?source.toNonIndexed():source.clone()
  const p=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color
  if(!p||!n||!c)return geometry
  const position=[],normal=[],color=[]
  for(let i=0;i<p.count;i++){position.push(p.getX(i),p.getY(i),p.getZ(i));normal.push(n.getX(i),n.getY(i),n.getZ(i));color.push(.033+c.getX(i),.087+c.getY(i),.012+c.getZ(i))}
  const rain=/rain_tree/.test(name),sun=/_sun$/.test(materialName)
  const clusters=rain?(sun?134:218):(sun?51:82),size=rain?.385:.215
  const bright=sun?[.34,.42,.16]:[.12,.25,.10],shade=sun?[.19,.29,.105]:[.075,.17,.065]
  for(let i=0;i<clusters;i++){
    const at=Math.min(p.count-1,Math.floor((i+.5)*p.count/clusters)),center=[p.getX(at),p.getY(at),p.getZ(at)]
    const angle=i*2.399963+center[0]*.17+center[2]*.11
    for(let leaf=0;leaf<4;leaf++){
      const a=angle+leaf*2.399963,spread=size*(.45+.22*(leaf%2)),leafCenter=[center[0]+Math.cos(a)*spread,center[1]+size*(leaf%3-.6)*.18,center[2]+Math.sin(a)*spread]
      addLeaflet(position,normal,color,leafCenter,size*(.82+.09*(leaf%3)),a,.48+.17*((i+leaf)%3),((i+leaf)&1)?bright:shade)
    }
  }
  const lush=new T.BufferGeometry()
  lush.setAttribute('position',new T.Float32BufferAttribute(position,3))
  lush.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  lush.setAttribute('color',new T.Float32BufferAttribute(color,3))
  lush.computeBoundingSphere()
  return lush
}

// Walking Street exports every puddle as one irregular 64-point polygon at a
// unique height. Rebuild those polygons as explicit radial fans so the water
// shader can address centre and rim without guessing from triangulation.
export function puddleEdgeGeometry(source){
  const position=source.attributes.position,color=source.attributes.color
  if(!position||!color)return source.clone()
  const groups=new Map()
  for(let i=0;i<position.count;i++){
    const key=Math.round(position.getY(i)*1e7)
    let group=groups.get(key);if(!group)groups.set(key,(group=[]));group.push(i)
  }
  const positions=[],colors=[],edges=[],indices=[]
  for(const rim of groups.values()){
    if(rim.length<3)continue
    let cx=0,cy=0,cz=0,cr=0,cg=0,cb=0
    for(const i of rim){cx+=position.getX(i);cy+=position.getY(i);cz+=position.getZ(i);cr+=color.getX(i);cg+=color.getY(i);cb+=color.getZ(i)}
    cx/=rim.length;cy/=rim.length;cz/=rim.length;cr/=rim.length;cg/=rim.length;cb/=rim.length
    rim.sort((a,b)=>Math.atan2(position.getZ(a)-cz,position.getX(a)-cx)-Math.atan2(position.getZ(b)-cz,position.getX(b)-cx))
    const centre=positions.length/3
    positions.push(cx,cy,cz);colors.push(cr,cg,cb);edges.push(0)
    const first=positions.length/3
    for(const i of rim){positions.push(position.getX(i),position.getY(i),position.getZ(i));colors.push(color.getX(i),color.getY(i),color.getZ(i));edges.push(1)}
    for(let i=0;i<rim.length;i++)indices.push(centre,first+(i+1)%rim.length,first+i)
  }
  const fan=new T.BufferGeometry()
  fan.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  fan.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  fan.setAttribute('puddleEdge',new T.Float32BufferAttribute(edges,1))
  fan.setIndex(indices)
  fan.computeVertexNormals()
  fan.computeBoundingSphere()
  return fan
}

export function batch(place,surface){
  const byGeometry=new Map(), materials=new Map(), lights=lampUniforms(place)
  place.lights=lights
  place.root.traverse(o=>{
    if(!o.isMesh || o.name.startsWith('COL_') || o.userData.collisionVisible) return
    const key=o.geometry.uuid+' '+o.material.uuid
    if(!byGeometry.has(key)) byGeometry.set(key,[])
    byGeometry.get(key).push(o)
  })
  for(const list of byGeometry.values()){
    const {geometry:sourceGeometry,material}=list[0]
    let geometry=sourceGeometry
    if(place.id==='thaphae'){
      if(THAPHAE_ROOF.test(material.name))geometry=thaphaeRoofGeometry(sourceGeometry)
      else if(/^LEAF_flora_(sun|dark)$/.test(material.name)&&list.some(o=>THAPHAE_TREE.test(o.name)))
        geometry=thaphaeLeafGeometry(sourceGeometry,list[0].name,material.name)
    } else if(place.id==='street'&&material.name==='WATER_rain')geometry=puddleEdgeGeometry(sourceGeometry)
    // Each linked shade has its own local vertical bounds, independent of
    // hanging height, object scale, or where the site sits in the city.
    if(/^GLOW_(khom|lantern_)/.test(material.name)){
      geometry.computeBoundingBox()
      const {min,max}=geometry.boundingBox
      const h=new Float32Array(geometry.attributes.position.count)
      for(let i=0;i<h.length;i++)h[i]=(geometry.attributes.position.getY(i)-min.y)/(max.y-min.y||1)
      geometry.setAttribute('paperHeight',new T.BufferAttribute(h,1))
    }
    if(!materials.has(material)){
      const mat=surface(material.name.split('_')[0],material,lights)
      mat.name=material.name
      if(!geometry.hasAttribute('color')) mat.defaultAttributeValues={color:mat.uniforms.tint.value.toArray()}
      materials.set(material,mat)
    }
    const shader=materials.get(material)
    if(list.length===1) {
      const mesh=new T.Mesh(geometry,shader)
      mesh.applyMatrix4(list[0].matrixWorld)
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      mesh.userData.featureSize=geometry.boundingSphere.radius*mesh.scale.length()
      place.group.add(mesh)
    } else {
      const mesh=new T.InstancedMesh(geometry,shader,list.length)
      list.forEach((o,i)=>mesh.setMatrixAt(i,o.matrixWorld))
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      mesh.userData.featureSize=geometry.boundingSphere.radius*list[0].scale.length()
      place.group.add(mesh)
    }
  }
}

// The street lamps came without a collider. One thin post each, and nobody stands inside a lamp any more.
export function lampPosts(root){
  root.updateWorldMatrix(true,true)
  const home=root.matrixWorld.clone().invert(),parts=[]
  root.traverse(o=>{
    if(/^street_lamp/.test(o.name)&&!/^street_lamp/.test(o.parent?.name??''))
      parts.push(new T.CylinderGeometry(.1,.18,2.6,8).translate(0,1.3,0).applyMatrix4(o.matrixWorld).applyMatrix4(home))
  })
  if(!parts.length)return null
  const mesh=new T.Mesh(mergeGeometries(parts))
  mesh.name='COL_WALL_POSTS'
  root.add(mesh)
  return mesh
}

// A camera looks through the walls of a stall. A truck or a tuk-tuk of the scenery is no longer than one, but closed: from
// inside, its benches fill the picture. So its wall keeps the camera out.
export function parkedCars(root){
  const car=/^(red_truck|tuk_tuk)/,walls=[],cars=[]
  root.updateWorldMatrix(true,true)
  root.traverse(o=>{
    if(o.isMesh&&o.name.startsWith('COL_WALL'))walls.push([o,new T.Box3().setFromObject(o)])
    else if(car.test(o.name)&&!car.test(o.parent?.name??''))cars.push(new T.Box3().setFromObject(o).getCenter(new T.Vector3()))
  })
  for(const [mesh,box] of walls)if(cars.some(c=>box.containsPoint(c)))mesh.userData.solid=true
}

// A red truck may wait beside an arriving kitten, but not behind it, where the camera stands. There it pulls over to the
// left edge of the road, as one does in Thailand.
export function pullOver(stop,spawn,yaw){
  const dx=stop.x-spawn.x,dz=stop.z-spawn.z,sin=Math.sin(yaw),cos=Math.cos(yaw)
  const ahead=dx*sin+dz*cos,right=dz*sin-dx*cos
  if(ahead>.5||ahead<-8.5||Math.abs(right)>2.6)return stop
  return {...stop,x:spawn.x-3.2*sin+4*cos,z:spawn.z-3.2*cos-4*sin}
}
const TRUCK=new T.BoxGeometry(1.86,2.2,5.1).translate(0,1.1,0)

export function mountPlaces(places,scene,collision,surface){
  const stops={},solid=new T.Group()
  for(const p of places) {
    p.group.name=p.id
    scene.add(p.group)
    const spawn=p.marks.find(m=>m.name==='SPAWN')
    p.spawn=spawn?.pos.clone()||p.pos.clone()
    if(p.root){
      lampPosts(p.root)
      parkedCars(p.root)
      collision.addScene(p.root)
      batch(p,surface)
    } else {
      const ring=new T.Mesh(new T.TorusGeometry(3,.048,6,96),new T.MeshBasicMaterial({color:new T.Color(4,1.7,.35)}))
      ring.rotation.x=Math.PI/2
      ring.position.copy(p.pos)
      ring.position.y+=.13
      p.group.add(ring)
      p.ring=ring
      if(p.id==='thaphae') p.spawn.set(800,.08,60)
    }
    const stop=p.marks.find(m=>m.name==='RIDE_1')
    const v=stop?.pos || p.spawn.clone().add(new T.Vector3(-3.6,0,7.8))
    const wait=pullOver({id:p.id,roadCenter:false,x:v.x,y:v.y,z:v.z,yaw:stop?.yaw||Math.PI},p.spawn,spawn?.yaw??-Math.PI/2)
    p.stop=stops[p.id]=wait
    const truck=new T.Mesh(TRUCK)
    truck.name='COL_WALL_TRUCK'
    truck.position.set(wait.x,wait.y,wait.z);truck.rotation.y=wait.yaw
    solid.add(truck)
  }
  collision.addScene(solid)
  return stops
}
