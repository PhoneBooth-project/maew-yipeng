import {test,expect} from 'bun:test'
import {controlLabels} from './panels.js'
import words from './texts.th.json'
import book from '../postcards/cards.th.json'

test('touch controls keep the published Thai actions and omit all key names',()=>{
  const touch=controlLabels(words,book,true)
  expect(Object.keys(touch)).toEqual([...Object.keys(words.keys),'album'])
  for(const label of Object.values(touch))expect(label).not.toMatch(/[A-Z]|\d|\s{2}/)
  expect(touch.jump).toBe(words.keys.jump.split('  ')[0])
  expect(touch.use).toBe(words.keys.use.split('  ')[0])
  expect(controlLabels(words,book,false)).toEqual({...words.keys,album:book.key})
})
