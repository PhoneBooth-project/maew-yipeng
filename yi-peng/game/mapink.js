// The city on paper, in the light colours of a map for the pocket, drawn from the very data the world of the game is built from:
// streets, houses, water and hills, and from maplabels.json the grounds of temples, schools and parks, the alleys, the airport.
// One painter for the big map (citymap.js) and the small round one (minimap.js). Lengths are metres; `c` is how many pixels of the
// page one metre gets, and it decides what is shown and how wide.
import {roadWidth} from './geography.js'

export const INK={
  land:'#ece8df',sea:'#cde6f1',water:'#92cbe9',bank:'#74b4d6',
  reserve:'#d3e5c3',wood:'#bfdcae',grass:'#cfe5bd',park:'#b9dfa6',golf:'#c4e4b2',sport:'#a8d5a0',cemetery:'#d3dcc9',zoo:'#c9e2b6',
  campus:'#e9e0c8',school:'#f0e4c6',hospital:'#f6d9d9',market:'#fbdcc0',church:'#e4dfec',temple:'#f8dca6',square:'#e2dacb',wall:'#b0603c',
  airport:'#dde0ea',apron:'#c9cedc',runway:'#aeb6c8',terminal:'#b7bfd4',
  house:'#d9d2c5',houseEdge:'#c3baab',hall:'#ebb969',hallEdge:'#c28d38',
  foot:'#bd8f6b',arrow:'#a99d8a',arrowFar:'#6d5a35',rail:'#8d8a92',
}
// Streets by weight, 5 the motorway and 0 the alley: fill, edge, from which scale on, and the least width in pixels at a scale.
export const STREET=[
  {fill:'#faf8f4',edge:'#d5cec1',from:.9,least:[[.9,1.1],[2,2.6]]},
  {fill:'#ffffff',edge:'#cfc7b8',from:.13,least:[[.13,.5],[.3,1.15],[.6,2.3],[1,3.4]]},
  {fill:'#ffffff',edge:'#c2b9a8',from:.075,least:[[.075,.8],[.2,1.9],[.5,3.3],[1,4.8]]},
  {fill:'#fff0b0',edge:'#d3ba6c',from:.045,least:[[.045,.8],[.1,1.7],[.3,3.3],[1,5.4]]},
  {fill:'#fedb80',edge:'#d6a53c',from:0,least:[[.04,1.2],[.1,2.3],[.3,3.9],[1,6]]},
  {fill:'#fdc267',edge:'#d98a2c',from:0,least:[[.04,1.6],[.1,2.9],[.3,4.7],[1,6.6]]},
]
const WEIGHT={motorway:5,trunk:5,primary:4,secondary:3,tertiary:2,unclassified:1,residential:1,service:0}
export const weight=k=>k.endsWith('_link')?Math.max(1,(WEIGHT[k.slice(0,-5)]??1)-1):WEIGHT[k]??1
const {min,max,floor,ceil,hypot,abs}=Math
export const clamp=(v,a,b)=>max(a,min(b,v))
export const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t))
// Between the stops of a table in equal steps of doubling.
export function ramp(stops,c){
  if(c<=stops[0][0])return stops[0][1]
  for(let i=1;i<stops.length;i++)if(c<=stops[i][0]){
    const [a,u]=stops[i-1],[b,v]=stops[i];return u+(v-u)*Math.log(c/a)/Math.log(b/a)
  }
  return stops.at(-1)[1]
}
// How wide a street is on paper, in pixels of the page: its true width as soon as that is more than the least.
export const inkWidth=(road,c,w=weight(road.k))=>max(ramp(STREET[w].least,c),roadWidth(road)*c*(w>2?.96:.9))

export function box(p){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const [x,z] of p){if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z}
  return {p,x0,x1,z0,z1}
}
// A row of numbers of maplabels.json: the first point, then steps, in decimetres.
export function points(row,from=0){
  const p=[];let x=0,z=0
  for(let i=from;i<row.length;i+=2){x+=row[i];z+=row[i+1];p.push([x/10,z/10])}
  return p
}
const touches=(b,x0,z0,x1,z1,pad=0)=>b.x1>x0-pad&&b.x0<x1+pad&&b.z1>z0-pad&&b.z0<z1+pad
const cell=96,key=(i,j)=>i*8192+j
const INLAND=[-4900,-6500,4850,4150]

// extra: maplabels.json, or nothing. picture: what photo() below gives, or nothing.
export function mapInk(city,houses,geo,coast,extra=null){
  const cells=new Map()
  for(let i=0;i<houses.n;i++){
    const p=houses.start[i]*2,k=key(floor(houses.xz[p]/cell),floor(houses.xz[p+1]/cell)),list=cells.get(k)
    if(list)list.push(i);else cells.set(k,[i])
  }
  const roads=city.roads.map(road=>({...box(road.p),road,w:weight(road.k)}))
  const water=city.water.map(box),land=box(coast.land)
  const grounds=[],order=['reserve','wood','grass','golf','zoo','park','campus','cemetery','school','hospital','church','market','temple','sport','square']
  for(const kind of order){
    // Woods and reserves on the mountain were cut off at the edge of an older map; the relief is green enough without them.
    for(const row of extra?.areas?.[kind]??[]){const b=box(points(row));if(!/^(reserve|wood)$/.test(kind)||b.x0>-8600)grounds.push({...b,kind})}
    if(kind==='park')for(const p of city.parks??[])grounds.push({...box(p),kind})
  }
  const walls=(extra?.areas?.wall??[]).map(r=>box(points(r)))
  const alleys=(extra?.lines?.alley??[]).map(r=>box(points(r))),paths=(extra?.lines?.foot??[]).map(r=>box(points(r))),rails=(extra?.lines?.rail??[]).map(r=>box(points(r)))
  const lights=[];for(let i=0;i<(extra?.lights?.length??0);i+=2)lights.push([extra.lights[i],extra.lights[i+1]])
  const brooks=(extra?.water??[]).map(([n,e,row,drawn=1])=>({...box(points(row)),n,e,drawn,wide:n==='คูเมือง'?7:/^แม่น้ำ|^น้ำแม่คาว/.test(n)?9:/^คลองชล/.test(n)?8:/^คลองแม่ข่า/.test(n)?6:3.4}))
  const port=extra?.airport&&{outline:box(points(extra.airport.outline)),runway:{...box(points(extra.airport.runway.p)),w:extra.airport.runway.w,name:extra.airport.runway.name},
    taxiways:extra.airport.taxiways.map(r=>({...box(points(r,1)),w:r[0]})),aprons:extra.airport.aprons.map(r=>box(points(r))),terminal:extra.airport.terminal.map(r=>box(points(r)))}
  const trace=(g,p)=>{g.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)g.lineTo(p[i][0],p[i][1])}
  const shape=(g,p)=>{trace(g,p);g.closePath()}

  // The slopes of Doi Suthep, one point every 40 m, with light from the north-west as on every map: made once, when first needed.
  let slopes
  const S=40,HX=-16000,HZ=-9400,HW=574,HH=412
  function hills(){
    if(slopes)return slopes
    const c=document.createElement('canvas');c.width=HW;c.height=HH
    const g=c.getContext('2d'),img=g.createImageData(HW,HH),d=img.data,h=new Float32Array((HW+2)*(HH+2))
    for(let j=0;j<HH+2;j++)for(let i=0;i<HW+2;i++)h[j*(HW+2)+i]=geo.hill(HX+(i-.5)*S,HZ+(j-.5)*S)
    for(let j=0;j<HH;j++)for(let i=0;i<HW;i++){
      const o=(j+1)*(HW+2)+i+1,high=h[o],dx=(h[o+1]-h[o-1])/(2*S),dz=(h[o+HW+2]-h[o-HW-2])/(2*S),l=hypot(dx,dz,1)
      const light=clamp((.52*dx+.52*dz+.68)/l,0,1),t=smooth(high/900),q=(j*HW+i)*4,k=.62+.56*light
      d[q]=clamp((214-66*t)*k,0,255);d[q+1]=clamp((230-40*t)*k,0,255);d[q+2]=clamp((196-62*t)*k,0,255);d[q+3]=255*smooth((high-14)/90)
    }
    g.putImageData(img,0,0)
    return slopes=c
  }

  // Everything between (x0,z0) and (x1,z1) onto g, which already counts in metres. small: for the round map, which shows houses
  // from farther away.
  function paint(g,x0,z0,x1,z1,c,{style='map',arrows=true,small=false,picture=null}={}){
    const px=1/c,near=smooth((c-.36)/.34),inland=x0>INLAND[0]&&z0>INLAND[1]&&x1<INLAND[2]&&z1<INLAND[3]
    const seen=(b,pad=0)=>touches(b,x0,z0,x1,z1,pad),photo=style!=='map'&&picture
    const lots=(list,fill,edge,width)=>{
      let any=false
      g.beginPath();for(const b of list)if(seen(b)){shape(g,b.p);any=true}
      if(!any)return
      if(fill){g.fillStyle=fill;g.fill()}
      if(edge){g.strokeStyle=edge;g.lineWidth=width*px;g.stroke()}
    }
    const lines=(list,ink,width,dash)=>{
      let any=false
      g.beginPath();for(const b of list)if(seen(b,width))(trace(g,b.p),any=true)
      if(!any)return
      g.strokeStyle=ink;g.lineWidth=width;g.setLineDash(dash?dash.map(v=>v*px):[]);g.stroke();g.setLineDash([])
    }
    g.lineJoin=g.lineCap='round'
    if(photo){picture.paint(g,x0,z0,x1,z1,c,{style,roads,water,cells,houses,trees:city.trees??[],walls,brooks,port,seen,shape,trace,lines,lots});return}

    // Land, and the sea where the dream begins.
    g.fillStyle=inland?INK.land:INK.sea;g.fillRect(x0,z0,x1-x0,z1-z0)
    if(!inland){g.beginPath();shape(g,land.p);g.fillStyle=INK.land;g.fill()}
    if(x0<-3300){
      g.save()
      if(!inland){g.beginPath();shape(g,land.p);g.clip()}
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(hills(),HX,HZ,HW*S,HH*S)
      g.restore()
    }
    // What the real map shows beyond the shore of the dream lies under water here.
    if(!inland){g.save();g.beginPath();shape(g,land.p);g.clip()}
    let kind='',list=[]
    const wash=()=>{
      if(list.length){
        g.globalAlpha=kind==='reserve'?.5:kind==='wood'&&x0<-3300?.55:1
        g.beginPath();for(const b of list)shape(g,b.p)
        g.fillStyle=INK[kind];g.fill();g.globalAlpha=1
        if(kind==='temple'&&c>.5){g.strokeStyle='#e0b368';g.lineWidth=px*.9;g.stroke()}
      }
      list=[]
    }
    for(const b of grounds){
      if(b.kind!==kind){wash();kind=b.kind}
      // From far away only what is still a spot of colour.
      if(seen(b)&&max(b.x1-b.x0,b.z1-b.z0)*c>4)list.push(b)
    }
    wash()
    if(port&&seen(port.outline)){
      lots([port.outline],INK.airport)
      lots(port.aprons,INK.apron)
      for(const t of port.taxiways)if(seen(t,t.w))lines([t],INK.apron,max(t.w,1.1*px))
      lines([port.runway],INK.runway,max(port.runway.w,2.4*px))
      if(c>.09)lines([port.runway],'#ffffff',max(1.2,.9*px),[7,6])
      lots(port.terminal,INK.terminal,c>.4&&'#8f9ab8',.9)
    }
    if(c>.07)for(const b of brooks)if(b.drawn&&seen(b,b.wide)&&(b.wide>5||c>.22))lines([b],INK.water,max(b.wide,(b.wide>5?1.3:.9)*px))
    lots(water,INK.water,c>.28&&INK.bank,.8)
    if(!inland)g.restore()

    // Houses, soft at first. A temple hall is gold already from far away.
    const wide=c>.4||small&&c>.18
    if(wide||c>.1){
      const plain=new Path2D(),halls=new Path2D();let any=false
      for(let u=floor(x0/cell)-1;u<=floor(x1/cell)+1;u++)for(let v=floor(z0/cell)-1;v<=floor(z1/cell)+1;v++)for(const h of cells.get(key(u,v))??[]){
        const hall=houses.flag[h]&1
        if(!hall&&!wide)continue
        const path=hall?halls:plain,a=houses.start[h],b=houses.start[h+1];any=true
        path.moveTo(houses.xz[a*2],houses.xz[a*2+1])
        for(let q=a+1;q<b;q++)path.lineTo(houses.xz[q*2],houses.xz[q*2+1])
        path.closePath()
      }
      if(any){
        g.globalAlpha=small?1:max(near,.25)
        g.fillStyle=INK.house;g.fill(plain)
        if(c>1.05){g.strokeStyle=INK.houseEdge;g.lineWidth=.8*px;g.stroke(plain)}
        g.globalAlpha=1
        g.fillStyle=INK.hall;g.fill(halls)
        if(c>.8){g.strokeStyle=INK.hallEdge;g.lineWidth=.8*px;g.stroke(halls)}
      }
    }
    lots(walls,INK.wall,c<1.4&&INK.wall,1.3)
    if(c>.62){
      lines(alleys,STREET[0].edge,max(3.6,2.3*px));lines(alleys,STREET[0].fill,max(3.6-1.3*px,1.2*px))
      if(c>1)lines(paths,INK.foot,1.25*px,[3.4,2.6])
    }
    // Every edge before every fill, so that streets run into each other without a line between them.
    const rows=STREET.map(()=>new Map())
    for(const r of roads){
      const s=STREET[r.w]
      if(c<s.from||!seen(r,14))continue
      const w=inkWidth(r.road,c,r.w),k=w.toFixed(1);let e=rows[r.w].get(k)
      if(!e)rows[r.w].set(k,e={w,path:new Path2D()})
      trace(e.path,r.p)
    }
    for(const edge of [true,false])for(let i=0;i<rows.length;i++)for(const {w,path} of rows[i].values()){
      const line=w<1.9?0:clamp(.35+w*.13,.6,1.15)
      if(edge&&!line)continue
      g.strokeStyle=STREET[i][edge?'edge':'fill'];g.lineWidth=(edge?w+2*line:w)*px;g.stroke(path)
    }
    if(rails.length&&c>.05){
      lines(rails,INK.rail,max(1.6,1.5*px))
      if(c>.3)lines(rails,'#ffffff',max(.9,.8*px),[5,5])
    }
    // Traffic lights at the junctions that have them.
    if(c>1.3&&!small){
      const s=1/c,r=(x,z,w,h)=>{g.beginPath();g.roundRect(x-w/2*s,z-h/2*s,w*s,h*s,2.4*s)}
      for(const [x,z] of lights)if(x>x0-20&&x<x1+20&&z>z0-20&&z<z1+20){
        r(x,z,9,17);g.fillStyle='#ffffff';g.fill();r(x,z,7,15);g.fillStyle='#5b5f66';g.fill()
        for(const [k,ink] of [[-1,'#e8503f'],[0,'#f5b52e'],[1,'#3fae62']]){g.beginPath();g.arc(x,z+k*4.5*s,1.75*s,0,7);g.fillStyle=ink;g.fill()}
      }
    }
    // Which way a one-way street goes.
    if(arrows&&c>(small?.5:.2)){
      const l=5.2*px,b=2.7*px
      g.beginPath()
      for(const r of roads){
        // The wide ones first: from far away only those.
        if(!r.road.one||c<=(small?.8:.95)&&!/^(trunk|primary|secondary|tertiary)$/.test(r.road.k)||!seen(r,10))continue
        // Evenly along every piece of street, however short, so that two squares of the map agree.
        let long=0;for(let i=1;i<r.p.length;i++)long+=hypot(r.p[i][0]-r.p[i-1][0],r.p[i][1]-r.p[i-1][1])
        if(long*c<30)continue
        const step=long/max(1,Math.round(long*c/150));let left=step*.5
        for(let i=1;i<r.p.length;i++){
          const [ax,az]=r.p[i-1],[bx,bz]=r.p[i],d=hypot(bx-ax,bz-az)
          if(d<.5)continue
          const ux=(bx-ax)/d,uz=(bz-az)/d
          for(;left<d;left+=step){
            const x=ax+ux*left,z=az+uz*left
            if(x<x0-9||x>x1+9||z<z0-9||z>z1+9||left<l||d-left<l)continue
            g.moveTo(x-ux*l,z-uz*l);g.lineTo(x+ux*l,z+uz*l);g.moveTo(x+ux*(l-b)-uz*b,z+uz*(l-b)+ux*b);g.lineTo(x+ux*l,z+uz*l);g.lineTo(x+ux*(l-b)+uz*b,z+uz*(l-b)-ux*b)
          }
          left-=d
        }
      }
      g.strokeStyle=c>.95?INK.arrow:INK.arrowFar;g.lineWidth=(c>.95?1.35:1.6)*px;g.stroke()
    }
  }
  return {paint,roads,brooks,port,grounds,cells,houses,city,lights}
}

// The town from above, 10 metres a pixel (Sentinel-2, box in metres of the game). From close up that would only be a blur: there
// our own houses take its colours and lie over it, with a shadow, and the streets with them.
export function photo(image,[bx0,bz0,bx1,bz1],west=null){
  const small=document.createElement('canvas');small.width=image.width;small.height=image.height
  const s=small.getContext('2d',{willReadFrequently:true});s.drawImage(image,0,0)
  const W=small.width,H=small.height,sheet=s.getImageData(0,0,W,H),data=sheet.data
  // The edges a little clearer: every point goes away from the mean of its four neighbours.
  {
    const was=new Uint8ClampedArray(data),row=W*4
    for(let j=1;j<H-1;j++)for(let i=row*j+4,end=row*(j+1)-4;i<end;i++){
      if((i&3)===3)continue
      data[i]=was[i]*1.72-(was[i-4]+was[i+4]+was[i-row]+was[i+row])*.18+3
    }
    s.putImageData(sheet,0,0)
  }
  const colour=(x,z)=>{
    const i=clamp(floor((x-bx0)/(bx1-bx0)*W),0,W-1),j=clamp(floor((z-bz0)/(bz1-bz0)*H),0,H-1),o=(j*W+i)*4
    return [data[o],data[o+1],data[o+2]]
  }
  // A roof in the picture is mixed with the yard beside it: a little more colour and light than there.
  function roof(x,z,i){
    const [r,g,b]=colour(x,z),m=(r+g+b)/3,k=(.98+((i*2654435761>>>0)%100)/700),f=v=>clamp(((v-m)*1.22+m*.93+17)*k,38,236)|0
    return [f(r+3),f(g-1),f(b)]
  }
  const roofs=new Map()
  // The side of a roof that is turned away from the sun is darker: half of every small house, along its longer side.
  function ridges(g,x0,z0,x1,z1,cells,{start,xz},c){
    const dark=new Path2D(),line=new Path2D()
    for(let u=floor(x0/cell)-1;u<=floor(x1/cell)+1;u++)for(let v=floor(z0/cell)-1;v<=floor(z1/cell)+1;v++)for(const h of cells.get(key(u,v))??[]){
      const a=start[h];if(start[h+1]-a!==4)continue
      const p=[0,1,2,3].map(k=>[xz[(a+k)*2],xz[(a+k)*2+1]]),l0=hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]),l1=hypot(p[2][0]-p[1][0],p[2][1]-p[1][1])
      if(max(l0,l1)>34||min(l0,l1)<4)continue
      const q=l0>=l1?p:[p[1],p[2],p[3],p[0]],m=[(q[1][0]+q[2][0])/2,(q[1][1]+q[2][1])/2],n=[(q[3][0]+q[0][0])/2,(q[3][1]+q[0][1])/2]
      const far=(q[0][0]+q[1][0])*-.62+(q[0][1]+q[1][1])*-.78>(q[2][0]+q[3][0])*-.62+(q[2][1]+q[3][1])*-.78?[q[0],q[1]]:[q[3],q[2]]
      dark.moveTo(...far[0]);dark.lineTo(...far[1]);dark.lineTo(...m);dark.lineTo(...n);dark.closePath();line.moveTo(...m);line.lineTo(...n)
    }
    g.fillStyle='#0000001f';g.fill(dark);g.strokeStyle='#ffffff40';g.lineWidth=1/c;g.stroke(line)
  }
  function paint(g,x0,z0,x1,z1,c,{style,roads,water,cells,houses,trees,walls,brooks,port,seen,shape,trace,lines,lots}){
    const px=1/c,over=smooth((c-.13)/.36),shades=c<.36?24:c<.8?12:6,step=v=>min(250,Math.round(v/shades)*shades)
    g.fillStyle='#5a6a55';g.fillRect(x0,z0,x1-x0,z1-z0)
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
    // west: {image, box}, the coarser picture that goes on behind the ridge.
    if(west&&x0<bx0){const [a,b,d,e]=west.box;g.drawImage(west.image,a,b,d-a,e-b)}
    g.drawImage(small,bx0,bz0,bx1-bx0,bz1-bz0)
    if(over>.02){
      g.globalAlpha=over
      for(const b of brooks)if(b.drawn&&b.wide>5&&seen(b,b.wide))lines([b],'#5d6b56',b.wide)
      lots(water,'#5f7363','#4d5e50',1.2)
      const path=new Path2D(),wide=new Map()
      for(const r of roads)if(r.w>0&&seen(r,14)){
        const w=roadWidth(r.road).toFixed(1);let p=wide.get(w);if(!p)wide.set(w,p=new Path2D());trace(p,r.p)
      }
      for(const [w,p] of wide){g.strokeStyle='#a5a097';g.lineWidth=+w+2.6;g.stroke(p)}
      for(const [w,p] of wide){g.strokeStyle='#8a8783';g.lineWidth=+w;g.stroke(p)}
      if(port&&c>.5){lots(port.aprons,'#aaa69d');for(const t of port.taxiways)if(seen(t,t.w))lines([t],'#a09c94',t.w);lines([port.runway],'#77787a',port.runway.w);lines([port.runway],'#e8e8e2',1.2,[30*c,20*c])}
      // The sun of that morning stood in the south-east: shadows fall to the north-west. From farther away a house is a few dots,
      // and a plain box in its colour is quicker by far.
      const byInk=new Map(),tiny=c<.36,{xz,start,height,flag}=houses
      if(tiny)g.fillStyle='#161d18'
      const small=[]
      for(let u=floor(x0/cell)-1;u<=floor(x1/cell)+1;u++)for(let v=floor(z0/cell)-1;v<=floor(z1/cell)+1;v++)for(const h of cells.get(key(u,v))??[]){
        const a=start[h],b=start[h+1],t=height[h]*.62,ox=-.62*t,oz=-.78*t
        let x=0,z=0,l=1e9,r=-1e9,o=1e9,w=-1e9
        for(let q=a;q<b;q++){const p=xz[q*2],s=xz[q*2+1];x+=p;z+=s;if(p<l)l=p;if(p>r)r=p;if(s<o)o=s;if(s>w)w=s}
        let ink=roofs.get(h)
        if(!ink){ink=roof(x/(b-a),z/(b-a),h);if(flag[h]&1){ink[0]=min(238,ink[0]+17);ink[2]=max(30,ink[2]-14)}roofs.set(h,ink)}
        // Fewer shades from farther away: every shade is a drawing of its own.
        const shade='rgb('+step(ink[0])+' '+step(ink[1])+' '+step(ink[2])+')'
        if(tiny){
          if((r-l)*c<1.3)continue
          const i=(r-l)*.07,j=(w-o)*.07;g.globalAlpha=over*.4;g.fillRect(l+ox,o+oz,r-l,w-o);small.push(shade,l+i,o+j,r-l-2*i,w-o-2*j);continue
        }
        path.moveTo(xz[a*2]+ox,xz[a*2+1]+oz);for(let q=a+1;q<b;q++)path.lineTo(xz[q*2]+ox,xz[q*2+1]+oz);path.closePath()
        let p=byInk.get(shade);if(!p)byInk.set(shade,p=new Path2D())
        p.moveTo(xz[a*2],xz[a*2+1]);for(let q=a+1;q<b;q++)p.lineTo(xz[q*2],xz[q*2+1]);p.closePath()
      }
      g.globalAlpha=over
      for(let i=0;i<small.length;i+=5){g.fillStyle=small[i];g.fillRect(small[i+1],small[i+2],small[i+3],small[i+4])}
      if(!tiny){g.fillStyle='#161d18';g.globalAlpha=over*.45;g.fill(path);g.globalAlpha=over}
      for(const [ink,p] of byInk){g.fillStyle=ink;g.fill(p);if(c>.7){g.strokeStyle='#ffffff2e';g.lineWidth=.9*px;g.stroke(p)}}
      if(c>1.1)ridges(g,x0,z0,x1,z1,cells,houses,c)
      if(c>.7){
        const dark=new Path2D(),leaf=new Path2D()
        for(const [x,z] of trees)if(x>x0-6&&x<x1+6&&z>z0-6&&z<z1+6){dark.moveTo(x+2.4,z-1.4);dark.arc(x-1.4,z-1.8,3.8,0,7);leaf.moveTo(x+3.7,z);leaf.arc(x,z,3.7,0,7)}
        g.fillStyle='#1c241c66';g.fill(dark);g.fillStyle='#4f7440';g.fill(leaf)
      }
      lots(walls,'#9c5a3c','#7c4630',.8)
      g.globalAlpha=1
    }
    if(style!=='hybrid')return
    for(const r of [1,2,3,4,5]){
      if(c<[0,.24,.1,.05,0,0][r])continue
      const p=new Path2D();let any=false
      for(const q of roads)if(q.w===r&&seen(q,14)){trace(p,q.p);any=true}
      if(!any)continue
      const w=ramp([[.05,[0,.5,.7,1,1.5,2][r]],[.3,[0,.7,1.2,1.7,2.3,2.8][r]],[1.5,[0,1.5,2.2,2.8,3.4,4][r]]],c)
      g.strokeStyle='#0c141a80';g.lineWidth=(w+1.5)*px;g.stroke(p)
      g.strokeStyle=['','#ffffffa6','#ffffffd0','#ffeebd','#ffd98a','#ffc469'][r];g.lineWidth=w*px;g.stroke(p)
    }
  }
  return {paint,colour}
}

// Squares of the map, painted when they are first wanted, the nearest first, and kept while they are in use.
//   size: metres; scale: pixels of the canvas for a metre; c: the scale the drawing is made for
export function tileStore(ink,keep=96){
  const tiles=new Map(),wanted=[],spare=[]
  return {
    get waiting(){return wanted.length},get painted(){return tiles.size},keep,
    get(k,make){
      const t=tiles.get(k)
      if(t){tiles.delete(k);tiles.set(k,t);return t.canvas}
      if(make&&!wanted.some(w=>w.k===k))wanted.push({k,...make})
      return null
    },
    // Paints for about `ms` milliseconds, one square at least and `most` of them: what they cost in the graphics chip shows only later.
    // True if something new is there.
    work(ms=0,most=1){
      if(!wanted.length)return false
      const t0=performance.now()
      wanted.sort((a,b)=>b.far-a.far)
      do{
        const {k,x,z,size,scale,c,look}=wanted.pop(),px=ceil(size*scale-1e-6)
        const canvas=spare.pop()??document.createElement('canvas')
        if(canvas.width!==px||canvas.height!==px)canvas.width=canvas.height=px
        const g=canvas.getContext('2d',{alpha:false})
        g.setTransform(scale,0,0,scale,-x*scale,-z*scale)
        // The last row of dots may reach a little beyond the square: it is painted as well, or a dark line shows between two of them.
        ink.paint(g,x,z,x+px/scale,z+px/scale,c,look)
        tiles.set(k,{canvas})
        while(tiles.size>this.keep){const [old,t]=tiles.entries().next().value;tiles.delete(old);if(spare.length<6)spare.push(t.canvas)}
      }while(--most>0&&wanted.length&&performance.now()-t0<ms)
      wanted.length=0
      return true
    },
    // Forgets the oldest squares until `most` are left.
    trim(most){spare.length=0;while(tiles.size>most)tiles.delete(tiles.keys().next().value)},
  }
}
