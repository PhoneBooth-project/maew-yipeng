// The bright day: blue air one can look through, heaps of cloud made by a shader, the soft shadows they draw over the city and
// the short ones of a sun that stands high.
//
// The three hours of the lantern night know nothing of this. Their shaders stay letter by letter what they were: a material of
// our own has DAY only by day, and one of three.js meets a fog that is no FogExp2. So each has a second program for the day.
import * as T from 'three'
import {reversed} from './depth.js'

const uniform=value=>({value}),n=x=>x.toFixed(1)

// Metres. The clouds begin `base` above the city, a little higher than the top of Doi Suthep, and the greatest are `deep` high.
// The pattern repeats after `tile`, the puffs they are made of after `puff`. `wind`: metres per second, out of the north-east
// as in the cool season.
export const CLOUDS={base:1500,deep:1750,tile:20480,puff:2048,wind:[-5.6,3.9]}
const {base:BASE,deep:DEEP,tile:TILE,puff:PUFF}=CLOUDS

// The sky above the horizon on a square picture: the zenith in the middle, the horizon along the edge, where most dots are.
const LOW=1.5
export function domeSpot([x,y,z]){
  const s=Math.abs(x)+Math.abs(z)+LOW*Math.max(y,0),a=x/s,b=z/s
  return [(a+b)*.5+.5,(a-b)*.5+.5]
}
export function domeRay(u,v){
  const e=u*2-1,f=v*2-1,x=(e+f)/2,z=(e-f)/2,y=(1-Math.abs(x)-Math.abs(z))/LOW,l=Math.hypot(x,y,z)||1
  return [x/l,y/l,z/l]
}
const domeGLSL=/* glsl */`
vec2 domeSpot(vec3 d){
  vec2 p=d.xz/(abs(d.x)+abs(d.z)+${n(LOW)}*max(d.y,0.));
  return vec2(p.x+p.y,p.x-p.y)*.5+.5;
}
vec3 domeRay(vec2 uv){
  vec2 e=uv*2.-1.,p=vec2(e.x+e.y,e.x-e.y)*.5;
  return normalize(vec3(p.x,(1.-abs(p.x)-abs(p.y))/${n(LOW)},p.y));
}`

// How far the pattern of the clouds has gone after so many seconds. It comes back to the same place, so that the numbers stay small.
export const drift=seconds=>CLOUDS.wind.map(v=>((v*seconds)%TILE+TILE)%TILE)

// The part of the sun that reaches a spot, and what the air does to a colour on its way to the eye. For every shader of the
// day, those of three.js too: they get the same uniforms, see share().
// DAY is 1 while the morning turns into day, for the slider of the photo mode, and 2 when it is day: then nothing of the
// evening is left in the program.
export const dayGLSL=/* glsl */`
#if DAY==2
const float day=1.;
#else
uniform float day;
#endif
uniform vec3 daySun,dayLow,dayMid,dayHigh,dayLight;
uniform sampler2D dayShade;
uniform vec2 dayDrift;
uniform highp sampler2DShadow dayNear,dayFar,dayMoving;
uniform vec4 dayRooms[3];
uniform vec2 dayDepths[3];
uniform mat3 dayAxes;
// Four looks, each one is four dots of the map: a soft edge of about two and a half dots.
float dayLook(highp sampler2DShadow map,vec3 at,float dot1){
  vec4 o=vec4(-.95,-.35,.35,.95)*dot1;
  return .25*(texture(map,vec3(at.xy+o.yx,at.z))+texture(map,vec3(at.xy+o.wy,at.z))+
    texture(map,vec3(at.xy+o.zw,at.z))+texture(map,vec3(at.xy+o.xz,at.z)));
}
// A room: the middle, half of the width and how many dots across. In the middle 1, at the edge 0.
vec3 dayRoom(vec4 room,vec2 depths,vec3 s,out float inside){
  vec2 q=(s.xy-room.xy)/room.z;
  inside=room.z>0.?1.-smoothstep(.86,.98,max(abs(q.x),abs(q.y))):0.;
  float far=(depths.x-s.z)/depths.y;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    far=1.-far;
  #endif
  return vec3(q*.5+.5,far);
}
float dayClouds(vec3 p){
  vec2 q=p.xz+daySun.xz*((${n(BASE)}-p.y)/max(.1,daySun.y))-dayDrift;
  return texture2D(dayShade,q/${n(TILE)}).r;
}
float daySunAt(vec3 p,vec3 N){
  float open=1.,near=0.,wide=0.,moving=0.;
  // A step off the wall and towards the sun, so that nothing shades itself. More where the light only grazes.
  float graze=1.-clamp(dot(N,daySun),0.,1.);
  vec3 s=dayAxes*p,a=dayAxes*N,at;
  float d=2.*dayRooms[0].z/dayRooms[0].w;
  at=dayRoom(dayRooms[0],dayDepths[0],s+a*d*(.9+1.8*graze)+vec3(0.,0.,d*1.6),near);
  if(near>0.)open=mix(1.,dayLook(dayNear,at,1./dayRooms[0].w),near);
  if(near<1.){
    d=2.*dayRooms[1].z/dayRooms[1].w;
    at=dayRoom(dayRooms[1],dayDepths[1],s+a*d*(.8+1.6*graze)+vec3(0.,0.,d*1.2),wide);
    if(wide>0.){
      float o=.4/dayRooms[1].w;
      open*=mix(1.,.5*(texture(dayFar,vec3(at.xy+vec2(o,-o),at.z))+texture(dayFar,vec3(at.xy+vec2(-o,o),at.z))),wide*(1.-near));
    }
  }
  d=2.*dayRooms[2].z/dayRooms[2].w;
  at=dayRoom(dayRooms[2],dayDepths[2],s+a*d*(.9+1.8*graze)+vec3(0.,0.,d*2.),moving);
  if(moving>0.)open=min(open,mix(1.,dayLook(dayMoving,at,1./dayRooms[2].w),moving));
  // In the morning they come little by little.
  return mix(1.,open*dayClouds(p),smoothstep(0.,.6,day));
}
// The light of the air itself, near the ground. Whiter and brighter towards the sun.
vec3 dayAir(float c){
  return mix(dayLow,dayMid,.34)*(.90+.16*c*c)+dayLight*(.035*pow(c,5.)+.05*pow(c,32.));
}
// What a pane, gold or water sees in this direction: the sunny ground below, the sky above.
vec3 dayMirror(vec3 R){
  return mix(mix(dayLight*vec3(.19,.165,.13),dayAir(max(dot(R,daySun),0.)),smoothstep(-.12,.04,R.y)),mix(dayMid,dayHigh,.35),smoothstep(.02,.75,R.y));
}
// Clean air after the rains: far things turn blue, but the mountain ten kilometres away keeps its valleys. Higher up it is thinner.
vec3 dayHaze(vec3 color,vec3 ray){
  float d=length(ray),k=clamp(ray.y/1100.,-3.,3.);
  float thin=exp(-max(cameraPosition.y,0.)/1100.)*(abs(k)<.002?1.:(1.-exp(-k))/k);
  vec3 left=exp(-max(0.,d-60.)*thin*vec3(3.0e-5,4.1e-5,6.3e-5));
  return color*left+dayAir(max(0.,dot(ray/max(d,.01),daySun)))*(1.-left);
}
`

// The blue, the thin high clouds and the heaps in front of them. The heaps come out of a picture that is drawn piece by piece.
export const daySkyGLSL=/* glsl */`
uniform sampler2D dayDome;
uniform vec4 dayDomeFrom;
uniform vec2 dayDomeDrift;
${domeGLSL}
vec4 dayHeaps(vec3 ray){
  if(ray.y<.004)return vec4(0.);
  // Since the picture was drawn the wind has gone on and the eye has moved: look for the spot of now where it was then.
  float far=min((${n(BASE+DEEP*.25)}-min(cameraPosition.y,${n(BASE-300)}))/ray.y,45000.);
  vec2 went=dayDrift-dayDomeDrift;
  went-=${n(TILE)}*floor(went/${n(TILE)}+.5);
  vec3 spot=cameraPosition+ray*far-vec3(went.x,0.,went.y)-dayDomeFrom.xyz;
  vec2 at=domeSpot(normalize(vec3(spot.x,max(spot.y,.001),spot.z)));
  // Four looks, half a dot apart: the grain of the drawing goes, the soft edges stay.
  vec2 o=vec2(.6,-.6)/vec2(textureSize(dayDome,0));
  return .25*(texture2D(dayDome,at+o.xx)+texture2D(dayDome,at+o.yy)+texture2D(dayDome,at+o.xy)+texture2D(dayDome,at+o.yx));
}
vec3 daySky(vec3 ray){
  float up=max(ray.y,0.),c=max(0.,dot(ray,daySun));
  // The way through the air is long near the horizon. That is where the blue turns pale.
  vec3 col=mix(highSky,midSky,exp(-up*4.4));
  col=mix(col,dayAir(c),exp(-up*15.)*.92);
  col*=1.-.10*smoothstep(.2,1.,up)*(1.-c);
  col+=dayLight*(.055*pow(c,4.)+.10*pow(c,18.)+.42*pow(c,220.));
  vec4 heap=dayHeaps(ray);
  heap.xy=heap.xy*heap.xy*2.;
  // Ice, eight kilometres up. It is behind everything and never hides the blue.
  col=mix(col,vec3(.86,.93,1.02)*(.80+.5*pow(c,6.)),heap.z*.29*(1.-heap.w));
  float disc=smoothstep(.99992,.99997,c);
  col+=dayLight*disc*9.*(1.-heap.w);
  vec3 lit=dayLight*heap.x*.68,shade=vec3(.345,.395,.48)*heap.y;
  col=col*(1.-heap.w)+lit+shade;
  // Below the horizon lies the plain in its haze.
  return mix(dayAir(c),col,smoothstep(-.012,.006,ray.y));
}
`

// ---------------------------------------------------------------- how the clouds are made
const luck=/* glsl */`
uvec3 stir(uvec3 v){
  v=v*1664525u+1013904223u;
  v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
  v^=v>>16u;
  v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
  return v;
}
vec3 luck(ivec3 c){return vec3(stir(uvec3(c)))*(1./4294967295.);}
`
// Round puffs packed side by side, as on a cauliflower: 1 in the middle of one, 0 in the crease between them.
const PUFFS=luck+/* glsl */`
uniform float layer;
float balls(vec3 p,int cells){
  p*=float(cells);
  ivec3 i=ivec3(floor(p));vec3 f=fract(p);float d=1.;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec3 c=ivec3(x,y,z);
    vec3 o=vec3(c)+luck(((i+c)%cells+cells)%cells+cells*3)-f;
    d=min(d,dot(o,o));
  }
  return 1.-d;
}
void main(){
  vec3 p=vec3(coord,layer);
  gl_FragColor=vec4(.58*balls(p,4)+.28*balls(p,8)+.14*balls(p,16),.62*balls(p,16)+.38*balls(p,30),0.,1.);
}`
// Where the heaps stand, seen from above. x: 1 in the middle of one, 0 at its edge and below 0 outside. y: how high it reaches.
// z: kilometres to the edge of the nearest. Great ones, with smaller ones crowding around their feet. In between lies open sky.
// Drawn twice: first the great ones alone, so that every smaller one can ask, once and for all of itself, how near they are.
const HEAPS=luck+/* glsl */`
uniform float second;
uniform sampler2D heaps;
vec3 pick(ivec2 c,int cells,int salt){return luck(ivec3((c%cells+cells)%cells,salt));}
float lattice(vec2 p,int cells,int salt){
  p*=float(cells)/${n(TILE)};
  ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(pick(i,cells,salt).x,pick(i+ivec2(1,0),cells,salt).x,f.x),
    mix(pick(i+ivec2(0,1),cells,salt).x,pick(i+ivec2(1,1),cells,salt).x,f.x),f.y);
}
// One size of heaps. sum: weight, x and y of the greatest; near: metres to the nearest.
struct Stand{int cells;int salt;vec2 often;vec2 wide;vec2 high;};
const Stand GREAT=Stand(8,3,vec2(.04,.66),vec2(.25,.42),vec2(.42,.78));
const Stand MIDDLE=Stand(16,5,vec2(0.),vec2(.24,.46),vec2(.20,.42));
const Stand SMALL=Stand(32,9,vec2(0.),vec2(.22,.46),vec2(.07,.17));
float around(vec2 p,Stand s,out vec2 best,inout float near,vec2 alone){
  float cell=${n(TILE)}/float(s.cells),top=-9.;
  ivec2 i=ivec2(floor(p/cell));
  best=vec2(-9.,s.high.x);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec2 c=i+ivec2(x,y);
    vec3 a=pick(c,s.cells,s.salt),b=pick(c,s.cells,s.salt+1);
    vec2 middle=(vec2(c)+.10+.80*a.xy)*cell;
    // The great ones stand together in some parts of the sky and leave others open. The smaller ones like their company.
    float often,by=second>0.?textureLod(heaps,middle/${n(TILE)},0.).x:0.;
    if(alone.y>0.)often=mix(alone.x,alone.y,smoothstep(-2.4,-.1,by)*(1.-smoothstep(.45,.8,by)));
    else often=mix(s.often.x,s.often.y,smoothstep(.38,.62,lattice(middle,5,41)));
    if(a.z>often)continue;
    float r=cell*mix(s.wide.x,s.wide.y,b.x),turn=b.y*3.1416;
    vec2 d=p-middle;d=vec2(d.x*cos(turn)+d.y*sin(turn),d.y*cos(turn)-d.x*sin(turn));d.x*=.78;
    float l=length(d),q=1.-l*l/(r*r);
    near=min(near,l-r);
    if(q>best.x)best=vec2(q,mix(s.high.x,s.high.y,.6*b.x+.4*b.z));
  }
  return best.x;
}
void main(){
  vec2 p=coord*${n(TILE)};
  // Not one of them is round.
  p+=300.*(vec2(lattice(p,30,51),lattice(p,30,52))-.5)+80.*(vec2(lattice(p,90,53),lattice(p,90,54))-.5);
  float near=9000.;
  vec2 one,two,three;
  if(second<.5){
    around(coord*${n(TILE)},GREAT,one,near,vec2(0.));
    gl_FragColor=vec4(one,near*.001,1.);
    return;
  }
  around(p,GREAT,one,near,vec2(0.));
  around(p,MIDDLE,two,near,vec2(.03,.80));
  around(p,SMALL,three,near,vec2(.018,.50));
  // Where two of them grow into each other the seam is soft.
  vec3 w=exp(4.*clamp(vec3(one.x,two.x,three.x),-4.,1.));
  float q=log(w.x+w.y+w.z)/4.;
  gl_FragColor=vec4(q,(one.y*w.x+two.y*w.y+three.y*w.z)/(w.x+w.y+w.z),near*.001,1.);
}`
// Above 0 inside a cloud. `q`: metres, with the wind taken off. The bottom is flat, that is the height where the vapour turns to drops.
const field=/* glsl */`
uniform highp sampler3D puffs;
uniform sampler2D heaps;
// The map has a dot every twenty metres. Read along a smooth curve nobody sees them, not even in a cloud right overhead.
vec3 heapAt(vec2 uv){
  vec2 size=vec2(textureSize(heaps,0)),s=uv*size-.5,i=floor(s),f=s-i,g=1.-f;
  vec2 a=g*g*g/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,d=f*f*f/6.,c=1.-a-b-d,k=a+b;
  vec4 at=vec4(i-.5+b/k,i+1.5+d/(c+d))/size.xyxy;
  return mix(mix(textureLod(heaps,at.zw,0.).xyz,textureLod(heaps,at.xw,0.).xyz,k.x),mix(textureLod(heaps,at.zy,0.).xyz,textureLod(heaps,at.xy,0.).xyz,k.x),k.y);
}
// free: metres that are certainly without a cloud.
float inside(vec3 q,float fine,float blur,out float free){
  float h=(q.y-${n(BASE)})/${n(DEEP)};
  vec3 heap=fine>0.&&blur<1.?heapAt(q.xz/${n(TILE)}):textureLod(heaps,q.xz/${n(TILE)},0.).xyz;
  float high=heap.y,up=(h-high*.14)/(high*.86),f=heap.x-up*up*(up<0.?.35:1.);
  free=max(0.,heap.z*520.-120.)+max(0.,(h-high*1.25)*${n(DEEP*.5)});
  if(f<-.75||h<-.03)return min(f,-.02);
  vec2 puff=textureLod(puffs,q/${n(PUFF)},blur).rg;
  f+=(puff.r-.63)*(.95+.35*up)*(1.+.9*smoothstep(.22,.08,high));
  // Small puffs on the great ones. They are only looked up where they can matter.
  if(fine>0.&&f>-.35&&f<.45)puff.g=textureLod(puffs,q*${n(4.7)}/${n(PUFF)}+.37,blur+1.2).r-.08;
  f+=(puff.g-.55)*fine*.056/max(high,.10);
  // A flat bottom that frays.
  return min(f,(h-.012+.05*(puff.r-.6)+.02*fine*(puff.g-.5))*7.);
}
float inside(vec3 q,float fine,float blur){float free;return inside(q,fine,blur,free);}
`
// What the sun loses on its way through the clouds, for every spot of the plane they stand on.
const SHADE=field+/* glsl */`
uniform vec3 daySun;
void main(){
  vec3 at=vec3(coord.x*${n(TILE)},${n(BASE)},coord.y*${n(TILE)}),way=daySun/max(.2,daySun.y);
  float thick=0.;
  for(int i=0;i<20;i++){
    vec3 q=at+way*(float(i)+.5)*${n(DEEP/20)};
    thick+=clamp(inside(q,0.,2.)*6.,0.,1.);
  }
  gl_FragColor=vec4(.30+.70*exp(-thick*.62),0.,0.,1.);
}`
// The picture of the whole sky: how much of the sun and how much of the blue each heap sends here, the ice above, and how much
// of the sky is covered.
const DOME=domeGLSL+field+/* glsl */`
uniform vec3 daySun,eye;
uniform vec2 dayDrift;
uniform float steps,thinClouds,round1,keep;
uniform sampler2D before1;
uniform vec4 beforeFrom;
uniform vec2 beforeDrift;
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float value(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+1.),f.x),f.y);
}
float ice(vec3 d){
  if(d.y<.03)return 0.;
  vec2 p=(eye.xz-dayDrift*.6+d.xz*(8200.-eye.y)/d.y)/5200.;
  // Drawn out along the wind up there, with hooks where it falls.
  p=vec2(p.x*.80+p.y*.60,(p.y*.80-p.x*.60)*2.9);
  float bend=value(p*.8+3.),a=0.,k=.5;
  p.y+=1.7*bend;
  for(int i=0;i<6;i++){a+=k*value(p);p=mat2(1.6,1.1,-1.1,1.6)*p+vec2(2.7,9.1);k*=.52;}
  float patch1=smoothstep(.38,.72,value(p*.004+vec2(4.,1.))+.35*value((eye.xz+d.xz*8200./d.y)/9000.));
  return smoothstep(.50,.92,a)*patch1*smoothstep(.05,.24,d.y);
}
void main(){
  vec3 d=domeRay(coord);
  vec4 sum=vec4(0.,0.,thinClouds>0.?ice(d):0.,0.);
  if(d.y>.012&&eye.y<${n(BASE+DEEP)}){
    vec3 from=eye-vec3(dayDrift.x,0.,dayDrift.y);
    float t=max(0.,(${n(BASE)}-eye.y)/d.y),end=min((${n(BASE+DEEP*1.12)}-eye.y)/d.y,t+20000.);
    float c=dot(d,daySun),left=1.,light=0.,sky=0.,far=0.,weight=0.;
    // Water drops send most of the light on in the direction it had: a bright rim towards the sun.
    float rim=.72+.9*pow(max(0.,c),7.)+.12*c*c;
    // Four neighbours begin at four different depths, and the sky looks at four of them at once: together they are one fine drawing.
    vec2 odd=floor(mod(gl_FragCoord.xy,2.));
    float grain=fract((2.*abs(odd.x-odd.y)+odd.y+.5)*.25+round1*.38196601),went=0.,was=-1.,within=0.;
    t+=grain*50.;
    for(int i=0;i<160;i++){
      if(float(i)>=steps||t>end||left<.012)break;
      vec3 q=from+d*t;
      float blur=clamp(log2(t/5200.),0.,4.),free,f=inside(q,1.,blur,free),dice=fract(grain+float(i)*.6180340);
      float go=(20.+t*.0036)*(.7+.6*dice);
      if(f<=0.){
        within-=1.;was=f;
        went=within>0.?go:max(free,20.+t*.0034);
        t+=went;
        continue;
      }
      // Just come in: back to the edge that lies between the last two looks, so that it is a clean line.
      if(within<=0.){t-=went*clamp(f/(f-was),0.,1.);within=5.;continue;}
      within=5.;
      float thick=clamp(f*7.,0.,1.);
      float h=(q.y-${n(BASE)})/${n(DEEP)};
      // How much cloud lies between here and the sun.
      float before=0.,reach=0.;
      for(int j=0;j<6;j++){
        float s=42.*pow(1.72,float(j));
        before+=s*clamp(inside(q+daySun*(reach+s*(.25+.5*dice)),0.,blur+.5*float(j))*7.,0.,1.);
        reach+=s;
      }
      float tau=before*.016;
      float lit=rim*.70*exp(-tau)+.34*exp(-tau*.28)+.12*exp(-tau*.06);
      // Light from the blue above and, less, from the ground below. Deep inside and in the creases it is dim.
      float sky1=mix(.62,1.,smoothstep(.0,.5,h))*mix(1.,.66,smoothstep(.05,.7,f));
      float gone=1.-exp(-thick*go*.020),part=left*gone;
      light+=part*lit;sky+=part*sky1;far+=part*t;weight+=part;
      left*=1.-gone;
      went=go;was=f;
      t+=go;
    }
    if(weight>0.){
      // Far ones are pale: the air in front of them has the colour of the sky behind.
      float clear=exp(-far/weight/26000.)*smoothstep(.012,.045,d.y);
      sum.xy=sqrt(clamp(vec2(light,sky)*clear*.5,0.,1.));
      sum.w=(1.-left)*clear;
    }
  }
  // Laid over what was drawn before, looked up where the wind has carried it. The grain of the steps goes away.
  if(keep>0.&&d.y>.004){
    float reach=min((${n(BASE+DEEP*.25)}-min(eye.y,${n(BASE-300)}))/d.y,45000.);
    vec2 moved=dayDrift-beforeDrift;
    moved-=${n(TILE)}*floor(moved/${n(TILE)}+.5);
    vec3 spot=eye+d*reach-vec3(moved.x,0.,moved.y)-beforeFrom.xyz;
    sum=mix(sum,texture2D(before1,domeSpot(normalize(vec3(spot.x,max(spot.y,.001),spot.z)))),keep);
  }
  gl_FragColor=sum;
}`

function clouds(u){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  quad.frustumCulled=false
  const own={puffs:uniform(null),heaps:uniform(null),second:uniform(0),layer:uniform(0),eye:uniform(new T.Vector3()),steps:uniform(110),thinClouds:uniform(1),round1:uniform(0),keep:uniform(0),before1:u.dayDome,beforeFrom:u.dayDomeFrom,beforeDrift:u.dayDomeDrift,
    daySun:u.daySun,dayDrift:uniform(new T.Vector2())}
  const pass=fragmentShader=>new T.ShaderMaterial({uniforms:own,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 coord;'+fragmentShader})
  const picture=(size,options)=>new T.WebGLRenderTarget(size,size,{depthBuffer:false,minFilter:T.LinearFilter,...options})
  let domes=null,making=null,light=null,hurry=false,idle=false,shown=0,piece=0,drawn=null,small=null
  const shadeFor=new T.Vector3()
  function draw(renderer,material,target,layer=0){
    quad.material=material
    renderer.setRenderTarget(target,layer)
    renderer.render(quad,flat)
  }
  const shade=pass(SHADE),dome=pass(DOME)
  // Everything the clouds are made of, in small steps: some of them fit into every picture of the dawn.
  function* make(renderer,lite){
    small=lite
    for(const t of [own.puffs.value,own.heaps.value,...domes??[]])(t?.renderTarget??t)?.dispose()
    light?.dispose()
    const size=lite?64:128,puffs=new T.WebGL3DRenderTarget(size,size,size,{depthBuffer:false,format:T.RGFormat,
      minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping})
    puffs.texture.wrapR=T.RepeatWrapping
    const maker=pass(PUFFS),places=pass(HEAPS)
    // The graphics driver builds them on the side. Who has the time waits until they are done.
    for(const m of [maker,places,shade,dome]){
      quad.material=m
      renderer.compile(quad,flat)
      if(!hurry)yield
    }
    while(!hurry&&[maker,places,shade,dome].some(m=>renderer.properties.get(m).currentProgram?.isReady()===false))yield
    for(let i=0;i<size;i++){
      own.layer.value=(i+.5)/size
      // The smaller copies of it, once, with the last slice.
      puffs.texture.generateMipmaps=i===size-1
      draw(renderer,maker,puffs,i)
      if(i%8===7)yield
    }
    own.puffs.value=puffs.texture
    yield
    const wide={type:T.HalfFloatType,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping}
    const great=picture(512,wide),map=picture(lite?512:1024,wide)
    own.second.value=0;own.heaps.value=null
    draw(renderer,places,great)
    own.second.value=1;own.heaps.value=great.texture
    yield
    draw(renderer,places,map)
    own.heaps.value=map.texture
    yield
    great.dispose();maker.dispose();places.dispose()
    light=picture(512,{format:T.RedFormat,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    light.texture.anisotropy=4
    u.dayShade.value=light.texture
    shadeFor.set(0,0,0)
    domes=[0,1].map(()=>picture(lite?1024:2048,{}))
    own.steps.value=lite?64:130
    own.thinClouds.value=lite?0:1
    drawn=null
  }
  // One of 64 pieces in every other picture. Everything at once when nothing is there yet, or when the eye is somewhere else.
  const PIECES=8
  function begin(eye,time){
    own.eye.value.copy(eye)
    own.dayDrift.value.fromArray(drift(time))
    own.round1.value=(own.round1.value+1)%64
    piece=0
  }
  function finish(time){
    shown=1-shown
    u.dayDome.value=domes[shown].texture
    u.dayDomeFrom.value.set(...own.eye.value.toArray(),0)
    u.dayDomeDrift.value.copy(own.dayDrift.value)
    drawn={eye:own.eye.value.clone(),time}
  }
  function sunlit(renderer){
    if(shadeFor.distanceToSquared(u.daySun.value)<1e-6)return false
    shadeFor.copy(u.daySun.value)
    draw(renderer,shade,light)
    drawn=null
    return true
  }
  function next(renderer,time){
    const target=domes[1-shown],part=target.width/PIECES
    target.scissorTest=true
    target.scissor.set(piece%PIECES*part,Math.floor(piece/PIECES)*part,part,part)
    draw(renderer,dome,target)
    return ++piece===PIECES*PIECES
  }
  const elsewhere=(eye,time)=>!drawn||drawn.eye.distanceTo(eye)>420||Math.abs(time-drawn.time)>40
  return {
    get ready(){return Boolean(drawn)},own,
    // At dawn: a little of the first sky of the day. True when it is there.
    ahead(renderer,eye,time,lite){
      if(!domes){
        making??=make(renderer,lite)
        if(making.next().done){sunlit(renderer);begin(eye,time);own.keep.value=0}
        return false
      }
      if(!elsewhere(eye,time))return true
      if(drawn){drawn=null;begin(eye,time);own.keep.value=0}
      for(let i=0;i<3;i++)if(next(renderer,time)){finish(time);begin(eye,time);return true}
      return false
    },
    step(renderer,eye,time,lite){
      if(!domes||lite&&!small){
        if(domes||!making)making=make(renderer,lite)
        hurry=true
        while(!making.next().done);
        hurry=false
      }
      sunlit(renderer)
      if(elsewhere(eye,time)){
        // The first picture of a place is made of three.
        for(let i=0;i<(lite?1:3);i++){
          const to=domes[1-shown]
          begin(eye,time)
          own.keep.value=i/(i+1)
          to.scissorTest=false
          to.viewport.set(0,0,to.width,to.width)
          draw(renderer,dome,to)
          finish(time)
        }
        begin(eye,time)
        return
      }
      // The clouds are in no hurry.
      if(idle=!idle)return
      own.keep.value=.6
      if(next(renderer,time)){finish(time);begin(eye,time)}
    }
  }
}

// ---------------------------------------------------------------- the whole day
export function dayUniforms(){
  const none=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  none.needsUpdate=true
  return {day:uniform(0),daySun:uniform(new T.Vector3(0,1,0)),dayLow:uniform(new T.Color()),dayMid:uniform(new T.Color()),dayHigh:uniform(new T.Color()),dayLight:uniform(new T.Color()),
    dayShade:uniform(none),dayDrift:uniform(new T.Vector2()),dayNear:uniform(null),dayFar:uniform(null),dayMoving:uniform(null),
    dayRooms:uniform([0,1,2].map(()=>new T.Vector4(0,0,0,1))),dayDepths:uniform([0,1,2].map(()=>new T.Vector2(0,1))),dayAxes:uniform(new T.Matrix3()),
    dayDome:uniform(none),dayDomeFrom:uniform(new T.Vector4()),dayDomeDrift:uniform(new T.Vector2())}
}

// The way the sun looks at the world: x across, y up and z towards it. The rows of a turn, for points in metres.
export function sunAxes({x,y,z}){
  const flat=Math.hypot(x,z)||1
  return [[z/flat,0,-x/flat],[-x*y/flat,flat,-z*y/flat],[x,y,z]]
}
// What throws no shadow worth drawing: water, and all that lies flat.
const LIES=/^WATER_|salt_foam|_(ground|roads|paving|grass|soil|line|path_paving|grass_meadow)$|^M_(ground|paving|asphalt|damp_asphalt|soil_street|grass_meadow|sand_\w+|lane_paving|tile_rose|tide_pool|stone_lip|Plaza_rain_stone)$|_(letters|script|foil|honey|wax)$/
const PLACES=new Set(['ping','thaphae','street','chediluang','doisuthep','sea'])
const HERE=['CITY_BUILDINGS','CITY_TREE_LEAVES','CITY_KIT_RAIN_TREES']
const BESIDE=/^(CITY_LAMP_POSTS|POWER_POLES|POWER_POLE_LAMPS|POTTED_PLANTS|RIDE_HEDGES|PARKED_MOTORBIKES)$/
const throws=new WeakMap()
function standsUp(mesh){
  let yes=throws.get(mesh)
  if(yes===undefined){
    const {name='',transparent,userData}=mesh.material??{},g=mesh.geometry
    if(!g.boundingBox)g.computeBoundingBox()
    yes=!transparent&&!LIES.test(name)&&!/^GLOW_.*(flame|wick|prateep)/.test(name)&&g.boundingBox.max.y-g.boundingBox.min.y>.045
    throws.set(mesh,yes)
  }
  return yes
}

// Three pictures of the world as the sun sees it. The first, sharp one covers what is near and is drawn anew only when the eye
// has gone some metres. The second covers the houses and trees farther off, and more of them the higher the eye is. The third
// is small and drawn for every picture: whoever walks and drives.
function shadows(scene,u){
  const list=new T.Scene(),eye=new T.Vector3(),dir=new T.Vector3(),cast=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false,blending:T.NoBlending})
  list.matrixWorldAutoUpdate=false
  list.overrideMaterial=cast
  const names=['dayNear','dayFar','dayMoving'],sizes={full:[2048,3072,1024],lite:[1024,1024,512]}
  const rooms=names.map(()=>({at:null,half:0,wait:0,stamp:-1,camera:new T.OrthographicCamera(-1,1,1,-1,0,1),target:null}))
  for(const r of rooms){r.camera.layers.enableAll();r.camera.matrixAutoUpdate=r.camera.matrixWorldAutoUpdate=false}
  let small=null,sun=new T.Vector3(),axes=null,ground=()=>0
  const basis=new T.Matrix4(),X=new T.Vector3(),Y=new T.Vector3()
  function targets(renderer,lite){
    small=lite
    const turned=reversed(renderer)
    sizes[lite?'lite':'full'].forEach((size,i)=>{
      rooms[i].target?.dispose();rooms[i].target?.depthTexture?.dispose()
      const depth=new T.DepthTexture(size,size,T.UnsignedIntType)
      depth.compareFunction=turned?T.GreaterEqualCompare:T.LessEqualCompare
      depth.minFilter=depth.magFilter=T.LinearFilter
      rooms[i].target=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,depthTexture:depth})
      // All of them now, even those that stay empty high up in the air: a shader that holds a map which is not there draws nothing.
      renderer.initRenderTarget(rooms[i].target)
      rooms[i].at=null
      u[names[i]].value=depth
    })
  }
  function turn(){
    sun.copy(u.daySun.value)
    axes=sunAxes(sun)
    u.dayAxes.value.set(...axes.flat())
    basis.makeBasis(X.fromArray(axes[0]),Y.fromArray(axes[1]),sun)
    for(const r of rooms)r.at=null
  }
  // Draws room i around a spot of the ground.
  function draw(renderer,i,x,y,z,half,depth){
    const r=rooms[i],size=r.target.width,dot=2*half/size,on=axis=>axis[0]*x+axis[1]*y+axis[2]*z
    // On whole dots, so that the edges stay calm when the room moves.
    const cx=Math.round(on(axes[0])/dot)*dot,cy=Math.round(on(axes[1])/dot)*dot,top=on(axes[2])+depth/2,c=r.camera
    if(r.half!==half||c.far!==depth){Object.assign(c,{left:-half,right:half,top:half,bottom:-half,near:0,far:depth});c.updateProjectionMatrix()}
    c.matrixWorld.copy(basis).setPosition(X.fromArray(axes[0]).multiplyScalar(cx).addScaledVector(Y.fromArray(axes[1]),cy).addScaledVector(sun,top))
    c.matrixWorldInverse.copy(c.matrixWorld).invert()
    renderer.setRenderTarget(r.target)
    renderer.render(list,c)
    r.at=[x,y,z];r.half=half
    u.dayRooms.value[i].set(cx,cy,half,size)
    u.dayDepths.value[i].set(top,depth)
  }
  function gather(kind,x,z,half){
    const out=list.children
    out.length=0
    const near=(o,room=0)=>Math.hypot(o.x-x,o.z-z)<half*1.5+room
    for(const o of scene.children){
      if(!o.visible)continue
      if(kind==='moving'){
        if(/^(yaisai|yaisri|SiameseKitten)$/.test(o.name)){
          o.updateWorldMatrix(true,true)
          o.traverse(m=>{if(m.isSkinnedMesh&&m.visible&&!/^Kitten(Fur|Face)/.test(m.name))out.push(m)})
        }else if(o.name.startsWith('TRAFFIC_'))for(const m of o.children){
          if(m.name==='TRAFFIC_RIDE_active'){if(m.visible){m.updateWorldMatrix(true,true);out.push(m)}}
          else if(m.isInstancedMesh&&m.count&&!/far_|headlamps/.test(m.name))out.push(m)
        }
        continue
      }
      if(PLACES.has(o.name)){
        for(const m of o.children)if(m.visible&&m.geometry&&standsUp(m)&&(kind==='near'||m.userData.featureSize>2.2))out.push(m)
      }else if(o.name==='CITY_BUILDINGS'){
        for(const tile of o.children)if(near(tile.userData,360))for(const m of tile.children)if(kind==='near'||m.name!=='DETAIL_SHOPS')out.push(m)
      }else if(o.name==='CITY_SKIN'||o.name==='CITY_KERBS'){
        for(const m of o.children)if(m.count&&(HERE.includes(m.name)||kind==='near'&&BESIDE.test(m.name)))out.push(m)
      }else if(kind==='near'&&o.name==='CityLife'){
        for(const m of o.children)if(m.visible&&m.name.startsWith('NPC_'))out.push(m)
      }else if(o.name==='AIRPORT'){
        // Its squares are 260 m wide, with their middle and their reach in the shape.
        for(const m of o.children)if(m.visible&&m.name==='AIRPORT_HOUSES'&&near(m.geometry.boundingSphere.center,m.geometry.boundingSphere.radius))out.push(m)
      }else if(o.name==='FOREST'){for(const m of o.children)if(m.count&&(kind==='near'||/^FOREST_(PLAIN|THIN)$/.test(m.name)))out.push(m)
      }else if(o.name==='HILL_ROADS'){if(kind==='near')for(const m of o.children)if(m.visible&&m.name==='HILL_RAILS'&&near(m.geometry.boundingSphere.center,120))out.push(m)
      }else if(o.name==='PhanTaoLeafCards')out.push(...o.children)
      else if(kind==='near'&&o.name.startsWith('TRAFFIC_'))for(const m of o.children)if(m.name==='TRAFFIC_RIDE_stops')out.push(m)
    }
  }
  // Houses that are still being built and trees that were packed anew ask for a new picture.
  let watched=null
  function stamp(){
    watched??=['CITY_BUILDINGS','CITY_TREE_LEAVES','CITY_KIT_RAIN_TREES','FOREST_FULL'].map(name=>scene.getObjectByName(name))
    const [houses,...trees]=watched
    return (houses?.children.length??0)+trees.reduce((sum,m)=>sum*4096+(m?.instanceMatrix.version??0),0)
  }
  return {
    rooms,set ground(f){ground=f},
    // Stand-ins that wear the dark coat, so that its programs can be built before they are needed.
    models(){
      const found={}
      scene.traverse(o=>{if(o.isMesh&&!o.material.transparent)found[o.isSkinnedMesh?'skinned':o.isInstancedMesh?'many':'one']??=o})
      return Object.values(found).map(o=>Object.create(o,{material:{value:cast}}))
    },
    step(renderer,camera,lite){
      if(small===null||lite&&!small)targets(renderer,lite)
      if(!sun.equals(u.daySun.value))turn()
      const p=eye.setFromMatrixPosition(camera.matrixWorld)
      camera.getWorldDirection(dir)
      const low=ground(p.x,p.z),high=Math.max(1.5,p.y-low),flat=Math.hypot(dir.x,dir.z)||1e-6
      const reach=dir.y<-.02?high/-dir.y*flat:1e6
      const ahead=far=>{const d=Math.min(reach,far)/flat;return [p.x+dir.x*d,p.z+dir.z*d]}
      const now=stamp()
      // Not both of the great ones in one picture, except for the first time.
      let busy=false
      const still=(i,kind,half,far,slack,pause)=>{
        const r=rooms[i],[x,z]=ahead(far)
        r.wait--
        const moved=!r.at||Math.hypot(r.at[0]-x,r.at[2]-z)>slack||Math.abs(r.at[1]-low)>slack||Math.abs(r.half/half-1)>.12
        if(!moved&&r.stamp===now)return
        if(r.at&&Math.hypot(r.at[0]-x,r.at[2]-z)<4*half&&(busy||r.wait>0))return
        gather(kind,x,z,half)
        draw(renderer,i,x,low,z,half,half*3+160)
        r.stamp=now;r.wait=pause;busy=true
      }
      if(high<60){
        const half=32+high*1.1
        still(0,'near',Math.round(half/6)*6,13+high*.5,6,14)
      }else{u.dayRooms.value[0].z=0;rooms[0].at=null}
      const wide=Math.min(1400,240+high*2.6)
      still(1,'far',wide,wide*.5,wide*.14,24)
      if(high<60){
        const half=high<6?11:24,[x,z]=ahead(high<6?4:12)
        gather('moving',x,z,half)
        draw(renderer,2,x,low,z,half,half*3+60)
      }else u.dayRooms.value[2].z=0
      list.children.length=0
    }
  }
}

export function createDay(scene,u){
  const sky=clouds(u),shade=shadows(scene,u),off=new Map(),none={value:-9/13}
  const seen=new T.Matrix4()
  let last=null
  // Lamps that others light: cars, and the candle on the terrace. By day nobody sees them. A beam on the road is mixed out of
  // two strengths, and at `none` there is nothing left of it.
  function lamps(on){
    scene.traverse(o=>{
      if(/^TRAFFIC_(headlamps|lamplight)$/.test(o.name)||o.parent?.name==='Terrace candle'){
        if(!off.has(o))off.set(o,o.layers.mask)
        o.layers.mask=on?0:off.get(o)
      }else if(o.name==='TRAFFIC_underneath'&&o.material.uniforms?.night)o.material.uniforms.night=on?none:u.night
    })
  }
  return {
    get amount(){return u.day.value},lamps,
    sky,shade,set ground(f){shade.ground=f},
    ahead(renderer,camera,lite){
      const target=renderer.getRenderTarget(),auto=renderer.autoClear
      renderer.autoClear=true
      const there=sky.ahead(renderer,camera.position,u.clockTime.value,lite)
      renderer.setRenderTarget(target)
      renderer.autoClear=auto
      return there
    },
    // Before each picture. Only by day.
    draw(renderer,camera,lite){
      if(!u.day.value)return
      const time=u.clockTime.value
      // The mirror in the water asks first, and then the picture itself.
      if(last===time&&seen.equals(camera.matrixWorld))return
      last=time;seen.copy(camera.matrixWorld)
      u.dayDrift.value.fromArray(drift(time))
      const target=renderer.getRenderTarget(),auto=renderer.autoClear
      renderer.autoClear=true
      sky.step(renderer,camera.position,time,lite)
      shade.step(renderer,camera,lite)
      renderer.setRenderTarget(target)
      renderer.autoClear=auto
    }
  }
}
