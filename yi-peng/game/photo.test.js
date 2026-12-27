import {afterAll,expect,test} from 'bun:test'
import {bringPhoto,photo,photoStep,REACH,share} from './photo.js'

afterAll(()=>{photo.photoMap.value=null;photo.photoOn.value=0})
test('the paving near the eye stays ours, and from the air the picture takes over little by little',()=>{
  expect(share(20,2)).toBe(0);expect(share(120,2)).toBe(0);expect(share(700,2)).toBe(1);expect(share(200,200)).toBe(1)
  let last=0;for(let d=0;d<900;d+=10){const s=share(d,10);expect(s).toBeGreaterThanOrEqual(last);expect(s-last).toBeLessThan(.05);last=s}
})
test('the picture covers the whole land of the game, and its notice says whose it is',async()=>{
  const note=await Bun.file('../city/satellite.json').json(),{box}=note
  expect(box).toEqual([-REACH,-REACH,REACH,REACH]);expect(note.credit).toContain('Copernicus Sentinel data 2026')
  expect(Bun.file('../city/satellite.jpg').size).toBeLessThan(1.4e6)
})
test('it comes in over two seconds, and only when it is there',async()=>{
  photoStep(1);expect(photo.photoOn.value).toBe(0)
  const real=globalThis.createImageBitmap
  globalThis.createImageBitmap=async(_,o)=>({width:o?.resizeWidth??1800,height:1800})
  try{const map=await bringPhoto({size:1024,fetchImpl:async()=>({blob:async()=>({})})});expect(photo.photoDots.value).toBe(1024);expect(map.flipY).toBeFalse()}finally{globalThis.createImageBitmap=real}
  for(let i=0;i<60;i++)photoStep(1/60);expect(photo.photoOn.value).toBeCloseTo(.5,2);for(let i=0;i<90;i++)photoStep(1/60);expect(photo.photoOn.value).toBe(1)
})
