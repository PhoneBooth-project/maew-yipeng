// A truck with a hole in it, or a granny without a middle, is worse than none. Whoever stands between the camera and the one
// who is played dissolves as a whole, for as long as it takes.
import {Vector3} from 'three'

const MOST=4,SECONDS=.09,GRAIN='fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))'

// light.js opens whatever is in the way with a hole. Not this material.
export function staysWhole(material){
  material.defines={...material.defines,STAYS_WHOLE:''}
  return material
}

// How far along the line from `eye` to `spot` a box begins, 0 when the eye is inside, or null when the line misses it. The box
// stands on the ground at {x,y,z}, turned to (hx,hz), and is `long`, `wide` and `high`, with `room` around it.
export function through(eye,spot,{x,y,z,hx,hz},long,wide,high,room=0){
  let from=0,to=1
  const axes=[[(eye.x-x)*hx+(eye.z-z)*hz,(spot.x-x)*hx+(spot.z-z)*hz,-long/2-room,long/2+room],
    [(eye.x-x)*hz-(eye.z-z)*hx,(spot.x-x)*hz-(spot.z-z)*hx,-wide/2-room,wide/2+room],[eye.y-y,spot.y-y,-9,high+room]]
  for(const [a,b,low,top] of axes){
    const d=b-a
    if(Math.abs(d)<1e-6){if(a<low||a>top)return null;continue}
    const p=(low-a)/d,q=(top-a)/d
    from=Math.max(from,Math.min(p,q));to=Math.min(to,Math.max(p,q))
  }
  return from<to?from:null
}

// For things that are drawn as instances: a few of them at a time, known by where they stand.
export function veils(){
  const list=[],spots={value:Array.from({length:MOST},()=>new Vector3())}
  return {
    list,
    dress(material){
      const before=material.onBeforeCompile,key=material.customProgramCacheKey?.call(material)??''
      material.onBeforeCompile=function(shader,renderer){
        before?.call(this,shader,renderer)
        shader.uniforms.veils=spots
        shader.vertexShader=`uniform vec3 veils[${MOST}];varying float veiled;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          veiled=0.;
          #ifdef USE_INSTANCING
            for(int i=0;i<${MOST};i++)if(veils[i].z>0.&&distance(instanceMatrix[3].xz,veils[i].xy)<.25)veiled=veils[i].z;
          #endif`)
        shader.fragmentShader='varying float veiled;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          if(veiled>0.&&${GRAIN}<veiled)discard;`)
      }
      material.customProgramCacheKey=()=>key+'veils'
      return material
    },
    // How much of it is gone, 0 to 1.
    part(id){for(const v of list)if(v.id===id)return v.part;return 0},
    // `now`: those in the way, {id,x,z}. `where(id)`: where one of the others stands by now, or null.
    step(dt,now,where=()=>null){
      const k=1-Math.exp(-dt/SECONDS)
      for(const n of now)if(!list.some(v=>v.id===n.id)&&list.length<MOST)list.push({id:n.id,x:n.x,z:n.z,part:0})
      for(let i=list.length-1;i>=0;i--){
        const v=list[i],here=now.find(n=>n.id===v.id),at=here??where(v.id)
        if(at){v.x=at.x;v.z=at.z}
        v.part+=(Number(Boolean(here))-v.part)*k
        if(here&&v.part>.98)v.part=1
        if(!here&&v.part<.02||!at)list.splice(i,1)
      }
      spots.value.forEach((s,i)=>{const v=list[i];s.set(v?.x??0,v?.z??0,v?.part??0)})
    }
  }
}
