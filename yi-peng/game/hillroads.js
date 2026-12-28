// The roads of the mountain as one sees them. Somebody near: the land is cut to the beds of beds.js, with asphalt, paint and rails on it. Farther off: the coarse
// land as terrain.js made it, and the road as a ribbon over it. The grid of the land has a point every 40 m; where a road runs, its squares are cut into
// smaller ones, down to 1.25 m, as fine as the ground asks for. Where small squares meet large ones the large ones take their corners in: no gap, nowhere.
import * as T from 'three'
import {GRAVEL,HILLS,OUT,SHOULDER} from './beds.js'
import {UNSEEN} from './sight.js'

const SQUARE=40,LEAST=1.25,BIG=1600
export const CHUNK=160
const N=CHUNK/LEAST,{min,max,abs,floor,hypot}=Math
const major=k=>/^(motorway|trunk|primary|secondary|tertiary)/.test(k)
// Metres above the ground: a lane, a big road that crosses it, the paint; and the ribbon that lies over the coarse land.
const LANE=.03,ROAD=.045,PAINT=.06,OVER=.55,SUNK=.15

// Which squares of 40 m a bed touches, and which links lie in which chunk of 160 m.
export function sheets(beds){
  const chunks=new Map(),touched=new Set(),at=(i,j)=>i*8192+j
  const chunk=(i,j)=>{const k=at(i,j);let c=chunks.get(k);if(!c)chunks.set(k,c={i,j,x:i*CHUNK,z:j*CHUNK,squares:[],links:[],pools:[],made:null,ready:false,shown:false});return c}
  for(let k=0;k<beds.links;k++){
    const a=beds.A[k],b=beds.B[k],r=beds.half[k]+SHOULDER+OUT,x0=min(beds.X[a],beds.X[b]),x1=max(beds.X[a],beds.X[b]),z0=min(beds.Z[a],beds.Z[b]),z1=max(beds.Z[a],beds.Z[b])
    const [mx,mz]=beds.along(k,.5);chunk(floor(mx/CHUNK),floor(mz/CHUNK)).links.push(k)
    for(let i=floor((x0-r)/SQUARE);i<=floor((x1+r)/SQUARE);i++)for(let j=floor((z0-r)/SQUARE);j<=floor((z1+r)/SQUARE);j++){
      if(i*SQUARE>=HILLS||touched.has(at(i,j)))continue
      touched.add(at(i,j));chunk(floor(i/4),floor(j/4)).squares.push([i*SQUARE,j*SQUARE])
    }
  }
  for(const o of beds.pools){
    const [x0,z0,x1,z1]=o.box,r=OUT+3;if(o.level!==null)chunk(floor((x0+x1)/2/CHUNK),floor((z0+z1)/2/CHUNK)).pools.push(o)
    for(let i=floor((x0-r)/SQUARE);i<=floor((x1+r)/SQUARE);i++)for(let j=floor((z0-r)/SQUARE);j<=floor((z1+r)/SQUARE);j++){
      if(i*SQUARE>=HILLS||touched.has(at(i,j)))continue
      touched.add(at(i,j));chunk(floor(i/4),floor(j/4)).squares.push([i*SQUARE,j*SQUARE])
    }
  }
  return {chunks,touched:(x,z)=>touched.has(at(x/SQUARE,z/SQUARE))}
}

// The land of one chunk: {at, normal, index}, made in small steps. Everything about a square follows from where it lies, so that two chunks agree at their border.
const Y=new Float64Array((N+1)*(N+1)),H=new Float64Array((N+1)*(N+1)),ID=new Int32Array((N+1)*(N+1))
export function* landOf(chunk,geo,touched){
  const {beds,natural,groundAt}=geo,x0=chunk.x,z0=chunk.z;Y.fill(NaN);ID.fill(-1)
  const y=(x,z)=>{
    const i=(x-x0)/LEAST,j=(z-z0)/LEAST;if(i<0||j<0||i>N||j>N)return groundAt(x,z)
    const k=i*(N+1)+j;let v=Y[k];if(v!==v){H[k]=natural(x,z);v=Y[k]=x>=HILLS?H[k]:beds.at(x,z,H[k])}
    return v
  }
  const known=new Map()
  function split(x,z,w){
    if(w<=LEAST)return false
    const key=((x-x0+SQUARE)/LEAST*4096+(z-z0+SQUARE)/LEAST)*8+Math.log2(w/LEAST);let s=known.get(key);if(s!==undefined)return s
    const h=w/2,gap=beds.gap(x+h,z+h),r=w*.7072
    if(w>5&&gap<r+SHOULDER+1||w>10&&gap<r+9||w>2.5&&beds.pools.length&&beds.brink(x+h,z+h)<r+(w>5?6:0))s=true
    else{
      const a=y(x,z),b=y(x+w,z),c=y(x,z+w),e=y(x+w,z+w)
      const worst=max(abs(y(x+h,z)-(a+b)/2),abs(y(x,z+h)-(a+c)/2),abs(y(x+h,z+h)-(b+c)/2),abs(y(x+w,z+h)-(b+e)/2),abs(y(x+h,z+w)-(c+e)/2))
      // Under the asphalt two centimetres are the most.
      s=worst>(gap<r+.1?.02:w>2.5?.12:.3)
    }
    known.set(key,s);return s
  }
  function finer(x,z,w){
    let s=SQUARE,u=floor(x/s)*s,v=floor(z/s)*s;if(!touched(u,v))return false
    while(s>w){if(!split(u,v,s))return false;s/=2;if(x>=u+s)u+=s;if(z>=v+s)v+=s}
    return split(u,v,w)
  }
  const at=[],gain=[],index=[]
  function vertex(x,z){
    const k=(x-x0)/LEAST*(N+1)+(z-z0)/LEAST;if(ID[k]>=0)return ID[k]
    // Under the asphalt the grass lies a little deeper.
    const h=y(x,z);ID[k]=at.length/3;at.push(x,h-(beds.gap(x,z)<-.2?SUNK:0),z);gain.push(h-H[k]);return ID[k]
  }
  // The corners that the neighbours have on this edge.
  function edge(ax,az,dx,dz,w,nx,nz,ring,sure=false){
    const sx=min(ax,ax+dx*w,ax+nx*w),sz=min(az,az+dz*w,az+nz*w)
    if(!(sure?split(sx,sz,w):finer(sx,sz,w)))return
    const h=w/2,mx=ax+dx*h,mz=az+dz*h
    edge(ax,az,dx,dz,h,nx,nz,ring,true);ring.push(vertex(mx,mz));edge(mx,mz,dx,dz,h,nx,nz,ring,true)
  }
  function* square(x,z,w){
    if(split(x,z,w)){const h=w/2;yield* square(x,z,h);yield* square(x+h,z,h);yield* square(x,z+h,h);yield* square(x+h,z+h,h);if(w>4&&w<11)yield;return}
    const a=vertex(x,z),c=vertex(x,z+w),e=vertex(x+w,z+w),b=vertex(x+w,z),ring=[a]
    edge(x,z,0,1,w,-1,0,ring);ring.push(c);edge(x,z+w,1,0,w,0,1,ring);ring.push(e);edge(x+w,z+w,0,-1,w,1,0,ring);ring.push(b);edge(x+w,z,-1,0,w,0,-1,ring)
    if(ring.length===4)index.push(a,c,b,b,c,e)
    else{const m=vertex(x+w/2,z+w/2);for(let i=0;i<ring.length;i++)index.push(m,ring[i],ring[(i+1)%ring.length])}
  }
  for(const [x,z] of chunk.squares){yield* square(x,z,SQUARE);yield}
  // ---------- light: the slope of the coarse land as terrain.js smooths it, and what the bed adds. Where there is no bed the two meet without a seam.
  const slopes=new Map(),coarse=(i,j)=>{
    const k=i*64+j;let s=slopes.get(k);if(s)return s
    const X=x0+i*SQUARE,Z=z0+j*SQUARE,v=(a,b)=>natural(X+a*SQUARE,Z+b*SQUARE),c=v(0,0),E=v(1,0),W=v(-1,0),S=v(0,1),U=v(0,-1),SW=v(-1,1),NE=v(1,-1)
    s=[(2*(E-W)+S-SW+NE-U)/6/SQUARE,(2*(S-U)+SW-W+E-NE)/6/SQUARE];slopes.set(k,s);return s
  }
  const n=at.length/3,normal=new Float32Array(3*n),gx=new Float64Array(n),gz=new Float64Array(n),wide=new Float64Array(n)
  for(let i=0;i<index.length;i+=3){
    const [p,q,r]=[index[i],index[i+1],index[i+2]],ux=at[3*q]-at[3*p],uz=at[3*q+2]-at[3*p+2],vx=at[3*r]-at[3*p],vz=at[3*r+2]-at[3*p+2],area=ux*vz-vx*uz
    const du=gain[q]-gain[p],dv=gain[r]-gain[p],sx=du*vz-dv*uz,sz=dv*ux-du*vx,sign=area<0?-1:1
    for(const k of [p,q,r]){gx[k]+=sx*sign;gz[k]+=sz*sign;wide[k]+=area*sign}
  }
  yield
  for(let k=0;k<n;k++){
    const u=(at[3*k]-x0)/SQUARE,v=(at[3*k+2]-z0)/SQUARE,i=min(3,floor(u)),j=min(3,floor(v)),p=u-i,q=v-j,b=coarse(i+1,j),c=coarse(i,j+1),d=p+q<=1?coarse(i,j):coarse(i+1,j+1),kb=p+q<=1?p:1-q,kc=p+q<=1?q:1-p,kd=1-kb-kc
    const x=-(b[0]*kb+c[0]*kc+d[0]*kd+gx[k]/(wide[k]||1)),z=-(b[1]*kb+c[1]*kc+d[1]*kd+gz[k]/(wide[k]||1)),l=hypot(x,1,z)
    normal[3*k]=x/l;normal[3*k+1]=1/l;normal[3*k+2]=z/l
  }
  return {at,normal,index}
}

// Where a cross-section of a road stands at the beginning (end = 0) or the end (1) of a link: the point, and which way its left edge lies, longer in a bend.
export function section(beds,k,end){
  const {X,Z,A,B}=beds,i=end?B[k]:A[k],o=beds.next(k,end),of=q=>{const u=X[B[q]]-X[A[q]],v=Z[B[q]]-Z[A[q]],l=hypot(u,v);return [-v/l,u/l]}
  // A street that the map draws the other way round has its left on the right.
  const n=of(k),c=o<0?n:of(o),turned=o>=0&&(end?A[o]!==i:B[o]!==i),m=turned?[-c[0],-c[1]]:c,x=n[0]+m[0],z=n[1]+m[1],l=hypot(x,z)
  if(l<.2)return [X[i],Z[i],...n]
  const long=1/max(.5,(x*n[0]+z*n[1])/l);return [X[i],Z[i],x/l*long,z/l*long]
}

// Asphalt, paint and rails of one chunk, on the same ground.
export function* roadOf(chunk,geo){
  const {beds,groundAt}=geo,tar={at:[],color:[],index:[]},paint={at:[],index:[]},rail={at:[],color:[],index:[]}
  const quad=(o,a,b,c,d,color)=>{const f=o.at.length/3;o.at.push(...a,...b,...c,...d);if(color!==undefined)for(let i=0;i<4;i++)o.color.push(color,color*.98,color*.92);o.index.push(f,f+1,f+2,f,f+2,f+3)}
  for(const k of chunk.links){
    const {road,first}=beds.roads[beds.own[k]],half=beds.half[k],big=major(road.k),lift=big?ROAD:LANE,[ax,az,anx,anz]=section(beds,k,0),[bx,bz,bnx,bnz]=section(beds,k,1),[mx,mz]=beds.along(k,.5)
    if(beds.inPlace(mx,mz))continue
    const p=(s,up)=>{const x=ax+anx*s,z=az+anz*s;return [x,groundAt(x,z)+up,z]},q=(s,up)=>{const x=bx+bnx*s,z=bz+bnz*s;return [x,groundAt(x,z)+up,z]}
    const steps=[-1,-.5,0,.5,1].map(s=>s*half),from=steps.map(s=>p(s,lift)),to=steps.map(s=>q(s,lift)),shade=big?.135:.15
    for(let i=0;i<4;i++)quad(tar,from[i],from[i+1],to[i+1],to[i],shade)
    if(big)for(const s of [-1,1]){const a=p(s*(half-.01),lift-.012),b=p(s*(half+GRAVEL-.05),.03),c=q(s*(half+GRAVEL-.05),.03),d=q(s*(half-.01),lift-.012);if(s<0)quad(tar,b,a,d,c,.23);else quad(tar,a,b,c,d,.23)}
    const lanes=road.lanes||(road.one?1:2),l=hypot(bx-ax,bz-az)
    if(!(road.w&&road.w<5)&&lanes>1&&/^(motorway|trunk|primary|secondary|tertiary|residential)/.test(road.k)&&(k-first)%2===0&&l>2.5){
      const t=min(.5,1.9/l),ux=(bx-ax)/l,uz=(bz-az)/l,cut=v=>[ax+(bx-ax)*v,az+(bz-az)*v],[x0,z0]=cut(.5-t),[x1,z1]=cut(.5+t),w=.085,y0=groundAt(x0,z0)+PAINT,y1=groundAt(x1,z1)+PAINT
      quad(paint,[x0+uz*w,y0,z0-ux*w],[x0-uz*w,y0,z0+ux*w],[x1-uz*w,y1,z1+ux*w],[x1+uz*w,y1,z1-ux*w])
    }
    if(big)for(const s of [-1,1]){const i=s*(half-.3),o=s*(half-.18),e=[p(min(i,o),PAINT),p(max(i,o),PAINT),q(max(i,o),PAINT),q(min(i,o),PAINT)];quad(paint,...e)}
    if(big)for(const s of [-1,1])if(fenced(geo,k,s)){
      const S=s*(half+.95),I=S-s*.09,a=p(S,0),b=q(S,0),ai=p(I,0),bi=q(I,0),up=(v,h)=>[v[0],v[1]+h,v[2]]
      for(const [h0,out0,h1,out1] of [[.5,1,.58,0],[.58,0,.66,1],[.66,1,.74,0],[.74,0,.82,1]])quad(rail,up(out0?a:ai,h0),up(out0?b:bi,h0),up(out1?b:bi,h1),up(out1?a:ai,h1),out0?.42:.62)
      const ux=(bx-ax)/l*.06,uz=(bz-az)/l*.06,post=[[a[0]-ux,a[2]-uz],[a[0]+ux,a[2]+uz],[a[0]+ux+anx*s*.12,a[2]+uz+anz*s*.12],[a[0]-ux+anx*s*.12,a[2]-uz+anz*s*.12]]
      for(let i=0;i<4;i++){const [u,v]=[post[i],post[(i+1)%4]];quad(rail,[u[0],a[1]-.1,u[1]],[v[0],a[1]-.1,v[1]],[v[0],a[1]+.86,v[1]],[u[0],a[1]+.86,u[1]],.33)}
    }
    if(k%8===7)yield
  }
  return {tar,paint,rail}
}
// Does the hill fall away beside this piece of road? There a rail stands, unless another road begins there.
export function falls({beds,groundAt},k,s){
  const a=beds.A[k],b=beds.B[k],l=hypot(beds.X[b]-beds.X[a],beds.Z[b]-beds.Z[a]),nx=-(beds.Z[b]-beds.Z[a])/l*s,nz=(beds.X[b]-beds.X[a])/l*s,[x,z]=beds.along(k,.5),half=beds.half[k]
  if(x>HILLS-20||beds.inPlace(x,z))return false
  const y=groundAt(x,z),low=groundAt(x+nx*(half+6),z+nz*(half+6));if(y-low<1.7)return false
  for(const off of [1,2.5,5])if(beds.gap(x+nx*(half+off),z+nz*(half+off))<off-GRAVEL-.4)return false
  return true
}

// Where a rail really stands: never a stump, always 18 m and more, and one piece missing in the middle is filled in.
const fences=new WeakMap()
export function fenced(geo,k,s){
  let known=fences.get(geo.beds);if(!known)fences.set(geo.beds,known=[new Map(),new Map()])
  const {beds}=geo,m=known[s<0?0:1],drop=i=>{if(i<0||i>=beds.links||beds.own[i]!==beds.own[k])return false;let f=m.get(i);if(f===undefined)m.set(i,f=falls(geo,i,s));return f},on=i=>drop(i)||drop(i-1)&&drop(i+1)
  return on(k)&&(on(k-1)&&on(k+1)||on(k-1)&&on(k-2)||on(k+1)&&on(k+2))
}
// The rails are not only there to be looked at: pushes a round body of radius r back to the side it came from. p: {x, y, z}.
export function railing(geo){
  const {beds,groundAt}=geo,known=new Map(),has=k=>{let f=known.get(k);if(f===undefined)known.set(k,f=(fenced(geo,k,-1)?1:0)|(fenced(geo,k,1)?2:0));return f}
  return (p,r)=>{
    if(p.x>HILLS)return p
    const list=beds.near(p.x,p.z);if(!list)return p
    let {x,z}=p
    for(const k of list){
      if(!beds.strong[k]||!has(k))continue
      const a=beds.A[k],b=beds.B[k],ux=beds.X[b]-beds.X[a],uz=beds.Z[b]-beds.Z[a],l=hypot(ux,uz),dx=x-beds.X[a],dz=z-beds.Z[a],t=(dx*ux+dz*uz)/l;if(t<-.3||t>l+.3)continue
      const nx=-uz/l,nz=ux/l,off=dx*nx+dz*nz
      for(const s of [-1,1]){
        if(!(has(k)&(s<0?1:2)))continue
        const rail=s*(beds.half[k]+.95),d=off-rail,room=r+.05;if(abs(d)>=room||p.y>groundAt(x,z)+1)continue
        const push=(d<0?-room:room)-d;x+=nx*push;z+=nz*push
      }
    }
    return x===p.x&&z===p.z?p:{...p,x,z}
  }
}

const geometry=(at,index,{normal=null,color=null}={})=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));if(color)g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(at.length/3>65535?new T.Uint32BufferAttribute(index,1):new T.Uint16BufferAttribute(index,1))
  if(normal)g.setAttribute('normal',new T.BufferAttribute(normal,3));else g.computeVertexNormals()
  g.computeBoundingSphere();return g
}

// tiles: what makeTerrain gives; land, tar, paint: the materials of the land, the asphalt and its paint.
export function createHillRoads(scene,geo,{tiles,land,tar,paint,water=null,lite=false}){
  const group=new T.Group(),{beds}=geo,{chunks,touched}=sheets(beds),near=lite?260:480,keep=lite?14:44,metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.5,side:T.DoubleSide})
  group.name='HILL_ROADS';scene.add(group)
  const tile=new Map(tiles.map(t=>[t.userData.at.join(),t]))
  // ---------- far: one ribbon for every tile of 1600 m, over the coarse land. Each chunk knows its piece of it.
  const far=new Map()
  for(const c of chunks.values()){
    const key=[floor(c.x/BIG)*BIG,floor(c.z/BIG)*BIG].join();let f=far.get(key);if(!f)far.set(key,f={at:[],color:[],index:[],mesh:null})
    c.far=f;c.from=f.index.length
    for(const k of c.links){
      const [mx,mz]=beds.along(k,.5);if(beds.inPlace(mx,mz))continue
      const half=beds.half[k],n=f.at.length/3,shade=major(beds.roads[beds.own[k]].road.k)?.135:.15
      for(const [end,s] of [[0,-1],[0,1],[1,1],[1,-1]]){const [x,z,nx,nz]=section(beds,k,end),X=x+nx*half*s,Z=z+nz*half*s;f.at.push(X,max(geo.natural(X,Z),geo.natural(x,z)-1)+OVER,Z);f.color.push(shade,shade*.98,shade*.92)}
      f.index.push(n,n+1,n+2,n,n+2,n+3)
    }
    c.to=f.index.length
  }
  for(const f of far.values()){if(!f.index.length)continue;f.mesh=new T.Mesh(geometry(f.at,f.index,{color:f.color}),tar);f.mesh.name='HILL_ROADS_FAR';f.mesh.layers.set(UNSEEN);group.add(f.mesh);f.whole=f.mesh.geometry.index.array.slice();f.at=f.color=f.index=null}
  function cover(array,whole,from,to,on){if(on)array.fill(0,from,to);else array.set(whole.subarray(from,to),from)}
  function show(c,on){
    if(c.shown===on)return
    c.shown=on
    for(const m of c.made)m.visible=on
    if(c.far.mesh&&c.to>c.from){const {index}=c.far.mesh.geometry;cover(index.array,c.far.whole,c.from,c.to,on);index.needsUpdate=true}
    const t=tile.get([floor(c.x/BIG)*BIG,floor(c.z/BIG)*BIG].join());if(!t)return
    const {index}=t.geometry,whole=t.userData.whole??=index.array.slice()
    for(const [x,z] of c.squares){const i=(x-t.userData.at[0])/SQUARE*40+(z-t.userData.at[1])/SQUARE,from=t.userData.squares[2*i],to=t.userData.squares[2*i+1];if(to>from)cover(index.array,whole,from,to,on)}
    index.needsUpdate=true
  }
  function* make(c){
    const l=yield* landOf(c,geo,touched),r=yield* roadOf(c,geo),made=[]
    const add=(g,material,name,shadow=true)=>{const m=new T.Mesh(g,material);m.name=name;m.visible=false;m.receiveShadow=shadow;m.layers.set(UNSEEN);made.push(m);group.add(m);return m}
    if(l.index.length)add(geometry(l.at,l.index,{normal:l.normal}),land,'HILL_LAND').layers.set(0);yield
    if(r.tar.index.length)add(geometry(r.tar.at,r.tar.index,{color:r.tar.color}),tar,'HILL_ASPHALT')
    if(r.paint.index.length)add(geometry(r.paint.at,r.paint.index),paint,'HILL_PAINT').renderOrder=.2
    if(r.rail.index.length)add(geometry(r.rail.at,r.rail.index,{color:r.rail.color}),metal,'HILL_RAILS').layers.set(0)
    for(const o of c.pools){
      const ring=o.p.map(q=>new T.Vector2(...q)),index=T.ShapeUtils.triangulateShape(ring,[]).flat()
      if(water)add(geometry(o.p.flatMap(q=>[q[0],o.level,q[1]]),index,{normal:Float32Array.from({length:3*o.p.length},(_,i)=>i%3===1?1:0)}),water,'HILL_POND',false).renderOrder=.5
    }
    c.made=made;c.ready=true
  }
  // ---------- which chunks are wanted: those around the camera, the nearest first
  let work=null,job=null,wanted=[],lastX=Infinity,lastZ=Infinity,high=false
  const away=(c,x,z)=>hypot(max(c.x-x,0,x-c.x-CHUNK),max(c.z-z,0,z-c.z-CHUNK))
  function look(x,z,up){
    lastX=x;lastZ=z;high=up>240;wanted=[]
    for(let i=floor((x-near)/CHUNK);i<=floor((x+near)/CHUNK);i++)for(let j=floor((z-near)/CHUNK);j<=floor((z+near)/CHUNK);j++){const c=chunks.get(i*8192+j);if(c&&(c.off=away(c,x,z))<near)wanted.push(c)}
    wanted.sort((a,b)=>a.off-b.off);const on=high?[]:wanted.slice(0,keep),set=new Set(on)
    for(const c of chunks.values())if(c.ready){
      if(set.has(c)){c.used=performance.now();show(c,true)}
      else if(c.shown)show(c,false)
    }
    wanted=on.filter(c=>!c.ready)
    // The oldest go when there are many.
    const made=[...chunks.values()].filter(c=>c.ready&&!c.shown);if(made.length>keep)for(const c of made.sort((a,b)=>a.used-b.used).slice(0,made.length-keep)){for(const m of c.made){m.geometry.dispose();m.removeFromParent()}c.made=null;c.ready=false}
  }
  function run(milliseconds){
    const begun=performance.now()
    while(performance.now()-begun<milliseconds){
      if(!work){job=wanted.shift();if(!job)return true;if(job.ready){job=null;continue}work=make(job)}
      if(work.next().done){job.used=performance.now();if(!high)show(job,true);work=job=null}
    }
    return !work&&!wanted.length
  }
  return {
    group,chunks,
    get waiting(){return wanted.length+(work?1:0)},
    // Where a wheel stands on a square that is not made yet, it goes faster.
    update(camera,ground){
      const {x,y,z}=camera.position;if(x>HILLS+near)return
      if(hypot(x-lastX,z-lastZ)>12||high!==y-ground>240)look(x,z,y-ground)
      if(wanted.length||work)run((job??wanted[0]).off<110?(lite?6:9):lite?2:3)
    },
    // All at once: behind a curtain, after a leap to another place, and for pictures.
    finish(x,z,up=0){look(x,z,up);run(6000);return !wanted.length},
    dispose(){group.traverse(o=>o.geometry?.dispose());metal.dispose();group.removeFromParent()},
  }
}
