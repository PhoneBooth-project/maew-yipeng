import {expect,test} from 'bun:test'
import {STREET,inkWidth,points,ramp,smooth,tileStore,weight} from './mapink.js'

test('a table is read in steps of doubling and holds its ends',()=>{
  const t=[[1,10],[4,30]];expect(ramp(t,.1)).toBe(10);expect(ramp(t,2)).toBeCloseTo(20);expect(ramp(t,9)).toBe(30);expect(smooth(.5)).toBe(.5)
})
test('a street is never thinner than its weight asks, and from close up it is as wide as it is',()=>{
  const big={k:'primary',lanes:3},soi={k:'residential',lanes:0}
  for(const c of [.1,.3,.6,1]){expect(inkWidth(big,c)).toBeGreaterThan(inkWidth(soi,c));for(const r of [big,soi])expect(inkWidth(r,c)).toBeGreaterThanOrEqual(ramp(STREET[weight(r.k)].least,c))}
  expect(inkWidth(big,4)).toBeCloseTo(4*10*.96);expect(weight('secondary_link')).toBe(2);expect(weight('trunk')).toBe(5);expect(weight('never heard of')).toBe(1)
})
test('a row of numbers is a line: the first point, then steps, in decimetres',()=>{
  expect(points([100,-50,10,0,0,25])).toEqual([[10,-5],[11,-5],[11,-2.5]]);expect(points([23,100,0,5,5],1)).toEqual([[10,0],[10.5,.5]])
})
test('squares are painted when they are wanted, the nearest first, and the oldest go',()=>{
  const was=globalThis.document,drawn=[];globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({setTransform(){}})})}
  try{
    const store=tileStore({paint:(g,x)=>drawn.push(x)},3),ask=(k,far)=>store.get(k,{x:k,z:0,size:10,scale:1.55,c:1,far,look:{}})
    expect(store.work()).toBe(false)
    for(const [k,far] of [[1,50],[2,5],[3,20]])expect(ask(k,far)).toBeNull()
    expect(store.waiting).toBe(3);expect(store.work()).toBe(true);expect(drawn).toEqual([2]);expect(store.waiting).toBe(0)
    ask(1,50);ask(3,20);store.work(1000,2);expect(drawn).toEqual([2,3,1]);expect(ask(2,0)).not.toBeNull()
    // Fifteen and a half dots become sixteen: no square ends in half a dot.
    expect(ask(2,0).width).toBe(16)
    ask(4,1);store.work();expect(store.painted).toBe(3);expect(store.get(3)).toBeNull();expect(store.get(2)).not.toBeNull()
    store.trim(1);expect(store.painted).toBe(1)
  }finally{globalThis.document=was}
})
