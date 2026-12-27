import {test,expect} from 'bun:test'
import {far,nextPlace,playerMark,streetAt} from './minimap.js'
import {indexStreets} from './geography.js'
import words from './texts.th.json'

const roads=[{p:[[0,0],[100,0]],n:'ถนนท่าแพ',k:'primary',lanes:2},{p:[[50,3],[50,90]],k:'service',lanes:1},{p:[[0,60],[100,60]],n:'ซอย 1',k:'residential',lanes:1}]
test('the caption names the street under the feet, and none in a yard',()=>{
  const geo=indexStreets(roads)
  expect(streetAt(geo,40,4)).toBe('ถนนท่าแพ')
  expect(streetAt(geo,40,55)).toBe('ซอย 1')
  expect(streetAt(geo,40,30)).toBe('')
})
test('the map points to the nearest place that still hides lanterns',()=>{
  const place=(id,x,count,root={})=>({id,count,root,pos:{x,z:0}})
  const places=[place('a',100,5),place('b',300,2),place('c',900,0),place('d',10,0,null)]
  expect(nextPlace(places,0,0)).toMatchObject({place:{id:'b'},metres:300})
  expect(nextPlace([place('a',100,5)],0,0)).toBeNull()
})
test('distances are short to read',()=>{
  expect(far(423,words.near)).toBe('420 ม.')
  expect(far(2460,words.near)).toBe('2.5 กม.')
})

test('friends are coat dots inside the map and arrows pointing out at the rim',()=>{
  const noop=()=>{},points=[]
  const g={save:noop,restore:noop,beginPath:noop,closePath:noop,stroke:noop,fill:noop,lineTo:noop,
    arc:(x,y)=>points.push([x,y]),rotate:a=>points.push(a),moveTo:(x,y)=>points.push([x,y])}
  playerMark(g,4,3,50,4,'#e8d5b1')
  expect(points).toEqual([[4,3]])
  expect(g.fillStyle).toBe('#e8d5b1')
  playerMark(g,0,-500,50,4,'#c97937')
  expect(points.slice(1)).toEqual([-Math.PI/2,[54,0]])
  expect(g.fillStyle).toBe('#c97937')
})
