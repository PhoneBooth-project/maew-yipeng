import {describe,expect,test} from 'bun:test'
import * as T from 'three'
import {crowd,colors} from './crowd.js'

function dom(){
  const nodes=[]
  const make=tag=>({tag,offsetWidth:76,offsetHeight:24,className:'',textContent:'',hidden:false,children:[],style:{},
    classList:{toggle(name,on){this[name]=on}},append(...children){this.children.push(...children)},remove(){this.removed=true}})
  return {nodes,ownerDocument:{createElement:make},append(node){nodes.push(node)}}
}

function model(){
  const root=new T.Group(),material=new T.MeshStandardMaterial({name:'Coat',color:0xffffff})
  const body=new T.Mesh(new T.BoxGeometry(1,1,1),material);body.name='KittenBody';root.add(body)
  const fur=body.clone();fur.name='KittenFur';body.add(fur)
  root.animations=[new T.AnimationClip('idle',1,[]),new T.AnimationClip('walk',1,[]),new T.AnimationClip('run',1,[])]
  return root
}

function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.1,500),layer=dom(),cat=model(),sai=model(),sri=model()
  camera.position.set(0,2,8);camera.lookAt(0,1,0);camera.updateMatrixWorld();camera.updateProjectionMatrix()
  const kitten={position:new T.Vector3(),loaded:Promise.resolve(cat),actions:{idle:{getClip:()=>cat.animations[0]},walk:{getClip:()=>cat.animations[1]},run:{getClip:()=>cat.animations[2]}}}
  const people={pair:[{loaded:Promise.resolve(sai)},{loaded:Promise.resolve(sri)}]}
  const vehicle=new T.Mesh(new T.BoxGeometry(2,2,4),new T.MeshStandardMaterial())
  const traffic={rideTruck:{children:[vehicle]},meshes:{car:vehicle,truck:vehicle,bus:vehicle}}
  const value=crowd({scene,camera,kitten,people,traffic,layer,words:{emotes:['สวัสดีจ้า']}})
  return {scene,layer,value,traffic}
}

const player=(id,x=0,extra={})=>({id,name:'แหมว '+id,coat:id%8,x,y:0,z:0,yaw:0,speed:1.6,clip:1,who:0,ride:0,drone:null,emote:null,...extra})

describe('online crowd',()=>{
  test('exports eight believable coat colours',()=>{
    expect(colors).toEqual(['#e8d5b1','#c97937','#eee9df','#85898c','#25282c','#704634','#8097a4','#9b5b43'])
  })

  test('matches the coat material and animation names in the real assets',async()=>{
    const metadata=async path=>{
      const bytes=await Bun.file(path).arrayBuffer(),view=new DataView(bytes),size=view.getUint32(12,true)
      return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)))
    }
    const cat=await metadata('../kitten/kitten.glb'),sai=await metadata('../people/yaisai/yaisai.glb'),sri=await metadata('../people/yaisri/yaisri.glb')
    expect(cat.materials.map(m=>m.name)).toContain('Coat')
    expect(cat.animations.map(a=>a.name).sort()).toEqual(['idle','jump','run','sit','walk'])
    expect(sai.animations.map(a=>a.name)).toContain('film')
    expect(sri.animations.map(a=>a.name)).toContain('wave')
  })

  test('draws only the nearest caps and supplies on-foot walkers',async()=>{
    const {scene,value}=setup(),players=[]
    for(let i=0;i<15;i++)players.push(player(i,i+1))
    for(let i=0;i<8;i++)players.push(player(100+i,i+1,{who:i%2+1}))
    value.update(1/60,players);await value.ready
    expect(value.size).toBe(18)
    expect(value.near).toHaveLength(18)
    expect(scene.children.filter(o=>o.name.startsWith('CROWD_'))).toHaveLength(18)
    value.dispose()
  })

  test('a tuk-tuk, a boat and the small aircraft are seen as what they are, and an unknown ride as somebody on foot',async()=>{
    const {scene,value,traffic}=setup();traffic.tuktuk=new T.Mesh(new T.BoxGeometry(1,1,3));traffic.boat=new T.Mesh(new T.BoxGeometry(3,1,14))
    value.update(1/60,[player(1,10,{ride:5}),player(2,20,{ride:6}),player(3,30,{ride:8}),player(4,40,{ride:99})]);await value.ready
    const of=id=>scene.getObjectByName('CROWD_'+id).getObjectByName('CROWD_vehicle')
    expect(of(1).geometry).toBe(traffic.tuktuk.geometry);expect(of(2).geometry).toBe(traffic.boat.geometry);expect(of(4)).toBeUndefined()
    const {geometry,position}=of(3);geometry.computeBoundingBox();const {min,max}=geometry.boundingBox
    expect(max.x-min.x).toBeCloseTo(11,0);expect(max.z-min.z).toBeGreaterThan(8);expect(geometry.attributes.color.count).toBe(geometry.attributes.position.count);expect(position.y).toBeLessThan(-2)
    value.dispose()
  })

  test('culls at 150 metres and excludes riders from traffic walkers',async()=>{
    const {scene,value}=setup()
    value.update(1/60,[player(1,20,{ride:1}),player(2,149),player(3,151)])
    await value.ready
    expect(value.size).toBe(2)
    expect(value.near).toEqual([{x:149,z:0}])
    const rider=scene.getObjectByName('CROWD_1')
    expect(rider.getObjectByName('CROWD_vehicle').position.y).toBeCloseTo(-2.27)
    expect(rider.getObjectByName('CROWD_vehicle').position.z).toBeCloseTo(1.1)
    value.dispose()
  })

  test('shows the nearest twelve names, an emote, and a remote drone',async()=>{
    const {scene,layer,value}=setup(),players=[]
    for(let i=0;i<13;i++)players.push(player(i,0,{z:-i*.2,emote:i===6?0:null,drone:i===6?{x:3,y:8,z:4,yaw:.4}:null}))
    value.update(1/60,players);await value.ready
    expect(layer.nodes.filter(node=>!node.hidden)).toHaveLength(12)
    const hello=layer.nodes.find(node=>node.children[1].textContent==='สวัสดีจ้า')
    expect(hello.classList.emote).toBe(true)
    expect(scene.getObjectByName('CROWD_drone').position.toArray()).toEqual([3,8,4])
    value.update(3.1,players.map(p=>({...p,emote:null})))
    expect(hello.children[1].textContent).toBe('')
    value.dispose()
  })

  test('lifts the farther of two overlapping names, including a stack of three',()=>{
    const {layer,value}=setup()
    value.update(1/60,[player(3,.1),player(2,.05),player(1)])
    const y=layer.nodes.map(node=>Number(node.style.transform.match(/,(-?[.0-9]+)px/)[1]))
    expect(layer.nodes.map(n=>n.children[0].textContent)).toEqual(['แหมว 1','แหมว 2','แหมว 3'])
    expect(y[0]-y[1]).toBeGreaterThanOrEqual(27)
    expect(y[1]-y[2]).toBeGreaterThanOrEqual(27)
    value.dispose()
  })

  test('retains the first load error for inspection while walkers keep moving',async()=>{
    const error=new Error('model unavailable')
    const value=crowd({scene:new T.Scene(),camera:new T.PerspectiveCamera(),kitten:{loaded:Promise.reject(error)}})
    value.update(.03,[player(1)])
    await value.ready
    expect(value.loadError).toBe(error)
    value.update(.03,[player(1,2)])
    expect(value.near).toEqual([{x:2,z:0}])
    value.dispose()
  })

  test('removes figures and labels that leave',async()=>{
    const {layer,value}=setup()
    value.update(1/60,[player(1)]);await value.ready
    value.update(1/60,[])
    expect(value.size).toBe(0)
    expect(layer.nodes[0].removed).toBe(true)
    value.dispose()
  })

  test('does not copy the local fur shells',async()=>{
    const {scene,value}=setup()
    value.update(1/60,[player(1)]);await value.ready
    expect(scene.getObjectByName('CROWD_1').getObjectByName('KittenFur')).toBeUndefined()
    value.dispose()
  })
})
