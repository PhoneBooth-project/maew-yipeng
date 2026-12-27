import {expect,test} from 'bun:test'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Scene,Texture,Vector3} from 'three'
import {createScenery,dressScan,inRect} from './scenery.js'
import {CollisionWorld} from './collision.js'
import {createHouses} from './houses.js'

const scan=()=>{const g=new Group(),m=new Mesh(new BoxGeometry(4,6,4).translate(0,3,0),new MeshStandardMaterial({map:new Texture()}));m.scale.setScalar(2);g.add(m);return g}
test('a scan is lit from above whichever way its sides look, and seen from both sides',()=>{
  const d=dressScan(scan()),{normal,position}=d.children[0].geometry.attributes;for(let i=0;i<normal.count;i++)expect(normal.getY(i)).toBeGreaterThan(-1.01)
  let sides=0;for(let i=0;i<normal.count;i++)if(Math.abs(normal.getX(i))>.1){sides++;expect(normal.getY(i)).toBeGreaterThan(.8)}
  expect(sides).toBeGreaterThan(4);expect(d.children[0].geometry.index.count).toBe(72);expect(Math.max(...position.array)).toBe(12)
})
test('it comes when somebody is near, once, and the plain house goes; its neighbours stay',async()=>{
  const xz=[[0,0],[10,0],[10,10],[0,10],[40,0],[50,0],[50,10],[40,10]].flat(),data={n:2,start:new Uint32Array([0,4,8]),xz:new Float32Array(xz),height:new Float32Array([6,6]),flag:new Uint8Array(2)},scene=new Scene()
  const houses=createHouses(data,scene),collision=new CollisionWorld().addBuildingOutlines(data),hidden=[],camera=new PerspectiveCamera();houses.more(200);expect(houses.group.children.length).toBe(1);const before=houses.group.children[0].geometry.index.count
  let asked=0;const s=createScenery(scene,{houses,collision,temples:()=>({hide:(id,f)=>hidden.push(f?f(5,5):null)}),load:async()=>{asked++;return {scene:scan()}},list:[{id:'a',url:'x',scan:true,at:[5,5],rect:[0,0,10,10],near:100,far:200}]})
  camera.position.set(500,2,0);s.update(camera);expect(asked).toBe(0);camera.position.set(50,2,0);s.update(camera);s.update(camera);await new Promise(r=>setTimeout(r,20));expect(asked).toBe(1);expect(s.all[0].state).toBe('here');expect(hidden).toEqual([true])
  camera.position.set(400,2,0);s.update(camera);expect(s.all[0].group.visible).toBeFalse();camera.position.set(50,2,0);s.update(camera);expect(asked).toBe(1);expect(s.all[0].group.visible).toBeTrue()
  houses.more(200);expect(houses.group.children.length).toBe(1);expect(houses.group.children[0].geometry.index.count).toBeLessThan(before);expect(houses.isGone(0)).toBeTrue();expect(houses.isGone(1)).toBeFalse()
  collision.removeOutlines([0,0,10,10]);expect(collision.polygons.length).toBe(1);expect(collision.pushOut({x:-.5,y:0,z:5},1).x).toBe(-.5);expect(collision.pushOut(new Vector3(39.5,0,5),1).x).toBeCloseTo(39,1)
})
