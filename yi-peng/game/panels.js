import {albumView} from './album.js'
import {droneMark,kittenMark,lanternMark} from './minimap.js'
import {sweep,thumbPad} from './pads.js'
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
const toolsOrder=['map','who','drone','tuktuk','friends','album','photo','time','sound','help'].filter(here),ROLES=['cat','sai','sri','drone','tuktuk']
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
  tuktuk:'M3 17.5V9.5h9l5.5 5h3.5v3M3 9.5q4.5-2.5 9 0M9 17.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 17.5h7M5.5 7V3.5M9.5 7V2',
  wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M14.6 12a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 1 1 5.2 0M2.4 10.4h7.4M14.2 10.4h7.4M12 14.6v7.2',
  horn:'M3 10v4h4l8 4V6l-8 4zM18 9q2 3 0 6M20.5 6.5q4 5.5 0 11',
  brake:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 8.5v4.5M12 15.8v.1M2.6 8a10.5 10.5 0 0 0 0 8M21.4 8a10.5 10.5 0 0 1 0 8',
  jump:'M4 13l8-8 8 8M12 6v14',down:'M4 11l8 8 8-8M12 18V4',
  run:'M3 6l6 6-6 6M12 6l6 6-6 6',
  dash:'M13 2L5 13h6l-1 9 9-12h-6z',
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
// The whole city. The upper layer is alive: every car of the game, the kitten and its drone, where they are now.
function mapView(parent,city,places,words,live){
  const box=element('div',parent,'','mapbox'),map=element('canvas',box,'','map'),over=element('canvas',box,'','map live')
  map.width=over.width=1296;map.height=over.height=800
  const g=map.getContext('2d'),k=.101
  const X=x=>Math.round((x+7200)*k),Z=z=>Math.round((z+2900)*k)
  g.fillStyle='#18283a';g.fillRect(0,0,map.width,map.height)
  function path(points){
    g.moveTo(X(points[0][0]),Z(points[0][1]))
    for(const [x,z] of points) g.lineTo(X(x),Z(z))
  }
  g.fillStyle='#154b57'
  for(const w of city.water){g.beginPath();path(w);g.fill()}
  for(const big of [false,true]){
    g.beginPath()
    for(const road of city.roads) if(/primary|secondary|trunk|motorway/.test(road.k)===big) path(road.p)
    g.lineWidth=big?2.15:.85;g.strokeStyle=big?'#b49078':'#55707a';g.stroke()
  }
  const offsets={ping:[32,8],thaphae:[35,-36],street:[-10,-80],chediluang:[-70,76],doisuthep:[25,58],sea:[28,-16]}
  g.lineJoin='round'
  for(const p of places){
    const [x,z]=p.at,[u,v]=offsets[p.id]
    const tx=X(x)+u,tz=Z(z)+v
    g.beginPath();g.moveTo(X(x),Z(z));g.lineTo(tx,tz)
    g.strokeStyle='#ffc78c';g.lineWidth=2;g.stroke()
    g.textAlign=u<0?'right':'left'
    const name=words.places[p.id]
    g.font='27px Kanit'
    g.lineWidth=8;g.strokeStyle='#142336';g.strokeText(name,tx,tz)
    g.fillStyle=p.root?'#ffe6b5':'#9ba8ab';g.fillText(name,tx,tz)
    lanternMark(g,X(x),Z(z),11,p.root&&p.count<5)
  }
  const top=over.getContext('2d')
  return ()=>{
    const {cars,fleet,count,kitten,drone}=live()
    top.clearRect(0,0,over.width,over.height)
    for(const red of [false,true]){
      top.fillStyle=red?'#ff6a55':'#ffeec4'
      for(let i=0;i<count;i++)if(cars.ON[i]&&(fleet[i].kind==='songthaew')===red)top.fillRect((cars.X[i]+7200)*k-1,(cars.Z[i]+2900)*k-1,2,2)
    }
    const mark=(draw,{x,z,yaw},size)=>{
      top.save();top.translate(X(x),Z(z));top.rotate(Math.PI-yaw);draw(top,size);top.restore()
    }
    mark(kittenMark,kitten,17)
    if(drone)mark(droneMark,drone,14)
  }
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
  let redraw=null,drawnAt=0
  function close(){if(panel.open)panel.close()}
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
  function credit(){element('small',panel,words.credit,'credit')}
  const cards=albumView(places,words,book,{panel,open,button,element,icon})
  function help(){
    if(!open('help',labels.help))return
    const grid=element('div',panel,'',touchscreen?'keys gestures':'keys')
    const names=touchscreen?['move','run','look','focus','zoom','tap','jump','dash','call','view','who','use','drive',...toolsOrder.filter(name=>name!=='who')]:Object.keys(labels).filter(here)
    for(const name of names){
      const row=element('span',grid)
      if(touchscreen)icon(row,{view:'high',focus:'behind',drive:'wheel'}[name]??name,labels[name])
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
  function map(){
    if(!open('map',labels.map))return
    redraw=mapView(panel,city,places,words,actions.live);redraw()
    const list=element('div',panel,'','places')
    for(const p of places)element('div',list,words.places[p.id]+'  ·  '+(p.root?p.count+' / 5':words.coming))
    credit()
  }
  function ride(origin){
    if(!open('ride',words.ride_where))return
    const list=element('div',panel,'','stops')
    for(const p of places)if(p!==origin){
      const b=button(list,words.places[p.id],()=>{close();actions.travel(origin,p)})
      element('small',b,p.root?p.count+' / 5':words.coming)
    }
  }
  // On a phone the small map opens the big one, and a row of faces says who is played, the drone among them.
  for(const name of touchscreen?toolsOrder.filter(name=>!['map','who','drone','tuktuk'].includes(name)):toolsOrder){
    const b=button(tools,'',()=>actions.key(name))
    icon(b,name,labels[name])
    // While the game has the mouse, the pictures show their keys.
    b.dataset.key=labels[name].split(/\s{2,}/)[1]??''
    buttons[name]=b
  }
  const setAudio=enabled=>icon(buttons.sound,enabled?'sound':'mute',labels.sound)
  element('small',$('play'),words.credit,'credit')
  const action=$('action')
  action.onclick=()=>actions.key('use')
  // How to press it without the arrow of the mouse.
  action.dataset.key='E'
  action.dataset.click=words.mouse.click
  function prompt(label){
    if(label && action.textContent!==label) action.textContent=label
    action.hidden=!label
  }
  const stick=thumbPad($('left'),$('stick'),{onRun:on=>{if(on)navigator.vibrate?.(10)}}),view=thumbPad($('right'),$('look'),{onTap:()=>actions.key('focus')})
  icon($('stick').firstElementChild,'paw',labels.move)
  icon($('look').firstElementChild,'look',labels.look??'')
  const touch={get x(){return stick.x},get z(){return stick.y},get power(){return stick.power},get run(){return stick.run},jump:false,lower:false,dash:false,
    // What the right pad asks of the camera in this frame, in pixels of a finger on the picture.
    look:dt=>view.power?sweep(view.x,view.y,dt):null}
  for(const [name,picture,caption] of [['jump','jump'],['lower','down','down'],['dash','dash']]){
    const el=$(name)
    icon(el,picture,labels[name]??words.drone.down,words.caps[caption??name])
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);touch[name]=true}
    el.onlostpointercapture=()=>{touch[name]=false}
  }
  element('small',$('jump'),words.caps.up,'up')
  icon($('call'),'call',labels.call,words.caps.call)
  $('call').onclick=()=>actions.key('call')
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
  function hints(seconds){
    $('stick-hint').classList.toggle('known',stick.used>1||seconds>25)
    $('look-hint').classList.toggle('known',view.used>1||seconds>25)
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
  // With a wheel in hand the left pad drives, the jump button is the hand brake and the one that calls is the horn. The lanterns
  // of the tuk-tuk go up and down like the drone.
  function wheel(kind){
    if(!changed('wheel',kind))return
    const {classList}=document.body,floats=kind==='tuktuk'
    classList.toggle('driving',Boolean(kind));classList.toggle('floating',floats);classList.toggle('sailing',kind==='boat')
    if(!touchscreen)return
    icon($('stick').firstElementChild,kind?'wheel':'paw',labels.move)
    $('stick-hint').textContent=kind?words.touch.drive_hint:words.touch.walk_hint
    icon($('jump'),kind&&!floats?'brake':'jump',labels.jump,kind?floats?words.caps.up:words.caps.brake:words.caps.jump)
    if(!kind)element('small',$('jump'),words.caps.up,'up')
    icon($('call'),kind?'horn':'call',labels.call,kind?kind==='boat'?words.caps.bell:words.caps.horn:words.caps.call)
  }
  function tick(now){
    if(!panel.open||panel.dataset.page!=='map'||!redraw||now-drawnAt<100)return
    drawnAt=now;redraw()
  }
  $('mini').onclick=()=>actions.key('map')
  $('mini').setAttribute('aria-label',labels.map)
  return {map,help,friends,close,ride,photo,prompt,crew,setAudio,touch,hints,cards,fly,wheel,tick,album:cards.album,get open(){return panel.open}}
}
