import {expect,test} from 'bun:test'
import {cityRect} from './geography.js'
import {seaPlane} from './terrain.js'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Scene,Vector3} from 'three'
import {contactField,dreamFactor,ridgeGeometry,updateDream} from './dream.js'
import {lightScene} from './light.js'
import look from '../lib/look.json'
import world from '../world.json'

const sea={pos:new Vector3(-2360,0,4400),spawn:new Vector3(-2302.6,.04,4245)}
test('fade follows the sea spawn, with no mountains over any real site',()=>{
  const at=d=>dreamFactor({x:sea.spawn.x+d,z:sea.spawn.z},sea.spawn)
  expect([0,350,525,700,701].map(at)).toEqual([1,1,.5,0,0])
  for(const [id,{at:[x,z]}] of Object.entries(world)){
    expect(dreamFactor({x,z},sea.spawn)).toBe(id==='sea'?1:0)
  }
})
test('the far profile frames the setting sun between its peaks',()=>{
  const geo=ridgeGeometry(4),p=geo.attributes.position
  const altitude=u=>{
    const i=Math.round((u+1.42)/2.57*425)+12*426
    return Math.atan2(p.getY(i)+2,Math.hypot(p.getX(i)+12,p.getZ(i)))*180/Math.PI
  }
  expect(altitude(-.36)).toBeLessThan(6)
  expect(altitude(-.70)).toBeGreaterThan(9)
  expect(altitude(-.04)).toBeGreaterThan(9)
  expect(p.getX(12*426)).toBeLessThan(-4900)
})
test('one scene and mirror share five ridges, or three with still water on lite',()=>{
  const scene=new Scene(),light=lightScene(scene,look),camera={position:sea.pos}
  updateDream(scene,light,sea,camera,0,false)
  const group=scene.getObjectByName('Dream sea')
  expect(group.children.filter(c=>c.visible&&c.name.startsWith('Sea ridge'))).toHaveLength(5)
  expect(light.u.swell.value).toBe(1)
  updateDream(scene,light,sea,camera,2,true)
  expect(group.children.filter(c=>c.visible&&c.name.startsWith('Sea ridge'))).toHaveLength(3)
  expect(light.u.swell.value).toBe(0)
  expect(light.u.dawn.value).toBe(1)
  updateDream(scene,light,sea,{position:new Vector3()},0,false)
  expect(group.visible).toBe(false)
  expect(light.u.dream.value).toBe(0)
})

test('foam follows the sea-level intersection of the actual reef, including world transforms',()=>{
  const root=new Group()
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-3,0,1,-3,0,0,-1,0],3))
  const stone=new Mesh(geometry,new MeshBasicMaterial({name:'M_wave_stone_0'}))
  stone.position.set(-16,0,3)
  root.position.copy(sea.pos)
  root.add(stone)
  root.updateMatrixWorld()
  const {data,width}=contactField({...sea,root}).image
  const at=(x,z)=>data[Math.floor((x+86)*16)+Math.floor((z+6)*16)*width]
  expect(at(-16,3)).toBeGreaterThan(220)
  expect(at(-16.25,3.18)).toBeGreaterThan(60)
  expect(at(-16,4)).toBe(0)
  expect(at(-15,3)).toBe(0)
})

test('the open sea meets the exact cut, with its inner overlap below sea level',()=>{
  const bounds=cityRect(world.sea)
  const mesh=seaPlane(bounds)
  const pos=mesh.attributes.position
  expect([pos.getX(4),pos.getZ(4),pos.getX(6),pos.getZ(6)]).toEqual(bounds)
  for(let i=4;i<8;i++){
    expect(pos.getY(i)).toBe(0)
    expect(pos.getY(i+4)).toBeLessThan(0)
  }
  expect(mesh.index.count).toBe(48)
  expect(seaPlane().attributes.position.count).toBe(4)
})
