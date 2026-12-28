// The roads of the mountain. The map knows where they run, and a grid of 40 m how high the land is. A road laid flat on that would hang askew on the slope,
// with one wheel in the ground and the other in the air. So every road gets a bed, as its builders gave it one: level from edge to edge, smooth along its way,
// and on both sides a bank that goes over into the hill. geography.js asks here for the height of the ground: grass, asphalt, posts, wheels and paws stand on one
// and the same. No three.js here: tests and robots use it too.
const {min,max,hypot,floor,ceil,round,abs}=Math
// West of this line lie the hills; everything east of it is flat.
export const HILLS=-3600
// Metres of level ground beside the asphalt; how steep a bank is, and how much steeper further out; how far a bank can reach; a point of the road every STEP.
export const SHOULDER=1.9,OUT=13.8
// A strip of gravel beside the asphalt of a big road.
export const GRAVEL=.75
const BANK=.8,MORE=.05,STEP=6,CELL=16,BLOCK=512,ROW=BLOCK/CELL
export const hilly=(a,b)=>min(a[0],b[0])<HILLS
const main=k=>/^(motorway|trunk|primary|secondary|tertiary)/.test(k)
const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))

// ponds: the outlines of all water. Those on the hill get a level of their own, a shore that is level all round, and banks like a road's.
// natural(x,z): the hill as the grid has it. width(road): metres. places: rectangles with a ground of their own, where a road keeps the height of the hill.
export function roadBeds(roads,natural,{width,places=[],ponds=[]}){
  const west=places.filter(r=>r[0]<HILLS)
  const off=(x,z)=>{let d=Infinity;for(const [a,b,c,e] of west)d=min(d,hypot(max(a-x,0,x-c),max(b-z,0,z-e)));return d}
  // ---------- nodes and links: every corner of a road, and points between them
  const ids=new Map(),X=[],Z=[],A=[],B=[],half=[],own=[],strong=[],list=[]
  const node=(x,z)=>{const k=round(x*10)*1e6+round(z*10);let i=ids.get(k);if(i===undefined){i=X.length;ids.set(k,i);X.push(x);Z.push(z)}return i}
  for(const road of roads){
    let first=A.length
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i];if(!hilly(a,b))continue
      const l=hypot(b[0]-a[0],b[1]-a[1]);if(l<.1)continue
      const n=max(1,ceil(l/STEP));let from=node(...a)
      for(let k=1;k<=n;k++){
        const to=k===n?node(...b):node(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);if(to===from)continue
        A.push(from);B.push(to);half.push(width(road)/2);own.push(list.length);strong.push(main(road.k));from=to
      }
    }
    if(A.length>first)list.push({road,first,count:A.length-first})
  }
  const n=X.length,m=A.length,N=new Float64Array(n),Y=new Float64Array(n),still=new Uint8Array(n),pull=new Float64Array(n).fill(.045),deg=new Uint32Array(n+1)
  for(let i=0;i<n;i++){N[i]=Y[i]=X[i]>=HILLS?0:natural(X[i],Z[i]);still[i]=X[i]>=HILLS||off(X[i],Z[i])<4?1:0}
  // ---------- smooth along the way: a big road over some 65 m, a lane over 20. Where they meet, the lane follows the big one.
  for(let k=0;k<m;k++){deg[A[k]+1]++;deg[B[k]+1]++;if(strong[k])pull[A[k]]=pull[B[k]]=.0042}
  for(let i=0;i<n;i++)deg[i+1]+=deg[i]
  const to=new Uint32Array(2*m),by=new Uint32Array(2*m),weight=new Float64Array(2*m),fill=new Uint32Array(n)
  for(let k=0;k<m;k++)for(const [p,q] of [[A[k],B[k]],[B[k],A[k]]]){const e=deg[p]+fill[p]++;to[e]=q;by[e]=k;weight[e]=(strong[k]?1:.05)/max(1,hypot(X[p]-X[q],Z[p]-Z[q]))}
  // The two halves of a divided road lie side by side at one height.
  const twin=new Int32Array(n).fill(-1),halves=new Map(),spot=(x,z)=>floor(x/18)*8192+floor(z/18)
  for(let k=0;k<m;k++)if(strong[k]&&list[own[k]].road.one){const l=hypot(X[B[k]]-X[A[k]],Z[B[k]]-Z[A[k]])||1,o={i:A[k],own:own[k],u:(X[B[k]]-X[A[k]])/l,v:(Z[B[k]]-Z[A[k]])/l},c=spot(X[o.i],Z[o.i]),l2=halves.get(c);if(l2)l2.push(o);else halves.set(c,[o])}
  for(const l of halves.values())for(const p of l){
    let best=17;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const q of halves.get(spot(X[p.i]+18*i,Z[p.i]+18*j))??[]){const d=hypot(X[q.i]-X[p.i],Z[q.i]-Z[p.i]);if(q.own!==p.own&&d<best&&abs(p.u*q.u+p.v*q.v)>.8){best=d;twin[p.i]=q.i}}
  }
  for(let turn=0;turn<120;turn++)for(let j=0;j<n;j++){
    const i=turn&1?n-1-j:j;if(still[i])continue
    let s=0,w=0;for(let e=deg[i];e<deg[i+1];e++){s+=weight[e]*Y[to[e]];w+=weight[e]}
    if(twin[i]>=0){s+=.4*Y[twin[i]];w+=.4}
    if(w)Y[i]=(s/w+pull[i]*N[i])/(1+pull[i])
  }
  // ---------- which links are near a spot: blocks of 512 m, and in each one cells of 16 m, sorted when somebody asks there for the first time
  const blocks=new Map(),key=(i,j)=>i*8192+j
  const spread=(k,size,put)=>{
    const a=A[k],b=B[k],r=half[k]+SHOULDER+OUT
    for(let i=floor((min(X[a],X[b])-r)/size);i<=floor((max(X[a],X[b])+r)/size);i++)for(let j=floor((min(Z[a],Z[b])-r)/size);j<=floor((max(Z[a],Z[b])+r)/size);j++)put(i,j)
  }
  for(let k=0;k<m;k++)spread(k,BLOCK,(i,j)=>{const c=key(i,j),b=blocks.get(c);if(b)b.links.push(k);else blocks.set(c,{i:i*ROW,j:j*ROW,links:[k],cells:null})})
  function sort(b){
    b.cells=new Array(ROW*ROW)
    for(const k of b.links)spread(k,CELL,(i,j)=>{i-=b.i;j-=b.j;if(i<0||j<0||i>=ROW||j>=ROW)return;const c=i*ROW+j;(b.cells[c]??=[]).push(k)})
    return b
  }
  function near(x,z){
    const b=blocks.get(key(floor(x/BLOCK),floor(z/BLOCK)));if(!b)return
    return (b.cells?b:sort(b)).cells[(floor(x/CELL)-b.i)*ROW+floor(z/CELL)-b.j]
  }
  // ---------- ponds: {p, shore: how high its edge lies, level: the height of the water, or null where the land beside it is flat and terrain.js cuts it out}
  const pools=[],pond=new Map()
  for(const p of ponds){
    const h=p.map(q=>q[0]>=HILLS?0:natural(...q)).sort((a,b)=>a-b);if(h.at(-1)<.06)continue
    const flat=p.some(q=>q[0]>HILLS-3),shore=flat?0:h[floor(h.length*.3)],o={p,shore,level:flat?null:shore-.45,box:[min(...p.map(q=>q[0])),min(...p.map(q=>q[1])),max(...p.map(q=>q[0])),max(...p.map(q=>q[1]))]}
    pools.push(o);for(let i=floor((o.box[0]-OUT-3)/CELL);i<=floor((o.box[2]+OUT+3)/CELL);i++)for(let j=floor((o.box[1]-OUT-3)/CELL);j<=floor((o.box[3]+OUT+3)/CELL);j++){const c=i*8192+j,l=pond.get(c);if(l)l.push(o);else pond.set(c,[o])}
  }
  // Metres to the edge of a pond, less than nothing inside.
  function brink({p},x,z){
    let inside=false,d=Infinity
    for(let i=0,j=p.length-1;i<p.length;j=i++){
      const [a,b]=p[i],[c,e]=p[j],u=c-a,v=e-b,t=min(1,max(0,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));d=min(d,(x-a-u*t)**2+(z-b-v*t)**2)
      if((b>z)!==(e>z)&&x<a+u*(z-b)/v)inside=!inside
    }
    return (inside?-1:1)*Math.sqrt(d)
  }
  function bank(x,z,h,list){
    for(const o of list){
      const d=brink(o,x,z);if(d<=0)return o.shore+max(-2.1,d*.75)
      const out=max(0,d-1.5),reach=out*(BANK+MORE*out);h=min(o.shore+reach,max(o.shore-reach,h))
    }
    return h
  }
  let D=0,T=0
  const edge=k=>half[k]+(strong[k]?GRAVEL:0)
  function measure(k,x,z){const a=A[k],b=B[k],u=X[b]-X[a],v=Z[b]-Z[a];T=min(1,max(0,((x-X[a])*u+(z-Z[a])*v)/(u*u+v*v)));D=hypot(x-X[a]-u*T,z-Z[a]-v*T)}
  // The height at a spot whose natural height is h. Every road that passes by has its say, at the point where it comes closest: it wants its bed level, and
  // beside it no more than the slope of a bank. The nearer one counts more. Two legs of a hairpin bend are two roads.
  let sum=0,all=0
  function say(k,d,t,h){
    const out=max(0,d-edge(k)-SHOULDER),reach=out*(BANK+MORE*out),bed=Y[A[k]]+(Y[B[k]]-Y[A[k]])*t,w=1/((out*out+.04)**2*(d*d+2))
    sum+=w*min(bed+reach,max(bed-reach,h));all+=w
  }
  function at(x,z,h){
    const list=near(x,z),wet=pond.size&&pond.get(floor(x/CELL)*8192+floor(z/CELL));if(wet)h=bank(x,z,h,wet);if(!list)return h
    sum=all=0;let last=-2,road=-1,d=Infinity,t=0,falls=false
    for(const k of list){
      measure(k,x,z)
      if(k===last+1&&own[k]===road){if(D<d)falls=true;else{if(falls)say(last,d,t,h);falls=false}}
      else{if(falls)say(last,d,t,h);falls=true}
      last=k;road=own[k];d=D;t=T
    }
    if(falls)say(last,d,t,h)
    const y=sum/all
    if(!west.length)return y
    const far=off(x,z);return far>=14?y:h+(y-h)*smooth(far/14)
  }
  return {
    at,roads:list,links:m,X,Z,Y,N,A,B,half,own,near,
    // The link in which a road goes on behind the end of link k: the next one of the same street, or the one of another street that lies straightest ahead and
    // is as wide. -1: it ends, or it runs into a bigger one.
    next(k,end){
      const i=end?B[k]:A[k],o=end?k+1:k-1;if(o>=0&&o<m&&own[o]===own[k]&&(end?A[o]===i:B[o]===i))return o
      const j=end?A[k]:B[k],l=hypot(X[i]-X[j],Z[i]-Z[j])||1;let best=.35,found=-1
      for(let e=deg[i];e<deg[i+1];e++){
        const q=by[e],t=to[e];if(q===k||strong[q]!==strong[k]||abs(half[q]-half[k])>1.3)continue
        const c=((X[t]-X[i])*(X[i]-X[j])+(Z[t]-Z[i])*(Z[i]-Z[j]))/l/(hypot(X[t]-X[i],Z[t]-Z[i])||1);if(c>best){best=c;found=q}
      }
      return found
    },
    strong,
    // Metres from the edge of the nearest road, gravel and all, less than nothing on it; up to 20.
    gap(x,z){let g=20;const list=near(x,z);if(list)for(const k of list){measure(k,x,z);g=min(g,D-edge(k))}return g},
    pools,
    // Metres to the nearest edge of a pond, up to 20.
    brink(x,z){let g=20;for(const o of pond.get(floor(x/CELL)*8192+floor(z/CELL))??[])g=min(g,abs(brink(o,x,z)));return g},
    // A point of a link, t from 0 to 1.
    along(k,t){return [X[A[k]]+(X[B[k]]-X[A[k]])*t,Z[A[k]]+(Z[B[k]]-Z[A[k]])*t]},
    inPlace:(x,z)=>off(x,z)<=0,
  }
}
