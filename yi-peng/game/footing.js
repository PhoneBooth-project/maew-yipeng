// The next few steps on foot, round whatever stands in the way: walls, stalls, a pond, a flight of stairs from the wrong side. The
// ground is not a map here but the real thing: every step is tried out with the same resolve() that moves whoever walks.
import {Vector3} from 'three'

const {hypot,floor,abs,max,min}=Math,FROM=new Vector3(),MOVE=new Vector3()

// Does a step from one spot lead to another? Gives the height there, or null. `drop`: how deep one may jump down.
export function stepper(world,{radius=.24,height=.85,climb=.35,drop=.7,shy=.34}={}){
  // So close to water that the next careless step ends in it.
  const bank=(x,z)=>world.isWater(x+shy,z)||world.isWater(x-shy,z)||world.isWater(x,z+shy)||world.isWater(x,z-shy)
  return (x,y,z,dx,dz)=>{
    const x0=x,z0=z;let scene=false
    // In small steps, as one really walks: a long one would leap past the leg of a table.
    const far=hypot(dx,dz),n=max(1,Math.ceil(far/.21)),X=x+dx,Z=z+dz;dx/=n;dz/=n
    for(let i=0;i<n;i++){
      const got=world.resolve(FROM.set(x,y,z),MOVE.set(dx,0,dz),radius,height,climb);if(got.water)return null
      const p=got.position,f=got.floor?.y;if(hypot(p.x-x-dx,p.z-z-dz)>.07||f===undefined||f<y-drop)return null
      x=p.x;z=p.z;y=f;scene=got.floor.scene
    }
    return hypot(x-X,z-Z)<.12&&(scene||!bank(x,z)||bank(x0,z0))?y:null
  }
}
// Straight from a to b on foot: the height there, or null when something is in the way.
export function straight(step,a,b,stride=.5){
  const dx=b.x-a.x,dz=b.z-a.z,far=hypot(dx,dz),n=max(1,Math.ceil(far/stride));let {x,y,z}=a
  for(let i=0;i<n;i++){const h=step(x,y,z,dx/n,dz/n);if(h===null)return null;x+=dx/n;z+=dz/n;y=h}
  return y
}

// A search over cells of `size` metres from a spot {x,y,z}. goal: a spot, or a test (x,z,y)=>boolean together with `toward`.
// cars: what drives and stands about is in the way as well, where it is just now.
// It works in portions: run(ms) gives 'busy', 'found' or 'none'. Then `path` is a list of {x,y,z}, corners cut where one can.
export function wayRound(world,start,goal,{size=.6,near=.7,reach=45,most=9000,toward=null,body={},cars=false}={}){
  const step=stepper(world,body),done=typeof goal==='function'?goal:(x,z)=>hypot(x-goal.x,z-goal.z)<near,aim=typeof goal==='function'?toward:goal
  const wide=2*Math.ceil(reach/size)+1,mid=(wide-1)/2,cell=(i,j)=>(i+mid)+(j+mid)*wide
  const guess=(i,j)=>{if(!aim)return 0;const dx=abs(start.x+i*size-aim.x),dz=abs(start.z+j*size-aim.z);return max(dx,dz)+.414*min(dx,dz)}
  const G=new Map(),nodes=[],heap=[],key=[]
  const push=(n,f)=>{let i=heap.length;heap.push(n);key.push(f);while(i){const p=(i-1)>>1;if(key[p]<=key[i])break;[heap[p],heap[i]]=[heap[i],heap[p]];[key[p],key[i]]=[key[i],key[p]];i=p}}
  const pop=()=>{
    const top=heap[0],e=heap.pop(),k=key.pop()
    if(heap.length){heap[0]=e;key[0]=k;let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&key[c+1]<key[c])c++;if(key[c]>=key[i])break;[heap[c],heap[i]]=[heap[i],heap[c]];[key[c],key[i]]=[key[i],key[c]];i=c}}
    return top
  }
  const first={i:0,j:0,y:start.y,g:0,from:null,closed:false};G.set(cell(0,0),first);nodes.push(first);push(first,guess(0,0))
  const around=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],search={state:'busy',path:null,looked:0,
    run(ms=2){
      if(search.state!=='busy')return search.state
      const t0=performance.now(),movers=world.movers;if(!cars)world.movers=null
      try{
        while(heap.length){
          if(performance.now()-t0>ms)return 'busy'
          const n=pop();if(n.closed)continue
          n.closed=true;search.looked++
          const x=start.x+n.i*size,z=start.z+n.j*size
          if(done(x,z,n.y)){search.path=shorten(n);return search.state='found'}
          if(search.looked>most)break
          for(const [u,v] of around){
            const i=n.i+u,j=n.j+v;if(abs(i)>mid||abs(j)>mid)continue
            const g=n.g+size*(u&&v?1.414:1),k=cell(i,j),old=G.get(k)
            if(old&&(old.closed||old.g<=g))continue
            const y=step(x,n.y,z,u*size,v*size);if(y===null)continue
            // A little dearer beside a wall, and up and down.
            const c=g+abs(y-n.y)*1.5,m={i,j,y,g:c,from:n,closed:false};if(old&&old.g<=c)continue
            G.set(k,m);push(m,c+guess(i,j)*1.05)
          }
        }
      }finally{world.movers=movers}
      return search.state='none'
    }}
  function shorten(n){
    const list=[];for(;n;n=n.from)list.push({x:start.x+n.i*size,y:n.y,z:start.z+n.j*size})
    list.reverse();list[0]={x:start.x,y:start.y,z:start.z}
    const out=[list[0]];let i=0
    while(i<list.length-1){
      let k=min(list.length-1,i+14)
      for(;k>i+1;k--){const y=straight(step,list[i],list[k]);if(y!==null&&abs(y-list[k].y)<.3)break}
      out.push(list[k]);i=k
    }
    return out
  }
  return search
}
// All at once, for a tool that has time.
export function findWay(...line){const s=wayRound(...line);while(s.run(1000)==='busy');return s.path}
export const lengthOf=path=>path.reduce((sum,p,i)=>i?sum+hypot(p.x-path[i-1].x,p.z-path[i-1].z):0,0)
