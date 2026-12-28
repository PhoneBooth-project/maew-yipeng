import {describe,expect,test} from 'bun:test'
import {rail} from './rail.js'

const open={floor:()=>0,top:()=>0,aside:p=>p}
const path={x:[0,0],z:[0,90],s:[0,90],length:90,leg:[0,0]}

function ride(fps,hand,pads=[
  {d:20,off:0,high:0,row:0},
  {d:30,off:0,high:0,row:0,last:true},
],speed=10,room=open){
  const car={kind:'tuktuk',x:0,y:0,z:0,yaw:0,lamps:0}
  const thread=rail(path,car,room,{speed,startSpeed:speed})
  thread.pads=pads
  const heard=[],seen=[]
  for(let frame=0;frame<fps*14&&!thread.done;frame++){
    thread.step(1/fps,hand(thread,frame/fps),[])
    if(thread.said)heard.push({said:thread.said,touched:thread.touched,d:thread.d})
    if(thread.arc)seen.push({d:thread.d,h:thread.h,arc:{...thread.arc}})
  }
  return {thread,car,heard,seen,pads}
}

function good(){
  let struck=-1
  return thread=>{
    const next=thread.pads[thread.pad],press=next&&struck!==thread.pad&&next.d-thread.d<thread.v*.05
    if(press)struck=thread.pad
    return {hop:press}
  }
}

function timed(error){
  let struck=-1
  return thread=>{
    const next=thread.pads[thread.pad],press=next&&struck!==thread.pad&&next.d-thread.d<thread.v*error
    if(press)struck=thread.pad
    return {hop:press}
  }
}

describe('paper umbrella rail',()=>{
  test('a rail without a tune keeps its old held-button hop',()=>{
    const car={kind:'car',x:0,y:0,z:0,yaw:0},thread=rail(path,car,open,{speed:3,startSpeed:3})
    const peaks=[];let previous=0,rising=false
    for(let i=0;i<180;i++){
      thread.step(1/60,{hop:true},[])
      if(car.height<previous&&rising)peaks.push(previous)
      rising=car.height>=previous;previous=car.height
    }
    expect(peaks).toHaveLength(3)
    for(const peak of peaks){expect(peak).toBeGreaterThan(2.79);expect(peak).toBeLessThanOrEqual(2.8)}
    expect(thread.pads).toBeNull()
  })

  test('a timed edge bounces along a row and leaps from its last umbrella at every frame rate',()=>{
    for(const fps of [20,30,60]){
      const run=ride(fps,good())
      expect(run.heard.map(x=>x.said),`${fps} fps`).toEqual(['bounce','leap'])
      expect(run.heard.map(x=>x.touched)).toEqual([0,1])
      expect(run.pads.map(x=>x.state)).toEqual([1,1])
      expect(Math.max(...run.seen.map(x=>x.h))).toBeGreaterThan(4)
    }
  })

  test('the umbrella arc follows distance travelled, not elapsed time',()=>{
    for(const fps of [20,30,60]){
      const {seen}=ride(fps,good())
      for(const sample of seen){
        const a=sample.arc,u=Math.max(0,Math.min(1,(sample.d-a.from)/(a.to-a.from)))
        const expected=a.low+(a.high-a.low)*u+4*a.peak*u*(1-u)
        expect(sample.h).toBeCloseTo(expected,8)
      }
    }
  })

  test('an early press loses that umbrella and holding the button has only one edge',()=>{
    let held=false
    const early=ride(60,thread=>{
      if(!held&&thread.pads[thread.pad]?.d-thread.d<4.5)held=true
      return {hop:held}
    })
    expect(early.heard.map(x=>x.said)).toEqual(['fold','fold'])
    expect(early.pads.map(x=>x.state)).toEqual([2,2])

    const idle=ride(30,()=>({hop:false}))
    expect(idle.heard.map(x=>x.said)).toEqual(['fold','fold'])
    expect(idle.thread.chain).toBe(0)
  })

  test('a tenth second early or late works, while hammering does not make a row',()=>{
    for(const fps of [20,30,60])for(const speed of [8,10,13])for(const error of [-.1,.1])
      expect(ride(fps,timed(error),undefined,speed).heard.map(x=>x.said),`${fps} fps, ${speed} m/s, ${error} s`).toEqual(['bounce','leap'])

    for(const fps of [20,30,60]){
      let next=0,down=false
      const row=Array.from({length:5},(_,i)=>({d:18+i*6,off:0,high:0,row:0,last:i===4}))
      const mashed=ride(fps,(_,time)=>{
        if(time>=next){down=true;next=time+.34}else down=false
        return {hop:down}
      },row)
      expect(mashed.pads.every(x=>x.state===1),`${fps} fps`).toBe(false)
    }
  })

  test('missing the rest of a row says broke',()=>{
    let first=false
    const pads=[{d:20,off:0,high:0,row:0},{d:30,off:0,high:1,row:0},{d:40,off:0,high:0,row:0,last:true}]
    const run=ride(60,thread=>{
      const next=thread.pads[thread.pad],press=!first&&next&&next.d-thread.d<.5
      if(press)first=true
      return {hop:press}
    },pads)
    expect(run.heard.slice(0,2).map(x=>x.said)).toEqual(['bounce','broke'])
  })

  test('high reports static roof clearance without counting a bounce',()=>{
    const roof={floor:()=>0,top:(x,z)=>z>35&&z<45?6:0,aside:p=>p}
    const car={kind:'car',x:0,y:0,z:0,yaw:0},thread=rail(path,car,roof)
    expect(thread.high(40,2)).toBeGreaterThan(6)
    expect(thread.high(5,1)).toBe(0)
    thread.pads=[{d:12,off:0,high:0,last:true,row:0}]
    for(let i=0;i<120;i++)thread.step(1/60,{hop:thread.pads[thread.pad]?.d-thread.d<.5},[])
    expect(thread.low).toBeLessThanOrEqual(thread.h)
  })

  test('umbrellas use Rail.high to float a row over a roof',()=>{
    const roof={floor:()=>0,top:(x,z)=>z>35&&z<45?6:0,aside:p=>p}
    const probe=rail(path,{kind:'tuktuk',x:0,y:0,z:0,yaw:0,lamps:0},roof)
    const pads=[{d:32,off:0,high:probe.high(32,2),row:0},{d:42,off:0,high:probe.high(42,2),row:0,last:true}]
    expect(pads[1].high).toBeGreaterThan(6)
    const run=ride(60,good(),pads,10,roof)
    expect(run.heard.map(x=>x.said)).toEqual(['bounce','leap'])
    expect(Math.max(...run.seen.map(x=>x.h))).toBeGreaterThan(pads[1].high)
  })
})
