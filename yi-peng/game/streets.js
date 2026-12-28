import * as T from 'three'
import {UNSEEN} from './sight.js'
import {HILLS} from './beds.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const RIDE_LINE=[[780,355],[1080,439],[1340,465],[1676,490],[1940,476]]
const segmentDistance=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],q=dx*dx+dz*dz
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/q))
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)
}
export function onGateRiverRide(x,z,padding=54){
  for(let i=1;i<RIDE_LINE.length;i++)if(segmentDistance(x,z,RIDE_LINE[i-1],RIDE_LINE[i])<=padding)return true
  return false
}

// Assemble the small roadside objects once. Each kind shares one vertex-coloured
// mesh, with just the transforms in the camera's neighbourhood updated on travel.
function model(build){
  const parts=[]
  function part(shape,hex,x,y,z,rx=0,ry=0,rz=0){
    const geometry=shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    const color=new T.Color(hex),n=geometry.attributes.position.count
    const attribute=new T.BufferAttribute(new Float32Array(n*3),3)
    for(let i=0;i<n;i++)attribute.setXYZ(i,color.r,color.g,color.b)
    geometry.setAttribute('color',attribute)
    parts.push(geometry)
  }
  const box=(sx,sy,sz,...args)=>part(new T.BoxGeometry(sx,sy,sz),...args)
  const lathe=(top,base,h,...args)=>part(new T.CylinderGeometry(top,base,h,9),...args)
  build(part,box,lathe)
  return mergeGeometries(parts)
}

function powerPole(part,box,lathe){
  box(.21,8.6,.21,0x776d5f,0,4.3,0)
  box(1.78,.14,.16,0x4b403c,0,8.06,0)
  for(const x of [-.72,0,.72]){
    lathe(.068,.067,.26,0x302b2d,x,8.22,0)
    lathe(.118,.1,.07,0x586c65,x,8.31,0)
  }
  box(.43,.56,.25,0x4e565a,.07,4.26,.13)
  for(let i=0;i<3;i++)box(.23,.14,.23,i===1?0x362c26:0xd89a38,0,.85+.14*i,0)
  for(let i=0;i<4;i++)box(.25,.061,.26,0x261e22,0,5.36+.1*i,0)
}
function lines(part){
  for(const [x,y,sag,r] of [[-.72,8.32,.68,.018],[0,8.32,.62,.018],[.72,8.32,.58,.018],
      [.11,5.6,.78,.046],[.12,5.43,.94,.021],[.13,5.41,1.04,.017]]){
    const path=new T.QuadraticBezierCurve3(new T.Vector3(x,y,0),
      new T.Vector3(x,y-2*sag,12),new T.Vector3(x,y,24))
    part(new T.TubeGeometry(path,9,r,4),0x231e23,0,0,0)
  }
}

function plant(part,box,lathe){
  lathe(.25,.15,.39,0x994725,0,.2,0)
  lathe(.28,.28,.065,0xb65f38,0,.38,0)
  lathe(.245,.24,.035,0x402520,0,.413,0)
  for(let i=0;i<13;i++){
    const a=i*2.4,r=.07+.027*(i%5),h=.32+.07*(i%4)
    const leaf=new T.SphereGeometry(1,5,4).scale(.078,h,.045)
    part(leaf,[0x224729,0x578037,0x769345][i%3],Math.sin(a)*r,.45+h*.56,Math.cos(a)*r,.42+r*2,a)
  }
}

function hedge(part,box){
  box(1.08,.72,.92,0x214b2b,0,.42,-.48)
  box(1.13,.82,.96,0x315f34,0,.47,.47)
  box(1.06,.22,1.9,0x47733b,0,.86,0)
}

function poleLamp(part,box,lathe){
  box(.72,.055,.055,0xffb84a,-.36,5.72,0)
  lathe(.19,.11,.16,0xffc65d,-.72,5.62,0)
  part(new T.SphereGeometry(.115,7,5),0xffe1a0,-.72,5.48,0)
}

function motorbike(paint){
  return model((part,box,lathe)=>{
    for(const z of [-.57,.57]){
      part(new T.TorusGeometry(.222,.055,6,18),0x1b1820,0,.275,z,0,Math.PI/2)
      lathe(.175,.175,.065,0x817977,0,.275,z,0,0,Math.PI/2)
      lathe(.108,.108,.077,0x35323b,0,.275,z,0,0,Math.PI/2)
    }
    box(.39,.23,.79,paint,0,.54,-.24,-.12)
    box(.41,.11,.8,0x211b20,0,.72,-.26,.12)
    box(.36,.09,.52,0x363337,0,.31,.114)
    box(.35,.5,.17,paint,0,.586,.366,-.26)
    for(const x of [-.104,.104]){
      box(.041,.66,.059,0x8c9296,x,.574,.49,-.32)
      box(.026,.27,.023,0x343638,x*2.5,1.03,.35,0,0,-x*2.6)
      lathe(.069,.06,.028,0x3d414b,x*2.79,1.16,.35,Math.PI/2)
    }
    box(.72,.038,.051,0x272328,0,.93,.30)
    lathe(.108,.117,.13,0xffefd1,0,.914,.415,Math.PI/2)
    box(.29,.08,.067,0xbc2420,0,.625,-.663)
    lathe(.062,.058,.64,0x585459,.185,.325,-.39,Math.PI/2-.13)
    box(.25,.033,.62,0x393339,0,.28,-.25)
  })
}

// `town`: the old town, whose kerbs and footpaths are drawn by oldtown.js. {box, raised(x, z)}: how much higher its footpath is.
export function streetLife(scene,geo,collision,lite,town=null){
  const group=new T.Group()
  group.name='CITY_KERBS'
  scene.add(group)
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.82})
  function batch(name,geometry,limit=220,batchMaterial=material) {
    const instances=new T.InstancedMesh(geometry,batchMaterial,limit)
    instances.name=name
    instances.count=0
    instances.frustumCulled=false
    group.add(instances)
    return instances
  }
  const pole=batch('POWER_POLES',model(powerPole)), cable=batch('POWER_LINES',model(lines))
  const poleLights=batch('POWER_POLE_LAMPS',model(poleLamp),120,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  // An amber ellipse at asphalt height, projected under the cantilever.
  // Depth testing lets the passing truck and kerb interrupt the pool.
  const pools=batch('RIDE_LAMP_POOLS',new T.PlaneGeometry(10,15).rotateX(-Math.PI/2),120,
    new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{power:{value:0}},
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 p;
        void main(){
          p=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        varying vec2 p;
        uniform float power;
        void main(){
          #include <logdepthbuf_fragment>
          float k=max(0.,1.-dot(p,p));
          gl_FragColor=vec4(1.,.50,.16,power*k*k);
        }`
    }))
  const pot=batch('POTTED_PLANTS',model(plant),420)
  const hedges=batch('RIDE_HEDGES',model(hedge),360)
  const bikes=[0x9d2524,0x1f535f,0xc5b397].map(color=>batch('PARKED_MOTORBIKES',motorbike(color),120))
  const kerb=batch('PAVING_EDGE',model((part,box)=>{
    box(1.38,.115,1,0x837364,.69,.04,0)
    box(.14,.15,1,0xb6a38d,.07,.062,0)
  }),640)
  for(const flat of [kerb,pools])flat.layers.set(UNSEEN)
  const dummy=new T.Object3D()
  const cache=new Map()
  let batchList
  const inTown=(x,z)=>Boolean(town)&&x>town.box[0]&&x<town.box[2]&&z>town.box[1]&&z<town.box[3]
  dummy.rotation.order='YXZ'
  function put(mesh,x,z,yaw,s=1,length=s,y=geo.groundAt(x,z)+(inTown(x,z)?town.raised(x,z)+.02:x<HILLS?0:.13),pitch=0){
    dummy.position.set(x,y,z)
    dummy.rotation.set(-pitch,yaw,0)
    dummy.scale.set(s,s,length)
    dummy.updateMatrix()
    batchList.push([mesh,dummy.matrix.clone()])
  }
  const clear=(x,z)=>!(geo.crowded??geo.insideCut)(x,z)&&!geo.wet(x,z)&&!geo.onRoad(x,z,.05)
  function open(x,z,r){
    return clear(x,z)&&!collision.nearbyPolygons(x,z,r).some(({box:b})=>
      x>b.minX-r&&x<b.maxX+r&&z>b.minZ-r&&z<b.maxZ+r)
  }
  // Site cuts, roads and footprints are static. Test each kerb once and
  // retain nearby transforms while the camera drives past several segments.
  function prepare({a,b,half,road,i:place}){
    batchList=[]
    const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)
    if(d<5)return batchList
    const yaw=Math.atan2(dx,dz),ux=dx/d,uz=dz/d
    const point=(t,off)=>[a[0]+ux*t+uz*off,a[1]+uz*t-ux*off]
    const seed=Math.abs(Math.round(a[0]*11+a[1]*7))
    const count=Math.max(1,Math.round(d/23))
    let prev=null
    // In a lane the poles stand close to the walls.
    const ours=inTown(...point(d/2,0)),wild=Math.min(a[0],b[0])<HILLS,beside=ours&&road.w?.24:wild?1.5:1.02
    // On the mountain there are no footpaths. Pots and motorbikes stand where somebody lives.
    const lived=(x,z)=>!wild||collision.nearbyPolygons(x,z,15).length>0
    for(let i=0;i<=count;i++){
      const t=d*i/count
      const [px,pz]=point(t,half+beside)
      if(!clear(px,pz)||ours&&!open(px,pz,.12)){prev=null;continue}
      // The pole at the end of one piece of a street is the first of the next one.
      if(i||place===1)put(pole,px,pz,yaw)
      if(i%2===0&&onGateRiverRide(px,pz)){
        put(poleLights,px,pz,yaw)
        const [lx,lz]=point(t,Math.max(.35,half-1.8))
        put(pools,lx,lz,yaw,1,1,geo.groundAt(lx,lz)+.052)
      }
      if(prev&&clear(...point(t-.5*d/count,half+beside))){
        // From pole to pole, uphill and downhill too.
        const y0=geo.groundAt(...prev),y1=geo.groundAt(px,pz),long=d/count,rise=wild?y1-y0:0
        put(cable,...prev,yaw,1,Math.hypot(long,rise)/24,wild?y0:undefined,Math.atan2(rise,long))
      }
      prev=[px,pz]
    }
    for(const side of [-1,1]){
      const n=Math.ceil(d/6)
      for(let i=0;i<n;i++){
        const t=(i+.5)*d/n, offset=side*(half+.72)
        const [px,pz]=point(t,offset)
        if(!clear(px,pz))continue
        if(!inTown(px,pz)&&!wild)put(kerb,...point(t,side*half),yaw+(side<0?Math.PI:0),1,d/n+.01,geo.groundAt(px,pz))
        const r=(seed+13*i+(side>0?6:0))%17
        const [hx,hz]=point(t,side*(half+1.48))
        if(onGateRiverRide(hx,hz)&&r%3!==0&&open(hx,hz,.42))put(hedges,hx,hz,yaw,.78,Math.min(2.6,d/n*.31))
        if(!lived(px,pz))continue
        if(r<6&&open(px,pz,.27)){
          put(pot,px,pz,yaw+r*1.61,.69+r*.1)
          if(r===2&&open(...point(t+.75,offset),.24))put(pot,...point(t+.75,offset),yaw,.74)
        }else if(r>=12&&open(px,pz,.49)){
          put(bikes[r%3],px,pz,yaw+side*(.28+.065*(r-12))+(r%2?Math.PI:0))
        }
      }
    }
    return batchList
  }
  let lastX=Infinity,lastZ=Infinity
  function update(camera,night=0){
    pools.visible=night>0
    poleLights.material.color.setScalar(scene.userData?.day?.amount>.5?.34:1)
    pools.material.uniforms.power.value=.24*night
    const {x,z,y}=camera.position
    group.visible=y-geo.groundAt(x,z)<29
    if(!group.visible||Math.hypot(x-lastX,z-lastZ)<14)return
    lastX=x;lastZ=z
    for(const mesh of group.children)mesh.count=0
    const radius=lite?72:123
    for(const segment of geo.nearbyStreets(x,z,radius)){
      const {a,b,road}=segment
      if(!/^(primary|secondary|tertiary|residential|unclassified)$/.test(road.k))continue
      if(x<Math.min(a[0],b[0])-radius||x>Math.max(a[0],b[0])+radius||
         z<Math.min(a[1],b[1])-radius||z>Math.max(a[1],b[1])+radius)continue
      if(!cache.has(segment)){
        if(cache.size>=1600)cache.delete(cache.keys().next().value)
        cache.set(segment,prepare(segment))
      }
      for(const [mesh,matrix] of cache.get(segment)){
        if(mesh.count>=mesh.instanceMatrix.count)continue
        if((x-matrix.elements[12])**2+(z-matrix.elements[14])**2>radius*radius)continue
        mesh.setMatrixAt(mesh.count++,matrix)
      }
    }
    for(const mesh of group.children)mesh.instanceMatrix.needsUpdate=true
  }
  return {group,update}
}
