// The stations that watch over the real town. FloodBoy looks down at the water with a radar at the end of its arm; DustBoy takes in the
// air at the height of a nose. Where they stand is in city/places.json (kinds "flood" and "dust", see city/NOTICE.md). Drawn by
// ourselves after photographs, half as large again as the real ones, so that one finds them. The town is real, the screen is not:
// it smiles whatever the air is like, no value is shown.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const SIZE=1.5,ARM=1.15,EYE=2.35,NOSE=1.5/SIZE
const WATER=-1.4,NEAR=420,MOTES=46,POLE=.2
const tint=new T.Color()
function painted(shape,hex){
  const g=shape.index?shape.toNonIndexed():shape,n=g.attributes.position.count,c=new Float32Array(n*3);tint.set(hex)
  for(let i=0;i<n;i++)c.set([tint.r,tint.g,tint.b],i*3)
  g.setAttribute('color',new T.BufferAttribute(c,3));return g
}
const box=(w,h,d,x,y,z,hex)=>painted(new T.BoxGeometry(w,h,d).translate(x,y,z),hex),rod=(r,R,h,x,y,z,hex,n=12)=>painted(new T.CylinderGeometry(r,R,h,n).translate(x,y,z),hex)
const soft=(w,h,d,r,x,y,z,hex)=>painted(new RoundedBoxGeometry(w,h,d,3,r).translate(x,y,z),hex)

// Metres of the real thing; z: forward, where the arm of the one points and the screen of the other looks.
export const floodShape=()=>mergeGeometries([
  painted(new T.CylinderGeometry(.13,.27,.3,4).rotateY(Math.PI/4).translate(0,.15,0),0x8f8b83),rod(.032,.032,2.75,0,1.65,0,0xb4babc),
  soft(.24,.34,.13,.018,0,1.5,-.1,0x1c1e21),box(.03,.05,.02,.1,1.5,-.17,0x5a5f63),
  box(.05,.03,ARM,0,EYE,ARM/2,0x202225),box(.03,.03,.4,0,EYE-.17,.18,0x202225),
  rod(.05,.05,.13,0,EYE-.08,ARM-.04,0x17191b,20),rod(.05,.066,.04,0,EYE-.165,ARM-.04,0x2c3033,20),rod(.012,.012,.06,.1,1.7,-.1,0xc79a3c,8)])
export const dustShape=()=>mergeGeometries([
  rod(.15,.17,.05,0,.025,0,0x8f8b83,20),rod(.024,.024,1.24,0,.64,-.045,0xb4babc),
  soft(.18,.215,.075,.02,0,NOSE,.03,0xf1eee4),box(.122,.095,.006,0,NOSE+.025,.069,0x111316),
  ...[[-.075,NOSE+.092],[.075,NOSE+.092],[-.075,NOSE-.092],[.075,NOSE-.092]].map(([x,y])=>painted(new T.CylinderGeometry(.006,.006,.006,8).rotateX(Math.PI/2).translate(x,y,.069),0x9a9d9e)),
  ...[-2,-1,0,1,2].map(i=>box(.012,.03,.004,i*.02,NOSE-.075,.068,0x6d6f70)),
  rod(.007,.007,.86,.05,.47,-.01,0x17191b,6),painted(new T.BoxGeometry(.34,.014,.26).rotateX(.2).translate(0,1.26,.03),0xd9dcd8)])

function picture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const paint=()=>{const g=c.getContext('2d');g.clearRect(0,0,w,h);draw(g,w,h);map.needsUpdate=true};paint()
  document.fonts?.load('600 40px Kanit').then(paint);return map
}
const text=(g,s,x,y,size,color,weight=600)=>{g.font=`${weight} ${size}px Kanit, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y)}
const plate=(g,w,h)=>{g.fillStyle='#fbfaf5';g.beginPath();g.roundRect(4,4,w-8,h-8,18);g.fill();text(g,'FloodBoy',w/2,h*.36,h*.3,'#1d6fb8',700);text(g,'วัดระดับน้ำ',w/2,h*.72,h*.23,'#25323c',500)}
function smile(g,w,h){
  g.fillStyle='#10224a';g.fillRect(0,0,w,h);text(g,'PM2.5',w/2,h*.17,h*.16,'#dfe9ff')
  const x=w/2,y=h*.52,r=h*.21;g.fillStyle='#ffd24a';g.beginPath();g.arc(x,y,r,0,7);g.fill();g.fillStyle='#3a2a08';for(const k of [-1,1]){g.beginPath();g.arc(x+k*r*.38,y-r*.2,r*.11,0,7);g.fill()}
  g.strokeStyle='#3a2a08';g.lineWidth=r*.13;g.lineCap='round';g.beginPath();g.arc(x,y+r*.02,r*.52,.35,Math.PI-.35);g.stroke()
  ;['#46b7e8','#4cc168','#f6d03c','#f2953a','#e2513f'].forEach((c,i)=>{g.fillStyle=c;g.fillRect(w*(.1+i*.16),h*.86,w*.15,h*.055)})
}
const LOG=['#include <common>\n#include <logdepthbuf_pars_vertex>','#include <logdepthbuf_vertex>','#include <common>\n#include <logdepthbuf_pars_fragment>','#include <logdepthbuf_fragment>']

// places: all of places.json. floor(x,z): what one stands on there. light: for the clock and the night.
export function createStations(scene,places,{floor=()=>0,light=null}={}){
  const list=places.filter(p=>p.kind==='flood'||p.kind==='dust').map(p=>{
    const [x,z]=p.at,yaw=p.arm??Math.atan2(p.door[0]-x,p.door[1]-z);return {id:p.id,kind:p.kind,place:p,x,z,y:floor(x,z),yaw}})
  const group=new T.Group();group.name='STATIONS';scene.add(group)
  const floods=list.filter(s=>s.kind==='flood'),dusts=list.filter(s=>s.kind==='dust'),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),one=new T.Vector3(SIZE,SIZE,SIZE)
  const seat=(s,to=m)=>to.compose(new T.Vector3(s.x,s.y,s.z),q.setFromAxisAngle(up,s.yaw),one)
  const body=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.12}),many=(shape,material,of,name,place=s=>seat(s))=>{
    const mesh=new T.InstancedMesh(shape,material,Math.max(1,of.length));mesh.count=of.length;of.forEach((s,i)=>mesh.setMatrixAt(i,place(s)));mesh.name=name;mesh.frustumCulled=false;group.add(mesh);return mesh}
  many(floodShape(),body,floods,'FLOODBOY').castShadow=true
  many(dustShape(),body,dusts,'DUSTBOY').castShadow=true
  // The panel looks south, wherever the arm points.
  const cells=mergeGeometries([box(.42,.02,.31,0,0,0,0xc9ced1),box(.39,.006,.28,0,.011,0,0x14223c),...[-1,0,1].map(i=>box(.004,.002,.28,i*.1,.0145,0,0x8fa3bd)),...[-.5,.5].map(i=>box(.39,.002,.003,0,.0145,i*.09,0x8fa3bd))])
  many(cells,new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.35}),floods,'FLOODBOY_panel',s=>new T.Matrix4().compose(new T.Vector3(s.x,s.y+3.06*SIZE,s.z),new T.Quaternion().setFromEuler(new T.Euler(.28,0,0)),one)).castShadow=true
  many(new T.PlaneGeometry(.2,.12).rotateY(Math.PI).translate(0,1.55,-.167),new T.MeshStandardMaterial({map:picture(400,240,plate),roughness:.6}),floods,'FLOODBOY_label')
  many(new T.PlaneGeometry(.112,.085).translate(0,NOSE+.025,.0735),new T.MeshBasicMaterial({map:picture(448,340,smile),toneMapped:false}),dusts,'DUSTBOY_screen')

  // What the radar does: waves run down from its mouth to the water, and a ring spreads where they meet it.
  const uniforms={clockTime:light?.u?.clockTime??{value:0},night:light?.night??{value:0}},glass={transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms}
  const from=(EYE-.19)*SIZE,beam=new T.CylinderGeometry(.09,.62,1,36,1,true).translate(0,-.5,0)
  const wave=new T.ShaderMaterial({...glass,vertexShader:`${LOG[0]}\nvarying float d;varying vec3 n,e;void main(){d=1.-uv.y;vec4 at=modelMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix*instanceMatrix)*normal);e=normalize(cameraPosition-at.xyz);gl_Position=projectionMatrix*viewMatrix*at;\n${LOG[1]}\n}`,
    fragmentShader:`${LOG[2]}\nuniform float clockTime,night;varying float d;varying vec3 n,e;void main(){\n${LOG[3]}\nfloat f=fract(d*4.-clockTime*.9),band=smoothstep(.0,.12,f)*smoothstep(.42,.16,f),edge=.35+.65*(1.-abs(dot(normalize(n),normalize(e))));gl_FragColor=vec4(vec3(.25,.85,1.)*(band*.95+.09)*edge*mix(.85,.6,night)*(1.-.45*d),1.);}`})
  const mouth=s=>[s.x+Math.sin(s.yaw)*(ARM-.04)*SIZE,s.z+Math.cos(s.yaw)*(ARM-.04)*SIZE],down=s=>{const [x,z]=mouth(s);return new T.Matrix4().compose(new T.Vector3(x,s.y+from,z),new T.Quaternion(),new T.Vector3(1,s.y+from-WATER-.05,1))}
  many(beam,wave,floods,'FLOODBOY_radar',down).renderOrder=3
  const ring=new T.ShaderMaterial({...glass,vertexShader:`${LOG[0]}\nvarying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);\n${LOG[1]}\n}`,
    fragmentShader:`${LOG[2]}\nuniform float clockTime,night;varying vec2 p;void main(){\n${LOG[3]}\nfloat r=length(p),a=0.;for(int i=0;i<3;i++){float t=fract(clockTime*.3+float(i)/3.),R=.15+t*1.75;a+=(1.-t)*smoothstep(.09,.0,abs(r-R));}gl_FragColor=vec4(vec3(.35,.9,1.)*a*mix(.9,.6,night),1.);}`})
  many(new T.PlaneGeometry(4,4).rotateX(-Math.PI/2),ring,floods,'FLOODBOY_ripple',s=>{const [x,z]=mouth(s);return new T.Matrix4().makeTranslation(x,WATER+.06,z)}).renderOrder=3

  // What there is too small to see: motes that drift about and are drawn into the box.
  const n=dusts.length*MOTES,at=new Float32Array(n*3),seed=new Float32Array(n*3);let r=7;const random=()=>(r=(r*16807)%2147483647)/2147483647
  dusts.forEach((s,k)=>{for(let i=0;i<MOTES;i++){const j=(k*MOTES+i)*3;at.set([s.x+Math.sin(s.yaw)*.05*SIZE,s.y+(NOSE-.08)*SIZE,s.z+Math.cos(s.yaw)*.05*SIZE],j);seed.set([random(),random(),random()],j)}})
  const cloud=new T.BufferGeometry();cloud.setAttribute('position',new T.BufferAttribute(at,3));cloud.setAttribute('seed',new T.BufferAttribute(seed,3))
  const motes=new T.Points(cloud,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
    vertexShader:`${LOG[0]}\nattribute vec3 seed;uniform float clockTime;varying float a;void main(){float t=fract(clockTime*(.05+.05*seed.y)+seed.x),far=1.9*pow(1.-t,1.5)+.03,turn=seed.y*6.283+t*3.4+clockTime*.1;vec3 p=position+vec3(sin(turn)*far,(seed.z-.42)*1.5*far+.05*sin(clockTime+seed.x*20.),cos(turn)*far);vec4 mvPosition=viewMatrix*vec4(p,1.);a=smoothstep(0.,.18,t)*smoothstep(1.,.93,t);gl_Position=projectionMatrix*mvPosition;gl_PointSize=clamp((20.+26.*seed.z)/-mvPosition.z,1.5,12.);\n${LOG[1]}\n}`,
    fragmentShader:`${LOG[2]}\nuniform float night;varying float a;void main(){\n${LOG[3]}\nfloat d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(mix(vec3(.42,.3,.16),vec3(1.,.82,.5),night),a*.8*smoothstep(.5,.2,d));}`}))
  motes.name='DUSTBOY_motes';motes.frustumCulled=false;motes.renderOrder=3;group.add(motes)

  let asked=-9
  return {
    group,list,posts:list.map(s=>({x:s.x,z:s.z,r:POLE})),
    // Drawn only while the camera is near one of them.
    update(camera){const {x,z}=camera.position;group.visible=list.some(s=>(s.x-x)**2+(s.z-z)**2<NEAR*NEAR)},
    // The one that somebody at {x,z} stands before, or null.
    near:({x,z},reach=6)=>list.find(s=>(s.x-x)**2+(s.z-z)**2<reach*reach)??null,
    // It is told about once when one comes, and again after a while.
    news(p,clock,reach=6){const s=this.near(p,reach);if(!s||s.told&&clock-s.told<150||clock-asked<8)return null;s.told=clock;asked=clock;return s},
    dispose(){group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});scene.remove(group)}
  }
}
