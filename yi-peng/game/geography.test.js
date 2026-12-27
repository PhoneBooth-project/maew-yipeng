import {expect,test} from 'bun:test'
import {beach,cityRect,contains,elevation,geography,shoreline} from './geography.js'
import world from '../world.json'
import hill from '../city/hill.json'
import coast from '../city/coast.json'
import city from '../city/city.json'
import {readFileSync} from 'node:fs'
const data=readFileSync(new URL('../city/hill.bin',import.meta.url))
const height=elevation(hill,new Int16Array(data.buffer,data.byteOffset,data.length/2))

test('north in a Blender plan becomes decreasing city Z, including asymmetric cuts',()=>{
  expect(cityRect(world.doisuthep)).toEqual([-6990,-1920,-6660,-1720])
  expect(cityRect(world.sea)).toEqual([-2510,4240,-2210,4540])
  expect(contains(cityRect(world.chediluang),219,148)).toBeTrue()
  expect(contains(cityRect(world.chediluang),221,148)).toBeFalse()
})
test('40m grid is bilinear in decimetres and agrees with the temple',()=>{
  expect(height(0,0)).toBe(0)
  expect(height(...world.doisuthep.at)).toBeCloseTo(world.doisuthep.ground,1)
  const f=elevation({nx:2,nz:2,x0:10,z0:-10,step:40,unit:.1},[0,10,20,30])
  expect(f(30,10)).toBeCloseTo(1.5)
  expect(f(-5,50)).toBe(2)
})
test('land has positive distance and the beach meets the waterline',()=>{
  const d=shoreline(coast.land)
  expect(d(0,0)).toBePositive()
  expect(d(...coast.land[50])).toBeCloseTo(0)
  expect(d(0,9000)).toBeNegative()
  expect([18,0,-14].map(beach)).toEqual([0,-2,-3.6])
})
test('cuts only apply to loaded scenes and bridges cross water',()=>{
  const f=geography({...city, water:[[[0,0],[40,0],[40,40],[0,40]]],roads:[{k:'primary',p:[[-3,10],[50,10]]}]},coast,height,[[1,1,3,3]])
  expect(f.isWater(2,2)).toBeFalse()
  // A primary road has a five metre half-width, matching the rendered deck.
  expect(f.isWater(5,4.99)).toBeTrue()
  expect(f.isWater(5,5)).toBeFalse()
  expect(f.onRoad(5,4.6,.5)).toBeTrue()
  expect(f.nearbyStreets(5,5,90).size).toBe(1)
  expect(f.isWater(20,10)).toBeFalse()
  expect(f.isWater(0,8000)).toBeTrue()
})
