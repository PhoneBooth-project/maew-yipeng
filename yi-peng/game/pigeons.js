// A flock of pigeons. They stand, walk and peck; when the kitten comes running, the whole flock claps up, circles over the
// square and lands again. Five draws for all birds: bodies, left wings, right wings, legs, and the soft shadow under each.
import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,
  MeshBasicMaterial,MeshStandardMaterial,Quaternion,Vector3} from 'three'
import {UNSEEN} from './sight.js'

export const BIRDS=14
// How far the neck bends until the beak is on the ground.
const PECK=1.28,SIZE=.78,TAU=2*Math.PI,SIDES=10
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>(x=clamp(x),x*x*(3-2*x)),mix=(a,b,k)=>a+(b-a)*k

// Points and colours of one mesh, without shared corners between parts.
function shape(){
  const position=[],color=[],index=[],shells=[]
  return {
    // What `draw` adds disappears into the body while the bird flies.
    shell(draw){const from=position.length/3;draw();shells.push([from,position.length/3])},
    point(x,y,z,c){position.push(x,y,z);c=new Color(c);color.push(c.r,c.g,c.b);return position.length/3-1},
    face(a,b,c,d){index.push(a,b,c);if(d!==undefined)index.push(a,c,d)},
    tube(rings,beside=0){
      const rows=rings.map(([z,y,rx,ry,c],i)=>{
        // Each ring stands across the path from tail to beak, so the neck keeps its width while it climbs.
        const from=rings[Math.max(0,i-1)],to=rings[Math.min(rings.length-1,i+1)],dz=to[0]-from[0],dy=to[1]-from[1],l=Math.hypot(dy,dz)
        return Array.from({length:SIDES},(_,k)=>{
          const a=k/SIDES*TAU,s=Math.sin(a)*ry
          return this.point(beside+Math.cos(a)*rx,y+s*dz/l,z-s*dy/l,c)
        })
      })
      for(let i=1;i<rows.length;i++)for(let k=0;k<SIDES;k++){
        const n=(k+1)%SIDES
        this.face(rows[i-1][k],rows[i-1][n],rows[i][n],rows[i][k])
      }
      for(const [row,turn] of [[rows[0],1],[rows.at(-1),0]])for(let k=2;k<SIDES;k++)
        turn?this.face(row[0],row[k],row[k-1]):this.face(row[0],row[k-1],row[k])
    },
    box(x,y,z,w,h,d,c){
      const p=[-1,1].flatMap(i=>[-1,1].flatMap(j=>[-1,1].map(k=>this.point(x+i*w/2,y+j*h/2,z+k*d/2,c))))
      for(const f of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])this.face(...f.map(i=>p[i]))
    },
    done(){
      const g=new BufferGeometry()
      g.setAttribute('position',new Float32BufferAttribute(position,3))
      g.setAttribute('color',new Float32BufferAttribute(color,3))
      g.setAttribute('shell',new Float32BufferAttribute(Array.from({length:position.length/3},(_,i)=>Number(shells.some(([a,b])=>i>=a&&i<b))),1))
      g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere()
      return g
    }
  }
}

// Along, height, half width, half height, colour: rump, back, breast, the green and violet neck, head.
const RINGS=[[-.17,.16,.035,.02,'#6d7884'],[-.12,.175,.065,.05,'#a4b0bc'],[-.04,.17,.09,.085,'#97a3b0'],[.04,.182,.093,.094,'#7c8894'],
  [.095,.222,.077,.079,'#5d6b83'],[.128,.28,.048,.05,'#2f7a5f'],[.142,.325,.033,.036,'#6a4f86'],[.155,.352,.035,.036,'#566270'],
  [.176,.368,.036,.034,'#5c6876'],[.198,.366,.026,.025,'#626e7c'],[.212,.36,.013,.013,'#e8e4dc']]
function bodyShape(){
  const s=shape()
  s.tube(RINGS)
  s.tube([[.208,.36,.012,.011,'#e8e4dc'],[.234,.354,.009,.008,'#45444a'],[.258,.344,.002,.003,'#39383d']])
  // The tail is a fan with a dark edge.
  const rows=[[-.13,.165,.045,'#9ba7b4'],[-.27,.146,.06,'#8b97a4'],[-.3,.142,.064,'#343a43'],[-.36,.134,.058,'#2c323a']]
    .map(([z,y,w,c])=>[-1,-.4,.4,1].map(k=>s.point(k*w,y-Math.abs(k)*.008,z,c)))
  for(let i=1;i<rows.length;i++)for(let k=1;k<4;k++)s.face(rows[i-1][k-1],rows[i-1][k],rows[i][k],rows[i][k-1])
  for(const side of [-1,1])s.tube([[.17,.374,.001,.001,'#e8641c'],[.178,.374,.0085,.0085,'#f07a22'],[.186,.374,.001,.001,'#e8641c']],side*.031)
  s.shell(()=>{for(const side of [-1,1])foldedWing(s,side)})
  return s.done()
}
// A folded wing lies on the flank like a bowl, with its long feathers over the tail and two dark bars across.
function foldedWing(s,side){
  const light='#aab5c0',grey='#9aa6b3',bar='#2f353e',tip='#353b44'
  // Along; from which height on the flank to which, in degrees over the horizontal; colour.
  const rows=[[.088,8,34,light],[.055,-20,60,light],[0,-30,78,light],[-.034,-30,80,grey],[-.042,-30,80,bar],[-.062,-28,81,bar],[-.07,-27,81,grey],
    [-.098,-24,82,grey],[-.106,-23,82,bar],[-.13,-20,82,bar],[-.138,-19,82,grey],[-.17,-14,80,grey],[-.18,-12,80,tip],[-.225,-4,74,tip],[-.285,18,58,tip]]
  const girth=z=>{
    // Behind the body the feathers go on straight.
    if(z<-.12){const k=(-.12-z)/.165;return [mix(.175,.162,k),mix(.065,.022,k),mix(.05,.016,k)]}
    const i=RINGS.findIndex(r=>r[0]>z),a=RINGS[i-1],b=RINGS[i],k=(z-a[0])/(b[0]-a[0])
    return [1,2,3].map(n=>mix(a[n],b[n],k))
  }
  const net=rows.map(([z,low,high,c],i)=>[0,.34,.7,1].map(k=>{
    const [y,rx,ry]=girth(z),a=mix(low,high,k)*Math.PI/180,off=i===0?1:1.07+.05*Math.sin(Math.PI*k)
    return s.point(side*Math.cos(a)*(rx*off+.002),y+Math.sin(a)*(ry*off+.002),z,c)
  }))
  for(let i=1;i<net.length;i++)for(let k=1;k<4;k++){
    const f=[net[i-1][k-1],net[i-1][k],net[i][k],net[i][k-1]]
    s.face(...(side>0?f:f.reverse()))
  }
}
// The left wing, spread: from the shoulder at 0 along +x, its front edge toward +z. Two dark bars near the back edge.
function wingShape(side){
  const s=shape(),rows=[[0,.05,-.085],[.08,.068,-.096],[.16,.07,-.088],[.23,.047,-.08],[.3,.008,-.066],[.34,-.03,-.046]]
    .map(([x,front,back])=>[0,.4,.55,.64,.76,.86,1].map((k,i)=>{
      const bar=i===3||i===5,tip=x>.2
      return s.point(side*x,.012*Math.sin(Math.PI*k),mix(front,back,k),tip?(k>.3?'#353b44':'#7a8692'):bar&&x<.17?'#2f353e':k<.3?'#aab5c0':'#9aa6b3')
    }))
  for(let i=1;i<rows.length;i++)for(let k=1;k<7;k++){
    const f=[rows[i-1][k-1],rows[i][k-1],rows[i][k],rows[i-1][k]]
    s.face(...(side>0?f:f.reverse()))
  }
  return s.done()
}
function legShape(){
  const s=shape(),red='#c0483f'
  for(const x of [-.034,.034]){
    s.box(x,.06,0,.0105,.1,.0105,red)
    for(const [dx,dz] of [[-.02,.036],[0,.044],[.02,.036],[0,-.026]])s.box(x+dx/2,.008,dz/2+.004,Math.abs(dx)+.009,.012,Math.abs(dz)+.009,red)
  }
  return s.done()
}

// Dark in the middle, nothing at the rim.
function blotShape(){
  const g=new BufferGeometry(),p=[0,0,0],c=[.02,.008,.025,.8],index=[],n=14
  for(const [r,dark] of [[.5,.6],[1,0]])for(let i=0;i<n;i++){
    const a=i/n*TAU
    p.push(.11*r*Math.cos(a),0,-.02+.2*r*Math.sin(a));c.push(.02,.008,.025,dark)
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n,a=1+i,b=1+next,far=n+a,beyond=n+b
    index.push(0,b,a, a,b,beyond, a,beyond,far)
  }
  g.setAttribute('position',new Float32BufferAttribute(p,3));g.setAttribute('color',new Float32BufferAttribute(c,4))
  g.setIndex(index);g.computeBoundingSphere()
  return g
}

// The neck bends by the first number of `pose`: a bird that pecks puts its beak on the ground, a walking one nods. With the
// second, the folded wings go away under the open ones.
function neckMaterial(){
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.62,side:DoubleSide})
  material.onBeforeCompile=s=>{
    const turn='float nod=pose.x*smoothstep(.02,.14,position.z)*smoothstep(.16,.27,position.y);mat2 neck=mat2(cos(nod),-sin(nod),sin(nod),cos(nod));'
    s.vertexShader='attribute vec2 pose;attribute float shell;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+turn+'objectNormal.zy=neck*objectNormal.zy;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n{'+turn+'transformed.zy=vec2(.045,.19)+neck*(transformed.zy-vec2(.045,.19));transformed.xy=mix(transformed.xy,vec2(0.,.17),shell*pose.y);}')
  }
  material.customProgramCacheKey=()=>'pigeon-neck'
  return material
}

const UP=new Vector3(0,1,0),SIDE=new Vector3(1,0,0),AHEAD=new Vector3(0,0,1)
// A folded wing lies along the flank with its tip over the tail.
const FOLDED=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-.05,-.06,-1).normalize(),
  new Vector3(.94,.35,-.068).normalize(),new Vector3(.35,-.94,.04).normalize()))
const mirrored=q=>new Quaternion(q.x,-q.y,-q.z,q.w)
let parts
const shared=()=>parts??={body:bodyShape(),left:wingShape(1),right:wingShape(-1),legs:legShape(),blot:blotShape(),neck:neckMaterial(),
  dark:new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),
  plain:new MeshStandardMaterial({vertexColors:true,roughness:.72,side:DoubleSide})}

export class PigeonFlock{
  constructor(mark,parent,index){
    const group=this.group=new Group()
    group.name=`PigeonFlock_${index}`
    group.position.copy(mark.pos)
    parent.add(group)
    let seed=1000+index*77
    this.random=()=>(seed=seed*16807%2147483647)/2147483647
    const p=shared(),body=p.body.clone()
    this.pose=new InstancedBufferAttribute(new Float32Array(2*BIRDS),2)
    body.setAttribute('pose',this.pose)
    const add=(name,geometry,material)=>{
      const mesh=new InstancedMesh(geometry,material,BIRDS)
      mesh.name='pigeon_'+name
      mesh.castShadow=mesh.receiveShadow=true
      mesh.frustumCulled=false
      group.add(mesh)
      return mesh
    }
    this.body=add('body',body,p.neck);this.left=add('leftWing',p.left,p.plain);this.right=add('rightWing',p.right,p.plain);this.legs=add('legs',p.legs,p.plain)
    this.blot=add('shadow',p.blot,p.dark)
    this.blot.castShadow=this.blot.receiveShadow=false
    // The wet floor shows the bird, not its shadow.
    this.blot.layers.set(UNSEEN)
    // Most are blue-grey, some darker, one brown and one nearly white.
    const coats=['#ffffff','#e2e6ea','#8d949c','#ffffff','#c9ced4','#7d838c','#ffffff','#d8b295']
    this.birds=[]
    for(let i=0;i<BIRDS;i++){
      const bird={i,yaw:this.random()*TAU,phase:this.random()*TAU,mood:'stand',until:this.random()*2,bow:0,...this.spot()}
      this.birds.push(bird)
      const coat=new Color(i===9?'#ffffff':coats[i%8]);if(i===9)coat.multiplyScalar(1.9)
      for(const mesh of [this.body,this.left,this.right])mesh.setColorAt(i,coat)
    }
    this.air=null;this.last=null;this.before=new Vector3();this.still=9
  }
  // A free place on the ground, not on another bird.
  spot(){
    let x,z,tries=0
    do{const a=this.random()*TAU,r=1.75*Math.sqrt(this.random());x=r*Math.sin(a);z=r*Math.cos(a)}
    while(++tries<24&&this.birds.some(b=>Math.hypot(b.x-x,b.z-z)<.42||b.goal&&Math.hypot(b.goal.x-x,b.goal.z-z)<.42))
    return {x,z}
  }
  // Returns true in the moment in which the flock flies up.
  update(seconds,kitten,camera){
    const dt=this.last===null?0:Math.max(0,Math.min(.1,seconds-this.last)),{group}=this,kx=kitten.x-group.position.x,kz=kitten.z-group.position.z
    const speed=dt?Math.hypot(kitten.x-this.before.x,kitten.z-this.before.z)/dt:0
    this.before.copy(kitten);this.last=seconds
    this.still=speed>.4?0:this.still+dt
    group.visible=group.position.distanceTo(camera??kitten)<110
    if(!group.visible){this.air=null;return false}
    const beside=Math.abs(kitten.y-group.position.y)<3
    let started=false
    if(!this.air&&beside&&this.still<.3&&this.birds.some(b=>Math.hypot(b.x-kx,b.z-kz)<1.5)){
      started=true
      const turn=this.random()<.5?-1:1
      this.air={until:seconds+9+3*this.random()}
      for(const b of this.birds)Object.assign(b,{goal:null,takeoff:seconds+Math.min(.45,.11*Math.hypot(b.x-kx,b.z-kz))+.12*this.random(),
        from:{x:b.x,z:b.z},angle:Math.atan2(b.x-kx,b.z-kz),radius:6+5*this.random(),height:4.6+2.6*this.random(),turn:turn*(.92+.22*this.random()),late:.7*this.random()})
      // Each knows its place on the ground again, no two the same.
      for(const b of this.birds)b.goal=null
      for(const b of this.birds)b.goal=this.spot()
    }
    // They wait in the air as long as somebody runs about where they want to land.
    if(this.air&&beside&&this.still<1.2&&Math.hypot(kx,kz)<4&&this.air.until-seconds<2.8)this.air.until=seconds+2.8
    let landed=Boolean(this.air)
    for(const b of this.birds)if(this.air?this.fly(b,seconds,dt):this.walk(b,seconds,dt))landed=false
    if(landed){this.air=null;for(const b of this.birds){b.goal=null;b.mood='stand';b.until=seconds+.4+1.6*this.random()}}
    for(const mesh of [this.body,this.left,this.right,this.legs,this.blot])mesh.instanceMatrix.needsUpdate=true
    this.pose.needsUpdate=true
    return started
  }
  walk(b,seconds,dt){
    if(seconds>b.until){
      const r=this.random()
      b.goal=null
      if(r<.46){b.mood='peck';b.from=seconds;b.until=seconds+.62*(2+Math.floor(3*this.random()))}
      else if(r<.78){b.mood='step';b.goal=this.spot();b.until=seconds+6}
      else{b.mood='stand';b.until=seconds+.8+2.2*this.random();b.look=b.yaw+1.6*(this.random()-.5)}
    }
    let bow=.06*Math.sin(seconds*1.7+b.phase),lift=0
    if(b.mood==='peck'){const k=((seconds-b.from)/.62)%1;bow=PECK*Math.sin(Math.PI*clamp(k*1.25))**.7}
    if(b.mood==='step'){
      const dx=b.goal.x-b.x,dz=b.goal.z-b.z,d=Math.hypot(dx,dz)
      if(d<.03)b.until=seconds
      else{
        b.look=Math.atan2(dx,dz)
        const go=Math.min(d,.34*dt*clamp(1.4-Math.abs(Math.atan2(Math.sin(b.look-b.yaw),Math.cos(b.look-b.yaw)))))
        b.x+=dx/d*go;b.z+=dz/d*go
        // Past the others, always on the same side.
        for(const o of this.birds){
          const ex=b.x-o.x,ez=b.z-o.z,e=Math.hypot(ex,ez)
          if(o===b||e>.36||e<1e-4)continue
          const push=(.36-e)*9*dt/e
          b.x+=(ex*.8-ez*.6)*push;b.z+=(ez*.8+ex*.6)*push
        }
        bow=.2+.26*Math.sin(seconds*12+b.phase);lift=.008*Math.abs(Math.sin(seconds*6+b.phase))
      }
    }
    if(b.look!==undefined)b.yaw+=Math.atan2(Math.sin(b.look-b.yaw),Math.cos(b.look-b.yaw))*Math.min(1,5*dt)
    b.bow+=(bow-b.bow)*Math.min(1,22*dt||1)
    this.put(b,b.x,lift,b.z,b.yaw,.06*Math.max(0,b.bow),0,0,0,1)
    return true
  }
  // True while the bird is in the air.
  fly(b,seconds,dt){
    const t=seconds-b.takeoff,left=this.air.until+b.late-seconds
    if(t<=0){this.put(b,b.x,0,b.z,b.yaw,0,0,0,0,1);return true}
    if(left<=0){b.x=b.goal.x;b.z=b.goal.z;b.bow=0;b.look=undefined;this.put(b,b.x,0,b.z,b.yaw,0,0,0,0,1);return false}
    const up=smooth(t/2),down=smooth(left/2.6),k=Math.min(up,down),ground=down<up?b.goal:b.from
    const a=b.angle+b.turn*t,x=mix(ground.x,b.radius*Math.sin(a),k),z=mix(ground.z,b.radius*Math.cos(a),k)
    const y=(b.height+.4*Math.sin(t*1.3+b.phase))*Math.min(1,k*1.08)
    const dx=x-b.x,dz=z-b.z
    if(Math.hypot(dx,dz)>.002){const to=Math.atan2(dx,dz);b.yaw+=Math.atan2(Math.sin(to-b.yaw),Math.cos(to-b.yaw))*Math.min(1,9*dt)}
    b.x=x;b.z=z;b.bow=.25*k
    // Hard beats going up and coming down, and short glides on the round.
    const glide=k>.97?smooth(3*Math.sin(t*1.1+b.phase)-1.2):0,beat=Math.sin(seconds*TAU*(7.5-2*k)+b.phase)
    const flap=mix(mix(1.2,.8,k)*beat+.12,.24,glide),open=Math.min(smooth(t/.13),smooth(left/.22))
    this.put(b,x,y,z,b.yaw,-.55*(1-k)*Math.min(1,t*5),-.42*k*Math.sign(b.turn),flap,open,left<1?smooth(2.2*(1-left)):1-smooth(t/.5))
    return true
  }
  put(b,x,y,z,yaw,pitch,roll,flap,open,legs){
    TURN.setFromAxisAngle(UP,yaw).multiply(Q.setFromAxisAngle(SIDE,pitch)).multiply(Q.setFromAxisAngle(AHEAD,roll))
    BIRD.compose(P.set(x,y,z),TURN,S.setScalar(SIZE))
    this.body.setMatrixAt(b.i,BIRD)
    this.pose.setXY(b.i,b.bow,open)
    for(const [mesh,side] of [[this.left,1],[this.right,-1]]){
      const folded=side>0?FOLDED:FOLDED_RIGHT
      Q.setFromAxisAngle(AHEAD,side*flap)
      WING.copy(folded).slerp(Q,open)
      mesh.setMatrixAt(b.i,M.compose(P.set(side*mix(.078,.06,open),mix(.222,.232,open),mix(.085,.05,open)),WING,S.setScalar(Math.max(.001,open))).premultiply(BIRD))
    }
    // It fades with the height.
    this.blot.setMatrixAt(b.i,M.compose(P.set(x,.004,z),Q.setFromAxisAngle(UP,yaw),S.setScalar(Math.max(.001,SIZE*(1-y/1.5)))))
    // The legs swing back and disappear into the belly.
    this.legs.setMatrixAt(b.i,M.compose(P.set(0,.1*(1-legs),0),Q.setFromAxisAngle(SIDE,1.5*(1-legs)),S.setScalar(Math.max(.02,legs))).premultiply(BIRD))
  }
}
const TURN=new Quaternion(),Q=new Quaternion(),WING=new Quaternion(),P=new Vector3(),S=new Vector3(),M=new Matrix4(),BIRD=new Matrix4(),FOLDED_RIGHT=mirrored(FOLDED)
