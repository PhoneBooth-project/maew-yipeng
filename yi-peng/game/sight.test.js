import {expect,test} from 'bun:test'
import {BufferGeometry,Float32BufferAttribute,Frustum,Matrix4,Mesh,MeshBasicMaterial,BoxGeometry,PerspectiveCamera,Vector3} from 'three'
import {inSquares,sight,worthDrawing} from './sight.js'

test('whatever the picture shows is in the list, however the camera turns, looks up and down or flies',()=>{
  const camera=new PerspectiveCamera(54,1.6,.1,20000),seen=sight(),spots=[],frustum=new Frustum(),m=new Matrix4(),p=new Vector3()
  let random=7
  const next=()=>(random=random*16807%2147483647)/2147483647
  for(let i=0;i<700;i++)spots.push([next()*3000-1500,next()*3000-1500])
  let list=new Set(),packed=0,shown=0
  for(let i=0;i<900;i++){
    const yaw=i*.031+Math.sin(i*.07),pitch=-.2-.65*Math.abs(Math.sin(i*.011))*(i>450?2.1:1)
    camera.position.set(Math.sin(i*.02)*90,i>450?160:3,i*.2)
    camera.lookAt(p.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).add(camera.position))
    camera.updateMatrixWorld()
    if(seen.moved(camera)){packed++;list=new Set(spots.filter(([x,z])=>seen.far(x,z,900)>=0))}
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const s of spots){
      if(Math.hypot(s[0]-camera.position.x,s[1]-camera.position.z)>895)continue
      if(frustum.containsPoint(p.set(s[0],0,s[1]))){shown++;expect(list.has(s)).toBeTrue()}
    }
  }
  expect(shown).toBeGreaterThan(5000)
  // Not packed for every picture, and in a street about a third of what stands around.
  expect(packed).toBeLessThan(450)
})
test('in a street two thirds of the neighbourhood are left out',()=>{
  const camera=new PerspectiveCamera(54,1.6),seen=sight()
  camera.position.set(0,2,0);camera.lookAt(0,1.7,100);seen.moved(camera)
  let kept=0
  for(let i=0;i<360;i++)if(seen.far(300*Math.sin(i*Math.PI/180),300*Math.cos(i*Math.PI/180),900)>=0)kept++
  expect(kept).toBeLessThan(135);expect(kept).toBeGreaterThan(100)
  expect(seen.far(0,-30,900)).toBe(900)
  expect(seen.far(0,1000,900)).toBe(-1)
})
test('squares keep every piece of the road once, with its colours',()=>{
  const p=[],c=[],index=[]
  for(let i=0;i<40;i++){const x=i*50-1000,a=4*i;p.push(x,1,0,x,1,4,x+50,1,4,x+50,1,0);for(let k=0;k<4;k++)c.push(i/40,0,0);index.push(a,a+1,a+2,a,a+2,a+3)}
  const whole=new BufferGeometry();whole.setAttribute('position',new Float32BufferAttribute(p,3));whole.setAttribute('color',new Float32BufferAttribute(c,3));whole.setIndex(index)
  const group=inSquares(whole,new MeshBasicMaterial(),400,'ROAD')
  expect(group.children).toHaveLength(6)
  const xs=[]
  for(const {geometry:g} of group.children){
    expect(g.boundingSphere.radius).toBeLessThan(260)
    for(let i=0;i<g.index.count;i+=6){const a=g.index.getX(i);xs.push(g.attributes.position.getX(a));expect(g.attributes.color.getX(a)).toBeCloseTo((g.attributes.position.getX(a)+1000)/2000,5)}
  }
  expect(xs.sort((a,b)=>a-b)).toEqual(Array.from({length:40},(_,i)=>i*50-1000))
})
test('another place keeps its tower over the roofs, and everything when one is near or in the air',()=>{
  const place={pos:new Vector3(0,0,0)},camera=new PerspectiveCamera()
  const thing=(high,featureSize=70)=>{const m=new Mesh(new BoxGeometry(80,high,80).translate(0,high/2,0));m.userData.featureSize=featureSize;return m}
  const tower=thing(60),candles=thing(1),small=thing(30,1)
  const shows=(m,x,y,low)=>{camera.position.set(x,y,0);return worthDrawing(m,place,camera,low)}
  expect([tower,candles,small].map(m=>shows(m,200,2,true))).toEqual([true,true,true])
  expect([tower,candles,small].map(m=>shows(m,700,2,true))).toEqual([true,false,false])
  expect([tower,candles,small].map(m=>shows(m,700,90,false))).toEqual([true,true,false])
  expect([tower,candles].map(m=>shows(m,7800,755,true))).toEqual([true,false])
  // From the flight over the city its flat ground still fills the hole that was cut for it.
  expect([tower,candles].map(m=>shows(m,3000,1200,false))).toEqual([true,true])
  expect(shows(candles,3000,2,true)).toBeFalse()
})
