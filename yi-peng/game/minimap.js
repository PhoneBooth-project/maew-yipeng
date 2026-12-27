// The small round map: the real houses, streets and water around the player, turned so that up is where the player looks.
// The city is painted in square tiles (mapink.js), one at most per drawing, and then only moved. The cars on it are the real ones
// of the game at this moment.
import {INK,smooth,tileStore} from './mapink.js'
import {badge} from './mapicons.js'
import {KINDS} from './mapwords.js'

export const LEVELS=[{size:192,scale:1.6},{size:768,scale:.42},{size:3072,scale:.12}]     // metres of city in a tile, pixels for a metre
function distance2(x,z,[a,b],[c,d]){
  const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
  return (x-a-u*t)**2+(z-b-v*t)**2
}
// The street somebody stands on, or none. The nearest named street within reach wins over a nameless lane.
export function streetAt(geo,x,z,reach=15){
  let best='',least=reach*reach
  for(const {a,b,road} of geo.nearbyStreets(x,z,reach)){
    if(!road.n)continue
    const d=distance2(x,z,a,b)
    if(d<least){least=d;best=road.n}
  }
  return best
}
// Where to go next: the nearest place that still hides lanterns.
export function nextPlace(places,x,z){
  let best=null,least=Infinity
  for(const p of places){
    const d=Math.hypot(p.pos.x-x,p.pos.z-z)
    if(p.root&&p.count<5&&d<least){least=d;best=p}
  }
  return best&&{place:best,metres:least}
}
export const far=(metres,words)=>metres<950?words.m.replace('{n}',Math.round(metres/10)*10):words.km.replace('{n}',(metres/1000).toFixed(1))

export function mapTiles(ink,keep=96){
  const store=tileStore(ink,keep)
  return {
    get waiting(){return store.waiting},get painted(){return store.painted},
    // A tile that is not there yet is put on the list, nearest first.
    get(level,i,j,near){
      const {size,scale}=LEVELS[level]
      // Half as many pixels of the page: the small map is drawn for a sharp screen.
      return store.get(level+'/'+i+'/'+j,{x:i*size,z:j*size,size,scale,c:scale*.56,far:near,look:{small:true,arrows:!level}})
    },
    work:()=>store.work(),
  }
}

export function lanternMark(g,x,y,s,lit){
  g.beginPath();g.moveTo(x-s*.42,y-s);g.lineTo(x+s*.42,y-s)
  g.quadraticCurveTo(x+s*1.12,y-s*.1,x+s*.5,y+s*.85);g.lineTo(x-s*.5,y+s*.85)
  g.quadraticCurveTo(x-s*1.12,y-s*.1,x-s*.42,y-s);g.closePath()
  g.lineJoin='round';g.lineWidth=s*.78;g.strokeStyle='#ffffff';g.stroke()
  g.lineWidth=s*.36;g.strokeStyle=lit?'#9a4a10':'#6f7c86';g.stroke()
  g.fillStyle=lit?'#ffae38':'#b9c6cc';g.fill()
}
// An arrow for the kitten, a cross of four rotors for its drone. Up is forward.
export function kittenMark(g,s){
  g.beginPath();g.moveTo(0,-1.1*s);g.lineTo(.75*s,.85*s);g.lineTo(0,.46*s);g.lineTo(-.75*s,.85*s);g.closePath()
  g.lineJoin='round';g.lineWidth=.62*s;g.strokeStyle='#ffffff';g.stroke()
  g.fillStyle='#1f74e8';g.fill()
}
export function droneMark(g,s){
  for(const [width,ink] of [[.62*s,'#0d2a33'],[.22*s,'#ffffff']]){
    g.lineWidth=width;g.strokeStyle=ink;g.lineCap='round'
    g.beginPath();g.moveTo(-.62*s,-.62*s);g.lineTo(.62*s,.62*s);g.moveTo(.62*s,-.62*s);g.lineTo(-.62*s,.62*s);g.stroke()
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){g.beginPath();g.arc(x*.68*s,y*.68*s,.34*s,0,7);g.stroke()}
  }
  g.beginPath();g.moveTo(0,-1.5*s);g.lineTo(.36*s,-.86*s);g.lineTo(-.36*s,-.86*s);g.closePath();g.fillStyle='#7ff3f2';g.fill()
}

export function playerMark(g,x,y,rim,size,color){
  const d=Math.hypot(x,y)
  g.save()
  g.beginPath()
  if(d>rim){
    g.rotate(Math.atan2(y,x))
    g.moveTo(rim+size,0);g.lineTo(rim-size,-size);g.lineTo(rim-size,size);g.closePath()
  }else g.arc(x,y,size*.8,0,7)
  g.lineJoin='round'
  g.lineWidth=size*.52
  g.strokeStyle='#18162a';g.stroke()
  g.fillStyle=color;g.fill()
  g.restore()
}

// The signs of the places around, each painted once and then only stamped.
const stamps=new Map()
function stamp(kind,r){
  const key=kind+r;let c=stamps.get(key)
  if(!c){
    c=document.createElement('canvas');c.width=c.height=Math.ceil(2*r+6)
    const g=c.getContext('2d');g.translate(c.width/2,c.width/2);badge(g,kind,r,(KINDS[kind]??KINDS.place).ink,{thick:Math.max(1,r*.18)})
    stamps.set(key,c)
  }
  return c
}
// The part of a way that comes near the round map, as a path in metres.
function trail(points,x,z,r){
  const path=new Path2D();let on=false
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[c,d]=points[i]
    if(Math.min(a,c)>x+r||Math.max(a,c)<x-r||Math.min(b,d)>z+r||Math.max(b,d)<z-r){on=false;continue}
    if(!on)path.moveTo(a,b)
    path.lineTo(c,d);on=true
  }
  return path
}

// sights: the places of places.json.
export function miniMap(el,tiles,geo,places,words,names,traffic,sights=[]){
  const canvas=el.querySelector('canvas'),street=el.querySelector('b'),goal=el.querySelector('span'),g=canvas.getContext('2d',{alpha:false})
  const red=traffic?.fleet.map(v=>v.kind==='songthaew')
  let sharp=1,wide=0,reach=130,last=0,captionAt=-1e9,next=null
  function fit(){
    wide=canvas.clientWidth
    sharp=Math.min(2,devicePixelRatio||1)
    canvas.width=canvas.height=Math.max(1,wide*sharp)
  }
  addEventListener('resize',()=>{wide=0})
  // x, z: where the player's eye is, the kitten or the drone. view: where the camera looks. body: where the kitten or the drone
  // looks. span: metres from the middle to the rim. home: the waiting kitten while the drone flies.
  return {tiles,players:[],
    get reach(){return reach},
    // route: the way somebody is being led, {points,done,stops}.
    draw(now,{x,z,view,body,span,home=null,flight=null,friends=[],route=null}){
      // Thirty drawings a second are enough for a map this small.
      if(now-last<31||!el.offsetParent)return
      const dt=Math.min(.2,(now-last)*.001)
      last=now
      if(!wide)fit()
      reach+=(span-reach)*(1-Math.exp(-dt/.35))
      tiles.work()
      const w=canvas.width,half=w/2,k=half/reach,turn=view-Math.PI,sin=Math.sin(turn),cos=Math.cos(turn)
      g.setTransform(1,0,0,1,0,0)
      g.fillStyle=INK.land;g.fillRect(0,0,w,w)
      const level=k>.55?0:k>.16?1:2
      g.translate(half,half);g.rotate(turn);g.scale(k,k);g.translate(-x,-z)
      for(const at of level===2?[2]:[level+1,level]){
        const {size}=LEVELS[at],r=reach*1.03
        for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++){
          const dx=Math.max(0,Math.abs((i+.5)*size-x)-size/2),dz=Math.max(0,Math.abs((j+.5)*size-z)-size/2)
          if(dx*dx+dz*dz>r*r)continue
          const tile=tiles.get(at,i,j,dx*dx+dz*dz+(at===level?1e7:0))
          if(tile)g.drawImage(tile,i*size-.15,j*size-.15,size+.3,size+.3)
        }
      }
      if(route?.points?.length>1){
        const path=trail(route.points,x,z,reach*1.1);g.lineJoin=g.lineCap='round'
        g.lineWidth=7.5*sharp/k;g.strokeStyle='#ffffff';g.stroke(path);g.lineWidth=4.6*sharp/k;g.strokeStyle='#1f74e8';g.stroke(path)
      }
      g.setTransform(1,0,0,1,0,0)
      const rim=half-13*sharp
      const screen=(px,pz)=>{const dx=(px-x)*k,dz=(pz-z)*k;return [dx*cos-dz*sin,dx*sin+dz*cos]}
      const cars=traffic?.drivers
      if(cars){
        const dot=Math.max(1.5,Math.min(3.6,2.6*k*1.8/sharp))*sharp,r2=(half-2*sharp)**2
        for(const paint of [false,true]){
          g.fillStyle=paint?'#d8402f':'#66758a'
          for(let i=0;i<traffic.count;i++){
            const dx=(cars.X[i]-x)*k,dz=(cars.Z[i]-z)*k
            if(red[i]===paint&&dx*dx+dz*dz<r2&&cars.ON[i])g.fillRect(half+dx*cos-dz*sin-dot/2,half+dx*sin+dz*cos-dot/2,dot,dot)
          }
        }
      }
      for(const p of places){
        const [sx,sy]=screen(p.stop.x,p.stop.z)
        if(k<.3||Math.hypot(sx,sy)>rim-6*sharp)continue
        g.fillStyle='#ffffff';g.fillRect(half+sx-5.5*sharp,half+sy-5.5*sharp,11*sharp,11*sharp)
        g.fillStyle='#d2362e';g.fillRect(half+sx-4*sharp,half+sy-4*sharp,8*sharp,8*sharp)
      }
      // Temples, gates, markets: whatever stands inside the round. A modelled place has its lantern instead.
      const small=smooth((k/sharp-.18)/.25)
      if(small>.05)for(const p of sights){
        if(p.zone||Math.abs(p.at[0]-x)>reach||Math.abs(p.at[1]-z)>reach)continue
        const [sx,sy]=screen(...p.at)
        if(Math.hypot(sx,sy)>rim+3*sharp)continue
        const c=stamp(p.kind,6.6*sharp),s=c.width*(.6+.4*small);g.drawImage(c,half+sx-s/2,half+sy-s/2,s,s)
      }
      const goals=route?.stops?.length?route.stops:route?.points?.length?[route.points.at(-1)]:[]
      for(const p of goals){
        let [sx,sy]=screen(p[0],p[1]);const d=Math.hypot(sx,sy);if(d>rim){sx*=rim/d;sy*=rim/d}
        g.beginPath();g.arc(half+sx,half+sy,5.4*sharp,0,7);g.fillStyle='#ffffff';g.fill();g.beginPath();g.arc(half+sx,half+sy,3.7*sharp,0,7);g.fillStyle='#1f74e8';g.fill()
      }
      if(now-captionAt>250){
        captionAt=now
        next=nextPlace(places,x,z)
        const s=flight&&flight.height>60?'':streetAt(geo,x,z)
        if(street.textContent!==s)street.textContent=s
        const text=flight?words.fly.replace('{h}',Math.round(flight.height)).replace('{v}',Math.round(flight.speed*3.6))
          :next&&next.metres>150?names[next.place.id]+'  '+far(next.metres,words):''
        if(goal.textContent!==text)goal.textContent=text
      }
      for(const p of [...places].sort((a,b)=>(a===next?.place)-(b===next?.place))){
        let [sx,sy]=screen(p.pos.x,p.pos.z)
        const d=Math.hypot(sx,sy),target=p===next?.place,s=(target?8:5.5)*sharp
        if(d>rim){
          sx*=rim/d;sy*=rim/d
          if(target){
            g.save();g.translate(half+sx,half+sy);g.rotate(Math.atan2(sy,sx))
            g.beginPath();g.moveTo(12.5*sharp,0);g.lineTo(5*sharp,-6*sharp);g.lineTo(5*sharp,6*sharp);g.closePath()
            g.fillStyle='#d2661f';g.fill();g.restore()
          }
        }
        lanternMark(g,half+sx,half+sy,s,p.root&&p.count<5)
      }
      if(home){
        let [sx,sy]=screen(home.x,home.z)
        const d=Math.hypot(sx,sy)
        if(d>rim){sx*=rim/d;sy*=rim/d}
        g.save();g.translate(half+sx,half+sy);g.rotate(view-home.yaw);kittenMark(g,8*sharp);g.restore()
      }
      // Yai Sai in pink, Yai Sri in violet.
      friends.forEach((p,i)=>{
        const [sx,sy]=screen(p.x,p.z)
        if(Math.hypot(sx,sy)>rim)return
        g.beginPath();g.arc(half+sx,half+sy,4.4*sharp,0,7);g.fillStyle='#1d1526';g.fill()
        g.beginPath();g.arc(half+sx,half+sy,3.1*sharp,0,7);g.fillStyle=i?'#c58bff':'#ff7fb0';g.fill()
      })
      if(this.players.length){
        g.save();g.translate(half,half)
        for(const p of this.players){
          const [sx,sy]=screen(p.x,p.z)
          playerMark(g,sx,sy,half-7*sharp,4.6*sharp,p.color)
        }
        g.restore()
      }
      const nx=half+sin*(half-11*sharp),ny=half-cos*(half-11*sharp)
      g.font='600 '+12*sharp+'px Kanit, sans-serif';g.textAlign='center';g.textBaseline='middle'
      g.lineWidth=4*sharp;g.lineJoin='round';g.strokeStyle='#ffffff';g.strokeText('N',nx,ny)
      g.fillStyle='#3d3830';g.fillText('N',nx,ny)
      g.translate(half,half);g.rotate(view-body)
      if(home)droneMark(g,9*sharp);else kittenMark(g,10*sharp)
    }
  }
}
