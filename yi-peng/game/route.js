// The way from here to there. Two networks of streets: one for wheels, where one-way streets stay one-way and nobody drives over a
// market, and one for feet, with the lanes, stairs and footways as well. A search over the pieces of street, not over the corners,
// so that a turn has its price. No three.js, no page: everything here can be tried out on a bare map.
import {roadWidth} from './geography.js'

const {abs,min,max,hypot,sqrt,ceil,floor,round,sign,atan2,PI}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),wrap=a=>atan2(Math.sin(a),Math.cos(a))
const CELL=64

// Metres a second a careful driver goes, by the kind of street.
const PACE={motorway:19,trunk:17,primary:15,secondary:12.5,tertiary:10.5,unclassified:8.5,residential:7,service:4.5}
export const cruise=k=>PACE[k?.replace('_link','')]??7
// Narrow lanes are for those who live there: a car takes them when it saves something.
const dear=k=>(/^(residential|unclassified|service)$/.test(k)?1.4:1)/cruise(k)
// What a metre on foot is worth: along a big road nobody likes to walk.
const DULL={motorway:4,trunk:3,primary:1.55,secondary:1.22,tertiary:1.1,unclassified:1.05,residential:1,service:1,footway:.96,pedestrian:.92,path:1,steps:1.3,zone:1}
// Prices of a turn, in seconds for a car: to the left one keeps to the kerb, to the right one waits for the others.
const LEFT=1.5,RIGHT=5,ROUND=26

// ways: [{p:[[x,z],...], k, n, one, lanes, half, price}]. half: half its width. price: what a metre costs. Every piece is an edge,
// in both directions unless the street is one-way.
export function network(ways,{turns=false}={}){
  const ids=new Map(),X=[],Z=[],A=[],B=[],W=[]
  const node=([x,z])=>{
    const key=round(x*10)*1e6+round(z*10);let i=ids.get(key)
    if(i===undefined){i=X.length;ids.set(key,i);X.push(x);Z.push(z)}
    return i
  }
  for(let w=0;w<ways.length;w++){
    const {p,one,pairs}=ways[w]
    // `pairs`: single pieces with a direction of their own, four numbers each.
    if(pairs)for(let i=0;i<pairs.length;i+=4){const a=node([pairs[i],pairs[i+1]]),b=node([pairs[i+2],pairs[i+3]]);if(a!==b){A.push(a);B.push(b);W.push(w)}}
    else for(let i=1;i<p.length;i++){
      const a=node(p[i-1]),b=node(p[i]);if(a===b)continue
      A.push(a);B.push(b);W.push(w)
      if(!one){A.push(b);B.push(a);W.push(w)}
    }
  }
  const n=A.length,nn=X.length,len=new Float32Array(n),ux=new Float32Array(n),uz=new Float32Array(n),cost=new Float32Array(n)
  const first=new Uint32Array(nn+1),out=new Uint32Array(n),fill=new Uint32Array(nn),back=new Int32Array(n).fill(-1)
  for(let e=0;e<n;e++){
    const dx=X[B[e]]-X[A[e]],dz=Z[B[e]]-Z[A[e]],d=hypot(dx,dz);len[e]=d;ux[e]=dx/d;uz[e]=dz/d
    cost[e]=d*ways[W[e]].price;first[A[e]+1]++
  }
  for(let i=0;i<nn;i++)first[i+1]+=first[i]
  for(let e=0;e<n;e++)out[first[A[e]]+fill[A[e]]++]=e
  for(let e=0;e<n;e++)for(let i=first[B[e]];i<first[B[e]+1];i++)if(B[out[i]]===A[e]){back[e]=out[i];break}
  // How many streets meet at a corner: two are only a bend.
  const meet=new Uint8Array(nn),seen=new Map()
  for(let e=0;e<n;e++)for(const [a,b] of [[A[e],B[e]],[B[e],A[e]]]){
    let s=seen.get(a);if(!s)seen.set(a,s=new Set());if(!s.has(b)){s.add(b);meet[a]=min(255,s.size)}
  }
  seen.clear()
  const cells=new Map()
  for(let e=0;e<n;e++){
    const x0=X[A[e]],z0=Z[A[e]],x1=X[B[e]],z1=Z[B[e]]
    for(let i=floor(min(x0,x1)/CELL);i<=floor(max(x0,x1)/CELL);i++)for(let j=floor(min(z0,z1)/CELL);j<=floor(max(z0,z1)/CELL);j++){
      const key=i*8192+j;let list=cells.get(key);if(!list)cells.set(key,list=[]);list.push(e)
    }
  }
  const net={ways,n,X,Z,A,B,W,len,ux,uz,cost,first,out,back,meet,turns,
    way:e=>ways[W[e]],
    // Edges that pass within `reach` of a spot: how far along the foot of the perpendicular is, how far off, and on which side.
    near(x,z,reach){
      const list=[],found=new Set()
      for(let i=floor((x-reach)/CELL);i<=floor((x+reach)/CELL);i++)for(let j=floor((z-reach)/CELL);j<=floor((z+reach)/CELL);j++){
        for(const e of cells.get(i*8192+j)??[]){
          if(found.has(e))continue
          found.add(e)
          const dx=x-X[A[e]],dz=z-Z[A[e]],at=clamp(dx*ux[e]+dz*uz[e],0,len[e]),px=X[A[e]]+ux[e]*at,pz=Z[A[e]]+uz[e]*at,off=hypot(x-px,z-pz)
          if(off<=reach)list.push({edge:e,at,off,left:dx*uz[e]-dz*ux[e],x:px,z:pz})
        }
      }
      return list.sort((a,b)=>a.off-b.off)
    }}
  search(net)
  return net
}

// To the right is positive, as one drives.
export const bend=(net,e,f)=>atan2(net.ux[e]*net.uz[f]-net.uz[e]*net.ux[f],net.ux[e]*net.ux[f]+net.uz[e]*net.uz[f])
function price(net,e,f){
  if(!net.turns)return 0
  if(net.B[f]===net.A[e])return ROUND
  if(net.meet[net.B[e]]<3)return 0
  const a=bend(net,e,f);return abs(a)<.5?0:abs(a)>2.6?ROUND*.6:a>0?RIGHT:LEFT
}

// A* over the edges. starts: [{edge,at,cost}], goals: [{edge,at,cost}]: `at` metres from the beginning of the edge.
// Gives {edges, from, to, cost, metres} or null.
function search(net){
  const {n,X,Z,A,B,len,cost,first,out}=net,G=new Float64Array(n),from=new Int32Array(n),mark=new Uint32Array(n),done=new Uint32Array(n)
  let round_=0,cheapest=Infinity
  for(const w of net.ways)cheapest=min(cheapest,w.price)
  const heap=[],key=[]
  const push=(e,f)=>{let i=heap.length;heap.push(e);key.push(f);while(i){const p=(i-1)>>1;if(key[p]<=key[i])break;[heap[p],heap[i]]=[heap[i],heap[p]];[key[p],key[i]]=[key[i],key[p]];i=p}}
  const pop=()=>{
    const top=heap[0],e=heap.pop(),k=key.pop()
    if(heap.length){heap[0]=e;key[0]=k;let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&key[c+1]<key[c])c++;if(key[c]>=key[i])break;[heap[c],heap[i]]=[heap[i],heap[c]];[key[c],key[i]]=[key[i],key[c]];i=c}}
    return top
  }
  // blocked: a Map edge -> what it costs more, for a street that has just turned out to be closed.
  net.find=(starts,goals,{blocked=null,limit=Infinity}={})=>{
    if(!starts.length||!goals.length)return null
    round_++;heap.length=key.length=0
    const ends=new Map();let gx=0,gz=0,spread=0
    for(const g of goals){ends.set(g.edge,g);gx+=X[A[g.edge]]+net.ux[g.edge]*g.at;gz+=Z[A[g.edge]]+net.uz[g.edge]*g.at}
    gx/=goals.length;gz/=goals.length
    for(const g of goals)spread=max(spread,hypot(X[A[g.edge]]+net.ux[g.edge]*g.at-gx,Z[A[g.edge]]+net.uz[g.edge]*g.at-gz))
    const guess=e=>max(0,hypot(X[B[e]]-gx,Z[B[e]]-gz)-spread)*cheapest
    let best=null,least=limit
    // On the very street, and ahead: straight there.
    for(const s of starts){
      const g=ends.get(s.edge)
      if(g&&g.at>=s.at-.01){const c=(s.cost??0)+(g.cost??0)+cost[s.edge]*(g.at-s.at)/len[s.edge];if(c<least){least=c;best={edges:[s.edge],from:s.at,to:g.at,cost:c}}}
    }
    for(const s of starts){
      const c=(s.cost??0)+cost[s.edge]*(1-s.at/len[s.edge])
      if(mark[s.edge]===round_&&G[s.edge]<=c)continue
      G[s.edge]=c;from[s.edge]=-1;mark[s.edge]=round_;push(s.edge,c+guess(s.edge))
    }
    const begin=new Map(starts.map(s=>[s.edge,s]));let last=-1
    while(heap.length){
      if(key[0]>=least)break
      const e=pop();if(done[e]===round_)continue
      done[e]=round_
      const b=B[e]
      for(let i=first[b];i<first[b+1];i++){
        const f=out[i],turn=G[e]+price(net,e,f),g=ends.get(f)
        if(g){const c=turn+(g.cost??0)+cost[f]*g.at/len[f]+(blocked?.get(f)??0);if(c<least){least=c;last=e;best={end:f,to:g.at,cost:c}}}
        const c=turn+cost[f]+(blocked?.get(f)??0)
        if(done[f]===round_||mark[f]===round_&&G[f]<=c)continue
        G[f]=c;from[f]=e;mark[f]=round_;push(f,c+guess(f))
      }
    }
    if(!best)return null
    if(best.end!==undefined){
      const edges=[best.end];for(let e=last;e>=0;e=from[e])edges.push(e)
      edges.reverse();best={edges,from:begin.get(edges[0]).at,to:best.to,cost:best.cost}
    }
    best.metres=best.edges.reduce((sum,e)=>sum+len[e],0)-best.from-(len[best.edges.at(-1)]-best.to)
    return best
  }
}

// How far it is to every street, from here: {cost, metres} up to the end of each edge.
export function spread(net,starts){
  const {n,A,B,len,cost,first,out}=net,C=new Float32Array(n).fill(Infinity),M=new Float32Array(n),done=new Uint8Array(n),cells=[]
  // Buckets of two seconds (or metres) instead of a heap: fast, and near enough for a list of places.
  const wide=net.turns?2:14,put=(e,c)=>{const k=floor(c/wide);(cells[k]??=[]).push(e)}
  for(const s of starts){const c=(s.cost??0)+cost[s.edge]*(1-s.at/len[s.edge]);if(c<C[s.edge]){C[s.edge]=c;M[s.edge]=len[s.edge]-s.at;put(s.edge,c)}}
  for(let k=0;k<cells.length;k++)for(let j=0;j<(cells[k]?.length??0);j++){
    const e=cells[k][j];if(done[e]||floor(C[e]/wide)<k)continue
    done[e]=1
    for(let i=first[B[e]];i<first[B[e]+1];i++){const f=out[i],c=C[e]+price(net,e,f)+cost[f];if(c<C[f]-1e-3){C[f]=c;M[f]=M[e]+len[f];done[f]=0;put(f,c)}}
  }
  return {to(goals){
    let best=null
    for(const g of goals){
      const e=g.edge,back=1-g.at/len[e],c=C[e]-cost[e]*back+(g.cost??0);if(c<(best?.cost??Infinity)&&c>=0)best={cost:c,metres:max(0,M[e]-len[e]*back)}
    }
    // On the very street where one stands.
    for(const g of goals)for(const s of starts)if(g.edge===s.edge&&g.at>=s.at){const c=(s.cost??0)+(g.cost??0)+cost[g.edge]*(g.at-s.at)/len[g.edge];if(c<(best?.cost??Infinity))best={cost:c,metres:g.at-s.at}}
    return best
  }}
}

// ---- the two networks of the city
const half=r=>roadWidth(r)/2
const row=(r,price,more={})=>({p:r.p,k:r.k,n:r.n??'',one:Boolean(r.one),lanes:max(1,floor((r.lanes||1)/(r.one?1:2))),half:half(r),price,...more})
// graph: what the traffic drives on (city/src/world.js). extra: streets that the traffic does not know, up the mountain and to the sea.
export function wheels(graph,extra=[]){
  const known=new Map(),narrow=new Map()
  for(const {a,b,road,narrow:tight} of graph.edges){
    if(!a.ok||!b.ok)continue
    const map=tight?narrow:known;let r=map.get(road)
    if(!r)map.set(road,r={...row({...road,p:null},dear(road.k==='turn'?'tertiary':road.k)),one:true,both:!road.one,pairs:[],...tight?{lanes:1}:{}})
    r.pairs.push(a.x,a.z,b.x,b.z)
  }
  return network([...known.values(),...narrow.values(),...extra.map(r=>({...row(r,dear(r.k)),both:!r.one}))],{turns:true})
}
// paths: city/paths.json. inside(x,z): the six modelled places, where only the ways of kind "zone" lead through.
export function feet(roads,paths,inside=()=>false){
  const ways=[],outside=p=>{
    // The pieces of a street that lie outside of the modelled places.
    const list=[];let now=[p[0]]
    for(let i=1;i<p.length;i++){
      if(inside((p[i][0]+p[i-1][0])/2,(p[i][1]+p[i-1][1])/2)){if(now.length>1)list.push(now);now=[p[i]]}else now.push(p[i])
    }
    if(now.length>1)list.push(now)
    return list
  }
  // keep: a road that runs on through a modelled place, the one up the mountain.
  for(const r of roads)for(const p of r.keep?[r.p]:outside(r.p))ways.push(row({...r,one:false,p},DULL[r.k?.replace('_link','')]??1.1,{street:true}))
  for(const {k,p,n=''} of paths)for(const q of k==='zone'?[p]:outside(p))ways.push({p:q,k,n,one:false,lanes:1,half:k==='service'?1.7:k==='pedestrian'?2:.9,price:DULL[k]??1,street:false})
  return network(ways)
}
// The paths of the file: decimetres, every point from the one before.
export function readPaths({paths}){
  return paths.map(({k,n,d})=>{const p=[];let x=0,z=0;for(let i=0;i<d.length;i+=2){x+=d[i];z+=d[i+1];p.push([x/10,z/10])}return {k,n:n??'',p}})
}
export function packPath(p){const d=[];let x=0,z=0;for(const [u,v] of p){const a=round(u*10),b=round(v*10);d.push(a-x,b-z);x=a;z=b}return d}

// ---- from the streets to the line that somebody follows
// The left is where one drives. Where cars go on edge e, to the left of its middle: lane 0 is at the kerb. The same numbers as in drivers.js.
export function laneOf(way,lane=0){
  const m=way.lanes,wide=way.half*2,both=way.both??!way.one,pitch=min(3.3,wide/(both?m*2:m))
  return (both?min(wide/2-1.32,(m-1)*pitch+2.4):(m-1)*pitch/2)-pitch*clamp(lane,0,m-1)
}
// Points along a route, about `step` metres apart, `aside(e,at,s,i)` metres to the left of the middle of each street, corners rounded.
// Gives {x,z,s,leg,length}: s the metres from the start, leg which of the route's edges a point belongs to.
export function trace(net,route,aside,{step=2,radius=6}={}){
  const {edges,from,to}=route,{X,Z,A,len,ux,uz}=net,x=[],z=[],s=[],leg=[]
  const add=(px,pz,e)=>{
    const i=x.length
    if(i){const d=hypot(px-x[i-1],pz-z[i-1]);if(d<.08)return;s.push(s[i-1]+d)}else s.push(0)
    x.push(px);z.push(pz);leg.push(e)
  }
  const on=(e,at,o)=>[X[A[e]]+ux[e]*at+uz[e]*o,Z[A[e]]+uz[e]*at-ux[e]*o]
  let way=0
  for(let i=0;i<edges.length;i++){
    const e=edges[i],a=i?0:from,b=i===edges.length-1?to:len[e],l=len[e]
    const before=i?min(radius,l/2,len[edges[i-1]]/2):0,after=i<edges.length-1?min(radius,l/2,len[edges[i+1]]/2):0
    const p=max(a,before),q=min(b,l-after)
    if(q>=p){
      const n=max(1,ceil((q-p)/step))
      for(let k=0;k<=n;k++){const at=p+(q-p)*k/n;add(...on(e,at,aside(e,at,way+at-a,i)),i)}
    }
    if(after){
      const f=edges[i+1],o0=aside(e,l-after,way+l-after-a,i),o1=aside(f,after,way+l+after-a,i+1),[x0,z0]=on(e,l-after,o0),[x3,z3]=on(f,after,o1)
      const cross=ux[e]*uz[f]-uz[e]*ux[f];let h0=after*4/3*.55,h1=h0
      if(abs(cross)>.3){const dx=x3-x0,dz=z3-z0;h0=min(h0,max(.1,(dx*uz[f]-dz*ux[f])/cross)*.66);h1=min(h1,max(.1,(ux[e]*dz-uz[e]*dx)/cross)*.66)}
      const n=max(2,ceil(hypot(x3-x0,z3-z0)/min(step,1.4)))
      for(let k=1;k<n;k++){
        const t=k/n,r=1-t,c0=r*r*r,c1=3*r*r*t,c2=3*r*t*t,c3=t*t*t
        add(c0*x0+c1*(x0+ux[e]*h0)+c2*(x3-ux[f]*h1)+c3*x3,c0*z0+c1*(z0+uz[e]*h0)+c2*(z3-uz[f]*h1)+c3*z3,t<.5?i:i+1)
      }
    }
    way+=b-a
  }
  return {x,z,s,leg,length:s.at(-1)??0}
}
export function line(points){
  const x=[],z=[],s=[]
  for(const [u,v] of points){const i=x.length;if(i){const d=hypot(u-x[i-1],v-z[i-1]);if(d<.05)continue;s.push(s[i-1]+d)}else s.push(0);x.push(u);z.push(v)}
  return {x,z,s,leg:null,length:s.at(-1)??0}
}
// Where one is after `d` metres, and which way it goes on.
export function along(path,d,out={}){
  const {x,z,s}=path,n=x.length;d=clamp(d,0,path.length)
  let lo=1,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(s[m]<d)lo=m+1;else hi=m}
  if(n<2){out.x=x[0];out.z=z[0];out.hx=0;out.hz=1;out.i=0;return out}
  const d0=s[lo-1],t=(d-d0)/((s[lo]-d0)||1),dx=x[lo]-x[lo-1],dz=z[lo]-z[lo-1],l=hypot(dx,dz)||1
  out.x=x[lo-1]+dx*t;out.z=z[lo-1]+dz*t;out.hx=dx/l;out.hz=dz/l;out.i=lo-1
  return out
}
// How far somebody at (px,pz) has come, looking from `d` a little back and `reach` metres ahead: {d,off}.
export function progress(path,px,pz,d,reach=14,behind=5){
  const {x,z,s}=path,n=x.length;let best=Infinity,at=d
  let i=1;{let lo=1,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(s[m]<d-behind)lo=m+1;else hi=m}i=lo}
  for(;i<n&&s[i-1]<=d+reach;i++){
    const dx=x[i]-x[i-1],dz=z[i]-z[i-1],q=dx*dx+dz*dz||1,t=clamp(((px-x[i-1])*dx+(pz-z[i-1])*dz)/q,0,1),off=hypot(px-x[i-1]-dx*t,pz-z[i-1]-dz*t)
    // Of two pieces equally near, the one nearer to where one was.
    const here=s[i-1]+(s[i]-s[i-1])*t,c=off+abs(here-d)*.02
    if(c<best){best=c;at=here}
  }
  const p=along(path,at);return {d:at,off:hypot(px-p.x,pz-p.z)}
}
// How fast a car may go at every point: by the street, by the bend (a: metres a second squared to the side), and so that it can still
// brake for what comes, down to `end` at the end.
export function speeds(path,limit,{side=2.7,brake=2.4,end=0}={}){
  const {x,z,s}=path,n=x.length,v=new Float32Array(n)
  for(let i=0;i<n;i++){
    v[i]=limit(i)
    // The bend over six metres on either side: a kink in the map is no corner.
    let a=i,b=i;while(a>0&&s[i]-s[a]<6)a--;while(b<n-1&&s[b]-s[i]<6)b++
    if(a===i||b===i)continue
    const ax=x[i]-x[a],az=z[i]-z[a],bx=x[b]-x[i],bz=z[b]-z[i],turn=abs(atan2(ax*bz-az*bx,ax*bx+az*bz)),r=(s[b]-s[a])/2/max(turn,1e-3)
    v[i]=min(v[i],max(2.1,sqrt(side*r)))
  }
  v[n-1]=min(v[n-1],end)
  for(let i=n-2;i>=0;i--)v[i]=min(v[i],sqrt(v[i+1]**2+2*brake*(s[i+1]-s[i])))
  return v
}

// ---- what a guide says on the way
export const tidy=name=>(name??'').replace(/^ถนน\s+/,'ถนน').replace(/ซอย\s*(\d)/,'ซอย $1').replace(/^(\d)/,'ซอย $1').trim()
// The turns of a route: [{s, kind, name}] with s in metres from the start. kind: left, right, bear_left, bear_right, round, on.
export function turnList(net,route){
  const {edges,from,to}=route,{len,B,meet}=net,list=[],at=[-from];for(const e of edges)at.push(at.at(-1)+len[e])
  const total=at.at(-1)-(len[edges.at(-1)]-to)
  // Which way the route goes `d` metres before or after corner i.
  const dir=(i,d)=>{
    let x=0,z=0,left=d
    for(let k=d>0?i:i-1;k>=0&&k<edges.length&&abs(left)>.01;k+=sign(d)){const l=min(abs(left),len[edges[k]]);x+=net.ux[edges[k]]*l;z+=net.uz[edges[k]]*l;left-=sign(d)*l}
    return atan2(x,z)
  }
  const nameAt=(i,reach=45)=>{for(let k=i,d=0;k<edges.length&&d<reach;d+=len[edges[k++]]){const n=tidy(net.way(edges[k]).n);if(n)return n}return ''}
  let name=nameAt(0)
  for(let i=1;i<edges.length;i++){
    if(at[i]<=1||at[i]>=total-1)continue
    const node=B[edges[i-1]],next=nameAt(i),turn=wrap(dir(i-1+1,-13)-dir(i,13)),fork=meet[node]>2
    // Positive is to the right here as well: yaw grows to the left.
    const a=abs(turn),kind=a>2.3?'round':a>.95?turn>0?'right':'left':a>.45?turn>0?'bear_right':'bear_left':'on'
    if(!fork&&kind!=='round'){if(next)name=next;continue}
    if(kind==='on'&&(!next||next===name))continue
    const one={s:max(0,at[i]),leg:i,kind,name:next,angle:turn},before=list.at(-1)
    // Two corners close together are one turn: the sharper one, or right about when both go the same way.
    if(before&&one.s-before.s<17){
      const both=before.angle+turn
      if(abs(both)>2.3&&sign(before.angle)===sign(turn)){before.kind='round';before.angle=both;before.name=next||before.name}
      else if(abs(turn)>=abs(before.angle)){before.kind=kind;before.angle=turn;before.name=next||before.name}
      else if(next)before.name=next
    }else list.push(one)
    if(next)name=next
  }
  return list
}
