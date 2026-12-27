import {describe,expect,test} from 'bun:test'
import {Group,Matrix4,Quaternion,Vector3} from 'three'
import {BIRDS,PigeonFlock} from './pigeons.js'

const flock=()=>new PigeonFlock({pos:new Vector3(10,2,30)},new Group(),0)
const at=(mesh,i)=>{const m=new Matrix4(),p=new Vector3(),q=new Quaternion(),s=new Vector3();mesh.getMatrixAt(i,m);m.decompose(p,q,s);return {p,q,s,m}}
// Plays the flock at 60 pictures a second. `kitten` says where the kitten is at a time.
function play(f,from,seconds,kitten,look){
  let ups=0
  for(let i=0;i<=seconds*60;i++){const t=from+i/60;if(f.update(t,kitten(t),new Vector3(10,5,38)))ups++;look?.(t)}
  return ups
}
const away=()=>new Vector3(40,2,60)

describe('pigeons',()=>{
  test('fourteen birds in five draws, each a whole bird with beak, tail and feet on the ground',()=>{
    const f=flock()
    expect(play(f,0,.1,away)).toBe(0)
    expect(f.group.children.map(m=>[m.name,m.count])).toEqual([['pigeon_body',BIRDS],['pigeon_leftWing',BIRDS],['pigeon_rightWing',BIRDS],['pigeon_legs',BIRDS],['pigeon_shadow',BIRDS]])
    const {boundingBox:b}=(f.body.geometry.computeBoundingBox(),f.body.geometry)
    expect(b.max.z).toBeCloseTo(.258,2);expect(b.min.z).toBeCloseTo(-.36,2);expect(b.max.y).toBeGreaterThan(.38)
    expect((f.legs.geometry.computeBoundingBox(),f.legs.geometry.boundingBox).min.y).toBeCloseTo(0,2)
    for(let i=0;i<BIRDS;i++)expect(at(f.body,i).p.y).toBeCloseTo(0,2)
    // Two legs with three toes ahead and one behind, two eyes, two folded wings on the flanks: every corner is used, left as right.
    for(const mesh of [f.body,f.legs]){
      const p=mesh.geometry.attributes.position,used=new Set(mesh.geometry.index.array),sides=[0,0]
      expect(used.size).toBe(p.count)
      for(const i of used)if(Math.abs(p.getX(i))>.002)sides[Number(p.getX(i)>0)]++
      expect(sides[0]).toBe(sides[1])
    }
    expect(f.group.children.reduce((n,m)=>n+m.geometry.index.count/3,0)).toBeLessThan(900)
  })
  test('they walk about and peck, keep apart, and stay on their square',()=>{
    const f=flock();let nearest=9,farthest=0,deepest=0
    const start=f.birds.map(b=>[b.x,b.z])
    play(f,0,40,away,()=>{
      deepest=Math.max(deepest,...f.birds.map(b=>b.bow))
      for(const a of f.birds){farthest=Math.max(farthest,Math.hypot(a.x,a.z));for(const b of f.birds)if(a!==b)nearest=Math.min(nearest,Math.hypot(a.x-b.x,a.z-b.z))}
    })
    expect(farthest).toBeLessThan(2.1);expect(deepest).toBeGreaterThan(1);expect(nearest).toBeGreaterThan(.05)
    expect(f.birds.filter((b,i)=>Math.hypot(b.x-start[i][0],b.z-start[i][1])>.3).length).toBeGreaterThan(7)
  })
  test('a running kitten sends the whole flock up, it circles, and lands on free places when the kitten is gone',()=>{
    const f=flock(),run=t=>new Vector3(10,2,30-6+Math.min(t,2)*5.4),heights=[]
    play(f,0,.3,run);expect(f.air).toBeNull()
    expect(play(f,.3,3.4,run,()=>{for(let i=0;i<BIRDS;i++)heights.push(at(f.body,i).p.y)})).toBe(1)
    for(let i=0;i<BIRDS;i++)expect(at(f.body,i).p.y).toBeGreaterThan(3)
    expect(Math.min(...heights)).toBeGreaterThan(-.01)
    // In the air the wings are out to both sides and the legs are gone.
    const span=i=>{const tip=new Vector3(.34,0,0).applyMatrix4(at(f.left,i).m),other=new Vector3(-.34,0,0).applyMatrix4(at(f.right,i).m);return tip.distanceTo(other)}
    expect(span(3)).toBeGreaterThan(.25);expect(at(f.legs,3).s.x).toBeLessThan(.1);expect(at(f.blot,3).s.x).toBeLessThan(.01)
    play(f,3.7,16,away)
    expect(f.air).toBeNull()
    const spots=f.birds.map(b=>[b.x,b.z])
    for(const [x,z] of spots)expect(Math.hypot(x,z)).toBeLessThan(1.8)
    for(const a of spots)for(const b of spots)if(a!==b)expect(Math.hypot(a[0]-b[0],a[1]-b[1])).toBeGreaterThan(.3)
    // Down again: the open wings are gone, the folded ones are back.
    expect(span(3)).toBeLessThan(.13);expect(f.pose.getY(3)).toBe(0);expect(at(f.legs,3).s.x).toBeCloseTo(.78,2)
  })
  test('no bird jumps: from picture to picture it moves less than a pigeon flies',()=>{
    const f=flock(),old=[];let far=0
    play(f,0,24,t=>new Vector3(10,2,30-6+Math.min(t,1)*5.4+(t>5?40:0)),()=>{
      for(let i=0;i<BIRDS;i++){const {p}=at(f.body,i);if(old[i])far=Math.max(far,p.distanceTo(old[i]));old[i]=p}
    })
    expect(far*60).toBeLessThan(22)
  })
  test('a kitten that sits down among them is no danger, and nobody far away sees them move',()=>{
    const f=flock(),sit=t=>new Vector3(10,2,30-3+Math.min(t,1)*2.6)
    play(f,0,30,sit);expect(f.air).toBeNull()
    expect(play(f,30,20,()=>new Vector3(10,2,29.6))).toBe(0)
    expect(f.update(60,new Vector3(400,2,30),new Vector3(400,2,30))).toBeFalse();expect(f.group.visible).toBeFalse()
  })
})
