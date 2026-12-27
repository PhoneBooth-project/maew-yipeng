import {test,expect} from 'bun:test'
import {deflect,running,sweep,drift,REST,RIM,KEEP} from './pads.js'

test('the middle of a pad is still, the rim is full power, up is forward',()=>{
  expect(deflect(5,3,60)).toMatchObject({x:0,y:0,power:0})
  const up=deflect(0,-60,60)
  expect(up.y).toBeCloseTo(1);expect(up.x).toBeCloseTo(0)
  const far=deflect(300,0,60)
  expect(far.x).toBeCloseTo(1);expect(far.power).toBe(1)
  // No jump where the pad begins to answer.
  expect(deflect(60*REST+.6,0,60).power).toBeLessThan(.02)
  const slant=deflect(30,-30,60)
  expect(slant.x).toBeCloseTo(slant.y)
  expect(Math.hypot(slant.x,slant.y)).toBeCloseTo(slant.power)
})
test('a run starts at the rim and survives a tired thumb',()=>{
  expect(running(RIM-.01,false)).toBe(false)
  expect(running(RIM,false)).toBe(true)
  expect(running(KEEP,true)).toBe(true)
  expect(running(KEEP-.01,true)).toBe(false)
})
test('the right pad turns finely in the middle and about 160 degrees a second at the rim',()=>{
  const full=sweep(1,0,1).x*.005*180/Math.PI,half=sweep(.5,0,1).x/sweep(1,0,1).x
  expect(full).toBeGreaterThan(140);expect(full).toBeLessThan(185)
  expect(half).toBeLessThan(.36)
  expect(sweep(-1,0,.1).x).toBeCloseTo(-sweep(1,0,.1).x)
  // Pushed up it looks up: the same as a finger moving up the picture.
  expect(sweep(0,1,.1).y).toBeLessThan(0)
})
test('the view comes round behind the kitten, but not when it walks towards us',()=>{
  expect(drift(0,.8,1,.1)).toBeGreaterThan(0)
  expect(drift(0,-.8,1,.1)).toBeLessThan(0)
  expect(drift(0,3.1,1,.1)).toBe(0)
  expect(drift(3.1,-3.1,1,.1)).toBeGreaterThan(0)
  expect(drift(0,.8,0,.1)).toBe(0)
})
