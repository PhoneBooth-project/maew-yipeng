import {HILLS,roadBeds} from './beds.js'

// Blender site coordinates are east/north. GLTF export has already converted Y to -Z.
export function cityRect({at: [x, z], cut: [l, b, r, t]}) {
  return [x + l, z - t, x + r, z - b]
}
// What the modelled places keep for themselves. `cuts`: the ground there is theirs. `own`: only their things stand there, on the ground
// of the town. `busy`: the middle of a street full of stalls, where the town puts neither posts nor trees.
export function reserved(places) {
  const cuts=[],own=[],busy=[]
  for(const p of places) {
    if(p.own) own.push(...p.own.map(cut=>cityRect({at:p.at,cut})))
    else cuts.push(cityRect(p))
    if(p.busy) busy.push({line:p.busy,half:p.busy_width})
  }
  return {cuts,own,busy}
}
export const contains = ([l, n, r, s], x, z) => x >= l && z >= n && x <= r && z <= s
export const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t))

// Between four points of the grid the land is two triangles, cut from north-east to south-west: the very ones that terrain.js draws.
export function elevation({x0, z0, nx, nz, step, unit}, grid) {
  return (x, z) => {
    const u = clamp((x-x0)/step, 0, nx-1), v = clamp((z-z0)/step, 0, nz-1)
    const i = Math.min(nx-2, Math.floor(u)), j = Math.min(nz-2, Math.floor(v)), k = i+j*nx, p = u-i, q = v-j
    const a = grid[k], b = grid[k+1], c = grid[k+nx], e = grid[k+nx+1]
    return unit * (p+q <= 1 ? a+(b-a)*p+(c-a)*q : e+(c-e)*(1-p)+(b-e)*(1-q))
  }
}

export function inPolygon(x, z, poly) {
  let inside = false
  for (let i=0, j=poly.length-1; i<poly.length; j=i++) {
    const [a,b] = poly[i], [c,d] = poly[j]
    if ((b>z) !== (d>z) && x < a+(c-a)*(z-b)/(d-b)) inside = !inside
  }
  return inside
}
function sqDist(x, z, [a,b], [c,d]) {
  const u = c-a, v = d-b, t = clamp(((x-a)*u+(z-b)*v)/(u*u+v*v || 1),0,1)
  return (x-a-u*t)**2+(z-b-v*t)**2
}

export const beach = d => d > 0 ? Math.min(0, -2 + d/9) : Math.max(-3.6, -2+d*1.6/14)

// Only segments spanning this latitude can cross the eastward ray.
export function shoreline(poly) {
  const rows = new Map()
  for (let i=0; i<poly.length; i++) {
    const a = poly[i], b = poly[(i+1)%poly.length]
    for (let k=Math.floor(Math.min(a[1],b[1])/160)-1; k<=Math.floor(Math.max(a[1],b[1])/160)+1; k++) {
      if (!rows.has(k)) rows.set(k, [])
      rows.get(k).push([a,b])
    }
  }
  return (x,z) => {
    let inside = false, dd = 160**2
    for (const [a,b] of rows.get(Math.floor(z/160)) || []) {
      if ((a[1]>z)!==(b[1]>z) && x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1])) inside=!inside
      if (x+160>=Math.min(a[0],b[0]) && x-160<=Math.max(a[0],b[0])) dd=Math.min(dd,sqDist(x,z,a,b))
    }
    return (inside?1:-1)*Math.sqrt(dd)
  }
}

const roadWidths={motorway:13,trunk:12,primary:10,secondary:8,tertiary:7,residential:5.8,unclassified:5.8,service:4}
export function roadWidth(road) {
  // Small streets were measured, see city/tools/clear-streets.py.
  if(road.w)return road.w
  return Math.max(3.2,(road.lanes||(road.one?1:2))*3,roadWidths[road.k?.replace('_link','')]||5)
}
function gridIndex() {
  const cells = new Map(), key = (x,z) => x*4096+z
  return {
    add(item, x1,z1,x2,z2) {
      for (let i=Math.floor(x1/128); i<=Math.floor(x2/128); i++) {
        for (let j=Math.floor(z1/128); j<=Math.floor(z2/128); j++) {
          const k=key(i,j)
          if (!cells.has(k)) cells.set(k,[])
          cells.get(k).push(item)
        }
      }
    },
    get(x,z) { return cells.get(key(Math.floor(x/128),Math.floor(z/128))) }
  }
}

export function indexStreets(routes){
  const roads=gridIndex()
  for(const road of routes){
    const half=roadWidth(road)*.5, pad=half+3
    for(let i=1; i<road.p.length; i++){
      const a=road.p[i-1], b=road.p[i]
      roads.add({a,b,half,road,i},Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,
        Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad)
    }
  }
  function onRoad(x,z,clearance=0) {
    return roads.get(x,z)?.some(({a,b,half})=>sqDist(x,z,a,b)<=(half+clearance)**2)||false
  }
  function nearbyStreets(x,z,radius){
    const segments=new Set()
    for(let u=x-radius;u<x+radius+128;u+=128)for(let v=z-radius;v<z+radius+128;v+=128){
      for(const segment of roads.get(u,v)||[])segments.add(segment)
    }
    return segments
  }
  return {onRoad,nearbyStreets}
}

export function geography(city, coast, hill, {cuts=[],own=[],busy=[]}={}) {
  const shore = shoreline(coast.land), water = gridIndex(), streets=indexStreets(city.roads)
  const ownFloor = (x,z) => cuts.some(rect=>contains(rect,x,z))
  const insideCut = (x,z) => ownFloor(x,z) || own.some(rect=>contains(rect,x,z))
  const crowded = (x,z) => insideCut(x,z) || busy.some(({line,half})=>line.some((a,i)=>i&&sqDist(x,z,line[i-1],a)<half*half))
  for (const w of city.water) {
    const xs=w.map(p=>p[0]), zs=w.map(p=>p[1])
    water.add(w,Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs))
  }
  const inland = (x,z) => x>-4950 && x<4900 && z>-6600 && z<4200
  // The land as the grid has it, and with the beds of the mountain roads.
  const natural = (x,z) => {
    if(inland(x,z)) return x>=HILLS ? 0 : hill(x,z)
    const d=shore(x,z)
    return beach(d)+hill(x,z)*smooth(d/18)
  }
  // Through the temple on the mountain the road goes on; no other modelled place has a street that cars and walkers may use.
  for(const road of city.roads) if(road.p.some(p=>p[0]<HILLS)) road.keep=true
  const beds = roadBeds(city.roads,natural,{width:roadWidth,places:cuts,ponds:city.water})
  const groundAt = (x,z) => x>=HILLS ? natural(x,z) : beds.at(x,z,natural(x,z))
  const wet = (x,z) => water.get(x,z)?.some(p=>inPolygon(x,z,p)) || false
  const isWater = (x,z) => {
    if (insideCut(x,z)) return false
    if (!inland(x,z) && shore(x,z)<.45) return true
    return wet(x,z) && !streets.onRoad(x,z)
  }
  function proximity({x,z},radius=75) {
    if (shore(x,z)<radius) return -2
    const seen=new Set()
    for(let u=x-radius;u<x+radius+128;u+=128) for(let v=z-radius;v<z+radius+128;v+=128){
      for(const w of water.get(u,v)||[]) {
        if (seen.has(w)) continue
        seen.add(w)
        if (inPolygon(x,z,w) || w.some((a,i)=>sqDist(x,z,a,w[(i+1)%w.length])<radius*radius)) return -1.4
      }
    }
    return null
  }
  return {...streets,groundAt, natural, beds, insideCut, ownFloor, crowded, isWater, wet, cuts, shore, proximity, hill}
}
