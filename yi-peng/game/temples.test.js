import {describe,expect,test} from 'bun:test'
import {readFileSync} from 'node:fs'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Scene} from 'three'
import {createTemples,placements,stretch,templeSolids} from './temples.js'

const read=f=>JSON.parse(readFileSync(new URL('../city/'+f,import.meta.url),'utf8')),file=read('temples.json')
const sizes=Object.fromEntries([['VIHARN_L',14.5,27.8,14.4],['VIHARN_M',11.5,20.1,12],['UBOSOT',8.6,14,10],['TEAK_HALL',11,18,11],['HO_TRAI',7,10,11],['SALA',9,12,6],['KUTI_L',12,18,8],['KUTI_S',8,10,5],['CHEDI_BELL',10,10,20],['CHEDI_GOLD',7,7,16],['CHEDI_NICHES',9,9,17],['CHEDI_BURMESE',9,9,15],['CHEDI_RUIN',8,8,9],['GATE_KHONG',7,2.5,9],['WALL',4,.5,1.7]].map(([n,width,length,height])=>[n,{width,length,height}]))
describe('temples',()=>{
  test('halls fit their outline, chedis stay round',()=>{
    expect(stretch('VIHARN_L',sizes.VIHARN_L,14.5,27.8)).toEqual([1,1,1]);expect(stretch('VIHARN_L',sizes.VIHARN_L,40,40)[0]).toBeCloseTo(1.36)
    const c=stretch('CHEDI_BELL',sizes.CHEDI_BELL,8,10);expect(c[0]).toBe(c[2]);expect(c[0]).toBeCloseTo(.9)
  })
  test('walls are whole pieces from corner to corner, and block the way; one can walk through a gate',()=>{
    const small={models:['VIHARN_L'],put:[[0,0,0,1.2,14,28]],gates:[[0,20,0]],walls:[[-2000,2000,1600,0,0,-900]]},list=placements(small,sizes),walls=list.filter(p=>p.model==='WALL')
    expect(walls.length).toBe(6);expect(walls.reduce((s,p)=>s+p.s[0]*4,0)).toBeCloseTo(25,5)
    const solid=templeSolids(small,sizes),inside=(x,z)=>solid.some(({polygon:p})=>{let k=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i].z>z)!==(p[j].z>z)&&x<(p[j].x-p[i].x)*(z-p[i].z)/(p[j].z-p[i].z)+p[i].x)k=!k;return k})
    expect(inside(-10,20)).toBeTrue();expect(inside(-4,15)).toBeTrue();expect(inside(0,20)).toBeFalse();expect(inside(1.2,20)).toBeFalse();expect(inside(2.4,20)).toBeTrue()
  })
  test('the real temples: near ones have all their detail, the others the simple shape, none twice',()=>{
    const models=new Group();for(const n of Object.keys(sizes))for(const far of ['','_FAR'])for(const mat of ['BODY','GOLD']){const m=new Mesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({name:mat}));m.name=n+far+(mat==='GOLD'?'_1':'');models.add(m)}
    const t=createTemples(new Scene(),{file,sizes,models}),camera=new PerspectiveCamera(),p=t.all.filter(p=>p.model==='VIHARN_L').sort((a,b)=>Math.hypot(a.x-400,a.z)-Math.hypot(b.x-400,b.z))[0];camera.position.set(p.x+20,2,p.z);camera.lookAt(p.x,2,p.z);camera.updateMatrixWorld();t.update(camera)
    const n=k=>t.group.children.filter(m=>m.name===k).map(m=>m.count);expect(n('TEMPLE_VIHARN_L')[0]).toBeGreaterThanOrEqual(1);expect(n('TEMPLE_VIHARN_L').length).toBe(2);expect(n('TEMPLE_VIHARN_L_FAR')[0]).toBeGreaterThan(2)
    camera.position.set(0,900,1);camera.lookAt(0,0,0);camera.updateMatrixWorld();t.update(camera);expect(t.group.children.filter(m=>!m.name.includes('FAR')).every(m=>m.count===0)).toBeTrue()
    expect(t.group.children.filter(m=>m.name.endsWith('_FAR')&&!m.name.includes('WALL')).reduce((s,m)=>s+m.count,0)).toBe(2*t.all.filter(p=>p.model!=='WALL').length);expect(t.top(p.x,p.z)).toBeGreaterThan(9)
  })
})
