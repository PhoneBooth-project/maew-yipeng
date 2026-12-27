import * as T from 'three'
import {smooth} from './geography.js'

// Glowing paw prints that show the way after a call: they come up one after the other, wait, and go in the same order. Where
// they lead, a shaft of light stands, and it shines through walls.
const COUNT=18,STEP=.6,EVERY=.075,STAY=3.9,FADE=.5
function pawPicture(size=64){
  const c=document.createElement('canvas'),g=c.getContext('2d'),k=size/64
  c.width=c.height=size
  g.fillStyle='#fff';g.filter='blur('+k*.7+'px)'
  const spot=(x,y,a,b,turn=0)=>{g.beginPath();g.ellipse(x*k,y*k,a*k,b*k,turn,0,7);g.fill()}
  spot(32,42,13,10.5);spot(14,27,5.4,7.4,-.42);spot(26,16,5.6,8,-.1);spot(38,16,5.6,8,.1);spot(50,27,5.4,7.4,.42)
  return c
}
// Where the prints go: alternately left and right of the straight line, on whatever floor there is, and not through a height
// that nobody can step up. floor(x,z,y) gives {y} or null.
export function track(from,to,floor,count=COUNT){
  const dx=to.x-from.x,dz=to.z-from.z,far=Math.hypot(dx,dz),list=[]
  if(far<1.4)return list
  const ux=dx/far,uz=dz/far
  let y=from.y
  for(let i=0;i<count;i++){
    const d=.95+i*STEP
    if(d>far-.35)break
    const side=(i&1?1:-1)*.13,x=from.x+ux*d-uz*side,z=from.z+uz*d+ux*side,f=floor(x,z,y+1.2)
    if(!f||Math.abs(f.y-y)>1.2)continue
    y=f.y
    list.push({x,y,z,yaw:Math.atan2(ux,uz)})
  }
  return list
}
export function pawPrints(scene,floor){
  const map=new T.CanvasTexture(pawPicture()),mesh=new T.InstancedMesh(new T.PlaneGeometry(.4,.4).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),COUNT)
  // Bright at the bottom, gone at the top.
  const shape=new T.CylinderGeometry(.16,.3,16,20,1,true).translate(0,8,0),fade=new Float32Array(shape.attributes.position.count*3)
  for(let i=0;i<fade.length;i+=3)fade.fill((1-shape.attributes.position.getY(i/3)/16)**1.5,i,i+3)
  shape.setAttribute('color',new T.BufferAttribute(fade,3))
  const shaft=new T.Mesh(shape,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,fog:false,side:T.DoubleSide,blending:T.AdditiveBlending}))
  shaft.visible=false;shaft.renderOrder=4;scene.add(shaft)
  const m=new T.Matrix4(),up=new T.Vector3(0,1,0),turn=new T.Quaternion(),at=new T.Vector3(),size=new T.Vector3(),glow=new T.Color()
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=2
  for(let i=0;i<COUNT;i++)mesh.setColorAt(i,glow.set(0,0,0))
  scene.add(mesh)
  let list=[],age=0
  return {
    // Returns whether there is a way to show.
    show(from,to){
      list=track(from,to,floor);age=0
      mesh.visible=shaft.visible=list.length>0;mesh.count=list.length
      shaft.position.set(to.x,(floor(to.x,to.z,(to.y??from.y)+1)?.y??from.y)-.2,to.z)
      return mesh.visible
    },
    update(dt){
      if(!mesh.visible)return
      age+=dt
      let alive=false
      list.forEach((p,i)=>{
        const t=age-i*EVERY,k=smooth(Math.min(1,Math.max(0,t/.22)))*(1-smooth(Math.min(1,Math.max(0,(t-STAY)/FADE))))
        if(t<STAY+FADE)alive=true
        m.compose(at.set(p.x,p.y+.05,p.z),turn.setFromAxisAngle(up,p.yaw+Math.PI),size.setScalar(Math.max(.001,k)))
        mesh.setMatrixAt(i,m)
        mesh.setColorAt(i,glow.set(2.5,.93,.1).multiplyScalar(.85+.3*Math.sin(age*5-i*.6)))
      })
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      const lit=smooth(Math.min(1,age/.5))*(1-smooth(Math.min(1,Math.max(0,(age-STAY-.6)/.8))))
      shaft.material.color.set(1.5,.72,.2).multiplyScalar(lit*(.8+.2*Math.sin(age*4)))
      shaft.visible=lit>0||age<.5
      mesh.visible=alive||shaft.visible
    }
  }
}
