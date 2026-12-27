// The whole city without a picture: streets, houses, water, the walls and floors of the six modelled places, and the traffic. For the
// tests, for the tool that makes city/places.json, and for the robot that walks and drives to every place (guide-check.js).
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {readBuildings} from './buildings.js'
import {CollisionWorld} from './collision.js'
import {cityRect,elevation,geography,reserved} from './geography.js'
import {lampPosts,mountPlaces,parkedCars} from './places.js'
import {footpath,solids} from './oldtown.js'
import {templeSolids} from './temples.js'
import {postIndex} from './posts.js'
import {SCENERY} from './scenery.js'
import {site} from './airport.js'
import {finish} from './airport-ground.js'
import {makeAirportBuildings} from './airport-houses.js'

const ROOT=new URL('../',import.meta.url)
export const file=name=>readFileSync(new URL(name,ROOT))
export const read=name=>JSON.parse(file(name))
export const plain=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)

// Only names, places and colliders of a model. Its pictures and the rest of its shapes stay in the file.
export function skeleton(name){
  const b=file(name),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n)),body=b.subarray(28+n),root=new T.Group()
  const array=i=>{
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],Kind={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    const from=body.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),wide=size*Kind.BYTES_PER_ELEMENT
    if(!v.byteStride||v.byteStride===wide)return new Kind(body.buffer.slice(from,from+a.count*wide))
    const out=new Kind(a.count*size);for(let k=0;k<a.count;k++)out.set(new Kind(body.buffer.slice(from+k*v.byteStride,from+k*v.byteStride+wide)),k*size)
    return out
  }
  const objects=g.nodes.map(o=>{
    const name=(o.name??'').replace(/\s/g,'_').replace(/[\[\].:\/]/g,''),solid=/^COL_/.test(name)&&o.mesh!==undefined
    let x
    if(solid){
      const {primitives}=g.meshes[o.mesh],shape=new T.BufferGeometry(),p=primitives[0]
      shape.setAttribute('position',new T.BufferAttribute(array(p.attributes.POSITION),3));if(p.indices!==undefined)shape.setIndex(new T.BufferAttribute(array(p.indices),1))
      x=new T.Mesh(shape)
    }else x=new T.Object3D()
    x.name=name;Object.assign(x.userData,o.extras)
    if(o.matrix){x.applyMatrix4(new T.Matrix4().fromArray(o.matrix))}
    if(o.translation)x.position.fromArray(o.translation);if(o.rotation)x.quaternion.fromArray(o.rotation);if(o.scale)x.scale.fromArray(o.scale)
    return x
  })
  g.nodes.forEach((o,i)=>{for(const c of o.children??[])objects[i].add(objects[c])})
  for(const i of g.scenes[g.scene??0].nodes)root.add(objects[i])
  return root
}

export function bareCity({models=true}={}){
  const world=read('world.json'),city=read('city/city.json'),scene=new T.Scene()
  city.roads.push(...site.roads)
  const places=Object.entries(world).map(([id,data])=>{
    const p={...data,id,rect:cityRect(data),marks:[],root:null,group:new T.Group(),pos:new T.Vector3(data.at[0],data.ground,data.at[1]),awaken:{value:0},count:0}
    if(!models)return p
    const root=skeleton(data.glb);root.position.copy(p.pos);root.updateMatrixWorld(true)
    root.traverse(o=>{
      if(!/^(SPAWN|LANTERN_|LAMP_|FX_|BELL_|RIDE_|NPC_)/.test(o.name))return
      const heading=o.getWorldDirection(new T.Vector3());p.marks.push({...o.userData,name:o.name,pos:o.getWorldPosition(new T.Vector3()),yaw:Math.atan2(heading.x,heading.z)})
    })
    p.root=root
    return p
  })
  const hill=elevation(read('city/hill.json'),new Int16Array(plain(file('city/hill.bin')))),geo=geography(city,read('city/coast.json'),hill,reserved(places.filter(p=>p.root)))
  const outlines=readBuildings(plain(file('city/buildings.bin'))),town=read('city/oldtown.json'),raised=footpath(town)
  // As in main.js: footpaths a kerb higher, what is left of the town wall, garden walls, and the temples.
  const collision=new CollisionWorld({...geo,heightAt:(x,z)=>geo.groundAt(x,z)+raised(x,z)}).addBuildingOutlines(outlines,{insideCut:(x,z)=>geo.insideCut(x,z)||site.covers(x,z)}).addOutlines(solids(town))
    .addOutlines(templeSolids(read('city/temples.json'),read('city/lanna/lanna.json').models).filter(o=>!geo.insideCut(o.polygon[0].x,o.polygon[0].z)))
  const stops=mountPlaces(places,scene,collision,null)
  // What comes when somebody is near is there from the beginning.
  if(models)for(const s of SCENERY)if(!s.scan){const root=skeleton(s.url.slice(2));root.position.set(s.at[0],geo.groundAt(...s.at)+.02,s.at[1]);root.updateMatrixWorld(true);lampPosts(root);parkedCars(root);collision.removeOutlines(s.rect);collision.addScene(root)}
  if(models){
    const {solid}=finish(makeAirportBuildings(read('city/airport.json'),new T.MeshLambertMaterial())),start=[0],xz=[];for(const [p] of solid){for(const q of p)xz.push(q[0],q[1]);start.push(xz.length/2)}
    collision.addBuildingOutlines({n:solid.length,start,xz,height:solid.map(s=>s[1])},{insideCut:()=>false})
  }
  const posts=postIndex([...town.trees.map(([x,z])=>[x,z,.34]),...town.lamps.map(([x,z])=>[x,z,.1])])
  return {world,city,town,scene,places,geo,outlines,collision,posts,stops,place:id=>places.find(p=>p.id===id)}
}
export async function bareTraffic(bare,count=1500){
  const {createTraffic}=await import('./traffic.js')
  const {scene,geo,city,world,stops,collision}=bare,warn=console.warn
  const traffic=await createTraffic(scene,{...geo,city,world,stops,collision,count,lite:count<=600,fetchImpl:async()=>new Response(file('city/engine.wasm'),{headers:{'content-type':'application/wasm'}})})
  console.warn=warn
  collision.movers=traffic.bodies
  return traffic
}
