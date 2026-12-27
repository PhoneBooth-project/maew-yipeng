import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {Group,Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GALLOP,LEGS,TROT,WALK,catGait,gaitAt,stepOf,strideOf} from './gait.js'
import {createKitten} from './kitten.js'

// The bones and clips of the real kitten, without its skin: there is no picture to draw here.
async function kitten(){
  const data=readFileSync(new URL('../kitten/kitten.glb',import.meta.url)),loader=new GLTFLoader()
  loader.register(parser=>({name:'bones-only',beforeRoot(){const j=parser.json;for(const n of j.nodes){delete n.mesh;delete n.skin}delete j.meshes;delete j.skins;delete j.materials;delete j.textures;delete j.images}}))
  return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
}
const TOES=['toes_hL','toes_fL','toes_hR','toes_fR'],SOLE=.048
const flat=()=>0,worldOf=h=>({floorHeight:(x,z)=>({y:h(x,z)}),
  resolve(p,d){const c=p.clone().add(d);c.y=Math.max(c.y,h(c.x,c.z));return {position:c,stepped:false,water:false}}})

// Goes straight on at one speed for `seconds` after three seconds to settle, and writes down what the paws did.
async function stroll(speed,{seconds=6,fps=60}={}){
  const {scene}=await kitten(),body=new Group();body.add(scene);body.rotation.y=.7
  const gait=catGait(scene,body),dt=1/fps,ahead=new Vector3(Math.sin(.7),0,Math.cos(.7)),v=new Vector3()
  const at=name=>scene.getObjectByName(name).getWorldPosition(new Vector3())
  const seen={lands:[[],[],[],[]],feet:[],slip:0,low:9,head:[],hips:[],gait}
  let now=0,was=gait.legs.map(()=>true),before=TOES.map(at),pace=0
  for(let t=0;t<3+seconds;t+=dt){
    pace+=(speed-pace)*(1-Math.exp(-dt*12));body.position.addScaledVector(ahead,pace*dt)
    gait.restore();gait.step(dt);gait.apply();body.updateMatrixWorld(true)
    const toes=TOES.map(at)
    if(t>3){
      gait.legs.forEach((leg,i)=>{
        if(leg.down&&!was[i])seen.lands[i].push(t)
        if(leg.down&&was[i])seen.slip=Math.max(seen.slip,toes[i].distanceTo(before[i]))
        seen.low=Math.min(seen.low,toes[i].y-SOLE)
      })
      seen.feet.push(gait.legs.filter(leg=>leg.down).length)
      seen.head.push(at('head').y);seen.hips.push((at('thighL').y+at('thighR').y)/2)
    }
    was=gait.legs.map(leg=>leg.down);before=toes
  }
  const left=seen.lands[0],period=(left.at(-1)-left[0])/(left.length-1)
  seen.period=period
  // When each paw comes down, in parts of a stride after the left hind paw.
  seen.beats=seen.lands.map(list=>{const r=list.filter(t=>t>=left[1]-1e-6).map(t=>((t-left[1])/period)%1);const x=r.reduce((s,a)=>s+Math.sin(a*2*Math.PI),0),y=r.reduce((s,a)=>s+Math.cos(a*2*Math.PI),0);return (Math.atan2(x,y)/2/Math.PI+1)%1})
  return seen
}
const span=list=>Math.max(...list)-Math.min(...list),apart=(a,b)=>Math.abs(((a-b)%1+1.5)%1-.5)

describe('how a cat walks',()=>{
  test('a walk has four even beats: left hind, left fore, right hind, right fore',async()=>{
    for(const speed of [.6,1,1.6]){
      const s=await stroll(speed)
      expect(s.gait.gait).toBe(WALK)
      ;[0,.25,.5,.75].forEach((beat,i)=>expect(apart(s.beats[i],beat)).toBeLessThan(.06))
      // It never hops: always two or three paws on the ground.
      expect(Math.min(...s.feet)).toBeGreaterThanOrEqual(2)
      expect(Math.max(...s.feet)).toBeLessThanOrEqual(3)
      expect(span(s.hips)).toBeLessThan(.015)
      expect(span(s.head)).toBeLessThan(.015)
    }
  })
  test('a paw on the ground stands still, and none goes into the ground',async()=>{
    for(const [speed,fps] of [[.6,60],[1.6,30],[1.6,120],[2.4,60],[5,60]]){
      const s=await stroll(speed,{fps,seconds:3})
      expect(s.slip).toBeLessThan(.005)
      expect(s.low).toBeGreaterThan(-.004)
    }
  })
  test('faster it trots on diagonal pairs, and faster still it gallops with all four in the air',async()=>{
    const trot=await stroll(2.4)
    expect(trot.gait.gait).toBe(TROT)
    expect(apart(trot.beats[0],trot.beats[3])).toBeLessThan(.06)
    expect(apart(trot.beats[1],trot.beats[2])).toBeLessThan(.06)
    expect(apart(trot.beats[0],trot.beats[1])).toBeGreaterThan(.4)
    const run=await stroll(5)
    expect(run.gait.gait).toBe(GALLOP)
    expect(run.feet.filter(n=>n===0).length/run.feet.length).toBeGreaterThan(.2)
    // About three strides a second, each longer than the kitten.
    expect(1/run.period).toBeGreaterThan(2.4);expect(1/run.period).toBeLessThan(3.6)
  })
  test('the gait changes later than it changes back, and the steps grow with the speed',()=>{
    expect([.5,1.6,1.8,2.4,3.2,5].map(v=>gaitAt(v))).toEqual([WALK,WALK,WALK,TROT,TROT,GALLOP])
    expect(gaitAt(1.8,TROT)).toBe(TROT);expect(gaitAt(1.6,TROT)).toBe(WALK)
    expect(gaitAt(3.2,GALLOP)).toBe(GALLOP);expect(gaitAt(2.9,GALLOP)).toBe(TROT)
    expect(strideOf(WALK,1.6)).toBeGreaterThan(strideOf(WALK,.8))
    for(const v of [.2,1,1.9])expect(stepOf(WALK,v).duty).toBeGreaterThan(.5)
    expect(LEGS.map(leg=>leg.name)).toEqual(['left hind','left fore','right hind','right fore'])
  })
  test('a model without these bones keeps its clips',()=>{expect(catGait(new Group(),new Group())).toBeNull()})
})

describe('the kitten that is steered',()=>{
  async function player(h=flat,z=0){
    const k=createKitten({modelUrl:null});k.wear(await kitten())
    k.position.set(0,h(0,z),z);k.grounded=true
    const world=worldOf(h),clips=new Set()
    return {k,clips,go(seconds,input={},each=()=>{}){for(let i=0;i<seconds*60;i++){k.update(1/60,{x:0,z:0,cameraYaw:0,...input},world);k.group.updateMatrixWorld(true);clips.add(k.currentAction.getClip().name);each()}}}
  }
  test('walks and runs on its own steps, not on the clip that bounds',async()=>{
    const {k,clips,go}=await player()
    go(2,{z:1});go(2,{z:1,run:true});go(1,{z:-1,run:true})
    expect([...clips]).toEqual(['idle'])
    expect(k.steps.weight).toBe(1)
  })
  test('comes to rest on its four places, and then the clips have all bones back',async()=>{
    const {k,go}=await player()
    go(1.2,{z:1});go(1.6)
    expect(k.steps.weight).toBe(0)
    for(const leg of k.steps.legs){expect(leg.down).toBe(true);expect(leg.ball.distanceTo(leg.stand)).toBeLessThan(.035)}
    const bone=k.group.getObjectByName('thighL'),still=bone.quaternion.clone()
    k.steps.restore();expect(bone.quaternion.angleTo(still)).toBe(0)
  })
  test('puts the bones back before the clips move them: hours of walking bend nothing',async()=>{
    const {k,go}=await player(),bones=['pelvis','chest','head','tail01','thighR','forearmL'].map(n=>k.group.getObjectByName(n))
    const start=bones.map(b=>b.position.clone())
    for(let i=0;i<20;i++){go(.7,{z:1,run:i%2>0});go(.3,{x:1})}
    go(2)
    bones.forEach((b,i)=>expect(b.position.distanceTo(start[i])).toBeLessThan(1e-4))
  })
  test('plays its jump in the air only, and lands on its steps',async()=>{
    const {k,clips,go}=await player()
    go(.5,{z:1});go(.3,{z:1,jump:true})
    expect(k.currentAction.getClip().name).toBe('jump')
    expect(k.steps.weight).toBe(0)
    go(1.2,{z:1});expect(k.currentAction.getClip().name).toBe('idle');expect(k.steps.weight).toBe(1)
  })
  // A stair of 16 cm every 30 cm, twelve of them, up and down again.
  const stairs=(x,z)=>.16*Math.max(0,Math.min(12,Math.floor((z-1)/.3+1e-6)))
  test('goes up and down stairs without a jump, and the trunk does not jerk with every step',async()=>{
    const {k,clips,go}=await player(stairs)
    const hips=k.group.getObjectByName('pelvis'),at=new Vector3();let last=null,worst=0
    const watch=()=>{const y=hips.getWorldPosition(at).y;if(last!==null)worst=Math.max(worst,Math.abs(y-last));last=y}
    go(3.4,{z:1},watch)
    expect(k.position.y).toBeCloseTo(12*.16,2)
    go(3.4,{z:-1},watch)
    expect(k.position.y).toBe(0)
    expect([...clips]).toEqual(['idle'])
    // The body goes up 16 cm in one picture.
    expect(worst).toBeLessThan(.06)
  })
  test('turns right about in a third of a second, not in one picture',async()=>{
    const {k,go}=await player();go(1,{z:1})
    let yaw=k.yaw,worst=0
    go(1,{z:-1},()=>{worst=Math.max(worst,Math.abs(Math.atan2(Math.sin(k.yaw-yaw),Math.cos(k.yaw-yaw))));yaw=k.yaw})
    expect(worst).toBeLessThan(.19)
    expect(Math.abs(Math.atan2(Math.sin(k.yaw-Math.PI),Math.cos(k.yaw-Math.PI)))).toBeLessThan(.02)
  })
})
