import{expect,test}from'bun:test'
import{createAudio}from'./audio.js'
import{RIDE_RATE,createRideSounds,makeRideSamples,rideSampleNames}from'./ride-audio.js'

const duration={kim0:1.5,kim1:1.5,kim2:1.5,rom:.62,flop:.34,phrase:1.9,leap:.95}

test('the three strings and four ride accents are finite, bounded buffers with quiet ends',()=>{
  for(const name of rideSampleNames){
    const pcm=makeRideSamples(name)
    expect(pcm).toHaveLength(Math.round(duration[name]*RIDE_RATE))
    expect(pcm.every(Number.isFinite)).toBe(true)
    expect(Math.max(...pcm.map(Math.abs))).toBeLessThan(.95)
    expect(pcm[0]).toBe(0);expect(Math.abs(pcm.at(-1))).toBeLessThan(1e-4)
    expect(pcm.some(sample=>Math.abs(sample)>.1)).toBe(true)
  }
})

test('the named strings rise through the tune and retain plucked tails',()=>{
  const crossing=name=>{
    const pcm=makeRideSamples(name),from=Math.round(.03*RIDE_RATE),to=Math.round(.25*RIDE_RATE)
    let n=0;for(let i=from+1;i<to;i++)if(pcm[i-1]<=0&&pcm[i]>0)n++
    return n/(to-from)*RIDE_RATE
  }
  expect(crossing('kim1')).toBeGreaterThan(crossing('kim0')*1.15)
  expect(crossing('kim2')).toBeGreaterThan(crossing('kim1')*1.15)
  for(const name of['kim0','kim1','kim2']){
    const pcm=makeRideSamples(name),tail=pcm.slice(Math.round(RIDE_RATE*.9),Math.round(RIDE_RATE*1.1))
    expect(tail.some(sample=>Math.abs(sample)>.002)).toBe(true)
  }
})

test('a ride player counts each sound once and reuses its WebAudio buffer',()=>{
  const sources=[],buffers=[]
  const node=props=>({...props,connect(output){this.output=output;return output},disconnect(){this.output=null}})
  const context={currentTime:4,createBuffer(channels,length,rate){const data=new Float32Array(length),buffer={channels,length,rate,getChannelData:()=>data};buffers.push(buffer);return buffer},createBufferSource(){return node({playbackRate:{value:0},start(at){this.at=at;sources.push(this)}})},createGain(){return node({gain:{value:0}})}}
  const ride=createRideSounds(context,{})
  ride.warm();expect(ride.size).toBe(rideSampleNames.length);expect(buffers).toHaveLength(rideSampleNames.length)
  const first=ride.play('kim0',1.2,.25);ride.play('kim0',.8,.2);ride.play('rom')
  expect(ride.size).toBe(rideSampleNames.length);expect(buffers).toHaveLength(rideSampleNames.length);expect(sources).toHaveLength(3)
  expect(sources[1].buffer).toBe(first.buffer);expect(first.playbackRate.value).toBe(1.2);expect(first.at).toBe(4)
  const gain=first.output;first.onended();expect(first.output).toBeNull();expect(gain.output).toBeNull()
})

test('an idle or muted audio object schedules no ride sounds',()=>{
  const audio=createAudio()
  for(const call of[()=>audio.rideNote(),()=>audio.rideUmbrella(),()=>audio.rideFold(),()=>audio.ridePhrase(),()=>audio.rideLeap()])expect(call).not.toThrow()
  expect(audio.started).toBe(false)
})
