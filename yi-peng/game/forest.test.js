import {expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {chance,plant,treeShape,woods} from './forest.js'

const geo=(more={})=>({insideCut:()=>false,wet:()=>false,shore:()=>999,groundAt:x=>(-3600-x)*.2,beds:{gap:()=>20,brink:()=>20},...more})
test('the same place always has the same trees, close together where there is forest and none where there is none',()=>{
  const a=plant(-80,3,64,8,{geo:geo(),green:()=>1}),b=plant(-80,3,64,8,{geo:geo(),green:()=>1});expect(a).toEqual(b);expect(a.length).toBeGreaterThan(50);expect(plant(-80,3,64,8,{geo:geo(),green:()=>0})).toEqual([])
  for(const [x,y,z,high,width] of a){expect(x).toBeGreaterThanOrEqual(-5120);expect(x).toBeLessThan(-5056);expect(z).toBeGreaterThanOrEqual(192);expect(z).toBeLessThan(256);expect(y).toBeCloseTo((-3600-x)*.2-.15,5);expect(high).toBeGreaterThan(6);expect(high).toBeLessThan(30);expect(width).toBeLessThan(high)}
})
test('no tree on a road, in a pond, beside a house or in the plain',()=>{
  const road=geo({beds:{gap:x=>Math.abs(x+5090)-5,brink:()=>20}});for(const t of plant(-80,3,64,8,{geo:road,green:()=>1}))expect(Math.abs(t[0]+5090)).toBeGreaterThan(7.6)
  expect(plant(-80,3,64,8,{geo:geo({wet:()=>true}),green:()=>1})).toEqual([]);expect(plant(-80,3,64,8,{geo:geo(),green:()=>1,near:()=>true})).toEqual([]);expect(plant(-10,3,64,8,{geo:geo(),green:()=>1})).toEqual([])
})
test('where the valley opens below a big road the forest is thin and low',()=>{
  const flat=geo({groundAt:()=>100}),below=()=>({off:15,y:112}),beside=()=>({off:15,y:100}),open=plant(-80,3,64,8,{geo:flat,green:()=>1,big:below}),full=plant(-80,3,64,8,{geo:flat,green:()=>1,big:beside})
  expect(open.length).toBeLessThan(full.length*.45);for(const t of open)expect(t[1]+t[3]).toBeLessThan(118)
})
test('the wooded map: the forest of Doi Suthep is there, the airport and the village are not in it',()=>{
  const b=readFileSync(new URL('../city/woods.bin',import.meta.url));expect(b.length).toBe(62000);const green=woods(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
  expect(green(-7600,-2600)).toBeGreaterThan(.6);expect(green(-10786,-3140)).toBeLessThan(.45);expect(green(-20000,0)).toBe(0)
})
test('a tree has a trunk that stands in the ground and a crown above it, and chance is even',()=>{
  const g=treeShape([[.3,0,.8,0]],0,5);g.computeBoundingBox();expect(g.boundingBox.min.y).toBeCloseTo(0,2);expect(g.boundingBox.max.y).toBeGreaterThan(.9);expect(g.attributes.color.count).toBe(g.attributes.position.count)
  let s=0;for(let i=0;i<4000;i++)s+=chance(i,i*7,3);expect(s/4000).toBeCloseTo(.5,1)
})
