// Which streets inside a modelled place cars have to leave alone, because something stands on them: stalls, umbrellas, posts of
// the arcade of lanterns. Runs in the console of the running game after `const ID='thaphae'`, also for street and ping; the answers
// for the three places are in shut-streets.json.
//
// Every triangle of the place between knee height and 3 m, the height of a bus, goes into a map of 25 cm squares. A lane is
// blocked when something below 2 m comes within a metre of its middle, or something below 3 m within 60 cm. A street with one
// lane that is free stays open, narrow. A street that would then end in the middle of nowhere is shut up to its last corner.
await g.kitten.loaded
g.start()
const place=g.places.find(p=>p.id===ID),{graph}=g.traffic,V3=g.kitten.position.constructor,M4=g.kitten.group.matrixWorld.constructor
g.arrive(place);run(.5)
const at=place.pos,rect=g.geo.cuts.find(r=>at.x>=r[0]&&at.x<=r[2]&&at.z>=r[1]&&at.z<=r[3])
const STEP=.25,X0=rect[0]-10,Z0=rect[1]-10,W=Math.ceil((rect[2]-X0+10)/STEP),H=Math.ceil((rect[3]-Z0+10)/STEP)
const things=[''],map=new Uint16Array(W*H),height=new Float32Array(W*H).fill(99),low=at.y+.45,top=at.y+3
place.root.updateWorldMatrix(true,true)
const a=new V3(),b=new V3(),c=new V3(),m=new M4(),one=new M4()
place.root.traverse(o=>{
  if(!o.isMesh||o.userData.far||/^COL_/.test(o.name)||/^COL_/.test(o.parent?.name??''))return
  const pos=o.geometry.attributes.position,index=o.geometry.index,corner=i=>index?index.getX(i):i
  let id=0
  for(let s=0;s<(o.isInstancedMesh?o.count:1);s++){
    m.copy(o.matrixWorld)
    if(o.isInstancedMesh){o.getMatrixAt(s,one);m.multiply(one)}
    for(let i=0;i<(index??pos).count;i+=3){
      a.fromBufferAttribute(pos,corner(i)).applyMatrix4(m);b.fromBufferAttribute(pos,corner(i+1)).applyMatrix4(m);c.fromBufferAttribute(pos,corner(i+2)).applyMatrix4(m)
      if(Math.max(a.y,b.y,c.y)<low||Math.min(a.y,b.y,c.y)>top)continue
      const n=Math.min(400,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/STEP*1.3)+1)
      for(let u=0;u<=n;u++)for(let v=0;v<=n-u;v++){
        const w=n-u-v,y=(a.y*u+b.y*v+c.y*w)/n
        if(y<low||y>top)continue
        const X=Math.floor(((a.x*u+b.x*v+c.x*w)/n-X0)/STEP),Z=Math.floor(((a.z*u+b.z*v+c.z*w)/n-Z0)/STEP)
        if(X<0||Z<0||X>=W||Z>=H||y>=height[X+Z*W])continue
        height[X+Z*W]=y
        if(!id){id=things.length;things.push(o.name||o.material.name)}
        map[X+Z*W]=id
      }
    }
  }
})
const inside=(x,z)=>x>X0&&z>Z0&&x<X0+W*STEP&&z<Z0+H*STEP
const WIDTH={motorway:13,trunk:12,primary:10,secondary:8,tertiary:7,residential:5.8,unclassified:5.8,service:4}
const width=r=>Math.max(3.2,(r.lanes||(r.one?1:2))*3,WIDTH[r.k?.replace('_link','')]||5)
const link=e=>e.a.id+' '+e.b.id,shut=new Map(),narrow=new Map(),near=graph.edges.filter(e=>[e.a,e.b].some(n=>inside(n.x,n.z)))
// What stands in the way of a car that keeps `middle` metres to the left of the line.
function inTheWay(e,middle){
  const ux=(e.b.x-e.a.x)/e.len,uz=(e.b.z-e.a.z)/e.len
  for(let d=0;d<=e.len;d+=STEP)for(let s=-1;s<=1;s+=STEP/2){
    const o=middle+s,x=e.a.x+ux*d+uz*o,z=e.a.z+uz*d-ux*o,k=Math.floor((x-X0)/STEP)+Math.floor((z-Z0)/STEP)*W
    if(inside(x,z)&&map[k]&&height[k]-at.y<(Math.abs(s)>.6?2:3))return things[map[k]]
  }
}
for(const e of near){
  const r=e.road,lanes=Math.max(1,Math.floor((r.lanes||1)/(r.one?1:2))),wide=width(r),pitch=Math.min(3.3,wide/(r.one?lanes:lanes*2))
  const left=r.one?(lanes-1)*pitch/2:Math.min(wide/2-1.32,(lanes-1)*pitch+2.4)
  const found=Array.from({length:lanes},(_,l)=>inTheWay(e,left-l*pitch)).find(Boolean)
  if(!found)continue
  if(lanes>1&&!inTheWay(e,r.one?0:Math.min(wide/2-1.32,2.4)))narrow.set(link(e),found)
  else shut.set(link(e),found)
}
const nodes=new Set(near.flatMap(e=>[e.a,e.b])),into=new Map([...nodes].map(n=>[n,[]]))
for(const e of graph.edges)into.get(e.b)?.push(e)
const first=new Map([...nodes].map(n=>[n,new Set([...n.out.map(e=>e.b),...into.get(n).map(e=>e.a)]).size]))
for(let more=true;more;){
  more=false
  for(const n of nodes){
    const out=n.out.filter(e=>!shut.has(link(e))),come=into.get(n).filter(e=>!shut.has(link(e)))
    const ends=new Set([...out.map(e=>e.b),...come.map(e=>e.a)])
    if(!out.length&&!come.length||out.length&&come.length&&(ends.size>1||first.get(n)<2))continue
    for(const e of [...out,...come])if(near.includes(e)){shut.set(link(e),'no way on');more=true}
  }
}
const names={},list=map=>near.filter(e=>map.has(link(e))).map(e=>[e.a.x,e.a.z,e.b.x,e.b.z])
for(const e of near){
  const o=names[e.road.n||'(no name)']??={free:0,narrow:0,shut:0,by:{}},k=link(e)
  if(shut.has(k)){o.shut++;o.by[shut.get(k)]=1}else if(narrow.has(k)){o.narrow++;o.by[narrow.get(k)]=1}else o.free++
}
for(const k of shut.keys())narrow.delete(k)
return {id:ID,names,shut:list(shut),narrow:list(narrow),errors}
