import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clamp} from './geography.js'
import {staysWhole} from './veil.js'

const ONCE=new Set(['wave','cheer'])
const FADE=.22
// How far her face follows what she looks at while a clip plays. In the others her hands and her eyes belong together.
const GAZE={stand:.85,walk:.5,run:.3,talk:.4,sit:.8}
const P=new T.Vector3(),S=new T.Vector3(),F=new T.Vector3(),D=new T.Vector3(),Q=new T.Quaternion(),U=new T.Quaternion(),R=new T.Quaternion()

// One step of a change-over from clip to clip. The weights always add up to one, so a quick change of mind never shows the
// resting pose through.
export function blend(clips,clip,dt){
  let sum=0
  for(const name in clips){
    const c=clips[name],to=Number(name===clip)
    c.weight=to>c.weight?Math.min(to,c.weight+dt/FADE):Math.max(to,c.weight-dt/FADE)
    sum+=c.weight
  }
  for(const name in clips)clips[name].share=clips[name].weight/(sum||1)
}

// A figure of people/<who>: the model, its clips and where it looks. Where it goes is decided in friends.js.
export function person(scene,who,{shadow=null,phone=false,gaze=1}={}){
  const url='./people/'+who+'/'+who+'.glb'
  const group=new T.Group(),bounce={value:0},veil={value:1},lamp=scene.getObjectByName('Nearest lantern')
  group.name=who
  group.visible=false
  scene.add(group)
  if(shadow){
    shadow.position.set(0,.012,0)
    shadow.scale.multiply(S.set(.78,1,.5))
    shadow.visible=true
    group.add(shadow)
  }
  const clips={},front=new T.Vector3(0,0,1),aim=new T.Vector3(0,0,1)
  let mixer=null,model=null,head=null,clip='stand',shown=true,eyes=null,hold=0,thin=1,away=0

  function dress(material){
    staysWhole(material)
    if(!material.isMeshStandardMaterial)return
    const cloth=material.metalness<=.5,gilt=material.metalness>.3
    material.onBeforeCompile=shader=>{
      shader.uniforms.lampBounce=bounce
      shader.uniforms.veil=veil
      shader.fragmentShader='uniform float lampBounce,veil;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        // She stands right before the camera: let the picture through.
        float near=length(vViewPosition);
        if(near<1.5*veil){
          float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(grain>smoothstep(.62*veil,1.5*veil,near))discard;
        }
        #if NUM_DIR_LIGHTS > 0
          // The low sun behind her: a hot line one pixel wide crawls along every edge. A soft, wider glow takes its place.
          vec3 toEye=normalize(vViewPosition),toSun=directionalLights[0].direction;
          outgoingLight-=max(reflectedLight.directSpecular-vec3(${gilt?'.55':'.05'}),0.);
          float edge=1.-saturate(dot(normal,toEye));
          outgoingLight+=edge*edge*edge*smoothstep(-.2,.75,dot(normal,toSun))*smoothstep(.15,-.75,dot(toEye,toSun))*directionalLights[0].color*(.022+.05*diffuseColor.rgb);
        #endif`+(cloth?`
        // Silver hair shares an atlas with silk and skin. Give it back its light in lamplight without bleaching the dyes.
        vec3 dye=diffuseColor.rgb;
        float hi=max(dye.r,max(dye.g,dye.b));
        float chroma=hi-min(dye.r,min(dye.g,dye.b));
        float silver=smoothstep(.09,.32,hi)*(1.-smoothstep(.055,.29,chroma));
        vec3 grey=vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)));
        outgoingLight=mix(outgoingLight,grey,.72*silver*lampBounce);
        outgoingLight+=lampBounce*(dye*vec3(.11,.053,.018)+silver*vec3(.128,.115,.10));`:'')+(cloth&&phone?`
        // Only the viewfinder of her phone shines. The GLB turns V of the painted atlas round.
        #ifdef USE_MAP
          vec2 atlas=vec2(vMapUv.x,1.-vMapUv.y)*1024.;
          if(atlas.x>790.&&atlas.y>625.&&atlas.y<915.)outgoingLight+=dye*4.5;
        #endif`:'')+`
        #include <opaque_fragment>`)
    }
    material.customProgramCacheKey=()=>'granny'+Number(cloth)+Number(gilt)+Number(phone)
  }
  const loaded=(async()=>{
    try{
      const there=await fetch(url,{method:'HEAD',cache:'no-store'})
      if(!there.ok)return null
      const gltf=await new GLTFLoader().loadAsync(url)
      mixer=new T.AnimationMixer(gltf.scene)
      for(const a of gltf.animations){
        const name=a.name.toLowerCase(),action=mixer.clipAction(a)
        if(ONCE.has(name)){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true}
        clips[name]={action,weight:0,seconds:a.duration}
      }
      gltf.scene.traverse(o=>{
        if(o.name==='head'&&o.isBone)head=o
        if(!o.isMesh)return
        o.castShadow=o.receiveShadow=true
        dress(o.material)
      })
      model=gltf.scene
      group.add(model)
      if(head){
        // Which way her face points, seen from the bone.
        group.updateWorldMatrix(true,true)
        front.applyQuaternion(group.getWorldQuaternion(Q)).applyQuaternion(head.getWorldQuaternion(U).invert())
      }
      group.visible=shown
      return model
    }catch(error){
      console.warn(who+' is not available',error)
      return null
    }
  })()

  function look(dt){
    let want=eyes?(GAZE[clip]??0)*gaze:0
    if(want&&head){
      head.updateWorldMatrix(true,false)
      head.matrixWorld.decompose(P,Q,S)
      D.copy(eyes).sub(P)
      const yaw=group.rotation.y,side=Math.atan2(Math.sin(Math.atan2(D.x,D.z)-yaw),Math.cos(Math.atan2(D.x,D.z)-yaw))
      if(Math.abs(side)>2.1)want=0
      const a=yaw+clamp(side,-1.05,1.05),up=clamp(Math.atan2(D.y,Math.hypot(D.x,D.z)),-.5,.7)
      aim.lerp(D.set(Math.sin(a)*Math.cos(up),Math.sin(up),Math.cos(a)*Math.cos(up)),Math.min(1,dt*6)).normalize()
    }
    hold+=(want-hold)*Math.min(1,dt*5)
    if(hold<.01||!head)return
    if(!want){head.updateWorldMatrix(true,false);head.matrixWorld.decompose(P,Q,S)}
    // Turn what the clip does, not the resting pose: her nods and laughs stay.
    R.setFromUnitVectors(F.copy(front).applyQuaternion(Q),aim)
    U.identity().slerp(R,hold)
    head.parent.getWorldQuaternion(Q)
    head.quaternion.premultiply(R.copy(Q).invert().multiply(U).multiply(Q))
  }
  return {who,group,loaded,bounce,
    get available(){return Boolean(model)},get clip(){return clip},
    seconds:name=>clips[name]?.seconds??0,
    play(name,fallback='stand',rate=1){
      const key=clips[name]?name:clips[fallback]?fallback:'stand',next=clips[key]
      if(!next){clip=key;return}
      next.action.timeScale=rate
      if(key===clip&&next.weight)return
      const was=clips[clip],gait=key=>key==='walk'||key==='run'
      if(!next.weight||ONCE.has(key))next.action.reset()
      // Both gaits begin with the left shoe on the ground: change over in the same step.
      if(gait(key)&&gait(clip)&&was)next.action.time=next.seconds*(was.action.time/was.seconds%1)
      next.action.play()
      clip=key
    },
    show(on){shown=on;group.visible=Boolean(model)&&on},
    see(target){eyes=target},
    // Off in close-ups, where the camera is meant to be this near.
    thin(on){thin=Number(on);if(!on)away=0;veil.value=thin},
    // She stands between the camera and the one who is played: all of her gives way, not only what is right before the lens.
    aside(on,dt){away+=(Number(on)-away)*(1-Math.exp(-dt/.12));if(!on&&away<.01)away=0;veil.value=thin*(1+5*away)},
    tick(dt){
      if(!mixer||!group.visible)return
      if(lamp)bounce.value=(1-T.MathUtils.smoothstep(group.position.distanceTo(lamp.position),3,6.5))*Math.min(1,lamp.intensity/7)
      blend(clips,clip,dt)
      for(const name in clips){
        const {action,share}=clips[name]
        if(share)action.setEffectiveWeight(share)
        else if(action.isScheduled())action.stop()
      }
      mixer.update(clamp(dt,0,.1))
      look(dt)
    }
  }
}
