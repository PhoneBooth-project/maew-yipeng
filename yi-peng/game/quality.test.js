import {describe,expect,test} from 'bun:test'
import {Scene} from 'three'
import {pipeline,reflection} from './light.js'
import {FINE,QUALITY_FRAMES,WATCH_CALM,WATCH_FRAMES,createQualityController,median} from './quality.js'
import {createTraffic} from './traffic.js'

const setup=(options={})=>{
  const calls={ratio:[],resize:0,coat:[],post:[],mirror:[],traffic:[],tiers:[]}
  const coat={layers:n=>calls.coat.push(n)}
  const quality=createQualityController({
    renderer:{setPixelRatio:n=>calls.ratio.push(n)},
    post:{setLite:v=>calls.post.push(v),setPixelRatio:(n,part,most)=>{calls.ratio.push(n*part);calls.widest=most}},mirror:{setLite:v=>calls.mirror.push(v)},traffic:{setLite:v=>calls.traffic.push(v)},
    coat,resize:()=>calls.resize++,onTier:s=>calls.tiers.push(s.name),pixelRatio:2,...options,
  })
  return {quality,calls,coat}
}

describe('automatic quality',()=>{
  test('median is stable for odd and even windows',()=>{
    expect(median([9,1,5])).toBe(5)
    expect(median([30,10,20,40])).toBe(25)
  })

  test('a fast first window stays at full quality',()=>{
    const {quality,calls}=setup()
    quality.start()
    for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(16)
    expect(quality.state()).toMatchObject({name:'full',settled:true,median:16,sampleCount:0})
    expect(calls.tiers).toEqual(['full'])
  })

  test('slow windows step through ratio, coat, then true lite with fresh samples',()=>{
    const {quality,calls}=setup()
    quality.start()
    for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(25)
    expect(quality.state()).toMatchObject({name:'ratio',running:true,sampleCount:0,pixelRatio:.75})
    for(let i=0;i<QUALITY_FRAMES-1;i++)quality.frame(40)
    expect(quality.state()).toMatchObject({name:'ratio',sampleCount:89})
    quality.frame(40)
    expect(quality.state()).toMatchObject({name:'coat',running:true,sampleCount:0})
    expect(calls.coat.at(-1)).toBe(8)
    for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(30)
    expect(quality.state()).toMatchObject({name:'lite',running:false,settled:true,sampleCount:0})
    expect(calls.coat.at(-1)).toBe(4)
    expect(calls.post).toEqual([true]);expect(calls.mirror).toEqual([true]);expect(calls.traffic).toEqual([true])
    expect(calls.tiers).toEqual(['ratio','coat','lite'])
  })

  test('the watch goes on: a hot phone loses sharpness, gets it back after a calm while, and waits longer after a failed try',()=>{
    const {quality,calls}=setup()
    const look=ms=>{for(let i=0;i<WATCH_FRAMES;i++)quality.frame(ms);return quality.state().name}
    quality.start();for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(16)
    expect(look(17)).toBe('full')
    expect(look(33)).toBe('ratio')
    expect([look(33),look(33),look(33)]).toEqual(['coat','coat','coat'])
    // Never lite by itself: that look cannot be taken back.
    expect(calls.post).toEqual([]);expect(calls.traffic).toEqual([])
    for(let i=0;i<WATCH_CALM-1;i++)expect(look(17)).toBe('coat')
    expect(look(17)).toBe('ratio')
    expect(look(33)).toBe('coat')
    for(let i=0;i<2*WATCH_CALM-1;i++)expect(look(17)).toBe('coat')
    expect(look(17)).toBe('ratio')
    for(let i=0;i<2*WATCH_CALM;i++)look(17)
    expect(quality.state()).toMatchObject({name:'full',pixelRatio:1})
    expect(calls.coat.at(-1)).toBe(16)
    // One single second away from the page is no slow picture.
    for(let i=0;i<WATCH_FRAMES*3;i++)quality.frame(i%2?16:900)
    expect(quality.state().name).toBe('full')
  })

  test('touch starts at no more than 1.5 pixel ratio',()=>{
    const {quality,calls}=setup({touch:true,pixelRatio:3})
    expect(calls.ratio).toEqual([1.5])
    quality.start();for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(26)
    expect(calls.ratio.at(-1)).toBe(1.125)
  })

  // What a page does: ask, then draw. Calm pictures bring the finer one.
  const calm=(quality,n=FINE.look)=>{for(let i=0;i<n;i++)quality.check(16.7);return quality.state()}

  test('the finer picture comes after calm pictures and stays for as long as they come in time',()=>{
    const {quality,calls}=setup()
    // Right after loading everything is late. That says nothing about the chip, it only has to wait.
    expect(quality.offer(1512).name).toBe('full')
    for(let i=0;i<60;i++)quality.check(40)
    expect(quality.state().name).toBe('full')
    expect(calm(quality,FINE.look-FINE.calm-1).name).toBe('full')
    expect(calm(quality,1)).toMatchObject({name:'fine',pixelRatio:1.5});expect(calls.widest).toBe(FINE.width)
    // One late picture of twelve is no trouble.
    quality.start();for(let i=0;i<QUALITY_FRAMES*4;i++)quality.frame(i%12?16.7:33.4)
    expect(quality.state().name).toBe('fine')
    // A place that is too much for the chip: gone after five late pictures, a sixth of a second.
    let n=0;while(quality.state().name==='fine'){quality.frame(33.4);n++}
    expect(n).toBeLessThanOrEqual(FINE.most+1)
    expect(quality.state()).toMatchObject({name:'full',pixelRatio:1});expect(calls.widest).toBeUndefined()
    expect(calls.tiers.at(-1)).toBe('full')
    // By itself it does not come back, only at the next place, and after the second failure never.
    for(let i=0;i<WATCH_FRAMES*WATCH_CALM*3;i++)quality.frame(16.7)
    expect(quality.state().name).toBe('full')
    quality.offer(1512);for(let i=0;i<FINE.look;i++)quality.frame(16.7)
    expect(quality.state().name).toBe('fine')
    for(let i=0;i<FINE.most+1;i++)quality.frame(25)
    expect(quality.state().name).toBe('full');quality.offer(1512);expect(calm(quality,200).name).toBe('full')
  })

  test('a page in the background or a second of loading does not count against the finer picture',()=>{
    const {quality}=setup()
    quality.offer(1512);calm(quality);quality.start()
    for(let i=0;i<400;i++)quality.frame(i%10?16.7:900)
    expect(quality.state().name).toBe('fine')
  })

  test('no finer picture for a phone, the lite look, a slow chip, or a screen that cannot show it',()=>{
    const name=(width,options)=>{const {quality}=setup(options);quality.offer(width);return calm(quality).name}
    expect(name(1440,{pixelRatio:1})).toBe('full')
    expect(name(402,{touch:true,pixelRatio:3})).toBe('full')
    expect(name(1512,{lite:true})).toBe('lite')
    // A large screen with large dots: the greatest width grows from 1920 to 2560.
    expect(name(2560,{pixelRatio:1})).toBe('fine')
    expect(name(1920,{pixelRatio:1})).toBe('full')
    const {quality}=setup()
    // Asked for, but the first look at the walk says that the chip is slow already.
    quality.offer(1512);quality.start();for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(25)
    expect(quality.state().name).toBe('ratio');expect(calm(quality,200).name).toBe('ratio')
    quality.offer(1512);expect(calm(quality,200).name).toBe('ratio')
  })

  test('forced lite skips measurement and late coats inherit four layers',()=>{
    const {quality,calls}=setup({lite:true,coat:null})
    expect(quality.start()).toMatchObject({name:'lite',running:false,settled:true})
    for(let i=0;i<QUALITY_FRAMES;i++)quality.frame(100)
    const late={layers:n=>calls.coat.push(n)};quality.setCoat(late)
    expect(calls.coat.at(-1)).toBe(4)
    expect(calls.traffic).toEqual([true])
  })

  test('runtime lite disables costly light work and caps a live fleet without rebuilding it',async()=>{
    const sizes=[],renderer={setSize:(w,h)=>sizes.push([w,h])}
    const post=pipeline(renderer,false);post.size(1440,900);post.setPixelRatio(2)
    expect(sizes.at(-1)).toEqual([1920,1200])
    // A step down takes a quarter of the dots across away on every screen, also where the greatest width already counts.
    post.setPixelRatio(1,.75);expect(sizes.at(-1)).toEqual([1080,675])
    post.size(2560,1440);expect(sizes.at(-1)).toEqual([1440,810])
    post.setPixelRatio(1);expect(sizes.at(-1)).toEqual([1920,1080])
    post.setPixelRatio(1.5,1,2560);expect(sizes.at(-1)).toEqual([2560,1440])
    post.size(1512,982);expect(sizes.at(-1)).toEqual([2268,1473])
    post.size(1440,900);post.setPixelRatio(2)
    post.setLite(true)
    expect(post.lite).toBe(true)
    expect(sizes.at(-1)[0]).toBe(950)
    const light={u:{mirrorOn:{value:1}}},mirror=reflection({},new Scene(),light,false)
    mirror.setLite(true)
    expect(mirror.lite).toBe(true);expect(light.u.mirrorOn.value).toBe(0)

    const city=await Bun.file('../city/city.json').json(),world=await Bun.file('../world.json').json()
    const traffic=await createTraffic(new Scene(),{city,world,count:800,fetchImpl:async()=>new Response(Bun.file('../city/engine.wasm'))})
    for(let i=0;i<20;i++)traffic.update(1/60)
    const engine=traffic.engine, tripsBefore=traffic.engine.TRIP.slice(0,600).reduce((a,b)=>a+b,0)
    expect(traffic.setLite(true)).toBe(600)
    expect(traffic.capacity).toBe(800);expect(traffic.engine).toBe(engine)
    // The others leave where nobody looks. Here nobody looks anywhere.
    const active=traffic.update(1/60),tripsAfter=traffic.engine.TRIP.slice(0,600).reduce((a,b)=>a+b,0)
    expect(active).toBeLessThanOrEqual(600);expect(traffic.count).toBe(600);expect(tripsAfter).toBeGreaterThanOrEqual(tripsBefore)
    traffic.dispose()
  },20_000)
})
