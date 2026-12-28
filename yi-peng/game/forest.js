// The forest of the mountain. It stands where the satellite sees crowns (city/woods.bin), not on a road, a pond or beside a house; and on the side where the
// valley opens it is thin near the road, so that one still sees the town. Every tree follows from its place alone: whoever comes back finds it again.
// Three circles: around the eye trees with a trunk and leaves, further out simple ones, far away one crown for a group.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {HILLS} from './beds.js'
import {sight} from './sight.js'

const {min,max,floor,hypot,round,cos,sin}=Math
const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t)),mix=(a,b,t)=>a+(b-a)*t
export const TILE=64
// A number from 0 to 1 that belongs to a place.
export function chance(i,j,salt=0){let n=Math.imul(i+salt*1013|0,374761393)^Math.imul(j-salt*997|0,668265263);n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
// How much forest there is, 0 to 1, between the dots of 40 m.
export function woods(file){
  const b=new Uint8Array(file),dot=(i,j)=>{if(i<0||j<0||i>309||j>399)return 0;const v=b[j*155+(i>>1)];return (i&1?v>>4:v&15)/15}
  return (x,z)=>{const u=(x+16000)/40-.5,v=(z+9600)/40-.5,i=floor(u),j=floor(v),a=u-i,c=v-j;return mix(mix(dot(i,j),dot(i+1,j),a),mix(dot(i,j+1),dot(i+1,j+1),a),c)}
}

const LOW=[0x44591f,0x3a5523,0x56611f,0x2f4e22,0x4b5a24,0x62642a,0x35531f],HIGH=[0x1f4424,0x284f26,0x1a3d26,0x335a28,0x234a2b,0x2c5429],RUST=[0x7a5426,0x7f6a2a]
// Khun Chang Khian: the wild Himalayan cherry. It blooms there in January and February; in the game it does so already.
const CHERRY=[0xd98aa6,0xe3a0b8,0xc97392,0xe8b3c6],GROVE=[-8813,-5810,430]
// The trees of one square: [x, y, z, height, width, turn, colour] each. step: metres between two of them.
export function plant(i,j,size,step,{geo,green,near=()=>false,big=null}){
  const list=[],n=round(size/step),x0=i*size,z0=j*size,{beds}=geo
  for(let a=0;a<n;a++)for(let b=0;b<n;b++){
    const u=i*n+a,v=j*n+b,x=x0+(a+.5+(chance(u,v,1)-.5)*.82)*step,z=z0+(b+.5+(chance(u,v,2)-.5)*.82)*step
    if(x>HILLS-40)continue
    // Cherry trees stand between the houses too.
    const w=green(x,z),grove=1-smooth(hypot(x-GROVE[0],z-GROVE[1])/GROVE[2]);if(chance(u,v,3)>max(smooth((w-.12)/.42)*.94,grove*.34))continue
    if(geo.insideCut(x,z)||beds.gap(x,z)<2.7||geo.wet(x,z)||beds.brink(x,z)<3||geo.shore(x,z)<14||near(x,z))continue
    const y=geo.groundAt(x,z),up=smooth((y-250)/420);let high=mix(7.5,11,up)+chance(u,v,4)**1.6*mix(8,12,up)
    // Below a big road and near it: few trees, and none that hides the valley.
    if(big){
      const road=big(x,z);if(road&&road.off<46&&y<road.y-1.2){if(chance(u,v,5)>.2+.5*smooth((road.off-24)/22))continue;high=min(high,max(4,road.y-y+2.2))}
      else if(road&&road.off<7)high*=.8
    }
    const rust=chance(u,v,6)<mix(.022,.004,up),bloom=chance(u,v,12)<.68*grove,pick=bloom?CHERRY:rust?RUST:chance(u,v,7)<up?HIGH:LOW
    // One in three is slender, with its crown in storeys.
    const slim=!bloom&&chance(u,v,11)<mix(.26,.42,up);if(bloom)high=min(high*.62,9)
    list.push([x,y-.15,z,high*(slim?1.12:1),high*(slim?mix(.44,.56,chance(u,v,8)):mix(.56,.84,chance(u,v,8))),chance(u,v,9)*6.283,pick[floor(chance(u,v,10)*pick.length)],slim])
  }
  return list
}

// One tree of height 1 and width 1: a trunk and a crown of lumps. Its colours are light and shade; the green comes with each tree.
export function treeShape(lumps,detail,sides){
  const parts=[],trunk=new T.CylinderGeometry(.016,.034,.62,sides,1,true).translate(0,.31,0).toNonIndexed(),brown=new T.Color(0x57493b),rows=[]
  for(let i=0;i<trunk.attributes.position.count;i++)rows.push(brown.r,brown.g,brown.b)
  trunk.setAttribute('color',new T.Float32BufferAttribute(rows,3));trunk.deleteAttribute('uv');parts.push(trunk)
  for(const [r,x,y,z] of lumps){
    const g=new T.IcosahedronGeometry(1,detail),p=g.attributes.position,normal=[],color=[];g.deleteAttribute('uv')
    for(let i=0;i<p.count;i++){
      let a=p.getX(i),b=p.getY(i),c=p.getZ(i);const l=hypot(a,b,c),q=.84+.3*chance(round(a*9),round(b*9)*31+round(c*9),11);a/=l;b/=l;c/=l
      const X=x+a*r*q,H=y+b*r*q*.62,Z=z+c*r*q;p.setXYZ(i,X,H,Z)
      // The light falls on the whole crown as on one ball, and it is darker inside and below.
      const nx=a*.6+X*1.1,ny=b*.6+(H-.62)*1.4+.25,nz=c*.6+Z*1.1,m=hypot(nx,ny,nz)||1;normal.push(nx/m,ny/m,nz/m)
      const s=.56+.5*smooth((H-.4)/.5)+.12*b;color.push(s*1.04,max(.51,s*1.02),s*.88)
    }
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));parts.push(g)
  }
  return mergeGeometries(parts)
}
const FULL=[[.27,.02,.86,-.02],[.25,.25,.73,.07],[.26,-.22,.76,.14],[.24,-.08,.68,-.27],[.20,.15,.62,.27],[.18,-.30,.60,-.10],[.17,.31,.58,-.17]],PLAIN=[[.33,.02,.80,.02],[.30,.18,.64,-.13],[.29,-.19,.67,.11]]
const SLIM=[[.19,.02,.90,0],[.25,-.09,.76,.07],[.27,.12,.63,-.05],[.25,-.12,.50,-.10],[.19,.13,.43,.14]],SLIM_PLAIN=[[.23,.01,.86,0],[.31,.05,.68,.03],[.27,-.08,.50,-.05]],GROUP=[[.46,.08,.62,.03],[.36,-.2,.52,-.1]]

function leaves(){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 leafAt;varying float leaf;')
      .replace('#include <color_vertex>','#include <color_vertex>\nleaf=step(.5,color.g);if(leaf<.5)vColor.xyz=color.xyz;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvec4 leafy=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nleafy=instanceMatrix*leafy;\n#endif\nleafAt=leafy.xyz;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 leafAt;varying float leaf;
      float leafHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float leafNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(leafHash(i),leafHash(i+vec3(1.,0.,0.)),f.x),mix(leafHash(i+vec3(0.,1.,0.)),leafHash(i+vec3(1.,1.,0.)),f.x),f.y),
          mix(mix(leafHash(i+vec3(0.,0.,1.)),leafHash(i+vec3(1.,0.,1.)),f.x),mix(leafHash(i+vec3(0.,1.,1.)),leafHash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      if(leaf>.5){
        // Leaves: gaps at the edge of a crown, light and dark within. Finer from near by.
        float far=vViewPosition.z,fine=mix(3.4,1.1,smoothstep(14.,120.,far)),n=.62*leafNoise(leafAt*fine)+.38*leafNoise(leafAt*fine*2.7+3.),face=abs(dot(normalize(vNormal),normalize(vViewPosition)));
        if(n>face*1.9+.24+.5*smoothstep(150.,420.,far))discard;
        if(far<3.&&n>far*.33||n>.80)discard;
        diffuseColor.rgb*=.34+1.32*mix(leafNoise(leafAt*fine*.5+9.),n,.55);
      }`)
  }
  return m
}

// near(x,z): is a house beside this spot? kit: the tree of the town with its leaves, or null.
export function createForest(scene,geo,green,{near=()=>false,kit=null,lite=false}={}){
  const group=new T.Group();group.name='FOREST';scene.add(group)
  const R=lite?{full:34,plain:120,far:340}:{full:78,plain:290,far:900},STEP=lite?10:8,WIDE=TILE*4,material=leaves()
  const mesh=(name,shape,most,m=material)=>{const o=new T.InstancedMesh(shape,m,most);o.name=name;o.count=0;o.frustumCulled=false;o.setColorAt(0,new T.Color());o.instanceColor.setUsage(T.DynamicDrawUsage);o.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(o);return o}
  const full=mesh('FOREST_FULL',treeShape(FULL,lite?0:1,5),lite?120:520),slim=mesh('FOREST_SLIM',treeShape(SLIM,lite?0:1,5),lite?80:320),plain=mesh('FOREST_PLAIN',treeShape(PLAIN,0,3),lite?500:2000),thin=mesh('FOREST_THIN',treeShape(SLIM_PLAIN,0,3),lite?300:1100),far=mesh('FOREST_FAR',treeShape(GROUP,0,3),lite?700:3000),leafy=kit&&!lite?mesh('FOREST_KIT',kit.geometry,10,kit.material):null
  // ---------- the big roads near a square, for the view into the valley
  const {beds}=geo,posts=new Map(),key=(i,j)=>(i+4096)*8192+j+4096
  for(let k=0;k<beds.links;k++)if(beds.strong[k]){const [x,z]=beds.along(k,.5),c=key(floor(x/TILE),floor(z/TILE));let l=posts.get(c);if(!l)posts.set(c,l=[]);l.push([x,z,beds.Y[beds.A[k]],beds.half[k]])}
  function roads(i,j,span){
    const list=[];for(let a=i-1;a<=i+span;a++)for(let b=j-1;b<=j+span;b++)list.push(...posts.get(key(a,b))??[])
    if(!list.length)return null
    const out={off:0,y:0};return (x,z)=>{let d=Infinity;for(const p of list){const e=(p[0]-x)**2+(p[1]-z)**2;if(e<d){d=e;out.y=p[2];out.off=p[3]}}out.off=Math.sqrt(d)-out.off;return out}
  }
  // ---------- squares, planted when somebody comes near
  const store=[new Map(),new Map()],q=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),size=new T.Vector3(),m=new T.Matrix4(),c=new T.Color()
  const holds=t=>t.list.length
  function make(kind,i,j){
    const wide=kind?WIDE:TILE,list=plant(i,j,wide,kind?16:STEP,{geo,green,near:kind?()=>false:near,big:roads(kind?i*4:i,kind?j*4:j,kind?4:1)}),t={list,i,j,matrix:new Float32Array(16*list.length),color:new Float32Array(3*list.length),used:0}
    list.forEach(([x,y,z,high,width,turn,hue],k)=>{
      const s=kind?1.12:1;m.compose(at.set(x,y,z),q.setFromAxisAngle(up,turn),size.set(width*(kind?1.9:1.45)*s,high*s,width*(kind?1.75:1.35)*s)).toArray(t.matrix,16*k)
      c.setHex(hue).toArray(t.color,3*k)
    })
    store[kind].set(key(i,j),t);return t
  }
  const seen=sight(4);let queue=[],lastX=Infinity,lastZ=Infinity,stale=true
  function want(x,z){
    lastX=x;lastZ=z;queue=[]
    for(const [kind,wide,reach] of [[0,TILE,R.plain],[1,WIDE,R.far]])for(let i=floor((x-reach)/wide);i<=floor((x+reach)/wide);i++)for(let j=floor((z-reach)/wide);j<=floor((z+reach)/wide);j++){
      if(i*wide>HILLS)continue
      const off=hypot(max(i*wide-x,0,x-(i+1)*wide),max(j*wide-z,0,z-(j+1)*wide));if(off<reach&&!store[kind].has(key(i,j)))queue.push([off+(kind?120:0),kind,i,j])
    }
    queue.sort((a,b)=>a[0]-b[0])
    for(const s of store)if(s.size>(lite?60:260)){const old=[...s.entries()].sort((a,b)=>a[1].used-b[1].used).slice(0,s.size-(lite?40:200));for(const [k] of old)s.delete(k)}
  }
  function grow(milliseconds){const begun=performance.now();while(queue.length&&performance.now()-begun<milliseconds){const [,kind,i,j]=queue.shift();make(kind,i,j);stale=true}return !queue.length}
  let clock=0
  function pack(camera,ground){
    const {x,y,z}=camera.position,high=max(0,y-ground),list=[full,slim,plain,thin,far,leafy].filter(Boolean);clock++;for(const o of list)o.count=0
    const put=(o,t,k,s)=>{
      if(o.count>=o.instanceMatrix.count)return
      const n=o.count++,a=o.instanceMatrix.array,b=t.matrix;for(let e=0;e<16;e++)a[16*n+e]=b[16*k+e]
      if(s<1)for(let e=0;e<11;e++)a[16*n+e]*=s
      o.instanceColor?.setXYZ(n,t.color[3*k],t.color[3*k+1],t.color[3*k+2])
    }
    if(high<R.far)for(const [kind,wide,reach] of [[0,TILE,R.plain],[1,WIDE,R.far]]){
      if(!kind&&high>R.plain)continue
      for(let i=floor((x-reach)/wide);i<=floor((x+reach)/wide);i++)for(let j=floor((z-reach)/wide);j<=floor((z+reach)/wide);j++){
        const t=store[kind].get(key(i,j));if(!t||!holds(t)||seen.far((i+.5)*wide,(j+.5)*wide,reach+wide,wide*.75)<0)continue
        t.used=clock
        for(let k=0;k<t.list.length;k++){
          const p=t.list[k],d2=seen.far(p[0],p[2],reach,p[4]);if(d2<0)continue
          const d=Math.sqrt(d2+high*high*.6)
          if(kind){const s=smooth((d-R.plain+46)/46)*smooth((reach-d)/90);if(s>.04)put(far,t,k,s);continue}
          if(leafy&&d<17&&leafy.count<10){put(leafy,t,k,1);
            // The tree of the town is made for lamplight: up here it takes the darker green of its neighbours.
            const o=leafy.count-1,l=.36+.12*chance(o,7);leafy.instanceColor.setXYZ(o,l*(.8+3*t.color[3*k]),l,l*.8);const e=16*o,a=leafy.instanceMatrix.array,w=p[4]/7.2,h=p[3]/4.9;m.compose(at.set(p[0],p[1],p[2]),q.setFromAxisAngle(up,p[5]),size.set(w*1.12,h,w*1.12)).toArray(a,e);continue}
          const s=smooth((reach-d)/46);if(s>.04)put(d<R.full?p[7]?slim:full:p[7]?thin:plain,t,k,s)
        }
      }
    }
    for(const o of list)for(const buffer of [o.instanceMatrix,o.instanceColor])if(buffer){buffer.clearUpdateRanges();if(o.count){buffer.addUpdateRange(0,o.count*buffer.itemSize);buffer.needsUpdate=true}}
  }
  // The trees around a spot: for whoever drives among them, or flies over them.
  function around(x,z,reach,each){
    for(let i=floor((x-reach)/TILE);i<=floor((x+reach)/TILE);i++)for(let j=floor((z-reach)/TILE);j<=floor((z+reach)/TILE);j++){const t=store[0].get(key(i,j));if(t)for(const p of t.list)if(Math.abs(p[0]-x)<reach&&Math.abs(p[2]-z)<reach)each(p)}
  }
  return {
    group,full,slim,plain,thin,far,get waiting(){return queue.length},
    update(camera,ground){
      const {x,y,z}=camera.position;group.visible=x<HILLS+R.far&&y-ground<R.far;if(!group.visible)return
      if(hypot(x-lastX,z-lastZ)>20)want(x,z)
      if(queue.length)grow(queue[0][0]<90?4:lite?1.2:2)
      if(seen.moved(camera)||stale&&(!queue.length||clock%8===0)){stale=false;pack(camera,ground)}else if(stale)clock++
    },
    finish(camera,ground){const {x,z}=camera.position;want(x,z);grow(5000);seen.moved(camera);pack(camera,ground)},
    // Pushes a round body of radius r away from the trunks.
    aside(p,r){let {x,z}=p;if(x>HILLS)return p;around(x,z,r+.5,t=>{const dx=x-t[0],dz=z-t[2],d=hypot(dx,dz),w=r+.28;if(d<w&&p.y<t[1]+t[3]*.7){const k=w/(d||1e-3);x=t[0]+dx*k;z=t[2]+dz*k}});return x===p.x&&z===p.z?p:{...p,x,z}},
    // How high one has to fly to pass over the crown that stands here.
    over(x,z,y){let high=-Infinity;if(x<HILLS)around(x,z,8,t=>{if((x-t[0])**2+(z-t[2])**2<(t[4]*.62)**2&&y>t[1]+t[3]*.42)high=max(high,t[1]+t[3]*1.02)});return high},
    dispose(){for(const o of [full,slim,plain,thin,far])o.geometry.dispose();material.dispose();group.removeFromParent()},
  }
}
