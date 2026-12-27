import {Vector2} from 'three'
import {MASTS} from './airport-houses.js'

// The lamps on the high masts light the apron, the aircraft on it and the front of the terminal. For every material that stands there.
// `p`: a spot in the city, `n`: which way it looks, `amount`: how much of the evening there is.
const LAMPS=MASTS.length
export const floodlight=/* glsl */`
uniform vec2 portMasts[${LAMPS}];
vec3 portLight(vec3 p,vec3 n){
  if(p.x<-2260.||p.x>-1836.||p.z<1780.||p.z>2860.)return vec3(0.);
  float sum=0.;
  for(int i=0;i<${LAMPS};i++){
    vec3 to=vec3(portMasts[i].x,23.,portMasts[i].y)-p;
    float d2=dot(to,to);
    if(d2>19600.)continue;
    // They are turned towards the aircraft, west of them; a little goes back to the building.
    float ahead=smoothstep(-26.,24.,to.x);
    sum+=(.14+.86*ahead)*(.22+.78*max(0.,dot(n,to)/sqrt(d2)))/(1.+d2*.00075)*(1.-smoothstep(9000.,19600.,d2));
  }
  return vec3(1.,.95,.85)*sum*.78;
}
`
const masts={value:MASTS.map(m=>new Vector2(...m))}
// Lets the lamps of the apron shine on a material of three.js. `more` comes after it, inside the same step of the program.
export function lit(material,key,{head='',colour='',glow='',vertex='',vertexHead=''}={}){
  material.onBeforeCompile=shader=>{
    shader.uniforms.portMasts=masts
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+vertexHead).replace('#include <begin_vertex>','#include <begin_vertex>\n'+vertex)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+floodlight+head)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+colour)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      {
        vec3 portAt=airRay+cameraPosition;
        #ifdef DAY
          float portDark=1.-day;
        #else
          float portDark=1.;
        #endif
        if(portDark>0.)totalEmissiveRadiance+=portDark*diffuseColor.rgb*portLight(portAt,inverseTransformDirection(normal,viewMatrix));
        ${glow}
      }`)
  }
  material.customProgramCacheKey=()=>'airport-'+key
  return material
}
