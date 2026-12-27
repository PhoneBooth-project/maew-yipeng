// A WebTransport version can send Move on datagrams and everything else on
// a reliable stream. Each payload is still exactly one protobuf frame.
export function connect(url,{open,frame,close}){
  const socket=new WebSocket(url)
  socket.binaryType='arraybuffer'
  socket.onopen=open
  socket.onmessage=e=>{if(e.data instanceof ArrayBuffer)frame(new Uint8Array(e.data))}
  socket.onclose=close
  return {kind:'websocket',
    send(bytes){if(socket.readyState===WebSocket.OPEN)socket.send(bytes)},
    close(){socket.close()}
  }
}

export function gameUrl(location,query){
  if(query.has('inspect')&&query.get('ws'))return query.get('ws')
  if(location.protocol==='http:'&&/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))return 'ws://127.0.0.1:8856'
  return (location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws'
}

// Browser consoles log every failed WebSocket upgrade, even with an error
// handler. After the first miss, ask the game server quietly before retrying.
export async function available(url){
  const test=new URL(url).port==='8858'
  const response=await fetch('./game/online.json'+(test?'?test':''),{cache:'no-store',signal:AbortSignal.timeout(2000)})
  return response.ok?(await response.json()).ready:null
}
