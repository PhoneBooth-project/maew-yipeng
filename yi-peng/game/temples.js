// The temples of the city: great halls, ordination halls, scripture halls, chedis, houses of the monks, gates and walls. Where they stand
// and how large they are comes from the outlines of the map (city/temples.json); the family of models from city/lanna. From afar each is a
// simple shape of 300 triangles, and only what stands close by has its nagas and carved gables.
import * as T from 'three'
import {sight} from './sight.js'
import {mixed} from './house-plan.js'

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
// How a model has to be stretched to fill an outline. Halls may be stretched by a third, chedis keep their round shape.
export function stretch(name,size,width,length){
  const sx=clamp(width/size.width,.68,1.36),sz=clamp(length/size.length,.68,1.36)
  if(/^CHEDI|^BELL/.test(name)){const s=clamp((width/size.width+length/size.length)/2,.55,1.7);return [s,s,s]}
  return [sx,clamp(Math.sqrt(sx*sz),.78,1.25),sz]
}
// Everything that stands somewhere: [{model, x, z, yaw, s: [x, y, z], tint}]. Walls in pieces of one length of the model, gates in between.
export function placements(file,sizes){
  const list=[]
  file.put.forEach(([m,x,z,yaw,w,l],i)=>{
    const model=file.models[m],size=sizes[model]
    if(size)list.push({model,x,z,yaw,s:stretch(model,size,w,l),tint:.90+.2*(mixed(i,3,9)%100)/100})
  })
  for(const [x,z,yaw] of file.gates)if(sizes.GATE_KHONG)list.push({model:'GATE_KHONG',x,z,yaw,s:[.92,.92,.92],tint:1})
  const piece=sizes.WALL?.width??4
  for(const wall of file.walls){
    let x=wall[0]/100,z=wall[1]/100
    for(let i=2;i<wall.length;i+=2){
      const dx=wall[i]/100,dz=wall[i+1]/100,far=Math.hypot(dx,dz),n=Math.max(1,Math.round(far/piece))
      if(far>.4)for(let k=0;k<n;k++)list.push({model:'WALL',x:x+dx*(k+.5)/n,z:z+dz*(k+.5)/n,yaw:Math.atan2(-dz,dx),s:[far/n/piece,1,1],tint:1})
      x+=dx;z+=dz
    }
  }
  return list
}
// What stands in the way: the walls as thin outlines, the two feet of every gate, and the chedis that no outline of the map stands for.
export function templeSolids(file,sizes){
  const list=[],box=(x,z,yaw,w,l,height)=>{const c=Math.cos(yaw),s=Math.sin(yaw);list.push({polygon:[[-w/2,-l/2],[w/2,-l/2],[w/2,l/2],[-w/2,l/2]].map(([u,v])=>({x:x+u*c+v*s,z:z-u*s+v*c})),height})}
  for(const p of placements(file,sizes)){
    if(p.model==='WALL')box(p.x,p.z,p.yaw,sizes.WALL.width*p.s[0],.42,1.7)
    else if(p.model==='GATE_KHONG'){const w=sizes.GATE_KHONG.width*p.s[0],foot=(w-3.4*p.s[0])/2;for(const k of [1,-1])box(p.x+Math.cos(p.yaw)*k*(w-foot)/2,p.z-Math.sin(p.yaw)*k*(w-foot)/2,p.yaw,foot,sizes.GATE_KHONG.length*p.s[2],8)}
    else if(p.model.startsWith('CHEDI'))box(p.x,p.z,p.yaw,sizes[p.model].width*p.s[0]*.94,sizes[p.model].length*p.s[2]*.94,sizes[p.model].height*p.s[1]*.7)
  }
  return list
}

export function createTemples(scene,{file,sizes,models,groundAt=()=>0,insideCut=()=>false,skip=()=>false,lite=false}){
  const group=new T.Group();group.name='TEMPLES';scene.add(group)
  const all=placements(file,sizes).filter(p=>!insideCut(p.x,p.z)&&!skip(p)),glow={value:0},body=new T.MeshStandardMaterial({vertexColors:true,roughness:.80}),gold=new T.MeshStandardMaterial({vertexColors:true,roughness:.33,metalness:.42})
  // In the evening lamps on the ground light the halls from below.
  for(const m of [body,gold])m.onBeforeCompile=s=>{
    s.uniforms.templeGlow=glow
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float templeUp;').replace('#include <begin_vertex>','#include <begin_vertex>\ntempleUp=position.y;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float templeUp;\nuniform float templeGlow;')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*templeGlow*(.28+.72*exp(-max(templeUp,0.)*.16));')
  }
  body.customProgramCacheKey=()=>'temple-body-v1';gold.customProgramCacheKey=()=>'temple-gold-v1'
  const count={},shapes={}
  for(const p of all)count[p.model]=(count[p.model]??0)+1
  models.updateWorldMatrix(true,true)
  models.traverse(o=>{
    if(!o.isMesh)return
    // GLTFLoader splits a model with two materials into two meshes under a group of its name.
    const name=[o.name,o.parent?.name].map(n=>(n??'').replace(/_\d+$/,'')).find(n=>n in sizes||n.replace(/_FAR$/,'') in sizes)
    if(!name)return
    const far=name.endsWith('_FAR'),model=name.replace(/_FAR$/,'')
    if(!count[model])return
    const m=new T.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld),/GOLD/.test(o.material?.name??'')?gold:body,count[model])
    m.name='TEMPLE_'+name;m.count=0;m.frustumCulled=false;m.castShadow=!far;m.receiveShadow=!far;m.setColorAt(0,new T.Color(1,1,1))
    ;((shapes[model]??={near:[],far:[]})[far?'far':'near']).push(m);group.add(m)
  })
  const place=new T.Object3D(),tone=new T.Color(),seen=sight(5),away=new Map();let fresh=true
  for(const p of all){place.position.set(p.x,groundAt(p.x,p.z),p.z);place.rotation.set(0,p.yaw,0);place.scale.set(...p.s);place.updateMatrix();p.matrix=place.matrix.clone();p.reach=Math.max(sizes[p.model].width*p.s[0],sizes[p.model].length*p.s[2])/2}
  return {group,all,glow,
    // Something better stands there for now: `where(x, z)` says which ones step aside, null brings them back.
    hide(id,where){if(where)away.set(id,where);else away.delete(id);fresh=true;for(const p of all)p.away=[...away.values()].some(f=>f(p.x,p.z))},
    // The highest thing here, for whoever flies: chedis and halls are higher than the outline says.
    top(x,z){let high=-Infinity;for(const p of all)if(p.model!=='WALL'&&(x-p.x)**2+(z-p.z)**2<(p.reach*.62)**2)high=Math.max(high,p.matrix.elements[13]+sizes[p.model].height*p.s[1]);return high},
    update(camera,hour=0){
      glow.value=[.20,.34,.05,0][Math.round(hour)]??0
      if(!seen.moved(camera)&&!fresh)return
      fresh=false
      const {y}=camera.position,most=y>120?14000:2600,near=lite?85:150
      for(const s of Object.values(shapes))for(const m of [...s.near,...s.far])m.count=0
      for(const p of all){
        if(p.away)continue
        const d=seen.far(p.x,p.z,p.model==='WALL'?260+3*Math.max(0,y):most,p.reach)
        if(d<0)continue
        const s=shapes[p.model],close=d+(y-p.matrix.elements[13])**2<(near+p.reach)**2,list=close&&s.near.length?s.near:s.far.length?s.far:s.near
        for(const m of list){const k=m.count++;m.setMatrixAt(k,p.matrix);m.setColorAt(k,tone.setScalar(p.tint))}
      }
      for(const s of Object.values(shapes))for(const m of [...s.near,...s.far])if(m.count){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
    }}
}
