// The big map: the town as it is today, to drag, to pinch and to search. Streets, houses and grounds come from mapink.js as squares
// that are painted once, the names from mapwords.js as small pictures of their own, so that they stay upright and sharp while the
// map moves under them. Everything that lives is drawn anew every time: cars, friends, the way somebody is being led.
import {INK,clamp,photo,smooth,tileStore} from './mapink.js'
import {KINDS,chains,finder,forgetWidths,layout,measured,pointAt,signs} from './mapwords.js'
import {ICONS,badge,svg} from './mapicons.js'
import {droneMark,far,streetAt} from './minimap.js'

const {min,max,abs,hypot,round,floor,ceil,log2,exp,log,PI}=Math
// The world of the game in metres, the most pixels a metre may get, and how much is laid out beyond the picture.
export const BOUNDS=[-16000,-9000,6800,6500],CLOSEST=5,MORE=150
export const STYLES=['map','sat','hybrid']
// Squares: level 0 is made for a sixteenth of a pixel a metre, every next one for twice as much.
export const FIRST=.0625,LEVELS=7,SQUARE=200
export const level=c=>clamp(round(log2(c/FIRST)),0,LEVELS-1)

export const toWorld=({x,z,c,w,h},sx,sy)=>[x+(sx-w/2)/c,z+(sy-h/2)/c]
export const toPage=({x,z,c,w,h},px,pz)=>[(px-x)*c+w/2,(pz-z)*c+h/2]
// So far out the map still fills the picture.
export const widest=(w,h)=>max(w/(BOUNDS[2]-BOUNDS[0]),h/(BOUNDS[3]-BOUNDS[1]))
export function inside(v){
  const c=clamp(v.c,widest(v.w,v.h),CLOSEST),a=v.w/2/c,b=v.h/2/c
  return {...v,c,x:clamp(v.x,BOUNDS[0]+a,BOUNDS[2]-a),z:clamp(v.z,BOUNDS[1]+b,BOUNDS[3]-b)}
}
// Nearer or farther by a factor; what lies under the finger stays there.
export function zoomAt(v,sx,sy,k){
  const c=clamp(v.c*k,widest(v.w,v.h),CLOSEST),[x,z]=toWorld(v,sx,sy)
  return inside({...v,c,x:x-(sx-v.w/2)/c,z:z-(sy-v.h/2)/c})
}
// The way from one view to another in t from 0 to 1. A long way rises over the town first.
export function glide(a,b,t){
  const k=smooth(t),way=hypot(b.x-a.x,b.z-a.z)*min(a.c,b.c)/max(a.w,a.h,1),dip=clamp(log2(1+way)*.8,0,2.6)
  const c=exp(log(a.c)+(log(b.c)-log(a.c))*k-dip*log(2)*Math.sin(PI*t)),far=max(1e-9,c)
  return {...a,c:far,x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k}
}
// A round length for the ruler: 1, 2 or 5 with noughts, between `least` and `most` pixels long.
export function ruler(c,most=104){
  let n=1;for(const k of [1,2,5])for(let e=0;e<5;e++){const m=k*10**e;if(m*c<=most&&m>n)n=m}
  return n
}
// What lies under a finger: a sign, or the name of one. `plan` comes from layout(), dx and dy say how far it has moved since.
export function under(plan,x,y,reach=9,place=s=>[s.x,s.y]){
  let best=null,least=Infinity
  for(const s of plan.signs){
    if(s.sign.town||s.sign.ref)continue
    const [px,py]=place(s),d=hypot(x-px,y-py)-s.icon,[a,b,c,e]=s.box,ox=px-s.x,oy=py-s.y
    const name=s.lines.length&&x>a+ox-4&&x<c+ox+4&&y>b+oy-4&&y<e+oy+4
    const score=name?min(d,3):d
    if(score<reach&&score<least){least=score;best=s}
  }
  return best
}
// The view that shows a whole way, with room around it for the buttons of the page; a short one no nearer than a street.
export function frameOf(points,view){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const [x,z] of points){x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)}
  const c=clamp(min((view.w-150)/max(1,x1-x0),(view.h-260)/max(1,z1-z0)),.05,1.1)
  return {...view,x:(x0+x1)/2,z:(z0+z1)/2-10/c,c}
}
// How far along a line of points one has come: the part that is behind, and the part still to go.
export function parted(points,done=0){
  const l=measured(points),d=clamp(done,0,l.length)
  if(d<=0||points.length<2)return [[],points]
  const [x,z]=pointAt(l,d),i=l.at.findIndex(v=>v>d),k=i<0?points.length:i
  return [[...points.slice(0,k),[x,z]],[[x,z],...points.slice(k)]]
}

function element(tag,parent,cls='',text=''){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  parent.append(el)
  return el
}
const FONT='Kanit, sans-serif'

// actions: live() tells where everybody is, place(id) and spot(x,z) take the player there; the last two may be missing.
export function cityMap({ink,geo,labels=null,sights=[],places,words,actions,credit='',faces=['cat','sai','sri']}){
  const say=words.map,root=document.createElement('div');root.className='atlas'
  const canvas=element('canvas',root),g=canvas.getContext('2d',{alpha:false})
  const tiles=tileStore(ink,64),ground=tileStore(ink,40)
  const pen=document.createElement('canvas').getContext('2d')
  const widths=new Map()
  const measure=(text,size)=>{
    const k=size+text;let w=widths.get(k)
    if(w===undefined){if(widths.size>9000)widths.clear();const f='600 '+size+'px '+FONT;if(pen.font!==f)pen.font=f;widths.set(k,w=pen.measureText(text).width)}
    return w
  }
  // How long the parts of a drawing take, in milliseconds: for the page that measures.
  const cost={squares:0,names:0,signs:0}
  let view={x:0,z:0,c:.5,w:1,h:1},ratio=1,style='map',picture=null,loading=null,open=false,dirty=true,raf=0,last=0,livedAt=0
  let streets=null,marks=null,find=null,plan=null,planned=null,plannedAt=-1e9,movedAt=0
  let fonts=false,flight=null,drift=null,chosen=null,spot=null,lit=null,route=null,routePaths=null,routed=null
  const atlas=document.createElement('canvas'),ag=atlas.getContext('2d')
  const portraits={};for(const f of faces){const i=new Image();i.onload=()=>{dirty=true};i.src='./game/faces/'+f+'.webp';portraits[f]=i}

  // ---------- what stands on the page beside the map
  const top=element('div',root,'atlas-top'),box=element('label',top,'finder');box.innerHTML=svg('search',19)
  const input=element('input',box);Object.assign(input,{type:'search',placeholder:say.search,autocomplete:'off',spellcheck:false,enterKeyHint:'search'});input.setAttribute('aria-label',say.search)
  const clear=element('button',box,'clear');clear.innerHTML=svg('close',16);clear.title=say.clear;clear.setAttribute('aria-label',say.clear);clear.hidden=true;clear.type='button'
  const found=element('div',top,'found');found.hidden=true
  const looks=element('div',root,'looks');looks.setAttribute('role','group');looks.setAttribute('aria-label',say.looks)
  const looksOf={};for(const name of STYLES){const b=looksOf[name]=element('button',looks,'',say[name]);b.type='button';b.onclick=()=>dress(name)}
  const side=element('div',root,'nearer')
  for(const [name,act] of [['me',()=>home()],['nearer',()=>push(1.9)],['farther',()=>push(1/1.9)]]){
    const b=element('button',side,name);b.type='button';b.innerHTML=svg(name,22);b.title=say[name];b.setAttribute('aria-label',say[name]);b.onclick=act
  }
  const card=element('section',root,'place-card');card.hidden=true
  const foot=element('div',root,'atlas-foot'),measureBar=element('div',foot,'ruler'),bar=element('i',measureBar),barText=element('b',measureBar),creditLine=element('small',foot,'',credit)

  // ---------- the data, made ready when the map is opened for the first time
  function prepare(){
    if(!streets)streets=chains(ink.city.roads)
    marks=signs(sights,labels,places.map(p=>({id:p.id,name:p.name,en:p.en,at:p.at,p})),words.places)
    for(const s of marks)if(s.zone){
      s.note=s.zone.p.root?'{n} / 5'.replace('{n}',s.zone.p.count??0):words.coming;s.full=(s.zone.p.count??0)>=5
    }
    for(const p of places)if(p.stop)marks.push({n:say.truck,e:'Red truck stop',kind:'truck',x:p.stop.x,z:p.stop.z,from:.5,rank:29.5,stop:p,ground:0})
    for(const s of marks)s.sunk=!s.main&&geo.shore(s.x,s.z)<0
    find=finder(marks.filter(s=>s.kind!=='truck'),streets,labels?.streets)
  }

  // ---------- squares
  const dressed=()=>style!=='map'&&picture?style:'map'
  function square(store,l,i,j,distance){
    const c=FIRST*2**l,size=SQUARE/c,d=dressed(),k=d+'/'+l+'/'+i+'/'+j
    return store.get(k,distance===undefined?null:{x:i*size,z:j*size,size,scale:c*1.25*min(ratio,2),c,far:distance,look:{style:d,picture}})
  }
  // Draws one level where it is there; asks for what is missing. True if nothing was missing.
  function lay(store,l,ask){
    const size=SQUARE/(FIRST*2**l),k=view.c*ratio,W=canvas.width/2,H=canvas.height/2
    const i0=floor((view.x-view.w/2/view.c)/size),i1=floor((view.x+view.w/2/view.c)/size),j0=floor((view.z-view.h/2/view.c)/size),j1=floor((view.z+view.h/2/view.c)/size)
    let whole=true
    if(ask)store.keep=clamp((i1-i0+1)*(j1-j0+1)*2+10,36,200)
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const t=square(store,l,i,j,ask?hypot((i+.5)*size-view.x,(j+.5)*size-view.z):undefined)
      if(!t){whole=false;continue}
      const x0=round((i*size-view.x)*k+W),x1=round(((i+1)*size-view.x)*k+W),y0=round((j*size-view.z)*k+H),y1=round(((j+1)*size-view.z)*k+H)
      g.drawImage(t,x0,y0,x1-x0,y1-y0)
    }
    return whole
  }
  function town(){
    g.setTransform(1,0,0,1,0,0);g.fillStyle=dressed()==='map'?INK.land:'#5a6a55';g.fillRect(0,0,canvas.width,canvas.height)
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
    const l=level(view.c),missing=!complete(l)
    if(missing){lay(ground,0,true);for(const o of [l-2,l-1,l+1])if(o>0&&o<LEVELS)lay(tiles,o,false)}
    lay(l?tiles:ground,l,true)
  }
  function complete(l){
    const store=l?tiles:ground,size=SQUARE/(FIRST*2**l)
    for(let i=floor((view.x-view.w/2/view.c)/size);i<=floor((view.x+view.w/2/view.c)/size);i++)for(let j=floor((view.z-view.h/2/view.c)/size);j<=floor((view.z+view.h/2/view.c)/size);j++)if(!square(store,l,i,j))return false
    return true
  }

  // The way somebody is led, as a row of small boxes: no name lies on it.
  function along(points){
    const list=[];let x=Infinity,z=0
    for(const p of points??[])if(!(hypot(p[0]-x,p[1]-z)*view.c<9)){[x,z]=p;if(abs(x-view.x)*view.c<view.w&&abs(z-view.z)*view.c<view.h)list.push([x,z,6.5])}
    return list
  }
  // ---------- names: laid out for the scale at hand, painted once each into one sheet
  function name(now){
    const t0=performance.now(),d=dressed(),night=d!=='map',here=actions.live()
    routed=here.route?.points??null
    plan=layout({signs:spotted(),streets,brooks:ink.brooks,view,more:MORE,measure,style:d==='sat'?'sat':'map',photo:night,keep:chosen,dry:night?null:(x,z)=>x>-4900&&x<4850&&z>-6500&&z<4150||geo.shore(x,z)>0,
      avoid:[...[here.kitten].filter(Boolean).map(p=>[p.x,p.z,17]),...(here.route?.stops??[]).map(p=>[p[0],p[1],11]),...along(routed)]})
    planned={...view,style:d};plannedAt=now;cost.names=performance.now()-t0
    const k=ratio,width=2048;let x=0,y=0,high=0
    const list=[]
    for(const s of plan.signs){
      const pad=5,r=s.icon?s.icon+4:0,b=[min(s.box[0]-s.x,-r)-pad,min(s.box[1]-s.y,-r)-pad,max(s.box[2]-s.x,r)+pad,max(s.box[3]-s.y,r+(s.sign.zone?8:0))+pad]
      list.push([s,b])
    }
    for(const l of plan.lines){
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(const [a,b,c,e] of l.boxes){x0=min(x0,a);y0=min(y0,b);x1=max(x1,c);y1=max(y1,e)}
      list.push([l,[x0-l.x-9,y0-l.y-9,x1-l.x+9,y1-l.y+9]])
    }
    for(const [s,b] of list){
      const w=ceil((b[2]-b[0])*k),h=ceil((b[3]-b[1])*k)
      if(w>width){s.sheet=null;continue}
      if(x+w>width){x=0;y+=high;high=0}
      s.sheet=[x,y,w,h,b[0],b[1]];x+=w;high=max(high,h)
    }
    const need=min(8192,y+high)
    if(atlas.width!==width||atlas.height<need){atlas.width=width;atlas.height=min(8192,ceil(need*1.25/256)*256)}else{ag.setTransform(1,0,0,1,0,0);ag.clearRect(0,0,width,atlas.height)}
    ag.lineJoin='round';ag.textBaseline='middle'
    for(const [s] of list){
      if(!s.sheet||s.sheet[1]+s.sheet[3]>atlas.height){s.sheet=null;continue}
      const [sx,sy,,,ox,oy]=s.sheet
      ag.setTransform(k,0,0,k,sx-ox*k,sy-oy*k)
      if(s.sign)paintSign(s,night);else paintLine(s,night)
    }
    cost.signs=performance.now()-t0-cost.names
  }
  const spotted=()=>chosen&&!marks.includes(chosen)?[...marks,chosen]:marks
  function ink2(fill,night,wide){ag.strokeStyle=night?'#0f151ed0':'#fffffff0';ag.lineWidth=wide;ag.fillStyle=fill}
  function paintSign(s,night){
    const {sign}=s,k=KINDS[sign.kind]??KINDS.place
    if(sign.ref){
      const [w]=s.w;ag.beginPath();ag.roundRect(-w/2+.5,-7.2,w-1,14.4,4);ag.fillStyle='#ffffff';ag.fill();ag.lineWidth=1.1;ag.strokeStyle='#6d6552';ag.stroke()
      ag.font='600 10.5px '+FONT;ag.textAlign='center';ag.fillStyle=k.ink;ag.fillText(sign.n,0,.6);return
    }
    ag.textAlign=s.side==='right'?'left':s.side==='left'?'right':'center'
    const x=s.side==='right'?s.icon+4:s.side==='left'?-s.icon-4:0,[,b,,e]=s.box
    const {lines}=s,step=s.size*1.22,y0=(b+e)/2-s.y-(lines.length-1)*step/2
    if(lines.length){
      ag.font='600 '+s.size+'px '+FONT
      ink2(night?'#ffffff':k.ink,night,night?3.6:3.4)
      if(sign.town&&!night)ag.globalAlpha=sign.kind==='town'?.92:1
      lines.forEach((t,i)=>ag.strokeText(t,x,y0+i*step));lines.forEach((t,i)=>ag.fillText(t,x,y0+i*step));ag.globalAlpha=1
    }
    if(!s.icon)return
    const on=chosen===sign
    if(sign.zone){
      // One of the six places with lanterns to find: a paper lantern, and how many are found.
      badge(ag,'temple',s.icon,'#fff7e4',{rim:on?'#d2362e':'#d58a24',glyph:'#fff7e400',thick:2.2});lampion(ag,sign.full)
      if(sign.note&&sign.zone.p.root){
        ag.font='600 9.5px '+FONT;ag.textAlign='center';const w=ag.measureText(sign.note).width+9
        ag.beginPath();ag.roundRect(-w/2,s.icon-3,w,13,6.5);ag.fillStyle='#ffffff';ag.fill();ag.lineWidth=1.2;ag.strokeStyle=on?'#d2362e':'#d58a24';ag.stroke();ag.fillStyle='#7a4310';ag.fillText(sign.note,0,s.icon+3.9)
      }
    }else badge(ag,sign.kind,s.icon,on?'#d2362e':sign.kind==='truck'?'#d8402f':k.ink,{thick:night?1.4:1.6})
  }
  function lampion(g,full){
    g.beginPath();g.moveTo(-3.4,-7.6);g.lineTo(3.4,-7.6);g.quadraticCurveTo(8,-1.4,4,6.2);g.lineTo(-4,6.2);g.quadraticCurveTo(-8,-1.4,-3.4,-7.6);g.closePath()
    const glow=g.createLinearGradient(0,-8,0,7);glow.addColorStop(0,'#f08a24');glow.addColorStop(1,full?'#ffe27a':'#ffbf4d');g.fillStyle=glow;g.fill()
    g.lineWidth=1.1;g.lineJoin='round';g.strokeStyle='#b4560f';g.stroke()
    g.beginPath();g.moveTo(-1.9,-7.4);g.quadraticCurveTo(-3.6,-1,-1.9,6);g.moveTo(1.9,-7.4);g.quadraticCurveTo(3.6,-1,1.9,6);g.lineWidth=.7;g.strokeStyle='#b4560f90';g.stroke()
    g.beginPath();g.moveTo(-4,6.2);g.lineTo(4,6.2);g.lineWidth=1.8;g.lineCap='round';g.strokeStyle='#8a3d0c';g.stroke()
  }
  function paintLine(l,night){
    ag.font='600 '+l.size+'px '+FONT;ag.textAlign='center'
    const water=l.kind==='water';ink2(water?night?'#c5ebff':'#2a7ba6':night?'#fff6df':l.of.w>2?'#5d4a1e':'#625a4d',night,night?3.4:3.2)
    if(l.flat){ag.rotate(l.turn);ag.strokeText(l.n,0,.5);ag.fillText(l.n,0,.5);return}
    const t=ag.getTransform()
    for(const pen of ['strokeText','fillText'])l.glyphs.forEach(([x,y,a],i)=>{ag.setTransform(t);ag.translate(x-l.x,y-l.y);ag.rotate(a);ag[pen](l.letters[i],0,.5)})
  }
  function names(){
    if(!plan)return
    const k=ratio,W=canvas.width/2,H=canvas.height/2
    g.setTransform(1,0,0,1,0,0)
    for(const list of [plan.lines,plan.signs])for(const s of list){
      if(!s.sheet)continue
      const [sx,sy,w,h,ox,oy]=s.sheet,[px,py]=where(s),x=round(px*k+W+ox*k),y=round(py*k+H+oy*k)
      if(x>canvas.width||y>canvas.height||x+w<0||y+h<0)continue
      g.drawImage(atlas,sx,sy,w,h,x,y,w,h)
    }
  }
  // Where something of the plan is now, from the middle of the picture.
  const where=s=>[(planned.x+s.x/planned.c-view.x)*view.c,(planned.z+s.y/planned.c-view.z)*view.c]

  // ---------- what lives
  function way(now){
    const r=actions.live().route??null
    if(r!==route||r&&routePaths?.points!==r.points){route=r;routePaths=null}
    if(!route||!(route.points?.length>1))return
    if(!routePaths||abs(routePaths.done-(route.done??0))>1.5)routePaths={points:route.points,done:route.done??0,parts:parted(route.points,route.done).map(p=>{const q=new Path2D();p.forEach(([x,z],i)=>i?q.lineTo(x,z):q.moveTo(x,z));return q})}
    const k=view.c*ratio,px=1/view.c,wide=clamp(3.6+view.c*2.2,4,8)
    g.setTransform(k,0,0,k,canvas.width/2-view.x*k,canvas.height/2-view.z*k);g.lineJoin=g.lineCap='round'
    const [behind,ahead]=routePaths.parts
    g.lineWidth=(wide+3.2)*px;g.strokeStyle='#ffffff';g.stroke(ahead);g.stroke(behind)
    g.lineWidth=wide*px;g.strokeStyle='#a9bdd6';g.stroke(behind);g.strokeStyle='#1f74e8';g.stroke(ahead)
  }
  function wayStops(){
    if(!route)return
    const stops=route.stops?.length?route.stops:route.points?.length?[route.points.at(-1)]:[]
    stops.forEach((p,i)=>{
      const [x,y]=toPage(view,p[0],p[1]);if(x<-20||y<-40||x>view.w+20||y>view.h+20)return
      g.setTransform(ratio,0,0,ratio,x*ratio,y*ratio)
      if(i===stops.length-1){pin('#1f74e8');return}
      g.beginPath();g.arc(0,0,10,0,7);g.fillStyle='#ffffff';g.fill();g.beginPath();g.arc(0,0,8,0,7);g.fillStyle='#1f74e8';g.fill()
      g.fillStyle='#ffffff';g.font='600 11px '+FONT;g.textAlign='center';g.textBaseline='middle';g.fillText(String(i+1),0,.6)
    })
  }
  const drop=new Path2D(ICONS.pin)
  // A pin with its point on the spot.
  function pin(color,s=1.55){
    g.save();g.scale(s,s);g.translate(-12,-22.2);g.fillStyle=color;g.strokeStyle='#ffffff';g.lineWidth=1.7;g.lineJoin='round';g.stroke(drop)
    g.fill(drop,'evenodd');g.beginPath();g.arc(12,9.3,2.9,0,7);g.fillStyle='#ffffff';g.fill();g.restore()
  }
  function face(name,x,y,r,rim){
    g.setTransform(ratio,0,0,ratio,x*ratio,y*ratio)
    g.beginPath();g.arc(0,0,r+2.6,0,7);g.fillStyle=rim;g.fill();g.beginPath();g.arc(0,0,r+1,0,7);g.fillStyle='#ffffff';g.fill()
    const i=portraits[name]
    g.beginPath();g.arc(0,0,r,0,7);g.fillStyle='#f3d9b8';g.fill()
    if(i?.complete&&i.naturalWidth){g.save();g.clip();g.drawImage(i,-r,-r,2*r,2*r);g.restore()}
  }
  function alive(){
    const {cars,fleet,count,kitten,drone,players=[],friends=[],who='cat'}=actions.live(),k=ratio
    if(cars&&view.c>.11){
      const x0=view.x-view.w/2/view.c-6,x1=view.x+view.w/2/view.c+6,z0=view.z-view.h/2/view.c-6,z1=view.z+view.h/2/view.c+6
      g.setTransform(1,0,0,1,0,0)
      // From far away they are only a shimmer on the big streets.
      const s=clamp(1.2+view.c*3.4,1.5,3)*k,long=view.c>.8;g.globalAlpha=clamp(.32+view.c*1.3,.4,1)*(dressed()==='map'?1:long?.9:.6)
      for(const red of [false,true]){
        g.fillStyle=red?'#d8402f':dressed()==='map'?'#66758a':'#f3efe2'
        g.beginPath()
        for(let i=0;i<count;i++){
          const x=cars.X[i],z=cars.Z[i]
          if(!cars.ON[i]||x<x0||x>x1||z<z0||z>z1||(fleet[i].kind==='songthaew')!==red)continue
          const px=((x-view.x)*view.c+view.w/2)*k,py=((z-view.z)*view.c+view.h/2)*k
          if(!long){g.rect(px-s/2,py-s/2,s,s);continue}
          const l=2.35*view.c*k,b=1.02*view.c*k,ux=cars.HX[i],uz=cars.HZ[i]
          g.moveTo(px+ux*l-uz*b,py+uz*l+ux*b);g.lineTo(px+ux*l+uz*b,py+uz*l-ux*b);g.lineTo(px-ux*l+uz*b,py-uz*l-ux*b);g.lineTo(px-ux*l-uz*b,py-uz*l+ux*b);g.closePath()
        }
        g.fill()
      }
      g.globalAlpha=1
    }
    for(const p of players){
      const [x,y]=toPage(view,p.x,p.z);if(x<-60||y<-20||x>view.w+60||y>view.h+20)continue
      g.setTransform(k,0,0,k,x*k,y*k)
      g.beginPath();g.arc(0,0,7.5,0,7);g.fillStyle='#ffffff';g.fill();g.beginPath();g.arc(0,0,5.8,0,7);g.fillStyle=p.color;g.fill()
      if(p.name&&view.c>.2){g.font='600 11.5px '+FONT;g.textAlign='left';g.textBaseline='middle';g.lineWidth=3.2;g.lineJoin='round';g.strokeStyle='#ffffffee';g.strokeText(p.name,11,.5);g.fillStyle='#2b3440';g.fillText(p.name,11,.5)}
    }
    // Whoever walks along: the grannies, or the kitten while a granny is played.
    const rest=['sai','sri','cat'].filter(n=>n!==who)
    if(view.c>.28)friends.forEach((p,i)=>{
      const [x,y]=toPage(view,p.x,p.z),n=p.who??rest[i]
      if(portraits[n]&&x>-20&&y>-20&&x<view.w+20&&y<view.h+20)face(n,x,y,9,n==='sri'?'#a06be0':n==='sai'?'#e2609a':'#c98a3a')
    })
    if(kitten){
      const [x,y]=toPage(view,kitten.x,kitten.z),a=Math.atan2(Math.cos(kitten.yaw),Math.sin(kitten.yaw))
      g.setTransform(k,0,0,k,x*k,y*k);g.rotate(a)
      // Where whoever is played looks.
      const beam=g.createRadialGradient(0,0,10,0,0,46);beam.addColorStop(0,'#1f74e8b0');beam.addColorStop(1,'#1f74e800')
      g.beginPath();g.moveTo(0,0);g.arc(0,0,46,-.52,.52);g.closePath();g.fillStyle=beam;g.fill()
      face(who,x,y,13,'#1f74e8')
    }
    if(drone){
      const [x,y]=toPage(view,drone.x,drone.z);g.setTransform(k,0,0,k,x*k,y*k);g.rotate(PI-drone.yaw);droneMark(g,12)
    }
  }
  function glow(){
    if(!lit)return
    const k=view.c*ratio;g.setTransform(k,0,0,k,canvas.width/2-view.x*k,canvas.height/2-view.z*k);g.lineJoin=g.lineCap='round'
    g.strokeStyle='#1f74e866';g.lineWidth=max(9,14/view.c)
    g.beginPath();for(const l of streets)if(l.n===lit)l.p.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke()
  }

  // ---------- one picture
  function fit(){
    const w=canvas.clientWidth,h=canvas.clientHeight,r=min(3,devicePixelRatio||1)
    if(!w||!h)return false
    if(w!==view.w||h!==view.h||r!==ratio||canvas.width!==round(w*r)){
      ratio=r;canvas.width=round(w*r);canvas.height=round(h*r);view=inside({...view,w,h});planned=null;dirty=true
    }
    return true
  }
  function draw(now=performance.now()){
    if(!open||!fit())return false
    const dt=min(.05,max(0,(now-last)/1000));last=now
    if(flight){
      flight.t=min(1,flight.t+dt/flight.seconds);view=inside(glide(flight.from,flight.to,flight.t));movedAt=now;dirty=true
      if(flight.t>=1){view=inside({...view,...flight.to});flight=null}
    }else if(drift){
      view=inside({...view,x:view.x-drift.x*dt/view.c,z:view.z-drift.y*dt/view.c});const k=exp(-dt*4.6);drift.x*=k;drift.y*=k;movedAt=now;dirty=true
      if(hypot(drift.x,drift.y)<14)drift=null
    }
    // Between two pictures there is time for some squares: more of it while nothing moves.
    const moving=now-movedAt<90||hands.size>0
    if(tiles.waiting||ground.waiting){const t=performance.now();const most=moving?dt>.024?1:2:5;if(tiles.work(9,most)||ground.work(9,most))dirty=true;cost.squares=performance.now()-t}else cost.squares=0
    // Names keep their size while the map comes nearer; now and then, and when it rests, they are laid out anew.
    const off=planned?max(abs(planned.x-view.x),abs(planned.z-view.z))*view.c:Infinity,turned=planned?abs(log2(view.c/planned.c)):9
    if(!planned||planned.style!==dressed()||(actions.live().route?.points??null)!==routed||off>MORE*.8||turned>.004&&(now-plannedAt>(moving?150:40)||turned>.6)){name(now);dirty=true}
    if(now-livedAt>100)dirty=true
    if(!dirty)return false
    dirty=false;livedAt=now
    town();glow();way(now)
    names();alive();wayStops()
    if(spot){const [x,y]=toPage(view,...spot);g.setTransform(ratio,0,0,ratio,x*ratio,y*ratio);pin('#d2362e')}
    if(tiles.waiting||ground.waiting)dirty=true
    const n=ruler(view.c),wide=round(n*view.c)
    if(bar.dataset.n!==n+'/'+wide){bar.dataset.n=n+'/'+wide;bar.style.width=wide+'px';barText.textContent=n<1000?say.m.replace('{n}',n):say.km.replace('{n}',n/1000)}
    return true
  }
  function loop(now){if(!open||!root.isConnected)return;raf=requestAnimationFrame(loop);draw(now)}

  // ---------- moving
  const hands=new Map();let tap=null,pinch=null,speed={x:0,y:0,at:0},tapped={at:-1e9,x:0,y:0},waiting=0
  const at=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  const moved=()=>{movedAt=performance.now();dirty=true}
  canvas.onpointerdown=e=>{
    e.preventDefault();input.blur();try{canvas.setPointerCapture(e.pointerId)}catch{}
    const [x,y]=at(e);hands.set(e.pointerId,{x,y});flight=drift=null
    if(hands.size===1){tap={x,y,at:performance.now(),far:0};speed={x:0,y:0,at:performance.now()}}else{tap=null;pinch=null}
    found.hidden=true
  }
  canvas.onpointermove=e=>{
    const hand=hands.get(e.pointerId),[x,y]=at(e)
    if(!hand){if(e.pointerType==='mouse')canvas.style.cursor=hit(x,y)?'pointer':'';return}
    const dx=x-hand.x,dy=y-hand.y
    if(hands.size===1){
      if(tap)tap.far=max(tap.far,hypot(x-tap.x,y-tap.y))
      if(tap&&tap.far<6)return
      hand.x=x;hand.y=y
      const now=performance.now(),dt=max(1,now-speed.at)/1000,k=min(1,dt*16);speed={x:speed.x+(dx/dt-speed.x)*k,y:speed.y+(dy/dt-speed.y)*k,at:now}
      view=inside({...view,x:view.x-dx/view.c,z:view.z-dy/view.c})
    }else{
      hand.x=x;hand.y=y
      const [a,b]=[...hands.values()],d=hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2
      if(pinch){view=inside({...view,x:view.x-(mx-pinch.mx)/view.c,z:view.z-(my-pinch.my)/view.c});view=zoomAt(view,mx,my,d/max(12,pinch.d))}
      pinch={d,mx,my}
    }
    moved()
  }
  const up=e=>{
    const hand=hands.get(e.pointerId);if(!hand)return
    hands.delete(e.pointerId);pinch=null
    if(hands.size)return
    const now=performance.now()
    if(tap&&tap.far<6&&now-tap.at<450)touch(tap.x,tap.y,now)
    else if(now-speed.at<60&&hypot(speed.x,speed.y)>120)drift={x:clamp(speed.x,-2600,2600),y:clamp(speed.y,-2600,2600)}
    tap=null;moved()
  }
  canvas.onpointerup=up;canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(hands.delete(e.pointerId)){tap=pinch=null}}
  canvas.onwheel=e=>{
    e.preventDefault();flight=drift=null
    const [x,y]=at(e),d=e.deltaY*(e.deltaMode===1?18:1)
    view=zoomAt(view,x,y,exp(-clamp(d,-160,160)*(e.ctrlKey?.011:.0024)));moved()
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  const push=k=>{const v=flight?.to??view;fly(zoomAt({...view,...v},view.w/2,view.h/2,k),.28)}
  function fly(to,seconds=.7){drift=null;flight={from:{...view},to:inside({...view,...to}),t:0,seconds};last=performance.now();dirty=true}
  function home(){
    const {kitten,drone}=actions.live(),p=drone??kitten
    if(!p)return
    fly({x:p.x,z:p.z,c:max(view.c,.7)},.75)
  }
  const hit=(x,y)=>plan&&planned&&under(plan,x-view.w/2,y-view.h/2,matchMedia('(pointer:coarse)').matches?15:8,where)
  // A tap on a sign opens it. Two quick taps come nearer. One tap anywhere else puts a pin there.
  function touch(x,y,now){
    const s=hit(x,y)
    if(s){clearTimeout(waiting);choose(s.sign);return}
    if(now-tapped.at<320&&hypot(x-tapped.x,y-tapped.y)<34){clearTimeout(waiting);tapped.at=-1e9;fly(zoomAt(view,x,y,2.2),.3);return}
    tapped={at:now,x,y};clearTimeout(waiting)
    const w=toWorld(view,x,y);waiting=setTimeout(()=>{if(open)mark(w)},330)
  }
  root.onkeydown=e=>{
    if(e.target===input)return
    const step=140,k={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.code]
    if(k){e.preventDefault();fly({x:view.x+k[0]/view.c,z:view.z+k[1]/view.c},.2)}
    else if(e.key==='+'||e.key==='=')push(1.9);else if(e.key==='-')push(1/1.9)
  }

  // ---------- the card of a place
  const metres=(x,z)=>{const p=actions.live().kitten;return p?far(hypot(p.x-x,p.z-z),words.near):''}
  function show({icon,ink:color,title,sub,line,go,label}){
    card.replaceChildren();card.hidden=false
    const mark=element('span',card,'mark');mark.innerHTML=svg(icon,22);mark.style.background=color
    const text=element('div',card,'text');element('h3',text,'',title);if(sub)element('small',text,'',sub);element('p',text,'',line)
    const shut=element('button',card,'shut');shut.type='button';shut.innerHTML=svg('close',17);shut.title=say.shut;shut.setAttribute('aria-label',say.shut);shut.onclick=forget
    if(go){const b=element('button',card,'go',label);b.type='button';b.onclick=go}
    root.classList.add('told')
  }
  function forget(){chosen=spot=lit=null;card.hidden=true;root.classList.remove('told');planned=null;dirty=true}
  function choose(s){
    chosen=s;spot=null;lit=null;planned=null;dirty=true
    const p=s.zone?.p,kind=say.kinds[s.kind]??say.kinds.place,id=s.place?.id??s.zone?.id
    const by=s.place&&actions.place?()=>actions.place(id):s.zone&&actions.place&&!s.place?()=>actions.place(id):actions.spot?()=>actions.spot(s.x,s.z):null
    show({icon:s.zone?'temple':s.kind,ink:s.kind==='truck'?'#d8402f':(KINDS[s.kind]??KINDS.place).ink,title:s.n,sub:s.e,
      line:[kind,metres(s.x,s.z),p?.root?say.lanterns.replace('{n}',p.count??0):''].filter(Boolean).join('  ·  '),go:by,label:say.go})
    reveal(s.x,s.z)
  }
  function mark([x,z]){
    if(x<BOUNDS[0]||x>BOUNDS[2]||z<BOUNDS[1]||z>BOUNDS[3])return
    chosen=lit=null;spot=[x,z];planned=null;dirty=true
    const street=streetAt(geo,x,z,60)
    show({icon:'pin',ink:'#d2362e',title:say.pin,sub:street?say.by.replace('{n}',street):'',line:metres(x,z),go:actions.spot&&(()=>actions.spot(x,z)),label:say.go_spot})
    reveal(x,z)
  }
  // The card hides the lower part of the picture: what was chosen comes up above it.
  function reveal(x,z){
    if(flight)return
    const [px,py]=toPage(view,x,z),low=view.w<620?card.offsetHeight+70:60,left=view.w<620?40:card.offsetWidth+60
    const dx=px<left&&py>view.h-card.offsetHeight-60?px-left:px>view.w-70?px-view.w+90:px<40?px-60:0,dy=py>view.h-low?py-view.h+low:py<100?py-120:0
    if(dx||dy)fly({x:view.x+dx/view.c,z:view.z+dy/view.c},.35)
  }

  // ---------- search
  let rows=[]
  function look(){
    const q=input.value.trim();clear.hidden=!input.value
    if(!q){
      rows=marks.filter(s=>s.main).map(s=>({n:s.n,e:s.e,sign:s,x:s.x,z:s.z,kind:s.kind}))
      const p=actions.live().kitten;if(p)rows.sort((a,b)=>hypot(a.x-p.x,a.z-p.z)-hypot(b.x-p.x,b.z-p.z))
    }else rows=find(q,14)
    found.replaceChildren();found.hidden=false
    if(!rows.length){element('p',found,'none',say.none);return}
    for(const r of rows){
      const b=element('button',found);b.type='button'
      const m=element('span',b,'mark');m.innerHTML=svg(r.sign?.zone?'temple':r.kind,16);m.style.background=(KINDS[r.kind]??KINDS.place).ink
      const t=element('span',b,'text');element('b',t,'',r.n);if(r.e)element('small',t,'',r.e)
      element('i',b,'',metres(r.x,r.z));b.onclick=()=>pick(r)
    }
  }
  function pick(r){
    found.hidden=true;input.value='';clear.hidden=true;input.blur()
    if(r.sign){const c=max(view.c,r.sign.town?.45:max(.75,r.sign.from*1.3));fly({x:r.x,z:r.z,c:r.sign.town?.45:min(c,1.6)});if(r.sign.town)return;choose(r.sign);return}
    const l=r.street,c=clamp(min(view.w/(l.x1-l.x0+60),view.h/(l.z1-l.z0+60))*.62,.2,1.9)
    chosen=null;spot=[r.x,r.z];lit=l.n;fly({x:(l.x0+l.x1)/2,z:(l.z0+l.z1)/2,c})
    show({icon:'street',ink:'#6b6357',title:l.n,sub:r.e,line:[say.kinds[r.kind],metres(r.x,r.z)].filter(Boolean).join('  ·  '),go:actions.spot&&(()=>actions.spot(r.x,r.z)),label:say.go_spot})
  }
  input.oninput=look;input.onfocus=look
  input.onkeydown=e=>{
    if(e.code==='Escape'){if(!found.hidden){e.preventDefault();e.stopPropagation();found.hidden=true;input.value='';clear.hidden=true;input.blur()}return}
    if(e.code==='Enter'&&rows[0]){e.preventDefault();pick(rows[0])}
    if(e.code==='ArrowDown'&&found.firstElementChild?.focus){e.preventDefault();found.firstElementChild.focus()}
    e.stopPropagation()
  }
  found.onkeydown=e=>{
    const n=e.code==='ArrowDown'?document.activeElement?.nextElementSibling:e.code==='ArrowUp'?document.activeElement?.previousElementSibling??input:null
    if(n){e.preventDefault();e.stopPropagation();n.focus()}
  }
  clear.onclick=e=>{e.preventDefault();input.value='';input.focus();look()}

  // ---------- map, picture from above, or both
  function dress(name){
    style=name;planned=null;dirty=true
    for(const n of STYLES)looksOf[n].setAttribute('aria-pressed',String(n===name))
    creditLine.textContent=credit;if(name!=='map'&&picture&&!credit.toLowerCase().includes(picture.credit.toLowerCase()))element('span',creditLine,'',picture.credit)
    if(name==='map'||picture)return Promise.resolve()
    looksOf[name].classList.add('busy')
    return loading??=load().then(p=>{picture=p;dress(style)},e=>{console.warn('picture from above',e);loading=null;dress('map')}).finally(()=>{for(const n of STYLES)looksOf[n].classList.remove('busy')})
  }
  async function load(){
    const about=await (await fetch('./city/satellite.json')).json(),image=new Image()
    image.src='./city/satellite.jpg';await image.decode()
    const back=about.west&&new Image();if(back){back.src='./city/'+about.west.file;await back.decode()}
    return {...photo(image,about.box,back&&{image:back,box:about.west.box}),credit:about.credit}
  }

  return {
    root,draw,actions,cost,dress,choose,mark,forget,fly,
    get view(){return view},get plan(){return plan},get style(){return style},get picture(){return picture},get signs(){return marks},get streets(){return streets},get waiting(){return tiles.waiting+ground.waiting},
    find:q=>find(q),pick,home,tiles,ground,inkOf:ink,
    open(parent){
      parent.append(root);open=true;prepare();forget();found.hidden=true;input.value='';clear.hidden=true
      const {kitten,drone,route:led}=actions.live(),p=drone??kitten??{x:0,z:0},first=view.w<=1
      if(fit()){view=inside({...view,x:p.x,z:p.z,c:first?view.w<620?.46:.62:view.c});if(led?.points?.length>1)view=inside(frameOf(led.points,view))}
      flight=drift=null;planned=null;dirty=true;last=performance.now();dress(style)
      document.fonts?.load('600 14px Kanit').then(()=>{if(!fonts){fonts=true;widths.clear();forgetWidths()}planned=null;dirty=true}).catch(()=>{})
      cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);draw()
    },
    close(){
      if(!open)return
      open=false;cancelAnimationFrame(raf);clearTimeout(waiting);hands.clear()
      // A closed map gives back most of its memory.
      tiles.trim(20);ground.trim(12);atlas.width=atlas.height=1;planned=null
    }
  }
}
