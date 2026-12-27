import {describe,expect,test} from 'bun:test'
import {PHASE,colourAt,nameBoards,redWatch,signalClock,signalPlan} from './crossings.js'

// Two streets that cross at (0,0), both ways, and a one-way street with a light in its middle.
function town(){
  const nodes=[[0,0],[60,0],[-60,0],[0,60],[0,-60],[500,0],[550,0],[600,0]].map(([x,z],id)=>({id,x,z,out:[]})),edges=[]
  const road=(a,b,one=false)=>{for(const [p,q] of one?[[a,b]]:[[a,b],[b,a]]){const e={id:edges.length,a:nodes[p],b:nodes[q],len:Math.hypot(nodes[q].x-nodes[p].x,nodes[q].z-nodes[p].z),road:{k:'tertiary',one,lanes:2,n:''}};edges.push(e);nodes[p].out.push(e)}}
  road(0,1);road(0,2);road(0,3);road(0,4);road(5,6,true);road(6,7,true)
  return {nodes,edges}
}
describe('traffic lights',()=>{
  const {nodes,edges}=town(),plan=signalPlan([[0,0],[55000,20],[900000,0]],nodes)
  test('they find their corner; one far from every street stands nowhere',()=>{
    expect(plan.found.map(f=>f.node.id)).toEqual([0,6]);expect(plan.groups).toBe(2);expect(plan.both).toEqual([true,false]);expect(plan.arms.length).toBe(5)
    for(const a of plan.arms.filter(a=>a.signal===0))expect(a.back).toBeCloseTo(5.9)
  })
  test('never green both ways, and everybody gets a turn',()=>{
    const seen=[0,0];let clear=0
    for(let t=0;t<200;t+=.1){const c=[0,1].map(x=>colourAt(t,3,x,true));expect(c[0]!=='red'&&c[1]!=='red').toBeFalse();c.forEach((v,i)=>{seen[i]+=v==='green'});clear+=c.every(v=>v==='red')}
    expect(Math.abs(seen[0]-seen[1])).toBeLessThan(140);expect(clear).toBeGreaterThan(20)
    let red=0;for(let t=0;t<240;t+=.1)red+=colourAt(t,0,0,false)==='red';expect(red/2400).toBeCloseTo((PHASE.walk+PHASE.still)/(PHASE.green+PHASE.yellow+PHASE.still+PHASE.walk),1)
  })
  test('somebody who drives over a red light is seen, once; at green, or on foot of the line, nobody says a word',()=>{
    const run=(t,z=-1.5,from=-30,to=10)=>{const see=redWatch(plan);let n=0;for(let x=from;x<=to;x+=.3)n+=see({x,z,hx:1,hz:0},t);return n}
    let red=0,green=0;for(red=0;colourAt(red,0,0,true)!=='red';)red+=.5;for(green=0;colourAt(green,0,0,true)!=='green';)green+=.5
    expect(run(red)).toBe(1);expect(run(green)).toBe(0);expect(run(red,-1.5,-30,-9)).toBe(0);expect(run(red,-20)).toBe(0)
  })
  test('drivers learn how far before the corner to stand, and nothing where there is no light',()=>{
    const clock=signalClock(plan,nodes.length),e=edges.find(e=>e.a.id===1&&e.b.id===0);let stood=0,went=0
    for(clock.time=0;clock.time<70;clock.time+=.5){const h=clock.halt(0,e.id,-1,0);h<0?went++:(stood++,expect(h).toBeCloseTo(5.9))}
    expect(stood).toBeGreaterThan(30);expect(went).toBeGreaterThan(30);expect(clock.halt(3,0,0,1)).toBe(-1)
  })
})
test('a board with the name stands at every corner where one can turn into a named street, clear of both',()=>{
  const streets=[{n:'ถนนก',k:'tertiary',lanes:2,p:[[-50,0],[0,0],[50,0]]},{n:'ถนนก ซอย 1',k:'residential',w:4,p:[[0,0],[0,40]]},{n:'',k:'residential',p:[[50,0],[50,30]]}],list=nameBoards(streets,[-100,-100,100,100],['ถนนก','ถนนก ซอย 1'])
  expect(list.map(b=>b.name).sort()).toEqual(['ถนนก','ถนนก ซอย 1'])
  for(const b of list){expect(Math.abs(b.z)>3.5||Math.abs(b.x)>2.2,b.name).toBeTrue();expect(Math.hypot(b.x,b.z)).toBeLessThan(8)}
  const soi=list.find(b=>b.plate===1);expect(soi.z).toBeGreaterThan(4);expect(Math.abs(Math.cos(soi.yaw))).toBeLessThan(.01)
})
test('a car stands before the line while it is red, and goes when it turns green',async()=>{
  const {createDrivers}=await import('./drivers.js'),{buildWorld,makeFleet}=await import('../city/src/world.js')
  const road=(p,n)=>({k:'secondary',n,one:false,lanes:2,p}),city={roads:[road([[-300,0],[0,0]],'a'),road([[0,0],[300,0]],'a'),road([[0,-300],[0,0]],'b'),road([[0,0],[0,300]],'b')],box:[-900,-900,900,900]}
  let s=1;const random=()=>(s=(s*16807)%2147483647)/2147483647,graph=buildWorld(city,random),plan=signalPlan([[0,0]],graph.nodeList),clock=signalClock(plan,graph.nodeList.length),fleet=makeFleet(graph,14,random).fleet,drivers=createDrivers(graph,fleet,random,null,clock)
  const inside=(i)=>Math.max(Math.abs(drivers.X[i]),Math.abs(drivers.Z[i]))<3.4;let crossed=0,wrong=0,moved=0;const was=fleet.map(()=>false),last=fleet.map((_,i)=>[drivers.X[i],drivers.Z[i]])
  for(let t=0;t<60*240;t++){
    clock.time+=1/60;drivers.step(1/60,14)
    fleet.forEach((_,i)=>{
      const now=inside(i);moved+=Math.hypot(drivers.X[i]-last[i][0],drivers.Z[i]-last[i][1]);last[i]=[drivers.X[i],drivers.Z[i]]
      if(now&&!was[i]){crossed++;const h=clock.halt(plan.found[0].node.id,plan.arms[0].edge.id,drivers.HX[i],drivers.HZ[i]);if(colourAt(clock.time-1.2,0,Math.abs(drivers.HX[i])>Math.abs(drivers.HZ[i])?0:1,true)==='red'&&h>=0)wrong++}
      was[i]=now
    })
  }
  expect(crossed).toBeGreaterThan(30);expect(wrong/crossed).toBeLessThan(.12);expect(moved/14).toBeGreaterThan(600)
})
