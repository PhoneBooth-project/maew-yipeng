import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {readBuildings} from './buildings.js'
import {CELLS,doors,frontSides,shopCell} from './house-plan.js'
import {readShops} from './houses.js'
import {contains,indexStreets,reserved} from './geography.js'

const FILE=name=>new URL('../'+name,import.meta.url)
const json=name=>JSON.parse(readFileSync(FILE(name),'utf8'))
const bytes=readFileSync(FILE('city/buildings.bin')),buildings=readBuildings(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const shopsFile=json('city/shops.json'),placements=json('city/shops-2026/placements.json'),before=json('city/shops-2026/before.json'),report=json('city/shops-2026/report.json')
const signs=json('city/signs/signs.json'),city=json('city/city.json'),world=json('world.json'),temples=json('city/temples.json'),shops=readShops(shopsFile).shops
const streets=indexStreets(city.roads).nearbyStreets,cut=reserved(Object.values(world)),reservedBoxes=[...cut.cuts,...cut.own]
const outline=id=>Array.from({length:buildings.start[id+1]-buildings.start[id]},(_,i)=>[buildings.xz[2*(buildings.start[id]+i)],buildings.xz[2*(buildings.start[id]+i)+1]])
const middle=points=>{const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2]}

describe('the shops of December 2026',()=>{
  test('every selected place meets the data threshold and has a generic board word',()=>{
    const words=new Set(signs.shops),slots=new Set()
    expect(report.thresholds.confidence).toBe(.55)
    expect(Math.min(...placements.map(p=>p.confidence))).toBeLessThan(.551)
    expect(report.counts.overture_below_confidence).toBeGreaterThan(0)
    expect(report.rejected.closed).toBeGreaterThan(0)
    expect(placements.length).toBe(shopsFile.shops.length)
    for(const p of placements){
      expect(p.confidence).toBeGreaterThanOrEqual(.55)
      if(p.method==='near_front')expect(p.distance_m).toBeLessThanOrEqual(14)
      expect(words.has(p.word),p.word).toBeTrue()
      expect(CELLS[shopCell(p.word)],p.word).not.toBe('shutter_half_open')
      expect(slots.has(`${p.house}/${p.side}/${p.unit}`)).toBeFalse();slots.add(`${p.house}/${p.side}/${p.unit}`)
      expect(Object.keys(p).some(k=>/name|brand|logo|website|phone|email/i.test(k))).toBeFalse()
      expect(p.sources.some(s=>/google/i.test(`${s.dataset} ${s.provider??''}`))).toBeFalse()
    }
  })

  test('the game resolves every audit slot to that exact wall unit once',()=>{
    const expected=new Map()
    for(const p of placements){if(!expected.has(p.house))expected.set(p.house,new Set());expected.get(p.house).add(`${p.side}/${p.unit}/${p.word}`)}
    for(const [id,want] of expected){
      const points=outline(id),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2,reach=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))/2
      const near=[...streets(x,z,reach+17)],{fronts}=frontSides(points,()=>near),sides=fronts.map(v=>({front:v>=0}))
      const got=new Set(doors(points,sides,shops.get(id)).map(d=>`${d.side}/${d.unit}/${d.word}`))
      expect(got,id).toEqual(want)
    }
  })

  test('no board is assigned to a house removed for a modelled place',()=>{
    const skipped=new Set(temples.skip)
    for(const p of placements){
      const [x,z]=middle(outline(p.house))
      expect(reservedBoxes.some(box=>contains(box,x,z)),`${p.house}/${p.word}`).toBeFalse()
      expect(skipped.has(p.house)||Boolean(buildings.flag[p.house]&1),`${p.house}/${p.word}`).toBeFalse()
    }
  })

  test('all earlier known house kinds remain unchanged',()=>{
    const now=new Map(shopsFile.kinds.map(row=>[row[0],row]))
    for(const row of before.kinds)expect(now.get(row[0]),String(row[0])).toEqual(row)
  })
})
