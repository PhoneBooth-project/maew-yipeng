import {describe,expect,test} from 'bun:test'
import {Scene} from 'three'
import {bareCity} from './bare-city.js'
import {ARM,EYE,NOSE,SIZE,createStations,dustShape,floodShape} from './stations.js'
import {places} from '../city/places.json'

const {geo,collision}=bareCity(),mine=places.filter(p=>p.kind==='flood'||p.kind==='dust')
// No page here: a canvas that swallows everything, only for as long as the stations are made. Other tests ask whether there is a page.
const pen=new Proxy({},{get:()=>()=>{},set:()=>true})
function made(){const was=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>pen})};try{return createStations(new Scene(),places)}finally{globalThis.document=was}}

describe('the stations of FloodBoy and DustBoy',()=>{
  test('stand where the real ones do: the arm over water, the box in the open, none on a road or in a house',()=>{
    expect(mine.length).toBeGreaterThanOrEqual(9);expect(mine.filter(p=>p.kind==='flood').length).toBeGreaterThanOrEqual(3)
    for(const p of mine){
      const [x,z]=p.at
      if(p.kind==='flood'){const r=(ARM-.04)*SIZE;expect(geo.wet(x+Math.sin(p.arm)*r,z+Math.cos(p.arm)*r),p.id).toBe(true)}
      else{expect(geo.wet(x,z),p.id).toBe(false);expect(geo.onRoad(x,z,.2),p.id).toBe(false)}
      expect(collision.nearbyPolygons(x,z,.1).some(h=>{let odd=false;const q=h.polygon;for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)odd=!odd}return odd}),p.id).toBe(false)
      expect(Math.hypot(p.door[0]-x,p.door[1]-z),p.id).toBeLessThan(8);expect(p.fact,p.id).toBeTruthy();expect(p.src,p.id).toMatch(/^https:/)
    }
  })
  test('the radar hangs at the end of the arm and looks down, the other box is at the height of a nose',()=>{
    const flood=floodShape();flood.computeBoundingBox();expect(flood.boundingBox.max.z).toBeCloseTo(ARM,1);expect(flood.boundingBox.min.y).toBeCloseTo(0);expect(EYE*SIZE).toBeGreaterThan(3)
    const dust=dustShape();dust.computeBoundingBox();expect(NOSE*SIZE).toBeCloseTo(1.5);expect(dust.boundingBox.max.y*SIZE).toBeLessThan(2.1)
  })
  test('is told about when somebody comes, not again and again, and is only drawn near by',()=>{
    const s=made(),[a,b]=mine,at=p=>({x:p.at[0]+2,z:p.at[1]+1})
    expect(s.list).toHaveLength(mine.length);expect(s.posts).toHaveLength(mine.length)
    expect(s.news({x:0,z:-900},10)).toBeNull();expect(s.news(at(a),20)?.id).toBe(a.id);expect(s.news(at(a),40)).toBeNull();expect(s.news(at(b),24)).toBeNull();expect(s.news(at(b),60)?.id).toBe(b.id);expect(s.news(at(a),190)?.id).toBe(a.id)
    s.update({position:{x:a.at[0]+300,z:a.at[1]}});expect(s.group.visible).toBe(true);s.update({position:{x:9000,z:-9000}});expect(s.group.visible).toBe(false);s.dispose()
  })
})
