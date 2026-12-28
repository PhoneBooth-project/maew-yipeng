import {expect,test} from 'bun:test'
import {Scene} from 'three'
import {collectStars,rideStars,starPitch,starRows,umbrellaGeometry} from './ride-stars.js'

const path={x:[0,0],z:[0,160],y:[0,0],s:[0,160],length:160}

test('legacy rows still alternate left, right, and high',()=>{
  const stars=starRows(path)
  expect(stars.length).toBeGreaterThanOrEqual(15)
  expect(stars.some(s=>s.x< -1)).toBe(true)
  expect(stars.some(s=>s.x>1)).toBe(true)
  expect(stars.some(s=>s.y>3)).toBe(true)
  expect(stars.every((s,i)=>!i||s.z>stars[i-1].z)).toBe(true)
})

test('a lamp is caught only where the vehicle touches it',()=>{
  const stars=starRows(path),left=stars[0],high=stars.find(s=>s.y>3)
  expect(collectStars(stars,{x:0,y:0,z:left.z})).toHaveLength(0)
  expect(collectStars(stars,{x:left.x,y:0,z:left.z})).toEqual([left])
  expect(collectStars(stars,{x:high.x,y:0,z:high.z})).toHaveLength(0)
  expect(collectStars(stars,{x:high.x,y:high.y-1.05,z:high.z})).toEqual([high])
})

test('the old soft-note scale remains monotonic',()=>{
  for(let n=2;n<=18;n++)expect(starPitch(n)).toBeGreaterThan(starPitch(n-1))
  expect(starPitch(30)).toBe(starPitch(18))
})

test('one vertex-coloured umbrella holds paper, flowers, leaves, and its ring',()=>{
  const g=umbrellaGeometry(),roles=new Set(g.attributes.role.array),parts=new Set(g.attributes.part.array)
  expect(g.attributes.position.count).toBeGreaterThan(900)
  expect(roles).toEqual(new Set([0,1,2,3,4,5]))
  expect(parts).toEqual(new Set([0,1]))
  for(let i=0;i<5;i++)expect(g.attributes[`color${i}`].count).toBe(g.attributes.position.count)
  g.dispose()
})

test('the tune renderer uses three batches, score is whole phrases and rows, and idle is empty',()=>{
  const scene=new Scene(),view=rideStars(scene,null),notes=[
    {id:0,d:12,off:-2,high:1,phrase:0,collected:false},
    {id:1,d:16,off:2,high:2.5,phrase:0,collected:false},
  ],pads=[{id:0,d:28,off:-1.4,row:0,state:0,air:false}],bursts=[]
  const rail={path,d:0,speed:9,tune:{notes,pads,score:0,bursts},high:()=>0}
  expect(view.update(rail,{x:0,y:0,z:0},1)).toBe(0)
  const group=scene.children.at(-1)
  expect(group.children).toHaveLength(3)
  expect(view.drawCalls).toBe(3)
  expect(view.buffers).toEqual({lamps:64,segments:96,umbrellas:6})
  expect(group.children[0].count).toBe(2)
  expect(group.children[1].geometry.drawRange.count).toBe(2)
  expect(group.children[2].count).toBe(1)
  expect(group.children[2].material.forceSinglePass).toBe(true)
  notes[0].collected=true;rail.tune.score=1;bursts.push({kind:'phrase',id:0})
  expect(view.update(rail,{x:0,y:0,z:10},1.05)).toBe(1)
  expect(bursts).toHaveLength(0)
  expect(group.children[0].count).toBeGreaterThan(2)
  view.update(null,null);expect(group.visible).toBe(false);expect(group.children[0].count).toBe(0)
  view.dispose();expect(scene.children).toHaveLength(0)
})

test('tune left is negative offset and appears at world positive x while looking south',()=>{
  const scene=new Scene(),view=rideStars(scene,null),note={id:0,d:12,off:-2,high:1,phrase:0,collected:false}
  const rail={path,d:0,speed:9,tune:{notes:[note],pads:[],score:0,bursts:[]},high:()=>0}
  view.update(rail,{x:0,y:0,z:0},1)
  const matrix=scene.children.at(-1).children[0].instanceMatrix.array
  expect(matrix[12]).toBeCloseTo(2,4)
  expect(matrix[14]).toBeCloseTo(12,4)
  view.dispose()
})

test('an empty tune stays empty and live pad changes are read each picture',()=>{
  const scene=new Scene(),view=rideStars(scene,null),pad={id:0,d:28,off:0,row:0,state:0,air:false,top:1.86}
  const rail={path,d:20,speed:8,tune:{notes:[],pads:[pad],score:0,bursts:[]},high:()=>0,laid:{pose:()=>({ground:3,high:0})}}
  view.update(rail,{x:0,y:3,z:20},1)
  const group=scene.children.at(-1),rom=group.children[2]
  expect(group.children[0].count).toBe(0)
  expect(rom.instanceMatrix.array[13]).toBeCloseTo(3,4)
  const firstWide=rom.geometry.attributes.instanceState.getX(0)
  pad.air=true;pad.top=7;pad.state=1;view.update(rail,{x:0,y:3,z:20},1.05)
  expect(rom.instanceMatrix.array[13]).toBeGreaterThan(8)
  expect(rom.geometry.attributes.instanceState.getX(0)).toBeGreaterThan(firstWide)
  expect(rom.geometry.attributes.instanceState.getW(0)).toBe(0)
  view.dispose()
})

test('legacy prizes retain their count and sound bridge',()=>{
  const scene=new Scene(),heard=[],parameter={setValueAtTime(){},exponentialRampToValueAtTime(){}}
  const context={state:'running',currentTime:0,destination:{},
    createOscillator(){return {frequency:{setValueAtTime:n=>heard.push(n)},connect:node=>node,start(){},stop(){}}},
    createGain(){return {gain:parameter,connect:()=>context.destination}}}
  const view=rideStars(scene,{context,started:true,enabled:true,rideNote(){throw new Error('legacy prizes are not tune string names')}}),source={id:0,d:12,s:12,x:0,y:1,z:12,off:1,high:1,phrase:0,collected:true}
  let queue=[source];const rail={path,d:10,speed:8,stars:[source],takeCollected(){const q=queue;queue=[];return q}}
  expect(view.update(rail,{x:0,y:0,z:10},1)).toBe(1)
  expect(heard).toEqual([starPitch(1)])
  view.dispose()
})

test('queued umbrella touches survive a skipped picture, and traffic lift follows the notes',()=>{
  const scene=new Scene(),view=rideStars(scene,null),pads=[0,1].map(row=>({d:28+row*16,off:0,row,state:1,top:1.7}))
  let events=[{said:'bounce',touched:0},{said:'leap',touched:1}]
  const rail={path,d:25,v:17,tune:{notes:[{d:30,off:2.25,high:1.1,phrase:0}],pads,score:1,bursts:[],lift:3},high:()=>0,
    takeTuneEvents(){const out=events;events=[];return out}}
  view.update(rail,{x:0,y:3,z:25},1)
  const [lamps,,roms]=scene.children.at(-1).children
  expect(lamps.instanceMatrix.array[13]).toBeGreaterThan(4)
  const state=roms.geometry.attributes.instanceState
  // Both crowns squash on the same picture; neither event was overwritten.
  expect(state.getY(0)).toBeLessThan(.7);expect(state.getY(1)).toBeLessThan(.7)
  expect(events).toEqual([])
  view.clear();expect(scene.children.at(-1).visible).toBe(false)
  view.dispose()
})
