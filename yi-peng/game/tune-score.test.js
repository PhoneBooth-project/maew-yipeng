import {expect,test} from 'bun:test'
import {rideBest,tuneScore} from './tune-score.js'
import words from './texts.th.json'

const song=()=>{
  const notes=Array.from({length:12},()=>({collected:false}))
  const pads=[{row:0},{row:0},{row:0},{row:1},{row:1}]
  const phrases=[{first:0,last:3,need:4,to:20},{first:4,last:7,need:4,to:40},{first:8,last:11,need:4,to:60}]
  return {notes,pads,phrases,score:tuneScore(notes,pads,phrases)}
}

test('individual notes and partial rows earn no star; a whole phrase and row earn one each',()=>{
  const {score,notes}=song()
  expect(score.catch(0)).toBe(true);expect(score.catch(0)).toBe(false)
  expect(notes[0].collected).toBe(true);expect(score.stars).toBe(0)
  for(let i=1;i<4;i++)score.catch(i)
  expect(score.pass(20)).toEqual([]);expect(score.pass(21)).toEqual([0])
  expect(score.stars).toBe(1);expect(score.pass(25)).toEqual([])
  expect(score.bounce(0)).toBe(false);expect(score.bounce(0)).toBe(false)
  expect(score.bounce(1)).toBe(false);expect(score.bounce(2)).toBe(true)
  expect(score.bounce(2)).toBe(false);expect(score.stars).toBe(2)
})

test('idle and incomplete hands earn no phrase; several completed phrases survive a long frame',()=>{
  const {score}=song()
  for(const i of [0,1,3,4,5,7])score.catch(i)
  expect(score.pass(50)).toEqual([]);expect(score.stars).toBe(0)
  const good=song().score
  for(let i=0;i<12;i++)good.catch(i)
  expect(good.pass(80)).toEqual([0,1,2]);expect(good.stars).toBe(3)
  expect(good.share).toBe(1)
})

test('a best message needs eight passed notes, at least half, and a real improvement',()=>{
  const {score}=song()
  for(let i=0;i<12;i++)score.catch(i)
  score.pass(30);expect(rideBest(0,score)).toBe(null)
  score.pass(50);expect(score.share).toBe(1)
  expect(rideBest(0,score)).toBe(1);expect(rideBest(1,score)).toBe(null)
  expect(rideBest(.997,score)).toBe(null)
  expect(rideBest(0,{passed:8,share:.4})).toBe(null)
})

test('ride copy is the requested Thai, in the grannies’ voice',()=>{
  expect(words.tune).toEqual({goal:'ทำนอง',whole:'ครบวรรค!',bounced:'เด้งครบแถว!',best:'เก็บทำนองได้ {n}% ดีกว่าทุกรอบเลย'})
  expect(Object.values(words.tune).join(' ')).not.toMatch(/ครับ|ผม/)
})

test('leaving during a phrase counts only the completed phrases in the ride share',()=>{
  const {score}=song()
  for(const i of [0,1,4,5,6,7,8,9,10,11])score.catch(i)
  score.pass(30)
  expect(score.caught).toBe(10);expect(score.passed).toBe(4)
  expect(score.share).toBe(.5);expect(rideBest(0,score)).toBe(null)
})
