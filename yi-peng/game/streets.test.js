import {expect, test} from 'bun:test'
import {Matrix4, PerspectiveCamera, Scene} from 'three'
import {CollisionWorld} from './collision.js'
import {indexStreets} from './geography.js'
import {onGateRiverRide,streetLife} from './streets.js'

test('kerb objects follow the road edge, leave intersections clear and end at cut boundaries',()=>{
  const routes=[
    {p:[[-120,0],[120,0]],k:'primary',lanes:2},
    {p:[[0,-80],[0,80]],k:'secondary',lanes:2}
  ]
  const geo={...indexStreets(routes),insideCut:x=>x>58,groundAt:()=>0,wet:()=>false}
  const camera=new PerspectiveCamera(),world=new CollisionWorld()
  const street=streetLife(new Scene(),geo,world,false)
  street.update(camera)
  const poles=street.group.getObjectByName('POWER_POLES')
  expect(poles.count).toBeGreaterThan(3)
  expect(street.group.getObjectByName('POWER_LINES').count).toBeGreaterThan(0)
  const matrix=new Matrix4()
  for(const mesh of street.group.children){
    if(mesh.name==='PAVING_EDGE')continue
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const x=matrix.elements[12],z=matrix.elements[14]
      expect(geo.onRoad(x,z)).toBeFalse()
      expect(geo.insideCut(x,z)).toBeFalse()
    }
  }
  camera.position.y=45
  street.update(camera)
  expect(street.group.visible).toBeFalse()
  camera.position.set(500,1,500)
  street.update(camera)
  expect(poles.count).toBe(0)
})

test('gate-to-river frontage gets hedges and a warm fixture on every second utility pole',()=>{
  expect(onGateRiverRide(1200,451)).toBeTrue()
  expect(onGateRiverRide(1200,650)).toBeFalse()
  const routes=[{p:[[900,389],[1120,445]],k:'tertiary',lanes:2}]
  const geo={...indexStreets(routes),insideCut:()=>false,groundAt:()=>0,wet:()=>false}
  const camera=new PerspectiveCamera(),world=new CollisionWorld()
  camera.position.set(1010,2,417)
  const street=streetLife(new Scene(),geo,world,false)
  street.update(camera)
  const poles=street.group.getObjectByName('POWER_POLES')
  const lamps=street.group.getObjectByName('POWER_POLE_LAMPS')
  const hedges=street.group.getObjectByName('RIDE_HEDGES')
  expect(poles.count).toBeGreaterThan(4)
  const pools=street.group.getObjectByName('RIDE_LAMP_POOLS')
  expect(pools.visible).toBe(false)
  street.update(camera,1)
  expect(pools.visible).toBe(true)
  expect(pools.count).toBe(lamps.count)
  expect(pools.material.depthWrite).toBe(false)
  expect(lamps.count).toBeGreaterThan(1)
  expect(lamps.count).toBeLessThanOrEqual(Math.ceil(poles.count/2))
  expect(hedges.count).toBeGreaterThan(3)
  expect(lamps.material.isMeshBasicMaterial).toBeTrue()
})
