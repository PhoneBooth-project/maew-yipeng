// How far away something is, in the depth buffer: from the whiskers in front of the camera to the end of the valley, 30 km.
//
// The logarithm does it by writing the depth from every fragment. Then no graphics chip can tell beforehand that a wall or a
// leaf is hidden behind another one, and it paints them all. A reversed buffer of floating point numbers is even finer and
// leaves the chip free to skip what is hidden. three.js takes it where the browser has EXT_clip_control, and the logarithm
// everywhere else.
import {DepthStencilFormat,DepthTexture,FloatType,NearestFilter,UnsignedInt248Type} from 'three'

export const DEPTH={reversedDepthBuffer:true,logarithmicDepthBuffer:true}
export const reversed=renderer=>Boolean(renderer?.capabilities?.reversedDepthBuffer)

// The depth of a render target, with a stencil. 24 bits are enough for the logarithm, the reversed buffer needs all 32.
export const depthOf=(renderer,width=1,height=1)=>new DepthTexture(width,height,reversed(renderer)?FloatType:UnsignedInt248Type,
  undefined,undefined,undefined,NearestFilter,NearestFilter,undefined,DepthStencilFormat)

// Two numbers with which a shader turns such a depth back into metres, see `metres` below.
export function lens(out,camera,renderer){
  const {near,far}=camera
  return reversed(renderer)?out.set(far*near/(far-near),near/(far-near)):out.set(Math.log2(far+1),0)
}
export const metres=/* glsl */`
float metres(float depth,vec2 lens) {
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return lens.x/(depth+lens.y);
  #else
    return exp2(depth*lens.x)-1.;
  #endif
}
`

// Turns a spot in the city into one on the screen, x and y from -1 to 1. False when it is behind the camera. The z of
// project() cannot tell: it runs the other way in a reversed buffer.
export function onScreen(spot,camera){
  spot.applyMatrix4(camera.matrixWorldInverse)
  const front=spot.z<-camera.near
  spot.applyMatrix4(camera.projectionMatrix)
  return front
}
