import {test,expect} from 'bun:test'
import {unlockedCards} from './album.js'
import {progress} from './quest.js'
import book from '../postcards/cards.th.json'
import world from '../world.json'
import {existsSync} from 'node:fs'

test('the fifth unique saved lantern unlocks three cards, including on reload',()=>{
  const places=Object.keys(world).map(id=>({id,marks:Array.from({length:5},(_,i)=>({name:'LANTERN_'+(i+1)}))}))
  let cache
  const store={getItem:()=>cache,setItem:(_,s)=>{cache=s}}
  const state=progress(places,store)
  const cards=()=>{
    const loaded=progress(places,store)
    return unlockedCards(places.map(p=>({...p,count:loaded.count(p)})),book)
  }
  for(const [i,p] of places.entries()){
    for(const m of p.marks.slice(0,4))state.find(p,m)
    expect(cards()).toHaveLength(i*3)
    state.find(p,p.marks[4])
    expect(cards()).toHaveLength(i*3+3)
  }
  const all=cards()
  expect(new Set(all.map(c=>c.file)).size).toBe(18)
  for(const c of all){
    expect([c.title,c.label,c.story]).toEqual(book.cards[c.id][c.number-1])
    for(const suffix of ['-s.webp','.webp']) expect(existsSync('../'+c.file+suffix)).toBeTrue()
  }
})
