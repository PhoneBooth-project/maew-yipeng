import {describe,expect,test} from 'bun:test'
import {KERB,KINDS,bars,corners,footpath,outside,solids,stripes,tileSheet} from './oldtown.js'
import {existsSync,readFileSync} from 'node:fs'

const FILE=new URL('../city/oldtown.json',import.meta.url)
const area=([a,b,c])=>((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2
describe('the ground of the old town',()=>{
  test('rings come back from steps in centimetres',()=>{
    expect(corners([100,200,50,0,0,-25])).toEqual([[1,2],[1.5,2],[1.5,1.75]]);expect(corners([7,1,2,3,4],3)).toEqual([[.03,.04]])
  })
  test('a street that comes into the old town is cut at its border',()=>{
    const box=[-10,-10,10,10]
    expect(outside([-20,0],[20,0],box)).toEqual([[0,.25],[.75,1]]);expect(outside([-20,0],[0,0],box)).toEqual([[0,.5]])
    expect(outside([0,0],[5,5],box)).toEqual([]);expect(outside([-20,30],[20,30],box)).toEqual([[0,1]]);expect(outside([-20,-20],[-15,30],box)).toEqual([[0,1]])
  })
  test('dashes keep their length and their gaps round a bend',()=>{
    const list=stripes([[0,0],[10,0],[10,10]],.1,2,4),length=list.reduce((s,[a,b])=>s+Math.hypot(b[0]-a[0],b[1]-a[1]),0)
    expect(length).toBeCloseTo(8,5);expect(stripes([[0,0],[10,0]],.1,0,0).length).toBe(1)
    for(const [a,,,d] of list)expect(Math.hypot(a[0]-d[0],a[1]-d[1])).toBeCloseTo(.1,6)
  })
  test('the bars of a crossing lie side by side across the street',()=>{
    const list=bars([5,5,0,6,3]);expect(list.length).toBe(6)
    for(const [a,b,c] of list){expect(Math.abs(a[0]-5)).toBeLessThanOrEqual(3);expect(Math.abs(b[0]-a[0])).toBeCloseTo(.52,2);expect(Math.abs(c[1]-b[1])).toBeCloseTo(3,6)}
  })
  test('a small town: all ground looks up, the footpath is higher, walls stand in the way',()=>{
    const town={tile:100,box:[0,0,100,100],kinds:['asphalt','concrete','walk'],tiles:[[0,0,[[0,[1000,1000,2000,0,0,2000,-2000,0]],[2,[3000,1000,300,0,0,2000,-300,0],[3100,1500,50,0,0,50,-50,0]]]]],
      kerbs:[[1,3000,1000,0,2000]],lines:[[0,10,200,400,1100,2000,1800,0]],shapes:[],zebra:[[2000,2000,0,600,300]],walls:[[400,5000,5000,1000,0,0,300,-1000,0]],fences:[[170,7000,7000,1000,0]]}
    const s=tileSheet(town,0);let up=0
    for(let i=0;i<s.i.length;i+=3){
      const [a,b,c]=[0,1,2].map(k=>s.i[i+k]),P=k=>[s.p[3*k],s.p[3*k+1],s.p[3*k+2]],A=P(a),B=P(b),C=P(c)
      const n=[(B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]),(B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]),(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])]
      const l=Math.hypot(...n)||1,said=[s.n[3*a],s.n[3*a+1],s.n[3*a+2]];expect((n[0]*said[0]+n[1]*said[1]+n[2]*said[2])/l).toBeGreaterThan(.55);if(said[1]===1)up++
    }
    expect(up).toBeGreaterThan(20)
    const at=footpath(town);expect(at(31,12)).toBe(KERB);expect(at(31.2,15.2)).toBe(0);expect(at(20,20)).toBe(0);expect(at(500,0)).toBe(0)
    const list=solids(town);expect(list.length).toBe(2);expect(list[0].height).toBeCloseTo(4.4);expect(list[1].polygon.length).toBe(4)
  })
  test.if(existsSync(FILE))('the real file: every square becomes ground without a broken number, and a street has its paint',()=>{
    const town=JSON.parse(readFileSync(FILE,'utf8')),seen=new Set();let triangles=0
    for(let k=0;k<town.tiles.length;k++){
      const s=tileSheet(town,k);triangles+=s.i.length/3
      expect(s.p.every(Number.isFinite)).toBeTrue();expect(Math.max(...[0,1e9].slice(0,1),s.i.reduce((a,b)=>Math.max(a,b),0))).toBeLessThan(s.p.length/3)
      for(let i=0;i<s.k.length;i+=2)seen.add(KINDS[s.k[i]])
    }
    for(const k of ['asphalt','walk','alley','grass','temple','block','white','yellow','red','moat','brick'])expect(seen.has(k),k).toBeTrue()
    expect(triangles).toBeLessThan(220000);console.log('triangles of the whole ground',triangles)
  })
})
