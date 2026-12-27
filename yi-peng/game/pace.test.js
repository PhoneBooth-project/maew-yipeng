import {test,expect} from 'bun:test'
import {pacer} from './pace.js'

// A screen with a fixed refresh: the next call comes at the first refresh after the work of a drawn picture is done.
function screen(hz,work,seconds=3){
  const p=pacer(),step=1000/hz,at=[]
  let n=0
  while(n*step<seconds*1000){
    const now=n*step
    if(p.due(now)){at.push(now);n+=Math.max(1,Math.ceil(work(at.length)/step))}else n++
  }
  const gaps=at.slice(1).map((t,i)=>t-at[i]).slice(20)
  return {fps:at.filter(t=>t>=seconds*1000-1000).length,gaps,uneven:Math.max(...gaps)-Math.min(...gaps)}
}
test('a 120 Hz screen gets 60 even pictures, whether one takes 3 or 13 ms',()=>{
  for(const work of [()=>3,()=>13,n=>n%3?5:14]){
    const s=screen(120,work)
    expect(s.fps).toBe(60);expect(s.uneven).toBeLessThan(.01)
  }
})
test('slower screens get every refresh, faster ones between 60 and 90',()=>{
  expect(screen(60,()=>9).fps).toBe(60)
  expect(screen(75,()=>9).fps).toBe(75)
  expect(screen(100,()=>5).fps).toBe(100)
  expect(screen(144,()=>5).fps).toBe(72)
  expect(screen(240,()=>5).fps).toBe(60)
})
test('one slow picture costs one refresh, and the rhythm goes on',()=>{
  const s=screen(120,n=>n===60?20:6)
  expect(s.gaps.filter(g=>g>17)).toHaveLength(1)
  expect(Math.max(...s.gaps)).toBeCloseTo(25,3)
})
