// The robot that tries out the guide: it lets itself be taken to every place, on foot and by car, through the real houses, walls and
// traffic, and writes down when it arrives and where it was stuck. No browser.
//
//   bun guide-check.js [walk|car] [from: gate, random, or "x,z"] [ids,...]      SHARD=0/8 CARS=2000 PACE=2 SECONDS=1500
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {bareCity,bareTraffic,read} from './bare-city.js'
import {skyline} from './drone.js'
import {feet,readPaths,wheels} from './route.js'
import {SOUTHERN_ROAD} from './traffic.js'
import {KittenController} from './kitten.js'
import {guide} from './guide.js'

// A game without a picture: what main.js does with a guide, in short.
export async function rehearsal({cars=1500,seed=7}={}){
  const bare=bareCity(),{collision,geo,places}=bare,traffic=cars?await bareTraffic(bare,cars):null,{city}=bare
  let s=seed;const random=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}
  const inside=geo.insideCut,extra=[SOUTHERN_ROAD].map(p=>({p,k:'secondary',lanes:2,one:false,n:'',keep:true}))
  let walkNet,carNet
  const nets={feet:()=>walkNet??=feet([...city.roads,...extra],readPaths(read('city/paths.json')),inside),wheels:()=>carNet??=wheels(traffic.graph,extra)}
  const kitten=new KittenController({modelUrl:null,position:new Vector3(800.8,0,61.1)}),camera=new PerspectiveCamera(54,1.6,.05,3e4)
  const room={top:skyline(collision,geo,null),aside:(p,r)=>{const q=collision.pushOut(p,r);return p.y-geo.groundAt(p.x,p.z)<2.4?bare.posts(q,r):q},floor(x,z,y){const f=collision.floorHeight(x,z,y);return f&&(f.scene||!geo.isWater(x,z))?f.y:null}}
  const game={mode:'walk',log:[],said:null,t:0,bare,traffic,kitten,camera,nets,random}
  const act={
    at:()=>kitten.position,seated:()=>game.mode==='roof',
    summon(q){return Boolean(traffic.summon(room,{x:q.x,y:q.y+13,z:q.z,yaw:q.yaw}))},
    board(){const hit=traffic.nearestVehicle(kitten.position.x,kitten.position.z,6);const o=traffic.own.find(o=>o.kind==='tuktuk');if(!o)return false;traffic.mount(o.id);game.mode='roof';return true},
    leave(){
      const pos=kitten.position,level=traffic.mine?.y??geo.groundAt(pos.x,pos.z);let found=false
      if(traffic.mine?.air){const p=g.landing();if(!p)return false;pos.set(p.x,p.y,p.z);found=true}
      if(!found)for(const p of traffic.doorsteps(kitten.body.radius+.12)){const f=collision.floorHeight(p.x,p.z,pos.y+.25);if(!f||!f.scene&&geo.isWater(p.x,p.z)||Math.abs(f.y-level)>1.2)continue;const at=new Vector3(p.x,f.y,p.z);if(collision.resolve(at,new Vector3(),kitten.body.radius).position.distanceTo(at)<.05){pos.copy(at);found=true;break}}
      traffic.dismount();kitten.leaveRide();game.mode='walk';kitten.setPosition(pos.x,collision.floorHeight(pos.x,pos.z,pos.y+.25)?.y??level,pos.z,kitten.yaw);return true
    },
    jump:(goal,kerb)=>game.jump?.(goal,kerb),body:()=>kitten.body,
    hop(x,y,z){game.log.push('hop '+[x,z].map(v=>v.toFixed(0)));kitten.setPosition(x,y,z)},leapt(car){game.log.push('leap '+[car.x,car.z].map(v=>v.toFixed(0)))},honk(){},
    said(kind){game.said=kind},
  }
  const g=game.guide=guide({world:collision,room,traffic,nets,act,wet:geo.isWater,random})
  // Red lights it drove over, where the map has lights: its middle passes the line in its own half of the street.
  const before=new Map(),watch=car=>{
    for(const [i,a] of (traffic.crossings?.arms??[]).entries()){
      const f=traffic.crossings.found[a.signal],dx=car.x-f.x,dz=car.z-f.z,s=dx*a.ux+dz*a.uz+a.back,side=dx*a.uz-dz*a.ux,was=before.get(i);before.set(i,s)
      if(was===undefined||was>0||s<=0||s>4||car.air||Math.abs(side)>a.half+.6||!a.one&&side<-.4||car.hx*a.ux+car.hz*a.uz<.5)continue
      game.lines++;if(traffic.lights.halt(f.node.id,a.edge.id,a.ux,a.uz)>=0){game.reds++;game.log.push('red at '+[f.x,f.z].map(v=>v.toFixed(0)))}
    }
  }
  game.lines=game.reds=game.bumps=game.railSlow=game.railBack=0
  game.frame=(dt=1/60)=>{
    game.t+=dt;const p=kitten.position
    traffic.walkers=game.mode==='walk'?[p]:[];traffic.runner=null;camera.position.set(p.x,p.y+2,p.z-4)
    traffic.update(dt,camera)
    g.update(dt,game.mode)
    if(game.mode==='walk')for(let i=0;i<(g.leads?g.pace:1);i++){
      const w=g.walk(dt,p,Math.hypot(kitten.velocity.x,kitten.velocity.z));if(game.mode!=='walk')break
      kitten.update(dt,{x:-(w?.x??0),z:w?.z??0,run:w?.run,cameraYaw:0},collision)
    }else{
      const car=traffic.mine??traffic.takeWheel(room)
      for(let i=0;i<(g.leads?g.pace:1)&&car;i++){
        const old={x:car.x,z:car.z,yaw:car.yaw},rail=g.leg?.rail,hand=g.drive(dt,car)
        if(!hand?.rail)car.step(dt,hand??{hand:true})
        else if(rail&&rail.length-rail.d>5){
          const dx=car.x-old.x,dz=car.z-old.z
          if(Math.hypot(dx,dz)/dt<2.38)game.railSlow++
          if(dx*Math.sin(old.yaw)+dz*Math.cos(old.yaw)<-1e-3)game.railBack++
        }
        if(car.hit>1.5&&game.t-(game.bumped??-9)>1&&traffic.nearestVehicle(car.x+car.hx,car.z+car.hz,3)){game.bumps++;game.bumped=game.t}if(car.hit>4){const n=traffic.nearestVehicle(car.x+car.hx*2,car.z+car.hz*2,2.6);game.log.push('hit '+car.hit.toFixed(1)+' '+(n?n.kind:'wall')+' at '+[car.x,car.z].map(v=>v.toFixed(0))+(car.air?' in the air':''))}game.hit=Math.max(game.hit??0,car.hit);watch(car)}
      const pose=traffic.riderPose();if(pose)kitten.setRidePose(pose,Math.atan2(pose.hx,pose.hz))
    }
    traffic.hang(dt,game.t)
  }
  game.put=(x,z)=>{if(game.mode==='roof'){traffic.dismount();kitten.leaveRide();game.mode='walk'}kitten.setPosition(x,collision.floorHeight(x,z,geo.groundAt(x,z)+2)?.y??0,z,0)}
  return game
}

if(import.meta.main){
  const [how='walk',from='gate',ids='']=process.argv.slice(2),[shard,of]=(process.env.SHARD??'0/1').split('/').map(Number),limit=+(process.env.SECONDS??1500)
  const game=await rehearsal({cars:+(process.env.CARS??2000),seed:+(process.env.SEED??7)}),{guide:g,kitten,bare}=game,all=read('city/places.json').places
  const list=(ids?ids.split(',').map(id=>all.find(p=>p.id===id)):all).filter((p,i)=>i%of===shard)
  for(let i=0;i<120;i++)game.frame()
  const {collision,geo}=bare,open=(x,z)=>!geo.isWater(x,z)&&!geo.insideCut(x,z)&&collision.pushOut({x,y:0,z},.6).distanceTo(new Vector3(x,0,z))<.02
  const spot=()=>{for(;;){const a=game.random()*6.283,r=300+game.random()*1100,x=Math.cos(a)*r,z=Math.sin(a)*r;if(open(x,z)&&g&&game.nets.feet().near(x,z,40).length)return [x,z]}}
  for(let i=0;i<shard*3;i++)spot()
  let faults=0
  for(const p of list){
    const start=from==='gate'?[800.8,61.1]:from==='random'?spot():from.split(',').map(Number);game.put(...start)
    game.log.length=0;game.said=null;game.hit=game.lines=game.reds=game.bumps=game.railSlow=game.railBack=0;g.stop();g.pace=+(process.env.PACE??1);const c0={...g.counts},t0=game.t;let still=0,worst=0,far=0,last=kitten.position.clone(),slow=0,where=''
    const began=performance.now(),ok=g.go(p,how),planned=g.left()?.metres??0
    while(ok&&g.on&&game.t-t0<limit){
      game.frame();const d=Math.hypot(kitten.position.x-last.x,kitten.position.z-last.z);far+=d;last.copy(kitten.position)
      if(g.stage!=='call')still=d<.004*g.pace?still+1/60:0;if(still>worst){worst=still;where=[last.x,last.z].map(v=>v.toFixed(0)).join()+' '+g.stage}
    }
    const c=g.counts,miss=Math.hypot(kitten.position.x-p.door[0],kitten.position.z-p.door[1])
    const arrived=game.said==='there'&&miss<2.5
    if(!arrived||game.hit>1.5||game.bumps||game.reds||game.railSlow||game.railBack)faults++
    console.log([arrived?'arrived':ok?'FAILED '+game.said+' at '+[last.x,last.z].map(v=>v.toFixed(0))+' '+g.stage:'NO WAY',how,p.id.padEnd(14),'from',start.map(v=>v.toFixed(0)).join(),'planned',planned.toFixed(0),'went',far.toFixed(0)+'m',(game.t-t0).toFixed(0)+'s','longest stop',worst.toFixed(1)+'s',worst>6?'('+where+')':'','hops',c.hops-c0.hops,'lifts',c.lifts-c0.lifts,'replans',c.replans-c0.replans,how==='car'?'hit '+game.hit.toFixed(1)+' bumps '+game.bumps+' passed '+(c.passes-c0.passes)+' shy '+(c.shies-c0.shies)+' lights '+game.lines+' red '+game.reds+' rail slow '+game.railSlow+' back '+game.railBack:'',game.log.slice(0,4).join('; '),((performance.now()-began)/1000).toFixed(0)+'s of work'].join(' '))
  }
  console.log(`${list.length} journeys, ${faults} faults`)
  if(faults)process.exitCode=1
}
