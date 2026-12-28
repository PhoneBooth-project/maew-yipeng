import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {roadBeds,SHOULDER} from './beds.js'
import {elevation,geography,reserved,roadWidth} from './geography.js'
import {CHUNK,falls,fenced,landOf,railing,roadOf,section,sheets} from './hillroads.js'

const width=()=>8,big=(...p)=>({k:'secondary',n:'',one:false,lanes:2,p}),finish=g=>{let s;do s=g.next();while(!s.done);return s.value}
describe('a road on a slope',()=>{
  // The hill rises half a metre with every metre to the west; the road runs along it.
  const slope=x=>Math.max(0,(-3700-x)*.5),beds=roadBeds([big([-4000,0],[-4000,400])],slope,{width}),y=(x,z)=>beds.at(x,z,slope(x))
  test('is level from edge to edge, with banks beside it that end in the hill',()=>{
    const middle=y(-4000,200);expect(middle).toBeCloseTo(150,1);for(const off of [-4,-2,2,4,4+SHOULDER])expect(y(-4000+off,200)).toBeCloseTo(middle,2)
    expect(y(-4012,200)).toBeGreaterThan(middle+2);expect(y(-4012,200)).toBeLessThan(slope(-4012));expect(y(-3988,200)).toBeLessThan(middle-2);expect(y(-3988,200)).toBeGreaterThan(slope(-3988))
    expect(y(-4060,200)).toBe(slope(-4060));expect(y(-3950,200)).toBe(slope(-3950))
    // No step anywhere: a tenth of a metre further it is never more than the steepest bank.
    for(let x=-4030;x<-3970;x+=.1)expect(Math.abs(y(x+.1,200)-y(x,200))).toBeLessThan(.25)
  })
  test('knows its edge, and the side on which it falls away has a rail that holds a car',()=>{
    expect(beds.gap(-4000,200)).toBeLessThan(-4);expect(beds.gap(-3990,200)).toBeCloseTo(10-4-.75,5)
    const geo={beds,groundAt:y},k=30;expect([falls(geo,k,-1),falls(geo,k,1)].filter(Boolean).length).toBe(1)
    const side=falls(geo,k,1)?1:-1;expect(fenced(geo,k,side)).toBeTrue()
    // Of a road that falls away for only six metres nobody fences anything.
    const once=(x,z)=>Math.abs(z-beds.along(k,.5)[1])<3?y(x,z):y(-4000,z);expect(fenced({beds:{...beds},groundAt:once},k,side)).toBeFalse()
    const rail=railing(geo),held=rail({x:-3995.6,y:150,z:beds.along(k,.5)[1]},1);expect(held.x).toBeLessThan(-3995.9);expect(rail({x:-4003,y:150,z:180},1).x).toBe(-4003);expect(rail({x:-3995.6,y:155,z:180},1).x).toBe(-3995.6)
  })
})
test('a bump of the grid does not become a bump of the road, and flat land stays flat',()=>{
  const bump=(x,z)=>20+(Math.abs(z-200)<20?6:0),beds=roadBeds([big([-4000,0],[-4000,400])],bump,{width}),h=[];for(let z=10;z<390;z+=5)h.push(beds.at(-4000,z,bump(-4000,z)))
  for(let i=1;i<h.length;i++)expect(Math.abs(h[i]-h[i-1])/5).toBeLessThan(.06)
  const flat=roadBeds([big([-3500,0],[-3500,400])],()=>0,{width});expect(flat.links).toBe(0);expect(flat.at(-3500,100,0)).toBe(0)
})
test('two pieces of one street share their corner, whichever way the map draws them',()=>{
  for(const second of [[[-4000,100],[-3950,180]],[[-3950,180],[-4000,100]]]){
    const beds=roadBeds([big([-4000,0],[-4000,100]),big(...second)],()=>50,{width}),last=beds.roads[0].count-1,next=beds.next(last,1);expect(next).toBeGreaterThan(last)
    const [x,z,nx,nz]=section(beds,last,1),other=section(beds,next,second[0][0]===-4000?0:1),turned=second[0][0]===-4000?1:-1;expect([other[0],other[1]]).toEqual([x,z]);expect(other[2]*turned).toBeCloseTo(nx,6);expect(other[3]*turned).toBeCloseTo(nz,6)
  }
})
test('a pond on the hill has a level shore and lies deeper inside; one on flat land is left to the river',()=>{
  const slope=x=>(-3700-x)*.1,p=[[-4040,0],[-4000,0],[-4000,40],[-4040,40]],beds=roadBeds([],(x)=>slope(x),{width,ponds:[p,[[-3000,0],[-2990,0],[-2990,10]]]}),y=(x,z)=>beds.at(x,z,slope(x))
  expect(beds.pools.length).toBe(1);const {shore,level}=beds.pools[0];expect(level).toBeLessThan(shore);for(const [x,z] of [[-4041,20],[-3999,20],[-4020,-1],[-4020,41]])expect(y(x,z)).toBeCloseTo(shore,1)
  expect(y(-4020,20)).toBeCloseTo(shore-2.1,5);expect(y(-4100,20)).toBe(slope(-4100))
})
describe('the real mountain',()=>{
  const here=name=>new URL('../'+name,import.meta.url),json=name=>JSON.parse(readFileSync(here(name),'utf8')),file=readFileSync(here('city/hill.bin'))
  const places=Object.entries(json('world.json')).map(([id,p])=>({...p,id})),geo=geography(json('city/city.json'),json('city/coast.json'),elevation(json('city/hill.json'),new Int16Array(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength))),reserved(places)),{beds}=geo
  test('its big roads are level across, and none is steeper than one in four',()=>{
    let spots=0,askew=0,steep=0
    for(const {road,first,count} of beds.roads){
      if(!/^(primary|secondary)$/.test(road.k))continue
      for(let k=first;k<first+count;k+=2){
        const a=beds.A[k],b=beds.B[k],l=Math.hypot(beds.X[b]-beds.X[a],beds.Z[b]-beds.Z[a]),[x,z]=beds.along(k,.5);if(l<2||x>-3620||beds.inPlace(x,z))continue
        const nx=-(beds.Z[b]-beds.Z[a])/l*beds.half[k],nz=(beds.X[b]-beds.X[a])/l*beds.half[k],y=geo.groundAt(x,z);spots++;steep=Math.max(steep,Math.abs(beds.Y[b]-beds.Y[a])/l)
        if(Math.max(Math.abs(geo.groundAt(x+nx,z+nz)-y),Math.abs(geo.groundAt(x-nx,z-nz)-y))>.25)askew++
      }
    }
    expect(spots).toBeGreaterThan(2000);expect(askew/spots).toBeLessThan(.02);expect(steep).toBeLessThan(.25)
  })
  test('the land is closed, squares of every size side by side, and no grass stands on the asphalt',()=>{
    const {chunks,touched}=sheets(beds),ci=Math.floor(-5575/CHUNK),cj=Math.floor(-356/CHUNK),edges=new Map();let spots=0,over=0
    for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++){
      const c=chunks.get(i*8192+j);if(!c)continue
      const {at,index,normal}=finish(landOf(c,geo,touched)),key=v=>at[3*v]+','+at[3*v+2]
      for(let t=0;t<index.length;t+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){const p=key(index[t+a]),q=key(index[t+b]),e=p<q?p+'|'+q:q+'|'+p;edges.set(e,(edges.get(e)??0)+1)}
      for(let v=0;v<normal.length;v+=3)expect(Math.hypot(normal[v],normal[v+1],normal[v+2])).toBeCloseTo(1,4)
      // Every corner of the land that lies on asphalt is under it.
      for(let v=0;v<at.length;v+=3)if(beds.gap(at[v],at[v+2])<-.3){spots++;if(at[v+1]>geo.groundAt(at[v],at[v+2])-.1)over++}
      const {tar}=finish(roadOf(c,geo));for(let v=0;v<tar.at.length;v+=3)expect(tar.at[v+1]-geo.groundAt(tar.at[v],tar.at[v+2])).toBeGreaterThan(.02)
    }
    expect(spots).toBeGreaterThan(300);expect(over).toBe(0)
    let holes=0;for(const [e,n] of edges){
      if(n!==1)continue
      const [[a,b],[c,d]]=e.split('|').map(s=>s.split(',').map(Number)),x=(a+c)/2,z=(b+d)/2
      if([[.1,0],[-.1,0],[0,.1],[0,-.1]].every(([u,v])=>{const X=Math.floor((x+u)/40)*40,Z=Math.floor((z+v)/40)*40;return touched(X,Z)&&Math.abs(Math.floor(X/CHUNK)-ci)<2&&Math.abs(Math.floor(Z/CHUNK)-cj)<2}))holes++
    }
    expect(holes).toBe(0)
  })
  test('there are roads and houses up to the villages',()=>{for(const [x,z] of [[-10757,-3093],[-8816,-5796],[-9350,-1842]])expect(beds.gap(x,z),x+','+z).toBeLessThan(3)})
})
