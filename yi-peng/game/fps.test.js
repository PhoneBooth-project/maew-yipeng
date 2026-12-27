import {test,expect} from 'bun:test'
import {frameStats} from './fps.js'

test('frames a second come from the last second, the slowest picture from the last two',()=>{
  const s=frameStats()
  let now=1000
  for(let i=0;i<300;i++)s.add(now+=1000/120)
  expect(s.read().fps).toBe(120)
  s.add(now+=80)
  for(let i=0;i<150;i++)s.add(now+=1000/120)
  const {fps,slow}=s.read()
  expect(fps).toBe(120)
  expect(slow).toBeCloseTo(80,3)
  for(let i=0;i<150;i++)s.add(now+=1000/120)
  expect(s.read().slow).toBeCloseTo(1000/120,3)
})
test('coming back to the tab does not count as one slow picture',()=>{
  const s=frameStats()
  let now=0
  for(let i=0;i<60;i++)s.add(now+=20)
  s.add(now+=60000)
  for(let i=0;i<10;i++)s.add(now+=20)
  expect(s.read().slow).toBeCloseTo(20,3)
})
