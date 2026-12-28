import {describe,expect,test} from 'bun:test'
import {rail as makeRail} from './rail.js'
import * as Tune from './tune.js'

let rng=11
const dice=()=>{rng=(rng*1103515245+12345)%2147483648;return rng/2147483648}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const WORLD={floor:()=>0}

function straight(long,bent=false){
  const x=[],z=[],s=[]
  for(let i=0;i<=Math.floor(long/1.68);i++){
    const d=i*1.68;x.push(bent?60*Math.sin(d/170):0);z.push(d)
    s.push(i?s[i-1]+Math.hypot(x[i]-x[i-1],1.68):0)
  }
  return{x,z,s,length:s.at(-1)}
}

function ride(level,phrase,hand,fps,bent=false,others=[]){
  const path=straight(1300,bent),car={kind:'tuktuk',x:path.x[0],y:0,z:0,yaw:Math.atan2(path.x[1]-path.x[0],path.z[1]-path.z[0]),lamps:0,way:0}
  const thread=makeRail(path,car,WORLD,{sway:2.5,speed:17}),song=Tune.lay(thread.length,phrase,level)
  thread.pads=song.pads
  const taken=new Uint8Array(song.notes.length),rows=new Map()
  let got=0,bounces=0,t=0,worst=0,top=0,sank=0,pressed=-9
  while(!thread.done&&t<200){
    const [sway,press]=hand(thread,song.notes,song.pads,t)
    if(press)pressed=t
    const h=thread.h
    thread.step(1/fps,{sway,hop:t-pressed<.2},others)
    t+=1/fps;worst=Math.max(worst,Math.abs(thread.h-h)*fps);top=Math.max(top,thread.h);if(thread.h<0)sank++
    for(let i=0;i<song.notes.length;i++)if(!taken[i]&&Tune.hit(song.notes[i],thread.d,thread.off,thread.h)){taken[i]=1;got++}
    if(thread.said==='bounce'||thread.said==='leap'){
      bounces++;const row=song.pads[thread.touched].row;rows.set(row,(rows.get(row)??0)+1)
    }
  }
  let whole=0
  for(const p of song.phrases){let n=0;for(let i=p.first;i<=p.last;i++)n+=taken[i];if(n>=p.need)whole++}
  const all=new Map()
  for(const p of song.pads)all.set(p.row,(all.get(p.row)??0)+1)
  let full=0
  for(const [row,n] of all)if(rows.get(row)===n)full++
  return{share:got/song.notes.length,whole:whole/song.phrases.length,bounce:bounces/Math.max(1,song.pads.length),rows:full/Math.max(1,all.size),worst,top,done:thread.done,seconds:t,sank}
}

function skilled(error){
  let done=-1
  return(thread,notes,pads)=>{
    let want=0,press=false
    for(const it of notes){
      const far=it.d-thread.d
      if(far>-.3){
        if(far<thread.v*.75+4)want=it.off
        if(it.high>Tune.LOW&&far>0&&far<thread.v*.34&&thread.h<.5)press=true
        break
      }
    }
    const p=pads[thread.pad]
    if(p&&p.d-thread.d<thread.v*1.2)want=p.off
    if(p&&done!==thread.pad&&p.d-thread.d<thread.v*(error+.03*Math.sin((thread.pad+1)*7.3))){press=true;done=thread.pad}
    return[clamp(want/thread.maxSway,-1,1),press]
  }
}
const idle=()=>[0,false]
function wild(){let to=0,at=0,hop=0;return(_thread,_notes,_pads,t)=>{if(t>at){at=t+.35+dice()*.7;to=(dice()*2-1)*1.6}const press=t>hop;if(press)hop=t+.3+dice()*.5;return[clamp(to,-1,1),press]}}
function masher(gap){let at=0;return(_thread,_notes,_pads,t)=>{const press=t>at;if(press)at=t+gap;return[0,press]}}

describe('the twelve phrases and their bed',()=>{
  test('has five to twelve notes per phrase and uses three strings within their pitch range',()=>{
    const names=new Set()
    expect(Tune.PHRASES).toBe(12)
    for(let p=0;p<Tune.PHRASES;p++){
      const list=Tune.notes(p);expect(list.length).toBeGreaterThanOrEqual(5);expect(list.length).toBeLessThanOrEqual(12)
      for(const it of list){const [name,ratio]=Tune.string(it.step);names.add(name);expect(ratio).toBeGreaterThanOrEqual(.7);expect(ratio).toBeLessThanOrEqual(1.42)}
    }
    expect(names).toEqual(new Set(['kim0','kim1','kim2']))
    expect(Tune.notes(12)).toEqual(Tune.notes(0))
  })

  test('keeps every note ordered, outside the middle, and within the tuk-tuk sway',()=>{
    for(let level=0;level<=3;level++)for(let p=0;p<12;p++){
      const {notes,pads,phrases}=Tune.lay(1400,p,level)
      let last=0,side=0,quick=0,changes=0
      for(const it of notes){
        expect(it.d).toBeGreaterThanOrEqual(last);expect(Math.abs(it.off)).toBeGreaterThanOrEqual(1.6);expect(Math.abs(it.off)).toBeLessThanOrEqual(2.5)
        if(side&&it.off*side<0){changes++;if(it.d-last<1.9*Tune.SLOT)quick++}
        last=it.d;side=it.off
      }
      for(let i=0;i<pads.length;i++){
        const it=pads[i],after=pads[i+1]
        if(!it.last){expect(after.row).toBe(it.row);expect(after.d-it.d).toBeCloseTo(Tune.STEP*Tune.SLOT,8)}
        for(const n of notes)expect(n.d>it.d-3&&n.d<it.d+(it.last?Tune.LEAP:Tune.STEP*Tune.SLOT)-.28).toBe(false)
      }
      expect(phrases.length).toBeGreaterThanOrEqual(5);expect(quick).toBe(0);expect(changes).toBeGreaterThanOrEqual(4)
    }
  })

  test('lays nothing on a short ride and respects roads that reject umbrellas',()=>{
    const short=Tune.lay(70,0,0),blocked=Tune.lay(900,0,1,()=>false)
    expect(short.notes).toHaveLength(0);expect(short.pads).toHaveLength(0);expect(blocked.pads).toHaveLength(0)
  })
})

describe('the song while riding',()=>{
  test('idle, wild, skilled and hammering hands remain distinct at every level and frame rate',()=>{
    for(let level=0;level<=3;level++){
      const sum={idle:0,wild:0,good:0,whole:0,rows:0,wildRows:0,wildWhole:0,mash:0,least:1,n:0}
      for(const [k,fps] of [20,30,60].entries())for(let phrase=0;phrase<12;phrase+=3){
        const bent=phrase%2===1
        const a=ride(level,phrase,idle,fps,bent),b=ride(level,phrase,wild(),fps,bent),c=ride(level,phrase,skilled(.05),fps,bent),m=ride(level,phrase,masher(.28+.05*(k+1)),fps,bent)
        sum.n++;sum.idle+=a.share;sum.wild+=b.share;sum.good+=c.share;sum.whole+=c.whole;sum.rows+=c.rows;sum.wildRows+=b.rows;sum.wildWhole+=b.whole;sum.mash+=m.rows;sum.least=Math.min(sum.least,c.share)
        expect(a.done&&b.done&&c.done).toBe(true);expect(c.worst).toBeLessThanOrEqual(17);expect(c.sank).toBe(0)
      }
      const n=sum.n,measured={idle:sum.idle/n,wild:sum.wild/n,good:sum.good/n,whole:sum.whole/n,rows:sum.rows/n,mash:sum.mash/n,least:sum.least}
      console.log(`tune level ${level}: idle ${(measured.idle*100).toFixed(0)}%, wild ${(measured.wild*100).toFixed(0)}%, good ${(measured.good*100).toFixed(0)}%, phrases ${(measured.whole*100).toFixed(0)}%, rows ${(measured.rows*100).toFixed(0)}%, hammered ${(measured.mash*100).toFixed(0)}%; least ${(measured.least*100).toFixed(0)}%`)
      expect(measured.idle).toBeLessThan(.05);expect(measured.wild).toBeLessThan(.5);expect(sum.wildWhole/n).toBeLessThan(level===0?.2:.12);expect(sum.wildRows/n).toBeLessThan(.12)
      expect(measured.mash).toBeLessThan(.15);expect(measured.good).toBeGreaterThan(.93);expect(measured.whole).toBeGreaterThan(.95);expect(measured.rows).toBeGreaterThan(.95)
    }
  },30000)

  test('accepts a press a tenth early or late and stays playable in dense traffic',()=>{
    const late=ride(1,0,skilled(-.1),60),early=ride(1,0,skilled(.12),60)
    expect(late.rows).toBeGreaterThan(.9);expect(early.rows).toBeGreaterThan(.9)
    const trucks=Array.from({length:60},(_,i)=>({x:0,y:0,z:(i+1)*34,hx:0,hz:1,speed:6,length:5.2,width:2,high:2.2}))
    const busy=ride(1,3,skilled(.05),60,false,trucks)
    console.log(`dense tune ride: ${(busy.share*100).toFixed(0)}% notes, ${(busy.rows*100).toFixed(0)}% rows, ${busy.top.toFixed(1)} m high`)
    expect(busy.share).toBeGreaterThan(.8);expect(busy.done).toBe(true)
  },15000)

  test('makes the next ride harder after a good hand and easier after a poor one',()=>{
    expect(Tune.next(0,.9)).toBe(1);expect(Tune.next(3,1)).toBe(3);expect(Tune.next(1,.2)).toBe(0);expect(Tune.next(0,0)).toBe(0);expect(Tune.next(2,.5)).toBe(2)
  })
})
