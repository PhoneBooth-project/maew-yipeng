import * as T from 'three'
import {smooth} from './geography.js'
import folds from '../dream/folds.json'
import {dayGLSL} from './day.js'

// folds.json holds the 426 seeded crest samples (millionths of distance)
// and crown radii (hundred-thousandths) from folds() in zones/sea/build.py.
// Keeping the generator's exact draws preserves even the little saddle peaks.
export function dreamFactor(position,spawn) {
  return smooth((700-Math.hypot(position.x-spawn.x,position.z-spawn.z))/350)
}

export function ridgeGeometry(layer) {
  const {distance:D,crest,trees}=folds[layer]
  const v=[], data=[], index=[], stride=crest.length
  for(let j=0;j<26;j++){
    const h=j*2/25-1, a=Math.abs(h)
    for(let i=0;i<stride;i++){
      const u=-1.42+2.57*i/(stride-1)
      const r=D*(1+h*.24+.015*Math.sin(6*u+layer))
      const z=crest[i]*1e-6*(1-a**1.45)+.012*Math.sin(29*u+2*h+layer)*a
        +.004*Math.sin(121*u+h*7)*a-.033*h*h
      const k=v.length/3
      v.push(-r-12,D*z-2,-r*u)
      data.push(u,z,h,0)
      if(i&&j&&Math.max(v[3*k+1],v[3*(k-1)+1],v[3*(k-stride)+1],v[3*(k-stride-1)+1])>-2.5)
        index.push(k-stride-1,k-stride,k,k-stride-1,k,k-1)
    }
  }
  // Embed each crown in its own slope. The dark underside breaks up the
  // same rows at water level in both the camera and the reflection.
  const shape=[[1,0,0],[0,0,-1],[-1,0,0],[0,0,1],[.14,1.21,-.14],[.02,-1.34,-.04]]
  for(let j=0;j<trees.length;j++)for(let i=0;i<stride;i++){
    const radius=trees[j][i]*D*1e-5
    if(!radius)continue
    const k=j*stride+i, start=v.length/3
    for(const [x,y,z] of shape){
      v.push(v[k*3]+x*radius,v[k*3+1]+y*radius,v[k*3+2]+z*radius)
      data.push(data[4*k],data[4*k+1]+y*radius/D,data[4*k+2],1-.24*y)
    }
    for(let n=0;n<4;n++){
      const p=start+n, q=start+(n+1)%4
      index.push(p,q,start+4,q,p,start+5)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geometry.setAttribute('slope',new T.Float32BufferAttribute(data,4))
  geometry.setIndex(index)
  return geometry
}

function mountain(layer,light){
  const palette=light.look?.haze?.ridges||['#143239','#244856','#385d74','#597e92','#8aa4ad']
  const material=new T.ShaderMaterial({
    uniforms:{...light.u,layer:{value:layer},tone:{value:new T.Color(palette[layer])}},
    side:T.DoubleSide,transparent:true,forceSinglePass:true,
    vertexShader:/* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 slope;
      varying vec4 relief;
      varying vec3 ray;
      void main(){
        relief=slope;
        ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:/* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform vec3 tone,sunDir;
      uniform float dream,dawn,night,layer,clockTime;
      varying vec4 relief;
      varying vec3 ray;
      #ifdef DAY
        uniform vec3 ambientSky;
        ${dayGLSL}
        float dot2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float patch2(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(dot2(i),dot2(i+vec2(1,0)),f.x),mix(dot2(i+vec2(0,1)),dot2(i+1.),f.x),f.y);
        }
      #endif
      void main(){
        #include <logdepthbuf_fragment>
        float u=relief.x,z=relief.y,h=relief.z;
        float phase=u*19.+layer+clockTime*.023;
        float shift=.009*sin(phase)+.006*sin(phase*2.7+z*72.);
        float band=clamp((z+shift-.026-layer*.006)/(.037+layer*.015),0.,1.);
        float belt=smoothstep(0.,.32,band)*(1.-smoothstep(.32,1.,band));
        float face=max(0.,dot(normalize(ray),sunDir));
        float halo=pow(face,36.);
        float ridge=1.-smoothstep(.04,.18,abs(h));
        float rim=(1.-smoothstep(.041,.105,abs(h)))*pow(face,16.)*
          (.3+.7*max(0.,sin(phase*3.)));
        float foot=(1.-smoothstep(.0,.051,z+.52*shift))*(.08+layer*.024);
        vec3 blue=tone*vec3(.30,.35,.40)+vec3(.011,.018,.027);
        blue*=1.-.17*relief.w+.12*h;
        blue+=vec3(.008,.007,.004)*(1.-min(1.,layer*.3));
        vec3 mist=mix(vec3(.16,.20,.23),vec3(.32,.19,.19),dawn);
        blue=mix(blue,mist,.074*belt*min(layer,1.)+foot);
        blue+=mix(vec3(.34,.195,.112),vec3(.43,.16,.17),dawn)*(halo*.31+rim*.46);
        vec3 moon=blue*vec3(.11,.18,.38)+vec3(.001,.002,.009);
        moon+=vec3(.018,.034,.081)*ridge*(.17+pow(face,5.));
        #ifdef DAY
          // Wooded limestone in the sun, each row of hills a little bluer than the one before.
          vec2 on=vec2(u*92.,h*5.+z*120.);
          float bunch=patch2(on)*.6+patch2(on*3.1+7.)*.4;
          vec3 woods=mix(vec3(.034,.066,.030),vec3(.115,.142,.060),smoothstep(.25,.75,bunch));
          // Bare grey rock where it is steep, low above the water.
          woods=mix(woods,vec3(.30,.29,.26),smoothstep(.62,.80,patch2(on*vec2(1.7,.6)+31.))*(1.-smoothstep(.02,.07,z))*.7);
          woods*=(ambientSky*.9+dayLight*(.42+.34*clamp(.5+4.*z+.6*h,0.,1.)+.22*(bunch-.5)))*(1.-.22*relief.w);
          float d=600.+layer*1750.;
          vec3 left=exp(-d*vec3(9.e-5,1.15e-4,1.6e-4)*(1.-1.6*z));
          vec3 hills=woods*left+dayAir(face)*(1.-left);
          gl_FragColor=vec4(mix(mix(blue,moon,night),hills,day),dream);
          return;
        #endif
        gl_FragColor=vec4(mix(blue,moon,night),dream);
      }`
  })
  const mesh=new T.Mesh(ridgeGeometry(layer),material)
  mesh.name='Sea ridge '+layer
  mesh.renderOrder=-10-layer
  return mesh
}

export const dreamSky = /* glsl */`
uniform float dream,dawn;
vec3 seaSky(vec3 ray){
  float up=max(0.,ray.y), c=max(0.,dot(ray,sunDir));
  float halo=pow(c,10.);
  vec3 peach=mix(vec3(.49,.262,.178),vec3(.55,.24,.229),dawn);
  vec3 violet=mix(vec3(.092,.078,.18),vec3(.129,.172,.32),dawn);
  vec3 sky=mix(peach,violet,smoothstep(.07,.47,up));
  sky=mix(sky,mix(vec3(.031,.045,.098),vec3(.001,.003,.015),smoothstep(.0,.58,up)),night);
  // Skip cloud noise below the horizon. Project the direction itself to
  // keep the drifting vapour continuous around the sky.
  float veil=0.;
  if(up>.014){
    vec2 p=vec2(ray.z*4.5+ray.x*2.8,ray.y*21.+ray.x*1.3);
    p.x+=clockTime*.008;
    float bank=fbm(p*.68);
    float curl=fbm(p*1.9+vec2(bank,bank*3.6));
    float strands=grain(p*vec2(3.2,5.1)+curl*3.);
    float cloud=smoothstep(.25,.75,.48*bank+.42*curl+.1*strands+.10*halo);
    veil=cloud*smoothstep(.014,.17,up);
    vec3 litCloud=mix(vec3(.56,.37,.28),vec3(.36,.245,.255),smoothstep(.12,.5,up));
    sky=mix(sky,mix(litCloud,vec3(.039,.054,.11),night),veil*(.75-.39*night));
    sky*=1.-.16*smoothstep(.56,.83,bank)*smoothstep(.05,.38,up);
    float aureole=smoothstep(.9396926,1.,c);
    sky+=vec3(.079,.023,.009)*aureole*veil*(1.-night);
  }
  // Match the projected disc in moon_disc(). Angular circles stretch at
  // the edge of a wide lens, but its image-plane corona stays round.
  vec3 source=mat3(viewMatrix)*sunDir, eye=mat3(viewMatrix)*ray;
  float separation=length(source.xy-eye.xy*source.z/min(-.001,eye.z));
  float disc=step(0.,-source.z)*(1.-smoothstep(.0181,.0253,separation));
  float glow=.052*halo+.196*pow(c,52.)+.38*pow(c,590.);
  sky+=mix(vec3(1.,.81,.62),vec3(.52,.7,1.),night)*
    (1.26*disc+glow*(1.-.73*night))*(1.-.23*veil);
  vec2 stars=ray.xz/(1.+up)*210.;
  sky+=night*(1.-veil)*smoothstep(.12,.42,up)*step(.987,hash(floor(stars)))*
    (1.-smoothstep(.02,.19,length(fract(stars)-.5)));
  return sky;
}
`

// Slice the loaded reef and timber at sea level once. Store distance to the
// resulting segments, so a whole pier costs one texture lookup per fragment.
export function contactField(sea){
  const width=1280,height=512,scale=16
  const pixels=new Uint8Array(width*height)
  function segment(x,z,u,v){
    const dx=u-x,dz=v-z,len=dx*dx+dz*dz
    for(let j=Math.max(0,Math.floor(Math.min(z,v)-7));j<=Math.min(height-1,Math.max(z,v)+7);j++)
      for(let i=Math.max(0,Math.floor(Math.min(x,u)-7));i<=Math.min(width-1,Math.max(x,u)+7);i++){
        const a=i+.5-x,b=j+.5-z
        const t=Math.min(1,Math.max(0,(a*dx+b*dz)/(len||1)))
        const value=255*(1-Math.sqrt((a-t*dx)**2+(b-t*dz)**2)/7)
        const n=i+j*width
        if(value>pixels[n])pixels[n]=value
      }
  }
  const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
  sea.root?.traverse(mesh=>{
    if(!mesh.isMesh||!/^M_(wave_stone_|shadow_stone|wet_teak|nail_iron)/.test(mesh.material.name))return
    const {index,attributes:{position}}=mesh.geometry
    for(let i=0;i<(index||position).count;i+=3){
      for(let j=0;j<3;j++){
        const p=points[j].fromBufferAttribute(position,index?index.getX(i+j):i+j)
        p.applyMatrix4(mesh.matrixWorld).sub(sea.pos)
      }
      let x,z
      for(let j=0;j<3;j++){
        const a=points[j],b=points[(j+1)%3]
        if((a.y<-2)===(b.y<-2))continue
        const t=(-2-a.y)/(b.y-a.y)
        const u=(a.x+t*(b.x-a.x)+86)*scale,v=(a.z+t*(b.z-a.z)+6)*scale
        if(x!==undefined)segment(x,z,u,v)
        x=u;z=v
      }
    }
  })
  const map=new T.DataTexture(pixels,width,height,T.RedFormat)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Low timber hull, high prow and a single light beneath the fishing boom.
// One indexed draw for all three silhouettes, including the reflection.
function fishingBoats(light){
  const positions=[],paint=[],indices=[]
  for(const [x,z,angle] of [[-163,124,.42],[-248,158,-.49],[-261,63,.25]]){
    const c=Math.cos(angle),s=Math.sin(angle)
    function point(w,y,l,glow=0){
      paint.push(glow,x)
      positions.push(x+c*w+s*l,y-2,z-s*w+c*l)
      return positions.length/3-1
    }
    function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
    let last
    for(const [l,width,h] of [[-4,.35,.9],[-2.8,1,.64],[1.6,1.1,.57],[3.1,.82,.8],[4.6,.06,1.46]]){
      const row=[point(-width,h,l),point(0,-.44,l),point(width,h,l)]
      if(last)for(let i=0;i<2;i++)quad(last[i],last[i+1],row[i+1],row[i])
      last=row
    }
    function beam(l,y,r,length,h,glow=0){
      const a=[[-r,-length],[r,-length],[r,length],[-r,length]]
      const bottom=a.map(([w,d])=>point(w,y,l+d,glow))
      const top=a.map(([w,d])=>point(w,y+h,l+d,glow))
      for(let i=0;i<4;i++)quad(bottom[i],bottom[(i+1)%4],top[(i+1)%4],top[i])
      quad(...top)
    }
    beam(-1,.2,.62,1.08,1.05)
    beam(-1,1.25,.86,1.35,.18)
    beam(.63,.35,.087,.087,2.37)
    beam(1.14,2.58,.1,.62,.13)
    beam(1.58,2.01,.22,.21,.49,1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('lamp',new T.Float32BufferAttribute(paint,2))
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:light.u,side:T.DoubleSide,transparent:true,forceSinglePass:true,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float clockTime;
      attribute vec2 lamp;
      varying float glow;
      void main(){
        glow=lamp.x;
        vec3 p=position;
        p.y+=.078*sin(clockTime*.83+lamp.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      uniform float dream,night;
      #ifdef DAY
        uniform float day;
      #endif
      varying float glow;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 timber=vec3(.032,.031,.035)*(1.-night*.84);
        #ifdef DAY
          gl_FragColor=vec4(mix(mix(timber,vec3(6.,2.4,.57),glow),mix(vec3(.16,.20,.24),vec3(.62,.60,.52),glow),day),dream);
          return;
        #endif
        gl_FragColor=vec4(mix(timber,vec3(6.,2.4,.57),glow),dream);
      }`
  }))
  mesh.name='Fishing boats'
  return mesh
}

const worlds=new WeakMap()
export function updateDream(scene,light,sea,camera,hour,lite){
  const {u}=light
  const factor=dreamFactor(camera.position,sea.spawn)
  u.dream.value=factor
  u.dawn.value=Math.max(0,1-Math.abs(hour-2))
  u.swell.value=lite?0:factor
  let group=worlds.get(scene)
  if(!group){
    group=new T.Group()
    group.name='Dream sea'
    group.position.copy(sea.pos)
    for(let layer=0;layer<folds.length;layer++)group.add(mountain(layer,light))
    for(const mesh of sea.group?.children||[]){
      if(mesh.material?.defines?.SHALLOWS)mesh.material.uniforms.contact.value=contactField(sea)
    }
    group.add(fishingBoats(light))
    scene.add(group)
    worlds.set(scene,group)
  }
  group.visible=factor>0
  group.children[1].visible=group.children[3].visible=!lite
}
