import {describe,expect,test} from 'bun:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {existsSync,readFileSync} from 'node:fs'
import {readBuildings} from './buildings.js'
import {Sheet,addHouse,createHouses,readRoofs,side} from './houses.js'
import {EXACT,SLAB,TILES,cellOf,plan} from './house-plan.js'

const FILE=name=>new URL('../city/'+name,import.meta.url)
const box=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]
function faces(s){
  const V=k=>new Vector3(s.at[3*k],s.at[3*k+1],s.at[3*k+2]),list=[]
  for(let i=0;i<s.index.length;i+=3){const [a,b,c]=[V(s.index[i]),V(s.index[i+1]),V(s.index[i+2])],n=b.clone().sub(a).cross(c.clone().sub(a)),mid=a.clone().add(b).add(c).divideScalar(3);list.push({n:n.clone().normalize(),size:n.length()/2,mid,code:s.wall[4*s.index[i]+3]})}
  return list
}
describe('the houses of the city',()=>{
  test('walls look outwards, whichever way round the outline runs, and pictures read from the left to the right',()=>{
    for(const points of [box(0,0,12,8),box(0,0,12,8).reverse()]){
      const p=plan({id:5,points,height:7,roof:6,fronts:[2,-1,-1,-1]}),s=new Sheet();addHouse(s,p,points,()=>0)
      const walls=faces(s).filter(f=>(f.code&255)<TILES&&Math.abs(f.n.y)<.01&&f.mid.y<6.9);expect(walls.length).toBeGreaterThanOrEqual(8)
      for(const f of walls)expect(f.n.dot(f.mid.clone().setY(0).sub(new Vector3(6,0,4)))).toBeGreaterThan(0)
      for(let i=0;i<4;i++){const {from,to,nx,nz}=side(points,i,points[1][0]>0?-1:1),right=[nz,-nx];expect((to[0]-from[0])*right[0]+(to[1]-from[1])*right[1]).toBeGreaterThan(0)}
    }
  })
  test('every kind of roof covers its house and looks up',()=>{
    for(const [roof,height,known] of [[1,6,'house'],[5,9,'row'],[5,4,'house'],[2,8,'temple'],[4,12,'office']])for(let id=0;id<12;id++){
      const points=box(10,20,14,9),p=plan({id,points,height,roof:roof+128,known,fronts:[3,-1,-1,-1]}),s=new Sheet();addHouse(s,p,points,()=>0)
      const tops=faces(s).filter(f=>f.n.y>.3&&(f.code&255)>=TILES),flat=tops.reduce((a,f)=>a+f.size*f.n.y,0);expect(flat,known+id+p.top).toBeGreaterThan(14*9*.98)
      expect(faces(s).every(f=>f.size>0)).toBeTrue();expect([...s.at.slice(0,3*s.n)].every(Number.isFinite)).toBeTrue()
      const y=[];for(let k=0;k<s.n;k++)y.push(s.at[3*k+1]);expect(Math.max(...y)).toBeLessThan(p.height+7);expect(Math.min(...y)).toBeGreaterThan(-.1)
    }
  })
  test('no roof rises like a mountain over a wide house',()=>{
    for(const known of ['house','temple','office','school'])for(let id=0;id<20;id++){const points=box(0,0,60,34),p=plan({id,points,height:8,roof:1+128,known}),s=new Sheet();addHouse(s,p,points,()=>0);let y=0;for(let k=0;k<s.n;k++)y=Math.max(y,s.at[3*k+1]);expect(y,known).toBeLessThan(p.height+5.6)}
  })
  test('from high up by day the houses thin out with the distance and are gone before they glitter; at night all lights stay',()=>{
    const n=40,start=new Uint32Array(n*9+1),xz=[],height=new Float32Array(n*9).fill(6),flag=new Uint8Array(n*9);let k=0
    for(let t=0;t<9;t++)for(let i=0;i<n;i++){const x=t*1000+20+(i%8)*55,z=20+Math.floor(i/8)*80,w=6+i%9;xz.push(x,z,x+w,z,x+w,z+8,x,z+8);start[++k]=xz.length/2}
    const houses=createHouses({n:n*9,start,xz:Float32Array.from(xz),height,flag},new Scene(),{sheet:null});while(houses.more(1e6)>0);
    const seen=(y,bare)=>{houses.update({position:{x:0,y,z:0}},bare);return houses.group.children.map(m=>m.visible?Math.min(m.geometry.drawRange.count,m.geometry.index.count):0).sort((a,b)=>b-a)}
    const day=seen(3000,6200),night=seen(3000),low=seen(200,6200);expect(day[0]).toBeGreaterThan(0);expect(day.at(-1)).toBe(0);expect(day.filter(c=>c>0&&c<day[0]*.6).length).toBeGreaterThan(1)
    expect(night.every(c=>c>0)).toBeTrue()
    // From low down a handful of houses more than seven kilometres away is less than a dot.
    expect(low.filter(c=>c>0).length).toBe(8)
  })
  test('a coffee shop stands where the map has it, once',()=>{
    const points=box(0,0,24,9),p=plan({id:1,points,height:7,roof:6,fronts:[2,-1,-1,-1]}),s=new Sheet();addHouse(s,p,points,()=>0,[{word:'coffee',x:21,z:1}])
    const own=faces(s).filter(f=>(f.code&255)===EXACT+cellOf('coffee_glass'));expect(own.length).toBe(2);expect(own[0].mid.x).toBeGreaterThan(19);expect(own[0].mid.z).toBeCloseTo(0,4)
  })
  test('squares near the eye come first, far ones show their biggest houses only, and a modelled place stays empty',()=>{
    const xz=[],start=[0],height=[];for(let i=0;i<40;i++){const x=i*40-800,w=4+i%7;xz.push(...box(x,0,w,w).flat());start.push(start.at(-1)+4);height.push(4+i%5)}
    const data={n:40,start:new Uint32Array(start),xz:new Float32Array(xz),height:new Float32Array(height),flag:new Uint8Array(40)},scene=new Scene(),h=createHouses(data,scene,{cuts:[[-30,-30,30,30]],skip:new Set([39])})
    const camera=new PerspectiveCamera();camera.position.set(700,2,0);h.update(camera);h.more(.001);while(h.group.children.length<1)h.more(1)
    expect(h.group.children[0].position.x).toBe(750);h.more(500);expect(h.pending).toBe(0);expect(h.visible).toBe(38)
    camera.position.set(9000,300,0);h.update(camera);const m=h.group.children[0];expect(m.geometry.drawRange.count).toBeLessThan(m.geometry.index.count*.7)
    expect(m.geometry.attributes.position.array.BYTES_PER_ELEMENT*4+m.geometry.attributes.wall.array.BYTES_PER_ELEMENT*4+4).toBe(20)
  })
  test.if(existsSync(FILE('roofs.bin')))('the real old town: quick enough, within its square, no broken number',()=>{
    const read=name=>{const b=readFileSync(FILE(name));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)},data=readBuildings(read('buildings.bin')),roofs=readRoofs(read('roofs.bin'),data.n),scene=new Scene()
    const h=createHouses(data,scene,{roofs,shops:JSON.parse(readFileSync(FILE('shops.json'),'utf8'))}),camera=new PerspectiveCamera();h.update(camera)
    const t=performance.now();while(h.group.children.length<16)h.more(50);const each=(performance.now()-t)/h.visible;let corners=0,sides=0
    for(const m of h.group.children){corners+=m.geometry.attributes.position.count;sides+=m.geometry.index.count/3;expect(m.geometry.boundingSphere.radius*m.scale.x).toBeLessThan(480)}
    console.log('houses',h.visible,'microseconds each',(each*1000).toFixed(0),'corners each',(corners/h.visible).toFixed(1),'triangles each',(sides/h.visible).toFixed(1));expect(each).toBeLessThan(.4)
  })
})
