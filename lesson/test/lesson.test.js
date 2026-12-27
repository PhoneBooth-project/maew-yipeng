import {describe,expect,test} from 'bun:test'
import {Object3D,Quaternion,Vector3} from 'three'
import {amount,begin,press,result,words} from '../src/ops.js'
import {EAR,GOAL,LONG,STEPS,TAIL_ROOT,fit,good,lean,slip,tailAt} from '../src/steps.js'

// Somebody stands in front of the kitten: 500 dots are one metre, the middle of the thing is at 400, 300.
const front={right:new Vector3(1,0,0),up:new Vector3(0,1,0),back:new Vector3(0,0,1),metres:1/500,centre:{x:400,y:300},flat:a=>({x:a.x*500,y:-a.y*500})}
// And from its right side in Blender's sense: Y (away from the front) runs to the right of the picture.
const side={right:new Vector3(0,0,-1),up:new Vector3(0,1,0),back:new Vector3(1,0,0),metres:1/500,centre:{x:400,y:300},flat:a=>({x:-a.z*500,y:-a.y*500})}
const thing=(p=[0,0,0])=>{const o=new Object3D();o.position.set(...p);return o}
const move=(op,x,y)=>{op.now={x:op.from.x+x,y:op.from.y+y};return op}
const put=(o,r)=>{o.position.copy(r.position);o.quaternion.copy(r.quaternion);o.scale.copy(r.scale);return o}

describe('the three commands',()=>{
  test('G carries a thing with the pointer, and an axis holds it on a line',()=>{
    const op=move(begin('G',thing(),{x:400,y:300},front),250,-100)
    expect(result(op).position.toArray()).toEqual([.5,.2,0])
    press(op,'Z');expect(result(op).position.x).toBe(0);expect(result(op).position.y).toBeCloseTo(.2)
    press(op,'Z');expect(result(op).position.x).toBe(.5)
    // Y goes straight into this picture: nothing moves instead of everything.
    press(op,'Y');expect(result(op).position.length()).toBe(0)
  })
  test('S along Y makes it longer and leaves its width alone; a typed number wins over the pointer',()=>{
    const op=move(begin('S',thing(),{x:500,y:300},side),50,0)
    expect(result(op).scale.toArray()).toEqual([1.5,1.5,1.5])
    press(op,'Y');expect(result(op).scale.toArray()).toEqual([1,1,1.5])
    for(const k of '1.9')press(op,k)
    expect(result(op).scale.z).toBeCloseTo(1.9);expect(words(op)).toBe('ขนาด  ·  แกน Y  ·  1.9 เท่า')
  })
  test('R turns with the hand, and counts as Blender does: with the clock is plus',()=>{
    const op=begin('R',thing(),{x:500,y:300},front);op.now={x:400,y:200}
    expect(amount(op)).toBeCloseTo(-90);expect(lean(result(op).quaternion)).toBeCloseTo(-90)
    // The same way of the hand about an axis: Y runs away from us, so with the clock is plus again; Z seen from above is the other way.
    press(op,'Y');expect(amount(op)).toBeCloseTo(-90);expect(lean(result(op).quaternion)).toBeCloseTo(-90)
    const typed=begin('R',thing(),{x:500,y:300},front);for(const k of '30')press(typed,k)
    expect(lean(result(typed).quaternion)).toBeCloseTo(30)
  })
  test('minus and backspace work as on paper',()=>{
    const op=begin('G',thing(),{x:0,y:0},front);for(const k of ['X','2','5','Backspace','-'])press(op,k)
    expect(result(op).position.x).toBe(-2);expect(press(op,'q')).toBe(false)
  })
})

describe('the five tasks',()=>{
  const by=id=>STEPS.find(s=>s.id===id)
  const start=id=>{const o=thing({head:[.48,.2,.215],body:GOAL.body.position.toArray(),ear:GOAL.ear.position.toArray(),legs:GOAL.front.position.toArray(),tail:[0,.24,-.62]}[id]);if(id==='body')o.scale.set(1,.95,1);return o}
  test('every task is open at its start, says 0, and is done at its goal',()=>{
    for(const s of STEPS){
      const o=start(s.id);expect(good(s,o),s.id).toBe(false);expect(fit(s,o),s.id).toBeLessThan(s.id==='ear'?.24:.01)
      put(o,GOAL[s.thing]);expect(good(s,o),s.id).toBe(true);expect(fit(s,o),s.id).toBeCloseTo(1);expect(slip(s,o),s.id).toBe(null)
    }
  })
  test('the keys granny names do solve the task',()=>{
    const body=start('body'),op=begin('S',body,{x:500,y:300},side);for(const k of ['Y',...String(LONG)])press(op,k)
    expect(good(by('body'),put(body,result(op)))).toBe(true)
    const ear=start('ear'),turn=begin('R',ear,{x:500,y:300},front);for(const k of String(EAR))press(turn,k)
    expect(good(by('ear'),put(ear,result(turn)))).toBe(true)
    const leg=start('legs'),copy=begin('G',leg,{x:300,y:300},side);press(copy,'Y');move(copy,.405*500,30)
    expect(good(by('legs'),put(leg,result(copy)))).toBe(true)
  })
  test('usual slips get a word: a fat body, an ear that leans inwards, the right lump with the wrong command',()=>{
    const fat=start('body');fat.scale.setScalar(1.6);expect(slip(by('body'),fat)).toContain('ลืมกด Y');expect(slip(by('body'),fat,true)).not.toMatch(/Ctrl|กด Y/)
    const ear=start('ear');ear.quaternion.setFromAxisAngle(new Vector3(0,0,1),.3);expect(slip(by('ear'),ear)).toContain('อีกทาง')
    const strayed=put(start('body'),GOAL.body);strayed.position.x=.2;expect(good(by('body'),strayed)).toBe(false);expect(slip(by('body'),strayed)).toContain('ไม่ต้องย้าย')
    const big=put(start('head'),GOAL.head);big.scale.setScalar(1.4);expect(good(by('head'),big)).toBe(false);expect(slip(by('head'),big)).toContain('ไม่ต้องย่อขยาย')
    const spun=put(start('legs'),GOAL.hind);spun.quaternion.setFromAxisAngle(new Vector3(1,0,0),.6);expect(slip(by('legs'),spun)).toContain('ไม่ต้องหมุน')
  })
  test('the tail begins at the back and ends in the hand',()=>{
    expect(tailAt(0,GOAL.tail.position).distanceTo(TAIL_ROOT)).toBeLessThan(1e-6);expect(tailAt(1,GOAL.tail.position).distanceTo(GOAL.tail.position)).toBeLessThan(1e-6)
    // Half way it is where the bones of the real tail are.
    expect(tailAt(.5,GOAL.tail.position).distanceTo(new Vector3(0,.55,-.318))).toBeLessThan(.05)
  })
  test('granny speaks as a woman, and never says hers is a machine without need',()=>{
    for(const s of STEPS)for(const t of [s.title,s.say,s.touch,s.learn,...s.how])expect(t).not.toMatch(/ครับ|ผม(?!สี)/)
    expect(EAR).toBeGreaterThan(10)
  })
})
