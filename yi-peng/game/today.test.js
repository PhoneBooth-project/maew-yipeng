import {expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {reserved,contains} from './geography.js'
import {readBuildings} from './buildings.js'

// The two places inside the moat that share the ground and the houses of the town (zones/today.py).
const world=JSON.parse(readFileSync('../world.json')),glb=id=>{const b=readFileSync(`../zones/${id}/${id}.glb`);return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString())}
const outlines=readBuildings(readFileSync('../city/buildings.bin').buffer.slice(0))
test('the walking street and the square at the gate have no box houses, earth or roads of their own any more',()=>{
  const names=id=>glb(id).nodes.map(n=>n.name)
  for(const n of [...names('street'),...names('thaphae')])expect(n).not.toMatch(/_soil|_road$|DryGround|^Roads|MoatWater|COL_GROUND/)
  for(const n of names('thaphae'))expect(n).not.toMatch(/^Sign/)
  // What the map cannot know is still there.
  expect(names('street').filter(n=>/^LANTERN_/.test(n)).length).toBe(5);expect(names('thaphae').filter(n=>/^LANTERN_/.test(n)).length).toBe(5)
  for(const n of ['SPAWN','RIDE_1'])for(const id of ['street','thaphae'])expect(names(id)).toContain(n)
})
test('the houses of the map stand in the opened strips, and none stands where the shop, the gate or the square is',()=>{
  const {own}=reserved(Object.values(world));let strip=0,inside=0
  const full=['street','thaphae'].map(id=>{const {at:[x,z],cut:[l,b,r,t]}=world[id];return [x+l,z-t,x+r,z-b]})
  for(let i=0;i<outlines.n;i++){
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9
    for(let k=outlines.start[i];k<outlines.start[i+1];k++){const x=outlines.xz[2*k],z=outlines.xz[2*k+1];x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
    const x=(x0+x1)/2,z=(z0+z1)/2
    if(own.some(r=>contains(r,x,z)))inside++;else if(full.some(r=>contains(r,x,z)))strip++
  }
  expect(strip).toBeGreaterThan(80);expect(inside).toBeLessThan(4)
})
