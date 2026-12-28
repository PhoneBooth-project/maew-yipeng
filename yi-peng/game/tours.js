import {circlePolygonPenetration,segmentPolygonHit} from './collision.js'

// A tour is a list of places. The guide leads from one to the next; at each of them the camera leaves whoever is played and shows the
// place for as long as it takes to read one sentence about it. Which tours there are stands in texts.th.json.
const {sin,cos,atan2,hypot,min,max,abs,PI}=Math
const clamp=(x,a,b)=>min(b,max(a,x)),soft=t=>(t=clamp(t,0,1),t*t*(3-2*t))
export const reading=p=>clamp(4.6+(p.fact?.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'').length??0)*.066,6,13)

// Where a camera stands so that one sees a place whole: from the side one comes from, over the heads of cars, nothing in between.
// world: collision.js. ground(x,z). p: a place of city/places.json. shade(x,z): the top of a tree over that spot, or -Infinity.
export function viewpoint(world,ground,p,shade=()=>-Infinity){
  const [lx,lz]=p.look??p.at,own=world.nearbyPolygons(lx,lz,2).find(h=>circlePolygonPenetration(lx,lz,.01,h.polygon)),wide=own?hypot(own.box.maxX-own.box.minX,own.box.maxZ-own.box.minZ)/2:3,high=Math.max(p.high??6,own?min(own.height*1.15,40):0)
  const base=world.floorHeight(lx,lz,ground(lx,lz)+60)?.y??ground(lx,lz),foot=min(base,world.floorHeight(p.door[0],p.door[1],ground(p.door[0],p.door[1])+3)?.y??base),target={x:lx,y:foot+high*.52,z:lz}
  const front=atan2(p.door[0]-lx,p.door[1]-lz),near=p.near??clamp(high*1.35+wide*1.05+6,14,92);let best=null,least=Infinity
  for(const far of [1,1.25,.8,1.6])for(const turn of [.32,-.32,0,.7,-.7,1.1,-1.1,1.6,-1.6,2.2,-2.2])for(const up of [.34,.62,1.1]){
    const a=front+turn,d=near*far,x=lx+sin(a)*d,z=lz+cos(a)*d,g=world.floorHeight(x,z,ground(x,z)+3)?.y??ground(x,z),eye={x,y:max(g+2.2,foot+high*up+1.4),z}
    let bad=0
    // Not in the leaves of a tree, nor with a trunk before the lens.
    for(const s of [0,2.5,5,8])if(shade(x-sin(a)*s,z-cos(a)*s)>eye.y-.5)bad+=s?.5:1.1
    // Not in a house, and no house between.
    for(const h of world.nearbyPolygons((x+lx)/2,(z+lz)/2,d/2+1)){
      if(h===own)continue
      const top=world.heightAt(h.box.minX,h.box.minZ)+h.height;if(circlePolygonPenetration(x,z,1.2,h.polygon)&&eye.y<top+1.2){bad+=9;continue}
      const t=segmentPolygonHit(eye,{x:lx,z:lz},h.polygon);if(t!==null&&t<.94&&eye.y+(target.y-eye.y)*t<top+.3)bad+=t<.75?3:1.2
    }
    if(world.insideCut(x,z)){const V=world.colliderMeshes[0]?.box.min.constructor;if(V){const got=world.clipCamera(new V(target.x,target.y,target.z),new V(eye.x,eye.y,eye.z),.3,true),free=hypot(got.x-target.x,got.y-target.y,got.z-target.z)/hypot(eye.x-target.x,eye.y-target.y,eye.z-target.z);if(free<.5)bad+=(.5-free)*5}}
    const cost=bad*4+abs(turn)*1.1+abs(far-1)*2+up*.9;if(cost<least){least=cost;best={eye,target,bad}}
  }
  return best
}

// The camera on its way to the sight, slowly past it, and back to where it belongs.
export function showing(camera,{seconds:swing=1.5}={}){
  const V=camera.position.constructor,eye=new V(),aim=new V(),look=new V();let shot=null,t=0,k=0,side=1
  return {
    get on(){return Boolean(shot)||k>.001},get part(){return soft(k)},
    start(view){shot=view;t=0;side=-side},
    stop(){shot=null},
    // After the camera has been set for whoever is played: bends that picture towards the sight.
    update(dt){
      if(!shot&&k<=0)return false
      k=clamp(k+(shot?dt:-dt*1.6)/swing,0,1);t+=dt
      const s=shot??this.last;if(!s||k<=0){k=0;return false}
      this.last=s
      const dx=s.eye.x-s.target.x,dz=s.eye.z-s.target.z,a=(t-4)*.028*side,c=cos(a),n=sin(a)
      eye.set(s.target.x+dx*c-dz*n,s.eye.y+min(1.2,t*.08),s.target.z+dz*c+dx*n);look.set(s.target.x,s.target.y,s.target.z)
      camera.getWorldDirection(aim);aim.multiplyScalar(camera.position.distanceTo(look)).add(camera.position)
      const q=soft(k);camera.position.lerp(eye,q);aim.lerp(look,q);camera.lookAt(aim)
      return true
    }
  }
}

// Where to next when nobody has named a place: the near ones first, rather ahead than back, and none twice. at: {x,z,hx,hz}, the car.
// Only what lies in town and has a kerb to stop at. Whoever is on the mountain already stays there: from one view, temple or village to the next.
const FOOT=-4700
const canRide=(p,up)=>p.kerb&&(up?p.kerb[0]<FOOT&&/^(mountain|temple)$/.test(p.kind):!/^(school|hospital|civic|mountain|dream|airport|flood|dust)$/.test(p.kind))
export function roaming(places,{x,z,hx=0,hz=0},{most=30,reach=x<FOOT?4500:2800}={}){
  const up=x<FOOT,left=places.filter(p=>canRide(p,up)),out=[]
  while(out.length<most&&left.length){
    let best=-1,least=Infinity,far=0
    left.forEach((p,i)=>{
      const dx=p.kerb[0]-x,dz=p.kerb[1]-z,d=hypot(dx,dz);if(d<70&&left.length>1)return
      const cost=up?d:d*(1.3-.6*((dx*hx+dz*hz)/(d||1)));if(cost<least){least=cost;best=i;far=d}
    })
    if(best<0||out.length&&far>reach)break
    const [p]=left.splice(best,1);out.push(p.id);hx=(p.kerb[0]-x)/(far||1);hz=(p.kerb[1]-z)/(far||1);[x,z]=p.kerb
  }
  return out
}

export function nextRideStops(places,pose,visited){
  const order=source=>{
    let {x,z}=pose;const up=x<FOOT,left=source.filter(p=>canRide(p,up)),out=[]
    while(left.length){let best=0,near=Infinity;for(let i=0;i<left.length;i++){const d=hypot(left[i].kerb[0]-x,left[i].kerb[1]-z);if(d<near){near=d;best=i}}
      const [p]=left.splice(best,1);out.push(p.id);[x,z]=p.kerb}
    return out
  }
  const stops=order(places.filter(p=>!visited.has(p.id)))
  if(stops.length)return stops
  visited.clear();return order(places)
}

// guide: guide.js. places: city/places.json. act: {show(place|null), hour(n), done(tour)}.
export function conductor({guide,places,act}){
  let tour=null,i=0,phase='',left=0,held=false,alone=0
  const place=id=>places.find(p=>p.id===id),here=()=>tour&&place(tour.stops[i])
  function lead(){
    const p=here();if(!p){finish();return}
    phase='go';held=false
    const stops=(tour.roam?[tour.stops[i]]:tour.stops.slice(i)).map(id=>place(id)).filter(Boolean).map(p=>p.door)
    if(!guide.go(p,tour.how,{tour:tour.id,until:tour.until??'door',stops})){i++;if(i<tour.stops.length)lead();else finish()}
  }
  function finish(){const was=tour;tour=null;phase='';guide.stop();act.show(null);if(was)act.done?.(was)}
  return {
    get tour(){return tour},get showing(){return phase==='show'},get held(){return held},get place(){return here()??guide.goal},
    // A ride without an end has no numbers.
    get number(){return tour&&!tour.roam?{i:i+1,n:tour.stops.length}:null},get roams(){return Boolean(tour?.roam)},
    // On a round trip one begins at the stop that is nearest.
    start(t,from=null){
      let stops=t.stops.filter(id=>place(id));if(t.round&&from){const d=stops.map(id=>hypot(place(id).kerb[0]-from.x,place(id).kerb[1]-from.z)),k=d.indexOf(min(...d));stops=[...stops.slice(k),...stops.slice(0,k)]}
      this.stop();tour={...t,stops};i=0;if(t.hour!==undefined)act.hour?.(t.hour);lead()
    },
    // The guide has brought them somewhere. True when that was a stop of the tour.
    arrived(goal,job){
      if(!tour||job?.more?.tour!==tour.id)return false
      phase='show';left=reading(goal);act.show(goal);return true
    },
    skip(){if(!tour)return;act.show(null);i++;if(i>=tour.stops.length)finish();else lead()},
    stop(){if(tour||guide.on){tour=null;phase='';held=false;guide.stop();act.show(null)}},
    // Somebody has taken the stick: the sight goes, the tour waits.
    pause(){if(phase==='show'){act.show(null);held=true;phase='wait'}else guide.pause()},
    resume(){if(phase==='wait'){held=false;this.skip();return true}return guide.resume()},
    update(dt){
      if(phase==='show'&&(left-=dt)<=0)this.skip()
      // No way there from here: on to the next one.
      alone=phase==='go'&&tour&&!guide.on?alone+dt:0;if(alone>.8){alone=0;this.skip()}
    },
  }
}
