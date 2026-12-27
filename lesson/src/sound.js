// Few small sounds, all made of arithmetic. Browsers allow them after the first press, and the first press is the start button.
let ctx=null
const at=()=>ctx?.currentTime??0
export function wake(){
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)()
    if(navigator.audioSession)navigator.audioSession.type='playback'
    ctx.resume()
  }catch{ctx=null}
}
function tone(hz,{to=hz,long=.12,loud=.16,when=0,type='sine'}={}){
  if(!ctx)return
  const o=ctx.createOscillator(),g=ctx.createGain(),t=at()+when
  o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(to,t+long)
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(loud,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+long)
  o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+long+.02)
}
export const lift=()=>tone(260,{to:420,long:.08,loud:.07})
export const drop=()=>{tone(190,{to:95,long:.12,loud:.2});tone(900,{to:500,long:.03,loud:.03})}
export const no=()=>tone(240,{to:180,long:.16,loud:.07,type:'triangle'})
// Five notes without a half step, as the sueng has them: each finished task is one step higher.
export const well=n=>[0,1,2].forEach(i=>{const hz=440*2**([0,2,4,7,9,12,14,16][n+i]/12);tone(hz,{long:.9,loud:.12,when:i*.1});tone(hz*2.01,{long:.4,loud:.04,when:i*.1})})
// The kitten of the game: harmonics through a mouth that opens from "m" over "ia" to "u".
export function meow(when=0){
  if(!ctx)return
  const rate=16000,n=Math.round(rate*.66),b=ctx.createBuffer(1,n,rate),out=b.getChannelData(0)
  const mouth=[[0,300,1100,2300,.16],[.1,420,2550,3300,.55],[.34,960,1950,3150,1],[.66,780,1250,2900,.8],[1,400,860,2500,.3]]
  let phase=0,peak=0
  for(let i=0;i<n;i++){
    const x=i/n,t=i/rate,hz=(610+330*Math.sin(Math.PI*Math.min(1,x*1.18))**1.5-120*x)*(1+.012*Math.sin(38*t))
    phase+=2*Math.PI*hz/rate
    const m=Math.max(1,mouth.findIndex(p=>p[0]>=x)),p=mouth[m-1],q=mouth[m],k=(x-p[0])/(q[0]-p[0]),[,f1,f2,f3,open]=p.map((v,j)=>v+(q[j]-v)*k)
    let s=0
    for(let h=1;h<=12&&h*hz<7400;h++){const f=h*hz,near=(c,w)=>1/(1+((f-c)/w)**2);s+=(near(f1,190)+.62*near(f2,260)+.3*near(f3,380)+.03)/h**.55*Math.sin(h*phase+h*h*.4)}
    out[i]=open*s*Math.min(1,x*14)*(1-x)**.35;peak=Math.max(peak,Math.abs(out[i]))
  }
  for(let i=0;i<n;i++)out[i]/=peak
  const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=.28;s.connect(g).connect(ctx.destination);s.start(at()+when)
}
