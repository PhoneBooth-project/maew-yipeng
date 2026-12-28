import * as T from 'three'
import {clamp} from './geography.js'

// What the two grannies and the kitten say, in bubbles over their heads. An exchange is a list of [who, line].
// Longer lines stay longer.
export const reading=line=>clamp(1.15+line.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'').length*.072,1.9,6)

// Every exchange of a kind once, in turns, before any comes again.
export function deck(lines,random=Math.random){
  const left={}
  return {
    has:kind=>Boolean(lines[kind]?.length),
    fresh:kind=>Boolean(lines[kind]?.length)&&(!left[kind]||left[kind].length>0),
    draw(kind){
      const all=lines[kind]
      if(!all?.length)return null
      if(!left[kind]?.length)left[kind]=[...all]
      return left[kind].splice(Math.floor(random()*left[kind].length),1)[0]
    }
  }
}

// The free spot nearest to where the box {x,y,w,h} would like to be: inside the picture, off every wall {x,y,w,h}. Going down
// costs more than going up or aside, because below the bubble is her face.
export function dodge(box,walls,width,height,gap=7){
  const xs=[box.x],ys=[box.y]
  for(const r of walls){xs.push(r.x-gap-box.w,r.x+r.w+gap);ys.push(r.y-gap-box.h,r.y+r.h+gap)}
  let best={x:box.x,y:box.y},least=Infinity
  for(let x of xs)for(let y of ys){
    x=clamp(x,gap,Math.max(gap,width-gap-box.w));y=clamp(y,gap,Math.max(gap,height-gap-box.h))
    const dx=x-box.x,dy=y-box.y,cost=dx*dx+dy*dy*(dy>0?2.5:1)
    if(cost>=least||walls.some(r=>x<r.x+r.w+gap-.5&&x+box.w>r.x-gap+.5&&y<r.y+r.h+gap-.5&&y+box.h>r.y-gap+.5))continue
    least=cost;best={x,y}
  }
  return best
}
// What of the controls is on the screen right now.
const CONTROLS='#tools button,#score,#fps,#mini,#who,#action,#toast:not(:empty),#new-card,#guide,#caption,#take,#pilot button,#touch button,#touch .pad,#play>.credit'
function controls(){
  const list=[]
  for(const el of document.querySelectorAll(CONTROLS)){
    const {x,y,width,height}=el.getBoundingClientRect()
    if(width&&height)list.push({x,y,w:width,h:height})
  }
  return list
}

const WHO={sai:0,sri:1,cat:2},ABOVE=[1.86,1.86,.96],P=new T.Vector3(),D=new T.Vector3()
export function chat(layer,camera,people,lines,names){
  const cards=deck(lines)
  // Turning the phone gives every line another width.
  addEventListener('resize',()=>{for(const b of boxes)b.wide=0})
  const boxes=people.map((person,i)=>{
    const box=document.createElement('p'),name=document.createElement('b'),text=document.createElement('span')
    box.className='bubble '+Object.keys(WHO)[i]
    name.textContent=names[i]
    box.append(name,text)
    layer.append(box)
    return {box,text,person,wide:0,tall:0}
  })
  let queue=[],speaker=-1,until=0,clock=0,quiet=4,rank=0,last=0,walls=[],seenAt=-1,aloft={x:0,y:0}
  function next(){
    if(speaker>=0)boxes[speaker].box.classList.remove('on')
    const line=queue.shift()
    if(!line){speaker=-1;rank=0;last=clock;return}
    speaker=WHO[line[0]]
    const b=boxes[speaker]
    b.text.textContent=line[1]
    b.wide=0;seenAt=-1
    b.box.classList.add('on')
    until=clock+reading(line[1])
  }
  // Over her head, or at the edge of the picture on her side while she is behind the camera. In the truck there is a roof
  // with a kitten over her head: the bubble goes beside it, on a narrow screen above both.
  function put(b,aside){
    const {box,person}=b,w=innerWidth,h=innerHeight,narrow=w<720,first=!b.wide
    if(!b.wide){b.wide=box.offsetWidth/2;b.tall=box.offsetHeight}
    const {wide,tall}=b
    P.copy(person.group.position);P.y+=!person.group.visible?1:aside&&narrow?2.75:ABOVE[speaker]
    D.copy(P).applyMatrix4(camera.matrixWorldInverse)
    const near=person.group.visible&&D.z<-.4
    let x,y
    if(near){P.project(camera);x=(P.x*.5+.5)*w;y=(.5-P.y*.5)*h}
    const inside=near&&x>-40&&x<w+40&&y>-60&&y<h
    if(!inside){x=D.x<0?0:w;y=h*.44}
    else if(aside&&!narrow){x+=(speaker?1:-1)*(wide+Math.min(110,w*.1));y+=tall+30}
    x=clamp(x,wide+8,Math.max(wide+8,w-wide-8));y=clamp(y,tall+18,h*.78)
    if(clock>seenAt){walls=controls();seenAt=clock+.4}
    const home={x:x-wide,y:y-tall-10,w:wide*2,h:tall},free=dodge(home,walls,w,h),ease=first?1:.16
    aloft.x+=(free.x-home.x-aloft.x)*ease;aloft.y+=(free.y-home.y-aloft.y)*ease
    box.classList.toggle('far',!inside||aside||Math.abs(aloft.x)>wide*.5||aloft.y>12)
    box.style.transform='translate('+(home.x+aloft.x).toFixed(1)+'px,'+(home.y+aloft.y).toFixed(1)+'px)'
  }
  return {
    get speaker(){return speaker},
    get since(){return speaker>=0?0:clock-last},
    // A line of this kind. The more important one may cut in; small talk waits for a silence.
    tell(kind,who=-1,importance=1){
      if(!cards.has(kind)||speaker>=0&&importance<=rank)return false
      let exchange=cards.draw(kind)
      if(who>=0)for(let i=0;i<8&&WHO[exchange[0][0]]!==who;i++)exchange=cards.draw(kind)
      queue=[...exchange];rank=importance
      next()
      return true
    },
    hush(){queue=[];if(speaker>=0)next()},
    // place: where they are, null on the way. calm: nobody runs. hide: a panel or the photo camera is open. aside: they sit
    // in the truck.
    update(dt,{place=null,calm=true,hide=false,aside=false}={}){
      clock+=dt
      layer.hidden=hide
      if(speaker>=0){
        if(clock>=until)next()
        if(speaker>=0&&!hide)put(boxes[speaker],aside)
        return
      }
      if(!calm||hide||clock-last<quiet)return
      // First what there is to say about this place, then their old quarrel, with longer and longer silences.
      const here=place&&cards.fresh(place)
      quiet=here?11+Math.random()*7:20+Math.random()*16
      if(here||cards.has('banter'))this.tell(here?place:'banter',-1,0)
    }
  }
}
