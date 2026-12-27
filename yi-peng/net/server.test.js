import {afterEach,describe,expect,test} from 'bun:test'
import {originAllowed,startServer} from './server.js'
import {decodeServer,encodeClient} from './wire.js'

const running=[]
afterEach(()=>{while(running.length)running.pop().stop()})

describe('origin checks',()=>{
  test('accepts the page host and optionally another loopback port',()=>{
    expect(originAllowed('http://127.0.0.1:8856','127.0.0.1:8856')).toBe(true)
    expect(originAllowed('http://127.0.0.1:8857','127.0.0.1:8856')).toBe(false)
    expect(originAllowed('http://127.0.0.1:8857','127.0.0.1:8856',true)).toBe(true)
    expect(originAllowed('http://[::1]:8857','[::1]:8856',true)).toBe(true)
    expect(originAllowed('https://play.example','127.0.0.1:8856',true)).toBe(false)
    expect(originAllowed('file://127.0.0.1/path','127.0.0.1:8856',true)).toBe(false)
    expect(originAllowed(null,'127.0.0.1:8856',true)).toBe(false)
  })
})

test('serves health and exchanges binary protobuf frames',async()=>{
  const app=startServer({port:0,local:true});running.push(app)
  const port=app.server.port,url='ws://127.0.0.1:'+port+'/health'
  const health=await fetch('http://127.0.0.1:'+port+'/health').then(r=>r.json())
  expect(health).toMatchObject({players:0,rooms:0,messages:0,bytes:0})
  const socket=new WebSocket(url,{headers:{Origin:'http://127.0.0.1:9999'}})
  socket.binaryType='arraybuffer'
  const opened=new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
  await opened
  socket.send(encodeClient({hello:{version:1,name:'Mali',coat:0,room:''}}))
  const frame=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('welcome timeout')),1000)
    socket.onmessage=event=>{clearTimeout(timeout);resolve(decodeServer(event.data))}
  })
  expect(frame.welcome).toMatchObject({id:1,rate:15,players:[]})
  socket.close()
  await new Promise(resolve=>socket.onclose=resolve)
})

test('the socket rejects an oversized binary frame before it reaches the room',async()=>{
  const app=startServer({port:0,local:true});running.push(app)
  const socket=new WebSocket('ws://127.0.0.1:'+app.server.port,{headers:{Origin:'http://127.0.0.1:8857'}})
  socket.binaryType='arraybuffer'
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('oversized frame remained open')),2000)
    socket.onopen=()=>socket.send(encodeClient({hello:{version:1,name:'บัวลอย'}}))
    socket.onmessage=()=>socket.send(crypto.getRandomValues(new Uint8Array(10000)))
    socket.onclose=()=>{clearTimeout(timeout);resolve()}
  })
  expect(app.world.status().players).toBe(0)
})
