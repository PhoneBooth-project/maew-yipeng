import * as T from 'three'
import {UNSEEN} from './sight.js'
import {depthOf,lens,reversed} from './depth.js'
import {dreamSky} from './dream.js'

export const uniform = value => ({value})
export const noise = /* glsl */`
float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float grain(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  mat2 m=mat2(1.68,1.24,-1.24,1.68);
  return .54*grain(p)+.26*grain(m*p)+.13*grain(m*m*p)+.07*grain(m*m*m*p);
}
`
// One distance curve for PBR city meshes and the vertex-coloured Blender exports.
// Standard materials pass the view ray through three's fog chunks. With just one
// sky, fogColor carries the unit sun direction and fogDensity both the night fraction and the distance of the hero, see
// pack(). Shaders that need to know how dark it is read NIGHT_PART, never the number itself.
const aerial=/* glsl */`
vec3 aerial(vec3 color,vec3 ray,vec3 sun,float nightAmount,vec4 nearCurve,vec4 farCurve) {
  float d=max(.01,length(ray));
  float cosAngle=max(dot(ray/d,sun),0.);
  float valley=.09*exp(-abs(ray.y+cameraPosition.y-140.)/115.)*smoothstep(750.,3900.,d);
  vec4 coeff=mix(nearCurve,farCurve,smoothstep(200.,650.,cameraPosition.y));
  float fd=max(0.,d-100.)*mix(.45,1.16,smoothstep(300.,2150.,d));
  float fog=coeff.x*(1.-exp(-fd/coeff.y))+coeff.z*(1.-exp(-fd/coeff.w))+valley;
  vec3 cool=mix(vec3(.047,.145,.175),vec3(.26,.235,.425),smoothstep(350.,6500.,d));
  vec3 warm=mix(vec3(.32,.18,.16),vec3(.82,.45,.245),smoothstep(650.,12000.,d));
  vec3 air=mix(cool,warm,pow(cosAngle,4.)*.83);
  air=mix(air,vec3(.033,.049,.14),nightAmount);
  return mix(color,air,clamp(fog,0.,.94));
}
`
// Whatever stands or hangs between the camera and the one who is played opens like a curtain: a roof, a tree, a stall, a car,
// strings of lanterns. `code` is how far away they are, 0 leaves everything closed, and see behind().
//
// From above a wide hole opens. The ground stays, and so does all that is lower than a slope rising from their feet. From
// behind it is a funnel as wide as the hero, and nothing stands right before the lens. There the ground may rise as stairs do.
// Cars and people do not get a hole, see veil.js.
const opening=/* glsl */`
void opened(vec3 ray,float code) {
  if(code<=0.) return;
  float kind=floor(code/64.),far=code-kind*64.;
  vec3 ahead=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  float depth=dot(ray,ahead);
  if(depth>far-(kind<.5?.62:.28)) return;
  vec3 off=ray-ahead*far;
  float gap;
  if(kind<.5) {
    float steep=-ahead.y/max(.2,length(ahead.xz));
    float over=off.y-.5-.62*steep*max(0.,length(off.xz)-.6);
    if(over<0.) return;
    float wide=mix(2.8,46.,smoothstep(.62,.24,depth/far));
    gap=(1.-smoothstep(.7*wide,wide,length(ray-ahead*depth)))*smoothstep(0.,.3,over);
  } else {
    // At the wheel the car goes under trees faster than anybody can look round them: they open three metres before the lens.
    float wheel=step(19.5,kind),lens=mix(.85,3.4,wheel),over=off.y+.78-(1.-wheel)*(kind-1.)*.1*length(off.xz);
    if(over<0.) return;
    float wide=.14+.66*depth/far;
    gap=1.-smoothstep(.72*wide,wide,length(ray-ahead*depth));
    gap=max(gap,1.-smoothstep(.47*lens,lens,length(ray)))*smoothstep(0.,.12,over)*smoothstep(far-.28,far-.46,depth);
  }
  if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<gap) discard;
}
`
// The same number for a camera behind the hero: `far` metres away, on ground that rises by `slope` towards the camera.
export const atWheel=far=>Math.min(far,63)+64*20
export const behind=(far,slope=0)=>Math.min(far,63)+64*(1+Math.round(Math.min(1.4,Math.max(0,slope))*10))
export const atmosphere=/* glsl */`
uniform float clockTime, night, heroFar;
uniform vec4 nearAir,highAir;
uniform vec3 sunDir, lightColor, mist, ambientSky, lowSky, midSky, highSky, clouds;
${aerial}
${opening}
vec3 haze(vec3 color,vec3 world) {
  opened(world-cameraPosition,heroFar);
  return aerial(color,world-cameraPosition,sunDir,night,nearAir,highAir);
}
`

function cityHaze(nearAir,highAir) {
  const pars=`#ifdef USE_FOG
    varying vec3 airRay;
  #endif`
  T.ShaderChunk.fog_pars_vertex=pars
  T.ShaderChunk.fog_vertex=`#ifdef USE_FOG
    airRay=vec3(vec4(mvPosition.xyz,0.)*viewMatrix);
  #endif`
  T.ShaderChunk.fog_pars_fragment=pars+`\n#ifdef USE_FOG
    uniform vec3 fogColor;
    uniform float fogDensity;
    #define NIGHT_PART (mod(fogDensity,2.)/.999)
    ${aerial}
    ${opening}
  #endif`
  const vec=v=>'vec4('+v.value.toArray().map(x=>x.toFixed(4)).join(',')+')'
  // The whole part of the density is the distance of the hero, see pack().
  T.ShaderChunk.fog_fragment=`#ifdef USE_FOG
    #ifndef STAYS_WHOLE
      opened(airRay,floor(fogDensity*.5)*.125);
    #endif
    gl_FragColor.rgb=aerial(gl_FragColor.rgb,airRay,fogColor,NIGHT_PART,${vec(nearAir)},${vec(highAir)});
  #endif`
}

export const pack=(night,far)=>night*.999+2*Math.round(Math.max(0,far)*8)

const moods = {
  dusk: ['#ffa878','#fbb9a6','#bba9d6','#fff0e2','#ffc890',3.6,'#a4aed0',11,250,.95],
  night:['#4a5796','#26336f','#0e1742','#5a659e','#a9c0ff',.5,'#3b4a82',40,200,.8],
  dawn: ['#ffd2a0','#f2c1b6','#8fb0d6','#fff3e4','#ffd9a8',3,'#c4c8d8',14,100,1.05]
}
export function lightScene(scene, look) {
  const hemi=new T.HemisphereLight(0xffffff,0x945d59,1.6)
  const sun=new T.DirectionalLight()
  scene.add(hemi,sun)
  scene.fog=new T.FogExp2(0xa4aed0,.0009)
  const u={nearAir:uniform(new T.Vector4(...(look?.haze?.near||[.36,1000,.46,8000]))),highAir:uniform(new T.Vector4(...(look?.haze?.mountain||[.06,1500,.8,10000]))),clockTime:uniform(0),night:uniform(0),sunDir:uniform(new T.Vector3()),heroFar:uniform(0)}
  cityHaze(u.nearAir,u.highAir)
  for(const name of ['lightColor','mist','ambientSky','lowSky','midSky','highSky','clouds']) u[name]=uniform(new T.Color())
  function hour(t) {
    const a=Math.floor(t)%3, b=(a+1)%3, f=t-Math.floor(t)
    const names=['dusk','night','dawn']
    const get=i=> {
      const name=names[i], d=look?.moods?.[name]
      return d?.low && d?.top && d?.azimuth != null ?
        [d.low,d.mid,d.top,d.cloud,d.sun,d.power,d.fog,d.elevation,d.azimuth,d.ambient] : moods[name]
    }
    const p=get(a), q=get(b)
    const blend=i=>p[i]+f*(q[i]-p[i])
    const color=i=>new T.Color(p[i]).lerp(new T.Color(q[i]),f)
    const night=a===1 ? 1-f : b===1 ? f : 0
    u.night.value=night
    for (const [k,i] of Object.entries({lowSky:0,midSky:1,highSky:2,clouds:3,mist:6})) u[k].value.copy(color(i))
    const el=blend(7)*Math.PI/180, az=blend(8)*Math.PI/180
    sun.position.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el))
    u.sunDir.value.copy(sun.position)
    sun.color.copy(color(4))
    sun.intensity=blend(5)
    u.lightColor.value.copy(sun.color).multiplyScalar(sun.intensity/Math.PI)
    hemi.color.set(0xc9d8ff).lerp(new T.Color(0x647dce),night)
    hemi.groundColor.set(0xca9179).lerp(new T.Color(0x48386c),night)
    hemi.intensity=blend(9)*2.15
    u.ambientSky.value.copy(hemi.color).multiplyScalar(hemi.intensity/Math.PI)
    scene.fog.color.setRGB(sun.position.x,sun.position.y,sun.position.z)
    scene.fog.density=pack(night,u.heroFar.value)
  }
  // Metres to the one in the middle of a view from above, behind(…) for a view from behind, 0 leaves everything closed.
  function open(far=0){u.heroFar.value=far;scene.fog.density=pack(u.night.value,far)}
  Object.assign(u,{dream:uniform(0),dawn:uniform(0),swell:uniform(0)})
  hour(0)
  const sky=new T.Mesh(new T.SphereGeometry(16000,48,24),new T.ShaderMaterial({
    uniforms:u,side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position.z=gl_Position.w;
    }`,
    fragmentShader:/* glsl */`
    varying vec3 dir;
    ${noise}
    ${atmosphere}
    ${dreamSky}
    void main(){
      vec3 ray=normalize(dir);
      if(dream>=1.){gl_FragColor=vec4(seaSky(ray),1.);return;}
      float up=max(ray.y,0.), c=max(0.,dot(ray,sunDir));
      vec3 col=mix(lowSky,midSky,smoothstep(0.,.19,up));
      col=mix(col,highSky,smoothstep(.115,.55,up));
      col=mix(mix(mist,lowSky,.58),col,smoothstep(-.026,.055,ray.y));
      vec2 p=vec2(ray.x*.76+ray.z*.48,up*3.5+ray.z*.08);
      p.x+=ray.z*ray.x*.35;
      p=vec2(p.x*3.8+.003*clockTime,p.y*8.);
      float veil=fbm(p*.45);
      float strands=fbm(p+veil*vec2(.5,4.));
      float cloud=smoothstep(.36,.72,strands*.72+veil*.28)*smoothstep(-.03,.09,ray.y);
      col=mix(col,clouds,cloud*(.46-.28*night));
      col+=lightColor*.07*pow(c,6.);
      float bloom=.19*pow(c,15.)+.38*pow(c,70.)+1.1*pow(c,500.);
      float disc=smoothstep(.99968,.99973,c);
      col+=mix(vec3(1.1,.85,.56),vec3(.52,.7,1.),night)*(disc*7.+bloom*(1.-.8*night));
      vec2 star=ray.xz/(1.+ray.y)*380.;
      col+=night*smoothstep(.12,.4,up)*step(.989,hash(floor(star)))*(1.-smoothstep(.025,.27,length(fract(star)-.5)));
      if(dream>0.) col=mix(col,seaSky(ray),dream);
      gl_FragColor=vec4(col,1.);
    }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=-1000
  scene.add(sky)
  return {u,hour,look,open}
}

// One HDR scene and a downsampled bloom pyramid, including vehicle and window light.
export function pipeline(renderer, lite) {
  let isLite=Boolean(lite), lastWidth=1, lastHeight=1, pixelRatio=1, share=1, widest=1920
  // Nobody reads the depth of the picture afterwards. The texture is there because three.js takes the 32 bits from it.
  const target=(depth=false)=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:depth,stencilBuffer:depth,samples:depth&&!isLite?4:0,
    depthTexture:depth&&reversed(renderer)?depthOf(renderer):null,resolveDepthBuffer:false,resolveStencilBuffer:false})
  // The down and up chains never read the attachment being written. Each
  // filter offset is in texels of its own input, including at odd dimensions.
  const hdr=target(true)
  const down=Array.from({length:5},()=>target())
  const up=Array.from({length:4},()=>target())
  const quad=new T.Mesh(new T.PlaneGeometry(2,2)), camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  quad.frustumCulled=false
  const uniforms={source:uniform(null),base:uniform(null),px:uniform(new T.Vector2()),gain:uniform(0)}
  const pass=body=>new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 coord; void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 coord;
    uniform sampler2D source,base;
    uniform vec2 px;
    uniform float gain;
    vec3 tap(float x,float y){return texture2D(source,coord+px*vec2(x,y)).rgb;}
    vec3 axial(float r){return tap(-r,0.)+tap(r,0.)+tap(0.,-r)+tap(0.,r);}
    vec3 corners(float r){return tap(-r,-r)+tap(r,-r)+tap(-r,r)+tap(r,r);}
    vec3 tent(){return (4.*tap(0.,0.)+2.*axial(1.)+corners(1.))/16.;}
    void main(){${body}}`
  })
  const filter13=`
    vec3 c=(4.*tap(0.,0.)+2.*axial(2.)+corners(2.)+4.*corners(1.))/32.;
  `
  const bright=pass(filter13+`
    float intensity=dot(c,vec3(.2126,.7152,.0722));
    // #ffcf7a, applied once in linear light after the luminance threshold.
    gl_FragColor=vec4(vec3(1.,.62396,.19462)*max(intensity-.71,0.),1.);
  `)
  const reduce=pass(filter13+'gl_FragColor=vec4(c,1.);')
  const combine=pass('gl_FragColor=vec4(texture2D(base,coord).rgb+tent(),1.);')
  const tone=pass(`
    vec3 c=texture2D(base,coord).rgb+gain*tent();
    vec2 r=coord-.5;
    c*=1.13-.55*dot(r,r);
    c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
    c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.97);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  `)
  function size(width,height){
    lastWidth=width; lastHeight=height
    const scale=isLite?Math.min(pixelRatio*share,950/width):Math.min(pixelRatio,widest/width)*share
    let w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale))
    renderer.setSize(w,h,false)
    hdr.setSize(w,h)
    for(let i=0;i<down.length;i++){
      w=Math.ceil(w/2);h=Math.ceil(h/2)
      down[i].setSize(w,h)
      up[i]?.setSize(w,h)
    }
  }
  function draw(mat,input,destination,base=null){
    uniforms.source.value=input.texture
    uniforms.base.value=base?.texture??null
    uniforms.px.value.set(1/input.width,1/input.height)
    quad.material=mat
    renderer.setRenderTarget(destination)
    renderer.render(quad,camera)
  }
  function render(scene,cam){
    renderer.setRenderTarget(hdr)
    renderer.render(scene,cam)
    const count=isLite?3:5
    draw(bright,hdr,down[0])
    for(let i=1;i<count;i++)draw(reduce,down[i-1],down[i])
    let sum=down[count-1]
    for(let i=count-2;i>=0;i--){
      draw(combine,sum,up[i],down[i])
      sum=up[i]
    }
    uniforms.gain.value=.82/count
    draw(tone,sum,null,hdr)
  }
  function setLite(value=true){
    value=Boolean(value)
    if(value===isLite)return
    isLite=value
    hdr.samples=isLite?0:4
    hdr.dispose()
    size(lastWidth,lastHeight)
  }
  // value: dots of the picture for one CSS pixel. most: the greatest width. part: how much of what comes out is drawn.
  function setPixelRatio(value=1,part=1,most=1920){
    pixelRatio=Math.max(.5,Number(value)||1);share=part;widest=most
    size(lastWidth,lastHeight)
  }
  return {size,render,setLite,setPixelRatio,get lite(){return isLite},get pixelRatio(){return pixelRatio}}
}

export function reflection(renderer,scene,light,lite){
  let isLite=Boolean(lite)
  const mirror=new T.PerspectiveCamera(), focus=new T.Vector3(), dir=new T.Vector3()
  const target=isLite?null:new T.WebGLRenderTarget(640,400,{
    type:T.HalfFloatType,stencilBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    depthTexture:depthOf(renderer,640,400)
  })
  Object.assign(light.u,{mirrorTex:uniform(null),mirrorDepth:uniform(null),mirrorLens:uniform(new T.Vector2()),mirrorVP:uniform(new T.Matrix4()),mirrorOn:uniform(0),mirrorY:uniform(0)})
  let counter=0
  const update=(camera,h,market=null)=>{
    const u=light.u
    if(isLite || h==null || camera.position.y>h+90 || camera.position.y<=h) {u.mirrorOn.value=0;return}
    if(u.mirrorOn.value && ++counter%3) return
    mirror.copy(camera,false)
    // What lies flat on the ground, or is far away, never shows in a wet floor.
    mirror.layers.disable(UNSEEN)
    mirror.position.y=2*h-camera.position.y
    camera.getWorldDirection(dir)
    dir.y*=-1
    mirror.up.set(0,-1,0)
    mirror.lookAt(focus.copy(mirror.position).add(dir))
    mirror.updateMatrixWorld()
    u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
    let reflected=scene
    if(market){
      const rect=market.bounds(mirror,target.width,target.height)
      if(!rect){u.mirrorOn.value=0;return}
      reflected=market.list(mirror,target.height)
      const {x,y,width,height}=rect,aspect=mirror.aspect
      // Keep the original VP for sampling. The smaller frustum occupies
      // exactly the same texels, even with a portrait camera.
      mirror.setViewOffset(target.width,target.height,x,target.height-y-height,width,height)
      mirror.aspect=aspect
      mirror.updateProjectionMatrix()
      target.scissor.set(x,y,width,height)
      target.viewport.copy(target.scissor)
      target.scissorTest=true
    }
    u.mirrorY.value=h
    u.mirrorOn.value=-1
    u.mirrorTex.value=null
    u.mirrorDepth.value=null
    lens(u.mirrorLens.value,mirror,renderer)
    const shadows=renderer.shadowMap.autoUpdate,far=u.heroFar?.value??0
    light.open?.()
    try{
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.render(reflected,mirror)
    }finally{
      renderer.shadowMap.autoUpdate=shadows
      light.open?.(far)
      target.scissorTest=false
      target.viewport.set(0,0,target.width,target.height)
    }
    u.mirrorTex.value=target.texture
    u.mirrorDepth.value=target.depthTexture
    u.mirrorOn.value=1
  }
  update.setLite=value=>{if(!value&&!target)return;isLite=Boolean(value);if(isLite)light.u.mirrorOn.value=0}
  Object.defineProperty(update,'lite',{get:()=>isLite})
  return update
}
