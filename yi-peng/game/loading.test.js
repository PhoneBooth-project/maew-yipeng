import {test,expect} from 'bun:test'
import {share,STEPS} from './loading.js'

test('the bar starts empty, ends full and never passes the end',()=>{
  const work=Object.values(STEPS).reduce((a,b)=>a+b,0)
  expect(share(0,0,0)).toBe(0)
  expect(share(100,100,work)).toBeCloseTo(1,9)
  expect(share(140,100,work*2)).toBeCloseTo(1,9)
  expect(share(50,100,0)).toBeLessThan(share(100,100,0))
  expect(share(100,100,0)).toBeLessThan(share(100,100,STEPS.places))
})
