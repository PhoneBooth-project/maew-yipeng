import {expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {puddleEdgeGeometry} from './places.js'
import {createPuddleBounds} from './puddle-bounds.js'

test('projects the real Walking Street puddle fans with transform, padding and bottom-left coordinates',async()=>{
  const data=readFileSync(new URL('../zones/street/street.glb',import.meta.url))
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  let rain
  scene.traverse(o=>{if(o.isMesh&&o.material.name==='WATER_rain')rain=o})
  const mesh=new T.Mesh(puddleEdgeGeometry(rain.geometry))
  mesh.position.set(31,4,-17)
  mesh.rotation.y=.23
  mesh.updateMatrixWorld(true)
  mesh.geometry.computeBoundingBox()
  const centre=mesh.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld)
  const camera=new T.PerspectiveCamera(52,640/400,.5,500)
  camera.position.copy(centre).add(new T.Vector3(0,145,105))
  camera.lookAt(centre);camera.updateMatrixWorld(true)
  const rect=createPuddleBounds(mesh)(camera,640,400)
  expect(rect).not.toBeNull()
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
  const p=mesh.geometry.attributes.position,v=new T.Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(camera)
    const x=(v.x+1)*320,y=(v.y+1)*200
    left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y)
  }
  expect(rect.x).toBeLessThanOrEqual(Math.floor(left-5))
  expect(rect.y).toBeLessThanOrEqual(Math.floor(bottom-5))
  expect(rect.x+rect.width).toBeGreaterThanOrEqual(Math.ceil(right+5))
  expect(rect.y+rect.height).toBeGreaterThanOrEqual(Math.ceil(top+5))
})

function oneFan(z,y=0){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,y,z-1, -1,y,z+.6, 1,y,z+.6, 1,y,z-1, -1,y,z-1,
  ],3))
  geometry.setAttribute('puddleEdge',new T.Float32BufferAttribute([0,1,1,1,1],1))
  geometry.setIndex([0,2,1,0,3,2,0,4,3,0,1,4])
  return new T.Mesh(geometry)
}

test('clips conservatively at the near plane and rejects puddles wholly above or behind the camera',()=>{
  const camera=new T.PerspectiveCamera(60,1,1,20)
  camera.updateMatrixWorld(true)
  const crossing=createPuddleBounds(oneFan(-1.2))(camera,200,200)
  expect(crossing).not.toBeNull()
  expect(crossing.x).toBe(0)
  expect(crossing.width).toBe(200)
  expect(createPuddleBounds(oneFan(-5,20))(camera,200,200)).toBeNull()
  expect(createPuddleBounds(oneFan(3))(camera,200,200)).toBeNull()
})
