import * as T from 'three'
import {uniform,noise} from './light.js'
import {dayGLSL} from './day.js'

// Layered paper, glowing rim and candle in a single point sprite draw.
function flight(scene,light,positions,life,scale,delays=null){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('delay',new T.Float32BufferAttribute(delays??new Float32Array(positions.length/3),1))
  const material=new T.ShaderMaterial({
    uniforms:{...light.u,life:uniform(life),scale:uniform(scale),age:uniform(0)},
    transparent:true,depthWrite:false,defines:light.u.day?.value?{DAY:light.u.day.value>=1?2:1}:{},
    vertexShader:/* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float life,scale,age,clockTime;
      attribute float delay;
      varying float seed,alpha,diameter;
      varying vec2 rock;
      ${noise}
      void main(){
        seed=hash(position.xz);
        vec3 p=position;
        float t=life>0.?mod(age*(.55+.7*seed)+position.y,life):max(0.,age-delay-seed*4.)*(.7+seed);
        p.y=life>0.?t+12.:p.y+t;
        p.x+=.42*t+sin(t*.22+seed*12.)*1.6;
        p.z+=.18*t+cos(t*.25+seed*11.)*1.2;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        diameter=clamp(scale*2150./max(1.,gl_Position.w),3.+seed*2.5,268.);
        gl_PointSize=diameter;
        float angle=.15*sin(clockTime*(.46+.36*seed)+seed*44.)+.09*(seed-.5);
        rock=vec2(cos(angle),sin(angle));
        alpha=(life>0.?smoothstep(0.,12.,t)*(1.-smoothstep(life*.85,life,t)):smoothstep(.0,1.5,t))*
          (.88+.12*sin(clockTime*3.+seed*14.));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:/* glsl */`
      #include <logdepthbuf_pars_fragment>
      varying float seed,alpha,diameter;
      varying vec2 rock;
      #ifdef DAY
        uniform float life;
        uniform vec3 ambientSky;
        ${dayGLSL}
      #endif
      void main(){
        #include <logdepthbuf_fragment>
        vec2 v=(gl_PointCoord-.5)*2.;
        float r=length(v);
        if(r>=.975)discard;
        #ifdef DAY
          // Nobody lets a sky lantern go by day. Those that somebody here has just set free show their paper, thin and pale,
          // with the sun on one side of it.
          if(life>0.&&day>=1.)discard;
          vec3 sunAt=(viewMatrix*vec4(daySun,0.)).xyz;
          vec3 cream=mix(vec3(.93,.86,.72),vec3(.94,.72,.50),step(.72,seed));
          if(diameter<12.){
            float a=alpha*(1.-smoothstep(.45,.85,r));
            gl_FragColor=vec4(cream*(ambientSky*.9+dayLight*.42),life>0.?a*(1.-day):a);
            return;
          }
        #endif
        if(diameter<12.){
          vec3 ember=mix(vec3(3.8,.64,.09),vec3(5.,2.25,.45),seed);
          gl_FragColor=vec4(ember,alpha*.72*(1.-smoothstep(.04,.78,r)));
          return;
        }
        vec2 p=mat2(rock.x,rock.y,-rock.y,rock.x)*v;
        float px=2./diameter;
        float h=clamp((p.y+.43)/.8,0.,1.);
        float w=.315-.082*h*h;
        float x=clamp(p.x/w,-1.,1.);
        float curve=sqrt(max(0.,1.-x*x));
        // Rounded glued top, tapered sides and an open bamboo hoop.
        float crown=length(max(vec2(abs(p.x)-w+.14,-p.y-.29),0.))-.14;
        float body=max(crown,p.y-.325-.067*curve);
        float mask=1.-smoothstep(-px,px,body);
        float folds=cos(asin(x)*17.+h*.31+seed*3.);
        float warm=smoothstep(.03,.91,h);
        vec3 color=mix(vec3(.86,.107,.011),vec3(1.85,.69,.16),warm);
        color*=mix(.52,1.,curve)*(1.+folds*.115*smoothstep(26.,95.,diameter));
        float heat=exp(-length((p-vec2(.0,.225))*vec2(5.2,4.6)));
        color+=vec3(3.1,2.9,1.75)*heat*heat;
        float hoop=length((p-vec2(0.,.323))/vec2(.235,.068));
        float opening=1.-smoothstep(.74,.74+px*9.,hoop);
        color=mix(color,vec3(.19,.028,.005),opening);
        color=mix(color,vec3(.22,.055,.01),1.-smoothstep(.035,.04+px*9.,abs(hoop-.93)));
        vec2 f=p-vec2(.0,.318);
        f.x+=.014*sin(seed*87.+f.y*18.);
        float wick=length(f/vec2(max(.01,.031+.16*f.y),.07));
        color=mix(color,vec3(7.,4.1,1.45),1.-smoothstep(.55,1.+px*11.,wick));
        #ifdef DAY
          if(day>.5){
            vec3 side=vec3(x,-.25,curve);
            float sun=max(dot(normalize(vec3(side.x,.18,side.z)),normalize(sunAt)),0.),through=max(-dot(normalize(vec3(side.x,.1,side.z)),normalize(sunAt)),0.);
            vec3 sheet=cream*(ambientSky*(.72+.28*(1.-h))+dayLight*(.62*sun+.40*through+.10));
            sheet*=1.+folds*.07*smoothstep(26.,95.,diameter);
            sheet=mix(sheet,sheet*.42,opening);
            sheet=mix(sheet,vec3(.20,.12,.06),(1.-smoothstep(.035,.04+px*9.,abs(hoop-.93)))*.8);
            sheet=mix(sheet,vec3(1.9,1.3,.55),(1.-smoothstep(.55,1.+px*11.,wick))*.7);
            gl_FragColor=vec4(sheet,mask*smoothstep(0.,.74,alpha)*(life>0.?1.-day:1.));
            return;
          }
        #endif
        float halo=pow(1.-smoothstep(.05,.95,r),3.)*.28;
        float solid=smoothstep(.0,.74,alpha);
        gl_FragColor=vec4(mix(vec3(1.52,.5,.13),color*(.88+.12*alpha),mask),max(solid*mask,alpha*halo));
      }`
  })
  const points=new T.Points(geometry,material)
  points.frustumCulled=false
  scene.add(points)
  return points
}

export function lanternSky(scene,light,places,lite){
  const canopy=[],bursts=[]
  let state=9126
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  for(let i=0;i<(lite?750:2650);i++){
    const r=3400*Math.sqrt(rand()),a=rand()*2*Math.PI
    canopy.push(r*Math.cos(a),rand()*460,r*Math.sin(a))
  }
  for(const p of places) if(!p.ground) for(let i=0;i<100;i++){
    const r=130*rand(),a=rand()*6.28
    canopy.push(p.pos.x+Math.cos(a)*r,rand()*96,p.pos.z+Math.sin(a)*r)
  }
  const sky=flight(scene,light,canopy,460,1.55)
  function release(origin,finale=false){
    const pos=[]
    for(let i=0;i<(finale?4000:90);i++){
      const a=rand()*Math.PI*2,r=Math.sqrt(rand())
      if(finale && i>=900) {
        // A soft edge over the valley instead of a disc with a single ceiling.
        const spread=1700+rand()*2950
        pos.push(spread*r*Math.cos(a),12+rand()**1.8*510,spread*r*Math.sin(a))
      }else if(finale && i>=220){
        // Continue the release down the ridge and through the second camera
        // move. Vary height and distance independently for visible parallax.
        const distance=120+rand()**1.6*1900
        pos.push(origin.x+distance,origin.y+rand()*(distance*.42+100)-distance*.20,
          origin.z+distance*.27+(rand()-.5)*(distance*1.4+280))
      }else if(finale && i<112){
        // From below the terrace rail, over a broad arc in front of the pair.
        const heading=.86+(rand()-.5)*1.56
        const distance=i%7===0?3.1+rand()*3.2:8+rand()*31
        pos.push(origin.x-13+distance*Math.sin(heading),origin.y-3.4-rand()*3,
          origin.z-10+distance*Math.cos(heading))
      }else pos.push(origin.x+Math.cos(a)*r*28,origin.y+(finale?-3.4:2)+rand()*6,origin.z+Math.sin(a)*r*28)
    }
    // Keep paper lights lifting off the ridge through the return to the bench.
    const delays=new Float32Array(pos.length/3)
    if(finale) for(let i=0;i<220;i++)delays[i]=i%6===0?0:(i*17.81)%57
    if(finale){
      // Blend the valley first, then the ridge and finally the nearest paper.
      // The entire release still uses one draw, with no per-frame sort.
      for(let i=0,j=delays.length-1;i<j;i++,j--){
        for(let c=0;c<3;c++){
          const temp=pos[3*i+c]
          pos[3*i+c]=pos[3*j+c]
          pos[3*j+c]=temp
        }
        const delay=delays[i];delays[i]=delays[j];delays[j]=delay
      }
    }
    const points=flight(scene,light,pos,0,finale?1.35:1,delays)
    points.renderOrder=finale?2:1
    bursts.push({points,age:0,finale})
  }
  function update(time,dt) {
    sky.material.uniforms.age.value=time*.86
    // The bright day has no lanterns in the sky.
    sky.visible=!(light.u.day?.value>=1)
    for(let i=bursts.length-1;i>=0;i--){
      const b=bursts[i]
      b.age+=dt
      b.points.material.uniforms.age.value=b.age*(b.finale?2.3:1.4)
      if(b.age>125){
        scene.remove(b.points)
        b.points.geometry.dispose()
        b.points.material.dispose()
        bursts.splice(i,1)
      }
    }
  }
  return {release,update}
}
