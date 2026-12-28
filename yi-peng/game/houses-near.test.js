import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {hangings,plainParts,roundBoardUV} from './houses-near.js'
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
  test('selected short kinds use a truly round projecting board',()=>{
    const round=new Set(['nails']),seen=[]
    for(let id=0;id<40;id++)seen.push(...hangings(row,make(id),0,[{word:'nails',x:2,z:0}],number,true,round).filter(h=>h.sign===words.indexOf('nails')))
    expect(seen.some(h=>h.part==='SIGN_FLAT')).toBeTrue();expect(seen.some(h=>h.part==='SIGN_ROUND')).toBeTrue();expect(seen.some(h=>h.part==='SIGN_BLADE')).toBeFalse()
    const g=plainParts().getObjectByName('SIGN_ROUND').geometry;g.computeBoundingBox();const {min,max}=g.boundingBox
    expect(max.x-min.x).toBeLessThan(.01);expect(max.y-min.y).toBeCloseTo(1.12,2);expect(max.z-min.z).toBeCloseTo(1.12,2)
    const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,faces=new Set()
    for(let i=0;i<p.count;i++){
      const side=Math.sign(n.getX(i));faces.add(side)
      if(Math.abs(uv.getX(i)-.5)>.05)expect(side*(uv.getX(i)-.5)*(p.getZ(i)-.55)).toBeLessThan(0)
    }
    expect([...faces].sort()).toEqual([-1,1]);expect(g.index.count).toBe(144)
    for(const board of [1,12,20,34]){
      const [left,top]=roundBoardUV(board,0,0),[right,bottom]=roundBoardUV(board,1,1),col=board%16,row=Math.floor(board/16)
      expect(left).toBeCloseTo((col*128+5.5)/2048,12);expect(right).toBeCloseTo((col*128+117.5)/2048,12)
      expect(top).toBeCloseTo((512+row*192+40)/1280,12);expect(bottom).toBeCloseTo((512+row*192+152)/1280,12)
    }
  })
  test('every board says something, and a street has more than one kind of thing',()=>{
    const kinds=new Set(),seen=new Set()
    for(let id=0;id<200;id++)for(const h of hangings(row,make(id),0,null,number)){kinds.add(h.part);if(h.part.startsWith('SIGN')){expect(h.sign).toBeGreaterThanOrEqual(0);expect(h.sign).toBeLessThan(64);seen.add(h.sign)}}
    for(const k of ['SIGN_FLAT','SIGN_BLADE','CANOPY','AWNING_STRIPE','AC_UNIT','BALCONY_STEEL','WATER_TANK_STEEL','LANTERN_LANNA'])expect(kinds.has(k),k).toBeTrue()
    expect(seen.size).toBeGreaterThan(15)
  })
})
