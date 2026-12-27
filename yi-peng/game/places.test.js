import {test,expect} from 'bun:test'
import {readFileSync,existsSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {CollisionWorld} from './collision.js'
import {cityRect,contains} from './geography.js'
import {batch,json,puddleEdgeGeometry,thaphaeLeafGeometry,thaphaeRoofGeometry} from './places.js'
import world from '../world.json'
import words from './texts.th.json'
import app from './app.json'

test('the kitten is called แหมว everywhere, and a line can never end inside that word',async()=>{
  const files=['game/texts.th.json','game/app.json','game/index.html','postcards/cards.th.json','trailer/titles.typ','game/README.md'].map(name=>readFileSync(new URL('../'+name,import.meta.url),'utf8'))
  for(const text of files)expect(text.replaceAll('แหมว','')).not.toContain('แมว')
  expect(words.title).toBe('ยี่เป็ง แหมวน้อยเชียงใหม่');expect(app.name).toBe(words.title)
  const real=globalThis.fetch
  globalThis.fetch=async()=>new Response(JSON.stringify({title:words.title,other:'ยายสาย'}))
  try{
    const shown=await json('./game/texts.th.json')
    expect(shown.title).toBe('ยี่เป็ง แ\u2060ห\u2060ม\u2060วน้อยเชียงใหม่');expect(shown.title.replaceAll('\u2060','')).toBe(words.title);expect(shown.other).toBe('ยายสาย')
  }finally{globalThis.fetch=real}
})

function geometryWithColors(values){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, 1,0,0, 1,0,1,
    0,0,0, 1,0,1, 0,0,1,
  ],3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(Array(6).fill([0,1,0]).flat(),3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(values.flat(),3))
  return geometry
}

test('Tha Phae roof batches keep face shading without interpolated streaks',()=>{
  const source=geometryWithColors([
    [.03,.02,.01],[.42,.11,.04],[.12,.05,.02],
    [.34,.32,.29],[.12,.11,.1],[.24,.22,.2],
  ])
  source.attributes.position.setY(4,1)
  const original=Array.from(source.attributes.color.array),roof=thaphaeRoofGeometry(source),color=roof.attributes.color
  expect(roof).not.toBe(source)
  expect(Array.from(source.attributes.color.array)).toEqual(original)
  for(let triangle=0;triangle<2;triangle++){
    const first=triangle*3
    for(let i=1;i<3;i++)expect([color.getX(first+i),color.getY(first+i),color.getZ(first+i)]).toEqual([color.getX(first),color.getY(first),color.getZ(first)])
  }
  expect(color.getX(0)).not.toBe(color.getX(3))
})

test('Tha Phae tree batches add two-tone tilted clusters inside the leaf draw call',()=>{
  const source=geometryWithColors(Array(6).fill([.08,.25,.04])),before=source.attributes.position.count
  const lush=thaphaeLeafGeometry(source,'Flora_rain_tree_2','LEAF_flora_sun')
  expect(lush.attributes.position.count).toBeGreaterThan(before)
  expect(source.attributes.position.count).toBe(before)
  const colors=new Set(),normal=lush.attributes.normal,color=lush.attributes.color
  let tilted=0
  for(let i=before;i<color.count;i++){
    colors.add(`${color.getX(i).toFixed(2)},${color.getY(i).toFixed(2)},${color.getZ(i).toFixed(2)}`)
    if(Math.abs(normal.getY(i))>.2&&Math.abs(normal.getY(i))<.95)tilted++
  }
  expect(colors.size).toBe(2)
  expect(tilted).toBeGreaterThan(0)
  let longest=0,position=lush.attributes.position
  for(let i=before;i<position.count;i+=3)for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){
    longest=Math.max(longest,Math.hypot(position.getX(a)-position.getX(b),position.getY(a)-position.getY(b),position.getZ(a)-position.getZ(b)))
  }
  expect(longest).toBeLessThan(.55)
  expect([...colors].some(value=>value.startsWith('0.34,0.42'))).toBeTrue()
  const root=new T.Group(),mesh=new T.Mesh(source,new T.MeshBasicMaterial({vertexColors:true}))
  mesh.name='Flora_rain_tree_2';mesh.material.name='LEAF_flora_sun';root.add(mesh);root.updateMatrixWorld(true)
  const place={id:'thaphae',root,group:new T.Group(),marks:[],awaken:{value:0}}
  batch(place,()=>new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  expect(place.group.children).toHaveLength(1)
  expect(place.group.children[0].geometry.attributes.position.count).toBeGreaterThan(before)
})

test('all 143 Walking Street puddles become one centre-to-rim scalar fan draw',async()=>{
  const data=readFileSync(new URL('../zones/street/street.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  let rain
  scene.traverse(o=>{if(o.isMesh&&o.material.name==='WATER_rain')rain=o})
  expect(rain).toBeDefined()
  const original=rain.geometry,fan=puddleEdgeGeometry(original),edge=fan.attributes.puddleEdge
  expect(original.getAttribute('puddleEdge')).toBeUndefined()
  expect(edge.count).toBe(fan.attributes.position.count)
  let centres=0,rims=0
  const perHeight=new Map(),sourceRim=new Set(),fanRim=new Set()
  const key=(position,color,i)=>`${position.getX(i).toFixed(6)},${position.getY(i).toFixed(7)},${position.getZ(i).toFixed(6)}:${color.getX(i).toFixed(6)},${color.getY(i).toFixed(6)},${color.getZ(i).toFixed(6)}`
  for(let i=0;i<original.attributes.position.count;i++)sourceRim.add(key(original.attributes.position,original.attributes.color,i))
  for(let i=0;i<edge.count;i++){
    const height=fan.attributes.position.getY(i).toFixed(7);perHeight.set(height,(perHeight.get(height)||0)+1)
    if(edge.getX(i)===0)centres++
    else {rims++;fanRim.add(key(fan.attributes.position,fan.attributes.color,i))}
  }
  expect(centres).toBe(143)
  expect(rims).toBe(143*64)
  expect([...perHeight.values()].every(count=>count===65)).toBeTrue()
  expect(fanRim).toEqual(sourceRim)
  expect(fan.index.count).toBe(143*64*3)
  let normalY=0
  for(let i=0;i<fan.attributes.normal.count;i++)normalY+=fan.attributes.normal.getY(i)
  expect(normalY/fan.attributes.normal.count).toBeGreaterThan(.99)
  scene.updateMatrixWorld(true)
  const place={id:'street',root:scene,group:new T.Group(),marks:[],awaken:{value:0}}
  batch(place,(kind,material)=>{const copy=new T.MeshBasicMaterial({vertexColors:true});copy.name=material.name;return copy})
  const draws=place.group.children.filter(o=>o.material.name==='WATER_rain')
  expect(draws).toHaveLength(1)
  expect(draws[0].geometry.attributes.puddleEdge).toBeDefined()
})

// Runs against whatever site workers have published, with the same validation
// gate as the browser. No files are written and no renderer is needed.
for(const [id,site] of Object.entries(world)) {
  const path=new URL('../zones/'+id+'/zone.json',import.meta.url)
  if(!existsSync(path)||JSON.parse(readFileSync(path,'utf8')).broken?.length)continue
  test(id+' GLB has a supported spawn and five reachable-height marks',async()=>{
    const data=readFileSync(new URL('../'+site.glb,import.meta.url))
    const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
    scene.position.set(site.at[0],site.ground,site.at[1])
    scene.updateMatrixWorld(true)
    const rect=cityRect(site)
    // Two places inside the moat stand on the ground of the town.
    const shared=Boolean(site.own),collision=new CollisionWorld({insideCut:(x,z)=>contains(rect,x,z),ownFloor:(x,z)=>!shared&&contains(rect,x,z)}).addScene(scene)
    expect(collision.floorMeshes.length).toBeGreaterThan(0)
    for(const name of ['SPAWN','LANTERN_1','LANTERN_2','LANTERN_3','LANTERN_4','LANTERN_5']){
      const mark=scene.getObjectByName(name)
      expect(mark,name).toBeDefined()
      const {x,y,z}=mark.getWorldPosition(new T.Vector3())
      expect(contains(rect,x,z),name).toBeTrue()
      const floor=collision.floorHeight(x,z,y+1.5)
      expect(floor?.scene||shared,name).toBeTrue()
      expect(y-floor.y,name).toBeLessThanOrEqual(4)
    }
  })
}

test('a street lamp is solid, on its own spot and in its own size',async()=>{
  const {Group,Vector3}=await import('three'),{CollisionWorld}=await import('./collision.js'),{lampPosts}=await import('./places.js')
  const root=new Group(),lamp=new Group(),glass=new Group()
  root.position.set(100,5,-40);root.rotation.y=.7
  lamp.name='street_lamp.003';glass.name='street_lamp_1'
  lamp.position.set(3,0,2);lamp.scale.setScalar(.8);lamp.add(glass);root.add(lamp)
  const world=new CollisionWorld({heightAt:()=>5})
  expect(lampPosts(root).geometry.index.count).toBe(96)
  world.addScene(root)
  const at=lamp.getWorldPosition(new Vector3()),from=at.clone().add(new Vector3(-1,0,0))
  const got=world.resolve(from,new Vector3(2,0,0),.27,.9,.55).position
  // It slides round the post.
  expect(Math.hypot(got.x-at.x,got.z-at.z)).toBeGreaterThan(.33)
  expect(got.x).toBeLessThan(at.x)
  expect(lampPosts(new Group())).toBeNull()
})

test('no camera gets into a truck or a tuk-tuk of the scenery',async()=>{
  const {parkedCars}=await import('./places.js')
  let cars=0
  for(const [id,site] of Object.entries(world)){
    const path=new URL('../'+site.glb,import.meta.url)
    if(!existsSync(path))continue
    const data=readFileSync(path),{scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
    scene.position.set(site.at[0],site.ground,site.at[1]);scene.updateMatrixWorld(true)
    parkedCars(scene)
    const collision=new CollisionWorld().addScene(scene)
    scene.traverse(o=>{
      if(!/^(red_truck|tuk_tuk)/.test(o.name)||/^(red_truck|tuk_tuk)/.test(o.parent?.name??''))return
      cars++
      const middle=new T.Box3().setFromObject(o).getCenter(new T.Vector3())
      for(let i=0;i<8;i++){
        const from=middle.clone().add(new T.Vector3(Math.sin(i*Math.PI/4)*3.4,.1,Math.cos(i*Math.PI/4)*3.4))
        expect(collision.clipCamera(from,middle,.2,true).distanceTo(middle),id+' '+o.name).toBeGreaterThan(.6)
      }
    })
  }
  expect(cars).toBeGreaterThan(4)
})

test('a waiting truck never stands where the camera of the arriving kitten is',async()=>{
  const {pullOver}=await import('./places.js')
  const spawn={x:458.8,z:35.61},yaw=-Math.PI/2
  // Four metres behind a kitten that looks west: over to the south edge, its left.
  const moved=pullOver({x:462.8,z:35.9,yaw,id:'street'},spawn,yaw)
  expect(moved.x).toBeCloseTo(462,1);expect(moved.z).toBeCloseTo(39.61,1);expect(moved.id).toBe('street')
  for(const stop of [{x:458.8+1.7,z:35.61-3.4},{x:458.8-111,z:35.6},{x:458.8+34,z:35.6}])expect(pullOver(stop,spawn,yaw)).toBe(stop)
})
