// The real ground, seen from above: a picture that the satellite Sentinel-2 took on 11 December 2026, ten metres in a dot. Fields, bare earth,
// woods and the airport have the colours they have today. It comes while somebody already plays, and until then the ground is painted as before.
//
// Close by a dot of ten metres would only be a blur. So near the eye the paving and the grass of the game stay, and from the air trees and
// earth of our own are laid over the colours of the picture.
import {LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace,Texture} from 'three'
import {smooth} from './geography.js'

// Metres from the middle of the old city to the edge of the picture, on every side, and how many dots it has across.
export const REACH=9000,DOTS=1800
// Behind the ridge, where hardly anybody comes, a coarser one goes on: west, north, east, south (city/tools/satellite-west.py).
export const WEST=[-16000,-9800,-7000,6400]
export const photo={photoMap:{value:null},photoWest:{value:null},photoOn:{value:0},photoDots:{value:DOTS},photoRidge:{value:0}}

// How much of the picture somebody sees `far` metres away from a height of `high` metres. The same sum as in the shader.
export const share=(far,high)=>smooth((far+Math.max(0,high)*2.6-130)/420)

export const photoGLSL=/* glsl */`
uniform sampler2D photoMap,photoWest;
uniform float photoOn,photoDots,photoRidge;
float photoShare(float far,float high){return photoOn*smoothstep(130.,550.,far+max(0.,high)*2.6);}
// Between the dots along a smooth curve, so that nobody sees them; far away the small copies of the picture.
vec3 photoNear(vec2 p){
  vec2 uv=(p+${REACH.toFixed(1)})/${(REACH*2).toFixed(1)},s=uv*photoDots-.5,dx=dFdx(uv),dy=dFdy(uv);
  float foot=max(length(dx),length(dy))*photoDots;
  if(foot>.75)return textureGrad(photoMap,uv,dx,dy).rgb;
  vec2 i=floor(s),f=s-i,g=1.-f;
  vec2 a=g*g*g/6.,b=(4.-6.*f*f+3.*f*f*f)/6.,d=f*f*f/6.,c=1.-a-b-d,k=a+b;
  vec4 at=vec4(i-.5+b/k,i+1.5+d/(c+d))/photoDots;
  return mix(mix(textureLod(photoMap,at.zw,0.).rgb,textureLod(photoMap,at.xw,0.).rgb,k.x),mix(textureLod(photoMap,at.zy,0.).rgb,textureLod(photoMap,at.xy,0.).rgb,k.x),k.y);
}
vec3 photoDot(vec2 p){
  vec3 c=photoNear(p);
  vec2 uv=(p-vec2(-16000.,-9800.))/vec2(9000.,16200.),dx=dFdx(uv),dy=dFdy(uv);
  float west=photoRidge*(1.-smoothstep(-8940.,-8620.,p.x));
  return west>0.?mix(c,textureGrad(photoWest,uv,dx,dy).rgb,west):c;
}
`
// `ground`: what the picture says about the land at a spot, as a colour that the light of the game can fall on. Asks for grain() of light.js.
export const photoLand=/* glsl */`
vec3 photoGround(vec3 p,float far){
  vec3 c=photoDot(p.xz);
  // Taken through a kilometre of air and printed bright: deeper, and with more colour.
  float light=dot(c,vec3(.30,.59,.11));
  c=max(vec3(0.),mix(vec3(light),c,1.28));
  c*=.50+.62*light;
  // Where it is green stand trees and bushes, elsewhere lie earth, yards and stubble.
  float green=smoothstep(.012,.075,c.g-max(c.r,c.b)),fine=1.-smoothstep(1300.,4200.,far);
  // The haze over the woods has made them blue: back to the warm green they have from close by.
  c*=mix(vec3(1.),vec3(1.20,1.03,.70),green);
  float close=1.-smoothstep(300.,1700.,far);
  float crowns=grain(p.xz*.105+p.y*.02)*.46+grain(p.xz*vec2(.243,.227)+4.)*.32+mix(.5,grain(p.xz*vec2(.61,.57)+p.y*.1),close)*.22;
  float earth=.55*grain(p.xz*.063+9.)+.30*grain(p.xz*.29)+.15*grain(p.xz*1.1);
  return c*mix(1.,mix(.72+.56*earth,.24+1.52*crowns,green),.25+.75*fine);
}
`
// The woods on the mountain from fifty metres above them: single crowns, bright on the side of the sun, dark between them. Who walks there does not
// see them on the ground, and from a kilometre away they are too small. Asks for hash(), grain() and sunDir.
export const photoWoods=/* glsl */`
vec3 photoWoods(vec3 c,vec3 p,float far){
  float much=smoothstep(3.,16.,p.y)*smoothstep(26.,80.,far)*(1.-smoothstep(420.,1150.,far))*smoothstep(-.004,.03,c.g-max(c.r,c.b));
  if(much<=0.)return c;
  // Bunches of leaves make the edges of a crown ragged.
  float fine=1.-smoothstep(90.,320.,far),bunch=grain(p.xz*.95+p.y*.3),leaf=mix(.5,grain(p.xz*vec2(2.7,2.5)+p.y),fine);
  vec2 q=p.xz/7.8+(vec2(bunch,grain(p.xz*.83+31.))-.5)*.62,i=floor(q),f=q-i,to=vec2(0.);
  float best=9.,luck=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 o=vec2(float(x),float(y)),h=vec2(hash(i+o),hash(i+o+17.3)),d=o+.5+(h-.5)*.75-f;
    float size=.62+.62*fract(h.x*7.3),m=dot(d,d)/(size*size);
    if(m<best){best=m;to=d;luck=h.y;}
  }
  float top=1.-smoothstep(.02,.64,best),side=clamp(.5-.9*dot(to,sunDir.xz),0.,1.);
  vec3 tree=c*(.30+1.08*top*(.50+.85*side))*(.76+.46*luck)*mix(1.,.44+.72*bunch+.40*leaf,.35+.65*fine);
  // No two trees have the same green.
  tree*=mix(vec3(.88,.98,1.06),vec3(1.16,1.03,.84),fract(luck*5.7));
  return mix(c,tree,much);
}
`

// Fetches the picture and lets it come in over two seconds. `size`: fewer dots for a slow device.
export async function bringPhoto({url='./city/satellite.jpg',size=DOTS,fetchImpl=globalThis.fetch}={}){
  const blob=await (await fetchImpl(url)).blob()
  const image=await createImageBitmap(blob,size<DOTS?{resizeWidth:size,resizeHeight:size,resizeQuality:'high'}:undefined)
  const map=new Texture(image)
  map.colorSpace=SRGBColorSpace
  map.flipY=false
  map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter
  map.anisotropy=8
  map.needsUpdate=true
  photo.photoDots.value=image.width
  photo.photoMap.value=map
  return map
}
// The part behind the ridge, for whoever flies that way or that high.
export async function bringWest({url='./city/satellite-west.jpg',fetchImpl=globalThis.fetch}={}){
  const map=new Texture(await createImageBitmap(await (await fetchImpl(url)).blob()))
  map.colorSpace=SRGBColorSpace;map.flipY=false;map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter;map.anisotropy=4;map.needsUpdate=true
  photo.photoWest.value=map;photo.photoRidge.value=1
  return map
}
export function photoStep(dt){if(photo.photoMap.value&&photo.photoOn.value<1)photo.photoOn.value=Math.min(1,photo.photoOn.value+dt/2)}
