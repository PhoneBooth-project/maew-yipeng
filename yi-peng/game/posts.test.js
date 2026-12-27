import {expect,test} from 'bun:test'
import {postIndex} from './posts.js'
import {driver} from './wheel.js'

test('a car comes to a stand at a tree, slides off a lamp post, and passes between two',()=>{
  const posts=postIndex([[0,20,.35],[40.9,20,.12],[60,20,.3],[65,20,.3]]),room={floor:()=>0,aside:posts}
  const run=x=>{const car=driver('car',{x,speed:14},room);let hit=0;for(let i=0;i<240;i++){car.step(1/60,{gas:1});hit=Math.max(hit,car.hit)}return {car,hit}}
  const tree=run(0);expect(tree.car.z+2.32).toBeLessThan(20);expect(tree.hit).toBeGreaterThan(6)
  const lamp=run(40);expect(lamp.car.z).toBeGreaterThan(24)
  const gap=run(62.5);expect(gap.hit).toBe(0);expect(gap.car.z).toBeGreaterThan(40)
  const p={x:500,y:0,z:500};expect(posts(p,1)).toBe(p)
})
