import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {hangings} from './houses-near.js'
import {plan} from './house-plan.js'

const words=JSON.parse(readFileSync(new URL('../city/signs/signs.json',import.meta.url),'utf8')).shops,number=new Map(words.map((w,i)=>[w,i]))
const row=[[0,0],[24,0],[24,10],[0,10]],make=(id,more={})=>plan({id,points:row,height:9.6,known:'row',roof:6+128,fronts:[3,-1,-1,-1],busy:true,...more})
describe('what hangs on the walls',()=>{
  test('a mapped shop has its board, in front of its own unit, the right way up the street',()=>{
    for(let id=0;id<30;id++){
      const list=hangings(row,make(id),0,[{word:'massage',x:2,z:0}],number),boards=list.filter(h=>h.part==='SIGN_FLAT'&&h.sign===words.indexOf('massage'))
      expect(boards.length).toBeGreaterThanOrEqual(1);const b=boards.find(b=>Math.abs(b.x-2)<.1);expect(b).toBeTruthy();expect(b.z).toBeLessThan(0);expect(Math.cos(b.yaw)).toBeCloseTo(-1,5);expect(b.y).toBeGreaterThan(2.7);expect(b.y).toBeLessThan(4.2)
      // Nobody has to duck: nothing over the footpath hangs lower than 1.8 m.
      for(const h of list)if(h.part==='AWNING_ROLL')expect(h.y-1.61*h.sy).toBeGreaterThan(1.8)
      // Neither the canopy nor the awning cuts through the board.
      const near=list.filter(h=>Math.hypot(h.x-b.x,h.z-b.z)<1.3),slab=near.find(h=>h.part==='CANOPY'),cloth=near.find(h=>h.part.startsWith('AWNING'));if(slab)expect(b.y-.4).toBeGreaterThan(slab.y+.1);if(cloth)expect(cloth.y).toBeLessThan(b.y-.38)
    }
  })
  test('nothing hangs on a side that looks at no street, under the ground or above the roof',()=>{
    for(let id=0;id<200;id++)for(const h of hangings(row,make(id),5,null,number)){
      expect(h.y).toBeGreaterThanOrEqual(5);expect(h.y).toBeLessThan(5+9.7);expect(Number.isFinite(h.x+h.z+h.yaw)).toBeTrue()
      if(!/^(WATER|DISH)/.test(h.part))expect(h.z).toBeLessThanOrEqual(.001)
    }
  })
  test('every board says something, and a street has more than one kind of thing',()=>{
    const kinds=new Set(),seen=new Set()
    for(let id=0;id<200;id++)for(const h of hangings(row,make(id),0,null,number)){kinds.add(h.part);if(h.part.startsWith('SIGN')){expect(h.sign).toBeGreaterThanOrEqual(0);expect(h.sign).toBeLessThan(64);seen.add(h.sign)}}
    for(const k of ['SIGN_FLAT','SIGN_BLADE','CANOPY','AWNING_STRIPE','AC_UNIT','BALCONY_STEEL','WATER_TANK_STEEL','LANTERN_LANNA'])expect(kinds.has(k),k).toBeTrue()
    expect(seen.size).toBeGreaterThan(15)
  })
})
