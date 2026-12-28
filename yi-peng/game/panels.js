import {albumView} from './album.js'
import {cityMap} from './citymap.js'
import {mainAction,meant,thumbPad} from './pads.js'
import {guideView} from './guide-panel.js'
const $=id=>document.getElementById(id)
function element(tag,parent,text='',cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  parent.append(el)
  return el
}
function button(parent,title,action){
  const b=element('button',parent,title)
  b.onclick=action
  return b
}
// On a site without a game server nobody else can be met: there no button leads to them. pages.py sets the mark.
const alone=globalThis.document?.documentElement?.dataset?.alone!==undefined,here=name=>!alone||name!=='friends'
const toolsOrder=['guide','map','who','drone','tuktuk','friends','album','photo','time','sound','help'].filter(here),ROLES=['cat','sai','sri','drone','tuktuk']
const paths={
  move:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  use:'M3 6h14l4 6v5H3zM3 12h18M16 6v6M9 17a2 2 0 1 1-4 0M19 17a2 2 0 1 1-4 0',
  album:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9l4 1M5 13l4 1M15 10l4-1M15 14l4-1',
  lantern:'M8 3h8v2H8zM7 5h10q4 6 0 12H7Q3 11 7 5M9 5q-2 6 0 12M15 5q2 6 0 12M8 17h8v2H8zM12 19v3',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  photo:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  time:'M21 14A9 9 0 0 1 10 3a9.1 9.1 0 1 0 11 11z',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M16 15l6-6',
  drone:'M6 6l4 4M18 6l-4 4M6 18l4-4M18 18l-4-4M10 10h4v4h-4zM8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1M12 17v.1',
  guide:'M12 21.5s-6.8-6.4-6.8-11.7a6.8 6.8 0 1 1 13.6 0c0 5.3-6.8 11.7-6.8 11.7M8.8 10.2l2.4 2.4 4.2-4.8',
  tuktuk:'M3 17.5V9.5h9l5.5 5h3.5v3M3 9.5q4.5-2.5 9 0M9 17.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 17.5h7M5.5 7V3.5M9.5 7V2',
  wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M14.6 12a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 1 1 5.2 0M2.4 10.4h7.4M14.2 10.4h7.4M12 14.6v7.2',
  horn:'M3 10v4h4l8 4V6l-8 4zM18 9q2 3 0 6M20.5 6.5q4 5.5 0 11',
  brake:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 8.5v4.5M12 15.8v.1M2.6 8a10.5 10.5 0 0 0 0 8M21.4 8a10.5 10.5 0 0 1 0 8',
  jump:'M4 13l8-8 8 8M12 6v14',down:'M4 11l8 8 8-8M12 18V4',
  run:'M3 6l6 6-6 6M12 6l6 6-6 6',
  dash:'M13 2L5 13h6l-1 9 9-12h-6z',
  getin:'M12 1.8v6.4M9 5.4l3 3 3-3M3 18.6v-3.2l2.2-.9 2-3.4h8.6l2.6 3.4 2.6.8v3.3h-1.5M9 18.6h6.2M8.9 18.8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 1 1 3.8 0M19.2 18.8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 1 1 3.8 0',
  getoff:'M12 8.6V2.2M9 5l3-3 3 3M3 18.6v-3.2l2.2-.9 2-3.4h8.6l2.6 3.4 2.6.8v3.3h-1.5M9 18.6h6.2M8.9 18.8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 1 1 3.8 0M19.2 18.8a1.9 1.9 0 1 1-3.8 0 1.9 1.9 0 1 1 3.8 0',
  boat:'M2.5 14.5h19l-3.2 5H6.2zM11.5 14.5V3.5l6.8 8.2h-6.8M2.5 21.8q2.4-1.6 4.8 0t4.7 0 4.8 0 4.7 0',
  plane:'M12 2.2c1 0 1.7 1.3 1.7 3.1v4l7.5 4.4v2.1l-7.5-2.4v4.2l2.3 1.8v1.7L12 20l-4 1.1v-1.7l2.3-1.8v-4.2l-7.5 2.4v-2.1l7.5-4.4v-4c0-1.8.7-3.1 1.7-3.1z',
  pause:'M8.5 5v14M15.5 5v14',
  call:'M4 10v4M8 7v10M12 3.5v17M16 7v10M20 10v4',
  high:'M3 8q9-7.5 18 0-9 7.5-18 0M12 15.5v5M9.5 18l2.5 2.5 2.5-2.5M14.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  behind:'M1.5 12q5.5-6.5 11 0-5.5 6.5-11 0M16 12h6M19.5 9.5l2.5 2.5-2.5 2.5M8.8 12a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0',
  who:'M9 11a3.6 3.6 0 1 1 0-7.2A3.6 3.6 0 1 1 9 11M2 20q0-6.5 7-6.5 3.4 0 5.2 1.7M15 17.5h7M19.5 15l2.5 2.5-2.5 2.5M16 4.4a3.5 3.5 0 0 1 0 6.2',
  friends:'M8 11a3.3 3.3 0 1 1 0-6.6A3.3 3.3 0 1 1 8 11M1.8 19.5q0-6 6.2-6t6.2 6M16.5 11.3a2.9 2.9 0 1 1 0-5.8 2.9 2.9 0 1 1 0 5.8M17 13.9q5.2 0 5.2 5.2',
  tap:'M9 11.5V5a1.8 1.8 0 0 1 3.6 0v6l5.2 1.2q2 .6 1.7 2.6l-.9 4q-.5 2.2-2.8 2.2h-3.3q-1.5 0-2.5-1.2L5.6 15q-.9-1.3.3-2.2 1.1-.8 2.2.2zM6 6.5a4.9 4.9 0 0 1 9.6-1.6',
  look:'M2 12q10-13 20 0-10 13-20 0M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  zoom:'M4 4l6 6M10 5v5H5M20 20l-6-6M14 19v-5h5',
  full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  paw:'M12 12c-3 0-5.4 3-5.4 5.4 0 2 1.7 2.9 3.2 2.3q2.2-.9 4.4 0c1.5.6 3.2-.3 3.2-2.3C17.4 15 15 12 12 12zM5.9 11.9a1.7 2.2 0 1 1 .1 0M18.1 11.9a1.7 2.2 0 1 0-.1 0M9.3 7.8a1.7 2.3 0 1 1 .1 0M14.7 7.8a1.7 2.3 0 1 0-.1 0'
}
// caption: a word under the picture, for the buttons of the right thumb.
function icon(b,name,title,caption=''){
  b.title=title;b.setAttribute('aria-label',title)
  b.innerHTML='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
  if(caption)element('small',b,caption)
}
// The published labels separate each action and its shortcut by two spaces.
// The action itself can contain a space, as in the ride/dismount control.
export function controlLabels(words,book,touch){
  const labels={...words.keys,album:book.key}
  if(touch)for(const name in labels)labels[name]=labels[name].split(/\s{2,}/)[0]
  return labels
}

export function panels(words,places,city,kitten,actions,book){
  const touchscreen=matchMedia('(pointer:coarse), (any-pointer:coarse)').matches
  document.body.classList.toggle('touch',touchscreen)
  const labels={...controlLabels(words,book,touchscreen),...touchscreen?words.touch:{}}
  const panel=$('panel'),tools=$('tools'),buttons={}
  let atlas=null
  function close(){if(panel.open)panel.close()}
  // The browser tells of it a moment later: by then the map may be open again.
  panel.addEventListener('close',()=>{if(!panel.open||panel.dataset.page!=='map')atlas?.close()})
  function open(name,title){
    if(panel.open && panel.dataset.page===name){close();return false}
    close()
    panel.replaceChildren()
    panel.dataset.page=name
    const header=element('header',panel)
    element('h2',header,title)
    const dismiss=button(header,'×',close)
    dismiss.setAttribute('aria-label',words.photo.back)
    panel.showModal()
    return true
  }
  function credit(parent=panel){
    const line=element('small',parent,'','credit'),link=element('a',line,words.credit_link)
    line.prepend(words.credit+' · ')
    link.href='./city/NOTICE.md';link.target='_blank';link.rel='license noopener'
    return line
  }
  const cards=albumView(places,words,book,{panel,open,button,element,icon}),guided=guideView(words,()=>actions.guide(),{panel,open,close,button,element,icon},touchscreen,$('caption'))
  function help(){
    if(!open('help',labels.help))return
    const grid=element('div',panel,'',touchscreen?'keys gestures':'keys')
    const names=touchscreen?['move','run','look','focus','zoom','tap','act','dash','call','view','who','drive',...toolsOrder.filter(name=>name!=='who')]:Object.keys(labels).filter(here)
    for(const name of names){
      const row=element('span',grid)
      if(touchscreen)icon(row,{view:'high',focus:'behind',drive:'wheel',act:'jump'}[name]??name,labels[name])
      row.append(labels[name])
    }
    if(!touchscreen){
      // How fast the view follows the mouse, and which way is up, is a matter of the hand.
      const row=element('div',panel,'','mouse'),speed=element('input',element('label',row,words.mouse.speed)),flip=element('input',element('label',row,words.mouse.flip))
      Object.assign(speed,{type:'range',min:.3,max:2.4,step:.05,value:actions.mouse.speed});speed.oninput=()=>actions.mouse.set({speed:+speed.value})
      Object.assign(flip,{type:'checkbox',checked:actions.mouse.flip});flip.onchange=()=>actions.mouse.set({flip:flip.checked})
    }
    element('h3',panel,words.truth_title)
    for(const k of ['truth_real','truth_drawn','truth_dream'])element('p',panel,words[k])
    if(touchscreen&&document.fullscreenEnabled)button(panel,words.touch.full,()=>{
      close()
      if(document.fullscreenElement)document.exitFullscreen()
      else document.documentElement.requestFullscreen().catch(console.warn)
    })
    credit()
  }
  // Who else is walking in the city tonight.
  function friends(){if(!alone&&open('online',words.online.title))actions.online.page(panel)}
  // The city as a map for the pocket: citymap.js. It is made when somebody asks for it the first time.
  function map(){
    if(!open('map',words.map.title))return
    atlas??=cityMap({...actions.atlas,places,words,actions,credit:words.credit})
    atlas.open(panel)
  }
  function ride(origin){
    if(!open('ride',words.ride_where))return
    const list=element('div',panel,'','stops')
    for(const p of places)if(p!==origin){
      const b=button(list,words.places[p.id],()=>{close();actions.travel(origin,p)})
      element('small',b,p.root?p.count+' / 5':words.coming)
    }
  }
  // On a phone the guide waits under the small map, where its directions appear later.
  icon($('take'),'guide',labels.guide);element('b',$('take'),words.guide.go);$('take').onclick=()=>actions.key('guide')
  // In a car: one broad button gives the wheel to the other driver.
  const seat=button($('pilot'),'',()=>actions.pilot())
  $('pilot').setAttribute('aria-label',labels.pilot);seat.dataset.key='T'
  // who: 'self', 'auto', 'driver' (the one it belongs to), or null when there is nothing to choose.
  function pilot(who){
    if(!changed('pilot',who))return
    $('pilot').hidden=!who
    if(who){const next=who==='auto'?'self':'auto';icon(seat,next==='self'?'wheel':'guide',words.pilot[next]);element('b',seat,words.pilot[next])}
  }
  // On a phone the small map opens the big one, and a row of faces says who is played, the drone among them.
  for(const name of touchscreen?toolsOrder.filter(name=>!['guide','map','who','drone','tuktuk'].includes(name)):toolsOrder){
    const b=button(tools,'',()=>actions.key(name))
    icon(b,name,labels[name])
    // While the game has the mouse, the pictures show their keys.
    b.dataset.key=labels[name].split(/\s{2,}/)[1]??''
    buttons[name]=b
  }
  const setAudio=enabled=>icon(buttons.sound,enabled?'sound':'mute',labels.sound)
  credit($('play'))
  const action=$('action')
  action.onclick=()=>actions.key('use')
  // How to press it without the arrow of the mouse.
  action.dataset.key='E'
  action.dataset.click=words.mouse.click
  function prompt(label){
    if(label && action.textContent!==label) action.textContent=label
    action.hidden=!label
  }
  const stick=thumbPad($('left'),$('stick'),{onRun:on=>{if(on)navigator.vibrate?.(10)}})
  icon($('stick').firstElementChild,'paw',labels.move)
  const down={jump:false,lower:false,dash:false,act:false}
  const touch={get x(){return stick.x},get z(){return stick.y},get power(){return stick.power},get run(){return stick.run},
    get jump(){return down.jump||down.act},get lower(){return down.lower},get dash(){return down.dash}}
  // A button of the right thumb answers when it is touched, not when it is let go. A finger that slides on from it turns the view, as anywhere on the picture.
  function thumb(el,press,let_go){
    let at=null,far=0
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);at=[e.clientX,e.clientY];far=0;press()}
    el.onpointermove=e=>{
      if(!at)return
      const dx=e.clientX-at[0],dy=e.clientY-at[1];at=[e.clientX,e.clientY];far+=Math.hypot(dx,dy)
      if(far>16)actions.look(dx,dy)
    }
    el.onlostpointercapture=()=>{at=null;let_go?.()}
    // From a keyboard, or read out by the phone.
    el.onclick=e=>{if(!e.detail){press();let_go?.()}}
  }
  for(const [name,picture,caption] of [['jump','jump'],['lower','down','down'],['dash','dash']]){
    const el=$(name)
    icon(el,picture,labels[name]??words.drone.down,words.caps[caption??name])
    thumb(el,()=>{down[name]=true},()=>{down[name]=false})
  }
  // The big one: its picture for everything that E does, by the words of the prompt, and a shorter word where the prompt is long.
  const DOES=new Map([[words.ride,['getin']],[words.hop,['getin',words.act.hop]],[words.ride_off,['getoff']],[words.ride_skip,['run']],[words.drive.board,['boat']],[words.drive.fly,['plane',words.act.fly]],
    [words.drive.halting,['brake']],[words.drive.ashore,['getoff']],[words.drive.land,['down']],[words.drive.off,['getoff']],[words.drone.free,['drone']],[words.drone.follow,['drone',words.act.follow]]])
  const ALONE={jump:'jump',home:'drone',save:'photo',pause:'pause'}
  const big=$('act');let now={does:null,word:null},before=null,since=0
  const exit=$('ride-exit')
  icon(exit,'getoff',words.ride_off,words.ride_off)
  thumb(exit,()=>actions.key('ride-exit'))
  function act(here){
    if(!touchscreen)return
    const playing=here.ride&&here.led&&!here.drone&&!here.photo
    document.body.classList.toggle('playing-tune',playing)
    exit.hidden=!playing
    if(changed('ride-hop',playing)){
      const floats=here.kind==='tuktuk'||here.kind==='plane'
      icon($('jump'),playing?'jump':here.kind&&!floats?'brake':'jump',labels.jump,playing?words.act.jump:here.kind?floats?words.caps.up:words.caps.brake:words.caps.jump)
    }
    const does=mainAction(here),word=does==='use'?here.word:null
    // Another button for the jump as long as the big one gets on something.
    $('touch').classList.toggle('near',does==='use'&&!here.ride&&!here.drone)
    if(does===now.does&&word===now.word)return
    before=now;now={does,word};since=performance.now()
    big.hidden=!does;big.dataset.does=does
    const [picture,short]=word?DOES.get(word)??['getin']:[ALONE[does]]
    if(does)icon(big,picture,word??words.act[does],short??word??words.act[does])
  }
  thumb(big,()=>{
    const does=meant(now,before,performance.now()-since)
    if(does)navigator.vibrate?.(8)
    if(does==='jump')down.act=true
    else if(does==='use'||does==='pause')actions.key('use')
    else if(does==='home')actions.key('drone')
    else if(does==='save')actions.save()
  },()=>{down.act=false})
  element('small',$('jump'),words.caps.up,'up')
  icon($('call'),'call',labels.call,words.caps.call)
  thumb($('call'),()=>actions.key('call'))
  $('view').onclick=()=>actions.key('view')
  const faces={}
  for(const name of ROLES){
    const b=faces[name]=button($('who'),'',()=>actions.key(name))
    if(name==='drone'||name==='tuktuk')icon(b,name,labels[name])
    else{
      b.style.backgroundImage='url(./game/faces/'+name+'.webp)'
      b.title=words.names[['sai','sri','cat'].indexOf(name)];b.setAttribute('aria-label',b.title)
    }
  }
  // Which face is lit, what still rests, and which way of looking the button leads to.
  const state={}
  function changed(key,value){return state[key]!==value&&(state[key]=value,true)}
  function rest(el,left){
    left=Math.max(0,Math.min(1,left||0))
    if(!changed(el.id,left))return
    el.style.setProperty('--rest',left.toFixed(3));el.classList.toggle('resting',left>0)
  }
  function crew(name,{view,dash,call}){
    if(changed('who',name))for(const n of ROLES)faces[n].setAttribute('aria-pressed',String(n===name))
    if(!touchscreen)return
    if(changed('view',view))icon($('view'),view?'behind':'high',view?words.view.behind:words.view.high,view?words.caps.behind:words.caps.high)
    rest($('dash'),dash);rest($('call'),call)
  }
  $('stick-hint').textContent=words.touch.walk_hint
  $('look-hint').textContent=words.touch.look_hint
  // The words under the pads go once the player has used them.
  function hints(seconds,turned){
    $('stick-hint').classList.toggle('known',stick.used>1||seconds>25)
    $('look-hint').classList.toggle('known',turned||seconds>25)
  }
  function photo(){
    const bar=$('photo')
    bar.replaceChildren()
    bar.hidden=false
    const slider=(name,min,max,value,change)=>{
      const label=element('label',bar,name)
      const input=element('input',label)
      Object.assign(input,{type:'range',min,max,value,step:.01})
      input.oninput=()=>change(+input.value)
    }
    slider(words.photo.zoom,16,88,54,actions.zoom)
    slider(words.photo.tilt,-.78,.78,0,actions.roll)
    slider(labels.time,0,3,actions.hour(),actions.time)
    button(bar,words.photo.save,actions.save)
    button(bar,words.photo.back,()=>actions.key('photo'))
    bar.onclick=e=>e.stopPropagation()
  }
  // While the drone flies, the jump button takes it up, the one below it brings it down, and the left pad flies.
  function fly(on){
    buttons.drone?.classList.toggle('on',on)
    document.body.classList.toggle('flying',on)
    if(!changed('air',on))return
    icon($('stick').firstElementChild,on?'drone':'paw',labels.move)
    $('stick-hint').textContent=on?words.touch.fly_hint:words.touch.walk_hint
  }
  // With a wheel in hand the left pad drives, the jump button is the hand brake, the dash the leap and the one that calls is the horn. The lanterns
  // of the tuk-tuk go up and down like the drone.
  function wheel(kind){
    if(!changed('wheel',kind))return
    const {classList}=document.body,floats=kind==='tuktuk'||kind==='plane'
    classList.toggle('driving',Boolean(kind));classList.toggle('floating',floats);classList.toggle('sailing',kind==='boat')
    if(!touchscreen)return
    icon($('stick').firstElementChild,kind?'wheel':'paw',labels.move)
    $('stick-hint').textContent=kind?words.touch.drive_hint:words.touch.walk_hint
    icon($('jump'),kind&&!floats?'brake':'jump',labels.jump,kind?floats?words.caps.up:words.caps.brake:words.caps.jump)
    if(!kind)element('small',$('jump'),words.caps.up,'up')
    icon($('call'),kind?'horn':'call',labels.call,kind?kind==='boat'?words.caps.bell:words.caps.horn:words.caps.call)
    // The dash of the kitten is the leap of a car.
    icon($('dash'),kind?'jump':'dash',labels.dash,kind?words.caps.hop:words.caps.dash)
  }
  // The map draws itself as long as the page shows pictures. This is for a page that is told when to draw.
  function tick(now){if(panel.open&&panel.dataset.page==='map')atlas?.draw(now)}
  $('mini').onclick=()=>actions.key('map')
  $('mini').setAttribute('aria-label',labels.map)
  return {guide:guided,map,help,friends,close,ride,photo,prompt,act,crew,setAudio,touch,hints,cards,fly,wheel,pilot,tick,album:cards.album,get open(){return panel.open},
    // The map hides the town: nothing behind it has to be drawn.
    get covers(){return panel.open&&panel.dataset.page==='map'},get atlas(){return atlas}}
}
