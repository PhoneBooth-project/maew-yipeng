import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {along} from './route.js'
import {smooth} from './geography.js'

// The way as one sees it: paw prints for whoever walks and small arrows farther on, large arrows on the road for whoever drives, a
// slim pin where it turns, and a light over the place where it ends. In front of them all floats a small lantern: from behind a cat
// one sees little of the ground ahead, but that one always. A house hides it all as it hides everything else. Six draw calls, only
// while somebody is on the way.
const PAWS=15,PAW=.74,ARROWS=28,ARROW=3.4,FOOT=2.3,PINS=5,LIE=.165   // the paving at the kerb is that much higher than the floor one walks on
export const INK={day:[.02,.76,.8],night:[.32,2.15,2.05]}

function pawPicture(size=96){
  const c=document.createElement('canvas'),g=c.getContext('2d'),k=size/64;c.width=c.height=size
  const paw=more=>{for(const [x,y,a,b,turn] of [[32,42,12.4,10],[14.5,27.5,5,7,-.42],[26,17,5.2,7.6,-.1],[38,17,5.2,7.6,.1],[49.5,27.5,5,7,.42]]){g.beginPath();g.ellipse(x*k,y*k,(a+more)*k,(b+more)*k,turn??0,0,7);g.fill()}}
  // A dark rim, so that it is seen on a bright road as well.
  g.fillStyle='#06363a';paw(3.1);g.fillStyle='#fff';paw(0)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}
// Flat, its tip towards +z.
function arrow(){
  const one=(w,l,t,y,ink)=>{
    const shape=new T.BufferGeometry(),p=[-w,y,-l,0,y,l*.55, w,y,-l, -w,y,-l-t, 0,y,l*.55-t, w,y,-l-t]
    shape.setAttribute('position',new T.Float32BufferAttribute(p,3));shape.setIndex([0,1,4,0,4,3,1,2,5,1,5,4])
    shape.setAttribute('color',new T.Float32BufferAttribute(Array(6).fill(ink).flat(),3))
    return shape
  }
  return mergeGeometries([one(.74,.5,.72,0,[.02,.06,.07]),one(.6,.4,.42,.012,[1,1,1])])
}
function pin(){
  const pole=new T.CylinderGeometry(.03,.03,2.5,5).translate(0,1.25,0),head=new T.OctahedronGeometry(.2).scale(1,1.45,1).translate(0,2.72,0),parts=[pole,head]
  return mergeGeometries(parts.map((g,i)=>{const s=g.index?g.toNonIndexed():g;s.deleteAttribute('uv');s.deleteAttribute('normal');s.setAttribute('color',new T.Float32BufferAttribute(Array(s.attributes.position.count).fill(i?[1,1,1]:[.5,.5,.5]).flat(),3));return s}))
}

const PALE=new T.Color(.75,1.02,1)
// A paper lantern, a hand high, that goes ahead.
function lantern(){
  const shape=new T.LatheGeometry([[.02,.36],[.1,.35],[.13,.31],[.21,.2],[.235,.04],[.2,-.14],[.12,-.25],[.1,-.28],[.02,-.29]].map(p=>new T.Vector2(...p)),14),ink=[],p=shape.attributes.position
  for(let i=0;i<p.count;i++){const y=p.getY(i),rim=y>.3||y<-.24;ink.push(...rim?[.03,.1,.11]:[.62+.38*Math.exp(-14*(y+.02)**2),.8+.2*Math.exp(-14*(y+.02)**2),1])}
  shape.setAttribute('color',new T.Float32BufferAttribute(ink,3));shape.deleteAttribute('uv');shape.deleteAttribute('normal')
  return shape
}
// floor(x,z,y): the height of the ground below y there, or null.
export function guideLine(scene,floor){
  const flat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),paws=new T.InstancedMesh(new T.PlaneGeometry(.6,.6).rotateX(-Math.PI/2).rotateY(Math.PI),new T.MeshBasicMaterial({map:pawPicture(),transparent:true,depthWrite:false}),PAWS)
  const arrows=new T.InstancedMesh(arrow(),flat,ARROWS),pins=new T.InstancedMesh(pin(),flat,PINS)
  const shape=new T.CylinderGeometry(.22,.42,26,20,1,true).translate(0,13,0),fade=new Float32Array(shape.attributes.position.count*3)
  for(let i=0;i<fade.length;i+=3)fade.fill((1-shape.attributes.position.getY(i/3)/26)**1.6,i,i+3)
  shape.setAttribute('color',new T.BufferAttribute(fade,3))
  const shaft=new T.Mesh(shape,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,fog:false,side:T.DoubleSide,blending:T.AdditiveBlending}))
  const ring=new T.Mesh(new T.RingGeometry(.8,1.02,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide}))
  const lamp=new T.Mesh(lantern(),new T.MeshBasicMaterial({vertexColors:true})),group=new T.Group();group.name='GUIDE_LINE';group.add(paws,arrows,pins,shaft,ring,lamp);group.visible=false;scene.add(group)
  for(const m of [paws,arrows,pins]){m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);for(let i=0;i<m.instanceMatrix.count;i++)m.setColorAt(i,new T.Color(1,1,1))}
  paws.renderOrder=2;shaft.renderOrder=4;ring.renderOrder=3
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ'),at=new T.Vector3(),size=new T.Vector3(),ink=new T.Color(),base=new T.Color(),here={},near={}
  // The height under a mark is asked for once: they stay where they are while one walks over them.
  let path=null,heights=new Map(),clock=0,lit=0,goalAt=null,ahead=0,rise=null
  function lie(s,y){
    const k=Math.round(s*50);let h=heights.get(k)
    if(h)return h
    const p=along(path,s,near),f=floor(p.x,p.z,y+2.6)??floor(p.x,p.z,y+30),a=floor(p.x+p.hx*.5,p.z+p.hz*.5,(f??y)+1.4),b=floor(p.x-p.hx*.5,p.z-p.hz*.5,(f??y)+1.4)
    h={x:p.x,z:p.z,hx:p.hx,hz:p.hz,y:f??y,pitch:a!==null&&b!==null&&Math.abs(a-b)<1.4?-Math.atan2(a-b,1):0}
    heights.set(k,h);if(heights.size>400)heights.delete(heights.keys().next().value)
    return h
  }
  // The heights go along the way: from one mark to the next, so that a bridge is not a tunnel.
  function marks(mesh,from,gap,most,y,put){
    let n=0;const first=Math.ceil(from/gap)
    for(let i=first;i<first+most;i++){
      const s=i*gap;if(s>path.length-.3)break
      const h=lie(s,y);y=h.y;put(h,i,s);mesh.setMatrixAt(n,m);mesh.setColorAt(n,ink);n++
    }
    mesh.count=n
    for(const b of [mesh.instanceMatrix,mesh.instanceColor]){b.clearUpdateRanges();b.addUpdateRange(0,n*b.itemSize);b.needsUpdate=n>0}
  }
  return {group,paws,arrows,pins,shaft,ring,lamp,
    // leg: the leg of the guide that is on, or null. me: where the one is who goes along it. day: 0 to 1. goal: {x,z} of the whole way.
    update(dt,leg,me,{day=0,goal=null,wheels=false}={}){
      const on=Boolean(leg?.path);clock+=dt;lit+=((on?1:0)-lit)*(1-Math.exp(-dt*5))
      if(!on){if(lit<.02){group.visible=false;path=null;return}}
      else if(leg.path!==path){path=leg.path;heights=new Map();ahead=0;rise=null}
      group.visible=true
      if(!path)return
      const [r,g,b]=INK.night.map((v,i)=>v+(INK.day[i]-v)*day);base.setRGB(r,g,b)
      const d=leg?.d??0,y=me.y
      paws.visible=on&&!wheels;arrows.visible=pins.visible=on
      if(on&&!wheels)marks(paws,d+.85,PAW,PAWS,y,(h,i,s)=>{
        const far=s-d,k=smooth(Math.min(1,(far-.8)/.7))*(1-smooth(Math.max(0,Math.min(1,(far-7.5)/3.2))))*lit,side=(i&1?1:-1)*.19
        m.compose(at.set(h.x+h.hz*side,h.y+LIE,h.z-h.hx*side),q.setFromEuler(e.set(h.pitch,Math.atan2(h.hx,h.hz),0)),size.setScalar(Math.max(.001,k)))
        ink.copy(base).multiplyScalar(.86+.3*Math.max(0,Math.sin(clock*5-i*.55)))
      })
      if(on)marks(arrows,d+(wheels?3.2:9),wheels?ARROW:FOOT,ARROWS,wheels?y-2:y,(h,i,s)=>{
        const far=s-d,k=(wheels?smooth(Math.min(1,(far-3)/3))*(1-smooth(Math.max(0,Math.min(1,(far-70)/26)))):.62*smooth(Math.min(1,(far-9)/2.5))*(1-smooth(Math.max(0,Math.min(1,(far-48)/24)))))*lit
        m.compose(at.set(h.x,h.y+LIE,h.z),q.setFromEuler(e.set(h.pitch,Math.atan2(h.hx,h.hz),0)),size.setScalar(Math.max(.001,k)))
        ink.copy(base).multiplyScalar(.8+.5*Math.max(0,Math.sin(clock*4.2-i*.62))**3)
      })
      // It keeps its distance, comes a little nearer before a corner, and waits over the goal.
      lamp.visible=on
      if(on){
        const want=wheels?17:7.5;ahead+=(want-ahead)*(1-Math.exp(-dt*1.6));const h=lie(Math.min(path.length,d+ahead),y),up=h.y+(wheels?3.1:1.62)+.09*Math.sin(clock*2.3)
        rise=rise===null||Math.abs(up-rise)>6?up:rise+(up-rise)*(1-Math.exp(-dt*5));lamp.position.set(h.x,rise,h.z);lamp.rotation.set(.07*Math.sin(clock*1.7),clock*.7,.06*Math.sin(clock*1.3));lamp.scale.setScalar((wheels?1.9:.92)*lit)
        lamp.material.color.copy(base).lerp(PALE,day*.45).multiplyScalar(day>.5?1.25:.95+.12*Math.sin(clock*4.3))
      }
      let n=0
      if(on)for(const t of leg.turns??[]){
        const far=t.s-d;if(far<1.5||far>190||n>=PINS||t.kind==='on')continue
        const h=lie(t.s,y);m.compose(at.set(h.x,h.y,h.z),q.setFromEuler(e.set(0,clock*1.4,0)),size.setScalar(.75+Math.min(1.5,far/70)))
        pins.setMatrixAt(n,m);pins.setColorAt(n,ink.copy(base).multiplyScalar(.9));n++
      }
      pins.count=n;pins.instanceMatrix.needsUpdate=pins.instanceColor.needsUpdate=n>0
      if(goal&&on){
        if(!goalAt||Math.hypot(goalAt.x-goal.x,goalAt.z-goal.z)>.5||goalAt.far!==Math.hypot(me.x-goal.x,me.z-goal.z)>60){
          const far=Math.hypot(me.x-goal.x,me.z-goal.z)>60,f=floor(goal.x,goal.z,far?1500:y+6);goalAt={x:goal.x,z:goal.z,far,y:f??y}
        }
        const far=Math.hypot(me.x-goal.x,me.z-goal.z),beat=.5+.5*Math.sin(clock*3)
        shaft.position.set(goalAt.x,goalAt.y-.2,goalAt.z);shaft.scale.set(1+far/90,1+far/130,1+far/90)
        ring.position.set(goalAt.x,goalAt.y+LIE,goalAt.z);ring.scale.setScalar(.85+.3*beat)
        shaft.material.color.copy(base).multiplyScalar(lit*(.42+.12*beat)*(day>.5?1.5:.6)*Math.min(1,Math.max(.25,far/14)));ring.material.color.copy(base);ring.material.opacity=.85*lit
        shaft.visible=far>2.5;ring.visible=far<220
      }else shaft.visible=ring.visible=false
    },
    dispose(){scene.remove(group);for(const o of group.children){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}}
  }
}
