import {test,expect} from 'bun:test'
import {Group,Vector3,Scene} from 'three'
import {candleNiche,lampBounce} from './warmth.js'

test('night picks the nearest lamp and the release warms the coat without shadows',()=>{
  const scene=new Scene(),pos=new Vector3()
  const places=[{marks:[{name:'LAMP_1',pos:new Vector3(0,6,0)},
    {name:'LAMP_2',pos:new Vector3(2,3,0)},{name:'BELL_1',pos}]}]
  const update=lampBounce(scene,places)
  update(pos,1,false,0,1)
  const light=scene.children[0],normal=light.intensity
  expect(light.castShadow).toBe(false)
  expect(light.position.x).toBeCloseTo(1.38)
  expect(normal).toBeGreaterThan(0)
  update(pos,1,true,0,1)
  expect(light.intensity).toBeGreaterThan(normal)
  update(pos,0,false,1,1)
  expect(light.intensity).toBe(0)
  update(new Vector3(100,0,0),1,false,2,1)
  expect(light.intensity).toBe(0)
  expect(candleNiche({root:null})).toBeUndefined()
  const niche=candleNiche({root:true,group:new Group()})
  expect(niche.geometry.attributes.position.count).toBeGreaterThan(0)
})

test('the market pavement receives nearby paper light between exported lamps',async()=>{
  const {marketPools}=await import('./warmth.js')
  const {Vector4,Color}=await import('three')
  const lights={lamps:{value:Array.from({length:16},()=>new Vector4())},
    lampColor:{value:Array.from({length:16},()=>new Color())},lampCount:{value:0}}
  const street={lights,marks:[],pos:new Vector3(343,0,24),rect:[215,-24,471,72]}
  const update=marketPools(street,(p,center,tint)=>{
    center.set(p.x,3.4,31)
    tint.set(0xffb05a)
    return .87
  })
  for(const x of [409,405,401,397]){
    update(new Vector3(x,1,31),1)
    expect(lights.lampCount.value).toBe(16)
    const p=lights.lamps.value[0]
    expect(Math.hypot(p.x-x,p.y,p.z-31)).toBeLessThan(p.w*.55)
    expect(lights.lampColor.value[0].r).toBeGreaterThan(lights.lampColor.value[0].b)
  }
})
