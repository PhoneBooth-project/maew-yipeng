// Draws the aircraft of the airfield (airfield.js says where they are): the shapes of airliner.js, wheels that fold away, propellers that turn into
// a disc, lamps on the wings, and their shadow on the ground.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {blades,gear,hull,LIVERIES,TYPES} from './airliner.js'
import {lit} from './airport-light.js'
import {polish} from './bodies.js'
import {UNSEEN} from './sight.js'

const FLEET=16,NEAR=280,KINDS=['jet','prop','small']
const {sin,cos,max,min,hypot}=Math

// The paint of every aircraft: the colours of the shape, and where the shape says so the colour of this one.
export function paintwork(light,key='aircraft-1'){
  const m=new T.MeshLambertMaterial()
  lit(m,key,{
    vertexHead:'attribute vec4 paint;attribute vec3 own;varying vec4 vPaint;',
    vertex:'vPaint=vec4(abs(paint.a-.75)<.1?own:paint.rgb*paint.rgb,paint.a);',
    head:'varying vec4 vPaint;',
    colour:'diffuseColor=vec4(vPaint.rgb,1.);',
    glow:`
      if(vPaint.a<.3)totalEmissiveRadiance+=vec3(3.2,3.,2.6)*(.25+.75*portDark);
      else if(vPaint.a<.6)totalEmissiveRadiance+=vec3(1.15,.86,.5)*portDark*.9;`
  })
  return polish(m,light)
}
// Every colour in the shader is a plain number: the liveries in the space the light is counted in.
const LIVERY=LIVERIES.map(h=>new T.Color(h).toArray())
export function dressed(g,shine=.55){
  const n=g.attributes.position.count,a=g.attributes.paint,s=new Float32Array(n)
  // Tyres, dark holes and cabin windows do not shine like paint does.
  for(let i=0;i<n;i++)s[i]=a.getW(i)>.6&&a.getX(i)+a.getY(i)+a.getZ(i)>1.2?shine:0
  g.setAttribute('gloss',new T.BufferAttribute(s,1))
  return g
}
function many(geometry,material,count,name){
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  if(geometry.attributes.paint)geometry.setAttribute('own',new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
  return mesh
}

// A shadow for something over flat ground: the shape itself, laid down along the light. Drawn once for every dot of the picture, however
// many wings lie over each other: the stencil remembers.
export function flatShadow(geometry,count,light){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    stencilWrite:true,stencilRef:128,stencilFuncMask:128,stencilWriteMask:128,stencilFunc:T.NotEqualStencilFunc,stencilZPass:T.ReplaceStencilOp,
    uniforms:{day:light?.day??{value:0},daySun:light?.daySun??{value:new T.Vector3(0,1,0)}},
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float dark;
    uniform float day;uniform vec3 daySun;
    varying float deep;
    void main(){
      vec4 p=instanceMatrix*vec4(position,1.);
      vec3 from=normalize(mix(vec3(0.,1.,0.),daySun,day));
      p.xz-=from.xz*(p.y/max(.3,from.y));
      p.y=.02;
      deep=dark*mix(.30,.60,day);
      gl_Position=projectionMatrix*viewMatrix*p;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <logdepthbuf_pars_fragment>
    varying float deep;
    void main(){
      #include <logdepthbuf_fragment>
      if(deep<.004)discard;
      gl_FragColor=vec4(.012,.014,.022,deep);
    }`
  })
  const mesh=many(geometry,material,count,'AIRCRAFT_SHADOW')
  geometry.setAttribute('dark',new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage))
  mesh.renderOrder=-4;mesh.layers.set(UNSEEN)
  return mesh
}

// Lamps: little suns that always look at the eye. at: x y z and radius, hue: colour and how bright.
export function sparks(count){
  const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2)
  g.setAttribute('position',quad.attributes.position);g.setIndex(quad.index)
  const at=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage),hue=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('at',at);g.setAttribute('hue',hue)
  const mesh=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 at;attribute vec3 hue;varying vec2 v;varying vec3 h;
    void main(){
      v=position.xy;h=hue;
      vec4 mvPosition=viewMatrix*vec4(at.xyz+normalize(cameraPosition-at.xyz)*.3,1.);
      mvPosition.xy+=v*at.w;
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <logdepthbuf_pars_fragment>
    varying vec2 v;varying vec3 h;
    void main(){
      #include <logdepthbuf_fragment>
      float f=max(0.,1.-length(v));
      gl_FragColor=vec4(h*(.42*f*f*f+.10*f+1.6*smoothstep(.62,.88,f)),1.);
    }`}))
  mesh.name='AIRCRAFT_LAMPS';mesh.frustumCulled=false;mesh.renderOrder=.7;mesh.layers.set(UNSEEN)
  let n=0
  return {mesh,begin(){n=0},put(x,y,z,r,red,green,blue){if(n>=count||r<=0)return;at.setXYZW(n,x,y,z,r);hue.setXYZ(n++,red,green,blue)},
    end(){g.instanceCount=n;mesh.visible=n>0;for(const [a,k] of [[at,4],[hue,3]]){a.clearUpdateRanges();a.addUpdateRange(0,n*k);a.needsUpdate=true}},get count(){return n}}
}

// The disc of a propeller that turns: grey where the blades are more often, with a yellow rim.
export function propDisc(radius,count){
  const g=new T.CircleGeometry(radius,40),m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{turn:{value:0},radius:{value:radius}},
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float fast;varying vec2 v;varying float f;
    void main(){v=position.xy;f=fast;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float turn,radius;varying vec2 v;varying float f;
    void main(){
      #include <logdepthbuf_fragment>
      float r=length(v)/radius,a=atan(v.y,v.x);
      float ghost=pow(.5+.5*cos(a*3.-turn),4.);
      float rim=smoothstep(.88,.92,r)*(1.-smoothstep(.97,1.,r));
      gl_FragColor=vec4(mix(vec3(.05,.055,.06),vec3(.75,.52,.18),rim),f*(.08+.13*ghost+.16*rim)*smoothstep(.1,.2,r));
    }`})
  const mesh=many(g,m,count,'AIRCRAFT_DISCS')
  g.setAttribute('fast',new T.InstancedBufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage))
  mesh.renderOrder=.5;mesh.layers.set(UNSEEN)
  return mesh
}

const SMALL=new T.Vector3(.48,.48,1),matrix=new T.Matrix4(),extra=new T.Matrix4(),euler=new T.Euler(0,0,0,'YXZ'),turn=new T.Quaternion(),where=new T.Vector3(),one=new T.Vector3(1,1,1),lampAt=new T.Vector3()
// Where a thing with position, yaw, pitch and roll is. Nose up is positive.
export function posed(p,out=matrix){return out.compose(where.set(p.x,p.y,p.z),turn.setFromEuler(euler.set(-p.pitch,p.yaw,p.roll)),one)}

export function createAircraft(scene,light,{lite=false}={}){
  const group=new T.Group(),paint=paintwork(light)
  group.name='AIRCRAFT';scene.add(group)
  const sets={}
  for(const kind of KINDS){
    // There is only one small aircraft, and its wheels never fold away.
    const far=dressed(hull(kind,false)),MOST=kind==='small'?1:FLEET
    if(kind==='small'){
      sets.small={near:many(lite?far.clone():dressed(hull(kind)),paint,1,'AIRCRAFT_small'),far:many(far,paint,1,'AIRCRAFT_far_small'),shadow:flatShadow(hull(kind,false),1,light)}
      sets.small.far.layers.set(UNSEEN);group.add(sets.small.near,sets.small.far,sets.small.shadow);continue
    }
    const gearFar=dressed(gear(kind,false),0)
    const s=sets[kind]={near:many(lite?far.clone():dressed(hull(kind)),paint,MOST,'AIRCRAFT_'+kind),far:many(far,paint,MOST,'AIRCRAFT_far_'+kind),
      gear:many(lite?gearFar.clone():dressed(gear(kind),0),paint,MOST,'AIRCRAFT_gear_'+kind),gearFar:many(gearFar,paint,MOST,'AIRCRAFT_gear_far_'+kind),shadow:flatShadow(hull(kind,false),MOST,light)}
    s.far.layers.set(UNSEEN);s.gearFar.layers.set(UNSEEN)
    group.add(s.near,s.far,s.gear,s.gearFar,s.shadow)
  }
  const still=many(dressed(blades(6,1.96,.32),0),paint,FLEET*2,'AIRCRAFT_blades'),two=many(dressed(blades(2,.94,.2),0),paint,1,'AIRCRAFT_blades_small'),discs=propDisc(1.96,FLEET*2+1),lamps=sparks(FLEET*10)
  group.add(still,two,discs,lamps.mesh)
  let spin=0
  const add=(mesh,m,own,values)=>{
    const i=mesh.count++;mesh.setMatrixAt(i,m)
    if(own)mesh.geometry.attributes.own.setXYZ(i,...own)
    if(values)for(const name in values)mesh.geometry.attributes[name].setX(i,values[name])
  }
  function lampsOf(p,d,dot,clock,day,eye){
    const t=TYPES[p.kind],w=t.span/2,small=p.kind==='small',big=p.kind==='jet'?1:small?.5:.8,flash=(clock*.92+p.seed)%1,on=p.phase!=='parked',dark=1-day
    const spot=(x,y,z,r,px,c,cone=null)=>{
      lampAt.set(x,y,z).applyMatrix4(matrix)
      let k=1
      if(cone){const v=[eye.x-lampAt.x,eye.y-lampAt.y,eye.z-lampAt.z],l=hypot(...v)||1,a=(v[0]*sin(p.yaw)*cone+v[2]*cos(p.yaw)*cone)/l;k=max(0,min(1,(a-.80)/.17));if(k<=0)return}
      lamps.put(lampAt.x,lampAt.y,lampAt.z,max(r,d*dot*px),c[0]*k,c[1]*k,c[2]*k)
    }
    if(!on)return
    const tip=p.kind==='jet'?[w-.55,4.1,-5.2]:small?[w+.02,2.25,-.1]:[w-.1,3.85,.2],nav=.35+1.5*dark
    spot(tip[0],tip[1],tip[2],.16*big,1.6,[1.6*nav,.12*nav,.08*nav]);spot(-tip[0],tip[1],tip[2],.16*big,1.6,[.1*nav,1.5*nav,.5*nav]);spot(0,p.kind==='jet'?5.2:small?1.5:3.4,-t.tail,.14*big,1.4,[nav,nav,nav*.9])
    // A red light turns on back and belly, white ones flash on the tips.
    if(flash<.13)for(const y of small?[2.85]:[t.high+.1,t.belly-.1])spot(0,y,small?-5.3:1,.3*big,2.6,[2.6,.18,.1])
    if(p.phase!=='in'&&p.phase!=='push'&&p.phase!=='start'&&(flash>.5&&flash<.54||flash>.6&&flash<.64))for(const s of [1,-1])spot(s*tip[0],tip[1],tip[2]-.4,.34*big,3.6,[4,4.2,4.4])
    if(['final','roll','takeoff','line','around'].includes(p.phase)){if(small)spot(0,1.14,2.56,.34,5,[4.2,4,3.5],1);else for(const s of [1,-1])spot(s*2.3*big,p.kind==='jet'?2.75:3.3,3.3*big,.85*big,7,[4.2,4,3.5],1)}
    else if(p.phase!=='push'&&p.phase!=='start')spot(0,small?1.14:1.6*big,small?2.56:t.wheels+.3,.26,2,[2.4,2.2,1.9],1)
  }
  return {
    group,sets,lamps,
    // planes: from the airfield. dot: how much of the world a point of the picture covers, for every metre of the way.
    update(planes,camera,{dt=0,clock=0,day=0,dot=.001}={}){
      spin+=dt*21
      for(const s of Object.values(sets))for(const m of Object.values(s))m.count=0
      still.count=two.count=discs.count=0;lamps.begin()
      const e=camera.position,near=lite?120:NEAR
      for(const p of planes){
        const d=hypot(p.x-e.x,p.y-e.y,p.z-e.z);if(d>15500)continue
        const s=sets[p.kind],close=d<(p.kind==='small'?near*.4:near),own=LIVERY[p.livery%LIVERY.length]
        posed(p)
        add(close?s.near:s.far,matrix,own)
        if(s.gear&&p.gear>.02){extra.makeScale(1,.12+.88*p.gear,1).setPosition(0,(1-p.gear)*(p.kind==='jet'?1.75:1),0).premultiply(matrix);if(d<2600)add(close?s.gear:s.gearFar,extra,own)}
        if(p.y<70&&d<2400)add(s.shadow,matrix,null,{dark:(1-p.y/70)**1.5})
        if(p.kind==='prop'&&d<1600)for(const [x,y] of TYPES.prop.engines){
          const fast=min(1,p.thrust*9),a=p.seed+x+(fast<1?clock*fast*14:0)
          extra.makeRotationZ(a).setPosition(x,y+.02,3.62).premultiply(matrix)
          if(fast<.8)add(still,extra,own)
          if(fast>.05)add(discs,extra,null,{fast})
        }
        if(p.kind==='small'&&d<900){
          const fast=min(1,p.thrust*8),[,y]=TYPES.small.engines[0]
          extra.makeRotationZ(p.seed+(fast<1?clock*fast*14:0)).setPosition(0,y-.03,2.52).premultiply(matrix)
          if(fast<.8)add(two,extra,own)
          if(fast>.05)add(discs,extra.scale(SMALL),null,{fast})
        }
        lampsOf(p,d,dot,clock,day,e)
      }
      discs.material.uniforms.turn.value=spin
      for(const s of [...Object.values(sets).flatMap(s=>Object.values(s)),still,two,discs]){
        s.visible=s.count>0;if(!s.count)continue
        for(const a of [s.instanceMatrix,...['own','dark','fast'].map(n=>s.geometry.attributes[n]).filter(Boolean)]){a.clearUpdateRanges();a.addUpdateRange(0,s.count*a.itemSize);a.needsUpdate=true}
      }
      lamps.end()
    }
  }
}

// The small one as others see it who are online: one shape with plain colours, for crowd.js.
export function smallShape(){
  const [,y]=TYPES.small.engines[0],g=mergeGeometries([hull('small',false),blades(2,.94,.2).translate(0,y-.03,2.55)]),{array,count}=g.attributes.paint,c=new Float32Array(count*3),own=LIVERY[SMALL_COAT]
  for(let i=0;i<count;i++)for(let k=0;k<3;k++)c[i*3+k]=Math.abs(array[i*4+3]/255-.75)<.1?own[k]:(array[i*4+k]/255)**2
  g.setAttribute('color',new T.BufferAttribute(c,3));g.deleteAttribute('paint')
  return g
}
export const SMALL_COAT=0
