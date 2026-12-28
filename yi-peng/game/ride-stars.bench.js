// CPU only: actual rail height queries and a long route, without a browser.
import {Scene} from 'three'
import {rail} from './rail.js'
import {rideStars} from './ride-stars.js'

const length=10000,path={x:[],z:[],s:[],length}
for(let d=0;d<=length;d+=2){path.x.push(0);path.z.push(d);path.s.push(d)}
const car={kind:'tuktuk',x:0,y:0,z:0,yaw:0,lamps:0}
const thread=rail(path,car,{floor:()=>0,top:()=>0},{d:5000})
thread.tune={notes:Array.from({length:10000},(_,id)=>({id,d:id,off:id%2?-2:2,high:1.2,phrase:Math.floor(id/8)})),
  pads:Array.from({length:500},(_,id)=>({id,d:id*20,off:0,top:1.86,row:Math.floor(id/3),state:0})),score:0,bursts:[]}
const view=rideStars(new Scene(),null),samples=[]
for(let i=0;i<21000;i++){
  if(i%90===0)thread.tune.bursts.push({kind:'row'})
  const start=performance.now()
  view.update(thread,car,i/60)
  if(i>=1000)samples.push(performance.now()-start)
}
samples.sort((a,b)=>a-b)
console.log(JSON.stringify({updates:samples.length,notes:thread.tune.notes.length,pads:thread.tune.pads.length,
  meanMs:samples.reduce((a,b)=>a+b,0)/samples.length,p95Ms:samples[Math.floor(samples.length*.95)],
  p99Ms:samples[Math.floor(samples.length*.99)],maxMs:samples.at(-1),batches:view.drawCalls,buffers:view.buffers},null,2))
view.dispose()
