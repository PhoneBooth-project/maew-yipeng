import {describe,expect,test} from 'bun:test'
import {Vector3} from 'three'
import {AIM,createField,FLIGHT,freeStands,soft,taxiNet,track} from './airfield.js'
import {TYPES} from './airliner.js'
import {CollisionWorld,pointInPolygon} from './collision.js'

const data=await Bun.file('../city/airport.json').json()
const run=(f,seconds,each,people=()=>[])=>{for(let t=0;t<seconds;t+=.05){f.step(.05,people(t));each?.(t)}}
const only=(f,metres)=>{f.planes.length=0;const p=f.arrive(metres);return p}

describe('lines on the ground',()=>{
  test('a corner becomes a bend, a straight line stays one',()=>{
    const l=soft([[0,0],[100,0],[100,100]],40);expect(l.length).toBeGreaterThan(6);expect(l[0]).toEqual([0,0]);expect(l.at(-1)).toEqual([100,100])
    expect(l.every(([x,z])=>x<=100&&z>=0)).toBeTrue();expect(soft([[0,0],[50,0],[100,0]]).length).toBe(3)
    const t=track(l);expect(t.at(10)).toEqual([10,0]);expect(t.long).toBeLessThan(200);expect(t.speed(t.near([95,5])[0])).toBeLessThan(6);expect(t.speed(t.long-5)).toBeGreaterThan(5)
  })
  test('from the runway to every stand and back to both ends, always over the paved lines',()=>{
    const f=createField(data),line=[...data.surfaces,...data.aprons,...data.paved??[]]
    const paved=(x,z)=>Math.abs(x-f.net.run.at(z)[0])<31||line.some(a=>pointInPolygon(x,z,a.p.map(([x,z])=>({x,z}))))
    for(const s of data.stands.filter(s=>['1','4','5','6','7','8','10','11','13','14','16','18'].includes(s.ref))){
      const into=f.wayIn(s);expect(Math.hypot(into.at(into.long)[0]-s.p.at(-1)[0],into.at(into.long)[1]-s.p.at(-1)[1]),s.ref).toBeLessThan(.5)
      for(const to36 of [true,false]){
        const w=f.wayOut(s,to36);expect(w.hold,s.ref).toBeGreaterThan(300);expect(w.line).toBeGreaterThan(w.hold)
        for(let q=0;q<w.line+200;q+=6){const [x,z]=w.out.at(q);expect(paved(x,z),s.ref+' '+to36+' '+[x,z].map(Math.round)).toBeTrue()}
      }
      for(let q=into.turn;q<into.long;q+=6){const [x,z]=into.at(q);expect(paved(x,z),'in '+s.ref+' '+[x,z].map(Math.round)).toBeTrue()}
    }
  })
  test('a stand is free only when no wing reaches into it',()=>{
    const at=ref=>data.stands.find(s=>s.ref===ref),refs=l=>l.map(s=>s.ref)
    expect(refs(freeStands(data.stands,'jet',new Set()))).toContain('10');expect(refs(freeStands(data.stands,'jet',new Set(['11'])))).not.toContain('10')
    expect(refs(freeStands(data.stands,'prop',new Set()))).toEqual(['1','11','14'])
    expect(Math.hypot(at('4').p.at(-1)[1]-at('5').p.at(-1)[1])).toBeGreaterThan(60)
  })
})

describe('an hour at the airport',()=>{
  test('somebody lands and somebody leaves every few minutes, nobody touches anybody and nobody waits for ever',()=>{
    for(const seed of [11,5]){
      const f=createField(data,{seed}),was=new Map(),still=new Map();let lands=0,offs=0,least=1e9,worst=0
      for(let i=0;i<72000;i++){
        f.step(.05)
        for(const p of f.planes){
          if(was.get(p.id)!==p.phase){if(p.phase==='in')lands++;if(p.phase==='takeoff')offs++;was.set(p.id,p.phase)}
          const stands=['in','out','push'].includes(p.phase)&&Math.abs(p.v)<.05;still.set(p.id,stands?(still.get(p.id)??0)+.05:0);worst=Math.max(worst,still.get(p.id))
        }
        if(i%20===0)for(const p of f.planes)for(const q of f.planes)if(p.id<q.id&&p.y<30&&q.y<30&&(p.phase!=='parked'||q.phase!=='parked'))least=Math.min(least,Math.hypot(p.x-q.x,p.z-q.z))
      }
      expect(lands,'landed '+seed).toBeGreaterThan(9);expect(offs,'left '+seed).toBeGreaterThan(9);expect(least).toBeGreaterThan(36);expect(worst).toBeLessThan(200)
    }
  },20000)
})

describe('landing and leaving',()=>{
  test('three degrees down, a soft touch beside the lamps, and off the runway at the exit',()=>{
    for(let k=0;k<4;k++){
      const f=createField(data,{seed:k+1,plan:false}),p=only(f,6000);let touched=null,sink=0,low=99,top=0
      run(f,220,()=>{
        const d=p.z-AIM;if(p.phase==='final'&&d>900&&d<5000)expect(Math.abs(p.y-d*Math.tan(Math.PI/60))).toBeLessThan(9)
        if(p.phase==='final')sink=p.vy;if(p.phase==='roll'&&!touched){touched=p.z;top=p.v}
        if(p.phase==='in')low=Math.min(low,p.v)
      })
      expect(touched).toBeGreaterThan(3130);expect(touched).toBeLessThan(3560);expect(sink).toBeGreaterThan(-1.5);expect(top).toBeGreaterThan(50)
      expect(['in','parked']).toContain(p.phase);expect(p.gear).toBe(1);expect(p.x).toBeGreaterThan(-2400)
    }
  })
  test('whoever stands on the runway sends it round again, and it never comes near him',()=>{
    const f=createField(data,{seed:3,plan:false}),p=only(f,5000),cat={x:-2427,z:3000};let round=false,near=1e9
    run(f,170,()=>{if(p.phase==='around')round=true;near=Math.min(near,Math.hypot(p.x-cat.x,p.y,p.z-cat.z))},()=>[cat])
    expect(round).toBeTrue();expect(near).toBeGreaterThan(35);expect(p.phase).toBe('around')
  })
  test('one that rolls stops for a cat and goes on when it has gone',()=>{
    const g=createField(data,{seed:3,plan:false});g.planes.length=0;const q=g.arrive(3000);let cat=null,gap=1e9,gone=false,stopped=0
    run(g,420,t=>{
      if(!cat&&q.phase==='in'&&q.z>1960){const w=q.way.at(q.s+TYPES[q.kind].nose+45);cat={x:w[0],z:w[1]}}
      if(cat&&!gone){const a=Math.sin(q.yaw),b=Math.cos(q.yaw),f=(cat.x-q.x)*a+(cat.z-q.z)*b-TYPES[q.kind].nose;gap=Math.min(gap,f);if(q.v<.05){stopped+=.05;if(stopped>20)gone=true}}
    },()=>cat&&!gone?[cat]:[])
    expect(gone).toBeTrue();expect(gap).toBeGreaterThan(2);expect(q.phase).toBe('parked')
  })
  test('it leaves the ground before the runway ends, and nobody rolls out while somebody comes in',()=>{
    for(const to36 of [true,false]){
      const f=createField(data,{seed:7,plan:false}),p=f.planes.find(p=>p.kind==='jet');f.planes.splice(0,99,p);f.leave(p,to36);let up=null,rolled=null
      for(let t=0;t<900&&up===null;t+=.05){f.step(.05);f.planes.splice(0,99,...f.planes.filter(q=>q===p));if(p.phase==='takeoff'&&rolled===null)rolled=p.z;if(p.phase==='takeoff'&&p.y>.5)up=p.z}
      expect(rolled).not.toBeNull();expect(up).not.toBeNull();expect(Math.abs(up-rolled)).toBeLessThan(2600);expect(up).toBeGreaterThan(520);expect(up).toBeLessThan(3850)
      expect(p.v).toBeGreaterThan(FLIGHT.jet.lift-4)
    }
  })
  test('nobody walks through an aircraft, but under a wing there is room',()=>{
    const f=createField(data),p=f.planes.find(p=>p.kind==='jet'),world=new CollisionWorld();world.movers=f.bodies
    const at=(side,ahead)=>new Vector3(p.x+Math.cos(p.yaw)*side+Math.sin(p.yaw)*ahead,0,p.z-Math.sin(p.yaw)*side+Math.cos(p.yaw)*ahead)
    const go=(from,to)=>{const q=from.clone();for(let i=0;i<900;i++){const d=to.clone().sub(q);if(d.length()<.1)break;q.copy(world.resolve(q,d.clampLength(0,.05),.22).position)}return q}
    // Against the body it goes no further than the skin; from wing tip to wing tip in front of the engine it is free.
    const wall=go(at(9,-6),at(-9,-6));expect(wall.distanceTo(at(0,-6))).toBeGreaterThan(1.5)
    const under=go(at(14,-8),at(14,8));expect(under.distanceTo(at(14,8))).toBeLessThan(.2)
    expect(f.bodies(0,0,5)).toEqual([])
  })
})
test('the net knows every taxiway',()=>expect(taxiNet(data).nodes.length).toBeGreaterThan(500))

test('the drone and the flying tuk-tuk keep above an aircraft: how high it is over every spot',async()=>{
  const {createAirport}=await import('./airport.js'),{Scene,PerspectiveCamera}=await import('three')
  const port=createAirport(new Scene(),{geo:{groundAt:()=>0},collision:{},fetchImpl:async()=>({json:async()=>structuredClone(data)})}),eye=new PerspectiveCamera()
  expect(port.over(-1960,2196)).toBe(-Infinity)
  eye.position.set(9000,2,0);port.update(eye,{dt:13});for(let i=0;i<9&&!port.field;i++)await new Promise(r=>setTimeout(r,5))
  expect(port.state).toBe('known')
  const p=port.field.planes.find(p=>p.kind==='jet'),at=(side,ahead)=>port.over(p.x+Math.cos(p.yaw)*side+Math.sin(p.yaw)*ahead,p.z-Math.sin(p.yaw)*side+Math.cos(p.yaw)*ahead)
  expect(at(0,0)).toBeGreaterThan(5);expect(at(0,-TYPES.jet.tail)).toBeGreaterThan(11);expect(at(12,-1)).toBeGreaterThan(4);expect(at(12,12)).toBe(-Infinity);expect(at(0,TYPES.jet.nose+3)).toBe(-Infinity)
})
