import {describe,expect,test} from 'bun:test'
import {Vector3} from 'three'
import {CollisionWorld} from './collision.js'
import {findWay,lengthOf,stepper,straight,wayRound} from './footing.js'

// A yard with a wall across it, a gap at one end, and a pond.
const houses=list=>{const xz=list.flatMap(([a,b,c,d])=>[a,b,c,b,c,d,a,d]);return {n:list.length,start:new Uint32Array(list.map((_,i)=>i*4).concat(list.length*4)),xz:new Float32Array(xz),height:new Float32Array(list.length).fill(4)}}
const yard=(list=[[-10,4,6,5]],wet=()=>false)=>new CollisionWorld({isWater:wet}).addBuildingOutlines(houses(list))

describe('a few steps on foot',()=>{
  test('a step is tried out in small pieces: through a thin wall there is none, along it there is',()=>{
    const step=stepper(yard([[-10,4,6,4.1]]));expect(step(0,0,3.7,0,.8)).toBeNull();expect(step(0,0,3.5,.6,0)).toBe(0)
    expect(straight(step,{x:0,y:0,z:0},{x:0,z:9})).toBeNull();expect(straight(step,{x:0,y:0,z:0},{x:16,z:9})).toBe(0)
  })
  test('round the end of a wall, not through it, and the corners are cut where one can',()=>{
    const world=yard(),way=findWay(world,{x:0,y:0,z:0},{x:0,z:9});expect(way.length).toBeGreaterThan(2);expect(way.length).toBeLessThan(9)
    expect(Math.max(...way.map(p=>p.x))).toBeGreaterThan(6.1);expect(lengthOf(way)).toBeLessThan(21)
    const step=stepper(world);for(let i=1;i<way.length;i++)expect(straight(step,way[i-1],way[i])).not.toBeNull()
  })
  test('it keeps a step away from water and says when there is no way at all',()=>{
    const pond=(x,z)=>Math.hypot(x-4,z)<2,way=findWay(yard([],pond),{x:0,y:0,z:0},{x:9,z:0});for(const p of way)expect(Math.hypot(p.x-4,p.z)).toBeGreaterThan(2.25)
    // Four walls all round.
    const cage=yard([[-3,-3,3,-2.8],[-3,2.8,3,3],[-3,-3,-2.8,3],[2.8,-3,3,3]]),s=wayRound(cage,{x:0,y:0,z:0},{x:9,z:0},{reach:20});while(s.run(50)==='busy');expect(s.state).toBe('none')
  })
  test('it works in portions, and what drives counts only when asked',()=>{
    const world=yard([]),car={top:1.6,polygon:[{x:3,z:-9},{x:5,z:-9},{x:5,z:9},{x:3,z:9}]};world.movers=(x,z,r)=>x>3-r&&x<5+r&&Math.abs(z)<9+r?[car]:[]
    expect(lengthOf(findWay(world,{x:0,y:0,z:0},{x:8,z:0}))).toBeLessThan(8.5);expect(lengthOf(findWay(world,{x:0,y:0,z:0},{x:8,z:0},{cars:true}))).toBeGreaterThan(15)
    expect(world.movers).toBeFunction()
    const s=wayRound(world,{x:0,y:0,z:0},(x,z)=>x>30&&z>2,{toward:new Vector3(31,0,3),reach:40});expect(s.run(0)).toBe('busy');while(s.run(5)==='busy');expect(s.path.at(-1).x).toBeGreaterThan(30)
  })
})
