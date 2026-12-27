import * as T from 'three'
import {online,myPose,visitGround,gameUrl} from './online.js' // online
import {crowd,colors} from './crowd.js' // online
import {readBuildings,createBuildings} from './buildings.js'
import {createCitySkin,kitTree} from './city.js'
import {createTraffic,MOUNTAIN_ROAD,SOUTHERN_ROAD,ROOF_HEIGHT,SEAT_BACK} from './traffic.js'
import {CollisionWorld} from './collision.js'
import {createKitten,BODIES,DASH} from './kitten.js'
import {furCoat} from '../kitten/fur.js'
import {clamp,contains,elevation,geography,smooth} from './geography.js'
import {atWheel,lightScene,nextHour,pipeline,reflection} from './light.js'
import {marketMirror} from './market-mirror.js'
import {createPuddleBounds} from './puddle-bounds.js'
import {makeSurface} from './surfaces.js'
import {makeTerrain} from './terrain.js'
import {json,readPlaces,mountPlaces} from './places.js'
import {lanternSky} from './lanterns.js'
import {createAudio,wakeSound} from './audio.js'
import {panels} from './panels.js'
import {life} from './life.js'
import {streetLife} from './streets.js'
import {quest,effects} from './quest.js'
import {chase,finale,photoCamera,viewAngle} from './camera.js'
import {drift} from './pads.js'
import {mouseLook} from './mouse.js'
import {grannies,faceValley} from './granny.js'
import {friends,SAI,SRI,CAT} from './friends.js'
import {errand,pick,rings,walkView,HIGH} from './view.js'
import {pawPrints} from './pawprints.js'
import {UNSEEN,worthDrawing} from './sight.js'
import {DEPTH} from './depth.js'
import {pacer} from './pace.js'
import {chat} from './chat.js'
import {staysWhole} from './veil.js'
import {lampBounce,candleNiche,lightEastStalls,coatLight} from './warmth.js'
import {pondLeaves,gildChedi} from './pond.js'
import {updateDream} from './dream.js'
import {createQualityController} from './quality.js'
import {loading} from './loading.js'
import {frameMeter} from './fps.js'
import {mapTiles,miniMap} from './minimap.js'
import {createDrone,skyline} from './drone.js'
import {RIVER} from './wheel.js'

const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search)
const manual=query.has('inspect') && query.has('manual')
const lite=query.get('lite')==='1'
const gate=loading($('start'),$('load-line'),$('curtain'))
const bytes=async name=>(await fetch('./city/'+name+'.bin')).arrayBuffer()
const [words,book]=await Promise.all([json('./game/texts.th.json'),json('./postcards/cards.th.json')])
document.title=(document.querySelector('h1').textContent=words.title).replaceAll('\u2060','')
document.querySelector('.credit').textContent=words.credit
gate.words=words
const keys=new Set(),audio=createAudio()
// Suspend the entire graph, including the looping beds and scheduled notes.
// A user mute lives on the gain bus and survives tab switches.
function audioVisibility(){
  const ctx=audio.context
  if(!ctx||ctx.state==='closed')return
  if(document.hidden)ctx.suspend().catch(console.warn)
  else ctx.resume().catch(console.warn)
}
document.addEventListener('visibilitychange',audioVisibility)
wakeSound(audio)
// Whoever presses something while the city still loads begins as soon as it is there.
const early=()=>{if(!ready)queued=true}
addEventListener('keydown',early,{once:true})
addEventListener('pointerdown',early,{once:true})
let started=false,ready=false,queued=false,elapsed=0,mode='walk'
const renderer=new T.WebGLRenderer({canvas:$('world'),...DEPTH,powerPreference:'high-performance'})
renderer.debug.onShaderError=(gl,program,vs,fs)=>{
  const log=gl.getShaderInfoLog(vs)+gl.getShaderInfoLog(fs)+gl.getProgramInfoLog(program)
  window.errors.push(log)
  console.error(log)
}
const camera=new T.PerspectiveCamera(54,1,.055,30000)
camera.layers.enable(UNSEEN)
const scene=new T.Scene(),post=pipeline(renderer,lite)
function resize(){
  camera.aspect=(innerWidth||1440)/(innerHeight||900)
  if(mode!=='photo')camera.fov=viewAngle(camera.aspect)
  camera.updateProjectionMatrix()
  post.size(innerWidth||1440,innerHeight||900)
}
addEventListener('resize',resize)
resize()
const [world,city,coast,hill,grid,binary,look]=await Promise.all([
  json('./world.json'),json('./city/city.json'),json('./city/coast.json'),json('./city/hill.json'),
  bytes('hill'),bytes('buildings'),json('./lib/look.json',true)
])
const places=await readPlaces(world), place=id=>places.find(p=>p.id===id)
await gate.step('places')
const geo=geography(city,coast,elevation(hill,new Int16Array(grid)),places.filter(p=>p.root).map(p=>p.rect))
const light=lightScene(scene,look),mirror=reflection(renderer,scene,light,lite),surface=makeSurface(light,geo)
light.day.ground=geo.groundAt
const outlines=readBuildings(binary)
const collision=new CollisionWorld({...geo,heightAt:geo.groundAt}).addBuildingOutlines(outlines)
faceValley(places)
lightEastStalls(place('street'))
const stops=mountPlaces(places,scene,collision,surface)
gildChedi(place('chediluang'),light)
const canopy=pondLeaves(scene,places,{lite})
candleNiche(place('doisuthep'))
const warmKitten=lampBounce(scene,places)
await gate.step('streets')
const trafficPromise=createTraffic(scene,{...geo,city,world,lite,stops,collision,light:light.u})
const tiles=makeTerrain(scene,city,geo,surface)
await gate.step('trees')
const buildings=createBuildings(outlines,scene,{...geo,lite})
const roads=[...city.roads,...[MOUNTAIN_ROAD,SOUTHERN_ROAD].map(p=>({p,k:'secondary',lanes:2,one:false}))]
const skin=createCitySkin({...city,roads},scene,{...geo,lite,isWater:geo.wet,buildings:outlines,treeModel:kitTree(places)})
const kerbs=streetLife(scene,geo,collision,lite)
const traffic=await trafficPromise
collision.movers=traffic.bodies
const quality=createQualityController({post,mirror,traffic,lite,
  touch:navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches})
const sky=lanternSky(scene,light,places,lite)
const kitten=createKitten({modelUrl:"./kitten/kitten.glb",position:place('thaphae').spawn.clone(),yaw:place('thaphae').marks.find(m=>m.name==='SPAWN')?.yaw??-Math.PI/2})
scene.add(kitten.group)
kitten.loaded.then(model=>{
  if(model) {
    kitten.coat=furCoat(model,{layers:lite?4:16})
    kitten.coat?.mesh.layers.set(UNSEEN)
    quality.setCoat(kitten.coat)
    kitten.lighting=coatLight(kitten.coat,model)
    model.traverse(o=>{if(o.isMesh)staysWhole(o.material).needsUpdate=true})
  }
})
const shadow=new T.Mesh(new T.PlaneGeometry(1.38,1.78).rotateX(-Math.PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{day:light.u.day},
  vertexShader:`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 v;
  void main(){
    v=uv-.5;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
  }`,
  fragmentShader:`
  #include <logdepthbuf_pars_fragment>
  varying vec2 v;
  void main(){
    #include <logdepthbuf_fragment>
    #ifdef DAY
      // The sun draws the shadow now. This is only the dark under the paws.
      gl_FragColor=vec4(.02,.018,.022,.46*(1.-smoothstep(0.,.30,length(v))));
    #else
    gl_FragColor=vec4(.009,.004,.016,.83*(1.-smoothstep(0.,.48,length(v))));
    #endif
  }`
}))
scene.add(shadow)
const people=grannies(scene,places,shadow)
people.fit(camera.aspect)
addEventListener('resize',()=>people.fit(camera.aspect))
const talk=chat($('talk'),camera,[...people.pair,kitten],words.talk,words.names),crew=friends(people,collision,camera,talk,kitten)
const view=walkView(camera,kitten,(...line)=>collision.clipCamera(...line,true),geo.groundAt,(x,z,y)=>collision.floorHeight(x,z,y))

let toastUntil=0,introTime=-1,hour=0,nearby=null,prompt=null,ending=null
let takePhoto=false,rideCam=null,rideDestination=null,returnMode='walk'
const photo=photoCamera(camera)
let store
if(!query.has('inspect')) try{store=localStorage}catch{}
const floorAt=(x,z,y)=>collision.floorHeight(x,z,y)
const trip=errand(),ring=rings(scene),paws=pawPrints(scene,floorAt)
const drone=createDrone(scene,camera,collision,geo,traffic,skin.trees)
// What a car in hand asks of the city, see wheel.js.
const roofs=skyline(collision,geo,skin.trees),LIMITS=[-8150,-7550,6350,6150]
const city3={top:roofs,aside:(p,r)=>collision.pushOut(p,r),
  floor(x,z,y){const f=collision.floorHeight(x,z,y);return f&&(f.scene||!geo.isWater(x,z))?f.y:null}}
// And what the boat asks. The river ends where a bridge is too low for its roof.
const afloat=(x,z)=>geo.wet(x,z)&&!geo.onRoad(x,z,4)
const river={water:(x,z)=>afloat(x,z)?RIVER:null,aside(p,r){
  let {x,z}=p
  for(let i=0;i<14;i++){
    let ax=0,az=0
    for(let k=0;k<12;k++){const a=k*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);if(!afloat(x+dx*r,z+dz*r)){ax-=dx;az-=dz}}
    const n=Math.hypot(ax,az)
    if(n<.1)break
    x+=.12*ax/n;z+=.12*az/n
  }
  return collision.pushOut({x,y:p.y,z},r)
}}
// It lies behind the landing stage of the iron bridge, its bow down the river.
if(place('ping')){const {x,z}=place('ping').pos;traffic.moor(river,{x:x+36.6,z:z+27.8,yaw:0})}
let endingCardAt=Infinity
const hunt=quest(places,sky,audio,words,say,store,(p,t)=>ui.cards.award(p,t),(here,all)=>{
  crew.both('cheer');crew.show('cheer')
  talk.tell(!all?'all_done':!here?'place_done':'found',-1,here?2:3)
})
const fx=effects(places)
fx.add(scene)
const updateLife=life(scene,places,(x,z,y)=>collision.floorHeight(x,z,y))
const streetGroup=place('street').group
const rain=streetGroup.children.find(o=>o.material?.defines?.PUDDLE)
const puddles=rain&&!lite?{list:marketMirror(scene,streetGroup),bounds:createPuddleBounds(rain)}:null
const visitors=online({url:gameUrl(location,query),store,words:words.online, // online
  me:()=>myPose(kitten,traffic,kitten.sitting&&ridePose,drone,crew.hero), // online
  on:{colors,count:text=>{$('company').textContent=text},visit:p=>{ // online
    const spot=visitGround(p,collision,kitten.position);if(!spot)return // online
    ui.close();drone.stop();ui.fly(false);traffic.dismount();traffic.finishRide();kitten.leaveRide();mode='walk' // online
    put(spot.x,spot.y,spot.z,spot.yaw)}}}) // online
const others=crowd({scene,camera,kitten,people,traffic,shadow,layer:$('talk'),words:words.online}) // online
const ui=panels(words,places,{...city,roads},kitten,{
  key,travel,get mouse(){return mouse},zoom:photo.fov,roll:photo.roll,time:setHour,
  hour:()=>hour,save:()=>{takePhoto=true},
  online:visitors,live:()=>({players:mini.city(visitors.players),cars:traffic.drivers,fleet:traffic.fleet,count:traffic.count,kitten:{...at(kitten.position),yaw:kitten.yaw},drone:drone.on?{...at(drone.at),yaw:drone.yaw}:null}) // online
},book)
audio.changed=()=>ui.setAudio(audio.heard)
audio.changed()
const at=({x,z})=>({x,z})
const mini=miniMap($('mini'),mapTiles({...city,roads},outlines,geo,coast),geo,places,words.near,words.places,traffic)
const meter=frameMeter($('fps'),words.fps,()=>({quality:quality.state().name,cars:active}),store)
$('fps').title=words.keys.fps
function say(text,seconds=3){
  $('toast').textContent=text
  toastUntil=elapsed+seconds
}
function start(){
  if(!ready){queued=true;return}
  if(started) return
  started=true
  if(document.documentElement.dataset.alone===undefined)visitors.start() // online
  quality.start()
  crew.start(kitten.position)
  talk.tell('start',-1,2)
  waterCheck=0
  $('welcome').hidden=true
  $('play').hidden=false
  document.body.classList.add('playing')
  if(touchscreen)stayAwake()
  else mouse.take()
  introTime=elapsed
  // The first look is over the shoulder, at the gate. Whoever prefers the view from above gets there from it.
  if(prefersHigh)riseAt=elapsed+(touchscreen?1.4:.1)
}
// A phone dims after half a minute without a touch. Not in the middle of a walk, please.
const touchscreen=document.body.classList.contains('touch')
function stayAwake(){if(started&&!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(touchscreen)stayAwake()})
// Somebody else is played, or the view changes: main things of a walk that a key, a button or a tap can ask for.
let prefersHigh=(store?.getItem('yi-peng-view')??(touchscreen?'high':'behind'))==='high',riseAt=Infinity,callAt=0
function lookFrom(high){
  riseAt=Infinity
  if(view.high===high)return
  view.change(()=>{view.high=high})
  prefersHigh=high
  try{store?.setItem('yi-peng-view',high?'high':'behind')}catch{}
}
// Back to the usual angle behind whoever is played.
function focus(){view.change(()=>{view.yaw=kitten.yaw;view.pitch=.15;view.zoom=3.35;view.steep=HIGH.pitch;view.range=HIGH.range})}
function become(who){
  if(mode!=='walk')return
  if(drone.on){if(!drone.coming)fly();if(who===crew.who)return}
  if(who===crew.who){focus();return}
  const spot=crew.take(who,kitten)
  if(!spot)return
  trip.stop()
  view.change(()=>{
    kitten.body=who===CAT?BODIES.cat:BODIES.granny
    view.tall=who!==CAT
    kitten.setPosition(spot.x,spot.y,spot.z,spot.yaw)
  })
  ring.add(spot,{from:.2,to:.95,seconds:.7})
  talk.tell('take_'+['sai','sri','cat'][who],who,2)
}
// The kitten meows, a granny calls. Paw prints show the way to the nearest lantern that is still missing here, or to the red truck.
function call(){
  if(mode!=='walk'||drone.on||elapsed<callAt)return
  callAt=elapsed+CALL
  const {who}=crew,pos=kitten.position,left=nearby?.items.filter(m=>m.model)??[]
  if(who===CAT){audio.meow();kitten.idleTime=0}
  else crew.show(who===SAI?'film':'wave',2.2)
  for(let i=0;i<3;i++)ring.add(pos,{from:.3,to:3.4,seconds:1,delay:i*.17,color:'#ffb055'})
  const to=left.length&&nearby.pos.distanceTo(pos)<155?left.map(m=>m.pos).reduce((a,b)=>a.distanceToSquared(pos)<b.distanceToSquared(pos)?a:b):nearby?.stop
  const shown=to&&paws.show(pos,to)
  talk.tell((shown?left.length?'way_':'truck_way_':'call_')+['sai','sri','cat'][who],who,2)
}
const CALL=8
// The first W, A, S or D on a roof takes the wheel, and the same keys drive from then on. E brings the car to a stand before
// anybody gets off, out of the air as well.
let halting=false,shaken=0,angry=null,lowAt=0
const told=new Set()
const once=(name,seconds)=>{if(!told.has(name)){told.add(name);say(words.drive[name+(touchscreen?'_touch':'')],seconds)}}
function drive(dt,input){
  const idle=drone.on||ui.open,asked=!idle&&Boolean(input.x||input.z)
  if(!traffic.mine){
    if(!asked||!traffic.takeWheel(city3))return traffic.riderPose()
    talk.tell('drive',-1,2)
  }
  const car=traffic.mine,floats=car.kind==='tuktuk'
  const high=!idle&&(keys.has('Space')||ui.touch.jump),low=!idle&&(keys.has('KeyQ')||ui.touch.lower),was=car.air
  once(car.kind==='boat'?'boat':floats?'tuktuk':'start',5.5)
  if(halting&&(asked||high||low))halting=false
  const still=Math.abs(car.speed)<.8
  car.step(dt,idle?{hand:!car.air}:halting?{gas:still?0:-Math.sign(car.speed),hand:true,down:1}
    :{gas:input.z,turn:input.x,hand:high&&!floats,up:Number(floats&&high),down:Number(floats&&low)})
  car.x=clamp(car.x,LIMITS[0],LIMITS[2]);car.z=clamp(car.z,LIMITS[1],LIMITS[3])
  traffic.follow(camera.position)
  if(car.air&&!was)talk.tell('lift',-1,2)
  if(car.hit>2.2){
    audio.bump(car.hit);shaken=Math.min(1,car.hit/11)
    if(car.hit>5)talk.tell('bump',-1,2)
    if(touchscreen)navigator.vibrate?.(Math.min(60,car.hit*6))
    // Whoever was run into says so.
    const other=traffic.nearestVehicle(car.x+car.hx*2,car.z+car.hz*2,2.6)
    if(other&&!angry)angry={kind:other.kind,at:elapsed+.45}
  }
  if(angry&&elapsed>angry.at+2.5)angry=null
  else if(angry&&!angry.done&&elapsed>angry.at){angry.done=true;audio.honk(angry.kind)}
  if(car.wet&&car.kind!=='boat')say(words.drive.water,1.6)
  // Before a low bridge the boat stands still, and somebody has to say why.
  if(car.kind==='boat'&&input.z>0&&Math.abs(car.speed)<1.4&&elapsed>lowAt&&geo.onRoad(car.x+car.hx*12,car.z+car.hz*12,3)){lowAt=elapsed+6;say(words.drive.low,3)}
  if(halting){
    if(!car.air&&still){halting=false;if(dismount()!==false)return null}
    if(car.air&&!car.free&&car.vy>-.4&&car.height<14){halting=false;say(words.drive.no_ground,2.6)}
  }
  return traffic.riderPose()
}
// The tuk-tuk comes down from the sky, onto the nearest open spot in front of whoever called.
function summon(){
  if(mode!=='walk'||drone.on)return
  const {x,y,z}=kitten.position,level=collision.floorHeight(x,z,y+.4)?.y??y,yaw=view.yaw
  for(const far of [3.4,4.6,6.5])for(const turn of [.6,-.6,1.25,-1.25,0,2.3,-2.3,Math.PI]){
    const px=x+Math.sin(yaw+turn)*far,pz=z+Math.cos(yaw+turn)*far,floor=city3.floor(px,pz,level+1)
    if(floor===null||Math.abs(floor-level)>.9||roofs(px,pz,floor+3)>floor+.8)continue
    // Not onto somebody's head.
    if(crew.feet.some(p=>Math.hypot(p.x-px,p.z-pz)<2.5))continue
    if([-1,0,1].some(o=>{
      const p={x:px+Math.sin(yaw)*o,y:floor,z:pz+Math.cos(yaw)*o},q=city3.aside(p,.85)
      return Math.hypot(q.x-p.x,q.z-p.z)>.05
    }))continue
    if(traffic.summon(city3,{x:px,y:floor+13,z:pz,yaw})){
      called=true;try{store?.setItem('yi-peng-tuktuk','1')}catch{}
      say(words.drive.coming,3.2);talk.tell('tuktuk',-1,2)
      ring.add({x:px,y:floor,z:pz},{from:2.1,to:.5,seconds:1.6,color:'#ffcf7a'})
    }
    return
  }
  say(words.drive.no_room,2.6)
}
// Puts whoever is played somewhere else, and the others beside.
function put(x,y,z,yaw){
  waterCheck=0
  trip.stop();view.cut()
  view.yaw=yaw
  kitten.setPosition(x,y,z,yaw)
  crew.gather(kitten.position,yaw)
}
function setHour(t){hour=t;light.hour(t)}
function arrive(p){
  // What they said at the last place stays there. A talk on the way goes on.
  if(mode!=='truck')talk.hush()
  const mark=p.marks.find(m=>m.name==='SPAWN')
  view.pitch=.15
  kitten.leaveRide()
  traffic.finishRide()
  mode='walk'
  put(...p.spawn.toArray(),mark?.yaw??-Math.PI/2)
  // What was too much for the chip at the last place may be fine at this one.
  quality.offer(innerWidth)
  say(p.root?words.places[p.id]:words.coming)
}
function travel(origin,destination){
  const ride=traffic.beginRide([origin.stop.x,origin.stop.z],destination.id,70)
  if(!ride.active){arrive(destination);return}
  mode='truck';rideCam=chase(camera,collision);rideDestination=destination
  talk.hush();talk.tell('truck',-1,2)
}
// The drone starts beside the kitten. From the roof of a car it films that car, as in the traffic map of the city.
let ridePose=null
function fly(){
  if(drone.on){
    if(drone.coming)return
    if(mode==='walk')drone.land(kitten.position,view.yaw,view.pose)
    else{drone.stop();rideCam=chase(camera,collision)}
    ui.fly(false)
    return
  }
  keys.clear();trip.stop()
  const riding=mode==='roof'||mode==='truck'
  // Over the walking street hang strings of lanterns, up to nine metres high.
  const strings=contains(place('street').rect,kitten.position.x,kitten.position.z)
  drone.launch(kitten.position,view.yaw,riding?{pose:()=>ridePose}:null,strings?10.5:0)
  if(!riding)kitten.idleTime=Math.max(kitten.idleTime,4.5)
  ui.fly(true)
  if(!riding)talk.tell('drone',-1,2)
  say(touchscreen?words.drone.up_touch:words.drone.up,4.5)
}
function dismount(){
  const pos=kitten.position,{radius}=kitten.body,level=traffic.mine?.y??geo.groundAt(pos.x,pos.z),boat=traffic.mine?.kind==='boat'
  let found=false
  // Beside the car where there is room, as low as the road the car is on.
  for(const p of traffic.doorsteps(radius+.12)){
    const floor=collision.floorHeight(p.x,p.z,pos.y+.25)
    if(!floor||!floor.scene&&geo.isWater(p.x,p.z)||Math.abs(floor.y-level)>(boat?1.75:1.2))continue
    const at=new T.Vector3(p.x,floor.y,p.z)
    if(collision.resolve(at,new T.Vector3(),radius).position.distanceTo(at)<.05){pos.copy(at);found=true;break}
  }
  // Nobody jumps into the river.
  if(boat&&!found){say(words.drive.no_shore,2.6);return false}
  traffic.dismount()
  kitten.leaveRide()
  mode='walk'
  const floor=collision.floorHeight(pos.x,pos.z,pos.y+.25)
  if(!floor||geo.isWater(pos.x,pos.z))return arrive(nearby)
  kitten.setPosition(pos.x,floor.y,pos.z,kitten.yaw)
  view.yaw=kitten.yaw
}
function use(){
  if(drone.on){
    const id=drone.candidate
    if(drone.following)drone.follow(null)
    else if(id!==null)drone.follow({pose:()=>traffic.pose(id)})
    return
  }
  if(mode==='truck'){traffic.skipRide();arrive(rideDestination);return}
  if(mode==='roof'){
    const car=traffic.mine
    if(car&&(car.air||Math.abs(car.speed)>1.2))halting=!halting
    else dismount()
    return
  }
  if(mode!=='walk')return
  const {x,z}=kitten.position
  const origin=places.find(p=>Math.hypot(x-p.stop.x,z-p.stop.z)<5.5)
  if(origin){ui.ride(origin);return}
  const hit=traffic.nearestVehicle(x,z)
  if(hit&&traffic.mount(hit.index)){
    mode='roof'
    rideCam=chase(camera,collision)
    halting=false
    if(hit.kind!=='boat')once('offer',4)
    talk.tell(hit.kind==='boat'?'boat':hit.kind==='songthaew'?'truck':'inside',-1,2)
  }
}
function key(name){
  if(!started)start()
  if(name==='escape'){
    if(ui.open)ui.close()
    else if(mode==='photo')key('photo')
    else if(drone.on)fly()
    else if(mode==='truck'||mode==='roof')use()
    else ui.help()
    return
  }
  if(name==='map'||name==='help'||name==='album'){keys.clear();ui[name]();return}
  if(name==='sound'){
    say(audio.toggle()?words.sound_on:words.sound_off,1.5)
    return
  }
  if(name==='fps'){meter.toggle();return}
  if(name==='friends'){keys.clear();ui.friends();return}
  if(ui.open) return
  if(name in ROLES)become(ROLES[name])
  else if(name==='who')become((crew.who+1)%3)
  else if(name==='view'){if(mode==='walk'&&!drone.on){lookFrom(!view.high);say(view.high?words.view.high:words.view.behind,1.8)}}
  else if(name==='focus'){if(mode==='walk'&&!drone.on)focus()}
  else if(name==='call'){if(traffic.mine&&mode==='roof')audio.honk(traffic.mine.kind);else call()}
  else if(name==='tuktuk')summon()
  else if(name==='drone'){
    if(mode==='walk'||mode==='roof'||mode==='truck')fly()
  }else if(name==='time'){
    setHour(nextHour(hour))
    say(Object.values(words.time)[hour],1.5)
  }else if(name==='use')use()
  else if(name==='photo' && mode!=='finale'){
    if(mode==='photo'){
      mode=returnMode
      $('photo').hidden=true;$('play').hidden=false
      document.body.classList.remove('shooting')
      photo.fov(viewAngle(camera.aspect))
    }else{
      returnMode=mode;mode='photo';photo.enter()
      document.body.classList.add('shooting')
      $('play').hidden=true
      ui.photo()
    }
  }
}
$('start').onclick=start
const ROLES={cat:CAT,sai:SAI,sri:SRI}
const shortcuts={Digit1:'cat',Digit2:'sai',Digit3:'sri',Digit4:'drone',KeyV:'view',KeyC:'focus',KeyR:'call',KeyO:'friends',KeyE:'use',KeyM:'map',KeyB:'album',KeyH:'help',KeyP:'photo',KeyN:'sound',KeyT:'time',KeyF:'drone',KeyG:'tuktuk',KeyI:'fps',Escape:'escape'}
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return
  if(!started)start()
  if(e.repeat)return
  if(ui.cards.turn(e.code)){e.preventDefault();return}
  if(ui.open&&!shortcuts[e.code])return
  if(e.code==='Space'&&mode==='photo'){
    e.preventDefault();$('photo').hidden=!$('photo').hidden;return
  }
  if(e.code==='Enter'&&mode==='photo'){takePhoto=true;return}
  if(shortcuts[e.code]&&!(mode==='photo'&&e.code==='KeyE')){
    e.preventDefault()
    key(shortcuts[e.code])
    return
  }
  if(!ui.open)keys.add(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>keys.clear())
const canvas=$('world')
// One finger or the mouse looks around, two fingers move the camera nearer or farther. The distances are measured here:
// Safari on a phone reports no movementX for a finger.
const fingers=new Map()
let looked=-9
function lookBy(dx,dy){
  looked=elapsed
  if(mode==='photo')return photo.move(dx,dy)
  if(drone.on)return drone.turn(dx,dy)
  if(mode==='roof'||mode==='truck')return rideCam.turn(dx,dy)
  view.turn(dx,dy)
}
function nearer(d){
  if(mode==='photo')photo.fov(camera.fov+d*.025)
  else if(drone.on)drone.wheel(d)
  else view.nearer(d)
}
canvas.onpointerdown=e=>{
  if(!started||mouse.held)return
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:performance.now(),far:0,alone:!fingers.size})
}
// A short tap that has not moved: on somebody of the crew, to play that one; from above also on the ground, to walk there.
canvas.onpointerup=e=>{
  const f=fingers.get(e.pointerId)
  if(!f||!f.alone||f.far>9||e.button>0||ui.open)return
  const u=e.clientX/innerWidth*2-1,v=1-e.clientY/innerHeight*2,quick=performance.now()-f.t<330&&mode==='walk'&&!drone.on
  const who=quick?crew.under(u,v):null
  if(who!==null){become(who);return}
  if(e.pointerType==='mouse')mouse.take()
  if(!view.high||!quick)return
  const spot=pick(camera,u,v,kitten.position.y,floorAt)
  if(!spot)return
  trip.go(spot);ring.add(spot,{from:.75,to:.16,seconds:.55})
}
canvas.onpointermove=e=>{
  const spot=fingers.get(e.pointerId)
  if(!spot)return
  const {x,y}=spot,other=[...fingers.values()].find(f=>f!==spot)
  spot.x=e.clientX;spot.y=e.clientY
  spot.far=Math.max(spot.far,Math.hypot(spot.x-spot.x0,spot.y-spot.y0));if(other)spot.alone=other.alone=false
  if(other)nearer((Math.hypot(x-other.x,y-other.y)-Math.hypot(spot.x-other.x,spot.y-other.y))*2.6)
  else if(e.pointerType==='mouse'){lookBy(...mouse.grip(spot.x-x,spot.y-y));if(spot.far>60)mouse.dragged()}
  else lookBy(spot.x-x,spot.y-y)
}
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId)
canvas.oncontextmenu=e=>e.preventDefault()
// Turned by the mouse the camera of a ride stays where it is; a finger lets go, and it swings back behind the car.
const WALK=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const mouse=mouseLook(canvas,{store,turn:lookBy,
  // Seen from above the mouse points at the ground, and a photo has its sliders.
  allowed:()=>started&&!ui.open&&(mode==='walk'?drone.on||!view.high:mode==='roof'||mode==='truck'),
  walking:()=>WALK.some(k=>keys.has(k)),
  changed:held=>document.body.classList.toggle('held',held),
  told(held){if(held)say(words.mouse.held,3);else if($('toast').textContent===words.mouse.held)toastUntil=0},
  asked:()=>say(words.mouse.ask,2.5),
  press:()=>{if(prompt)key('use')}})
canvas.onwheel=e=>nearer(e.deltaY)
function savePNG(){
  canvas.toBlob(blob=>{
    if(!blob)return
    const link=document.createElement('a')
    link.download='yi-peng-'+Date.now()+'.png'
    link.href=URL.createObjectURL(blob)
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
  },'image/png')
}

// A high pass from the ridge, a turn over the moat, then the west-facing gate.
const v=(x,y,z)=>new T.Vector3(x,y,z)
const landing=view.pose(),spawn=kitten.position
const track=new T.CatmullRomCurve3([v(-6560,1090,-1770),v(-4470,770,-1380),v(-560,620,-1580),v(1320,420,-620),v(1160,201,110),v(896,71,78),v(spawn.x+26,16,spawn.z+1),landing.eye])
const aim=new T.CatmullRomCurve3([v(0,90,100),v(140,15,60),v(790,0,60),v(790,0,60),v(790,10,60),v(790,4,60),v(778,4,60),landing.target])
// Finish the broad skyline under the welcome screen, before the first flight.
// Near shop detail still streams in small batches along the player's route.
await gate.step('houses')
for(let i=0;i<15&&buildings.pending;i++){
  buildings.more((lite?1100:2250)/15)
  await gate.part((i+1)/15)
}
let last=performance.now(),nearWater=null,waterCheck=0,active=0,hinted=false,called=false,moored=false
const qa=query.has('inspect')?{scene,camera,kitten,granny:people.pair[0],people,crew,talk,canopy,quality,places,geo,traffic,drone,mini,meter,gate,collision,buildings,light,renderer,tiles,sky,keys,skin,hunt,ui,key,travel,arrive,audio,
  online:visitors,crowd:others, // online
  get elapsed(){return elapsed},get active(){return active},get mode(){return mode},
  setHour,view,become,call,lookFrom,trip,paws, face(angle){view.yaw=angle},
  setView(eye,target){start();mode='fixed';camera.position.set(...eye);camera.lookAt(...target)},
  walk(x,y,z,angle){start();mode='walk';waterCheck=0;kitten.setPosition(x,y,z,angle);if(angle!==undefined)view.yaw=angle},
  tick(ms=16.667){frame(last+ms)}, seek(t){elapsed=t;waterCheck=0},start}:null
const facing=new T.Vector3(),onFoot=[null],pace=pacer()
let waits=-1
// The floor of the car under the kitten. It sits 1.1 m behind the middle of a red truck's roof.
function under(pose){
  const kind=pose.kind??(pose.index===undefined?'songthaew':traffic.fleet[pose.index].kind),open=kind in SEAT_BACK,back=SEAT_BACK[kind]??0
  const at=pose.floor??{x:pose.x+back*pose.hx,y:pose.y-ROOF_HEIGHT[kind],z:pose.z+back*pose.hz}
  return {...at,hx:pose.hx,hz:pose.hz,open,kind}
}
function frame(now){
  if(!manual) requestAnimationFrame(frame)
  if(!manual && document.hidden) {last=now;return}
  if(!manual && !pace.due(now))return
  const delta=now-last
  if(quality.lite && delta<32) return
  // Keep the occupied vehicle in the simulation while riding on its roof.
  if(!started)quality.check(delta)
  else if((!quality.running||mode!=='roof'||traffic.mine)&&!ui.open)quality.frame(delta)
  last=now
  meter.frame(now)
  const dt=Math.min(.065,Math.max(.001,delta*.001))
  elapsed+=dt
  light.u.clockTime.value=elapsed
  // Cars give way to the kitten and to both grannies. A photo stops the traffic.
  onFoot[0]=mode==='walk'&&started?kitten.position:null
  traffic.runner=onFoot[0]&&!drone.on&&!ui.open?kitten:null
  traffic.clear=onFoot[0]&&!drone.on?view.focus:null
  traffic.walkers=onFoot[0]?onFoot.concat(crew.feet):crew.feet
  if(others.near.length)traffic.walkers=traffic.walkers.concat(others.near) // online
  active=traffic.update(mode==='photo'?0:dt,camera)
  sky.update(elapsed,dt)
  if(!started){
    if(audio.started&&!document.hidden) audio.update(dt,{title:true,place:null,hour})
    kitten.animate(dt,0,true,false)
    const k=clamp(elapsed/15,0,1)
    const t=k<.83?k:.83+.17*(1-(1-(k-.83)/.17)**2)
    camera.position.copy(track.getPoint(t))
    camera.lookAt(aim.getPoint(t))
  } else {
    ui.cards.tick(elapsed)
    if(elapsed>=endingCardAt&&!ui.open&&mode==='walk'){
      endingCardAt=Infinity
      keys.clear()
      ui.cards.sea()
    }
    const held=(a,b)=>Number(keys.has(a)||keys.has(b))
    mouse.step()
    if(rideCam)rideCam.steady=mouse.held
    const swept=ui.open?null:ui.touch.look(dt)
    if(swept)lookBy(swept.x,swept.y)
    else if(touchscreen&&mode==='walk'&&!drone.on&&!ui.open&&elapsed-looked>1.1&&!fingers.size)
      if(!view.high)view.yaw+=drift(view.yaw,kitten.yaw,ui.touch.power*(ui.touch.run?1.5:1),dt)
    if(touchscreen)ui.hints(elapsed-introTime)
    const input={x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+ui.touch.x,
      z:held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+ui.touch.z,cameraYaw:view.yaw,
      run:held('ShiftLeft','ShiftRight')||ui.touch.run,jump:keys.has('Space')||ui.touch.jump,dash:keys.has('KeyQ')||ui.touch.dash}
    let motion={}
    const pos=kitten.position,flying=drone.on&&mode!=='photo'&&mode!=='finale',rest={x:0,z:0,cameraYaw:view.yaw}
    nearby=places.reduce((a,b)=>a.pos.distanceToSquared(pos)<b.pos.distanceToSquared(pos)?a:b)
    const local=nearby.pos.distanceTo(pos)<155
    const score=$('score')
    const wheel=mode==='roof'&&!flying?traffic.mine:null
    score.hidden=!wheel&&(!local||mode!=='walk'||flying)
    if(!score.hidden) {
      const text=wheel?words.drive[wheel.air?'high':'speed'].replace('{v}',wheel.kmh).replace('{h}',Math.round(wheel.height))
        :words.places[nearby.id]+' · '+(nearby.root?nearby.count+' / 5':words.coming)
      if(score.textContent!==text)score.textContent=text
    }
    prompt=null
    if(!ui.open){
      if(mode==='walk'){
        if(elapsed>=riseAt)lookFrom(true)
        if(input.x||input.z||input.jump||flying)trip.stop()
        const way=trip.step(pos,dt)
        if(way){
          const s=Math.sin(view.yaw),c=Math.cos(view.yaw)
          input.x=way.z*s-way.x*c;input.z=way.x*s+way.z*c;input.run||=way.run
        }
        motion=kitten.update(dt,flying?rest:input,collision)
        if(motion.dashed)audio.dash()
        if(motion.water){trip.stop();if(!talk.tell('water'))say(words.water,1.5)}
        view.look(dt)
        const {x,z}=pos
        if(!flying){
          if(places.some(p=>Math.hypot(x-p.stop.x,z-p.stop.z)<5.5))prompt=words.ride
          else{const near=traffic.nearestVehicle(x,z);if(near)prompt=near.kind==='boat'?words.drive.board:words.hop}
          if(traffic.waiting!==waits){waits=traffic.waiting;if(waits>=0&&!prompt)say(words.waits,2.2)}
        }
      }else if(mode==='roof'||mode==='truck'){
        const truck=mode==='truck'
        const pose=ridePose=truck?traffic.updateRide(dt):drive(dt,input)
        if(mode==='walk')rideCam=null
        else if(!pose)dismount()
        else if(truck&&!pose.active)arrive(rideDestination)
        else{
          kitten.setRidePose(pose,Math.atan2(pose.hx,pose.hz))
          kitten.animate(dt)
          rideCam(dt,pose,truck,traffic.mine)
          if(shaken>.01){
            shaken*=Math.exp(-dt*7)
            camera.position.y+=shaken*.16*Math.sin(elapsed*47);camera.rotation.z+=shaken*.02*Math.sin(elapsed*39)
          }
          prompt=truck?words.ride_skip:halting?words.drive.halting:traffic.mine?.kind==='boat'?words.drive.ashore:traffic.mine?.air?words.drive.land:words.ride_off
        }
        if(mode==='walk')ridePose=null
      }else if(mode==='photo'){
        photo.update(dt,input,held('KeyE','PageUp')-held('KeyQ','PageDown')+Number(ui.touch.jump)-Number(ui.touch.lower))
      }else if(mode==='finale'){
        kitten.animate(dt)
        if(ending(dt)){
          kitten.idleTime=0
          hunt.state.finish();mode='walk';ending=null
          $('tools').hidden=false
          document.body.classList.remove('film')
          say(words.end,6)
          endingCardAt=toastUntil
        }
      }
    }
    if(flying&&!ui.open){
      const up=held('Space','PageUp')-held('KeyQ','PageDown')+Number(ui.touch.jump)-Number(ui.touch.lower)
      const still=drone.update(dt,input,up)
      prompt=drone.following?words.drone.free:drone.candidate===null?null:words.drone.follow
      if(!still)ui.fly(false)
    }
    const trigger=hunt.update(pos,elapsed,dt,mode==='walk'&&!ui.open&&!drone.on)
    if(trigger){
      setHour(1)
      mode='finale'
      $('tools').hidden=true
      document.body.classList.add('film')
      const seat=people.placements.finale
      crew.finale();talk.hush()
      kitten.body=BODIES.cat;view.tall=false
      trip.stop();view.cut();view.yaw=seat.yaw
      kitten.setPosition(...seat.kitten.toArray(),seat.yaw)
      kitten.idleTime=6
      ending=finale(camera,trigger,sky,words,say,seat)
      ending(0)
    }
    if(audio.started&&!document.hidden){
      const movement=mode==='photo'?returnMode:mode
      const beach=nearby.id==='sea'&&geo.shore(pos.x,pos.z)<25
      const water=waterCheck===0?geo.proximity(flying?drone.at:pos,85):nearWater
      const over=flying?places.reduce((a,b)=>a.pos.distanceToSquared(drone.at)<b.pos.distanceToSquared(drone.at)?a:b):nearby
      audio.update(dt,{
        place:mode==='finale'?'doisuthep':over.id,hour,
        found:places.reduce((total,p)=>total+p.count,0),finale:mode==='finale',
        riding:movement==='truck'||movement==='roof',wheel:Boolean(traffic.mine),
        speed:motion.speed??0,grounded:motion.grounded??false,
        surface:beach?'sand':'stone',
        river:water===-1.4?.8:0,sea:water===-2?1:0
      })
    }
    const hand=mode==='roof'?traffic.mine:null
    audio.drive(hand&&!ui.open?{kind:hand.kind,speed:hand.speed,gas:drone.on?0:input.z,slide:hand.slide,lamps:hand.lamps,air:hand.air}:null)
    ui.wheel(hand&&!drone.on?hand.kind:null)
    ui.prompt(prompt)
    ui.crew(drone.on?'drone':['sai','sri','cat'][crew.who],{view:view.high,dash:kitten.tired/DASH.rest,call:(callAt-elapsed)/CALL})
    ring.update(dt);paws.update(dt)
    if(!moored&&nearby.id==='ping'&&nearby.pos.distanceTo(pos)<90&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0&&elapsed-introTime>4){moored=true;say(words.drive.hint_boat,5)}
    if(!called&&hinted&&elapsed-introTime>44&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0){
      called=true
      if(!store?.getItem('yi-peng-tuktuk'))say(words.drive[touchscreen?'hint_touch':'hint'],6)
    }
    if(!hinted&&elapsed-introTime>17&&mode==='walk'&&!drone.on&&!ui.open&&talk.speaker<0){
      hinted=true
      if(!store?.getItem('yi-peng-hint')){say(touchscreen?words.who_hint_touch:words.who_hint,6);try{store?.setItem('yi-peng-hint','1')}catch{}}
    }
    visitors.update();others.update(dt,visitors.near);mini.players=visitors.players // online
    ui.tick(now)
    if(!$('play').hidden){
      const eye=flying?drone.at:pos
      camera.getWorldDirection(facing)
      mini.draw(now,flying?{x:eye.x,z:eye.z,view:Math.atan2(facing.x,facing.z),body:drone.yaw,span:clamp(170+drone.height*2.4,170,2600),
        home:{x:pos.x,z:pos.z,yaw:kitten.yaw},flight:{height:drone.height,speed:drone.speed}}
        :{x:eye.x,z:eye.z,view:mode==='walk'?view.yaw:kitten.yaw,body:kitten.yaw,span:mode==='truck'?420:mode==='roof'?210+(hand?.air?170:0)+3*(hand?.kmh??0):130,friends:crew.feet})
    }
  }
  const pos=kitten.position,night=light.u.night.value
  const riding=(mode==='roof'||mode==='truck'||mode==='photo'&&returnMode!=='walk')&&ridePose
  traffic.hang(mode==='photo'?0:dt,elapsed)
  crew.update(dt,pos,view.yaw,{air:drone.on?drone.at:null,photo:mode==='photo',film:mode==='finale',ride:riding?under(ridePose):null})
  talk.update(dt,{place:nearby&&nearby.root&&nearby.pos.distanceTo(pos)<120?nearby.id:null,
    calm:started&&(riding||kitten.velocity.lengthSq()<6),hide:!started||ui.open||mode==='photo'||mode==='finale',aside:Boolean(riding)})
  document.body.classList.toggle('riding',mode==='truck'||mode==='roof')
  const terrace=mode==='finale'||crew.mode==='bench'&&pos.distanceToSquared(people.placements.finale.bench)<9
  light.open(!started||drone.on?0:mode==='walk'?view.open:mode==='roof'&&traffic.mine&&rideCam?atWheel(rideCam.far):0)
  const tuk=riding&&traffic.mine?.kind==='tuktuk'?traffic.mine:null,deck=riding&&traffic.mine?.kind==='boat'?traffic.mine:null
  const wattage=warmKitten(pos,night,terrace,elapsed,dt,camera.position,tuk?{x:tuk.x,y:tuk.y+3.5,z:tuk.z,power:3+4.5*tuk.lamps}:deck&&{x:deck.x-deck.hx*1.9,y:deck.y+4.2,z:deck.z-deck.hz*1.9,power:2.6})
  if(kitten.lighting){
    const market=contains(place('street').rect,pos.x,pos.z)
    const candles=Math.abs(pos.x-163.5)<23&&Math.abs(pos.z-74.6)<15
    kitten.lighting.bounce.value=Math.min(1,wattage/9)*(terrace?1:tuk||deck?.7:market?.65:candles?.73:0)
    kitten.lighting.sunset.value=contains(place('ping').rect,pos.x,pos.z)?Math.max(0,1-hour):0
  }
  drawWorld(now)
  if(takePhoto){takePhoto=false;savePNG()}
  if(!ready){
    ready=true
    gate.done()
    if(qa) qa.readyAt=performance.now()
    if(queued) start()
  }
}
// The kitten's hair is 2 to 4 cm long. From some steps away that is a few pixels and needs fewer layers.
const HAIR=.03
function drawWorld(now){
  canopy.update(camera,elapsed)
  fx.update(elapsed,camera)
  updateLife(elapsed,kitten.position,camera)
  if(updateLife.startled)audio.pigeons()
  // While a granny is played, friends.js moves the kitten and says whether it is there.
  const cat=kitten.group.position,far=cat.distanceToSquared(camera.position)
  kitten.group.visible=(!kitten.away||kitten.group.visible)&&far<140**2
  if(kitten.coat){
    kitten.coat.mesh.visible=far<20**2
    kitten.coat.seen(HAIR*canvas.height/(2*Math.tan(camera.fov*Math.PI/360)*Math.sqrt(far)))
  }
  shadow.visible=kitten.group.visible&&!kitten.sitting
  shadow.position.copy(cat)
  shadow.position.y=(collision.floorHeight(cat.x,cat.z,cat.y+.35)?.y??cat.y)+.064
  shadow.rotation.y=kitten.group.rotation.y
  const low=camera.position.y-geo.groundAt(camera.position.x,camera.position.z)<14
  for(const p of places){
    const distance=p.pos.distanceTo(camera.position)
    p.group.visible=p.root?distance<14000:distance<750
    if(p.root)for(const mesh of p.group.children){
      // The lit iron bridge is seen from far along the river, and so is its picture in the water.
      mesh.layers.set(distance<(p.id==='ping'?700:245)?0:UNSEEN)
      if(mesh.userData.featureSize!==undefined)mesh.visible=worthDrawing(mesh,p,camera,low,quality.lite)
    }
    if(p.ring) p.ring.position.y=p.pos.y+.15+.08*Math.sin(elapsed*2)
  }
  if(elapsed>toastUntil) $('toast').textContent=''
  buildings.update(camera,now)
  if(buildings.pending)buildings.more(started?1.7:2.5)
  skin.update(camera,now)
  kerbs.update(camera,light.u.night.value)
  if(elapsed>=waterCheck){
    // By day the plaza is dry, and water that is far away needs no mirror.
    nearWater=geo.proximity(camera.position,light.u.day.value>0?48:85)
    waterCheck=elapsed+.25
  }
  const wetStreet=nearWater===-1.4 && camera.position.y<14 &&
    !!place('thaphae').root && contains(place('thaphae').rect,camera.position.x,camera.position.z)
  const market=place('street')
  const wetLane=market.root&&camera.position.y<14&&contains(market.rect,camera.position.x,camera.position.z)
  updateDream(scene,light,place('sea'),camera,hour,quality.lite)
  const pond=place('chediluang').root&&camera.position.y<28&&Math.hypot(camera.position.x-163.5,camera.position.z-74.6)<68
  // By day the streets are dry. Only river, moat, pond and sea are a mirror.
  const dry=light.u.day.value>0
  mirror(camera,pond?.10:dry?wetLane?null:nearWater:wetLane?.025:wetStreet?0:nearWater,wetLane&&!dry?puddles:null)
  post.render(scene,camera)
}

// Everything once behind the curtain. A graphics chip prepares a shader, a picture or a shape when it is first drawn, and on the
// walk that was a hitch at every new place.
async function rehearse(){
  const shown=places.filter(p=>p.root)
  for(const [i,p] of shown.entries()){
    const yaw=p.marks.find(m=>m.name==='SPAWN')?.yaw??-Math.PI/2
    for(let turn=0;turn<4;turn++){
      const a=yaw+turn*Math.PI/2
      camera.position.set(p.spawn.x-3.3*Math.sin(a),p.spawn.y+1.6,p.spawn.z-3.3*Math.cos(a))
      camera.lookAt(p.spawn.x,p.spawn.y+1,p.spawn.z)
      camera.updateMatrixWorld()
      waterCheck=0
      drawWorld(performance.now())
    }
    await gate.part((i+1)/shown.length)
  }
  // Night, and the drone, come later than all places.
  setHour(1)
  drone.at.copy(camera.position).add(camera.getWorldDirection(new T.Vector3()).multiplyScalar(4))
  drone.group.visible=drone.ring.visible=true
  drawWorld(performance.now())
  drone.stop();setHour(0)
  // The finer picture comes by itself on the title flight, as soon as the pictures come in time.
  quality.offer(innerWidth)
}
// The endpoint of the welcome flight.
function land(){
  camera.position.copy(landing.eye)
  camera.lookAt(landing.target)
  camera.updateMatrixWorld()
  waterCheck=0
}

// Prepare the initial skinned pose, plaza materials, and wet mirror before
// making Start available.
await gate.step('kitten')
await kitten.loaded
kitten.animate(.001)
await gate.step('light')
await rehearse()
land()
drawWorld(performance.now())
waterCheck=0
last=performance.now()
if(qa) window.game=qa
if(!manual) frame(last+34)
