import * as T from 'three'
import seaSite from '../zones/sea/site.json'
import {atmosphere,noise,uniform} from './light.js'
import {metres} from './depth.js'
import {photo,photoGLSL,photoLand,photoWoods} from './photo.js'

// A small periodic height field. Using its derivatives keeps the highlights
// attached to the same crests as the wind changes. Mips average distant waves.
function windTexture(){
  const size=256, pixels=new Uint8Array(size*size*4)
  let state=831
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const heights=Float32Array.from({length:size*size},()=>random()-.5)
  const at=(x,y)=>heights[(x&255)+((y&255)<<8)]
  // Distances to the first and second nearest seeds give a thin lace of
  // irregular cells. Store it in the fourth wind channel for the swash.
  function cellWall(x,y){
    let first=4,second=4
    for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++)
      for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
        const u=i&31,v=j&31
        const dx=x-i-.5-.86*at(u,v),dy=y-j-.5-.86*at(u+32,v)
        const d=dx*dx+dy*dy
        if(d<first){second=first;first=d}
        else if(d<second)second=d
      }
    return Math.round(255*Math.max(0,1-(Math.sqrt(second)-Math.sqrt(first))*5.5))
  }
  const byte=x=>Math.max(0,Math.min(255,128+128*x))
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(x+y*size)*4
    pixels[i]=byte((at(x+1,y)-at(x-1,y))+.42*(at(x+2,y)-at(x-2,y)))
    pixels[i+1]=byte((at(x,y+1)-at(x,y-1))+.42*(at(x,y+2)-at(x,y-2)))
    pixels[i+2]=byte(at(x,y)*2)
    pixels[i+3]=cellWall(x/8,y/8)
  }
  const tex=new T.DataTexture(pixels,size,size)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=tex.needsUpdate=true
  return tex
}

// Piecewise linear coastline, exactly as sampled by the exported sand.
// Express slope changes as ramps so the shader has no search loop.
const shoreGLSL=/* glsl */`
  uniform vec2 seaOrigin;
  uniform float swell;
  float offshore(vec2 p){
    float coast=${seaSite.coast[0][1].toFixed(5)};
    ${seaSite.coast.slice(1).map(([x,y],i)=>{
      const [a,b]=seaSite.coast[i]
      return `coast+=${((y-b)/(x-a)).toFixed(7)}*clamp(p.x-(${a.toFixed(3)}),0.,${(x-a).toFixed(3)});`
    }).join('\n    ')}
    return p.y+coast;
  }
  // The beach lies in the south. Round the rest of the land the water gets deeper with the distance from the shore; three boxes stand
  // for the land, the city and the mountain behind it.
  float besideLand(vec2 w){
    vec2 a=max(abs(w-vec2(1260.,-1325.))-vec2(4460.,5825.),0.),b=max(abs(w-vec2(-10600.,-1690.))-vec2(4700.,7460.),0.),c=max(abs(w-vec2(-4400.,-2250.))-vec2(1500.,6750.),0.);
    return sqrt(min(dot(a,a),min(dot(b,b),dot(c,c))));
  }
`
const tideVertex=/* glsl */`
  ${shoreGLSL}
  uniform float mirrorOn;
  void tide(inout vec3 world){
    vec2 p=world.xz-seaOrigin;
    float depth=offshore(p);
    float fade=(1.-smoothstep(128.,150.,abs(p.x)))*(1.-smoothstep(17.,37.,depth));
    float run=sin(clockTime*1.25+depth*.83+.42*sin(p.x*.7));
    float chop=sin(depth*1.52+p.x*.54+clockTime*1.97);
    world.y=-2.+swell*fade*(.062*run+.024*chop);
  }
`
const seaFragment=/* glsl */`
  ${shoreGLSL}
  uniform sampler2D wind;
  uniform float dawn;
  #ifdef SHALLOWS
    uniform sampler2D contact;
  #endif
  void breaker(float distance,float weight,inout float front,inout float trail){
    front=max(front,weight*(1.-smoothstep(.014,.126,abs(distance))));
    trail=max(trail,weight*smoothstep(-.045,.084,distance)*(1.-smoothstep(.12,1.6,distance)));
  }
  float saltFilm(vec2 p,float depth,vec3 a,vec3 b,vec3 c){
    float surge=9.*(wp.y+2.);
    float drift=.41*a.z+.16*b.z+.083*c.z;
    float shore=depth+surge+drift;
    float front=0.,trail=0.;
    // The leading edge follows the sand intersection including backwash.
    breaker(shore-.08,1.,front,trail);
    breaker(shore-1.85,.58,front,trail);
    breaker(shore-4.8,.36,front,trail);
    breaker(shore-9.3,.21,front,trail);
    breaker(shore-17.5,.14,front,trail);
    breaker(shore-31.,.09,front,trail);
    vec2 curl=(p+.09*vec2(a.z,b.z)+vec2(.018*clockTime,surge*.13))*.34;
    float bubbles=texture2D(wind,curl).a+.67*texture2D(wind,curl.yx*2.27).a;
    float patchiness=smoothstep(-.24,.13,a.z+.47*b.z);
    float skin=.05+.49*bubbles;
    float froth=front*(.48+skin+.75*c.z)+trail*skin;
    return clamp((.28+.72*patchiness)*froth,0.,.94);
  }
  vec3 seaWater(vec3 V){
    vec2 p=wp.xz-seaOrigin;
    float depth=offshore(p),d=length(cameraPosition-wp), t=clockTime;
    vec2 q=vec2(p.x+.23*p.y,p.y-.23*p.x);
    vec3 a=texture2D(wind,q*vec2(.012,.021)+t*vec2(.001,.005)).rgb-.5;
    vec3 b=texture2D(wind,vec2(-p.y,p.x)*vec2(.062,.038)+t*vec2(-.009,.003)).rgb-.5;
    vec3 c=texture2D(wind,(q+vec2(a.z,b.z)*.044)*vec2(.106,.21)+t*vec2(.013,.021)).rgb-.5;
    vec2 slope=vec2(a.x-b.y,a.y+b.x)*.30+c.xy*.21;
    float side=smoothstep(0.,.32,V.y);
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    float f=pow(1.-clamp(dot(V,N),0.,1.),5.);

    float light=1.-.73*night;
    float shelf=smoothstep(.05,22.,depth+.42*a.z);
    vec3 body=mix(shallow*vec3(.26,.3,.247),deep*.68,shelf);
    body=mix(vec3(.094,.094,.065),body,smoothstep(-.9,3.7,depth));
    body*=light*(.92+.32*a.z+.14*b.z);
    body=mix(body,mix(vec3(.009,.045,.061),vec3(.004,.016,.033),shelf)*(.97+.45*a.z+.21*c.z),night);
    vec3 refl=mix(vec3(.044,.09,.101),vec3(.32,.21,.175),side)*light;
    vec3 lantern=vec3(0.);
    if(mirrorOn>0.){
      vec4 proj=mirrorVP*vec4(wp.x,-2.,wp.z,1.);
      vec2 uv=proj.xy/proj.w*.5+.5+slope*vec2(.091,.29);
      vec2 border=min(uv,1.-uv);
      float cover=smoothstep(.0,.07,min(border.x,border.y));
      vec3 reflected=textureLod(mirrorTex,uv,.68).rgb;
      refl=mix(refl,min(reflected,vec3(.61,.47,.36)),cover);
      // A longer vertical footprint on the bright reflections breaks the
      // reflected paper lanterns into thin, independently moving strokes.
      vec3 stroke=textureLod(mirrorTex,uv+vec2(.005*b.x,.105*c.z),1.35).rgb;
      lantern=max(stroke-vec3(.72,.48,.27),vec3(0.))*cover*.52;
    }
    vec3 color=mix(body,refl,.035+.56*f)+lantern;
    color+=vec3(.002,.011,.004)*(1.-shelf)*(1.-night);
    if(depth<34. && d<110.){
      float foam=saltFilm(p,depth,a,b,c)*(1.-smoothstep(45.,110.,d));
      #ifdef SHALLOWS
        float ring=texture2D(contact,(p+vec2(86.,6.))/vec2(80.,32.)).r;
        float surge=ring+.12*sin(t*2.3+p.y*3.)+.33*a.z;
        float lace=smoothstep(.18,.51,surge)*(1.-smoothstep(.61,.95,surge));
        foam=max(foam,lace*(.26+.72*abs(c.z))+.13*ring);
        float spray=ring*smoothstep(.23,.43,c.z)*smoothstep(.05,.3,b.z);
        color+=vec3(2.,1.68,1.28)*spray*light;
      #endif
      color=mix(color,mix(vec3(.46,.52,.49),vec3(.122,.199,.25),night),foam);
    }
    vec3 H=normalize(V+sunDir);
    vec2 miss=H.xz/max(.04,H.y)-slope;
    float m2=dot(miss,miss);
    float glints=5.4*exp(-m2*515.)+.53*exp(-m2*55.);
    // More of the high moon reaches the eye through the sloping wavelets.
    vec2 across=normalize(vec2(sunDir.z,-sunDir.x));
    float crossPath=dot(V.xz,across)+.21*slope.y;
    float moon=exp(-crossPath*crossPath*157.)*max(dot(-V.xz,sunDir.xz),0.);
    color+=mix(vec3(1.,.61,.34),vec3(.113,.205,.32),night)*glints;
    color+=vec3(.08,.18,.245)*moon*night*(.52+abs(b.z)+.81*c.z);
    float bank=sin(p.x*.018+t*.049)+sin(p.y*.046-p.x*.015-t*.065);
    float fog=(night+dawn)*smoothstep(32.,240.,d)*(.12+.04*bank);
    color=mix(color,mix(vec3(.48,.27,.26),vec3(.085,.13,.21),night),fog);
    return mix(color,mix(vec3(.26,.18,.16),vec3(.028,.046,.108),night),smoothstep(350.,4400.,d));
  }
  #ifdef DAY
  // The same water at noon: sand shines through it near the shore, then it is jade, and far out as deep blue as the sky.
  vec3 daySea(vec3 V){
    vec2 p=wp.xz-seaOrigin;
    float depth=offshore(p),d=length(cameraPosition-wp),t=clockTime,far=smoothstep(700.,2600.,length(p)),sunk=mix(depth,max(depth,6.+besideLand(wp.xz)*.05),far);
    vec2 q=vec2(p.x+.23*p.y,p.y-.23*p.x);
    vec3 a=texture2D(wind,q*vec2(.012,.021)+t*vec2(.001,.005)).rgb-.5;
    vec3 b=texture2D(wind,vec2(-p.y,p.x)*vec2(.062,.038)+t*vec2(-.009,.003)).rgb-.5;
    vec3 c=texture2D(wind,(q+vec2(a.z,b.z)*.044)*vec2(.106,.21)+t*vec2(.013,.021)).rgb-.5;
    vec2 slope=vec2(a.x-b.y,a.y+b.x)*.26+c.xy*.17;
    vec3 N=normalize(vec3(slope.x,1.,slope.y)),R=reflect(-V,N);
    R.y=abs(R.y);
    float edge=.02+.98*pow(1.-clamp(dot(V,N),0.,1.),5.),open=daySunAt(wp,vec3(0.,1.,0.));
    vec3 body=mix(vec3(.38,.47,.34),vec3(.085,.40,.36),smoothstep(-.4,4.5,sunk+a.z));
    body=mix(body,vec3(.014,.175,.235),smoothstep(3.,20.,sunk+3.*a.z));
    body=mix(body,vec3(.005,.062,.140),smoothstep(14.,120.,sunk+14.*a.z));
    body*=(.92+.30*a.z+.16*b.z)*(ambientSky*.55+dayLight*daySun.y*(.22+.56*open));
    vec3 above=dayMirror(R);
    if(mirrorOn>0.){
      vec4 proj=mirrorVP*vec4(wp.x,-2.,wp.z,1.);
      vec2 uv=proj.xy/proj.w*.5+.5+slope*vec2(.08,.24),border=min(uv,1.-uv);
      above=mix(above,min(textureLod(mirrorTex,uv,.8).rgb,vec3(1.3)),smoothstep(0.,.07,min(border.x,border.y)));
    }
    vec3 color=mix(body,above,edge*.72);
    if(depth<34. && d<110.){
      float foam=saltFilm(p,depth,a,b,c)*(1.-smoothstep(45.,110.,d));
      #ifdef SHALLOWS
        float ring=texture2D(contact,(p+vec2(86.,6.))/vec2(80.,32.)).r;
        float surge=ring+.12*sin(t*2.3+p.y*3.)+.33*a.z;
        foam=max(foam,smoothstep(.18,.51,surge)*(1.-smoothstep(.61,.95,surge))*(.26+.72*abs(c.z))+.13*ring);
      #endif
      color=mix(color,vec3(.80,.83,.80)*(ambientSky*.8+dayLight*daySun.y*open),foam*.92);
    }
    vec3 H=normalize(V+daySun);
    vec2 miss=H.xz/max(.04,H.y)-slope;
    float m2=dot(miss,miss);
    return color+dayLight*open*(4.6*exp(-m2*620.)+.24*exp(-m2*60.));
  }
  #endif
`

// Shared vertex colour path for Blender meshes, city land and water.
// Values match kit.mat(). Only exported lights and markers vary by site.
const grainScale={none:0,stone:9,plaster:5,wood:6,tile:14,leaf:3,cloth:30,soil:4,metal:12,water:.55}
const grainStrength={none:0,stone:.35,plaster:.22,wood:.3,tile:.3,leaf:.35,cloth:.12,soil:.4,metal:.08,water:.25}
const kinds=['M','GOLD','GLOW','WATER','LEAF','CLOTH','LAND','BANK']
// What shines in the evening is one of these by day: 0 paper, wax and paint, 1 a window pane, 2 a flame that is out, 3 a lamp of
// milky glass.
export const lampKind=(name='')=>/window|hotel|honey/.test(name)?1:/flame|wick|phang_prateep/.test(name)?2:/_lamp$/.test(name)?3:0
export function makeSurface(light,geo) {
  const cuts=Array.from({length:6},(_,i)=>new T.Vector4(...(geo.cuts[i]||[1,1,0,0])))
  let wind
  const defaults={
    deep:uniform(new T.Color(light.look?.sea?.deep||'#073555')),shallow:uniform(new T.Color(light.look?.sea?.shallow||'#00a79d')),cuts:uniform(cuts), awaken:uniform(0), lampCount:uniform(0),
    lamps:uniform(Array.from({length:16},()=>new T.Vector4())),
    lampColor:uniform(Array.from({length:16},()=>new T.Color()))
  }
  return function surface(kind,source=null,site=null) {
    const extra=source?.userData||{}
    const detail=extra.detail || (kind==='BANK'?'stone':'plaster')
    const params=light.look?.grain?.[detail]
    const shallows=source?.name==='WATER_sea'
    const ocean=kind==='SEA'||shallows
    const puddle=source?.name==='WATER_rain'
    const defines={}
    if(/^M_sand_(mirror|ripple)$/.test(source?.name)) defines.WET_SAND=1
    if(/^M_wave_stone_/.test(source?.name)) defines.REEF=1
    // Only the land of the city lies in the picture of the satellite.
    const land=kind==='LAND'
    if(land) defines.PHOTO=1
    if(ocean) defines.OCEAN=1
    // A pond on the mountain looks like the waters of the town, but has a level of its own, and no mirror is made for it.
    if(kind==='POND') defines.HILL_POND=1
    if(shallows) defines.SHALLOWS=1
    if(puddle) defines.PUDDLE=1
    if(/^WATER_(phan_tao_)?pond$/.test(source?.name)) defines.POND=1
    if(/^GLOW_(khom|lantern_)/.test(source?.name||'')) defines.PAPER_SHADE=1
    const uniforms={
      ...light.u,...defaults,...land&&photo,...site,
      surfaceKind:uniform(kinds.indexOf(ocean||kind==='POND'?'WATER':kind)), cutLand:uniform(!source),
      tint:uniform(new T.Color(extra.col||'#b09b83')), glow:uniform(extra.glow||4),
      grainScale:uniform(params?.[0]??grainScale[detail]??5),
      roughness:uniform(params?.[4]??grainStrength[detail]??.24),
      wood:uniform(detail==='wood'), wetStone:uniform(/pav|rain|asphalt|plaza|cobble|ground_tile|road/.test(source?.name?.toLowerCase()||'')),
      lampKind:uniform(lampKind(source?.name)),leafy:uniform(/^LEAF_(shade|canopy|tips)$/.test(source?.name)?1:0),
      terraceTile:uniform(source?.name==='M_tile_rose'),cleanPlaster:uniform(source?.name==='M_wall_lime')
    }
    if(shallows)uniforms.contact=uniform(null)
    if(ocean)uniforms.wind=uniform(wind??=windTexture())
    if(ocean||defines.WET_SAND)uniforms.seaOrigin=uniform(new T.Vector2(...seaSite.at_city))
    return new T.ShaderMaterial({
      uniforms,side:T.DoubleSide,defines,transparent:puddle,depthWrite:!puddle,
      // The exported salt ribbons sit at a fixed height over the old waves.
      visible:source?.name!=='M_salt_foam',
      vertexShader:/* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 color;
      #ifdef PUDDLE
        attribute float puddleEdge;
        varying float edgeWet;
      #endif
      #ifdef PAPER_SHADE
        attribute float paperHeight;
        varying vec2 shade;
      #endif
      varying vec3 wp, norm, base;
      uniform int surfaceKind;
      uniform float clockTime;
      ${ocean?tideVertex:''}
      void main(){
        vec4 pos=vec4(position,1.);
        vec3 n=normal;
        #ifdef USE_INSTANCING
          pos=instanceMatrix*pos;
          n=mat3(instanceMatrix)*n;
        #endif
        wp=(modelMatrix*pos).xyz;
        #ifdef OCEAN
          if(mirrorOn<0.){gl_Position=vec4(2.,2.,2.,1.);return;}
          #ifdef SHALLOWS
            tide(wp);
          #endif
        #endif
        #ifdef PUDDLE
          edgeWet=puddleEdge;
        #endif
        #ifdef PAPER_SHADE
          vec4 mount=vec4(0.,0.,0.,1.);
          #ifdef USE_INSTANCING
            mount=instanceMatrix*mount;
          #endif
          vec3 origin=(modelMatrix*mount).xyz;
          shade=vec2(paperHeight,.7+.6*fract(dot(origin,vec3(.7491,.4517,.8315))));
        #endif
        if(surfaceKind==4 || surfaceKind==5){
          float wind=sin(clockTime*1.7+wp.x*.86+wp.z*.52)+.45*sin(clockTime*3.2+wp.y*2.);
          wp.x+=wind*(surfaceKind==4?.054:.084);
          wp.z+=.025*sin(clockTime*2.1+wp.x+wp.y);
        }
        norm=normalize(mat3(modelMatrix)*n);
        base=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
        #include <logdepthbuf_vertex>
      }`,
      fragmentShader:/* glsl */`
      #ifndef HILL_POND
        #define HILL_POND 0
      #endif
      #include <logdepthbuf_pars_fragment>
      ${atmosphere}
      ${noise}
      varying vec3 wp,norm,base;
      uniform int surfaceKind,lampCount;
      uniform float glow,grainScale,roughness,awaken,mirrorOn,dream;
      #ifdef WET_SAND
        uniform vec2 seaOrigin;
      #endif
      uniform vec4 cuts[6],lamps[16];
      uniform vec3 lampColor[16],tint,deep,shallow;
      uniform bool cutLand,wood,wetStone,terraceTile,cleanPlaster;
      #ifdef DAY
      uniform float lampKind,leafy;
      // Blue from above, and from below the warm light that the sunny ground sends back.
      vec3 dayFill(vec3 N){return mix(dayLight*vec3(.185,.155,.118)+ambientSky*.34,ambientSky,clamp(N.y*.5+.5,0.,1.));}
      #endif
      uniform float mirrorY;
      uniform sampler2D mirrorTex,mirrorDepth;
      uniform vec2 mirrorLens;
      ${metres}
      #ifdef PAPER_SHADE
        varying vec2 shade;
      #endif
      uniform mat4 mirrorVP;
      #ifdef PUDDLE
        varying float edgeWet;
      #endif
      ${ocean?seaFragment:''}
      ${land?photoGLSL+photoLand+photoWoods:''}
      vec3 water(vec3 V) {
        if(mirrorOn<0.) discard;
        float t=clockTime;
        vec2 q=wp.xz;
        float d=length(cameraPosition-wp);
        float scale=1./(1.+d*.003);
        vec2 uv=q*vec2(.75,1.64);
        float a=fbm(uv*.42+vec2(t*.26,.07*t));
        float b=fbm(uv*1.97-vec2(.12*t,.5*t)+a);
        float c=grain(uv*6.2+b*3.+vec2(t*.8,0.));
        vec2 bump=vec2(a-.5,b-.5)+.22*(c-.5);
        vec3 N=normalize(vec3(.37*bump.x,1.,.41*bump.y));
        vec3 R=reflect(-V,N);
        float f=pow(1.-clamp(dot(V,N),0.,1.),3.);
        vec3 sea=mix(deep*.52,shallow*.82,a*.72+b*.25);
        sea*=1.-.76*night;
        vec3 mirror=mix(lowSky*.58,midSky,clamp(R.y*2.,0.,1.));
        if(HILL_POND<1&&mirrorOn>0.){
          vec4 p=mirrorVP*vec4(wp,1.);
          vec2 coord=p.xy/p.w*.5+.5+bump*.058;
          if(all(greaterThan(coord,vec2(0.))) && all(lessThan(coord,vec2(1.))))
            mirror=texture2D(mirrorTex,coord).rgb;
        }
        float sparkle=max(dot(R,sunDir),0.);
        #ifdef DAY
          vec3 calm=vec3(0.);
          if((HILL_POND>0||abs(wp.y+1.4)<.08)){
            // Green brown and slow, full of the soil of the north. The sky lies on it.
            float open=daySunAt(wp,vec3(0.,1.,0.)),bright=1.-smoothstep(40.,260.,d);
            vec3 flat1=normalize(mix(vec3(0.,1.,0.),N,.25+.75*bright)),there=HILL_POND<1&&mirrorOn>0.?mirror:dayMirror(R);
            vec3 mud=mix(vec3(.050,.062,.034),vec3(.082,.098,.052),a)*(ambientSky*.8+dayLight*(.25+.75*open)*daySun.y);
            float wide=grain(wp.xz*vec2(.021,.034)+vec2(.02*t,0.));
            calm=mix(mud,there,.04+.78*pow(1.-clamp(dot(V,flat1),0.,1.),4.)+.10*smoothstep(.36,.70,wide))+dayLight*open*pow(sparkle,420.)*2.4*bright;
            if(day>=1.)return calm;
          }
        #endif
        if((HILL_POND>0||abs(wp.y+1.4)<.08)){
          // Keep the city waterways dark. Only shallow glancing angles pick
          // up the whole sky, with copper streaks along the setting sun.
          float facing=pow(max(dot(normalize(R.xz),normalize(sunDir.xz)),0.),6.);
          vec3 pool=mix(vec3(.003,.019,.029),vec3(.009,.066,.057),a)*(1.-.66*night);
          if(HILL_POND>0||mirrorOn<=0.) mirror=mix(midSky*.24,lowSky*.74,facing);
          float rippleDetail=1.-smoothstep(75.,340.,d);
          float ripples=smoothstep(.26,.73,mix(fbm(uv*.039+vec2(.13*t,0.)),b*.74+.26*c,rippleDetail));
          float sheen=.064+.44*f+.105*facing*ripples;
          #ifdef DAY
            return mix(mix(pool,mirror,sheen)+lightColor*(.09*facing*ripples+2.1*pow(sparkle,295.)*rippleDetail),calm,day);
          #endif
          return mix(pool,mirror,sheen)+lightColor*(.09*facing*ripples+2.1*pow(sparkle,295.)*rippleDetail);
        }
        float gold=pow(sparkle,200.)*.85+pow(sparkle,1250.)*6.;
        float line=smoothstep(.744,.77,b+.07*c)*scale;
        return mix(sea,mirror,.15+.68*f)+lightColor*gold+vec3(.65,.85,.86)*line*.44;
      }
      #ifdef DAY
      // The woods of the mountain, and dry grass, gardens and earth of the plain. Close by, the paving of the old town.
      // The floor of the forest: grass, dry leaves, bare red soil. From some steps on it is the green of the woods.
      vec3 forestFloor(vec3 land,float dist){
        if(dist>150.)return land;
        float a=fbm(wp.xz*.16+3.),b=grain(wp.xz*1.35+wp.y*.4),c=grain(wp.xz*5.7+wp.y*1.9);
        vec3 floor1=mix(vec3(.040,.062,.018),vec3(.098,.076,.034),smoothstep(.40,.60,a+.16*(b-.5)));
        floor1=mix(floor1,vec3(.150,.090,.050),smoothstep(.62,.74,a));
        floor1*=(.46+.62*b)*mix(1.,.62+.76*c,1.-smoothstep(12.,60.,dist));
        return mix(floor1,land,smoothstep(40.,150.,dist));
      }
      vec3 dayLand(float dist){
        // West of the plain nothing is paved, however low it lies.
        float hill=max(smoothstep(1.,48.,wp.y),1.-smoothstep(-3760.,-3600.,wp.x)),mid=fbm(wp.xz*.0075+7.);
        float crowns=grain(wp.xz*.052+wp.y*.02)*.62+grain(wp.xz*vec2(.121,.133)+4.)*.38;
        vec3 land;
        if(hill>=1.){
          float near=1.-smoothstep(900.,5200.,dist);
          land=mix(vec3(.028,.058,.022),vec3(.070,.112,.034),smoothstep(.30,.70,mid));
          land=mix(land,vec3(.115,.120,.046),smoothstep(.50,.80,grain(wp.xz*.0016))*.55);
          return forestFloor(land*mix(1.,.50+1.0*crowns,.35+.65*near),dist);
        }
        land=mix(vec3(.105,.128,.055),vec3(.235,.205,.125),smoothstep(.34,.66,mid))*(.80+.40*crowns);
        if(dist<420.){
          vec3 earth=mix(vec3(.105,.125,.070),vec3(.285,.245,.165),fbm(wp.xz*.012))*(.72+.49*fbm(wp.xz*.31));
          if(dist<120.){
            vec2 bricks=wp.xz*vec2(1.9,3.8);
            bricks.x+=.5*mod(floor(bricks.y),2.);
            vec2 seam=abs(fract(bricks)-.5);
            float tiles=.9+.15*hash(floor(bricks))-.24*smoothstep(.47,.492,max(seam.x,seam.y));
            earth*=(.91+.18*grain(wp.xz*38.))*mix(1.,tiles,1.-smoothstep(12.,48.,dist));
          }
          land=mix(earth,land,smoothstep(60.,420.,dist));
        }
        vec3 woods=mix(vec3(.028,.058,.022),vec3(.070,.112,.034),smoothstep(.30,.70,mid))*(.6+.8*crowns);
        woods=forestFloor(woods,dist);
        return mix(mix(land,woods,smoothstep(.05,.45,hill)),vec3(.61,.50,.34)*(.8+.4*crowns),1.-smoothstep(-.5,0.,wp.y));
      }
      #endif
      void main(){
        #include <logdepthbuf_fragment>
        if(mirrorOn<0. && wp.y<mirrorY+.09)discard;
        if(cutLand) for(int i=0;i<6;i++){
          vec4 r=cuts[i];
          if(all(greaterThanEqual(wp.xz,r.xy)) && all(lessThanEqual(wp.xz,r.zw))) discard;
        }
        vec3 N=normalize(norm)*(gl_FrontFacing?1.:-1.);
        vec3 V=normalize(cameraPosition-wp);
        #ifdef PUDDLE
          if(mirrorOn<0.) discard;
          #ifdef DAY
            if(day>.98) discard;
          #endif
          float wet=1.-smoothstep(.72,1.,edgeWet);
          float grit=grain(wp.xz*18.)-.5;
          vec3 asphalt=vec3(.028,.022,.024)*(.72+.28*wet+.15*grit)*(1.-.61*night);
          if(mirrorOn>0.){
            vec4 p=mirrorVP*vec4(wp,1.);
            vec2 uv=p.xy/p.w*.5+.5+vec2(.0009,.0018)*grit;
            vec3 reflection=textureLod(mirrorTex,uv,1.0).rgb;
            float shine=(.084+.46*pow(1.-clamp(V.y,0.,1.),3.))*wet;
            asphalt=mix(asphalt,min(reflection,vec3(3.,2.2,1.5)),shine);
          }else wet*=.63;
          #ifdef DAY
            wet*=1.-day;
          #endif
          gl_FragColor=vec4(haze(asphalt,wp),wet);
          return;
        #endif
        if(surfaceKind==3) {
          #ifdef POND
            // The pond is sheltered. Spread candlelight vertically but keep
            // the dark silhouette of the tree and its paper lanterns intact.
            if(mirrorOn<0.) discard;
            vec3 pool=vec3(.006,.018,.022)*(1.-.34*night);
            if(mirrorOn>0.){
              vec4 p=mirrorVP*vec4(wp,1.);
              vec2 uv=p.xy/p.w*.5+.5;
              float ripple=grain(wp.xz*vec2(3.5,7.4)+clockTime*vec2(.23,.06))-.5;
              uv+=vec2(.0018,.010)*ripple;
              vec2 margin=min(uv,1.-uv);
              float cover=smoothstep(.0,.023,min(margin.x,margin.y));
              vec2 spread=vec2(0.,.008+.007*abs(ripple));
              vec3 image=textureLod(mirrorTex,uv,.35).rgb;
              vec3 streak=.31*(textureLod(mirrorTex,uv-spread,1.05).rgb+
                               textureLod(mirrorTex,uv+spread,1.05).rgb)
                         +.19*(textureLod(mirrorTex,uv-2.4*spread,1.76).rgb+
                               textureLod(mirrorTex,uv+2.4*spread,1.76).rgb);
              float flame=smoothstep(.11,.74,max(image.r,streak.r));
              float grazing=pow(1.-clamp(V.y,0.,1.),4.);
              pool+=mix(image,streak,.39)*cover*mix(.39+.27*grazing,.96,flame);
            }else pool+=midSky*.042;
            #ifdef DAY
              // A green pond under a tree, still enough for the sky and the leaves.
              vec3 green=vec3(.030,.044,.022)*(ambientSky+dayLight*daySun.y*daySunAt(wp,vec3(0.,1.,0.)));
              vec3 still=dayMirror(reflect(-V,vec3(0.,1.,0.)));
              if(mirrorOn>0.){
                vec4 q=mirrorVP*vec4(wp,1.);
                vec2 at=q.xy/q.w*.5+.5+vec2(.0018,.008)*(grain(wp.xz*vec2(3.5,7.4)+clockTime*vec2(.23,.06))-.5);
                still=mix(still,textureLod(mirrorTex,at,.35).rgb,smoothstep(.0,.023,min(min(at.x,1.-at.x),min(at.y,1.-at.y))));
              }
              pool=mix(pool,green+still*(.10+.80*pow(1.-clamp(V.y,0.,1.),4.)),day);
            #endif
            gl_FragColor=vec4(haze(pool,wp),1.);
            return;
          #endif
          #ifdef OCEAN
            #ifdef DAY
              vec3 noon=dayHaze(daySea(V),wp-cameraPosition);
              if(day>=1.){gl_FragColor=vec4(noon,1.);return;}
              if(dream>=1.){gl_FragColor=vec4(mix(seaWater(V),noon,day),1.);return;}
            #endif
            if(dream>=1.){gl_FragColor=vec4(seaWater(V),1.);return;}
          #endif
          vec3 waterColor=haze(water(V),wp);
          #ifdef OCEAN
            if(dream>0.) waterColor=mix(waterColor,seaWater(V),dream);
          #endif
          float edge=smoothstep(6500.,17500.,length(wp-cameraPosition));
          #ifdef DAY
            if(day>=1.){gl_FragColor=vec4(waterColor,1.);return;}
          #endif
          gl_FragColor=vec4(mix(waterColor,mix(mist,lowSky,.58),edge),1.);
          return;
        }
        // The Doi terrace uses very large triangles. Their baked corner shade
        // otherwise becomes a muddy gradient across the whole court and wall.
        vec3 albedo=(terraceTile||cleanPlaster)?tint:base;
        #ifdef WET_SAND
          // Two GLB materials meet 1.30 m inland. Unify the base on both
          // sides so the film can fade across that boundary without a step.
          float beachBlend=dream*(1.-smoothstep(.19,.48,wp.y+2.));
          albedo=mix(albedo,vec3(.41,.271,.161),beachBlend);
          #ifdef DAY
            albedo=mix(albedo,vec3(.66,.55,.39)*(.92+.16*grain(wp.xz*3.1)),day*.62);
          #endif
        #endif
        float dist=length(cameraPosition-wp);
        #ifdef DAY
        if(surfaceKind==6&&day>=1.)albedo=dayLand(dist);
        else
        #endif
        if(surfaceKind==6){
          float hill=smoothstep(1.,48.,wp.y);
          float shore=1.-smoothstep(-.5,.0,wp.y);
          float variation=fbm(wp.xz*.012);
          float ground=fbm(wp.xz*.31);
          vec3 grass=mix(vec3(.045,.084,.049),vec3(.265,.228,.134),variation);
          vec3 green=mix(vec3(.007,.037,.034),vec3(.125,.19,.064),variation*ground*1.85);
          albedo=mix(mix(grass,green,hill),vec3(.61,.43,.24),shore)*(.72+.49*ground);
          if(dist<120.) {
            vec2 bricks=wp.xz*vec2(1.9,3.8);
            bricks.x+=.5*mod(floor(bricks.y),2.);
            vec2 seam=abs(fract(bricks)-.5);
            float mortar=smoothstep(.47,.492,max(seam.x,seam.y));
            float tiles=.9+.15*hash(floor(bricks))-.24*mortar;
            albedo*=(.91+.18*grain(wp.xz*38.))*mix(1.,tiles,(1.-smoothstep(12.,48.,dist))*(1.-hill)*(1.-shore));
          }
        } else if(surfaceKind==7){
          albedo=vec3(.225,.14,.09);
        }
        #ifdef DAY
        if(surfaceKind==2){
          if(lampKind==2.&&day>.6) discard;
          vec3 tone=base,byDay;
          float sun=daySunAt(wp,N),toward=dot(N,daySun);
          if(lampKind==1.){
            // A dark room behind glass, and the sky in the glass.
            float edge=pow(1.-clamp(abs(dot(N,V)),0.,1.),4.);
            vec3 R=reflect(-V,N);
            byDay=(vec3(.028,.034,.038)+tone*.035)*ambientSky+dayMirror(R)*(.09+.62*edge)+dayLight*sun*pow(max(dot(R,daySun),0.),420.)*3.;
          }else{
            if(lampKind==3.)tone=vec3(.74,.72,.66);
            // Thin paper: the sun lights it from the front and shines through from behind.
            #ifdef PAPER_SHADE
              tone=mix(vec3(dot(tone,vec3(.30,.59,.11))),tone,.86)*mix(.80,1.,shade.y*.8)*(.86+.14*smoothstep(.0,.35,shade.x));
              byDay=tone*(dayFill(N)*1.05+dayLight*sun*(.70*max(toward,0.)+.46*max(-toward,0.)+.09));
            #else
              byDay=tone*(dayFill(N)+dayLight*sun*(max(toward,0.)*.86+.24*max(-toward,0.)));
            #endif
          }
          if(day<1.){
            vec3 evening=pow(max(albedo,vec3(0.)),vec3(.73))*(.78+.22*abs(dot(N,V)))*glow*(.59+awaken);
            byDay=mix(evening,byDay,day);
          }
          gl_FragColor=vec4(haze(byDay,wp),1.);
          return;
        }
        #endif
        if(surfaceKind==2){
          float pulse=.94+.06*sin(clockTime*2.7+wp.x+wp.z);
          vec3 paper=pow(max(albedo,vec3(0.)),vec3(.73));
          float hot=max(paper.r,max(paper.g,paper.b));
          paper=mix(paper,vec3(1.,.59,.31)*hot,.18);
          float fold=.78+.22*abs(dot(N,V));
          #ifdef PAPER_SHADE
            float heat=exp(-9.*pow(abs(shade.x-.32),2.));
            paper*=shade.y*mix(vec3(.44,.32,.29),vec3(1.34,1.36,1.18),heat);
          #endif
          gl_FragColor=vec4(haze(paper*glow*pulse*fold*(.59+awaken)*mix(vec3(1.),vec3(.70,.53,.45),dream),wp),1.);
          return;
        }
        if(terraceTile){
          // Exact court axes from build.py: A=atan2(6.83,11.36). Blender
          // north becomes -world Z, so these rows follow the terrace itself.
          vec2 court=vec2(dot(wp.xz,vec2(.8570266,-.5152722)),dot(wp.xz,vec2(-.5152722,-.8570266)));
          if(abs(N.y)>.72){
            vec2 tile=court/vec2(1.5,.75);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 edge=abs(fract(tile)-.5);
            float seam=smoothstep(.477,.498,max(edge.x,edge.y));
            float variation=.96+.09*(hash(floor(tile))-.5)+.055*(grain(court*23.)-.5);
            albedo=mix(tint,vec3(.29,.27,.25),.34)*variation*(1.-.28*seam)*.74;
            // Soft contact at the two timber benches and the lamp bases.
            vec2 local=court-vec2(dot(vec2(-6777.365,-1842.9575),vec2(.8570266,-.5152722)),
                                  dot(vec2(-6777.365,-1842.9575),vec2(-.5152722,-.8570266)));
            float seat=min(abs(local.x-16.5),abs(local.x-21.5));
            float lamp=min(abs(local.x-24.8),abs(local.x-31.2));
            albedo*=.48+.52*smoothstep(.12,.67,length(vec2(max(0.,seat-.72),local.y+25.23)));
            albedo*=.41+.59*smoothstep(.09,.4,length(vec2(lamp,local.y+25.85)));
          }else{
            vec2 face=abs(N.x)>abs(N.z)?wp.zy:wp.xy;
            vec2 course=face/vec2(1.5,.42);
            course.x+=.5*mod(floor(course.y),2.);
            vec2 edge=abs(fract(course)-.5);
            float seam=smoothstep(.46,.493,max(edge.x,edge.y));
            albedo=tint*(.94+.025*(hash(floor(course))-.5))*(1.-.12*seam);
          }
        }else if(cleanPlaster){
          vec2 face=abs(N.x)>abs(N.z)?wp.zy:wp.xy;
          albedo=tint*(.985+.035*(grain(face*1.8)-.5));
        }else if(surfaceKind!=6 && dist<150.){
          vec3 axis=abs(N);
          vec2 tile=axis.y>max(axis.x,axis.z)?wp.xz:(axis.x>axis.z?wp.zy:wp.xy);
          float g=grain(tile*grainScale)+grain(tile*grainScale*.13)-1.;
          #ifdef DAY
            // Bright light shows the pores of stone and plaster, close by.
            float pores=day*(1.-smoothstep(5.,26.,dist));
            if(pores>0.)g=mix(g,g*.55+.62*(grain(tile*grainScale*3.7)-.5)+.62*(grain(tile*grainScale*11.)-.5),pores);
          #endif
          albedo*=clamp(1.+g*roughness*1.65,.55,1.55);
          N=normalize(N+vec3(g,.0,-g)*roughness*.3);
        }
        float nl=max(0.,dot(N,sunDir));
        vec3 fill=mix(ambientSky*vec3(.68,.46,.43),ambientSky,clamp(N.y*.6+.52,0.,1.));
        #ifdef DAY
          float sun=nl>0.||surfaceKind==4||surfaceKind==1?daySunAt(wp,normalize(norm)*(gl_FrontFacing?1.:-1.)):0.;
          nl*=sun;
          fill=mix(fill,dayFill(N),day);
          if(surfaceKind==6&&day<1.)albedo=mix(albedo,dayLand(dist),day);
          if(leafy>0.){
            // Bunches of leaves with dark gaps between them, instead of the flat sides of a cut stone.
            vec2 hang=vec2(wp.x+wp.z,wp.y*1.25+.35*(wp.x-wp.z));
            float bunch=grain(hang*2.1)*.55+grain(hang*5.7+wp.z)*.45,leaf=grain(hang*17.+3.);
            float fine1=1.-smoothstep(35.,140.,dist);
            albedo*=mix(1.,(.42+1.05*smoothstep(.22,.78,bunch))*(.72+.56*leaf),day*(.35+.65*fine1));
            nl*=mix(1.,.55+.9*bunch,day);
          }
          // Dry asphalt and stone are grey. The green in them was meant for orange light.
          if(wetStone)albedo=mix(albedo,vec3(dot(albedo,vec3(.36,.52,.12)))*vec3(1.13,1.,.87)*1.12,.72*day*(1.-smoothstep(.05,.22,max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b)))));
        #endif
        #ifdef PHOTO
          // From the air, and far away, the land has the colours it has today.
          float real=photoShare(dist,cameraPosition.y-wp.y)*smoothstep(-.5,-.02,wp.y);
          if(real>0.){
            vec3 today=photoGround(wp,dist);
            #ifdef DAY
              today*=mix(.84,1.,day);
            #else
              today*=.84;
            #endif
            albedo=mix(albedo,today,real);
          }
          if(wp.y>3.&&dist<1150.)albedo=photoWoods(albedo,wp,dist);
        #endif
        vec3 lit=albedo*(fill+lightColor*nl);
        #ifdef DAY
        if(!cutLand) lit*=mix(1.21+.23*smoothstep(75.,640.,dist),1.,day);
        #else
        if(!cutLand) lit*=1.21+.23*smoothstep(75.,640.,dist);
        #endif
        #ifdef DAY
          // Leaves glow green where the sun shines through them, and gold shows what is around it.
          if(surfaceKind==4) lit+=albedo*vec3(.95,1.08,.62)*lightColor*sun*(.12+.34*max(-dot(N,sunDir),0.));
          if(surfaceKind==1){
            vec3 R=reflect(-V,N);
            lit=mix(lit,albedo*(lit/max(albedo,vec3(.02))*.45+dayMirror(R)*.95+lightColor*sun*(1.6*pow(max(dot(R,sunDir),0.),14.)+5.*pow(max(dot(R,sunDir),0.),90.))),day);
          }
        #else
        if(surfaceKind==4) lit+=albedo*lightColor*.44*abs(dot(N,sunDir));
        if(surfaceKind==1) {
          vec3 R=reflect(-V,N);
          lit+=albedo*(.22*lowSky+pow(max(dot(R,sunDir),0.),19.)*lightColor*3.+.25);
        }
        #endif
        #ifdef DAY
        if(day<1.)
        #endif
        if(dist<150.) for(int i=0;i<16;i++){
          if(i>=lampCount) break;
          vec3 dir=lamps[i].xyz-wp;
          if(dot(dir,dir)>=lamps[i].w*lamps[i].w)continue;
          float falloff=1.-length(dir)/lamps[i].w;
          lit+=lampColor[i]*albedo*(.26+max(dot(normalize(dir),N),0.))*falloff*falloff*(3.8+awaken*4.);
        }
        #ifdef DAY
        if(day<.5)
        #endif
        if(wetStone && N.y>.8 && mirrorOn>0. && dist<65.){
          vec4 q=mirrorVP*vec4(wp,1.);
          vec2 uv=q.xy/q.w*.5+.5;
          float fleck=grain(wp.xz*10.)-.5;
          // How far away the reflected object is. Light spreads farther on
          // rough stone as the object rises away from its contact.
          float objectZ=metres(texture2D(mirrorDepth,uv).x,mirrorLens);
          float blur=clamp(log2(1.+abs(objectZ-q.w)*.83),.55,3.5);
          vec3 refl=textureLod(mirrorTex,uv+vec2(fleck*.002,fleck*.0035),blur).rgb;
          float shine=.6*(.076+.225*pow(1.-clamp(dot(N,V),0.,1.),2.));
          lit=mix(lit,min(refl,vec3(3.,2.3,1.9)),shine*(1.-smoothstep(24.,65.,dist)));
        }
        #ifdef WET_SAND
          // Estimate the last high water from the travelling wave phase.
          // The retreat leaves a thin film for most of the next period.
          if(dream>0. && mirrorOn>=0. && wp.y< -1.79){
            vec2 p=wp.xz-seaOrigin;
            float height=wp.y+2.;
            float phase=clockTime*1.25+.42*sin(p.x*.7);
            float grains=grain(p*32.)-.5;
            // A rise of 1/6 m spans 1.5 m on the 1:9 beach.
            float run=.101+.018*sin(phase-1.28)+.016*grains;
            float wet=1.-smoothstep(run-.08333,run+.08333,height);
            vec3 sand=vec3(.167,.102,.069)*(1.-.74*night)*(.98+.11*grains);
            vec3 reflected=mix(vec3(.32,.196,.161),vec3(.042,.056,.11),night);
            #ifdef DAY
              sand=mix(sand,lit*.56*(.98+.11*grains),day);
              reflected=mix(reflected,dayMirror(reflect(-V,vec3(0.,1.,0.))),day);
            #endif
            if(mirrorOn>0.){
              vec4 q=mirrorVP*vec4(wp.x,-2.,wp.z,1.);
              vec2 uv=q.xy/q.w*.5+.5+vec2(.002,.004)*grains;
              vec2 border=min(uv,1.-uv);
              reflected=mix(reflected,textureLod(mirrorTex,uv,2.25).rgb,
                smoothstep(.0,.09,min(border.x,border.y)));
            }
            vec3 R=reflect(-V,vec3(0.,1.,0.));
            float sun=pow(max(0.,dot(R,sunDir)),130.);
            float sheen=.115+.42*pow(1.-max(V.y,0.),3.);
            sand=mix(sand,min(reflected,vec3(1.8,1.35,1.2)),sheen);
            sand+=lightColor*sun*.42;
            #ifdef DAY
            if(day<1.)
            #endif
            for(int i=0;i<16;i++){
              if(i>=lampCount)break;
              vec3 delta=lamps[i].xyz-wp;
              float light=pow(max(dot(R,normalize(delta)),0.),95.);
              sand+=lampColor[i]*light*5./(1.+.08*dot(delta,delta));
            }
            lit=mix(lit,sand,wet*dream);
          }
        #endif
        #ifdef REEF
          // A low wet highlight on the exposed shale facing the sunset.
          float sheen=pow(max(dot(reflect(-V,N),sunDir),0.),9.);
          lit+=dream*(albedo*vec3(.24,.21,.16)+lightColor*sheen*.16);
        #endif
        gl_FragColor=vec4(haze(lit,wp),1.);
      }`
    })
  }
}
