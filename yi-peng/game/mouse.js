// The mouse turns the camera. A click on the picture takes the pointer, as in every game that is played from behind: from then
// on only its movement counts. There is no edge of a window to run into and no place from which the view could jump. Esc gives
// the pointer back.
//
// The turn is the movement of the hand and nothing else: no smoothing, no turning that goes on by itself. A picture that moves
// differently from the hand makes people sick.
export const GRIP=.44,WILD=400   // GRIP: of a finger's pixel (walkView.turn), so .0022 radians. Half a turn takes 1400 pixels.

// allowed(): the game wants the mouse now. changed(held): at every change. walking(): somebody is on the way. turn(dx,dy): in pixels of a finger. told(held):
// the pointer was taken or given back by the player, not for a panel in between. asked(): the mouse moves over the picture as if it should turn the camera, but is free.
// It is asked a few times only, and never again once the player has turned the camera by dragging.
// press(): a click while the game has the mouse. No arrow can reach a button of the page then, so the click presses the one that is
// shown. It has to be short and may turn nothing; the second half of a double click does not count, it would undo the first.
// Nor does a click right after the game has taken the mouse: whoever clicks twice then meant the mouse.
export const CLICK=400,STILL=14,TWICE=600
export function mouseLook(canvas,{allowed,walking=()=>false,turn,changed=()=>{},told=()=>{},asked=()=>{},press=()=>{},store=null,page=canvas.ownerDocument}){
  const able=Boolean(canvas.requestPointerLock)
  let held=false,back=false,leaving=false,again=false,last=null,path=0,asks=4,askedAt=-Infinity,down=-Infinity,pressedAt=-Infinity,drift=0
  const look={
    // speed: 1 is usual. flip: pushing the mouse away looks down.
    speed:1,flip:false,
    get held(){return held},
    take(){
      if(held||!able||!allowed())return
      // Right after Esc a browser says no for a second. The next click asks again.
      const no=()=>{again=false}
      try{canvas.requestPointerLock()?.catch?.(no)}catch{no()}
    },
    // Once per picture. A panel needs the pointer; afterwards the game takes it back.
    step(){
      if(held&&!allowed()){if(!leaving){back=leaving=true;page.exitPointerLock()}}
      else if(!held&&back&&allowed()){back=false;again=true;look.take()}
    },
    // The player drags the picture.
    dragged(){asks=0},
    // Pixels of the mouse as pixels of a finger.
    grip(dx,dy){return [dx*GRIP*look.speed,dy*GRIP*look.speed*(look.flip?-1:1)]},
    set(change){
      Object.assign(look,change)
      try{store?.setItem('yi-peng-mouse',JSON.stringify({speed:look.speed,flip:look.flip}))}catch{}
    }
  }
  try{
    const known=JSON.parse(store?.getItem('yi-peng-mouse')??'{}')
    if(known.speed>=.2&&known.speed<=3)look.speed=known.speed
    look.flip=known.flip===true
  }catch{}
  page.addEventListener('pointerlockchange',e=>{
    held=page.pointerLockElement===canvas
    const own=held?!again:!leaving
    if(!held&&!leaving)back=false
    leaving=again=false;last=null;path=0;down=-Infinity;pressedAt=e.timeStamp
    changed(held)
    if(own)told(held)
  })
  page.addEventListener('mousemove',e=>{
    if(held){
      drift+=Math.abs(e.movementX)+Math.abs(e.movementY)
      // Now and then a browser reports a leap when it puts the hidden pointer back into the middle.
      if(Math.abs(e.movementX)<WILD&&Math.abs(e.movementY)<WILD)turn(...look.grip(e.movementX,e.movementY))
      return
    }
    const from=last,free=!e.buttons&&e.target===canvas&&allowed()
    last=free?{x:e.clientX,y:e.clientY}:null
    if(!free||!from){path=0;return}
    const dx=e.clientX-from.x,dy=e.clientY-from.y
    // A browser that cannot give the pointer away: the mouse leads as long as somebody walks. Outside of the window it
    // forgets where it was, so coming back turns nothing.
    if(!able){if(walking())turn(...look.grip(dx,dy));return}
    path+=Math.hypot(dx,dy)
    if(path<160||asks<1||e.timeStamp-askedAt<9000)return
    path=0;asks--;askedAt=e.timeStamp;asked()
  })
  page.addEventListener('mousedown',e=>{if(held&&e.button===0){down=e.timeStamp;drift=0}})
  page.addEventListener('mouseup',e=>{
    if(!held||e.button!==0||e.timeStamp-down>CLICK||drift>STILL||e.timeStamp-pressedAt<TWICE)return
    down=-Infinity;pressedAt=e.timeStamp;press()
  })
  for(const [thing,name] of [[page.documentElement,'mouseleave'],[page.defaultView,'blur']])thing?.addEventListener(name,()=>{last=null;path=0})
  return look
}
