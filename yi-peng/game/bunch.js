// Nine paper lanterns on strings: what lifts the tuk-tuk off the road. See wheel.js for how they swing.
import * as T from 'three'
import {LANTERNS,strings} from './wheel.js'

// Where the strings are tied: on the rail of the roof.
const TIES=Array.from({length:LANTERNS},(_,i)=>[(i%3-1)*.54,1.98,[.3,-.4,-1.1][Math.floor(i/3)]])

export function bunch(light){
  const group=new T.Group();group.name='TUKTUK_lanterns';group.visible=false
  // Round shoulders, a waist, open below where the flame is.
  const profile=[[.155,0],[.2,.09],[.232,.24],[.24,.38],[.222,.5],[.165,.59],[.07,.635],[0,.64]].map(([x,y])=>new T.Vector2(x,y))
  const paper=new T.LatheGeometry(profile,18),glow=new T.InstancedBufferAttribute(new Float32Array(LANTERNS),1).setUsage(T.DynamicDrawUsage)
  paper.setAttribute('glow',glow)
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{night:light?.night??{value:1},clockTime:light?.u?.clockTime??{value:0}},
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute float glow;
    varying float h,lit,seed;varying vec3 n,eye;varying vec2 spin;
    void main(){
      h=position.y/.64;lit=glow;seed=float(gl_InstanceID);spin=vec2(position.x,position.z);
      vec4 at=modelMatrix*instanceMatrix*vec4(position,1.);
      n=normalize(mat3(modelMatrix*instanceMatrix)*normal);eye=cameraPosition-at.xyz;
      vec4 mvPosition=viewMatrix*at;
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float night,clockTime;
    varying float h,lit,seed;varying vec3 n,eye;varying vec2 spin;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 to=normalize(eye);float face=abs(dot(normalize(n),to));
      // Folds of the paper, a hoop of bamboo at the mouth, and the flame that breathes.
      float fold=.93+.07*cos(atan(spin.y,spin.x)*14.);
      float breath=1.+.06*sin(clockTime*(5.+seed*.37)+seed*2.4);
      vec3 paper=mix(vec3(.92,.42,.12),vec3(.96,.66,.32),fract(seed*.382));
      // Amber at the mouth, deep orange at the crown, and white where the flame stands behind the paper: like those in the sky.
      vec3 hot=mix(vec3(2.35,.92,.2),vec3(.98,.17,.018),smoothstep(.04,.95,h));
      hot+=vec3(2.6,2.1,1.05)*pow(face,3.)*exp(-pow((h-.2)*4.4,2.));
      vec3 color=paper*(.05+.26*(1.-night)*(.6+.4*n.y))+hot*lit*breath*(.5+.5*face)*mix(.74,1.,night);
      if(!gl_FrontFacing)color=mix(color,vec3(5.2,3.1,1.1)*lit,.7);
      color=mix(color*fold,vec3(.2,.06,.012),smoothstep(.045,.02,h));
      gl_FragColor=vec4(color,1.);
    }`})
  const mesh=new T.InstancedMesh(paper,material,LANTERNS);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const lines=new T.BufferGeometry(),ends=new T.BufferAttribute(new Float32Array(LANTERNS*6),3).setUsage(T.DynamicDrawUsage);lines.setAttribute('position',ends)
  const thread=new T.LineSegments(lines,new T.LineBasicMaterial({color:0xe2bf8c,transparent:true,opacity:.75}));thread.frustumCulled=false
  group.add(mesh,thread)
  const swing=strings(),matrix=new T.Matrix4(),at=new T.Vector3(),tie=new T.Vector3(),turn=new T.Quaternion(),body=new T.Quaternion(),tilt=new T.Euler(0,0,0,'YXZ'),up=new T.Vector3(0,1,0),along=new T.Vector3(),one=new T.Vector3(1,1,1)
  return {group,mesh,thread,reset(){swing.reset()},
    // car: the one of wheel.js. moving=false in a photo: they hang still.
    update(dt,car,clock,moving=true){
      group.visible=Boolean(car)
      if(!car)return
      if(moving)swing.step(Math.min(dt,.1),car,clock)
      body.setFromEuler(tilt.set(car.pitch,car.yaw,car.roll))
      swing.list.forEach((l,i)=>{
        tie.set(...TIES[i]).applyQuaternion(body);tie.x+=car.x;tie.y+=car.y+.035;tie.z+=car.z
        at.set(l.at.x,l.at.y,l.at.z)
        turn.setFromUnitVectors(up,along.subVectors(at,tie).normalize())
        glow.setX(i,.34+.66*car.lamps)
        mesh.setMatrixAt(i,matrix.compose(at,turn,one))
        ends.setXYZ(i*2,tie.x,tie.y,tie.z);ends.setXYZ(i*2+1,at.x,at.y,at.z)
      })
      mesh.instanceMatrix.needsUpdate=glow.needsUpdate=ends.needsUpdate=true
    },
    dispose(){paper.dispose();material.dispose();lines.dispose();thread.material.dispose()}}
}
