// Use the game's exact Float32 outlines, street widths, front test and unit rounding.
// stdout is a machine-readable inventory consumed by shops2026.py.
import {readFileSync} from 'node:fs'
import {readBuildings} from '../../game/buildings.js'
import {indexStreets,reserved,contains} from '../../game/geography.js'
import {frontSides,units} from '../../game/house-plan.js'
const root=new URL('../../',import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'))
const bytes=readFileSync(new URL('city/buildings.bin',root)),data=readBuildings(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const boxes=[[-985,-985,1000,965],json('raw-2026/east-town.json').box]
const {nearbyStreets}=indexStreets(json('city/city.json').roads)
const skip=new Set(json('city/temples.json').skip)
const world=json('world.json'),{cuts,own}=reserved(Object.values(world).filter(p=>p.glb))
const out=[]
for(let id=0;id<data.n;id++){
  const points=[]
  for(let j=data.start[id];j<data.start[id+1];j++)points.push([data.xz[j*2],data.xz[j*2+1]])
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs),x=(x0+x1)/2,z=(z0+z1)/2
  if(!boxes.some(b=>contains(b,x,z)))continue
  const hidden=skip.has(id)||Boolean(data.flag[id]&1)||[...cuts,...own].some(b=>contains(b,x,z))
  const near=[...nearbyStreets(x,z,Math.hypot(x1-x0,z1-z0)/2+17)],{fronts}=frontSides(points,()=>near),slots=[]
  if(!hidden)for(let side=0;side<points.length;side++){
    if(fronts[side]<0)continue
    const a=points[side],b=points[(side+1)%points.length],{n,part}=units(Math.hypot(b[0]-a[0],b[1]-a[1]))
    if(part)continue
    for(let unit=0;unit<n;unit++){
      const t=(unit+.5)/n
      slots.push([side,unit,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
    }
  }
  out.push({id,points,slots,hidden})
}
process.stdout.write(JSON.stringify(out))
