// Two thumbs, as in the arena games. The left one has a pad: it walks, and pushed to its rim it runs. The right one has buttons: a big one that does what
// there is to do here, and the skills round it. A finger anywhere on the picture turns the view.
export const REST=.14,RIM=.96,KEEP=.78,LEASH=1.45

// A thumb dx, dy pixels from the middle of a pad. y is up. Nothing moves in the middle, the rim is full power.
export function deflect(dx,dy,radius){
  const far=Math.hypot(dx,dy)/radius
  if(far<=REST)return {x:0,y:0,power:0,far}
  const power=Math.min(1,(far-REST)/(1-REST)),k=power/(far*radius)
  return {x:dx*k,y:-dy*k,power,far}
}
// The rim starts a run. Easing off a little keeps it, so that a thumb need not press on.
export const running=(far,was)=>far>=(was?KEEP:RIM)

// A finger turns the view farther than the mouse, sideways and up: one swipe across half a phone looks behind.
export const FINGER=[1.9,1.4]

// The north face button on a standard gamepad is Y. Give one answer for each
// press, even though the browser reports it held on every animation frame.
export function gamepadY(pad,was=false){
  const down=Boolean(pad?.connected!==false&&pad?.buttons?.[3]?.pressed)
  return {pressed:down&&!was,down}
}

export const canChauffeur=kind=>Boolean(kind)
export function boardingAction({hasGoal=false,paused=false}={}){
  return paused?'resume':hasGoal?'keep':'roam'
}

// What the big button does. word: what there is to do here, the E of a keyboard, or null. led: somebody else is at the wheel by our wish.
export function mainAction({word=null,photo=false,drone=false,ride=false,led=false}={}){
  if(photo)return 'save'
  // The beat stays under the thumb even when getting off is possible.
  if(ride&&led&&!drone)return 'jump'
  if(word)return 'use'
  if(drone)return 'home'
  if(ride)return null
  return 'jump'
}
// now and before: {does, word}, the present meaning of the big button and the one it had; age: milliseconds since it changed. A car that rolls past just
// as the thumb comes down to jump was not meant, and two quick taps get on, not on and off again.
export function meant(now,before,age){
  if(now.does==='use'&&before?.does==='jump'&&age<180)return 'jump'
  if(now.does==='use'&&before?.does==='use'&&age<450)return null
  return now.does
}

// With one thumb only: the view comes round behind a kitten that walks to the side. Walking towards us leaves it alone.
export function drift(view,heading,power,dt){
  const off=Math.atan2(Math.sin(heading-view),Math.cos(heading-view))
  return Math.abs(off)>2.3?0:Math.sin(off)*1.05*power*dt
}

// onTap: a short touch in the middle that goes nowhere.
export function thumbPad(zone,el,{onRun,onTap}={}){
  const knob=el.firstElementChild
  let id=null,home=[0,0],middle=[0,0],radius=60,down=0,still=false
  const pad={x:0,y:0,power:0,run:false,used:0,get held(){return id!==null}}
  function move(e){
    let dx=e.clientX-middle[0],dy=e.clientY-middle[1]
    // A thumb that slides past the rim pulls the pad along, and turning back answers at once.
    const far=Math.hypot(dx,dy),most=radius*LEASH
    if(far>most){
      middle[0]+=dx*(1-most/far);middle[1]+=dy*(1-most/far)
      dx*=most/far;dy*=most/far
    }
    const d=deflect(dx,dy,radius),run=running(d.far,pad.run)
    if(d.far>.42)still=false
    pad.x=d.x;pad.y=d.y;pad.power=d.power
    if(run!==pad.run){pad.run=run;el.classList.toggle('full',run);onRun?.(run)}
    const k=Math.min(1,d.far)*radius*.6/(Math.hypot(dx,dy)||1)
    el.style.translate=(middle[0]-home[0])+'px '+(middle[1]-home[1])+'px'
    knob.style.translate=dx*k+'px '+dy*k+'px'
  }
  zone.addEventListener('pointerdown',e=>{
    e.preventDefault()
    if(id!==null)return
    id=e.pointerId;zone.setPointerCapture(id)
    radius=el.offsetWidth/2
    const box=el.offsetParent.getBoundingClientRect()
    home=[box.left+el.offsetLeft+radius,box.top+el.offsetTop+radius]
    // On the pad the thumb means what the picture says. Beside it, the pad comes to the thumb.
    middle=Math.hypot(e.clientX-home[0],e.clientY-home[1])<=radius?[...home]:[e.clientX,e.clientY]
    pad.used++;down=performance.now();still=true
    el.classList.add('held')
    move(e)
  })
  zone.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e)})
  zone.addEventListener('lostpointercapture',e=>{
    if(e.pointerId!==id)return
    id=null
    pad.x=pad.y=pad.power=0
    if(still&&performance.now()-down<260)onTap?.()
    if(pad.run){pad.run=false;onRun?.(false)}
    el.classList.remove('held','full')
    el.style.translate=knob.style.translate=''
  })
  return pad
}
