import {tidy} from './route.js'

// The words of the guide: the list of places with metres and minutes, the card of a place with "walk" and "drive", the tours, the bar
// that says where it turns next, and the caption under a sight.
const GROUPS=[['tour',null],['sights',['monument','museum','market','park']],['walls',['gate','corner']],['temples',['temple']],['stations',['flood','dust']],['far',['bridge','mountain','dream','airport']],['bearings',['school','hospital','civic']]]
export const minutes=seconds=>Math.max(1,Math.round(seconds/60))
// Metres as somebody on a street says them.
export const metres=(m,words)=>m<1000?words.m.replace('{n}',m<100?Math.max(5,Math.round(m/5)*5):Math.round(m/10)*10):words.km.replace('{n}',(m/1000).toFixed(1))
export function groups(places){
  const out=[];for(const [name,kinds] of GROUPS)if(kinds){const list=places.filter(p=>kinds.includes(p.kind));if(list.length)out.push({name,list})}
  return out
}
// What the bar says: turn = {kind,name,metres} of guide.js.
export function sentence(turn,goal,words){
  if(!turn)return ''
  const far=metres(turn.metres,words)
  if(turn.kind==='end')return turn.metres<12?words.almost.replace('{p}',goal):words.straight.replace('{m}',far).replace('{p}',goal)
  const what=words.turns[turn.kind]+(turn.name?words[turn.kind==='on'?'follow':'into'].replace('{s}',tidy(turn.name)):'')
  return turn.metres<18?what:words.ahead.replace('{m}',far)+' '+what
}
const ARROWS={left:'M18 20v-7a4 4 0 0 0-4-4H5M9 4.5L4.5 9 9 13.5',right:'M6 20v-7a4 4 0 0 1 4-4h9M15 4.5L19.5 9 15 13.5',bear_left:'M16 20v-6L7 5M7 11V5h6',bear_right:'M8 20v-6l9-9M17 11V5h-6',
  round:'M17 20V9a5 5 0 0 0-10 0v7M3.5 12.5L7 16l3.5-3.5',on:'M12 20V5M6.5 10.5L12 5l5.5 5.5',end:'M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21M14.3 9.7a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 1 1 4.6 0'}

// tools: {panel,open,close,button,element,icon} of panels.js. ask: what the game knows and does, see main.js.
export function guideView(words,ask,tools,touchscreen,captions){
  const {panel,open,close,button,element,icon}=tools,w=words.guide,$=id=>document.getElementById(id)
  const line=(parent,text,far)=>{const b=button(parent,'',null);element('span',b,text);element('small',b,far??'');return b}
  const told=(t,how)=>t?w[how].replace('{m}',metres(t.metres,w)).replace('{n}',minutes(t.seconds)):''
  function list(){
    if(!open('guide',words.keys.guide.split(/\s{2,}/)[0]))return
    const {places,tours,far,state}=ask()
    if(state?.name){
      const row=element('div',panel,'','way');element('p',row,(state.paused?w.waits:w.under_way).replace('{p}',state.name))
      if(state.paused)button(row,w.go_on,()=>{close();ask().resume()})
      button(row,w.stop,()=>{close();ask().stop()})
    }
    element('h3',panel,w.tours)
    const trips=element('div',panel,'','trips')
    for(const t of tours){const b=button(trips,'',()=>{close();ask().tour(t.id)});element('b',b,t.n);element('small',b,t.what)}
    const all=element('div',panel,'','spots')
    for(const {name,list} of groups(places)){
      element('h3',all,w.groups[name]);const box=element('div',all,'','stops')
      const rows=list.map(p=>({p,...far(p)})).sort((a,b)=>(a.walk?.metres??1e9)-(b.walk?.metres??1e9))
      for(const {p,walk,car} of rows){const b=line(box,p.n,[walk&&walk.metres<6000?told(walk,'by_foot'):'',told(car,'by_car')].filter(Boolean).join(' · '));b.onclick=()=>card(p)}
    }
    panel.scrollTop=0
  }
  // One place: what it is, and how to get there.
  function card(p){
    close();if(!open('place',p.n))return
    const {far,seated,inCar}=ask(),{walk,car}=far(p)
    if(p.en)element('p',panel,p.en,'en')
    if(p.fact){element('p',panel,p.fact);if(p.src)element('small',panel,w.source+' '+source(p.src),'source')}
    const ways=element('div',panel,'','ways'),go=how=>()=>{close();ask().go(p,how)}
    const one=(how,title,picture,text,note)=>{const b=button(ways,'',go(how));icon(b,picture,title);element('b',b,title);element('span',b,text);if(note)element('small',b,note);return b}
    if(!seated)one('walk',w.walk,'paw',walk?told(walk,'plain'):w.no_way).disabled=!walk
    one('car',w.car,seated&&inCar!=='tuktuk'?'wheel':'tuktuk',car?told(car,'plain'):w.no_way,seated?w.this_car:w.fetched).disabled=!car
    const foot=element('div',panel,'','foot');button(foot,w.back,()=>{close();list()})
  }
  // The bar in the picture. state: {name, turn, left:{metres,seconds}, paused, pace, tour:{i,n}, wheels} or null.
  const bar=$('guide'),text=element('b',bar),sub=element('small',bar),row=element('i',bar),arrow=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path')
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2.1','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))arrow.setAttribute(k,v)
  arrow.append(path);bar.prepend(arrow)
  const small=(title,action,key='')=>{const b=button(row,title,action);if(key)b.dataset.key=key;return b}
  const faster=small('',()=>ask().faster(),'K'),on=small(w.go_on,()=>ask().resume(),'J'),skip=small(w.next,()=>ask().skip()),there=small(words.ride_skip,()=>ask().arrive()),stop=small('×',()=>ask().stop());stop.setAttribute('aria-label',w.stop);stop.className='stop'
  const was={};const set=(k,v,fn)=>{if(was[k]!==v){was[k]=v;fn(v)}}
  function show(state){
    set('on',Boolean(state),v=>{bar.hidden=!v;document.body.classList.toggle('guided',v)})
    if(!state)return
    const {turn,left,paused,pace,tour,name}=state
    set('d',ARROWS[state.showing?'end':turn?.kind]??ARROWS.end,v=>path.setAttribute('d',v))
    set('text',paused&&!turn?w.waits.replace('{p}',name):state.showing?w.here.replace('{p}',name):state.waiting?w[state.waiting]:sentence(turn,name,w),v=>text.textContent=v)
    set('sub',[paused?w.you_lead:'',tour?w.stop_of.replace('{i}',tour.i).replace('{n}',tour.n)+(state.showing||paused?'':' '+name):state.roam&&!state.showing&&!paused?w.to.replace('{p}',name):'',left&&!state.showing?w.left.replace('{m}',metres(left.metres,w)).replace('{n}',minutes(left.seconds)):''].filter(Boolean).join('  ·  '),v=>sub.textContent=v)
    set('pace',pace,v=>{faster.textContent=w.pace.replace('{n}',v);faster.classList.toggle('on',v>1);faster.title=w.faster})
    set('paused',paused?2:state.showing?1:0,v=>{on.hidden=v<2;faster.hidden=v>0});set('tour',Boolean(tour||state.roam),v=>skip.hidden=!v);set('far',!paused&&!state.showing&&(left?.metres??0)>1500,v=>there.hidden=!v)
  }
  // Under a sight: who speaks, and one sentence that is true.
  function caption(p,face='sai'){
    captions.hidden=!p;if(!p)return
    captions.replaceChildren();const img=element('img',captions);img.src='./game/faces/'+face+'.webp';img.alt=''
    const box=element('div',captions);element('b',box,p.n);if(p.fact)element('p',box,p.fact);if(p.src)element('small',box,w.source+' '+source(p.src))
  }
  return {list,card,show,caption}
}
// Where a fact comes from, short enough for one line.
export function source(url){
  const host=url.replace(/^https?:\/\/(www\.)?/,'').split('/')[0]
  return /wikipedia\.org$/.test(host)?'วิกิพีเดีย':host
}
