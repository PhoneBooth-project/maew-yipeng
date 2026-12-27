import {expect,test} from 'bun:test'
import {gameUrl} from './transport.js'

test('a link can override the room server only during inspection',()=>{
  const page=new URL('https://play.example:9443/game/')
  const query=new URLSearchParams('ws=ws://127.0.0.1:8858')
  expect(gameUrl(page,query)).toBe('wss://play.example:9443/ws')
  const local=new URL('http://127.0.0.1:8857/')
  expect(gameUrl(local,query)).toBe('ws://127.0.0.1:8856')
  query.set('inspect','1')
  expect(gameUrl(local,query)).toBe('ws://127.0.0.1:8858')
})
