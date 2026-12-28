// The water behind a boat: foam where the oar stirs it, and two lines that run apart and fade.
import * as T from 'three'

const SAMPLES=56,EVERY=.2,LIFE=SAMPLES*EVERY
export function wake(light){
  const trail=[],n=SAMPLES+1,at=new Float32Array(n*6),how=new Float32Array(n*6),index=[]
  for(let i=0;i<n-1;i++){const a=i*2;index.push(a,a+1,a+2,a+1,a+3,a+2)}
  const geometry=new T.BufferGeometry(),position=new T.BufferAttribute(at,3).setUsage(T.DynamicDrawUsage),state=new T.BufferAttribute(how,3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position);geometry.setAttribute('state',state);geometry.setIndex(index)
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{night:light?.night??{value:0},clockTime:light?.u?.clockTime??{value:0}},
    vertexShader:`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec3 state;varying vec3 v;varying vec2 p;
    void main(){v=state;p=position.xz;vec4 mvPosition=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform float night,clockTime;varying vec3 v;varying vec2 p;
    float grain(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);vec2 e=vec2(1.,0.);
      #define h(w) fract(sin(dot(w,vec2(41.3,289.1)))*43758.5)
      return mix(mix(h(i),h(i+e),f.x),mix(h(i+e.yx),h(i+1.),f.x),f.y);}
    void main(){
      #include <logdepthbuf_fragment>
      // v: across from -1 to 1, seconds since the boat was here, how fast it went.
      float side=abs(v.x),age=v.y,foam=grain(p*3.1+clockTime*.15)*.6+grain(p*7.3-clockTime*.2)*.4;
      float edge=smoothstep(.62,.86,side)*smoothstep(1.,.9,side),core=exp(-age*.75)*(1.-smoothstep(.35,.8,side));
      float a=v.z*(edge*.62+core*.85)*smoothstep(.28,.72,foam+.16*core)*smoothstep(${LIFE.toFixed(1)},${(LIFE*.35).toFixed(1)},age);
      gl_FragColor=vec4(vec3(.92,.95,.94)*mix(.95,.16,night),a);
    }`})
  const mesh=new T.Mesh(geometry,material);mesh.name='BOAT_wake';mesh.frustumCulled=false;mesh.renderOrder=.4;mesh.visible=false
  let since=0
  return {mesh,get length(){return trail.length},
    update(dt,boat,y){
      for(const s of trail)s.age+=dt
      while(trail.length&&trail.at(-1).age>LIFE)trail.pop()
      if(boat&&dt>0){
        const pace=Math.min(1,Math.abs(boat.speed)/3.4),head={x:boat.x-boat.hx*6.4,z:boat.z-boat.hz*6.4,hx:boat.hx,hz:boat.hz,age:0,pace:pace<.12?0:pace}
        since+=dt
        // Back at its landing stage: no line over the river from where it was.
        if(trail.length&&Math.hypot(trail[0].x-head.x,trail[0].z-head.z)>30)trail.length=0
        if(trail.length&&since<EVERY)trail[0]=head;else{trail.unshift(head);since=0;if(trail.length>n)trail.pop()}
      }
      mesh.visible=trail.length>1&&trail.some(s=>s.pace)
      if(!mesh.visible)return
      trail.forEach((s,i)=>{
        const wide=.8+s.age*.62
        for(const k of [0,1]){const side=k?1:-1,j=(i*2+k)*3;at[j]=s.x+side*s.hz*wide;at[j+1]=y+.04;at[j+2]=s.z-side*s.hx*wide;how[j]=side;how[j+1]=s.age;how[j+2]=s.pace}
      })
      geometry.setDrawRange(0,(trail.length-1)*6);position.needsUpdate=state.needsUpdate=true
    },
    dispose(){geometry.dispose();material.dispose()}}
}
