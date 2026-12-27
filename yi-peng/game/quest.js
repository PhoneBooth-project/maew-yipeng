import * as T from 'three'
import {clamp} from './geography.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function progress(places,store){
  const key='yi-peng-v1'
  let data={}
  try {data=JSON.parse(store?.getItem(key)||'{}')||{}} catch {}
  const found=new Set(Array.isArray(data.found)?data.found:[])
  const items=p=>p.marks.filter(m=>/^LANTERN_[1-5]$/.test(m.name))
  const id=(p,m)=>p.id+'/'+m.name
  function save(){try{store?.setItem(key,JSON.stringify({found:[...found],end:data.end}))} catch {}}
  const count=p=>items(p).filter(m=>found.has(id(p,m))).length
  const total=()=>places.reduce((n,p)=>n+count(p),0)
  return {items,count,total,has:(p,m)=>found.has(id(p,m)),
    find(p,m){
      if(!items(p).includes(m) || found.has(id(p,m))) return false
      found.add(id(p,m));save();return true
    },
    finish(){data.end=true;save()},
    canEnd:()=>!data.end && total()===30
  }
}

function paperLantern(){
  const parts=[],frame=[.55,.12,.019],core=[4.5,1.58,.12],trim=[1.8,.29,.044]
  function part(geometry,color,y,x=0,z=0){
    const g=geometry.index?geometry.toNonIndexed():geometry
    g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:g.attributes.position.count},()=>color).flat(),3))
    parts.push(g.translate(x,y,z))
  }
  part(new T.CylinderGeometry(.2,.21,.31,8),core,0)
  part(new T.CylinderGeometry(.095,.2,.126,8),trim,.214)
  part(new T.CylinderGeometry(.21,.11,.116,8),trim,-.21)
  for(const y of [-.154,.154]) part(new T.CylinderGeometry(.217,.217,.015,8),frame,y)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    part(new T.CylinderGeometry(.006,.006,.322,4),frame,0,.205*Math.sin(a),.205*Math.cos(a))
  }
  part(new T.CylinderGeometry(.025,.057,.23,8),trim,-.38)
  part(new T.OctahedronGeometry(.065),core,-.52)
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true}))
  mesh.name='LANTERN_TO_FIND'
  // For the frame loop: a small thing, not drawn from another place.
  mesh.userData.featureSize=.55
  return mesh
}

// `cheer` hears after each lantern how many are left here and in all.
export function quest(places,sky,audio,words,say,store,award,cheer){
  const state=progress(places,store)
  const prototype=paperLantern()
  let nextPing=0,nextBell=0
  for(const p of places){
    p.items=state.items(p)
    p.count=state.count(p)
    p.awaken.value=p.count===5?1:0
    for(const m of p.items){
      if(state.has(p,m)) continue
      m.model=prototype.clone()
      m.model.position.copy(m.pos)
      p.group.add(m.model)
    }
  }
  function update(pos,t,dt,collect){
    for(const p of places){
      if(p.count===5) p.awaken.value=Math.min(1,p.awaken.value+dt*.48)
      if(p.pos.distanceToSquared(pos)>300**2) continue
      for(const m of p.items){
        if(!m.model) continue
        m.model.rotation.y=t*.83
        m.model.position.y=m.pos.y+.12*Math.sin(t*2.3)
        if(!collect) continue
        const d=Math.hypot(pos.x-m.pos.x,pos.z-m.pos.z)
        if(d<8 && t>nextPing) {audio.ping();nextPing=t+clamp(d*.6,1.5,4)}
        if(d<1.65 && Math.abs(m.pos.y-pos.y)<3.8 && state.find(p,m)) {
          p.group.remove(m.model)
          m.model=null
          p.count=state.count(p)
          audio.ping(p.count)
          if(p.count===5) {sky.release(m.pos);award?.(p,t)}
          cheer?.(5-p.count,30-state.total())
          say(state.total()===30?words.all_done:p.count===5?words.place_done[places.indexOf(p)%words.place_done.length]:words.found.replace('{n}',p.count),4)
        }
      }
      if(!collect) continue
      for(const m of p.marks){
        if(m.name.startsWith('BELL_') && t>nextBell && m.pos.distanceTo(pos)<3){
          audio.bell();nextBell=t+7.5
        }
        if(m.name==='FX_finale' && state.canEnd()){
          // The release point hangs in open air, 15 m beyond the terrace rail.
          const terrace=p.items.find(item=>item.name==='LANTERN_5')
          if((terrace?.pos??m.pos).distanceTo(pos)<5)return m.pos
        }
      }
    }
    return null
  }
  return {state,update}
}

// One moving field per effect kind, batched over every loaded scene.
export function effects(places){
  const groups=new Map()
  for(const p of places) for(const m of p.marks){
    if(!m.name.startsWith('FX_') || !m.kind || m.kind==='finale' || m.kind==='pigeons') continue
    if(!groups.has(m.kind)) groups.set(m.kind,[])
    groups.get(m.kind).push(m.pos)
  }
  const fields=[]
  for(const [kind,centers] of groups){
    const count=({incense:12,fountain:110,fireflies:45,petals:36,fish:13,pigeons:12,krathong:4,mist:26,steam:14})[kind]||15
    const coords=new T.Float32BufferAttribute(new Float32Array(centers.length*count*3),3)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',coords)
    const mist=['incense','mist','steam'].includes(kind)
    const light=kind==='fireflies'||kind==='krathong'
    const color=light?new T.Color(3,1.5,.18):new T.Color(kind==='petals'?'#ff967f':'#cbe7fb')
    const mat=new T.PointsMaterial({color,transparent:true,depthWrite:false,size:mist?.55:light?.11:.065,opacity:mist?.055:.78})
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 p=gl_PointCoord-.5;
        diffuseColor.a*=1.-smoothstep(.04,.49,length(p));
        #include <opaque_fragment>
      `)
    }
    const mesh=new T.Points(geo,mat)
    mesh.frustumCulled=false
    fields.push({kind,count,coords,centers,mesh})
  }
  return {
    add(scene){for(const f of fields)scene.add(f.mesh)},
    update(t,camera){
      for(const {kind,count,coords,centers,mesh} of fields){
        let n=0
        for(const center of centers){
          if(center.distanceTo(camera.position)>120) continue
          for(let i=0;i<count;i++){
            const seed=i*2.39996, a=t*.52+seed, f=(t*.27+i*.618)%1
            let x=Math.cos(a)*f,z=Math.sin(a)*f,y=f*2
            switch(kind){
              case 'fountain': x*=1.7;z*=1.7;y=f*(1-f)*11;break
              case 'fireflies': x*=8;z*=8;y=.9+Math.sin(a*3)*.65;break
              case 'petals': x*=8;z*=6;y=(1-f)*5;break
              case 'krathong': x=Math.sin(a*.25)*1.6;z=Math.cos(a*.45)*2;y=.1+Math.sin(a*4)*.05;break
              case 'fish': x*=3;z*=2;y=.03+.04*Math.cos(3*a);break
              case 'mist':x*=7;z*=7;y=.25+f;break
              default:x*=.35;z*=.36
            }
            coords.setXYZ(n++,center.x+x,center.y+y,center.z+z)
          }
        }
        mesh.visible=!!n&&!(kind==='fireflies'&&mesh.parent?.userData.day?.amount>.5)
        if(n){mesh.geometry.setDrawRange(0,n);coords.needsUpdate=true}
      }
    }
  }
}
