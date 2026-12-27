import {test,expect} from 'bun:test'
import {deck,reading} from './chat.js'
import words from './texts.th.json'

test('every exchange of a kind comes once before one comes again',()=>{
  const cards=deck({banter:[['a'],['b'],['c']]}),seen=[]
  expect(cards.fresh('banter')).toBe(true)
  for(let i=0;i<3;i++)seen.push(cards.draw('banter')[0])
  expect(seen.sort()).toEqual(['a','b','c'])
  expect(cards.fresh('banter')).toBe(false)
  expect(cards.draw('banter')).toHaveLength(1)
  expect(cards.draw('nothing')).toBeNull()
})
test('a longer line stays longer, vowels above and below cost no time',()=>{
  expect(reading('นั่งรถแดง ลมตีหน้ามันส์เลย')).toBeGreaterThan(reading('เก่งมากหลาน'))
  expect(reading('ก')).toBe(1.9)
  expect(reading('กี่')).toBe(1.9)
})
test('two women talk, each line short enough for a phone, and nobody says they are there for real when they are not',()=>{
  const {talk}=words
  for(const kind of ['start','found','place_done','all_done','late','run','water','truck','inside','drone','banter',...Object.keys(words.places)]){
    expect(talk[kind]?.length).toBeGreaterThan(0)
    for(const exchange of talk[kind])for(const [who,line] of exchange){
      expect(['sai','sri']).toContain(who)
      expect(line.length).toBeLessThan(78)
      expect(line).not.toMatch(/ครับ|ผม|รีล/)
    }
  }
  // What is dreamt up says so in the same breath.
  expect(talk.sea.flat().map(l=>l[1]).join(' ')).toMatch(/ไม่มีทะเล/)
  expect(talk.thaphae.flat().map(l=>l[1]).join(' ')).toMatch(/แขวนในฝัน/)
})
test('a bubble goes to the nearest free spot between the buttons, rather up than over her face',async()=>{
  const {dodge}=await import('./chat.js'),box={x:560,y:30,w:250,h:60}
  expect(dodge(box,[],844,390)).toEqual({x:560,y:30})
  const tools={x:540,y:12,w:286,h:42},chip={x:142,y:12,w:250,h:34}
  const got=dodge(box,[tools,chip],844,390)
  expect(got.y).toBe(61);expect(got.x).toBe(560)
  // Something below it as well: aside.
  const boxed=dodge(box,[tools,chip,{x:500,y:70,w:330,h:200}],844,390)
  expect(boxed.x+box.w).toBeLessThanOrEqual(500)
  // Never outside the picture, not even when nothing is free.
  const none=dodge({x:-90,y:500,w:250,h:60},[{x:0,y:0,w:844,h:390}],844,390)
  expect(none).toEqual({x:-90,y:500})
  expect(dodge({x:-90,y:500,w:250,h:60},[],844,390)).toEqual({x:7,y:323})
})
