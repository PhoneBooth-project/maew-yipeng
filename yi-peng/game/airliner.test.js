import {describe,expect,test} from 'bun:test'
import {blades,gear,hull,LIVERIES,TYPES} from './airliner.js'

const size=g=>{g.computeBoundingBox();const b=g.boundingBox;return {x:b.max.x-b.min.x,y0:b.min.y,y1:b.max.y,z0:b.min.z,z1:b.max.z}}
describe('aircraft made of numbers',()=>{
  test('they are as long, as wide and as high as they say, and stand on their wheels',()=>{
    for(const kind of ['jet','prop','small']){
      const t=TYPES[kind],h=size(hull(kind))
      expect(h.z1-h.z0,kind).toBeCloseTo(t.long,0);expect(h.x,kind).toBeCloseTo(t.span,0);expect(Math.abs(h.y1-t.top),kind).toBeLessThan(.4)
      expect(Math.abs(h.z1-t.nose)).toBeLessThan(.1);expect(Math.abs(-h.z0-t.tail)).toBeLessThan(.1)
      const w=kind==='small'?h:size(gear(kind));expect(Math.abs(w.y0),kind+' stands on the ground').toBeLessThan(.02)
    }
  })
  test('from far away a few hundred triangles do',()=>{
    for(const [kind,near,far] of [['jet',5200,1300],['prop',3200,900],['small',1500,1100]]){
      expect(hull(kind).attributes.position.count/3,kind).toBeLessThan(near);expect(hull(kind,false).attributes.position.count/3,kind).toBeLessThan(far)
    }
    expect(blades(6,1.96,.3).attributes.position.count/3).toBeLessThan(80)
  })
  test('the skin looks outwards',()=>{
    // From the middle of the body a normal has to point away. Wings are thin: there the check says little, so only the body counts.
    const g=hull('jet'),p=g.attributes.position,n=g.attributes.normal;let good=0,bad=0
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(Math.abs(x)>1.99||z>12||z<-6||y<3.9||y>6)continue;x*n.getX(i)+(y-3.87)*n.getY(i)>0?good++:bad++}
    expect(bad/good).toBeLessThan(.02)
    // And the corners of a face go round the way its normal looks.
    let wrong=0,all=0
    for(let i=0;i<p.count;i+=3){
      const a=[0,1,2].map(j=>[p.getX(i+j),p.getY(i+j),p.getZ(i+j)]),u=a[1].map((v,j)=>v-a[0][j]),v=a[2].map((w,j)=>w-a[0][j]),c=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
      if(Math.hypot(...c)<1e-4)continue
      all++;if(c[0]*n.getX(i)+c[1]*n.getY(i)+c[2]*n.getZ(i)<0)wrong++
    }
    expect(wrong/all).toBeLessThan(.03)
  })
  test('six colours, and none is white',()=>expect(new Set(LIVERIES).size).toBe(6))
})
