import {describe,expect,test} from 'bun:test'
import {Color,Vector3,Vector4} from 'three'
import {makeSurface} from './surfaces.js'

const light={look:null,u:{sunDir:{value:new Vector3(0,1,0)},night:{value:0},nearAir:{value:new Vector4()},highAir:{value:new Vector4()}}}
const geo={cuts:[]}

describe('Doi terrace surface',()=>{
  test('rose floor uses the surveyed court axes and clean tile path',()=>{
    const material={name:'M_tile_rose',userData:{col:'#c89b7b',detail:'tile'}}
    const shader=makeSurface(light,geo)('M',material)
    expect(shader.uniforms.terraceTile.value).toBe(true)
    expect(shader.uniforms.cleanPlaster.value).toBe(false)
    expect(shader.uniforms.tint.value).toEqual(new Color('#c89b7b'))
    expect(shader.fragmentShader).toContain('vec2(.8570266,-.5152722)')
    expect(shader.fragmentShader).toContain('court/vec2(1.5,.75)')
    expect(shader.fragmentShader).not.toContain('vec2(.53,.72)*wp.y')
  })

  test('lime walls ignore large-face vertex gradients and project grain on the wall axes',()=>{
    const material={name:'M_wall_lime',userData:{col:'#f6ecd9',detail:'plaster'}}
    const shader=makeSurface(light,geo)('M',material)
    expect(shader.uniforms.cleanPlaster.value).toBe(true)
    expect(shader.uniforms.terraceTile.value).toBe(false)
    expect(shader.fragmentShader).toContain('(terraceTile||cleanPlaster)?tint:base')
    expect(shader.fragmentShader).toContain('abs(N.x)>abs(N.z)?wp.zy:wp.xy')
  })
})

test('Walking Street rain fades out across the rim without writing depth',()=>{
  const make=makeSurface(light,geo)
  const rain=make('WATER',{name:'WATER_rain'})
  expect(rain.defines.PUDDLE).toBe(1)
  expect(rain.transparent).toBe(true)
  expect(rain.depthWrite).toBe(false)
  expect(rain.vertexShader).toContain('edgeWet=puddleEdge')
  expect(rain.fragmentShader).toContain('1.-smoothstep(.72,1.,edgeWet)')
  expect(rain.fragmentShader).toContain('textureLod(mirrorTex,uv,1.0)')
  expect(make('WATER').transparent).toBe(false)
  expect(make('WATER',{name:'WATER_sea'}).defines.PUDDLE).toBeUndefined()
})

test('the shore and open sea share a filtered wind field, away from the city waterways',()=>{
  const make=makeSurface(light,geo)
  const shore=make('WATER',{name:'WATER_sea'}),sea=make('SEA'),river=make('WATER')
  expect(shore.uniforms.wind.value).toBe(sea.uniforms.wind.value)
  expect(shore.uniforms.wind.value.generateMipmaps).toBe(true)
  expect(shore.defines.SHALLOWS).toBe(1)
  expect(sea.defines.SHALLOWS).toBeUndefined()
  expect(sea.uniforms.cutLand.value).toBe(true)
  expect(shore.uniforms.cutLand.value).toBe(false)
  expect(river.uniforms.wind).toBeUndefined()
  expect(river.fragmentShader).not.toContain('vec3 seaWater')
})

test('the moving wash replaces the static GLB ribbons and leaves wet sand',()=>{
  const make=makeSurface(light,geo)
  const sand=make('M',{name:'M_sand_mirror'})
  expect(sand.defines.WET_SAND).toBe(1)
  expect(sand.uniforms.seaOrigin.value.toArray()).toEqual([-2360,4400])
  expect(make('M',{name:'M_sand_ripple'}).defines.WET_SAND).toBe(1)
  expect(make('M',{name:'M_sand_quartz'}).defines.WET_SAND).toBeUndefined()
  expect(make('M',{name:'M_salt_foam'}).visible).toBe(false)
  expect(make('WATER',{name:'WATER_sea'}).fragmentShader).toContain('saltFilm(p,depth')
})

test('the Phan Tao candle pond reflects without wind, sea flakes or puddle edges',()=>{
  const make=makeSurface(light,geo)
  for(const name of ['WATER_phan_tao_pond','WATER_pond']){
    const pond=make('WATER',{name})
    expect(pond.defines).toEqual({POND:1})
    expect(pond.uniforms.wind).toBeUndefined()
    expect(pond.fragmentShader).not.toContain('saltFilm')
    expect(pond.transparent).toBe(false)
  }
})
