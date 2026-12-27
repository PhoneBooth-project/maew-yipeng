import {expect,test} from 'bun:test'
import {pipeline} from './light.js'

test('bloom halves dimensions, reconstructs with the source texel size and keeps a constant gain',()=>{
  const sizes=[]
  let output
  const renderer={
    setSize(){},
    setRenderTarget(target){output=target},
    render(obj){
      sizes.push(output?[output.width,output.height]:null)
      if(!obj.material)return
      const {source,base,px,gain}=obj.material.uniforms
      expect(source.value).not.toBe(output?.texture)
      expect(base.value).not.toBe(output?.texture)
      expect(px.value.x).toBeCloseTo(1/source.value.image.width,8)
      expect(px.value.y).toBeCloseTo(1/source.value.image.height,8)
      if(!output)expect(gain.value*(sizes.length-1)/2).toBeCloseTo(.82)
    }
  }
  const post=pipeline(renderer,false)
  post.size(1440,900)
  post.render({},null)
  expect(sizes).toEqual([[1440,900],[720,450],[360,225],[180,113],[90,57],[45,29],
    [90,57],[180,113],[360,225],[720,450],null])
  sizes.length=0
  post.setLite(true)
  post.render({},null)
  expect(sizes).toEqual([[950,594],[475,297],[238,149],[119,75],[238,149],[475,297],null])
})

// The density of the fog also carries how far away the hero is. One tower took it for the night alone and was pure white.
test('no shader but the one of the haze reads the fog number itself',async()=>{
  const readers=[]
  for(const file of new Bun.Glob('*.js').scanSync(import.meta.dir)){
    if(file==='light.js'||file.endsWith('.test.js'))continue
    if((await Bun.file(import.meta.dir+'/'+file).text()).includes('fogDensity'))readers.push(file)
  }
  expect(readers).toEqual([])
})
