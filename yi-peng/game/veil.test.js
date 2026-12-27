import {expect,test} from 'bun:test'
import {MeshStandardMaterial,Vector3} from 'three'
import {behind,pack} from './light.js'
import {staysWhole,through,veils} from './veil.js'

const truck={x:10,y:0,z:0,hx:1,hz:0}
test('a line finds a box that stands turned on the ground, and says where it begins',()=>{
  const eye=new Vector3(0,1.5,0)
  expect(through(eye,new Vector3(20,1,0),truck,6,2,2.2)).toBeCloseTo(7/20)
  // From inside it begins at the eye.
  expect(through(new Vector3(9,1,0),new Vector3(20,1,0),truck,6,2,2.2)).toBe(0)
  // Beside it, over it, not as far as it, away from it.
  expect(through(new Vector3(0,1.5,3),new Vector3(20,1,3),truck,6,2,2.2)).toBeNull()
  expect(through(new Vector3(0,5,0),new Vector3(20,5,0),truck,6,2,2.2)).toBeNull()
  expect(through(eye,new Vector3(6,1,0),truck,6,2,2.2)).toBeNull()
  expect(through(eye,new Vector3(-20,1,0),truck,6,2,2.2)).toBeNull()
  // Turned across the line it is narrow in depth, and `room` makes it larger all around.
  expect(through(eye,new Vector3(20,1,0),{...truck,hx:0,hz:1},6,2,2.2)).toBeCloseTo(9/20)
  expect(through(eye,new Vector3(20,1,0),truck,6,2,2.2,.5)).toBeCloseTo(6.5/20)
})
test('what is in the way goes softly, comes back softly, and is forgotten',()=>{
  const v=veils(),at={id:7,x:3,z:4};let last=0
  for(let i=0;i<30;i++){v.step(1/60,[at]);expect(v.part(7)).toBeGreaterThanOrEqual(last);expect(v.part(7)-last).toBeLessThan(.2);last=v.part(7)}
  expect(last).toBe(1)
  // It drives on meanwhile.
  let x=3;const where=()=>({x:x+=.1,z:4})
  for(let i=0;i<10;i++)v.step(1/60,[],where)
  expect(v.part(7)).toBeLessThan(.4);expect(v.list[0].x).toBeCloseTo(4)
  for(let i=0;i<40;i++)v.step(1/60,[],where)
  expect(v.list).toHaveLength(0);expect(v.part(7)).toBe(0)
  // Never more than the shader has room for, and one that is gone from the street leaves at once.
  for(let i=0;i<9;i++)v.step(1/60,Array.from({length:9},(_,id)=>({id,x:id,z:0})))
  expect(v.list).toHaveLength(4)
  v.step(1/60,[]);expect(v.list).toHaveLength(0)
})
test('the shaders know both: a hole for things, all of it for cars, and nothing at all for people',()=>{
  const material=veils().dress(new MeshStandardMaterial()),shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'}
  material.onBeforeCompile(shader)
  expect(shader.uniforms.veils.value).toHaveLength(4)
  expect(shader.vertexShader).toContain('instanceMatrix[3].xz');expect(shader.fragmentShader).toContain('<veiled)discard')
  const own=new MeshStandardMaterial(),key=own.customProgramCacheKey()
  staysWhole(own);expect(own.defines).toHaveProperty('STAYS_WHOLE');expect(own.defines).toHaveProperty('STANDARD');expect(own.customProgramCacheKey()).toBe(key)
})
test('the density of the fog carries the distance and the slope behind the hero to the shaders',()=>{
  const read=density=>{const code=Math.floor(density*.5)*.125,kind=Math.floor(code/64);return {kind,far:code-kind*64,night:density%2/.999}}
  for(const night of [0,.4,1]){
    const flat=read(pack(night,behind(3.35)));expect(flat.kind).toBe(1);expect(flat.far).toBeCloseTo(3.35,0);expect(flat.night).toBeCloseTo(night,4)
    expect(read(pack(night,behind(3.35,.52))).kind).toBe(6)
    expect(read(pack(night,9)).kind).toBe(0);expect(read(pack(night,9)).far).toBe(9)
    expect(read(pack(night,0))).toMatchObject({kind:0,far:0})
  }
  // Never so far that it reads as another slope.
  expect(read(pack(0,behind(500,9))).kind).toBe(15)
})
