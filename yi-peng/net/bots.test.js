import {expect,test} from 'bun:test'
import {ground,path,walk} from './bots.js'
import world from '../world.json'

for(const place in world)test(place+' visitors walk on the scene floor and pause to greet',async()=>{
  const site=await ground(place),route=path(site,0)
  expect(route.length).toBeGreaterThan(20)
  for(const point of route){
    const floor=site.collision.floorHeight(point.x,point.z,point.y+.4)
    // Inside the moat the ground is the town's.
    expect(floor.scene||Boolean(world[place].own)).toBe(true)
    expect(floor.y).toBeCloseTo(point.y,2)
  }
  expect(walk(route,0,.5).speed).toBe(1.6)
  expect(walk(route,0,3).speed).toBe(0)
  expect(walk(route,8,.1).who).toBe(1)
  expect(walk(route,9,.1).who).toBe(2)
})
