// A ride is a tune. Notes hang along its thread, low on the left and high on
// the right; after each phrase a row of Bo Sang umbrellas crosses the road.
// All distances are metres. Public indices are zero based.
export const SLOT=5.3
export const SIDE=2.25
export const LOW=1.1
export const HIGH=3.5
export const TOP=1.7
export const STEP=3
export const LEAP=25

const SONG=[
  '...3.4.5..654.5.','..454323....43.2','.23.456..567.65.','.43.234.321..0..',
  '...5.567..876.7.','..676545....65.4','.456.54..345.3..','.2343212....32.1',
  '...7.678..765.6.','..565434....54.3','.34.543..234.2..','.12.3210........'
]
export const PHRASES=SONG.length
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const wrap=i=>((i%PHRASES)+PHRASES)%PHRASES

export function notes(phrase){
  const out=[]
  for(const [slot,c] of [...SONG[wrap(phrase)]].entries())if(c!=='.')out.push({slot,step:Number(c)})
  return out
}

const SEMI=[0,2,4,7,9]
const semi=step=>SEMI[((step%5)+5)%5]+12*Math.floor(step/5)
export function string(step){
  const k=step<=2?0:step<=5?1:2,recorded=[1,4,7][k]
  return [`kim${k}`,2**((semi(step)-semi(recorded))/12)]
}

// Level zero alternates one bar on each side. Higher levels follow pitch but
// leave enough time between changes for a tuk-tuk to cross the road.
export function sides(list,level,turn){
  // Phrase 0 was Luau phrase 1: invert only this parity test, once.
  if(level<=0)return list.map(it=>(it.slot<8)===(turn%2!==0)?-1:1)
  const ordered=list.map(it=>it.step).sort((a,b)=>a-b)
  const middle=ordered[Math.floor((ordered.length-1)/2)],hold=level===1?5:level===2?3:2
  let side=list[0].step>middle?1:-1,since=-9,changed=false
  const out=[]
  for(let i=0;i<list.length;i++){
    const it=list[i],wish=it.step>middle?1:it.step<middle?-1:side,before=list[i-1]
    if(wish!==side&&before&&it.slot-before.slot>=2&&it.slot-since>=hold){side=wish;since=it.slot;changed=true}
    out.push(side)
  }
  if(!changed){
    let at=-1,gap=1
    for(let i=1;i<list.length;i++){const g=list[i].slot-list[i-1].slot;if(g>gap){gap=g;at=i}}
    if(at>=0)for(let i=at;i<out.length;i++)out[i]=-out[i]
  }
  return out
}

// `clear(from,to)` says whether an umbrella row may occupy that interval.
export function lay(length,phrase,level,clear){
  const laidNotes=[],pads=[],phrases=[]
  const last=length-34
  let d=34,row=0
  while(d+7*SLOT<last){
    let list=notes(phrase)
    const half=d+15*SLOT>=last
    if(half)list=list.filter(it=>it.slot<=7)
    if(list.length<4)break
    const onSide=sides(list,level,phrase),first=laidNotes.length
    for(let i=0;i<list.length;i++){
      const it=list[i]
      laidNotes.push({d:d+it.slot*SLOT,off:onSide[i]*SIDE,high:LOW,step:it.step,slot:it.slot,phrase:phrases.length})
    }
    if(level>=2&&!half){
      const n=laidNotes.length-1
      if(laidNotes[n].slot-laidNotes[n-1].slot>=2)laidNotes[n].high=HIGH
      if(level>=3)for(let i=first+2;i<=n-3;i++)if(laidNotes[i].slot-laidNotes[i-1].slot>=3&&laidNotes[i+1].slot-laidNotes[i].slot>=2)laidNotes[i].high=HIGH
    }
    phrases.push({first,last:laidNotes.length-1,need:Math.ceil(list.length*.8),to:laidNotes.at(-1).d+.8*SLOT})
    phrase++
    if(half)break
    d+=18*SLOT
    const after=d,n=level<=0?3:level<=2?4:5,long=(n-1)*STEP*SLOT+LEAP
    let stands=false
    for(let tries=0;tries<4;tries++){
      if(d+long>last)break
      if(!clear||clear(d-7,d+long)){stands=true;break}
      d+=4*SLOT
    }
    if(stands){
      for(let i=0;i<n;i++)pads.push({d:d+i*STEP*SLOT,off:level>=2?(i%2===0?-1:1)*1.1:0,top:TOP,last:i===n-1,state:0,row})
      row++;d+=long+3*SLOT
    }else d=after
  }
  return {notes:laidNotes,pads,phrases}
}

// Low notes remain collectible while the road lifts the vehicle over traffic.
export function hit(it,d,off,h){
  return Math.abs(it.d-d)<1.9&&Math.abs(it.off-off)<1.35&&(it.high<=LOW||it.high<h+2.7)
}

export function next(level,share){
  return clamp(level+(share>=.8?1:share<.35?-1:0),0,3)
}
