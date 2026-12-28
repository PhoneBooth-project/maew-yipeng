// The places somebody can be taken to, and the footpaths: city/places.json and city/paths.json.
//
//   bun city/tools/places.mjs raw/osm-all.json [raw/more.json ...]
//
// The files are answers of the Overpass API ("out body geom"), © OpenStreetMap contributors, ODbL. Which places there are, how they are
// called and what is said about them stands in places-list.json, by hand. From the map comes where they are; from the streets, houses and
// walls of the game, where somebody on foot stops (door) and where a car stops (kerb).
//
//   ADD=id,id bun city/tools/places.mjs      only these of places-list.json, with "at" given by hand, into the lists that are there already
import {readFileSync,writeFileSync} from 'node:fs'
import {bareCity} from '../../game/bare-city.js'
import {findWay,lengthOf,stepper} from '../../game/footing.js'
import {feet,laneOf,packPath,readPaths,wheels} from '../../game/route.js'
import {SOUTHERN_ROAD} from '../../game/traffic.js'
import {cityRect,contains,inPolygon} from '../../game/geography.js'
import {buildWorld} from '../src/world.js'
import streets from '../../game/shut-streets.json'

const HERE=new URL('./',import.meta.url),LAT=18.7883,LON=98.9859,KX=111320*Math.cos(LAT*Math.PI/180),KZ=110640
const {hypot,min,max,abs,round,atan2,sign}=Math,r1=v=>round(v*10)/10,flat=g=>[r1((g.lon-LON)*KX),r1((LAT-g.lat)*KZ)]
const all=new Map();for(const f of process.argv.slice(2))for(const e of JSON.parse(readFileSync(f)).elements)all.set(e.type+e.id,e)
const list=JSON.parse(readFileSync(new URL('places-list.json',HERE))),bare=bareCity(),{city,geo,collision}=bare
const inside=geo.insideCut,add=process.env.ADD?.split(',')??null
const clear=(x,z,r=.45)=>!geo.wet(x,z)&&!collision.nearbyPolygons(x,z,r).some(h=>{const q=collision.constructor;return hit(x,z,r,h.polygon)})
function hit(x,z,r,p){
  let odd=false,near=Infinity
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const a=p[i],b=p[j];if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)odd=!odd
    const dx=b.x-a.x,dz=b.z-a.z,t=max(0,min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));near=min(near,hypot(x-a.x-dx*t,z-a.z-dz*t))
  }
  return odd||near<r
}

// ---- footpaths: those that one can walk on. A piece that runs through a house of the map is left out.
const KINDS=/^(footway|path|pedestrian|steps|service|track|living_street|cycleway)$/,found=[],skipped={}
const extra=[SOUTHERN_ROAD].map(p=>({p,k:'secondary',lanes:2,one:false,n:'',keep:true})),roads=[...city.roads,...extra]
for(const e of all.values()){
  const t=e.tags??{};if(e.type!=='way'||!KINDS.test(t.highway??'')||!e.geometry)continue
  const why=/^(private|no|permit)$/.test(t.foot??t.access??'')?'private':t.tunnel==='building_passage'||t.covered==='yes'||Number(t.layer)<0||t.indoor==='yes'?'covered':t.service==='parking_aisle'||t.service==='drive-through'?'parking':null
  if(why){skipped[why]=(skipped[why]??0)+1;continue}
  const p=e.geometry.map(flat);let now=[p[0]]
  const end=()=>{if(now.length>1)found.push({k:t.highway==='living_street'||t.highway==='track'?'service':t.highway==='cycleway'?'path':t.highway,n:t.name??'',p:now})}
  for(let i=1;i<p.length;i++){
    const [a,b]=[p[i-1],p[i]],far=hypot(b[0]-a[0],b[1]-a[1]),n=max(1,Math.ceil(far/.8));let bad=0
    for(let k=0;k<=n;k++)if(!clear(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,.12))bad++
    if(bad*far/n>1.2){end();now=[b];skipped.house=(skipped.house??0)+1}else now.push(b)
  }
  end()
}
// Pieces that hang together with no street are of no use: keep what the network reaches from Tha Phae Gate.
function reached(net,start){
  const seen=new Uint8Array(net.X.length),todo=[start];seen[start]=1
  while(todo.length){const n=todo.pop();for(let i=net.first[n];i<net.first[n+1];i++){const b=net.B[net.out[i]];if(!seen[b]){seen[b]=1;todo.push(b)}}}
  return seen
}

// ---- through the modelled places: from the ends of the streets at their edge to where one starts there, and to each other
const zones=[]
if(!add){
  const net=feet(roads,found,inside),live=reached(net,net.A[net.near(700,56,30)[0].edge])
  for(const place of bare.places){
    // A place on the ground of the town begins where its own things stand, and streets run past them.
    const rooms=place.own?place.own.map(cut=>cityRect({at:place.at,cut})):[place.rect],within=(x,z,m)=>rooms.some(([a,b,c,d])=>x>=a-m&&x<=c+m&&z>=b-m&&z<=d+m),beside=place.own?14:0
    const hub={x:place.spawn.x,y:place.spawn.y,z:place.spawn.z},doors=[]
    for(let n=0;n<net.X.length;n++){
      const x=net.X[n],z=net.Z[n]
      // The road to the temple on the mountain runs through its forecourt: there one gets off.
      const past=place.id==='doisuthep'&&within(x,z,0)
      if(!live[n]||!past&&(!within(x,z,30)||net.meet[n]>1&&!within(x,z,beside)))continue
      if(!past&&!within(x,z,beside+2)&&net.meet[n]!==1)continue
      if(doors.some(d=>hypot(d.x-x,d.z-z)<(place.own?24:past?18:7)))continue
      doors.push({x,z})
    }
    const got=[]
    for(const d of doors){
      const way=findWay(collision,hub,{x:d.x,z:d.z},{reach:330,most:60000,near:1.2});if(!way)continue
      way[way.length-1]={x:d.x,z:d.z};got.push({...d,way,long:lengthOf(way)})
    }
    const pairs=[]
    for(let i=0;i<got.length;i++)for(let j=i+1;j<got.length;j++){
      const a=got[i],b=got[j],direct=hypot(a.x-b.x,a.z-b.z);if(direct>.72*(a.long+b.long))continue
      const y=collision.floorHeight(a.x,a.z,geo.groundAt(a.x,a.z)+2)?.y??0,way=findWay(collision,{x:a.x,y,z:a.z},{x:b.x,z:b.z},{reach:300,most:26000,near:1.2})
      if(way&&lengthOf(way)<.8*(a.long+b.long)){way[way.length-1]={x:b.x,z:b.z};pairs.push(way)}
    }
    // And from where one starts there to what one came to see.
    for(const it of list.places)if(it.door&&contains(place.rect,...it.door)){const way=findWay(collision,hub,{x:it.door[0],z:it.door[1]},{reach:330,most:200000});if(way){way[way.length-1]={x:it.door[0],z:it.door[1]};pairs.push(way)}else console.warn('no way to',it.id)}
    for(const w of [...got.map(g=>g.way),...pairs])zones.push({k:'zone',n:'',p:w.map(p=>[r1(p.x),r1(p.z)])})
    console.log(place.id,'edges',doors.length,'reached',got.length,'to each other',pairs.length,got.map(g=>round(g.long)).join(' '))
  }
}
// The streets were simplified: many a footpath ends some metres beside the next corner point of its street. Such loose ends are joined to it.
const links=[]
if(!add){
  const all=[...found,...zones],net=feet(roads,all,inside),grid=new Map(),key=(x,z)=>Math.floor(x/16)*8192+Math.floor(z/16)
  for(const r of roads)for(const [x,z] of r.p){const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([x,z])}
  for(let n=0;n<net.X.length;n++){
    if(net.meet[n]!==1||net.way(net.out[net.first[n]]).street)continue
    const x=net.X[n],z=net.Z[n];let best=null,least=16
    for(const u of [-16,0,16])for(const v of [-16,0,16])for(const [a,b] of grid.get(key(x+u,z+v))??[]){const d=hypot(a-x,b-z);if(d>.15&&d<least&&!inside(a,b)){
      let free=true;for(let t=0;t<=1&&free;t+=Math.min(1,.8/d))free=clear(x+(a-x)*t,z+(b-z)*t,.25)
      if(free){least=d;best=[a,b]}}}
    if(best)links.push({k:'path',n:'',p:[[r1(x),r1(z)],[r1(best[0]),r1(best[1])]]})
  }
  console.log('loose ends joined',links.length)
}
let paths
if(add)paths=JSON.parse(readFileSync(new URL('../paths.json',HERE)))
else{
const everything=[...found,...zones,...links],walk=feet(roads,everything,inside),live=reached(walk,walk.A[walk.near(700,56,30)[0].edge])
// Any point counts: a way may begin inside a modelled place, where it is not part of the net.
const kept=everything.filter(w=>w.p.some(p=>walk.near(p[0],p[1],.3).some(s=>live[walk.A[s.edge]])))
paths={credit:'© OpenStreetMap contributors (ODbL)',unit:'dm, each point from the one before; x east, z south of 18.7883 N 98.9859 E',paths:kept.map(({k,n,p})=>({k,...n?{n}:{},d:packPath(p)}))}
writeFileSync(new URL('../paths.json',HERE),JSON.stringify(paths));console.log('paths',found.length,'kept',kept.length,'left out',skipped,'bytes',JSON.stringify(paths).length)
}

// ---- the places
const cars=wheels(buildWorld(city,()=>.5,streets),extra),foot=feet(roads,readPaths(paths),inside),alive=reached(foot,foot.A[foot.near(700,56,30)[0].edge])
const byName=name=>[...all.values()].filter(e=>e.tags?.name===name||e.tags?.['name:en']===name)
const shut=g=>g.length>3&&g[0].lat===g.at(-1).lat&&g[0].lon===g.at(-1).lon
const ringOf=e=>e?.type==='way'?shut(e.geometry)?e.geometry.map(flat):null:e?.type==='relation'?(e.members?.find(m=>m.role==='outer'&&m.geometry)?.geometry.map(flat)??null):null
const middle=p=>{let a=0,x=0,z=0;for(let i=0;i<p.length;i++){const [u,v]=p[i],[s,t]=p[(i+1)%p.length],c=u*t-s*v;a+=c;x+=(u+s)*c;z+=(v+t)*c}return abs(a)<1?p[0]:[r1(x/3/a),r1(z/3/a)]}
const away=(x,z,p)=>{if(!p)return Infinity;if(inPolygon(x,z,p))return 0;let d=Infinity;for(let i=0;i<p.length;i++){const [a,b]=p[i],[c,e]=p[(i+1)%p.length],u=c-a,v=e-b,t=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));d=min(d,hypot(x-a-u*t,z-b-v*t))}return d}
// Where somebody stops who comes on foot: a spot that can really be reached from the street, some steps in front of what one came to
// see, on the side of the entrance, with nothing in between.
function stand(it,look,gate){
  const start=foot.near(gate[0],gate[1],90).find(s=>alive[foot.A[s.edge]]&&clear(s.x,s.z,.3)&&(!inside(s.x,s.z)||it.inzone));if(!start)return null
  const step=stepper(collision,{radius:.3}),thing=collision.nearbyPolygons(look[0],look[1],1).find(h=>inPolygon(look[0],look[1],h.polygon.map(p=>[p.x,p.z])))?.polygon.map(p=>[p.x,p.z])??null
  const y=collision.floorHeight(start.x,start.z,geo.groundAt(start.x,start.z)+2)?.y??0,todo=[{x:start.x,z:start.z,y,d:0}],seen=new Set(['0,0'])
  const ideal=it.back??(it.kind==='temple'||it.kind==='museum'?11:9),dir=atan2(gate[0]-look[0],gate[1]-look[1]);let best=null,least=Infinity
  for(let i=0;i<todo.length&&i<30000;i++){
    const c=todo[i],far=hypot(c.x-look[0],c.z-look[1]),gap=thing?away(c.x,c.z,thing):far
    if(gap<ideal+22&&clear(c.x,c.z,1.1)){
      let blind=0;const n=max(4,Math.ceil(far/1.5))
      for(let k=1;k<n;k++){const x=c.x+(look[0]-c.x)*k/n,z=c.z+(look[1]-c.z)*k/n;if(thing&&away(x,z,thing)<.3)break;if(!clear(x,z,.05))blind++}
      const turn=abs(atan2(Math.sin(atan2(c.x-look[0],c.z-look[1])-dir),Math.cos(atan2(c.x-look[0],c.z-look[1])-dir)))
      const cost=abs(gap-ideal)+blind*6+turn*5+c.d*.03+(cars.near(c.x,c.z,5).length?9:0)
      if(cost<least){least=cost;best=[r1(c.x),r1(c.z)]}
    }
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const X=c.x+u,Z=c.z+v,key=round(X-start.x)+','+round(Z-start.z);if(seen.has(key)||hypot(X-look[0],Z-look[1])>110)continue
      const h=step(c.x,c.y,c.z,u,v);if(h===null)continue
      seen.add(key);todo.push({x:X,z:Z,y:h,d:c.d+1})
    }
  }
  return best&&{door:best,from:{x:start.x,z:start.z,y}}
}
const holy=JSON.parse(readFileSync(new URL('../temples.json',HERE))),HALLS=holy.put.filter(p=>holy.models[p[0]].startsWith('VIHARN')).map(([,x,z,yaw,w,l])=>({x,z,yaw,w,l}))
const out=add?JSON.parse(readFileSync(new URL('../places.json',HERE))).places.filter(p=>!add.includes(p.id)):[]
for(const it of list.places){
  if(add&&!add.includes(it.id))continue
  const e=it.osm?all.get(it.osm):it.find?byName(it.find)[0]:null
  if((it.osm||it.find)&&!e)console.warn('NOT FOUND',it.id,it.osm??it.find)
  const zone=it.zone?bare.place(it.zone):null,ring=ringOf(e)
  const at=it.at??(ring?middle(ring):e?.type==='node'?flat(e):e?.center?flat(e.center):zone?[r1(zone.pos.x),r1(zone.pos.z)]:e?.bounds?flat({lon:(e.bounds.minlon+e.bounds.maxlon)/2,lat:(e.bounds.minlat+e.bounds.maxlat)/2}):null)
  // A temple is seen from before the door of its great hall, where the models of the town have one.
  const hall=it.kind==='temple'&&!it.look&&!it.door&&!zone?HALLS.filter(h=>ring?inPolygon(h.x,h.z,ring):hypot(h.x-at[0],h.z-at[1])<45).sort((a,b)=>b.w*b.l-a.w*a.l)[0]:null
  const look=it.look??(hall?[hall.x,hall.z]:at),ahead=hall&&[hall.x+Math.sin(hall.yaw)*(hall.l/2+14),hall.z+Math.cos(hall.yaw)*(hall.l/2+14)],target=it.gate??ahead??look
  // The kerb: beside a street that cars reach, the place on the left, not on a crossing.
  let kerb=null,least=Infinity,name=''
  const goal=it.kerb??target,want=it.street?new RegExp(it.street):null
  for(const s of cars.near(goal[0],goal[1],it.far??260)){
    const w=cars.way(s.edge);if(w.k==='turn'||want&&!want.test(w.n))continue
    const {A,B,X,Z,len,ux,uz}=cars,l=len[s.edge]
    for(let d=min(2,l/2);d<=l-min(2,l/2)+.01;d+=2){
      // In a modelled place there may be stalls at the kerb: there a car stays in its lane.
      const x=X[A[s.edge]]+ux[s.edge]*d,z=Z[A[s.edge]]+uz[s.edge]*d,o=inside(x,z)?laneOf(w):w.half-1.3,px=x+uz[s.edge]*o,pz=z-ux[s.edge]*o
      if(inside(px,pz)&&!zone||!clear(px,pz,1))continue
      const side=(goal[0]-x)*uz[s.edge]-(goal[1]-z)*ux[s.edge]>0?0:9,corner=min(cars.meet[A[s.edge]]>2?d:99,cars.meet[B[s.edge]]>2?l-d:99)
      const c=hypot(px-goal[0],pz-goal[1])+side+(corner<9?18:0)+(/^(tertiary|secondary)$/.test(w.k)?0:want?0:14)
      if(c<least){least=c;kerb=[r1(px),r1(pz),round(atan2(ux[s.edge],uz[s.edge])*100)/100];name=w.n}
    }
  }
  // The door: on a path or beside a street, from where one sees it, free of houses.
  let door=it.door??null
  if(!door&&zone)door=[r1(zone.spawn.x),r1(zone.spawn.z)]
  let tail=null
  if(!door){
    const got=stand(it,look,it.gate??ahead??(kerb?[kerb[0],kerb[1]]:look));door=got?.door??null
    // The last steps, from the street or path to the door.
    if(got&&hypot(got.from.x-door[0],got.from.z-door[1])>1){const way=findWay(collision,got.from,{x:door[0],z:door[1]},{reach:140,most:60000});if(way){tail=way.map(p=>[r1(p.x),r1(p.z)]);tail[tail.length-1]=door}}
  }
  // A door set by hand, away from every street: the last steps to it as well, over open ground as far as "steps".
  else if(!zone&&!foot.near(door[0],door[1],6).length){
    const from=foot.near(door[0],door[1],it.steps??60).find(s=>alive[foot.A[s.edge]]&&clear(s.x,s.z,.3)),way=from&&findWay(collision,{x:from.x,z:from.z,y:collision.floorHeight(from.x,from.z,geo.groundAt(from.x,from.z)+2)?.y??0},{x:door[0],z:door[1]},{reach:max(140,(it.steps??0)+60),most:it.steps?400000:60000})
    if(way){tail=way.map(p=>[r1(p.x),r1(p.z)]);tail[tail.length-1]=door}else console.warn('no last steps to',it.id)
  }
  if(!door){console.warn('NO WAY to',it.id,'kerb',kerb?.join(','),'left out');continue}
  const o={id:it.id,n:it.n,en:it.en,kind:it.kind,at,door,kerb,...it.front?{front:it.front}:{},zone:it.zone??null,...tail?{tail}:{},...it.high?{high:it.high}:{},...it.near?{near:it.near}:{},...it.arm!==undefined?{arm:it.arm}:{},...it.look||hall?{look:look.map(r1)}:{},...it.fact?{fact:it.fact,...it.src?{src:it.src}:{}}:{}}
  out.push(o)
  console.log(it.id.padEnd(15),'at',at.join(','),'door',door?.join(','),door?round(hypot(door[0]-look[0],door[1]-look[1]))+'m':'','kerb',kerb?.join(','),name,kerb?round(hypot(kerb[0]-door[0],kerb[1]-door[1]))+'m to the door':'')
}
writeFileSync(new URL('../places.json',HERE),'{"credit":"© OpenStreetMap contributors (ODbL)","places":[\n'+out.map(p=>JSON.stringify(p)).join(',\n')+'\n]}\n')
console.log(out.length,'places')
