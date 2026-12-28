// One-way streets, as the map has them (`one` in city/city.json, from OpenStreetMap; the points of a street run the way one drives). Both rings
// round the moat are one-way, each the other way round. The traffic and the guide have always kept to it; this shows it: white arrows on the
// asphalt, one in every lane, and a word for whoever drives against them.
import {BufferGeometry,Float32BufferAttribute,MeshBasicMaterial} from 'three'
import {roadWidth} from './geography.js'
import {inSquares} from './sight.js'

const {hypot,max,min,round}=Math,EVERY=56,CORNER=10,SHAFT=2.5,TIP=1.4,HALF=.1,HEAD=.42
// Where they lie: [x, z, direction x, direction z]. None on a crossing.
export function arrows(roads,{skip=()=>false,every=EVERY}={}){
  const list=[],met=new Map(),key=(x,z)=>round(x*2)+','+round(z*2)
  for(const r of roads)r.p.forEach(([x,z],i)=>{const k=key(x,z);met.set(k,(met.get(k)??0)+(i===0||i===r.p.length-1?.6:1))})
  for(const r of roads){
    if(!r.one||/service|footway|path/.test(r.k))continue
    // Pieces from one corner to the next, and in each of them the arrows evenly.
    const pieces=[[r.p[0]]];r.p.slice(1).forEach((q,i)=>{pieces.at(-1).push(q);if(i<r.p.length-2&&met.get(key(...q))>1.5)pieces.push([q])})
    const m=max(1,r.lanes||1),pitch=min(3.3,roadWidth(r)/m)
    for(const p of pieces){
      let long=0;for(let i=1;i<p.length;i++)long+=hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1])
      if(long<2*CORNER+SHAFT+TIP)continue
      const n=max(1,round((long-2*CORNER)/every)),step=(long-2*CORNER)/n;let next=CORNER+step/2,done=0
      for(let i=1;i<p.length;i++){
        const [ax,az]=p[i-1],[bx,bz]=p[i],d=hypot(bx-ax,bz-az);if(d<.01)continue
        const ux=(bx-ax)/d,uz=(bz-az)/d
        for(;next<=done+d;next+=step){
          // Whole on one straight piece, or it would lie beside its lane.
          const s=min(max(next-done,2),d-2);if(d<4.6)continue
          for(let l=0;l<m;l++){const o=((m-1)/2-l)*pitch,x=ax+ux*s+uz*o,z=az+uz*s-ux*o;if(!skip(x,z))list.push([x,z,ux,uz])}
        }
        done+=d
      }
    }
  }
  return list
}
export function createArrows(roads,{groundAt,skip,lite=false}){
  const at=[],index=[],quad=(...c)=>{const f=at.length/3;for(const [x,z] of c)at.push(x,groundAt(x,z)+.07,z);index.push(f,f+1,f+2,f,f+2,f+3)}
  for(const [x,z,ux,uz] of arrows(roads,{skip,every:lite?EVERY*1.6:EVERY})){
    const p=(along,side)=>[x+ux*along-uz*side,z+uz*along+ux*side],a=-(SHAFT+TIP)/2,b=a+SHAFT,c=b+TIP
    quad(p(a,-HALF),p(a,HALF),p(b,HALF),p(b,-HALF));quad(p(b,-HEAD),p(b,HEAD),p(c,.01),p(c,-.01))
  }
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(at,3));g.setIndex(index);g.computeBoundingSphere()
  return inSquares(g,new MeshBasicMaterial({color:0xf4e8c8,transparent:true,opacity:.78,depthWrite:false,side:2}),800,'ONE_WAY_ARROWS')
}
// Asked in every picture, looks twice a second. True once, after a moment of driving against a one-way street.
export function againstOneWay(net){
  let t=0,wrong=0,quiet=0
  return (car,dt)=>{
    t+=dt;quiet-=dt;if(t<.5)return false
    const near=Math.abs(car.speed)>2.5&&net.near(car.x,car.z,6).filter(s=>net.way(s.edge).k!=='turn'),dot=s=>(net.ux[s.edge]*car.hx+net.uz[s.edge]*car.hz)*Math.sign(car.speed)
    const bad=near&&near.length&&!near.some(s=>dot(s)>-.35)&&(w=>w.one&&!w.both)(net.way(near[0].edge))&&dot(near[0])<-.7
    wrong=bad?wrong+t:0;t=0
    if(wrong<1.4||quiet>0)return false
    quiet=25;wrong=0;return true
  }
}
