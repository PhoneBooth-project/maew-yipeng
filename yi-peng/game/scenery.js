// Places and buildings that come only when somebody is near: the square of the Three Kings, and two temples of the old town as they were
// scanned. Until one is there, the plain houses of the map stand in its place; afterwards they go. Nothing of it is in the first load.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {batch,lampPosts,parkedCars} from './places.js'
import {uniform} from './light.js'

// rect: west, north, east, south. near: metres at which it is fetched. A `scan` keeps the light of the day it was photographed on.
export const SCENERY=[
  {id:'kings',url:'./zones/kings/kings.glb',at:[153,-214],rect:[62,-258,199.5,-171.5],near:330,far:900},
  // วิหารลายคำ วัดพระสิงห์วรมหาวิหาร and เจดีย์ช้างค้ำ วัดเชียงมั่น, both by VR Siam, CC BY 4.0, see city/NOTICE.md.
  {id:'phra-singh',url:'./city/scans/phra-singh.glb',scan:true,at:[-495.3,-9.35],rect:[-509.1,-16.4,-481.5,1.8],near:220,far:1500},
  {id:'chiang-man',url:'./city/scans/chiang-man.glb',scan:true,at:[336,-608.1],rect:[330.9,-613.5,341.1,-602.6],near:220,far:1500},
]
export const inRect=([x0,z0,x1,z1],x,z)=>x>=x0&&x<=x1&&z>=z0&&z<=z1

// The picture on a scan has light and shade in it already: every normal leans far to the sky, so that the sun only tints it.
export function dressScan(scene,bend=2){
  const group=new T.Group(),v=new T.Vector3(),turn=new T.Matrix3()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(!o.isMesh||!o.material.map)return
    const g=new T.BufferGeometry(),{position:p,normal:n,uv}=o.geometry.attributes,P=new Float32Array(p.count*3),N=new Float32Array(p.count*3),U=new Float32Array(p.count*2)
    turn.getNormalMatrix(o.matrixWorld)
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray(P,3*i)
      if(n)v.fromBufferAttribute(n,i).applyNormalMatrix(turn);else v.set(0,1,0)
      v.y+=bend;v.normalize().toArray(N,3*i);U[2*i]=uv.getX(i);U[2*i+1]=uv.getY(i)
    }
    g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('uv',new T.BufferAttribute(U,2))
    // A scan has holes, and some of its triangles lie inside out: each is there for both sides.
    const was=o.geometry.index?.array??Uint32Array.from({length:p.count},(_,i)=>i),both=new Uint32Array(was.length*2)
    both.set(was);for(let k=0;k<was.length;k+=3){both[was.length+k]=was[k];both[was.length+k+1]=was[k+2];both[was.length+k+2]=was[k+1]}
    g.setIndex(new T.BufferAttribute(both,1));o.material.map.anisotropy=8
    const m=new T.Mesh(g,new T.MeshLambertMaterial({map:o.material.map}));m.castShadow=true
    group.add(m)
  })
  return group
}

export function createScenery(scene,{surface,collision,houses,temples=()=>null,list=SCENERY,load=url=>new GLTFLoader().loadAsync(url),groundAt=()=>0}){
  const all=list.map(s=>({...s,state:'away',group:null}))
  async function fetch(s){
    s.state='coming'
    try{
      const {scene:root}=await load(s.url),y=groundAt(...s.at)
      if(s.scan){s.group=dressScan(root);s.group.position.set(s.at[0],y,s.at[1])}
      else{
        // Built like the six great places, only without their lanterns; two centimetres up, clear of the ground below.
        const p={id:s.id,pos:new T.Vector3(s.at[0],y+.02,s.at[1]),marks:[],root,group:new T.Group(),awaken:uniform(0)}
        root.position.copy(p.pos);root.updateMatrixWorld(true)
        root.traverse(o=>{const name=o.userData.name||o.name;if(/^(LAMP_|FX_)/.test(name))p.marks.push({...o.userData,name,pos:o.getWorldPosition(new T.Vector3())})})
        lampPosts(root);parkedCars(root)
        collision.removeOutlines(s.rect);collision.addScene(root);batch(p,surface)
        s.group=p.group;s.place=p
      }
      s.group.name='SCENERY_'+s.id;scene.add(s.group)
      houses.clear((x,z)=>inRect(s.rect,x,z))
      temples()?.hide(s.id,(x,z)=>inRect(s.rect,x,z))
      s.state='here'
    }catch(e){console.warn(s.id,e);s.state='broken'}
  }
  return {all,
    update(camera){
      const {x,z}=camera.position
      for(const s of all){
        const d=Math.hypot(x-s.at[0],z-s.at[1])
        if(s.state==='away'&&d<s.near)fetch(s)
        if(s.state!=='here')continue
        const seen=d<s.far
        s.group.visible=seen
      }
    }}
}
