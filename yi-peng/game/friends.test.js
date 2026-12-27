import {test,expect,describe} from 'bun:test'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {CollisionWorld} from './collision.js'
import {footprints,friends,place,stride,GAIT} from './friends.js'

// Blocks of the city, as in the outline file: corners round a house, and its height.
function town(...houses){
  const xz=[],start=[0],height=[]
  for(const [x0,z0,x1,z1,h=9] of houses){xz.push(x0,z0,x1,z0,x1,z1,x0,z1);start.push(xz.length/2);height.push(h)}
  return new CollisionWorld({isWater:(x)=>x>400}).addBuildingOutlines({n:houses.length,start,xz,height})
}
function figure(){
  const group=new Group()
  return {group,available:true,clip:'stand',seconds:()=>2,play(name){this.clip=name},show(on){group.visible=on},see(){},thin(){},aside(on){this.gone=on},tick(){}}
}
function walk(world,{x=0,z=0,yaw=0,aspect=1.6}={}){
  const camera=new PerspectiveCamera(54,aspect),cat=new Vector3(x,0,z)
  const people={pair:[figure(),figure()],opening:i=>({position:new Vector3(x+(i?1.9:-1.9),0,z+1.5),yaw:Math.PI}),finale:i=>({position:new Vector3(i?.42:-.42,0,0),yaw:0})}
  const crew=friends(people,world,camera)
  let view=yaw,most=0
  const go=(seconds,speed=0,heading=view,extra={})=>{
    for(let i=0;i<seconds*60;i++){
      cat.x+=Math.sin(heading)*speed/60;cat.z+=Math.cos(heading)*speed/60
      camera.position.set(cat.x-Math.sin(view)*3.35,cat.y+1.3,cat.z-Math.cos(view)*3.35)
      crew.update(1/60,cat,view,extra)
      for(const c of crew.crew)most=Math.max(most,c.foot.at.distanceTo(cat))
    }
  }
  crew.start(cat)
  const at=i=>crew.crew[i].foot.at
  // Metres to the right of the kitten and ahead of it, as the camera sees it.
  const seen=i=>{const d=at(i).clone().sub(cat);return {right:-d.x*Math.cos(view)+d.z*Math.sin(view),ahead:d.x*Math.sin(view)+d.z*Math.cos(view)}}
  return {crew,cat,camera,go,at,seen,people,look:a=>{view=a},get most(){return most},reset(){most=0}}
}

test('a granny who gets between the camera and the kitten gives way, and nobody else does',()=>{
  const w=walk(town());w.go(1,1.5)
  expect(w.crew.crew.map(c=>c.figure.gone)).toEqual([false,false])
  const {foot,figure}=w.crew.crew[0]
  foot.at.set(w.cat.x,0,w.cat.z-1.5);w.crew.update(1/600,w.cat,0)
  expect(figure.gone).toBeTrue();expect(w.crew.crew[1].figure.gone).toBeFalse()
  // Beyond the kitten she hides nothing, and in a photo everybody is seen.
  foot.at.set(w.cat.x,0,w.cat.z+1.5);w.crew.update(1/600,w.cat,0);expect(figure.gone).toBeFalse()
  foot.at.set(w.cat.x,0,w.cat.z-1.5);w.crew.update(1/600,w.cat,0,{photo:true});expect(figure.gone).toBeFalse()
})
test('nobody stands inside a car: they take another place, and step aside when one comes too near',()=>{
  const world=town(),w=walk(world),box=(x,z)=>[[-1,-2.3],[1,-2.3],[1,2.3],[-1,2.3]].map(([a,b])=>({x:x+a,z:z+b}))
  let car=null
  world.movers=(x,z,r)=>car&&Math.abs(x-car.x)<1+r&&Math.abs(z-car.z)<2.3+r?[{top:1.6,polygon:box(car.x,car.z)}]:[]
  const inside=()=>car&&w.crew.crew.some(c=>Math.abs(c.foot.at.x-car.x)<1.2&&Math.abs(c.foot.at.z-car.z)<2.5)
  w.go(1.5,1.6);expect(inside()).toBeFalsy()
  // One stops right beside the kitten, where a granny stands.
  const p=w.at(0).clone();car={x:p.x,z:p.z};w.go(.1);expect(inside()).toBeFalse()
  // They walk past a row of them.
  for(let i=0;i<6;i++){car={x:w.cat.x+(i%2?2:-2),z:w.cat.z+3.5};let bad=0;for(let k=0;k<20;k++){w.go(.1,1.6);bad+=inside()?1:0}expect(bad).toBe(0)}
})
test('shoes do not slide: a clip plays as fast as she walks',()=>{
  expect(stride(1.6)).toEqual({clip:'walk',rate:1})
  expect(stride(4.5)).toEqual({clip:'run',rate:1})
  expect(stride(.05).clip).toBe('stand')
  // No flicker between the gaits at one speed.
  expect(stride(2.4,false).clip).toBe('walk');expect(stride(2.4,true).clip).toBe('run')
  expect(GAIT.run.metres/GAIT.run.seconds).toBe(4.5)
})
test('footprints forget the oldest and cut off a loop',()=>{
  const t=footprints(.4,8)
  for(let i=0;i<20;i++)t.add({x:i*.5,y:0,z:0})
  expect(t.last).toBe(19);expect(t.first).toBe(12)
  t.add({x:7,y:0,z:.3})
  expect(t.near({x:7,y:0,z:0},1)).toBe(20)
  expect(t.near({x:-9,y:0,z:0},1)).toBe(-1)
})

describe('two grannies and a kitten',()=>{
  test('in the open they walk on both sides of it, a little ahead, and in nobody\'s way',()=>{
    const w=walk(town())
    w.go(8,1.6)
    const [a,b]=[w.seen(0),w.seen(1)]
    expect(Math.min(a.right*-Math.sign(b.right),Math.abs(b.right))).toBeGreaterThan(.9)
    for(const s of [a,b]){expect(s.ahead).toBeGreaterThan(-.4);expect(s.ahead).toBeLessThan(1.6)}
    expect(w.crew.crew.map(c=>c.figure.clip)).toEqual(['walk','walk'])
  })
  test('they keep up with a running kitten',()=>{
    const w=walk(town())
    w.go(2,1.6);w.go(4,5);w.reset();w.go(8,5)
    expect(w.most).toBeLessThan(3)
    expect(w.crew.crew.map(c=>c.figure.clip)).toEqual(['run','run'])
    w.go(4)
    expect(w.crew.crew.map(c=>c.figure.clip)).toEqual(['stand','stand'])
  })
  test('in a lane they fall in behind and never stand in a wall, afterwards they come forward again',()=>{
    const w=walk(town([-20,10,-.7,40],[.7,10,20,40]))
    w.go(11,2)
    for(const i of [0,1]){
      expect(Math.abs(w.at(i).x)).toBeLessThan(.45)
      expect(w.seen(i).ahead).toBeLessThan(-3.6)
    }
    w.go(18,2)
    for(const i of [0,1])expect(Math.abs(w.seen(i).right)).toBeGreaterThan(.8)
  })
  test('turning the camera about a sitting kitten moves nobody',()=>{
    const w=walk(town())
    w.go(4,1.6);w.go(3)
    const was=[0,1].map(i=>w.at(i).clone())
    for(let a=0;a<6;a++){w.look(a);w.go(.3)}
    for(const i of [0,1])expect(w.at(i).distanceTo(was[i])).toBeLessThan(.3)
  })
  test('they change sides rather than cross in front of it',()=>{
    const w=walk(town())
    w.go(4,1.6)
    w.look(Math.PI);w.go(6,1.6)
    expect(w.seen(0).right*w.seen(1).right).toBeLessThan(0)
    expect(w.crew.crew[0].side*w.crew.crew[1].side).toBe(-1)
  })
  test('a jump changes nothing, a roof does: they wait below and come along again',()=>{
    const w=walk(town([-3,12,3,18,3]))
    w.go(3,1.6)
    w.cat.y=1;w.go(.3,1.6);w.cat.y=0
    expect(w.crew.crew.every(c=>c.foot.beside)).toBe(true)
    // Up on the house.
    w.cat.set(0,3,15);w.crew.gather(new Vector3(0,0,9),0);w.go(3)
    for(const i of [0,1])expect(w.at(i).y).toBeLessThan(.6)
    w.cat.set(0,0,20);w.go(3,1.6)
    expect(w.most).toBeLessThan(30)
    for(const i of [0,1])expect(w.at(i).distanceTo(w.cat)).toBeLessThan(8)
  })
  test('another place, another walk: they stand beside it at once',()=>{
    const w=walk(town())
    w.go(2,1.6)
    w.cat.set(-900,0,500);w.go(.1)
    for(const i of [0,1])expect(w.at(i).distanceTo(w.cat)).toBeLessThan(2.4)
  })
  test('no place in the river, and none behind a wall',()=>{
    const w=town([.8,-5,1.2,5])
    expect(place(w,new Vector3(),0,-1,.6,1.4)).toBeNull()
    expect(place(w,new Vector3(),0,1,.6,1.4)).not.toBeNull()
    expect(place(w,new Vector3(399.5,0,50),0,-1,.6,1.4)).toBeNull()
  })
  test('in the red truck they sit in its back, in a car nobody sees them',()=>{
    const w=walk(town())
    w.go(1,1.6)
    w.go(.5,0,0,{ride:{x:10,y:0,z:20,hx:0,hz:1,open:true}})
    expect(w.crew.mode).toBe('ride')
    for(const i of [0,1]){expect(Math.abs(w.at(i).x-10)).toBeLessThan(.7);expect(w.at(i).z).toBeLessThan(19);expect(w.at(i).y).toBeCloseTo(.7)}
    expect(w.crew.crew.map(c=>c.figure.clip)).toEqual(['sit','sit'])
    expect(w.crew.feet).toHaveLength(0)
    w.go(.1,0,0,{ride:{x:10,y:0,z:20,hx:0,hz:1,open:false}})
    expect(w.crew.seen).toBe(false)
    w.go(.2)
    expect(w.crew.mode).toBe('with');expect(w.crew.seen).toBe(true)
  })
  test('after the lanterns they stay on their bench until the kitten goes',()=>{
    const w=walk(town())
    w.cat.set(1.62,0,.1)
    w.crew.finale();w.go(1,0,0,{film:true});w.go(2)
    expect(w.crew.crew.map(c=>c.figure.clip)).toEqual(['film','sit'])
    w.look(1);w.go(6,1.6)
    expect(w.crew.mode).toBe('with')
    for(const i of [0,1])expect(w.at(i).distanceTo(w.cat)).toBeLessThan(3)
  })
})

describe('somebody else is played',()=>{
  // The body that is steered, and the kitten's own model, as far as friends.js needs them.
  function cast(world){
    const people={pair:[figure(),figure()],opening:i=>({position:new Vector3(i?1.9:-1.9,0,1.5),yaw:Math.PI}),finale:i=>({position:new Vector3(i?.42:-.42,0,0),yaw:0})}
    const kitten={group:new Group(),position:new Vector3(),velocity:new Vector3(),yaw:0,grounded:true,away:false,animate(){}}
    const camera=new PerspectiveCamera(54,1.6),crew=friends(people,world,camera,null,kitten)
    const go=(seconds,speed=0,extra={})=>{
      for(let i=0;i<seconds*60;i++){
        kitten.velocity.set(0,0,speed);kitten.position.z+=speed/60
        if(!kitten.away)kitten.group.position.copy(kitten.position)
        camera.position.set(kitten.position.x,1.6,kitten.position.z-4)
        crew.update(1/60,kitten.position,0,extra)
      }
    }
    const become=i=>{const spot=crew.take(i,kitten);if(spot){kitten.position.set(spot.x,spot.y,spot.z);kitten.yaw=spot.yaw}return spot}
    crew.start(kitten.position);go(.5);go(1,1.6)
    return {crew,kitten,people,go,become}
  }
  test('she starts where she stands, and the kitten walks along beside her',()=>{
    const w=cast(town()),was=w.crew.crew[0].foot.at.clone(),cat=w.kitten.position.clone()
    expect(w.crew.who).toBe(2)
    expect(w.become(0).x).toBeCloseTo(was.x,3)
    expect(w.crew.who).toBe(0);expect(w.kitten.away).toBe(true)
    expect(w.kitten.group.position.distanceTo(cat)).toBeLessThan(.01)
    w.go(5,1.6)
    expect(w.people.pair[0].group.position.distanceTo(w.kitten.position)).toBeLessThan(.01)
    expect(w.people.pair[0].clip).toBe('walk')
    const beside=w.kitten.group.position.distanceTo(w.kitten.position)
    expect(beside).toBeGreaterThan(.7);expect(beside).toBeLessThan(2.6)
    expect(w.crew.feet).toHaveLength(2)
  })
  test('in a car everybody has the usual seat, and afterwards she is played again',()=>{
    const w=cast(town());w.become(1);w.go(1)
    w.go(1,0,{ride:{x:0,y:.9,z:5,hx:0,hz:1,open:true}})
    expect(w.kitten.away).toBe(false)
    expect(w.people.pair.map(f=>f.clip)).toEqual(['sit','sit'])
    w.crew.gather(w.kitten.position,0);w.go(.5)
    expect(w.crew.who).toBe(1);expect(w.kitten.away).toBe(true)
    expect(w.kitten.group.position.distanceTo(w.kitten.position)).toBeGreaterThan(.6)
  })
  test('the kitten comes back where it is, and the ending belongs to it',()=>{
    const w=cast(town());w.become(0);w.go(3,1.6)
    const at=w.kitten.group.position.clone(),spot=w.become(2)
    expect(Math.hypot(spot.x-at.x,spot.z-at.z)).toBeLessThan(.05)
    expect(w.kitten.away).toBe(false)
    w.become(1);w.crew.finale()
    expect(w.crew.who).toBe(2);expect(w.kitten.away).toBe(false)
    expect(w.become(0)).toBe(null)
  })
})
