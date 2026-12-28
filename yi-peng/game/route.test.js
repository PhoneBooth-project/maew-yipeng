import {describe,expect,test} from 'bun:test'
import {along,bend,cruise,feet,laneOf,line,network,packPath,progress,readPaths,speeds,spread,tidy,trace,turnList,wheels} from './route.js'
import {buildWorld} from '../city/src/world.js'
import {SOUTHERN_ROAD} from './traffic.js'
import streets from './shut-streets.json'
import city from '../city/city.json'

const random=()=>.5,row=(p,more={})=>({p,k:'residential',n:'',one:false,lanes:1,half:3,price:1,...more})
// A cross: a street from west to east, one from north to south, and a one-way lane round the corner.
const cross=[row([[-100,0],[0,0],[100,0]],{n:'ถนนยาว'}),row([[0,-100],[0,0],[0,100]],{n:'ถนนขวาง'}),row([[100,0],[100,100],[0,100]],{n:'ถนนทางเดียว',one:true})]
const at=(net,x,z,ux,uz)=>net.near(x,z,1).filter(s=>net.ux[s.edge]*ux+net.uz[s.edge]*uz>.9).map(s=>({edge:s.edge,at:s.at}))

describe('the network of streets',()=>{
  const net=network(cross)
  test('joins at the corners, knows every direction, and keeps a one-way lane one-way',()=>{
    expect(net.X.length).toBe(6);expect(net.n).toBe(2*4+2);expect(net.meet[net.B[at(net,-50,0,1,0)[0].edge]]).toBe(4)
    const e=at(net,-50,0,1,0)[0].edge;expect(net.B[net.back[e]]).toBe(net.A[e]);expect(net.back[at(net,100,50,0,1)[0].edge]).toBe(-1)
  })
  test('finds the shortest way, starts and ends in the middle of a street, and goes round a one-way lane',()=>{
    const r=net.find(at(net,-50,0,1,0),at(net,0,40,0,1));expect(r.edges.length).toBe(2);expect(r.metres).toBeCloseTo(90,3)
    // Against the one-way lane it has to go back over the crossing.
    const back=net.find(at(net,100,60,0,1),at(net,60,0,1,0));expect(back.metres).toBeCloseTo(40+100+100+60,3)
    expect(net.find(at(net,-80,0,1,0),at(net,-20,0,1,0)).metres).toBeCloseTo(60,3)
    expect(net.find([],at(net,0,40,0,1))).toBeNull()
  })
  test('a closed street costs so much that it takes the next one',()=>{
    const start=at(net,50,0,1,0),goal=at(net,0,50,0,-1),short=net.find(start,goal);expect(short.metres).toBeCloseTo(50+100+100+50,3)
    const round=net.find([...start,...at(net,50,0,-1,0)],[...goal,...at(net,0,50,0,1)]);expect(round.metres).toBeCloseTo(100,3)
    const closed=new Map([[at(net,20,0,-1,0)[0].edge,999]])
    expect(net.find([...start,...at(net,50,0,-1,0)],[...goal,...at(net,0,50,0,1)],{blocked:closed}).edges.length).toBeGreaterThan(0)
  })
  test('in a car a turn has its price: straight on is cheaper than a short cut round three corners',()=>{
    const car=network(cross,{turns:true}),e=at(car,-50,0,1,0)[0].edge,straight=at(car,50,0,1,0)[0].edge,south=at(car,0,50,0,1)[0].edge
    expect(bend(car,e,straight)).toBeCloseTo(0);expect(bend(car,e,south)).toBeGreaterThan(1.5)      // south of a street to the east is right
    expect(car.find([{edge:e,at:50}],[{edge:south,at:50}]).cost).toBeGreaterThan(car.find([{edge:e,at:50}],[{edge:straight,at:50}]).cost+4)
  })
})

describe('the line of a route',()=>{
  const net=network(cross),r=net.find(at(net,-50,0,1,0),at(net,0,60,0,1))
  test('keeps its distance to the left and rounds the corner without a jump',()=>{
    const p=trace(net,r,()=>2);expect(p.x[0]).toBeCloseTo(-50);expect(p.z[0]).toBeCloseTo(-2);expect(p.x.at(-1)).toBeCloseTo(2);expect(p.z.at(-1)).toBeCloseTo(60)
    for(let i=1;i<p.x.length;i++)expect(Math.hypot(p.x[i]-p.x[i-1],p.z[i]-p.z[i-1])).toBeLessThan(2.3)
    for(let i=2;i<p.x.length;i++){
      const a=Math.atan2(p.x[i-1]-p.x[i-2],p.z[i-1]-p.z[i-2]),b=Math.atan2(p.x[i]-p.x[i-1],p.z[i]-p.z[i-1]);expect(Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))).toBeLessThan(.5)
    }
    expect(p.length).toBeGreaterThan(105);expect(p.length).toBeLessThan(116)
  })
  test('one can be put on it, and it knows how far somebody beside it has come',()=>{
    const p=line([[0,0],[10,0],[10,10]]);expect(p.length).toBe(20);expect(along(p,13)).toMatchObject({x:10,z:3,hx:0,hz:1});expect(along(p,-5).x).toBe(0);expect(along(p,99).z).toBe(10)
    expect(progress(p,7,1,5)).toEqual({d:7,off:1});expect(progress(p,9,6,11).d).toBeCloseTo(16)
    // A loop: the piece where one was before counts, not the one that crosses it.
    const loop=line([[0,0],[20,0],[20,10],[10,10],[10,-10]]);expect(progress(loop,10,0,9).d).toBeCloseTo(10);expect(progress(loop,10,0,48).d).toBeCloseTo(50)
  })
  test('a car slows down for a bend in time, and for the end',()=>{
    const p=trace(net,r,()=>1.6),v=speeds(p,()=>12),slow=Math.min(...v.slice(0,-3));expect(v[0]).toBeLessThan(12.01);expect(slow).toBeLessThan(5.5);expect(slow).toBeGreaterThan(2);expect(v.at(-1)).toBe(0)
    for(let i=1;i<v.length;i++)expect(v[i-1]**2-v[i]**2).toBeLessThan(2*2.4*(p.s[i]-p.s[i-1])+.01)
  })
  test('the turns of the way with the names of the streets, a bend is none',()=>{
    expect(turnList(net,r)).toMatchObject([{kind:'right',name:'ถนนขวาง'}]);expect(turnList(net,r)[0].s).toBeCloseTo(50)
    const lane=net.find(at(net,-50,0,1,0),at(net,20,100,-1,0));expect(turnList(net,lane)).toEqual([])   // two bends of a lane that has no crossing
    const u=net.find(at(net,-50,0,1,0),at(net,-80,0,-1,0));expect(turnList(net,u).at(-1).kind).toBe('round')
    expect(tidy('ถนน บุษราคัม')).toBe('ถนนบุษราคัม');expect(tidy('ถนนราชดำเนิน ซอย8')).toBe('ถนนราชดำเนิน ซอย 8')
  })
  test('paths survive the file',()=>{const p=[[1.2,-3.4],[5,6.7],[-8.1,0]];expect(readPaths({paths:[{k:'footway',d:packPath(p)}]})[0].p).toEqual(p)})
})

describe('the real city',()=>{
  const graph=buildWorld(city,random,streets),extra=[SOUTHERN_ROAD].map(p=>({p,k:'secondary',lanes:2,one:false}))
  const cars=wheels(graph,extra),walk=feet([...city.roads,...extra],[])
  const from=(net,x,z,reach=45)=>net.near(x,z,reach).map(s=>({edge:s.edge,at:s.at,cost:s.off}))
  test('a car gets from the gate to every corner, up the mountain, to the sea and back',()=>{
    const gate=from(cars,848,170),goals={singh:[-377,-20],north:[73,-745],south:[325,735],temple:[-6945,-1778],palace:[-9324,-1827],village:[-10796,-3139],sea:SOUTHERN_ROAD.at(-1),bridge:[1815,480]}
    for(const [name,[x,z]] of Object.entries(goals)){
      const reach=x<-6000?90:45,there=cars.find(gate,from(cars,x,z,reach)),back=cars.find(from(cars,x,z,reach),gate);expect(there,name).not.toBeNull();expect(back,name).not.toBeNull()
      // The road up the mountain winds.
      expect(there.metres,name).toBeLessThan((x<-6000?2.9:2.2)*Math.hypot(x-848,z-170)+1200)
      for(const r of [there,back])for(let i=1;i<r.edges.length;i++)expect(cars.A[r.edges[i]]).toBe(cars.B[r.edges[i-1]])
    }
    expect(cars.find(gate,from(cars,-6945,-1778)).metres).toBeGreaterThan(15000)
  })
  test('a way is found in a few thousandths of a second, on foot against the one-way streets as well',()=>{
    const gate=from(walk,775,60),singh=from(walk,-377,-20);let r
    const t=performance.now();for(let i=0;i<10;i++)r=walk.find(gate,singh);const ms=(performance.now()-t)/10
    expect(ms).toBeLessThan(40);expect(r.metres).toBeGreaterThan(1050);expect(r.metres).toBeLessThan(1500)
  })
  test('how far it is to all places at once agrees with the way itself',()=>{
    for(const [net,start] of [[cars,from(cars,848,170)],[walk,from(walk,775,60)]]){
      const t=performance.now(),all=spread(net,start);expect(performance.now()-t).toBeLessThan(400)
      for(const [x,z] of [[-377,-20],[73,-745],[325,735],[1815,480],[-5265,-1741]]){const goal=from(net,x,z),one=net.find(start,goal),got=all.to(goal);expect(got.cost).toBeCloseTo(one.cost,0);expect(Math.abs(got.metres-one.metres)).toBeLessThan(60)}
    }
  })
  test('a car keeps to the left half of a street, a lane at the kerb on a wide one',()=>{
    for(let e=0;e<cars.n;e+=97){const w=cars.way(e),o=laneOf(w);if(w.both){expect(o).toBeGreaterThan(0);expect(o).toBeLessThan(w.half)}expect(cruise(w.k)).toBeGreaterThan(4)}
  })
})
