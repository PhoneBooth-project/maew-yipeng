import {expect,test} from 'bun:test'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Bone,BoxGeometry,Float32BufferAttribute,Group,MeshStandardMaterial,Skeleton,SkinnedMesh,Uint16BufferAttribute} from 'three'

// The kitten's folder has no three of its own; the page gets it from the bundler.
const source=(await Bun.file(new URL('../kitten/fur.js',import.meta.url)).text()).replace("from 'three'",`from '${import.meta.resolve('three')}'`)
const copy=join(mkdtempSync(join(tmpdir(),'fur-')),'fur.js')
writeFileSync(copy,source)
const {furCoat}=await import(copy)

function kitten(){
  const g=new BoxGeometry(),n=g.attributes.position.count,model=new Group(),bone=new Bone()
  g.setAttribute('_fur',new Float32BufferAttribute(new Float32Array(n).fill(.03),1))
  g.setAttribute('skinIndex',new Uint16BufferAttribute(new Uint16Array(4*n),4))
  g.setAttribute('skinWeight',new Float32BufferAttribute(Float32Array.from({length:4*n},(_,i)=>i%4?0:1),4))
  const body=new SkinnedMesh(g,new MeshStandardMaterial())
  body.add(bone);body.bind(new Skeleton([bone]));model.add(body)
  return model
}
test('fewer layers from far away are spread as evenly as all of them',()=>{
  const {mesh,layers,seen}=furCoat(kitten()),{geometry}=mesh
  const heights=()=>[...geometry.attributes.shell.array.slice(0,geometry.instanceCount)].sort((a,b)=>a-b)
  const even=n=>Array.from({length:n},(_,i)=>(i+1)/n)
  expect(heights()).toEqual(even(16))
  seen(8.8);expect(heights()).toEqual(even(8))
  seen(2);expect(heights()).toEqual(even(4))
  // Close up: everything, but never more than the quality allows.
  seen(40);expect(heights()).toEqual(even(16))
  layers(8);expect(heights()).toEqual(even(8))
  layers(4);seen(40);expect(heights()).toEqual(even(4))
})
