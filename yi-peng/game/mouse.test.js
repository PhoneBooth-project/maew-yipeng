import {expect,test} from 'bun:test'
import {GRIP,mouseLook} from './mouse.js'

// A page with a picture on it. lock: what the browser says to a request, true or false.
function page({able=true,store=null,...more}={}){
  const doc=new EventTarget(),canvas=new EventTarget(),turns=[],log=[],changes=[],state={wanted:true,walking:false,lock:true}
  doc.documentElement=new EventTarget();doc.defaultView=new EventTarget();doc.pointerLockElement=null;canvas.ownerDocument=doc
  const change=to=>{doc.pointerLockElement=to;doc.dispatchEvent(new Event('pointerlockchange'))}
  if(able)canvas.requestPointerLock=()=>{log.push('ask');if(!state.lock)return Promise.reject(new Error('not now'));change(canvas);return Promise.resolve()}
  doc.exitPointerLock=()=>{log.push('leave');change(null)}
  const mouse=mouseLook(canvas,{allowed:()=>state.wanted,walking:()=>state.walking,turn:(x,y)=>turns.push([x,y]),changed:h=>changes.push(h),told:h=>log.push(h),asked:()=>log.push('asked'),press:()=>log.push('press'),store,...more})
  const move=(x,y,{dx=0,dy=0,buttons=0,target=canvas,at=1000}={})=>{
    const e=new Event('mousemove');Object.assign(e,{clientX:x,clientY:y,movementX:dx,movementY:dy,buttons})
    Object.defineProperty(e,'target',{value:target});Object.defineProperty(e,'timeStamp',{value:at});doc.dispatchEvent(e)
  }
  const sum=()=>turns.reduce(([a,b],[x,y])=>[a+x,b+y],[0,0])
  return {doc,canvas,mouse,turns,log,changes,state,move,sum,esc:()=>change(null)}
}
test('with the pointer taken the view turns exactly as far as the hand moves, at once and never by itself',()=>{
  const p=page();p.mouse.take()
  expect(p.mouse.held).toBeTrue()
  for(const [dx,dy] of [[3,0],[40,-12],[-7,5],[120,0]]){
    const n=p.turns.length;p.move(0,0,{dx,dy})
    expect(p.turns).toHaveLength(n+1)
    expect(p.turns.at(-1)[0]).toBeCloseTo(dx*GRIP);expect(p.turns.at(-1)[1]).toBeCloseTo(dy*GRIP)
  }
  for(let i=0;i<100;i++)p.mouse.step()
  expect(p.turns).toHaveLength(4)
  // A leap that no hand can make.
  p.move(0,0,{dx:-1900,dy:3});expect(p.turns).toHaveLength(4)
})
test('a free pointer turns nothing: not over the picture, not when it comes back into the window',()=>{
  const p=page();p.state.walking=true
  p.move(100,300);p.move(700,300);p.doc.documentElement.dispatchEvent(new Event('mouseleave'));p.move(1300,700);p.move(20,20)
  expect(p.turns).toHaveLength(0)
  // But it is told how to take it, after a while of trying, and not again and again.
  const asks=()=>p.log.filter(x=>x==='asked').length
  expect(asks()).toBe(1)
  for(let i=0;i<50;i++)p.move(i%2*600,300)
  expect(asks()).toBe(1)
  p.mouse.dragged();for(let i=0;i<50;i++)p.move(i%2*600,300,{at:60000+i*9000})
  expect(asks()).toBe(1)
})
test('the hint comes at most four times',()=>{
  const p=page()
  for(let i=0;i<50;i++)p.move(i%2*600,300,{at:i*9001})
  expect(p.log.filter(x=>x==='asked')).toHaveLength(4)
})
test('a browser that cannot give the pointer away: the mouse leads whoever walks, and forgets its place outside',()=>{
  const p=page({able:false});p.mouse.take();expect(p.mouse.held).toBeFalse()
  p.move(100,300);p.move(700,300);p.turns.length=0
  p.state.walking=true;p.move(710,300);expect(p.sum()[0]).toBeCloseTo(10*GRIP)
  p.doc.documentElement.dispatchEvent(new Event('mouseleave'));p.move(20,20)
  expect(p.sum()[0]).toBeCloseTo(10*GRIP)
  p.move(25,20);expect(p.sum()[0]).toBeCloseTo(15*GRIP)
})
test('a panel gets the pointer, afterwards the game has it again; after Esc it waits for a click',()=>{
  const p=page();p.mouse.take()
  p.state.wanted=false;p.mouse.step();expect(p.mouse.held).toBeFalse()
  p.mouse.take();expect(p.mouse.held).toBeFalse()
  p.state.wanted=true;p.mouse.step();expect(p.mouse.held).toBeTrue()
  p.esc();expect(p.mouse.held).toBeFalse()
  for(let i=0;i<9;i++)p.mouse.step()
  expect(p.mouse.held).toBeFalse()
  p.state.lock=false;p.mouse.take();expect(p.mouse.held).toBeFalse()
  p.state.lock=true;p.mouse.take();expect(p.mouse.held).toBeTrue()
  expect(p.log.filter(x=>x==='leave')).toHaveLength(1)
  // The page hears of every change, the player only of those that are not for a panel in between.
  expect(p.changes).toEqual([true,false,true,false,true]);expect(p.log.filter(x=>x===true||x===false)).toEqual([true,false,true])
})
test('speed and direction are the player\'s, and stay for the next visit',()=>{
  const kept={},store={getItem:k=>kept[k]??null,setItem:(k,v)=>{kept[k]=v}}
  const p=page({store});p.mouse.set({speed:.5});p.mouse.set({flip:true})
  p.mouse.take();p.move(0,0,{dx:10,dy:10})
  expect(p.turns[0][0]).toBeCloseTo(5*GRIP);expect(p.turns[0][1]).toBeCloseTo(-5*GRIP)
  const next=page({store});expect(next.mouse.speed).toBe(.5);expect(next.mouse.flip).toBeTrue()
  kept['yi-peng-mouse']='{"speed":900}';expect(page({store}).mouse.speed).toBe(1)
  kept['yi-peng-mouse']='nonsense';expect(page({store}).mouse.speed).toBe(1)
})

test('with the pointer taken a short click presses the button that is shown, nothing else does',()=>{
  const p=page(),presses=()=>p.log.filter(l=>l==='press').length
  let clock=0
  const button=(type,at,which=0)=>{clock=at;p.doc.dispatchEvent(Object.assign(new Event(type),{button:which}))}
  // An event made by hand cannot choose its time, so the clock of the test stands in its place.
  const real=Object.getOwnPropertyDescriptor(Event.prototype,'timeStamp')
  Object.defineProperty(Event.prototype,'timeStamp',{configurable:true,get:()=>clock})
  try{
    const click=(at,{held=90,move=0,which=0}={})=>{button('mousedown',at,which);if(move)p.move(0,0,{dx:move,dy:0,at:at+20});button('mouseup',at+held,which)}
    click(1000);expect(presses()).toBe(0)          // the arrow is free: the page has its own buttons
    button('mousedown',2000);p.mouse.take();button('mouseup',2050)
    expect(p.mouse.held).toBeTrue();expect(presses()).toBe(0)   // the click that takes the pointer
    click(2300);expect(presses()).toBe(0)          // clicked twice, because the game did not seem to listen
    click(4000);expect(presses()).toBe(1)
    click(4300);expect(presses()).toBe(1)          // the second half of a double click
    click(6000,{move:40});expect(presses()).toBe(1) // the hand looks around with the button down
    click(8000,{held:900});expect(presses()).toBe(1)
    click(10000,{which:2});expect(presses()).toBe(1)
    click(12000,{move:6});expect(presses()).toBe(2)
    p.esc();click(14000);expect(presses()).toBe(2)
  }finally{Object.defineProperty(Event.prototype,'timeStamp',real)}
})
