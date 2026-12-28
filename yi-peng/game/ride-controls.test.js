import{expect,test}from'bun:test'
import{PerspectiveCamera,Vector3}from'three'
import{createAudio}from'./audio.js'
import{chase}from'./camera.js'
import{mainAction}from'./pads.js'

test('the large thumb button hops throughout an automatic ride while a separate control gets out',()=>{
  expect(mainAction({ride:true,led:true})).toBe('jump')
  expect(mainAction({ride:true,led:true,word:'ลงรถ'})).toBe('jump')
  expect(mainAction({ride:true,led:true,word:'ลงเรือ'})).toBe('jump')
  expect(mainAction({ride:true,led:true,photo:true})).toBe('save')
  expect(mainAction({ride:true,led:true,drone:true})).toBe('home')
  expect(mainAction({ride:true,word:'ลงรถ'})).toBe('use')
  expect(mainAction({ride:true})).toBeNull()
})

test('umbrella strikes carry the row pitch through the shared ride mixer',()=>{
  const audio=createAudio(),played=[]
  audio.started=true;audio.ride={play:(...args)=>played.push(args)}
  audio.rideUmbrella(1.26)
  expect(played).toEqual([['rom',1.26,.3]])
  audio.enabled=false;audio.rideUmbrella(.8)
  expect(played).toHaveLength(1)
})

function followed(riding,{blocked=false}={}){
  const camera=new PerspectiveCamera(54,1.6,.1,100),clips=[]
  const collision={clipCamera(look,eye,radius,solid){
    clips.push({look:look.clone(),eye:eye.clone(),radius,solid})
    return blocked?look.clone().lerp(eye,.3):eye.clone()
  }}
  const follow=chase(camera,collision),pose={x:4,y:2,z:-3,hx:0,hz:1,long:4.6},wheel={speed:10,air:false}
  for(let i=0;i<180;i++)follow(1/60,pose,false,wheel,riding)
  return{camera,clips,follow,pose}
}

test('an automatic ride camera stands higher and farther back so the tune remains ahead',()=>{
  const hand=followed(false),ride=followed(true)
  expect(ride.follow.far).toBeGreaterThan(hand.follow.far+2)
  expect(ride.camera.position.y).toBeGreaterThan(hand.camera.position.y+1.5)
  expect(ride.clips.at(-1).eye.z).toBeLessThan(hand.clips.at(-1).eye.z-2)
  // It aims farther down +z, the convention used by the rail at yaw zero.
  const handAim=new Vector3();hand.camera.getWorldDirection(handAim)
  const rideAim=new Vector3();ride.camera.getWorldDirection(rideAim)
  expect(rideAim.z).toBeGreaterThan(0);expect(rideAim.y).toBeLessThan(0)
})

test('the higher ride camera still obeys walls and keeps the collision margin',()=>{
  const open=followed(true),blocked=followed(true,{blocked:true})
  expect(blocked.clips.every(call=>call.radius===.22&&call.solid===true)).toBe(true)
  expect(blocked.follow.far).toBeLessThan(open.follow.far*.7)
  expect(blocked.follow.far).toBeGreaterThan(2)
})

test('touch markup wires a small exit separately from both hop buttons',async()=>{
  const[index,panels]=await Promise.all(['index.html','panels.js'].map(name=>Bun.file(new URL(name,import.meta.url)).text()))
  expect(index).toContain('<button id="ride-exit" hidden></button>')
  expect(index).toContain('<button id="jump"></button>')
  expect(index).toContain('<button id="act"')
  expect(panels).toContain("thumb(exit,()=>actions.key('ride-exit'))")
  expect(panels).toContain("if(does==='jump')down.act=true")
  expect(panels).toContain('get jump(){return down.jump||down.act}')
})

test('the tune hop wins the cascade for boats and floating vehicles, while hidden stays absolute',async()=>{
  const css=await Bun.file(new URL('style.css',import.meta.url)).text(),tune=css.lastIndexOf('.playing-tune #touch #jump{display:grid;--at:86deg}')
  expect(tune).toBeGreaterThan(css.lastIndexOf('.sailing #touch #jump{display:none}'))
  expect(tune).toBeGreaterThan(css.lastIndexOf(':is(.floating,.flying,.shooting) #touch #jump{--at:40deg}'))
  expect(css).toContain('[hidden]{display:none!important}')
})
