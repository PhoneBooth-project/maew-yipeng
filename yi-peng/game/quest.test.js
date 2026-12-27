import {test,expect} from 'bun:test'
import {progress} from './quest.js'
import world from '../world.json'

test('only the five unique marked lanterns per site count, the ending plays once',()=>{
  const places=Object.keys(world).map(id=>({id,marks:['SPAWN','LANTERN_1','LANTERN_2','LANTERN_3','LANTERN_4','LANTERN_5','BELL_1'].map(name=>({name}))}))
  let cache=''
  const store={getItem:()=>cache,setItem:(_,s)=>{cache=s}}
  const state=progress(places,store)
  for(const p of places){
    expect(state.find(p,p.marks[0])).toBeFalse()
    expect(state.canEnd()).toBeFalse()
    for(const m of state.items(p)){
      expect(state.find(p,m)).toBeTrue()
      expect(state.find(p,m)).toBeFalse()
    }
    expect(state.count(p)).toBe(5)
  }
  expect(state.total()).toBe(30)
  expect(progress(places,store).canEnd()).toBeTrue()
  state.finish()
  expect(progress(places,store).canEnd()).toBeFalse()
  expect(progress(places.slice(1),store).total()).toBe(25)
})

import {Group,Vector3} from 'three'
import {quest} from './quest.js'

test('all 30 lanterns open the terrace finale with the release beyond the railing',()=>{
  const places=Object.keys(world).map(id=>({id,group:new Group(),awaken:{value:0},pos:new Vector3(),marks:
    Array.from({length:5},(_,i)=>({name:'LANTERN_'+(i+1),pos:new Vector3(5*i,.48,0)}))}))
  const doi=places.find(p=>p.id==='doisuthep')
  const launch=new Vector3(37.5,1.5,0)
  doi.marks.push({name:'FX_finale',pos:launch})
  const hunt=quest(places,{}, {}, {},()=>{})
  const terrace=new Vector3(20,0,0)
  expect(hunt.update(terrace,0,0,false)).toBeNull()
  for(const p of places) for(const item of p.items) {
    hunt.state.find(p,item)
    p.group.remove(item.model)
    item.model=null
  }
  expect(hunt.update(new Vector3(),1,.01,true)).toBeNull()
  expect(hunt.update(terrace,2,.01,true)).toBe(launch)
  hunt.state.finish()
  expect(hunt.update(terrace,3,.01,true)).toBeNull()
})

test('a lantern to find is one piece, so 30 of them cost no more than 30 draws',()=>{
  const p={id:'thaphae',group:new Group(),awaken:{value:0},pos:new Vector3(),marks:[{name:'LANTERN_1',pos:new Vector3(1,2,3)}]}
  quest([p],{}, {}, {},()=>{})
  const [lantern]=p.group.children
  expect(lantern.isMesh).toBeTrue();expect(lantern.children).toHaveLength(0)
  const {color}=lantern.geometry.attributes
  // The core glows far brighter than its frame.
  expect(Math.max(...color.array)).toBeCloseTo(4.5);expect(Math.min(...color.array)).toBeCloseTo(.019)
  lantern.geometry.computeBoundingBox()
  expect(lantern.geometry.boundingBox.min.y).toBeLessThan(-.55);expect(lantern.geometry.boundingBox.max.y).toBeGreaterThan(.25)
})
