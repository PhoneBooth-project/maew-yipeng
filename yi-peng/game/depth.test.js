import {describe,expect,test} from 'bun:test'
import {DepthStencilFormat,FloatType,PerspectiveCamera,UnsignedInt248Type,Vector2,Vector3} from 'three'
import {DEPTH,depthOf,lens,metres,onScreen} from './depth.js'
import {pipeline} from './light.js'

const FAST={capabilities:{reversedDepthBuffer:true}},OLD={capabilities:{reversedDepthBuffer:false}}
function camera(turned){
  const c=new PerspectiveCamera(54,1.6,.055,30000)
  c.position.set(3,2,8);c.lookAt(3,2,-50);c.updateMatrixWorld()
  // three.js does this to a camera when it draws with it for the first time.
  c._reversedDepth=turned;c.updateProjectionMatrix()
  return c
}

describe('depth from whiskers to the end of the valley',()=>{
  test('both kinds of depth turn back into metres',()=>{
    expect(DEPTH).toEqual({reversedDepthBuffer:true,logarithmicDepthBuffer:true})
    const c=camera(true),l=lens(new Vector2(),c,FAST),old=lens(new Vector2(),c,OLD)
    for(const far of [.06,.4,3,65,900,12000,29000]){
      // What the chip stores: a 32 bit number between 0 and 1.
      const stored=Math.fround(new Vector3(3,2,8-far).project(c).z)
      expect(stored).toBeGreaterThanOrEqual(0);expect(stored).toBeLessThanOrEqual(1)
      expect(l.x/(stored+l.y)/far).toBeCloseTo(1,3)
      expect((2**(Math.log2(1+far)/Math.log2(c.far+1)*old.x)-1)/far).toBeCloseTo(1,6)
    }
    expect(metres).toContain('lens.x/(depth+lens.y)');expect(metres).toContain('exp2(depth*lens.x)-1.')
  })

  test('two sheets of paper a kilometre away stay apart',()=>{
    const c=camera(true),at=z=>Math.fround(new Vector3(3,2,8-z).project(c).z)
    expect(at(1000)).toBeGreaterThan(at(1000.001))
    expect(at(12000)).toBeGreaterThan(at(12000.02))
  })

  test('a name behind the camera is not on the screen, whichever way depth runs',()=>{
    for(const turned of [false,true]){
      const c=camera(turned),front=new Vector3(4,2,-20),behind=new Vector3(4,2,40),far=new Vector3(3,2,400)
      expect(onScreen(front,c)).toBeTrue();expect(front.x).toBeGreaterThan(0);expect(Math.abs(front.x)).toBeLessThan(1)
      expect(onScreen(behind,c)).toBeFalse();expect(onScreen(far,c)).toBeFalse()
      expect(onScreen(new Vector3(3,2,7.98),c)).toBeFalse()
    }
  })

  test('the picture gets 32 bits of depth where they are needed and never copies them out',()=>{
    const drawn=[],renderer=extra=>({setSize(){},setRenderTarget(t){if(t?.samples)drawn.push(t)},render(){},...extra})
    const fast=pipeline(renderer(FAST),false);fast.size(1440,900);fast.render({},null)
    expect(drawn[0].depthTexture.type).toBe(FloatType);expect(drawn[0].depthTexture.format).toBe(DepthStencilFormat)
    expect(drawn[0].samples).toBe(4);expect(drawn[0].stencilBuffer).toBeTrue()
    expect(drawn[0].resolveDepthBuffer).toBeFalse();expect(drawn[0].resolveStencilBuffer).toBeFalse()
    drawn.length=0
    const old=pipeline(renderer(OLD),false);old.size(1440,900);old.render({},null)
    expect(drawn[0].depthTexture).toBeNull()
    expect(depthOf(OLD).type).toBe(UnsignedInt248Type)
  })
})
