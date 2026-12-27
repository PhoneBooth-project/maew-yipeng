// fur.js: real-looking hair for the game kitten in one extra draw call.
// The skinned body is repeated in thin layers, each a little further out along the hair; a hash on the UV map cuts every layer into round
// hair sections, so the layers read as single strands. Hair direction, length and openness per vertex come with kitten.glb (_FLOW, _FUR, _OPEN).
import { Color, FrontSide, InstancedBufferAttribute, InstancedBufferGeometry, SkinnedMesh } from 'three'

const HEAD = /* glsl */`
attribute vec3 _flow; attribute float _fur; attribute float _open; attribute float shell;
uniform float furLength,furRing; uniform vec3 furWind;
varying float vShell; varying float vFur; varying float vOpen; varying float vGrown;
`
const PLACE = /* glsl */`
#include <begin_vertex>
{
  vGrown=smoothstep(0.,.30,furRing-position.y);      // below the ring the hair has come out, right behind it only just; the skin at rest stands in metres
  float len=_fur*furLength*vGrown; vec3 lie=_flow;             // the lie of the hair: a short arrow stands up
  vShell=shell; vFur=_fur*step(.01,vGrown); vOpen=_open;                 // open: how much sky the skin sees here (1 = free, .4 = in a fold)
  // the coat lies back along the flow and bends more toward the tip
  transformed+=normal*len*(.60*shell-.16*shell*shell)+lie*len*(.42*shell+.46*shell*shell)+furWind*len*shell*shell;
}
`
const CUT = /* glsl */`
varying float vShell; varying float vFur; varying float vOpen; varying float vGrown; uniform float furDensity,furRim; uniform vec3 furGlow;
float furHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`
const STRANDS = /* glsl */`
#include <map_fragment>
{
  if(vFur<.0015) discard;
  // hair never gets thinner than about one and a half pixels: far away the cells double in size instead of flickering
  float cells=length(fwidth(vMapUv))*furDensity*1.5, k=exp2(ceil(max(0.,log2(max(cells,1e-5)))));
  vec2 g=vMapUv*furDensity/k; g+=.42*sin(g.yx*.71+vec2(0.,2.1))+.23*sin(g.yx*2.17+vec2(1.3,.4));      // a wavy grid: straight rows would look like scales
  vec2 c=floor(g), f=fract(g)-.5;
  float a=furHash(c), b=furHash(c+19.7), d=furHash(c+71.3), reach=.42+.58*a, t=vShell/reach;
  if(t>1.) discard;
  float soft=length(fwidth(vMapUv))*furDensity/k, edge=length(f-(vec2(b,d)-.5)*.42)-mix(.60,.16,t*t);
  diffuseColor.a=1.-smoothstep(-.5*soft,.5*soft,edge);
  if(diffuseColor.a<.08) discard;
  diffuseColor.rgb*=mix(mix(.95,.66,vGrown),1.10,sqrt(vShell))*mix(.90,1.10,d)*mix(.62,1.,smoothstep(.45,.95,vOpen));      // darker at the root and in folds
}
`
const GLOW = /* glsl */`
{
  float edge=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),2.6);
  outgoingLight+=diffuseColor.rgb*furGlow*edge*vShell*furRim*smoothstep(.70,.95,vOpen);      // light shining through the outer hair, never out of a fold
}
#include <opaque_fragment>
`

// The layers in an order in which the first few are always spread evenly over the hair: 1, 1/2, 3/4, 1/4, 7/8 ... So fewer can be
// drawn from far away without sending anything new to the graphics chip.
const height = i => { let v = 0; for (let half = .5; i; i >>= 1, half /= 2) if (i & 1) v += half; return 1 - v }

/** Adds the coat to the loaded kitten. Returns { mesh, uniforms, layers(n), seen(pixels) } or null when the model has no hair data.
 *  layers(n) is the most that may be drawn, seen(pixels) says how long the longest hair is in the picture. */
export function furCoat(model, { layers = 16, density = 640, length = 1, rim = .9, glow = 0xffd9a0 } = {}) {
  let body = null
  model.updateWorldMatrix(true, true)
  model.traverse(o => { if (o.isSkinnedMesh && o.geometry.attributes._fur) body = o })
  if (!body) return null
  const src = body.geometry, geometry = new InstancedBufferGeometry()
  geometry.setIndex(src.index)
  for (const name in src.attributes) geometry.setAttribute(name, src.attributes[name])
  const shell = Float32Array.from({ length: 32 }, (_, i) => height(i))
  let most = layers, needed = 32
  const show = () => { geometry.instanceCount = Math.max(1, Math.min(shell.length, most, needed)) }
  const set = n => { most = Math.round(n); show() }
  const seen = pixels => { needed = Math.max(4, 4 * Math.ceil(pixels / 4.5)); show() }
  geometry.setAttribute('shell', new InstancedBufferAttribute(shell, 1)); set(layers)
  geometry.boundingSphere = src.boundingSphere; geometry.boundingBox = src.boundingBox
  // hair length is stored in metres of the finished kitten, the mesh may live in a scaled parent
  const scale = body.skeleton.bones[0].getWorldScale(body.position.clone()).x / model.getWorldScale(body.position.clone()).x || 1
  const uniforms = { furLength: { value: length / scale }, furDensity: { value: density }, furRim: { value: rim }, furGlow: { value: new Color(glow) }, furWind: { value: body.position.clone().set(0, 0, 0) }, furRing: { value: 99 } }
  const material = body.material.clone(); material.side = FrontSide; material.alphaToCoverage = true      // smooth strand edges wherever the target is multisampled
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', PLACE)
    s.fragmentShader = CUT + s.fragmentShader.replace('#include <map_fragment>', STRANDS).replace('#include <opaque_fragment>', GLOW)
  }
  material.customProgramCacheKey = () => 'kitten-fur-lesson-1'
  const mesh = new SkinnedMesh(geometry, material)
  mesh.name = 'KittenFur'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true
  mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale)
  mesh.bind(body.skeleton, body.bindMatrix); body.parent.add(mesh)
  return { mesh, uniforms, layers: set, seen }
}
