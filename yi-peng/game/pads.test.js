import {test,expect} from 'bun:test'
import {boardingAction,canChauffeur,deflect,running,drift,gamepadY,mainAction,meant,FINGER,REST,RIM,KEEP} from './pads.js'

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
test('a finger turns the view farther than the mouse: a swipe of 330 pixels looks behind',()=>{
  expect(330*FINGER[0]*.005*180/Math.PI).toBeGreaterThan(170);expect(330*FINGER[0]*.005*180/Math.PI).toBeLessThan(190)
  expect(FINGER[1]).toBeLessThan(FINGER[0])
})
test('the big button does what there is to do here, and jumps when there is nothing',()=>{
  expect(mainAction()).toBe('jump')
  expect(mainAction({word:'ขึ้นรถ'})).toBe('use')
  expect(mainAction({word:'ลงรถ',ride:true})).toBe('use')
  expect(mainAction({ride:true,led:true})).toBe('jump');expect(mainAction({ride:true})).toBe(null)
  expect(mainAction({ride:true,led:true,word:'ลงรถ'})).toBe('jump')
  // The drone comes home, or follows the car below it. In a photo it is the shutter, whatever is near.
  expect(mainAction({drone:true})).toBe('home');expect(mainAction({drone:true,ride:true})).toBe('home');expect(mainAction({drone:true,word:'ตามรถคันนี้'})).toBe('use')
  expect(mainAction({photo:true,word:'ขึ้นรถ'})).toBe('save')
})
test('a car that rolls past does not steal a jump, and two quick taps do not get on and off again',()=>{
  const jump={does:'jump',word:null},on={does:'use',word:'ขึ้นรถ'},off={does:'use',word:'ลงรถ'}
  expect(meant(on,jump,90)).toBe('jump');expect(meant(on,jump,400)).toBe('use')
  expect(meant(off,on,200)).toBe(null);expect(meant(off,on,700)).toBe('use')
  expect(meant(jump,on,10)).toBe('jump');expect(meant({does:null,word:null},off,10)).toBe(null)
  expect(meant(jump,null,0)).toBe('jump')
})
test('the view comes round behind the kitten, but not when it walks towards us',()=>{
  expect(drift(0,.8,1,.1)).toBeGreaterThan(0)
  expect(drift(0,-.8,1,.1)).toBeLessThan(0)
  expect(drift(0,3.1,1,.1)).toBe(0)
  expect(drift(3.1,-3.1,1,.1)).toBeGreaterThan(0)
  expect(drift(0,.8,0,.1)).toBe(0)
})
test('gamepad Y switches once per press',()=>{
  const pad={connected:true,buttons:Array.from({length:4},()=>({pressed:false}))}
  expect(gamepadY(pad,false)).toEqual({pressed:false,down:false})
  pad.buttons[3].pressed=true
  expect(gamepadY(pad,false)).toEqual({pressed:true,down:true})
  expect(gamepadY(pad,true)).toEqual({pressed:false,down:true})
  pad.buttons[3].pressed=false
  expect(gamepadY(pad,true)).toEqual({pressed:false,down:false})
})
test('boarding keeps a chosen goal, resumes a paused one, or begins a sightseeing ride in every vehicle',()=>{
  expect(boardingAction({hasGoal:true})).toBe('keep')
  expect(boardingAction({hasGoal:true,paused:true})).toBe('resume')
  expect(boardingAction()).toBe('roam')
  for(const kind of ['tuktuk','car','bus','truck','scooter','boat','plane'])expect(canChauffeur(kind)).toBe(true)
  expect(canChauffeur(null)).toBe(false)
})
