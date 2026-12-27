import {describe,expect,test} from 'bun:test'
import {BOUNDS,CLOSEST,FIRST,LEVELS,frameOf,glide,inside,level,parted,ruler,toPage,toWorld,under,widest,zoomAt} from './citymap.js'

const view={x:120,z:-40,c:.8,w:1200,h:700}
describe('the view of the big map',()=>{
  test('page and town are one to one',()=>{
    for(const p of [[0,0],[600,350],[1199,3]]){const [x,z]=toWorld(view,...p),[a,b]=toPage(view,x,z);expect(a).toBeCloseTo(p[0]);expect(b).toBeCloseTo(p[1])}
    expect(toWorld(view,600,350)).toEqual([120,-40])
  })
  test('what lies under the finger stays there when the map comes nearer',()=>{
    for(const k of [.5,1.3,3]){const at=toWorld(view,300,600),next=zoomAt(view,300,600,k);expect(next.c).toBeCloseTo(.8*k);const [x,z]=toWorld(next,300,600);expect(x).toBeCloseTo(at[0]);expect(z).toBeCloseTo(at[1])}
  })
  test('nobody leaves the world, and the farthest view still fills the picture',()=>{
    const far=zoomAt(view,600,350,1e-6);expect(far.c).toBeCloseTo(widest(1200,700));expect(zoomAt(view,0,0,1e6).c).toBe(CLOSEST)
    const v=inside({...view,x:1e6,z:-1e6});expect(toWorld(v,1200,0)[0]).toBeCloseTo(BOUNDS[2]);expect(toWorld(v,1200,0)[1]).toBeCloseTo(BOUNDS[1])
  })
  test('squares are never blown up by more than half',()=>{
    for(let c=widest(390,844);c<=CLOSEST;c*=1.07){const l=level(c);expect(l).toBeGreaterThanOrEqual(0);expect(l).toBeLessThan(LEVELS);expect(c/(FIRST*2**l)).toBeLessThan(1.5)}
  })
  test('the way to another view ends there, and a long one rises over the town',()=>{
    const b={x:-6780,z:-1840,c:.9},end=glide(view,b,1);expect(end.x).toBeCloseTo(b.x);expect(end.z).toBeCloseTo(b.z);expect(end.c).toBeCloseTo(b.c)
    expect(glide(view,b,.5).c).toBeLessThan(.3);expect(glide(view,{x:130,z:-40,c:.8},.5).c).toBeGreaterThan(.75);expect(glide(view,b,0).x).toBeCloseTo(view.x)
  })
  test('the ruler shows a round length',()=>{
    for(const c of [.06,.3,.62,1.9,5]){const n=ruler(c);expect(n*c).toBeLessThanOrEqual(104);expect(n*c).toBeGreaterThan(35);expect(String(n)).toMatch(/^[125]0*$/)}
  })
})
test('a finger finds the sign or its name, the nearer one, and never the name of a quarter',()=>{
  const at=(n,x,y,o={})=>({sign:{n,...o},x,y,icon:9,lines:[n],box:[x+12,y-8,x+90,y+8]}),plan={signs:[at('ก',0,0),at('ข',30,0),at('ย่าน',200,0,{town:true})]},place=s=>[plan.signs.find(p=>p.sign===s)?.x??s.x,s.y]
  const where=s=>[s.x,s.y]
  expect(under(plan,2,3,9,where).sign.n).toBe('ก');expect(under(plan,29,-4,9,where).sign.n).toBe('ข');expect(under(plan,100,2,9,where).sign.n).toBe('ข')
  expect(under(plan,240,0,9,where)).toBeNull();expect(under(plan,0,60,9,where)).toBeNull()
  // The map has moved since the names were laid out.
  expect(under(plan,102,3,9,s=>[s.x+100,s.y]).sign.n).toBe('ก')
})
test('a whole way fits into the picture, and a short one is no closer than a street',()=>{
  const p=[[-6780,-1840],[-2000,-1500],[777,59]],v=frameOf(p,view);for(const q of p){const [a,b]=toPage(v,...q);expect(a).toBeGreaterThan(60);expect(a).toBeLessThan(1140);expect(b).toBeGreaterThan(90);expect(b).toBeLessThan(640)}
  expect(frameOf([[0,0],[20,5]],view).c).toBeLessThanOrEqual(1.1)
})
test('the way somebody is led falls into what is done and what is left',()=>{
  const p=[[0,0],[100,0],[100,50]],[a,b]=parted(p,120);expect(a).toEqual([[0,0],[100,0],[100,20]]);expect(b).toEqual([[100,20],[100,50]])
  expect(parted(p,0)[1]).toEqual(p);expect(parted(p,999)[1].length).toBeLessThanOrEqual(2);expect(parted(p,999)[0].at(-1)).toEqual([100,50])
})
