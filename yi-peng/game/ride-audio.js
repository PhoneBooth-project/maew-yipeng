// The ride's instruments are counted once into short buffers. Keeping the
// recipe here makes the tune independent of downloaded or recorded sound.
export const RIDE_RATE=16000
export const rideSampleNames=['kim0','kim1','kim2','rom','flop','phrase','leap']

const TAU=2*Math.PI,peaks={kim0:.62,kim1:.62,kim2:.6,rom:.72,flop:.5,phrase:.66,leap:.68}
const degrees={kim0:1,kim1:4,kim2:7}
const pentatonic=[0,2,4,7,9]
const hz=d=>293.66*2**((pentatonic[((d%5)+5)%5]+12*Math.floor(d/5))/12)
const samples=seconds=>new Float32Array(Math.round(seconds*RIDE_RATE))

function noise(seed){
  let state=seed>>>0||1
  return()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return(state>>>0)/2147483648-1}
}

function filter(input,low=0,high=Infinity){
  const out=new Float32Array(input.length),lpA=high<Infinity?1-Math.exp(-TAU*high/RIDE_RATE):1,hpA=low?Math.exp(-TAU*low/RIDE_RATE):0
  let lp=0,hp=0,previous=0
  for(let i=0;i<input.length;i++){
    lp+=lpA*(input[i]-lp)
    hp=hpA*(hp+lp-previous);previous=lp
    out[i]=low?hp:lp
  }
  return out
}

function white(length,seed){const out=new Float32Array(length),random=noise(seed);for(let i=0;i<length;i++)out[i]=random();return out}
function add(to,from,at=0,gain=1){const start=Math.round(at*RIDE_RATE),n=Math.min(from.length,to.length-start);for(let i=0;i<n;i++)to[start+i]+=from[i]*gain;return to}
function modes(out,f,partials){
  for(const[ratio,level,decay]of partials)for(let i=0;i<out.length;i++){const t=i/RIDE_RATE;out[i]+=level*Math.sin(TAU*f*ratio*t+ratio)*Math.exp(-t/decay)}
  return out
}

function pluck(f,seconds,seed,decay=.7){
  const out=samples(seconds),random=noise(seed),period=Math.max(2,Math.round(RIDE_RATE/f)),line=Float32Array.from({length:period},()=>random()),loss=.992+.006*Math.min(1,decay)
  let p=0,last=0
  for(let i=0;i<out.length;i++){
    const value=line[p],next=(value+line[(p+1)%period])*.5*loss
    line[p]=next;p=(p+1)%period
    out[i]=(value-last*.16)*Math.exp(-i/RIDE_RATE/(seconds*.92));last=value
  }
  return out
}

function kim(degree){
  const f=hz(degree),out=pluck(f,1.5,700+degree,.7),glass=samples(1.2)
  modes(glass,2*f,[[1,1,.3],[2,.3,.16],[3.01,.14,.09]])
  add(out,glass,0,.3);return out
}

function drum(f,seconds,seed,decay=.7){
  const out=samples(seconds),tap=filter(white(out.length,seed),45,1200)
  for(let i=0;i<out.length;i++){
    const t=i/RIDE_RATE,bend=1+.38*Math.exp(-t/.035)
    out[i]=Math.sin(TAU*f*t*bend)*Math.exp(-t/(.11+.12*decay))+.28*tap[i]*Math.exp(-t/.035)
  }
  return out
}

function rom(){
  const out=samples(.62),paper=filter(white(out.length,72),900,4200),skin=drum(112,.55,71,.7)
  add(out,skin)
  for(let i=0;i<out.length;i++){
    const t=i/RIDE_RATE
    out[i]+=.7*Math.sin(TAU*(150*t+95*t*t))*Math.exp(-t/.16)+.35*paper[i]*(.5+.5*Math.sign(Math.sin(TAU*(26*t-11*t*t))))*Math.exp(-t/.14)
  }
  return out
}

function flop(){
  const out=samples(.34),paper=filter(white(out.length,73),300,2200)
  for(let i=0;i<out.length;i++){
    const t=i/RIDE_RATE
    out[i]=paper[i]*Math.exp(-t/.07)*(1-Math.exp(-t/.006))+.5*Math.sin(TAU*(170*t-160*t*t))*Math.exp(-t/.06)
  }
  return out
}

function ching(out,at,gain){
  const strike=samples(.9);modes(strike,1650,[[1,1,.24],[1.51,.5,.16],[2.72,.24,.09]])
  add(out,strike,at,gain)
}

function phrase(){
  const out=samples(1.9)
  ;[0,2,3,5,7].forEach((d,i)=>add(out,pluck(hz(d),1.6,740+d,.75),i*.075,.7))
  ching(out,.3,.22)
  const bell=samples(1.4);modes(bell,hz(10),[[1,1,.45],[2,.4,.25],[2.74,.28,.18],[5.4,.1,.07]])
  return add(out,bell,.32,.3)
}

function leap(){
  const out=samples(.95),sweep=filter(white(Math.round(.7*RIDE_RATE),75),260,2800),hit=drum(150,.5,76,.8)
  for(let i=0;i<sweep.length;i++){
    const t=i/RIDE_RATE,x=t/.7,gate=Math.sin(Math.PI*x)**1.5,centre=380*(2300/380)**x
    out[i]+=.8*sweep[i]*gate*Math.sin(TAU*centre*t)
  }
  add(out,hit,0,.9);ching(out,.02,.3);return out
}

function finish(out,peak){
  let greatest=1e-9
  for(const value of out)greatest=Math.max(greatest,Math.abs(value))
  const rise=Math.round(.002*RIDE_RATE),fall=Math.round(.12*RIDE_RATE)
  for(let i=0;i<out.length;i++){
    const head=i<rise?.5-.5*Math.cos(Math.PI*i/rise):1,tail=i>=out.length-fall?.5+.5*Math.cos(Math.PI*(i-(out.length-fall))/fall):1
    out[i]=out[i]/greatest*peak*head*tail
  }
  out[0]=0;out[out.length-1]=0
  return out
}

export function makeRideSamples(name){
  if(!rideSampleNames.includes(name))throw new RangeError(`unknown ride sound: ${name}`)
  const raw=name.startsWith('kim')?kim(degrees[name]):({rom,flop,phrase,leap})[name]()
  return finish(filter(raw,60),peaks[name])
}

export function createRideSounds(context,output){
  const buffers=new Map()
  const buffer=name=>{
    if(buffers.has(name))return buffers.get(name)
    const data=makeRideSamples(name),made=context.createBuffer(1,data.length,RIDE_RATE)
    made.getChannelData(0).set(data);buffers.set(name,made);return made
  }
  const play=(name,rate=1,volume=1)=>{
    const source=context.createBufferSource(),gain=context.createGain()
    source.buffer=buffer(name);source.playbackRate.value=Math.max(.25,Math.min(4,Number(rate)||1));gain.gain.value=volume
    source.connect(gain).connect(output);source.onended=()=>{source.disconnect();gain.disconnect()};source.start(context.currentTime)
    return source
  }
  return{play,warm(){for(const name of rideSampleNames)buffer(name)},get size(){return buffers.size}}
}
