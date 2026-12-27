// The small round map: the real houses, streets and water around the player, turned so that up is where the player looks.
// The city is painted once in square tiles, one at most per drawing, and then only moved. The cars on it are the real ones
// of the game at this moment.
import {roadWidth} from './geography.js'

export const LEVELS=[{size:192,scale:1.6},{size:768,scale:.42},{size:3072,scale:.12}]     // metres of city in a tile, pixels for a metre
export const LAND='#1b2b3e',WATER='#1a6170',PARK='#1f4440',HOUSE='#33475c',TEMPLE='#c08a3e',LANE='#6b8590',ROAD='#c9a582'
const big=/primary|secondary|trunk|motorway/
const cell=96,key=(i,j)=>i*8192+j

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

export function mapTiles(city,houses,geo,coast,keep=96){
  const cells=new Map(),tiles=new Map(),wanted=[]
  for(let i=0;i<houses.n;i++){
    const p=houses.start[i]*2,k=key(Math.floor(houses.xz[p]/cell),Math.floor(houses.xz[p+1]/cell))
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(i)
  }
  const boxes=list=>list.map(p=>({p,x0:Math.min(...p.map(v=>v[0])),x1:Math.max(...p.map(v=>v[0])),z0:Math.min(...p.map(v=>v[1])),z1:Math.max(...p.map(v=>v[1]))}))
  const water=boxes(city.water),parks=boxes(city.parks??[])
  const trace=(g,p)=>{g.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)g.lineTo(p[i][0],p[i][1]);g.closePath()}
  function paint(level,i,j){
    const {size,scale}=LEVELS[level],x0=i*size,z0=j*size,x1=x0+size,z1=z0+size
    const c=document.createElement('canvas');c.width=c.height=Math.ceil(size*scale)
    const g=c.getContext('2d')
    g.setTransform(scale,0,0,scale,-x0*scale,-z0*scale)
    const inland=x0>-4900&&x1<4850&&z0>-6500&&z1<4150
    g.fillStyle=inland?LAND:WATER;g.fillRect(x0,z0,size,size)
    if(!inland){g.fillStyle=LAND;g.beginPath();trace(g,coast.land);g.fill()}
    for(const [list,fill] of [[parks,PARK],[water,WATER]]){
      g.fillStyle=fill;g.beginPath()
      for(const b of list)if(b.x1>x0&&b.x0<x1&&b.z1>z0&&b.z0<z1)trace(g,b.p)
      g.fill()
    }
    // From far away a house is less than two pixels: only the temples stay.
    const plain=new Path2D(),temples=new Path2D()
    for(let u=Math.floor(x0/cell)-1;u<=Math.floor(x1/cell)+1;u++)for(let v=Math.floor(z0/cell)-1;v<=Math.floor(z1/cell)+1;v++){
      for(const h of cells.get(key(u,v))??[]){
        const temple=houses.flag[h]&1
        if(level===2&&!temple)continue
        const path=temple?temples:plain,a=houses.start[h],b=houses.start[h+1]
        path.moveTo(houses.xz[a*2],houses.xz[a*2+1])
        for(let q=a+1;q<b;q++)path.lineTo(houses.xz[q*2],houses.xz[q*2+1])
        path.closePath()
      }
    }
    g.fillStyle=HOUSE;g.fill(plain)
    g.fillStyle=TEMPLE;g.fill(temples)
    if(level){g.strokeStyle=TEMPLE;g.lineWidth=(level===2?1.6:.8)/scale;g.stroke(temples)}
    g.lineCap='round'
    const streets=[...geo.nearbyStreets(x0+size/2,z0+size/2,size/2+8)]
    for(const main of [false,true]){
      const wide=new Map()
      for(const {a,b,road} of streets){
        if(big.test(road.k)!==main)continue
        const w=Math.max(roadWidth(road)*(main?.8:.72),(main?1.9:level===2?.45:1)/scale)
        if(!wide.has(w))wide.set(w,new Path2D())
        const path=wide.get(w);path.moveTo(a[0],a[1]);path.lineTo(b[0],b[1])
      }
      g.strokeStyle=main?ROAD:LANE
      for(const [w,path] of wide){g.lineWidth=w;g.stroke(path)}
    }
    return c
  }
  return {
    get waiting(){return wanted.length},get painted(){return tiles.size},
    // A tile that is not there yet is put on the list, nearest first.
    get(level,i,j,near){
      const k=level+'/'+i+'/'+j,tile=tiles.get(k)
      if(tile){tiles.delete(k);tiles.set(k,tile);return tile}
      if(!wanted.some(w=>w.k===k))wanted.push({k,level,i,j,near})
      return null
    },
    work(){
      if(!wanted.length)return false
      wanted.sort((a,b)=>b.near-a.near)
      const {k,level,i,j}=wanted.pop()
      tiles.set(k,paint(level,i,j))
      if(tiles.size>keep)tiles.delete(tiles.keys().next().value)
      wanted.length=0
      return true
    }
  }
}

export function lanternMark(g,x,y,s,lit){
  g.beginPath();g.moveTo(x-s*.42,y-s);g.lineTo(x+s*.42,y-s)
  g.quadraticCurveTo(x+s*1.12,y-s*.1,x+s*.5,y+s*.85);g.lineTo(x-s*.5,y+s*.85)
  g.quadraticCurveTo(x-s*1.12,y-s*.1,x-s*.42,y-s);g.closePath()
  g.lineJoin='round';g.lineWidth=s*.62;g.strokeStyle='#1d1526';g.stroke()
  g.fillStyle=lit?'#ffae38':'#9fb0b5';g.fill()
}
// An arrow for the kitten, a cross of four rotors for its drone. Up is forward.
export function kittenMark(g,s){
  g.beginPath();g.moveTo(0,-1.1*s);g.lineTo(.75*s,.85*s);g.lineTo(0,.46*s);g.lineTo(-.75*s,.85*s);g.closePath()
  g.lineJoin='round';g.lineWidth=.45*s;g.strokeStyle='#0d2a33';g.stroke()
  g.fillStyle='#7ff3f2';g.fill()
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

// The city map paints traffic on a transparent canvas at each call to live().
// Give the friends their own layer under it so the local arrow stays on top.
export function cityPlayers(players){
  const top=document.querySelector('.mapbox .map.live')
  if(!top)return players
  let layer=top.parentElement.querySelector('.companions')
  if(!layer){
    layer=document.createElement('canvas')
    layer.className='map companions'
    layer.width=top.width;layer.height=top.height
    top.before(layer)
  }
  const g=layer.getContext('2d')
  g.clearRect(0,0,layer.width,layer.height)
  for(const p of players)playerMark(g,(p.x+7200)*.101,(p.z+2900)*.101,Infinity,9,p.color)
  return players
}

export function miniMap(el,tiles,geo,places,words,names,traffic){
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
  return {tiles,players:[],city:cityPlayers,
    get reach(){return reach},
    draw(now,{x,z,view,body,span,home=null,flight=null,friends=[]}){
      // Thirty drawings a second are enough for a map this small.
      if(now-last<31||!el.offsetParent)return
      const dt=Math.min(.2,(now-last)*.001)
      last=now
      if(!wide)fit()
      reach+=(span-reach)*(1-Math.exp(-dt/.35))
      tiles.work()
      const w=canvas.width,half=w/2,k=half/reach,turn=view-Math.PI,sin=Math.sin(turn),cos=Math.cos(turn)
      g.setTransform(1,0,0,1,0,0)
      g.fillStyle=LAND;g.fillRect(0,0,w,w)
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
      g.setTransform(1,0,0,1,0,0)
      const rim=half-13*sharp
      const screen=(px,pz)=>{const dx=(px-x)*k,dz=(pz-z)*k;return [dx*cos-dz*sin,dx*sin+dz*cos]}
      const cars=traffic?.drivers
      if(cars){
        const dot=Math.max(1.5,Math.min(3.6,2.6*k*1.8/sharp))*sharp,r2=(half-2*sharp)**2
        for(const paint of [false,true]){
          g.fillStyle=paint?'#ff6a55':'#fff4d6'
          for(let i=0;i<traffic.count;i++){
            const dx=(cars.X[i]-x)*k,dz=(cars.Z[i]-z)*k
            if(red[i]===paint&&dx*dx+dz*dz<r2&&cars.ON[i])g.fillRect(half+dx*cos-dz*sin-dot/2,half+dx*sin+dz*cos-dot/2,dot,dot)
          }
        }
      }
      for(const p of places){
        const [sx,sy]=screen(p.stop.x,p.stop.z)
        if(k<.3||Math.hypot(sx,sy)>rim-6*sharp)continue
        g.fillStyle='#fff3d7';g.fillRect(half+sx-5.5*sharp,half+sy-5.5*sharp,11*sharp,11*sharp)
        g.fillStyle='#d2362e';g.fillRect(half+sx-4*sharp,half+sy-4*sharp,8*sharp,8*sharp)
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
            g.fillStyle='#ffdf9f';g.fill();g.restore()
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
      g.lineWidth=4*sharp;g.lineJoin='round';g.strokeStyle='#141a2c';g.strokeText('N',nx,ny)
      g.fillStyle='#ffffff';g.fillText('N',nx,ny)
      g.translate(half,half);g.rotate(view-body)
      if(home)droneMark(g,9*sharp);else kittenMark(g,10*sharp)
    }
  }
}
