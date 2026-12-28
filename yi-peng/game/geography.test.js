import {expect,test} from 'bun:test'
import {reserved,beach,cityRect,contains,elevation,geography,shoreline} from './geography.js'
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
test('between the points of the 40 m grid lie two triangles, in decimetres, and the temple stands on them',()=>{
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
  const f=geography({...city, water:[[[0,0],[40,0],[40,40],[0,40]]],roads:[{k:'primary',p:[[-3,10],[50,10]]}]},coast,height,{cuts:[[1,1,3,3]]})
  expect(f.isWater(2,2)).toBeFalse()
  // A primary road has a five metre half-width, matching the rendered deck.
  expect(f.isWater(5,4.99)).toBeTrue()
  expect(f.isWater(5,5)).toBeFalse()
  expect(f.onRoad(5,4.6,.5)).toBeTrue()
  expect(f.nearbyStreets(5,5,90).size).toBe(1)
  expect(f.isWater(20,10)).toBeFalse()
  expect(f.isWater(0,8000)).toBeTrue()
})

test('a place that shares the ground of the town keeps only its own pieces',()=>{
  const r=reserved([{at:[100,50],cut:[-20,-10,20,10]},{at:[0,0],cut:[-60,-60,60,60],own:[[-5,-4,5,8]],busy:[[-50,10],[50,10]],busy_width:6}])
  expect(r.cuts).toEqual([[80,40,120,60]]);expect(r.own).toEqual([[-5,-8,5,4]])
  const f=geography({...city,water:[],roads:[]},coast,height,r)
  // The ground is the town's except in the first place; houses keep away from both; posts keep out of the street with the stalls too.
  expect([f.ownFloor(100,50),f.ownFloor(0,0),f.ownFloor(30,30)]).toEqual([true,false,false])
  expect([f.insideCut(100,50),f.insideCut(0,0),f.insideCut(30,30)]).toEqual([true,true,false])
  expect([f.crowded(30,14),f.crowded(30,17),f.crowded(0,0)]).toEqual([true,false,true])
})
