// One evening's song. Physics hears the notes; the renderer consumes its queues.
import * as Tune from './tune.js'
import {rideBest,tuneScore} from './tune-score.js'
import {along,progress} from './route.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),KEY='yi-peng-tune-best'

// The web rail has no speed profile. Use the source's bend limit (7 m/s²,
// at least 12.4 m/s), static roof profile and every signal, regardless of red.
export function umbrellaRoom(rail,crossings){
  const {path}=rail,halts=[]
  for(const f of crossings?.found??[]){
    const p=progress(path,f.x,f.z,0,path.length,0)
    if(p.off<16)halts.push(p.d)
  }
  return (from,to)=>{
    let low=Infinity,high=0
    for(let d=from;d<=to;d+=1.15){
      const a=along(path,Math.max(0,d-2.3)),b=along(path,d),c=along(path,Math.min(path.length,d+2.3))
      const turn=Math.atan2((b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x),(b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))
      if(Math.abs(turn)/2.3>7/(12.4*12.4))return false
      const h=rail.high(d,7);low=Math.min(low,h);high=Math.max(high,h)
    }
    if(high>0&&(low<=0||high-low>5))return false
    return !halts.some(d=>d>from-16&&d<to+8)
  }
}

export function rideTune({audio,words,say=()=>{},store}={}){
  let active=null,song=0,level=0,best=0,stars=0
  try{best=clamp(Number(store?.getItem(KEY))||0,0,1)}catch{}
  function finish(){
    if(!active)return
    const {rail,score}=active
    // Resume at the unfinished phrase, including when somebody takes the wheel.
    song=(song+score.phrase)%Tune.PHRASES
    if(score.passed>=8)level=Tune.next(level,score.share)
    const better=rideBest(best,score)
    if(better!==null){
      best=better
      try{store?.setItem(KEY,String(best))}catch{}
      say(words.best.replace('{n}',Math.round(best*100)),3,'best')
    }
    rail.beforeTuneStep=rail.afterTuneStep=null
    rail.takeTuneCollected=rail.takeTuneEvents=null
    rail.tune=null;rail.pads=null;active=null
  }
  function start(rail,clear){
    if(active?.rail===rail)return
    finish()
    if(!rail||rail.car.kind!=='tuktuk')return
    const laid=Tune.lay(rail.length,song,level,clear),{notes,pads,phrases}=laid,score=tuneScore(notes,pads,phrases)
    const tune={...laid,level,song,score:stars,bursts:[],lift:0}
    let first=0,collected=[],events=[]
    const rows=new Map()
    rail.tune=tune;rail.pads=pads
    active={rail,score,tune}
    for(const p of pads){const h=rail.high(p.d,7);if(h>0){p.air=true;p.top=Math.max(Tune.TOP,h+.35)}}
    rail.takeTuneCollected=()=>{const out=collected;collected=[];return out}
    rail.takeTuneEvents=()=>{const out=events;events=[];return out}
    rail.beforeTuneStep=dt=>{
      tune.lift+=(rail.low-tune.lift)*(1-Math.exp(-dt*1.7))
      for(let i=rail.pad;i<Math.min(pads.length,rail.pad+6);i++){
        const p=pads[i]
        if(p.state===0&&!p.air&&(p.d-rail.d>1.1*rail.v||i>rail.pad))p.top+=(clamp(tune.lift+.15,Tune.TOP,4.2)-p.top)*(1-Math.exp(-dt*3))
      }
    }
    rail.afterTuneStep=()=>{
      while(first<notes.length&&notes[first].d<rail.d-1.9)first++
      for(let i=first;i<notes.length&&notes[i].d<rail.d+1.9;i++){
        const note=notes[i]
        if(!note.collected&&Tune.hit(note,rail.d,rail.off,rail.h)&&score.catch(i)){
          collected.push(note);audio?.rideNote(...Tune.string(note.step))
        }
      }
      const before=score.stars
      for(const id of score.pass(rail.d)){
        audio?.ridePhrase();tune.bursts.push({kind:'phrase',id});say(words.whole,1.2)
      }
      const {said,touched}=rail,p=pads[touched]
      if(said&&p){
        events.push({said,touched})
        if(said==='bounce'||said==='leap'){
          const n=(rows.get(p.row)??0)+1;rows.set(p.row,n)
          audio?.rideUmbrella(2**([0,2,4,7,9][(n-1)%5]/12))
          const whole=score.bounce(touched)
          if(said==='leap')audio?.rideLeap()
          if(whole){tune.bursts.push({kind:'row',id:p.row});say(words.bounced,1.2)}
        }else if(said==='broke')audio?.rideFold()
      }
      stars+=score.stars-before;tune.score=stars
    }
  }
  return {start,finish,get rail(){return active?.rail??null},get song(){return song},get level(){return level},get best(){return best},get count(){return stars},
    get goal(){const p=active?.tune.phrases[active.score.phrase];return p?`${words.goal} ${active.score.have}/${p.last-p.first+1}`:''}}
}
