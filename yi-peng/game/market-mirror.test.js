import {test,expect} from 'bun:test'
import * as T from 'three'
import {reflection} from './light.js'
import {marketMirror} from './market-mirror.js'

test('reflection borrows nearby actors, keeps luminous silhouettes and leaves the street intact',()=>{
  const scene=new T.Scene(),street=new T.Group(),people=new T.Group()
  people.name='CityLife'
  const person=new T.Group(),far=new T.Group(),town=new T.Group()
  far.position.z=-36
  people.add(person,far)
  scene.add(street,people,town)
  const box=new T.BoxGeometry(.5,.5,.5)
  box.computeBoundingSphere()
  const leaves=new T.InstancedMesh(box,new T.MeshBasicMaterial(),3)
  leaves.material.name='LEAF_flora_sun'
  const paper=new T.InstancedMesh(box,new T.MeshBasicMaterial(),3)
  paper.material.name='GLOW_rice_paper'
  for(const mesh of [paper,leaves]){
    for(const [i,z] of [-6,-43,-500].entries())
      mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z))
    street.add(mesh)
  }
  const camera=new T.PerspectiveCamera(54,1.6,.055,30000)
  const local=marketMirror(scene,street),before=Array.from(leaves.instanceMatrix.array)
  const view=local(camera,400)
  expect(view.children).toContain(person)
  expect(view.children).not.toContain(far)
  expect(view.children).not.toContain(town)
  expect(view.children.find(m=>m.material===leaves.material).count).toBe(1)
  expect(view.children.find(m=>m.material===paper.material).count).toBe(2)
  expect(person.parent).toBe(people)
  expect(leaves.count).toBe(3)
  expect(Array.from(leaves.instanceMatrix.array)).toEqual(before)
  camera.position.z=-41
  expect(local(camera,400).children).toContain(far)
})

test('a cropped puddle mirror samples the same texels in portrait and restores the full water pass',()=>{
  const scene=new T.Scene(),view=new T.Scene(),light={u:{}}
  const camera=new T.PerspectiveCamera(54,390/844,.055,30000)
  camera.position.set(1,2,6)
  camera.lookAt(0,0,0)
  let target
  const draws=[]
  const renderer={
    shadowMap:{autoUpdate:true},
    setRenderTarget(v){target=v},
    render(s,c){
      const vp=target.viewport,p=new T.Vector3(0,1,-6)
      const full=p.clone().applyMatrix4(light.u.mirrorVP.value),crop=p.project(c)
      expect((crop.x+1)*vp.z*.5+vp.x).toBeCloseTo((full.x+1)*320,5)
      expect((crop.y+1)*vp.w*.5+vp.y).toBeCloseTo((full.y+1)*200,5)
      draws.push([s===view,target.scissorTest,vp.toArray(),renderer.shadowMap.autoUpdate])
    }
  }
  const update=reflection(renderer,scene,light,false)
  const market={list:()=>view,bounds:()=>({x:50,y:12,width:530,height:204})}
  update(camera,.025,market)
  expect(renderer.shadowMap.autoUpdate).toBeTrue()
  light.u.mirrorOn.value=0
  update(camera,.10)
  expect(draws).toEqual([[true,true,[50,12,530,204],false],[false,false,[0,0,640,400],false]])
  light.u.mirrorOn.value=0
  market.bounds=()=>null
  update(camera,.025,market)
  expect(light.u.mirrorOn.value).toBe(0)
  expect(draws).toHaveLength(2)
  expect(camera.view).toBeNull()
})
