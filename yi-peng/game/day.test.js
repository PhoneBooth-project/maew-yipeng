import {expect,test} from 'bun:test'
import {Mesh,Scene,ShaderMaterial,ShaderChunk,Vector3} from 'three'
import {CLOUDS,domeRay,domeSpot,drift,sunAxes} from './day.js'
import {HOURS,lightScene,nextHour,pack} from './light.js'
import {lampKind,makeSurface} from './surfaces.js'
import {lanternSky} from './lanterns.js'
import {updateDream} from './dream.js'
import {whole} from './places.js'
import look from '../lib/look.json'
import world from '../world.json'
import words from './texts.th.json'

test('T goes through four hours and comes back, also from the middle of the slider',()=>{
  let hour=0
  const seen=[]
  for(let i=0;i<5;i++){seen.push(HOURS[hour]);hour=nextHour(hour)}
  expect(seen).toEqual(['dusk','night','dawn','day','dusk'])
  expect([.4,1.99,2.5,3].map(nextHour)).toEqual([1,2,3,0])
  // Every hour has a word to say and colours of its own.
  expect(Object.keys(words.time)).toEqual(HOURS)
  expect(words.time.day).toBe('กลางวัน')
  for(const name of HOURS)expect(Object.keys(look.moods[name]).sort()).toEqual(Object.keys(look.moods.dusk).sort())
})

test('the three old hours are what they were: colours, sun and fog, before the day and after it',()=>{
  const scene=new Scene(),light=lightScene(scene,look),{u}=light
  const now=()=>['lowSky','midSky','highSky','clouds','mist'].map(k=>u[k].value.getHexString()).concat(u.night.value,...u.sunDir.value.toArray(),...u.lightColor.value.toArray(),...u.ambientSky.value.toArray(),scene.fog.density)
  const before=[0,1,2,.5,1.5].map(h=>{light.hour(h);return now()})
  light.hour(3);light.hour(2.5)
  expect([0,1,2,.5,1.5].map(h=>{light.hour(h);return now()})).toEqual(before)
  light.hour(0)
  expect(now().slice(0,6)).toEqual([look.moods.dusk.low,look.moods.dusk.mid,look.moods.dusk.top,look.moods.dusk.cloud,look.moods.dusk.fog].map(c=>c.slice(1)).concat(0))
  light.hour(1);light.open(3.4)
  expect(scene.fog.isFogExp2).toBeTrue()
  expect(scene.fog.density).toBe(pack(1,3.4))
})

test('by day the sun stands high, lamps count for nothing and the hero still opens a hole',()=>{
  const scene=new Scene(),light=lightScene(scene,look),{u}=light
  light.hour(3)
  expect(u.night.value).toBe(0)
  expect(u.day.value).toBe(1)
  expect(u.daySun.value.y).toBeCloseTo(Math.sin(look.moods.day.elevation*Math.PI/180),6)
  expect(u.daySun.value.length()).toBeCloseTo(1,6)
  // Short shadows: not longer than what throws them.
  expect(Math.hypot(u.daySun.value.x,u.daySun.value.z)/u.daySun.value.y).toBeLessThan(1)
  light.open(5.25)
  expect(scene.fog.isFog).toBeTrue()
  expect(scene.fog.near).toBe(5.25)
  light.hour(0)
  expect(u.day.value).toBe(0)
  expect(scene.fog.isFogExp2).toBeTrue()
})

test('our own materials change their clothes only when the day comes or goes',()=>{
  const scene=new Scene(),light=lightScene(scene,look)
  const mine=new Mesh(undefined,new ShaderMaterial({uniforms:light.u,defines:{SHALLOWS:1}})),other=new Mesh(undefined,new ShaderMaterial())
  scene.add(mine,other)
  const at=h=>{light.hour(h);return [mine.material.defines.DAY,mine.material.version]}
  const [none,first]=at(2)
  expect(none).toBeUndefined()
  expect(at(1)).toEqual([undefined,first])
  expect(at(2.5)).toEqual([1,first+1])
  expect(at(2.8)).toEqual([1,first+1])
  expect(at(3)).toEqual([2,first+2])
  expect(at(0)).toEqual([undefined,first+3])
  expect(mine.material.defines).toEqual({SHALLOWS:1})
  expect(other.material.version).toBe(0)
})

// Takes away what stands between #ifdef DAY and its #else or #endif, as the graphics driver does in the evening.
function evening(text){
  const out=[],open=[]
  for(const line of text.split('\n')){
    const word=line.trim().replace(/^#\s*/,'#')
    if(/^#if/.test(word)){
      const day=/^#ifdef DAY\b|^#if defined\(USE_FOG\) && defined\(DAY\)/.test(word),noDay=/!defined\(DAY\)|^#ifdef FOG_EXP2/.test(word)
      open.push(day?{keep:false,day}:{keep:true,noDay})
    }else if(/^#el/.test(word)&&open.length){
      const top=open.at(-1)
      if(top.day)top.keep=true
      else if(top.noDay)top.keep=false
    }else if(/^#endif/.test(word))open.pop()
    else if(open.every(o=>o.keep))out.push(line)
  }
  return out.join('\n')
}
test('no program of the evening knows anything of the day',()=>{
  expect(evening('a\n#ifdef DAY\nday\n#ifdef X\nday\n#endif\n#else\nb\n#endif\nc')).toBe('a\nb\nc')
  const scene=new Scene(),light=lightScene(scene,look),texts=[]
  const geo={cuts:[[0,0,1,1]]},surface=makeSurface(light,geo)
  for(const name of ['M_paving','GOLD_tips','GLOW_khom','GLOW_ping_window','WATER_sea','WATER_rain','WATER_phan_tao_pond','LEAF_canopy','M_sand_mirror','M_wave_stone_1','M_tile_rose']){
    const kind=name.split('_')[0]
    texts.push(surface(kind,{name,userData:{}}).fragmentShader)
  }
  for(const kind of ['LAND','WATER','SEA','BANK'])texts.push(surface(kind).fragmentShader)
  lanternSky(scene,light,[],true)
  updateDream(scene,light,{pos:new Vector3(),spawn:new Vector3()},{position:new Vector3()},0,true)
  scene.traverse(o=>{if(o.material?.isShaderMaterial)texts.push(o.material.fragmentShader)})
  texts.push(ShaderChunk.fog_pars_fragment,ShaderChunk.fog_fragment,ShaderChunk.lights_fragment_begin)
  expect(texts.length).toBeGreaterThan(20)
  for(const text of texts){
    expect(text).toMatch(/\bday\b|daySunAt/)
    expect(evening(text)).not.toMatch(/\bday([A-Z]\w*)?\b|lampKind|leafy/)
  }
})

test('the sky fits on its square picture and back, with most of the room near the horizon',()=>{
  for(let i=0;i<400;i++){
    const a=i*2.399963,y=(i+.5)/400,r=Math.sqrt(1-y*y),d=[r*Math.cos(a),y,r*Math.sin(a)]
    const [u,v]=domeSpot(d)
    expect(Math.min(u,v)).toBeGreaterThanOrEqual(0)
    expect(Math.max(u,v)).toBeLessThanOrEqual(1)
    domeRay(u,v).forEach((x,k)=>expect(x).toBeCloseTo(d[k],9))
  }
  const [a,b]=[domeSpot([0,0,1]),domeSpot([0,Math.sin(.1),Math.cos(.1)])],[c,e]=[domeSpot([0,1,0]),domeSpot([0,Math.cos(.1),Math.sin(.1)])]
  expect(Math.hypot(a[0]-b[0],a[1]-b[1])).toBeGreaterThan(Math.hypot(c[0]-e[0],c[1]-e[1])*1.5)
})

test('the clouds go on slowly, never jump, and stand above the mountain',()=>{
  const step=(a,b)=>Math.min(Math.abs(a-b),CLOUDS.tile-Math.abs(a-b))
  for(const t of [0,60,3600,86400*3]){
    const [a,b]=[drift(t),drift(t+1)]
    a.forEach((x,i)=>{expect(x).toBeGreaterThanOrEqual(0);expect(x).toBeLessThan(CLOUDS.tile);expect(step(x,b[i])).toBeCloseTo(Math.abs(CLOUDS.wind[i]),6)})
  }
  expect(Math.hypot(...CLOUDS.wind)).toBeLessThan(10)
  // 1383 m: the top of Doi Suthep and Doi Pui over the city, see city/hill.json.
  expect(CLOUDS.base).toBeGreaterThan(1383)
  expect(CLOUDS.tile%CLOUDS.puff).toBe(0)
})

test('the sun looks at the world along three straight axes',()=>{
  for(const [el,az] of [[46,140],[11,100],[80,200],[30,0]]){
    const e=el*Math.PI/180,a=az*Math.PI/180,s=[Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)]
    const m=sunAxes({x:s[0],y:s[1],z:s[2]}),dot=(p,q)=>p.reduce((t,v,i)=>t+v*q[i],0)
    m.forEach((p,i)=>m.forEach((q,j)=>expect(dot(p,q)).toBeCloseTo(i===j?1:0,9)))
    expect(m[2]).toEqual(s)
    expect(new Vector3(...m[0]).cross(new Vector3(...m[1])).distanceTo(new Vector3(...s))).toBeLessThan(1e-9)
    expect(m[1][1]).toBeGreaterThan(0)
  }
})

test('every shining thing of the six places is something else by day',async()=>{
  const kinds={}
  for(const {glb} of Object.values(world)){
    const file=Bun.file(import.meta.dir+'/../'+glb),size=new DataView(await file.slice(12,16).arrayBuffer()).getUint32(0,true)
    for(const {name} of JSON.parse(await file.slice(20,20+size).text()).materials)if(name.startsWith('GLOW_'))(kinds[lampKind(name)]??=new Set()).add(name)
  }
  expect([...kinds[2]].sort()).toEqual(['GLOW_Luang_wick','GLOW_flame','GLOW_phang_prateep','GLOW_ping_flame','GLOW_wick'])
  expect([...kinds[3]].sort()).toEqual(['GLOW_ping_lamp','GLOW_vehicle_lamp'])
  expect([...kinds[1]].every(n=>/window|hotel|honey/.test(n))).toBeTrue()
  for(const paper of ['GLOW_khom','GLOW_rice_paper','GLOW_lantern_lotus','GLOW_pond_lantern_red'])expect(kinds[0].has(paper)).toBeTrue()
})

test('the word of the new hour is spelled the way the others are',()=>{
  for(const word of Object.values(words.time))expect(whole(word)).toBe(word)
})
