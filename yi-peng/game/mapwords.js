// Names on the city map: which ones, how big, where, and what gives way when two want the same spot. Nothing here draws; `measure`
// says how wide a text is, so that all of it can be tried without a browser. Pixels are those of the page.
import {weight,clamp} from './mapink.js'

const {min,max,abs,hypot,atan2,cos,sin,PI,floor,ceil,round}=Math
// What a reader takes as one letter: a Thai consonant keeps its vowel and tone mark. Never cut inside.
const letters=globalThis.Intl?.Segmenter?new Intl.Segmenter('th',{granularity:'grapheme'}):null
const speech=globalThis.Intl?.Segmenter?new Intl.Segmenter('th',{granularity:'word'}):null
export const clusters=text=>letters?[...letters.segment(text)].map(s=>s.segment):text.match(/[^\u0e31\u0e33-\u0e3a\u0e47-\u0e4e][\u0e31\u0e33-\u0e3a\u0e47-\u0e4e]*/g)??[]
export const words=text=>speech?[...speech.segment(text)].map(s=>s.segment):text.split(/(?<= )/)

// A long name in two lines of about the same length, cut between words. Short ones stay as they are.
export function fold(text,wide,measure){
  if(measure(text)<=wide)return [text]
  let best=null,least=Infinity,at=0
  const all=words(text)
  for(let i=1;i<all.length;i++){
    at+=all[i-1].length
    // Not before a mark that closes or repeats, and not after one that opens.
    if(/^[ฯๆ).,\s]/.test(all[i])||/[(]$/.test(all[i-1]))continue
    const a=text.slice(0,at).trim(),b=text.slice(at).trim(),w=max(measure(a),measure(b))
    if(w<least-.5){least=w;best=[a,b]}
  }
  return best??[text]
}

// ---------- streets
export const isLane=n=>/ซอย|^ซ\.|\bSoi\b/i.test(n)
// What may stand on a short lane: "ถนนมูลเมือง ซอย 7" is ซอย 7 for whoever stands on the road it leaves.
export function shortName(n){
  const m=n.match(/^.+?\s*(ซอย\s*[^\s].*)$/)
  return m?m[1].replace(/^ซอย(?=[^\s])/,'ซอย ').replace(/\s+/g,' '):n
}
// Pieces of street with one name, joined end to end into long lines, so that a name can run along them.
export function chains(roads){
  const by=new Map(),out=[]
  for(const r of roads){
    if(!r.n||r.p.length<2)continue
    const list=by.get(r.n);if(list)list.push(r);else by.set(r.n,[r])
  }
  const key=p=>p[0]+' '+p[1],turn=(a,b,c)=>{const t=atan2(c[1]-b[1],c[0]-b[0])-atan2(b[1]-a[1],b[0]-a[0]);return abs(atan2(sin(t),cos(t)))}
  for(const [n,list] of by){
    const ends=new Map(),used=new Set()
    for(const r of list)for(const p of [r.p[0],r.p.at(-1)]){const k=key(p);if(!ends.has(k))ends.set(k,[]);ends.get(k).push(r)}
    for(const first of [...list].sort((a,b)=>weight(b.k)-weight(a.k))){
      if(used.has(first))continue
      used.add(first)
      let p=first.p.slice(),w=weight(first.k)
      // Forwards and then backwards, always the straightest way on.
      for(let side=0;side<2;side++){
        for(;;){
          const a=p.at(-2),b=p.at(-1);let next=null,least=1.25
          for(const r of ends.get(key(b))??[]){
            if(used.has(r))continue
            const q=key(r.p[0])===key(b)?r.p:[...r.p].reverse(),t=turn(a,b,q[1])
            if(t<least){least=t;next=[r,q]}
          }
          if(!next)break
          used.add(next[0]);w=max(w,weight(next[0].k));p=p.concat(next[1].slice(1))
        }
        p.reverse()
      }
      let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,length=0
      p.forEach(([x,z],i)=>{x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z);if(i)length+=hypot(x-p[i-1][0],z-p[i-1][1])})
      out.push({n,p,w,lane:isLane(n),x0,x1,z0,z1,length})
    }
  }
  return out
}

// ---------- room on the page: a grid of boxes [x0,y0,x1,y1]
export class Room{
  constructor(size=72){this.size=size;this.cells=new Map();this.count=0}
  each([x0,y0,x1,y1],fn){
    const s=this.size
    for(let i=floor(x0/s);i<=floor(x1/s);i++)for(let j=floor(y0/s);j<=floor(y1/s);j++)if(fn(i*65536+j)===false)return false
    return true
  }
  free(b,pad=0){
    const q=[b[0]-pad,b[1]-pad,b[2]+pad,b[3]+pad]
    return this.each(q,k=>!(this.cells.get(k)??[]).some(o=>o[0]<q[2]&&o[2]>q[0]&&o[1]<q[3]&&o[3]>q[1]))
  }
  take(b){this.count++;this.each(b,k=>{const list=this.cells.get(k);if(list)list.push(b);else this.cells.set(k,[b])})}
}

// ---------- a name along a line of screen points
export function measured(p){
  const at=[0];for(let i=1;i<p.length;i++)at.push(at[i-1]+hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
  return {p,at,length:at.at(-1)}
}
export function pointAt({p,at},d){
  let a=0,b=at.length-1
  while(b-a>1){const m=a+b>>1;if(at[m]<=d)a=m;else b=m}
  const l=at[b]-at[a]||1,t=clamp((d-at[a])/l,0,1),[x,y]=p[a],[u,v]=p[b]
  return [x+(u-x)*t,y+(v-y)*t,atan2(v-y,u-x)]
}
// Where a text of width w lies on the line around `middle`: every cluster with its place and turn, or null where the line bends too
// much. Upside down it is read from the other end.
export function along(line,middle,w,advance,{bend=.42,total=1.15}={}){
  const from=middle-w/2
  if(from<0||from+w>line.length)return null
  const [ax,ay]=pointAt(line,from),[bx,by]=pointAt(line,from+w),back=bx<ax-.01||abs(bx-ax)<=.01&&by>ay
  const glyphs=[];let last=null,turned=0,most=0
  const n=advance.length-1
  for(let i=0;i<n;i++){
    const m=(advance[i]+advance[i+1])/2,[x,y,a0]=pointAt(line,back?from+w-m:from+m),a=back?a0+PI:a0
    if(last!==null){const t=atan2(sin(a-last),cos(a-last));turned+=abs(t);most=max(most,abs(t));if(abs(t)>bend||turned>total)return null}
    last=a;glyphs.push([x,y,atan2(sin(a),cos(a))])
  }
  // Almost straight: it is written in one piece, which looks best.
  const flat=turned<.12,[mx,my]=pointAt(line,middle)
  return {glyphs,x:flat?(ax+bx)/2:mx,y:flat?(ay+by)/2:my,turn:back?atan2(ay-by,ax-bx):atan2(by-ay,bx-ax),flat,turned}
}

// ---------- which names, from which scale on. c: pixels of the page for a metre.
export const KINDS={
  temple:{ink:'#b0660f',size:12.5},gate:{ink:'#8a4a27',size:13},corner:{ink:'#8a4a27',size:12.5},monument:{ink:'#6c4b9e',size:13},museum:{ink:'#6c4b9e',size:12.5},
  market:{ink:'#c04f17',size:12.5},park:{ink:'#2d7c3c',size:12.5},bridge:{ink:'#3f6f94',size:12.5},mountain:{ink:'#3f6e3e',size:14},dream:{ink:'#2d7fb0',size:13},
  school:{ink:'#7d6a26',size:12},university:{ink:'#7d5f17',size:13},hospital:{ink:'#c13643',size:12.5},civic:{ink:'#4d6178',size:12.5},station:{ink:'#3e5d85',size:13},airport:{ink:'#3e5d85',size:13.5},
  church:{ink:'#686b7d',size:12},mosque:{ink:'#2f7a68',size:12},shrine:{ink:'#ab3a30',size:12},water:{ink:'#24759f',size:12.5},ruin:{ink:'#8d6c43',size:12},flood:{ink:'#1f78b8',size:12},dust:{ink:'#a0702a',size:12},
  ref:{ink:'#4a4436',size:10.5},town:{ink:'#5a5348',size:15},village:{ink:'#736b5f',size:12.5},city:{ink:'#3d3830',size:24},place:{ink:'#4d6178',size:13},
}
// From which scale on a kind shows its sign, by the ground it covers: the bigger the sooner. The last number: nothing earlier.
const SOONEST={temple:[.34,.62,1.1],church:[1,1.2,1.6],mosque:[.7,.9,1.2],shrine:[.7,.9,1.3],school:[.42,.8,1.5],university:[.085,.12,.3],hospital:[.13,.34,.9],market:[.3,.45,.8],park:[.16,.4,.9],museum:[.4,.55,.9],
  mountain:[.05,.2,.34],station:[.09,.12,.2],airport:[.05,.05,.05],gate:[.17,.2,.3],corner:[.42,.5,.6],monument:[.24,.34,.7],bridge:[.3,.36,.6],civic:[.4,.5,.9],ruin:[.7,.8,1.3],water:[.2,.3,.5],flood:[.12,.16,.2],dust:[.12,.16,.2]}
export function soonest(kind,ground){
  const [a,b,d]=SOONEST[kind]??[.5,.7,1]
  return ground>=20000?a:ground>=4000?a+(b-a)*(20000-ground)/16000:ground>0?b+(d-b)*(4000-ground)/4000:d
}
// One list of all that has a name and one spot. places: places.json; zones: the six modelled places of the game with their lanterns.
export function signs(places,extra,zones=[],say={}){
  const list=[],near=(x,z,r,n)=>list.some(s=>s.main&&hypot(s.x-x,s.z-z)<r&&(!n||s.n===n||s.n.includes(n)||n.includes(s.n)))
  places.forEach((p,i)=>{
    const zone=zones.find(z=>z.id===p.zone)
    list.push({id:p.id,n:p.n,e:p.en??'',kind:p.kind,x:p.at[0],z:p.at[1],main:true,place:p,zone,from:zone?0:p.kind==='mountain'||p.kind==='dream'?.02:.1,rank:zone?1:10+i*.1})
  })
  // A modelled place that is in no list yet stands on the map all the same.
  for(const z of zones)if(!list.some(s=>s.zone===z)){
    const kind={ping:'bridge',thaphae:'gate',street:'market',chediluang:'temple',doisuthep:'temple',sea:'dream'}[z.id]??'place'
    list.push({id:z.id,n:say[z.id]??z.name,e:z.en??'',kind,x:z.at[0],z:z.at[1],main:true,place:null,zone:z,from:0,rank:1})
  }
  const plain=n=>n.replace(/[\s()]|วรวิหาร|มหาวิหาร/g,'')
  for(const [kind,n,e,x,z,ground] of extra?.names??[]){
    if(kind==='town'||kind==='village'||kind==='city'){
      list.push({n:n||e,e,kind,x,z,town:true,from:kind==='city'?0:kind==='town'?.052:.2,to:kind==='city'?.075:kind==='town'?Math.abs(x)<900&&Math.abs(z)<900?.27:.62:1.1,rank:kind==='city'?0:kind==='town'?14:62});continue
    }
    // What the list of places already shows is not shown twice.
    if(list.some(s=>s.main&&(s.kind===kind&&hypot(s.x-x,s.z-z)<(kind==='airport'?1600:70)||hypot(s.x-x,s.z-z)<160&&(plain(s.n).startsWith(plain(n||e).slice(0,9))||plain(n||e).startsWith(plain(s.n).slice(0,9))))))continue
    const from=soonest(kind,ground)
    list.push({n:n||e,e,kind,x,z,ground,from,rank:30+from*28-min(9,ground/30000)})
  }
  // Road numbers: every fourth from far away, all from close up.
  for(const [ref,at] of Object.entries(extra?.refs??{}))for(let i=0;i<at.length;i+=2)list.push({n:ref,e:'',kind:'ref',x:at[i],z:at[i+1],ref:true,from:i%8===0?.085:i%4===0?.17:.36,rank:21+i%8/8})
  return list
}

// ---------- the layout
// view: {x,z,c,w,h}, the middle of the picture in metres, its scale and its size in pixels; more: how much is laid out beyond each side.
// Everything comes back in pixels from the middle of the picture. A sign: {sign,x,y,icon,lines,box,side}; a line: {n,x,y,...along()}.
const AIR=2.5
// photo: over a picture, where names beyond the dreamed shore are true. `avoid`: boxes [x,z,radius in pixels] of what is drawn over the map, whoever is played for one. No name goes there.
// dry(x,z): is there land? No street or brook is named under the sea.
export function layout({signs,streets,brooks=[],view,more=0,measure,style='map',photo=false,keep=null,avoid=[],dry=null}){
  const {x,z,c}=view,W=view.w/2+more,H=view.h/2+more,room=new Room(),out={signs:[],lines:[]}
  const X=v=>(v-x)*c,Y=v=>(v-z)*c,over=avoid.map(([a,b,r])=>[X(a)-r,Y(b)-r,X(a)+r,Y(b)+r])
  const clear=(b,pad)=>room.free(b,pad)&&!over.some(o=>o[0]<b[2]&&o[2]>b[0]&&o[1]<b[3]&&o[3]>b[1])
  // The middle of the picture matters most, but never so much that names jump while it moves: only the rank decides.
  // From close up there is room for bigger letters.
  const jobs=[],near=c<1.4?0:c<2.6?1:2
  for(const s of signs){
    if(c<s.from||s.to&&c>=s.to||s.sunk&&style==='map'&&!photo||style==='sat'&&!s.main&&!s.town&&s.kind!=='airport'&&s.kind!=='university')continue
    const px=X(s.x),py=Y(s.z)
    if(abs(px)>W+90||abs(py)>H+40)continue
    jobs.push({rank:keep===s?-1:s.rank,s,px,py})
  }
  if(style!=='sat')for(const l of streets){
    const from=[1,.62,.33,.19,.115,.085][l.w]*(l.lane?1.75:1)
    if(c<from||l.length*c<34)continue
    if((l.x1-x)*c<-W||(l.x0-x)*c>W||(l.z1-z)*c<-H||(l.z0-z)*c>H)continue
    jobs.push({rank:l.lane?70:[60,58,48,26,18,16][l.w]-min(4,l.length/900),l})
  }
  if(style!=='sat')for(const b of brooks){
    if(c<(b.wide>7?.06:b.wide>5?.2:.45)||(b.x1-x)*c<-W||(b.x0-x)*c>W||(b.z1-z)*c<-H||(b.z0-z)*c>H)continue
    jobs.push({rank:b.wide>7?15:b.wide>5?34:56,b})
  }
  jobs.sort((a,b)=>a.rank-b.rank)
  // The six places with lanterns, and what was chosen, are there before any name is: no name of one pushes another away.
  const disc=(s,px,py)=>{const r=s.zone?13:s.main?11:8.5;return [px-r,py-r,px+r,py+r+(s.zone?9:0)]}
  for(const j of jobs)if(j.s&&!j.s.town&&!j.s.ref&&(j.s.zone||j.s===keep)){const d=disc(j.s,j.px,j.py);if(room.free(d)){room.take(d);j.set=true}}
  for(const j of jobs){
    if(j.s)sign(j);else if(j.l)line(j.l.p,j.l.n,near+(j.l.lane?11.5:[11.5,12,12.5,13,13.5,13.5][j.l.w]),'street',j.l);else line(j.b.p,j.b.n,13,'water',j.b)
  }
  function sign({s,px,py,set}){
    const kind=KINDS[s.kind]??KINDS.place,big=s.main?1:0,size=kind.size+(s.zone?1:0),font=size
    if(s.ref){
      const w=measure(s.n,10.5)+9,b=[px-w/2,py-8,px+w/2,py+8];if(!clear(b,3))return
      room.take(b);out.signs.push({sign:s,x:px,y:py,icon:0,size:10.5,lines:[s.n],w:[w],side:'mid',box:b});return
    }
    if(s.town){
      const size2=s.kind==='town'?15:size,w=measure(s.n,size2)+(s.kind==='city'?8:4),b=[px-w/2,py-size2*.66,px+w/2,py+size2*.66]
      if(!room.free(b,4))return
      room.take(b);out.signs.push({sign:s,x:px,y:py,icon:0,size:size2,lines:[s.n],w:[w],side:'mid',box:b});return
    }
    // The sign itself, and the name right, left, under or over it. Without room for the name the sign may stand alone.
    const r=s.zone?13:big?11:8.5,dot=disc(s,px,py)
    if(!set&&!room.free(dot,big?0:2))return
    const named=s.main||c>=s.from*1.12
    const lines=named?fold(s.n,big?150:118,t=>measure(t,font)):[],w=lines.map(t=>measure(t,font)),wide=max(0,...w),high=lines.length*size*1.22
    let put=null
    if(named)for(const side of ['right','left','under','over']){
      const b=side==='right'?[px+r+3,py-high/2,px+r+5+wide,py+high/2]:side==='left'?[px-r-5-wide,py-high/2,px-r-3,py+high/2]:side==='under'?[px-wide/2,py+r+1,px+wide/2,py+r+2+high]:[px-wide/2,py-r-2-high,px+wide/2,py-r-1]
      if(clear(b,AIR)){put={side,box:b};break}
    }
    if(!put&&!s.main&&s.kind!=='temple'&&s.kind!=='hospital')return
    if(!set)room.take(dot)
    if(put)room.take(put.box)
    out.signs.push({sign:s,x:px,y:py,icon:r,size,lines:put?lines:[],w,side:put?.side??'',box:put?.box??dot,dot})
  }
  function line(p,n,size,kind,of){
    const full=n.replace(/\s+/g,' '),short=of.lane?shortName(full):full
    let seen=null
    // Only the part in sight, with a margin that does not depend on where the picture stands.
    const s=measured(p.map(([a,b])=>[X(a),Y(b)]))
    for(const text of full===short?[full]:[full,short]){
      const all=advances(text,size,measure),w=all.at(-1)
      if(s.length<w+8)continue
      const gap=kind==='water'?620:max(w*2.4,of.w>=3?430:360),n2=max(1,round(s.length/gap)),step=s.length/n2
      for(let k=0;k<n2;k++){
        // Slide to the straightest piece near the spot where the name should stand.
        const goal=(k+.5)*step,reach=min(step/2,max(0,(s.length-w)/2))
        let best=null
        for(const o of [0,.22,-.22,.45,-.45,.7,-.7,.95,-.95]){
          const m=clamp(goal+o*reach,w/2+2,s.length-w/2-2),[mx,my]=pointAt(s,m)
          if(abs(mx)>W+60||abs(my)>H+60)continue
          const a=along(s,m,w,all)
          if(!a||best&&a.turned>=best.turned-.05)continue
          const boxes=boxesOf(a,size,w)
          if(!boxes.every(b=>clear(b,kind==='water'?3:AIR))||dry&&!dry(x+a.x/c,z+a.y/c))continue
          best={...a,boxes}
          if(a.flat)break
        }
        if(!best)continue
        best.boxes.forEach(b=>room.take(b))
        out.lines.push({n:text,kind,size,w,letters:clusters(text),of,...best});seen=true
      }
      if(seen)return
    }
  }
  return out
}
const known=new Map()
// Letters measured before the font was there are wrong.
export const forgetWidths=()=>known.clear()
// How far every cluster of a text reaches: 0, end of the first, end of the second and so on.
export function advances(text,size,measure){
  const k=size+text;let a=known.get(k)
  if(!a){
    if(known.size>4000)known.clear()
    a=[0];let so='';for(const g of clusters(text)){so+=g;a.push(measure(so,size))}
    known.set(k,a)
  }
  return a
}
function boxesOf({glyphs,x,y,turn,flat},size,w){
  const h=size*.62,out=[],n=max(1,ceil(w/(size*1.6)))
  for(let i=0;i<n;i++){
    let px,py
    if(flat){const t=((i+.5)/n-.5)*w;px=x+cos(turn)*t;py=y+sin(turn)*t}else [px,py]=glyphs[min(glyphs.length-1,floor((i+.5)/n*glyphs.length))]
    const r=max(h,w/n/2*.92);out.push([px-min(r,h+abs(cos(turn))*r),py-min(r,h+abs(sin(turn))*r),px+min(r,h+abs(cos(turn))*r),py+min(r,h+abs(sin(turn))*r)])
  }
  return out
}

// ---------- search
const loose=s=>s.normalize('NFC').toLowerCase().replace(/[\u0e48-\u0e4c\u0e4d\u200b-\u200d\u2060\ufeff\s.\-_'()]/g,'')
const HEAD=/^(ถนน|วัด|ตลาด|โรงเรียน|โรงพยาบาล|พิพิธภัณฑ์|สวนสาธารณะ|สวน|ประตู|บ้าน|มหาวิทยาลัย)/
export function finder(signs,streets,english={}){
  const all=[],best=new Map()
  for(const s of signs)if(s.kind!=='city'&&!s.ref)all.push({n:s.n,e:s.e,sign:s,x:s.x,z:s.z,kind:s.kind,score:s.main?0:s.town?2:s.kind==='temple'?3:4})
  // A street counts once, where its longest piece runs.
  for(const l of streets){const o=best.get(l.n);if(!o||l.length>o.length)best.set(l.n,l)}
  for(const l of best.values()){const [x,z]=pointAt(measured(l.p),l.length/2);all.push({n:l.n,e:english[l.n]??'',street:l,x,z,kind:l.lane?'lane':'street',score:l.lane?6:l.w>1?3:5})}
  for(const a of all){a.a=loose(a.n);a.b=loose(a.e);a.c=loose(a.n.replace(HEAD,''))}
  return (q,limit=12)=>{
    const w=loose(q);if(!w)return []
    const hits=[]
    for(const a of all){
      const i=a.a.startsWith(w)||a.c.startsWith(w)?0:a.b.startsWith(w)?1:a.a.includes(w)?4:a.b.includes(w)?5:-1
      if(i>=0)hits.push([i*2+a.score+a.a.length*.02,a])
    }
    return hits.sort((p,q)=>p[0]-q[0]).slice(0,limit).map(h=>h[1])
  }
}
