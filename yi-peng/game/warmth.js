import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A timber candle recess on the lime wall opposite the terrace. Its position
// and outward normal are from a ray hit on Mountaintop_5 in the return shot.
export function candleNiche(doi){
  if(!doi?.root)return
  const pieces=[]
  function part(g,x,y,z,color){
    const geom=g.index?g.toNonIndexed():g
    geom.translate(x,y,z)
    const rgb=new T.Color(color),colors=[]
    const normals=geom.attributes.normal
    for(let i=0;i<normals.count;i++){
      const k=.7+.3*Math.max(0,normals.getY(i)*.4+normals.getZ(i))
      colors.push(rgb.r*k,rgb.g*k,rgb.b*k)
    }
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    pieces.push(geom)
  }
  const box=(x,y,z,w,h,d,color)=>part(new T.BoxGeometry(w,h,d),x,y,z,color)
  const rim=0x93522d
  box(0,0,0,.98,1.27,.11,0x4a211a)
  for(const side of [-1,1]){
    box(.48*side,0,.1,.103,1.37,.2,rim)
    const beam=new T.BoxGeometry(.76,.11,.22).rotateZ(-side*.63)
    part(beam,.287*side,.82,.12,0xc48842)
  }
  box(0,-.63,.18,1.27,.12,.42,rim)
  box(0,-.50,.2,.59,.13,.32,0xda8a35)
  part(new T.CylinderGeometry(.084,.1,.43,10),0,-.23,.22,0xffce7a)
  part(new T.SphereGeometry(1,8,6).scale(.066,.16,.066),0,.12,.22,new T.Color(11,5,1.45))
  const niche=new T.Mesh(mergeGeometries(pieces),new T.MeshBasicMaterial({vertexColors:true,fog:false}))
  niche.name='Terrace candle'
  niche.position.set(-6742.60,751.66,-1801.084)
  niche.rotation.y=Math.atan2(.8234,-.5675)
  // An additive pool grazes the actual plaster behind and beside the frame.
  const glow=new T.Mesh(new T.PlaneGeometry(4.6,4.8),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 p;
      void main(){
        p=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 p;
      void main(){
        #include <logdepthbuf_fragment>
        float d=length(p*vec2(1.1,1.));
        gl_FragColor=vec4(.94,.31,.048,exp(-d*8.)*(1.-smoothstep(.33,.5,d)));
      }`
  }))
  glow.position.set(0,.1,.08)
  niche.add(glow)
  doi.group.add(niche)
  return niche
}

export function lampBounce(scene,places){
  const lamps=places.flatMap(p=>p.marks.filter(m=>m.name.startsWith('LAMP_')))
  const glow=new T.PointLight(0xffb465,0,6.5,2)
  glow.name='Nearest lantern'
  scene.add(glow)
  const target=new T.Vector3(),center=new T.Vector3()
  const amber=glow.color.clone(),tint=amber.clone()
  const nearby=paperLights(places)
  const street=places.find(p=>p.id==='street')
  const lightPaving=marketPools(street,nearby)
  // carried: a light that comes along, {x,y,z,power}, or null. The lanterns of the tuk-tuk are one.
  return (pos,night,finale,time,dt,camera=pos,carried=null)=>{
    lightPaving(camera,night)
    if(carried){
      glow.position.set(carried.x,carried.y,carried.z)
      glow.color.copy(amber)
      return glow.intensity=carried.power*(.3+.7*night)*(1+.04*Math.sin(time*9.1)*Math.sin(time*5.3))
    }
    if(!night){glow.intensity=0;return 0}
    let nearest=null,d2=70
    for(const lamp of lamps){
      const d=lamp.pos.distanceToSquared(pos)
      if(d<d2){d2=d;nearest=lamp}
    }
    if(nearest)target.lerpVectors(pos,nearest.pos,.69)
    else target.copy(pos)
    const rise=finale?1.8+.32*Math.sin(time*1.45):0
    let power=night*(rise+(nearest?7*(1-T.MathUtils.smoothstep(d2,12,70)):0))
    const blend=1-Math.exp(-dt*8)
    const field=nearby(pos,center,tint)
    if(field){
      center.lerpVectors(pos,center,.52)
      center.y=T.MathUtils.clamp(center.y,pos.y+1.86,pos.y+2.65)
      target.lerp(center,nearest?field:1)
      target.y=Math.max(target.y,pos.y+1.65)
      power=power*(1-.55*field)+night*field*9.5
      glow.color.lerp(tint,blend)
    }else glow.color.copy(amber)
    if(!glow.intensity||glow.position.distanceToSquared(target)>12){
      glow.position.copy(target)
      glow.intensity=power
      if(field)glow.color.copy(tint)
    }
    else glow.position.lerp(target,blend)
    glow.intensity+=(power-glow.intensity)*blend
    return glow.intensity
  }
}

// Sample the exported light shades, including painted paper whose glTF
// material is white. Bucket once so only nearby strings contribute each frame.
export function paperLights(places){
  const cells=new Map(),tints=new Map()
  for(const p of places){
    if(!['thaphae','street','ping','chediluang'].includes(p.id))continue
    p.root?.traverse(o=>{
      if(!o.isMesh||!/^GLOW_(khom|lantern_|rice_paper|ping_lamp|phang_prateep|pond_lantern_)/.test(o.material.name))return
      const g=o.geometry
      if(!g.boundingSphere)g.computeBoundingSphere()
      const point=g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld)
      let tint=tints.get(g)
      if(!tint){
        const colors=g.attributes.color
        tint=new T.Color(o.material.userData.col||0xffb05a)
        if(colors){
          tint.setRGB(0,0,0)
          for(let i=0;i<colors.count;i++)tint.add(new T.Color().fromBufferAttribute(colors,i))
          tint.multiplyScalar(1/Math.max(.001,tint.r,tint.g,tint.b))
        }
        tint.lerp(new T.Color(0xffbf77),.56)
        tints.set(g,tint)
      }
      const key=Math.floor(point.x/12)+4096*Math.floor(point.z/12)
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push({point,tint,strength:p.id==='chediluang'?.15:1})
    })
  }
  return (pos,center,color)=>{
    center.set(0,0,0);color.setRGB(0,0,0)
    let weight=0
    const cell=Math.floor(pos.x/12)+4096*Math.floor(pos.z/12)
    for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++){
      const lights=cells.get(cell+4096*z+x)
      if(!lights)continue
      for(const {point,tint,strength} of lights){
        const d2=point.distanceToSquared(pos)
        if(d2>=121)continue
        const w=strength*(1-d2/121)**2/(1+d2*.08)
        weight+=w
        center.addScaledVector(point,w)
        color.r+=tint.r*w;color.g+=tint.g*w;color.b+=tint.b*w
      }
    }
    if(!weight)return 0
    center.multiplyScalar(1/weight)
    color.multiplyScalar(1/weight)
    return 1-Math.exp(-weight*.4)
  }
}

// One pool per 5 m section of string. The shader still receives just its
// nearest 16 lights, shared by every material. Swap distant slots only.
export function marketPools(street,nearby){
  if(!street?.lights)return ()=>{}
  const {lamps,lampColor,lampCount}=street.lights
  const sources=street.marks.filter(m=>m.name.startsWith('LAMP_')).map(m=>({
    pos:m.pos,tint:new T.Color(m.color||'#ffb567'),reach:m.reach||7
  }))
  const point=new T.Vector3(),center=new T.Vector3(),tint=new T.Color()
  const last=new T.Vector3(Infinity,0,0)
  for(let x=street.rect[0];x<street.rect[2];x+=5){
    // Project onto the lane so light hung over a stall spills onto the walk.
    point.set(x,.25,32.1+(x-412.7)*3.2/41.9)
    if(nearby(point,center,tint)<.12)continue
    point.z=T.MathUtils.lerp(point.z,center.z,.68)
    point.y=T.MathUtils.clamp(center.y,2.4,3.6)
    sources.push({pos:point.clone(),tint:tint.clone().lerp(new T.Color(0xffcc89),.4),reach:8.8,paper:true})
  }
  let mood=-1
  return (camera,night)=>{
    if(Math.abs(camera.x-street.pos.x)>220||Math.abs(camera.z-street.pos.z)>85)return
    if(last.distanceToSquared(camera)<4&&mood===night)return
    last.copy(camera)
    mood=night
    sources.sort((a,b)=>a.pos.distanceToSquared(camera)-b.pos.distanceToSquared(camera))
    lampCount.value=Math.min(lamps.value.length,sources.length)
    for(let i=0;i<lampCount.value;i++){
      const m=sources[i]
      lamps.value[i].set(m.pos.x,m.pos.y,m.pos.z,m.reach)
      lampColor.value[i].copy(m.tint).multiplyScalar(m.paper?.23+.53*night:1)
    }
  }
}

// The export has thirteen practical lights. Use the remaining three uniform
// slots for the eastern groups of lanterns, on the actual market centreline.
export function lightEastStalls(street){
  if(!street?.root)return
  const slots=16-street.marks.filter(m=>m.name.startsWith('LAMP_')).length
  for(const [i,x] of [429,437,445].slice(0,Math.max(0,slots)).entries()){
    const z=32.1+(x-412.7)*3.2/41.9+(i%2?-.81:.94)
    street.marks.push({name:'LAMP_east'+i,pos:new T.Vector3(x,2.87,z),color:i===1?'#ffaf65':'#ffca84',reach:8.7})
  }
}

// Keep the texture's dark points. Only the direct sunset contribution is
// rebalanced on the bridge. Reflected light reaches the hairs on the far side.
export function coatLight(coat,model){
  if(!coat)return
  const bounce={value:0},sunset={value:0}
  const materials=new Set([coat.mesh.material])
  model.traverse(o=>{if(o.isSkinnedMesh&&o.geometry.attributes._fur)materials.add(o.material)})
  for(const mat of materials){
    const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer)
      Object.assign(shader.uniforms,{coatBounce:bounce,coatSunset:sunset})
      shader.fragmentShader='uniform float coatBounce,coatSunset;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
        outgoingLight+=reflectedLight.directDiffuse*vec3(-.34,.09,1.74)*coatSunset;
        outgoingLight+=diffuseColor.rgb*vec3(.33,.157,.047)*coatBounce;
        #include <opaque_fragment>`)
    }
    mat.customProgramCacheKey=()=>key+'-coat-light'
  }
  return {bounce,sunset}
}
